// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "reef swimmers" (frag, GLSL sha256 7ecdb7b167af).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uEye: vec3<f32>,
    uAmb: vec3<f32>,
    uMoon: vec3<f32>,
    uMoonCol: vec3<f32>,
    uSun: vec3<f32>,
    uSunCol: vec3<f32>,
    uFog: vec3<f32>,
    uHorizon: vec3<f32>,
    uSea: vec2<f32>,
    uMythBearing: vec2<f32>,
    uMythBank: vec4<f32>,
    uFogDensity: f32,
}

@group(1) @binding(1) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(0) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vP_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vLocal_1: vec3<f32>;
var<private> vMat_1: f32;
var<private> vC_1: vec3<f32>;
var<private> o: vec4<f32>;

fn skyRadianceAt_u0028_vf2_u003b_f1_u003b(uv: ptr<function, vec2<f32>>, lod: ptr<function, f32>) -> vec3<f32> {
    let _e4 = (*uv);
    let _e5 = (*lod);
    let _e6 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e4, _e5);
    return _e6.xyz;
}

fn skyProbeUV_u0028_vf3_u003b(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var local: f32;

    let _e12 = (*d);
    let _e14 = (*d);
    if (dot(_e12.xz, _e14.xz) > 0.00000001f) {
        let _e19 = (*d)[0u];
        let _e21 = (*d)[2u];
        local = atan2(_e19, _e21);
    } else {
        local = 0f;
    }
    let _e23 = local;
    az = _e23;
    let _e24 = az;
    let _e28 = (*d)[1u];
    return vec2<f32>(((_e24 / 6.2831855f) + 0.5f), (asin(clamp(_e28, 0f, 1f)) / 1.5707963f));
}

fn hideSeed_u0028_vf2_u003b(cell: ptr<function, vec2<f32>>) -> vec2<f32> {
    var n: vec3<f32>;

    let _e4 = (*cell);
    n = fract((_e4.xyx * vec3<f32>(0.1031f, 0.103f, 0.0973f)));
    let _e8 = n;
    let _e9 = n;
    let _e14 = n;
    n = (_e14 + vec3(dot(_e8, (_e9.yzx + vec3(33.33f)))));
    let _e17 = n;
    let _e19 = n;
    let _e22 = n;
    return fract(((_e17.xx + _e19.yz) * _e22.zy));
}

fn skinGrain_u0028_vf2_u003b(uv_1: ptr<function, vec2<f32>>) -> vec2<f32> {
    var cell_1: vec2<f32>;
    var f: vec2<f32>;
    var lump: f32;
    var pore: f32;
    var j: i32;
    var i: i32;
    var nb: vec2<f32>;
    var seed: vec2<f32>;
    var param: vec2<f32>;
    var d_1: vec2<f32>;
    var r: f32;
    var width: f32;
    var cap: f32;

    let _e31 = (*uv_1);
    cell_1 = floor(_e31);
    let _e33 = (*uv_1);
    f = fract(_e33);
    lump = 0f;
    pore = 0f;
    j = -1i;
    loop {
        let _e35 = j;
        if (_e35 <= 1i) {
            i = -1i;
            loop {
                let _e37 = i;
                if (_e37 <= 1i) {
                    let _e39 = i;
                    let _e41 = j;
                    nb = vec2<f32>(f32(_e39), f32(_e41));
                    let _e44 = cell_1;
                    let _e45 = nb;
                    param = (_e44 + _e45);
                    let _e47 = hideSeed_u0028_vf2_u003b((&param));
                    seed = _e47;
                    let _e48 = f;
                    let _e49 = nb;
                    let _e51 = seed;
                    d_1 = ((_e48 - _e49) - (vec2(0.16f) + (_e51 * 0.68f)));
                    let _e56 = d_1;
                    r = length((_e56 * vec2<f32>(1f, 1.2f)));
                    let _e60 = seed[1u];
                    width = (0.24f + (0.22f * _e60));
                    let _e63 = r;
                    let _e64 = r;
                    let _e66 = width;
                    let _e67 = width;
                    cap = max(0f, (1f - ((_e63 * _e64) / (_e66 * _e67))));
                    let _e72 = cap;
                    let _e73 = cap;
                    let _e76 = seed[0u];
                    let _e80 = lump;
                    lump = (_e80 + ((_e72 * _e73) * (0.3f + (0.7f * _e76))));
                    let _e82 = pore;
                    let _e83 = r;
                    let _e84 = width;
                    let _e91 = seed[0u];
                    pore = max(_e82, ((1f - smoothstep(0f, 0.2f, abs(((_e83 / _e84) - 0.99f)))) * (0.36f + (0.64f * _e91))));
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e96 = i;
                    i = (_e96 + 1i);
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e98 = j;
            j = (_e98 + 1i);
        }
    }
    let _e100 = lump;
    let _e101 = pore;
    return vec2<f32>(_e100, _e101);
}

fn main_1() {
    var n_1: vec3<f32>;
    var v: vec3<f32>;
    var p: vec3<f32>;
    var uv_2: vec2<f32>;
    var local_1: vec2<f32>;
    var hide: vec2<f32>;
    var param_1: vec2<f32>;
    var fine: vec2<f32>;
    var param_2: vec2<f32>;
    var pixel: f32;
    var resolve: f32;
    var eye: f32;
    var h: f32;
    var ax: vec3<f32>;
    var az_1: vec3<f32>;
    var det: f32;
    var R: vec3<f32>;
    var facing: f32;
    var rim: f32;
    var sky: vec3<f32>;
    var radiance: vec3<f32>;
    var param_3: vec3<f32>;
    var param_4: vec2<f32>;
    var param_5: f32;
    var top: f32;
    var mottle: f32;
    var albedo: vec3<f32>;
    var lens: vec2<f32>;
    var cornea: f32;
    var iris: f32;
    var pupil: f32;
    var fibre: f32;
    var pigment: vec3<f32>;
    var c: vec3<f32>;
    var wet: f32;
    var opening: vec3<f32>;
    var windowLight: vec3<f32>;
    var param_6: vec3<f32>;
    var param_7: vec2<f32>;
    var param_8: f32;
    var halfKey: vec3<f32>;
    var film: f32;
    var skylight: vec3<f32>;
    var sheen: f32;
    var glints: f32;
    var pin: f32;
    var gloss: f32;
    var phi_240_: bool;
    var phi_277_: bool;

    let _e151 = unnamed.uSea[1u];
    let _e152 = (_e151 > 0.5f);
    phi_240_ = _e152;
    if _e152 {
        let _e154 = vP_1[1u];
        let _e157 = unnamed.uSea[0u];
        phi_240_ = (_e154 < _e157);
    }
    let _e160 = phi_240_;
    if _e160 {
        discard;
    }
    let _e161 = vN_1;
    n_1 = normalize(_e161);
    let _e164 = unnamed.uEye;
    let _e165 = vP_1;
    v = normalize((_e164 - _e165));
    let _e168 = v;
    let _e169 = n_1;
    if (dot(_e168, _e169) < 0f) {
        let _e172 = n_1;
        n_1 = -(_e172);
    }
    let _e174 = vLocal_1;
    p = _e174;
    let _e175 = vMat_1;
    let _e176 = (_e175 == 2f);
    phi_277_ = _e176;
    if !(_e176) {
        let _e178 = vMat_1;
        phi_277_ = (_e178 >= 4f);
    }
    let _e181 = phi_277_;
    if _e181 {
        let _e183 = p[0u];
        let _e185 = p[1u];
        let _e189 = p[2u];
        let _e191 = p[1u];
        local_1 = vec2<f32>((_e183 + (0.36f * _e185)), (_e189 - (0.45f * _e191)));
    } else {
        let _e196 = p[2u];
        let _e198 = p[0u];
        let _e201 = p[1u];
        let _e206 = p[0u];
        local_1 = vec2<f32>(_e196, ((atan2(abs(_e198), (_e201 - 0.075f)) * 0.43f) + (0.2f * _e206)));
    }
    let _e210 = local_1;
    uv_2 = _e210;
    let _e212 = uv_2[1u];
    let _e215 = uv_2[0u];
    let _e220 = uv_2[0u];
    let _e223 = uv_2[1u];
    let _e229 = uv_2;
    uv_2 = (_e229 + (vec2<f32>(sin(((9.3f * _e212) + (3.1f * _e215))), sin(((8.3f * _e220) - (5.2f * _e223)))) * 0.024f));
    let _e231 = uv_2;
    param_1 = (_e231 * 15.9f);
    let _e233 = skinGrain_u0028_vf2_u003b((&param_1));
    hide = _e233;
    let _e234 = uv_2;
    param_2 = ((_e234 * 46f) + vec2<f32>(12.3f, 4.7f));
    let _e237 = skinGrain_u0028_vf2_u003b((&param_2));
    fine = _e237;
    let _e238 = uv_2;
    let _e239 = dpdx(_e238);
    let _e241 = uv_2;
    let _e242 = dpdy(_e241);
    pixel = max(length(_e239), length(_e242));
    let _e245 = pixel;
    resolve = (1f - smoothstep(0.007f, 0.028f, _e245));
    let _e248 = vMat_1;
    eye = select(0f, 1f, (_e248 == 1f));
    let _e252 = hide[0u];
    let _e255 = hide[1u];
    let _e259 = fine[0u];
    let _e262 = fine[1u];
    let _e265 = resolve;
    let _e268 = eye;
    h = ((((0.0123f * _e252) - (0.002f * _e255)) + (((0.0022f * _e259) - (0.0009f * _e262)) * _e265)) * (1f - _e268));
    let _e271 = vP_1;
    let _e272 = dpdy(_e271);
    let _e273 = n_1;
    ax = cross(_e272, _e273);
    let _e275 = n_1;
    let _e276 = vP_1;
    let _e277 = dpdx(_e276);
    az_1 = cross(_e275, _e277);
    let _e279 = vP_1;
    let _e280 = dpdx(_e279);
    let _e281 = ax;
    det = dot(_e280, _e281);
    let _e283 = det;
    let _e286 = n_1;
    let _e288 = det;
    let _e290 = h;
    let _e291 = dpdx(_e290);
    let _e292 = ax;
    let _e294 = h;
    let _e295 = dpdy(_e294);
    let _e296 = az_1;
    n_1 = normalize(((_e286 * max(abs(_e283), 0.000001f)) - (((_e292 * _e291) + (_e296 * _e295)) * sign(_e288))));
    let _e302 = v;
    let _e304 = n_1;
    R = reflect(-(_e302), _e304);
    let _e306 = n_1;
    let _e307 = v;
    facing = max(0f, dot(_e306, _e307));
    let _e310 = facing;
    rim = pow((1f - _e310), 3f);
    let _e314 = unnamed.uHorizon;
    let _e316 = unnamed.uAmb;
    let _e318 = n_1[1u];
    sky = mix(_e314, _e316, vec3((0.44f + (0.46f * _e318))));
    let _e324 = R[0u];
    let _e326 = R[1u];
    let _e329 = R[2u];
    param_3 = normalize(vec3<f32>(_e324, max(0.025f, _e326), _e329));
    let _e332 = skyProbeUV_u0028_vf3_u003b((&param_3));
    let _e333 = eye;
    param_4 = _e332;
    param_5 = mix(2.65f, 0.95f, _e333);
    let _e335 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_4), (&param_5));
    radiance = _e335;
    let _e337 = n_1[1u];
    let _e339 = n_1[2u];
    top = smoothstep(-0.36f, 0.89f, (_e337 + (0.18f * _e339)));
    let _e344 = uv_2[0u];
    let _e347 = uv_2[1u];
    let _e356 = uv_2[1u];
    let _e359 = uv_2[0u];
    mottle = ((0.51f + (0.29f * sin(((13f * _e344) + (3.5f * sin((17f * _e347))))))) + (0.2f * sin(((10.5f * _e356) + (2.4f * cos((8f * _e359)))))));
    let _e367 = vC_1;
    let _e368 = mottle;
    let _e372 = hide[1u];
    let _e376 = hide[0u];
    albedo = ((_e367 * mix(0.59f, 1.15f, _e368)) * ((1f - (0.25f * _e372)) + (0.17f * _e376)));
    let _e381 = p[2u];
    let _e384 = p[1u];
    let _e387 = p[2u];
    lens = vec2<f32>((_e381 - 0.344f), ((_e384 - 0.231f) + (0.15f * (_e387 - 0.344f))));
    cornea = 0f;
    let _e392 = eye;
    if (_e392 > 0.5f) {
        let _e394 = lens;
        iris = length((_e394 / vec2<f32>(0.066f, 0.05f)));
        let _e397 = lens;
        pupil = length(((_e397 - vec2<f32>(0.002f, 0.002f)) / vec2<f32>(0.03f, 0.03f)));
        let _e402 = lens[1u];
        let _e404 = lens[0u];
        let _e407 = iris;
        fibre = (0.71f + (0.29f * sin(((atan2(_e402, _e404) * 27f) + (4.8f * _e407)))));
        let _e413 = fibre;
        let _e415 = pupil;
        let _e417 = iris;
        pigment = mix(vec3<f32>(0.009f, 0.01f, 0.009f), (vec3<f32>(0.235f, 0.155f, 0.071f) * _e413), vec3((smoothstep(0.89f, 1.09f, _e415) * (1f - smoothstep(0.78f, 1f, _e417)))));
        let _e423 = lens;
        cornea = (1f - smoothstep(0.76f, 0.95f, length((_e423 / vec2<f32>(0.12f, 0.066f)))));
        let _e428 = albedo;
        let _e429 = pigment;
        let _e430 = cornea;
        albedo = mix(_e428, _e429, vec3(_e430));
    }
    let _e433 = albedo;
    let _e434 = sky;
    let _e438 = top;
    let _e443 = unnamed.uMoonCol;
    let _e445 = n_1;
    let _e447 = unnamed.uMoon;
    let _e453 = unnamed.uSunCol;
    let _e455 = n_1;
    let _e457 = unnamed.uSun;
    c = (_e433 * ((((vec3(0.014f) + (_e434 * 1.61f)) * (0.24f + (0.76f * _e438))) + ((_e443 * 1.72f) * max(0f, dot(_e445, _e447)))) + ((_e453 * 0.94f) * max(0f, dot(_e455, _e457)))));
    let _e463 = rim;
    let _e467 = hide[0u];
    let _e470 = eye;
    wet = (((0.034f + (0.24f * _e463)) + (0.055f * _e467)) + (0.026f * _e470));
    let _e473 = radiance;
    let _e474 = wet;
    let _e477 = R[1u];
    let _e480 = c;
    c = (_e480 + ((_e473 * _e474) * smoothstep(-0.38f, 0.28f, _e477)));
    let _e484 = unnamed.uMythBearing[0u];
    let _e487 = unnamed.uMythBearing[1u];
    opening = normalize(vec3<f32>(_e484, 0.14f, _e487));
    let _e492 = unnamed.uMythBearing[0u];
    let _e495 = unnamed.uMythBearing[1u];
    param_6 = normalize(vec3<f32>(_e492, 0.042f, _e495));
    let _e498 = skyProbeUV_u0028_vf3_u003b((&param_6));
    param_7 = _e498;
    param_8 = 2f;
    let _e499 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_7), (&param_8));
    let _e503 = unnamed.uMythBank[0u];
    windowLight = (min(_e499, vec3<f32>(0.92f, 0.92f, 0.92f)) * _e503);
    let _e505 = opening;
    let _e506 = v;
    halfKey = normalize((_e505 + _e506));
    let _e509 = n_1;
    let _e510 = halfKey;
    let _e513 = eye;
    film = pow(max(0f, dot(_e509, _e510)), mix(13f, 56f, _e513));
    let _e516 = windowLight;
    let _e517 = albedo;
    let _e518 = n_1;
    let _e519 = opening;
    let _e525 = film;
    let _e526 = rim;
    let _e529 = eye;
    let _e536 = c;
    c = (_e536 + (_e516 * ((_e517 * (0.13f + (0.82f * max(0f, dot(_e518, _e519))))) + vec3((_e525 * ((0.095f + (0.23f * _e526)) + (0.24f * _e529)))))));
    let _e538 = radiance;
    let _e539 = sky;
    skylight = max(_e538, (_e539 * 0.57f));
    let _e542 = n_1;
    let _e543 = v;
    sheen = pow(max(0f, dot(_e542, normalize((_e543 + vec3<f32>(0.08f, 0.91f, 0.39f))))), 12f);
    let _e549 = sheen;
    let _e551 = hide[0u];
    let _e555 = fine[0u];
    let _e559 = resolve;
    glints = ((_e549 * ((0.2f + (0.42f * _e551)) + (0.15f * _e555))) * (0.4f + (0.6f * _e559)));
    let _e563 = skylight;
    let _e564 = glints;
    let _e566 = eye;
    let _e569 = c;
    c = (_e569 + ((_e563 * _e564) * (1f - _e566)));
    let _e571 = cornea;
    if (_e571 > 0f) {
        let _e573 = lens;
        pin = length(((_e573 - vec2<f32>(0.014f, 0.019f)) / vec2<f32>(0.012f, 0.008f)));
        let _e577 = skylight;
        let _e578 = pin;
        let _e582 = cornea;
        let _e585 = c;
        c = (_e585 + (((_e577 * (1f - smoothstep(0.34f, 1f, _e578))) * _e582) * 0.92f));
    }
    let _e587 = eye;
    gloss = mix(37f, 85f, _e587);
    let _e589 = rim;
    let _e593 = unnamed.uMoonCol;
    let _e594 = n_1;
    let _e595 = v;
    let _e597 = unnamed.uMoon;
    let _e602 = gloss;
    let _e606 = unnamed.uSunCol;
    let _e607 = n_1;
    let _e608 = v;
    let _e610 = unnamed.uSun;
    let _e615 = gloss;
    let _e620 = c;
    c = (_e620 + (((_e593 * pow(max(0f, dot(_e594, normalize((_e595 + _e597)))), _e602)) + (_e606 * pow(max(0f, dot(_e607, normalize((_e608 + _e610)))), _e615))) * (0.13f + (0.32f * _e589))));
    let _e623 = unnamed.uFog;
    let _e624 = c;
    let _e626 = unnamed.uFogDensity;
    let _e628 = vP_1;
    let _e630 = unnamed.uEye;
    c = mix(_e623, _e624, vec3(exp((-(_e626) * length((_e628 - _e630))))));
    let _e637 = c;
    o = vec4<f32>(_e637.x, _e637.y, _e637.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(3) vLocal: vec3<f32>, @location(4) @interpolate(flat) vMat: f32, @location(2) vC: vec3<f32>) -> @location(0) vec4<f32> {
    vP_1 = vP;
    vN_1 = vN;
    vLocal_1 = vLocal;
    vMat_1 = vMat;
    vC_1 = vC;
    main_1();
    let _e11 = o;
    return _e11;
}
