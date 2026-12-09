// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "flying fish" (frag, GLSL sha256 ae4e5e3e5ea6).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uSun: vec3<f32>,
    uDirect: vec3<f32>,
    uAmbient: vec3<f32>,
    uMoon: vec3<f32>,
    uMoonlight: vec3<f32>,
    uFog: vec3<f32>,
    uDensity: f32,
    uMirrorPass: f32,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vP_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vFin_1: f32;
var<private> vC_1: vec3<f32>;
var<private> o: vec4<f32>;

fn main_1() {
    var V: vec3<f32>;
    var N: vec3<f32>;
    var edge: f32;
    var sun: f32;
    var glint: f32;
    var glintMoon: f32;
    var col: vec3<f32>;
    var haze: f32;
    var phi_30_: bool;

    let _e32 = unnamed.uMirrorPass;
    let _e33 = (_e32 > 0.5f);
    phi_30_ = _e33;
    if _e33 {
        let _e35 = vP_1[1u];
        phi_30_ = (_e35 < 0f);
    }
    let _e38 = phi_30_;
    if _e38 {
        discard;
    }
    let _e40 = unnamed.uEye;
    let _e41 = vP_1;
    V = normalize((_e40 - _e41));
    let _e44 = vN_1;
    N = normalize(_e44);
    let _e46 = N;
    let _e47 = V;
    if (dot(_e46, _e47) < 0f) {
        let _e50 = N;
        N = -(_e50);
    }
    let _e52 = N;
    let _e53 = V;
    let _e57 = N;
    let _e58 = V;
    edge = ((1f - max(0f, dot(_e52, _e53))) * (1f - max(0f, dot(_e57, _e58))));
    let _e63 = N;
    let _e65 = unnamed.uSun;
    let _e68 = vFin_1;
    let _e70 = N;
    let _e72 = unnamed.uSun;
    sun = (max(0f, dot(_e63, _e65)) + ((0.25f * _e68) * max(0f, -(dot(_e70, _e72)))));
    let _e78 = N;
    let _e79 = V;
    let _e81 = unnamed.uSun;
    let _e86 = vFin_1;
    glint = pow(max(0f, dot(_e78, normalize((_e79 + _e81)))), mix(18f, 42f, _e86));
    let _e89 = N;
    let _e90 = V;
    let _e92 = unnamed.uMoon;
    glintMoon = pow(max(0f, dot(_e89, normalize((_e90 + _e92)))), 22f);
    let _e98 = vC_1;
    let _e100 = unnamed.uAmbient;
    let _e101 = edge;
    let _e106 = unnamed.uDirect;
    let _e107 = sun;
    let _e113 = unnamed.uMoonlight;
    let _e114 = N;
    let _e116 = unnamed.uMoon;
    col = (_e98 * (((_e100 * (0.68f + (0.47f * _e101))) + (_e106 * (0.054f + (0.43f * _e107)))) + (_e113 * (0.14f + (0.6f * abs(dot(_e114, _e116)))))));
    let _e124 = vFin_1;
    let _e127 = glint;
    let _e130 = unnamed.uDirect;
    let _e133 = unnamed.uMoonlight;
    let _e135 = glintMoon;
    let _e138 = col;
    col = (_e138 + ((_e130 * ((0.08f + (0.37f * _e124)) * _e127)) + ((_e133 * 0.63f) * _e135)));
    let _e141 = unnamed.uDensity;
    let _e143 = vP_1;
    let _e145 = unnamed.uEye;
    haze = (1f - exp((-(_e141) * length((_e143 - _e145)))));
    let _e151 = col;
    let _e153 = unnamed.uFog;
    let _e154 = haze;
    let _e156 = mix(_e151, _e153, vec3(_e154));
    o = vec4<f32>(_e156.x, _e156.y, _e156.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(3) vFin: f32, @location(2) vC: vec3<f32>) -> @location(0) vec4<f32> {
    vP_1 = vP;
    vN_1 = vN;
    vFin_1 = vFin;
    vC_1 = vC;
    main_1();
    let _e9 = o;
    return _e9;
}
