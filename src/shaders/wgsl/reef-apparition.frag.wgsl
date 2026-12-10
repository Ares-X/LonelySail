// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "reef apparition" (frag, GLSL sha256 344e844d0eac).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uAnchor: vec3<f32>,
    uLocalEye: vec3<f32>,
    uTurn: vec2<f32>,
    uScale: f32,
    uT: f32,
    uWeather: f32,
    uRain: f32,
    uFlash: f32,
    uFogDen: f32,
    uPassFade: f32,
    uFogReach: f32,
    uDrift: vec2<f32>,
    uMist: vec3<f32>,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @builtin(frag_depth) member_1: f32,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vBound_1: vec3<f32>;
var<private> o: vec4<f32>;
var<private> gl_FragDepth: f32 = 0f;

fn veilWorld_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    let _e6 = unnamed.uAnchor;
    let _e8 = unnamed.uScale;
    let _e11 = unnamed.uTurn[0u];
    let _e13 = (*p)[0u];
    let _e17 = unnamed.uTurn[1u];
    let _e19 = (*p)[2u];
    let _e23 = (*p)[1u];
    let _e26 = unnamed.uTurn[0u];
    let _e28 = (*p)[2u];
    let _e32 = unnamed.uTurn[1u];
    let _e34 = (*p)[0u];
    return (_e6 + (vec3<f32>(((_e11 * _e13) + (_e17 * _e19)), _e23, ((_e26 * _e28) - (_e32 * _e34))) * _e8));
}

fn veilHash_u0028_vf3_u003b(p_1: ptr<function, vec3<f32>>) -> f32 {
    let _e6 = (*p_1);
    (*p_1) = fract((_e6 * vec3<f32>(0.1031f, 0.103f, 0.0973f)));
    let _e9 = (*p_1);
    let _e10 = (*p_1);
    let _e15 = (*p_1);
    (*p_1) = (_e15 + vec3(dot(_e9, (_e10.yzx + vec3(33.33f)))));
    let _e19 = (*p_1)[0u];
    let _e21 = (*p_1)[1u];
    let _e24 = (*p_1)[2u];
    return fract(((_e19 + _e21) * _e24));
}

fn veilNoise_u0028_vf3_u003b(p_2: ptr<function, vec3<f32>>) -> f32 {
    var i: vec3<f32>;
    var f: vec3<f32>;
    var v: vec4<f32>;
    var param: vec3<f32>;
    var param_1: vec3<f32>;
    var param_2: vec3<f32>;
    var param_3: vec3<f32>;
    var param_4: vec3<f32>;
    var param_5: vec3<f32>;
    var param_6: vec3<f32>;
    var param_7: vec3<f32>;

    let _e25 = (*p_2);
    i = floor(_e25);
    let _e27 = (*p_2);
    f = fract(_e27);
    let _e29 = f;
    let _e30 = f;
    let _e32 = f;
    f = ((_e29 * _e30) * (vec3(3f) - (_e32 * 2f)));
    let _e37 = i;
    param = _e37;
    let _e38 = veilHash_u0028_vf3_u003b((&param));
    let _e39 = i;
    param_1 = (_e39 + vec3<f32>(0f, 1f, 0f));
    let _e41 = veilHash_u0028_vf3_u003b((&param_1));
    let _e42 = i;
    param_2 = (_e42 + vec3<f32>(0f, 0f, 1f));
    let _e44 = veilHash_u0028_vf3_u003b((&param_2));
    let _e45 = i;
    param_3 = (_e45 + vec3<f32>(0f, 1f, 1f));
    let _e47 = veilHash_u0028_vf3_u003b((&param_3));
    let _e49 = i;
    param_4 = (_e49 + vec3<f32>(1f, 0f, 0f));
    let _e51 = veilHash_u0028_vf3_u003b((&param_4));
    let _e52 = i;
    param_5 = (_e52 + vec3<f32>(1f, 1f, 0f));
    let _e54 = veilHash_u0028_vf3_u003b((&param_5));
    let _e55 = i;
    param_6 = (_e55 + vec3<f32>(1f, 0f, 1f));
    let _e57 = veilHash_u0028_vf3_u003b((&param_6));
    let _e58 = i;
    param_7 = (_e58 + vec3(1f));
    let _e61 = veilHash_u0028_vf3_u003b((&param_7));
    let _e64 = f[0u];
    v = mix(vec4<f32>(_e38, _e41, _e44, _e47), vec4<f32>(_e51, _e54, _e57, _e61), vec4(_e64));
    let _e68 = v[0u];
    let _e70 = v[1u];
    let _e72 = f[1u];
    let _e75 = v[2u];
    let _e77 = v[3u];
    let _e79 = f[1u];
    let _e82 = f[2u];
    return mix(mix(_e68, _e70, _e72), mix(_e75, _e77, _e79), _e82);
}

fn curtain_u0028_vf3_u003b(p_3: ptr<function, vec3<f32>>) -> f32 {
    var q: vec3<f32>;
    var param_8: vec3<f32>;
    var param_9: vec3<f32>;

    let _e18 = (*p_3);
    let _e20 = unnamed.uRain;
    q = (_e18 * mix(vec3<f32>(1.8f, 4.7f, 1.7f), vec3<f32>(3.8f, 1.6f, 2.8f), vec3(_e20)));
    let _e25 = unnamed.uDrift;
    let _e27 = unnamed.uT;
    let _e30 = q;
    let _e32 = (_e30.xz - ((_e25 * _e27) * 0.047f));
    q[0u] = _e32.x;
    q[2u] = _e32.y;
    let _e38 = (*p_3)[1u];
    let _e40 = unnamed.uRain;
    let _e44 = q[0u];
    q[0u] = (_e44 + ((_e38 * _e40) * 0.87f));
    let _e47 = q;
    param_8 = _e47;
    let _e48 = veilNoise_u0028_vf3_u003b((&param_8));
    let _e50 = q;
    let _e53 = unnamed.uT;
    param_9 = ((_e50 * 2.19f) + vec3<f32>(5f, (_e53 * 0.019f), 1f));
    let _e57 = veilNoise_u0028_vf3_u003b((&param_9));
    return ((0.7f * _e48) + (0.3f * _e57));
}

fn napeMist_u0028_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b(ro: ptr<function, vec3<f32>>, rd: ptr<function, vec3<f32>>, start: ptr<function, f32>, end: ptr<function, f32>) -> vec2<f32> {
    var stride: f32;
    var transmittance: f32;
    var litDrops: f32;
    var j: i32;
    var p_4: vec3<f32>;
    var rim: f32;
    var uv: vec2<f32>;
    var bank: f32;
    var param_10: vec3<f32>;
    var sprayTop: f32;
    var height: f32;
    var spray: f32;
    var lane: f32;
    var rain: f32;
    var param_11: vec3<f32>;
    var ceiling: f32;
    var back: vec3<f32>;
    var window: f32;
    var extinction: f32;
    var drop: f32;

    let _e73 = (*end);
    let _e74 = (*start);
    stride = ((_e73 - _e74) / 8f);
    transmittance = 1f;
    litDrops = 0f;
    j = 0i;
    loop {
        let _e77 = j;
        if (_e77 < 8i) {
            let _e79 = (*ro);
            let _e80 = (*rd);
            let _e81 = (*start);
            let _e82 = j;
            let _e85 = stride;
            p_4 = (_e79 + (_e80 * (_e81 + ((f32(_e82) + 0.5f) * _e85))));
            let _e91 = p_4[0u];
            let _e94 = p_4[2u];
            rim = (1f - smoothstep(0.72f, 1f, length(vec2<f32>((_e91 / 1.74f), ((_e94 + 0.16f) / 0.93f)))));
            let _e101 = p_4;
            let _e105 = unnamed.uDrift;
            let _e107 = unnamed.uT;
            uv = ((_e101.xz * vec2<f32>(3.4f, 2.6f)) - ((_e105 * _e107) * 0.062f));
            let _e112 = uv[0u];
            let _e114 = p_4[1u];
            let _e118 = p_4[1u];
            let _e121 = unnamed.uT;
            let _e125 = uv[1u];
            param_10 = vec3<f32>((_e112 + (0.53f * _e114)), ((1.34f * _e118) + (_e121 * 0.018f)), _e125);
            let _e127 = veilNoise_u0028_vf3_u003b((&param_10));
            bank = _e127;
            let _e128 = bank;
            let _e132 = p_4[0u];
            let _e135 = p_4[2u];
            let _e139 = unnamed.uT;
            sprayTop = ((0.074f + (0.109f * _e128)) + (0.03f * sin((((3.2f * _e132) - (2.4f * _e135)) + (_e139 * 0.18f)))));
            let _e146 = p_4[1u];
            let _e147 = sprayTop;
            let _e149 = bank;
            height = ((_e146 - _e147) / (0.073f + (0.048f * _e149)));
            let _e153 = height;
            let _e155 = height;
            spray = exp((-(_e153) * _e155));
            let _e159 = p_4[0u];
            let _e161 = p_4[2u];
            let _e165 = p_4[1u];
            let _e169 = p_4[2u];
            let _e172 = unnamed.uT;
            lane = (((_e159 - (0.41f * _e161)) + (0.29f * _e165)) + (0.29f * sin(((2.7f * _e169) + (_e172 * 0.11f)))));
            let _e178 = lane;
            let _e181 = unnamed.uT;
            let _e185 = p_4[1u];
            let _e188 = p_4[2u];
            let _e190 = bank;
            param_11 = vec3<f32>(((4.9f * _e178) - (_e181 * 0.074f)), (1.49f * _e185), ((2.6f * _e188) + (2.4f * _e190)));
            let _e194 = veilNoise_u0028_vf3_u003b((&param_11));
            rain = _e194;
            let _e196 = p_4[1u];
            ceiling = (1f - smoothstep(0.3f, 1.06f, _e196));
            let _e199 = p_4;
            back = ((_e199 - vec3<f32>(0.32f, 0.138f, -0.83f)) / vec3<f32>(0.74f, 0.235f, 0.39f));
            let _e202 = back;
            let _e203 = back;
            let _e208 = p_4[1u];
            window = (exp(-(dot(_e202, _e203))) * smoothstep(-0.024f, 0.085f, _e208));
            let _e211 = rim;
            let _e212 = spray;
            let _e213 = bank;
            let _e217 = ceiling;
            let _e218 = rain;
            extinction = (_e211 * ((_e212 * (0.2f + (1.36f * _e213))) + (_e217 * (0.053f + (1.17f * smoothstep(0.28f, 0.74f, _e218))))));
            let _e225 = stride;
            let _e227 = extinction;
            let _e229 = window;
            let _e234 = unnamed.uRain;
            let _e237 = unnamed.uWeather;
            let _e240 = unnamed.uPassFade;
            drop = (1f - exp(((((-(_e225) * ((0.48f * _e227) + (2.18f * _e229))) * _e234) * _e237) * _e240)));
            let _e244 = transmittance;
            let _e245 = drop;
            let _e247 = window;
            let _e249 = litDrops;
            litDrops = (_e249 + ((_e244 * _e245) * _e247));
            let _e251 = drop;
            let _e253 = transmittance;
            transmittance = (_e253 * (1f - _e251));
            continue;
        } else {
            break;
        }
        continuing {
            let _e255 = j;
            j = (_e255 + 1i);
        }
    }
    let _e257 = transmittance;
    let _e259 = litDrops;
    return vec2<f32>((1f - _e257), _e259);
}

fn dgFin_u0028_vf3_u003b_f1_u003b(p_5: ptr<function, vec3<f32>>, time: ptr<function, f32>) -> f32 {
    var flex: f32;
    var tip: f32;
    var t: f32;
    var lead: f32;
    var trail: f32;
    var cut: f32;

    let _e34 = (*p_5)[1u];
    flex = smoothstep(0.018f, 0.26f, _e34);
    let _e36 = flex;
    let _e38 = (*time);
    let _e41 = (*p_5)[1u];
    let _e47 = (*p_5)[0u];
    (*p_5)[0u] = (_e47 - ((0.03f * _e36) * sin(((0.37f * _e38) + (0.9f * _e41)))));
    let _e51 = (*p_5)[0u];
    let _e54 = flex;
    let _e56 = (*time);
    let _e62 = (*p_5)[2u];
    (*p_5)[2u] = (_e62 + ((0.67f + (0.13f * _e51)) + ((0.014f * _e54) * sin((0.43f * _e56)))));
    tip = 0.256f;
    let _e66 = (*p_5)[1u];
    let _e68 = tip;
    t = clamp(((_e66 + 0.03f) / _e68), 0f, 1f);
    let _e71 = t;
    let _e74 = t;
    let _e76 = t;
    lead = ((-0.11f + (0.48f * _e71)) + ((0.08f * _e74) * _e76));
    let _e79 = t;
    trail = (0.54f - (0.12f * _e79));
    let _e82 = (*p_5);
    cut = (length(((_e82.xy - vec2<f32>(0.56f, 0.194f)) * vec2<f32>(0.85f, 1f))) - 0.116f);
    let _e88 = lead;
    let _e90 = (*p_5)[0u];
    let _e93 = (*p_5)[0u];
    let _e94 = trail;
    let _e98 = (*p_5)[1u];
    let _e101 = (*p_5)[1u];
    let _e102 = tip;
    let _e107 = (*p_5)[2u];
    let _e109 = t;
    let _e112 = cut;
    return max(max(max((_e88 - _e90), (_e93 - _e94)), max((-0.12f - _e98), (_e101 - _e102))), max((abs(_e107) - mix(0.059f, 0.014f, _e109)), -(_e112)));
}

fn dgOval_u0028_vf3_u003b_vf3_u003b(p_6: ptr<function, vec3<f32>>, r: ptr<function, vec3<f32>>) -> f32 {
    var v_1: vec3<f32>;
    var k: f32;

    let _e7 = (*p_6);
    let _e8 = (*r);
    v_1 = (_e7 / _e8);
    let _e10 = v_1;
    k = length(_e10);
    let _e12 = k;
    let _e14 = k;
    let _e17 = v_1;
    let _e18 = (*r);
    return (((_e12 - 1f) * max(_e14, 0.001f)) / max(length((_e17 / _e18)), 0.003f));
}

fn contactDistance_u0028_vf3_u003b_f1_u003b(p_7: ptr<function, vec3<f32>>, t_1: ptr<function, f32>) -> f32 {
    var breath: f32;
    var q_1: vec3<f32>;
    var shoulder: f32;
    var shell: f32;
    var param_12: vec3<f32>;
    var param_13: vec3<f32>;
    var crest: f32;
    var crestLine: f32;
    var a: vec2<f32>;
    var vault: f32;
    var param_14: vec3<f32>;
    var param_15: f32;

    let _e58 = (*t_1);
    breath = sin((0.106f * _e58));
    let _e61 = breath;
    let _e64 = (*p_7)[1u];
    (*p_7)[1u] = (_e64 - (0.011f * _e61));
    let _e67 = (*p_7);
    q_1 = _e67;
    let _e69 = (*p_7)[0u];
    let _e72 = (*p_7)[0u];
    let _e75 = (*p_7)[0u];
    let _e79 = q_1[2u];
    q_1[2u] = (_e79 + ((0.072f * _e69) + ((0.048f * _e72) * _e75)));
    let _e83 = (*p_7)[0u];
    let _e87 = (*p_7)[0u];
    shoulder = exp(((-2.9f * (_e83 + 0.42f)) * (_e87 + 0.42f)));
    let _e92 = (*p_7)[0u];
    let _e96 = (*p_7)[0u];
    let _e99 = (*p_7)[0u];
    let _e102 = shoulder;
    let _e106 = (*p_7)[0u];
    let _e113 = q_1[1u];
    q_1[1u] = (_e113 + ((((0.252f + (0.15f * _e92)) + ((0.15f * _e96) * _e99)) - (0.088f * _e102)) + (0.032f * sin(((3.1f * _e106) + 0.8f)))));
    let _e116 = shoulder;
    let _e119 = (*p_7)[0u];
    let _e125 = q_1[2u];
    q_1[2u] = (_e125 + ((0.083f * _e116) - (0.043f * sin((2.2f * _e119)))));
    let _e128 = q_1;
    param_12 = _e128;
    param_13 = vec3<f32>(1.69f, 1.075f, 0.46f);
    let _e129 = dgOval_u0028_vf3_u003b_vf3_u003b((&param_12), (&param_13));
    shell = _e129;
    let _e131 = (*p_7)[1u];
    let _e133 = (*p_7)[0u];
    let _e136 = (*p_7)[0u];
    let _e140 = (*p_7)[0u];
    let _e144 = (*p_7)[2u];
    crest = (((_e131 + ((0.093f * _e133) * _e136)) + (0.06f * _e140)) + (0.145f * _e144));
    let _e147 = crest;
    let _e153 = crest;
    let _e156 = (*p_7)[0u];
    crestLine = (exp((-(abs((_e147 - 0.922f))) * 37f)) + (0.57f * exp((-(abs(((_e153 - 0.862f) - (0.024f * _e156)))) * 53f))));
    let _e165 = crestLine;
    let _e168 = (*p_7)[0u];
    let _e173 = shell;
    shell = (_e173 - ((0.014f * _e165) * (1f - smoothstep(0.95f, 1.58f, abs(_e168)))));
    let _e176 = (*p_7)[0u];
    let _e179 = q_1[2u];
    let _e183 = (*p_7)[1u];
    let _e186 = (*p_7)[0u];
    let _e190 = q_1[2u];
    a = vec2<f32>(((_e176 - 0.31f) + (0.13f * _e179)), (((_e183 + 0.054f) + (0.026f * _e186)) + (0.04f * _e190)));
    let _e195 = a[0u];
    let _e198 = a[0u];
    let _e201 = a[0u];
    let _e205 = a[0u];
    let _e208 = q_1[2u];
    let _e215 = a[1u];
    a[1u] = (_e215 + (((0.102f * _e195) + ((0.069f * _e198) * _e201)) + (0.019f * sin(((4.2f * _e205) - (2.7f * _e208))))));
    let _e218 = a;
    vault = ((length((_e218 / vec2<f32>(0.637f, 0.304f))) - 1f) * 0.304f);
    let _e223 = shell;
    let _e224 = vault;
    shell = max(_e223, -(_e224));
    let _e227 = shell;
    let _e228 = (*p_7);
    param_14 = _e228;
    let _e229 = (*t_1);
    param_15 = _e229;
    let _e230 = dgFin_u0028_vf3_u003b_f1_u003b((&param_14), (&param_15));
    return min(_e227, _e230);
}

fn veilInterval_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(ro_1: ptr<function, vec3<f32>>, dir: ptr<function, vec3<f32>>, lo: ptr<function, vec3<f32>>, hi: ptr<function, vec3<f32>>) -> vec2<f32> {
    var safeDir: vec3<f32>;
    var a_1: vec3<f32>;
    var b: vec3<f32>;
    var near: vec3<f32>;
    var far: vec3<f32>;

    let _e14 = (*dir);
    let _e15 = (*dir);
    safeDir = select(vec3<f32>(0.00001f, 0.00001f, 0.00001f), _e14, (abs(_e15) > vec3<f32>(0.00001f, 0.00001f, 0.00001f)));
    let _e19 = (*lo);
    let _e20 = (*ro_1);
    let _e22 = safeDir;
    a_1 = ((_e19 - _e20) / _e22);
    let _e24 = (*hi);
    let _e25 = (*ro_1);
    let _e27 = safeDir;
    b = ((_e24 - _e25) / _e27);
    let _e29 = a_1;
    let _e30 = b;
    near = min(_e29, _e30);
    let _e32 = a_1;
    let _e33 = b;
    far = max(_e32, _e33);
    let _e36 = near[0u];
    let _e38 = near[1u];
    let _e40 = near[2u];
    let _e45 = far[0u];
    let _e47 = far[1u];
    let _e49 = far[2u];
    return vec2<f32>(max(0f, max(_e36, max(_e38, _e40))), min(_e45, min(_e47, _e49)));
}

fn main_1() {
    var ro_2: vec3<f32>;
    var dir_1: vec3<f32>;
    var span: vec2<f32>;
    var param_16: vec3<f32>;
    var param_17: vec3<f32>;
    var param_18: vec3<f32>;
    var param_19: vec3<f32>;
    var t_2: f32;
    var d: f32;
    var j_1: i32;
    var param_20: vec3<f32>;
    var param_21: f32;
    var hit: bool;
    var spray_1: vec2<f32>;
    var local: f32;
    var param_22: vec3<f32>;
    var param_23: vec3<f32>;
    var param_24: f32;
    var param_25: f32;
    var at: vec3<f32>;
    var local_1: f32;
    var fog: f32;
    var param_26: vec3<f32>;
    var low: f32;
    var dist: f32;
    var aerial: f32;
    var weight: f32;
    var form: f32;
    var lit: vec3<f32>;
    var h: vec2<f32>;
    var n: vec3<f32>;
    var param_27: vec3<f32>;
    var param_28: f32;
    var param_29: vec3<f32>;
    var param_30: f32;
    var param_31: vec3<f32>;
    var param_32: f32;
    var param_33: vec3<f32>;
    var param_34: f32;
    var g: f32;
    var param_35: vec3<f32>;
    var h2_: f32;
    var param_36: vec3<f32>;
    var diffuse: f32;
    var rim_1: f32;
    var folds: f32;
    var wetFace: f32;
    var run: f32;
    var param_37: vec3<f32>;
    var fin: f32;
    var airlight: vec3<f32>;
    var scattered: vec3<f32>;
    var clip: vec4<f32>;
    var param_38: vec3<f32>;
    var solidDepth: f32;
    var local_2: f32;
    var phi_1071_: bool;

    let _e129 = unnamed.uLocalEye;
    ro_2 = _e129;
    let _e130 = vBound_1;
    let _e131 = ro_2;
    dir_1 = normalize((_e130 - _e131));
    let _e134 = ro_2;
    param_16 = _e134;
    let _e135 = dir_1;
    param_17 = _e135;
    param_18 = vec3<f32>(-1.73f, -0.18f, -1.02f);
    param_19 = vec3<f32>(1.73f, 1.18f, 0.67f);
    let _e136 = veilInterval_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_16), (&param_17), (&param_18), (&param_19));
    span = _e136;
    let _e138 = span[1u];
    let _e140 = span[0u];
    if (_e138 <= _e140) {
        discard;
    }
    let _e143 = span[0u];
    t_2 = _e143;
    d = 0.1f;
    j_1 = 0i;
    loop {
        let _e144 = j_1;
        if (_e144 < 62i) {
            let _e146 = t_2;
            let _e148 = span[1u];
            if (_e146 > _e148) {
                break;
            }
            let _e150 = ro_2;
            let _e151 = dir_1;
            let _e152 = t_2;
            param_20 = (_e150 + (_e151 * _e152));
            let _e156 = unnamed.uT;
            param_21 = _e156;
            let _e157 = contactDistance_u0028_vf3_u003b_f1_u003b((&param_20), (&param_21));
            d = _e157;
            let _e158 = d;
            if (_e158 < 0.0018f) {
                break;
            }
            let _e160 = d;
            let _e163 = t_2;
            t_2 = (_e163 + clamp((_e160 * 0.77f), 0.0017f, 0.24f));
            continue;
        } else {
            break;
        }
        continuing {
            let _e165 = j_1;
            j_1 = (_e165 + 1i);
        }
    }
    let _e167 = t_2;
    let _e169 = span[1u];
    let _e171 = d;
    hit = ((_e167 <= _e169) && (_e171 < 0.0018f));
    let _e174 = hit;
    if _e174 {
        let _e175 = t_2;
        local = _e175;
    } else {
        let _e177 = span[1u];
        local = _e177;
    }
    let _e178 = ro_2;
    param_22 = _e178;
    let _e179 = dir_1;
    param_23 = _e179;
    let _e181 = span[0u];
    param_24 = _e181;
    let _e182 = local;
    param_25 = _e182;
    let _e183 = napeMist_u0028_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b((&param_22), (&param_23), (&param_24), (&param_25));
    spray_1 = _e183;
    let _e184 = hit;
    let _e185 = !(_e184);
    phi_1071_ = _e185;
    if _e185 {
        let _e187 = spray_1[0u];
        phi_1071_ = (_e187 < 0.003f);
    }
    let _e190 = phi_1071_;
    if _e190 {
        discard;
    }
    let _e191 = ro_2;
    let _e192 = dir_1;
    let _e193 = hit;
    if _e193 {
        let _e194 = t_2;
        local_1 = _e194;
    } else {
        let _e196 = span[1u];
        local_1 = _e196;
    }
    let _e197 = local_1;
    at = (_e191 + (_e192 * _e197));
    let _e200 = at;
    param_26 = _e200;
    let _e201 = curtain_u0028_vf3_u003b((&param_26));
    fog = _e201;
    let _e203 = at[1u];
    low = (1f - smoothstep(0.015f, 0.265f, _e203));
    let _e206 = at;
    let _e207 = ro_2;
    let _e211 = unnamed.uScale;
    dist = (length((_e206 - _e207)) * _e211);
    let _e213 = dist;
    let _e218 = unnamed.uFogDen;
    aerial = exp(((-(max(0f, (_e213 - 65f))) * _e218) * 0.44f));
    let _e222 = fog;
    let _e225 = low;
    let _e229 = aerial;
    let _e233 = unnamed.uWeather;
    let _e236 = unnamed.uPassFade;
    weight = (((((0.998f - (0.024f * _e222)) * (0.996f - (0.22f * _e225))) * mix(0.89f, 1f, _e229)) * _e233) * _e236);
    let _e239 = unnamed.uT;
    let _e242 = at[0u];
    let _e248 = weight;
    weight = (_e248 * (0.986f + (0.014f * sin(((_e239 * 0.16f) + (0.42f * _e242))))));
    let _e250 = hit;
    let _e251 = weight;
    form = select(0f, _e251, _e250);
    let _e254 = unnamed.uMist;
    lit = _e254;
    let _e255 = hit;
    if _e255 {
        h = vec2<f32>(0.003f, -0.003f);
        let _e256 = h;
        let _e258 = at;
        let _e259 = h;
        param_27 = (_e258 + _e259.xyy);
        let _e263 = unnamed.uT;
        param_28 = _e263;
        let _e264 = contactDistance_u0028_vf3_u003b_f1_u003b((&param_27), (&param_28));
        let _e266 = h;
        let _e268 = at;
        let _e269 = h;
        param_29 = (_e268 + _e269.yyx);
        let _e273 = unnamed.uT;
        param_30 = _e273;
        let _e274 = contactDistance_u0028_vf3_u003b_f1_u003b((&param_29), (&param_30));
        let _e277 = h;
        let _e279 = at;
        let _e280 = h;
        param_31 = (_e279 + _e280.yxy);
        let _e284 = unnamed.uT;
        param_32 = _e284;
        let _e285 = contactDistance_u0028_vf3_u003b_f1_u003b((&param_31), (&param_32));
        let _e288 = h;
        let _e290 = at;
        let _e291 = h;
        param_33 = (_e290 + _e291.xxx);
        let _e295 = unnamed.uT;
        param_34 = _e295;
        let _e296 = contactDistance_u0028_vf3_u003b_f1_u003b((&param_33), (&param_34));
        n = normalize(((((_e256.xyy * _e264) + (_e266.yyx * _e274)) + (_e277.yxy * _e285)) + (_e288.xxx * _e296)));
        let _e300 = at;
        param_35 = (_e300 * 8.5f);
        let _e302 = veilNoise_u0028_vf3_u003b((&param_35));
        g = _e302;
        let _e303 = at;
        param_36 = ((_e303 * 25f) + vec3<f32>(0f, 0f, 4f));
        let _e306 = veilNoise_u0028_vf3_u003b((&param_36));
        h2_ = _e306;
        let _e307 = n;
        diffuse = max(dot(_e307, vec3<f32>(-0.36758703f, 0.8296965f, -0.42009947f)), 0f);
        let _e310 = n;
        let _e311 = dir_1;
        let _e318 = n[1u];
        rim_1 = (pow((1f - abs(dot(_e310, -(_e311)))), 2.35f) * smoothstep(0.1f, 0.82f, _e318));
        let _e322 = at[1u];
        let _e324 = at[0u];
        let _e327 = at[0u];
        let _e331 = at[2u];
        let _e335 = g;
        let _e341 = diffuse;
        folds = ((0.055f * max(0f, sin(((((_e322 + ((0.112f * _e324) * _e327)) + (0.11f * _e331)) * 71f) + (_e335 * 4f))))) * _e341);
        let _e344 = unnamed.uMist;
        let _e346 = diffuse;
        let _e349 = folds;
        let _e351 = h2_;
        let _e356 = unnamed.uFlash;
        let _e359 = rim_1;
        lit = (((_e344 + vec3<f32>(0.035f, 0.044f, 0.048f)) * (((0.059f + (0.115f * _e346)) + _e349) + (0.026f * _e351))) + vec3(((0.055f + (0.17f * _e356)) * _e359)));
        let _e363 = n;
        wetFace = (0.5f + (0.5f * dot(_e363, vec3<f32>(-0.4180605f, 0.51759875f, 0.7465366f))));
        let _e368 = at[0u];
        let _e370 = g;
        let _e374 = at[1u];
        let _e377 = at[2u];
        param_37 = vec3<f32>(((18f * _e368) + (2.7f * _e370)), (4f * _e374), (12f * _e377));
        let _e380 = veilNoise_u0028_vf3_u003b((&param_37));
        run = _e380;
        let _e382 = unnamed.uMist;
        let _e385 = wetFace;
        let _e389 = run;
        let _e392 = diffuse;
        let _e396 = lit;
        lit = (_e396 + ((((_e382 + vec3(0.075f)) * (0.035f + (0.089f * _e385))) * smoothstep(0.34f, 0.71f, _e389)) * (0.28f + (0.72f * _e392))));
        let _e399 = at[2u];
        let _e402 = at[0u];
        fin = smoothstep(0.47f, 0.61f, (-(_e399) - (0.13f * _e402)));
        let _e406 = lit;
        let _e408 = unnamed.uMist;
        let _e409 = fog;
        let _e412 = low;
        let _e417 = fin;
        lit = (mix(_e406, _e408, vec3(((0.075f + (0.09f * _e409)) + (0.13f * _e412)))) * mix(1f, 0.74f, _e417));
    }
    let _e421 = unnamed.uMist;
    let _e424 = unnamed.uFlash;
    airlight = ((_e421 * vec3<f32>(0.96f, 1.01f, 1.025f)) + (vec3<f32>(0.16f, 0.18f, 0.21f) * _e424));
    let _e427 = airlight;
    let _e429 = spray_1[0u];
    let _e432 = unnamed.uMist;
    let _e436 = spray_1[1u];
    scattered = ((_e427 * _e429) + (((_e432 * 0.77f) + vec3<f32>(0.171f, 0.182f, 0.168f)) * _e436));
    let _e439 = lit;
    let _e440 = form;
    let _e443 = spray_1[0u];
    let _e446 = scattered;
    let _e447 = (((_e439 * _e440) * (1f - _e443)) + _e446);
    let _e448 = form;
    let _e449 = form;
    let _e452 = spray_1[0u];
    o = vec4<f32>(_e447.x, _e447.y, _e447.z, (_e448 + ((1f - _e449) * _e452)));
    let _e460 = unnamed.uVP;
    let _e461 = at;
    param_38 = _e461;
    let _e462 = veilWorld_u0028_vf3_u003b((&param_38));
    clip = (_e460 * vec4<f32>(_e462.x, _e462.y, _e462.z, 1f));
    let _e469 = unnamed.uWeather;
    let _e471 = unnamed.uPassFade;
    solidDepth = smoothstep(0.72f, 0.98f, (_e469 * _e471));
    let _e474 = hit;
    if _e474 {
        let _e476 = clip[2u];
        let _e479 = clip[3u];
        let _e483 = solidDepth;
        local_2 = mix(1f, clamp((0.5f + ((0.5f * _e476) / _e479)), 0f, 1f), _e483);
    } else {
        local_2 = 1f;
    }
    let _e485 = local_2;
    gl_FragDepth = _e485;
    return;
}

@fragment 
fn main(@location(0) vBound: vec3<f32>) -> FragmentOutput {
    vBound_1 = vBound;
    main_1();
    let _e4 = o;
    let _e5 = gl_FragDepth;
    return FragmentOutput(_e4, _e5);
}
