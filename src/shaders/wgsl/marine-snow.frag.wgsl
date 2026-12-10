// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "marine snow" (frag, GLSL sha256 e067a411376a).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: gl_PointCoord read from the corner varying; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
var<private> vPointCoord_1: vec2<f32>;
var<private> o: vec4<f32>;
var<private> vLight_1: f32;

fn main_1() {
    var p: vec2<f32>;

    let _e8 = vPointCoord_1;
    p = ((_e8 * 2f) - vec2(1f));
    let _e12 = vLight_1;
    let _e14 = p;
    let _e15 = p;
    let _e19 = ((vec3<f32>(0.32f, 0.43f, 0.25f) * _e12) * max(0f, (1f - dot(_e14, _e15))));
    o = vec4<f32>(_e19.x, _e19.y, _e19.z, 0f);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(1) vLight: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vLight_1 = vLight;
    main_1();
    let _e5 = o;
    return _e5;
}
