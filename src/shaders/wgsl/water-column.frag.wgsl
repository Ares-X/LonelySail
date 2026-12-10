// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "water column" (frag, GLSL sha256 259471998989).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uInvVP: mat4x4<f32>,
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uCamPos: vec3<f32>,
    uT: f32,
    uDay: f32,
    uElderWeather: f32,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @builtin(frag_depth) member_1: f32,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;
var<private> gl_FragDepth: f32 = 0f;

fn trenchTube_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b(ro: ptr<function, vec3<f32>>, rd: ptr<function, vec3<f32>>, a: ptr<function, vec3<f32>>, b: ptr<function, vec3<f32>>, radius: ptr<function, f32>) -> vec2<f32> {
    var axis: vec3<f32>;
    var w: vec3<f32>;
    var ad: f32;
    var aa: f32;
    var dw: f32;
    var u: f32;
    var t: f32;
    var offset: vec3<f32>;
    var chord2_: f32;
    var chord: f32;

    let _e20 = (*b);
    let _e21 = (*a);
    axis = (_e20 - _e21);
    let _e23 = (*ro);
    let _e24 = (*a);
    w = (_e23 - _e24);
    let _e26 = axis;
    let _e27 = (*rd);
    ad = dot(_e26, _e27);
    let _e29 = axis;
    let _e30 = axis;
    aa = dot(_e29, _e30);
    let _e32 = (*rd);
    let _e33 = w;
    dw = dot(_e32, _e33);
    let _e35 = axis;
    let _e36 = w;
    let _e38 = ad;
    let _e39 = dw;
    let _e42 = aa;
    let _e43 = ad;
    let _e44 = ad;
    u = clamp(((dot(_e35, _e36) - (_e38 * _e39)) / max(0.0001f, (_e42 - (_e43 * _e44)))), 0f, 1f);
    let _e50 = u;
    let _e51 = ad;
    let _e53 = dw;
    t = ((_e50 * _e51) - _e53);
    let _e55 = w;
    let _e56 = (*rd);
    let _e57 = t;
    let _e60 = axis;
    let _e61 = u;
    offset = ((_e55 + (_e56 * _e57)) - (_e60 * _e61));
    let _e64 = (*radius);
    let _e65 = (*radius);
    let _e67 = offset;
    let _e68 = offset;
    chord2_ = ((_e64 * _e65) - dot(_e67, _e68));
    let _e71 = t;
    let _e73 = chord2_;
    if ((_e71 <= 0f) || (_e73 <= 0f)) {
        return vec2<f32>(10000f, 0f);
    }
    let _e76 = chord2_;
    chord = sqrt(_e76);
    let _e78 = t;
    let _e79 = chord;
    let _e80 = ad;
    let _e81 = ad;
    let _e83 = aa;
    let _e90 = chord;
    let _e91 = (*radius);
    return vec2<f32>((_e78 - (_e79 / sqrt(max(0.12f, (1f - ((_e80 * _e81) / _e83)))))), (_e90 / _e91));
}

fn trenchLimb_u0028_f1_u003b_f1_u003b(x: ptr<function, f32>, time: ptr<function, f32>) -> vec3<f32> {
    let _e11 = (*x);
    let _e12 = (*x);
    let _e15 = (*x);
    let _e17 = (*time);
    let _e23 = (*x);
    let _e25 = (*time);
    return vec3<f32>(_e11, ((-14.3f + (0.51f * _e12)) + (1.04f * sin(((_e15 * 0.28f) - (_e17 * 0.12f))))), (-29.3f + (0.91f * sin(((0.21f * _e23) - (_e25 * 0.09f))))));
}

fn trenchWave_u0028_vf2_u003b_f1_u003b(uv: ptr<function, vec2<f32>>, time_1: ptr<function, f32>) -> f32 {
    let _e23 = (*uv)[1u];
    let _e25 = (*time_1);
    let _e30 = (*uv)[0u];
    let _e32 = (*time_1);
    let _e38 = (*uv);
    (*uv) = (_e38 + (vec2<f32>(sin(((_e23 * 0.54f) + (_e25 * 0.21f))), sin(((_e30 * 0.69f) - (_e32 * 0.18f)))) * 0.42f));
    let _e41 = (*uv)[0u];
    let _e44 = (*uv)[1u];
    let _e47 = (*time_1);
    let _e53 = (*uv)[0u];
    let _e56 = (*uv)[1u];
    let _e59 = (*time_1);
    let _e66 = (*uv)[0u];
    let _e69 = (*uv)[1u];
    let _e72 = (*time_1);
    let _e79 = (*uv)[0u];
    let _e82 = (*uv)[1u];
    let _e85 = (*time_1);
    return ((((0.47f * sin((((0.91f * _e41) + (0.42f * _e44)) + (_e47 * 0.65f)))) + (0.26f * sin((((-1.1f * _e53) + (1.67f * _e56)) - (_e59 * 0.91f))))) + (0.15f * sin((((2.53f * _e66) + (0.98f * _e69)) + (_e72 * 0.98f))))) + (0.12f * sin((((-2.09f * _e79) + (3.47f * _e82)) - (_e85 * 1.2f)))));
}

fn trenchHash_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> f32 {
    var q: vec3<f32>;

    let _e7 = (*p);
    q = fract((_e7.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1137f)));
    let _e11 = q;
    let _e12 = q;
    let _e17 = q;
    q = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(19.19f)))));
    let _e21 = q[0u];
    let _e23 = q[1u];
    let _e26 = q[2u];
    return fract(((_e21 + _e23) * _e26));
}

fn trenchNoise_u0028_vf2_u003b(p_1: ptr<function, vec2<f32>>) -> f32 {
    var i: vec2<f32>;
    var f: vec2<f32>;
    var param: vec2<f32>;
    var param_1: vec2<f32>;
    var param_2: vec2<f32>;
    var param_3: vec2<f32>;

    let _e14 = (*p_1);
    i = floor(_e14);
    let _e16 = (*p_1);
    f = fract(_e16);
    let _e18 = f;
    let _e19 = f;
    let _e21 = f;
    f = ((_e18 * _e19) * (vec2(3f) - (_e21 * 2f)));
    let _e26 = i;
    param = _e26;
    let _e27 = trenchHash_u0028_vf2_u003b((&param));
    let _e28 = i;
    param_1 = (_e28 + vec2<f32>(1f, 0f));
    let _e30 = trenchHash_u0028_vf2_u003b((&param_1));
    let _e32 = f[0u];
    let _e34 = i;
    param_2 = (_e34 + vec2<f32>(0f, 1f));
    let _e36 = trenchHash_u0028_vf2_u003b((&param_2));
    let _e37 = i;
    param_3 = (_e37 + vec2(1f));
    let _e40 = trenchHash_u0028_vf2_u003b((&param_3));
    let _e42 = f[0u];
    let _e45 = f[1u];
    return mix(mix(_e27, _e30, _e32), mix(_e36, _e40, _e42), _e45);
}

fn trenchShelf_u0028_vf2_u003b(p_2: ptr<function, vec2<f32>>) -> f32 {
    var along: f32;
    var slips: f32;
    var param_4: vec2<f32>;
    var param_5: vec2<f32>;
    var dip: f32;
    var a_1: f32;
    var b_1: f32;
    var burial: f32;
    var param_6: vec2<f32>;
    var end: f32;
    var deposit: f32;

    let _e48 = (*p_2)[1u];
    if (_e48 <= -15f) {
        return 0f;
    }
    let _e51 = (*p_2)[1u];
    let _e53 = (*p_2)[0u];
    along = (_e51 - (0.32f * _e53));
    let _e56 = along;
    param_4 = vec2<f32>((0.34f * _e56), 6f);
    let _e59 = trenchNoise_u0028_vf2_u003b((&param_4));
    let _e60 = (*p_2);
    param_5 = (_e60 * 0.78f);
    let _e62 = trenchNoise_u0028_vf2_u003b((&param_5));
    slips = (_e59 + (0.44f * _e62));
    let _e66 = (*p_2)[0u];
    let _e68 = (*p_2)[1u];
    dip = (_e66 + (0.61f * _e68));
    let _e71 = dip;
    let _e73 = along;
    let _e78 = slips;
    a_1 = (1f - smoothstep(-0.23f, 0.16f, (((_e71 + 1.16f) + (0.28f * sin((0.43f * _e73)))) + (1.04f * (_e78 - 0.72f)))));
    let _e84 = dip;
    let _e86 = along;
    let _e92 = slips;
    b_1 = (1f - smoothstep(-0.2f, 0.39f, (((_e84 + 7.4f) + (0.74f * sin(((0.22f * _e86) - 0.6f)))) + (1.31f * (_e92 - 0.72f)))));
    let _e98 = (*p_2);
    param_6 = (_e98 * vec2<f32>(0.21f, 0.31f));
    let _e100 = trenchNoise_u0028_vf2_u003b((&param_6));
    burial = _e100;
    let _e102 = (*p_2)[1u];
    end = smoothstep(-15f, -9f, _e102);
    let _e104 = burial;
    let _e105 = along;
    deposit = smoothstep(0.23f, 0.77f, (_e104 + (0.13f * sin((0.23f * _e105)))));
    let _e111 = end;
    let _e112 = a_1;
    let _e113 = slips;
    let _e117 = b_1;
    let _e118 = deposit;
    let _e124 = deposit;
    return ((_e111 * ((_e112 * (0.22f + (0.4f * _e113))) + (_e117 * (0.08f + (0.36f * _e118))))) * (0.76f + (0.24f * _e124)));
}

fn trenchSunGate_u0028_vf3_u003b_f1_u003b(p_3: ptr<function, vec3<f32>>, t_1: ptr<function, f32>) -> f32 {
    var lightUV: vec2<f32>;
    var s: f32;
    var shoulder: f32;
    var lobe: f32;
    var thread: f32;
    var narrow: f32;
    var aperture: f32;
    var ripple: f32;
    var param_7: vec2<f32>;
    var param_8: f32;
    var filament: f32;
    var param_9: vec2<f32>;

    let _e50 = (*p_3);
    let _e53 = (*p_3)[1u];
    lightUV = (_e50.xz + (vec2<f32>(0.57f, -0.17f) * _e53));
    let _e57 = lightUV[0u];
    let _e59 = lightUV[1u];
    let _e63 = lightUV[1u];
    let _e65 = (*t_1);
    s = ((_e57 + (0.11f * _e59)) + (0.37f * sin(((_e63 * 0.29f) + (_e65 * 0.17f)))));
    let _e72 = lightUV[1u];
    let _e76 = lightUV[1u];
    shoulder = exp(((-0.02f * (_e72 - 1.2f)) * (_e76 - 1.2f)));
    let _e80 = s;
    let _e83 = s;
    let _e87 = s;
    let _e90 = s;
    let _e96 = s;
    let _e99 = s;
    lobe = ((exp(((-0.42f * (_e80 + 13.8f)) * (_e83 + 13.8f))) + (0.79f * exp(((-1.28f * (_e87 + 8.4f)) * (_e90 + 8.4f))))) + (0.51f * exp(((-1.04f * (_e96 + 18.9f)) * (_e99 + 18.9f)))));
    let _e105 = s;
    let _e108 = lightUV[1u];
    thread = ((_e105 + 13.1f) + (0.22f * _e108));
    let _e111 = thread;
    let _e113 = thread;
    let _e116 = lightUV[1u];
    let _e120 = lightUV[1u];
    narrow = exp((((-1.08f * _e111) * _e113) - ((0.043f * (_e116 + 5f)) * (_e120 + 5f))));
    let _e125 = lobe;
    let _e126 = shoulder;
    let _e130 = narrow;
    aperture = ((_e125 * (0.14f + (0.86f * _e126))) + (1.23f * _e130));
    let _e133 = aperture;
    if (_e133 < 0.00001f) {
        return 0f;
    }
    let _e135 = lightUV;
    let _e137 = (*t_1);
    param_7 = (_e135 * 0.45f);
    param_8 = (_e137 * 0.39f);
    let _e139 = trenchWave_u0028_vf2_u003b_f1_u003b((&param_7), (&param_8));
    let _e140 = lightUV;
    let _e142 = (*t_1);
    ripple = (_e139 + (0.29f * sin((dot(_e140, vec2<f32>(0.46f, 0.73f)) - (0.23f * _e142)))));
    let _e148 = ripple;
    let _e150 = ripple;
    filament = exp(((-21f * _e148) * _e150));
    let _e153 = aperture;
    let _e154 = filament;
    let _e158 = lightUV;
    let _e160 = (*t_1);
    param_9 = ((_e158 * 0.45f) + vec2((_e160 * 0.023f)));
    let _e164 = trenchNoise_u0028_vf2_u003b((&param_9));
    return ((_e153 * (0.39f + (1.3f * _e154))) * (0.59f + (0.41f * _e164)));
}

fn trenchCaustic_u0028_vf2_u003b_f1_u003b(uv_1: ptr<function, vec2<f32>>, time_2: ptr<function, f32>) -> f32 {
    var a_2: f32;
    var param_10: vec2<f32>;
    var param_11: f32;
    var b_2: f32;
    var param_12: vec2<f32>;
    var param_13: f32;
    var ridge: f32;

    let _e19 = (*uv_1);
    param_10 = _e19;
    let _e20 = (*time_2);
    param_11 = _e20;
    let _e21 = trenchWave_u0028_vf2_u003b_f1_u003b((&param_10), (&param_11));
    a_2 = _e21;
    let _e22 = (*uv_1);
    let _e25 = (*time_2);
    param_12 = ((_e22 * 1.31f) + vec2<f32>(2.4f, 7.1f));
    param_13 = (_e25 * 0.84f);
    let _e27 = trenchWave_u0028_vf2_u003b_f1_u003b((&param_12), (&param_13));
    b_2 = _e27;
    let _e28 = a_2;
    let _e29 = b_2;
    ridge = abs(((_e28 + (0.42f * _e29)) - 0.11f));
    let _e34 = ridge;
    let _e36 = ridge;
    let _e40 = b_2;
    return (exp(((-(_e34) * _e36) * 160f)) * (0.36f + (0.64f * smoothstep(-0.35f, 0.65f, _e40))));
}

fn trenchClast_u0028_vf2_u003b_f1_u003b(p_4: ptr<function, vec2<f32>>, seed: ptr<function, f32>) -> f32 {
    var cell: vec2<f32>;
    var f_1: vec2<f32>;
    var size: f32;
    var param_14: vec2<f32>;
    var turn: f32;
    var param_15: vec2<f32>;
    var param_16: vec2<f32>;
    var param_17: vec2<f32>;
    var q_1: vec2<f32>;
    var d: f32;
    var crown: f32;

    let _e36 = (*p_4);
    cell = floor(_e36);
    let _e38 = (*p_4);
    f_1 = (fract(_e38) - vec2(0.5f));
    let _e42 = cell;
    let _e43 = (*seed);
    param_14 = (_e42 + vec2(_e43));
    let _e46 = trenchHash_u0028_vf2_u003b((&param_14));
    size = _e46;
    let _e47 = size;
    if (_e47 <= 0.36f) {
        return 0f;
    }
    let _e49 = cell;
    let _e50 = (*seed);
    param_15 = ((_e49 + vec2(_e50)) + vec2(17f));
    let _e55 = trenchHash_u0028_vf2_u003b((&param_15));
    turn = (6.28f * _e55);
    let _e57 = cell;
    param_16 = _e57;
    let _e58 = trenchHash_u0028_vf2_u003b((&param_16));
    let _e59 = cell;
    param_17 = (_e59 + vec2(57f));
    let _e62 = trenchHash_u0028_vf2_u003b((&param_17));
    let _e67 = f_1;
    f_1 = (_e67 + ((vec2<f32>(_e58, _e62) - vec2(0.5f)) * 0.46f));
    let _e69 = turn;
    let _e71 = turn;
    let _e73 = turn;
    let _e76 = turn;
    let _e81 = f_1;
    q_1 = (mat2x2<f32>(vec2<f32>(cos(_e69), sin(_e71)), vec2<f32>(-(sin(_e73)), cos(_e76))) * _e81);
    let _e83 = size;
    let _e87 = q_1[1u];
    q_1[1u] = (_e87 * (1.31f + (0.62f * _e83)));
    let _e91 = q_1[0u];
    let _e93 = q_1[1u];
    let _e98 = q_1[1u];
    let _e100 = q_1[0u];
    let _e105 = q_1[0u];
    let _e107 = q_1[1u];
    let _e113 = size;
    d = (max(abs((_e91 + (0.24f * _e93))), max(abs((_e98 - (0.21f * _e100))), (0.72f * abs((_e105 - _e107))))) / (0.1f + (0.14f * _e113)));
    let _e118 = q_1[0u];
    let _e122 = q_1[1u];
    let _e125 = d;
    let _e128 = d;
    let _e130 = d;
    crown = min(((0.88f - (0.82f * _e118)) - (0.33f * _e122)), ((1f - (0.68f * _e125)) - ((0.32f * _e128) * _e130)));
    let _e134 = size;
    let _e136 = crown;
    return (smoothstep(0.36f, 0.91f, _e134) * max(0f, _e136));
}

fn trenchPebble_u0028_vf2_u003b(p_5: ptr<function, vec2<f32>>) -> f32 {
    var cobbles: f32;
    var param_18: vec2<f32>;
    var param_19: f32;
    var gravel: f32;
    var param_20: vec2<f32>;
    var param_21: f32;

    let _e15 = (*p_5);
    param_18 = ((_e15 * 0.24f) + vec2(5.13f));
    param_19 = 13f;
    let _e19 = trenchClast_u0028_vf2_u003b_f1_u003b((&param_18), (&param_19));
    cobbles = _e19;
    let _e20 = (*p_5);
    param_20 = ((mat2x2<f32>(vec2<f32>(0.85f, 0.53f), vec2<f32>(-0.53f, 0.85f)) * _e20) * 0.77f);
    param_21 = 42f;
    let _e23 = trenchClast_u0028_vf2_u003b_f1_u003b((&param_20), (&param_21));
    gravel = _e23;
    let _e24 = cobbles;
    let _e26 = gravel;
    return ((0.54f * _e24) + (0.13f * _e26));
}

fn trenchCleavage_u0028_vf2_u003b(uv_2: ptr<function, vec2<f32>>) -> f32 {
    var p_6: vec2<f32>;
    var slip: f32;
    var param_22: vec2<f32>;
    var a_3: f32;
    var b_3: f32;
    var param_23: vec2<f32>;
    var param_24: vec2<f32>;
    var param_25: vec2<f32>;

    let _e27 = (*uv_2);
    p_6 = (mat2x2<f32>(vec2<f32>(0.85f, 0.53f), vec2<f32>(-0.53f, 0.85f)) * _e27);
    let _e29 = p_6;
    param_22 = (_e29 * 0.56f);
    let _e31 = trenchNoise_u0028_vf2_u003b((&param_22));
    slip = (_e31 * 0.74f);
    let _e34 = p_6[1u];
    let _e37 = p_6[0u];
    let _e40 = slip;
    a_3 = abs((fract((((0.83f * _e34) + (0.25f * _e37)) + _e40)) - 0.5f));
    let _e46 = p_6[0u];
    let _e49 = p_6[1u];
    let _e52 = p_6;
    param_23 = (_e52 * 0.84f);
    let _e54 = trenchNoise_u0028_vf2_u003b((&param_23));
    b_3 = abs((fract((((0.61f * _e46) - (0.22f * _e49)) + (0.63f * _e54))) - 0.5f));
    let _e60 = a_3;
    let _e62 = b_3;
    let _e64 = p_6;
    param_24 = (_e64 * 2.9f);
    let _e66 = trenchNoise_u0028_vf2_u003b((&param_24));
    let _e70 = p_6;
    param_25 = (_e70 * 3.9f);
    let _e72 = trenchNoise_u0028_vf2_u003b((&param_25));
    return ((min((_e60 * 1.8f), _e62) * (0.62f + (0.38f * _e66))) + (0.16f * _e72));
}

fn trenchFractal_u0028_vf2_u003b(uv_3: ptr<function, vec2<f32>>) -> f32 {
    var param_26: vec2<f32>;
    var param_27: vec2<f32>;
    var param_28: vec2<f32>;
    var param_29: vec2<f32>;

    let _e15 = (*uv_3);
    param_26 = _e15;
    let _e16 = trenchNoise_u0028_vf2_u003b((&param_26));
    let _e18 = (*uv_3);
    param_27 = ((_e18 * 2.11f) + vec2(13.2f));
    let _e22 = trenchNoise_u0028_vf2_u003b((&param_27));
    let _e25 = (*uv_3);
    param_28 = ((_e25 * 4.29f) - vec2(9.4f));
    let _e29 = trenchNoise_u0028_vf2_u003b((&param_28));
    let _e32 = (*uv_3);
    param_29 = ((_e32 * 9.1f) + vec2(3f));
    let _e36 = trenchNoise_u0028_vf2_u003b((&param_29));
    return ((((0.56f * _e16) + (0.27f * _e22)) + (0.12f * _e29)) + (0.05f * _e36));
}

fn trenchFloor_u0028_vf2_u003b(p_7: ptr<function, vec2<f32>>) -> f32 {
    var param_30: vec2<f32>;
    var param_31: vec2<f32>;
    var param_32: vec2<f32>;

    let _e15 = (*p_7)[0u];
    let _e19 = (*p_7)[1u];
    let _e22 = (*p_7)[0u];
    let _e28 = (*p_7);
    param_30 = (_e28 * 0.26f);
    let _e30 = trenchNoise_u0028_vf2_u003b((&param_30));
    let _e34 = (*p_7);
    param_31 = _e34;
    let _e35 = trenchShelf_u0028_vf2_u003b((&param_31));
    let _e37 = (*p_7);
    param_32 = _e37;
    let _e38 = trenchPebble_u0028_vf2_u003b((&param_32));
    return (((((-14.1f - (0.074f * _e15)) + (0.36f * sin(((0.15f * _e19) + (0.12f * _e22))))) + (0.58f * (_e30 - 0.5f))) + _e35) + _e38);
}

fn trenchBevel_u0028_f1_u003b_f1_u003b_f1_u003b(a_4: ptr<function, f32>, b_4: ptr<function, f32>, radius_1: ptr<function, f32>) -> f32 {
    var h: f32;

    let _e6 = (*radius_1);
    let _e7 = (*a_4);
    let _e8 = (*b_4);
    let _e13 = (*radius_1);
    h = (max((_e6 - abs((_e7 - _e8))), 0f) / _e13);
    let _e15 = (*a_4);
    let _e16 = (*b_4);
    let _e18 = (*radius_1);
    let _e20 = h;
    let _e22 = h;
    return (max(_e15, _e16) + (((0.25f * _e18) * _e20) * _e22));
}

fn trenchRock_u0028_vf3_u003b(p_8: ptr<function, vec3<f32>>) -> f32 {
    var back: f32;
    var center: f32;
    var width: f32;
    var leftSide: f32;
    var rightSide: f32;
    var front: f32;
    var bankClearance: f32;
    var uv_4: vec2<f32>;
    var bedding: f32;
    var param_33: vec2<f32>;
    var course: f32;
    var joint: f32;
    var param_34: vec2<f32>;
    var ledge: f32;
    var tip: f32;
    var erosion: f32;
    var param_35: vec2<f32>;
    var param_36: vec2<f32>;
    var shear: f32;
    var spur: f32;
    var left: f32;
    var param_37: vec2<f32>;
    var param_38: f32;
    var param_39: f32;
    var param_40: f32;
    var right: f32;
    var crown_1: vec2<f32>;
    var relief: f32;
    var param_41: vec2<f32>;
    var param_42: vec2<f32>;
    var cap: f32;
    var cut: f32;
    var rear: f32;
    var banks: f32;
    var param_43: f32;
    var param_44: f32;
    var param_45: f32;
    var param_46: f32;
    var param_47: f32;
    var param_48: f32;
    var param_49: f32;
    var param_50: f32;
    var param_51: f32;

    let _e133 = (*p_8)[2u];
    back = clamp(((-(_e133) + 9f) / 27f), 0f, 1f);
    let _e139 = (*p_8)[2u];
    let _e143 = (*p_8)[1u];
    let _e148 = (*p_8)[2u];
    center = (((5.4f - (0.17f * _e139)) + (0.48f * (_e143 + 12f))) + (1.15f * sin(((0.14f * _e148) + 0.7f))));
    let _e155 = (*p_8)[1u];
    let _e159 = back;
    width = mix(12.4f, (1.66f + (0.53f * smoothstep(-8f, -2f, _e155))), _e159);
    let _e162 = (*p_8)[0u];
    let _e163 = center;
    let _e165 = width;
    leftSide = ((_e162 - _e163) + _e165);
    let _e167 = center;
    let _e168 = width;
    let _e170 = back;
    let _e175 = (*p_8)[0u];
    rightSide = (((_e167 + _e168) - (2.6f * (1f - _e170))) - _e175);
    let _e178 = (*p_8)[2u];
    let _e181 = (*p_8)[0u];
    let _e185 = (*p_8)[1u];
    front = (((_e178 + 11.5f) + (0.27f * _e181)) - (0.24f * (_e185 + 8f)));
    let _e189 = leftSide;
    let _e191 = front;
    let _e194 = rightSide;
    bankClearance = min(max((_e189 - 5.1f), (_e191 - 3.1f)), (_e194 - 2.9f));
    let _e197 = bankClearance;
    if (_e197 > 2f) {
        let _e199 = bankClearance;
        return _e199;
    }
    let _e201 = (*p_8)[2u];
    let _e203 = (*p_8)[1u];
    let _e207 = (*p_8)[1u];
    let _e209 = (*p_8)[2u];
    uv_4 = vec2<f32>((_e201 + (0.34f * _e203)), (_e207 - (0.37f * _e209)));
    let _e214 = (*p_8)[1u];
    let _e217 = (*p_8)[0u];
    let _e221 = (*p_8)[2u];
    let _e224 = uv_4;
    param_33 = (_e224 * 0.14f);
    let _e226 = trenchNoise_u0028_vf2_u003b((&param_33));
    bedding = ((((0.34f * _e214) + (0.115f * _e217)) + (0.074f * _e221)) + (0.44f * _e226));
    let _e229 = bedding;
    course = fract(_e229);
    let _e232 = (*p_8)[2u];
    let _e235 = (*p_8)[0u];
    let _e238 = bedding;
    param_34 = vec2<f32>(((0.24f * _e232) + (0.13f * _e235)), floor(_e238));
    let _e241 = trenchNoise_u0028_vf2_u003b((&param_34));
    joint = _e241;
    let _e242 = course;
    let _e244 = course;
    let _e246 = joint;
    ledge = ((smoothstep(0.03f, 0.32f, _e242) - _e244) * (0.48f + (0.83f * _e246)));
    let _e251 = (*p_8)[0u];
    let _e254 = (*p_8)[2u];
    tip = (smoothstep(-5f, 5f, _e251) * smoothstep(8f, 18f, -(_e254)));
    let _e258 = uv_4;
    param_35 = (_e258 * 0.16f);
    let _e260 = trenchNoise_u0028_vf2_u003b((&param_35));
    let _e263 = uv_4;
    param_36 = (_e263 * 0.63f);
    let _e265 = trenchNoise_u0028_vf2_u003b((&param_36));
    erosion = ((2.65f * (_e260 - 0.5f)) + (0.53f * (_e265 - 0.5f)));
    let _e270 = (*p_8)[1u];
    let _e274 = (*p_8)[2u];
    shear = clamp(((0.22f * (_e270 + 8f)) - (0.077f * (_e274 + 18f))), -0.83f, 1.48f);
    let _e280 = (*p_8)[1u];
    let _e282 = (*p_8)[2u];
    let _e291 = (*p_8)[1u];
    let _e294 = (*p_8)[2u];
    let _e301 = (*p_8)[1u];
    let _e304 = (*p_8)[2u];
    spur = ((max(-0.62f, (1.19f - (0.66f * abs(((_e280 + (0.26f * _e282)) + 11.7f))))) + (0.43f * sin(((0.91f * _e291) + (0.24f * _e294))))) + (0.28f * sin(((0.41f * _e301) - (0.45f * _e304)))));
    let _e310 = leftSide;
    let _e311 = erosion;
    let _e313 = ledge;
    let _e314 = tip;
    let _e319 = tip;
    let _e320 = shear;
    let _e321 = spur;
    left = (((_e310 - _e311) - (_e313 * (1f - (0.93f * _e314)))) - (_e319 * (_e320 + _e321)));
    let _e325 = front;
    let _e327 = (*p_8)[0u];
    let _e332 = (*p_8);
    param_37 = (_e332.xy * 0.28f);
    let _e335 = trenchNoise_u0028_vf2_u003b((&param_37));
    let _e338 = ledge;
    let _e340 = tip;
    let _e344 = left;
    param_38 = _e344;
    param_39 = (((_e325 + (1.4f * sin((_e327 * 0.2f)))) + (1.83f * _e335)) - ((1.24f * _e338) * (1f - _e340)));
    param_40 = 0.71f;
    let _e345 = trenchBevel_u0028_f1_u003b_f1_u003b_f1_u003b((&param_38), (&param_39), (&param_40));
    left = _e345;
    let _e346 = rightSide;
    let _e347 = erosion;
    let _e349 = ledge;
    let _e350 = tip;
    right = ((_e346 - _e347) - (_e349 * (1f - (0.54f * _e350))));
    let _e356 = (*p_8)[0u];
    let _e358 = (*p_8)[2u];
    let _e362 = (*p_8)[2u];
    let _e364 = (*p_8)[0u];
    crown_1 = vec2<f32>((_e356 + (0.32f * _e358)), (_e362 - (0.16f * _e364)));
    let _e368 = crown_1;
    param_41 = (_e368 * vec2<f32>(0.19f, 0.28f));
    let _e370 = trenchNoise_u0028_vf2_u003b((&param_41));
    let _e371 = crown_1;
    param_42 = (_e371 * 0.73f);
    let _e373 = trenchNoise_u0028_vf2_u003b((&param_42));
    relief = (_e370 + (0.38f * _e373));
    let _e377 = (*p_8)[0u];
    let _e380 = (*p_8)[2u];
    let _e387 = (*p_8)[2u];
    let _e390 = (*p_8)[0u];
    let _e396 = relief;
    cap = min(-0.12f, (((-1.34f + (0.93f * sin(((0.15f * _e377) + (0.072f * _e380))))) + (0.48f * sin(((0.23f * _e387) - (0.08f * _e390))))) + (1.51f * (_e396 - 0.69f))));
    let _e402 = (*p_8)[0u];
    let _e406 = (*p_8)[0u];
    let _e411 = relief;
    let _e417 = (*p_8)[2u];
    cut = (clamp((((0.15f * (_e402 + 18f)) + (0.82f * sin((0.34f * _e406)))) + (1.05f * (0.68f - _e411))), 0f, 5.1f) * smoothstep(-24f, -10f, _e417));
    let _e421 = (*p_8)[2u];
    let _e425 = (*p_8)[0u];
    let _e430 = tip;
    let _e432 = (*p_8)[1u];
    let _e436 = (*p_8)[1u];
    let _e439 = (*p_8)[0u];
    rear = (((-(_e421) - 25f) + (1.4f * sin((0.21f * _e425)))) + (_e430 * ((0.23f * (_e432 + 9f)) + (0.64f * sin(((0.25f * _e436) + (0.17f * _e439)))))));
    let _e448 = (*p_8)[1u];
    let _e449 = cap;
    let _e451 = cut;
    let _e453 = left;
    param_43 = _e453;
    param_44 = ((_e448 - _e449) + _e451);
    param_45 = 1.05f;
    let _e454 = trenchBevel_u0028_f1_u003b_f1_u003b_f1_u003b((&param_43), (&param_44), (&param_45));
    let _e456 = (*p_8)[1u];
    let _e457 = cap;
    let _e459 = right;
    param_46 = _e459;
    param_47 = (_e456 - _e457);
    param_48 = 0.67f;
    let _e460 = trenchBevel_u0028_f1_u003b_f1_u003b_f1_u003b((&param_46), (&param_47), (&param_48));
    banks = min(_e454, _e460);
    let _e462 = banks;
    param_49 = _e462;
    let _e463 = rear;
    param_50 = _e463;
    param_51 = 0.71f;
    let _e464 = trenchBevel_u0028_f1_u003b_f1_u003b_f1_u003b((&param_49), (&param_50), (&param_51));
    let _e466 = (*p_8)[2u];
    let _e469 = (*p_8)[0u];
    return max(_e464, max((_e466 - 45f), (abs(_e469) - 46f)));
}

fn trenchBanks_u0028_vf3_u003b(p_9: ptr<function, vec3<f32>>) -> f32 {
    var bank: f32;
    var param_52: vec3<f32>;
    var strike: f32;
    var crest: f32;
    var param_53: vec2<f32>;
    var face: f32;
    var param_54: f32;
    var param_55: f32;
    var param_56: f32;

    let _e28 = (*p_9);
    param_52 = _e28;
    let _e29 = trenchRock_u0028_vf3_u003b((&param_52));
    bank = _e29;
    let _e31 = (*p_9)[2u];
    if (_e31 > -25f) {
        let _e33 = bank;
        return _e33;
    }
    let _e35 = (*p_9)[0u];
    let _e37 = (*p_9)[2u];
    strike = (_e35 + (0.28f * _e37));
    let _e40 = strike;
    let _e45 = strike;
    let _e48 = (*p_9)[2u];
    param_53 = vec2<f32>((0.22f * _e45), (0.12f * _e48));
    let _e51 = trenchNoise_u0028_vf2_u003b((&param_53));
    crest = ((-11.75f + (0.96f * sin((0.22f * _e40)))) + (1.62f * _e51));
    let _e55 = (*p_9)[2u];
    let _e58 = (*p_9)[0u];
    let _e63 = (*p_9)[1u];
    let _e67 = strike;
    face = ((((_e55 + 35.2f) + (0.19f * (_e58 - 9f))) + (0.41f * (_e63 + 11f))) + (1.2f * sin((0.31f * _e67))));
    let _e72 = bank;
    let _e74 = (*p_9)[1u];
    let _e75 = crest;
    let _e77 = face;
    param_54 = _e77;
    param_55 = (_e74 - _e75);
    param_56 = 0.47f;
    let _e78 = trenchBevel_u0028_f1_u003b_f1_u003b_f1_u003b((&param_54), (&param_55), (&param_56));
    return min(_e72, _e78);
}

fn trenchField_u0028_vf3_u003b(p_10: ptr<function, vec3<f32>>) -> f32 {
    var bedClearance: f32;
    var param_57: vec2<f32>;
    var param_58: vec3<f32>;

    let _e10 = (*p_10)[1u];
    let _e13 = (*p_10)[0u];
    bedClearance = ((_e10 + 11.15f) + (0.074f * _e13));
    let _e16 = bedClearance;
    if (_e16 < 1f) {
        let _e19 = (*p_10)[1u];
        let _e20 = (*p_10);
        param_57 = _e20.xz;
        let _e22 = trenchFloor_u0028_vf2_u003b((&param_57));
        bedClearance = (_e19 - _e22);
    }
    let _e24 = (*p_10);
    param_58 = _e24;
    let _e25 = trenchBanks_u0028_vf3_u003b((&param_58));
    let _e26 = bedClearance;
    return min(_e25, _e26);
}

fn trenchRadiance_u0028_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b(ro_1: ptr<function, vec3<f32>>, rd_1: ptr<function, vec3<f32>>, time_3: ptr<function, f32>, daylight: ptr<function, f32>, weather: ptr<function, f32>, visibility: ptr<function, f32>, travel: ptr<function, f32>) -> vec3<f32> {
    var day: f32;
    var storm: f32;
    var light: f32;
    var clear: f32;
    var deep: vec3<f32>;
    var surface: f32;
    var local: f32;
    var stop: f32;
    var first: f32;
    var hit: f32;
    var prev: f32;
    var t_2: f32;
    var i_1: i32;
    var clearance: f32;
    var param_59: vec3<f32>;
    var tolerance: f32;
    var lo: f32;
    var hi: f32;
    var j: i32;
    var m: f32;
    var param_60: vec3<f32>;
    var terminal: f32;
    var p_11: vec3<f32>;
    var exitLight: f32;
    var skyAccess: f32;
    var distant: vec3<f32>;
    var sillDistance: f32;
    var sill: vec3<f32>;
    var high: f32;
    var inlet: f32;
    var col: vec3<f32>;
    var e: vec2<f32>;
    var n: vec3<f32>;
    var param_61: vec3<f32>;
    var param_62: vec3<f32>;
    var param_63: vec3<f32>;
    var param_64: vec3<f32>;
    var param_65: vec3<f32>;
    var param_66: vec3<f32>;
    var rockDistance: f32;
    var param_67: vec3<f32>;
    var wall: bool;
    var param_68: vec2<f32>;
    var an: vec3<f32>;
    var uv_5: vec2<f32>;
    var local_1: vec2<f32>;
    var coarse: f32;
    var param_69: vec2<f32>;
    var fine: f32;
    var param_70: vec2<f32>;
    var pix: f32;
    var grain: f32;
    var param_71: vec2<f32>;
    var layers: f32;
    var joint_1: f32;
    var split: f32;
    var seams: f32;
    var fracture: f32;
    var param_72: vec2<f32>;
    var chips: f32;
    var param_73: vec2<f32>;
    var cutLight: f32;
    var param_74: vec2<f32>;
    var bedding_1: f32;
    var param_75: vec2<f32>;
    var damp: f32;
    var facet: f32;
    var bed: vec3<f32>;
    var fines: f32;
    var param_76: vec2<f32>;
    var grains: f32;
    var ripples: f32;
    var chip: f32;
    var param_77: vec2<f32>;
    var beamDepth: f32;
    var open: f32;
    var param_78: vec3<f32>;
    var incidence: f32;
    var param_79: vec2<f32>;
    var slant: f32;
    var param_80: vec2<f32>;
    var beam: f32;
    var tile: vec2<f32>;
    var cc: f32;
    var param_81: vec2<f32>;
    var param_82: f32;
    var opening: f32;
    var gate: f32;
    var param_83: vec3<f32>;
    var param_84: f32;
    var waterDepth: f32;
    var sunBeam: vec3<f32>;
    var lit: f32;
    var albedo: vec3<f32>;
    var bedding_2: f32;
    var param_85: vec2<f32>;
    var lip: f32;
    var param_86: vec2<f32>;
    var param_87: vec2<f32>;
    var bottomPath: f32;
    var transmittance: vec3<f32>;
    var haze: vec3<f32>;
    var apertureGlow: vec3<f32>;
    var recess: f32;
    var uv_6: vec2<f32>;
    var tide: vec2<f32>;
    var param_88: vec2<f32>;
    var param_89: vec2<f32>;
    var wave: f32;
    var param_90: vec2<f32>;
    var param_91: f32;
    var grad: vec2<f32>;
    var param_92: vec2<f32>;
    var param_93: f32;
    var param_94: vec2<f32>;
    var param_95: f32;
    var chopUV: vec2<f32>;
    var cap_1: vec2<f32>;
    var param_96: vec2<f32>;
    var param_97: vec2<f32>;
    var ruffles: vec2<f32>;
    var param_98: vec2<f32>;
    var param_99: vec2<f32>;
    var interfaceN: vec3<f32>;
    var cosI: f32;
    var skyWindow: f32;
    var glancing: f32;
    var pool: f32;
    var param_100: vec2<f32>;
    var glint: f32;
    var reflected: vec3<f32>;
    var interfaceColor: vec3<f32>;
    var haze_1: vec3<f32>;
    var transmitted: f32;
    var surfaceLight: vec3<f32>;
    var cycle: f32;
    var visit: f32;
    var closest: vec2<f32>;
    var a_5: vec3<f32>;
    var param_101: f32;
    var param_102: f32;
    var i_2: i32;
    var x_1: f32;
    var b_5: vec3<f32>;
    var param_103: f32;
    var param_104: f32;
    var slice: vec2<f32>;
    var param_105: vec3<f32>;
    var param_106: vec3<f32>;
    var param_107: vec3<f32>;
    var param_108: vec3<f32>;
    var param_109: f32;
    var shadow: f32;
    var stepM: f32;
    var shafts: f32;
    var k: i32;
    var along_1: f32;
    var q_2: vec3<f32>;
    var gate_1: f32;
    var param_110: vec3<f32>;
    var param_111: f32;
    var fines_1: f32;
    var param_112: vec2<f32>;
    var extinction: f32;
    var phi_1611_: bool;
    var phi_1637_: bool;
    var phi_1945_: bool;

    let _e396 = (*daylight);
    day = clamp(_e396, 0f, 1f);
    let _e398 = (*weather);
    storm = clamp(_e398, 0f, 1f);
    let _e400 = day;
    let _e401 = storm;
    light = (_e400 * mix(1f, 0.49f, _e401));
    let _e404 = storm;
    clear = (1f - _e404);
    let _e406 = light;
    deep = mix(vec3<f32>(0.001f, 0.006f, 0.007f), vec3<f32>(0.009f, 0.071f, 0.071f), vec3(_e406));
    let _e410 = (*rd_1)[1u];
    let _e411 = (_e410 > 0.002f);
    phi_1611_ = _e411;
    if _e411 {
        let _e413 = (*ro_1)[1u];
        phi_1611_ = (_e413 < 0f);
    }
    let _e416 = phi_1611_;
    if _e416 {
        let _e418 = (*ro_1)[1u];
        let _e421 = (*rd_1)[1u];
        local = (-(_e418) / _e421);
    } else {
        local = 10000f;
    }
    let _e423 = local;
    surface = _e423;
    let _e424 = surface;
    stop = min(83f, _e424);
    first = 0f;
    let _e427 = (*ro_1)[1u];
    let _e428 = (_e427 > 0.05f);
    phi_1637_ = _e428;
    if _e428 {
        let _e430 = (*rd_1)[1u];
        phi_1637_ = (_e430 < -0.002f);
    }
    let _e433 = phi_1637_;
    if _e433 {
        let _e435 = (*ro_1)[1u];
        let _e438 = (*rd_1)[1u];
        first = max(0f, ((0.05f - _e435) / _e438));
    }
    hit = 10000f;
    let _e441 = first;
    prev = _e441;
    let _e442 = first;
    let _e443 = stop;
    if (_e442 < _e443) {
        let _e445 = first;
        t_2 = _e445;
        i_1 = 0i;
        loop {
            let _e446 = i_1;
            if (_e446 < 124i) {
                let _e448 = (*ro_1);
                let _e449 = (*rd_1);
                let _e450 = t_2;
                param_59 = (_e448 + (_e449 * _e450));
                let _e453 = trenchField_u0028_vf3_u003b((&param_59));
                clearance = _e453;
                let _e454 = t_2;
                tolerance = (0.012f + (0.00036f * _e454));
                let _e457 = clearance;
                let _e458 = tolerance;
                if (_e457 < _e458) {
                    let _e460 = prev;
                    lo = _e460;
                    let _e461 = t_2;
                    hi = _e461;
                    j = 0i;
                    loop {
                        let _e462 = j;
                        if (_e462 < 6i) {
                            let _e464 = lo;
                            let _e465 = hi;
                            m = (0.5f * (_e464 + _e465));
                            let _e468 = (*ro_1);
                            let _e469 = (*rd_1);
                            let _e470 = m;
                            param_60 = (_e468 + (_e469 * _e470));
                            let _e473 = trenchField_u0028_vf3_u003b((&param_60));
                            let _e474 = tolerance;
                            if (_e473 > _e474) {
                                let _e476 = m;
                                lo = _e476;
                            } else {
                                let _e477 = m;
                                hi = _e477;
                            }
                            continue;
                        } else {
                            break;
                        }
                        continuing {
                            let _e478 = j;
                            j = (_e478 + 1i);
                        }
                    }
                    let _e480 = hi;
                    let _e481 = lo;
                    hit = (0.5f * (_e480 + _e481));
                    break;
                }
                let _e484 = t_2;
                prev = _e484;
                let _e485 = t_2;
                let _e486 = stop;
                if (_e485 >= _e486) {
                    break;
                }
                let _e488 = stop;
                let _e489 = t_2;
                let _e490 = clearance;
                t_2 = min(_e488, (_e489 + clamp((0.63f * _e490), 0.16f, 3.1f)));
                continue;
            } else {
                break;
            }
            continuing {
                let _e495 = i_1;
                i_1 = (_e495 + 1i);
            }
        }
    }
    let _e497 = hit;
    let _e498 = surface;
    terminal = min(_e497, _e498);
    let _e500 = terminal;
    (*travel) = min(_e500, 83f);
    let _e502 = (*ro_1);
    let _e503 = (*rd_1);
    let _e504 = (*travel);
    p_11 = (_e502 + (_e503 * _e504));
    let _e508 = p_11[0u];
    let _e513 = p_11[2u];
    exitLight = exp(((-0.012f * abs((_e508 - 11f))) - (0.018f * max(0f, (_e513 + 28f)))));
    let _e520 = (*rd_1)[1u];
    skyAccess = smoothstep(-0.24f, 0.24f, _e520);
    let _e522 = deep;
    let _e523 = light;
    let _e526 = exitLight;
    let _e527 = skyAccess;
    distant = mix(_e522, mix(vec3<f32>(0.006f, 0.023f, 0.027f), vec3<f32>(0.033f, 0.56f, 0.52f), vec3(_e523)), vec3((_e526 * (0.13f + (0.87f * _e527)))));
    let _e534 = (*rd_1)[2u];
    if (_e534 < -0.02f) {
        let _e537 = (*ro_1)[2u];
        let _e540 = (*rd_1)[2u];
        sillDistance = ((-25f - _e537) / _e540);
        let _e542 = sillDistance;
        let _e544 = sillDistance;
        if ((_e542 > 0f) && (_e544 < 83f)) {
            let _e547 = (*ro_1);
            let _e548 = (*rd_1);
            let _e549 = sillDistance;
            sill = (_e547 + (_e548 * _e549));
            let _e553 = sill[1u];
            high = smoothstep(-13f, -0.8f, _e553);
            let _e556 = sill[0u];
            let _e558 = sill[1u];
            inlet = exp((-0.13f * abs(((_e556 - (0.31f * _e558)) - 13.2f))));
            let _e565 = deep;
            let _e566 = distant;
            let _e567 = high;
            let _e568 = inlet;
            distant = mix(_e565, _e566, vec3((0.29f + (_e567 * (0.31f + (0.58f * _e568))))));
            let _e575 = day;
            let _e577 = inlet;
            let _e579 = high;
            let _e583 = distant;
            distant = (_e583 + (((vec3<f32>(0.028f, 0.16f, 0.11f) * _e575) * _e577) * (0.19f + (0.81f * _e579))));
        }
    }
    let _e585 = distant;
    col = _e585;
    (*visibility) = 0f;
    let _e586 = hit;
    let _e587 = stop;
    if (_e586 < _e587) {
        e = vec2<f32>(0.065f, 0f);
        let _e589 = p_11;
        let _e590 = e;
        param_61 = (_e589 + _e590.xyy);
        let _e593 = trenchField_u0028_vf3_u003b((&param_61));
        let _e594 = p_11;
        let _e595 = e;
        param_62 = (_e594 - _e595.xyy);
        let _e598 = trenchField_u0028_vf3_u003b((&param_62));
        let _e600 = p_11;
        let _e601 = e;
        param_63 = (_e600 + _e601.yxy);
        let _e604 = trenchField_u0028_vf3_u003b((&param_63));
        let _e605 = p_11;
        let _e606 = e;
        param_64 = (_e605 - _e606.yxy);
        let _e609 = trenchField_u0028_vf3_u003b((&param_64));
        let _e611 = p_11;
        let _e612 = e;
        param_65 = (_e611 + _e612.yyx);
        let _e615 = trenchField_u0028_vf3_u003b((&param_65));
        let _e616 = p_11;
        let _e617 = e;
        param_66 = (_e616 - _e617.yyx);
        let _e620 = trenchField_u0028_vf3_u003b((&param_66));
        n = normalize(vec3<f32>((_e593 - _e598), (_e604 - _e609), (_e615 - _e620)));
        let _e624 = p_11;
        param_67 = _e624;
        let _e625 = trenchBanks_u0028_vf3_u003b((&param_67));
        rockDistance = _e625;
        let _e626 = rockDistance;
        let _e628 = p_11[1u];
        let _e629 = p_11;
        param_68 = _e629.xz;
        let _e631 = trenchFloor_u0028_vf2_u003b((&param_68));
        wall = (_e626 < (_e628 - _e631));
        let _e634 = n;
        an = abs(_e634);
        let _e636 = p_11;
        uv_5 = _e636.xz;
        let _e638 = wall;
        phi_1945_ = _e638;
        if _e638 {
            let _e640 = an[1u];
            let _e642 = an[0u];
            let _e644 = an[2u];
            phi_1945_ = (_e640 < max(_e642, _e644));
        }
        let _e648 = phi_1945_;
        if _e648 {
            let _e650 = an[0u];
            let _e652 = an[2u];
            if (_e650 > _e652) {
                let _e654 = p_11;
                local_1 = _e654.zy;
            } else {
                let _e656 = p_11;
                local_1 = _e656.xy;
            }
            let _e658 = local_1;
            uv_5 = _e658;
        }
        let _e659 = uv_5;
        param_69 = (_e659 * 0.48f);
        let _e661 = trenchFractal_u0028_vf2_u003b((&param_69));
        coarse = _e661;
        let _e662 = uv_5;
        param_70 = (_e662 * 3.2f);
        let _e664 = trenchFractal_u0028_vf2_u003b((&param_70));
        fine = _e664;
        let _e665 = (*travel);
        pix = clamp((_e665 * 0.0007f), 0.007f, 0.11f);
        let _e668 = uv_5;
        param_71 = (_e668 * 31f);
        let _e670 = trenchNoise_u0028_vf2_u003b((&param_71));
        let _e671 = pix;
        grain = (_e670 * clamp((1f - (_e671 * 5f)), 0.36f, 1f));
        let _e676 = wall;
        if _e676 {
            let _e678 = p_11[1u];
            let _e681 = p_11[2u];
            let _e685 = p_11[0u];
            let _e688 = coarse;
            let _e691 = fine;
            layers = (((((_e678 * 0.85f) + (0.34f * _e681)) + (0.35f * _e685)) + (1.8f * _e688)) + (0.34f * _e691));
            let _e694 = layers;
            joint_1 = abs((fract(_e694) - 0.5f));
            let _e699 = p_11[2u];
            let _e702 = p_11[1u];
            let _e706 = p_11[0u];
            let _e709 = coarse;
            let _e712 = fine;
            split = abs((fract((((((0.17f * _e699) - (0.34f * _e702)) + (0.24f * _e706)) + (0.72f * _e709)) + (0.18f * _e712))) - 0.5f));
            let _e718 = joint_1;
            let _e719 = split;
            seams = mix(0.62f, 1f, smoothstep(0.008f, 0.044f, min(_e718, _e719)));
            let _e723 = uv_5;
            let _e725 = coarse;
            param_72 = ((_e723 * 0.7f) + vec2(_e725));
            let _e728 = trenchNoise_u0028_vf2_u003b((&param_72));
            let _e730 = fine;
            fracture = (smoothstep(0.47f, 0.71f, _e728) * smoothstep(0.36f, 0.59f, _e730));
            let _e733 = uv_5;
            param_73 = (_e733 * 3.4f);
            let _e735 = trenchCleavage_u0028_vf2_u003b((&param_73));
            chips = _e735;
            let _e736 = chips;
            let _e737 = uv_5;
            param_74 = ((_e737 * 3.4f) + vec2<f32>(0.11f, 0.19f));
            let _e740 = trenchCleavage_u0028_vf2_u003b((&param_74));
            cutLight = clamp(((_e736 - _e740) * 2.65f), -0.37f, 0.47f);
            let _e745 = p_11[1u];
            let _e748 = p_11[0u];
            let _e752 = p_11[2u];
            let _e756 = p_11[2u];
            let _e758 = p_11[1u];
            let _e762 = p_11[1u];
            let _e764 = p_11[2u];
            param_75 = (vec2<f32>((_e756 + (0.34f * _e758)), (_e762 - (0.37f * _e764))) * 0.14f);
            let _e769 = trenchNoise_u0028_vf2_u003b((&param_75));
            bedding_1 = ((((0.34f * _e745) + (0.115f * _e748)) + (0.074f * _e752)) + (0.44f * _e769));
            let _e772 = bedding_1;
            damp = (1f - (0.46f * exp((-9f * fract(_e772)))));
            let _e778 = coarse;
            let _e781 = fine;
            let _e784 = grain;
            let _e787 = fracture;
            let _e790 = cutLight;
            let _e792 = seams;
            let _e794 = damp;
            facet = (((((((0.28f + (0.65f * _e778)) + (0.4f * _e781)) + (0.21f * _e784)) + (0.37f * _e787)) + _e790) * _e792) * _e794);
            let _e796 = coarse;
            let _e797 = fine;
            let _e803 = facet;
            bed = (mix(vec3<f32>(0.034f, 0.056f, 0.056f), vec3<f32>(0.162f, 0.174f, 0.118f), vec3(smoothstep(0.42f, 0.79f, (_e796 + (0.13f * _e797))))) * _e803);
        } else {
            let _e806 = p_11[0u];
            let _e809 = p_11[2u];
            let _e813 = p_11[2u];
            let _e816 = coarse;
            param_76 = (vec2<f32>(((0.46f * _e806) + (0.25f * _e809)), (0.19f * _e813)) - vec2((_e816 * 0.46f)));
            let _e820 = trenchNoise_u0028_vf2_u003b((&param_76));
            fines = _e820;
            let _e821 = fine;
            let _e824 = grain;
            let _e827 = fines;
            grains = (((0.44f + (0.67f * _e821)) + (0.42f * _e824)) + (0.19f * _e827));
            let _e831 = p_11[0u];
            let _e834 = p_11[2u];
            let _e837 = coarse;
            let _e841 = p_11[2u];
            ripples = (0.5f + (0.5f * sin(((((4.1f * _e831) + (1.7f * _e834)) + (5.6f * _e837)) + (0.7f * sin((0.7f * _e841)))))));
            let _e849 = p_11;
            param_77 = _e849.xz;
            let _e851 = trenchPebble_u0028_vf2_u003b((&param_77));
            chip = smoothstep(0.06f, 0.22f, _e851);
            let _e853 = grains;
            let _e855 = ripples;
            let _e857 = fines;
            let _e862 = fine;
            let _e866 = chip;
            bed = mix(((vec3<f32>(0.178f, 0.188f, 0.147f) * _e853) * (0.78f + ((0.4f * _e855) * smoothstep(0.2f, 0.69f, _e857)))), (vec3<f32>(0.109f, 0.126f, 0.103f) * (0.66f + (0.76f * _e862))), vec3(_e866));
        }
        let _e870 = p_11[1u];
        beamDepth = clamp((-(_e870) * 0.56f), 1.3f, 8f);
        let _e874 = p_11;
        let _e875 = beamDepth;
        param_78 = (_e874 + (vec3<f32>(-0.49f, 0.859f, 0.146f) * _e875));
        let _e878 = trenchBanks_u0028_vf3_u003b((&param_78));
        open = smoothstep(-0.31f, 0.48f, _e878);
        let _e880 = n;
        let _e883 = open;
        incidence = (max(0f, dot(_e880, vec3<f32>(-0.49f, 0.859f, 0.146f))) * _e883);
        let _e885 = wall;
        if _e885 {
            let _e886 = uv_5;
            param_79 = (_e886 * 0.27f);
            let _e888 = trenchFractal_u0028_vf2_u003b((&param_79));
            let _e891 = incidence;
            incidence = (_e891 * (0.33f + (0.67f * _e888)));
        }
        let _e894 = p_11[0u];
        let _e896 = p_11[1u];
        let _e900 = p_11[2u];
        let _e902 = p_11[1u];
        let _e907 = (*time_3);
        param_80 = ((vec2<f32>((_e894 + (0.48f * _e896)), (_e900 - (0.23f * _e902))) * 0.135f) + (vec2<f32>(0.011f, -0.006f) * _e907));
        let _e910 = trenchFractal_u0028_vf2_u003b((&param_80));
        slant = _e910;
        let _e911 = slant;
        let _e914 = p_11[0u];
        let _e917 = p_11[2u];
        let _e920 = (*time_3);
        beam = (smoothstep(0.27f, 0.72f, _e911) * (0.72f + (0.28f * cos((((0.65f * _e914) + (0.31f * _e917)) + (_e920 * 0.16f))))));
        let _e927 = p_11;
        let _e931 = p_11[1u];
        let _e934 = fine;
        let _e935 = coarse;
        tile = (((_e927.xz * 1.63f) + (vec2<f32>(0.16f, -0.21f) * _e931)) + vec2<f32>(_e934, _e935));
        let _e938 = (*time_3);
        let _e940 = tile;
        param_81 = _e940;
        param_82 = (_e938 * 0.64f);
        let _e941 = trenchCaustic_u0028_vf2_u003b_f1_u003b((&param_81), (&param_82));
        let _e942 = coarse;
        let _e945 = fine;
        cc = ((_e941 * smoothstep(0.37f, 0.72f, _e942)) * (0.25f + (0.75f * _e945)));
        let _e950 = p_11[0u];
        opening = (1f - (0.86f * smoothstep(-6f, 9f, _e950)));
        let _e954 = p_11;
        param_83 = _e954;
        let _e955 = (*time_3);
        param_84 = _e955;
        let _e956 = trenchSunGate_u0028_vf3_u003b_f1_u003b((&param_83), (&param_84));
        let _e957 = open;
        gate = (_e956 * _e957);
        let _e960 = p_11[1u];
        waterDepth = max(-(_e960), 0f);
        let _e963 = waterDepth;
        sunBeam = exp((vec3<f32>(0.039f, 0.025f, 0.032f) * -(_e963)));
        let _e967 = incidence;
        let _e968 = beam;
        let _e971 = cc;
        let _e973 = clear;
        let _e977 = opening;
        let _e979 = clear;
        lit = (((_e967 * ((0.15f + (0.7f * _e968)) + ((0.98f * _e971) * _e973))) * _e977) * (0.4f + (0.6f * _e979)));
        let _e983 = bed;
        let _e984 = light;
        let _e985 = sunBeam;
        let _e987 = lit;
        albedo = (_e983 * (vec3<f32>(0.037f, 0.116f, 0.105f) + ((vec3<f32>(0.054f, 0.126f, 0.108f) + ((_e985 * vec3<f32>(0.89f, 1.15f, 0.82f)) * _e987)) * _e984)));
        let _e993 = wall;
        if !(_e993) {
            let _e995 = p_11;
            param_85 = _e995.xz;
            let _e997 = trenchShelf_u0028_vf2_u003b((&param_85));
            bedding_2 = _e997;
            let _e998 = bedding_2;
            let _e999 = p_11;
            param_86 = (_e999.xz + vec2<f32>(0.31f, 0.17f));
            let _e1002 = trenchShelf_u0028_vf2_u003b((&param_86));
            lip = clamp(((_e998 - _e1002) * 3f), 0f, 1f);
            let _e1006 = p_11;
            param_87 = (_e1006.xz - vec2<f32>(0.34f, 0.18f));
            let _e1009 = trenchPebble_u0028_vf2_u003b((&param_87));
            let _e1014 = albedo;
            albedo = (_e1014 * (vec3<f32>(0.6f, 0.74f, 0.67f) * (1f - (0.27f * smoothstep(0.02f, 0.26f, _e1009)))));
            let _e1016 = bed;
            let _e1018 = light;
            let _e1020 = clear;
            let _e1024 = sunBeam;
            let _e1026 = gate;
            let _e1027 = incidence;
            let _e1031 = lip;
            let _e1032 = gate;
            let _e1035 = beam;
            let _e1037 = open;
            let _e1043 = albedo;
            albedo = (_e1043 + (((((_e1016 * vec3<f32>(0.83f, 1.02f, 0.53f)) * _e1018) * (0.2f + (0.8f * _e1020))) * _e1024) * ((_e1026 * (0.29f + (0.83f * _e1027))) + (_e1031 * ((0.16f + (0.62f * _e1032)) + ((0.29f * _e1035) * _e1037))))));
            let _e1045 = rockDistance;
            let _e1049 = albedo;
            albedo = (_e1049 * (0.62f + (0.38f * smoothstep(0.02f, 2.6f, _e1045))));
        } else {
            let _e1051 = bed;
            let _e1052 = sunBeam;
            let _e1054 = light;
            let _e1056 = gate;
            let _e1060 = incidence;
            let _e1062 = albedo;
            albedo = (_e1062 + ((((_e1051 * _e1052) * _e1054) * (0.11f + (0.41f * _e1056))) * _e1060));
        }
        let _e1064 = hit;
        let _e1067 = p_11[1u];
        let _e1069 = (*ro_1)[1u];
        bottomPath = (smoothstep(15f, 48f, _e1064) * (1f - smoothstep(-14f, -7f, (0.5f * (_e1067 + _e1069)))));
        let _e1075 = hit;
        let _e1077 = storm;
        let _e1081 = bottomPath;
        transmittance = exp((((vec3<f32>(0.037f, 0.023f, 0.027f) + vec3((0.009f * _e1077))) + vec3((0.013f * _e1081))) * -(_e1075)));
        let _e1087 = deep;
        let _e1088 = storm;
        let _e1094 = p_11[2u];
        haze = ((_e1087 * vec3<f32>(0.78f, (1.33f + (0.2f * _e1088)), 1.11f)) * (0.52f + (0.79f * clamp(((-(_e1094) + 6f) / 40f), 0f, 1f))));
        let _e1102 = light;
        let _e1105 = bottomPath;
        let _e1107 = exitLight;
        let _e1109 = haze;
        haze = (_e1109 + ((mix(vec3<f32>(0.002f, 0.013f, 0.013f), vec3<f32>(0.015f, 0.089f, 0.073f), vec3(_e1102)) * _e1105) * _e1107));
        let _e1111 = haze;
        let _e1112 = albedo;
        let _e1113 = transmittance;
        col = mix(_e1111, _e1112, _e1113);
        let _e1115 = deep;
        let _e1116 = distant;
        let _e1118 = p_11[2u];
        apertureGlow = mix(_e1115, _e1116, vec3(smoothstep(19f, 35f, -(_e1118))));
        let _e1123 = col;
        let _e1124 = apertureGlow;
        let _e1125 = hit;
        col = mix(_e1123, _e1124, vec3(smoothstep(39f, 80f, _e1125)));
        let _e1130 = p_11[2u];
        let _e1134 = p_11[0u];
        let _e1136 = p_11[1u];
        recess = (smoothstep(8f, 26f, -(_e1130)) * exp((-0.16f * abs(((_e1134 - (0.32f * _e1136)) - 13f)))));
        let _e1144 = light;
        let _e1146 = recess;
        let _e1149 = p_11[1u];
        let _e1154 = col;
        col = (_e1154 + (((vec3<f32>(0.021f, 0.112f, 0.096f) * _e1144) * _e1146) * (0.3f + (0.7f * smoothstep(-14f, -2f, _e1149)))));
        let _e1156 = p_11;
        (*visibility) = (1f - smoothstep(46f, 78f, length(_e1156.xz)));
    } else {
        let _e1161 = surface;
        if (_e1161 < 83f) {
            let _e1163 = p_11;
            uv_6 = ((mat2x2<f32>(vec2<f32>(0.83f, 0.55f), vec2<f32>(-0.55f, 0.83f)) * _e1163.xz) * 0.53f);
            let _e1167 = uv_6;
            let _e1169 = (*time_3);
            param_88 = ((_e1167 * 0.19f) + vec2((_e1169 * 0.032f)));
            let _e1173 = trenchNoise_u0028_vf2_u003b((&param_88));
            let _e1174 = uv_6;
            let _e1176 = (*time_3);
            param_89 = ((_e1174 * 0.22f) - vec2<f32>((0.043f * _e1176), 3.3f));
            let _e1180 = trenchNoise_u0028_vf2_u003b((&param_89));
            tide = vec2<f32>(_e1173, _e1180);
            let _e1182 = tide;
            let _e1186 = uv_6;
            uv_6 = (_e1186 + ((_e1182 - vec2(0.5f)) * 1.6f));
            let _e1188 = (*time_3);
            let _e1190 = uv_6;
            param_90 = _e1190;
            param_91 = (_e1188 * 0.58f);
            let _e1191 = trenchWave_u0028_vf2_u003b_f1_u003b((&param_90), (&param_91));
            wave = _e1191;
            let _e1192 = uv_6;
            let _e1194 = (*time_3);
            param_92 = (_e1192 + vec2<f32>(0.11f, 0f));
            param_93 = (_e1194 * 0.58f);
            let _e1196 = trenchWave_u0028_vf2_u003b_f1_u003b((&param_92), (&param_93));
            let _e1197 = uv_6;
            let _e1199 = (*time_3);
            param_94 = (_e1197 + vec2<f32>(0f, 0.11f));
            param_95 = (_e1199 * 0.58f);
            let _e1201 = trenchWave_u0028_vf2_u003b_f1_u003b((&param_94), (&param_95));
            let _e1203 = wave;
            grad = (vec2<f32>(_e1196, _e1201) - vec2(_e1203));
            let _e1206 = grad;
            grad = ((mat2x2<f32>(vec2<f32>(0.83f, -0.55f), vec2<f32>(0.55f, 0.83f)) * _e1206) * 4.181818f);
            let _e1209 = p_11;
            let _e1213 = tide;
            chopUV = (((mat2x2<f32>(vec2<f32>(0.72f, 0.69f), vec2<f32>(-0.69f, 0.72f)) * _e1209.xz) * 1.14f) + ((_e1213 - vec2(0.5f)) * 1.9f));
            let _e1218 = (*time_3);
            let _e1220 = chopUV;
            chopUV = (_e1220 + (vec2<f32>(-0.093f, 0.072f) * _e1218));
            let _e1222 = chopUV;
            param_96 = _e1222;
            let _e1223 = trenchNoise_u0028_vf2_u003b((&param_96));
            let _e1224 = chopUV;
            param_97 = (_e1224 + vec2<f32>(3.8f, 5.6f));
            let _e1226 = trenchNoise_u0028_vf2_u003b((&param_97));
            cap_1 = (vec2<f32>(_e1223, _e1226) - vec2(0.5f));
            let _e1230 = chopUV;
            let _e1232 = cap_1;
            param_98 = ((_e1230 * 2.67f) + _e1232);
            let _e1234 = trenchNoise_u0028_vf2_u003b((&param_98));
            let _e1235 = chopUV;
            let _e1237 = wave;
            param_99 = (((_e1235 * 2.35f) + vec2((0.67f * _e1237))) + vec2(6f));
            let _e1243 = trenchNoise_u0028_vf2_u003b((&param_99));
            ruffles = (vec2<f32>(_e1234, _e1243) - vec2(0.5f));
            let _e1247 = cap_1;
            let _e1249 = ruffles;
            let _e1252 = grad;
            grad = (_e1252 + ((_e1247 * 1.02f) + (_e1249 * 0.58f)));
            let _e1255 = grad[0u];
            let _e1258 = grad[1u];
            interfaceN = normalize(vec3<f32>(-(_e1255), 1f, -(_e1258)));
            let _e1262 = (*rd_1);
            let _e1263 = interfaceN;
            cosI = clamp(dot(_e1262, _e1263), 0f, 1f);
            let _e1266 = cosI;
            skyWindow = smoothstep(0.617f, 0.739f, _e1266);
            let _e1268 = cosI;
            glancing = smoothstep(0.13f, 0.65f, _e1268);
            let _e1270 = uv_6;
            let _e1272 = (*time_3);
            param_100 = ((_e1270 * 0.33f) + (vec2<f32>(0.028f, -0.012f) * _e1272));
            let _e1275 = trenchFractal_u0028_vf2_u003b((&param_100));
            pool = _e1275;
            let _e1276 = (*rd_1);
            let _e1279 = interfaceN;
            glint = pow(max(0f, dot(normalize((_e1276 + vec3<f32>(-0.49f, 0.859f, 0.146f))), _e1279)), 21f);
            let _e1283 = glancing;
            let _e1284 = pool;
            reflected = mix(vec3<f32>(0.011f, 0.045f, 0.046f), vec3<f32>(0.08f, 0.23f, 0.16f), vec3((_e1283 * (0.33f + (0.67f * _e1284)))));
            let _e1290 = reflected;
            let _e1291 = skyWindow;
            let _e1292 = pool;
            let _e1298 = glint;
            interfaceColor = ((_e1290 + (vec3<f32>(0.57f, 0.81f, 0.63f) * (_e1291 * (0.43f + (0.76f * _e1292))))) + (vec3<f32>(0.21f, 0.39f, 0.25f) * _e1298));
            let _e1301 = deep;
            let _e1303 = distant;
            let _e1305 = p_11[2u];
            haze_1 = mix((_e1301 * 0.86f), _e1303, vec3((0.19f + (0.57f * smoothstep(7f, 36f, -(_e1305))))));
            let _e1312 = surface;
            let _e1314 = storm;
            let _e1320 = (*rd_1)[1u];
            transmitted = (exp((-(_e1312) * (0.027f + (0.013f * _e1314)))) * smoothstep(0.09f, 0.4f, _e1320));
            let _e1323 = haze_1;
            let _e1324 = interfaceColor;
            let _e1325 = light;
            let _e1328 = storm;
            let _e1331 = transmitted;
            surfaceLight = mix(_e1323, ((_e1324 * (0.07f + _e1325)) * mix(1f, 0.47f, _e1328)), vec3(_e1331));
            let _e1334 = surfaceLight;
            let _e1335 = distant;
            let _e1336 = surface;
            col = mix(_e1334, _e1335, vec3(smoothstep(49f, 83f, _e1336)));
        }
    }
    let _e1340 = (*time_3);
    cycle = fract(((_e1340 / 113f) + 0.305f));
    let _e1344 = cycle;
    let _e1346 = cycle;
    let _e1350 = storm;
    visit = ((smoothstep(0.205f, 0.292f, _e1344) * (1f - smoothstep(0.352f, 0.461f, _e1346))) * smoothstep(0.44f, 0.83f, _e1350));
    let _e1353 = visit;
    if (_e1353 > 0.002f) {
        closest = vec2<f32>(10000f, 0f);
        param_101 = -6f;
        let _e1355 = (*time_3);
        param_102 = _e1355;
        let _e1356 = trenchLimb_u0028_f1_u003b_f1_u003b((&param_101), (&param_102));
        a_5 = _e1356;
        i_2 = 1i;
        loop {
            let _e1357 = i_2;
            if (_e1357 <= 7i) {
                let _e1359 = i_2;
                x_1 = (-6f + (4.7f * f32(_e1359)));
                let _e1363 = x_1;
                param_103 = _e1363;
                let _e1364 = (*time_3);
                param_104 = _e1364;
                let _e1365 = trenchLimb_u0028_f1_u003b_f1_u003b((&param_103), (&param_104));
                b_5 = _e1365;
                let _e1366 = x_1;
                let _e1368 = (*time_3);
                let _e1374 = (*ro_1);
                param_105 = _e1374;
                let _e1375 = (*rd_1);
                param_106 = _e1375;
                let _e1376 = a_5;
                param_107 = _e1376;
                let _e1377 = b_5;
                param_108 = _e1377;
                param_109 = (1.16f + (0.25f * sin(((_e1366 * 0.29f) - (_e1368 * 0.08f)))));
                let _e1378 = trenchTube_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b((&param_105), (&param_106), (&param_107), (&param_108), (&param_109));
                slice = _e1378;
                let _e1380 = slice[0u];
                let _e1382 = closest[0u];
                if (_e1380 < _e1382) {
                    let _e1384 = slice;
                    closest = _e1384;
                }
                let _e1385 = b_5;
                a_5 = _e1385;
                continue;
            } else {
                break;
            }
            continuing {
                let _e1386 = i_2;
                i_2 = (_e1386 + 1i);
            }
        }
        let _e1388 = visit;
        let _e1390 = closest[1u];
        let _e1393 = (*travel);
        let _e1395 = closest[0u];
        shadow = ((_e1388 * smoothstep(0.04f, 0.72f, _e1390)) * smoothstep(0f, 1.1f, (_e1393 - _e1395)));
        let _e1399 = col;
        let _e1400 = deep;
        let _e1401 = distant;
        let _e1404 = shadow;
        col = mix(_e1399, mix(_e1400, _e1401, vec3(0.13f)), vec3((_e1404 * 0.84f)));
        let _e1408 = shadow;
        if (_e1408 > 0.5f) {
            let _e1411 = closest[0u];
            (*travel) = _e1411;
        }
        let _e1412 = (*visibility);
        let _e1413 = shadow;
        (*visibility) = max(_e1412, _e1413);
    }
    let _e1415 = (*travel);
    stepM = (_e1415 / 12f);
    shafts = 0f;
    k = 0i;
    loop {
        let _e1417 = k;
        if (_e1417 < 12i) {
            let _e1419 = stepM;
            let _e1420 = k;
            along_1 = (_e1419 * (f32(_e1420) + 0.5f));
            let _e1424 = (*ro_1);
            let _e1425 = (*rd_1);
            let _e1426 = along_1;
            q_2 = (_e1424 + (_e1425 * _e1426));
            let _e1429 = q_2;
            param_110 = _e1429;
            let _e1430 = (*time_3);
            param_111 = _e1430;
            let _e1431 = trenchSunGate_u0028_vf3_u003b_f1_u003b((&param_110), (&param_111));
            gate_1 = _e1431;
            let _e1432 = gate_1;
            if (_e1432 == 0f) {
                continue;
            }
            let _e1434 = q_2;
            let _e1438 = q_2[1u];
            let _e1441 = (*time_3);
            param_112 = (((_e1434.xz * 0.29f) + (vec2<f32>(0.15f, -0.19f) * _e1438)) + vec2<f32>((_e1441 * 0.024f), 0f));
            let _e1445 = trenchNoise_u0028_vf2_u003b((&param_112));
            fines_1 = (0.55f + (0.45f * _e1445));
            let _e1448 = along_1;
            let _e1450 = storm;
            let _e1455 = q_2[1u];
            extinction = exp(((-(_e1448) * (0.038f + (0.016f * _e1450))) + (min(_e1455, 0f) * 0.039f)));
            let _e1460 = gate_1;
            let _e1461 = fines_1;
            let _e1463 = extinction;
            let _e1465 = shafts;
            shafts = (_e1465 + ((_e1460 * _e1461) * _e1463));
            continue;
        } else {
            break;
        }
        continuing {
            let _e1467 = k;
            k = (_e1467 + 1i);
        }
    }
    let _e1469 = shafts;
    let _e1471 = stepM;
    let _e1474 = light;
    let _e1476 = clear;
    let _e1480 = col;
    col = (_e1480 + (((((vec3<f32>(0.34f, 0.5f, 0.3f) * _e1469) * _e1471) * 0.109f) * _e1474) * (0.32f + (0.68f * _e1476))));
    let _e1482 = col;
    return max(_e1482, vec3<f32>(0f, 0f, 0f));
}

fn main_1() {
    var ray: vec4<f32>;
    var d_1: vec3<f32>;
    var visibility_1: f32;
    var travel_1: f32;
    var param_113: vec3<f32>;
    var param_114: vec3<f32>;
    var param_115: f32;
    var param_116: f32;
    var param_117: f32;
    var param_118: f32;
    var param_119: f32;
    var clip: vec4<f32>;

    let _e23 = unnamed.uInvVP;
    let _e24 = vUv_1;
    let _e27 = ((_e24 * 2f) - vec2(1f));
    ray = (_e23 * vec4<f32>(_e27.x, _e27.y, 1f, 1f));
    let _e32 = ray;
    let _e35 = ray[3u];
    d_1 = normalize((_e32.xyz / vec3(_e35)));
    let _e40 = unnamed.uEye;
    param_113 = _e40;
    let _e41 = d_1;
    param_114 = _e41;
    let _e43 = unnamed.uT;
    param_115 = _e43;
    let _e45 = unnamed.uDay;
    param_116 = _e45;
    let _e47 = unnamed.uElderWeather;
    param_117 = _e47;
    let _e48 = trenchRadiance_u0028_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b((&param_113), (&param_114), (&param_115), (&param_116), (&param_117), (&param_118), (&param_119));
    let _e49 = param_118;
    visibility_1 = _e49;
    let _e50 = param_119;
    travel_1 = _e50;
    o = vec4<f32>(_e48.x, _e48.y, _e48.z, 1f);
    let _e56 = unnamed.uVP;
    let _e58 = unnamed.uCamPos;
    let _e59 = d_1;
    let _e60 = travel_1;
    let _e62 = (_e58 + (_e59 * _e60));
    clip = (_e56 * vec4<f32>(_e62.x, _e62.y, _e62.z, 1f));
    let _e69 = clip[2u];
    let _e72 = clip[3u];
    gl_FragDepth = clamp((0.5f + ((0.5f * _e69) / _e72)), 0f, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> FragmentOutput {
    vUv_1 = vUv;
    main_1();
    let _e4 = o;
    let _e5 = gl_FragDepth;
    return FragmentOutput(_e4, _e5);
}
