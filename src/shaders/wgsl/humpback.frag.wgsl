diagnostic(off, derivative_uniformity);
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
    uGlow: f32,
    uRun: f32,       // water still running off the skin
    uHide: vec4<f32>, // tint of the species, and how much of the humpback's white she keeps
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uSkin_image: texture_2d<f32>;
@group(1) @binding(2) var uSkin_sampler: sampler;
@group(1) @binding(3) var uRelief_image: texture_2d<f32>;
@group(1) @binding(4) var uRelief_sampler: sampler;
@group(1) @binding(5) var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6) var uSkyReflection_sampler: sampler;
@group(1) @binding(7) var uSeaFilm_image: texture_2d<f32>;
@group(1) @binding(8) var uSeaFilm_sampler: sampler;
//!include diffuse-sky.wgsl

fn skyAlong(ray: vec3<f32>, blur: f32) -> vec3<f32> {
    let uv = vec2(atan2(ray.x, ray.z+1e-6f)/6.2831855f+.5f, asin(clamp(ray.y, 0f, 1f))/1.5707963f);
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, blur).xyz;
}

// The bright lobe of a film of water over skin, and the broad one of the skin beneath it.
fn sheen(n: vec3<f32>, v: vec3<f32>, l: vec3<f32>, film: f32) -> f32 {
    let h = normalize(l+v);
    let nh = max(dot(n, h), 0f);
    let f = .025f+.975f*pow(1f-max(dot(h, v), 0f), 5f);
    let nl = max(dot(n, l), 0f);
    return nl*f*(mix(3f, 26f, film)*pow(nh, mix(48f, 420f, film))+2.4f*pow(nh, 26f));
}

@fragment
fn main(@location(0) world: vec3<f32>, @location(1) facing: vec3<f32>, @location(2) uv: vec2<f32>, @location(3) rest: vec3<f32>) -> @location(0) vec4<f32> {
    let paint = textureSample(uSkin_image, uSkin_sampler, uv).xyz;
    let relief = textureSample(uRelief_image, uRelief_sampler, uv).xyz*2f-1f;
    // The sculpt has no tangents: the frame of the relief comes from how the texture lies over the pixel.
    let px = dpdx(world); let py = dpdy(world); let ux = dpdx(uv); let uy = dpdy(uv);
    let across = normalize(facing);
    if unnamed.uMirror > .5f && world.y < unnamed.uSea-.15f { discard; }
    let d = ux.x*uy.y-ux.y*uy.x;
    let tangent = (px*uy.y-py*ux.y)*sign(d);
    let bitangent = (py*ux.x-px*uy.x)*sign(d);
    let reach = max(max(dot(tangent, tangent), dot(bitangent, bitangent)), 1e-18f);
    var n = normalize((tangent*relief.x+bitangent*relief.y)*inverseSqrt(reach)*1.15f+across*relief.z);
    let toEye = unnamed.uCamPos-world;
    let range = length(toEye);
    let v = toEye/range;
    if dot(n, v) < 0f { n = normalize(n-v*(dot(n, v)-.02f)); }

    // The painted skin carries its own studio light. Put the back at the near black of a living whale, keep the white
    // of throat, fins and old scars, and let the scene light it.
    let value = dot(paint, vec3(.25f, .6f, .15f));
    // Along the back the bright paint is that studio light, not white skin.
    let back = smoothstep(.05f, .75f, rest.y);
    let pale = smoothstep(.10f, .52f, value)*(1f-.88f*back);
    let hide = mix(paint*vec3(.30f, .27f, .26f)*(1f-.55f*back)+vec3(.006f, .008f, .010f), mix(vec3(value), paint, .45f)*vec3(1.02f, .98f, .90f), pale);
    let belly = smoothstep(.15f, -.75f, rest.y);
    var albedo = mix(hide, vec3(.05f+.34f*value*(1f-.7f*back)), 1f-unnamed.uHide.w)*unnamed.uHide.xyz;
    albedo *= mix(1f, 1.22f, belly);

    // Water sheets down the skin, breaks into threads and drains from the highest parts first.
    // It gathers in the hollows of the hide, so the threads run in uneven bunches with bare skin between them.
    let along = dot(world.xz, vec2(.61f, .79f));
    let gather = textureSample(uSeaFilm_image, uSeaFilm_sampler, vec2(rest.z*.043f, rest.y*.061f)).xy;
    let down = vec2(along*.37f+1.3f*gather.x, world.y*.085f+unnamed.uTime*.16f);
    let threads = textureSample(uSeaFilm_image, uSeaFilm_sampler, down).x;
    let beads = textureSample(uSeaFilm_image, uSeaFilm_sampler, down*vec2(2.9f, 4.1f)+vec2(.37f, .11f)).y;
    let height = world.y-unnamed.uSea;
    let steep = 1f-.92f*max(across.y, 0f);
    let patches = textureSample(uSeaFilm_image, uSeaFilm_sampler, vec2(rest.z*.11f+rest.x*.09f, rest.y*.13f-unnamed.uTime*.02f)).y;
    let torn = smoothstep(.12f, .50f, threads*beads-.36f+.16f*unnamed.uRun)*smoothstep(.30f, .72f, patches)*smoothstep(.34f, .70f, gather.y);
    // The sea laps along the skin in a thin wash that stands higher here and lower there.
    let froth = textureSample(uSeaFilm_image, uSeaFilm_sampler, vec2(along*.09f, unnamed.uTime*.02f)).x*.7f+.3f*threads;
    let wash = .015f+.15f*froth*froth;
    let lip = smoothstep(wash, wash*.2f, max(height, 0f));
    let white = clamp(torn*steep*unnamed.uRun*.34f+.26f*lip*(.4f+.6f*beads), 0f, .8f);
    let film = mix(.62f, 1f, max(unnamed.uRun, exp(-max(height, 0f)*.8f)))*(.72f+.28f*beads);
    n = normalize(n+(threads-.5f)*.06f*unnamed.uRun*normalize(cross(n, vec3(.31f, .92f, .22f))));

    let sun = unnamed.uSunCol;
    let moon = unnamed.uMoonCol;
    var fill = diffuseSky(n, unnamed.uSunDir, unnamed.uAmbBot, unnamed.uDiffuseTop, unnamed.uHorizonBias);
    // The fins and belly stand in the body's own shade, over water that returns a little of its colour.
    let shade = .55f+.45f*smoothstep(-1f, .55f, across.y);
    fill *= shade;
    let sea = unnamed.uWaterCol*(unnamed.uAmbTop+sun*.55f*max(unnamed.uSunDir.y, 0f)+moon*.6f*max(unnamed.uMoonDir.y, 0f));
    fill += sea*max(-n.y, 0f)*.55f*exp(-max(height, 0f)*.16f);
    let nl = max(dot(n, unnamed.uSunDir), 0f);
    let nm = max(dot(n, unnamed.uMoonDir), 0f);
    var col = albedo*(fill+sun*nl+moon*nm);
    col = mix(col, (fill*1.05f+(sun*(.25f+.75f*nl)+moon*(.25f+.75f*nm)))*vec3(.80f, .86f, .88f), white);

    let ray = reflect(-v, n);
    // Wet skin is pocked and wrinkled finer than the relief shows: even edge on it gives back only part of the sky.
    let fresnel = .022f+mix(.10f, .30f, film)*pow(1f-max(dot(n, v), 0f), 4f);
    let mirrored = mix(sea*.75f, skyAlong(ray, mix(3.4f, 1.3f, film)), smoothstep(-.22f, .12f, ray.y));
    col += mirrored*fresnel*film*(1f-.7f*white)*mix(.55f, 1f, shade);
    col += (sun*sheen(n, v, unnamed.uSunDir, film)+moon*sheen(n, v, unnamed.uMoonDir, film))*(1f-.8f*white);

    // Disturbed plankton clings to her where the sea lets go.
    if unnamed.uGlow > .001f {
        let edge = 1f-max(dot(v, n), 0f);
        col += vec3(.0018f, .026f, .044f)*unnamed.uGlow*(.16f+.64f*edge*edge+1.6f*white);
    }
    if unnamed.uStrike.w > .001f {
        let bolt = unnamed.uStrike.xyz-world;
        let far = length(bolt);
        col += (albedo+vec3(fresnel*.5f))*vec3(.54f, .66f, .86f)*unnamed.uStrike.w*max(dot(n, bolt/max(far, 1f)), 0f)/(1f+far*far*.00000625f);
    }
    col = mix(col, unnamed.uFogCol, 1f-exp(-range*unnamed.uFogDen));
    return vec4(col, 1f);
}
