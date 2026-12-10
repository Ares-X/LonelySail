// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "up" (frag, GLSL sha256 58f835aaf4f0).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uW: f32,
}

@group(1) @binding(1) 
var uTex_sampler: sampler;
@group(1) @binding(0) 
var uTex_image: texture_2d<f32>;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;

fn main_1() {
    var t: vec2<f32>;
    var c: vec3<f32>;

    let _e20 = textureDimensions(uTex_image, 0i);
    t = (vec2(1f) / vec2<f32>(vec2<i32>(_e20)));
    let _e25 = vUv_1;
    let _e26 = textureSample(uTex_image, uTex_sampler, _e25);
    c = (_e26.xyz * 4f);
    let _e29 = vUv_1;
    let _e30 = t;
    let _e33 = textureSample(uTex_image, uTex_sampler, (_e29 + (_e30 * vec2<f32>(-1f, 0f))));
    let _e35 = vUv_1;
    let _e36 = t;
    let _e39 = textureSample(uTex_image, uTex_sampler, (_e35 + (_e36 * vec2<f32>(1f, 0f))));
    let _e42 = vUv_1;
    let _e43 = t;
    let _e46 = textureSample(uTex_image, uTex_sampler, (_e42 + (_e43 * vec2<f32>(0f, -1f))));
    let _e49 = vUv_1;
    let _e50 = t;
    let _e53 = textureSample(uTex_image, uTex_sampler, (_e49 + (_e50 * vec2<f32>(0f, 1f))));
    let _e57 = c;
    c = (_e57 + ((((_e33.xyz + _e39.xyz) + _e46.xyz) + _e53.xyz) * 2f));
    let _e59 = vUv_1;
    let _e60 = t;
    let _e63 = textureSample(uTex_image, uTex_sampler, (_e59 + (_e60 * vec2<f32>(-1f, -1f))));
    let _e65 = vUv_1;
    let _e66 = t;
    let _e69 = textureSample(uTex_image, uTex_sampler, (_e65 + (_e66 * vec2<f32>(1f, -1f))));
    let _e72 = vUv_1;
    let _e73 = t;
    let _e76 = textureSample(uTex_image, uTex_sampler, (_e72 + (_e73 * vec2<f32>(-1f, 1f))));
    let _e79 = vUv_1;
    let _e80 = t;
    let _e83 = textureSample(uTex_image, uTex_sampler, (_e79 + (_e80 * vec2<f32>(1f, 1f))));
    let _e86 = c;
    c = (_e86 + (((_e63.xyz + _e69.xyz) + _e76.xyz) + _e83.xyz));
    let _e88 = c;
    let _e92 = unnamed.uW;
    let _e93 = ((_e88 / vec3(16f)) * _e92);
    o = vec4<f32>(_e93.x, _e93.y, _e93.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
