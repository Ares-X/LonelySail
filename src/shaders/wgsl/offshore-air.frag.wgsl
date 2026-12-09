// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "offshore air" (frag, GLSL sha256 03fd84f88c72).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uShower: array<vec4<f32>, 6>,
    uWeatherEye: vec3<f32>,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uFogCol: vec3<f32>,
    uCloudOff: vec2<f32>,
    uCloudWind: vec2<f32>,
    uNight: f32,
    uSkyFog: f32,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @location(1) member_1: vec4<f32>,
}

var<private> clearSun: f32;
var<private> rainBounds: vec2<f32>;
var<private> rainMoment: f32;
@group(1) @binding(1) 
var uCloudNoise_sampler: sampler;
@group(1) @binding(0) 
var uCloudNoise_image: texture_3d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vUv_1: vec2<f32>;
var<private> light_1: vec4<f32>;
var<private> depths: vec4<f32>;

fn showerCloud_u0028_vf3_u003b_vf3_u003b_b1_u003b_f1_u003b_f1_u003b(p: ptr<function, vec3<f32>>, seed: ptr<function, vec3<f32>>, detail: ptr<function, bool>, base: ptr<function, f32>, overburden: ptr<function, f32>) -> f32 {
    var uv: vec3<f32>;
    var bulk: vec4<f32>;
    var lobes: vec4<f32>;
    var erosion: f32;
    var fray: vec4<f32>;
    var wisps: f32;
    var q: vec2<f32>;
    var bank: f32;
    var tower: vec2<f32>;
    var shelf: vec2<f32>;
    var lift: f32;
    var crown: f32;
    var depth: f32;

    let _e58 = (*p);
    let _e60 = (*seed);
    uv = ((_e58 * vec3<f32>(0.53f, 0.78f, 0.58f)) + _e60);
    let _e62 = uv;
    let _e63 = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, _e62, 0f);
    bulk = _e63;
    let _e64 = uv;
    let _e66 = bulk;
    let _e70 = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((_e64 * 2.9f) + (_e66.wzy * 0.22f)), 0f);
    lobes = _e70;
    let _e72 = lobes[2u];
    erosion = (1.04f * (_e72 - 0.5f));
    let _e75 = (*detail);
    if _e75 {
        let _e76 = uv;
        let _e78 = lobes;
        let _e82 = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((_e76 * 8.7f) + (_e78.zwy * 0.19f)), 0f);
        fray = _e82;
        let _e83 = uv;
        let _e85 = fray;
        let _e89 = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((_e83 * 19.1f) + (_e85.wyz * 0.15f)), 0f);
        wisps = _e89.y;
        let _e92 = fray[2u];
        let _e95 = wisps;
        let _e99 = erosion;
        erosion = (_e99 + ((0.55f * (_e92 - 0.5f)) + (0.18f * (_e95 - 0.5f))));
    }
    let _e101 = (*p);
    let _e104 = (*p)[1u];
    q = ((_e101.xz - vec2<f32>((0.39f * (_e104 - 0.68f)), 0f)) * vec2<f32>(0.64f, 0.84f));
    let _e110 = bulk;
    let _e115 = q;
    q = (_e115 + ((_e110.wy - vec2(0.5f)) * 0.48f));
    let _e117 = q;
    let _e118 = q;
    bank = (1f - dot(_e117, _e118));
    let _e121 = q;
    tower = (_e121 - vec2<f32>(-0.4f, 0.28f));
    let _e123 = q;
    shelf = (_e123 - vec2<f32>(0.26f, -0.47f));
    let _e125 = tower;
    let _e126 = tower;
    let _e131 = shelf;
    let _e132 = shelf;
    lift = ((0.73f * exp((-3.5f * dot(_e125, _e126)))) + (0.39f * exp((-5.8f * dot(_e131, _e132)))));
    let _e139 = (*p)[0u];
    let _e143 = bulk[3u];
    let _e148 = lobes[1u];
    let _e152 = lift;
    (*base) = ((((0.68f + (0.15f * _e139)) + (0.42f * (_e143 - 0.5f))) + (0.23f * (_e148 - 0.5f))) - (0.14f * _e152));
    let _e155 = bank;
    let _e158 = lift;
    let _e161 = bulk[1u];
    let _e166 = lobes[2u];
    crown = ((((0.87f + (0.31f * _e155)) + _e158) + (0.78f * (_e161 - 0.5f))) + (0.4f * (_e166 - 0.5f)));
    let _e170 = crown;
    let _e172 = (*p)[1u];
    let _e174 = erosion;
    let _e177 = bank;
    (*overburden) = max(0f, min(((_e170 - _e172) + (0.24f * _e174)), _e177));
    let _e180 = bank;
    let _e182 = (*p)[1u];
    let _e183 = (*base);
    let _e186 = crown;
    let _e188 = (*p)[1u];
    depth = min(_e180, min(((_e182 - _e183) * 3f), ((_e186 - _e188) * 2.7f)));
    let _e193 = depth;
    let _e196 = erosion;
    return max(0f, min(1.25f, (((1.65f * _e193) + 0.15f) + _e196)));
}

fn offshoreShower_u0028_vf3_u003b_vf4_u003b_vf3_u003b_f1_u003b(d: ptr<function, vec3<f32>>, cell: ptr<function, vec4<f32>>, sky: ptr<function, vec3<f32>>, water: ptr<function, f32>) {
    var radius: f32;
    var eye: vec3<f32>;
    var invAxes: vec3<f32>;
    var origin: vec3<f32>;
    var ray: vec3<f32>;
    var a: f32;
    var b: f32;
    var discriminant: f32;
    var root: f32;
    var nearT: f32;
    var farT: f32;
    var depth_1: f32;
    var wind: vec2<f32>;
    var crosswind: vec2<f32>;
    var basis: mat2x2<f32>;
    var lightDir: vec3<f32>;
    var key: vec3<f32>;
    var seed_1: vec3<f32>;
    var direct: vec3<f32>;
    var fill: vec3<f32>;
    var rainLight: vec3<f32>;
    var surfaceWind: f32;
    var stepLen: f32;
    var p_1: vec3<f32>;
    var stride: vec3<f32>;
    var trans: f32;
    var wet: f32;
    var moment: f32;
    var first: f32;
    var last: f32;
    var light: vec3<f32>;
    var j: i32;
    var base_1: f32;
    var cloud: f32;
    var overburden_1: f32;
    var param: vec3<f32>;
    var param_1: vec3<f32>;
    var param_2: bool;
    var param_3: f32;
    var param_4: f32;
    var rain: f32;
    var source: vec3<f32>;
    var fall: f32;
    var foot: vec2<f32>;
    var ruv: vec3<f32>;
    var gust: vec4<f32>;
    var core: vec2<f32>;
    var supply: f32;
    var trailUV: vec3<f32>;
    var streak: f32;
    var bands: f32;
    var evaporation: f32;
    var survives: f32;
    var seaMist: f32;
    var extinction: f32;
    var nearMass: f32;
    var probeBase: f32;
    var probeDepth: f32;
    var param_5: vec3<f32>;
    var param_6: vec3<f32>;
    var param_7: bool;
    var param_8: f32;
    var param_9: f32;
    var exposure: f32;
    var skylight: f32;
    var topLight: f32;
    var slope: f32;
    var cloudLight: vec3<f32>;
    var absorbed: f32;
    var t: f32;
    var air: f32;
    var cover: f32;

    let _e161 = (*cell)[2u];
    radius = _e161;
    let _e163 = unnamed.uWeatherEye;
    let _e165 = (*cell)[0u];
    let _e167 = (*cell)[1u];
    let _e170 = radius;
    eye = ((_e163 - vec3<f32>(_e165, 0f, _e167)) / vec3(_e170));
    invAxes = vec3<f32>(0.435f, 0.66f, 0.435f);
    let _e173 = eye;
    let _e175 = invAxes;
    origin = ((_e173 - vec3<f32>(0f, 0.78f, 0f)) * _e175);
    let _e177 = (*d);
    let _e178 = invAxes;
    ray = (_e177 * _e178);
    let _e180 = ray;
    let _e181 = ray;
    a = dot(_e180, _e181);
    let _e183 = ray;
    let _e184 = origin;
    b = dot(_e183, _e184);
    let _e186 = b;
    let _e187 = b;
    let _e189 = a;
    let _e190 = origin;
    let _e191 = origin;
    discriminant = ((_e186 * _e187) - (_e189 * (dot(_e190, _e191) - 1f)));
    let _e196 = discriminant;
    if (_e196 <= 0f) {
        return;
    }
    let _e198 = discriminant;
    root = sqrt(_e198);
    let _e200 = b;
    let _e202 = root;
    let _e204 = a;
    nearT = max(0f, ((-(_e200) - _e202) / _e204));
    let _e207 = b;
    let _e209 = root;
    let _e211 = a;
    farT = ((-(_e207) + _e209) / _e211);
    let _e213 = farT;
    let _e214 = nearT;
    if (_e213 <= _e214) {
        return;
    }
    let _e216 = nearT;
    let _e217 = farT;
    let _e220 = radius;
    depth_1 = (((_e216 + _e217) * 0.5f) * _e220);
    let _e223 = unnamed.uCloudWind;
    wind = normalize((_e223 + vec2<f32>(0.0001f, 0f)));
    let _e227 = wind[1u];
    let _e229 = wind[0u];
    crosswind = vec2<f32>(_e227, -(_e229));
    let _e233 = wind[0u];
    let _e235 = crosswind[0u];
    let _e237 = wind[1u];
    let _e239 = crosswind[1u];
    basis = mat2x2<f32>(vec2<f32>(_e233, _e235), vec2<f32>(_e237, _e239));
    let _e244 = unnamed.uSunDir;
    let _e246 = unnamed.uMoonDir;
    let _e248 = unnamed.uNight;
    lightDir = mix(_e244, _e246, vec3(_e248));
    let _e251 = lightDir;
    key = _e251;
    let _e252 = basis;
    let _e253 = key;
    let _e255 = (_e252 * _e253.xz);
    key[0u] = _e255.x;
    key[2u] = _e255.y;
    let _e260 = radius;
    seed_1 = fract((vec3<f32>(0.0171f, 0.0563f, 0.0379f) * _e260));
    let _e263 = basis;
    let _e265 = unnamed.uCloudOff;
    let _e268 = seed_1;
    let _e270 = (_e268.xz - ((_e263 * _e265) * 0.16f));
    seed_1[0u] = _e270.x;
    seed_1[2u] = _e270.y;
    let _e276 = unnamed.uSunCol;
    let _e278 = unnamed.uMoonCol;
    direct = (_e276 + _e278);
    let _e281 = unnamed.uAmbTop;
    let _e283 = unnamed.uAmbTop;
    fill = mix(_e281, vec3(dot(_e283, vec3<f32>(0.24f, 0.62f, 0.14f))), vec3(0.53f));
    let _e288 = fill;
    let _e291 = unnamed.uFogCol;
    let _e294 = direct;
    let _e295 = (*d);
    let _e296 = lightDir;
    rainLight = (((_e288 * vec3<f32>(0.072f, 0.086f, 0.105f)) + (_e291 * 0.13f)) + (_e294 * (0.01f + (0.17f * pow(max(0f, dot(_e295, _e296)), 5f)))));
    let _e305 = unnamed.uCloudWind;
    surfaceWind = min(length(_e305), 1.4f);
    let _e308 = farT;
    let _e309 = nearT;
    stepLen = ((_e308 - _e309) / 56f);
    let _e312 = eye;
    let _e313 = (*d);
    let _e314 = nearT;
    let _e315 = stepLen;
    p_1 = (_e312 + (_e313 * (_e314 + (0.5f * _e315))));
    let _e320 = (*d);
    let _e321 = stepLen;
    stride = (_e320 * _e321);
    let _e323 = basis;
    let _e324 = p_1;
    let _e326 = (_e323 * _e324.xz);
    p_1[0u] = _e326.x;
    p_1[2u] = _e326.y;
    let _e331 = basis;
    let _e332 = stride;
    let _e334 = (_e331 * _e332.xz);
    stride[0u] = _e334.x;
    stride[2u] = _e334.y;
    trans = 1f;
    wet = 0f;
    moment = 0f;
    let _e339 = farT;
    first = _e339;
    let _e340 = nearT;
    last = _e340;
    light = vec3<f32>(0f, 0f, 0f);
    j = 0i;
    loop {
        let _e341 = j;
        if (_e341 < 56i) {
            let _e344 = p_1[0u];
            base_1 = (0.66f + (0.1f * _e344));
            cloud = 0f;
            overburden_1 = 0f;
            let _e348 = p_1[1u];
            if (_e348 > 0.24f) {
                let _e350 = p_1;
                param = _e350;
                let _e351 = seed_1;
                param_1 = _e351;
                param_2 = true;
                let _e352 = showerCloud_u0028_vf3_u003b_vf3_u003b_b1_u003b_f1_u003b_f1_u003b((&param), (&param_1), (&param_2), (&param_3), (&param_4));
                let _e353 = param_3;
                base_1 = _e353;
                let _e354 = param_4;
                overburden_1 = _e354;
                cloud = _e352;
            }
            rain = 0f;
            let _e355 = rainLight;
            source = _e355;
            let _e357 = p_1[1u];
            let _e358 = base_1;
            if (_e357 < (_e358 + 0.18f)) {
                let _e362 = p_1[1u];
                fall = max((0.75f - _e362), 0f);
                let _e365 = p_1;
                let _e367 = surfaceWind;
                let _e370 = fall;
                let _e372 = radius;
                let _e376 = fall;
                let _e379 = fall;
                foot = (_e365.xz - vec2<f32>(((0.27f + (0.76f * _e367)) * _e370), (((0.39f * sin((_e372 * 0.0563f))) + (0.18f * _e376)) * _e379)));
                let _e383 = foot;
                let _e384 = (_e383 * vec2<f32>(0.62f, 0.94f));
                let _e386 = p_1[1u];
                let _e391 = seed_1;
                ruv = (vec3<f32>(_e384.x, _e384.y, (_e386 * 0.27f)) + _e391.zxy);
                let _e394 = ruv;
                let _e395 = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, _e394, 0f);
                gust = _e395;
                let _e396 = foot;
                let _e398 = gust;
                core = ((_e396 * vec2<f32>(0.83f, 1.07f)) + ((_e398.yw - vec2(0.5f)) * 0.5f));
                let _e404 = core;
                let _e407 = gust[2u];
                supply = (1f - smoothstep(0.28f, 1.2f, (length(_e404) + (0.15f * (_e407 - 0.5f)))));
                let _e414 = foot[0u];
                let _e417 = foot[1u];
                let _e421 = foot[1u];
                let _e423 = fall;
                let _e427 = p_1[1u];
                trailUV = vec3<f32>(((_e414 * 0.65f) + (_e417 * 0.19f)), ((_e421 * 2.65f) + (_e423 * 0.32f)), (_e427 * 0.4f));
                let _e430 = trailUV;
                let _e431 = seed_1;
                let _e433 = gust;
                let _e437 = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((_e430 + _e431) + (_e433.wzy * 0.24f)), 0f);
                streak = _e437.y;
                let _e439 = streak;
                let _e442 = gust[1u];
                bands = smoothstep(0.23f, 0.76f, ((_e439 * 0.62f) + (_e442 * 0.38f)));
                let _e446 = supply;
                let _e450 = gust[3u];
                evaporation = (mix(0.16f, 0.53f, (1f - _e446)) + (0.24f * (_e450 - 0.5f)));
                let _e454 = evaporation;
                let _e456 = evaporation;
                let _e459 = p_1[1u];
                let _e461 = supply;
                survives = mix(smoothstep((_e454 - 0.22f), (_e456 + 0.2f), _e459), 1f, _e461);
                let _e464 = p_1[1u];
                seaMist = (1f - smoothstep(0.015f, 0.32f, _e464));
                let _e467 = supply;
                let _e468 = survives;
                let _e470 = bands;
                let _e474 = seaMist;
                let _e478 = base_1;
                let _e480 = base_1;
                let _e483 = p_1[1u];
                rain = ((((_e467 * _e468) * (0.41f + (1.31f * _e470))) * (1f - (0.27f * _e474))) * (1f - smoothstep((_e478 - 0.18f), (_e480 + 0.18f), _e483)));
                let _e487 = rainLight;
                let _e488 = bands;
                let _e493 = unnamed.uFogCol;
                let _e495 = seaMist;
                source = mix((_e487 * (1.13f - (0.46f * _e488))), (_e493 * 0.48f), vec3((_e495 * 0.37f)));
            }
            let _e499 = cloud;
            let _e501 = rain;
            extinction = ((_e499 * 3.8f) + (_e501 * 1.24f));
            let _e504 = extinction;
            if (_e504 < 0.003f) {
                continue;
            }
            let _e506 = cloud;
            if (_e506 > 0.003f) {
                let _e508 = p_1;
                let _e509 = key;
                param_5 = (_e508 + (_e509 * 0.26f));
                let _e512 = seed_1;
                param_6 = _e512;
                param_7 = false;
                let _e513 = showerCloud_u0028_vf3_u003b_vf3_u003b_b1_u003b_f1_u003b_f1_u003b((&param_5), (&param_6), (&param_7), (&param_8), (&param_9));
                let _e514 = param_8;
                probeBase = _e514;
                let _e515 = param_9;
                probeDepth = _e515;
                nearMass = _e513;
                let _e516 = nearMass;
                let _e518 = probeDepth;
                let _e521 = cloud;
                exposure = exp((((-2.35f * _e516) - (1.31f * _e518)) - (0.4f * _e521)));
                let _e525 = overburden_1;
                skylight = exp((-3.18f * _e525));
                let _e528 = base_1;
                let _e530 = base_1;
                let _e533 = p_1[1u];
                topLight = smoothstep((_e528 - 0.06f), (_e530 + 0.69f), _e533);
                let _e535 = cloud;
                let _e536 = nearMass;
                slope = clamp((0.5f + (0.88f * (_e535 - _e536))), 0f, 1f);
                let _e541 = fill;
                let _e543 = skylight;
                let _e546 = topLight;
                let _e550 = direct;
                let _e551 = slope;
                let _e554 = exposure;
                let _e558 = topLight;
                cloudLight = (((_e541 * vec3<f32>(0.73f, 0.89f, 1.05f)) * ((0.11f + (0.29f * _e543)) + (0.105f * _e546))) + ((_e550 * (0.006f + ((0.2f + (0.59f * _e551)) * _e554))) * (0.39f + (0.61f * _e558))));
                let _e563 = source;
                let _e564 = cloudLight;
                let _e565 = cloud;
                let _e567 = extinction;
                source = mix(_e563, _e564, vec3(((_e565 * 3.8f) / _e567)));
            }
            let _e571 = trans;
            let _e572 = extinction;
            let _e574 = stepLen;
            let _e577 = (*cell)[3u];
            absorbed = (_e571 * (1f - exp(((-(_e572) * _e574) * _e577))));
            let _e582 = absorbed;
            let _e583 = source;
            let _e585 = light;
            light = (_e585 + (_e583 * _e582));
            let _e587 = absorbed;
            let _e588 = rain;
            let _e591 = extinction;
            let _e593 = wet;
            wet = (_e593 + (((_e587 * _e588) * 1.24f) / _e591));
            let _e595 = nearT;
            let _e596 = j;
            let _e599 = stepLen;
            t = (_e595 + ((f32(_e596) + 0.5f) * _e599));
            let _e602 = first;
            let _e603 = t;
            let _e604 = stepLen;
            first = min(_e602, (_e603 - (0.5f * _e604)));
            let _e608 = t;
            let _e609 = stepLen;
            last = (_e608 + (0.5f * _e609));
            let _e612 = absorbed;
            let _e613 = t;
            let _e615 = radius;
            let _e617 = moment;
            moment = (_e617 + ((_e612 * _e613) * _e615));
            let _e619 = absorbed;
            let _e620 = trans;
            trans = (_e620 - _e619);
            let _e622 = trans;
            if (_e622 < 0.012f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e624 = j;
            j = (_e624 + 1i);
            let _e626 = stride;
            let _e627 = p_1;
            p_1 = (_e627 + _e626);
        }
    }
    let _e629 = depth_1;
    let _e632 = unnamed.uSkyFog;
    air = exp((-(_e629) * (0.000042f + (0.000072f * _e632))));
    let _e637 = trans;
    cover = (1f - _e637);
    let _e640 = unnamed.uFogCol;
    let _e641 = cover;
    let _e643 = light;
    let _e644 = air;
    light = mix((_e640 * _e641), _e643, vec3(_e644));
    let _e647 = cover;
    if (_e647 > 0.001f) {
        let _e649 = light;
        let _e650 = trans;
        let _e651 = (*sky);
        (*sky) = (_e649 + (_e651 * _e650));
        let _e654 = trans;
        let _e655 = clearSun;
        clearSun = (_e655 * _e654);
        let _e657 = wet;
        let _e658 = air;
        let _e660 = (*water);
        let _e661 = trans;
        (*water) = ((_e657 * _e658) + (_e660 * _e661));
        let _e665 = rainBounds[0u];
        let _e666 = first;
        let _e667 = radius;
        let _e671 = rainBounds[1u];
        let _e672 = last;
        let _e673 = radius;
        rainBounds = vec2<f32>(min(_e665, (_e666 * _e667)), max(_e671, (_e672 * _e673)));
        let _e677 = moment;
        let _e678 = trans;
        let _e679 = rainMoment;
        rainMoment = (_e677 + (_e678 * _e679));
    }
    return;
}

fn main_1() {
    var az: f32;
    var el: f32;
    var ray_1: vec3<f32>;
    var col: vec3<f32>;
    var wet_1: f32;
    var i: i32;
    var param_10: vec3<f32>;
    var param_11: vec4<f32>;
    var param_12: vec3<f32>;
    var param_13: f32;
    var cover_1: f32;

    clearSun = 1f;
    rainBounds = vec2<f32>(16000f, 0f);
    rainMoment = 0f;
    let _e35 = vUv_1[0u];
    az = ((_e35 - 0.5f) * 6.2831855f);
    let _e39 = vUv_1[1u];
    let _e41 = vUv_1[1u];
    el = mix(-0.23f, 1.5707963f, (_e39 * _e41));
    let _e44 = az;
    let _e46 = el;
    let _e49 = el;
    let _e51 = az;
    let _e53 = el;
    ray_1 = vec3<f32>((sin(_e44) * cos(_e46)), sin(_e49), (cos(_e51) * cos(_e53)));
    col = vec3<f32>(0f, 0f, 0f);
    wet_1 = 0f;
    i = 0i;
    loop {
        let _e57 = i;
        if (_e57 < 6i) {
            let _e59 = i;
            let _e63 = unnamed.uShower[_e59][3u];
            if (_e63 > 0.01f) {
                let _e65 = i;
                let _e66 = ray_1;
                param_10 = _e66;
                let _e69 = unnamed.uShower[_e65];
                param_11 = _e69;
                let _e70 = col;
                param_12 = _e70;
                let _e71 = wet_1;
                param_13 = _e71;
                offshoreShower_u0028_vf3_u003b_vf4_u003b_vf3_u003b_f1_u003b((&param_10), (&param_11), (&param_12), (&param_13));
                let _e72 = param_12;
                col = _e72;
                let _e73 = param_13;
                wet_1 = _e73;
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e74 = i;
            i = (_e74 + 1i);
        }
    }
    let _e76 = clearSun;
    cover_1 = (1f - _e76);
    let _e78 = col;
    let _e79 = cover_1;
    light_1 = vec4<f32>(_e78.x, _e78.y, _e78.z, _e79);
    let _e84 = wet_1;
    let _e85 = cover_1;
    let _e87 = rainBounds[0u];
    let _e90 = rainMoment;
    let _e92 = cover_1;
    let _e94 = rainBounds[1u];
    depths = vec4<f32>(_e84, ((_e85 * _e87) / 16000f), (_e90 / 16000f), ((_e92 * _e94) / 16000f));
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> FragmentOutput {
    vUv_1 = vUv;
    main_1();
    let _e4 = light_1;
    let _e5 = depths;
    return FragmentOutput(_e4, _e5);
}
