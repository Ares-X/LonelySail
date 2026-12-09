// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "sea mist depth resolve" (frag, GLSL sha256 92b872f3f131).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
}

@group(1) @binding(1) 
var uDepth_sampler: sampler;
@group(1) @binding(0) 
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uMistImage_sampler: sampler;
@group(1) @binding(3) 
var uMistImage_image: texture_2d<f32>;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;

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
    var size: vec2<f32>;
    var xy: vec2<f32>;
    var base: vec2<f32>;
    var sub: vec2<f32>;
    var z: f32;
    var param: vec2<f32>;
    var total: f32;
    var sum: vec4<f32>;
    var nearest: vec4<f32>;
    var difference: f32;
    var closestDepth: f32;
    var i: i32;
    var d_1: vec2<f32>;
    var uv_1: vec2<f32>;
    var zs: f32;
    var param_1: vec2<f32>;
    var gap: f32;
    var w: f32;
    var fracWeight: vec2<f32>;
    var mist: vec4<f32>;
    var path: f32;
    var amount: f32;

    let _e46 = textureDimensions(uMistImage_image, 0i);
    size = vec2<f32>(vec2<i32>(_e46));
    let _e49 = vUv_1;
    let _e50 = size;
    xy = ((_e49 * _e50) - vec2(0.5f));
    let _e54 = xy;
    base = floor(_e54);
    let _e56 = xy;
    sub = fract(_e56);
    let _e58 = vUv_1;
    param = _e58;
    let _e59 = forwardDepth_u0028_vf2_u003b((&param));
    z = min(1300f, _e59);
    total = 0f;
    sum = vec4<f32>(0f, 0f, 0f, 0f);
    nearest = vec4<f32>(0f, 0f, 0f, 0f);
    difference = 100000000f;
    closestDepth = 0f;
    i = 0i;
    loop {
        let _e61 = i;
        if (_e61 < 4i) {
            let _e63 = i;
            let _e66 = i;
            d_1 = vec2<f32>(f32((_e63 & 1i)), f32((_e66 >> bitcast<u32>(1i))));
            let _e71 = base;
            let _e72 = d_1;
            let _e76 = size;
            uv_1 = (((_e71 + _e72) + vec2(0.5f)) / _e76);
            let _e78 = uv_1;
            param_1 = _e78;
            let _e79 = forwardDepth_u0028_vf2_u003b((&param_1));
            zs = min(1300f, _e79);
            let _e81 = zs;
            let _e82 = z;
            gap = abs((_e81 - _e82));
            let _e85 = gap;
            let _e87 = z;
            let _e88 = zs;
            w = exp2((-(_e85) / max(0.45f, (0.055f * min(_e87, _e88)))));
            let _e94 = sub;
            let _e97 = sub;
            let _e98 = d_1;
            fracWeight = mix((vec2(1f) - _e94), _e97, _e98);
            let _e101 = fracWeight[0u];
            let _e103 = fracWeight[1u];
            let _e105 = w;
            w = (_e105 * (_e101 * _e103));
            let _e107 = uv_1;
            let _e108 = textureSample(uMistImage_image, uMistImage_sampler, _e107);
            mist = _e108;
            let _e109 = w;
            let _e110 = mist;
            let _e112 = sum;
            sum = (_e112 + (_e110 * _e109));
            let _e114 = w;
            let _e115 = total;
            total = (_e115 + _e114);
            let _e117 = gap;
            let _e118 = difference;
            if (_e117 < _e118) {
                let _e120 = mist;
                nearest = _e120;
                let _e121 = zs;
                closestDepth = _e121;
                let _e122 = gap;
                difference = _e122;
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e123 = i;
            i = (_e123 + 1i);
        }
    }
    let _e125 = total;
    if (_e125 > 0.004f) {
        let _e127 = sum;
        let _e128 = total;
        o = (_e127 / vec4(_e128));
        return;
    }
    let _e131 = z;
    let _e132 = closestDepth;
    path = min((_e131 / max(_e132, 0.1f)), 2f);
    let _e136 = z;
    let _e137 = closestDepth;
    if (_e136 < _e137) {
        let _e139 = z;
        let _e141 = path;
        path = (_e141 * smoothstep(2f, 22f, _e139));
    }
    let _e144 = nearest[3u];
    let _e147 = path;
    amount = (1f - pow(max((1f - _e144), 0.001f), _e147));
    let _e150 = nearest;
    let _e152 = amount;
    let _e155 = nearest[3u];
    let _e158 = ((_e150.xyz * _e152) / vec3(max(0.0001f, _e155)));
    let _e159 = amount;
    o = vec4<f32>(_e158.x, _e158.y, _e158.z, _e159);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
