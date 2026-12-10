// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "glow" (frag, GLSL sha256 9690559fa1d8).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: gl_PointCoord read from the corner varying; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uHaze: f32,
}

var<private> vPointCoord_1: vec2<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vScatter_1: f32;
var<private> o: vec4<f32>;

fn main_1() {
    var q: vec2<f32>;
    var r2_: f32;
    var rim: f32;
    var lens: f32;
    var air: f32;
    var weight: f32;
    var local: f32;

    let _e19 = vPointCoord_1;
    q = ((_e19 * 2f) - vec2(1f));
    let _e23 = q;
    let _e24 = q;
    r2_ = dot(_e23, _e24);
    let _e26 = r2_;
    rim = max((1f - _e26), 0f);
    let _e29 = r2_;
    let _e32 = r2_;
    lens = (exp((-48f * _e29)) + (0.13f * exp((-7f * _e32))));
    let _e38 = unnamed.uHaze;
    let _e40 = r2_;
    let _e44 = rim;
    air = (((_e38 * 0.12f) * exp((-2.8f * _e40))) * _e44);
    let _e46 = vScatter_1;
    if (_e46 < 0f) {
        let _e48 = lens;
        let _e49 = air;
        local = (_e48 + _e49);
    } else {
        let _e51 = vScatter_1;
        let _e52 = r2_;
        local = (_e51 * exp((-2.8f * _e52)));
    }
    let _e56 = local;
    weight = _e56;
    let _e58 = unnamed.uCol;
    let _e59 = weight;
    let _e61 = rim;
    let _e62 = ((_e58 * _e59) * _e61);
    o = vec4<f32>(_e62.x, _e62.y, _e62.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(1) vScatter: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vScatter_1 = vScatter;
    main_1();
    let _e5 = o;
    return _e5;
}
