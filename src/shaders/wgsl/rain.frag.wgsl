// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "rain" (frag, GLSL sha256 1ea8673f9424).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: 5 input location(s) moved to match the vertex stage by name; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
}

var<private> vDrop_1: vec2<f32>;
var<private> vFlash_1: f32;
var<private> vA_1: f32;
var<private> o: vec4<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vRainLight_1: vec3<f32>;
var<private> vBead_1: f32;

fn main_1() {
    var x: f32;
    var t: f32;
    var core: f32;
    var head: f32;
    var streak: f32;
    var highlight: f32;
    var a: f32;

    let _e28 = vDrop_1[0u];
    x = abs(_e28);
    let _e31 = vDrop_1[1u];
    t = _e31;
    let _e32 = x;
    core = (1f - smoothstep(0.03f, 1f, _e32));
    let _e35 = t;
    head = smoothstep(0f, 0.095f, _e35);
    let _e37 = head;
    let _e38 = t;
    streak = (_e37 * (1f - smoothstep(0.22f, 1f, _e38)));
    let _e42 = t;
    let _e47 = vFlash_1;
    highlight = ((0.64f + (0.44f * (1f - smoothstep(0.12f, 0.46f, _e42)))) + (0.26f * _e47));
    let _e50 = vA_1;
    let _e51 = core;
    let _e53 = streak;
    a = ((_e50 * _e51) * _e53);
    let _e56 = unnamed.uCol;
    let _e57 = vRainLight_1;
    let _e59 = a;
    let _e61 = highlight;
    let _e62 = vBead_1;
    let _e65 = (((_e56 + _e57) * _e59) * (_e61 + (0.3f * _e62)));
    let _e66 = a;
    o = vec4<f32>(_e65.x, _e65.y, _e65.z, _e66);
    return;
}

@fragment 
fn main(@location(1) vDrop: vec2<f32>, @location(4) vFlash: f32, @location(2) vA: f32, @location(0) @interpolate(flat) vRainLight: vec3<f32>, @location(3) vBead: f32) -> @location(0) vec4<f32> {
    vDrop_1 = vDrop;
    vFlash_1 = vFlash;
    vA_1 = vA;
    vRainLight_1 = vRainLight;
    vBead_1 = vBead;
    main_1();
    let _e11 = o;
    return _e11;
}
