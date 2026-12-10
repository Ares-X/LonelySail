// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "bright" (frag, GLSL sha256 bf56873d8fdd).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uTh: f32,
}

@group(1) @binding(1) 
var uTex_sampler: sampler;
@group(1) @binding(0) 
var uTex_image: texture_2d<f32>;
var<private> vUv_1: vec2<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> o: vec4<f32>;

fn main_1() {
    var t: vec2<f32>;
    var c: vec3<f32>;
    var l: f32;
    var k: f32;

    let _e23 = textureDimensions(uTex_image, 0i);
    t = (vec2(1f) / vec2<f32>(vec2<i32>(_e23)));
    let _e28 = vUv_1;
    let _e29 = t;
    let _e32 = textureSample(uTex_image, uTex_sampler, (_e28 + (_e29 * vec2<f32>(-0.5f, -0.5f))));
    let _e34 = vUv_1;
    let _e35 = t;
    let _e38 = textureSample(uTex_image, uTex_sampler, (_e34 + (_e35 * vec2<f32>(0.5f, -0.5f))));
    let _e41 = vUv_1;
    let _e42 = t;
    let _e45 = textureSample(uTex_image, uTex_sampler, (_e41 + (_e42 * vec2<f32>(-0.5f, 0.5f))));
    let _e48 = vUv_1;
    let _e49 = t;
    let _e52 = textureSample(uTex_image, uTex_sampler, (_e48 + (_e49 * vec2<f32>(0.5f, 0.5f))));
    c = ((((_e32.xyz + _e38.xyz) + _e45.xyz) + _e52.xyz) * 0.25f);
    let _e56 = c;
    c = min(_e56, vec3<f32>(60f, 60f, 60f));
    let _e59 = c[0u];
    let _e61 = c[1u];
    let _e63 = c[2u];
    l = max(_e59, max(_e61, _e63));
    let _e66 = l;
    let _e68 = unnamed.uTh;
    k = max((_e66 - _e68), 0f);
    let _e71 = k;
    let _e72 = k;
    let _e74 = k;
    k = ((_e71 * _e72) / (_e74 + 0.6f));
    let _e77 = c;
    let _e78 = k;
    let _e79 = l;
    let _e82 = (_e77 * (_e78 / max(_e79, 0.0001f)));
    o = vec4<f32>(_e82.x, _e82.y, _e82.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
