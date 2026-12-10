// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "whale exhalation" (frag, GLSL sha256 210d7b0f0d21).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: gl_PointCoord read from the corner varying; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uTint: vec3<f32>,
}

var<private> vPointCoord_1: vec2<f32>;
var<private> vPhase_1: f32;
var<private> vAlpha_1: f32;
var<private> o: vec4<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;

fn main_1() {
    var p: vec2<f32>;
    var radial: f32;
    var curl: f32;
    var eddy: f32;
    var a: f32;

    let _e23 = vPointCoord_1;
    p = ((_e23 * 2f) - vec2(1f));
    let _e27 = p;
    let _e28 = p;
    radial = dot(_e27, _e28);
    let _e31 = p[1u];
    let _e33 = vPhase_1;
    let _e36 = p[0u];
    let _e38 = vPhase_1;
    curl = sin((((5.2f * _e31) + _e33) + (1.1f * sin(((5f * _e36) - _e38)))));
    let _e44 = curl;
    let _e47 = p[0u];
    let _e49 = vPhase_1;
    eddy = (0.76f + ((0.24f * _e44) * sin(((6.5f * _e47) + (0.7f * _e49)))));
    let _e55 = vAlpha_1;
    let _e56 = radial;
    let _e60 = eddy;
    let _e62 = radial;
    a = (((_e55 * exp((-2.1f * _e56))) * _e60) * (1f - smoothstep(0.5f, 1f, _e62)));
    let _e67 = unnamed.uTint;
    let _e68 = a;
    let _e69 = (_e67 * _e68);
    let _e70 = a;
    o = vec4<f32>(_e69.x, _e69.y, _e69.z, _e70);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(2) vPhase: f32, @location(1) vAlpha: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vPhase_1 = vPhase;
    vAlpha_1 = vAlpha;
    main_1();
    let _e7 = o;
    return _e7;
}
