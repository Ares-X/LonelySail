// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "lightning channel" (frag, GLSL sha256 27a6d1c8005a).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: uniform arrays padded to a 16-byte stride: uShowerBlend; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct Padded_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uSeaRegion: vec4<f32>,
    uTime: f32,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uSunDisk: vec3<f32>,
    uMoonCol: vec3<f32>,
    uMoonDisk: vec3<f32>,
    uZenith: vec3<f32>,
    uHorizon: vec3<f32>,
    uHorAnti: vec3<f32>,
    uGlowCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uCirrus: f32,
    uStars: f32,
    uFogDen: f32,
    uSkyFog: f32,
    uRainbow: f32,
    uFlash: f32,
    uPixAngle: f32,
    uNight: f32,
    uStarFrame: vec4<f32>,
    uCloudOff: vec2<f32>,
    uCloudWind: vec2<f32>,
    uSkyEye: vec3<f32>,
    uCamMap: vec2<f32>,
    uCloudOrigin: vec2<f32>,
    uMapSize: f32,
    uSquall: vec2<f32>,
    uCloudWeather: vec4<f32>,
    uCloudAxes: vec4<f32>,
    uStratus: f32,
    uMirrorSkyCenter: vec2<f32>,
    uAurora: vec4<f32>,
    uWeatherMix: vec4<f32>,
    uMythBearing: vec2<f32>,
    uMythBank: vec4<f32>,
    uCoastalBank: vec4<f32>,
    uPineDawn: f32,
    uNearestShower: f32,
    uWeatherEye: vec3<f32>,
    uShowerBlend: array<Padded_f32, 16>,
    uShowerReady: f32,
}

var<private> clearSun: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2) 
var uCloudNoise_sampler: sampler;
@group(1) @binding(1) 
var uCloudNoise_image: texture_3d<f32>;
var<private> vPosition_1: vec3<f32>;
var<private> vAcross_1: f32;
var<private> vWeight_1: f32;
var<private> o: vec4<f32>;

fn cloudStreet_u0028_vf3_u003b_vf2_u003b(cell: ptr<function, vec3<f32>>, axis: ptr<function, vec2<f32>>) -> f32 {
    var q: vec2<f32>;

    let _e10 = (*cell);
    let _e12 = (*axis);
    let _e14 = (*cell);
    let _e17 = (*axis)[1u];
    let _e20 = (*axis)[0u];
    q = vec2<f32>(dot(_e10.xy, _e12), dot(_e14.xy, vec2<f32>(-(_e17), _e20)));
    let _e24 = q;
    let _e25 = (_e24 * vec2<f32>(1f, 5f));
    let _e27 = (*cell)[2u];
    let _e32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (vec3<f32>(_e25.x, _e25.y, _e27) + vec3<f32>(0.31f, 0.23f, 0.64f)));
    return _e32.x;
}

fn windStreet_u0028_vf3_u003b(cell_1: ptr<function, vec3<f32>>) -> f32 {
    var param: vec3<f32>;
    var param_1: vec2<f32>;
    var param_2: vec3<f32>;
    var param_3: vec2<f32>;

    let _e7 = (*cell_1);
    param = _e7;
    let _e9 = unnamed.uCloudAxes;
    param_1 = _e9.xy;
    let _e11 = cloudStreet_u0028_vf3_u003b_vf2_u003b((&param), (&param_1));
    let _e12 = (*cell_1);
    param_2 = _e12;
    let _e14 = unnamed.uCloudAxes;
    param_3 = _e14.zw;
    let _e16 = cloudStreet_u0028_vf3_u003b_vf2_u003b((&param_2), (&param_3));
    let _e19 = unnamed.uCloudWeather[2u];
    return mix(_e11, _e16, _e19);
}

fn lightningIrradiance_u0028_vf3_u003b(delta: ptr<function, vec3<f32>>) -> f32 {
    let _e7 = unnamed.uStrike[3u];
    let _e8 = (*delta);
    let _e9 = (*delta);
    return (_e7 / (1f + (dot(_e8, _e9) * 0.00000625f)));
}

fn lightningDelta_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    let _e3 = unnamed.uStrike;
    let _e5 = (*p);
    return (_e3.xyz - _e5);
}

fn lightningSource_u0028_vf3_u003b_f1_u003b(p_1: ptr<function, vec3<f32>>, optical: ptr<function, f32>) -> vec3<f32> {
    var spread: f32;
    var param_4: vec3<f32>;
    var param_5: vec3<f32>;

    let _e9 = (*p_1);
    param_4 = _e9;
    let _e10 = lightningDelta_u0028_vf3_u003b((&param_4));
    param_5 = _e10;
    let _e11 = lightningIrradiance_u0028_vf3_u003b((&param_5));
    spread = _e11;
    let _e12 = spread;
    let _e15 = (*optical);
    return (((vec3<f32>(0.67f, 0.79f, 1f) * _e12) * 2.65f) * exp((-(max(0f, _e15)) * 3f)));
}

fn rainCloudMass_u0028_vf3_u003b(p_2: ptr<function, vec3<f32>>) -> f32 {
    var bulk: vec4<f32>;
    var warp: vec3<f32>;
    var lobes: vec4<f32>;
    var fray: vec4<f32>;
    var droplets: vec4<f32>;

    let _e24 = (*p_2);
    let _e25 = textureSample(uCloudNoise_image, uCloudNoise_sampler, _e24);
    bulk = _e25;
    let _e26 = bulk;
    warp = ((_e26.wzy - vec3(0.5f)) * 0.3f);
    let _e31 = (*p_2);
    let _e34 = warp;
    let _e38 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (((_e31.yzx * 3f) + _e34) + vec3(0.27f)));
    lobes = _e38;
    let _e39 = (*p_2);
    let _e42 = warp;
    let _e46 = lobes;
    let _e50 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (((_e39.zxy * 9f) - (_e42.zxy * 1.5f)) + (_e46.wzy * 0.16f)));
    fray = _e50;
    let _e51 = (*p_2);
    let _e53 = fray;
    let _e57 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e51 * 25f) + (_e53.wzw * 0.12f)));
    droplets = _e57;
    let _e59 = bulk[1u];
    let _e62 = bulk[2u];
    let _e66 = lobes[2u];
    let _e70 = fray[2u];
    let _e74 = droplets[1u];
    let _e78 = droplets[2u];
    return ((((((_e59 * 0.43f) + (_e62 * 0.14f)) + (_e66 * 0.23f)) + (_e70 * 0.14f)) + (_e74 * 0.035f)) + (_e78 * 0.025f));
}

fn rainDeck_u0028_vf3_u003b_f1_u003b(d: ptr<function, vec3<f32>>, stopAt: ptr<function, f32>) -> vec4<f32> {
    var y: f32;
    var front: f32;
    var light: vec3<f32>;
    var facing: f32;
    var key: vec3<f32>;
    var keyTint: vec3<f32>;
    var silver: vec3<f32>;
    var core: vec3<f32>;
    var charge: f32;
    var column: f32;
    var root: vec3<f32>;
    var eddy: vec4<f32>;
    var tower: f32;
    var belly: f32;
    var scattering: vec3<f32>;
    var trans: f32;
    var i: i32;
    var h: f32;
    var travel: f32;
    var p_3: vec3<f32>;
    var mass: f32;
    var param_6: vec3<f32>;
    var rim: f32;
    var threshold: f32;
    var optical_1: f32;
    var opacity: f32;
    var blocker: f32;
    var param_7: vec3<f32>;
    var shade: f32;
    var lit: f32;
    var rimLight: f32;
    var cavity: f32;
    var lining: f32;
    var diffuse: vec3<f32>;
    var radiance: vec3<f32>;
    var param_8: vec3<f32>;
    var param_9: f32;
    var upper: vec3<f32>;
    var veil: f32;
    var param_10: vec3<f32>;
    var upperGap: f32;
    var opening: f32;
    var farTuft: f32;
    var backing: vec3<f32>;
    var col: vec3<f32>;
    var scudPos: vec2<f32>;
    var low: vec3<f32>;
    var lump: vec4<f32>;
    var curls: vec4<f32>;
    var tufts: vec4<f32>;
    var scudMass: f32;
    var lane: vec3<f32>;
    var param_11: vec3<f32>;
    var scud: f32;
    var lightward: f32;
    var relief: f32;
    var lower: vec3<f32>;
    var lip: f32;
    var sheet: f32;
    var surface: f32;
    var sheetLight: vec3<f32>;
    var sheetOpacity: f32;
    var lowOpacity: f32;
    var scudDistance: f32;
    var veilTrans: f32;
    var param_12: vec3<f32>;
    var param_13: f32;
    var haze: f32;
    var horizontal: vec2<f32>;
    var j: i32;
    var layer: f32;
    var range: f32;
    var fallY: f32;
    var place: vec2<f32>;
    var rain: vec3<f32>;
    var bulky: vec4<f32>;
    var threads: f32;
    var band: f32;
    var base: f32;
    var veilOpacity: f32;
    var exposed: f32;
    var waterLight: vec3<f32>;

    let _e228 = (*d)[1u];
    y = max(_e228, 0f);
    let _e230 = y;
    let _e234 = unnamed.uCloudBase;
    front = (mix(1750f, 920f, smoothstep(-0.04f, 0.68f, _e230)) * (0.84f + ((0.16f * _e234) / 450f)));
    let _e240 = unnamed.uSunDir;
    let _e243 = unnamed.uMoonDir;
    let _e246 = unnamed.uNight;
    let _e248 = mix(_e240.xz, _e243.xz, vec2(_e246));
    light = normalize(vec3<f32>(_e248.x, _e248.y, 0.66f));
    let _e253 = (*d);
    let _e255 = light;
    facing = clamp(((dot(_e253.xz, _e255.xy) * 0.5f) + 0.5f), 0f, 1f);
    let _e262 = unnamed.uSunCol;
    let _e264 = unnamed.uMoonCol;
    key = (_e262 + _e264);
    let _e266 = key;
    let _e267 = key;
    keyTint = (_e266 / vec3(max(0.001f, dot(_e267, vec3<f32>(0.2126f, 0.7152f, 0.0722f)))));
    let _e272 = keyTint;
    let _e274 = facing;
    let _e281 = unnamed.uSquall[1u];
    silver = (mix(vec3<f32>(0.75f, 0.82f, 0.88f), clamp(_e272, vec3<f32>(0.28f, 0.28f, 0.28f), vec3<f32>(1.64f, 1.64f, 1.64f)), vec3((0.38f + (0.34f * _e274)))) * _e281);
    let _e284 = unnamed.uHorizon;
    let _e289 = unnamed.uSquall[1u];
    core = ((vec3<f32>(0.009f, 0.015f, 0.021f) + (_e284 * 0.037f)) * _e289);
    let _e293 = unnamed.uCloudWeather[1u];
    charge = _e293;
    column = 0f;
    let _e294 = charge;
    if (_e294 > 0.001f) {
        let _e296 = (*d);
        let _e298 = front;
        let _e301 = unnamed.uCloudOrigin;
        let _e306 = unnamed.uCloudOff;
        let _e308 = ((((_e296.xz * _e298) + _e301) / vec2(2048f)) - (_e306 * 0.49f));
        let _e310 = (*d)[1u];
        root = vec3<f32>(_e308.x, _e308.y, ((_e310 * 0.66f) + 0.38f));
        let _e316 = root;
        let _e318 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (_e316 * 0.625f));
        eddy = _e318;
        let _e319 = root;
        let _e321 = eddy;
        let _e325 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e319 * 1.75f) + (_e321.wzy * 0.24f)));
        tower = _e325.z;
        let _e327 = tower;
        let _e330 = eddy[1u];
        column = smoothstep(0.28f, 0.71f, ((0.66f * _e327) + (0.34f * _e330)));
    }
    let _e334 = charge;
    let _e335 = column;
    belly = (_e334 * _e335);
    let _e337 = belly;
    let _e340 = core;
    core = (_e340 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.53f, 0.57f, 0.67f), vec3(_e337)));
    scattering = vec3<f32>(0f, 0f, 0f);
    trans = 1f;
    i = 0i;
    loop {
        let _e342 = i;
        if (_e342 < 8i) {
            let _e344 = i;
            h = ((f32(_e344) + 0.42f) / 8f);
            let _e348 = front;
            let _e349 = h;
            travel = (_e348 + (_e349 * 560f));
            let _e352 = travel;
            let _e353 = (*stopAt);
            if (_e352 > _e353) {
                break;
            }
            let _e355 = (*d);
            let _e357 = travel;
            let _e360 = unnamed.uCloudOrigin;
            let _e365 = unnamed.uCloudOff;
            let _e366 = h;
            let _e370 = ((((_e355.xz * _e357) + _e360) / vec2(2048f)) - (_e365 * (0.43f + (0.12f * _e366))));
            let _e372 = (*d)[1u];
            let _e373 = travel;
            let _e376 = h;
            p_3 = vec3<f32>(_e370.x, _e370.y, ((((_e372 * _e373) / 1430f) + (0.1f * _e376)) + 0.37f));
            let _e384 = unnamed.uCloudWind;
            let _e385 = h;
            let _e390 = unnamed.uCloudWeather[0u];
            let _e393 = p_3;
            let _e395 = (_e393.xy - (((_e384 * (_e385 - 0.42f)) * _e390) * 0.22f));
            p_3[0u] = _e395.x;
            p_3[1u] = _e395.y;
            let _e400 = belly;
            let _e401 = h;
            let _e406 = p_3[2u];
            p_3[2u] = (_e406 + (_e400 * (0.13f + (0.07f * _e401))));
            let _e409 = p_3;
            let _e413 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e409 * 0.5f) + vec3(0.18f)));
            let _e418 = p_3;
            p_3 = (_e418 + ((_e413.wzy - vec3(0.5f)) * 0.32f));
            let _e420 = p_3;
            param_6 = _e420;
            let _e421 = rainCloudMass_u0028_vf3_u003b((&param_6));
            mass = _e421;
            let _e422 = h;
            rim = (abs((_e422 - 0.52f)) * 1.88f);
            let _e426 = rim;
            let _e428 = rim;
            let _e431 = charge;
            let _e432 = column;
            threshold = ((0.444f + ((0.075f * _e426) * _e428)) + (_e431 * (0.043f - (0.12f * _e432))));
            let _e437 = mass;
            let _e438 = threshold;
            optical_1 = max((_e437 - _e438), 0f);
            let _e441 = optical_1;
            let _e444 = y;
            opacity = (1f - exp(((-(_e441) * 16f) / (0.8f + (_e444 * 0.35f)))));
            let _e450 = p_3;
            let _e451 = light;
            param_7 = (_e450 + (_e451 * 0.076f));
            let _e454 = rainCloudMass_u0028_vf3_u003b((&param_7));
            blocker = _e454;
            let _e455 = p_3;
            let _e456 = light;
            let _e462 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (((_e455 + (_e456 * 0.16f)) * 1.625f) + vec3(0.31f)));
            shade = _e462.z;
            let _e464 = blocker;
            let _e469 = optical_1;
            lit = exp(((-(max((_e464 - 0.39f), 0f)) * 13f) - (_e469 * 9f)));
            let _e473 = mass;
            let _e474 = blocker;
            rimLight = smoothstep(-0.029f, 0.085f, (_e473 - _e474));
            let _e477 = shade;
            let _e478 = optical_1;
            cavity = smoothstep(0.35f, 0.68f, (_e477 + (_e478 * 0.58f)));
            let _e482 = optical_1;
            let _e485 = rimLight;
            lining = ((1f - smoothstep(0.026f, 0.138f, _e482)) * _e485);
            let _e487 = core;
            let _e488 = h;
            let _e492 = silver;
            let _e493 = rimLight;
            let _e497 = cavity;
            diffuse = ((_e487 * (0.86f + (0.73f * _e488))) + ((_e492 * (0.03f + (0.041f * _e493))) * (1f - (0.64f * _e497))));
            let _e502 = diffuse;
            let _e503 = silver;
            let _e504 = lit;
            let _e506 = rimLight;
            let _e509 = facing;
            let _e512 = cavity;
            let _e516 = lining;
            radiance = (_e502 + ((_e503 * _e504) * ((((0.035f + (0.21f * _e506)) + (0.08f * _e509)) * (1f - (0.62f * _e512))) + (0.22f * _e516))));
            let _e521 = belly;
            let _e523 = rimLight;
            let _e528 = radiance;
            radiance = (_e528 * (1f - ((0.44f * _e521) * (1f - (0.47f * _e523)))));
            let _e532 = unnamed.uStrike[3u];
            let _e534 = (*stopAt);
            if ((_e532 > 0.001f) && (_e534 > 30000f)) {
                let _e538 = unnamed.uSkyEye;
                let _e539 = (*d);
                let _e540 = travel;
                param_8 = (_e538 + (_e539 * _e540));
                let _e543 = optical_1;
                param_9 = _e543;
                let _e544 = lightningSource_u0028_vf3_u003b_f1_u003b((&param_8), (&param_9));
                let _e545 = radiance;
                radiance = (_e545 + _e544);
            }
            let _e547 = trans;
            let _e548 = opacity;
            let _e550 = radiance;
            let _e552 = scattering;
            scattering = (_e552 + (_e550 * (_e547 * _e548)));
            let _e554 = opacity;
            let _e556 = trans;
            trans = (_e556 * (1f - _e554));
            let _e558 = trans;
            if (_e558 < 0.008f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e560 = i;
            i = (_e560 + 1i);
        }
    }
    let _e562 = (*d);
    let _e564 = front;
    let _e568 = unnamed.uCloudOrigin;
    let _e573 = unnamed.uCloudOff;
    let _e575 = ((((_e562.xz * (_e564 + 830f)) + _e568) / vec2(2048f)) - (_e573 * 0.57f));
    let _e577 = (*d)[1u];
    upper = vec3<f32>(_e575.x, _e575.y, (_e577 + 0.84f));
    let _e582 = upper;
    param_10 = _e582;
    let _e583 = rainCloudMass_u0028_vf3_u003b((&param_10));
    veil = _e583;
    let _e584 = veil;
    upperGap = (1f - smoothstep(0.389f, 0.552f, _e584));
    let _e587 = trans;
    let _e588 = upperGap;
    opening = (_e587 * (0.18f + (0.82f * _e588)));
    let _e592 = upper;
    let _e597 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e592.zxy * 9.5f) + vec3(0.29f)));
    farTuft = _e597.z;
    let _e599 = silver;
    let _e600 = facing;
    let _e604 = upperGap;
    let _e607 = farTuft;
    let _e612 = unnamed.uHorizon;
    backing = (((_e599 * (0.19f + (0.44f * _e600))) * ((0.44f + (0.84f * _e604)) + (_e607 * 0.26f))) + (_e612 * 0.19f));
    let _e615 = scattering;
    let _e616 = backing;
    let _e617 = trans;
    col = (_e615 + (_e616 * _e617));
    let _e620 = charge;
    let _e621 = silver;
    let _e623 = column;
    let _e627 = facing;
    let _e631 = trans;
    let _e635 = col;
    col = (_e635 + ((((_e621 * _e620) * pow((1f - _e623), 3f)) * (0.052f + (0.13f * _e627))) * (0.3f + (0.7f * _e631))));
    let _e637 = (*d);
    let _e639 = y;
    let _e644 = unnamed.uCloudOrigin;
    let _e649 = unnamed.uCloudOff;
    scudPos = ((((_e637.xz * (795f / (0.49f + _e639))) + _e644) / vec2(2048f)) - (_e649 * 0.64f));
    let _e652 = scudPos;
    let _e654 = (*d)[1u];
    low = vec3<f32>(_e652.x, _e652.y, (0.62f + (_e654 * 0.8f)));
    let _e660 = low;
    let _e664 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e660 * 1.375f) + vec3(0.17f)));
    lump = _e664;
    let _e665 = low;
    let _e668 = lump;
    let _e672 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e665.yzx * 4.8125f) + (_e668.wzy * 0.23f)));
    curls = _e672;
    let _e673 = low;
    let _e676 = curls;
    let _e680 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e673.zxy * 14.1875f) + (_e676.zwy * 0.19f)));
    tufts = _e680;
    let _e682 = lump[1u];
    let _e685 = lump[2u];
    let _e689 = curls[2u];
    let _e693 = tufts[1u];
    scudMass = ((((0.38f * _e682) + (0.2f * _e685)) + (0.28f * _e689)) + (0.14f * _e693));
    let _e698 = unnamed.uCloudWeather[0u];
    if (_e698 > 0.002f) {
        let _e700 = scudPos;
        let _e702 = (_e700 / vec2(16f));
        let _e704 = low[2u];
        lane = vec3<f32>(_e702.x, _e702.y, (_e704 * 0.047f));
        let _e711 = unnamed.uCloudWeather[0u];
        let _e712 = lane;
        param_11 = _e712;
        let _e713 = windStreet_u0028_vf3_u003b((&param_11));
        let _e717 = scudMass;
        scudMass = (_e717 + ((_e711 * (_e713 - 0.48f)) * 0.76f));
    }
    let _e719 = scudMass;
    let _e721 = y;
    scud = (smoothstep(0.488f, 0.641f, _e719) * smoothstep(-0.012f, 0.095f, _e721));
    let _e724 = low;
    let _e725 = light;
    let _e730 = lump;
    let _e734 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (((_e724 + (_e725 * 0.054f)).yzx * 4.8125f) + (_e730.wzy * 0.23f)));
    lightward = _e734.z;
    let _e737 = curls[2u];
    let _e738 = lightward;
    let _e743 = tufts[1u];
    relief = clamp(((0.41f + (1.47f * (_e737 - _e738))) + (0.49f * (_e743 - 0.5f))), 0f, 1f);
    let _e748 = core;
    let _e750 = silver;
    let _e751 = relief;
    let _e753 = relief;
    let _e757 = scudMass;
    lower = ((_e748 * 1.14f) + ((_e750 * (0.018f + ((0.1f * _e751) * _e753))) * (1f - (0.56f * smoothstep(0.52f, 0.71f, _e757)))));
    let _e763 = scudMass;
    lip = (1f - smoothstep(0.008f, 0.07f, abs((_e763 - 0.539f))));
    let _e768 = silver;
    let _e771 = unnamed.uCloudWeather[0u];
    let _e773 = lip;
    let _e775 = relief;
    let _e778 = lower;
    lower = (_e778 + (_e768 * (((0.14f * _e771) * _e773) * _e775)));
    let _e782 = unnamed.uCloudWeather[3u];
    let _e784 = charge;
    sheet = (smoothstep(0.45f, 0.94f, _e782) * (1f - _e784));
    let _e788 = lump[1u];
    let _e791 = curls[1u];
    let _e795 = tufts[1u];
    surface = (((0.68f * _e788) + (0.23f * _e791)) + (0.09f * _e795));
    let _e798 = core;
    let _e800 = silver;
    let _e801 = surface;
    let _e804 = facing;
    sheetLight = ((_e798 * 1.6f) + (_e800 * (0.046f + ((0.13f * smoothstep(0.31f, 0.7f, _e801)) * (0.4f + (0.6f * _e804))))));
    let _e811 = sheet;
    let _e812 = surface;
    sheetOpacity = (_e811 * (0.48f + (0.43f * smoothstep(0.26f, 0.73f, _e812))));
    let _e817 = col;
    let _e818 = sheetLight;
    let _e819 = sheetOpacity;
    col = mix(_e817, _e818, vec3(_e819));
    let _e822 = sheetOpacity;
    let _e824 = opening;
    opening = (_e824 * (1f - _e822));
    let _e826 = scud;
    let _e829 = unnamed.uCloudWeather[0u];
    lowOpacity = (_e826 * (0.75f + (0.17f * _e829)));
    let _e833 = y;
    scudDistance = (795f / (0.49f + _e833));
    let _e836 = (*stopAt);
    if (_e836 <= 30000f) {
        let _e838 = trans;
        veilTrans = _e838;
        let _e839 = (*stopAt);
        let _e840 = front;
        if (_e839 > (_e840 + 830f)) {
            let _e843 = upperGap;
            let _e846 = veilTrans;
            veilTrans = (_e846 * (0.18f + (0.82f * _e843)));
        }
        let _e848 = (*stopAt);
        let _e849 = scudDistance;
        if (_e848 > _e849) {
            let _e851 = lowOpacity;
            let _e853 = sheetOpacity;
            let _e856 = veilTrans;
            veilTrans = (_e856 * ((1f - _e851) * (1f - _e853)));
        }
        let _e858 = veilTrans;
        return vec4<f32>(vec3<f32>(0f, 0f, 0f).x, vec3<f32>(0f, 0f, 0f).y, vec3<f32>(0f, 0f, 0f).z, _e858);
    }
    let _e865 = unnamed.uStrike[3u];
    if (_e865 > 0.001f) {
        let _e868 = unnamed.uSkyEye;
        let _e869 = (*d);
        let _e870 = scudDistance;
        let _e873 = scudMass;
        param_12 = (_e868 + (_e869 * _e870));
        param_13 = (0.28f * _e873);
        let _e875 = lightningSource_u0028_vf3_u003b_f1_u003b((&param_12), (&param_13));
        let _e876 = lower;
        lower = (_e876 + _e875);
    }
    let _e878 = col;
    let _e879 = lower;
    let _e880 = lowOpacity;
    col = mix(_e878, _e879, vec3(_e880));
    let _e883 = lowOpacity;
    let _e885 = opening;
    opening = (_e885 * (1f - _e883));
    let _e887 = y;
    haze = (1f - smoothstep(-0.035f, 0.18f, _e887));
    let _e890 = col;
    let _e892 = unnamed.uFogCol;
    let _e894 = haze;
    col = mix(_e890, (_e892 * 0.82f), vec3((_e894 * 0.62f)));
    let _e898 = y;
    if (_e898 < 0.23f) {
        let _e900 = (*d);
        horizontal = normalize((_e900.xz + vec2(0.00001f)));
        j = 0i;
        loop {
            let _e905 = j;
            if (_e905 < 2i) {
                let _e907 = j;
                layer = f32(_e907);
                let _e909 = layer;
                range = mix(4370f, 2170f, _e909);
                let _e911 = y;
                let _e912 = range;
                fallY = (_e911 * _e912);
                let _e914 = horizontal;
                let _e915 = range;
                let _e918 = unnamed.uCloudOrigin;
                let _e921 = unnamed.uCloudWind;
                let _e922 = fallY;
                place = ((((_e914 * _e915) + _e918) - ((_e921 * (_e922 - 230f)) * 0.64f)) / vec2(2048f));
                let _e929 = place;
                let _e931 = unnamed.uCloudOff;
                let _e932 = layer;
                let _e936 = (_e929 - (_e931 * (0.4f + (0.17f * _e932))));
                let _e937 = layer;
                let _e940 = fallY;
                rain = vec3<f32>(_e936.x, _e936.y, ((0.23f + (0.14f * _e937)) + (_e940 / 9700f)));
                let _e946 = rain;
                let _e947 = textureSample(uCloudNoise_image, uCloudNoise_sampler, _e946);
                bulky = _e947;
                let _e948 = rain;
                let _e950 = bulky;
                let _e954 = textureSample(uCloudNoise_image, uCloudNoise_sampler, ((_e948 * 5f) + (_e950.ywz * 0.21f)));
                threads = _e954.y;
                let _e957 = bulky[1u];
                let _e959 = threads;
                band = smoothstep(0.31f, 0.73f, ((0.73f * _e957) + (0.27f * _e959)));
                let _e964 = bulky[3u];
                base = mix(180f, 620f, _e964);
                let _e966 = base;
                let _e968 = base;
                let _e970 = fallY;
                let _e973 = band;
                let _e975 = layer;
                veilOpacity = (((1f - smoothstep((_e966 * 0.5f), (_e968 + 130f), _e970)) * _e973) * (0.28f + (0.16f * _e975)));
                let _e979 = upperGap;
                let _e980 = opening;
                let _e984 = facing;
                let _e986 = facing;
                exposed = ((_e979 * (0.18f + (0.82f * _e980))) * (0.23f + ((0.77f * _e984) * _e986)));
                let _e991 = unnamed.uFogCol;
                let _e992 = threads;
                let _e995 = layer;
                let _e1000 = silver;
                let _e1001 = exposed;
                let _e1003 = threads;
                let _e1007 = layer;
                waterLight = ((_e991 * ((0.44f + (0.28f * _e992)) + (0.19f * (1f - _e995)))) + (((_e1000 * _e1001) * (0.08f + (0.52f * _e1003))) * (1f - (0.51f * _e1007))));
                let _e1012 = col;
                let _e1013 = waterLight;
                let _e1014 = veilOpacity;
                col = mix(_e1012, _e1013, vec3(_e1014));
                continue;
            } else {
                break;
            }
            continuing {
                let _e1017 = j;
                j = (_e1017 + 1i);
            }
        }
    }
    let _e1019 = col;
    let _e1020 = opening;
    return vec4<f32>(_e1019.x, _e1019.y, _e1019.z, _e1020);
}

fn main_1() {
    var fromEye: vec3<f32>;
    var travel_1: f32;
    var ray: vec3<f32>;
    var trans_1: f32;
    var param_14: vec3<f32>;
    var param_15: f32;
    var air: f32;
    var core_1: f32;
    var bloom: f32;
    var field: f32;
    var emission: f32;

    clearSun = 1f;
    let _e31 = vPosition_1;
    let _e33 = unnamed.uSkyEye;
    fromEye = (_e31 - _e33);
    let _e35 = fromEye;
    travel_1 = length(_e35);
    let _e37 = fromEye;
    let _e38 = travel_1;
    ray = (_e37 / vec3(max(_e38, 0.01f)));
    trans_1 = 1f;
    let _e44 = unnamed.uSquall[0u];
    if (_e44 > 0.001f) {
        let _e46 = ray;
        param_14 = _e46;
        let _e47 = travel_1;
        param_15 = _e47;
        let _e48 = rainDeck_u0028_vf3_u003b_f1_u003b((&param_14), (&param_15));
        let _e52 = unnamed.uSquall[0u];
        trans_1 = mix(1f, _e48.w, _e52);
    }
    let _e54 = travel_1;
    let _e57 = unnamed.uSkyFog;
    air = exp((-(_e54) * (0.00012f + (0.0006f * _e57))));
    let _e62 = vAcross_1;
    let _e64 = vAcross_1;
    core_1 = exp(((-8f * _e62) * _e64));
    let _e67 = vAcross_1;
    bloom = (1f - smoothstep(0.23f, 1f, abs(_e67)));
    let _e71 = vWeight_1;
    let _e72 = trans_1;
    let _e74 = air;
    field = ((_e71 * _e72) * _e74);
    let _e78 = unnamed.uStrike[3u];
    let _e79 = field;
    let _e81 = core_1;
    let _e83 = bloom;
    emission = ((_e78 * _e79) * ((9.5f * _e81) + (1.1f * _e83)));
    let _e87 = emission;
    let _e88 = (vec3<f32>(0.77f, 0.86f, 1f) * _e87);
    let _e89 = field;
    let _e90 = core_1;
    let _e91 = bloom;
    o = vec4<f32>(_e88.x, _e88.y, _e88.z, clamp((_e89 * (_e90 + (0.18f * _e91))), 0f, 1f));
    return;
}

@fragment 
fn main(@location(0) vPosition: vec3<f32>, @location(1) vAcross: f32, @location(2) @interpolate(flat) vWeight: f32) -> @location(0) vec4<f32> {
    vPosition_1 = vPosition;
    vAcross_1 = vAcross;
    vWeight_1 = vWeight;
    main_1();
    let _e7 = o;
    return _e7;
}
