// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "retinal adaptation" (frag, GLSL sha256 69504bc4bab8).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
@group(1) @binding(1) 
var uScene_sampler: sampler;
@group(1) @binding(0) 
var uScene_image: texture_2d<f32>;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;

fn main_1() {
    var mean: vec3<f32>;
    var j: i32;
    var i: i32;
    var offset: vec2<f32>;
    var luminance: f32;

    mean = vec3<f32>(0f, 0f, 0f);
    j = 0i;
    loop {
        let _e22 = j;
        if (_e22 < 4i) {
            i = 0i;
            loop {
                let _e24 = i;
                if (_e24 < 4i) {
                    let _e26 = i;
                    let _e28 = j;
                    offset = ((vec2<f32>(f32(_e26), f32(_e28)) - vec2(1.5f)) / vec2<f32>(768f, 512f));
                    let _e34 = vUv_1;
                    let _e35 = offset;
                    let _e37 = textureSample(uScene_image, uScene_sampler, (_e34 + _e35));
                    let _e39 = mean;
                    mean = (_e39 + _e37.xyz);
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e41 = i;
                    i = (_e41 + 1i);
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e43 = j;
            j = (_e43 + 1i);
        }
    }
    let _e45 = mean;
    luminance = (dot(_e45, vec3<f32>(0.2126f, 0.7152f, 0.0722f)) / 16f);
    let _e48 = luminance;
    o = vec4<f32>(clamp((0.75f + (log2((0.003f + _e48)) / 12f)), 0f, 1f), 0f, 0f, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
