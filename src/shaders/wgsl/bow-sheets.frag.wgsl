// Premultiply the thinning bow sheet. Three noise samples bend its veins, perforate its body and light its rolled edge.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uWater: vec3<f32>,
}

var<private> sheetUV: vec2<f32>;
var<private> sprayState: vec3<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> premultipliedColor: vec4<f32>;

fn sheetHash(p: ptr<function, vec2<f32>>) -> f32 {
    var a: vec3<f32>;

    a = fract(((*p).xyx * vec3<f32>(0.1031f, 0.1137f, 0.0927f)));
    a = (a + vec3(dot(a, (a.yzx + vec3(31.71f)))));
    return fract(((a[0u] + a[1u]) * a[2u]));
}

// Blend the four corners of one cell rather than changing seeds between adjacent fragments.
fn sheetNoise(sampleUV: ptr<function, vec2<f32>>) -> f32 {
    var i: vec2<f32>;
    var f: vec2<f32>;
    var lowerLeft: vec2<f32>;
    var lowerRight: vec2<f32>;
    var upperLeft: vec2<f32>;
    var upperRight: vec2<f32>;

    i = floor((*sampleUV));
    f = fract((*sampleUV));
    f = ((f * f) * (vec2(3f) - (f * 2f)));
    lowerLeft = i;
    let _e27 = sheetHash((&lowerLeft));
    lowerRight = (i + vec2<f32>(1f, 0f));
    let _e30 = sheetHash((&lowerRight));
    let _e32 = f[0u];
    upperLeft = (i + vec2<f32>(0f, 1f));
    let _e36 = sheetHash((&upperLeft));
    upperRight = (i + vec2(1f));
    let _e40 = sheetHash((&upperRight));
    return mix(mix(_e27, _e30, _e32), mix(_e36, _e40, f[0u]), f[1u]);
}

fn shadeBowSheet() {
    var along: f32;
    var height: f32;
    var age: f32;
    var seed: f32;
    var noiseUV: vec2<f32>;
    var bend: f32;
    var bendUV: vec2<f32>;
    var veins: f32;
    var veinUV: vec2<f32>;
    var pore: f32;
    var poreUV: vec2<f32>;
    var crest: f32;
    var dist: f32;
    var fringe: f32;
    var body: f32;
    var roll: f32;
    var threads: f32;
    var holes: f32;
    var alpha: f32;
    var light: vec3<f32>;

    along = sheetUV[0u];
    height = sheetUV[1u];
    age = sprayState[0u];
    seed = sprayState[1u];
    noiseUV = vec2<f32>(((along * 8f) + (seed * 5f)), ((height * 3f) - (age * 0.91f)));
    bendUV = ((noiseUV * 0.64f) + vec2(seed));
    let _e89 = sheetNoise((&bendUV));
    bend = _e89;
    veinUV = vec2<f32>((((noiseUV[0u] * 2.1f) + (bend * 2f)) + (height * 0.55f)), ((noiseUV[1u] * 0.89f) + seed));
    let _e105 = sheetNoise((&veinUV));
    veins = _e105;
    poreUV = ((noiseUV * vec2<f32>(2.4f, 2.1f)) + vec2<f32>((bend * 3f), veins));
    let _e113 = sheetNoise((&poreUV));
    pore = _e113;
    crest = ((0.66f + (0.26f * veins)) + (0.05f * sin(((along * 10f) + seed))));
    dist = (crest - height);
    fringe = (smoothstep(0f, 0.14f, along) * smoothstep(0f, 0.17f, (1f - along)));
    body = (smoothstep(-0.055f, 0.106f, dist) * smoothstep(0f, 0.16f, height));
    roll = ((dist - 0.085f) / 0.15f);
    threads = (smoothstep(0.37f, 0.72f, (veins + (0.12f * pore))) * exp((-(roll) * roll)));
    holes = smoothstep(0.3f, 0.67f, ((pore + (0.24f * (1f - height))) - (0.19f * age)));
    alpha = (((((((0.13f * body) * holes) + (0.32f * threads)) * fringe) * (0.39f + (0.61f * sprayState[2u]))) * smoothstep(0f, 0.14f, age)) * (1f - smoothstep(0.43f, 0.91f, age)));
    light = mix(unnamed.uWater, (unnamed.uCol * 0.86f), vec3(((0.27f + (0.47f * veins)) + (0.19f * threads))));
    let _e197 = (light * alpha);
    premultipliedColor = vec4<f32>(_e197.x, _e197.y, _e197.z, alpha);
    return;
}

@fragment 
fn main(@location(0) vUV: vec2<f32>, @location(1) vState: vec3<f32>) -> @location(0) vec4<f32> {
    sheetUV = vUV;
    sprayState = vState;
    shadeBowSheet();
    return premultipliedColor;
}
