// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "pine mist sunlight" (frag, GLSL sha256 d21285a9331d).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLight: vec3<f32>,
}

var<private> vUv_1: vec2<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) 
var uPineHeights_sampler: sampler;
@group(1) @binding(0) 
var uPineHeights_image: texture_2d<f32>;
var<private> o: vec4<f32>;

fn main_1() {
    var off: vec2<f32>;
    var sun: vec2<f32>;
    var nearDist: f32;
    var across: f32;
    var chord: f32;
    var start: f32;
    var end: f32;
    var skyline: vec2<f32>;
    var slope: f32;
    var j: i32;
    var t: f32;
    var heights: vec2<f32>;

    let _e31 = vUv_1;
    off = ((_e31 - vec2(0.5f)) * 480f);
    let _e36 = unnamed.uLight;
    sun = normalize(_e36.xz);
    let _e39 = off;
    let _e40 = sun;
    nearDist = -(dot(_e39, _e40));
    let _e43 = off;
    let _e45 = sun[1u];
    let _e48 = sun[0u];
    across = dot(_e43, vec2<f32>(-(_e45), _e48));
    let _e51 = across;
    let _e52 = across;
    chord = sqrt(max(0f, (12100f - (_e51 * _e52))));
    let _e57 = nearDist;
    let _e58 = chord;
    start = max(0f, (_e57 - _e58));
    let _e61 = nearDist;
    let _e62 = chord;
    end = (_e61 + _e62);
    skyline = vec2<f32>(0f, 0f);
    let _e64 = end;
    let _e65 = start;
    if (_e64 > _e65) {
        let _e69 = unnamed.uLight[1u];
        let _e71 = unnamed.uLight;
        slope = (_e69 / length(_e71.xz));
        j = 0i;
        loop {
            let _e75 = j;
            if (_e75 < 40i) {
                let _e77 = start;
                let _e78 = end;
                let _e79 = j;
                t = mix(_e77, _e78, ((f32(_e79) + 0.5f) / 40f));
                let _e84 = off;
                let _e85 = sun;
                let _e86 = t;
                let _e93 = textureSample(uPineHeights_image, uPineHeights_sampler, (((_e84 + (_e85 * _e86)) / vec2(256f)) + vec2(0.5f)));
                heights = _e93.xy;
                let _e95 = skyline;
                let _e96 = heights;
                let _e97 = t;
                let _e98 = slope;
                skyline = max(_e95, (_e96 - vec2(((_e97 * _e98) / 63.75f))));
                continue;
            } else {
                break;
            }
            continuing {
                let _e104 = j;
                j = (_e104 + 1i);
            }
        }
    }
    let _e106 = skyline;
    o = vec4<f32>(_e106.x, _e106.y, 0f, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
