diagnostic(off, derivative_uniformity);
// The hide of a common dolphin (assets/wildlife/common-dolphin.glb): smooth as wet rubber to the hand but never even to
// the eye, for the water on it runs, gathers and breaks the light. The animal is a seventh of the model's size.
struct gl_DefaultUniformBlock {
    uCamPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uDiffuseTop: vec3<f32>,
    uHorizonBias: vec3<f32>,
    uWaterCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uFogDen: f32,
    uStrike: vec4<f32>,
    uTime: f32,
    uSea: f32,
    uMirror: f32,
    uRun: f32,  // water still running off the skin
    uSelf: f32, // tells one animal's streaks and shade from another's
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uSkin_image: texture_2d<f32>;
@group(1) @binding(2) var uSkin_sampler: sampler;
@group(1) @binding(3) var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(4) var uSkyReflection_sampler: sampler;
@group(1) @binding(5) var uSeaFilm_image: texture_2d<f32>;
@group(1) @binding(6) var uSeaFilm_sampler: sampler;
//!include diffuse-sky.wgsl
//!include wet-skin.wgsl

@fragment
fn main(@location(0) world: vec3<f32>, @location(1) facing: vec3<f32>, @location(2) uv: vec2<f32>, @location(3) rest: vec3<f32>) -> @location(0) vec4<f32> {
    let paint = textureSample(uSkin_image, uSkin_sampler, uv).xyz;
    let across = normalize(facing);
    if unnamed.uMirror > .5f && world.y < unnamed.uSea-.05f { discard; }
    let toEye = unnamed.uCamPos-world;
    let range = length(toEye);
    let v = toEye/range;
    let height = world.y-unnamed.uSea;

    // Water streams aft along the flank while it still runs, and stands in beads after.
    let lay = vec2(rest.z*.085f+unnamed.uTime*.21f*unnamed.uRun+unnamed.uSelf, rest.y*.31f+rest.x*.27f);
    let stream = textureSample(uSeaFilm_image, uSeaFilm_sampler, lay).xy;
    let beads = textureSample(uSeaFilm_image, uSeaFilm_sampler, lay.yx*vec2(1.9f, 4.3f)+unnamed.uSelf).xy;
    let film = clamp(.55f+.45f*unnamed.uRun-.30f*stream.y*(1f-unnamed.uRun), 0f, 1f);
    let side = normalize(cross(across, vec3(.31f, .92f, .22f)));
    let ripple = (stream-.5f)*(.10f+.16f*unnamed.uRun)+(beads-.5f)*.07f;
    let threads = textureSample(uSeaFilm_image, uSeaFilm_sampler, vec2(rest.z*.045f+unnamed.uTime*.30f+unnamed.uSelf, rest.y*.62f+rest.x*.55f)).x;
    var n = normalize(across+side*ripple.x+cross(across, side)*ripple.y);
    if dot(n, v) < 0f { n = normalize(n-v*(dot(n, v)-.02f)); }

    let albedo = paint*mix(.86f, 1.06f, fract(unnamed.uSelf*3.7f))*mix(1f, .80f, film);
    let steep = 1f-.9f*max(across.y, 0f);
    let wash = .008f+.05f*stream.x*stream.x;
    let lip = smoothstep(wash, wash*.2f, max(height, 0f));
    let white = .34f*lip*beads.x*steep;

    let sun = unnamed.uSunCol;
    let moon = unnamed.uMoonCol;
    // The belly and the undersides of the fins stand in the body's own shade, over water that returns some of its light.
    let shade = .50f+.50f*smoothstep(-1f, .55f, across.y);
    var fill = diffuseSky(n, unnamed.uSunDir, unnamed.uAmbBot, unnamed.uDiffuseTop, unnamed.uHorizonBias)*shade;
    let sea = unnamed.uWaterCol*(unnamed.uAmbTop+sun*.55f*max(unnamed.uSunDir.y, 0f)+moon*.6f*max(unnamed.uMoonDir.y, 0f));
    fill += sea*max(-n.y, 0f)*.75f*exp(-max(height, 0f)*.7f);
    let nl = max(dot(n, unnamed.uSunDir), 0f);
    let nm = max(dot(n, unnamed.uMoonDir), 0f);
    var col = albedo*(fill+sun*nl+moon*nm);
    col = mix(col, (fill*1.05f+(sun*(.25f+.75f*nl)+moon*(.25f+.75f*nm)))*vec3(.82f, .87f, .88f), white);

    let ray = reflect(-v, n);
    let fresnel = .021f+mix(.24f, .46f, film)*pow(1f-max(dot(n, v), 0f), 4.4f);
    let mirrored = mix(sea*.75f, skyAlong(ray, mix(3f, .9f, film)), smoothstep(-.22f, .12f, ray.y));
    col += mirrored*fresnel*(1f-.7f*white)*mix(.55f, 1f, shade);
    let glint = film*(.62f+.38f*beads.y)*(1f-.45f*unnamed.uRun*threads);
    col += (sun*sheen(n, v, unnamed.uSunDir, glint)+moon*sheen(n, v, unnamed.uMoonDir, glint))*(1f-.8f*white);

    if unnamed.uStrike.w > .001f {
        let bolt = unnamed.uStrike.xyz-world;
        let far = length(bolt);
        col += (albedo+vec3(fresnel*.5f))*vec3(.54f, .66f, .86f)*unnamed.uStrike.w*max(dot(n, bolt/max(far, 1f)), 0f)/(1f+far*far*.00000625f);
    }
    col = mix(col, unnamed.uFogCol, 1f-exp(-range*unnamed.uFogDen));
    return vec4(col, 1f);
}
