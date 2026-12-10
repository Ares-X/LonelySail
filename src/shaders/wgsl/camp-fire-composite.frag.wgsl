// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "camp fire composite" (frag, GLSL sha256 d9fd3263237c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRect: vec4<f32>,
    uSize: vec2<f32>,
}

@group(1) @binding(1) 
var uDepth_sampler: sampler;
@group(1) @binding(0) 
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;
@group(1) @binding(3) 
var uFireImage_image: texture_2d<f32>;

fn forwardDepth_u0028_vf2_u003b(uv: ptr<function, vec2<f32>>) -> f32 {
    var d: f32;

    let _e10 = (*uv);
    let _e11 = textureSample(uDepth_image, uDepth_sampler, _e10);
    d = _e11.x;
    let _e15 = unnamed.uProjZ[1u];
    let _e16 = d;
    let _e21 = unnamed.uProjZ[0u];
    return (_e15 / min(-0.000001f, (((2f * _e16) - 1f) + _e21)));
}

fn main_1() {
    var pixel: vec2<f32>;
    var base: vec2<f32>;
    var f: vec2<f32>;
    var z: f32;
    var param: vec2<f32>;
    var total: f32;
    var i: i32;
    var corner: vec2<f32>;
    var q: vec2<f32>;
    var nearZ: f32;
    var param_1: vec2<f32>;
    var weights: vec2<f32>;
    var w: f32;

    let _e29 = vUv_1;
    let _e31 = unnamed.uSize;
    pixel = ((_e29 * _e31) - vec2(0.5f));
    let _e35 = pixel;
    base = floor(_e35);
    let _e37 = pixel;
    f = fract(_e37);
    let _e40 = unnamed.uRect;
    let _e42 = vUv_1;
    let _e44 = unnamed.uRect;
    param = (_e40.xy + (_e42 * _e44.zw));
    let _e48 = forwardDepth_u0028_vf2_u003b((&param));
    z = _e48;
    total = 0f;
    o = vec4<f32>(0f, 0f, 0f, 0f);
    i = 0i;
    loop {
        let _e49 = i;
        if (_e49 < 4i) {
            let _e51 = i;
            let _e54 = i;
            corner = vec2<f32>(f32((_e51 & 1i)), f32((_e54 >> bitcast<u32>(1i))));
            let _e59 = base;
            let _e60 = corner;
            let _e63 = unnamed.uSize;
            q = clamp((_e59 + _e60), vec2<f32>(0f, 0f), (_e63 - vec2(1f)));
            let _e68 = unnamed.uRect;
            let _e70 = q;
            let _e74 = unnamed.uSize;
            let _e77 = unnamed.uRect;
            param_1 = (_e68.xy + (((_e70 + vec2(0.5f)) / _e74) * _e77.zw));
            let _e81 = forwardDepth_u0028_vf2_u003b((&param_1));
            nearZ = _e81;
            let _e82 = f;
            let _e85 = f;
            let _e86 = corner;
            weights = mix((vec2(1f) - _e82), _e85, _e86);
            let _e89 = weights[0u];
            let _e91 = weights[1u];
            let _e93 = nearZ;
            let _e94 = z;
            w = ((_e89 * _e91) / (1f + (abs((_e93 - _e94)) * 80f)));
            let _e100 = q;
            let _e102 = textureLoad(uFireImage_image, vec2<i32>(_e100), 0i);
            let _e103 = w;
            let _e105 = o;
            o = (_e105 + (_e102 * _e103));
            let _e107 = w;
            let _e108 = total;
            total = (_e108 + _e107);
            continue;
        } else {
            break;
        }
        continuing {
            let _e110 = i;
            i = (_e110 + 1i);
        }
    }
    let _e112 = total;
    let _e114 = o;
    o = (_e114 / vec4(max(_e112, 0.00001f)));
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
