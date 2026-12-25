// The sleeper's hide by itself, before any fog: light off it, and the distance to it along the ray.
struct gl_DefaultUniformBlock {
    uLocalEye: vec3<f32>,
    uFlash: f32,
    uGlow: f32, // how far its eyes are open
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uSkin_image: texture_2d<f32>;
@group(1) @binding(2) var uSkin_sampler: sampler;

@fragment
fn main(@location(0) local: vec3<f32>, @location(1) normal: vec3<f32>, @location(2) uv: vec2<f32>, @location(3) rest: vec3<f32>, @builtin(front_facing) front: bool) -> @location(0) vec4<f32> {
    let paint = textureSample(uSkin_image, uSkin_sampler, uv).xyz;
    let ray = local-unnamed.uLocalEye;
    let v = -normalize(ray);
    var n = normalize(normal);
    if dot(n, v) < 0f { n = -n; }
    let tone = dot(paint, vec3(.2126f, .7152f, .0722f));
    // The paint already holds the shade of the folds: those stay black, and the film of water lies on the raised hide.
    let hollow = smoothstep(.03f, .26f, tone);
    let hide = mix(vec3(tone), paint, .55f)*vec3(.86f, 1f, .96f);
    let sky = vec3(-.42f, .77f, .20f)/.9f;
    let back = normalize(vec3(-.55f, .64f, -.54f));
    let over = .5f+.5f*n.y;
    let open = max(dot(n, sky), 0f);
    let rim = pow(1f-max(dot(n, v), 0f), 3f);
    let film = pow(max(dot(n, normalize(v+sky)), 0f), 26f)+.7f*pow(max(dot(n, normalize(v+back)), 0f), 14f);
    // The foot of the body stands in the lee of its own bulk.
    let lee = .35f+.65f*smoothstep(.02f, .62f, local.y);
    var light = hide*(.08f+.17f*over*over+.30f*open)*lee;
    light += vec3(.30f, .35f, .34f)*(film*.36f+rim*(.05f+.26f*max(dot(n, back)+.35f, 0f)))*hollow*lee;
    light += hide*unnamed.uFlash*.5f*max(dot(n, back)+.4f, 0f);
    // The eyes: a coal behind a lid, brightest at the heart.
    let side = vec3(abs(rest.x)-.0445f, rest.y-.3118f, rest.z-.151f);
    let ember = exp(-dot(side*vec3(1f, 1.9f, .8f), side*vec3(1f, 1.9f, .8f))/.000040f);
    light += vec3(1.05f, .10f, .045f)*ember*unnamed.uGlow;
    return vec4(light, length(ray));
}
