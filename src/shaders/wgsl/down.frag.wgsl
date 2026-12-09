// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "down" (frag, GLSL sha256 891aa4ca933c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
@group(1) @binding(1) 
var uTex_sampler: sampler;
@group(1) @binding(0) 
var uTex_image: texture_2d<f32>;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;

fn main_1() {
    var t: vec2<f32>;
    var c: vec3<f32>;

    let _e14 = textureDimensions(uTex_image, 0i);
    t = (vec2(1f) / vec2<f32>(vec2<i32>(_e14)));
    let _e19 = vUv_1;
    let _e20 = textureSample(uTex_image, uTex_sampler, _e19);
    c = (_e20.xyz * 0.5f);
    let _e23 = vUv_1;
    let _e24 = t;
    let _e27 = textureSample(uTex_image, uTex_sampler, (_e23 + (_e24 * vec2<f32>(-1f, -1f))));
    let _e29 = vUv_1;
    let _e30 = t;
    let _e33 = textureSample(uTex_image, uTex_sampler, (_e29 + (_e30 * vec2<f32>(1f, -1f))));
    let _e36 = vUv_1;
    let _e37 = t;
    let _e40 = textureSample(uTex_image, uTex_sampler, (_e36 + (_e37 * vec2<f32>(-1f, 1f))));
    let _e43 = vUv_1;
    let _e44 = t;
    let _e47 = textureSample(uTex_image, uTex_sampler, (_e43 + (_e44 * vec2<f32>(1f, 1f))));
    let _e51 = c;
    c = (_e51 + ((((_e27.xyz + _e33.xyz) + _e40.xyz) + _e47.xyz) * 0.125f));
    let _e53 = c;
    o = vec4<f32>(_e53.x, _e53.y, _e53.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
