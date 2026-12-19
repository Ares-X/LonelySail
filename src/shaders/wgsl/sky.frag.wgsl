// Hand-maintained visible atmosphere and night sky.
// Preserve the 16-byte uShowerBlend elements and the order of cloud and lighting samples.
// Frozen GLSL: 5d56a38, sky.frag; the numeric comparison is against the previous native WebGPU shader.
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
    uPassageRain: f32,
    uNearestShower: f32,
    uWeatherEye: vec3<f32>,
    uShowerBlend: array<Padded_f32, 16>,
    uShowerReady: f32,
    uMeteorHead: vec4<f32>,
    uMeteorTail: vec4<f32>,
    uInvVP: mat4x4<f32>,
    uCamPos: vec3<f32>,
    uSkyLayer: f32,
    uLeanShare: f32,
}

// False in the lean sky drawn while this one compiles without a program cache (src/render/startup.js, #611): sun,
// moon and stars, but no clouds and no cloud bank over the shoals.
override richSky: bool = true;
var<private> clearSun: f32;
// How much of the colour under the clouds and air still shows: the weight of sharpSky's terms in the view sky.
var<private> skyT: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2) 
var uWMap_sampler: sampler;
@group(1) @binding(1) 
var uWMap_image: texture_2d<f32>;
@group(1) @binding(4) 
var uCloudNoise_sampler: sampler;
@group(1) @binding(3) 
var uCloudNoise_image: texture_3d<f32>;
@group(1) @binding(6) 
var uShowerLight_sampler: sampler;
@group(1) @binding(5) 
var uShowerLight_image: texture_2d_array<f32>;
@group(1) @binding(8) 
var uShowerDepth_sampler: sampler;
@group(1) @binding(7) 
var uShowerDepth_image: texture_2d_array<f32>;

fn mythCloudMass(p: ptr<function, vec3<f32>>) -> f32 {
    var lump: vec4<f32>;
    var roll: vec4<f32>;
    var skin: vec4<f32>;
    lump = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p);
    roll = textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p).yzx * 2.73f + lump.ywz * 0.096f + vec3(0.27f));
    skin = textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p).zxy * 6.29f + roll.zwy * 0.092f);
    return ((((0.48f*lump.y)+(0.16f*lump.z))+(0.23f*roll.z))+(0.13f*skin.z));
}

fn mythShoalSky(d: ptr<function, vec3<f32>>) -> vec3<f32> {
    var reef: f32;
    var y: f32;
    var bearing: vec2<f32>;
    var across: vec2<f32>;
    var horizontal: vec2<f32>;
    var lateral: f32;
    var facing: f32;
    var sector: f32;
    var farSite: vec2<f32>;
    var coast: vec4<f32>;
    var shreds: vec4<f32>;
    var notch: f32;
    var shelf: vec3<f32>;
    var tufts: vec4<f32>;
    var wisps: vec4<f32>;
    var baseLip: f32;
    var ceiling: f32;
    var gap: f32;
    var scud: f32;
    var crack: f32;
    var glow: f32;
    var core: vec3<f32>;
    var gray: vec3<f32>;
    var pearl: vec3<f32>;
    var distant: vec3<f32>;
    var backing: vec3<f32>;
    var base: f32;
    var slope: f32;
    var range: f32;
    var lean: vec2<f32>;
    var crossLean: vec2<f32>;
    var towardLight: vec3<f32>;
    var shade: vec3<f32>;
    var transmission: f32;
    var i: i32;
    var h: f32;
    var t: f32;
    var drift: vec2<f32>;
    var crosswind: f32;
    var p_1: vec3<f32>;
    var roll_1: vec4<f32>;
    var mass: f32;
    var mythCloudMassP: vec3<f32>;
    var blocker: f32;
    var mythCloudMassP2: vec3<f32>;
    var skin_1: vec4<f32>;
    var body: f32;
    var thickness: f32;
    var opacity: f32;
    var direct: f32;
    var lobe: f32;
    var cloud: vec3<f32>;
    var sky: vec3<f32>;
    var lowRange: f32;
    var lowDrift: vec2<f32>;
    var low: vec3<f32>;
    var overhang: f32;
    var mythCloudMassP3: vec3<f32>;
    var baffle: f32;
    var underside: vec3<f32>;
    var anvil: vec3<f32>;
    var turret: f32;
    var mythCloudMassP4: vec3<f32>;
    var plume: vec4<f32>;
    var flank: f32;
    var top: f32;
    var wall: f32;
    var rim: f32;
    var lobeColor: vec3<f32>;
    var level: f32;
    var mid: f32;
    var shoreDistance: f32;
    var seaAir: f32;
    var vein: f32;
    reef = unnamed.uMythBank.y;
    y = max((*d).y, 0f);
    bearing = unnamed.uMythBearing;
    across = vec2<f32>(-bearing.y, bearing.x);
    horizontal = normalize((*d).xz + vec2<f32>(0.00001f, 0.00001f));
    lateral = dot(horizontal, across);
    facing = dot(horizontal, bearing);
    sector = smoothstep(0.55f, 0.92f, facing) * exp(-lateral * lateral / mix(0.029f, 0.066f, reef));
    farSite = (unnamed.uMythBank.zw + horizontal * 6800f) / vec2(2048f) - unnamed.uCloudOff * 0.43f;
    let farSiteValue = farSite;
    coast = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(farSiteValue.x, farSiteValue.y, 0.35f));
    let farSiteValue2 = farSite * 3.17f;
    shreds = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(farSiteValue2.x, farSiteValue2.y, 0.74f) + coast.wzy * 0.12f);
    notch = mix(0.046f, 0.025f, reef) + 0.006f * (coast.y - 0.5f) + 0.003f * (shreds.z - 0.52f);
    let uMythBankValue = (unnamed.uMythBank.zw + (*d).xz * 4300f) / vec2(1130f) - unnamed.uCloudOff * 0.64f;
    shelf = vec3<f32>(uMythBankValue.x, uMythBankValue.y, (*d).y * 4.2f);
    tufts = textureSample(uCloudNoise_image, uCloudNoise_sampler, shelf);
    wisps = textureSample(uCloudNoise_image, uCloudNoise_sampler, shelf.yzx * 4.75f + tufts.zwy * 0.18f);
    baseLip = notch - 0.002f + 0.003f * (coast.w - 0.5f) + 0.002f * (wisps.y - 0.5f);
    ceiling = notch + 0.0022f + 0.014f * (tufts.y - 0.47f) + 0.006f * (shreds.z - 0.5f) + 0.003f * (wisps.z - 0.5f);
    gap = smoothstep(baseLip - 0.004f, baseLip + 0.001f, y) * (1f - smoothstep(ceiling - 0.001f, ceiling + 0.005f, y));
    scud = mix(0.19f, 0.85f, smoothstep(0.29f, 0.68f, 0.63f * tufts.z + 0.37f * wisps.y));
    crack = gap * sector * scud;
    glow = exp(-abs(y - notch) * mix(31f, 39f, reef)) * sector;
    core = mix(vec3<f32>(0.035f, 0.042f, 0.049f), vec3<f32>(0.0049f, 0.0087f, 0.0124f), vec3(reef));
    gray = mix(vec3<f32>(0.13f, 0.139f, 0.145f), vec3<f32>(0.038f, 0.057f, 0.073f), vec3(reef));
    pearl = mix(vec3<f32>(0.96f, 0.64f, 0.38f), vec3<f32>(0.41f, 0.41f, 0.36f), vec3(reef));
    distant = mix(vec3<f32>(0.13f, 0.115f, 0.107f), vec3<f32>(0.036f, 0.041f, 0.047f), vec3(reef));
    backing = gray * (0.8f + 0.61f * shreds.y) + pearl * (0.105f * glow + 1.08f * crack);
    // The front curves beneath the high deck. Even at low grazing angles we
    // see the thickness of the advancing shelf, not stacked flat cloud planes.
    base = mix(365f, 540f, reef);
    slope = sqrt(y * y + 2f * base / 69000f);
    range = mix(mix(2870f, 1350f, smoothstep(0f, 0.58f, y)), 2f * base / (slope + y), 0.43f);
    lean = normalize(bearing * 0.67f + across * 0.74f);
    crossLean = vec2<f32>(-lean.y, lean.x);
    towardLight = vec3<f32>(dot(bearing, lean) * 0.072f, dot(bearing, crossLean) * 0.078f, 0.105f);
    shade = vec3<f32>(0f, 0f, 0f);
    transmission = 1f;
    i = 0i;
    loop {
        if (i < 7i) {
            h = (f32(i) + 0.45f) / 7f;
            t = range + h * mix(580f, 880f, reef) / mix(0.81f, slope, 0.37f);
            drift = (unnamed.uMythBank.zw + (*d).xz * t) / vec2(1930f) - unnamed.uCloudOff * (0.5f + 0.14f * h);
            crosswind = dot(drift, crossLean);
            p_1 = vec3<f32>(dot(drift, lean) * mix(0.84f, 1.03f, reef), crosswind * mix(1.38f, 1.13f, reef), (*d).y * t / mix(715f,
                1220f, reef) - crosswind * 0.29f + 0.27f);
            roll_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, p_1);
            p_1 = p_1 + (roll_1.wzy - vec3(0.5f)) * 0.082f;
            mythCloudMassP = p_1;
            let mythCloudMassSample = mythCloudMass(&mythCloudMassP);
            mass = mythCloudMassSample;
            mythCloudMassP2 = p_1 + towardLight;
            let mythCloudMassSample2 = mythCloudMass(&mythCloudMassP2);
            blocker = mythCloudMassSample2;
            skin_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, p_1.yzx * 5.5f + roll_1.wzy * 0.19f);
            body = mass - 0.443f - 0.075f * abs(2f * h - 1f);
            thickness = 0.018f + max(body, 0f) * 7f;
            opacity = (1f - exp(-thickness * 2.31f)) * (1f - 0.96f * crack);
            direct = exp(-8.4f * max(blocker - 0.43f, 0f) - 6.3f * max(body, 0f));
            lobe = clamp(0.35f + 3.6f * (mass - blocker) + 0.31f * (skin_1.z - 0.48f), 0f, 1.05f);
            cloud = core * (0.71f + 0.42f * h) + gray * (0.032f + direct * (0.37f + 1.47f * lobe)) * (0.75f + 0.46f * sector) + pearl
                * glow * direct * (0.045f + 0.09f * lobe);
            shade = shade + cloud * (transmission * opacity);
            transmission = transmission * (1f - opacity);
            continue;
        } else {
            break;
        }
        continuing {
            i = i + 1i;
        }
    }
    sky = shade + backing * transmission;
    // A lower shelf interrupts the high cells with broader, heavier rolls.
    lowRange = mix(2150f, 670f, smoothstep(0.015f, 0.62f, y));
    lowDrift = (unnamed.uMythBank.zw + (*d).xz * lowRange) / vec2(1470f) - unnamed.uCloudOff * 0.72f;
    low = vec3<f32>(dot(lowDrift, lean) * 0.73f, dot(lowDrift, crossLean) * 1.41f, (*d).y * lowRange / 765f - 0.16f * dot(lowDrift,
        crossLean));
    mythCloudMassP3 = low + vec3<f32>(0.54f, 0.08f, 0.63f);
    let mythCloudMassSample3 = mythCloudMass(&mythCloudMassP3);
    overhang = mythCloudMassSample3;
    baffle = smoothstep(0.36f, 0.61f, overhang) * smoothstep(0.022f, 0.12f, y);
    underside = core * (0.76f + 0.44f * overhang) + gray * (0.1f + 0.21f * (1f - smoothstep(0.42f, 0.63f, overhang)));
    sky = mix(sky, underside, vec3(baffle * mix(0.62f, 0.54f, reef)));
    let reefValue = reef;
    let facingValue = facing;
    if ((reefValue > 0.001f) && (facingValue > 0.17f)) {
        let uMythBankValue2 = (unnamed.uMythBank.zw + horizontal * 2510f) / vec2(1700f) - unnamed.uCloudOff * 0.63f;
        // A low anvil shoulder advances across the reef; only its eroded upper
        // edge receives the dawn light. Open water lies beyond its seaward end.
        anvil = vec3<f32>(uMythBankValue2.x, uMythBankValue2.y, y * 2.81f + 0.92f);
        mythCloudMassP4 = anvil;
        let mythCloudMassSample4 = mythCloudMass(&mythCloudMassP4);
        turret = mythCloudMassSample4;
        plume = textureSample(uCloudNoise_image, uCloudNoise_sampler, anvil.yzx * 4.37f + vec3(turret * 0.17f));
        flank = smoothstep(-0.86f, -0.03f, lateral + 0.49f * (turret - 0.49f));
        top = mix(0.35f, 0.068f, flank) + 0.48f * (turret - 0.49f) + 0.077f * (plume.z - 0.5f);
        wall = smoothstep(-0.014f, 0.033f, top - y) * smoothstep(0.024f, 0.069f, y);
        wall = wall * (smoothstep(0.17f, 0.75f, facing) * (1f - smoothstep(-0.03f, 0.23f, lateral)) * reef);
        rim = exp(-max(0f, top - y) * 27f) * (0.37f + 0.75f * plume.z);
        lobeColor = core * (0.86f + 0.63f * turret) + gray * (0.098f + 0.53f * rim);
        sky = mix(sky, lobeColor, vec3(wall * 0.83f));
    }
    level = dot(sky, vec3<f32>(0.21f, 0.72f, 0.07f));
    mid = mix(0.067f, 0.017f, reef);
    sky = sky * mix(0.8f, 1.42f, smoothstep(0.64f * mid, 1.54f * mid, level));
    shoreDistance = exp(-y * mix(8f, 11f, reef));
    sky = mix(sky, distant * 0.73f + pearl * (0.115f * glow + 0.66f * crack), vec3(0.47f * shoreDistance));
    seaAir = exp(-y * 39f);
    sky = mix(sky, distant * (0.64f + 0.27f * coast.y) + pearl * (0.16f * glow + 0.54f * crack), vec3(seaAir * 0.81f));
    vein = (y - mix(baseLip, ceiling, 0.55f)) / 0.0036f;
    sky = sky + pearl * gap * sector * exp(-vein * vein) * (0.17f + 0.64f * scud);
    return sky;
}

fn hash13(p3_: ptr<function, vec3<f32>>) -> f32 {
    (*p3_) = fract(*p3_ * 0.1031f);
    (*p3_) = *p3_ + vec3(dot(*p3_, (*p3_).zyx + vec3(31.32f)));
    return fract(( (*p3_).x + (*p3_).y) * (*p3_).z);
}

fn bankNoise(p_2: ptr<function, vec3<f32>>) -> f32 {
    let i = floor(*p_2);
    var f = fract(*p_2);
    f = f * f * (vec3(3f) - f * 2f);
    // The corners in one loop, x fastest: one hash call site instead of four or eight, since a GPU compiler inlines
    // every call and this noise is inlined dozens of times (#611).
    var lo = vec4(0f);
    var hi = vec4(0f);
    for (var k = 0u; k < 8u; k++) {
        var corner = i + vec3(f32(k & 1u), f32((k >> 1u) & 1u), f32(k >> 2u));
        let h = hash13(&corner);
        if (k < 4u) { lo = vec4(lo.yzw, h); } else { hi = vec4(hi.yzw, h); }
    }
    let v = mix(lo, hi, vec4(f.z));
    return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y);
}

fn bankHorizon(d_1: ptr<function, vec3<f32>>) -> vec3<f32> {
    var rel: vec2<f32>;
    var h_1: f32;
    var q: vec3<f32>;
    var lee: f32;
    var bankNoiseP: vec3<f32>;
    var tear: f32;
    var bankNoiseP2: vec3<f32>;
    var ripple: f32;
    var bankNoiseP3: vec3<f32>;
    var lit: f32;
    var across_1: f32;
    var fracture: f32;
    var flank_1: f32;
    var scud_1: f32;
    var iron: vec3<f32>;
    var silver: vec3<f32>;
    rel = (*d_1).xz * 1250f - unnamed.uCoastalBank.xy;
    h_1 = (*d_1).y * 1250f;
    q = vec3<f32>(rel.x * 0.004f, h_1 * 0.019f - rel.x * 0.00085f, rel.y * 0.005f) - vec3<f32>(unnamed.uCloudOff.x * 0.36f, 0f,
        unnamed.uCloudOff.y * 0.36f);
    bankNoiseP = q;
    let bankNoiseSample = bankNoise(&bankNoiseP);
    lee = bankNoiseSample;
    bankNoiseP2 = q * 2.62f + vec3<f32>(1f, lee * 2.4f, 4f);
    let bankNoiseSample2 = bankNoise(&bankNoiseP2);
    tear = bankNoiseSample2;
    bankNoiseP3 = q * 6.3f + vec3<f32>(tear, 3f, 1f);
    let bankNoiseSample3 = bankNoise(&bankNoiseP3);
    ripple = bankNoiseSample3;
    lit = smoothstep(0.31f, 0.73f, 0.57f * lee + 0.3f * tear + 0.13f * ripple);
    across_1 = dot(rel, vec2<f32>(0.727f, -0.687f));
    fracture = exp(-((h_1 - 51f - 0.17f * across_1 - 38f * (tear - 0.5f)) / 91f) * ((h_1 - 51f - 0.17f * across_1 - 38f * (tear
        - 0.5f)) / 91f));
    flank_1 = exp(-((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f) * ((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f));
    scud_1 = smoothstep(0.27f, 0.79f, 0.69f * lee + 0.31f * tear);
    iron = unnamed.uFogCol * vec3<f32>(0.21f, 0.24f, 0.24f);
    silver = unnamed.uFogCol * vec3<f32>(0.75f, 0.75f, 0.67f);
    return (mix(iron, silver, vec3(((0.19f+(0.24f*lit))+(((0.52f*fracture)*flank_1)*scud_1))))+((unnamed.uFogCol*0.34f)*unnamed.uFlash));
}

fn bankCloudShape(p_3: ptr<function, vec3<f32>>) -> f32 {
    var billow: f32;
    var weight: f32;
    var i_2: i32;
    var bankNoiseP: vec3<f32>;
    billow = 0f;
    weight = 0.53f;
    i_2 = 0i;
    loop {
        if (i_2 < 5i) {
            let weightValue = weight;
            bankNoiseP = *p_3;
            let bankNoiseSample = bankNoise(&bankNoiseP);
            billow = billow + weightValue * bankNoiseSample;
            (*p_3) = mat3x3<f32>(vec3<f32>(0.8f, 0.6f, 0f), vec3<f32>(-0.48f, 0.64f, 0.6f), vec3<f32>(0.36f, -0.48f, 0.8f)) * *p_3
                * 2.08f + vec3<f32>(5.2f, 1.7f, 7.3f);
            weight = weight * 0.49f;
            continue;
        } else {
            break;
        }
        continuing {
            i_2 = i_2 + 1i;
        }
    }
    return billow;
}

fn showerBow(sd: ptr<function, f32>, y_1: ptr<function, f32>, rainWater: ptr<function, f32>) -> vec3<f32> {
    var angle: f32;
    var spectral: vec3<f32>;
    var bow: vec3<f32>;
    var droplets: f32;
    let uRainbowValue = unnamed.uRainbow;
    let rainWaterValue = *rainWater;
    let y1Value = *y_1;
    if (( (uRainbowValue > 0.001f) && (rainWaterValue > 0.001f)) && (y1Value > 0f)) {
        angle = degrees(acos(clamp(-(*sd), -1f, 1f)));
        spectral = (vec3(angle) - vec3<f32>(42.19f, 41.37f, 40.55f)) / vec3<f32>(0.62f, 0.54f, 0.62f);
        bow = exp(spectral * -0.5f * spectral) * vec3<f32>(1f, 0.79f, 0.86f);
        droplets = smoothstep(0.1f, 0.58f, *rainWater) * smoothstep(0.001f, 0.059f, *y_1);
        return (((bow*unnamed.uRainbow)*droplets)*(0.059f+(0.069f*(*rainWater))));
    }
    return vec3<f32>(0f, 0f, 0f);
}

fn cloudStreet(cell: ptr<function, vec3<f32>>, axis: ptr<function, vec2<f32>>) -> f32 {
    var q_1: vec2<f32>;
    q_1 = vec2<f32>(dot((*cell).xy, *axis), dot((*cell).xy, vec2<f32>(-(*axis).y, (*axis).x)));
    let q1Value = q_1 * vec2<f32>(1f, 5f);
    return textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(q1Value.x, q1Value.y, (*cell).z) + vec3<f32>(0.31f, 0.23f,
        0.64f)).x;
}

fn windStreet(cell_1: ptr<function, vec3<f32>>) -> f32 {
    var cloudStreetCell: vec3<f32>;
    var cloudStreetAxis: vec2<f32>;
    var cloudStreetCell2: vec3<f32>;
    var cloudStreetAxis2: vec2<f32>;
    cloudStreetCell = *cell_1;
    cloudStreetAxis = unnamed.uCloudAxes.xy;
    let cloudStreetSample = cloudStreet(&cloudStreetCell, &cloudStreetAxis);
    cloudStreetCell2 = *cell_1;
    cloudStreetAxis2 = unnamed.uCloudAxes.zw;
    let cloudStreetSample2 = cloudStreet(&cloudStreetCell2, &cloudStreetAxis2);
    return mix(cloudStreetSample, cloudStreetSample2, unnamed.uCloudWeather.z);
}

fn lightningIrradiance(delta: ptr<function, vec3<f32>>) -> f32 {
    return (unnamed.uStrike.w/(1f+(dot((*delta), (*delta))*0.00000625f)));
}

fn lightningDelta(p_4: ptr<function, vec3<f32>>) -> vec3<f32> {
    return (unnamed.uStrike.xyz-(*p_4));
}

fn lightningSource(p_5: ptr<function, vec3<f32>>, optical: ptr<function, f32>) -> vec3<f32> {
    var spread: f32;
    var lightningDeltaP: vec3<f32>;
    var lightningIrradianceDelta: vec3<f32>;
    lightningDeltaP = *p_5;
    let lightningDeltaSample = lightningDelta(&lightningDeltaP);
    lightningIrradianceDelta = lightningDeltaSample;
    let lightningIrradianceSample = lightningIrradiance(&lightningIrradianceDelta);
    spread = lightningIrradianceSample;
    return (((vec3<f32>(0.67f, 0.79f, 1f)*spread)*2.65f)*exp((-(max(0f, (*optical)))*3f)));
}

fn rainCloudMass(p_6: ptr<function, vec3<f32>>) -> f32 {
    var bulk: vec4<f32>;
    var warp: vec3<f32>;
    var lobes: vec4<f32>;
    var fray: vec4<f32>;
    var droplets_1: vec4<f32>;
    bulk = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p_6);
    warp = (bulk.wzy - vec3(0.5f)) * 0.3f;
    lobes = textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p_6).yzx * 3f + warp + vec3(0.27f));
    fray = textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p_6).zxy * 9f - warp.zxy * 1.5f + lobes.wzy * 0.16f);
    droplets_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p_6 * 25f + fray.wzw * 0.12f);
    return ((((((bulk.y*0.43f)+(bulk.z*0.14f))+(lobes.z*0.23f))+(fray.z*0.14f))+(droplets_1.y*0.035f))+(droplets_1.z*0.025f));
}

fn rainDeck(d_2: ptr<function, vec3<f32>>, stopAt: ptr<function, f32>) -> vec4<f32> {
    var y_2: f32;
    var front: f32;
    var light: vec3<f32>;
    var facing_1: f32;
    var key: vec3<f32>;
    var keyTint: vec3<f32>;
    var silver_1: vec3<f32>;
    var core_1: vec3<f32>;
    var charge: f32;
    var column: f32;
    var root: vec3<f32>;
    var eddy: vec4<f32>;
    var tower: f32;
    var belly: f32;
    var scattering: vec3<f32>;
    var trans: f32;
    var i_3: i32;
    var h_2: f32;
    var travel: f32;
    var p_7: vec3<f32>;
    var mass_1: f32;
    var rainCloudMassP: vec3<f32>;
    var rim_1: f32;
    var threshold: f32;
    var optical_1: f32;
    var opacity_1: f32;
    var blocker_1: f32;
    var rainCloudMassP2: vec3<f32>;
    var shade_1: f32;
    var lit_1: f32;
    var rimLight: f32;
    var cavity: f32;
    var lining: f32;
    var diffuse: vec3<f32>;
    var radiance: vec3<f32>;
    var lightningSourceP: vec3<f32>;
    var lightningSourceOptical: f32;
    var upper: vec3<f32>;
    var veil: f32;
    var rainCloudMassP3: vec3<f32>;
    var upperGap: f32;
    var opening: f32;
    var farTuft: f32;
    var backing_1: vec3<f32>;
    var col: vec3<f32>;
    var scudPos: vec2<f32>;
    var low_1: vec3<f32>;
    var lump_1: vec4<f32>;
    var curls: vec4<f32>;
    var tufts_1: vec4<f32>;
    var scudMass: f32;
    var lane: vec3<f32>;
    var windStreetCell: vec3<f32>;
    var scud_2: f32;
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
    var lightningSourceP2: vec3<f32>;
    var lightningSourceOptical2: f32;
    var haze: f32;
    var horizontal_1: vec2<f32>;
    var j: i32;
    var layer: f32;
    var range_1: f32;
    var fallY: f32;
    var place: vec2<f32>;
    var rain: vec3<f32>;
    var bulky: vec4<f32>;
    var threads: f32;
    var band: f32;
    var base_1: f32;
    var veilOpacity: f32;
    var exposed: f32;
    var waterLight: vec3<f32>;
    y_2 = max((*d_2).y, 0f);
    // A storm also surrounds the viewer horizontally. A curved front gives
    // side-on anvils and scud their vertical span even right at the horizon.
    front = mix(1750f, 920f, smoothstep(-0.04f, 0.68f, y_2)) * (0.84f + 0.16f * unnamed.uCloudBase / 450f);
    let uSunDirValue = mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, vec2(unnamed.uNight));
    light = normalize(vec3<f32>(uSunDirValue.x, uSunDirValue.y, 0.66f));
    facing_1 = clamp(dot((*d_2).xz, light.xy) * 0.5f + 0.5f, 0f, 1f);
    key = unnamed.uSunCol + unnamed.uMoonCol;
    keyTint = key / vec3(max(0.001f, dot(key, vec3<f32>(0.2126f, 0.7152f, 0.0722f))));
    silver_1 = mix(vec3<f32>(0.75f, 0.82f, 0.88f), clamp(keyTint, vec3<f32>(0.28f, 0.28f, 0.28f), vec3<f32>(1.64f, 1.64f, 1.64f)),
        vec3(0.38f + 0.34f * facing_1)) * unnamed.uSquall.y;
    core_1 = (vec3<f32>(0.009f, 0.015f, 0.021f) + unnamed.uHorizon * 0.037f) * unnamed.uSquall.y;
    charge = unnamed.uCloudWeather.y;
    // Rising columns feed a heavy, scalloped base. The clearer flanks still
    // admit skylight between towers, even when the rain is continuous below.
    column = 0f;
    if (charge > 0.001f) {
        let d2Value = ((*d_2).xz * front + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.49f;
        root = vec3<f32>(d2Value.x, d2Value.y, (*d_2).y * 0.66f + 0.38f);
        eddy = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 0.625f);
        tower = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 1.75f + eddy.wzy * 0.24f).z;
        column = smoothstep(0.28f, 0.71f, 0.66f * tower + 0.34f * eddy.y);
    }
    belly = charge * column;
    core_1 = core_1 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.53f, 0.57f, 0.67f), vec3(belly));
    scattering = vec3<f32>(0f, 0f, 0f);
    trans = 1f;
    i_3 = 0i;
    loop {
        if (i_3 < 8i) {
            h_2 = (f32(i_3) + 0.42f) / 8f;
            travel = front + h_2 * 560f;
            if (travel > (*stopAt)) {
                break;
            }
            let d2Value2 = ((*d_2).xz * travel + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * (0.43f + 0.12f * h_2);
            p_7 = vec3<f32>(d2Value2.x, d2Value2.y, (*d_2).y * travel / 1430f + 0.1f * h_2 + 0.37f);
            let pComponents = p_7.xy - unnamed.uCloudWind * (h_2 - 0.42f) * unnamed.uCloudWeather.x * 0.22f;
            p_7.x = pComponents.x;
            p_7.y = pComponents.y;
            p_7.z = p_7.z + belly * (0.13f + 0.07f * h_2);
            p_7 = p_7 + (textureSample(uCloudNoise_image, uCloudNoise_sampler, p_7 * 0.5f + vec3(0.18f)).wzy - vec3(0.5f)) * 0.32f;
            rainCloudMassP = p_7;
            let rainCloudMassSample = rainCloudMass(&rainCloudMassP);
            mass_1 = rainCloudMassSample;
            rim_1 = abs(h_2 - 0.52f) * 1.88f;
            threshold = 0.444f + 0.075f * rim_1 * rim_1 + charge * (0.043f - 0.12f * column);
            optical_1 = max(mass_1 - threshold, 0f);
            opacity_1 = 1f - exp(-optical_1 * 16f / (0.8f + y_2 * 0.35f));
            rainCloudMassP2 = p_7 + light * 0.076f;
            let rainCloudMassSample2 = rainCloudMass(&rainCloudMassP2);
            blocker_1 = rainCloudMassSample2;
            shade_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (p_7 + light * 0.16f) * 1.625f + vec3(0.31f)).z;
            lit_1 = exp(-max(blocker_1 - 0.39f, 0f) * 13f - optical_1 * 9f);
            rimLight = smoothstep(-0.029f, 0.085f, mass_1 - blocker_1);
            // A high shelf occludes the hemispherical light over its denser folds.
            // Exposed eddies on the lower face retain a softer blue ambient contour.
            cavity = smoothstep(0.35f, 0.68f, shade_1 + optical_1 * 0.58f);
            lining = (1f - smoothstep(0.026f, 0.138f, optical_1)) * rimLight;
            diffuse = core_1 * (0.86f + 0.73f * h_2) + silver_1 * (0.03f + 0.041f * rimLight) * (1f - 0.64f * cavity);
            radiance = diffuse + silver_1 * lit_1 * ((0.035f + 0.21f * rimLight + 0.08f * facing_1) * (1f - 0.62f * cavity) + 0.22f
                * lining);
            radiance = radiance * (1f - 0.44f * belly * (1f - 0.47f * rimLight));
            let uStrike3uValue = unnamed.uStrike.w;
            let stopAtValue = *stopAt;
            if ((uStrike3uValue > 0.001f) && (stopAtValue > 30000f)) {
                lightningSourceP = unnamed.uSkyEye + *d_2 * travel;
                lightningSourceOptical = optical_1;
                let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
                radiance = radiance + lightningSourceSample;
            }
            scattering = scattering + radiance * (trans * opacity_1);
            trans = trans * (1f - opacity_1);
            if (trans < 0.008f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_3 = i_3 + 1i;
        }
    }
    let d2Value3 = ((*d_2).xz * (front + 830f) + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.57f;
    // A higher diffuse veil remains behind breaks in the low deck. Distant
    // texture in the opening keeps transmitted light from clipping to a flat patch.
    upper = vec3<f32>(d2Value3.x, d2Value3.y, (*d_2).y + 0.84f);
    rainCloudMassP3 = upper;
    let rainCloudMassSample3 = rainCloudMass(&rainCloudMassP3);
    veil = rainCloudMassSample3;
    upperGap = 1f - smoothstep(0.389f, 0.552f, veil);
    opening = trans * (0.18f + 0.82f * upperGap);
    farTuft = textureSample(uCloudNoise_image, uCloudNoise_sampler, upper.zxy * 9.5f + vec3(0.29f)).z;
    backing_1 = silver_1 * (0.19f + 0.44f * facing_1) * (0.44f + 0.84f * upperGap + farTuft * 0.26f) + unnamed.uHorizon * 0.19f;
    col = scattering + backing_1 * trans;
    col = col + silver_1 * charge * pow(1f - column, 3f) * (0.052f + 0.13f * facing_1) * (0.3f + 0.7f * trans);
    // Fragments below the high shelf occlude its bright breaks at a different
    // height and speed. Their lit flank follows the sun or moon.
    scudPos = ((*d_2).xz * (795f / (0.49f + y_2)) + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.64f;
    let scudPosValue = scudPos;
    low_1 = vec3<f32>(scudPosValue.x, scudPosValue.y, 0.62f + (*d_2).y * 0.8f);
    lump_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, low_1 * 1.375f + vec3(0.17f));
    curls = textureSample(uCloudNoise_image, uCloudNoise_sampler, low_1.yzx * 4.8125f + lump_1.wzy * 0.23f);
    tufts_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, low_1.zxy * 14.1875f + curls.zwy * 0.19f);
    scudMass = 0.38f * lump_1.y + 0.2f * lump_1.z + 0.28f * curls.z + 0.14f * tufts_1.y;
    if (unnamed.uCloudWeather.x > 0.002f) {
        let scudPosValue2 = scudPos / vec2(16f);
        lane = vec3<f32>(scudPosValue2.x, scudPosValue2.y, low_1.z * 0.047f);
        let uCloudWeather0uValue = unnamed.uCloudWeather.x;
        windStreetCell = lane;
        let windStreetSample = windStreet(&windStreetCell);
        scudMass = scudMass + uCloudWeather0uValue * (windStreetSample - 0.48f) * 0.76f;
    }
    scud_2 = smoothstep(0.488f, 0.641f, scudMass) * smoothstep(-0.012f, 0.095f, y_2);
    lightward = textureSample(uCloudNoise_image, uCloudNoise_sampler, (low_1 + light * 0.054f).yzx * 4.8125f + lump_1.wzy * 0.23f).z;
    relief = clamp(0.41f + 1.47f * (curls.z - lightward) + 0.49f * (tufts_1.y - 0.5f), 0f, 1f);
    lower = core_1 * 1.14f + silver_1 * (0.018f + 0.1f * relief * relief) * (1f - 0.56f * smoothstep(0.52f, 0.71f, scudMass));
    lip = 1f - smoothstep(0.008f, 0.07f, abs(scudMass - 0.539f));
    lower = lower + silver_1 * (0.14f * unnamed.uCloudWeather.x * lip * relief);
    // Persistent rain saturates the lower air and fills the gaps under the
    // cloud base. Thunderheads keep their separate shafts and deeper cavities.
    sheet = smoothstep(0.45f, 0.94f, unnamed.uCloudWeather.w) * (1f - charge);
    surface = 0.68f * lump_1.y + 0.23f * curls.y + 0.09f * tufts_1.y;
    sheetLight = core_1 * 1.6f + silver_1 * (0.046f + 0.13f * smoothstep(0.31f, 0.7f, surface) * (0.4f + 0.6f * facing_1));
    sheetOpacity = sheet * (0.48f + 0.43f * smoothstep(0.26f, 0.73f, surface));
    col = mix(col, sheetLight, vec3(sheetOpacity));
    opening = opening * (1f - sheetOpacity);
    lowOpacity = scud_2 * (0.75f + 0.17f * unnamed.uCloudWeather.x);
    scudDistance = 795f / (0.49f + y_2);
    if ((*stopAt) <= 30000f) {
        veilTrans = trans;
        if ((*stopAt) > (front + 830f)) {
            veilTrans = veilTrans * (0.18f + 0.82f * upperGap);
        }
        if ((*stopAt) > scudDistance) {
            veilTrans = veilTrans * ((1f - lowOpacity) * (1f - sheetOpacity));
        }
        return vec4<f32>(vec3<f32>(0f, 0f, 0f).x, vec3<f32>(0f, 0f, 0f).y, vec3<f32>(0f, 0f, 0f).z, veilTrans);
    }
    if (unnamed.uStrike.w > 0.001f) {
        let uSkyEyeValue = unnamed.uSkyEye;
        let d2Value4 = *d_2;
        let scudDistanceValue = scudDistance;
        let scudMassValue = scudMass;
        lightningSourceP2 = uSkyEyeValue + d2Value4 * scudDistanceValue;
        lightningSourceOptical2 = 0.28f * scudMassValue;
        let lightningSourceSample2 = lightningSource(&lightningSourceP2, &lightningSourceOptical2);
        lower = lower + lightningSourceSample2;
    }
    col = mix(col, lower, vec3(lowOpacity));
    opening = opening * (1f - lowOpacity);
    haze = 1f - smoothstep(-0.035f, 0.18f, y_2);
    col = mix(col, unnamed.uFogCol * 0.82f, vec3(haze * 0.62f));
    if (y_2 < 0.23f) {
        horizontal_1 = normalize((*d_2).xz + vec2(0.00001f));
        j = 0i;
        loop {
            if (j < 2i) {
                layer = f32(j);
                range_1 = mix(4370f, 2170f, layer);
                fallY = y_2 * range_1;
                place = (horizontal_1 * range_1 + unnamed.uCloudOrigin - unnamed.uCloudWind * (fallY - 230f) * 0.64f) / vec2(2048f);
                let placeValue = place - unnamed.uCloudOff * (0.4f + 0.17f * layer);
                rain = vec3<f32>(placeValue.x, placeValue.y, 0.23f + 0.14f * layer + fallY / 9700f);
                bulky = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain);
                threads = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain * 5f + bulky.ywz * 0.21f).y;
                band = smoothstep(0.31f, 0.73f, 0.73f * bulky.y + 0.27f * threads);
                base_1 = mix(180f, 620f, bulky.w);
                veilOpacity = (1f - smoothstep(base_1 * 0.5f, base_1 + 130f, fallY)) * band * (0.28f + 0.16f * layer);
                // Rain nearer the eye extinguishes the high veil. Across the farther
                // sheet a break in the shelf backlights the fine streaks.
                exposed = upperGap * (0.18f + 0.82f * opening) * (0.23f + 0.77f * facing_1 * facing_1);
                waterLight = unnamed.uFogCol * (0.44f + 0.28f * threads + 0.19f * (1f - layer)) + silver_1 * exposed * (0.08f + 0.52f
                    * threads) * (1f - 0.51f * layer);
                col = mix(col, waterLight, vec3(veilOpacity));
                continue;
            } else {
                break;
            }
            continuing {
                j = j + 1i;
            }
        }
    }
    let colValue = col;
    return vec4<f32>(colValue.x, colValue.y, colValue.z, opening);
}

fn hash12(p_8: ptr<function, vec2<f32>>) -> f32 {
    var p3_1: vec3<f32>;
    p3_1 = fract((*p_8).xyx * 0.1031f);
    p3_1 = p3_1 + vec3(dot(p3_1, p3_1.yzx + vec3(33.33f)));
    return fract((p3_1.x + p3_1.y) * p3_1.z);
}

fn vnoise(p_9: ptr<function, vec2<f32>>) -> f32 {
    let i = floor(*p_9);
    let f = fract(*p_9);
    let u = f * f * (vec2(3f) - f * 2f);
    // The corners in one loop, x fastest: one hash call site instead of four or eight, since a GPU compiler inlines
    // every call and this noise is inlined dozens of times (#611).
    var h = vec4(0f);
    for (var k = 0u; k < 4u; k++) {
        var corner = i + vec2(f32(k & 1u), f32(k >> 1u));
        h = vec4(h.yzw, hash12(&corner));
    }
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}

fn fbm3(p_10: ptr<function, vec2<f32>>) -> f32 {
    var a: f32;
    var s: f32;
    var i_5: i32;
    var vnoiseP: vec2<f32>;
    a = 0.5f;
    s = 0f;
    i_5 = 0i;
    loop {
        if (i_5 < 3i) {
            let aValue = a;
            vnoiseP = *p_10;
            let vnoiseSample = vnoise(&vnoiseP);
            s = s + aValue * vnoiseSample;
            (*p_10) = mat2x2<f32>(vec2<f32>(1.6f, 1.2f), vec2<f32>(-1.2f, 1.6f)) * *p_10 + vec2<f32>(3.1f, 1.7f);
            a = a * 0.5f;
            continue;
        } else {
            break;
        }
        continuing {
            i_5 = i_5 + 1i;
        }
    }
    return s;
}

fn cloudBounce(through: ptr<function, f32>) -> f32 {
    return (sqrt((*through))*(1f-(*through)));
}

fn pnoise(p_11: ptr<function, vec2<f32>>, P: ptr<function, vec2<f32>>) -> f32 {
    let i = floor(*p_11);
    let f = fract(*p_11);
    let u = f * f * (vec2(3f) - f * 2f);
    let period = *P;
    let a = i - floor(i / period) * period;
    let next = i + vec2(1f);
    let b = next - floor(next / period) * period;
    // The corners in one loop, x fastest: one hash call site instead of four or eight, since a GPU compiler inlines
    // every call and this noise is inlined dozens of times (#611).
    var h = vec4(0f);
    for (var k = 0u; k < 4u; k++) {
        var corner = select(a, b, vec2((k & 1u) != 0u, k > 1u));
        h = vec4(h.yzw, hash12(&corner));
    }
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}

fn cloudForward(view: ptr<function, vec3<f32>>, source: ptr<function, vec3<f32>>) -> f32 {
    var alignment: f32;
    var lobe_1: f32;
    alignment = max(0f, dot(*view, *source));
    lobe_1 = alignment * alignment;
    return (lobe_1*lobe_1);
}

fn stratusDeck(d_3: ptr<function, vec3<f32>>) -> vec4<f32> {
    var y_3: f32;
    var toLight: vec3<f32>;
    var key_1: vec3<f32>;
    var forward: f32;
    var cloudForwardView: vec3<f32>;
    var cloudForwardSource: vec3<f32>;
    var shade_2: vec3<f32>;
    var silver_2: vec3<f32>;
    var transmission_1: f32;
    var scatter: vec3<f32>;
    var i_7: i32;
    var h_3: f32;
    var range_2: f32;
    var q_2: vec2<f32>;
    var ang: f32;
    var ca: f32;
    var sa: f32;
    var shear: vec2<f32>;
    var bulk_1: f32;
    var pnoiseP: vec2<f32>;
    var pnoiseP2: vec2<f32>;
    var r: vec2<f32>;
    var rolls: f32;
    var pnoiseP3: vec2<f32>;
    var pnoiseP4: vec2<f32>;
    var t_1: vec2<f32>;
    var tuft: f32;
    var pnoiseP5: vec2<f32>;
    var pnoiseP6: vec2<f32>;
    var fray_1: f32;
    var pnoiseP7: vec2<f32>;
    var pnoiseP8: vec2<f32>;
    var mass_2: f32;
    var density: f32;
    var opacity_2: f32;
    var sun: vec2<f32>;
    var slope_1: f32;
    var pnoiseP9: vec2<f32>;
    var pnoiseP10: vec2<f32>;
    var smaller: f32;
    var pnoiseP11: vec2<f32>;
    var pnoiseP12: vec2<f32>;
    var side: f32;
    var through_1: f32;
    var powder: f32;
    var light_1: f32;
    var bounce: vec3<f32>;
    var cloudBounceThrough: f32;
    var high: f32;
    var fbm3P: vec2<f32>;
    var gap_1: f32;
    var upperPass: f32;
    var backing_2: vec3<f32>;
    var opacity_3: f32;
    var deck: vec3<f32>;
    var lift: f32;
    y_3 = max((*d_3).y, 0f);
    let uSunDirValue = mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, vec2(unnamed.uNight));
    toLight = normalize(vec3<f32>(uSunDirValue.x, uSunDirValue.y, 0.7f));
    key_1 = unnamed.uSunCol + unnamed.uMoonCol;
    let uSunDirValue2 = unnamed.uSunDir;
    let uMoonDirValue = unnamed.uMoonDir;
    let uNightValue = unnamed.uNight;
    cloudForwardView = *d_3;
    cloudForwardSource = mix(uSunDirValue2, uMoonDirValue, vec3(uNightValue));
    let cloudForwardSample = cloudForward(&cloudForwardView, &cloudForwardSource);
    forward = cloudForwardSample;
    shade_2 = unnamed.uAmbTop * 0.16f + unnamed.uHorizon * 0.03f;
    silver_2 = unnamed.uAmbTop * 0.66f + unnamed.uHorizon * 0.44f + key_1 * (0.09f + 0.92f * forward);
    transmission_1 = 1f;
    scatter = vec3<f32>(0f, 0f, 0f);
    i_7 = 0i;
    loop {
        if (i_7 < 4i) {
            h_3 = (f32(i_7) + 0.4f) * 0.25f;
            range_2 = (710f + h_3 * 320f) / (0.265f + y_3 * 1.08f);
            q_2 = mat2x2<f32>(vec2<f32>(0.5f, 0.5f), vec2<f32>(-0.5f, 0.5f)) * (( (*d_3).xz * range_2 + unnamed.uCloudOrigin)
                / vec2(128f) - unnamed.uCloudOff * (3.8f + 0.23f * h_3));
            ang = h_3 * 0.72f;
            ca = cos(ang);
            sa = sin(ang);
            let q2Value = q_2 / vec2(32f);
            shear = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(q2Value.x, q2Value.y, 0.27f + 0.045f * h_3)).yw
                - vec2(0.5f);
            shear = mat2x2<f32>(vec2<f32>(ca, -sa), vec2<f32>(sa, ca)) * shear;
            q_2 = q_2 + vec2<f32>(2.6f * shear.x + 1.1f * shear.y, 3.1f * shear.y - 1.2f * shear.x);
            pnoiseP = q_2 * 0.75f + vec2<f32>(0.37f, 0.8f);
            pnoiseP2 = vec2<f32>(24f, 24f);
            let pnoiseSample = pnoise(&pnoiseP, &pnoiseP2);
            bulk_1 = pnoiseSample;
            r = q_2 * vec2<f32>(1.25f, 1.84375f) + vec2<f32>(0.92f, 1.18f) * bulk_1 + vec2<f32>(11.6f, 0.42f * h_3);
            pnoiseP3 = r;
            pnoiseP4 = vec2<f32>(40f, 59f);
            let pnoiseSample2 = pnoise(&pnoiseP3, &pnoiseP4);
            rolls = pnoiseSample2;
            t_1 = q_2 * vec2<f32>(2.8125f, 3.59375f) + vec2<f32>(1.5f * rolls, 0.9f * bulk_1) + vec2<f32>(8.2f, 17.4f);
            pnoiseP5 = t_1;
            pnoiseP6 = vec2<f32>(90f, 115f);
            let pnoiseSample3 = pnoise(&pnoiseP5, &pnoiseP6);
            tuft = pnoiseSample3;
            pnoiseP7 = q_2 * 7.5f + vec2<f32>(2f * tuft, 1.3f * rolls);
            pnoiseP8 = vec2<f32>(240f, 240f);
            let pnoiseSample4 = pnoise(&pnoiseP7, &pnoiseP8);
            fray_1 = pnoiseSample4;
            mass_2 = 0.44f * bulk_1 + 0.33f * rolls + 0.17f * tuft + 0.06f * fray_1;
            density = max(0f, mass_2 - (0.392f + 0.045f * abs(h_3 - 0.47f)));
            opacity_2 = 1f - exp(-density * (10f + 2.8f * h_3));
            sun = mat2x2<f32>(vec2<f32>(0.5f, 0.5f), vec2<f32>(-0.5f, 0.5f)) * toLight.xy;
            let rollsValue = rolls;
            pnoiseP9 = r + sun * 0.75f + vec2<f32>(0.13f, -0.03f);
            pnoiseP10 = vec2<f32>(40f, 59f);
            let pnoiseSample5 = pnoise(&pnoiseP9, &pnoiseP10);
            slope_1 = rollsValue - pnoiseSample5;
            let tuftValue = tuft;
            pnoiseP11 = t_1 + sun * 0.93f + vec2<f32>(0.1f, -0.08f);
            pnoiseP12 = vec2<f32>(90f, 115f);
            let pnoiseSample6 = pnoise(&pnoiseP11, &pnoiseP12);
            smaller = tuftValue - pnoiseSample6;
            side = clamp(0.52f + 1.65f * slope_1 + 0.68f * smaller + 0.26f * (fray_1 - 0.5f), 0f, 1f);
            through_1 = exp(-density * (4.4f + 11.5f * (1f - side)));
            powder = 1f - exp(-density * 18f);
            light_1 = clamp(through_1 * (0.07f + 0.76f * side + 0.15f * h_3) * (0.52f + 0.48f * powder) + 0.14f * (tuft - 0.49f)
                + 0.09f * (fray_1 - 0.49f), 0f, 1f);
            let uAmbTopValue = unnamed.uAmbTop;
            let key1Value = key_1;
            cloudBounceThrough = through_1;
            let cloudBounceSample = cloudBounce(&cloudBounceThrough);
            bounce = (uAmbTopValue * 0.2f + key1Value * 0.14f) * cloudBounceSample * (0.68f + 0.36f * h_3);
            scatter = scatter + (mix(shade_2, silver_2, vec3(light_1)) + bounce) * (transmission_1 * opacity_2);
            transmission_1 = transmission_1 * (1f - opacity_2);
            continue;
        } else {
            break;
        }
        continuing {
            i_7 = i_7 + 1i;
        }
    }
    fbm3P = (*d_3).xz / vec2(0.32f + y_3) * 1.75f + unnamed.uCloudOff * 0.12f;
    let fbm3Sample = fbm3(&fbm3P);
    high = fbm3Sample;
    gap_1 = smoothstep(0.26f, 0.74f, high);
    upperPass = 0.12f + 0.42f * gap_1;
    backing_2 = mix(unnamed.uAmbTop * 0.5f + unnamed.uHorizon * 0.25f, unnamed.uAmbTop * 0.78f + unnamed.uHorizon * 0.64f, vec3(gap_1));
    opacity_3 = 1f - transmission_1 * upperPass;
    deck = (scatter + backing_2 * (transmission_1 * (1f - upperPass))) / vec3(max(opacity_3, 0.001f));
    lift = smoothstep(-0.016f, 0.148f, y_3);
    let uFogColValue = mix(unnamed.uFogCol * 0.83f, deck, vec3(lift));
    return vec4<f32>(uFogColValue.x, uFogColValue.y, uFogColValue.z, mix(1f, opacity_3, lift) * smoothstep(-0.015f, 0.028f, y_3));
}

// Rain layers live in array slices; interpolate only after both atlas reads.
fn blendShowerLayers(atlas_image: texture_2d_array<f32>, atlas_sampler: sampler, uv: ptr<function, vec2<f32>>, amount: ptr<function, f32>) -> vec4<f32> {
    if ((*amount) <= 0f) {
        let uvValue = *uv;
        let firstSliceCoords = vec3<f32>(uvValue.x, uvValue.y, 0f);
        return textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(firstSliceCoords.x, firstSliceCoords.y), i32(firstSliceCoords.z), 0f);
    }
    if ((*amount) >= 1f) {
        let uvValue2 = *uv;
        let sampleSecondSliceCoords = vec3<f32>(uvValue2.x, uvValue2.y, 1f);
        return textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(sampleSecondSliceCoords.x, sampleSecondSliceCoords.y), i32(sampleSecondSliceCoords.z), 0f);
    }
    let uvValue3 = *uv;
    let sample_blendStartCoords = vec3<f32>(uvValue3.x, uvValue3.y, 0f);
    let firstLayerRadiance = textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(sample_blendStartCoords.x, sample_blendStartCoords.y),
        i32(sample_blendStartCoords.z), 0f);
    let uvValue4 = *uv;
    let sampledBlendEndCoords = vec3<f32>(uvValue4.x, uvValue4.y, 1f);
    return mix(firstLayerRadiance, textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(sampledBlendEndCoords.x, sampledBlendEndCoords.y),
        i32(sampledBlendEndCoords.z), 0f), vec4(*amount));
}

fn sampleShowerAtlas(atlas_image_1: texture_2d_array<f32>, atlas_sampler_1: sampler, uv_1: ptr<function, vec2<f32>>) -> vec4<f32> {
    let atlasWidth = i32(textureDimensions(atlas_image_1, 0).x);
    let atlasWidthF = f32(atlasWidth);
    let stripWidth = atlasWidth / 16i;
    var x: f32;
    var left: i32;
    var right: i32;
    var leftStrip: i32;
    var rightStrip: i32;
    var a_2: f32;
    var b_1: f32;
    var blendShowerLayersUv: vec2<f32>;
    var blendShowerLayersAmount: f32;
    var leftUV: vec2<f32>;
    var rightUV: vec2<f32>;
    var blendShowerLayersUv2: vec2<f32>;
    var blendShowerLayersAmount2: f32;
    var blendShowerLayersUv3: vec2<f32>;
    var blendShowerLayersAmount3: f32;
    x = (*uv_1).x * atlasWidthF - 0.5f;
    left = i32(floor(x));
    right = left + 1i;
    let leftValue = left + atlasWidth;
    // Wrap azimuth, including between the final and first strip. Interpolate
    // each neighbour at its own time before filtering across a strip boundary.
    leftStrip = (leftValue - i32(floor(f32(leftValue) / atlasWidthF)) * atlasWidth) / stripWidth;
    let rightValue = right + atlasWidth;
    rightStrip = (rightValue - i32(floor(f32(rightValue) / atlasWidthF)) * atlasWidth) / stripWidth;
    a_2 = unnamed.uShowerBlend[leftStrip].value.x;
    b_1 = unnamed.uShowerBlend[rightStrip].value.x;
    if (a_2 == b_1) {
        blendShowerLayersUv = *uv_1;
        blendShowerLayersAmount = a_2;
        let blendShowerLayersSample = blendShowerLayers(atlas_image_1, atlas_sampler_1, &blendShowerLayersUv, &blendShowerLayersAmount);
        return blendShowerLayersSample;
    }
    leftUV = vec2<f32>((f32(left) + 0.5f) / atlasWidthF, (*uv_1).y);
    rightUV = vec2<f32>((f32(right) + 0.5f) / atlasWidthF, (*uv_1).y);
    blendShowerLayersUv2 = leftUV;
    blendShowerLayersAmount2 = a_2;
    let blendShowerLayersSample2 = blendShowerLayers(atlas_image_1, atlas_sampler_1, &blendShowerLayersUv2, &blendShowerLayersAmount2);
    blendShowerLayersUv3 = rightUV;
    blendShowerLayersAmount3 = b_1;
    let blendShowerLayersSample3 = blendShowerLayers(atlas_image_1, atlas_sampler_1, &blendShowerLayersUv3, &blendShowerLayersAmount3);
    return mix(blendShowerLayersSample2, blendShowerLayersSample3, vec4(fract(x)));
}

fn showerUV(d_4: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var atlasAzimuth: f32;
    var h_4: f32;
    if (dot((*d_4).xz, (*d_4).xz) > 0.0000001f) {
        atlasAzimuth = atan2((*d_4).x, (*d_4).z);
    } else {
        atlasAzimuth = 0f;
    }
    az = atlasAzimuth;
    h_4 = (asin(clamp((*d_4).y, -1f, 1f)) - -0.23f) / 1.8007963f;
    return vec2<f32>(az / 6.2831855f + 0.5f, sqrt(max(0f, h_4)));
}

fn offshoreView(d_5: ptr<function, vec3<f32>>, range_3: ptr<function, f32>, fairCover: ptr<function, f32>, col_1: ptr<function, vec3<f32>>, water: ptr<function, f32>) {
    var visible: f32;
    var uv_2: vec2<f32>;
    var showerUVD: vec3<f32>;
    var cloud_1: vec4<f32>;
    var sampleShowerAtlasUv: vec2<f32>;
    var path: vec4<f32>;
    var sampleShowerAtlasUv2: vec2<f32>;
    var distances: vec3<f32>;
    var first: f32;
    var centre: f32;
    var last: f32;
    var fraction: f32;
    var columnPathFraction: f32;
    var fairRange: f32;
    var lightningSourceP: vec3<f32>;
    var lightningSourceOptical: f32;
    var conditionBeforeVisibleShower: bool;
    var conditionRainColumnOutOfView: bool;
    visible = (1f - unnamed.uWeatherMix.z) * (1f - 0.66f * unnamed.uNight) * (1f - unnamed.uSquall.x);
    let uShowerReadyValue = unnamed.uShowerReady;
    let visibleValue = visible;
    let sample_rainColumnInvisible = ((uShowerReadyValue < 0.5f) || (visibleValue < 0.002f));
    conditionBeforeVisibleShower = sample_rainColumnInvisible;
    if !(sample_rainColumnInvisible) {
        conditionBeforeVisibleShower = ((*range_3) < unnamed.uNearestShower);
    }
    let phaseTestBeforeVisibleShower = conditionBeforeVisibleShower;
    conditionRainColumnOutOfView = phaseTestBeforeVisibleShower;
    if !(phaseTestBeforeVisibleShower) {
        conditionRainColumnOutOfView = ((*d_5).y < -0.22797753f);
    }
    if conditionRainColumnOutOfView {
        return;
    }
    showerUVD = *d_5;
    let showerUVSample = showerUV(&showerUVD);
    uv_2 = showerUVSample;
    sampleShowerAtlasUv = uv_2;
    let sampleShowerAtlasSample = sampleShowerAtlas(uShowerLight_image, uShowerLight_sampler, &sampleShowerAtlasUv);
    cloud_1 = sampleShowerAtlasSample;
    if (cloud_1.w < 0.001f) {
        return;
    }
    sampleShowerAtlasUv2 = uv_2;
    let sampleShowerAtlasSample2 = sampleShowerAtlas(uShowerDepth_image, uShowerDepth_sampler, &sampleShowerAtlasUv2);
    path = sampleShowerAtlasSample2;
    // The distance channels are premultiplied too, keeping sky gaps from
    // pulling the depth towards the eye at the sides of a fall.
    distances = path.yzw * (16000f / cloud_1.w);
    first = distances.x;
    centre = max(first + 1f, distances.y);
    last = max(centre + 1f, distances.z);
    if ((*range_3) < centre) {
        columnPathFraction = 0.5f * smoothstep(first, centre, *range_3);
    } else {
        columnPathFraction = 0.5f + 0.5f * smoothstep(centre, last, *range_3);
    }
    fraction = columnPathFraction;
    fairRange = unnamed.uCloudBase / max(0.015f, (*d_5).y);
    visible = visible * (fraction * (1f - *fairCover * smoothstep(0.84f * fairRange, 1.24f * fairRange, centre)));
    if (unnamed.uStrike.w > 0.001f) {
        let cloud13uValue = cloud_1.w;
        let uSkyEyeValue = unnamed.uSkyEye;
        let d5Value = *d_5;
        let centreValue = centre;
        let range3Value = *range_3;
        let cloud13uValue2 = cloud_1.w;
        lightningSourceP = uSkyEyeValue + d5Value * min(centreValue, range3Value);
        lightningSourceOptical = 0.32f * cloud13uValue2;
        let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
        let cloudComponents = cloud_1.xyz + lightningSourceSample * cloud13uValue;
        cloud_1.x = cloudComponents.x;
        cloud_1.y = cloudComponents.y;
        cloud_1.z = cloudComponents.z;
    }
    (*col_1) = *col_1 + (cloud_1.xyz - *col_1 * cloud_1.w) * visible;
    clearSun = clearSun * (1f - visible * cloud_1.w);
    skyT = skyT * (1f - visible * cloud_1.w);
    (*water) = max(*water, visible * path.x);
    return;
}

fn rollClouds(d_6: ptr<function, vec3<f32>>, overcast: ptr<function, f32>) -> vec4<f32> {
    var y_4: f32;
    var front_1: f32;
    var facing_2: f32;
    var dawnLight: f32;
    var high_1: f32;
    var sunUp: f32;
    var sunTint: vec3<f32>;
    var fill: vec3<f32>;
    var sunward: vec3<f32>;
    var trans_1: f32;
    var thin: f32;
    var scatter_1: vec3<f32>;
    var forward_1: f32;
    var cloudForwardView: vec3<f32>;
    var cloudForwardSource: vec3<f32>;
    var i_8: i32;
    var h_5: f32;
    var travel_1: f32;
    var P_1: vec2<f32>;
    var p_12: vec3<f32>;
    var mass_3: f32;
    var rainCloudMassP: vec3<f32>;
    var threshold_1: f32;
    var lane_1: vec3<f32>;
    var windStreetCell: vec3<f32>;
    var optical_2: f32;
    var density_1: f32;
    var blocker_2: f32;
    var rainCloudMassP2: vec3<f32>;
    var lit_2: f32;
    var powder_1: f32;
    var rim_2: f32;
    var diffuse_1: vec3<f32>;
    var direct_1: f32;
    var bounce_1: f32;
    var cloudBounceThrough: f32;
    var radiance_1: vec3<f32>;
    var cover: f32;
    var cloud_2: vec3<f32>;
    var veilLight: f32;
    var veil_1: vec3<f32>;
    var deck_1: vec3<f32>;
    var horizon: vec3<f32>;
    var lift_1: f32;
    var opacity_4: f32;
    y_4 = max((*d_6).y, 0f);
    front_1 = 1560f / (0.52f + y_4);
    facing_2 = clamp(0.5f + 0.5f * dot(*d_6, normalize(unnamed.uSunDir + vec3<f32>(0f, 0.04f, 0f))), 0f, 1f);
    dawnLight = smoothstep(-0.08f, -0.018f, unnamed.uSunDir.y);
    high_1 = smoothstep(0.37f, 0.7f, unnamed.uSunDir.y);
    sunUp = smoothstep(-0.02f, 0.12f, unnamed.uSunDir.y);
    sunTint = mix(mix(vec3<f32>(1.04f, 0.58f, 0.45f), vec3<f32>(1.37f, 0.79f, 0.38f), vec3(sunUp)), vec3<f32>(0.85f, 0.9f, 0.94f),
        vec3(high_1));
    // Open cells receive skylight from the sides as well as from above.
    fill = mix(unnamed.uZenith * vec3<f32>(0.89f, 1.06f, 1.12f) + unnamed.uAmbTop * 0.56f, unnamed.uAmbTop * vec3<f32>(0.12f, 0.27f,
        0.25f), vec3(*overcast));
    let xzValue = unnamed.uSunDir.xz;
    sunward = normalize(vec3<f32>(xzValue.x, xzValue.y, max(0.28f, unnamed.uSunDir.y)));
    trans_1 = 1f;
    thin = sunUp * (1f - *overcast);
    scatter_1 = vec3<f32>(0f, 0f, 0f);
    cloudForwardView = *d_6;
    cloudForwardSource = unnamed.uSunDir;
    let cloudForwardSample = cloudForward(&cloudForwardView, &cloudForwardSource);
    forward_1 = cloudForwardSample;
    i_8 = 0i;
    loop {
        if (i_8 < 6i) {
            h_5 = (f32(i_8) + 0.42f) / 6f;
            travel_1 = front_1 + h_5 * 530f;
            P_1 = ((*d_6).xz * travel_1 + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * (0.43f + 0.11f * h_5);
            let p1Value = P_1;
            p_12 = vec3<f32>(p1Value.x, p1Value.y, (*d_6).y * travel_1 / 545f + h_5 * 0.1f + 0.37f);
            p_12 = p_12 + (textureSample(uCloudNoise_image, uCloudNoise_sampler, p_12 * 0.5f + vec3(0.18f)).wzy - vec3(0.5f)) * 0.32f;
            rainCloudMassP = p_12;
            let rainCloudMassSample = rainCloudMass(&rainCloudMassP);
            mass_3 = rainCloudMassSample;
            threshold_1 = mix(mix(0.461f, 0.493f, sunUp), 0.424f, *overcast) + 0.064f * (h_5 - 0.51f) * (h_5 - 0.51f) * 3.5f;
            if (unnamed.uCloudWeather.x > 0.002f) {
                let p1Value2 = P_1 / vec2(16f);
                lane_1 = vec3<f32>(p1Value2.x, p1Value2.y, (*d_6).y * 0.013f + h_5 * 0.022f);
                windStreetCell = lane_1;
                let windStreetSample = windStreet(&windStreetCell);
                threshold_1 = threshold_1 + (0.5f - windStreetSample) * 0.22f * unnamed.uCloudWeather.x;
            }
            optical_2 = max(mass_3 - threshold_1, 0f);
            density_1 = 1f - exp(-optical_2 * mix(18f, 23f, *overcast));
            rainCloudMassP2 = p_12 + sunward * 0.075f;
            let rainCloudMassSample2 = rainCloudMass(&rainCloudMassP2);
            blocker_2 = rainCloudMassSample2;
            lit_2 = exp(-max(blocker_2 - 0.38f, 0f) * 14.5f - optical_2 * 7.5f);
            powder_1 = 1f - exp(-optical_2 * 22f);
            rim_2 = smoothstep(-0.018f, 0.082f, mass_3 - blocker_2);
            diffuse_1 = fill * mix(0.52f, 1.22f, h_5) * (0.74f + 0.42f * rim_2);
            direct_1 = lit_2 * (0.035f + 0.68f * rim_2 + 0.42f * forward_1 + thin * (0.2f + 0.36f * rim_2)) * (0.42f + 0.58f * powder_1);
            cloudBounceThrough = lit_2;
            let cloudBounceSample = cloudBounce(&cloudBounceThrough);
            bounce_1 = cloudBounceSample * (0.28f + 0.13f * h_5);
            radiance_1 = diffuse_1 + sunTint * (direct_1 + bounce_1) * dawnLight;
            scatter_1 = scatter_1 + radiance_1 * (trans_1 * density_1);
            trans_1 = trans_1 * (1f - density_1);
            if (trans_1 < 0.024f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_8 = i_8 + 1i;
        }
    }
    cover = 1f - trans_1;
    cloud_2 = scatter_1 / vec3(max(cover, 0.0001f));
    // Diffuse light from the higher thin veil shows between the lower rolls.
    veilLight = (0.32f + 0.68f * facing_2 * facing_2) * (1f - 0.43f * high_1);
    veil_1 = unnamed.uHorizon * 0.35f + sunTint * (0.24f + 1.22f * veilLight) * dawnLight;
    deck_1 = mix(veil_1, cloud_2, vec3(cover));
    horizon = unnamed.uFogCol * 0.79f + sunTint * *overcast * (0.038f + 0.15f * trans_1) * facing_2 * dawnLight;
    deck_1 = mix(deck_1, horizon, vec3(exp(-y_4 * 14f) * 0.66f));
    lift_1 = smoothstep(-0.012f, 0.085f, y_4);
    deck_1 = mix(deck_1, unnamed.uAmbTop * 0.48f + unnamed.uHorizon * 0.2f, vec3(0.26f * *overcast * high_1));
    opacity_4 = mix(cover * (1f - 0.39f * sunUp), 0.73f + 0.27f * cover, *overcast);
    let cloud2Value = mix(cloud_2, deck_1, vec3(*overcast));
    return vec4<f32>(cloud2Value.x, cloud2Value.y, cloud2Value.z, opacity_4 * lift_1);
}

fn cloudShape(p_13: ptr<function, vec3<f32>>) -> f32 {
    return ((((textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p_13)).x*0.55f)+(textureSample(uCloudNoise_image,
        uCloudNoise_sampler, (((*p_13)*2f)+vec3(0.23f))).x*0.26f))+(textureSample(uCloudNoise_image, uCloudNoise_sampler,
        (((*p_13)*4f)+vec3(0.57f))).x*0.13f))+(textureSample(uCloudNoise_image, uCloudNoise_sampler, (((*p_13)*8f)+vec3(0.81f))).x*0.06f));
}

fn wmap(P_2: ptr<function, vec2<f32>>) -> vec2<f32> {
    var natural: vec2<f32>;
    var reach: f32;
    natural = textureSample(uWMap_image, uWMap_sampler, (*P_2 + unnamed.uCamMap) / vec2(unnamed.uMapSize) + vec2(0.5f)).xy;
    reach = 1f - smoothstep(2500f, 19000f, length(*P_2 + unnamed.uWeatherEye.xz));
    return ((natural*(vec2(1f)-(unnamed.uWeatherMix.xz*reach)))+(unnamed.uWeatherMix.yw*reach));
}

fn fairCumulus(d_7: ptr<function, vec3<f32>>) -> vec4<f32> {
    var eye: vec2<f32>;
    var ray: vec3<f32>;
    var base_2: f32;
    var t_2: f32;
    var end: f32;
    var signRay: vec2<f32>;
    var stepT: vec2<f32>;
    var tile: vec2<f32>;
    var edgeT: vec2<f32>;
    var transmission_2: f32;
    var scatter_2: vec3<f32>;
    var forward_2: f32;
    var cloudForwardView: vec3<f32>;
    var cloudForwardSource: vec3<f32>;
    var i_9: i32;
    var id: vec2<f32>;
    var age: f32;
    var hash12P: vec2<f32>;
    var vigor: f32;
    var hash12P2: vec2<f32>;
    var axis_1: vec2<f32>;
    var centre_1: vec2<f32>;
    var hash12P3: vec2<f32>;
    var weather: vec2<f32>;
    var wmapP: vec2<f32>;
    var area: vec4<f32>;
    var moisture: f32;
    var supply: f32;
    var grown: f32;
    var bound: vec3<f32>;
    var miss: vec3<f32>;
    var tower_1: f32;
    var radius: f32;
    var altitude: f32;
    var side_1: vec2<f32>;
    var localCentre: vec2<f32>;
    var localRay: vec3<f32>;
    var localSun: vec3<f32>;
    var centre3_: vec3<f32>;
    var section: vec3<f32>;
    var phase: vec3<f32>;
    var eddy_1: vec4<f32>;
    var drift_1: vec3<f32>;
    var mass_4: f32;
    var normal: vec3<f32>;
    var surface_1: vec3<f32>;
    var j_1: i32;
    var k: f32;
    var seed: f32;
    var hash12P4: vec2<f32>;
    var span: f32;
    var head: f32;
    var rise: f32;
    var c: vec3<f32>;
    var rad: vec3<f32>;
    var v_1: vec3<f32>;
    var o: vec3<f32>;
    var along: f32;
    var closest: vec3<f32>;
    var body_1: f32;
    var q_3: vec3<f32>;
    var n: vec3<f32>;
    var m: f32;
    var uv_3: vec3<f32>;
    var curl: vec4<f32>;
    var tuft_1: vec4<f32>;
    var fray_2: vec4<f32>;
    var ragged: f32;
    var fibres: f32;
    var density_2: f32;
    var baseLight: f32;
    var thin_1: f32;
    var alpha: f32;
    var relief_1: f32;
    var shadowSample: f32;
    var light_2: f32;
    var upper_1: f32;
    var shade_3: vec3<f32>;
    var opt: f32;
    var through_2: f32;
    var powder_2: f32;
    var rim_3: f32;
    var direct_2: f32;
    var face: vec3<f32>;
    var cloudBounceThrough: f32;
    var distanceHaze: f32;
    var conditionIntersectsCloudCell: bool;
    eye = (unnamed.uCloudOrigin - unnamed.uCloudOff * 1024f) / vec2(2048f);
    ray = normalize(*d_7 + vec3<f32>(0f, 0.028f, 0f));
    base_2 = unnamed.uCloudBase / 2048f - 0.095f;
    t_2 = max(0f, (base_2 - 0.19f) / ray.y);
    end = min(11.5f, (base_2 + 0.7f) / ray.y);
    signRay = sign(ray.xz);
    stepT = vec2(1f) / max(abs(ray.xz), vec2<f32>(0.00001f, 0.00001f));
    tile = floor(eye + ray.xz * t_2);
    edgeT = mix(vec2<f32>(100000f, 100000f), (tile + step(vec2<f32>(0f, 0f), ray.xz) - eye) * signRay * stepT, step(vec2<f32>(0.00001f,
        0.00001f), abs(ray.xz)));
    transmission_2 = 1f;
    scatter_2 = vec3<f32>(0f, 0f, 0f);
    cloudForwardView = ray;
    cloudForwardSource = unnamed.uSunDir;
    let cloudForwardSample = cloudForward(&cloudForwardView, &cloudForwardSource);
    forward_2 = cloudForwardSample;
    i_9 = 0i;
    loop {
        if (i_9 < 12i) {
            let t2Value = t_2;
            let endValue = end;
            let transmission2Value = transmission_2;
            if ((t2Value >= endValue) || (transmission2Value < 0.028f)) {
                break;
            }
            let tileValue = tile;
            let sampleTilePeriod = vec2(16f);
            id = tileValue - floor(tileValue / sampleTilePeriod) * sampleTilePeriod;
            hash12P = id + vec2(3.19f);
            let hash12Sample = hash12(&hash12P);
            age = hash12Sample;
            hash12P2 = id + vec2(18.43f);
            let hash12Sample2 = hash12(&hash12P2);
            vigor = hash12Sample2;
            axis_1 = vec2<f32>(cos(age * 6.2832f), sin(age * 6.2832f));
            let tileValue2 = tile;
            let vigorValue = vigor;
            hash12P3 = id + vec2(83.6f);
            let hash12Sample3 = hash12(&hash12P3);
            centre_1 = tileValue2 + vec2(0.5f) + (vec2<f32>(vigorValue, hash12Sample3) - vec2(0.5f)) * 0.14f - eye;
            wmapP = centre_1 * 2048f;
            let wmapSample = wmap(&wmapP);
            weather = wmapSample;
            let idValue = (id + vec2(0.5f)) / vec2(16f) + vec2<f32>(0.17f, 0.32f);
            // Neighbouring updrafts share the same 5-10 km moisture area. Only
            // a few reach the inversion; the rest leave narrow, translucent shreds.
            area = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(idValue.x, idValue.y, 0.3f));
            moisture = 0.68f * area.y + 0.32f * area.w;
            supply = 0.55f * smoothstep(0.12f, 0.79f, weather.x) + 1.17f * (moisture - 0.47f) + 0.52f * age + 0.17f * vigor;
            grown = smoothstep(0.405f, 0.855f, supply) * (1f - smoothstep(0.12f, 0.63f, weather.y));
            bound = vec3<f32>(centre_1.x, base_2 + 0.15f, centre_1.y);
            miss = bound - ray * dot(bound, ray);
            let grownValue = (grown > 0.035f);
            conditionIntersectsCloudCell = grownValue;
            if grownValue {
                conditionIntersectsCloudCell = (dot(miss, miss) < 0.48f);
            }
            if conditionIntersectsCloudCell {
                tower_1 = smoothstep(0.6f, 0.96f, 0.71f * grown + 0.36f * vigor);
                radius = (0.39f + 0.5f * grown) * (0.75f + 0.25f * age);
                altitude = base_2 + 0.015f + 0.16f * age + 0.16f * (moisture - 0.5f) + 0.22f * (1f - tower_1) * (vigor - 0.5f);
                side_1 = vec2<f32>(-axis_1.y, axis_1.x);
                localCentre = vec2<f32>(dot(centre_1, axis_1), dot(centre_1, side_1));
                localRay = vec3<f32>(dot(ray.xz, axis_1), ray.y, dot(ray.xz, side_1));
                localSun = vec3<f32>(dot(unnamed.uSunDir.xz, axis_1), unnamed.uSunDir.y, dot(unnamed.uSunDir.xz, side_1));
                centre3_ = vec3<f32>(localCentre.x, altitude + 0.05f, localCentre.y);
                section = localRay * dot(localRay, centre3_) - centre3_;
                // Sample the wider eddy on a continuous section through the cloud.
                // Its silken outer vapour then has no grazing-angle surface seam.
                phase = vec3<f32>(id.x * 0.37f, age, id.y * 0.41f);
                eddy_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, section * 1.68f + phase + vec3(0.27f));
                drift_1 = (eddy_1.ywz - vec3(0.5f)) * vec3<f32>(0.109f, 0.148f, 0.085f);
                mass_4 = -4f;
                normal = vec3<f32>(0f, 0f, 0f);
                surface_1 = vec3<f32>(0f, 0f, 0f);
                j_1 = 0i;
                loop {
                    if (j_1 < 4i) {
                        k = f32(j_1);
                        hash12P4 = id + vec2<f32>(11.7f * k, 19.4f);
                        let hash12Sample4 = hash12(&hash12P4);
                        seed = hash12Sample4;
                        span = (k - 1.5f) * (0.16f - 0.025f * tower_1) * radius;
                        head = exp(-1.2f * (k - 1.3f - 0.9f * vigor) * (k - 1.3f - 0.9f * vigor));
                        rise = (0.014f + 0.029f * seed + tower_1 * (0.029f + 0.175f * seed * seed) * (0.3f + 0.7f * head)) * radius;
                        c = vec3<f32>(localCentre.x + span, altitude + rise * 0.6f + 0.048f * (seed - 0.5f) * (1f - tower_1),
                            localCentre.y + 0.118f * (seed - 0.5f));
                        rad = vec3<f32>((0.128f + 0.105f * seed + 0.03f * (1f - tower_1)) * radius, rise + 0.014f, (0.129f + 0.08f
                            * (1f - seed)) * radius);
                        v_1 = localRay / rad;
                        o = (drift_1 - c) / rad;
                        along = -dot(o, v_1) / dot(v_1, v_1);
                        closest = o + v_1 * along;
                        body_1 = 1f - dot(closest, closest);
                        q_3 = closest - v_1 * sqrt(max(0f, body_1) / dot(v_1, v_1));
                        n = normalize(q_3 / rad + vec3<f32>(0.00001f, 0.00001f, 0.00001f));
                        m = clamp(0.5f + 1.55f * (body_1 - mass_4), 0f, 1f);
                        mass_4 = mix(mass_4, body_1, m) + 0.32f * m * (1f - m);
                        normal = mix(normal, n, vec3(m));
                        surface_1 = mix(surface_1, q_3 * rad + c - vec3<f32>(localCentre.x, altitude, localCentre.y), vec3(m));
                        continue;
                    } else {
                        break;
                    }
                    continuing {
                        j_1 = j_1 + 1i;
                    }
                }
                if (mass_4 > -0.5f) {
                    uv_3 = mix(section, surface_1, vec3(0.2f)) * 2.45f + phase;
                    curl = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv_3);
                    tuft_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv_3.zxy * 3f + curl.zwy * 0.24f);
                    fray_2 = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv_3.yzx * 8f + tuft_1.ywz * 0.17f);
                    ragged = 0.93f * (curl.y - 0.5f) + 0.76f * (curl.z - 0.5f) + 0.71f * (tuft_1.z - 0.5f) + 0.33f * (fray_2.z
                        - 0.5f);
                    fibres = 0.7f * (tuft_1.y - 0.53f) + 0.34f * (fray_2.y - 0.51f);
                    density_2 = mass_4 + ragged + (1f - tower_1) * (1.28f * fibres - 0.3f);
                    baseLight = smoothstep(-0.077f, 0.073f, surface_1.y + 0.137f * (curl.y - 0.5f) + 0.073f * (tuft_1.z - 0.48f));
                    thin_1 = mix(0.3f + 0.45f * smoothstep(-0.12f, 0.24f, fibres), 1f, tower_1);
                    alpha = (1f - exp(-mix(1.6f, 2.8f, tower_1) * max(0f, density_2 + 0.18f))) * baseLight * thin_1;
                    alpha = alpha * (smoothstep(0.035f, 0.4f, grown) * (1f - 0.87f * smoothstep(4.8f, 10.3f, length(centre_1))));
                    relief_1 = dot(normalize(normal + vec3<f32>(0.00001f, 0.00001f, 0.00001f)), localSun);
                    shadowSample = textureSample(uCloudNoise_image, uCloudNoise_sampler, (uv_3 + localSun * 0.095f).zxy * 3f + curl.zwy
                        * 0.24f).z;
                    light_2 = clamp(0.4f + 0.58f * relief_1 + 0.82f * (tuft_1.z - shadowSample) + 0.15f * (fray_2.z - 0.47f), 0f, 1f);
                    upper_1 = smoothstep(-0.02f, 0.17f, surface_1.y);
                    shade_3 = mix(unnamed.uZenith * 0.38f + unnamed.uAmbTop * 0.2f, unnamed.uZenith * 0.26f + unnamed.uAmbTop * 0.44f,
                        vec3(upper_1));
                    opt = max(0f, density_2 + 0.18f);
                    through_2 = exp(-opt * (2.45f - 2.18f * light_2));
                    powder_2 = 1f - exp(-opt * 4.2f);
                    rim_3 = 1f - smoothstep(0.02f, 0.42f, density_2);
                    direct_2 = through_2 * (0.045f + 0.76f * pow(light_2, 1.35f) + 0.08f * upper_1 + rim_3 * (0.06f + 0.56f
                        * forward_2)) * (0.58f + 0.42f * powder_2);
                    let shade3Value = shade_3;
                    let uSunColValue = unnamed.uSunCol;
                    let direct2Value = direct_2;
                    cloudBounceThrough = through_2;
                    let cloudBounceSample = cloudBounce(&cloudBounceThrough);
                    face = shade3Value + uSunColValue * (direct2Value + 0.24f * cloudBounceSample);
                    distanceHaze = 1f - exp(-length(centre_1) * 0.072f);
                    face = mix(face, unnamed.uHorizon, vec3(distanceHaze));
                    scatter_2 = scatter_2 + face * (transmission_2 * alpha);
                    transmission_2 = transmission_2 * (1f - alpha);
                }
            }
            if (edgeT.x < edgeT.y) {
                t_2 = edgeT.x;
                tile.x = tile.x + signRay.x;
                edgeT.x = edgeT.x + stepT.x;
            } else {
                t_2 = edgeT.y;
                tile.y = tile.y + signRay.y;
                edgeT.y = edgeT.y + stepT.y;
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_9 = i_9 + 1i;
        }
    }
    let scatter2Value = scatter_2 / vec3(max(0.0001f, 1f - transmission_2));
    return vec4<f32>(scatter2Value.x, scatter2Value.y, scatter2Value.z, (1f - transmission_2) * smoothstep(0.014f, 0.08f, (*d_7).y));
}

fn cloudLayer(d_8: ptr<function, vec3<f32>>) -> vec4<f32> {
    var convection: f32;
    var cumulus: vec4<f32>;
    var rain_1: f32;
    var wmapP: vec2<f32>;
    var fairCumulusD: vec3<f32>;
    var ray_1: vec2<f32>;
    var lightDir: vec3<f32>;
    var facing_3: f32;
    var moonFacing: f32;
    var light_3: vec3<f32>;
    var scatter_3: vec3<f32>;
    var transmission_3: f32;
    var clearDay: f32;
    var thickness_1: f32;
    var stable: f32;
    var slope_2: f32;
    var baseRange: f32;
    var i_10: i32;
    var h_6: f32;
    var P_3: vec2<f32>;
    var weather_1: vec2<f32>;
    var wmapP2: vec2<f32>;
    var deck_2: f32;
    var wet: f32;
    var cell_2: vec3<f32>;
    var daylight: f32;
    var curls_1: vec4<f32>;
    var fray_3: vec4<f32>;
    var street: f32;
    var swept: vec3<f32>;
    var windStreetCell: vec3<f32>;
    var billowCell: vec3<f32>;
    var envelope: f32;
    var cloudShapeP: vec3<f32>;
    var puff: f32;
    var lobes_1: f32;
    var shape: f32;
    var profile: f32;
    var threshold_2: f32;
    var depth: f32;
    var opacity_5: f32;
    var towardSun: vec3<f32>;
    var sunProbe: f32;
    var cloudShapeP2: vec3<f32>;
    var blocker_3: f32;
    var lighting: f32;
    var underside_1: f32;
    var base_3: vec3<f32>;
    var lit_3: vec3<f32>;
    var rim_4: f32;
    var relief_2: f32;
    var transmissionSun: f32;
    var sunwardLobe: f32;
    var tuft_2: f32;
    var shade_4: vec3<f32>;
    var direct_3: vec3<f32>;
    var altitude_1: f32;
    var lightningSourceP: vec3<f32>;
    var lightningSourceOptical: f32;
    var alpha_1: f32;
    var haze_1: vec3<f32>;
    var cloud_3: vec3<f32>;
    var lowDeck: f32;
    var result: vec4<f32>;
    // Solar heating builds the scattered towers. Rain and the nocturnal
    // stratified layer keep their own cloud field.
    convection = smoothstep(0.028f, 0.3f, unnamed.uSunDir.y) * (1f - smoothstep(0.14f, 0.55f, unnamed.uSkyFog)) * (1f
        - unnamed.uSquall.x) * (1f - unnamed.uStratus);
    cumulus = vec4<f32>(0f, 0f, 0f, 0f);
    if (convection > 0.001f) {
        wmapP = (*d_8).xz * (unnamed.uCloudBase / max((*d_8).y, 0.13f));
        let wmapSample = wmap(&wmapP);
        rain_1 = wmapSample.y;
        convection = convection * (1f - smoothstep(0.18f, 0.68f, rain_1));
        if (convection > 0.001f) {
            fairCumulusD = *d_8;
            let fairCumulusSample = fairCumulus(&fairCumulusD);
            cumulus = fairCumulusSample;
        }
        if (convection > 0.999f) {
            return cumulus;
        }
    }
    ray_1 = (*d_8).xz / vec2(max((*d_8).y + 0.025f, 0.035f));
    lightDir = mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight));
    facing_3 = pow(max(dot(*d_8, unnamed.uSunDir), 0f), 7f);
    moonFacing = clamp(0.5f + 0.5f * dot(*d_8, unnamed.uMoonDir), 0f, 1f);
    light_3 = unnamed.uSunCol + unnamed.uMoonCol * (0.14f + 0.78f * moonFacing * moonFacing * moonFacing);
    scatter_3 = vec3<f32>(0f, 0f, 0f);
    transmission_3 = 1f;
    clearDay = smoothstep(-0.15f, 0.1f, unnamed.uSunDir.y) * (1f - unnamed.uSquall.x) * (1f - unnamed.uStratus);
    thickness_1 = mix(mix(105f, 440f, smoothstep(0.07f, 0.42f, (*d_8).y)), mix(205f, 585f, smoothstep(0.09f, 0.5f, (*d_8).y)),
        clearDay);
    stable = (1f - smoothstep(0.035f, 0.26f, length(unnamed.uCloudWind))) * clearDay;
    thickness_1 = thickness_1 * (1f - 0.39f * stable);
    slope_2 = sqrt((*d_8).y * (*d_8).y + 2f * unnamed.uCloudBase / 145000f);
    baseRange = 2f * unnamed.uCloudBase / (slope_2 + (*d_8).y);
    i_10 = 0i;
    loop {
        if (i_10 < 10i) {
            h_6 = (f32(i_10) + 0.5f) * 0.1f;
            P_3 = mix(ray_1 * (unnamed.uCloudBase + h_6 * thickness_1), (*d_8).xz * (baseRange + h_6 * thickness_1 / slope_2),
                vec2(clearDay));
            wmapP2 = P_3;
            let wmapSample2 = wmap(&wmapP2);
            weather_1 = wmapSample2;
            deck_2 = smoothstep(0.54f, 0.93f, weather_1.x);
            wet = smoothstep(0.18f, 0.92f, weather_1.y);
            let p3Value = (P_3 + unnamed.uCloudOrigin) / vec2(1024f) - unnamed.uCloudOff;
            cell_2 = vec3<f32>(p3Value.x, p3Value.y, h_6 * 0.94f + 3f) / vec3(32f);
            daylight = clearDay * (1f - wet);
            curls_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell_2.yzx * 25f + vec3(0.45f));
            fray_3 = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell_2.zxy * 94f + curls_1.wzy * 0.12f);
            street = 0f;
            if (unnamed.uCloudWeather.x > 0.002f) {
                let cell2Value = cell_2;
                let curls1Value = (curls_1.wy - vec2(0.5f)) * 0.002f;
                swept = cell2Value + vec3<f32>(curls1Value.x, curls1Value.y, 0f);
                windStreetCell = swept;
                let windStreetSample = windStreet(&windStreetCell);
                street = (0.5f - windStreetSample) * unnamed.uCloudWeather.x * (1f - 0.75f * wet);
            }
            // Curl the edge of each cumulus into lobes; the moist updraft fills the
            // core while smaller eddies entrain clear air around its rim.
            billowCell = cell_2 + (curls_1.ywz - vec3(0.5f)) * (0.018f * daylight);
            cloudShapeP = billowCell;
            let cloudShapeSample = cloudShape(&cloudShapeP);
            envelope = cloudShapeSample;
            if (stable > 0.002f) {
                // Gentle onshore flow leaves small, separated puffs below the inversion.
                puff = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell_2 * 2f + vec3<f32>(0.43f, 0.16f, 0.39f)).x;
                envelope = mix(envelope, 0.4f * envelope + 0.6f * puff, stable);
            }
            lobes_1 = 0.35f * (curls_1.z - 0.5f) + 0.17f * (fray_3.z - 0.49f) + 0.035f * (fray_3.x - 0.5f);
            shape = envelope + daylight * lobes_1;
            profile = abs(h_6 - 0.44f) * 1.9f;
            threshold_2 = mix(0.68f, 0.32f, weather_1.x) + 0.12f * profile * profile + 0.93f * street;
            threshold_2 = threshold_2 + (daylight * (1f - deck_2) * (0.047f + 0.085f * smoothstep(0.48f, 0.86f, h_6)) + stable
                * (0.065f + 0.075f * profile));
            depth = (max(shape - threshold_2, 0f) + deck_2 * (0.035f + 0.07f * wet) * (1f - h_6)) * mix(3.3f, 5.2f, wet);
            opacity_5 = 1f - exp(-depth * (1f + 0.5f * daylight) / max((*d_8).y + 0.12f, 0.19f));
            towardSun = lightDir.xzy * mix(0.47f, 0.87f, daylight) / vec3(32f);
            cloudShapeP2 = billowCell + towardSun;
            let cloudShapeSample2 = cloudShape(&cloudShapeP2);
            sunProbe = cloudShapeSample2;
            blocker_3 = max(sunProbe - threshold_2, 0f);
            lighting = exp(-7f * blocker_3 - 1.3f * depth);
            underside_1 = clamp(0.65f + (shape - 0.5f) * 1.75f, 0.29f, 1f);
            base_3 = mix(unnamed.uZenith * 0.56f + unnamed.uAmbTop * 0.08f, unnamed.uAmbTop * 0.69f, vec3(h_6));
            base_3 = base_3 * (mix(1f, mix(0.24f, 0.74f, underside_1), deck_2) * mix(1f, 0.65f, wet));
            lit_3 = base_3 + light_3 * (0.31f + 0.16f * facing_3) * lighting * (1f - 0.71f * wet);
            if (daylight > 0.001f) {
                rim_4 = clamp((shape - threshold_2) * 5f, 0f, 1f);
                relief_2 = clamp(0.45f + 3.9f * (envelope - sunProbe), 0f, 1f);
                transmissionSun = exp(-11f * blocker_3 - 1.65f * depth) * (0.34f + 0.87f * relief_2);
                sunwardLobe = textureSample(uCloudNoise_image, uCloudNoise_sampler, (cell_2 + towardSun * 0.18f).yzx * 25f + vec3(0.45f)).z;
                tuft_2 = clamp(0.82f + 5.2f * (curls_1.z - sunwardLobe) + 2.7f * (fray_3.z - 0.47f), 0.16f, 1.75f);
                shade_4 = mix(unnamed.uZenith * 0.43f + unnamed.uAmbTop * 0.17f, unnamed.uAmbTop * 0.82f, vec3(smoothstep(0.16f, 0.85f,
                    h_6)));
                direct_3 = light_3 * (0.56f + 0.12f * facing_3) * transmissionSun * tuft_2;
                lit_3 = mix(lit_3, shade_4 + direct_3 * (1f - 0.28f * rim_4), vec3(daylight * (1f - deck_2)));
            }
            lit_3 = lit_3 + unnamed.uGlowCol * facing_3 * lighting * 0.37f * (1f - 0.78f * wet);
            if (unnamed.uStrike.w > 0.001f) {
                altitude_1 = unnamed.uCloudBase + h_6 * thickness_1;
                let uSkyEyeValue = unnamed.uSkyEye;
                let p30uValue = P_3.x;
                let altitude1Value = altitude_1;
                let p31uValue = P_3.y;
                let depthValue = depth;
                lightningSourceP = uSkyEyeValue + vec3<f32>(p30uValue, altitude1Value, p31uValue);
                lightningSourceOptical = depthValue * 0.35f;
                let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
                lit_3 = lit_3 + lightningSourceSample;
            }
            scatter_3 = scatter_3 + lit_3 * (transmission_3 * opacity_5);
            transmission_3 = transmission_3 * (1f - opacity_5);
            if (transmission_3 < 0.012f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_10 = i_10 + 1i;
        }
    }
    alpha_1 = 1f - transmission_3;
    haze_1 = mix(unnamed.uZenith, unnamed.uHorizon, vec3(0.78f));
    cloud_3 = mix(scatter_3 / vec3(max(alpha_1, 0.0001f)), haze_1, vec3(1f - exp(-0.052f / max((*d_8).y, 0.01f))));
    lowDeck = 1f - smoothstep(420f, 1170f, unnamed.uCloudBase);
    alpha_1 = alpha_1 * smoothstep(0.015f, mix(0.19f, 0.065f, lowDeck), (*d_8).y);
    if (convection < 0.001f) {
        let cloud3Value = cloud_3;
        return vec4<f32>(cloud3Value.x, cloud3Value.y, cloud3Value.z, alpha_1);
    }
    let cloud3Value2 = cloud_3 * alpha_1;
    let alpha1Value = alpha_1;
    let cumulusValue = cumulus.xyz * cumulus.w;
    result = mix(vec4<f32>(cloud3Value2.x, cloud3Value2.y, cloud3Value2.z, alpha1Value), vec4<f32>(cumulusValue.x, cumulusValue.y,
        cumulusValue.z, cumulus.w), vec4(convection));
    let resultValue = result.xyz / vec3(max(0.0001f, result.w));
    return vec4<f32>(resultValue.x, resultValue.y, resultValue.z, result.w);
}

fn mirrorCumulus(ray_2: ptr<function, vec3<f32>>) -> vec4<f32> {
    var bearing_1: vec2<f32>;
    var flank_2: vec2<f32>;
    var sector_1: f32;
    var transmission_4: f32;
    var scatter_4: vec3<f32>;
    var k_1: i32;
    var id_1: f32;
    var seed_1: f32;
    var hash12P: vec2<f32>;
    var az_1: f32;
    var axis_2: vec2<f32>;
    var radius_1: f32;
    var hash12P2: vec2<f32>;
    var center: vec2<f32>;
    var range_4: f32;
    var across_2: f32;
    var altitude_2: f32;
    var height: f32;
    var p_14: vec2<f32>;
    var uv_4: vec2<f32>;
    var rolls_1: f32;
    var fbm3P: vec2<f32>;
    var fray_4: f32;
    var fbm3P2: vec2<f32>;
    var grain: f32;
    var vnoiseP: vec2<f32>;
    var mass_5: f32;
    var relief_3: f32;
    var j_2: i32;
    var n_1: f32;
    var a_3: f32;
    var hash12P3: vec2<f32>;
    var cx: f32;
    var updraft: f32;
    var hash12P4: vec2<f32>;
    var extent: vec2<f32>;
    var q_4: vec2<f32>;
    var body_2: f32;
    var normal_1: vec3<f32>;
    var merge: f32;
    var outer: f32;
    var alpha_2: f32;
    var toward: vec2<f32>;
    var sunward_1: f32;
    var fbm3P3: vec2<f32>;
    var swell: f32;
    var volume: f32;
    var upper_2: f32;
    var curlLight: f32;
    var fbm3P4: vec2<f32>;
    var rim_5: f32;
    var dark: vec3<f32>;
    var daylight_1: vec3<f32>;
    var face_1: vec3<f32>;
    var conditionOutsideCloudStrip: bool;
    bearing_1 = normalize((*ray_2).xz + vec2(0.000001f));
    flank_2 = vec2<f32>(bearing_1.y, -bearing_1.x);
    sector_1 = floor(atan2(bearing_1.x, bearing_1.y) * 0.7957747f + 0.5f);
    transmission_4 = 1f;
    scatter_4 = vec3<f32>(0f, 0f, 0f);
    k_1 = -1i;
    loop {
        if (k_1 <= 1i) {
            let sector1Value = sector_1 + f32(k_1);
            id_1 = sector1Value - floor(sector1Value / 5f) * 5f;
            hash12P = vec2<f32>(id_1, 19.6f);
            let hash12Sample = hash12(&hash12P);
            seed_1 = hash12Sample;
            az_1 = (id_1 - 0.065f + 0.23f * (seed_1 - 0.5f)) * 1.2566371f;
            axis_2 = vec2<f32>(sin(az_1), cos(az_1));
            hash12P2 = vec2<f32>(id_1, 31.8f);
            let hash12Sample2 = hash12(&hash12P2);
            radius_1 = mix(1330f, 1790f, hash12Sample2);
            center = unnamed.uMirrorSkyCenter + axis_2 * (6700f + 1550f * seed_1) + vec2<f32>(sin(unnamed.uCloudOff.x * 0.7f + id_1),
                cos(unnamed.uCloudOff.y * 0.8f + id_1)) * 180f;
            range_4 = dot(center, bearing_1);
            across_2 = -dot(center, flank_2) / radius_1;
            let range4Value = (range_4 < 2800f);
            conditionOutsideCloudStrip = range4Value;
            if !(range4Value) {
                conditionOutsideCloudStrip = (abs(across_2) > 1.65f);
            }
            if conditionOutsideCloudStrip {
                continue;
            }
            altitude_2 = (*ray_2).y / max(length((*ray_2).xz), 0.08f) * range_4;
            height = (altitude_2 - 220f - 115f * seed_1) / radius_1;
            let heightValue = height;
            let heightValue2 = height;
            if ((heightValue < -0.08f) || (heightValue2 > 1.67f)) {
                continue;
            }
            p_14 = vec2<f32>(across_2, height);
            uv_4 = p_14 * vec2<f32>(2.8f, 3.5f) + vec2<f32>(8f * id_1, 12.6f) - unnamed.uCloudOff * 0.16f;
            fbm3P = uv_4;
            let fbm3Sample = fbm3(&fbm3P);
            rolls_1 = fbm3Sample;
            fbm3P2 = uv_4 * 4.1f + vec2(rolls_1 * 2.7f);
            let fbm3Sample2 = fbm3(&fbm3P2);
            fray_4 = fbm3Sample2;
            vnoiseP = uv_4 * 21f + vec2(fray_4 * 3f);
            let vnoiseSample = vnoise(&vnoiseP);
            grain = vnoiseSample;
            p_14 = p_14 + vec2<f32>(0.23f * (rolls_1 - 0.48f) + 0.092f * (fray_4 - 0.5f), 0.24f * (rolls_1 - 0.48f) + 0.1f * (fray_4
                - 0.5f) + 0.033f * (grain - 0.5f));
            mass_5 = -4f;
            relief_3 = 0f;
            j_2 = 0i;
            loop {
                if (j_2 < 6i) {
                    n_1 = f32(j_2);
                    hash12P3 = vec2<f32>(id_1 + 3.8f, n_1 + 7.6f);
                    let hash12Sample3 = hash12(&hash12P3);
                    a_3 = hash12Sample3;
                    cx = (n_1 - 2.5f) * 0.425f + (a_3 - 0.5f) * 0.16f;
                    let cxValue = cx;
                    let cxValue2 = cx;
                    hash12P4 = vec2<f32>(id_1 + 9.7f, n_1);
                    let hash12Sample4 = hash12(&hash12P4);
                    updraft = exp(-0.82f * cxValue * cxValue2) * (0.47f + 0.66f * hash12Sample4);
                    extent = vec2<f32>(0.39f + 0.16f * a_3, 0.22f + 0.44f * updraft);
                    q_4 = (p_14 - vec2<f32>(cx, 0.12f + 0.46f * updraft)) / extent;
                    body_2 = 1f - dot(q_4, q_4);
                    normal_1 = normalize(vec3<f32>(flank_2.x * q_4.x, q_4.y, flank_2.y * q_4.x) - vec3<f32>(bearing_1.x,
                        0f, bearing_1.y) * sqrt(max(0f, body_2)));
                    merge = clamp(0.5f + (body_2 - mass_5) * 1.35f, 0f, 1f);
                    mass_5 = mix(mass_5, body_2, merge) + 0.37f * merge * (1f - merge);
                    relief_3 = mix(relief_3, dot(normal_1, unnamed.uSunDir), merge);
                    continue;
                } else {
                    break;
                }
                continuing {
                    j_2 = j_2 + 1i;
                }
            }
            outer = mass_5 + 0.37f * (fray_4 - 0.5f) + 0.13f * (grain - 0.5f);
            alpha_2 = smoothstep(-0.2f, 0.14f, outer) * smoothstep(-0.04f, 0.13f, height);
            if (alpha_2 < 0.001f) {
                continue;
            }
            toward = vec2<f32>(dot(flank_2, unnamed.uSunDir.xz), unnamed.uSunDir.y);
            fbm3P3 = uv_4 + toward * 0.53f;
            let fbm3Sample3 = fbm3(&fbm3P3);
            sunward_1 = fbm3Sample3;
            swell = smoothstep(0.2f, 0.76f, rolls_1 + 0.62f * (fray_4 - 0.45f));
            volume = clamp(0.24f + 0.38f * relief_3 + 1.25f * (rolls_1 - sunward_1) + 0.6f * swell, 0f, 1f);
            upper_2 = smoothstep(0.025f, 0.87f, height + 0.49f * (rolls_1 - 0.5f));
            let fray4Value = fray_4;
            fbm3P4 = uv_4 * 4.1f + vec2(rolls_1 * 2.7f) + toward * 0.44f;
            let fbm3Sample4 = fbm3(&fbm3P4);
            curlLight = fray4Value - fbm3Sample4;
            rim_5 = (1f - smoothstep(0f, 0.44f, outer)) * (0.28f + 0.72f * upper_2);
            dark = (unnamed.uAmbTop * 0.34f + unnamed.uZenith * 0.22f + vec3<f32>(0.035f, 0.031f, 0.028f)) * (0.73f + 0.27f * upper_2);
            daylight_1 = unnamed.uSunCol * (0.018f + 0.46f * volume * volume * (0.12f + 0.88f * upper_2) * clamp(1f + 1.65f
                * curlLight, 0.48f, 1.48f) + 0.035f * upper_2 + 0.14f * rim_5);
            face_1 = mix(dark + daylight_1, unnamed.uHorizon, vec3(0.14f + 0.1f * seed_1));
            scatter_4 = scatter_4 + face_1 * (transmission_4 * alpha_2);
            transmission_4 = transmission_4 * (1f - alpha_2);
            continue;
        } else {
            break;
        }
        continuing {
            k_1 = k_1 + 1i;
        }
    }
    let scatter4Value = scatter_4 / vec3(max(1f - transmission_4, 0.001f));
    return vec4<f32>(scatter4Value.x, scatter4Value.y, scatter4Value.z, 1f - transmission_4);
}

fn anvilCirrus(ray_3: ptr<function, vec3<f32>>, dusk: ptr<function, f32>, side_2: ptr<function, f32>) -> vec4<f32> {
    var phase_1: vec2<f32>;
    var drift_2: vec2<f32>;
    var wind: vec2<f32>;
    var p_15: vec2<f32>;
    var driftRoll: f32;
    var fbm3P: vec2<f32>;
    var bulk_2: f32;
    var fbm3P2: vec2<f32>;
    var trail: vec2<f32>;
    var curls_2: f32;
    var fbm3P3: vec2<f32>;
    var hairs: f32;
    var vnoiseP: vec2<f32>;
    var optical_3: f32;
    var density_3: f32;
    var opacity_6: f32;
    var filament: f32;
    var exposure: f32;
    var summer: vec3<f32>;
    var purple: vec3<f32>;
    var rose: vec3<f32>;
    var apricot: vec3<f32>;
    var ember: vec3<f32>;
    phase_1 = unnamed.uCloudOrigin * 0.0001917476f;
    drift_2 = vec2<f32>(sin(phase_1.x) + cos(phase_1.y), cos(phase_1.x) - sin(phase_1.y)) * 0.18f;
    wind = mat2x2<f32>(vec2<f32>(0.84f, 0.54f), vec2<f32>(-0.54f, 0.84f)) * ((*ray_3).xz / vec2((*ray_3).y + 0.17f) + drift_2
        - unnamed.uCloudOff * 0.08f);
    p_15 = wind * 0.83f + vec2<f32>(3.7f, -8.2f);
    fbm3P = p_15 * 0.78f;
    let fbm3Sample = fbm3(&fbm3P);
    driftRoll = fbm3Sample;
    fbm3P2 = p_15 * 1.47f + vec2<f32>(driftRoll, -0.71f * driftRoll);
    let fbm3Sample2 = fbm3(&fbm3P2);
    bulk_2 = fbm3Sample2;
    trail = p_15 * vec2<f32>(2.7f, 5.6f) + vec2<f32>(0.73f * bulk_2, 1.25f * driftRoll);
    fbm3P3 = trail;
    let fbm3Sample3 = fbm3(&fbm3P3);
    curls_2 = fbm3Sample3;
    vnoiseP = trail * vec2<f32>(2.7f, 3.8f) + vec2(1.72f * curls_2);
    let vnoiseSample = vnoise(&vnoiseP);
    hairs = vnoiseSample;
    optical_3 = 0.47f * bulk_2 + 0.35f * curls_2 + 0.18f * hairs;
    density_3 = smoothstep(0.33f, 0.67f, optical_3);
    opacity_6 = density_3 * smoothstep(0.002f, 0.16f, (*ray_3).y);
    filament = smoothstep(0.28f, 0.69f, 0.54f * curls_2 + 0.46f * hairs);
    exposure = clamp(0.15f + 0.31f * *side_2 + 0.75f * filament - 0.45f * density_3, 0f, 1f);
    summer = unnamed.uAmbTop * 0.7f + unnamed.uSunCol * (0.14f + 0.26f * exposure);
    purple = vec3<f32>(0.18f, 0.15f, 0.275f);
    rose = vec3<f32>(0.71f, 0.275f, 0.37f);
    apricot = vec3<f32>(1.38f, 0.71f, 0.34f);
    ember = mix(purple, rose, vec3(smoothstep(0.23f, 0.66f, exposure)));
    ember = mix(ember, apricot, vec3(smoothstep(0.51f, 0.89f, exposure + 0.055f * *side_2)));
    let summerValue = mix(summer, ember, vec3(*dusk));
    return vec4<f32>(summerValue.x, summerValue.y, summerValue.z, opacity_6 * (0.67f + 0.25f * *dusk));
}

fn fbm(p_16: ptr<function, vec2<f32>>) -> f32 {
    var a_4: f32;
    var s_1: f32;
    var i_11: i32;
    var vnoiseP: vec2<f32>;
    a_4 = 0.5f;
    s_1 = 0f;
    i_11 = 0i;
    loop {
        if (i_11 < 5i) {
            let a4Value = a_4;
            vnoiseP = *p_16;
            let vnoiseSample = vnoise(&vnoiseP);
            s_1 = s_1 + a4Value * vnoiseSample;
            (*p_16) = mat2x2<f32>(vec2<f32>(1.6f, 1.2f), vec2<f32>(-1.2f, 1.6f)) * *p_16 + vec2<f32>(3.1f, 1.7f);
            a_4 = a_4 * 0.5f;
            continue;
        } else {
            break;
        }
        continuing {
            i_11 = i_11 + 1i;
        }
    }
    return s_1;
}

fn meteorLight(ray_4: ptr<function, vec3<f32>>) -> vec3<f32> {
    var path_1: vec3<f32>;
    var phase_2: f32;
    var nearest: vec3<f32>;
    var separation: f32;
    var fire: f32;
    var pixel: f32;
    var intrinsic: f32;
    var width: f32;
    var core_2: f32;
    var wake: f32;
    var head_1: vec3<f32>;
    var tail: vec3<f32>;
    var outsideMeteorGlow: bool;
    let uMeteorHeadValue = (unnamed.uMeteorHead.w < 0.001f);
    outsideMeteorGlow = uMeteorHeadValue;
    if !(uMeteorHeadValue) {
        outsideMeteorGlow = (dot(*ray_4, unnamed.uMeteorHead.xyz) < 0.98f);
    }
    if outsideMeteorGlow {
        return vec3<f32>(0f, 0f, 0f);
    }
    path_1 = unnamed.uMeteorHead.xyz - unnamed.uMeteorTail.xyz;
    phase_2 = clamp(dot(*ray_4 - unnamed.uMeteorTail.xyz, path_1) / max(0.000001f, dot(path_1, path_1)), 0f, 1f);
    nearest = mix(unnamed.uMeteorTail.xyz, unnamed.uMeteorHead.xyz, vec3(phase_2));
    separation = length(*ray_4 - normalize(nearest));
    fire = unnamed.uMeteorTail.w;
    pixel = max(unnamed.uPixAngle, 0.00008f);
    intrinsic = mix(0.00042f, 0.00096f, fire);
    width = sqrt(intrinsic * intrinsic + pixel * pixel * 0.35f);
    core_2 = exp(-pow(separation / width, 2f)) * intrinsic / width;
    wake = exp(-pow(separation / (width * 3.2f), 2f));
    head_1 = mix(vec3<f32>(0.52f, 0.77f, 1f), vec3<f32>(0.96f, 0.91f, 0.64f), vec3(fire));
    tail = mix(vec3<f32>(0.2f, 0.37f, 0.61f), vec3<f32>(0.95f, 0.36f, 0.091f), vec3(fire));
    return ((((head_1*(core_2*pow(phase_2, 1.05f)))+(tail*(((0.13f*wake)*phase_2)*phase_2)))*unnamed.uMeteorHead.w)*mix(0.68f, 2.1f,
        fire));
}

fn auroralArc(ray_5: ptr<function, vec3<f32>>) -> vec3<f32> {
    var bearing_2: f32;
    var tangent: f32;
    var light_4: vec3<f32>;
    var i_12: i32;
    var farArc: f32;
    var seed_2: f32;
    var a_5: f32;
    var span_1: f32;
    var lean_1: f32;
    var x_1: f32;
    var bend: f32;
    var fold: f32;
    var range_5: f32;
    var height_1: f32;
    var base_4: f32;
    var h_7: f32;
    var column_1: f32;
    var fibres_1: vec4<f32>;
    var activity: f32;
    var vnoiseP: vec2<f32>;
    var broad: f32;
    var fine: f32;
    var threads_1: f32;
    var hem: f32;
    var rise_1: f32;
    var crest: f32;
    var beam: f32;
    var gathered: f32;
    var green: vec3<f32>;
    var upper_3: vec3<f32>;
    bearing_2 = atan2((*ray_5).x, (*ray_5).z * sign(unnamed.uAurora.x));
    tangent = (*ray_5).y / max(0.04f, length((*ray_5).xz));
    light_4 = vec3<f32>(0f, 0f, 0f);
    i_12 = 0i;
    loop {
        if (i_12 < 2i) {
            farArc = f32(i_12);
            seed_2 = farArc * 8.7f;
            a_5 = bearing_2 + mix(0.22f, -0.56f, farArc) + unnamed.uAurora.w * 0.17f;
            span_1 = 1f - smoothstep(1.08f, 2f, abs(a_5));
            if (span_1 <= 0f) {
                continue;
            }
            lean_1 = 0.13f + 0.28f * sin(a_5 * 1.35f + seed_2);
            x_1 = a_5 + tangent * lean_1 + 0.036f * tangent * tangent * sin(5.1f * a_5 + seed_2) + 0.047f * unnamed.uAurora.y;
            bend = sin(3.6f * x_1 + seed_2 + 0.23f * unnamed.uAurora.z);
            fold = x_1 + 0.23f * bend + 0.062f * sin(9.7f * x_1 + seed_2 + 0.21f * unnamed.uAurora.y);
            range_5 = mix(5.05f, 7.9f, farArc) + 1.72f * sin(2.4f * fold + seed_2) + 0.89f * sin(5.7f * fold + 0.69f + seed_2) + 0.51f
                * sin(11.4f * fold + 0.45f * seed_2);
            height_1 = tangent * range_5 + 0.00785f * range_5 * range_5;
            base_4 = 1f + 0.038f * sin(15f * fold + seed_2) + 0.016f * sin(29f * fold + 0.2f * unnamed.uAurora.z);
            h_7 = height_1 - base_4;
            let h7Value = h_7;
            let h7Value2 = h_7;
            if ((h7Value < -0.23f) || (h7Value2 > 2.25f)) {
                continue;
            }
            column_1 = fold * 13f + seed_2 + 0.11f * unnamed.uAurora.y;
            fibres_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(column_1 * 0.068f, 0.37f + seed_2 * 0.053f,
                0.56f + 0.035f * unnamed.uAurora.z));
            vnoiseP = vec2<f32>(a_5 * 3.2f + seed_2 + 0.18f * unnamed.uAurora.y, 2.6f + 0.22f * unnamed.uAurora.z);
            let vnoiseSample = vnoise(&vnoiseP);
            activity = vnoiseSample;
            broad = (0.29f + 0.83f * smoothstep(0.23f, 0.73f, fibres_1.y)) * (0.14f + 1.05f * smoothstep(0.2f, 0.77f, activity));
            fine = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(column_1 * 0.43f, 0.21f + 0.045f * h_7, 0.33f
                + 0.011f * unnamed.uAurora.y)).x;
            threads_1 = 0.23f + 0.77f * smoothstep(0.18f, 0.82f, 0.69f * fine + 0.31f * fibres_1.z);
            hem = smoothstep(-0.1f, 0.072f, h_7);
            rise_1 = max(h_7, 0f);
            crest = exp2(-rise_1 * (3.3f + 2.8f * fibres_1.y));
            beam = exp2(-rise_1 * (1.5f + 2.3f * (1f - fine))) * (1f - smoothstep(0.4f, 1.77f, rise_1));
            gathered = 0.6f + 0.66f * smoothstep(0.15f, 0.89f, -cos(3.6f * x_1 + seed_2));
            green = mix(vec3<f32>(0.013f, 0.2f, 0.07f), vec3<f32>(0.012f, 0.144f, 0.099f), vec3(farArc)) * crest + vec3<f32>(0.018f,
                0.087f, 0.056f) * threads_1 * beam;
            upper_3 = vec3<f32>(0.119f, 0.025f, 0.088f) * smoothstep(0.22f, 0.88f, rise_1) * beam;
            light_4 = light_4 + (green + upper_3) * hem * broad * (0.37f + 0.8f * threads_1) * gathered * span_1 * mix(1f, 0.52f, farArc);
            continue;
        } else {
            break;
        }
        continuing {
            i_12 = i_12 + 1i;
        }
    }
    return ((light_4*abs(unnamed.uAurora.x))*smoothstep(0.008f, 0.075f, (*ray_5).y));
}

fn galacticLight(p_17: ptr<function, vec3<f32>>) -> vec3<f32> {
    var bulge: f32;
    var arm: f32;
    var bankNoiseP: vec3<f32>;
    var veil_2: f32;
    var bankNoiseP2: vec3<f32>;
    var wisps_1: f32;
    var bankNoiseP3: vec3<f32>;
    var lat: f32;
    var broad_1: f32;
    var spine: f32;
    var fine_1: f32;
    var bankNoiseP4: vec3<f32>;
    var grain_1: f32;
    var lane_2: f32;
    var rift: f32;
    var fork: f32;
    var clumps: f32;
    var haze_2: vec3<f32>;
    var stars: vec3<f32>;
    var dusting: f32;
    // Both hemispheres see the same galactic plane. The central bulge, the
    // branching dust rift and the finer star clouds use seamless spherical coordinates.
    bulge = smoothstep(-0.28f, 0.98f, dot((*p_17).xy, vec2<f32>(0.9465824f, 0.3224621f)));
    bankNoiseP = *p_17 * 3.2f + vec3(0.37f);
    let bankNoiseSample = bankNoise(&bankNoiseP);
    arm = bankNoiseSample;
    bankNoiseP2 = (*p_17).yzx * 11.3f + vec3(arm * 1.34f);
    let bankNoiseSample2 = bankNoise(&bankNoiseP2);
    veil_2 = bankNoiseSample2;
    bankNoiseP3 = (*p_17).zxy * 34.7f + vec3(veil_2 * 1.43f);
    let bankNoiseSample3 = bankNoise(&bankNoiseP3);
    wisps_1 = bankNoiseSample3;
    lat = (*p_17).z + 0.055f * (arm - 0.5f) + 0.019f * (veil_2 - 0.5f);
    broad_1 = exp(-lat * lat / mix(0.009f, 0.033f, bulge));
    if (broad_1 < 0.002f) {
        return vec3<f32>(0f, 0f, 0f);
    }
    spine = exp(-lat * lat / mix(0.002f, 0.0078f, bulge));
    bankNoiseP4 = (*p_17).yzx * 88f + vec3(1.63f * wisps_1);
    let bankNoiseSample4 = bankNoise(&bankNoiseP4);
    fine_1 = bankNoiseSample4;
    grain_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p_17 * 9.6f + vec3(0.19f)).x;
    lane_2 = lat + 0.071f * (veil_2 - 0.52f) + 0.036f * (wisps_1 - 0.47f);
    rift = exp(-lane_2 * lane_2 / 0.00036f) * (0.19f + 0.45f * veil_2);
    fork = lane_2 - 0.037f * bulge - 0.039f * (arm - 0.45f);
    rift = max(rift, exp(-fork * fork / 0.00013f) * (0.13f + 0.4f * wisps_1) * bulge);
    clumps = smoothstep(0.22f, 0.79f, 0.24f * veil_2 + 0.35f * wisps_1 + 0.41f * fine_1);
    haze_2 = vec3<f32>(0.012f, 0.019f, 0.032f) * broad_1 * (0.3f + 0.7f * arm);
    stars = mix(vec3<f32>(0.03f, 0.04f, 0.066f), vec3<f32>(0.074f, 0.067f, 0.059f), vec3(bulge)) * spine * (0.18f + 0.91f * clumps);
    dusting = smoothstep(0.65f, 0.91f, grain_1) * broad_1 * (0.17f + 0.83f * clumps);
    return ((((haze_2+stars)+(vec3<f32>(0.024f, 0.032f, 0.045f)*dusting))*(0.48f+(0.67f*bulge)))*(1f-rift));
}

// Latitude bands retain their own star counts and footprint; this keeps stars stable across the horizon.
fn starField(d_9: ptr<function, vec3<f32>>, pixelAngle: ptr<function, f32>, band_1: ptr<function, f32>, altitude_3: ptr<function, f32>) -> vec3<f32> {
    var latitude: f32;
    var lon: f32;
    var col_2: vec3<f32>;
    var i_13: i32;
    var rows: f32;
    var latitudeRowCount: f32;
    var row: f32;
    var phi: f32;
    var columns: f32;
    var cell_3: vec2<f32>;
    var mag: f32;
    var hash12P: vec2<f32>;
    var threshold_3: f32;
    var rankThreshold: f32;
    var bandRankThreshold: f32;
    var rank: f32;
    var center_1: vec2<f32>;
    var hash12P2: vec2<f32>;
    var hash12P3: vec2<f32>;
    var delta_1: vec2<f32>;
    var radius_2: f32;
    var angularRadius: f32;
    var variance: f32;
    var rr: f32;
    var core_3: f32;
    var glow_1: f32;
    var flux: f32;
    var sourceFlux: f32;
    var warm: f32;
    var hash12P4: vec2<f32>;
    var tint: vec3<f32>;
    var twinkle: f32;
    // Approximately equal-area cells on the sphere give each star a fixed
    // direction. Integrating its angular footprint keeps tiny stars stable at sea.
    latitude = asin(clamp((*d_9).y, -1f, 1f));
    lon = fract(atan2((*d_9).x, (*d_9).z) / 6.2831855f + 0.5f);
    col_2 = vec3<f32>(0f, 0f, 0f);
    i_13 = 0i;
    loop {
        if (i_13 < 3i) {
            if (i_13 == 0i) {
                latitudeRowCount = 29f;
            } else {
                latitudeRowCount = select(133f, 66f, (i_13 == 1i));
            }
            rows = latitudeRowCount;
            row = clamp(floor((latitude / 3.1415927f + 0.5f) * rows), 0f, rows - 1f);
            phi = ((row + 0.5f) / rows - 0.5f) * 3.1415927f;
            columns = max(1f, floor(2f * rows * cos(phi) + 0.5f));
            cell_3 = vec2<f32>(floor(lon * columns), row + f32(i_13) * 179f);
            hash12P = cell_3 + vec2<f32>(11f, 31f);
            let hash12Sample = hash12(&hash12P);
            mag = hash12Sample;
            if (i_13 == 0i) {
                rankThreshold = 0.862f;
            } else {
                if (i_13 == 1i) {
                    bandRankThreshold = 0.886f - 0.024f * *band_1;
                } else {
                    bandRankThreshold = 0.931f - 0.088f * *band_1;
                }
                rankThreshold = bandRankThreshold;
            }
            threshold_3 = rankThreshold;
            if (mag <= threshold_3) {
                continue;
            }
            rank = (mag - threshold_3) / (1f - threshold_3);
            hash12P2 = cell_3 + vec2(4.31f);
            let hash12Sample2 = hash12(&hash12P2);
            hash12P3 = cell_3 + vec2(74.67f);
            let hash12Sample3 = hash12(&hash12P3);
            center_1 = vec2(0.15f) + vec2<f32>(hash12Sample2, hash12Sample3) * 0.7f;
            delta_1 = vec2<f32>(fract(lon * columns) - center_1.x, (latitude / 3.1415927f + 0.5f) * rows - row - center_1.y);
            delta_1 = delta_1 * vec2<f32>(6.2831855f * cos(phi) / columns, 3.1415927f / rows);
            if (i_13 == 0i) {
                angularRadius = 0.00085f;
            } else {
                angularRadius = select(0.00036f, 0.00053f, (i_13 == 1i));
            }
            radius_2 = angularRadius * (0.65f + 0.55f * rank);
            variance = radius_2 * radius_2 + 0.27f * *pixelAngle * *pixelAngle;
            rr = dot(delta_1, delta_1);
            core_3 = exp(-0.5f * rr / variance);
            glow_1 = exp(-0.074f * rr / variance);
            if (i_13 == 0i) {
                sourceFlux = 5.6f;
            } else {
                sourceFlux = select(1.05f, 2.15f, (i_13 == 1i));
            }
            flux = sourceFlux * (0.12f + 0.88f * rank * rank) * radius_2 * radius_2 / variance;
            hash12P4 = cell_3 + vec2(38f);
            let hash12Sample4 = hash12(&hash12P4);
            warm = hash12Sample4;
            tint = mix(vec3<f32>(0.78f, 0.87f, 1f), vec3<f32>(1f, 0.85f, 0.71f), vec3(smoothstep(0.42f, 0.9f, warm)));
            tint = mix(tint, vec3<f32>(1f, 0.68f, 0.47f), vec3(smoothstep(0.94f, 0.99f, warm)));
            twinkle = 1f + (0.036f + 0.12f * (1f - *altitude_3)) * sin(unnamed.uTime * (1.2f + warm * 2.1f) + mag * 109f);
            col_2 = col_2 + tint * twinkle * flux * (core_3 + 0.023f * rank * glow_1);
            continue;
        } else {
            break;
        }
        continuing {
            i_13 = i_13 + 1i;
        }
    }
    return col_2;
}

fn celestialRay(d_10: ptr<function, vec3<f32>>) -> vec3<f32> {
    var eq: vec3<f32>;
    // Express the local line of sight in the equatorial frame. Its positive Z
    // axis is due north on the horizon at the equator, overhead at the north pole.
    eq = vec3<f32>((*d_10).x, unnamed.uStarFrame.w * (*d_10).y - unnamed.uStarFrame.z * (*d_10).z, unnamed.uStarFrame.z
        * (*d_10).y + unnamed.uStarFrame.w * (*d_10).z);
    return vec3<f32>(eq.x * unnamed.uStarFrame.x - eq.y * unnamed.uStarFrame.y, eq.x * unnamed.uStarFrame.y + eq.y
        * unnamed.uStarFrame.x, eq.z);
}

fn skyCol(d_11: ptr<function, vec3<f32>>, withClouds: ptr<function, bool>) -> vec3<f32> {
    var y_5: f32;
    var yc: f32;
    var sd_1: f32;
    var sdp: f32;
    var hz2_: vec2<f32>;
    var sz2_: vec2<f32>;
    var side_3: f32;
    var hor: vec3<f32>;
    var col_3: vec3<f32>;
    var hb: f32;
    var regionalWeather: f32;
    var shadowPhase: f32;
    var antisolar: f32;
    var shadowEdge: f32;
    var shadow: f32;
    var shadedAir: vec3<f32>;
    var belt: f32;
    var beltLight: f32;
    var region: vec3<f32>;
    var solarDay: f32;
    var sunset: f32;
    var md: f32;
    var facing_4: f32;
    var celestial: vec3<f32>;
    var celestialRayD: vec3<f32>;
    var pole: vec3<f32>;
    var east_1: vec3<f32>;
    var gal: vec3<f32>;
    var close: f32;
    var visible_1: f32;
    var band_2: f32;
    var galacticLightP: vec3<f32>;
    var auroralArcRay: vec3<f32>;
    var cp: vec2<f32>;
    var cn: f32;
    var fbmP: vec2<f32>;
    var ci: f32;
    var cc: vec3<f32>;
    var regionalDay: f32;
    var upper_4: f32;
    var high_2: vec4<f32>;
    var anvilCirrusRay: vec3<f32>;
    var anvilCirrusDusk: f32;
    var anvilCirrusSide: f32;
    var weight_1: f32;
    var towers: vec4<f32>;
    var mirrorCumulusRay: vec3<f32>;
    var weight_2: f32;
    var fairCover_1: f32;
    var rainWater_1: f32;
    var twilightRolls: f32;
    var fair: vec4<f32>;
    var rolls_2: vec4<f32>;
    var cloudLayerD: vec3<f32>;
    var rollCloudsD: vec3<f32>;
    var rollCloudsOvercast: f32;
    var value: f32;
    var lit_4: f32;
    var underside_2: vec3<f32>;
    var rim_6: vec3<f32>;
    var offshoreViewD: vec3<f32>;
    var offshoreViewRange: f32;
    var offshoreViewFairCover: f32;
    var offshoreViewCol: vec3<f32>;
    var offshoreViewWater: f32;
    var broken: f32;
    var c_1: vec4<f32>;
    var stratusDeckD: vec3<f32>;
    var rollCloudsD2: vec3<f32>;
    var rollCloudsOvercast2: f32;
    var cover_1: f32;
    var c_2: vec4<f32>;
    var rainDeckD: vec3<f32>;
    var rainDeckStopAt: f32;
    var k_2: f32;
    var showerBowSd: f32;
    var showerBowY: f32;
    var showerBowRainWater: f32;
    var fh: f32;
    var fogPhase: f32;
    var fogLight: vec3<f32>;
    var phase_3: f32;
    var origin: vec3<f32>;
    var q_5: vec3<f32>;
    var curl_1: f32;
    var bankCloudShapeP: vec3<f32>;
    var cloud_4: f32;
    var bankCloudShapeP2: vec3<f32>;
    var nearQ: vec3<f32>;
    var near: f32;
    var bankCloudShapeP3: vec3<f32>;
    var fold_1: f32;
    var bankCloudShapeP4: vec3<f32>;
    var grit: f32;
    var bankNoiseP: vec3<f32>;
    var farCloud: f32;
    var bankCloudShapeP5: vec3<f32>;
    var clump: f32;
    var inner: f32;
    var west_1: vec3<f32>;
    var reach_1: f32;
    var east_2: vec3<f32>;
    var wr: vec3<f32>;
    var er: vec3<f32>;
    var w: vec2<f32>;
    var e: vec2<f32>;
    var western: f32;
    var eastern: f32;
    var rift_1: f32;
    var ragged_1: f32;
    var depth_1: f32;
    var density_4: f32;
    var aperture: f32;
    var rim_7: f32;
    var bankCloudShapeP6: vec3<f32>;
    var turbulent: f32;
    var scallop: f32;
    var underside_3: vec3<f32>;
    var filtered: vec3<f32>;
    var bed: vec3<f32>;
    var silver_3: vec3<f32>;
    var farDepth: f32;
    var skylight: f32;
    var turrets: f32;
    var lee_1: f32;
    var roof: f32;
    var westMouth: f32;
    var scudZone: f32;
    var layer_1: vec3<f32>;
    var p_18: vec3<f32>;
    var core_4: f32;
    var bankCloudShapeP7: vec3<f32>;
    var elevation: f32;
    var skyward: f32;
    var inland: f32;
    var edgeRay: vec2<f32>;
    var lighting_1: f32;
    var march: vec3<f32>;
    var trans_2: f32;
    var scatter_5: f32;
    var layerIndex: i32;
    var cell_4: vec3<f32>;
    var dome: f32;
    var bankNoiseP2: vec3<f32>;
    var erosion: vec3<f32>;
    var ripple_1: f32;
    var bankNoiseP3: vec3<f32>;
    var fray_5: f32;
    var bankNoiseP4: vec3<f32>;
    var crest_1: vec3<f32>;
    var outer_1: vec3<f32>;
    var innerRoll: vec3<f32>;
    var da: f32;
    var db: f32;
    var normal_2: vec3<f32>;
    var billow_1: f32;
    var density_5: f32;
    var thickness_2: f32;
    var lightPath: f32;
    var bankNoiseP5: vec3<f32>;
    var erosionLight: f32;
    var bankNoiseP6: vec3<f32>;
    var downlight: f32;
    var slope_3: f32;
    var diffuse_2: f32;
    var veil_3: f32;
    var ash: vec3<f32>;
    var unlit: vec3<f32>;
    var thin_2: f32;
    var split: f32;
    var leak: f32;
    var windCut: vec2<f32>;
    var eye_1: f32;
    var filaments: f32;
    var facing_5: vec3<f32>;
    var scud_3: vec3<f32>;
    var curlFront: f32;
    var bankCloudShapeP8: vec3<f32>;
    var front_2: f32;
    var bankCloudShapeP9: vec3<f32>;
    var spall: f32;
    var bankNoiseP7: vec3<f32>;
    var tuft_3: f32;
    var mass_6: f32;
    var lip_1: f32;
    var flicker: f32;
    var lining_1: vec3<f32>;
    var curtain: f32;
    var swirled: vec3<f32>;
    var fleece: f32;
    var bankCloudShapeP10: vec3<f32>;
    var tooth: f32;
    var bankNoiseP8: vec3<f32>;
    var leeLobe: f32;
    var rag: f32;
    var westAxis: f32;
    var westDepth: f32;
    var westLight: f32;
    var rivulet: f32;
    var eastLight: f32;
    var cap: f32;
    var ruffle: f32;
    var westLip: f32;
    var silverEdge: f32;
    var leeFork: f32;
    var westScatter: f32;
    var wa: vec2<f32>;
    var throat: f32;
    var ea: vec2<f32>;
    var ridgeA: vec2<f32>;
    var ridgeB: vec2<f32>;
    var breaks: f32;
    var upwind: f32;
    var lit_5: vec3<f32>;
    var slip: f32;
    var bend_1: f32;
    var run: f32;
    var span_2: f32;
    var lipDepth: f32;
    var filament_1: f32;
    var branch: f32;
    var hole: f32;
    var shade_5: f32;
    var leeCloud: vec2<f32>;
    var shadeLobe: f32;
    var shadowed: vec3<f32>;
    var seaward: vec2<f32>;
    var seaGate: f32;
    var mantle: vec3<f32>;
    var field: f32;
    var bankCloudShapeP11: vec3<f32>;
    var torn: f32;
    var bankNoiseP9: vec3<f32>;
    var lip_2: f32;
    var openAir: f32;
    var nearOpening: f32;
    var softDeck: vec3<f32>;
    var deck_3: f32;
    var coast_1: f32;
    var bankHorizonD: vec3<f32>;
    var conditionAStarsEnabled: bool;
    var conditionCAuroraEnabled: bool;
    var conditionCirrusEnabled: bool;
    var conditionERegionalCirrusByDay: bool;
    var conditionFRegionalTowersByDay: bool;
    var conditionGSquallLeavesFairSky: bool;
    var conditionHStratusLeavesFairSky: bool;
    var conditionStratusEnabled: bool;
    var conditionBCoastalBankVisible: bool;
    y_5 = (*d_11).y;
    yc = max(y_5, 0f);
    sd_1 = dot(*d_11, unnamed.uSunDir);
    sdp = max(sd_1, 0f);
    hz2_ = normalize((*d_11).xz + vec2(0.00001f));
    sz2_ = normalize(unnamed.uSunDir.xz + vec2(0.00001f));
    side_3 = clamp(dot(hz2_, sz2_) * 0.5f + 0.5f, 0f, 1f);
    hor = mix(unnamed.uHorAnti, unnamed.uHorizon, vec3(pow(side_3, 1.6f)));
    col_3 = mix(unnamed.uZenith, hor, vec3(exp(-yc * mix(6.2f, 8f, 1f - side_3))));
    col_3 = col_3 + hor * 0.12f * exp(-yc * 25f);
    hb = 0.55f + 0.45f * exp(-yc * 3f);
    col_3 = col_3 + unnamed.uGlowCol * (0.024f * sdp * sdp + 0.18f * pow(sdp, 9f) + 1.1f * pow(sdp, 95f)) * hb;
    regionalWeather = (1f - unnamed.uSquall.x) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
    // As the sun sets, the Earth's shadow climbs the opposite horizon. The
    // narrow rose belt above it is still lit while the lower air is in shade.
    shadowPhase = smoothstep(-0.17f, -0.083f, unnamed.uSunDir.y) * (1f - smoothstep(0.005f, 0.071f, unnamed.uSunDir.y));
    antisolar = shadowPhase * smoothstep(0.28f, 0.94f, 1f - side_3) * regionalWeather * (1f - unnamed.uCoastalBank.z);
    shadowEdge = 0.021f + 0.98f * max(0f, -unnamed.uSunDir.y);
    shadow = 1f - smoothstep(shadowEdge - 0.032f, shadowEdge + 0.052f, yc);
    shadedAir = unnamed.uZenith * vec3<f32>(0.64f, 0.82f, 1.06f) + unnamed.uHorAnti * 0.13f;
    col_3 = mix(col_3, shadedAir, vec3(0.69f * antisolar * shadow));
    belt = (yc - shadowEdge - 0.067f) / 0.079f;
    beltLight = min(0.24f, dot(unnamed.uHorizon, vec3<f32>(0.24f, 0.62f, 0.14f)));
    col_3 = col_3 + vec3<f32>(0.28f, 0.092f, 0.128f) * beltLight * antisolar * exp(-belt * belt);
    region = unnamed.uSeaRegion.xyz * regionalWeather;
    solarDay = smoothstep(-0.15f, -0.025f, unnamed.uSunDir.y);
    sunset = solarDay * (1f - smoothstep(0.12f, 0.36f, unnamed.uSunDir.y)) * smoothstep(-0.34f, 0.37f, unnamed.uSunDir.x);
    md = dot(*d_11, unnamed.uMoonDir);
    if (unnamed.uMoonDisk.x > 0f) {
        facing_4 = clamp(dot(hz2_, normalize(unnamed.uMoonDir.xz)), 0f, 1f);
        col_3 = col_3 * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.19f, 0.29f, 0.24f), vec3<f32>(1.32f, 1.32f, 1.32f), vec3(facing_4
            * facing_4)), vec3(unnamed.uNight * smoothstep(0f, 0.18f, unnamed.uMoonDisk.x)));
        col_3 = col_3 + unnamed.uMoonCol * (0.65f * pow(max(md, 0f), 1650f) + 0.16f * pow(max(md, 0f), 126f));
    }
    let withCloudsValue = *withClouds;
    conditionAStarsEnabled = withCloudsValue;
    if withCloudsValue {
        conditionAStarsEnabled = (unnamed.uStars > 0.001f);
    }
    let phaseATestStarsEnabled = conditionAStarsEnabled;
    let y5Value = y_5;
    let mdValue2 = md;
    if ((phaseATestStarsEnabled && (y5Value > 0f)) && (mdValue2 < 0.99984f)) {
        celestialRayD = *d_11;
        let celestialRaySample = celestialRay(&celestialRayD);
        celestial = celestialRaySample;
        pole = vec3<f32>(0.8216759f, 0.55112404f, 0.14529635f);
        east_1 = normalize(cross(pole, vec3<f32>(0f, 1f, 0f)));
        gal = vec3<f32>(dot(celestial, east_1), dot(celestial, cross(east_1, pole)), dot(celestial, pole));
        close = pow(max(0f, md), 14f) * smoothstep(0.001f, 0.04f, unnamed.uMoonCol.x);
        visible_1 = unnamed.uStars * (1f - 0.91f * close) * smoothstep(0.005f, 0.22f, y_5);
        band_2 = exp(-gal.z * gal.z / 0.023f);
        galacticLightP = gal;
        let galacticLightSample = galacticLight(&galacticLightP);
        col_3 = col_3 + galacticLightSample * visible_1 * (0.71f + 1.34f * region.z);
    }
    let withCloudsValue2 = *withClouds;
    conditionCAuroraEnabled = withCloudsValue2;
    if withCloudsValue2 {
        conditionCAuroraEnabled = (abs(unnamed.uAurora.x) > 0.0001f);
    }
    let phaseBTestAuroraEnabled = conditionCAuroraEnabled;
    let y5Value2 = y_5;
    if (phaseBTestAuroraEnabled && (y5Value2 > 0.008f)) {
        auroralArcRay = *d_11;
        let auroralArcSample = auroralArc(&auroralArcRay);
        col_3 = col_3 + auroralArcSample;
    }
    let withCloudsValue3 = *withClouds;
    let y5Value3 = y_5;
    let sampleCloudsAboveHorizon = (withCloudsValue3 && (y5Value3 > 0f));
    conditionCirrusEnabled = sampleCloudsAboveHorizon;
    if sampleCloudsAboveHorizon {
        conditionCirrusEnabled = (unnamed.uCirrus > 0.001f);
    }
    if richSky {
        if conditionCirrusEnabled {
            cp = (*d_11).xz / vec2(y_5 + 0.12f);
            cp = mat2x2<f32>(vec2<f32>(0.8f, 0.6f), vec2<f32>(-0.6f, 0.8f)) * cp;
            cp = cp * vec2<f32>(0.25f, 1.8f);
            fbmP = cp * 0.5f - unnamed.uCloudOff * 0.35f + vec2<f32>(7f, 7f);
            let fbmSample = fbm(&fbmP);
            cn = fbmSample;
            ci = smoothstep(0.48f, 0.85f, cn) * unnamed.uCirrus * smoothstep(0f, 0.15f, y_5);
            cc = unnamed.uGlowCol * (0.5f + 1.2f * pow(sdp, 3f)) + unnamed.uZenith * 0.6f + unnamed.uSunCol * 0.15f;
            col_3 = mix(col_3, cc, vec3(ci * 0.7f));
            skyT = skyT * (1f - ci * 0.7f);
            clearSun = clearSun * (1f - ci * 0.45f);
        }
    }
    regionalDay = solarDay * (1f - unnamed.uNight);
    let withCloudsValue4 = *withClouds;
    conditionERegionalCirrusByDay = withCloudsValue4;
    if withCloudsValue4 {
        conditionERegionalCirrusByDay = ((region.y * regionalDay) > 0.001f);
    }
    let phaseCTestRegionalCirrusByDay = conditionERegionalCirrusByDay;
    let y5Value4 = y_5;
    if richSky {
        if (phaseCTestRegionalCirrusByDay && (y5Value4 > 0f)) {
            upper_4 = smoothstep(0.026f, 0.4f, y_5) * (0.75f - 0.35f * pow(sdp, 12f));
            col_3 = mix(col_3, vec3<f32>(0.168f, 0.147f, 0.292f), vec3(region.y * sunset * upper_4));
            skyT = skyT * (1f - region.y * sunset * upper_4);
            anvilCirrusRay = *d_11;
            anvilCirrusDusk = sunset;
            anvilCirrusSide = side_3;
            let anvilCirrusSample = anvilCirrus(&anvilCirrusRay, &anvilCirrusDusk, &anvilCirrusSide);
            high_2 = anvilCirrusSample;
            weight_1 = region.y * regionalDay * high_2.w;
            col_3 = mix(col_3, high_2.xyz, vec3(weight_1));
            skyT = skyT * (1f - weight_1);
            clearSun = clearSun * (1f - weight_1 * 0.71f);
        }
    }
    let withCloudsValue5 = *withClouds;
    conditionFRegionalTowersByDay = withCloudsValue5;
    if withCloudsValue5 {
        conditionFRegionalTowersByDay = ((region.x * regionalDay) > 0.001f);
    }
    let phaseDTestRegionalTowersByDay = conditionFRegionalTowersByDay;
    let y5Value5 = y_5;
    let y5Value6 = y_5;
    if richSky {
        if ((phaseDTestRegionalTowersByDay && (y5Value5 > 0f)) && (y5Value6 < 0.88f)) {
            mirrorCumulusRay = *d_11;
            let mirrorCumulusSample = mirrorCumulus(&mirrorCumulusRay);
            towers = mirrorCumulusSample;
            weight_2 = region.x * regionalDay * towers.w * smoothstep(0.002f, 0.046f, y_5);
            col_3 = mix(col_3, towers.xyz, vec3(weight_2));
            skyT = skyT * (1f - weight_2);
            clearSun = clearSun * (1f - weight_2 * 0.88f);
        }
    }
    fairCover_1 = 0f;
    rainWater_1 = 0f;
    twilightRolls = smoothstep(-0.11f, -0.035f, unnamed.uSunDir.y) * (1f - smoothstep(0.12f, 0.31f, unnamed.uSunDir.y)) * (1f
        - smoothstep(0.32f, 0.65f, unnamed.uSkyFog)) * (1f - smoothstep(0.04f, 0.28f, unnamed.uCoastalBank.z)) * (1f
        - unnamed.uStratus) * (1f - unnamed.uSquall.x);
    let withCloudsValue6 = *withClouds;
    conditionGSquallLeavesFairSky = withCloudsValue6;
    if withCloudsValue6 {
        conditionGSquallLeavesFairSky = (unnamed.uSquall.x < 0.999f);
    }
    let phase_testSquallLeavesFairSky = conditionGSquallLeavesFairSky;
    conditionHStratusLeavesFairSky = phase_testSquallLeavesFairSky;
    if phase_testSquallLeavesFairSky {
        conditionHStratusLeavesFairSky = (unnamed.uStratus < 0.999f);
    }
    let phaseETestStratusLeavesFairSky = conditionHStratusLeavesFairSky;
    let y5Value7 = y_5;
    if richSky {
        if (phaseETestStratusLeavesFairSky && (y5Value7 > 0f)) {
            twilightRolls = twilightRolls * (1f - region.y * sunset);
            fair = vec4<f32>(0f, 0f, 0f, 0f);
            rolls_2 = vec4<f32>(0f, 0f, 0f, 0f);
            if (twilightRolls < 0.999f) {
                cloudLayerD = *d_11;
                let cloudLayerSample = cloudLayer(&cloudLayerD);
                fair = cloudLayerSample;
            }
            if (twilightRolls > 0.001f) {
                rollCloudsD = *d_11;
                rollCloudsOvercast = 0f;
                let rollCloudsSample = rollClouds(&rollCloudsD, &rollCloudsOvercast);
                rolls_2 = rollCloudsSample;
            }
            fair.w = fair.w * (1f - region.x * regionalDay * (0.7f - 0.28f * smoothstep(0.34f, 0.74f, y_5)));
            fair.w = fair.w * (1f - region.z * unnamed.uNight * (0.81f - 0.61f * smoothstep(0.49f, 0.95f, fair.w)));
            if ((region.y * sunset) > 0.001f) {
                value = clamp(dot(fair.xyz, vec3<f32>(0.25f, 0.57f, 0.18f)), 0f, 1f);
                lit_4 = clamp(value * (0.72f + 0.51f * side_3) + 0.1f * side_3, 0f, 1f);
                underside_2 = mix(vec3<f32>(0.19f, 0.16f, 0.28f), vec3<f32>(0.63f, 0.3f, 0.41f), vec3(smoothstep(0.16f, 0.65f, lit_4)));
                rim_6 = mix(underside_2, vec3<f32>(1.39f, 0.69f, 0.34f), vec3(smoothstep(0.51f, 0.91f, lit_4)));
                let fairComponents = mix(fair.xyz, rim_6, vec3(region.y * sunset * 0.84f));
                fair.x = fairComponents.x;
                fair.y = fairComponents.y;
                fair.z = fairComponents.z;
            }
            fairCover_1 = mix(fair.w, rolls_2.w, twilightRolls);
            col_3 = col_3 * (1f - fairCover_1) + mix(fair.xyz * fair.w, rolls_2.xyz * rolls_2.w, vec3(twilightRolls));
            skyT = skyT * (1f - fairCover_1);
            clearSun = clearSun * (1f - fairCover_1);
        }
    }
    if richSky {
        if *withClouds {
            offshoreViewD = *d_11;
            offshoreViewRange = 32000f;
            offshoreViewFairCover = fairCover_1;
            offshoreViewCol = col_3;
            offshoreViewWater = rainWater_1;
            offshoreView((&offshoreViewD), (&offshoreViewRange), (&offshoreViewFairCover), (&offshoreViewCol), (&offshoreViewWater));
            col_3 = offshoreViewCol;
            rainWater_1 = offshoreViewWater;
        }
    }
    let withCloudsValue7 = *withClouds;
    conditionStratusEnabled = withCloudsValue7;
    if withCloudsValue7 {
        conditionStratusEnabled = (unnamed.uStratus > 0.001f);
    }
    let phaseFTestStratusEnabled = conditionStratusEnabled;
    let y5Value8 = y_5;
    if richSky {
        if (phaseFTestStratusEnabled && (y5Value8 > -0.015f)) {
            broken = smoothstep(-0.11f, -0.03f, unnamed.uSunDir.y) * (1f - smoothstep(0.36f, 0.64f, unnamed.uSunDir.y));
            c_1 = vec4<f32>(0f, 0f, 0f, 0f);
            if (broken < 0.999f) {
                stratusDeckD = *d_11;
                let stratusDeckSample = stratusDeck(&stratusDeckD);
                c_1 = stratusDeckSample;
            }
            if (broken > 0.001f) {
                let c1Value = c_1;
                rollCloudsD2 = *d_11;
                rollCloudsOvercast2 = 1f;
                let rollCloudsSample2 = rollClouds(&rollCloudsD2, &rollCloudsOvercast2);
                c_1 = mix(c1Value, rollCloudsSample2, vec4(broken));
            }
            cover_1 = c_1.w * unnamed.uStratus;
            col_3 = mix(col_3, c_1.xyz, vec3(cover_1));
            skyT = skyT * (1f - cover_1);
            clearSun = clearSun * (1f - cover_1);
            rainWater_1 = rainWater_1 * (1f - cover_1);
        }
    }
    if richSky {
        if (*withClouds && unnamed.uSquall.x > 0.001f && y_5 > -0.025f) {
            rainDeckD = *d_11;
            rainDeckStopAt = 32000f;
            let rainDeckSample = rainDeck(&rainDeckD, &rainDeckStopAt);
            c_2 = rainDeckSample;
            k_2 = unnamed.uSquall.x * smoothstep(-0.025f, 0.012f, y_5);
            col_3 = mix(col_3, c_2.xyz, vec3(k_2));
            skyT = skyT * (1f - k_2);
            clearSun = mix(clearSun, c_2.w, k_2);
            rainWater_1 = rainWater_1 * (1f - k_2);
        }
    }
    if richSky {
        if *withClouds {
            showerBowSd = sd_1;
            showerBowY = y_5;
            showerBowRainWater = rainWater_1;
            let showerBowSample = showerBow(&showerBowSd, &showerBowY, &showerBowRainWater);
            col_3 = col_3 + showerBowSample;
        }
    }
    // fog toward horizon
    fh = unnamed.uSkyFog * exp(-yc * mix(10f, 2.5f, unnamed.uSkyFog)) * (1f - 0.79f * unnamed.uSquall.x);
    // Broad forward scattering makes the seaward veil lighter toward its source
    // while dense low fog still erases the horizon in either direction.
    fogPhase = mix(pow(sdp, 4f), pow(max(md, 0f), 4f), unnamed.uNight);
    fogLight = unnamed.uFogCol + (unnamed.uSunCol + unnamed.uMoonCol) * fogPhase * 0.29f;
    col_3 = mix(col_3, fogLight, vec3(clamp(fh, 0f, 1f)));
    skyT *= 1f - clamp(fh, 0f, 1f);
    if (unnamed.uPineDawn > 0.001f && sdp > 0.6f) {
        phase_3 = 0.34f * pow(sdp, 9f) + 1.12f * pow(sdp, 49f);
        col_3 = col_3 + unnamed.uSunCol * unnamed.uPineDawn * vec3<f32>(1.43f, 0.47f, 0.085f) * phase_3 * exp(-max(0f, yc - 0.055f)
            * 5f) * mix(0.52f, 1f, clearSun);
    }
    let withCloudsValue9 = *withClouds;
    conditionBCoastalBankVisible = withCloudsValue9;
    if withCloudsValue9 {
        conditionBCoastalBankVisible = ((unnamed.uCoastalBank.z * (1f - unnamed.uSquall.x)) > 0.002f);
    }
    let phase_testCoastalBankVisible = conditionBCoastalBankVisible;
    let y5Value10 = y_5;
    if richSky {
        if (phase_testCoastalBankVisible && (y5Value10 > -0.014f)) {
            // Two weak seams in the coastal front admit light from above. Both are
            // fixed to the weather cell; their whorled edges advect independently.
            origin = vec3<f32>(-unnamed.uCoastalBank.x, 0f, -unnamed.uCoastalBank.y);
            q_5 = (origin + *d_11 * 1430f) * 0.0048f - vec3<f32>(unnamed.uCloudOff.x, 0f, unnamed.uCloudOff.y) * 0.57f;
            bankCloudShapeP = q_5 * 0.67f + vec3<f32>(6f, 2f, -0.6f);
            let bankCloudShapeSample = bankCloudShape(&bankCloudShapeP);
            curl_1 = bankCloudShapeSample;
            q_5 = q_5 + vec3<f32>(1.02f, -0.79f, 0.71f) * curl_1;
            bankCloudShapeP2 = q_5;
            let bankCloudShapeSample2 = bankCloudShape(&bankCloudShapeP2);
            cloud_4 = bankCloudShapeSample2;
            nearQ = (origin + *d_11 * 1030f) * 0.0097f + vec3<f32>(3.7f, 1f, -0.8f) + vec3<f32>(0.63f, -0.91f, 0.52f) * curl_1;
            bankCloudShapeP3 = nearQ;
            let bankCloudShapeSample3 = bankCloudShape(&bankCloudShapeP3);
            near = bankCloudShapeSample3;
            bankCloudShapeP4 = q_5 * 4.9f + vec3<f32>(near * 2.7f, -cloud_4 * 2.1f, curl_1 * 1.84f);
            let bankCloudShapeSample4 = bankCloudShape(&bankCloudShapeP4);
            fold_1 = bankCloudShapeSample4;
            bankNoiseP = q_5 * 36f + vec3<f32>(near, -curl_1, fold_1) * 4.3f;
            let bankNoiseSample = bankNoise(&bankNoiseP);
            grit = bankNoiseSample;
            bankCloudShapeP5 = q_5 * 1.43f + vec3<f32>(-6.1f, 8.3f, 2.4f) + vec3<f32>(fold_1, -curl_1, near) * 0.86f;
            let bankCloudShapeSample5 = bankCloudShape(&bankCloudShapeP5);
            farCloud = bankCloudShapeSample5;
            clump = 0.61f * cloud_4 + 0.27f * near + 0.12f * fold_1;
            // The inner shelf catches light along two eroded breaks in the offshore front.
            inner = 1f - smoothstep(735f, 846f, length(unnamed.uCoastalBank.xy));
            west_1 = normalize(vec3<f32>(unnamed.uCoastalBank.x + mix(-248f, -172f, inner), 170f, unnamed.uCoastalBank.y + mix(90f,
                186f, inner)));
            reach_1 = unnamed.uCoastalBank.w;
            east_2 = normalize(vec3<f32>(unnamed.uCoastalBank.x - mix(7f, 230f, reach_1), mix(275f, 258f, reach_1),
                unnamed.uCoastalBank.y + mix(-97f, 135f, reach_1)));
            wr = normalize(vec3<f32>(-west_1.z, 0f, west_1.x));
            er = normalize(vec3<f32>(-east_2.z, 0f, east_2.x));
            w = vec2<f32>(dot(*d_11, wr), dot(*d_11, normalize(cross(wr, west_1))));
            e = vec2<f32>(dot(*d_11, er), dot(*d_11, normalize(cross(er, east_2))));
            w = vec2<f32>(w.x / mix(0.103f, 0.089f, inner), (w.y - mix(0.55f, -0.41f, inner) * w.x) / mix(0.037f, 0.043f, inner));
            e = vec2<f32>(e.x / mix(0.111f, 0.141f, reach_1), (e.y - mix(0.63f, 0.31f, reach_1) * e.x) / mix(0.046f, 0.08f, reach_1));
            western = exp(-dot(w, w));
            eastern = exp(-dot(e, e));
            rift_1 = max(0.81f * western, eastern);
            ragged_1 = (0.6f - near) * 0.12f + (fold_1 - 0.5f) * 0.17f + (grit - 0.5f) * 0.029f;
            depth_1 = clump - 0.47f - 0.087f * rift_1 - 0.119f * eastern + ragged_1;
            density_4 = smoothstep(-0.035f, 0.085f, depth_1);
            aperture = 1f - smoothstep(-0.085f, 0.035f, depth_1);
            bankCloudShapeP6 = q_5 + vec3<f32>(-0.19f, 0.2f, 0.07f);
            let bankCloudShapeSample6 = bankCloudShape(&bankCloudShapeP6);
            rim_7 = clamp(6.6f * (bankCloudShapeSample6 - cloud_4), -0.66f, 0.82f);
            turbulent = abs(fold_1 - 0.52f) * 2.2f + abs(grit - 0.53f) * 0.22f;
            scallop = smoothstep(-0.125f, -0.017f, depth_1) * (1f - smoothstep(-0.017f, 0.095f, depth_1));
            underside_3 = mix(unnamed.uFogCol * 0.5f, mix(unnamed.uFogCol * 0.27f, unnamed.uZenith * 0.28f, vec3(0.55f)), vec3(density_4))
                * (0.62f + 0.62f * (near + 0.28f * fold_1) + 0.85f * rim_7);
            filtered = unnamed.uFogCol * (0.75f + 0.4f * turbulent + 0.7f * rim_7 + 1.14f * (farCloud - 0.36f));
            bed = mix(underside_3, filtered, vec3(aperture * 0.72f));
            silver_3 = unnamed.uFogCol * mix(vec3<f32>(0.96f, 1f, 1.01f), vec3<f32>(1.72f, 1.16f, 0.64f), vec3(reach_1)) + unnamed.uSunCol
                * 0.024f;
            farDepth = 0.65f * farCloud + 0.35f * fold_1 + 0.12f * (grit - 0.5f);
            skylight = 1f - smoothstep(0.255f, 0.536f, farDepth);
            turrets = smoothstep(0.05f, 0.51f, 1.77f * (near - farCloud) + 0.3f * rim_7 + turbulent * 0.67f);
            lee_1 = smoothstep(0.1f, 0.39f, (*d_11).y) * (1f - smoothstep(0.1f, 0.32f, dot(*d_11, wr)));
            bed = bed * mix(0.78f, 0.52f, lee_1);
            // The opaque roof slopes down from the inland side. Its seams are finer
            // where the offshore opening catches their recessed, wind-frayed edges.
            roof = (1f - smoothstep(-0.76f, 0.46f, w.x + 0.32f * (fold_1 - 0.5f))) * smoothstep(-1.2f, 0.6f, w.y);
            bed = bed * (1f - inner * roof * 0.33f);
            // Thin, wind-torn skin on the dark western shelf. Through gaps in its
            // near surface, skylight reaches the more distant rolls from above.
            westMouth = western * smoothstep(-1.12f, -0.42f, w.x);
            scudZone = inner * (1f - smoothstep(1.25f, 2.4f, w.x)) * (1f - smoothstep(0.13f, 0.59f, westMouth)) * smoothstep(0.035f,
                0.19f, (*d_11).y) * smoothstep(0.79f, 0.94f, dot(*d_11, west_1)) * (1f - smoothstep(0.007f, 0.05f, eastern));
            if (scudZone > 0.002f) {
                layer_1 = origin + *d_11 * 1090f;
                p_18 = vec3<f32>(dot(layer_1.xz, vec2<f32>(0.77f, -0.638f)) * 0.014f, layer_1.y * 0.017f - 0.0039f * dot(layer_1.xz,
                    vec2<f32>(0.77f, -0.638f)), dot(layer_1.xz, vec2<f32>(0.638f, 0.77f)) * 0.014f) - vec3<f32>(unnamed.uCloudOff.x, 0f,
                    unnamed.uCloudOff.y) * 1.24f;
                bankCloudShapeP7 = p_18 * 0.61f + vec3<f32>(3.8f, 1.6f, -1.1f);
                let bankCloudShapeSample7 = bankCloudShape(&bankCloudShapeP7);
                core_4 = bankCloudShapeSample7;
                p_18 = p_18 + (vec3<f32>(core_4, farCloud, near) - vec3(0.5f)) * 0.84f;
                elevation = w.y - 0.85f * w.x;
                skyward = smoothstep(0.17f, 2.11f, elevation + 0.95f * (core_4 - 0.5f));
                inland = 1f - smoothstep(-2.2f, -1.02f, w.x + 0.61f * (fold_1 - 0.5f));
                edgeRay = vec2<f32>(w.x - 1.08f, elevation - 1.55f) + vec2<f32>(near - 0.48f, core_4 - 0.54f) * 1.83f;
                lighting_1 = 0.72f * skyward * inland + 1.2f * exp(-dot(edgeRay, edgeRay * vec2<f32>(3.3f, 0.66f)));
                march = vec3<f32>(dot((*d_11).xz, vec2<f32>(0.77f, -0.638f)), 1.13f * (*d_11).y - 0.26f * dot((*d_11).xz,
                    vec2<f32>(0.77f, -0.638f)), 0.93f * dot((*d_11).xz, vec2<f32>(0.638f, 0.77f))) * 0.3f;
                trans_2 = 1f;
                scatter_5 = 0f;
                layerIndex = 0i;
                loop {
                    if (layerIndex < 5i) {
                        cell_4 = p_18 * 2.18f + vec3<f32>(2.1f, -1.8f, 3.7f);
                        bankNoiseP2 = cell_4;
                        let bankNoiseSample2 = bankNoise(&bankNoiseP2);
                        dome = bankNoiseSample2;
                        erosion = cell_4 * 2.67f + vec3<f32>(dome, fold_1, core_4) * 1.43f;
                        bankNoiseP3 = erosion;
                        let bankNoiseSample3 = bankNoise(&bankNoiseP3);
                        ripple_1 = bankNoiseSample3;
                        bankNoiseP4 = erosion * 3.46f + vec3<f32>(ripple_1, near, dome) * 1.86f;
                        let bankNoiseSample4 = bankNoise(&bankNoiseP4);
                        fray_5 = bankNoiseSample4;
                        crest_1 = cell_4 * 0.91f + vec3<f32>(0.65f * core_4, 0.87f * ripple_1, 0.79f * dome);
                        outer_1 = fract(crest_1 + vec3(0.5f)) - vec3(0.5f);
                        innerRoll = fract(crest_1) - vec3(0.5f);
                        da = dot(outer_1, outer_1);
                        db = dot(innerRoll, innerRoll);
                        normal_2 = mix(innerRoll, outer_1, vec3(smoothstep(-0.06f, 0.06f, db - da)));
                        billow_1 = 1f - smoothstep(0.23f, 0.58f, sqrt(min(da, db)) + 0.11f * (fray_5 - 0.5f));
                        density_5 = 0.44f * dome + 0.2f * ripple_1 + 0.14f * fray_5 + 0.22f * billow_1 + 0.43f * (core_4 - 0.5f);
                        thickness_2 = 0.67f * smoothstep(0.41f, 0.58f, density_5);
                        bankNoiseP5 = cell_4 + vec3<f32>(0.18f, 0.41f, -0.19f);
                        let bankNoiseSample5 = bankNoise(&bankNoiseP5);
                        lightPath = bankNoiseSample5;
                        bankNoiseP6 = erosion + vec3<f32>(0.32f, 0.46f, -0.12f);
                        let bankNoiseSample6 = bankNoise(&bankNoiseP6);
                        erosionLight = bankNoiseSample6;
                        normal_2 = normal_2 * (vec3(1f) - smoothstep(vec3<f32>(0.32f, 0.32f, 0.32f), vec3<f32>(0.49f, 0.49f, 0.49f),
                            abs(normal_2)));
                        downlight = dot(normal_2, vec3<f32>(-0.34f, 0.8f, -0.47f));
                        slope_3 = clamp(0.3f + 1.84f * (dome - lightPath) + 0.81f * (ripple_1 - erosionLight) + 0.51f * (fray_5 - 0.5f)
                            + 0.68f * downlight, 0f, 1.32f);
                        diffuse_2 = 0.191f + lighting_1 * (0.085f + 1.41f * slope_3 * slope_3);
                        scatter_5 = scatter_5 + trans_2 * thickness_2 * diffuse_2;
                        trans_2 = trans_2 * (1f - thickness_2);
                        p_18 = p_18 + march;
                        continue;
                    } else {
                        break;
                    }
                    continuing {
                        layerIndex = layerIndex + 1i;
                    }
                }
                veil_3 = 0.063f * (1f - smoothstep(-0.95f, -0.25f, w.x)) * (0.18f + 0.82f * skyward);
                ash = unnamed.uFogCol * (veil_3 + scatter_5 + trans_2 * (0.183f + lighting_1 * 1.76f));
                bed = mix(bed, ash, vec3(scudZone * 0.88f));
            }
            unlit = bed;
            bed = bed + silver_3 * rift_1 * (0.055f + aperture * (0.19f + 4.1f * skylight * skylight) + 1.89f * scallop * turrets);
            thin_2 = smoothstep(0.2f, 0.76f, 0.48f - farDepth + aperture * 0.67f + rim_7 * 0.24f);
            split = smoothstep(0.19f, 0.72f, aperture + 0.72f * turbulent + 0.18f * rim_7);
            leak = smoothstep(0.2f, 0.74f, 1f - 0.74f * farCloud - 0.34f * fold_1 + 0.24f * rim_7);
            windCut = e + vec2<f32>((farCloud - 0.47f) * 0.59f, (fold_1 - 0.49f) * 1.03f);
            eye_1 = exp(-dot(windCut, windCut) * 2.35f);
            filaments = clamp(0.54f + 2.1f * (near - farCloud) + 0.84f * (turbulent - 0.22f) + 0.4f * rim_7, 0.13f, 1f);
            bed = bed + silver_3 * (eastern * (0.1f + split * split * (0.36f + 10.7f * thin_2 * thin_2) * (0.25f + 0.75f * leak)) + eye_1
                * (1.16f + 6.2f * filaments));
            if (rift_1 > 0.007f) {
                facing_5 = origin + *d_11 * 1025f;
                scud_3 = vec3<f32>(dot(facing_5.xz, vec2<f32>(0.73f, -0.68f)) * 0.016f, (facing_5.y - 0.34f * dot(facing_5.xz,
                    vec2<f32>(0.73f, -0.68f))) * 0.026f, dot(facing_5.xz, vec2<f32>(0.68f, 0.73f)) * 0.014f)
                    - vec3<f32>(unnamed.uCloudOff.x * 0.89f, 0f, unnamed.uCloudOff.y * 0.78f);
                bankCloudShapeP8 = scud_3 * 0.53f + vec3<f32>(2.4f, 4.6f, -6f);
                let bankCloudShapeSample8 = bankCloudShape(&bankCloudShapeP8);
                curlFront = bankCloudShapeSample8;
                scud_3 = scud_3 + vec3<f32>(1.31f, -1.56f, 0.86f) * curlFront;
                bankCloudShapeP9 = scud_3;
                let bankCloudShapeSample9 = bankCloudShape(&bankCloudShapeP9);
                front_2 = bankCloudShapeSample9;
                bankNoiseP7 = scud_3 * 7.3f + vec3<f32>(curlFront * 2.3f, front_2 * 2.5f, fold_1);
                let bankNoiseSample7 = bankNoise(&bankNoiseP7);
                spall = bankNoiseSample7;
                tuft_3 = 0.77f * front_2 + 0.17f * spall + 0.06f * grit;
                mass_6 = smoothstep(0.455f, 0.579f, tuft_3);
                lip_1 = exp(-((tuft_3 - 0.472f) / 0.032f) * ((tuft_3 - 0.472f) / 0.032f));
                flicker = smoothstep(0.23f, 0.69f, spall * 0.57f + fold_1 * 0.26f + 0.4f * max(rim_7, 0f));
                lining_1 = silver_3 * (0.39f + 0.62f * spall + 0.4f * farCloud + 1.14f * lip_1 * flicker);
                curtain = smoothstep(0.014f, 0.3f, rift_1) * (0.79f * mass_6);
                bed = mix(bed, lining_1, vec3(curtain)) + silver_3 * rift_1 * lip_1 * flicker * 0.81f;
                bed = bed + silver_3 * eastern * (0.94f * (1f - mass_6) + lip_1 * (0.87f + 5.24f * flicker));
                if (inner > 0f) {
                    // Two drifting cloud banks overlap in front of the light. The narrow
                    // gaps show silver when their thinner lips face the open water.
                    swirled = scud_3 * 2.71f + vec3<f32>(fold_1, front_2, curlFront) * 2.7f;
                    bankCloudShapeP10 = swirled + vec3<f32>(3.1f, -6f, 1.2f);
                    let bankCloudShapeSample10 = bankCloudShape(&bankCloudShapeP10);
                    fleece = bankCloudShapeSample10;
                    bankNoiseP8 = swirled * 7.3f + vec3<f32>(2.2f * spall, 1.2f * fleece, fold_1);
                    let bankNoiseSample8 = bankNoise(&bankNoiseP8);
                    tooth = bankNoiseSample8;
                    leeLobe = 3.8f * (near - 0.5f) + 2.5f * (farCloud - 0.5f) + 1.08f * (fold_1 - 0.5f);
                    rag = 1.6f * (fleece - 0.5f) + 0.42f * (tooth - 0.5f);
                    // Gaps between two uneven cloud walls taper independently. Extra
                    // optical depth on either side shadows the light behind each opening.
                    westAxis = w.y + 0.75f * leeLobe + rag;
                    westDepth = abs(westAxis) - 0.12f;
                    westLight = exp(-1.9f * w.x * w.x - 3.1f * max(westDepth, 0f));
                    rivulet = e.y + 1.1f * (front_2 - 0.49f) + 0.57f * leeLobe + 1.17f * (fleece - 0.5f) + 0.36f * (tooth - 0.5f);
                    eastLight = exp(-0.95f * e.x * e.x - 2.7f * abs(rivulet));
                    cap = smoothstep(0.34f, 0.64f, 0.55f * farCloud + 0.27f * fold_1 + 0.18f * spall);
                    ruffle = smoothstep(0.29f, 0.7f, 0.43f * front_2 + 0.32f * fleece + 0.25f * spall);
                    westLip = exp(-5.3f * w.x * w.x - 12f * abs(westAxis - 0.1f));
                    silverEdge = exp(-2.3f * e.x * e.x - 14f * abs(rivulet + 0.09f));
                    leeFork = exp(-3.1f * (e.x + 0.28f) * (e.x + 0.28f) - 13f * abs(rivulet - 0.48f + 0.37f * e.x + 1.35f * (spall
                        - 0.5f)));
                    westScatter = exp(-1.51f * (w.x - 0.43f) * (w.x - 0.43f) - 0.91f * (westAxis + 0.18f) * (westAxis + 0.18f));
                    wa = w + vec2<f32>(0.56f * (farCloud - 0.51f) + 0.29f * (spall - 0.49f), 0.75f * (fleece - 0.49f)) - vec2<f32>(-0.03f,
                        0.07f);
                    throat = exp(-12f * dot(wa, wa));
                    ea = e + vec2<f32>(0.42f * (front_2 - 0.49f), 1.2f * (fleece - 0.5f) + 0.4f * (tooth - 0.5f));
                    ridgeA = ea - vec2<f32>(-0.09f, 0.26f);
                    ridgeB = ea - vec2<f32>(0.3f, -0.32f);
                    breaks = exp(-dot(ridgeA, ridgeA * vec2<f32>(13f, 5f))) + 0.81f * exp(-dot(ridgeB, ridgeB * vec2<f32>(27f, 12f)));
                    upwind = smoothstep(0.01f, 0.62f, -w.x + 0.49f * w.y + 0.83f * (farCloud - 0.49f) + 0.42f * (fold_1 - 0.5f));
                    lit_5 = unlit + silver_3 * ((1f - 0.79f * upwind) * (western * (0.02f + 0.17f * ruffle) + westScatter * (0.18f + 1.85f
                        * cap * cap) + westLight * (0.22f + 5.6f * cap) * (0.24f + 0.79f * ruffle) + westLip * (0.6f + 5.5f * cap) * (0.41f
                        + 0.57f * ruffle) + throat * (0.79f + 5f * ruffle)) + eastern * (0.52f + 0.85f * (1f - cap) + 1.04f * ruffle)
                        + eastLight * (0.62f + 15f * cap * cap) + breaks * (1.2f + 6.7f * ruffle) * (0.27f + cap) + (silverEdge + 0.72f
                        * leeFork) * (0.89f + 33f * ruffle * ruffle));
                    // The leading edge of the lower cloud catches the light through
                    // the rift. Its two fine margins shift with the intervening scud.
                    slip = e.x + 0.037f * (front_2 - 0.5f);
                    bend_1 = 0.062f * (1f - smoothstep(0f, 0.085f, abs(slip - 0.207f))) - 0.075f * (1f - smoothstep(0f, 0.048f, abs(slip
                        - 0.296f)));
                    run = e.y - 1.22f * slip + 0.89f + bend_1 + 0.13f * (fleece - 0.5f) + 0.059f * (tooth - 0.5f);
                    span_2 = 1f - smoothstep(0.123f, 0.273f, abs(slip - 0.231f));
                    lipDepth = abs(run);
                    filament_1 = exp(-lipDepth * 41f) + 0.039f * exp(-lipDepth * 8f);
                    branch = exp(-37f * abs(run - 0.19f + 0.82f * (slip - 0.25f) + 0.23f * (fold_1 - 0.5f))) * exp(-pow(abs((slip
                        - 0.126f) / 0.133f), 2f));
                    hole = exp(-pow(abs((e.x - 0.025f) / 0.175f), 2f) - pow(abs((e.y + 0.01f + 0.54f * (fleece - 0.5f)) / 0.32f), 2f));
                    shade_5 = smoothstep(0.048f, 0.22f, lipDepth) * exp(-1.6f * (e.x - 0.34f) * (e.x - 0.34f) - 1.35f * (e.y + 0.39f)
                        * (e.y + 0.39f));
                    lit_5 = mix(lit_5, unlit + silver_3 * 0.35f, vec3(0.68f * shade_5 * (0.57f + 0.57f * ruffle)));
                    lit_5 = lit_5 + silver_3 * (span_2 * (118f * filament_1 + 15f * branch) * (0.53f + 1.5f * cap) * (1f + 1.3f
                        * unnamed.uFlash) + hole * (13f + 18f * ruffle) * (0.46f + 0.77f * (1f - mass_6)));
                    // At the western end of this gap, unlit scud passes in front of
                    // the light. Broken edges show through as the cloud turns in the wind.
                    leeCloud = vec2<f32>((e.x + 0.59f) / 0.35f, (e.y - 0.75f) / 0.98f);
                    shadeLobe = exp(-dot(leeCloud, leeCloud)) * (0.5f + 0.48f * mass_6);
                    shadowed = unlit + silver_3 * (0.14f + 0.58f * fleece + 0.54f * ruffle * (1f - mass_6));
                    lit_5 = mix(lit_5, shadowed, vec3(shadeLobe));
                    bed = mix(bed, lit_5, vec3(inner * smoothstep(0.007f, 0.09f, rift_1)));
                }
            }
            // Skylight diffuses through the thinner, seaward wall beyond the
            // right-hand break. The moving low rolls remain dark in its foreground.
            seaward = vec2<f32>((e.x - 1.52f) / 1.48f, (e.y + 1.42f * e.x - 0.4f) / 2.29f);
            seaGate = inner * smoothstep(0.74f, 1.55f, e.x) * exp(-dot(seaward, seaward));
            if (seaGate > 0.001f) {
                mantle = nearQ * 2.73f + vec3<f32>(fold_1 * 1.83f, near * 1.61f, cloud_4 * 1.15f);
                bankCloudShapeP11 = mantle;
                let bankCloudShapeSample11 = bankCloudShape(&bankCloudShapeP11);
                field = bankCloudShapeSample11;
                bankNoiseP9 = mantle * 7.2f + vec3<f32>(2.6f * field, fold_1, grit);
                let bankNoiseSample9 = bankNoise(&bankNoiseP9);
                torn = bankNoiseSample9;
                lip_2 = smoothstep(0.28f, 0.72f, 0.54f * field + 0.28f * torn + 0.18f * farCloud);
                openAir = 0.42f + 0.51f * (1f - density_4) + 0.65f * lip_2;
                nearOpening = (e.x - 1.38f) / 0.43f;
                bed = bed + silver_3 * seaGate * (0.25f + 0.72f * openAir) * (0.54f + 0.48f * lip_2) * (1f + 1.17f * exp(-nearOpening
                    * nearOpening));
            }
            softDeck = unnamed.uFogCol * mix(0.7f, 0.29f, smoothstep(0.36f, 0.67f, clump)) + silver_3 * eastern * (0.29f + 1.58f * (1f
                - smoothstep(0.34f, 0.6f, farCloud)));
            bed = mix(bed, softDeck, vec3(0.84f * reach_1));
            deck_3 = unnamed.uCoastalBank.z * (1f - unnamed.uSquall.x) * smoothstep(-0.014f, 0.13f, y_5);
            col_3 = mix(col_3, bed, vec3(deck_3 * 0.97f));
            skyT = skyT * (1f - deck_3 * 0.97f);
            clearSun = clearSun * (1f - deck_3 * (0.55f + 0.41f * density_4));
        }
    }
    if (y_5 < 0f) {
        col_3 = mix(col_3, unnamed.uFogCol, vec3(1f - smoothstep(-0.05f, 0f, y_5)));
        skyT = skyT * (1f - 1f - smoothstep(-0.05f, 0f, y_5));
    }
    let uCoastalBank2uValue = unnamed.uCoastalBank.z;
    let y5Value11 = y_5;
    if ((uCoastalBank2uValue > 0.002f) && (y5Value11 < 0.29f)) {
        coast_1 = unnamed.uCoastalBank.z * (1f - smoothstep(0.018f, 0.28f, max(y_5, 0f)));
        let col3Value = col_3;
        bankHorizonD = *d_11;
        let bankHorizonSample = bankHorizon(&bankHorizonD);
        col_3 = mix(col3Value, bankHorizonSample, vec3(coast_1 * 0.91f));
        skyT = skyT * (1f - coast_1 * 0.91f);
    }
    // Parallel curtains under the strait's low cloud deck. Wind shears
    // each shaft away from its base; the fringe dissolves into the cloud.
    if (unnamed.uPassageRain>0.001f && y_5<0.28f) {
        let slope = (*d_11).xz - unnamed.uCloudWind * y_5 * 0.66f;
        let shear = dot(slope,vec2<f32>(0.79f,-0.61f)) + unnamed.uTime * 0.002f;
        var edge = vec3<f32>(shear*5.1f+0.73f,1.3f+y_5*1.7f,0.51f);
        var thread = vec3<f32>(shear*236f+4f*y_5*y_5,3.1f+y_5*4f,0.6f);
        var curl = vec3<f32>(shear*22f,0.6f+y_5*4f,1f);
        let density = bankNoise(&edge) + 0.073f*bankNoise(&thread) + 0.18f*bankNoise(&curl);
        let veil = unnamed.uPassageRain * smoothstep(0.42f,0.84f,density)
            * smoothstep(-0.07f,0.05f,y_5) * (1f-smoothstep(0.07f,0.28f,y_5));
        col_3 = mix(col_3,unnamed.uFogCol*vec3<f32>(0.14f,0.18f,0.31f),0.8f*veil);
        skyT *= 1f - 0.8f*veil;
    }
    // Snow surrounds the camera, in front of even the low coastal clouds.
    let whiteout = smoothstep(.01, .05, unnamed.uFogDen);
    skyT *= 1f - whiteout;
    return mix(col_3, unnamed.uFogCol, whiteout);
}

// Apply the myth-shoal sky last; cloud transmission fades with its coverage.
// The terms that change from one pixel to the next: the moon's and the sun's disks, the stars and the meteors. skyCol
// leaves them out; the view sky draws everything else at half resolution and adds these at full resolution, weighted by
// skyT, which is exact because every layer skyCol puts over them is a mix or a sum.
fn sharpSky(d: vec3<f32>) -> vec3<f32> {
    var col = vec3(0f);
    let y = d.y;
    let md = dot(d, unnamed.uMoonDir);
    if (unnamed.uMoonDisk.x > 0f && md > 0.99978f) {
        let mt = normalize(cross(unnamed.uMoonDir, vec3<f32>(0f, 1f, 0f)));
        let mb = cross(mt, unnamed.uMoonDir);
        let mp = vec2<f32>(dot(d, mt), dot(d, mb)) / vec2(0.0134f);
        let r = length(mp);
        let aa = clamp(unnamed.uPixAngle / 0.0134f, 0.015f, 0.32f);
        let disc = 1f - smoothstep(1f - aa, 1f + aa, r);
        let face = sqrt(max(0f, 1f - r * r));
        var p = mp * 7f + vec2(2.3f);
        let terrain = mp + vec2<f32>(0.07f * fbm3(&p), 0.035f * (1f - face));
        let west = (terrain + vec2<f32>(0.36f, -0.2f)) * vec2<f32>(2.7f, 2.4f);
        let east = (terrain - vec2<f32>(0.25f, 0.04f)) * vec2<f32>(3.6f, 3f);
        let seas = clamp(exp(-dot(west, west)) + 0.85f * exp(-dot(east, east)), 0f, 1f);
        p = mp * 12f + vec2(face * 1.7f);
        let rocks = fbm3(&p);
        let surface = (0.86f - 0.49f * seas + 0.17f * (rocks - 0.45f)) * (0.54f + 0.46f * face);
        col = col + unnamed.uMoonDisk * surface * disc;
    }
    col = col + unnamed.uSunDisk * smoothstep(0.99985f, 0.99993f, dot(d, unnamed.uSunDir));
    if (unnamed.uStars > 0.001f && y > 0f && md < 0.99984f) {
        var ray = d;
        var celestial = celestialRay(&ray);
        let pole = vec3<f32>(0.8216759f, 0.55112404f, 0.14529635f);
        let east = normalize(cross(pole, vec3<f32>(0f, 1f, 0f)));
        let gal = vec3<f32>(dot(celestial, east), dot(celestial, cross(east, pole)), dot(celestial, pole));
        let close = pow(max(0f, md), 14f) * smoothstep(0.001f, 0.04f, unnamed.uMoonCol.x);
        let visible = unnamed.uStars * (1f - 0.91f * close) * smoothstep(0.005f, 0.22f, y);
        var band = exp(-gal.z * gal.z / 0.023f);
        var pixelAngle = unnamed.uPixAngle;
        var altitude = y;
        let regionalWeather = (1f - unnamed.uSquall.x) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
        col = col + starField(&celestial, &pixelAngle, &band, &altitude) * visible * (1f + 0.23f * unnamed.uSeaRegion.z * regionalWeather);
    }
    if (y > 0.02f) {
        var ray = d;
        col = col + meteorLight(&ray) * smoothstep(0.02f, 0.15f, y);
    }
    return col;
}

// The shoal sky over the plain one. skyCol has this single call site: a GPU compiler inlines every call, and skyCol is
// most of this shader, so a second call doubled its compile time (#611).
fn skyOverShoals(d: ptr<function, vec3<f32>>) -> vec3<f32> {
    var strength = 0f;
    if richSky {
        strength = unnamed.uMythBank.x;
    }
    var front = vec3(0f);
    if (strength > 0.0001f) {
        var shoalD = *d;
        front = mythShoalSky(&shoalD);
        if (strength >= 0.9999f) {
            clearSun = 0f;
            skyT = 0f;
            return front;
        }
    }
    var skyD = *d;
    var withClouds = true;
    let base = skyCol(&skyD, &withClouds);
    if (strength <= 0.0001f) {
        return base;
    }
    clearSun = clearSun * (1f - strength);
    skyT = skyT * (1f - strength);
    return mix(base, front, vec3(strength));
}

// The camera ray. uSkyLayer 0: the whole sky. 1: all but sharpSky's terms, with their weight in alpha (the half-resolution
// pass). 2: sharpSky's terms alone, which the draw blends by the destination's alpha.
@fragment
fn main(@location(0) vUv: vec2<f32>, @builtin(position) leanPixel: vec4<f32>) -> @location(0) vec4<f32> {
    if richSky {
    } else {
        if leanDissolveCell(leanPixel.xy) >= unnamed.uLeanShare {
            discard;
        }
    }
    let p = unnamed.uInvVP * vec4<f32>(vUv * 2f - vec2(1f), 1f, 1f);
    var d = normalize(p.xyz / vec3(p.w) - unnamed.uCamPos);
    var base = vec3(0f);
    if (unnamed.uSkyLayer <= 1.5f) {
        clearSun = 1f;
        skyT = 1f;
        base = skyOverShoals(&d);
        if (unnamed.uSkyLayer > 0.5f) {
            return vec4<f32>(base, skyT);
        }
    }
    // One call site, as for skyCol: layer 2 returns sharpSky alone, layer 0 adds it over the rest.
    let sharp = sharpSky(d);
    if (unnamed.uSkyLayer > 1.5f) {
        return vec4<f32>(sharp, 1f);
    }
    return vec4<f32>(base + skyT * sharp, 1f);
}
//!include lean-dissolve.wgsl
