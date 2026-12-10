// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "ocean spectral detail" (frag, GLSL sha256 170d72b8a6a5).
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

fn main_1() {
    var uv: vec2<f32>;
    var disp: vec2<f32>;
    var sMed: vec2<f32>;
    var sCap: vec2<f32>;
    var i: i32;
    var fi: f32;
    var u1_: f32;
    var u2_: f32;
    var rnd: vec2<f32>;
    var param: vec2<f32>;
    var r: f32;
    var ang: f32;
    var kv: vec2<f32>;
    var km: f32;
    var dir: vec2<f32>;
    var spread: f32;
    var amp: f32;
    var ph: f32;
    var cs: f32;
    var sn: f32;
    var advMed: vec2<f32>;
    var i_1: i32;
    var fi_1: f32;
    var u1_1: f32;
    var u2_1: f32;
    var rnd_1: vec2<f32>;
    var param_1: vec2<f32>;
    var r_1: f32;
    var ang_1: f32;
    var kv_1: vec2<f32>;
    var km_1: f32;
    var dir_1: vec2<f32>;
    var spread_1: f32;
    var amp_1: f32;
    var ph_1: f32;
    var advCap: vec2<f32>;
    var i_2: i32;
    var fi_2: f32;
    var u1_2: f32;
    var u2_2: f32;
    var rnd_2: vec2<f32>;
    var param_2: vec2<f32>;
    var r_2: f32;
    var ang_2: f32;
    var kv_2: vec2<f32>;
    var km_2: f32;
    var dir_2: vec2<f32>;
    var spread_2: f32;
    var amp_2: f32;
    var ph_2: f32;

    let _e120 = vUv_1;
    uv = _e120;
    disp = vec2<f32>(0f, 0f);
    sMed = vec2<f32>(0f, 0f);
    sCap = vec2<f32>(0f, 0f);
    i = 0i;
    loop {
        let _e121 = i;
        if (_e121 < 24i) {
            let _e123 = i;
            fi = f32(_e123);
            let _e125 = fi;
            u1_ = fract(((_e125 * 0.618034f) + 0.071f));
            let _e129 = fi;
            u2_ = fract(((_e129 * 0.7548777f) + 0.193f));
            let _e133 = fi;
            let _e135 = fi;
            param = vec2<f32>((_e133 + 11.3f), ((_e135 * 0.47f) + 3.7f));
            let _e139 = seed_u0028_vf2_u003b((&param));
            rnd = _e139;
            let _e140 = u1_;
            r = exp(mix(0.6931472f, 2.3025851f, _e140));
            let _e143 = u2_;
            let _e146 = u2_;
            let _e153 = rnd[0u];
            ang = ((((_e143 - 0.5f) * 6.2831855f) + (0.56f * sin(((_e146 - 0.5f) * 6.2831855f)))) + ((_e153 - 0.5f) * 0.22f));
            let _e157 = r;
            let _e158 = ang;
            let _e160 = ang;
            kv = floor(((vec2<f32>(cos(_e158), sin(_e160)) * _e157) + vec2(0.5f)));
            let _e167 = kv;
            km = length(_e167);
            let _e169 = km;
            if (_e169 < 1.8f) {
                kv = vec2<f32>(2f, 1f);
                let _e171 = kv;
                km = length(_e171);
            }
            let _e173 = kv;
            let _e174 = km;
            dir = (_e173 / vec2(_e174));
            let _e178 = dir[0u];
            spread = (0.28f + (0.72f * pow(abs(_e178), 1.45f)));
            let _e183 = km;
            let _e187 = rnd[1u];
            let _e191 = spread;
            amp = ((pow((_e183 / 4f), -0.26f) * (0.65f + (0.7f * _e187))) * _e191);
            let _e193 = kv;
            let _e194 = uv;
            let _e197 = rnd[0u];
            ph = (6.2831855f * (dot(_e193, _e194) + _e197));
            let _e200 = ph;
            cs = cos(_e200);
            let _e202 = ph;
            sn = sin(_e202);
            let _e204 = dir;
            let _e205 = amp;
            let _e206 = cs;
            let _e207 = cs;
            let _e208 = cs;
            let _e210 = sn;
            let _e211 = sn;
            let _e218 = sMed;
            sMed = (_e218 + (_e204 * (_e205 * (_e206 + (0.28f * ((_e207 * _e208) - (_e210 * _e211)))))));
            let _e220 = dir;
            let _e221 = amp;
            let _e222 = km;
            let _e224 = sn;
            let _e227 = disp;
            disp = (_e227 + (_e220 * ((_e221 / _e222) * _e224)));
            continue;
        } else {
            break;
        }
        continuing {
            let _e229 = i;
            i = (_e229 + 1i);
        }
    }
    let _e231 = uv;
    let _e232 = disp;
    advMed = (_e231 - (_e232 * 0.02f));
    i_1 = 0i;
    loop {
        let _e235 = i_1;
        if (_e235 < 48i) {
            let _e237 = i_1;
            fi_1 = f32(_e237);
            let _e239 = fi_1;
            u1_1 = fract(((_e239 * 0.618034f) + 0.317f));
            let _e243 = fi_1;
            u2_1 = fract(((_e243 * 0.7548777f) + 0.611f));
            let _e247 = fi_1;
            let _e249 = fi_1;
            param_1 = vec2<f32>((_e247 + 91.7f), ((_e249 * 0.61f) + 27.1f));
            let _e253 = seed_u0028_vf2_u003b((&param_1));
            rnd_1 = _e253;
            let _e254 = u1_1;
            r_1 = exp(mix(2.1400661f, 3.583519f, _e254));
            let _e257 = u2_1;
            let _e260 = u2_1;
            let _e267 = rnd_1[0u];
            ang_1 = ((((_e257 - 0.5f) * 6.2831855f) + (0.54f * sin(((_e260 - 0.5f) * 6.2831855f)))) + ((_e267 - 0.5f) * 0.26f));
            let _e271 = r_1;
            let _e272 = ang_1;
            let _e274 = ang_1;
            kv_1 = floor(((vec2<f32>(cos(_e272), sin(_e274)) * _e271) + vec2(0.5f)));
            let _e281 = kv_1;
            km_1 = length(_e281);
            let _e283 = km_1;
            if (_e283 < 4f) {
                kv_1 = vec2<f32>(5f, 3f);
                let _e285 = kv_1;
                km_1 = length(_e285);
            }
            let _e287 = kv_1;
            let _e288 = km_1;
            dir_1 = (_e287 / vec2(_e288));
            let _e292 = dir_1[0u];
            spread_1 = (0.32f + (0.68f * pow(abs(_e292), 1.35f)));
            let _e297 = km_1;
            let _e301 = rnd_1[1u];
            let _e305 = spread_1;
            amp_1 = ((pow((_e297 / 8f), -0.27f) * (0.62f + (0.76f * _e301))) * _e305);
            let _e307 = kv_1;
            let _e308 = advMed;
            let _e311 = rnd_1[0u];
            ph_1 = (6.2831855f * (dot(_e307, _e308) + _e311));
            let _e314 = dir_1;
            let _e315 = amp_1;
            let _e316 = ph_1;
            let _e320 = sMed;
            sMed = (_e320 + (_e314 * (_e315 * cos(_e316))));
            continue;
        } else {
            break;
        }
        continuing {
            let _e322 = i_1;
            i_1 = (_e322 + 1i);
        }
    }
    let _e324 = uv;
    let _e325 = disp;
    advCap = (_e324 - (_e325 * 0.015f));
    i_2 = 0i;
    loop {
        let _e328 = i_2;
        if (_e328 < 72i) {
            let _e330 = i_2;
            fi_2 = f32(_e330);
            let _e332 = fi_2;
            u1_2 = fract(((_e332 * 0.618034f) + 0.529f));
            let _e336 = fi_2;
            u2_2 = fract(((_e336 * 0.7548777f) + 0.837f));
            let _e340 = fi_2;
            let _e342 = fi_2;
            param_2 = vec2<f32>((_e340 + 317.3f), ((_e342 * 0.73f) + 89.5f));
            let _e346 = seed_u0028_vf2_u003b((&param_2));
            rnd_2 = _e346;
            let _e347 = u1_2;
            r_2 = exp(mix(3.2580965f, 5.3471074f, _e347));
            let _e350 = u2_2;
            let _e353 = u2_2;
            let _e360 = rnd_2[0u];
            ang_2 = ((((_e350 - 0.5f) * 6.2831855f) + (0.46f * sin(((_e353 - 0.5f) * 6.2831855f)))) + ((_e360 - 0.5f) * 0.3f));
            let _e364 = r_2;
            let _e365 = ang_2;
            let _e367 = ang_2;
            kv_2 = floor(((vec2<f32>(cos(_e365), sin(_e367)) * _e364) + vec2(0.5f)));
            let _e374 = kv_2;
            km_2 = length(_e374);
            let _e376 = km_2;
            if (_e376 < 20f) {
                kv_2 = vec2<f32>(23f, 11f);
                let _e378 = kv_2;
                km_2 = length(_e378);
            }
            let _e380 = kv_2;
            let _e381 = km_2;
            dir_2 = (_e380 / vec2(_e381));
            let _e385 = dir_2[0u];
            spread_2 = (0.38f + (0.62f * pow(abs(_e385), 1.2f)));
            let _e390 = km_2;
            let _e394 = rnd_2[1u];
            let _e398 = spread_2;
            amp_2 = ((pow((_e390 / 40f), -0.22f) * (0.6f + (0.8f * _e394))) * _e398);
            let _e400 = kv_2;
            let _e401 = advCap;
            let _e404 = rnd_2[0u];
            ph_2 = (6.2831855f * (dot(_e400, _e401) + _e404));
            let _e407 = dir_2;
            let _e408 = amp_2;
            let _e409 = ph_2;
            let _e413 = sCap;
            sCap = (_e413 + (_e407 * (_e408 * cos(_e409))));
            continue;
        } else {
            break;
        }
        continuing {
            let _e415 = i_2;
            i_2 = (_e415 + 1i);
        }
    }
    let _e417 = sMed;
    sMed = (_e417 * 0.078f);
    let _e419 = sCap;
    sCap = (_e419 * 0.068f);
    let _e421 = sMed;
    let _e422 = sCap;
    o = vec4<f32>(_e421.x, _e421.y, _e422.x, _e422.y);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
