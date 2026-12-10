// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "sea surface film" (frag, GLSL sha256 504683cd8664).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;

fn seed_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> vec2<f32> {
    var h: vec3<f32>;

    let _e4 = (*p);
    h = fract((_e4.xyx * vec3<f32>(0.1031f, 0.103f, 0.0973f)));
    let _e8 = h;
    let _e9 = h;
    let _e14 = h;
    h = (_e14 + vec3(dot(_e8, (_e9.yzx + vec3(33.33f)))));
    let _e17 = h;
    let _e19 = h;
    let _e22 = h;
    return fract(((_e17.xx + _e19.yz) * _e22.zy));
}

fn surfaceSlopes_u0028_vf2_u003b(uv: ptr<function, vec2<f32>>) -> vec2<f32> {
    var slope: vec2<f32>;
    var i: i32;
    var band: f32;
    var variation: vec2<f32>;
    var param: vec2<f32>;
    var radius: f32;
    var angle: f32;
    var wave: vec2<f32>;
    var km: f32;
    var direction: vec2<f32>;
    var spread: f32;
    var amplitude: f32;
    var phase: f32;
    var cs: f32;
    var sn: f32;

    slope = vec2<f32>(0f, 0f);
    i = 0i;
    loop {
        let _e45 = i;
        if (_e45 < 48i) {
            let _e47 = i;
            band = f32(_e47);
            let _e49 = band;
            let _e51 = band;
            param = vec2<f32>((_e49 + 17f), ((_e51 * 0.31f) + 28.9f));
            let _e55 = seed_u0028_vf2_u003b((&param));
            variation = _e55;
            let _e56 = band;
            radius = exp2(mix(1.5f, 6.2f, fract(((_e56 * 0.618034f) + 0.329f))));
            let _e62 = band;
            let _e67 = band;
            let _e77 = variation[0u];
            angle = (((6.2831855f * fract(((_e62 * 0.754878f) + 0.173f))) + (0.45f * sin((6.2831855f * (fract(((_e67 * 0.754878f) + 0.173f)) - 0.5f))))) + ((_e77 - 0.5f) * 0.28f));
            let _e81 = radius;
            let _e82 = angle;
            let _e84 = angle;
            wave = floor(((vec2<f32>(cos(_e82), sin(_e84)) * _e81) + vec2(0.5f)));
            let _e91 = wave;
            km = length(_e91);
            let _e93 = km;
            if (_e93 < 1.5f) {
                wave = vec2<f32>(2f, 1f);
                let _e95 = wave;
                km = length(_e95);
            }
            let _e97 = wave;
            let _e98 = km;
            direction = (_e97 / vec2(_e98));
            let _e102 = direction[0u];
            spread = (0.4f + (0.6f * pow(abs(_e102), 1.25f)));
            let _e107 = km;
            let _e111 = variation[1u];
            let _e115 = spread;
            amplitude = ((pow((_e107 * 0.25f), -0.22f) * (0.66f + (0.68f * _e111))) * _e115);
            let _e117 = wave;
            let _e118 = (*uv);
            let _e121 = variation[0u];
            phase = (6.2831855f * (dot(_e117, _e118) + _e121));
            let _e124 = phase;
            cs = cos(_e124);
            let _e126 = phase;
            sn = sin(_e126);
            let _e128 = direction;
            let _e129 = amplitude;
            let _e131 = cs;
            let _e132 = cs;
            let _e133 = cs;
            let _e135 = sn;
            let _e136 = sn;
            let _e142 = slope;
            slope = (_e142 + ((_e128 * _e129) * (_e131 + (0.2f * ((_e132 * _e133) - (_e135 * _e136))))));
            continue;
        } else {
            break;
        }
        continuing {
            let _e144 = i;
            i = (_e144 + 1i);
        }
    }
    let _e146 = slope;
    return (_e146 * 0.092f);
}

fn foamCells_u0028_vf2_u003b_f1_u003b(uv_1: ptr<function, vec2<f32>>, n: ptr<function, f32>) -> vec2<f32> {
    var p_1: vec2<f32>;
    var i_1: vec2<f32>;
    var f: vec2<f32>;
    var d1_: f32;
    var d2_: f32;
    var y: i32;
    var x: i32;
    var k: vec2<f32>;
    var r: vec2<f32>;
    var param_1: vec2<f32>;
    var d: f32;

    let _e18 = (*uv_1);
    let _e19 = (*n);
    p_1 = (_e18 * _e19);
    let _e21 = p_1;
    i_1 = floor(_e21);
    let _e23 = p_1;
    f = fract(_e23);
    d1_ = 5f;
    d2_ = 5f;
    y = -1i;
    loop {
        let _e25 = y;
        if (_e25 <= 1i) {
            x = -1i;
            loop {
                let _e27 = x;
                if (_e27 <= 1i) {
                    let _e29 = x;
                    let _e31 = y;
                    k = vec2<f32>(f32(_e29), f32(_e31));
                    let _e34 = k;
                    let _e37 = i_1;
                    let _e38 = k;
                    let _e39 = (_e37 + _e38);
                    let _e40 = (*n);
                    let _e41 = vec2(_e40);
                    param_1 = (_e39 - (floor((_e39 / _e41)) * _e41));
                    let _e46 = seed_u0028_vf2_u003b((&param_1));
                    let _e49 = f;
                    r = (((_e34 + vec2(0.06f)) + (_e46 * 0.88f)) - _e49);
                    let _e51 = r;
                    let _e52 = r;
                    d = dot(_e51, _e52);
                    let _e54 = d2_;
                    let _e55 = d;
                    let _e56 = d1_;
                    d2_ = min(_e54, max(_e55, _e56));
                    let _e59 = d1_;
                    let _e60 = d;
                    d1_ = min(_e59, _e60);
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e62 = x;
                    x = (_e62 + 1i);
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e64 = y;
            y = (_e64 + 1i);
        }
    }
    let _e66 = d1_;
    let _e68 = d2_;
    let _e70 = d1_;
    return vec2<f32>(sqrt(_e66), (sqrt(_e68) - sqrt(_e70)));
}

fn noiseAt_u0028_vf2_u003b_f1_u003b(uv_2: ptr<function, vec2<f32>>, cells: ptr<function, f32>) -> f32 {
    var p_2: vec2<f32>;
    var i_2: vec2<f32>;
    var f_1: vec2<f32>;
    var param_2: vec2<f32>;
    var param_3: vec2<f32>;
    var param_4: vec2<f32>;
    var param_5: vec2<f32>;

    let _e16 = (*uv_2);
    let _e17 = (*cells);
    p_2 = (_e16 * _e17);
    let _e19 = p_2;
    i_2 = floor(_e19);
    let _e21 = p_2;
    f_1 = fract(_e21);
    let _e23 = f_1;
    let _e24 = f_1;
    let _e26 = f_1;
    f_1 = ((_e23 * _e24) * (vec2(3f) - (_e26 * 2f)));
    let _e31 = i_2;
    let _e32 = (*cells);
    let _e33 = vec2(_e32);
    param_2 = (_e31 - (floor((_e31 / _e33)) * _e33));
    let _e38 = seed_u0028_vf2_u003b((&param_2));
    let _e40 = i_2;
    let _e41 = (_e40 + vec2<f32>(1f, 0f));
    let _e42 = (*cells);
    let _e43 = vec2(_e42);
    param_3 = (_e41 - (floor((_e41 / _e43)) * _e43));
    let _e48 = seed_u0028_vf2_u003b((&param_3));
    let _e51 = f_1[0u];
    let _e53 = i_2;
    let _e54 = (_e53 + vec2<f32>(0f, 1f));
    let _e55 = (*cells);
    let _e56 = vec2(_e55);
    param_4 = (_e54 - (floor((_e54 / _e56)) * _e56));
    let _e61 = seed_u0028_vf2_u003b((&param_4));
    let _e63 = i_2;
    let _e65 = (_e63 + vec2(1f));
    let _e66 = (*cells);
    let _e67 = vec2(_e66);
    param_5 = (_e65 - (floor((_e65 / _e67)) * _e67));
    let _e72 = seed_u0028_vf2_u003b((&param_5));
    let _e75 = f_1[0u];
    let _e78 = f_1[1u];
    return mix(mix(_e38.x, _e48.x, _e51), mix(_e61.x, _e72.x, _e75), _e78);
}

fn main_1() {
    var uv_3: vec2<f32>;
    var broad: vec2<f32>;
    var param_6: vec2<f32>;
    var param_7: f32;
    var param_8: vec2<f32>;
    var param_9: f32;
    var strands: f32;
    var param_10: vec2<f32>;
    var param_11: f32;
    var filmUV: vec2<f32>;
    var param_12: vec2<f32>;
    var param_13: f32;
    var param_14: vec2<f32>;
    var param_15: f32;
    var param_16: vec2<f32>;
    var param_17: f32;
    var large: vec2<f32>;
    var param_18: vec2<f32>;
    var param_19: f32;
    var small: vec2<f32>;
    var param_20: vec2<f32>;
    var param_21: f32;
    var beads: vec2<f32>;
    var param_22: vec2<f32>;
    var param_23: f32;
    var web: f32;
    var beadsRim: f32;
    var fineWeb: f32;
    var membranes: f32;
    var islands: f32;
    var param_24: vec2<f32>;
    var param_25: f32;
    var param_26: vec2<f32>;
    var param_27: f32;
    var param_28: vec2<f32>;
    var param_29: f32;
    var aeration: f32;
    var slope_1: vec2<f32>;
    var param_30: vec2<f32>;

    let _e82 = vUv_1;
    uv_3 = _e82;
    let _e83 = uv_3;
    param_6 = _e83;
    param_7 = 5f;
    let _e84 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_6), (&param_7));
    let _e85 = uv_3;
    param_8 = (_e85 + vec2(0.41f));
    param_9 = 7f;
    let _e88 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_8), (&param_9));
    broad = (vec2<f32>(_e84, _e88) - vec2(0.5f));
    let _e92 = uv_3;
    let _e93 = broad;
    param_10 = (_e92 + (_e93 * 0.027f));
    param_11 = 23f;
    let _e96 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_10), (&param_11));
    strands = _e96;
    let _e97 = uv_3;
    let _e98 = broad;
    let _e101 = strands;
    let _e102 = uv_3;
    param_12 = (_e102.yx + vec2(0.27f));
    param_13 = 27f;
    let _e106 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_12), (&param_13));
    let _e110 = uv_3;
    param_14 = _e110;
    param_15 = 54f;
    let _e111 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_14), (&param_15));
    let _e112 = uv_3;
    param_16 = (_e112 + vec2(0.37f));
    param_17 = 62f;
    let _e115 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_16), (&param_17));
    filmUV = (((_e97 + (_e98 * 0.061f)) + (vec2<f32>(_e101, _e106) * 0.017f)) + (vec2<f32>(_e111, _e115) * 0.006f));
    let _e119 = filmUV;
    param_18 = _e119;
    param_19 = 13f;
    let _e120 = foamCells_u0028_vf2_u003b_f1_u003b((&param_18), (&param_19));
    large = _e120;
    let _e121 = filmUV;
    param_20 = (_e121 + vec2<f32>(0.13f, -0.23f));
    param_21 = 41f;
    let _e123 = foamCells_u0028_vf2_u003b_f1_u003b((&param_20), (&param_21));
    small = _e123;
    let _e124 = uv_3;
    let _e125 = broad;
    param_22 = (_e124 + (_e125 * 0.006f));
    param_23 = 89f;
    let _e128 = foamCells_u0028_vf2_u003b_f1_u003b((&param_22), (&param_23));
    beads = _e128;
    let _e130 = large[1u];
    web = (1f - smoothstep(0.012f, 0.108f, _e130));
    let _e134 = beads[0u];
    beadsRim = (1f - smoothstep(0.035f, 0.17f, abs((_e134 - 0.28f))));
    let _e140 = small[1u];
    fineWeb = (1f - smoothstep(0.015f, 0.133f, _e140));
    let _e143 = web;
    let _e144 = strands;
    let _e148 = fineWeb;
    let _e149 = strands;
    let _e154 = beadsRim;
    membranes = clamp((((_e143 * (0.49f + (0.48f * _e144))) + (_e148 * (0.18f + (0.54f * _e149)))) + (0.27f * _e154)), 0f, 1f);
    let _e158 = filmUV;
    param_24 = _e158;
    param_25 = 5f;
    let _e159 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_24), (&param_25));
    let _e161 = filmUV;
    param_26 = _e161;
    param_27 = 13f;
    let _e162 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_26), (&param_27));
    let _e165 = strands;
    let _e168 = filmUV;
    param_28 = _e168;
    param_29 = 49f;
    let _e169 = noiseAt_u0028_vf2_u003b_f1_u003b((&param_28), (&param_29));
    islands = ((((0.43f * _e159) + (0.27f * _e162)) + (0.17f * _e165)) + (0.13f * _e169));
    let _e172 = islands;
    let _e174 = fineWeb;
    let _e178 = small[1u];
    aeration = clamp(((smoothstep(0.37f, 0.63f, _e172) + (0.38f * _e174)) - (0.32f * smoothstep(0.21f, 0.61f, _e178))), 0f, 1f);
    let _e183 = uv_3;
    param_30 = _e183;
    let _e184 = surfaceSlopes_u0028_vf2_u003b((&param_30));
    slope_1 = _e184;
    let _e185 = slope_1;
    let _e190 = clamp((vec2(0.5f) + _e185), vec2(0f), vec2(1f));
    let _e191 = membranes;
    let _e192 = aeration;
    o = vec4<f32>(_e190.x, _e190.y, _e191, _e192);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
