// Hand-maintained WGSL. Frozen reference: WebGL2 5d56a38.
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

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2)
var uCloudNoise_sampler: sampler;
@group(1) @binding(1)
var uCloudNoise_image: texture_3d<f32>;

// Integer wind axes keep the volume periodic when the floating origin wraps.
fn cloudStreet(cell: vec3f, axis: vec2f) -> f32 {
    let q = vec2f(dot(cell.xy, axis), dot(cell.xy, vec2f(-axis.y, axis.x)));
    return textureSample(uCloudNoise_image, uCloudNoise_sampler,
        vec3f(q * vec2f(1, 5), cell.z) + vec3f(0.31, 0.23, 0.64)).r;
}

fn windStreet(cell: vec3f) -> f32 {
    return mix(cloudStreet(cell, unnamed.uCloudAxes.xy), cloudStreet(cell, unnamed.uCloudAxes.zw),
        unnamed.uCloudWeather.z);
}

fn lightningSource(p: vec3f, optical: f32) -> vec3f {
    let delta = unnamed.uStrike.xyz - p;
    let irradiance = unnamed.uStrike.w / (1.0 + dot(delta, delta) * 0.00000625);
    return vec3f(0.67, 0.79, 1) * irradiance * 2.65 * exp(-max(0.0, optical) * 3.0);
}

fn rainCloudMass(p: vec3f) -> f32 {
    let bulk = textureSample(uCloudNoise_image, uCloudNoise_sampler, p);
    let warp = (bulk.abg - vec3f(0.5)) * 0.30;
    let lobes = textureSample(uCloudNoise_image, uCloudNoise_sampler, p.yzx * 3.0 + warp + vec3f(0.27));
    let fray = textureSample(uCloudNoise_image, uCloudNoise_sampler, p.zxy * 9.0 - warp.zxy * 1.5 + lobes.abg * 0.16);
    let droplets = textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 25.0 + fray.aba * 0.12);
    return bulk.g * 0.43 + bulk.b * 0.14 + lobes.b * 0.23 + fray.b * 0.14 + droplets.g * 0.035 + droplets.b * 0.025;
}

// Accumulate the turbulent deck front to back, stopping at the channel,
// not the sky behind it. Above-deck light passing through is preserved.
fn rainDeck(d: vec3f, stopAt: f32) -> vec4f {
    let y = max(d.y, 0.0);
    let front = mix(1750.0, 920.0, smoothstep(-0.04, 0.68, y)) * (0.84 + 0.16 * unnamed.uCloudBase / 450.0);
    let light = normalize(vec3f(mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, unnamed.uNight), 0.66));
    let facing = clamp(dot(d.xz, light.xy) * 0.5 + 0.5, 0.0, 1.0);
    let key = unnamed.uSunCol + unnamed.uMoonCol;
    let keyTint = key / max(0.001, dot(key, vec3f(0.2126, 0.7152, 0.0722)));
    let silver = mix(vec3f(0.75, 0.82, 0.88), clamp(keyTint, vec3f(0.28), vec3f(1.64)),
        0.38 + 0.34 * facing) * unnamed.uSquall.y;
    var core = (vec3f(0.009, 0.015, 0.021) + unnamed.uHorizon * 0.037) * unnamed.uSquall.y;
    let charge = unnamed.uCloudWeather.y;
    var column = 0.0;
    if (charge > 0.001) {
        let root = vec3f((d.xz * front + unnamed.uCloudOrigin) / 2048.0 - unnamed.uCloudOff * 0.49, d.y * 0.66 + 0.38);
        let eddy = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 0.625);
        let tower = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 1.75 + eddy.abg * 0.24).b;
        column = smoothstep(0.28, 0.71, 0.66 * tower + 0.34 * eddy.g);
    }
    let belly = charge * column;
    core *= mix(vec3f(1), vec3f(0.53, 0.57, 0.67), belly);
    var scattering = vec3f(0);
    var trans = 1.0;
    for (var i = 0; i < 8; i++) {
        let h = (f32(i) + 0.42) / 8.0;
        let travel = front + h * 560.0;
        if (travel > stopAt) { break; }
        let xy = (d.xz * travel + unnamed.uCloudOrigin) / 2048.0 - unnamed.uCloudOff * (0.43 + 0.12 * h);
        var p = vec3f(xy - unnamed.uCloudWind * (h - 0.42) * unnamed.uCloudWeather.x * 0.22,
            (d.y * travel / 1430.0 + 0.10 * h + 0.37) + belly * (0.13 + 0.07 * h));
        p += (textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 0.5 + vec3f(0.18)).abg - vec3f(0.5)) * 0.32;
        let mass = rainCloudMass(p);
        let rim = abs(h - 0.52) * 1.88;
        let threshold = 0.444 + 0.075 * rim * rim + charge * (0.043 - 0.12 * column);
        let optical = max(mass - threshold, 0.0);
        let opacity = 1.0 - exp(-optical * 16.0 / (0.8 + y * 0.35));
        let blocker = rainCloudMass(p + light * 0.076);
        let shade = textureSample(uCloudNoise_image, uCloudNoise_sampler, (p + light * 0.16) * 1.625 + vec3f(0.31)).b;
        let lit = exp(-max(blocker - 0.39, 0.0) * 13.0 - optical * 9.0);
        let rimLight = smoothstep(-0.029, 0.085, mass - blocker);
        let cavity = smoothstep(0.35, 0.68, shade + optical * 0.58);
        let lining = (1.0 - smoothstep(0.026, 0.138, optical)) * rimLight;
        let diffuse = core * (0.86 + 0.73 * h) + silver * (0.030 + 0.041 * rimLight) * (1.0 - 0.64 * cavity);
        var radiance = diffuse + silver * lit * ((0.035 + 0.21 * rimLight + 0.080 * facing) * (1.0 - 0.62 * cavity) + 0.22 * lining);
        radiance *= 1.0 - 0.44 * belly * (1.0 - 0.47 * rimLight);
        if (unnamed.uStrike.w > 0.001 && stopAt > 30000.0) {
            radiance += lightningSource(unnamed.uSkyEye + d * travel, optical);
        }
        scattering += radiance * (trans * opacity);
        trans *= 1.0 - opacity;
        if (trans < 0.008) { break; }
    }
    let upper = vec3f((d.xz * (front + 830.0) + unnamed.uCloudOrigin) / 2048.0 - unnamed.uCloudOff * 0.57, d.y + 0.84);
    let veil = rainCloudMass(upper);
    let upperGap = 1.0 - smoothstep(0.389, 0.552, veil);
    var opening = trans * (0.18 + 0.82 * upperGap);
    let farTuft = textureSample(uCloudNoise_image, uCloudNoise_sampler, upper.zxy * 9.5 + vec3f(0.29)).b;
    let backing = silver * (0.19 + 0.44 * facing) * (0.44 + 0.84 * upperGap + farTuft * 0.26) + unnamed.uHorizon * 0.19;
    var col = scattering + backing * trans;
    col += silver * charge * pow(1.0 - column, 3.0) * (0.052 + 0.13 * facing) * (0.30 + 0.70 * trans);

    // The closer fragments below the shelf may hide the higher sky behind a strike.
    let scudDistance = 795.0 / (0.49 + y);
    let scudPos = (d.xz * scudDistance + unnamed.uCloudOrigin) / 2048.0 - unnamed.uCloudOff * 0.64;
    let low = vec3f(scudPos, 0.62 + d.y * 0.80);
    let lump = textureSample(uCloudNoise_image, uCloudNoise_sampler, low * 1.375 + vec3f(0.17));
    let curls = textureSample(uCloudNoise_image, uCloudNoise_sampler, low.yzx * 4.8125 + lump.abg * 0.23);
    let tufts = textureSample(uCloudNoise_image, uCloudNoise_sampler, low.zxy * 14.1875 + curls.bag * 0.19);
    var scudMass = 0.38 * lump.g + 0.20 * lump.b + 0.28 * curls.b + 0.14 * tufts.g;
    if (unnamed.uCloudWeather.x > 0.002) {
        let lane = vec3f(scudPos / 16.0, low.z * 0.047);
        scudMass += unnamed.uCloudWeather.x * (windStreet(lane) - 0.48) * 0.76;
    }
    let scud = smoothstep(0.488, 0.641, scudMass) * smoothstep(-0.012, 0.095, y);
    let lightward = textureSample(uCloudNoise_image, uCloudNoise_sampler, (low + light * 0.054).yzx * 4.8125 + lump.abg * 0.23).b;
    let relief = clamp(0.41 + 1.47 * (curls.b - lightward) + 0.49 * (tufts.g - 0.5), 0.0, 1.0);
    var lower = core * 1.14 + silver * (0.018 + 0.100 * relief * relief) * (1.0 - 0.56 * smoothstep(0.52, 0.71, scudMass));
    let lip = 1.0 - smoothstep(0.008, 0.070, abs(scudMass - 0.539));
    lower += silver * (0.14 * unnamed.uCloudWeather.x * lip * relief);
    let sheet = smoothstep(0.45, 0.94, unnamed.uCloudWeather.w) * (1.0 - charge);
    let surface = 0.68 * lump.g + 0.23 * curls.g + 0.09 * tufts.g;
    let sheetLight = core * 1.6 + silver * (0.046 + 0.13 * smoothstep(0.31, 0.70, surface) * (0.40 + 0.60 * facing));
    let sheetOpacity = sheet * (0.48 + 0.43 * smoothstep(0.26, 0.73, surface));
    col = mix(col, sheetLight, sheetOpacity);
    opening *= 1.0 - sheetOpacity;
    let lowOpacity = scud * (0.75 + 0.17 * unnamed.uCloudWeather.x);
    if (stopAt <= 30000.0) {
        var veilTrans = trans;
        if (stopAt > front + 830.0) { veilTrans *= 0.18 + 0.82 * upperGap; }
        if (stopAt > scudDistance) { veilTrans *= (1.0 - lowOpacity) * (1.0 - sheetOpacity); }
        return vec4f(0, 0, 0, veilTrans);
    }
    if (unnamed.uStrike.w > 0.001) {
        lower += lightningSource(unnamed.uSkyEye + d * scudDistance, 0.28 * scudMass);
    }
    col = mix(col, lower, lowOpacity);
    opening *= 1.0 - lowOpacity;
    let haze = 1.0 - smoothstep(-0.035, 0.18, y);
    col = mix(col, unnamed.uFogCol * 0.82, haze * 0.62);

    // The two nearby rain curtains move independently. Their lit streaks read
    // through breaks in the distant layer rather than as flat foreground noise.
    if (y < 0.23) {
        let horizontal = normalize(d.xz + vec2f(0.00001));
        for (var j = 0; j < 2; j++) {
            let layer = f32(j);
            let range = mix(4370.0, 2170.0, layer);
            let fallY = y * range;
            let place = (horizontal * range + unnamed.uCloudOrigin - unnamed.uCloudWind * (fallY - 230.0) * 0.64) / 2048.0;
            let rain = vec3f(place - unnamed.uCloudOff * (0.40 + 0.17 * layer), 0.23 + 0.14 * layer + fallY / 9700.0);
            let bulky = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain);
            let threads = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain * 5.0 + bulky.gab * 0.21).g;
            let band = smoothstep(0.31, 0.73, 0.73 * bulky.g + 0.27 * threads);
            let base = mix(180.0, 620.0, bulky.a);
            let veilOpacity = (1.0 - smoothstep(base * 0.5, base + 130.0, fallY)) * band * (0.28 + 0.16 * layer);
            let exposed = upperGap * (0.18 + 0.82 * opening) * (0.23 + 0.77 * facing * facing);
            let waterLight = unnamed.uFogCol * (0.44 + 0.28 * threads + 0.19 * (1.0 - layer))
                + silver * exposed * (0.08 + 0.52 * threads) * (1.0 - 0.51 * layer);
            col = mix(col, waterLight, veilOpacity);
        }
    }
    return vec4f(col, opening);
}

@fragment
fn main(@location(0) vPosition: vec3<f32>, @location(1) vAcross: f32, @location(2) @interpolate(flat) vWeight: f32) -> @location(0) vec4<f32> {
    let fromEye = vPosition - unnamed.uSkyEye;
    let travel = length(fromEye);
    let ray = fromEye / max(travel, 0.01);
    var trans = 1.0;
    if (unnamed.uSquall.x > 0.001) {
        trans = mix(1.0, rainDeck(ray, travel).a, unnamed.uSquall.x);
    }
    let air = exp(-travel * (0.00012 + 0.00060 * unnamed.uSkyFog));
    let core = exp(-8.0 * vAcross * vAcross);
    let bloom = 1.0 - smoothstep(0.23, 1.0, abs(vAcross));
    let field = vWeight * trans * air;
    let emission = unnamed.uStrike.w * field * (9.5 * core + 1.1 * bloom);
    return vec4f(vec3f(0.77, 0.86, 1) * emission, clamp(field * (core + 0.18 * bloom), 0.0, 1.0));
}
