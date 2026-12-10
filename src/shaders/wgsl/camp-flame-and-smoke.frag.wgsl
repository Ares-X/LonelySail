// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "camp flame and smoke" (frag, GLSL sha256 4de3936b91f8).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRect: vec4<f32>,
    uGlow: vec4<f32>,
    uFire: vec3<f32>,
    uTint: vec3<f32>,
    uOrigin: vec3<f32>,
    uForward: vec3<f32>,
    uSmokeColor: vec3<f32>,
    uWind: vec2<f32>,
    uTime: f32,
    uSteps: i32,
    uInvRotationVP: mat4x4<f32>,
}

@group(1) @binding(1) 
var uDepth_sampler: sampler;
@group(1) @binding(0) 
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uNoise_sampler: sampler;
@group(1) @binding(3) 
var uNoise_image: texture_3d<f32>;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;

fn tongue_u0028_vf2_u003b_f1_u003b_vf2_u003b_vf2_u003b_f1_u003b_f1_u003b_vf2_u003b(p: ptr<function, vec2<f32>>, y: ptr<function, f32>, root: ptr<function, vec2<f32>>, lean: ptr<function, vec2<f32>>, span: ptr<function, f32>, phase: ptr<function, f32>, eddy: ptr<function, vec2<f32>>) -> f32 {
    var wave: f32;
    var tip: f32;
    var h: f32;
    var curl: vec2<f32>;
    var axis: vec2<f32>;
    var width: f32;
    var d: vec2<f32>;

    let _e39 = unnamed.uTime;
    let _e41 = (*phase);
    wave = sin(((_e39 * 3.7f) + _e41));
    let _e44 = (*span);
    let _e45 = wave;
    tip = (_e44 * (0.88f + (0.12f * _e45)));
    let _e49 = (*y);
    let _e50 = tip;
    h = (_e49 / max(0.001f, _e50));
    let _e53 = (*phase);
    let _e54 = h;
    let _e58 = unnamed.uTime;
    let _e62 = h;
    let _e64 = (*phase);
    let _e67 = unnamed.uTime;
    curl = vec2<f32>(sin(((_e53 + (_e54 * 7f)) - (_e58 * 3.1f))), sin((((_e62 * 9f) + _e64) + (_e67 * 2.6f))));
    let _e72 = (*root);
    let _e73 = (*lean);
    let _e74 = h;
    let _e77 = curl;
    let _e79 = (*eddy);
    let _e82 = h;
    axis = ((_e72 + (_e73 * _e74)) + (((_e77 * 0.035f) + (_e79 * 0.06f)) * _e82));
    let _e85 = h;
    let _e89 = h;
    width = ((0.096f + (0.035f * smoothstep(0f, 0.28f, _e85))) * (1f - smoothstep(0.2f, 1.08f, _e89)));
    let _e93 = (*p);
    let _e94 = axis;
    let _e96 = width;
    d = ((_e93 - _e94) / vec2(max(0.009f, _e96)));
    let _e100 = d;
    let _e105 = h;
    let _e109 = (*y);
    return (((1f - smoothstep(0.25f, 1.13f, length((_e100 * vec2<f32>(0.86f, 1.12f))))) * (1f - smoothstep(0.65f, 1f, _e105))) * smoothstep(-0.035f, 0.09f, _e109));
}

fn density_u0028_vf3_u003b(p_1: ptr<function, vec3<f32>>) -> vec4<f32> {
    var y_1: f32;
    var centre: vec2<f32>;
    var q: vec3<f32>;
    var noise: vec4<f32>;
    var curl_1: vec2<f32>;
    var radius: f32;
    var height: f32;
    var h_1: f32;
    var curled: vec2<f32>;
    var licks: f32;
    var param: vec2<f32>;
    var param_1: f32;
    var param_2: vec2<f32>;
    var param_3: vec2<f32>;
    var param_4: f32;
    var param_5: f32;
    var param_6: vec2<f32>;
    var param_7: vec2<f32>;
    var param_8: f32;
    var param_9: vec2<f32>;
    var param_10: vec2<f32>;
    var param_11: f32;
    var param_12: f32;
    var param_13: vec2<f32>;
    var param_14: vec2<f32>;
    var param_15: f32;
    var param_16: vec2<f32>;
    var param_17: vec2<f32>;
    var param_18: f32;
    var param_19: f32;
    var param_20: vec2<f32>;
    var pulse: f32;
    var body: f32;
    var flame: f32;
    var coal: f32;
    var bed: vec2<f32>;
    var seed: f32;
    var grain: vec2<f32>;
    var broken: f32;
    var plume: f32;
    var smoke: f32;
    var alpha: f32;
    var fireColor: vec3<f32>;
    var phi_284_: bool;
    var phi_405_: bool;

    let _e108 = (*p_1)[1u];
    y_1 = max(0f, _e108);
    let _e111 = unnamed.uWind;
    let _e112 = y_1;
    let _e114 = y_1;
    let _e116 = y_1;
    let _e121 = unnamed.uGlow;
    let _e123 = y_1;
    centre = ((((_e111 * _e112) * _e114) / vec2((1f + _e116))) + (_e121.zw * _e123));
    let _e127 = (*p_1)[0u];
    let _e129 = centre[0u];
    let _e132 = (*p_1)[1u];
    let _e134 = (*p_1)[2u];
    let _e136 = centre[1u];
    q = vec3<f32>((_e127 - _e129), _e132, (_e134 - _e136));
    let _e139 = q;
    let _e142 = unnamed.uTime;
    let _e147 = textureSampleLevel(uNoise_image, uNoise_sampler, ((_e139 * 0.24f) + vec3<f32>(0.21f, (-(_e142) * 0.195f), 0.67f)), 0f);
    noise = _e147;
    let _e148 = noise;
    let _e152 = y_1;
    curl_1 = ((_e148.xy - vec2(0.5f)) * (0.07f + (0.15f * min(_e152, 1f))));
    let _e157 = q;
    let _e159 = curl_1;
    radius = length((_e157.xz + _e159));
    let _e164 = unnamed.uFire[0u];
    height = max(0.001f, _e164);
    let _e166 = y_1;
    let _e167 = height;
    h_1 = (_e166 / _e167);
    let _e169 = q;
    let _e171 = curl_1;
    curled = (_e169.xz + _e171);
    licks = 0f;
    let _e175 = unnamed.uFire[1u];
    let _e176 = (_e175 > 0.001f);
    phi_284_ = _e176;
    if _e176 {
        let _e177 = y_1;
        let _e178 = height;
        phi_284_ = (_e177 < (_e178 * 1.17f));
    }
    let _e182 = phi_284_;
    if _e182 {
        let _e183 = height;
        let _e185 = curled;
        param = _e185;
        let _e186 = y_1;
        param_1 = _e186;
        param_2 = vec2<f32>(-0.16f, -0.21f);
        param_3 = vec2<f32>(0.085f, 0.048f);
        param_4 = (_e183 * 1.16f);
        param_5 = 0.5f;
        let _e187 = curl_1;
        param_6 = _e187;
        let _e188 = tongue_u0028_vf2_u003b_f1_u003b_vf2_u003b_vf2_u003b_f1_u003b_f1_u003b_vf2_u003b((&param), (&param_1), (&param_2), (&param_3), (&param_4), (&param_5), (&param_6));
        let _e189 = height;
        let _e191 = curled;
        param_7 = _e191;
        let _e192 = y_1;
        param_8 = _e192;
        param_9 = vec2<f32>(0.2f, 0.008f);
        param_10 = vec2<f32>(-0.065f, 0.043f);
        param_11 = (_e189 * 0.77f);
        param_12 = 3.6f;
        let _e193 = curl_1;
        param_13 = _e193;
        let _e194 = tongue_u0028_vf2_u003b_f1_u003b_vf2_u003b_vf2_u003b_f1_u003b_f1_u003b_vf2_u003b((&param_7), (&param_8), (&param_9), (&param_10), (&param_11), (&param_12), (&param_13));
        let _e196 = height;
        let _e198 = curled;
        param_14 = _e198;
        let _e199 = y_1;
        param_15 = _e199;
        param_16 = vec2<f32>(0.015f, 0.225f);
        param_17 = vec2<f32>(0.048f, -0.07f);
        param_18 = (_e196 * 0.96f);
        param_19 = 1.8f;
        let _e200 = curl_1;
        param_20 = _e200;
        let _e201 = tongue_u0028_vf2_u003b_f1_u003b_vf2_u003b_vf2_u003b_f1_u003b_f1_u003b_vf2_u003b((&param_14), (&param_15), (&param_16), (&param_17), (&param_18), (&param_19), (&param_20));
        licks = ((_e188 + _e194) + _e201);
    }
    let _e204 = q[0u];
    let _e207 = q[2u];
    let _e210 = y_1;
    let _e214 = unnamed.uTime;
    let _e218 = noise[1u];
    pulse = sin((((((_e204 * 21f) + (_e207 * 18f)) + (_e210 * 22f)) - (_e214 * 7f)) + (3f * _e218)));
    let _e222 = licks;
    let _e224 = pulse;
    body = (min(1f, _e222) * (0.76f + (0.24f * _e224)));
    let _e228 = body;
    let _e230 = noise[0u];
    let _e236 = unnamed.uFire[1u];
    flame = ((_e228 * (4f + (2f * _e230))) * min(1f, _e236));
    coal = 0f;
    let _e240 = (*p_1)[1u];
    let _e243 = (abs((_e240 + 0.043f)) < 0.11f);
    phi_405_ = _e243;
    if _e243 {
        let _e246 = unnamed.uGlow[1u];
        phi_405_ = (_e246 > 0.001f);
    }
    let _e249 = phi_405_;
    if _e249 {
        let _e250 = (*p_1);
        bed = (mat2x2<f32>(vec2<f32>(17f, -8f), vec2<f32>(6f, 18f)) * _e250.xz);
        let _e253 = bed;
        seed = fract((sin(dot(floor(_e253), vec2<f32>(37f, 51f))) * 139.75f));
        let _e259 = bed;
        let _e263 = seed;
        let _e264 = seed;
        grain = ((fract(_e259) - vec2(0.5f)) - ((vec2<f32>(_e263, fract((_e264 * 17f))) - vec2(0.5f)) * 0.23f));
        let _e272 = grain;
        let _e277 = noise[0u];
        broken = ((1f - smoothstep(0.19f, 0.44f, length(_e272))) * (0.38f + (0.62f * _e277)));
        let _e283 = unnamed.uGlow[1u];
        let _e284 = (*p_1);
        let _e291 = (*p_1)[1u];
        let _e298 = broken;
        coal = ((((_e283 * (1f - smoothstep(0.23f, 0.43f, length(_e284.xz)))) * exp((-(abs((_e291 + 0.043f))) * 40f))) * _e298) * 7f);
    }
    let _e301 = y_1;
    let _e304 = y_1;
    let _e307 = radius;
    let _e310 = y_1;
    let _e313 = y_1;
    plume = (((1f - smoothstep((0.1f + (0.09f * _e301)), (0.29f + (0.18f * _e304)), _e307)) * smoothstep(0.15f, 0.62f, _e310)) * (1f - smoothstep(1.3f, 2.45f, _e313)));
    let _e319 = unnamed.uFire[2u];
    let _e321 = plume;
    let _e324 = noise[1u];
    let _e325 = pulse;
    smoke = (((_e319 * 0.31f) * _e321) * smoothstep(0.23f, 0.76f, (_e324 + (0.16f * _e325))));
    let _e330 = flame;
    let _e331 = coal;
    let _e333 = smoke;
    alpha = ((_e330 + _e331) + _e333);
    let _e336 = unnamed.uTint;
    let _e338 = body;
    let _e339 = h_1;
    let _e347 = unnamed.uGlow[0u];
    fireColor = (mix(vec3<f32>(1.45f, 0.115f, 0.01f), (vec3<f32>(3.8f, 3.8f, 1.32f) * _e336), vec3((_e338 * (1f - smoothstep(0.15f, 0.8f, _e339))))) * (0.86f + (0.17f * _e347)));
    let _e351 = flame;
    let _e352 = fireColor;
    let _e354 = coal;
    let _e357 = smoke;
    let _e359 = unnamed.uSmokeColor;
    let _e361 = (((_e352 * _e351) + (vec3<f32>(1.65f, 0.145f, 0.014f) * _e354)) + (_e359 * _e357));
    let _e362 = alpha;
    return vec4<f32>(_e361.x, _e361.y, _e361.z, _e362);
}

fn accumulate_u0028_vf4_u003b_vf3_u003b_f1_u003b(total: ptr<function, vec4<f32>>, p_2: ptr<function, vec3<f32>>, stride: ptr<function, f32>) {
    var d_1: vec4<f32>;
    var param_21: vec3<f32>;
    var a: f32;

    let _e9 = (*p_2);
    param_21 = _e9;
    let _e10 = density_u0028_vf3_u003b((&param_21));
    d_1 = _e10;
    let _e12 = d_1[3u];
    let _e14 = (*stride);
    a = (1f - exp((-(_e12) * _e14)));
    let _e18 = d_1;
    let _e21 = d_1[3u];
    let _e24 = (_e18.xyz / vec3(max(_e21, 0.001f)));
    let _e30 = (*total)[3u];
    let _e33 = a;
    let _e35 = (*total);
    (*total) = (_e35 + ((vec4<f32>(_e24.x, _e24.y, _e24.z, 1f) * (1f - _e30)) * _e33));
    return;
}

fn forwardDepth_u0028_vf2_u003b(uv: ptr<function, vec2<f32>>) -> f32 {
    var d_2: f32;

    let _e10 = (*uv);
    let _e11 = textureSample(uDepth_image, uDepth_sampler, _e10);
    d_2 = _e11.x;
    let _e15 = unnamed.uProjZ[1u];
    let _e16 = d_2;
    let _e21 = unnamed.uProjZ[0u];
    return (_e15 / min(-0.000001f, (((2f * _e16) - 1f) + _e21)));
}

fn main_1() {
    var uv_1: vec2<f32>;
    var ray: vec3<f32>;
    var inv: vec3<f32>;
    var lo: vec3<f32>;
    var hi: vec3<f32>;
    var en: vec3<f32>;
    var ex: vec3<f32>;
    var a_1: f32;
    var b: f32;
    var param_22: vec2<f32>;
    var t: vec2<f32>;
    var front: f32;
    var back: f32;
    var param_23: vec4<f32>;
    var param_24: vec3<f32>;
    var param_25: f32;
    var param_26: vec4<f32>;
    var param_27: vec3<f32>;
    var param_28: f32;
    var stride_1: f32;
    var i: i32;
    var param_29: vec4<f32>;
    var param_30: vec3<f32>;
    var param_31: f32;
    var phi_816_: bool;

    let _e47 = unnamed.uRect;
    let _e49 = vUv_1;
    let _e51 = unnamed.uRect;
    uv_1 = (_e47.xy + (_e49 * _e51.zw));
    let _e56 = unnamed.uInvRotationVP;
    let _e57 = uv_1;
    let _e60 = ((_e57 * 2f) - vec2(1f));
    ray = normalize((_e56 * vec4<f32>(_e60.x, _e60.y, 1f, 1f)).xyz);
    let _e67 = ray;
    let _e70 = ray;
    inv = (sign((_e67 + vec3<f32>(0.00000000000001f, 0.00000000000001f, 0.00000000000001f))) / max(abs(_e70), vec3<f32>(0.00001f, 0.00001f, 0.00001f)));
    let _e75 = unnamed.uOrigin;
    let _e77 = inv;
    lo = ((vec3<f32>(-1.4f, -0.12f, -1.4f) - _e75) * _e77);
    let _e80 = unnamed.uOrigin;
    let _e82 = inv;
    hi = ((vec3<f32>(1.4f, 2.45f, 1.4f) - _e80) * _e82);
    let _e84 = lo;
    let _e85 = hi;
    en = min(_e84, _e85);
    let _e87 = lo;
    let _e88 = hi;
    ex = max(_e87, _e88);
    let _e91 = en[0u];
    let _e93 = en[1u];
    let _e95 = en[2u];
    a_1 = max(0f, max(_e91, max(_e93, _e95)));
    let _e100 = ex[0u];
    let _e102 = ex[1u];
    let _e104 = ex[2u];
    let _e107 = uv_1;
    param_22 = _e107;
    let _e108 = forwardDepth_u0028_vf2_u003b((&param_22));
    let _e109 = ray;
    let _e111 = unnamed.uForward;
    b = min(min(_e100, min(_e102, _e104)), (_e108 / max(0.01f, dot(_e109, _e111))));
    o = vec4<f32>(0f, 0f, 0f, 0f);
    let _e116 = b;
    let _e117 = a_1;
    if (_e116 <= _e117) {
        return;
    }
    let _e120 = unnamed.uSteps;
    if (_e120 == 0i) {
        let _e124 = unnamed.uOrigin[0u];
        let _e127 = inv[0u];
        let _e131 = unnamed.uOrigin[2u];
        let _e134 = inv[2u];
        t = vec2<f32>((-(_e124) * _e127), (-(_e131) * _e134));
        let _e138 = t[0u];
        let _e140 = t[1u];
        front = min(_e138, _e140);
        let _e143 = t[0u];
        let _e145 = t[1u];
        back = max(_e143, _e145);
        let _e147 = front;
        let _e148 = a_1;
        let _e150 = front;
        let _e151 = b;
        if ((_e147 > _e148) && (_e150 < _e151)) {
            let _e155 = unnamed.uOrigin;
            let _e156 = ray;
            let _e157 = front;
            let _e160 = o;
            param_23 = _e160;
            param_24 = (_e155 + (_e156 * _e157));
            param_25 = 0.29f;
            accumulate_u0028_vf4_u003b_vf3_u003b_f1_u003b((&param_23), (&param_24), (&param_25));
            let _e161 = param_23;
            o = _e161;
        }
        let _e162 = back;
        let _e163 = a_1;
        let _e165 = back;
        let _e166 = b;
        if ((_e162 > _e163) && (_e165 < _e166)) {
            let _e170 = unnamed.uOrigin;
            let _e171 = ray;
            let _e172 = back;
            let _e175 = o;
            param_26 = _e175;
            param_27 = (_e170 + (_e171 * _e172));
            param_28 = 0.29f;
            accumulate_u0028_vf4_u003b_vf3_u003b_f1_u003b((&param_26), (&param_27), (&param_28));
            let _e176 = param_26;
            o = _e176;
        }
        return;
    }
    let _e177 = b;
    let _e178 = a_1;
    let _e181 = unnamed.uSteps;
    stride_1 = ((_e177 - _e178) / f32(_e181));
    i = 0i;
    loop {
        let _e184 = i;
        if (_e184 < 32i) {
            let _e186 = i;
            let _e188 = unnamed.uSteps;
            let _e189 = (_e186 >= _e188);
            phi_816_ = _e189;
            if !(_e189) {
                let _e192 = o[3u];
                phi_816_ = (_e192 > 0.992f);
            }
            let _e195 = phi_816_;
            if _e195 {
                break;
            }
            let _e197 = unnamed.uOrigin;
            let _e198 = ray;
            let _e199 = a_1;
            let _e200 = i;
            let _e203 = stride_1;
            let _e208 = o;
            param_29 = _e208;
            param_30 = (_e197 + (_e198 * (_e199 + ((f32(_e200) + 0.5f) * _e203))));
            let _e209 = stride_1;
            param_31 = _e209;
            accumulate_u0028_vf4_u003b_vf3_u003b_f1_u003b((&param_29), (&param_30), (&param_31));
            let _e210 = param_29;
            o = _e210;
            continue;
        } else {
            break;
        }
        continuing {
            let _e211 = i;
            i = (_e211 + 1i);
        }
    }
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
