// Hand-maintained ocean surface shading.
// Frozen GLSL: 5d56a38, ocean.frag; first native WebGPU reference: f83c785.
// Uniform names, order and 16-byte Padded_* array strides are reflected by src/render/gpu.js.
diagnostic(off, derivative_uniformity);
struct Padded_f32 {
    value: vec4<f32>,
}

struct Padded_vec2_f32 {
    value: vec4<f32>,
}

struct Padded_i32 {
    value: vec4<i32>,
}

struct SternTrack {
    offset: vec2<f32>,
    aft: vec2<f32>,
    d2_: f32,
    age: f32,
    speed: f32,
    load: f32,
    tip: f32,
    asym: f32,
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
    uShoreRays: array<vec4<f32>, 2>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uSetBound: f32,
    uPassageWater: vec3<f32>,
    uPassageHull: vec3<f32>,
    uPassageFront: array<vec4<f32>, 6>,
    uPassageAxis: array<Padded_vec2_f32, 6>,
    uStormSwell: array<vec4<f32>, 2>,
    uWaistRise: f32,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uBoatPos: vec3<f32>,
    uBowHead: vec4<f32>,
    uAftTaper: f32,
    uSternHead: vec2<f32>,
    uLightVP: mat4x4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uWorksReady: f32,
    uWorksTexel: f32,
    uWorksDepth: f32,
    uSeaImage: f32,
    uSeaArea: array<vec4<f32>, 4>,
    uFarSeaArea: array<vec4<f32>, 4>,
    uSeaShape: array<vec4<f32>, 8>,
    uInkBasin: vec4<f32>,
    uCamPos: vec3<f32>,
    uWaterCol: vec3<f32>,
    uSSSCol: vec3<f32>,
    uBioCol: vec3<f32>,
    uLanternPos: vec3<f32>,
    uLanternCol: vec3<f32>,
    uDetail: f32,
    uFoamTh: f32,
    uFoamAmt: f32,
    uStreak: f32,
    uBio: f32,
    uRain: f32,
    uWaveH: f32,
    uRough: f32,
    uMirror: f32,
    uWorldT: f32,
    uTrail: array<vec4<f32>, 40>,
    uTrailBounds: vec4<f32>,
    uTrailFlow: array<vec4<u32>, 10>,
    uTrailN: f32,
    uIslA: array<vec4<f32>, 6>,
    uIslB: array<vec4<f32>, 6>,
    uIslC: array<vec4<f32>, 6>,
    uIslN: f32,
    uShallow: vec3<f32>,
    uSurveyLayer: array<Padded_i32, 6>,
    uSchool: array<vec4<f32>, 6>,
    uWhale: vec4<f32>,
    uHookFish: vec4<f32>,
    uHookHeading: vec4<f32>,
    uWhaleImpact: vec4<f32>,
    uWhaleGlow: f32,
    uSwimmerLight: vec2<f32>,
    uSwimmerArea: vec4<f32>,
    uDaySea: vec3<f32>,
    uWindDir: vec2<f32>,
    uWindTravel: vec2<f32>,
    uGaleSea: vec2<f32>,
    uReflectionVP: mat4x4<f32>,
    uMirrorBlur: vec2<f32>,
    uTempleXZ: vec2<f32>,
    uTempleVis: f32,
    uTrenchDay: f32,
    uElderWeather: f32,
    uCoaming: f32,
    uBridgeDeck: vec4<f32>,
    uBeacon: vec4<f32>,
    uBeaconTurn: vec2<f32>,
    // 1 when the metre and decimetre ripples come from the baked tile (render/passes/ripples.js), whose side is uRippleTile.
    uRippleBake: f32,
    uRippleTile: f32,
}

struct SchoolPoses {
    uSchoolFish: array<vec4<f32>, 60>,
    uSchoolStroke: array<vec4<f32>, 60>,
    uSchoolFlank: array<vec4<f32>, 6>,
    uSchoolBelly: array<vec4<f32>, 6>,
}

var<private> clearSun: f32;
@group(1) @binding(1) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(0) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uWMap_sampler: sampler;
@group(1) @binding(3) 
var uWMap_image: texture_2d<f32>;
@group(1) @binding(6) 
var uCloudNoise_sampler: sampler;
@group(1) @binding(5) 
var uCloudNoise_image: texture_3d<f32>;
@group(1) @binding(8) 
var uShowerLight_sampler: sampler;
@group(1) @binding(7) 
var uShowerLight_image: texture_2d_array<f32>;
@group(1) @binding(10) 
var uShowerDepth_sampler: sampler;
@group(1) @binding(9) 
var uShowerDepth_image: texture_2d_array<f32>;
@group(1) @binding(12) 
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(11) 
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(21) 
var uWaveDetail_sampler: sampler;
@group(1) @binding(20) 
var uWaveDetail_image: texture_2d<f32>;
@group(1) @binding(19) 
var uSeaFilm_sampler: sampler;
@group(1) @binding(18) 
var uSeaFilm_image: texture_2d<f32>;
var<private> vWorld_1: vec3<f32>;
var<private> vXZ_1: vec2<f32>;
var<private> vH_1: f32;
var<private> vWindPuff_1: f32;
var<private> vShoreSwell_1: vec3<f32>;
var<private> vSetSlope_1: vec2<f32>;
var<private> vPassageFace_1: vec3<f32>;
@group(1) @binding(14) 
var uShoreSurvey_sampler: sampler;
@group(1) @binding(13) 
var uShoreSurvey_image: texture_2d_array<f32>;
var<private> vPastCompression_1: vec2<f32>;
@group(1) @binding(23) 
var uSceneReflection_sampler: sampler;
@group(1) @binding(22) 
var uSceneReflection_image: texture_2d<f32>;
@group(1) @binding(15) 
var<uniform> unnamed_1: SchoolPoses;
var<private> o_1: vec4<f32>;
@group(1) @binding(24)
var uRippleSlope_image: texture_2d<f32>;
@group(1) @binding(25)
var uRippleSlope_sampler: sampler;
@group(1) @binding(26)
var uRippleCrest_image: texture_2d<f32>;
@group(1) @binding(27)
var uRippleCrest_sampler: sampler;
@group(1) @binding(17) 
var uSwimmerMap_sampler: sampler;
@group(1) @binding(16) 
var uSwimmerMap_image: texture_2d<f32>;

fn lightningIrradiance(delta: vec3<f32>) -> f32 {
    return unnamed.uStrike[3u] / (1f + dot(delta, delta) * 0.00000625f);
}

fn lightningDelta(p: vec3<f32>) -> vec3<f32> {
    return unnamed.uStrike.xyz - p;
}

fn lightningSource(p: vec3<f32>, optical: f32) -> vec3<f32> {
    let lightningIrradianceDelta = lightningDelta(p);
    let spread: f32 = lightningIrradiance(lightningIrradianceDelta);
    return vec3<f32>(0.67f, 0.79f, 1f) * spread * 2.65f * exp(-max(0f, optical) * 3f);
}

// The rain atlas stores the two sides of a moving front separately; sample the original layers before interpolating.
fn blendShowerLayers(atlas_image: texture_2d_array<f32>, atlas_sampler: sampler, uv: vec2<f32>, amount: f32) -> vec4<f32> {
    if (amount <= 0f) {
        return textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y, 0f).x, vec3<f32>(uv.x, uv.y, 0f).y),
            i32(vec3<f32>(uv.x, uv.y, 0f).z), 0f);
    }
    if (amount >= 1f) {
        return textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y, 1f).x, vec3<f32>(uv.x, uv.y, 1f).y),
            i32(vec3<f32>(uv.x, uv.y, 1f).z), 0f);
    }
    let textureSampleLevelValue = textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y, 0f).x, vec3<f32>(uv.x,
        uv.y, 0f).y), i32(vec3<f32>(uv.x, uv.y, 0f).z), 0f);
    return mix(textureSampleLevelValue, textureSampleLevel(atlas_image, atlas_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y, 1f).x,
        vec3<f32>(uv.x, uv.y, 1f).y), i32(vec3<f32>(uv.x, uv.y, 1f).z), 0f), vec4(amount));
}

fn sampleShowerAtlas(atlas_image: texture_2d_array<f32>, atlas_sampler: sampler, uv: vec2<f32>) -> vec4<f32> {
    let x: f32 = uv[0u] * 1536f - 0.5f;
    let left: i32 = i32(floor(x));
    let right: i32 = left + 1i;
    let leftValue = left + 1536i;
    // Wrap azimuth, including between the final and first strip. Interpolate
    // each neighbour at its own time before filtering across a strip boundary.
    let leftStrip: i32 = (leftValue - i32(floor(f32(leftValue) / f32(1536i))) * 1536i) / 96i;
    let rightValue = right + 1536i;
    let rightStrip: i32 = (rightValue - i32(floor(f32(rightValue) / f32(1536i))) * 1536i) / 96i;
    let a: f32 = unnamed.uShowerBlend[leftStrip].value.x;
    let b: f32 = unnamed.uShowerBlend[rightStrip].value.x;
    if (a == b) {
        return blendShowerLayers(atlas_image, atlas_sampler, uv, a);
    }
    let leftUV: vec2<f32> = vec2<f32>((f32(left) + 0.5f) / 1536f, uv[1u]);
    let rightUV: vec2<f32> = vec2<f32>((f32(right) + 0.5f) / 1536f, uv[1u]);
    let blendShowerLayersSample = blendShowerLayers(atlas_image, atlas_sampler, leftUV, a);
    return mix(blendShowerLayersSample, blendShowerLayers(atlas_image, atlas_sampler, rightUV, b), vec4(fract(x)));
}

fn showerUV(d: vec3<f32>) -> vec2<f32> {
    var azimuthForAtlas: f32;
    if (dot(d.xz, d.xz) > 0.0000001f) {
        azimuthForAtlas = atan2(d[0u], d[2u]);
    } else {
        azimuthForAtlas = 0f;
    }
    let az: f32 = azimuthForAtlas;
    let h: f32 = (asin(clamp(d[1u], -1f, 1f)) - -0.23f) / 1.8007963f;
    return vec2<f32>(az / 6.2831855f + 0.5f, sqrt(max(0f, h)));
}

// Clip the contribution of the rain column at the first actual surface hit, not at the end of the view ray.
fn offshoreView(d: vec3<f32>, range: f32, fairCover: f32, col: ptr<function, vec3<f32>>, water: ptr<function, f32>) {
    var rainPathFraction: f32;
    var visible: f32 = (1f - unnamed.uWeatherMix[2u]) * (1f - 0.66f * unnamed.uNight) * (1f - unnamed.uSquall[0u]);
    if ((((unnamed.uShowerReady < 0.5f) || (visible < 0.002f)) || (range < unnamed.uNearestShower)) || (d[1u] < -0.22797753f)) {
        return;
    }
    let uv: vec2<f32> = showerUV(d);
    var cloud: vec4<f32> = sampleShowerAtlas(uShowerLight_image, uShowerLight_sampler, uv);
    if (cloud[3u] < 0.001f) {
        return;
    }
    let path: vec4<f32> = sampleShowerAtlas(uShowerDepth_image, uShowerDepth_sampler, uv);
    // The distance channels are premultiplied too, keeping sky gaps from
    // pulling the depth towards the eye at the sides of a fall.
    let distances: vec3<f32> = path.yzw * (16000f / cloud[3u]);
    let first: f32 = distances[0u];
    let centre: f32 = max(first + 1f, distances[1u]);
    let last: f32 = max(centre + 1f, distances[2u]);
    if (range < centre) {
        rainPathFraction = 0.5f * smoothstep(first, centre, range);
    } else {
        rainPathFraction = 0.5f + 0.5f * smoothstep(centre, last, range);
    }
    let fraction: f32 = rainPathFraction;
    let fairRange: f32 = unnamed.uCloudBase / max(0.015f, d[1u]);
    visible = visible * (fraction * (1f - fairCover * smoothstep(0.84f * fairRange, 1.24f * fairRange, centre)));
    if (unnamed.uStrike[3u] > 0.001f) {
        let cloud3uValue = cloud[3u];
        let lightningSourceOptical = 0.32f * cloud[3u];
        let cloudComponents = cloud.xyz + lightningSource(unnamed.uSkyEye + d * min(centre, range), lightningSourceOptical) * cloud3uValue;
        cloud[0u] = cloudComponents.x;
        cloud[1u] = cloudComponents.y;
        cloud[2u] = cloudComponents.z;
    }
    (*col) = *col + (cloud.xyz - *col * cloud[3u]) * visible;
    clearSun = clearSun * (1f - visible * cloud[3u]);
    (*water) = max(*water, visible * path[0u]);
    return;
}

fn hash13(p3_: ptr<function, vec3<f32>>) -> f32 {
    (*p3_) = fract(*p3_ * 0.1031f);
    (*p3_) = *p3_ + vec3(dot(*p3_, (*p3_).zyx + vec3(31.32f)));
    return fract(((*p3_)[0u] + (*p3_)[1u]) * (*p3_)[2u]);
}

fn bankNoise(p: vec3<f32>) -> f32 {
    let i: vec3<f32> = floor(p);
    var f: vec3<f32> = fract(p);
    f = f * f * (vec3(3f) - f * 2f);
    var hash13P3: vec3<f32> = i;
    let hash13Sample = hash13(&hash13P3);
    var hash13P32: vec3<f32> = i + vec3<f32>(1f, 0f, 0f);
    let hash13Sample2 = hash13(&hash13P32);
    var hash13P33: vec3<f32> = i + vec3<f32>(0f, 1f, 0f);
    let hash13Sample3 = hash13(&hash13P33);
    var hash13P34: vec3<f32> = i + vec3<f32>(1f, 1f, 0f);
    let lo: vec4<f32> = vec4<f32>(hash13Sample, hash13Sample2, hash13Sample3, hash13(&hash13P34));
    var hash13P35: vec3<f32> = i + vec3<f32>(0f, 0f, 1f);
    let hash13Sample4 = hash13(&hash13P35);
    var hash13P36: vec3<f32> = i + vec3<f32>(1f, 0f, 1f);
    let hash13Sample5 = hash13(&hash13P36);
    var hash13P37: vec3<f32> = i + vec3<f32>(0f, 1f, 1f);
    let hash13Sample6 = hash13(&hash13P37);
    var hash13P38: vec3<f32> = i + vec3(1f);
    let hi: vec4<f32> = vec4<f32>(hash13Sample4, hash13Sample5, hash13Sample6, hash13(&hash13P38));
    let v: vec4<f32> = mix(lo, hi, vec4(f[2u]));
    return mix(mix(v[0u], v[1u], f[0u]), mix(v[2u], v[3u], f[0u]), f[1u]);
}

fn bankHorizon(d: vec3<f32>) -> vec3<f32> {
    let rel: vec2<f32> = d.xz * 1250f - unnamed.uCoastalBank.xy;
    let h: f32 = d[1u] * 1250f;
    let q: vec3<f32> = vec3<f32>(rel[0u] * 0.004f, h * 0.019f - rel[0u] * 0.00085f, rel[1u] * 0.005f) - vec3<f32>(unnamed.uCloudOff[0u]
        * 0.36f, 0f, unnamed.uCloudOff[1u] * 0.36f);
    let lee: f32 = bankNoise(q);
    let tear: f32 = bankNoise(q * 2.62f + vec3<f32>(1f, lee * 2.4f, 4f));
    let ripple: f32 = bankNoise(q * 6.3f + vec3<f32>(tear, 3f, 1f));
    let lit: f32 = smoothstep(0.31f, 0.73f, 0.57f * lee + 0.3f * tear + 0.13f * ripple);
    let across: f32 = dot(rel, vec2<f32>(0.727f, -0.687f));
    let fracture: f32 = exp(-((h - 51f - 0.17f * across - 38f * (tear - 0.5f)) / 91f)
        * ((h - 51f - 0.17f * across - 38f * (tear - 0.5f)) / 91f));
    let flank: f32 = exp(-((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f)
        * ((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f));
    let scud: f32 = smoothstep(0.27f, 0.79f, 0.69f * lee + 0.31f * tear);
    let iron: vec3<f32> = unnamed.uFogCol * vec3<f32>(0.21f, 0.24f, 0.24f);
    let silver: vec3<f32> = unnamed.uFogCol * vec3<f32>(0.75f, 0.75f, 0.67f);
    return mix(iron, silver, vec3(0.19f + 0.24f * lit + 0.52f * fracture * flank * scud)) + unnamed.uFogCol * 0.34f * unnamed.uFlash;
}

fn bankCloudShape(p: ptr<function, vec3<f32>>) -> f32 {
    var billow: f32 = 0f;
    var weight: f32 = 0.53f;
    for (var i: i32 = 0i; i < 5i; i++) {
        billow = billow + weight * bankNoise(*p);
        (*p) = mat3x3<f32>(vec3<f32>(0.8f, 0.6f, 0f), vec3<f32>(-0.48f, 0.64f, 0.6f), vec3<f32>(0.36f, -0.48f, 0.8f)) * *p * 2.08f
            + vec3<f32>(5.2f, 1.7f, 7.3f);
        weight = weight * 0.49f;
    }
    return billow;
}

fn showerBow(sd: f32, y: f32, rainWater: f32) -> vec3<f32> {
    if (((unnamed.uRainbow > 0.001f) && (rainWater > 0.001f)) && (y > 0f)) {
        let angle: f32 = degrees(acos(clamp(-sd, -1f, 1f)));
        let spectral: vec3<f32> = (vec3(angle) - vec3<f32>(42.19f, 41.37f, 40.55f)) / vec3<f32>(0.62f, 0.54f, 0.62f);
        let bow: vec3<f32> = exp(spectral * -0.5f * spectral) * vec3<f32>(1f, 0.79f, 0.86f);
        let droplets: f32 = smoothstep(0.1f, 0.58f, rainWater) * smoothstep(0.001f, 0.059f, y);
        return bow * unnamed.uRainbow * droplets * (0.059f + 0.069f * rainWater);
    }
    return vec3<f32>(0f, 0f, 0f);
}

fn cloudStreet(cell: vec3<f32>, axis: vec2<f32>) -> f32 {
    let q: vec2<f32> = vec2<f32>(dot(cell.xy, axis), dot(cell.xy, vec2<f32>(-axis[1u], axis[0u])));
    let qValue = q * vec2<f32>(1f, 5f);
    return textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(qValue.x, qValue.y, cell[2u]) + vec3<f32>(0.31f, 0.23f,
        0.64f)).x;
}

fn windStreet(cell: vec3<f32>) -> f32 {
    let cloudStreetSample = cloudStreet(cell, unnamed.uCloudAxes.xy);
    return mix(cloudStreetSample, cloudStreet(cell, unnamed.uCloudAxes.zw), unnamed.uCloudWeather[2u]);
}

fn rainCloudMass(p: vec3<f32>) -> f32 {
    let bulk: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, p);
    let warp: vec3<f32> = (bulk.wzy - vec3(0.5f)) * 0.3f;
    let lobes: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, p.yzx * 3f + warp + vec3(0.27f));
    let fray: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, p.zxy * 9f - warp.zxy * 1.5f + lobes.wzy * 0.16f);
    let droplets: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 25f + fray.wzw * 0.12f);
    return bulk[1u] * 0.43f + bulk[2u] * 0.14f + lobes[2u] * 0.23f + fray[2u] * 0.14f + droplets[1u] * 0.035f + droplets[2u] * 0.025f;
}

fn rainDeck(d: vec3<f32>, stopAt: f32) -> vec4<f32> {
    let y: f32 = max(d[1u], 0f);
    // A storm also surrounds the viewer horizontally. A curved front gives
    // side-on anvils and scud their vertical span even right at the horizon.
    let front: f32 = mix(1750f, 920f, smoothstep(-0.04f, 0.68f, y)) * (0.84f + 0.16f * unnamed.uCloudBase / 450f);
    let uSunDirValue = mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, vec2(unnamed.uNight));
    let light: vec3<f32> = normalize(vec3<f32>(uSunDirValue.x, uSunDirValue.y, 0.66f));
    let facing: f32 = clamp(dot(d.xz, light.xy) * 0.5f + 0.5f, 0f, 1f);
    let key: vec3<f32> = unnamed.uSunCol + unnamed.uMoonCol;
    let keyTint: vec3<f32> = key / vec3(max(0.001f, dot(key, vec3<f32>(0.2126f, 0.7152f, 0.0722f))));
    let silver: vec3<f32> = mix(vec3<f32>(0.75f, 0.82f, 0.88f), clamp(keyTint, vec3<f32>(0.28f, 0.28f, 0.28f), vec3<f32>(1.64f, 1.64f,
        1.64f)), vec3(0.38f + 0.34f * facing)) * unnamed.uSquall[1u];
    var core: vec3<f32> = (vec3<f32>(0.009f, 0.015f, 0.021f) + unnamed.uHorizon * 0.037f) * unnamed.uSquall[1u];
    let charge: f32 = unnamed.uCloudWeather[1u];
    // Rising columns feed a heavy, scalloped base. The clearer flanks still
    // admit skylight between towers, even when the rain is continuous below.
    var column: f32 = 0f;
    if (charge > 0.001f) {
        let dValue = (d.xz * front + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.49f;
        let root: vec3<f32> = vec3<f32>(dValue.x, dValue.y, d[1u] * 0.66f + 0.38f);
        let eddy: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 0.625f);
        let tower: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 1.75f + eddy.wzy * 0.24f).z;
        column = smoothstep(0.28f, 0.71f, 0.66f * tower + 0.34f * eddy[1u]);
    }
    let belly: f32 = charge * column;
    core = core * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.53f, 0.57f, 0.67f), vec3(belly));
    var scattering: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    var trans: f32 = 1f;
    for (var i: i32 = 0i; i < 8i; i++) {
        let h: f32 = (f32(i) + 0.42f) / 8f;
        let travel: f32 = front + h * 560f;
        if (travel > stopAt) {
            break;
        }
        let dValue2 = (d.xz * travel + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * (0.43f + 0.12f * h);
        var p: vec3<f32> = vec3<f32>(dValue2.x, dValue2.y, d[1u] * travel / 1430f + 0.1f * h + 0.37f);
        let pComponents = p.xy - unnamed.uCloudWind * (h - 0.42f) * unnamed.uCloudWeather[0u] * 0.22f;
        p[0u] = pComponents.x;
        p[1u] = pComponents.y;
        p[2u] = p[2u] + belly * (0.13f + 0.07f * h);
        p = p + (textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 0.5f + vec3(0.18f)).wzy - vec3(0.5f)) * 0.32f;
        let mass: f32 = rainCloudMass(p);
        let rim: f32 = abs(h - 0.52f) * 1.88f;
        let threshold: f32 = 0.444f + 0.075f * rim * rim + charge * (0.043f - 0.12f * column);
        let optical: f32 = max(mass - threshold, 0f);
        let opacity: f32 = 1f - exp(-optical * 16f / (0.8f + y * 0.35f));
        let rainCloudMassP = p + light * 0.076f;
        // Probe towards the light to distinguish lit lobes from dark cavities.
        let blocker: f32 = rainCloudMass(rainCloudMassP);
        let shade: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (p + light * 0.16f) * 1.625f + vec3(0.31f)).z;
        let lit: f32 = exp(-max(blocker - 0.39f, 0f) * 13f - optical * 9f);
        let rimLight: f32 = smoothstep(-0.029f, 0.085f, mass - blocker);
        // A high shelf occludes the hemispherical light over its denser folds.
        // Exposed eddies on the lower face retain a softer blue ambient contour.
        let cavity: f32 = smoothstep(0.35f, 0.68f, shade + optical * 0.58f);
        let lining: f32 = (1f - smoothstep(0.026f, 0.138f, optical)) * rimLight;
        let diffuse: vec3<f32> = core * (0.86f + 0.73f * h) + silver * (0.03f + 0.041f * rimLight) * (1f - 0.64f * cavity);
        var radiance: vec3<f32> = diffuse + silver * lit * ((0.035f + 0.21f * rimLight + 0.08f * facing) * (1f - 0.62f * cavity)
            + 0.22f * lining);
        radiance = radiance * (1f - 0.44f * belly * (1f - 0.47f * rimLight));
        if ((unnamed.uStrike[3u] > 0.001f) && (stopAt > 30000f)) {
            radiance = radiance + lightningSource(unnamed.uSkyEye + d * travel, optical);
        }
        scattering = scattering + radiance * (trans * opacity);
        trans = trans * (1f - opacity);
        if (trans < 0.008f) {
            break;
        }
    }
    let dValue3 = (d.xz * (front + 830f) + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.57f;
    // A higher diffuse veil remains behind breaks in the low deck. Distant
    // texture in the opening keeps transmitted light from clipping to a flat patch.
    let upper: vec3<f32> = vec3<f32>(dValue3.x, dValue3.y, d[1u] + 0.84f);
    let veil: f32 = rainCloudMass(upper);
    let upperGap: f32 = 1f - smoothstep(0.389f, 0.552f, veil);
    var opening: f32 = trans * (0.18f + 0.82f * upperGap);
    let farTuft: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, upper.zxy * 9.5f + vec3(0.29f)).z;
    let backing: vec3<f32> = silver * (0.19f + 0.44f * facing) * (0.44f + 0.84f * upperGap + farTuft * 0.26f) + unnamed.uHorizon * 0.19f;
    var col: vec3<f32> = scattering + backing * trans;
    col = col + silver * charge * pow(1f - column, 3f) * (0.052f + 0.13f * facing) * (0.3f + 0.7f * trans);
    // Fragments below the high shelf occlude its bright breaks at a different
    // height and speed. Their lit flank follows the sun or moon.
    let scudPos: vec2<f32> = (d.xz * (795f / (0.49f + y)) + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.64f;
    let low: vec3<f32> = vec3<f32>(scudPos.x, scudPos.y, 0.62f + d[1u] * 0.8f);
    let lump: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, low * 1.375f + vec3(0.17f));
    let curls: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, low.yzx * 4.8125f + lump.wzy * 0.23f);
    let tufts: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, low.zxy * 14.1875f + curls.zwy * 0.19f);
    var scudMass: f32 = 0.38f * lump[1u] + 0.2f * lump[2u] + 0.28f * curls[2u] + 0.14f * tufts[1u];
    if (unnamed.uCloudWeather[0u] > 0.002f) {
        let scudPosValue = scudPos / vec2(16f);
        let lane: vec3<f32> = vec3<f32>(scudPosValue.x, scudPosValue.y, low[2u] * 0.047f);
        scudMass = scudMass + unnamed.uCloudWeather[0u] * (windStreet(lane) - 0.48f) * 0.76f;
    }
    let scud: f32 = smoothstep(0.488f, 0.641f, scudMass) * smoothstep(-0.012f, 0.095f, y);
    let lightward: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (low + light * 0.054f).yzx * 4.8125f + lump.wzy * 0.23f).z;
    let relief: f32 = clamp(0.41f + 1.47f * (curls[2u] - lightward) + 0.49f * (tufts[1u] - 0.5f), 0f, 1f);
    var lower: vec3<f32> = core * 1.14f + silver * (0.018f + 0.1f * relief * relief) * (1f - 0.56f * smoothstep(0.52f, 0.71f, scudMass));
    let lip: f32 = 1f - smoothstep(0.008f, 0.07f, abs(scudMass - 0.539f));
    lower = lower + silver * (0.14f * unnamed.uCloudWeather[0u] * lip * relief);
    // Persistent rain saturates the lower air and fills the gaps under the
    // cloud base. Thunderheads keep their separate shafts and deeper cavities.
    let sheet: f32 = smoothstep(0.45f, 0.94f, unnamed.uCloudWeather[3u]) * (1f - charge);
    let surface: f32 = 0.68f * lump[1u] + 0.23f * curls[1u] + 0.09f * tufts[1u];
    let sheetLight: vec3<f32> = core * 1.6f + silver * (0.046f + 0.13f * smoothstep(0.31f, 0.7f, surface) * (0.4f + 0.6f * facing));
    let sheetOpacity: f32 = sheet * (0.48f + 0.43f * smoothstep(0.26f, 0.73f, surface));
    col = mix(col, sheetLight, vec3(sheetOpacity));
    opening = opening * (1f - sheetOpacity);
    let lowOpacity: f32 = scud * (0.75f + 0.17f * unnamed.uCloudWeather[0u]);
    let scudDistance: f32 = 795f / (0.49f + y);
    if (stopAt <= 30000f) {
        var veilTrans: f32 = trans;
        if (stopAt > (front + 830f)) {
            veilTrans = veilTrans * (0.18f + 0.82f * upperGap);
        }
        if (stopAt > scudDistance) {
            veilTrans = veilTrans * ((1f - lowOpacity) * (1f - sheetOpacity));
        }
        return vec4<f32>(vec3<f32>(0f, 0f, 0f).x, vec3<f32>(0f, 0f, 0f).y, vec3<f32>(0f, 0f, 0f).z, veilTrans);
    }
    if (unnamed.uStrike[3u] > 0.001f) {
        let lightningSourceOptical = 0.28f * scudMass;
        lower = lower + lightningSource(unnamed.uSkyEye + d * scudDistance, lightningSourceOptical);
    }
    col = mix(col, lower, vec3(lowOpacity));
    opening = opening * (1f - lowOpacity);
    let haze: f32 = 1f - smoothstep(-0.035f, 0.18f, y);
    col = mix(col, unnamed.uFogCol * 0.82f, vec3(haze * 0.62f));
    if (y < 0.23f) {
        let horizontal: vec2<f32> = normalize(d.xz + vec2(0.00001f));
        for (var j: i32 = 0i; j < 2i; j++) {
            let layer: f32 = f32(j);
            let range: f32 = mix(4370f, 2170f, layer);
            let fallY: f32 = y * range;
            let place: vec2<f32> = (horizontal * range + unnamed.uCloudOrigin - unnamed.uCloudWind * (fallY - 230f) * 0.64f) / vec2(2048f);
            let placeValue = place - unnamed.uCloudOff * (0.4f + 0.17f * layer);
            let rain: vec3<f32> = vec3<f32>(placeValue.x, placeValue.y, 0.23f + 0.14f * layer + fallY / 9700f);
            let bulky: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain);
            let threads: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain * 5f + bulky.ywz * 0.21f).y;
            let band: f32 = smoothstep(0.31f, 0.73f, 0.73f * bulky[1u] + 0.27f * threads);
            let base: f32 = mix(180f, 620f, bulky[3u]);
            let veilOpacity: f32 = (1f - smoothstep(base * 0.5f, base + 130f, fallY)) * band * (0.28f + 0.16f * layer);
            // Rain nearer the eye extinguishes the high veil. Across the farther
            // sheet a break in the shelf backlights the fine streaks.
            let exposed: f32 = upperGap * (0.18f + 0.82f * opening) * (0.23f + 0.77f * facing * facing);
            let waterLight: vec3<f32> = unnamed.uFogCol * (0.44f + 0.28f * threads + 0.19f * (1f - layer)) + silver * exposed * (0.08f
                + 0.52f * threads) * (1f - 0.51f * layer);
            col = mix(col, waterLight, vec3(veilOpacity));
        }
    }
    return vec4<f32>(col.x, col.y, col.z, opening);
}

fn hash12(p: vec2<f32>) -> f32 {
    var p3: vec3<f32> = fract(p.xyx * 0.1031f);
    p3 = p3 + vec3(dot(p3, p3.yzx + vec3(33.33f)));
    return fract((p3[0u] + p3[1u]) * p3[2u]);
}

fn vnoise(p: vec2<f32>) -> f32 {
    let i: vec2<f32> = floor(p);
    let f: vec2<f32> = fract(p);
    let u: vec2<f32> = f * f * (vec2(3f) - f * 2f);
    let hash12Sample = hash12(i);
    let hash12Sample2 = hash12(i + vec2<f32>(1f, 0f));
    let hash12Sample3 = hash12(i + vec2<f32>(0f, 1f));
    return mix(mix(hash12Sample, hash12Sample2, u[0u]), mix(hash12Sample3, hash12(i + vec2(1f)), u[0u]), u[1u]);
}

fn fbm3(p: ptr<function, vec2<f32>>) -> f32 {
    var a_1: f32 = 0.5f;
    var s: f32 = 0f;
    for (var i: i32 = 0i; i < 3i; i++) {
        s = s + a_1 * vnoise(*p);
        (*p) = mat2x2<f32>(vec2<f32>(1.6f, 1.2f), vec2<f32>(-1.2f, 1.6f)) * *p + vec2<f32>(3.1f, 1.7f);
        a_1 = a_1 * 0.5f;
    }
    return s;
}

fn cloudBounce(through: f32) -> f32 {
    return sqrt(through) * (1f - through);
}

fn pnoise(p: vec2<f32>, P: vec2<f32>) -> f32 {
    let i: vec2<f32> = floor(p);
    let f: vec2<f32> = fract(p);
    let u: vec2<f32> = f * f * (vec2(3f) - f * 2f);
    let a_2: vec2<f32> = i - floor(i / P) * P;
    let iValue = i + vec2(1f);
    let b: vec2<f32> = iValue - floor(iValue / P) * P;
    let hash12Sample = hash12(a_2);
    let hash12Sample2 = hash12(vec2<f32>(b[0u], a_2[1u]));
    let hash12Sample3 = hash12(vec2<f32>(a_2[0u], b[1u]));
    return mix(mix(hash12Sample, hash12Sample2, u[0u]), mix(hash12Sample3, hash12(b), u[0u]), u[1u]);
}

fn cloudForward(view: vec3<f32>, source: vec3<f32>) -> f32 {
    let alignment: f32 = max(0f, dot(view, source));
    let lobe: f32 = alignment * alignment;
    return lobe * lobe;
}

fn stratusDeck(d: vec3<f32>) -> vec4<f32> {
    let y: f32 = max(d[1u], 0f);
    let uSunDirValue = mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, vec2(unnamed.uNight));
    let toLight: vec3<f32> = normalize(vec3<f32>(uSunDirValue.x, uSunDirValue.y, 0.7f));
    let key: vec3<f32> = unnamed.uSunCol + unnamed.uMoonCol;
    let forward: f32 = cloudForward(d, mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight)));
    let shade: vec3<f32> = unnamed.uAmbTop * 0.16f + unnamed.uHorizon * 0.03f;
    let silver: vec3<f32> = unnamed.uAmbTop * 0.66f + unnamed.uHorizon * 0.44f + key * (0.09f + 0.92f * forward);
    var transmission: f32 = 1f;
    var scatter: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    for (var i: i32 = 0i; i < 4i; i++) {
        let h: f32 = (f32(i) + 0.4f) * 0.25f;
        let range: f32 = (710f + h * 320f) / (0.265f + y * 1.08f);
        var q: vec2<f32> = mat2x2<f32>(vec2<f32>(0.5f, 0.5f), vec2<f32>(-0.5f, 0.5f)) * ((d.xz * range + unnamed.uCloudOrigin)
            / vec2(128f) - unnamed.uCloudOff * (3.8f + 0.23f * h));
        let ang: f32 = h * 0.72f;
        let ca: f32 = cos(ang);
        let sa: f32 = sin(ang);
        let qValue = q / vec2(32f);
        var shear: vec2<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(qValue.x, qValue.y, 0.27f + 0.045f
            * h)).yw - vec2(0.5f);
        shear = mat2x2<f32>(vec2<f32>(ca, -sa), vec2<f32>(sa, ca)) * shear;
        q = q + vec2<f32>(2.6f * shear[0u] + 1.1f * shear[1u], 3.1f * shear[1u] - 1.2f * shear[0u]);
        let pnoiseP = q * 0.75f + vec2<f32>(0.37f, 0.8f);
        let bulk: f32 = pnoise(pnoiseP, vec2<f32>(24f, 24f));
        let r: vec2<f32> = q * vec2<f32>(1.25f, 1.84375f) + vec2<f32>(0.92f, 1.18f) * bulk + vec2<f32>(11.6f, 0.42f * h);
        let rolls: f32 = pnoise(r, vec2<f32>(40f, 59f));
        let t: vec2<f32> = q * vec2<f32>(2.8125f, 3.59375f) + vec2<f32>(1.5f * rolls, 0.9f * bulk) + vec2<f32>(8.2f, 17.4f);
        let tuft: f32 = pnoise(t, vec2<f32>(90f, 115f));
        let pnoiseP2 = q * 7.5f + vec2<f32>(2f * tuft, 1.3f * rolls);
        let fray: f32 = pnoise(pnoiseP2, vec2<f32>(240f, 240f));
        let mass: f32 = 0.44f * bulk + 0.33f * rolls + 0.17f * tuft + 0.06f * fray;
        let density: f32 = max(0f, mass - (0.392f + 0.045f * abs(h - 0.47f)));
        // The upper veil scatters part of the light left by the rolls. The rest
        // reaches the eye and the angular probe through the same optical path.
        let opacity: f32 = 1f - exp(-density * (10f + 2.8f * h));
        let sun: vec2<f32> = mat2x2<f32>(vec2<f32>(0.5f, 0.5f), vec2<f32>(-0.5f, 0.5f)) * toLight.xy;
        let slope: f32 = rolls - pnoise(r + sun * 0.75f + vec2<f32>(0.13f, -0.03f), vec2<f32>(40f, 59f));
        let smaller: f32 = tuft - pnoise(t + sun * 0.93f + vec2<f32>(0.1f, -0.08f), vec2<f32>(90f, 115f));
        let side: f32 = clamp(0.52f + 1.65f * slope + 0.68f * smaller + 0.26f * (fray - 0.5f), 0f, 1f);
        let through: f32 = exp(-density * (4.4f + 11.5f * (1f - side)));
        let powder: f32 = 1f - exp(-density * 18f);
        let light: f32 = clamp(through * (0.07f + 0.76f * side + 0.15f * h) * (0.52f + 0.48f * powder) + 0.14f * (tuft - 0.49f) + 0.09f
            * (fray - 0.49f), 0f, 1f);
        let bounce: vec3<f32> = (unnamed.uAmbTop * 0.2f + key * 0.14f) * cloudBounce(through) * (0.68f + 0.36f * h);
        scatter = scatter + (mix(shade, silver, vec3(light)) + bounce) * (transmission * opacity);
        transmission = transmission * (1f - opacity);
    }
    var fbm3P: vec2<f32> = d.xz / vec2(0.32f + y) * 1.75f + unnamed.uCloudOff * 0.12f;
    let high: f32 = fbm3(&fbm3P);
    let gap: f32 = smoothstep(0.26f, 0.74f, high);
    let upperPass: f32 = 0.12f + 0.42f * gap;
    let backing: vec3<f32> = mix(unnamed.uAmbTop * 0.5f + unnamed.uHorizon * 0.25f, unnamed.uAmbTop * 0.78f + unnamed.uHorizon * 0.64f,
        vec3(gap));
    let opacity_2: f32 = 1f - transmission * upperPass;
    let deck: vec3<f32> = (scatter + backing * (transmission * (1f - upperPass))) / vec3(max(opacity_2, 0.001f));
    let lift: f32 = smoothstep(-0.016f, 0.148f, y);
    let uFogColValue = mix(unnamed.uFogCol * 0.83f, deck, vec3(lift));
    return vec4<f32>(uFogColValue.x, uFogColValue.y, uFogColValue.z, mix(1f, opacity_2, lift) * smoothstep(-0.015f, 0.028f, y));
}

fn rollClouds(d: vec3<f32>, overcast: f32) -> vec4<f32> {
    let y: f32 = max(d[1u], 0f);
    let front: f32 = 1560f / (0.52f + y);
    let facing: f32 = clamp(0.5f + 0.5f * dot(d, normalize(unnamed.uSunDir + vec3<f32>(0f, 0.04f, 0f))), 0f, 1f);
    let dawnLight: f32 = smoothstep(-0.08f, -0.018f, unnamed.uSunDir[1u]);
    let high: f32 = smoothstep(0.37f, 0.7f, unnamed.uSunDir[1u]);
    let sunUp: f32 = smoothstep(-0.02f, 0.12f, unnamed.uSunDir[1u]);
    let sunTint: vec3<f32> = mix(mix(vec3<f32>(1.04f, 0.58f, 0.45f), vec3<f32>(1.37f, 0.79f, 0.38f), vec3(sunUp)), vec3<f32>(0.85f,
        0.9f, 0.94f), vec3(high));
    // Open cells receive skylight from the sides as well as from above.
    let fill: vec3<f32> = mix(unnamed.uZenith * vec3<f32>(0.89f, 1.06f, 1.12f) + unnamed.uAmbTop * 0.56f, unnamed.uAmbTop
        * vec3<f32>(0.12f, 0.27f, 0.25f), vec3(overcast));
    let sunward: vec3<f32> = normalize(vec3<f32>(unnamed.uSunDir.xz.x, unnamed.uSunDir.xz.y, max(0.28f, unnamed.uSunDir[1u])));
    var trans: f32 = 1f;
    let thin: f32 = sunUp * (1f - overcast);
    var scatter: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    let forward: f32 = cloudForward(d, unnamed.uSunDir);
    for (var i: i32 = 0i; i < 6i; i++) {
        let h: f32 = (f32(i) + 0.42f) / 6f;
        let travel: f32 = front + h * 530f;
        let P: vec2<f32> = (d.xz * travel + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * (0.43f + 0.11f * h);
        var p: vec3<f32> = vec3<f32>(P.x, P.y, d[1u] * travel / 545f + h * 0.1f + 0.37f);
        p = p + (textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 0.5f + vec3(0.18f)).wzy - vec3(0.5f)) * 0.32f;
        let mass: f32 = rainCloudMass(p);
        var threshold: f32 = mix(mix(0.461f, 0.493f, sunUp), 0.424f, overcast) + 0.064f * (h - 0.51f) * (h - 0.51f) * 3.5f;
        if (unnamed.uCloudWeather[0u] > 0.002f) {
            let pValue = P / vec2(16f);
            let lane: vec3<f32> = vec3<f32>(pValue.x, pValue.y, d[1u] * 0.013f + h * 0.022f);
            threshold = threshold + (0.5f - windStreet(lane)) * 0.22f * unnamed.uCloudWeather[0u];
        }
        let optical: f32 = max(mass - threshold, 0f);
        let density: f32 = 1f - exp(-optical * mix(18f, 23f, overcast));
        let rainCloudMassP = p + sunward * 0.075f;
        let blocker: f32 = rainCloudMass(rainCloudMassP);
        let lit: f32 = exp(-max(blocker - 0.38f, 0f) * 14.5f - optical * 7.5f);
        let powder: f32 = 1f - exp(-optical * 22f);
        let rim: f32 = smoothstep(-0.018f, 0.082f, mass - blocker);
        let diffuse: vec3<f32> = fill * mix(0.52f, 1.22f, h) * (0.74f + 0.42f * rim);
        // Single scattering picks out thin sun-facing folds with a silver/gold rim
        // while thicker lower bellies hold deeper atmospheric weight.
        let direct: f32 = lit * (0.035f + 0.68f * rim + 0.42f * forward + thin * (0.2f + 0.36f * rim)) * (0.42f + 0.58f * powder);
        let bounce: f32 = cloudBounce(lit) * (0.28f + 0.13f * h);
        let radiance: vec3<f32> = diffuse + sunTint * (direct + bounce) * dawnLight;
        scatter = scatter + radiance * (trans * density);
        trans = trans * (1f - density);
        if (trans < 0.024f) {
            break;
        }
    }
    let cover: f32 = 1f - trans;
    let cloud: vec3<f32> = scatter / vec3(max(cover, 0.0001f));
    // Diffuse light from the higher thin veil shows between the lower rolls.
    let veilLight: f32 = (0.32f + 0.68f * facing * facing) * (1f - 0.43f * high);
    let veil: vec3<f32> = unnamed.uHorizon * 0.35f + sunTint * (0.24f + 1.22f * veilLight) * dawnLight;
    var deck: vec3<f32> = mix(veil, cloud, vec3(cover));
    let horizon: vec3<f32> = unnamed.uFogCol * 0.79f + sunTint * overcast * (0.038f + 0.15f * trans) * facing * dawnLight;
    deck = mix(deck, horizon, vec3(exp(-y * 14f) * 0.66f));
    let lift: f32 = smoothstep(-0.012f, 0.085f, y);
    deck = mix(deck, unnamed.uAmbTop * 0.48f + unnamed.uHorizon * 0.2f, vec3(0.26f * overcast * high));
    // Even solid overcast keeps some transmission through its thinner upper veil.
    let opacity: f32 = mix(cover * (1f - 0.39f * sunUp), 0.73f + 0.27f * cover, overcast);
    let cloudValue = mix(cloud, deck, vec3(overcast));
    return vec4<f32>(cloudValue.x, cloudValue.y, cloudValue.z, opacity * lift);
}

fn cloudShape(p: vec3<f32>) -> f32 {
    let textureSampleValue = textureSample(uCloudNoise_image, uCloudNoise_sampler, p);
    let textureSampleValue2 = textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 2f + vec3(0.23f));
    let textureSampleValue3 = textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 4f + vec3(0.57f));
    return textureSampleValue.x * 0.55f + textureSampleValue2.x * 0.26f + textureSampleValue3.x * 0.13f
        + textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 8f + vec3(0.81f)).x * 0.06f;
}

fn wmap(P: vec2<f32>) -> vec2<f32> {
    let natural: vec2<f32> = textureSample(uWMap_image, uWMap_sampler, (P + unnamed.uCamMap) / vec2(unnamed.uMapSize) + vec2(0.5f)).xy;
    let reach: f32 = 1f - smoothstep(2500f, 19000f, length(P + unnamed.uWeatherEye.xz));
    return natural * (vec2(1f) - unnamed.uWeatherMix.xz * reach) + unnamed.uWeatherMix.yw * reach;
}

fn fairCumulus(d: vec3<f32>) -> vec4<f32> {
    let eye: vec2<f32> = (unnamed.uCloudOrigin - unnamed.uCloudOff * 1024f) / vec2(2048f);
    let ray: vec3<f32> = normalize(d + vec3<f32>(0f, 0.028f, 0f));
    let base: f32 = unnamed.uCloudBase / 2048f - 0.095f;
    var t: f32 = max(0f, (base - 0.19f) / ray[1u]);
    let end: f32 = min(11.5f, (base + 0.7f) / ray[1u]);
    let signRay: vec2<f32> = sign(ray.xz);
    let stepT: vec2<f32> = vec2(1f) / max(abs(ray.xz), vec2<f32>(0.00001f, 0.00001f));
    var tile: vec2<f32> = floor(eye + ray.xz * t);
    var edgeT: vec2<f32> = mix(vec2<f32>(100000f, 100000f), (tile + step(vec2<f32>(0f, 0f), ray.xz) - eye) * signRay * stepT,
        step(vec2<f32>(0.00001f, 0.00001f), abs(ray.xz)));
    var transmission: f32 = 1f;
    var scatter: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    let forward: f32 = cloudForward(ray, unnamed.uSunDir);
    for (var i: i32 = 0i; i < 12i; i++) {
        if ((t >= end) || (transmission < 0.028f)) {
            break;
        }
        let id: vec2<f32> = tile - floor(tile / vec2(16f)) * vec2(16f);
        let age: f32 = hash12(id + vec2(3.19f));
        let vigor: f32 = hash12(id + vec2(18.43f));
        let axis: vec2<f32> = vec2<f32>(cos(age * 6.2832f), sin(age * 6.2832f));
        let centre: vec2<f32> = tile + vec2(0.5f) + (vec2<f32>(vigor, hash12(id + vec2(83.6f))) - vec2(0.5f)) * 0.14f - eye;
        let weather: vec2<f32> = wmap(centre * 2048f);
        let idValue = (id + vec2(0.5f)) / vec2(16f) + vec2<f32>(0.17f, 0.32f);
        // Neighbouring updrafts share the same 5-10 km moisture area. Only
        // a few reach the inversion; the rest leave narrow, translucent shreds.
        let area: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(idValue.x, idValue.y, 0.3f));
        let moisture: f32 = 0.68f * area[1u] + 0.32f * area[3u];
        let supply: f32 = 0.55f * smoothstep(0.12f, 0.79f, weather[0u]) + 1.17f * (moisture - 0.47f) + 0.52f * age + 0.17f * vigor;
        let grown: f32 = smoothstep(0.405f, 0.855f, supply) * (1f - smoothstep(0.12f, 0.63f, weather[1u]));
        let bound: vec3<f32> = vec3<f32>(centre[0u], base + 0.15f, centre[1u]);
        let miss: vec3<f32> = bound - ray * dot(bound, ray);
        if ((grown > 0.035f) && (dot(miss, miss) < 0.48f)) {
            let tower: f32 = smoothstep(0.6f, 0.96f, 0.71f * grown + 0.36f * vigor);
            let radius: f32 = (0.39f + 0.5f * grown) * (0.75f + 0.25f * age);
            let altitude: f32 = base + 0.015f + 0.16f * age + 0.16f * (moisture - 0.5f) + 0.22f * (1f - tower) * (vigor - 0.5f);
            let side: vec2<f32> = vec2<f32>(-axis[1u], axis[0u]);
            let localCentre: vec2<f32> = vec2<f32>(dot(centre, axis), dot(centre, side));
            let localRay: vec3<f32> = vec3<f32>(dot(ray.xz, axis), ray[1u], dot(ray.xz, side));
            let localSun: vec3<f32> = vec3<f32>(dot(unnamed.uSunDir.xz, axis), unnamed.uSunDir[1u], dot(unnamed.uSunDir.xz, side));
            let centre3_: vec3<f32> = vec3<f32>(localCentre[0u], altitude + 0.05f, localCentre[1u]);
            let section: vec3<f32> = localRay * dot(localRay, centre3_) - centre3_;
            // Sample the wider eddy on a continuous section through the cloud.
            // Its silken outer vapour then has no grazing-angle surface seam.
            let phase: vec3<f32> = vec3<f32>(id[0u] * 0.37f, age, id[1u] * 0.41f);
            let eddy: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, section * 1.68f + phase + vec3(0.27f));
            let drift: vec3<f32> = (eddy.ywz - vec3(0.5f)) * vec3<f32>(0.109f, 0.148f, 0.085f);
            var mass: f32 = -4f;
            var normal: vec3<f32> = vec3<f32>(0f, 0f, 0f);
            var surface: vec3<f32> = vec3<f32>(0f, 0f, 0f);
            for (var j: i32 = 0i; j < 4i; j++) {
                let k: f32 = f32(j);
                let seed: f32 = hash12(id + vec2<f32>(11.7f * k, 19.4f));
                let span: f32 = (k - 1.5f) * (0.16f - 0.025f * tower) * radius;
                let head: f32 = exp(-1.2f * (k - 1.3f - 0.9f * vigor) * (k - 1.3f - 0.9f * vigor));
                let rise: f32 = (0.014f + 0.029f * seed + tower * (0.029f + 0.175f * seed * seed) * (0.3f + 0.7f * head)) * radius;
                let c: vec3<f32> = vec3<f32>(localCentre[0u] + span, altitude + rise * 0.6f + 0.048f * (seed - 0.5f) * (1f - tower),
                    localCentre[1u] + 0.118f * (seed - 0.5f));
                let rad: vec3<f32> = vec3<f32>((0.128f + 0.105f * seed + 0.03f * (1f - tower)) * radius, rise + 0.014f, (0.129f
                    + 0.08f * (1f - seed)) * radius);
                let v: vec3<f32> = localRay / rad;
                let o: vec3<f32> = (drift - c) / rad;
                let along: f32 = -dot(o, v) / dot(v, v);
                let closest: vec3<f32> = o + v * along;
                let body: f32 = 1f - dot(closest, closest);
                let q: vec3<f32> = closest - v * sqrt(max(0f, body) / dot(v, v));
                let n: vec3<f32> = normalize(q / rad + vec3<f32>(0.00001f, 0.00001f, 0.00001f));
                let m: f32 = clamp(0.5f + 1.55f * (body - mass), 0f, 1f);
                mass = mix(mass, body, m) + 0.32f * m * (1f - m);
                normal = mix(normal, n, vec3(m));
                surface = mix(surface, q * rad + c - vec3<f32>(localCentre[0u], altitude, localCentre[1u]), vec3(m));
            }
            if (mass > -0.5f) {
                let uv: vec3<f32> = mix(section, surface, vec3(0.2f)) * 2.45f + phase;
                let curl: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv);
                let tuft: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv.zxy * 3f + curl.zwy * 0.24f);
                let fray: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv.yzx * 8f + tuft.ywz * 0.17f);
                let ragged: f32 = 0.93f * (curl[1u] - 0.5f) + 0.76f * (curl[2u] - 0.5f) + 0.71f * (tuft[2u] - 0.5f) + 0.33f * (fray[2u]
                    - 0.5f);
                let fibres: f32 = 0.7f * (tuft[1u] - 0.53f) + 0.34f * (fray[1u] - 0.51f);
                let density: f32 = mass + ragged + (1f - tower) * (1.28f * fibres - 0.3f);
                let baseLight: f32 = smoothstep(-0.077f, 0.073f, surface[1u] + 0.137f * (curl[1u] - 0.5f) + 0.073f * (tuft[2u] - 0.48f));
                let thin: f32 = mix(0.3f + 0.45f * smoothstep(-0.12f, 0.24f, fibres), 1f, tower);
                var alpha: f32 = (1f - exp(-mix(1.6f, 2.8f, tower) * max(0f, density + 0.18f))) * baseLight * thin;
                alpha = alpha * (smoothstep(0.035f, 0.4f, grown) * (1f - 0.87f * smoothstep(4.8f, 10.3f, length(centre))));
                let relief: f32 = dot(normalize(normal + vec3<f32>(0.00001f, 0.00001f, 0.00001f)), localSun);
                let shadowSample: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (uv + localSun * 0.095f).zxy * 3f
                    + curl.zwy * 0.24f).z;
                let light: f32 = clamp(0.4f + 0.58f * relief + 0.82f * (tuft[2u] - shadowSample) + 0.15f * (fray[2u] - 0.47f), 0f, 1f);
                let upper: f32 = smoothstep(-0.02f, 0.17f, surface[1u]);
                let shade: vec3<f32> = mix(unnamed.uZenith * 0.38f + unnamed.uAmbTop * 0.2f, unnamed.uZenith * 0.26f + unnamed.uAmbTop
                    * 0.44f, vec3(upper));
                let opt: f32 = max(0f, density + 0.18f);
                let through: f32 = exp(-opt * (2.45f - 2.18f * light));
                let powder: f32 = 1f - exp(-opt * 4.2f);
                let rim: f32 = 1f - smoothstep(0.02f, 0.42f, density);
                let direct: f32 = through * (0.045f + 0.76f * pow(light, 1.35f) + 0.08f * upper + rim * (0.06f + 0.56f * forward))
                    * (0.58f + 0.42f * powder);
                var face: vec3<f32> = shade + unnamed.uSunCol * (direct + 0.24f * cloudBounce(through));
                let distanceHaze: f32 = 1f - exp(-length(centre) * 0.072f);
                face = mix(face, unnamed.uHorizon, vec3(distanceHaze));
                scatter = scatter + face * (transmission * alpha);
                transmission = transmission * (1f - alpha);
            }
        }
        if (edgeT[0u] < edgeT[1u]) {
            t = edgeT[0u];
            tile[0u] = tile[0u] + signRay[0u];
            edgeT[0u] = edgeT[0u] + stepT[0u];
        } else {
            t = edgeT[1u];
            tile[1u] = tile[1u] + signRay[1u];
            edgeT[1u] = edgeT[1u] + stepT[1u];
        }
    }
    let scatterValue = scatter / vec3(max(0.0001f, 1f - transmission));
    return vec4<f32>(scatterValue.x, scatterValue.y, scatterValue.z, (1f - transmission) * smoothstep(0.014f, 0.08f, d[1u]));
}

fn cloudLayer(d: vec3<f32>) -> vec4<f32> {
    // Solar heating builds the scattered towers. Rain and the nocturnal
    // stratified layer keep their own cloud field.
    var convection: f32 = smoothstep(0.028f, 0.3f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.14f, 0.55f, unnamed.uSkyFog)) * (1f
        - unnamed.uSquall[0u]) * (1f - unnamed.uStratus);
    var cumulus: vec4<f32> = vec4<f32>(0f, 0f, 0f, 0f);
    if (convection > 0.001f) {
        let rain: f32 = wmap(d.xz * (unnamed.uCloudBase / max(d[1u], 0.13f))).y;
        convection = convection * (1f - smoothstep(0.18f, 0.68f, rain));
        if (convection > 0.001f) {
            cumulus = fairCumulus(d);
        }
        if (convection > 0.999f) {
            return cumulus;
        }
    }
    let ray: vec2<f32> = d.xz / vec2(max(d[1u] + 0.025f, 0.035f));
    let lightDir: vec3<f32> = mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight));
    let facing: f32 = pow(max(dot(d, unnamed.uSunDir), 0f), 7f);
    let moonFacing: f32 = clamp(0.5f + 0.5f * dot(d, unnamed.uMoonDir), 0f, 1f);
    let light: vec3<f32> = unnamed.uSunCol + unnamed.uMoonCol * (0.14f + 0.78f * moonFacing * moonFacing * moonFacing);
    var scatter: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    var transmission: f32 = 1f;
    let clearDay: f32 = smoothstep(-0.15f, 0.1f, unnamed.uSunDir[1u]) * (1f - unnamed.uSquall[0u]) * (1f - unnamed.uStratus);
    var thickness: f32 = mix(mix(105f, 440f, smoothstep(0.07f, 0.42f, d[1u])), mix(205f, 585f, smoothstep(0.09f, 0.5f, d[1u])), clearDay);
    let stable: f32 = (1f - smoothstep(0.035f, 0.26f, length(unnamed.uCloudWind))) * clearDay;
    thickness = thickness * (1f - 0.39f * stable);
    // Intersect a gently curving cloud base at the horizon. Its finite path
    // keeps the distant billows from separating into horizontal sampling bands.
    let slope: f32 = sqrt(d[1u] * d[1u] + 2f * unnamed.uCloudBase / 145000f);
    let baseRange: f32 = 2f * unnamed.uCloudBase / (slope + d[1u]);
    for (var i: i32 = 0i; i < 10i; i++) {
        let h: f32 = (f32(i) + 0.5f) * 0.1f;
        let P: vec2<f32> = mix(ray * (unnamed.uCloudBase + h * thickness), d.xz * (baseRange + h * thickness / slope), vec2(clearDay));
        let weather: vec2<f32> = wmap(P);
        let deck: f32 = smoothstep(0.54f, 0.93f, weather[0u]);
        let wet: f32 = smoothstep(0.18f, 0.92f, weather[1u]);
        let pValue = (P + unnamed.uCloudOrigin) / vec2(1024f) - unnamed.uCloudOff;
        // One advected density field grows from isolated cumulus into a low continuous deck.
        let cell: vec3<f32> = vec3<f32>(pValue.x, pValue.y, h * 0.94f + 3f) / vec3(32f);
        let daylight: f32 = clearDay * (1f - wet);
        let curls: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell.yzx * 25f + vec3(0.45f));
        let fray: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell.zxy * 94f + curls.wzy * 0.12f);
        var street: f32 = 0f;
        if (unnamed.uCloudWeather[0u] > 0.002f) {
            let curlsValue = (curls.wy - vec2(0.5f)) * 0.002f;
            let swept: vec3<f32> = cell + vec3<f32>(curlsValue.x, curlsValue.y, 0f);
            street = (0.5f - windStreet(swept)) * unnamed.uCloudWeather[0u] * (1f - 0.75f * wet);
        }
        // Curl the edge of each cumulus into lobes; the moist updraft fills the
        // core while smaller eddies entrain clear air around its rim.
        let billowCell: vec3<f32> = cell + (curls.ywz - vec3(0.5f)) * (0.018f * daylight);
        var envelope: f32 = cloudShape(billowCell);
        if (stable > 0.002f) {
            // Gentle onshore flow leaves small, separated puffs below the inversion.
            let puff: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell * 2f + vec3<f32>(0.43f, 0.16f, 0.39f)).x;
            envelope = mix(envelope, 0.4f * envelope + 0.6f * puff, stable);
        }
        let lobes: f32 = 0.35f * (curls[2u] - 0.5f) + 0.17f * (fray[2u] - 0.49f) + 0.035f * (fray[0u] - 0.5f);
        let shape: f32 = envelope + daylight * lobes;
        let profile: f32 = abs(h - 0.44f) * 1.9f;
        var threshold: f32 = mix(0.68f, 0.32f, weather[0u]) + 0.12f * profile * profile + 0.93f * street;
        threshold = threshold + (daylight * (1f - deck) * (0.047f + 0.085f * smoothstep(0.48f, 0.86f, h)) + stable * (0.065f + 0.075f
            * profile));
        let depth: f32 = (max(shape - threshold, 0f) + deck * (0.035f + 0.07f * wet) * (1f - h)) * mix(3.3f, 5.2f, wet);
        let opacity: f32 = 1f - exp(-depth * (1f + 0.5f * daylight) / max(d[1u] + 0.12f, 0.19f));
        let towardSun: vec3<f32> = lightDir.xzy * mix(0.47f, 0.87f, daylight) / vec3(32f);
        let sunProbe: f32 = cloudShape(billowCell + towardSun);
        let blocker: f32 = max(sunProbe - threshold, 0f);
        let lighting: f32 = exp(-7f * blocker - 1.3f * depth);
        let underside: f32 = clamp(0.65f + (shape - 0.5f) * 1.75f, 0.29f, 1f);
        var base: vec3<f32> = mix(unnamed.uZenith * 0.56f + unnamed.uAmbTop * 0.08f, unnamed.uAmbTop * 0.69f, vec3(h));
        base = base * (mix(1f, mix(0.24f, 0.74f, underside), deck) * mix(1f, 0.65f, wet));
        var lit: vec3<f32> = base + light * (0.31f + 0.16f * facing) * lighting * (1f - 0.71f * wet);
        if (daylight > 0.001f) {
            // Side lighting resolves rounded sunward tufts over the cooler core.
            let rim: f32 = clamp((shape - threshold) * 5f, 0f, 1f);
            let relief: f32 = clamp(0.45f + 3.9f * (envelope - sunProbe), 0f, 1f);
            let transmissionSun: f32 = exp(-11f * blocker - 1.65f * depth) * (0.34f + 0.87f * relief);
            let sunwardLobe: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (cell + towardSun * 0.18f).yzx * 25f
                + vec3(0.45f)).z;
            let tuft: f32 = clamp(0.82f + 5.2f * (curls[2u] - sunwardLobe) + 2.7f * (fray[2u] - 0.47f), 0.16f, 1.75f);
            let shade: vec3<f32> = mix(unnamed.uZenith * 0.43f + unnamed.uAmbTop * 0.17f, unnamed.uAmbTop * 0.82f,
                vec3(smoothstep(0.16f, 0.85f, h)));
            let direct: vec3<f32> = light * (0.56f + 0.12f * facing) * transmissionSun * tuft;
            lit = mix(lit, shade + direct * (1f - 0.28f * rim), vec3(daylight * (1f - deck)));
        }
        lit = lit + unnamed.uGlowCol * facing * lighting * 0.37f * (1f - 0.78f * wet);
        if (unnamed.uStrike[3u] > 0.001f) {
            let altitude: f32 = unnamed.uCloudBase + h * thickness;
            lit = lit + lightningSource(unnamed.uSkyEye + vec3<f32>(P[0u], altitude, P[1u]), depth * 0.35f);
        }
        scatter = scatter + lit * (transmission * opacity);
        transmission = transmission * (1f - opacity);
        if (transmission < 0.012f) {
            break;
        }
    }
    var alpha: f32 = 1f - transmission;
    let haze: vec3<f32> = mix(unnamed.uZenith, unnamed.uHorizon, vec3(0.78f));
    let cloud: vec3<f32> = mix(scatter / vec3(max(alpha, 0.0001f)), haze, vec3(1f - exp(-0.052f / max(d[1u], 0.01f))));
    let lowDeck: f32 = 1f - smoothstep(420f, 1170f, unnamed.uCloudBase);
    alpha = alpha * smoothstep(0.015f, mix(0.19f, 0.065f, lowDeck), d[1u]);
    if (convection < 0.001f) {
        return vec4<f32>(cloud.x, cloud.y, cloud.z, alpha);
    }
    let cloudValue = cloud * alpha;
    let cumulusValue = cumulus.xyz * cumulus[3u];
    let result: vec4<f32> = mix(vec4<f32>(cloudValue.x, cloudValue.y, cloudValue.z, alpha), vec4<f32>(cumulusValue.x, cumulusValue.y,
        cumulusValue.z, cumulus[3u]), vec4(convection));
    let resultValue = result.xyz / vec3(max(0.0001f, result[3u]));
    return vec4<f32>(resultValue.x, resultValue.y, resultValue.z, result[3u]);
}

fn mirrorCumulus(ray: vec3<f32>) -> vec4<f32> {
    let bearing: vec2<f32> = normalize(ray.xz + vec2(0.000001f));
    let flank: vec2<f32> = vec2<f32>(bearing[1u], -bearing[0u]);
    let sector: f32 = floor(atan2(bearing[0u], bearing[1u]) * 0.7957747f + 0.5f);
    var transmission: f32 = 1f;
    var scatter: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    for (var k: i32 = -1i; k <= 1i; k++) {
        let sectorValue = sector + f32(k);
        let id: f32 = sectorValue - floor(sectorValue / 5f) * 5f;
        let seed: f32 = hash12(vec2<f32>(id, 19.6f));
        let az: f32 = (id - 0.065f + 0.23f * (seed - 0.5f)) * 1.2566371f;
        let axis: vec2<f32> = vec2<f32>(sin(az), cos(az));
        let radius: f32 = mix(1330f, 1790f, hash12(vec2<f32>(id, 31.8f)));
        let center: vec2<f32> = unnamed.uMirrorSkyCenter + axis * (6700f + 1550f * seed) + vec2<f32>(sin(unnamed.uCloudOff[0u] * 0.7f
            + id), cos(unnamed.uCloudOff[1u] * 0.8f + id)) * 180f;
        let range: f32 = dot(center, bearing);
        let across: f32 = -dot(center, flank) / radius;
        if ((range < 2800f) || (abs(across) > 1.65f)) {
            continue;
        }
        let altitude: f32 = ray[1u] / max(length(ray.xz), 0.08f) * range;
        let height: f32 = (altitude - 220f - 115f * seed) / radius;
        if ((height < -0.08f) || (height > 1.67f)) {
            continue;
        }
        var p: vec2<f32> = vec2<f32>(across, height);
        let uv: vec2<f32> = p * vec2<f32>(2.8f, 3.5f) + vec2<f32>(8f * id, 12.6f) - unnamed.uCloudOff * 0.16f;
        var fbm3P: vec2<f32> = uv;
        let rolls: f32 = fbm3(&fbm3P);
        var fbm3P2: vec2<f32> = uv * 4.1f + vec2(rolls * 2.7f);
        let fray: f32 = fbm3(&fbm3P2);
        let grain: f32 = vnoise(uv * 21f + vec2(fray * 3f));
        p = p + vec2<f32>(0.23f * (rolls - 0.48f) + 0.092f * (fray - 0.5f), 0.24f * (rolls - 0.48f) + 0.1f * (fray - 0.5f) + 0.033f
            * (grain - 0.5f));
        var mass: f32 = -4f;
        var relief: f32 = 0f;
        for (var j: i32 = 0i; j < 6i; j++) {
            let n: f32 = f32(j);
            let a_3: f32 = hash12(vec2<f32>(id + 3.8f, n + 7.6f));
            let cx: f32 = (n - 2.5f) * 0.425f + (a_3 - 0.5f) * 0.16f;
            let updraft: f32 = exp(-0.82f * cx * cx) * (0.47f + 0.66f * hash12(vec2<f32>(id + 9.7f, n)));
            let extent: vec2<f32> = vec2<f32>(0.39f + 0.16f * a_3, 0.22f + 0.44f * updraft);
            let q: vec2<f32> = (p - vec2<f32>(cx, 0.12f + 0.46f * updraft)) / extent;
            let body: f32 = 1f - dot(q, q);
            let normal: vec3<f32> = normalize(vec3<f32>(flank[0u] * q[0u], q[1u], flank[1u] * q[0u]) - vec3<f32>(bearing[0u], 0f,
                bearing[1u]) * sqrt(max(0f, body)));
            let merge: f32 = clamp(0.5f + (body - mass) * 1.35f, 0f, 1f);
            mass = mix(mass, body, merge) + 0.37f * merge * (1f - merge);
            relief = mix(relief, dot(normal, unnamed.uSunDir), merge);
        }
        let outer: f32 = mass + 0.37f * (fray - 0.5f) + 0.13f * (grain - 0.5f);
        let alpha: f32 = smoothstep(-0.2f, 0.14f, outer) * smoothstep(-0.04f, 0.13f, height);
        if (alpha < 0.001f) {
            continue;
        }
        let toward: vec2<f32> = vec2<f32>(dot(flank, unnamed.uSunDir.xz), unnamed.uSunDir[1u]);
        var fbm3P3: vec2<f32> = uv + toward * 0.53f;
        let sunward: f32 = fbm3(&fbm3P3);
        let swell: f32 = smoothstep(0.2f, 0.76f, rolls + 0.62f * (fray - 0.45f));
        let volume: f32 = clamp(0.24f + 0.38f * relief + 1.25f * (rolls - sunward) + 0.6f * swell, 0f, 1f);
        let upper: f32 = smoothstep(0.025f, 0.87f, height + 0.49f * (rolls - 0.5f));
        var fbm3P4: vec2<f32> = uv * 4.1f + vec2(rolls * 2.7f) + toward * 0.44f;
        let curlLight: f32 = fray - fbm3(&fbm3P4);
        let rim: f32 = (1f - smoothstep(0f, 0.44f, outer)) * (0.28f + 0.72f * upper);
        let dark: vec3<f32> = (unnamed.uAmbTop * 0.34f + unnamed.uZenith * 0.22f + vec3<f32>(0.035f, 0.031f, 0.028f)) * (0.73f + 0.27f
            * upper);
        let daylight: vec3<f32> = unnamed.uSunCol * (0.018f + 0.46f * volume * volume * (0.12f + 0.88f * upper) * clamp(1f + 1.65f
            * curlLight, 0.48f, 1.48f) + 0.035f * upper + 0.14f * rim);
        let face: vec3<f32> = mix(dark + daylight, unnamed.uHorizon, vec3(0.14f + 0.1f * seed));
        scatter = scatter + face * (transmission * alpha);
        transmission = transmission * (1f - alpha);
    }
    let scatterValue = scatter / vec3(max(1f - transmission, 0.001f));
    return vec4<f32>(scatterValue.x, scatterValue.y, scatterValue.z, 1f - transmission);
}

fn anvilCirrus(ray: vec3<f32>, dusk: f32, side: f32) -> vec4<f32> {
    let phase: vec2<f32> = unnamed.uCloudOrigin * 0.0001917476f;
    let drift: vec2<f32> = vec2<f32>(sin(phase[0u]) + cos(phase[1u]), cos(phase[0u]) - sin(phase[1u])) * 0.18f;
    let wind: vec2<f32> = mat2x2<f32>(vec2<f32>(0.84f, 0.54f), vec2<f32>(-0.54f, 0.84f)) * (ray.xz / vec2(ray[1u] + 0.17f) + drift
        - unnamed.uCloudOff * 0.08f);
    let p: vec2<f32> = wind * 0.83f + vec2<f32>(3.7f, -8.2f);
    var fbm3P: vec2<f32> = p * 0.78f;
    let driftRoll: f32 = fbm3(&fbm3P);
    var fbm3P2: vec2<f32> = p * 1.47f + vec2<f32>(driftRoll, -0.71f * driftRoll);
    let bulk: f32 = fbm3(&fbm3P2);
    let trail: vec2<f32> = p * vec2<f32>(2.7f, 5.6f) + vec2<f32>(0.73f * bulk, 1.25f * driftRoll);
    var fbm3P3: vec2<f32> = trail;
    let curls: f32 = fbm3(&fbm3P3);
    let hairs: f32 = vnoise(trail * vec2<f32>(2.7f, 3.8f) + vec2(1.72f * curls));
    let optical: f32 = 0.47f * bulk + 0.35f * curls + 0.18f * hairs;
    let density: f32 = smoothstep(0.33f, 0.67f, optical);
    let opacity: f32 = density * smoothstep(0.002f, 0.16f, ray[1u]);
    let filament: f32 = smoothstep(0.28f, 0.69f, 0.54f * curls + 0.46f * hairs);
    let exposure: f32 = clamp(0.15f + 0.31f * side + 0.75f * filament - 0.45f * density, 0f, 1f);
    let summer: vec3<f32> = unnamed.uAmbTop * 0.7f + unnamed.uSunCol * (0.14f + 0.26f * exposure);
    let purple: vec3<f32> = vec3<f32>(0.18f, 0.15f, 0.275f);
    let rose: vec3<f32> = vec3<f32>(0.71f, 0.275f, 0.37f);
    let apricot: vec3<f32> = vec3<f32>(1.38f, 0.71f, 0.34f);
    var ember: vec3<f32> = mix(purple, rose, vec3(smoothstep(0.23f, 0.66f, exposure)));
    ember = mix(ember, apricot, vec3(smoothstep(0.51f, 0.89f, exposure + 0.055f * side)));
    let summerValue = mix(summer, ember, vec3(dusk));
    return vec4<f32>(summerValue.x, summerValue.y, summerValue.z, opacity * (0.67f + 0.25f * dusk));
}

fn fbm(p: ptr<function, vec2<f32>>) -> f32 {
    var a_4: f32 = 0.5f;
    var s: f32 = 0f;
    for (var i: i32 = 0i; i < 5i; i++) {
        s = s + a_4 * vnoise(*p);
        (*p) = mat2x2<f32>(vec2<f32>(1.6f, 1.2f), vec2<f32>(-1.2f, 1.6f)) * *p + vec2<f32>(3.1f, 1.7f);
        a_4 = a_4 * 0.5f;
    }
    return s;
}

fn auroralArc(ray: vec3<f32>) -> vec3<f32> {
    let bearing: f32 = atan2(ray[0u], ray[2u] * sign(unnamed.uAurora[0u]));
    let tangent: f32 = ray[1u] / max(0.04f, length(ray.xz));
    var light: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    for (var i: i32 = 0i; i < 2i; i++) {
        let farArc: f32 = f32(i);
        let seed: f32 = farArc * 8.7f;
        let a_5: f32 = bearing + mix(0.22f, -0.56f, farArc) + unnamed.uAurora[3u] * 0.17f;
        let span: f32 = 1f - smoothstep(1.08f, 2f, abs(a_5));
        if (span <= 0f) {
            continue;
        }
        // Field-aligned rays lean together; folds bunch and brighten at the turn.
        let lean: f32 = 0.13f + 0.28f * sin(a_5 * 1.35f + seed);
        let x: f32 = a_5 + tangent * lean + 0.036f * tangent * tangent * sin(5.1f * a_5 + seed) + 0.047f * unnamed.uAurora[1u];
        let bend: f32 = sin(3.6f * x + seed + 0.23f * unnamed.uAurora[2u]);
        let fold: f32 = x + 0.23f * bend + 0.062f * sin(9.7f * x + seed + 0.21f * unnamed.uAurora[1u]);
        let range: f32 = mix(5.05f, 7.9f, farArc) + 1.72f * sin(2.4f * fold + seed) + 0.89f * sin(5.7f * fold + 0.69f + seed) + 0.51f
            * sin(11.4f * fold + 0.45f * seed);
        let height: f32 = tangent * range + 0.00785f * range * range;
        let base: f32 = 1f + 0.038f * sin(15f * fold + seed) + 0.016f * sin(29f * fold + 0.2f * unnamed.uAurora[2u]);
        let h: f32 = height - base;
        if ((h < -0.23f) || (h > 2.25f)) {
            continue;
        }
        let column: f32 = fold * 13f + seed + 0.11f * unnamed.uAurora[1u];
        let fibres: vec4<f32> = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(column * 0.068f, 0.37f + seed * 0.053f,
            0.56f + 0.035f * unnamed.uAurora[2u]));
        let activity: f32 = vnoise(vec2<f32>(a_5 * 3.2f + seed + 0.18f * unnamed.uAurora[1u], 2.6f + 0.22f * unnamed.uAurora[2u]));
        let broad: f32 = (0.29f + 0.83f * smoothstep(0.23f, 0.73f, fibres[1u])) * (0.14f + 1.05f * smoothstep(0.2f, 0.77f, activity));
        let fine: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(column * 0.43f, 0.21f + 0.045f * h, 0.33f
            + 0.011f * unnamed.uAurora[1u])).x;
        let threads: f32 = 0.23f + 0.77f * smoothstep(0.18f, 0.82f, 0.69f * fine + 0.31f * fibres[2u]);
        let hem: f32 = smoothstep(-0.1f, 0.072f, h);
        let rise: f32 = max(h, 0f);
        let crest: f32 = exp2(-rise * (3.3f + 2.8f * fibres[1u]));
        let beam: f32 = exp2(-rise * (1.5f + 2.3f * (1f - fine))) * (1f - smoothstep(0.4f, 1.77f, rise));
        let gathered: f32 = 0.6f + 0.66f * smoothstep(0.15f, 0.89f, -cos(3.6f * x + seed));
        let green: vec3<f32> = mix(vec3<f32>(0.013f, 0.2f, 0.07f), vec3<f32>(0.012f, 0.144f, 0.099f), vec3(farArc)) * crest
            + vec3<f32>(0.018f, 0.087f, 0.056f) * threads * beam;
        // Taller rays lose the green hem and pick up the faint red-violet upper emission.
        let upper: vec3<f32> = vec3<f32>(0.119f, 0.025f, 0.088f) * smoothstep(0.22f, 0.88f, rise) * beam;
        light = light + (green + upper) * hem * broad * (0.37f + 0.8f * threads) * gathered * span * mix(1f, 0.52f, farArc);
    }
    return light * abs(unnamed.uAurora[0u]) * smoothstep(0.008f, 0.075f, ray[1u]);
}

fn galacticLight(p: vec3<f32>) -> vec3<f32> {
    // Both hemispheres see the same galactic plane. The central bulge, the
    // branching dust rift and the finer star clouds use seamless spherical coordinates.
    let bulge: f32 = smoothstep(-0.28f, 0.98f, dot(p.xy, vec2<f32>(0.9465824f, 0.3224621f)));
    let arm: f32 = bankNoise(p * 3.2f + vec3(0.37f));
    let veil: f32 = bankNoise(p.yzx * 11.3f + vec3(arm * 1.34f));
    let wisps: f32 = bankNoise(p.zxy * 34.7f + vec3(veil * 1.43f));
    let lat: f32 = p[2u] + 0.055f * (arm - 0.5f) + 0.019f * (veil - 0.5f);
    let broad: f32 = exp(-lat * lat / mix(0.009f, 0.033f, bulge));
    if (broad < 0.002f) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let spine: f32 = exp(-lat * lat / mix(0.002f, 0.0078f, bulge));
    let fine: f32 = bankNoise(p.yzx * 88f + vec3(1.63f * wisps));
    let grain: f32 = textureSample(uCloudNoise_image, uCloudNoise_sampler, p * 9.6f + vec3(0.19f)).x;
    let lane: f32 = lat + 0.071f * (veil - 0.52f) + 0.036f * (wisps - 0.47f);
    var rift: f32 = exp(-lane * lane / 0.00036f) * (0.19f + 0.45f * veil);
    let fork: f32 = lane - 0.037f * bulge - 0.039f * (arm - 0.45f);
    rift = max(rift, exp(-fork * fork / 0.00013f) * (0.13f + 0.4f * wisps) * bulge);
    let clumps: f32 = smoothstep(0.22f, 0.79f, 0.24f * veil + 0.35f * wisps + 0.41f * fine);
    let haze: vec3<f32> = vec3<f32>(0.012f, 0.019f, 0.032f) * broad * (0.3f + 0.7f * arm);
    let stars: vec3<f32> = mix(vec3<f32>(0.03f, 0.04f, 0.066f), vec3<f32>(0.074f, 0.067f, 0.059f), vec3(bulge)) * spine * (0.18f
        + 0.91f * clumps);
    let dusting: f32 = smoothstep(0.65f, 0.91f, grain) * broad * (0.17f + 0.83f * clumps);
    return (haze + stars + vec3<f32>(0.024f, 0.032f, 0.045f) * dusting) * (0.48f + 0.67f * bulge) * (1f - rift);
}

fn starField(d: vec3<f32>, pixelAngle: f32, band: f32, altitude: f32) -> vec3<f32> {
    var localAtlasLatitudeRows: f32;
    var localBrightnessRankThreshold: f32;
    var localDiffuseBandThreshold: f32;
    var localPointRadius: f32;
    var localStarBrightness: f32;
    // Approximately equal-area cells on the sphere give each star a fixed
    // direction. Integrating its angular footprint keeps tiny stars stable at sea.
    let latitude: f32 = asin(clamp(d[1u], -1f, 1f));
    let lon: f32 = fract(atan2(d[0u], d[2u]) / 6.2831855f + 0.5f);
    var col: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    for (var i: i32 = 0i; i < 3i; i++) {
        if (i == 0i) {
            localAtlasLatitudeRows = 29f;
        } else {
            localAtlasLatitudeRows = select(133f, 66f, (i == 1i));
        }
        let rows: f32 = localAtlasLatitudeRows;
        let row: f32 = clamp(floor((latitude / 3.1415927f + 0.5f) * rows), 0f, rows - 1f);
        let phi: f32 = ((row + 0.5f) / rows - 0.5f) * 3.1415927f;
        let columns: f32 = max(1f, floor(2f * rows * cos(phi) + 0.5f));
        let cell: vec2<f32> = vec2<f32>(floor(lon * columns), row + f32(i) * 179f);
        let mag: f32 = hash12(cell + vec2<f32>(11f, 31f));
        if (i == 0i) {
            localBrightnessRankThreshold = 0.862f;
        } else {
            if (i == 1i) {
                localDiffuseBandThreshold = 0.886f - 0.024f * band;
            } else {
                localDiffuseBandThreshold = 0.931f - 0.088f * band;
            }
            localBrightnessRankThreshold = localDiffuseBandThreshold;
        }
        let threshold: f32 = localBrightnessRankThreshold;
        if (mag <= threshold) {
            continue;
        }
        let rank: f32 = (mag - threshold) / (1f - threshold);
        let hash12Sample = hash12(cell + vec2(4.31f));
        let center: vec2<f32> = vec2(0.15f) + vec2<f32>(hash12Sample, hash12(cell + vec2(74.67f))) * 0.7f;
        var delta: vec2<f32> = vec2<f32>(fract(lon * columns) - center[0u], (latitude / 3.1415927f + 0.5f) * rows - row - center[1u]);
        delta = delta * vec2<f32>(6.2831855f * cos(phi) / columns, 3.1415927f / rows);
        if (i == 0i) {
            localPointRadius = 0.00085f;
        } else {
            localPointRadius = select(0.00036f, 0.00053f, (i == 1i));
        }
        let radius: f32 = localPointRadius * (0.65f + 0.55f * rank);
        let variance: f32 = radius * radius + 0.27f * pixelAngle * pixelAngle;
        let rr: f32 = dot(delta, delta);
        let core: f32 = exp(-0.5f * rr / variance);
        let glow: f32 = exp(-0.074f * rr / variance);
        if (i == 0i) {
            localStarBrightness = 5.6f;
        } else {
            localStarBrightness = select(1.05f, 2.15f, (i == 1i));
        }
        let flux: f32 = localStarBrightness * (0.12f + 0.88f * rank * rank) * radius * radius / variance;
        let warm: f32 = hash12(cell + vec2(38f));
        var tint: vec3<f32> = mix(vec3<f32>(0.78f, 0.87f, 1f), vec3<f32>(1f, 0.85f, 0.71f), vec3(smoothstep(0.42f, 0.9f, warm)));
        tint = mix(tint, vec3<f32>(1f, 0.68f, 0.47f), vec3(smoothstep(0.94f, 0.99f, warm)));
        let twinkle: f32 = 1f + (0.036f + 0.12f * (1f - altitude)) * sin(unnamed.uTime * (1.2f + warm * 2.1f) + mag * 109f);
        col = col + tint * twinkle * flux * (core + 0.023f * rank * glow);
    }
    return col;
}

fn celestialRay(d: vec3<f32>) -> vec3<f32> {
    // Express the local line of sight in the equatorial frame. Its positive Z
    // axis is due north on the horizon at the equator, overhead at the north pole.
    let eq: vec3<f32> = vec3<f32>(d[0u], unnamed.uStarFrame[3u] * d[1u] - unnamed.uStarFrame[2u] * d[2u], unnamed.uStarFrame[2u]
        * d[1u] + unnamed.uStarFrame[3u] * d[2u]);
    return vec3<f32>(eq[0u] * unnamed.uStarFrame[0u] - eq[1u] * unnamed.uStarFrame[1u], eq[0u] * unnamed.uStarFrame[1u] + eq[1u]
        * unnamed.uStarFrame[0u], eq[2u]);
}

fn skyCol(d: vec3<f32>, withSun: bool, withClouds: bool) -> vec3<f32> {
    var localSunDiskPixelAngle: f32;
    let y: f32 = d[1u];
    let yc: f32 = max(y, 0f);
    let sd: f32 = dot(d, unnamed.uSunDir);
    let sdp: f32 = max(sd, 0f);
    let hz2_: vec2<f32> = normalize(d.xz + vec2(0.00001f));
    let sz2_: vec2<f32> = normalize(unnamed.uSunDir.xz + vec2(0.00001f));
    // Float rounding at the antisolar azimuth can otherwise pass a negative base to pow.
    let side: f32 = clamp(dot(hz2_, sz2_) * 0.5f + 0.5f, 0f, 1f);
    let hor: vec3<f32> = mix(unnamed.uHorAnti, unnamed.uHorizon, vec3(pow(side, 1.6f)));
    var col: vec3<f32> = mix(unnamed.uZenith, hor, vec3(exp(-yc * mix(6.2f, 8f, 1f - side))));
    col = col + hor * 0.12f * exp(-yc * 25f);
    let hb: f32 = 0.55f + 0.45f * exp(-yc * 3f);
    col = col + unnamed.uGlowCol * (0.024f * sdp * sdp + 0.18f * pow(sdp, 9f) + 1.1f * pow(sdp, 95f)) * hb;
    let regionalWeather: f32 = (1f - unnamed.uSquall[0u]) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
    // As the sun sets, the Earth's shadow climbs the opposite horizon. The
    // narrow rose belt above it is still lit while the lower air is in shade.
    let shadowPhase: f32 = smoothstep(-0.17f, -0.083f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.005f, 0.071f, unnamed.uSunDir[1u]));
    let antisolar: f32 = shadowPhase * smoothstep(0.28f, 0.94f, 1f - side) * regionalWeather * (1f - unnamed.uCoastalBank[2u]);
    let shadowEdge: f32 = 0.021f + 0.98f * max(0f, -unnamed.uSunDir[1u]);
    let shadow: f32 = 1f - smoothstep(shadowEdge - 0.032f, shadowEdge + 0.052f, yc);
    let shadedAir: vec3<f32> = unnamed.uZenith * vec3<f32>(0.64f, 0.82f, 1.06f) + unnamed.uHorAnti * 0.13f;
    col = mix(col, shadedAir, vec3(0.69f * antisolar * shadow));
    let belt: f32 = (yc - shadowEdge - 0.067f) / 0.079f;
    let beltLight: f32 = min(0.24f, dot(unnamed.uHorizon, vec3<f32>(0.24f, 0.62f, 0.14f)));
    col = col + vec3<f32>(0.28f, 0.092f, 0.128f) * beltLight * antisolar * exp(-belt * belt);
    let region: vec3<f32> = unnamed.uSeaRegion.xyz * regionalWeather;
    let solarDay: f32 = smoothstep(-0.15f, -0.025f, unnamed.uSunDir[1u]);
    let sunset: f32 = solarDay * (1f - smoothstep(0.12f, 0.36f, unnamed.uSunDir[1u])) * smoothstep(-0.34f, 0.37f, unnamed.uSunDir[0u]);
    let md: f32 = dot(d, unnamed.uMoonDir);
    if (unnamed.uMoonDisk[0u] > 0f) {
        // Separate advancing ragged clouds lie between the bright opening and
        // the sailor. Their scales and travel differ from the deeper cloud wall.
        let facing: f32 = clamp(dot(hz2_, normalize(unnamed.uMoonDir.xz)), 0f, 1f);
        col = col * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.19f, 0.29f, 0.24f), vec3<f32>(1.32f, 1.32f, 1.32f), vec3(facing
            * facing)), vec3(unnamed.uNight * smoothstep(0f, 0.18f, unnamed.uMoonDisk[0u])));
        if (withSun && (md > 0.99978f)) {
            let mt: vec3<f32> = normalize(cross(unnamed.uMoonDir, vec3<f32>(0f, 1f, 0f)));
            let mb: vec3<f32> = cross(mt, unnamed.uMoonDir);
            let mp: vec2<f32> = vec2<f32>(dot(d, mt), dot(d, mb)) / vec2(0.0134f);
            let r: f32 = length(mp);
            let aa: f32 = clamp(unnamed.uPixAngle / 0.0134f, 0.015f, 0.32f);
            let disc: f32 = 1f - smoothstep(1f - aa, 1f + aa, r);
            let face: f32 = sqrt(max(0f, 1f - r * r));
            var fbm3P: vec2<f32> = mp * 7f + vec2(2.3f);
            let terrain: vec2<f32> = mp + vec2<f32>(0.07f * fbm3(&fbm3P), 0.035f * (1f - face));
            let west: vec2<f32> = (terrain + vec2<f32>(0.36f, -0.2f)) * vec2<f32>(2.7f, 2.4f);
            let east: vec2<f32> = (terrain - vec2<f32>(0.25f, 0.04f)) * vec2<f32>(3.6f, 3f);
            let seas: f32 = clamp(exp(-dot(west, west)) + 0.85f * exp(-dot(east, east)), 0f, 1f);
            var fbm3P2: vec2<f32> = mp * 12f + vec2(face * 1.7f);
            let rocks: f32 = fbm3(&fbm3P2);
            let surface: f32 = (0.86f - 0.49f * seas + 0.17f * (rocks - 0.45f)) * (0.54f + 0.46f * face);
            col = col + unnamed.uMoonDisk * surface * disc;
        }
        col = col + unnamed.uMoonCol * (0.65f * pow(max(md, 0f), 1650f) + 0.16f * pow(max(md, 0f), 126f));
    }
    if withSun {
        let disk: f32 = smoothstep(0.99985f, 0.99993f, sd);
        col = col + unnamed.uSunDisk * disk;
    }
    if (((withClouds && (unnamed.uStars > 0.001f)) && (y > 0f)) && (md < 0.99984f)) {
        let celestial: vec3<f32> = celestialRay(d);
        let pole: vec3<f32> = vec3<f32>(0.8216759f, 0.55112404f, 0.14529635f);
        let east_1: vec3<f32> = normalize(cross(pole, vec3<f32>(0f, 1f, 0f)));
        let gal: vec3<f32> = vec3<f32>(dot(celestial, east_1), dot(celestial, cross(east_1, pole)), dot(celestial, pole));
        let close: f32 = pow(max(0f, md), 14f) * smoothstep(0.001f, 0.04f, unnamed.uMoonCol[0u]);
        let visible: f32 = unnamed.uStars * (1f - 0.91f * close) * smoothstep(0.005f, 0.22f, y);
        let band: f32 = exp(-gal[2u] * gal[2u] / 0.023f);
        if withSun {
            localSunDiskPixelAngle = unnamed.uPixAngle;
        } else {
            localSunDiskPixelAngle = 0.0123f;
        }
        let pixelAngle: f32 = localSunDiskPixelAngle;
        col = col + starField(celestial, pixelAngle, band, y) * visible * (1f + 0.23f * region[2u]);
        col = col + galacticLight(gal) * visible * (0.71f + 1.34f * region[2u]);
    }
    if ((withClouds && (abs(unnamed.uAurora[0u]) > 0.0001f)) && (y > 0.008f)) {
        col = col + auroralArc(d);
    }
    if ((withClouds && (y > 0f)) && (unnamed.uCirrus > 0.001f)) {
        var cp: vec2<f32> = d.xz / vec2(y + 0.12f);
        cp = mat2x2<f32>(vec2<f32>(0.8f, 0.6f), vec2<f32>(-0.6f, 0.8f)) * cp;
        cp = cp * vec2<f32>(0.25f, 1.8f);
        var fbmP: vec2<f32> = cp * 0.5f - unnamed.uCloudOff * 0.35f + vec2<f32>(7f, 7f);
        let cn: f32 = fbm(&fbmP);
        let ci: f32 = smoothstep(0.48f, 0.85f, cn) * unnamed.uCirrus * smoothstep(0f, 0.15f, y);
        let cc: vec3<f32> = unnamed.uGlowCol * (0.5f + 1.2f * pow(sdp, 3f)) + unnamed.uZenith * 0.6f + unnamed.uSunCol * 0.15f;
        col = mix(col, cc, vec3(ci * 0.7f));
        clearSun = clearSun * (1f - ci * 0.45f);
    }
    let regionalDay: f32 = solarDay * (1f - unnamed.uNight);
    if ((withClouds && ((region[1u] * regionalDay) > 0.001f)) && (y > 0f)) {
        let upper: f32 = smoothstep(0.026f, 0.4f, y) * (0.75f - 0.35f * pow(sdp, 12f));
        col = mix(col, vec3<f32>(0.168f, 0.147f, 0.292f), vec3(region[1u] * sunset * upper));
        let high: vec4<f32> = anvilCirrus(d, sunset, side);
        let weight: f32 = region[1u] * regionalDay * high[3u];
        col = mix(col, high.xyz, vec3(weight));
        clearSun = clearSun * (1f - weight * 0.71f);
    }
    if (((withClouds && ((region[0u] * regionalDay) > 0.001f)) && (y > 0f)) && (y < 0.88f)) {
        let towers: vec4<f32> = mirrorCumulus(d);
        let weight_2: f32 = region[0u] * regionalDay * towers[3u] * smoothstep(0.002f, 0.046f, y);
        col = mix(col, towers.xyz, vec3(weight_2));
        clearSun = clearSun * (1f - weight_2 * 0.88f);
    }
    var fairCover: f32 = 0f;
    var rainWater: f32 = 0f;
    var twilightRolls: f32 = smoothstep(-0.11f, -0.035f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.12f, 0.31f, unnamed.uSunDir[1u]))
        * (1f - smoothstep(0.32f, 0.65f, unnamed.uSkyFog)) * (1f - smoothstep(0.04f, 0.28f, unnamed.uCoastalBank[2u])) * (1f
        - unnamed.uStratus) * (1f - unnamed.uSquall[0u]);
    if (((withClouds && (unnamed.uSquall[0u] < 0.999f)) && (unnamed.uStratus < 0.999f)) && (y > 0f)) {
        twilightRolls = twilightRolls * (1f - region[1u] * sunset);
        var fair: vec4<f32> = vec4<f32>(0f, 0f, 0f, 0f);
        var rolls: vec4<f32> = vec4<f32>(0f, 0f, 0f, 0f);
        if (twilightRolls < 0.999f) {
            fair = cloudLayer(d);
        }
        if (twilightRolls > 0.001f) {
            rolls = rollClouds(d, 0f);
        }
        fair[3u] = fair[3u] * (1f - region[0u] * regionalDay * (0.7f - 0.28f * smoothstep(0.34f, 0.74f, y)));
        fair[3u] = fair[3u] * (1f - region[2u] * unnamed.uNight * (0.81f - 0.61f * smoothstep(0.49f, 0.95f, fair[3u])));
        if ((region[1u] * sunset) > 0.001f) {
            let value: f32 = clamp(dot(fair.xyz, vec3<f32>(0.25f, 0.57f, 0.18f)), 0f, 1f);
            let lit: f32 = clamp(value * (0.72f + 0.51f * side) + 0.1f * side, 0f, 1f);
            let underside: vec3<f32> = mix(vec3<f32>(0.19f, 0.16f, 0.28f), vec3<f32>(0.63f, 0.3f, 0.41f), vec3(smoothstep(0.16f, 0.65f,
                lit)));
            let rim: vec3<f32> = mix(underside, vec3<f32>(1.39f, 0.69f, 0.34f), vec3(smoothstep(0.51f, 0.91f, lit)));
            let fairComponents = mix(fair.xyz, rim, vec3(region[1u] * sunset * 0.84f));
            fair[0u] = fairComponents.x;
            fair[1u] = fairComponents.y;
            fair[2u] = fairComponents.z;
        }
        fairCover = mix(fair[3u], rolls[3u], twilightRolls);
        col = col * (1f - fairCover) + mix(fair.xyz * fair[3u], rolls.xyz * rolls[3u], vec3(twilightRolls));
        clearSun = clearSun * (1f - fairCover);
    }
    if withClouds {
        let offshoreViewFairCover = fairCover;
        var offshoreViewCol: vec3<f32> = col;
        var offshoreViewWater: f32 = rainWater;
        offshoreView(d, 32000f, offshoreViewFairCover, (&offshoreViewCol), (&offshoreViewWater));
        col = offshoreViewCol;
        rainWater = offshoreViewWater;
    }
    if ((withClouds && (unnamed.uStratus > 0.001f)) && (y > -0.015f)) {
        let broken: f32 = smoothstep(-0.11f, -0.03f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.36f, 0.64f, unnamed.uSunDir[1u]));
        var c: vec4<f32> = vec4<f32>(0f, 0f, 0f, 0f);
        if (broken < 0.999f) {
            c = stratusDeck(d);
        }
        if (broken > 0.001f) {
            c = mix(c, rollClouds(d, 1f), vec4(broken));
        }
        let cover: f32 = c[3u] * unnamed.uStratus;
        col = mix(col, c.xyz, vec3(cover));
        clearSun = clearSun * (1f - cover);
        rainWater = rainWater * (1f - cover);
    }
    if ((withClouds && (unnamed.uSquall[0u] > 0.001f)) && (y > -0.025f)) {
        let c_2: vec4<f32> = rainDeck(d, 32000f);
        let k: f32 = unnamed.uSquall[0u] * smoothstep(-0.025f, 0.012f, y);
        col = mix(col, c_2.xyz, vec3(k));
        clearSun = mix(clearSun, c_2[3u], k);
        rainWater = rainWater * (1f - k);
    }
    if withClouds {
        col = col + showerBow(sd, y, rainWater);
    }
    let fh: f32 = unnamed.uSkyFog * exp(-yc * mix(10f, 2.5f, unnamed.uSkyFog)) * (1f - 0.79f * unnamed.uSquall[0u]);
    // Broad forward scattering makes the seaward veil lighter toward its source
    // while dense low fog still erases the horizon in either direction.
    let fogPhase: f32 = mix(pow(sdp, 4f), pow(max(md, 0f), 4f), unnamed.uNight);
    let fogLight: vec3<f32> = unnamed.uFogCol + (unnamed.uSunCol + unnamed.uMoonCol) * fogPhase * 0.29f;
    col = mix(col, fogLight, vec3(clamp(fh, 0f, 1f)));
    if ((unnamed.uPineDawn > 0.001f) && (sdp > 0.6f)) {
        let phase: f32 = 0.34f * pow(sdp, 9f) + 1.12f * pow(sdp, 49f);
        col = col + unnamed.uSunCol * unnamed.uPineDawn * vec3<f32>(1.43f, 0.47f, 0.085f) * phase * exp(-max(0f, yc - 0.055f) * 5f)
            * mix(0.52f, 1f, clearSun);
    }
    if ((withClouds && ((unnamed.uCoastalBank[2u] * (1f - unnamed.uSquall[0u])) > 0.002f)) && (y > -0.014f)) {
        // Two weak seams in the coastal front admit light from above. Both are
        // fixed to the weather cell; their whorled edges advect independently.
        let origin: vec3<f32> = vec3<f32>(-unnamed.uCoastalBank[0u], 0f, -unnamed.uCoastalBank[1u]);
        var q: vec3<f32> = (origin + d * 1430f) * 0.0048f - vec3<f32>(unnamed.uCloudOff[0u], 0f, unnamed.uCloudOff[1u]) * 0.57f;
        var bankCloudShapeP: vec3<f32> = q * 0.67f + vec3<f32>(6f, 2f, -0.6f);
        let curl: f32 = bankCloudShape(&bankCloudShapeP);
        q = q + vec3<f32>(1.02f, -0.79f, 0.71f) * curl;
        var bankCloudShapeP2: vec3<f32> = q;
        let cloud: f32 = bankCloudShape(&bankCloudShapeP2);
        let nearQ: vec3<f32> = (origin + d * 1030f) * 0.0097f + vec3<f32>(3.7f, 1f, -0.8f) + vec3<f32>(0.63f, -0.91f, 0.52f) * curl;
        var bankCloudShapeP3: vec3<f32> = nearQ;
        let near: f32 = bankCloudShape(&bankCloudShapeP3);
        var bankCloudShapeP4: vec3<f32> = q * 4.9f + vec3<f32>(near * 2.7f, -cloud * 2.1f, curl * 1.84f);
        let fold: f32 = bankCloudShape(&bankCloudShapeP4);
        let bankNoiseP = q * 36f + vec3<f32>(near, -curl, fold) * 4.3f;
        let grit: f32 = bankNoise(bankNoiseP);
        var bankCloudShapeP5: vec3<f32> = q * 1.43f + vec3<f32>(-6.1f, 8.3f, 2.4f) + vec3<f32>(fold, -curl, near) * 0.86f;
        let farCloud: f32 = bankCloudShape(&bankCloudShapeP5);
        let clump: f32 = 0.61f * cloud + 0.27f * near + 0.12f * fold;
        // The inner shelf catches light along two eroded breaks in the offshore front.
        let inner: f32 = 1f - smoothstep(735f, 846f, length(unnamed.uCoastalBank.xy));
        let west_1: vec3<f32> = normalize(vec3<f32>(unnamed.uCoastalBank[0u] + mix(-248f, -172f, inner), 170f, unnamed.uCoastalBank[1u]
            + mix(90f, 186f, inner)));
        let reach: f32 = unnamed.uCoastalBank[3u];
        let east_2: vec3<f32> = normalize(vec3<f32>(unnamed.uCoastalBank[0u] - mix(7f, 230f, reach), mix(275f, 258f, reach),
            unnamed.uCoastalBank[1u] + mix(-97f, 135f, reach)));
        let wr: vec3<f32> = normalize(vec3<f32>(-west_1[2u], 0f, west_1[0u]));
        let er: vec3<f32> = normalize(vec3<f32>(-east_2[2u], 0f, east_2[0u]));
        var w: vec2<f32> = vec2<f32>(dot(d, wr), dot(d, normalize(cross(wr, west_1))));
        var e: vec2<f32> = vec2<f32>(dot(d, er), dot(d, normalize(cross(er, east_2))));
        w = vec2<f32>(w[0u] / mix(0.103f, 0.089f, inner), (w[1u] - mix(0.55f, -0.41f, inner) * w[0u]) / mix(0.037f, 0.043f, inner));
        e = vec2<f32>(e[0u] / mix(0.111f, 0.141f, reach), (e[1u] - mix(0.63f, 0.31f, reach) * e[0u]) / mix(0.046f, 0.08f, reach));
        let western: f32 = exp(-dot(w, w));
        let eastern: f32 = exp(-dot(e, e));
        let rift: f32 = max(0.81f * western, eastern);
        let ragged: f32 = (0.6f - near) * 0.12f + (fold - 0.5f) * 0.17f + (grit - 0.5f) * 0.029f;
        let depth: f32 = clump - 0.47f - 0.087f * rift - 0.119f * eastern + ragged;
        let density: f32 = smoothstep(-0.035f, 0.085f, depth);
        let aperture: f32 = 1f - smoothstep(-0.085f, 0.035f, depth);
        var bankCloudShapeP6: vec3<f32> = q + vec3<f32>(-0.19f, 0.2f, 0.07f);
        let rim_6: f32 = clamp(6.6f * (bankCloudShape(&bankCloudShapeP6) - cloud), -0.66f, 0.82f);
        let turbulent: f32 = abs(fold - 0.52f) * 2.2f + abs(grit - 0.53f) * 0.22f;
        let scallop: f32 = smoothstep(-0.125f, -0.017f, depth) * (1f - smoothstep(-0.017f, 0.095f, depth));
        let underside_2: vec3<f32> = mix(unnamed.uFogCol * 0.5f, mix(unnamed.uFogCol * 0.27f, unnamed.uZenith * 0.28f, vec3(0.55f)),
            vec3(density)) * (0.62f + 0.62f * (near + 0.28f * fold) + 0.85f * rim_6);
        let filtered: vec3<f32> = unnamed.uFogCol * (0.75f + 0.4f * turbulent + 0.7f * rim_6 + 1.14f * (farCloud - 0.36f));
        var bed: vec3<f32> = mix(underside_2, filtered, vec3(aperture * 0.72f));
        // Silver light catches the exposed turrets; dense fragments continue
        // through the opening and interrupt the broad skylight.
        let silver: vec3<f32> = unnamed.uFogCol * mix(vec3<f32>(0.96f, 1f, 1.01f), vec3<f32>(1.72f, 1.16f, 0.64f), vec3(reach))
            + unnamed.uSunCol * 0.024f;
        let farDepth: f32 = 0.65f * farCloud + 0.35f * fold + 0.12f * (grit - 0.5f);
        let skylight: f32 = 1f - smoothstep(0.255f, 0.536f, farDepth);
        let turrets: f32 = smoothstep(0.05f, 0.51f, 1.77f * (near - farCloud) + 0.3f * rim_6 + turbulent * 0.67f);
        // The lee of a deep cloud shelf remains dark even above the brine. A
        // narrow, deeply recessed opening lights the edges of only the nearest tufts.
        let lee: f32 = smoothstep(0.1f, 0.39f, d[1u]) * (1f - smoothstep(0.1f, 0.32f, dot(d, wr)));
        bed = bed * mix(0.78f, 0.52f, lee);
        // The opaque roof slopes down from the inland side. Its seams are finer
        // where the offshore opening catches their recessed, wind-frayed edges.
        let roof: f32 = (1f - smoothstep(-0.76f, 0.46f, w[0u] + 0.32f * (fold - 0.5f))) * smoothstep(-1.2f, 0.6f, w[1u]);
        bed = bed * (1f - inner * roof * 0.33f);
        // Thin, wind-torn skin on the dark western shelf. Through gaps in its
        // near surface, skylight reaches the more distant rolls from above.
        let westMouth: f32 = western * smoothstep(-1.12f, -0.42f, w[0u]);
        let scudZone: f32 = inner * (1f - smoothstep(1.25f, 2.4f, w[0u])) * (1f - smoothstep(0.13f, 0.59f, westMouth))
            * smoothstep(0.035f, 0.19f, d[1u]) * smoothstep(0.79f, 0.94f, dot(d, west_1)) * (1f - smoothstep(0.007f, 0.05f, eastern));
        if (scudZone > 0.002f) {
            let layer: vec3<f32> = origin + d * 1090f;
            var p: vec3<f32> = vec3<f32>(dot(layer.xz, vec2<f32>(0.77f, -0.638f)) * 0.014f, layer[1u] * 0.017f - 0.0039f
                * dot(layer.xz, vec2<f32>(0.77f, -0.638f)), dot(layer.xz, vec2<f32>(0.638f, 0.77f)) * 0.014f)
                - vec3<f32>(unnamed.uCloudOff[0u], 0f, unnamed.uCloudOff[1u]) * 1.24f;
            var bankCloudShapeP7: vec3<f32> = p * 0.61f + vec3<f32>(3.8f, 1.6f, -1.1f);
            let core: f32 = bankCloudShape(&bankCloudShapeP7);
            p = p + (vec3<f32>(core, farCloud, near) - vec3(0.5f)) * 0.84f;
            let elevation: f32 = w[1u] - 0.85f * w[0u];
            let skyward: f32 = smoothstep(0.17f, 2.11f, elevation + 0.95f * (core - 0.5f));
            let inland: f32 = 1f - smoothstep(-2.2f, -1.02f, w[0u] + 0.61f * (fold - 0.5f));
            let edgeRay: vec2<f32> = vec2<f32>(w[0u] - 1.08f, elevation - 1.55f) + vec2<f32>(near - 0.48f, core - 0.54f) * 1.83f;
            let lighting: f32 = 0.72f * skyward * inland + 1.2f * exp(-dot(edgeRay, edgeRay * vec2<f32>(3.3f, 0.66f)));
            let march: vec3<f32> = vec3<f32>(dot(d.xz, vec2<f32>(0.77f, -0.638f)), 1.13f * d[1u] - 0.26f * dot(d.xz, vec2<f32>(0.77f,
                -0.638f)), 0.93f * dot(d.xz, vec2<f32>(0.638f, 0.77f))) * 0.3f;
            var trans: f32 = 1f;
            var scatter: f32 = 0f;
            for (var layerIndex: i32 = 0i; layerIndex < 5i; layerIndex++) {
                let cell: vec3<f32> = p * 2.18f + vec3<f32>(2.1f, -1.8f, 3.7f);
                let dome: f32 = bankNoise(cell);
                let erosion: vec3<f32> = cell * 2.67f + vec3<f32>(dome, fold, core) * 1.43f;
                let ripple: f32 = bankNoise(erosion);
                let fray: f32 = bankNoise(erosion * 3.46f + vec3<f32>(ripple, near, dome) * 1.86f);
                // Interlocking lobes carry a soft self-shadow. Erosion distorts
                // their outer skin before the layers are integrated front to back.
                let crest: vec3<f32> = cell * 0.91f + vec3<f32>(0.65f * core, 0.87f * ripple, 0.79f * dome);
                let outer: vec3<f32> = fract(crest + vec3(0.5f)) - vec3(0.5f);
                let innerRoll: vec3<f32> = fract(crest) - vec3(0.5f);
                let da: f32 = dot(outer, outer);
                let db: f32 = dot(innerRoll, innerRoll);
                var normal: vec3<f32> = mix(innerRoll, outer, vec3(smoothstep(-0.06f, 0.06f, db - da)));
                let billow: f32 = 1f - smoothstep(0.23f, 0.58f, sqrt(min(da, db)) + 0.11f * (fray - 0.5f));
                let density_5: f32 = 0.44f * dome + 0.2f * ripple + 0.14f * fray + 0.22f * billow + 0.43f * (core - 0.5f);
                let thickness: f32 = 0.67f * smoothstep(0.41f, 0.58f, density_5);
                let lightPath: f32 = bankNoise(cell + vec3<f32>(0.18f, 0.41f, -0.19f));
                let erosionLight: f32 = bankNoise(erosion + vec3<f32>(0.32f, 0.46f, -0.12f));
                normal = normal * (vec3(1f) - smoothstep(vec3<f32>(0.32f, 0.32f, 0.32f), vec3<f32>(0.49f, 0.49f, 0.49f), abs(normal)));
                let downlight: f32 = dot(normal, vec3<f32>(-0.34f, 0.8f, -0.47f));
                let slope: f32 = clamp(0.3f + 1.84f * (dome - lightPath) + 0.81f * (ripple - erosionLight) + 0.51f * (fray - 0.5f)
                    + 0.68f * downlight, 0f, 1.32f);
                let diffuse: f32 = 0.191f + lighting * (0.085f + 1.41f * slope * slope);
                scatter = scatter + trans * thickness * diffuse;
                trans = trans * (1f - thickness);
                p = p + march;
            }
            let veil: f32 = 0.063f * (1f - smoothstep(-0.95f, -0.25f, w[0u])) * (0.18f + 0.82f * skyward);
            let ash: vec3<f32> = unnamed.uFogCol * (veil + scatter + trans * (0.183f + lighting * 1.76f));
            bed = mix(bed, ash, vec3(scudZone * 0.88f));
        }
        let unlit: vec3<f32> = bed;
        bed = bed + silver * rift * (0.055f + aperture * (0.19f + 4.1f * skylight * skylight) + 1.89f * scallop * turrets);
        let thin: f32 = smoothstep(0.2f, 0.76f, 0.48f - farDepth + aperture * 0.67f + rim_6 * 0.24f);
        let split: f32 = smoothstep(0.19f, 0.72f, aperture + 0.72f * turbulent + 0.18f * rim_6);
        let leak: f32 = smoothstep(0.2f, 0.74f, 1f - 0.74f * farCloud - 0.34f * fold + 0.24f * rim_6);
        let windCut: vec2<f32> = e + vec2<f32>((farCloud - 0.47f) * 0.59f, (fold - 0.49f) * 1.03f);
        let eye: f32 = exp(-dot(windCut, windCut) * 2.35f);
        let filaments: f32 = clamp(0.54f + 2.1f * (near - farCloud) + 0.84f * (turbulent - 0.22f) + 0.4f * rim_6, 0.13f, 1f);
        bed = bed + silver * (eastern * (0.1f + split * split * (0.36f + 10.7f * thin * thin) * (0.25f + 0.75f * leak)) + eye * (1.16f
            + 6.2f * filaments));
        if (rift > 0.007f) {
            let facing_4: vec3<f32> = origin + d * 1025f;
            var scud: vec3<f32> = vec3<f32>(dot(facing_4.xz, vec2<f32>(0.73f, -0.68f)) * 0.016f, (facing_4[1u] - 0.34f
                * dot(facing_4.xz, vec2<f32>(0.73f, -0.68f))) * 0.026f, dot(facing_4.xz, vec2<f32>(0.68f, 0.73f)) * 0.014f)
                - vec3<f32>(unnamed.uCloudOff[0u] * 0.89f, 0f, unnamed.uCloudOff[1u] * 0.78f);
            var bankCloudShapeP8: vec3<f32> = scud * 0.53f + vec3<f32>(2.4f, 4.6f, -6f);
            let curlFront: f32 = bankCloudShape(&bankCloudShapeP8);
            scud = scud + vec3<f32>(1.31f, -1.56f, 0.86f) * curlFront;
            var bankCloudShapeP9: vec3<f32> = scud;
            let front: f32 = bankCloudShape(&bankCloudShapeP9);
            let bankNoiseP2 = scud * 7.3f + vec3<f32>(curlFront * 2.3f, front * 2.5f, fold);
            let spall: f32 = bankNoise(bankNoiseP2);
            let tuft: f32 = 0.77f * front + 0.17f * spall + 0.06f * grit;
            let mass: f32 = smoothstep(0.455f, 0.579f, tuft);
            let lip: f32 = exp(-((tuft - 0.472f) / 0.032f) * ((tuft - 0.472f) / 0.032f));
            let flicker: f32 = smoothstep(0.23f, 0.69f, spall * 0.57f + fold * 0.26f + 0.4f * max(rim_6, 0f));
            let lining: vec3<f32> = silver * (0.39f + 0.62f * spall + 0.4f * farCloud + 1.14f * lip * flicker);
            let curtain: f32 = smoothstep(0.014f, 0.3f, rift) * (0.79f * mass);
            bed = mix(bed, lining, vec3(curtain)) + silver * rift * lip * flicker * 0.81f;
            bed = bed + silver * eastern * (0.94f * (1f - mass) + lip * (0.87f + 5.24f * flicker));
            if (inner > 0f) {
                // Two drifting cloud banks overlap in front of the light. The narrow
                // gaps show silver when their thinner lips face the open water.
                let swirled: vec3<f32> = scud * 2.71f + vec3<f32>(fold, front, curlFront) * 2.7f;
                var bankCloudShapeP10: vec3<f32> = swirled + vec3<f32>(3.1f, -6f, 1.2f);
                let fleece: f32 = bankCloudShape(&bankCloudShapeP10);
                let tooth: f32 = bankNoise(swirled * 7.3f + vec3<f32>(2.2f * spall, 1.2f * fleece, fold));
                let leeLobe: f32 = 3.8f * (near - 0.5f) + 2.5f * (farCloud - 0.5f) + 1.08f * (fold - 0.5f);
                let rag: f32 = 1.6f * (fleece - 0.5f) + 0.42f * (tooth - 0.5f);
                // Gaps between two uneven cloud walls taper independently. Extra
                // optical depth on either side shadows the light behind each opening.
                let westAxis: f32 = w[1u] + 0.75f * leeLobe + rag;
                let westDepth: f32 = abs(westAxis) - 0.12f;
                let westLight: f32 = exp(-1.9f * w[0u] * w[0u] - 3.1f * max(westDepth, 0f));
                let rivulet: f32 = e[1u] + 1.1f * (front - 0.49f) + 0.57f * leeLobe + 1.17f * (fleece - 0.5f) + 0.36f * (tooth - 0.5f);
                let eastLight: f32 = exp(-0.95f * e[0u] * e[0u] - 2.7f * abs(rivulet));
                let cap: f32 = smoothstep(0.34f, 0.64f, 0.55f * farCloud + 0.27f * fold + 0.18f * spall);
                let ruffle: f32 = smoothstep(0.29f, 0.7f, 0.43f * front + 0.32f * fleece + 0.25f * spall);
                let westLip: f32 = exp(-5.3f * w[0u] * w[0u] - 12f * abs(westAxis - 0.1f));
                let silverEdge: f32 = exp(-2.3f * e[0u] * e[0u] - 14f * abs(rivulet + 0.09f));
                let leeFork: f32 = exp(-3.1f * (e[0u] + 0.28f) * (e[0u] + 0.28f) - 13f * abs(rivulet - 0.48f + 0.37f * e[0u] + 1.35f
                    * (spall - 0.5f)));
                let westScatter: f32 = exp(-1.51f * (w[0u] - 0.43f) * (w[0u] - 0.43f) - 0.91f * (westAxis + 0.18f) * (westAxis + 0.18f));
                let wa: vec2<f32> = w + vec2<f32>(0.56f * (farCloud - 0.51f) + 0.29f * (spall - 0.49f), 0.75f * (fleece - 0.49f))
                    - vec2<f32>(-0.03f, 0.07f);
                let throat: f32 = exp(-12f * dot(wa, wa));
                let ea: vec2<f32> = e + vec2<f32>(0.42f * (front - 0.49f), 1.2f * (fleece - 0.5f) + 0.4f * (tooth - 0.5f));
                let ridgeA: vec2<f32> = ea - vec2<f32>(-0.09f, 0.26f);
                let ridgeB: vec2<f32> = ea - vec2<f32>(0.3f, -0.32f);
                let breaks: f32 = exp(-dot(ridgeA, ridgeA * vec2<f32>(13f, 5f))) + 0.81f * exp(-dot(ridgeB, ridgeB * vec2<f32>(27f, 12f)));
                let upwind: f32 = smoothstep(0.01f, 0.62f, -w[0u] + 0.49f * w[1u] + 0.83f * (farCloud - 0.49f) + 0.42f * (fold - 0.5f));
                var lit_5: vec3<f32> = unlit + silver * ((1f - 0.79f * upwind) * (western * (0.02f + 0.17f * ruffle) + westScatter
                    * (0.18f + 1.85f * cap * cap) + westLight * (0.22f + 5.6f * cap) * (0.24f + 0.79f * ruffle) + westLip * (0.6f
                    + 5.5f * cap) * (0.41f + 0.57f * ruffle) + throat * (0.79f + 5f * ruffle)) + eastern * (0.52f + 0.85f * (1f - cap)
                    + 1.04f * ruffle) + eastLight * (0.62f + 15f * cap * cap) + breaks * (1.2f + 6.7f * ruffle) * (0.27f + cap)
                    + (silverEdge + 0.72f * leeFork) * (0.89f + 33f * ruffle * ruffle));
                // The leading edge of the lower cloud catches the light through
                // the rift. Its two fine margins shift with the intervening scud.
                let slip: f32 = e[0u] + 0.037f * (front - 0.5f);
                let bend: f32 = 0.062f * (1f - smoothstep(0f, 0.085f, abs(slip - 0.207f))) - 0.075f * (1f - smoothstep(0f, 0.048f,
                    abs(slip - 0.296f)));
                let run: f32 = e[1u] - 1.22f * slip + 0.89f + bend + 0.13f * (fleece - 0.5f) + 0.059f * (tooth - 0.5f);
                let span: f32 = 1f - smoothstep(0.123f, 0.273f, abs(slip - 0.231f));
                let lipDepth: f32 = abs(run);
                let filament: f32 = exp(-lipDepth * 41f) + 0.039f * exp(-lipDepth * 8f);
                let branch: f32 = exp(-37f * abs(run - 0.19f + 0.82f * (slip - 0.25f) + 0.23f * (fold - 0.5f))) * exp(-pow(abs((slip
                    - 0.126f) / 0.133f), 2f));
                let hole: f32 = exp(-pow(abs((e[0u] - 0.025f) / 0.175f), 2f) - pow(abs((e[1u] + 0.01f + 0.54f * (fleece - 0.5f))
                    / 0.32f), 2f));
                let shade: f32 = smoothstep(0.048f, 0.22f, lipDepth) * exp(-1.6f * (e[0u] - 0.34f) * (e[0u] - 0.34f) - 1.35f * (e[1u]
                    + 0.39f) * (e[1u] + 0.39f));
                lit_5 = mix(lit_5, unlit + silver * 0.35f, vec3(0.68f * shade * (0.57f + 0.57f * ruffle)));
                lit_5 = lit_5 + silver * (span * (118f * filament + 15f * branch) * (0.53f + 1.5f * cap) * (1f + 1.3f * unnamed.uFlash)
                    + hole * (13f + 18f * ruffle) * (0.46f + 0.77f * (1f - mass)));
                // At the western end of this gap, unlit scud passes in front of
                // the light. Broken edges show through as the cloud turns in the wind.
                let leeCloud: vec2<f32> = vec2<f32>((e[0u] + 0.59f) / 0.35f, (e[1u] - 0.75f) / 0.98f);
                let shadeLobe: f32 = exp(-dot(leeCloud, leeCloud)) * (0.5f + 0.48f * mass);
                let shadowed: vec3<f32> = unlit + silver * (0.14f + 0.58f * fleece + 0.54f * ruffle * (1f - mass));
                lit_5 = mix(lit_5, shadowed, vec3(shadeLobe));
                bed = mix(bed, lit_5, vec3(inner * smoothstep(0.007f, 0.09f, rift)));
            }
        }
        // Skylight diffuses through the thinner, seaward wall beyond the
        // right-hand break. The moving low rolls remain dark in its foreground.
        let seaward: vec2<f32> = vec2<f32>((e[0u] - 1.52f) / 1.48f, (e[1u] + 1.42f * e[0u] - 0.4f) / 2.29f);
        let seaGate: f32 = inner * smoothstep(0.74f, 1.55f, e[0u]) * exp(-dot(seaward, seaward));
        if (seaGate > 0.001f) {
            let mantle: vec3<f32> = nearQ * 2.73f + vec3<f32>(fold * 1.83f, near * 1.61f, cloud * 1.15f);
            var bankCloudShapeP11: vec3<f32> = mantle;
            let field: f32 = bankCloudShape(&bankCloudShapeP11);
            let torn: f32 = bankNoise(mantle * 7.2f + vec3<f32>(2.6f * field, fold, grit));
            let lip_2: f32 = smoothstep(0.28f, 0.72f, 0.54f * field + 0.28f * torn + 0.18f * farCloud);
            let openAir: f32 = 0.42f + 0.51f * (1f - density) + 0.65f * lip_2;
            let nearOpening: f32 = (e[0u] - 1.38f) / 0.43f;
            bed = bed + silver * seaGate * (0.25f + 0.72f * openAir) * (0.54f + 0.48f * lip_2) * (1f + 1.17f * exp(-nearOpening
                * nearOpening));
        }
        let softDeck: vec3<f32> = unnamed.uFogCol * mix(0.7f, 0.29f, smoothstep(0.36f, 0.67f, clump)) + silver * eastern * (0.29f
            + 1.58f * (1f - smoothstep(0.34f, 0.6f, farCloud)));
        bed = mix(bed, softDeck, vec3(0.84f * reach));
        let deck: f32 = unnamed.uCoastalBank[2u] * (1f - unnamed.uSquall[0u]) * smoothstep(-0.014f, 0.13f, y);
        col = mix(col, bed, vec3(deck * 0.97f));
        clearSun = clearSun * (1f - deck * (0.55f + 0.41f * density));
    }
    if (y < 0f) {
        col = mix(col, unnamed.uFogCol, vec3(1f - smoothstep(-0.05f, 0f, y)));
    }
    if ((unnamed.uCoastalBank[2u] > 0.002f) && (y < 0.29f)) {
        let coast: f32 = unnamed.uCoastalBank[2u] * (1f - smoothstep(0.018f, 0.28f, max(y, 0f)));
        col = mix(col, bankHorizon(d), vec3(coast * 0.91f));
    }
    return col;
}

fn skyProbeUV(d: vec3<f32>) -> vec2<f32> {
    var azimuthForProbe: f32;
    if (dot(d.xz, d.xz) > 0.00000001f) {
        azimuthForProbe = atan2(d[0u], d[2u]);
    } else {
        azimuthForProbe = 0f;
    }
    let az: f32 = azimuthForProbe;
    return vec2<f32>(az / 6.2831855f + 0.5f, asin(clamp(d[1u], 0f, 1f)) / 1.5707963f);
}

fn eelWave(z: f32, time: f32, vigor: f32) -> vec2<f32> {
    let tail: f32 = max(0f, 0.4f - z);
    let phase: f32 = 12f * tail - 4.5f * time;
    let amplitude: f32 = 0.06f + 0.22f * vigor;
    return vec2<f32>(amplitude * tail * sin(phase), -amplitude * (sin(phase) + 12f * tail * cos(phase)) * step(z, 0.4f));
}

fn trenchTube(ro: vec3<f32>, rd: vec3<f32>, a_6: vec3<f32>, b: vec3<f32>, radius: f32) -> vec2<f32> {
    let axis: vec3<f32> = b - a_6;
    let w: vec3<f32> = ro - a_6;
    let ad: f32 = dot(axis, rd);
    let aa: f32 = dot(axis, axis);
    let dw: f32 = dot(rd, w);
    let u: f32 = clamp((dot(axis, w) - ad * dw) / max(0.0001f, aa - ad * ad), 0f, 1f);
    let t: f32 = u * ad - dw;
    let offset: vec3<f32> = w + rd * t - axis * u;
    let chord2_: f32 = radius * radius - dot(offset, offset);
    if ((t <= 0f) || (chord2_ <= 0f)) {
        return vec2<f32>(10000f, 0f);
    }
    let chord: f32 = sqrt(chord2_);
    return vec2<f32>(t - chord / sqrt(max(0.12f, 1f - ad * ad / aa)), chord / radius);
}

fn trenchLimb(x: f32, time: f32) -> vec3<f32> {
    return vec3<f32>(x, -14.3f + 0.51f * x + 1.04f * sin(x * 0.28f - time * 0.12f), -29.3f + 0.91f * sin(0.21f * x - time * 0.09f));
}

fn trenchWave(uv: ptr<function, vec2<f32>>, time: f32) -> f32 {
    (*uv) = *uv + vec2<f32>(sin((*uv)[1u] * 0.54f + time * 0.21f), sin((*uv)[0u] * 0.69f - time * 0.18f)) * 0.42f;
    return 0.47f * sin(0.91f * (*uv)[0u] + 0.42f * (*uv)[1u] + time * 0.65f) + 0.26f * sin(-1.1f * (*uv)[0u] + 1.67f * (*uv)[1u] - time
        * 0.91f) + 0.15f * sin(2.53f * (*uv)[0u] + 0.98f * (*uv)[1u] + time * 0.98f) + 0.12f * sin(-2.09f * (*uv)[0u] + 3.47f
        * (*uv)[1u] - time * 1.2f);
}

fn trenchHash(p: vec2<f32>) -> f32 {
    var q: vec3<f32> = fract(p.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1137f));
    q = q + vec3(dot(q, q.yzx + vec3(19.19f)));
    return fract((q[0u] + q[1u]) * q[2u]);
}

fn trenchNoise(p: vec2<f32>) -> f32 {
    let i: vec2<f32> = floor(p);
    var f: vec2<f32> = fract(p);
    f = f * f * (vec2(3f) - f * 2f);
    let trenchHashSample = trenchHash(i);
    let trenchHashSample2 = trenchHash(i + vec2<f32>(1f, 0f));
    let trenchHashSample3 = trenchHash(i + vec2<f32>(0f, 1f));
    return mix(mix(trenchHashSample, trenchHashSample2, f[0u]), mix(trenchHashSample3, trenchHash(i + vec2(1f)), f[0u]), f[1u]);
}

fn trenchShelf(p: vec2<f32>) -> f32 {
    if (p[1u] <= -15f) {
        return 0f;
    }
    let along: f32 = p[1u] - 0.32f * p[0u];
    let trenchNoiseSample = trenchNoise(vec2<f32>(0.34f * along, 6f));
    let slips: f32 = trenchNoiseSample + 0.44f * trenchNoise(p * 0.78f);
    let dip: f32 = p[0u] + 0.61f * p[1u];
    let a_7: f32 = 1f - smoothstep(-0.23f, 0.16f, dip + 1.16f + 0.28f * sin(0.43f * along) + 1.04f * (slips - 0.72f));
    let b: f32 = 1f - smoothstep(-0.2f, 0.39f, dip + 7.4f + 0.74f * sin(0.22f * along - 0.6f) + 1.31f * (slips - 0.72f));
    let burial: f32 = trenchNoise(p * vec2<f32>(0.21f, 0.31f));
    let end: f32 = smoothstep(-15f, -9f, p[1u]);
    let deposit: f32 = smoothstep(0.23f, 0.77f, burial + 0.13f * sin(0.23f * along));
    return end * (a_7 * (0.22f + 0.4f * slips) + b * (0.08f + 0.36f * deposit)) * (0.76f + 0.24f * deposit);
}

fn trenchSunGate(p: vec3<f32>, t: f32) -> f32 {
    let lightUV: vec2<f32> = p.xz + vec2<f32>(0.57f, -0.17f) * p[1u];
    let s: f32 = lightUV[0u] + 0.11f * lightUV[1u] + 0.37f * sin(lightUV[1u] * 0.29f + t * 0.17f);
    let shoulder: f32 = exp(-0.02f * (lightUV[1u] - 1.2f) * (lightUV[1u] - 1.2f));
    let lobe: f32 = exp(-0.42f * (s + 13.8f) * (s + 13.8f)) + 0.79f * exp(-1.28f * (s + 8.4f) * (s + 8.4f)) + 0.51f * exp(-1.04f * (s
        + 18.9f) * (s + 18.9f));
    let thread: f32 = s + 13.1f + 0.22f * lightUV[1u];
    let narrow: f32 = exp(-1.08f * thread * thread - 0.043f * (lightUV[1u] + 5f) * (lightUV[1u] + 5f));
    let aperture: f32 = lobe * (0.14f + 0.86f * shoulder) + 1.23f * narrow;
    if (aperture < 0.00001f) {
        return 0f;
    }
    var trenchWaveUv: vec2<f32> = lightUV * 0.45f;
    let ripple: f32 = trenchWave(&trenchWaveUv, t * 0.39f) + 0.29f * sin(dot(lightUV, vec2<f32>(0.46f, 0.73f)) - 0.23f * t);
    let filament: f32 = exp(-21f * ripple * ripple);
    return aperture * (0.39f + 1.3f * filament) * (0.59f + 0.41f * trenchNoise(lightUV * 0.45f + vec2(t * 0.023f)));
}

fn trenchCaustic(uv: vec2<f32>, time: f32) -> f32 {
    var trenchWaveUv: vec2<f32> = uv;
    let a_8: f32 = trenchWave(&trenchWaveUv, time);
    var trenchWaveUv2: vec2<f32> = uv * 1.31f + vec2<f32>(2.4f, 7.1f);
    let b: f32 = trenchWave(&trenchWaveUv2, time * 0.84f);
    let ridge: f32 = abs(a_8 + 0.42f * b - 0.11f);
    return exp(-ridge * ridge * 160f) * (0.36f + 0.64f * smoothstep(-0.35f, 0.65f, b));
}

fn trenchClast(p: vec2<f32>, seed: f32) -> f32 {
    let cell: vec2<f32> = floor(p);
    var f: vec2<f32> = fract(p) - vec2(0.5f);
    let size: f32 = trenchHash(cell + vec2(seed));
    if (size <= 0.36f) {
        return 0f;
    }
    let turn: f32 = 6.28f * trenchHash(cell + vec2(seed) + vec2(17f));
    let trenchHashSample = trenchHash(cell);
    f = f + (vec2<f32>(trenchHashSample, trenchHash(cell + vec2(57f))) - vec2(0.5f)) * 0.46f;
    var q: vec2<f32> = mat2x2<f32>(vec2<f32>(cos(turn), sin(turn)), vec2<f32>(-sin(turn), cos(turn))) * f;
    q[1u] = q[1u] * (1.31f + 0.62f * size);
    let d: f32 = max(abs(q[0u] + 0.24f * q[1u]), max(abs(q[1u] - 0.21f * q[0u]), 0.72f * abs(q[0u] - q[1u]))) / (0.1f + 0.14f * size);
    let crown: f32 = min(0.88f - 0.82f * q[0u] - 0.33f * q[1u], 1f - 0.68f * d - 0.32f * d * d);
    return smoothstep(0.36f, 0.91f, size) * max(0f, crown);
}

fn trenchPebble(p: vec2<f32>) -> f32 {
    let cobbles: f32 = trenchClast(p * 0.24f + vec2(5.13f), 13f);
    let trenchClastP = mat2x2<f32>(vec2<f32>(0.85f, 0.53f), vec2<f32>(-0.53f, 0.85f)) * p * 0.77f;
    let gravel: f32 = trenchClast(trenchClastP, 42f);
    return 0.54f * cobbles + 0.13f * gravel;
}

fn trenchCleavage(uv: vec2<f32>) -> f32 {
    let p: vec2<f32> = mat2x2<f32>(vec2<f32>(0.85f, 0.53f), vec2<f32>(-0.53f, 0.85f)) * uv;
    let slip: f32 = trenchNoise(p * 0.56f) * 0.74f;
    let a_9: f32 = abs(fract(0.83f * p[1u] + 0.25f * p[0u] + slip) - 0.5f);
    let b: f32 = abs(fract(0.61f * p[0u] - 0.22f * p[1u] + 0.63f * trenchNoise(p * 0.84f)) - 0.5f);
    let trenchNoiseSample = trenchNoise(p * 2.9f);
    return min(a_9 * 1.8f, b) * (0.62f + 0.38f * trenchNoiseSample) + 0.16f * trenchNoise(p * 3.9f);
}

fn trenchFractal(uv: vec2<f32>) -> f32 {
    let trenchNoiseSample = trenchNoise(uv);
    let trenchNoiseSample2 = trenchNoise(uv * 2.11f + vec2(13.2f));
    let trenchNoiseSample3 = trenchNoise(uv * 4.29f - vec2(9.4f));
    return 0.56f * trenchNoiseSample + 0.27f * trenchNoiseSample2 + 0.12f * trenchNoiseSample3 + 0.05f * trenchNoise(uv * 9.1f + vec2(3f));
}

fn trenchFloor(p: vec2<f32>) -> f32 {
    let trenchNoiseSample = trenchNoise(p * 0.26f);
    let trenchShelfSample = trenchShelf(p);
    return -14.1f - 0.074f * p[0u] + 0.36f * sin(0.15f * p[1u] + 0.12f * p[0u]) + 0.58f * (trenchNoiseSample - 0.5f)
        + trenchShelfSample + trenchPebble(p);
}

fn trenchBevel(a_10: f32, b: f32, radius: f32) -> f32 {
    let h: f32 = max(radius - abs(a_10 - b), 0f) / radius;
    return max(a_10, b) + 0.25f * radius * h * h;
}

fn trenchRock(p: vec3<f32>) -> f32 {
    let back: f32 = clamp((-p[2u] + 9f) / 27f, 0f, 1f);
    let center: f32 = 5.4f - 0.17f * p[2u] + 0.48f * (p[1u] + 12f) + 1.15f * sin(0.14f * p[2u] + 0.7f);
    let width: f32 = mix(12.4f, 1.66f + 0.53f * smoothstep(-8f, -2f, p[1u]), back);
    let leftSide: f32 = p[0u] - center + width;
    let rightSide: f32 = center + width - 2.6f * (1f - back) - p[0u];
    let front: f32 = p[2u] + 11.5f + 0.27f * p[0u] - 0.24f * (p[1u] + 8f);
    // Bound all possible fractures before evaluating their individual noise fields.
    let bankClearance: f32 = min(max(leftSide - 5.1f, front - 3.1f), rightSide - 2.9f);
    if (bankClearance > 2f) {
        return bankClearance;
    }
    let uv: vec2<f32> = vec2<f32>(p[2u] + 0.34f * p[1u], p[1u] - 0.37f * p[2u]);
    // The softer interbeds recess beneath dipping slabs. Joints divide each
    // exposed bed into several blocks instead of scalloping the whole wall.
    let bedding: f32 = 0.34f * p[1u] + 0.115f * p[0u] + 0.074f * p[2u] + 0.44f * trenchNoise(uv * 0.14f);
    let course: f32 = fract(bedding);
    let joint: f32 = trenchNoise(vec2<f32>(0.24f * p[2u] + 0.13f * p[0u], floor(bedding)));
    let ledge: f32 = (smoothstep(0.03f, 0.32f, course) - course) * (0.48f + 0.83f * joint);
    let tip: f32 = smoothstep(-5f, 5f, p[0u]) * smoothstep(8f, 18f, -p[2u]);
    let trenchNoiseSample = trenchNoise(uv * 0.16f);
    let erosion: f32 = 2.65f * (trenchNoiseSample - 0.5f) + 0.53f * (trenchNoise(uv * 0.63f) - 0.5f);
    // At the nose a crossing fault truncates the horizontal beds. Its rounded
    // shoulder and lower planar spur dip at different angles into the opening.
    let shear: f32 = clamp(0.22f * (p[1u] + 8f) - 0.077f * (p[2u] + 18f), -0.83f, 1.48f);
    let spur: f32 = max(-0.62f, 1.19f - 0.66f * abs(p[1u] + 0.26f * p[2u] + 11.7f)) + 0.43f * sin(0.91f * p[1u] + 0.24f * p[2u])
        + 0.28f * sin(0.41f * p[1u] - 0.45f * p[2u]);
    var left: f32 = leftSide - erosion - ledge * (1f - 0.93f * tip) - tip * (shear + spur);
    let trenchNoiseSample2 = trenchNoise(p.xy * 0.28f);
    let trenchBevelA = left;
    left = trenchBevel(trenchBevelA, front + 1.4f * sin(p[0u] * 0.2f) + 1.83f * trenchNoiseSample2 - 1.24f * ledge * (1f - tip), 0.71f);
    let right: f32 = rightSide - erosion - ledge * (1f - 0.54f * tip);
    let crown: vec2<f32> = vec2<f32>(p[0u] + 0.32f * p[2u], p[2u] - 0.16f * p[0u]);
    let trenchNoiseSample3 = trenchNoise(crown * vec2<f32>(0.19f, 0.28f));
    let relief: f32 = trenchNoiseSample3 + 0.38f * trenchNoise(crown * 0.73f);
    let cap: f32 = min(-0.12f, -1.34f + 0.93f * sin(0.15f * p[0u] + 0.072f * p[2u]) + 0.48f * sin(0.23f * p[2u] - 0.08f * p[0u])
        + 1.51f * (relief - 0.69f));
    let cut: f32 = clamp(0.15f * (p[0u] + 18f) + 0.82f * sin(0.34f * p[0u]) + 1.05f * (0.68f - relief), 0f, 5.1f) * smoothstep(-24f,
        -10f, p[2u]);
    let rear: f32 = -p[2u] - 25f + 1.4f * sin(0.21f * p[0u]) + tip * (0.23f * (p[1u] + 9f) + 0.64f * sin(0.25f * p[1u] + 0.17f * p[0u]));
    let trenchBevelA2 = left;
    let trenchBevelSample = trenchBevel(trenchBevelA2, p[1u] - cap + cut, 1.05f);
    let banks: f32 = min(trenchBevelSample, trenchBevel(right, p[1u] - cap, 0.67f));
    return max(trenchBevel(banks, rear, 0.71f), max(p[2u] - 45f, abs(p[0u]) - 46f));
}

fn trenchBanks(p: vec3<f32>) -> f32 {
    let bank: f32 = trenchRock(p);
    if (p[2u] > -25f) {
        return bank;
    }
    let strike: f32 = p[0u] + 0.28f * p[2u];
    let crest: f32 = -11.75f + 0.96f * sin(0.22f * strike) + 1.62f * trenchNoise(vec2<f32>(0.22f * strike, 0.12f * p[2u]));
    let face: f32 = p[2u] + 35.2f + 0.19f * (p[0u] - 9f) + 0.41f * (p[1u] + 11f) + 1.2f * sin(0.31f * strike);
    return min(bank, trenchBevel(face, p[1u] - crest, 0.47f));
}

fn trenchField(p: vec3<f32>) -> f32 {
    var bedClearance: f32 = p[1u] + 11.15f + 0.074f * p[0u];
    if (bedClearance < 1f) {
        bedClearance = p[1u] - trenchFloor(p.xz);
    }
    return min(trenchBanks(p), bedClearance);
}

fn trenchRadiance(ro: vec3<f32>, rd: vec3<f32>, time: f32, daylight: f32, weather: f32, visibility: ptr<function, f32>, travel: ptr<function, f32>) -> vec3<f32> {
    var localSurfaceDistance: f32;
    var local_faceProjectionUV: vec2<f32>;
    var bed: vec3<f32>;
    let day: f32 = clamp(daylight, 0f, 1f);
    let storm: f32 = clamp(weather, 0f, 1f);
    let light: f32 = day * mix(1f, 0.49f, storm);
    let clear: f32 = 1f - storm;
    let deep: vec3<f32> = mix(vec3<f32>(0.001f, 0.006f, 0.007f), vec3<f32>(0.009f, 0.071f, 0.071f), vec3(light));
    if ((rd[1u] > 0.002f) && (ro[1u] < 0f)) {
        localSurfaceDistance = -ro[1u] / rd[1u];
    } else {
        localSurfaceDistance = 10000f;
    }
    let surface: f32 = localSurfaceDistance;
    let stop: f32 = min(83f, surface);
    var first: f32 = 0f;
    if ((ro[1u] > 0.05f) && (rd[1u] < -0.002f)) {
        first = max(0f, (0.05f - ro[1u]) / rd[1u]);
    }
    var hit: f32 = 10000f;
    var prev: f32 = first;
    if (first < stop) {
        // Dipping layers can skim the ray for metres before the next solid face.
        // Shorten steps near a surface to retain thin tips above the cleft.
        var t: f32 = first;
        for (var i: i32 = 0i; i < 124i; i++) {
            let trenchFieldP = ro + rd * t;
            let clearance: f32 = trenchField(trenchFieldP);
            let tolerance: f32 = 0.012f + 0.00036f * t;
            if (clearance < tolerance) {
                var lo: f32 = prev;
                var hi: f32 = t;
                for (var j: i32 = 0i; j < 6i; j++) {
                    let m: f32 = 0.5f * (lo + hi);
                    if (trenchField(ro + rd * m) > tolerance) {
                        lo = m;
                    } else {
                        hi = m;
                    }
                }
                hit = 0.5f * (hi + lo);
                break;
            }
            prev = t;
            if (t >= stop) {
                break;
            }
            t = min(stop, t + clamp(0.63f * clearance, 0.16f, 3.1f));
        }
    }
    let terminal: f32 = min(hit, surface);
    (*travel) = min(terminal, 83f);
    let p: vec3<f32> = ro + rd * *travel;
    // Blue-green open water beyond the cleft. The nearer fractured outcrops
    // occlude this distant light from either side of the surface.
    let exitLight: f32 = exp(-0.012f * abs(p[0u] - 11f) - 0.018f * max(0f, p[2u] + 28f));
    let skyAccess: f32 = smoothstep(-0.24f, 0.24f, rd[1u]);
    var distant: vec3<f32> = mix(deep, mix(vec3<f32>(0.006f, 0.023f, 0.027f), vec3<f32>(0.033f, 0.56f, 0.52f), vec3(light)),
        vec3(exitLight * (0.13f + 0.87f * skyAccess)));
    if (rd[2u] < -0.02f) {
        let sillDistance: f32 = (-25f - ro[2u]) / rd[2u];
        if ((sillDistance > 0f) && (sillDistance < 83f)) {
            let sill: vec3<f32> = ro + rd * sillDistance;
            let high: f32 = smoothstep(-13f, -0.8f, sill[1u]);
            let inlet: f32 = exp(-0.13f * abs(sill[0u] - 0.31f * sill[1u] - 13.2f));
            distant = mix(deep, distant, vec3(0.29f + high * (0.31f + 0.58f * inlet)));
            distant = distant + vec3<f32>(0.028f, 0.16f, 0.11f) * day * inlet * (0.19f + 0.81f * high);
        }
    }
    var col: vec3<f32> = distant;
    (*visibility) = 0f;
    if (hit < stop) {
        let e: vec2<f32> = vec2<f32>(0.065f, 0f);
        let trenchFieldSample = trenchField(p + e.xyy);
        let trenchFieldSample2 = trenchField(p - e.xyy);
        let trenchFieldSample3 = trenchField(p + e.yxy);
        let trenchFieldSample4 = trenchField(p - e.yxy);
        let trenchFieldSample5 = trenchField(p + e.yyx);
        let n: vec3<f32> = normalize(vec3<f32>(trenchFieldSample - trenchFieldSample2, trenchFieldSample3 - trenchFieldSample4,
            trenchFieldSample5 - trenchField(p - e.yyx)));
        let rockDistance: f32 = trenchBanks(p);
        let wall: bool = (rockDistance < (p[1u] - trenchFloor(p.xz)));
        // Project each exposed rock face along its dominant normal so its grain
        // retains scale on roofs, frontal fractures and the near-vertical sides.
        let an: vec3<f32> = abs(n);
        // The air window opens only on facets tilted toward the observer.
        // At grazing incidence the underside returns light already in the water.
        var uv: vec2<f32> = p.xz;
        if (wall && (an[1u] < max(an[0u], an[2u]))) {
            if (an[0u] > an[2u]) {
                local_faceProjectionUV = p.zy;
            } else {
                local_faceProjectionUV = p.xy;
            }
            uv = local_faceProjectionUV;
        }
        let trenchFractalUv = uv * 0.48f;
        let coarse: f32 = trenchFractal(trenchFractalUv);
        let trenchFractalUv2 = uv * 3.2f;
        let fine: f32 = trenchFractal(trenchFractalUv2);
        let pix: f32 = clamp(*travel * 0.0007f, 0.007f, 0.11f);
        let trenchNoiseP = uv * 31f;
        let grain: f32 = trenchNoise(trenchNoiseP) * clamp(1f - pix * 5f, 0.36f, 1f);
        if wall {
            let layers: f32 = p[1u] * 0.85f + 0.34f * p[2u] + 0.35f * p[0u] + 1.8f * coarse + 0.34f * fine;
            let joint: f32 = abs(fract(layers) - 0.5f);
            let split_1: f32 = abs(fract(0.17f * p[2u] - 0.34f * p[1u] + 0.24f * p[0u] + 0.72f * coarse + 0.18f * fine) - 0.5f);
            let seams: f32 = mix(0.62f, 1f, smoothstep(0.008f, 0.044f, min(joint, split_1)));
            let trenchNoiseP2 = uv * 0.7f + vec2(coarse);
            let fracture: f32 = smoothstep(0.47f, 0.71f, trenchNoise(trenchNoiseP2)) * smoothstep(0.36f, 0.59f, fine);
            let trenchCleavageUv = uv * 3.4f;
            let chips: f32 = trenchCleavage(trenchCleavageUv);
            let trenchCleavageUv2 = uv * 3.4f + vec2<f32>(0.11f, 0.19f);
            let cutLight: f32 = clamp((chips - trenchCleavage(trenchCleavageUv2)) * 2.65f, -0.37f, 0.47f);
            let bedding: f32 = 0.34f * p[1u] + 0.115f * p[0u] + 0.074f * p[2u] + 0.44f * trenchNoise(vec2<f32>(p[2u] + 0.34f * p[1u],
                p[1u] - 0.37f * p[2u]) * 0.14f);
            let damp: f32 = 1f - 0.46f * exp(-9f * fract(bedding));
            let facet: f32 = (0.28f + 0.65f * coarse + 0.4f * fine + 0.21f * grain + 0.37f * fracture + cutLight) * seams * damp;
            bed = mix(vec3<f32>(0.034f, 0.056f, 0.056f), vec3<f32>(0.162f, 0.174f, 0.118f), vec3(smoothstep(0.42f, 0.79f, coarse
                + 0.13f * fine))) * facet;
        } else {
            let fines: f32 = trenchNoise(vec2<f32>(0.46f * p[0u] + 0.25f * p[2u], 0.19f * p[2u]) - vec2(coarse * 0.46f));
            let grains: f32 = 0.44f + 0.67f * fine + 0.42f * grain + 0.19f * fines;
            let ripples: f32 = 0.5f + 0.5f * sin(4.1f * p[0u] + 1.7f * p[2u] + 5.6f * coarse + 0.7f * sin(0.7f * p[2u]));
            let chip: f32 = smoothstep(0.06f, 0.22f, trenchPebble(p.xz));
            bed = mix(vec3<f32>(0.178f, 0.188f, 0.147f) * grains * (0.78f + 0.4f * ripples * smoothstep(0.2f, 0.69f, fines)),
                vec3<f32>(0.109f, 0.126f, 0.103f) * (0.66f + 0.76f * fine), vec3(chip));
        }
        let beamDepth: f32 = clamp(-p[1u] * 0.56f, 1.3f, 8f);
        let open: f32 = smoothstep(-0.31f, 0.48f, trenchBanks(p + vec3<f32>(-0.49f, 0.859f, 0.146f) * beamDepth));
        var incidence: f32 = max(0f, dot(n, vec3<f32>(-0.49f, 0.859f, 0.146f))) * open;
        if wall {
            let trenchFractalUv3 = uv * 0.27f;
            incidence = incidence * (0.33f + 0.67f * trenchFractal(trenchFractalUv3));
        }
        let slant: f32 = trenchFractal(vec2<f32>(p[0u] + 0.48f * p[1u], p[2u] - 0.23f * p[1u]) * 0.135f + vec2<f32>(0.011f, -0.006f)
            * time);
        let beam: f32 = smoothstep(0.27f, 0.72f, slant) * (0.72f + 0.28f * cos(0.65f * p[0u] + 0.31f * p[2u] + time * 0.16f));
        let tile: vec2<f32> = p.xz * 1.63f + vec2<f32>(0.16f, -0.21f) * p[1u] + vec2<f32>(fine, coarse);
        let cc: f32 = trenchCaustic(tile, time * 0.64f) * smoothstep(0.37f, 0.72f, coarse) * (0.25f + 0.75f * fine);
        let opening: f32 = 1f - 0.86f * smoothstep(-6f, 9f, p[0u]);
        let gate: f32 = trenchSunGate(p, time) * open;
        let waterDepth: f32 = max(-p[1u], 0f);
        let sunBeam: vec3<f32> = exp(vec3<f32>(0.039f, 0.025f, 0.032f) * -waterDepth);
        let lit: f32 = incidence * (0.15f + 0.7f * beam + 0.98f * cc * clear) * opening * (0.4f + 0.6f * clear);
        var albedo: vec3<f32> = bed * (vec3<f32>(0.037f, 0.116f, 0.105f) + (vec3<f32>(0.054f, 0.126f, 0.108f) + sunBeam
            * vec3<f32>(0.89f, 1.15f, 0.82f) * lit) * light);
        if !wall {
            let bedding_2: f32 = trenchShelf(p.xz);
            let lip: f32 = clamp((bedding_2 - trenchShelf(p.xz + vec2<f32>(0.31f, 0.17f))) * 3f, 0f, 1f);
            albedo = albedo * (vec3<f32>(0.6f, 0.74f, 0.67f) * (1f - 0.27f * smoothstep(0.02f, 0.26f, trenchPebble(p.xz
                - vec2<f32>(0.34f, 0.18f)))));
            albedo = albedo + bed * vec3<f32>(0.83f, 1.02f, 0.53f) * light * (0.2f + 0.8f * clear) * sunBeam * (gate * (0.29f + 0.83f
                * incidence) + lip * (0.16f + 0.62f * gate + 0.29f * beam * open));
            albedo = albedo * (0.62f + 0.38f * smoothstep(0.02f, 2.6f, rockDistance));
        } else {
            albedo = albedo + bed * sunBeam * light * (0.11f + 0.41f * gate) * incidence;
        }
        // Settling silt thickens the long, low sightline to the foot of the rift.
        let bottomPath: f32 = smoothstep(15f, 48f, hit) * (1f - smoothstep(-14f, -7f, 0.5f * (p[1u] + ro[1u])));
        let transmittance: vec3<f32> = exp((vec3<f32>(0.037f, 0.023f, 0.027f) + vec3(0.009f * storm) + vec3(0.013f * bottomPath)) * -hit);
        var haze: vec3<f32> = deep * vec3<f32>(0.78f, 1.33f + 0.2f * storm, 1.11f) * (0.52f + 0.79f * clamp((-p[2u] + 6f) / 40f, 0f, 1f));
        haze = haze + mix(vec3<f32>(0.002f, 0.013f, 0.013f), vec3<f32>(0.015f, 0.089f, 0.073f), vec3(light)) * bottomPath * exitLight;
        col = mix(haze, albedo, transmittance);
        let apertureGlow: vec3<f32> = mix(deep, distant, vec3(smoothstep(19f, 35f, -p[2u])));
        col = mix(col, apertureGlow, vec3(smoothstep(39f, 80f, hit)));
        let recess: f32 = smoothstep(8f, 26f, -p[2u]) * exp(-0.16f * abs(p[0u] - 0.32f * p[1u] - 13f));
        col = col + vec3<f32>(0.021f, 0.112f, 0.096f) * light * recess * (0.3f + 0.7f * smoothstep(-14f, -2f, p[1u]));
        (*visibility) = 1f - smoothstep(46f, 78f, length(p.xz));
    } else {
        if (surface < 83f) {
            var uv_11: vec2<f32> = mat2x2<f32>(vec2<f32>(0.83f, 0.55f), vec2<f32>(-0.55f, 0.83f)) * p.xz * 0.53f;
            let trenchNoiseP3 = uv_11 * 0.19f + vec2(time * 0.032f);
            let trenchNoiseSample = trenchNoise(trenchNoiseP3);
            let trenchNoiseP4 = uv_11 * 0.22f - vec2<f32>(0.043f * time, 3.3f);
            let tide: vec2<f32> = vec2<f32>(trenchNoiseSample, trenchNoise(trenchNoiseP4));
            uv_11 = uv_11 + (tide - vec2(0.5f)) * 1.6f;
            var trenchWaveUv: vec2<f32> = uv_11;
            let wave: f32 = trenchWave(&trenchWaveUv, time * 0.58f);
            var trenchWaveUv2: vec2<f32> = uv_11 + vec2<f32>(0.11f, 0f);
            let trenchWaveSample = trenchWave(&trenchWaveUv2, time * 0.58f);
            var trenchWaveUv3: vec2<f32> = uv_11 + vec2<f32>(0f, 0.11f);
            var grad: vec2<f32> = vec2<f32>(trenchWaveSample, trenchWave(&trenchWaveUv3, time * 0.58f)) - vec2(wave);
            grad = mat2x2<f32>(vec2<f32>(0.83f, -0.55f), vec2<f32>(0.55f, 0.83f)) * grad * 4.181818f;
            var chopUV: vec2<f32> = mat2x2<f32>(vec2<f32>(0.72f, 0.69f), vec2<f32>(-0.69f, 0.72f)) * p.xz * 1.14f + (tide - vec2(0.5f))
                * 1.9f;
            chopUV = chopUV + vec2<f32>(-0.093f, 0.072f) * time;
            let trenchNoiseSample2 = trenchNoise(chopUV);
            let trenchNoiseP5 = chopUV + vec2<f32>(3.8f, 5.6f);
            let cap: vec2<f32> = vec2<f32>(trenchNoiseSample2, trenchNoise(trenchNoiseP5)) - vec2(0.5f);
            let trenchNoiseP6 = chopUV * 2.67f + cap;
            let trenchNoiseSample3 = trenchNoise(trenchNoiseP6);
            let trenchNoiseP7 = chopUV * 2.35f + vec2(0.67f * wave) + vec2(6f);
            let ruffles: vec2<f32> = vec2<f32>(trenchNoiseSample3, trenchNoise(trenchNoiseP7)) - vec2(0.5f);
            grad = grad + (cap * 1.02f + ruffles * 0.58f);
            let interfaceN: vec3<f32> = normalize(vec3<f32>(-grad[0u], 1f, -grad[1u]));
            let cosI: f32 = clamp(dot(rd, interfaceN), 0f, 1f);
            let skyWindow: f32 = smoothstep(0.617f, 0.739f, cosI);
            let glancing: f32 = smoothstep(0.13f, 0.65f, cosI);
            let trenchFractalUv4 = uv_11 * 0.33f + vec2<f32>(0.028f, -0.012f) * time;
            let pool: f32 = trenchFractal(trenchFractalUv4);
            let glint: f32 = pow(max(0f, dot(normalize(rd + vec3<f32>(-0.49f, 0.859f, 0.146f)), interfaceN)), 21f);
            let reflected: vec3<f32> = mix(vec3<f32>(0.011f, 0.045f, 0.046f), vec3<f32>(0.08f, 0.23f, 0.16f), vec3(glancing * (0.33f
                + 0.67f * pool)));
            let interfaceColor: vec3<f32> = reflected + vec3<f32>(0.57f, 0.81f, 0.63f) * (skyWindow * (0.43f + 0.76f * pool))
                + vec3<f32>(0.21f, 0.39f, 0.25f) * glint;
            let haze_4: vec3<f32> = mix(deep * 0.86f, distant, vec3(0.19f + 0.57f * smoothstep(7f, 36f, -p[2u])));
            let transmitted: f32 = exp(-surface * (0.027f + 0.013f * storm)) * smoothstep(0.09f, 0.4f, rd[1u]);
            let surfaceLight: vec3<f32> = mix(haze_4, interfaceColor * (0.07f + light) * mix(1f, 0.47f, storm), vec3(transmitted));
            col = mix(surfaceLight, distant, vec3(smoothstep(49f, 83f, surface)));
        }
    }
    // An arc passes behind the front buttresses. Only its intersection with
    // the narrow aperture is visible to an observer on the near shelf.
    let cycle: f32 = fract(time / 113f + 0.305f);
    let visit: f32 = smoothstep(0.205f, 0.292f, cycle) * (1f - smoothstep(0.352f, 0.461f, cycle)) * smoothstep(0.44f, 0.83f, storm);
    if (visit > 0.002f) {
        var closest: vec2<f32> = vec2<f32>(10000f, 0f);
        var a_11: vec3<f32> = trenchLimb(-6f, time);
        for (var i_15: i32 = 1i; i_15 <= 7i; i_15++) {
            let x: f32 = -6f + 4.7f * f32(i_15);
            let b: vec3<f32> = trenchLimb(x, time);
            let trenchTubeA = a_11;
            let slice: vec2<f32> = trenchTube(ro, rd, trenchTubeA, b, 1.16f + 0.25f * sin(x * 0.29f - time * 0.08f));
            if (slice[0u] < closest[0u]) {
                closest = slice;
            }
            a_11 = b;
        }
        let shadow: f32 = visit * smoothstep(0.04f, 0.72f, closest[1u]) * smoothstep(0f, 1.1f, *travel - closest[0u]);
        col = mix(col, mix(deep, distant, vec3(0.13f)), vec3(shadow * 0.84f));
        if (shadow > 0.5f) {
            (*travel) = closest[0u];
        }
        (*visibility) = max(*visibility, shadow);
    }
    // Integrate scattered sunlight only to the first visible interface.
    // Nearby shaft segments reach the eye before the denser water at the sill.
    let stepM: f32 = *travel / 12f;
    var shafts: f32 = 0f;
    for (var k: i32 = 0i; k < 12i; k++) {
        let along: f32 = stepM * (f32(k) + 0.5f);
        let q: vec3<f32> = ro + rd * along;
        let gate_1: f32 = trenchSunGate(q, time);
        if (gate_1 == 0f) {
            continue;
        }
        let fines_1: f32 = 0.55f + 0.45f * trenchNoise(q.xz * 0.29f + vec2<f32>(0.15f, -0.19f) * q[1u] + vec2<f32>(time * 0.024f, 0f));
        let extinction: f32 = exp(-along * (0.038f + 0.016f * storm) + min(q[1u], 0f) * 0.039f);
        shafts = shafts + gate_1 * fines_1 * extinction;
    }
    col = col + vec3<f32>(0.34f, 0.5f, 0.3f) * shafts * stepM * 0.109f * light * (0.32f + 0.68f * clear);
    return max(col, vec3<f32>(0f, 0f, 0f));
}

fn algalFronds(water: vec2<f32>, pixel: f32) -> f32 {
    let q: vec2<f32> = water * vec2<f32>(2.1f, 3f);
    let qValue = floor(q);
    let h: vec2<f32> = qValue - floor(qValue / vec2(2048f)) * vec2(2048f);
    let seed: f32 = hash12(h + vec2(3.8f));
    var leaf: vec2<f32> = fract(q) - vec2(0.5f);
    leaf[1u] = leaf[1u] + (0.18f * (seed - 0.5f) + 0.12f * sin(leaf[0u] * 4f + seed * 5f));
    let reach: f32 = 0.24f + 0.18f * hash12(h + vec2(15f));
    let envelope: f32 = smoothstep(0f, 0.14f, reach - abs(leaf[0u]));
    let branch: f32 = fract(leaf[0u] * 4.6f + seed);
    let pairs: f32 = abs(branch - 0.5f) * 2f;
    let width: f32 = (0.018f + 0.11f * pairs * pairs) * envelope;
    let coverage: f32 = 1f - smoothstep(-0.008f, 0.01f + min(0.06f, pixel * 0.38f), abs(leaf[1u]) - width);
    return mix(envelope * coverage, 0.13f, smoothstep(0.034f, 0.17f, pixel));
}

fn gyreMotes(q: vec2<f32>, pixel_1: f32, t: f32, seed: f32) -> f32 {
    let cell: vec2<f32> = floor(q);
    let h: vec2<f32> = cell - floor(cell / vec2(2048f)) * vec2(2048f) + vec2(seed);
    let rnd: f32 = hash12(h);
    let hash12Sample = hash12(h + vec2(5.1f));
    let center: vec2<f32> = vec2(0.24f) + vec2<f32>(hash12Sample, hash12(h + vec2(19.7f))) * 0.52f;
    let off: vec2<f32> = fract(q) - center;
    let size: f32 = 0.017f + 0.05f * rnd * rnd;
    let variance: f32 = size * size + min(0.17f, pixel_1 * pixel_1 * 0.12f);
    let glow: f32 = size * size / variance * exp(-0.5f * dot(off, off) / variance);
    let pulse: f32 = 0.26f + 0.74f * (0.5f + 0.5f * sin(t * (0.29f + 0.44f * rnd) + rnd * 53f)) * (0.5f + 0.5f * sin(t * (0.29f + 0.44f
        * rnd) + rnd * 53f));
    return glow * pulse * smoothstep(0.73f, 0.97f, rnd) * (1f - smoothstep(0.31f, 0.95f, pixel_1));
}

fn causticLight(sunFoot: vec2<f32>, wind: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>) -> f32 {
    let u1_: vec2<f32> = sunFoot * 0.15f - wind * 0.016601563f;
    let u2_: vec2<f32> = mat2x2<f32>(vec2<f32>(0.79f, -0.61f), vec2<f32>(0.61f, 0.79f)) * sunFoot * 0.21f - wind * 0.01586914f
        + vec2<f32>(0.37f, 0.61f);
    let first: vec4<f32> = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, u1_, dx * 0.15f, dy * 0.15f);
    let second: vec4<f32> = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, u2_ + (first.xy - vec2(0.5f)) * 0.035f,
        mat2x2<f32>(vec2<f32>(0.79f, -0.61f), vec2<f32>(0.61f, 0.79f)) * dx * 0.21f, mat2x2<f32>(vec2<f32>(0.79f, -0.61f),
        vec2<f32>(0.61f, 0.79f)) * dy * 0.21f);
    // A neighbouring slope can disperse a focused ray. Break the dimmer
    // outlines where the two wave trains diverge, keeping the bright crossings.
    let web: f32 = smoothstep(0.36f, 0.83f, first[2u]) * (0.16f + 0.65f * second[3u]) + smoothstep(0.43f, 0.88f, second[2u]) * (0.12f
        + 0.48f * first[3u]);
    let nodes: f32 = smoothstep(0.38f, 0.78f, first[2u]) * smoothstep(0.38f, 0.78f, second[2u]) * 1.55f;
    return pow(clamp(web + nodes, 0f, 1.7f), 1.45f);
}

fn shadowLayer(p: vec3<f32>, layer: i32, radius: f32, slope: f32) -> f32 {
    if (any((p <= vec3<f32>(0f, 0f, 0f))) || any((p >= vec3<f32>(1f, 1f, 1f)))) {
        return 1f;
    }
    let texel: vec2<f32> = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uBoatShadow_image, 0i)).xy);
    var vis: f32 = 0f;
    for (var x: i32 = -1i; x <= 1i; x += 2i) {
        for (var y: i32 = -1i; y <= 1i; y += 2i) {
            let pValue = p.xy + vec2<f32>(f32(x), f32(y)) * texel * radius;
            let layerValue = vec4<f32>(pValue.x, pValue.y, f32(layer), p[2u] - 0.00035f - slope);
            vis = vis + textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler, vec2<f32>(layerValue.x, layerValue.y),
                i32(layerValue.z), layerValue.w);
        }
    }
    return mix(1f, vis * 0.25f, smoothstep(0f, 0.07f, min(min(p[0u], 1f - p[0u]), min(p[1u], 1f - p[1u]))));
}

fn vesselLightAtRadius(world: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>, radius: f32) -> vec2<f32> {
    var sunMoonVisibility: vec2<f32>;
    let contrast: f32 = smoothstep(0f, 0.046f, max(sun[1u], moon[1u]));
    if (contrast == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let beam: f32 = mix(1f, shadowLayer((unnamed.uLightVP * vec4<f32>(world.x, world.y, world.z, 1f)).xyz * 0.5f + vec3(0.5f), 0i,
        radius, 0f), contrast);
    if (sun[1u] >= moon[1u]) {
        sunMoonVisibility = vec2<f32>(beam, 1f);
    } else {
        sunMoonVisibility = vec2<f32>(1f, beam);
    }
    return sunMoonVisibility;
}

fn worksLightAt(world: vec3<f32>, normal: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>) -> vec2<f32> {
    var localSunMoonVisibility: vec2<f32>;
    let contrast: f32 = smoothstep(0f, 0.046f, max(sun[1u], moon[1u]));
    if ((contrast == 0f) || (unnamed.uWorksReady < 0.5f)) {
        return vec2<f32>(1f, 1f);
    }
    let ndl: f32 = max(dot(normal, select(moon, sun, vec3((sun[1u] >= moon[1u])))), 0f);
    let slope: f32 = unnamed.uWorksTexel * unnamed.uWorksDepth * min(3f, sqrt(max(0f, 1f - ndl * ndl)) / max(0.25f, ndl));
    let worldValue = world + normal * unnamed.uWorksTexel;
    let p: vec3<f32> = (unnamed.uWorksLightVP * vec4<f32>(worldValue.x, worldValue.y, worldValue.z, 1f)).xyz * 0.5f + vec3(0.5f);
    let beam: f32 = mix(1f, shadowLayer(p, 1i, 0.9f, slope), contrast);
    if (sun[1u] >= moon[1u]) {
        localSunMoonVisibility = vec2<f32>(beam, 1f);
    } else {
        localSunMoonVisibility = vec2<f32>(1f, beam);
    }
    return localSunMoonVisibility;
}

fn vesselLightAt(world: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>) -> vec2<f32> {
    return vesselLightAtRadius(world, sun, moon, 0.73f);
}

// Project the surface ray onto the cloud deck before sampling transmission.
fn deckTransmission(rel: vec3<f32>, key: vec3<f32>, lod: f32) -> f32 {
    let reach: f32 = max(0f, unnamed.uCloudBase - rel[1u]) / max(key[1u], 0.032f);
    let hit: vec3<f32> = rel + key * reach;
    let skyProbeUVSample = skyProbeUV(normalize(hit));
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUVSample, lod).w;
}

fn cloudLightAt(rel: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>, radiance: vec2<f32>) -> vec2<f32> {
    var vis: vec2<f32> = vec2<f32>(1f, 1f);
    if (radiance[0u] > 0f) {
        vis[0u] = mix(0.14f, 1f, deckTransmission(rel, sun, 1.6f));
    }
    if (radiance[1u] > 0f) {
        vis[1u] = mix(0.14f, 1f, deckTransmission(rel, moon, 1.6f));
    }
    return vis;
}

fn skyRadianceAt(uv: vec2<f32>, lod: f32) -> vec3<f32> {
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, lod).xyz;
}

fn rainHash(v: ptr<function, u32>) -> u32 {
    (*v) = ((*v) ^ ((*v) >> bitcast<u32>(16u)));
    (*v) = *v * 2146121005u;
    (*v) = ((*v) ^ ((*v) >> bitcast<u32>(15u)));
    (*v) = *v * 2221713035u;
    return ((*v) ^ ((*v) >> bitcast<u32>(16u)));
}

fn rainUnit(v: u32) -> f32 {
    var rainHashV: u32 = v;
    return f32((rainHash(&rainHashV) >> bitcast<u32>(8u))) * 0.000000059604645f;
}

// Use the seeded cell sequence rather than screen space so raindrops remain attached to the water.
fn rainStrike(cell: vec2<f32>, time: f32, period: f32, salt: u32) -> vec4<f32> {
    let c: vec2<u32> = vec2<u32>(cell - floor(cell / vec2(period)) * vec2(period));
    var rainHashV: u32 = c[0u] + 4099u * c[1u] + salt;
    let site: u32 = rainHash(&rainHashV);
    // The same site changes position and strength between successive showers.
    // Quantised rates complete integer sets of 16 strikes in the 256 s clock.
    let rate: f32 = (10f + f32((site & 7u))) / 16f;
    let beat: f32 = (time - floor(time / 256f) * 256f) * rate + rainUnit(site);
    var rainHashV2: u32 = site + 113u * (u32(floor(beat)) & 15u);
    let drop: u32 = rainHash(&rainHashV2);
    let rainUnitSample = rainUnit(drop + 1u);
    let dropValue = vec2(0.23f) + vec2<f32>(rainUnitSample, rainUnit(drop + 2u)) * 0.54f;
    return vec4<f32>(dropValue.x, dropValue.y, (fract(beat) - 0.43f) / rate, rainUnit(drop + 3u));
}

// Use the implicit footprint for this packed detail texture; the BA channels also supply the finer ripple bands.
fn sampleWaveDetail(uv: vec2<f32>) -> vec4<f32> {
    let s: vec4<f32> = textureSample(uWaveDetail_image, uWaveDetail_sampler, uv);
    return s;
}

fn waveProfile(s: f32, c: f32, shape: f32) -> vec2<f32> {
    return vec2<f32>(s + shape * (0.82f * (s * s - c * c) - 1.36f * s * c), c + shape * (3.28f * s * c - 1.36f * (c * c - s * s)));
}

fn waistRiseAt(z: f32) -> f32 {
    return unnamed.uWaistRise * smoothstep(-6.55f, -3.8f, z) * (1f - smoothstep(7.4f, 10f, z));
}

fn wettedBeam(z: f32, y: f32, L: f32, halfBeam: f32) -> vec2<f32> {
    var localBeamSectionFactor: f32;
    let t: f32 = clamp(2f * z / L, -1f, 1f);
    let depth: f32 = unnamed.uHullSize[1u];
    if (t > 0f) {
        localBeamSectionFactor = pow(max(0f, 1f - t * t), 0.62f);
    } else {
        localBeamSectionFactor = sqrt(max(0f, 1f - unnamed.uAftTaper * t * t));
    }
    let beam: f32 = halfBeam * localBeamSectionFactor;
    let deck: f32 = (0.62f + 0.36f * max(t, 0f) * max(t, 0f) + 0.08f * max(-t, 0f) * max(-t, 0f)) * depth + waistRiseAt(z);
    let keel: f32 = (-0.62f * (1f - pow(abs(t) * 3.5f / 3.62f, 3f)) - 0.02f) * depth;
    let section: f32 = pow(clamp((y - keel) / (deck - keel), 0f, 1f), 1.1764706f);
    return vec2<f32>(beam * pow(section * (2f - section), 0.3f), smoothstep(-0.07f * depth, 0.12f * depth, y - keel));
}

fn bowShoulder(p: vec3<f32>, head: ptr<function, f32>, L: f32, halfBeam: f32) -> vec4<f32> {
    let run: f32 = 0.5f * L - p[2u];
    let section: vec2<f32> = wettedBeam(p[2u], p[1u], L, halfBeam);
    if ((*head) < 0.001f) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    // The free crest wraps the immersed stem and peels away on each side.
    // It continues outside the wet planking, where section.y alone is zero.
    let stem: f32 = 0.5f * L * min(1f, 1.0342857f * pow(clamp((p[1u] / unnamed.uHullSize[1u] + 0.64f) / 0.62f, 0f, 1f), 0.33333334f));
    let reach: f32 = min(0.07f * L, 2.2f * *head);
    let rounding: f32 = 0.13f + 0.24f * halfBeam;
    let radial: f32 = sqrt(p[0u] * p[0u] + rounding * rounding);
    let offset_1: f32 = 0.36f * (p[2u] - stem - reach) + 0.933f * (radial - rounding);
    let aft: f32 = max(0f, stem - p[2u]);
    let widthFree: f32 = 0.095f + 0.12f * halfBeam + 0.035f * aft;
    let qFree: f32 = offset_1 / widthFree;
    let curl: f32 = exp(-qFree * qFree);
    let freeEnd: f32 = 1f - smoothstep(0.66f * L, 1.18f * L, aft);
    let freeHead: f32 = 0.9f * *head * freeEnd;
    let grad: f32 = -2f * qFree * curl * freeHead / widthFree;
    let freeWave: vec4<f32> = vec4<f32>(freeHead * curl, grad * 0.933f * p[0u] / radial, grad * 0.36f, curl * freeHead / widthFree);
    (*head) = *head * section[1u];
    if ((*head) < 0.001f) {
        return freeWave;
    }
    let s: f32 = max(run, 0f);
    let x: f32 = abs(p[0u]);
    let ridge: f32 = section[0u] + 0.045f + 0.128f * s;
    let width: f32 = 0.14f + 0.16f * halfBeam + 0.059f * s;
    let q: f32 = (x - ridge) / width;
    let lip: f32 = exp(-q * q);
    let trough: f32 = exp(-1.5f * (q - 1.38f) * (q - 1.38f));
    let rise: f32 = clamp((run + 0.1f) / (0.085f * L + 0.08f), 0f, 1f);
    let fall: f32 = clamp((run - 0.15f * L) / (0.74f * L), 0f, 1f);
    let start: f32 = rise * rise * (3f - 2f * rise);
    let end: f32 = 1f - fall * fall * (3f - 2f * fall);
    let envelope: f32 = start * end * *head;
    let profile: f32 = lip - 0.26f * trough;
    let lateral: f32 = envelope * (-2f * q * lip + 0.78f * (q - 1.38f) * trough) / width;
    let beamSlope: f32 = (wettedBeam(p[2u] + 0.09f, p[1u], L, halfBeam).x - section[0u]) / 0.09f;
    let dz: f32 = -lateral * (beamSlope - 0.128f - 0.059f * q) + *head * profile * (start * 6f * fall * (1f - fall) / (0.74f * L) - end
        * 6f * rise * (1f - rise) / (0.085f * L + 0.08f));
    // A narrow seam clings to the wet planking all the way to the transom.
    let seamWidth: f32 = 0.065f + 0.11f * halfBeam + 0.012f * s;
    let seam: f32 = (x - section[0u] - 0.026f) / seamWidth;
    let rail: f32 = exp(-seam * seam);
    let railHead: f32 = *head * start * (1f - smoothstep(0.91f * L, 1.015f * L, run)) * 0.53f;
    let railSlope: f32 = -2f * seam * rail * railHead / seamWidth;
    return freeWave + vec4<f32>(envelope * profile + rail * railHead, (lateral + railSlope) * sign(p[0u]), dz - railSlope * beamSlope,
        lip * envelope / width + rail * railHead / seamWidth);
}

fn bowWave(p: vec3<f32>) -> vec4<f32> {
    let L: f32 = 7f * unnamed.uHullSize[2u];
    let halfBeam: f32 = 1.12f * unnamed.uHullSize[0u];
    let gap: f32 = unnamed.uHullSize[3u];
    if (((p[2u] > (0.66f * L)) || (p[2u] < (-0.72f * L))) || (abs(p[0u]) > (gap + halfBeam + 0.46f * L + 1.6f))) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    if (gap < 0.01f) {
        var bowShoulderHead: f32 = mix(unnamed.uBowHead[1u], unnamed.uBowHead[0u], smoothstep(-0.13f, 0.13f, p[0u]));
        return bowShoulder(p, &bowShoulderHead, L, halfBeam);
    }
    let port: vec3<f32> = p - vec3<f32>(gap, 0f, 0f);
    let star: vec3<f32> = p + vec3<f32>(gap, 0f, 0f);
    var bowShoulderHead2: f32 = mix(unnamed.uBowHead[1u], unnamed.uBowHead[0u], smoothstep(-0.13f, 0.13f, port[0u]));
    let bowShoulderSample = bowShoulder(port, &bowShoulderHead2, L, halfBeam);
    var bowShoulderHead3: f32 = mix(unnamed.uBowHead[2u], unnamed.uBowHead[3u], smoothstep(-0.13f, 0.13f, star[0u]));
    return bowShoulderSample + bowShoulder(star, &bowShoulderHead3, L, halfBeam);
}

fn shadeTrack(h: ptr<function, SternTrack>, halfBeam: ptr<function, f32>, L: ptr<function, f32>, eddy: ptr<function, f32>, grains: ptr<function, f32>, cells: ptr<function, f32>, fp: ptr<function, f32>, slope: ptr<function, vec2<f32>>, wake: ptr<function, f32>, core: ptr<function, f32>, foam: ptr<function, f32>, scar: ptr<function, f32>) {
    var normal: vec2<f32>;
    var across: f32;
    var travel: f32;
    var froude: f32;
    var t: f32;
    var alongWind: f32;
    var crossWind: f32;
    var windMag: f32;
    var seaTurb: f32;
    var calmCoherence: f32;
    var headShear: f32;
    var tailRun: f32;
    var emission: f32;
    var pace: f32;
    var signX: f32;
    var sideBias: f32;
    var transom: f32;
    var shoulder: f32;
    var localTransomJetOffset: f32;
    var baseSpread: f32;
    var shedding: f32;
    var swirl: f32;
    var subAcross: f32;
    var surfAcross: f32;
    var leeSide: f32;
    var surfSpread: f32;
    var rSub: f32;
    var rSurf: f32;
    var ageDecay: f32;
    var dye: f32;
    var surfEnv: f32;
    var rimOffset: f32;
    var fringe: f32;
    var pocket: f32;
    var young: f32;
    var web: f32;
    var leeWisp: f32;
    var laceOpen: f32;
    var bubbles: f32;
    var jetFoam: f32;
    var aperture: f32;
    var wing: f32;
    var lambdaT: f32;
    var lambdaD: f32;
    var strength: f32;
    var kDivDir: vec2<f32>;
    var armVsWind: f32;
    var windSteep: f32;
    var divCoord: f32;
    var divPhase: f32;
    var train: f32;
    var resD: f32;
    var stokesDiv: f32;
    var insideWedge: f32;
    var transDen: f32;
    var transArc: f32;
    var transPhase: f32;
    var resT: f32;
    var transEnv: f32;
    var kTransDir: vec2<f32>;
    var stokesTrans: f32;
    var ridge: f32;
    var cuspBreak: f32;
    var bowWing: f32;
    var widthAtStern: f32;
    var atWing: f32;
    var runout: f32;
    var rimWave: f32;
    var foamEdge: f32;
    var wash: f32;
    var scarCell: f32;
    if (((*h).tip * (*h).load) < 0.0005f) {
        return;
    }
    normal = vec2<f32>(-(*h).aft[1u], (*h).aft[0u]);
    across = dot((*h).offset, normal);
    travel = max(0f, (*h).speed * (*h).age + dot((*h).offset, (*h).aft));
    froude = (*h).speed / sqrt(9.81f * *L);
    t = (*h).age;
    // Wind-relative hydrodynamics: headwind compresses/roughens wake froth, tailwind
    // elongates slick ribbons, and crosswind shears surface foam leeward of the bubble core.
    alongWind = dot(unnamed.uWindDir, (*h).aft);
    crossWind = dot(unnamed.uWindDir, normal);
    windMag = clamp(unnamed.uDaySea[1u] * 0.78f + unnamed.uGaleSea[0u] * 1.15f + smoothstep(0.45f, 3.4f, unnamed.uWaveH) * 0.58f,
        0.05f, 1.55f);
    seaTurb = smoothstep(0.18f, 1.35f, windMag);
    calmCoherence = 1f / (1f + 0.72f * seaTurb * seaTurb);
    headShear = max(0f, alongWind) * windMag;
    tailRun = max(0f, -alongWind) * windMag;
    emission = (*h).tip * (*h).load * (1f - smoothstep(10.5f + 1.4f * tailRun, 17.2f + 1.2f * tailRun, t));
    pace = smoothstep(0.28f, 2.55f, (*h).speed) * mix(0.7f, 1f, smoothstep(0.045f, 0.28f, froude));
    signX = select(-1f, 1f, (across >= 0f));
    // Outer/leeward quarter loading in a turn or heel builds a heavier shoulder wave and foam edge.
    sideBias = clamp(1f + 0.3f * (*h).asym * signX, 0.66f, 1.38f);
    // A monohull sheds two shear layers where water leaves its quarters. Store
    // one centreline, then resolve both sides from the actual transom section.
    // The twin canoe already records a separate track for each float.
    transom = *halfBeam * sqrt(max(0f, 1f - unnamed.uAftTaper * 0.978f * 0.978f));
    if (unnamed.uHullSize[3u] > 0.01f) {
        localTransomJetOffset = 0f;
    } else {
        localTransomJetOffset = transom * (0.55f + 0.34f * smoothstep(0f, *L, travel));
    }
    shoulder = localTransomJetOffset;
    baseSpread = 0.1f + 0.23f * *halfBeam + t * mix(0.072f, 0.22f, pace) * (1f + 0.22f * seaTurb);
    shedding = travel * (1.42f - 0.4f * pace) + 5.4f * *eddy;
    swirl = (*eddy - 0.5f) * (0.15f + min(t * 0.2f, 1.25f)) + 0.13f * pace * min(t, 2.3f) * sin(shedding);
    // Deeper aerated bubble plume stays anchored to the water parcel while surface
    // foam drifts downwind under aerodynamic shear, visibly separating in crosswinds.
    subAcross = across + swirl * 0.72f - crossWind * windMag * t * 0.045f;
    surfAcross = across + swirl - crossWind * windMag * t * 0.21f;
    leeSide = sign(surfAcross) * crossWind;
    surfSpread = baseSpread * (1f + 0.52f * windMag * max(0f, leeSide) - 0.22f * windMag * max(0f, -leeSide));
    rSub = (abs(subAcross) - shoulder) / baseSpread;
    rSurf = (abs(surfAcross) - shoulder) / max(0.08f, surfSpread);
    ageDecay = exp2(-t * (0.13f + 0.048f * headShear - 0.022f * tailRun));
    dye = exp(-rSub * rSub) * emission * pace * ageDecay;
    surfEnv = exp(-rSurf * rSurf) * emission * pace * ageDecay * mix(1f, sideBias, 0.45f);
    rimOffset = abs(rSurf) - 0.82f - 0.2f * sin(shedding);
    fringe = exp(-3.2f * rimOffset * rimOffset);
    pocket = smoothstep(0.18f, 0.84f, *grains + 0.24f * sin(shedding + 2.7f * rSurf) + 0.3f * (*cells - 0.5f));
    // Young transom jet is dense aerated froth; as it ages it drains into torn lace
    // while crosswind feathers leeward wisps off the downwind border.
    young = exp2(-t * (0.5f + 0.16f * headShear));
    web = smoothstep(0.2f, 0.72f, *cells);
    leeWisp = max(0f, leeSide) * windMag * smoothstep(0.22f, 0.78f, *cells + 0.22f * (*grains - 0.5f)) * 0.34f;
    laceOpen = smoothstep(mix(0.1f, 0.43f, 1f - young), mix(0.62f, 0.85f, 1f - young), *cells * 0.66f + *grains * 0.34f + 0.18f
        * fringe + leeWisp);
    bubbles = (young * (0.48f + 0.16f * headShear) + (0.15f + 0.96f * web) * laceOpen) * (0.56f + 0.44f * fringe) * mix(0.22f, 1.26f,
        pocket);
    jetFoam = surfEnv * bubbles;
    // Classic Kelvin wedge tan(19.47 deg)=0.3536 at displacement Froude numbers,
    // narrowing smoothly as 1/Fr for fast slender hulls (Rabaud & Moisy scaling).
    aperture = mix(0.3536f, 0.235f, smoothstep(0.32f, 0.85f, froude));
    wing = abs(across) - 0.58f * *halfBeam - aperture * travel;
    // Deep-water dispersion wavelengths: transverse lambda_T ~ 2*pi*U^2/g, divergent echelon wavelets.
    lambdaT = clamp(0.44f + 0.46f * (*h).speed * (*h).speed, 0.48f, 9.5f);
    lambdaD = clamp(0.3f + 0.22f * (*h).speed * (*h).speed, 0.34f, 4.2f) * (1f + 0.018f * travel);
    strength = smoothstep(0.11f, 1.75f, (*h).speed) * emission;
    // Oblique echelon Kelvin divergent cusp wavelets tilted at ~35.3 deg (sin=0.577, cos=0.816)
    // marching diagonally across the 19.47 deg V-arms, steepened on the wind-opposed arm.
    kDivDir = normalize(normal * signX * 0.816f - (*h).aft * 0.577f);
    armVsWind = -dot(kDivDir, unnamed.uWindDir);
    windSteep = clamp(1f + 0.28f * windMag * armVsWind, 0.74f, 1.38f);
    divCoord = 0.816f * (abs(across) - 0.54f * *halfBeam) - 0.577f * travel;
    divPhase = (divCoord - 0.36f * swirl) * (6.2831855f / lambdaD) + 0.44f * sin(0.62f * travel + 5.1f * *eddy);
    train = exp(-abs(wing) / max(0.18f, lambdaD * select(1.55f, 0.26f, (wing > 0f)))) * smoothstep(0.04f, 0.78f, travel) * exp2(-t
        * mix(0.66f, 0.135f, pace) * (1f + 0.52f * seaTurb)) * strength * calmCoherence * sideBias;
    resD = 1f - smoothstep(0.17f, 0.68f, *fp / lambdaD);
    stokesDiv = sin(divPhase) + 0.26f * sin(2f * divPhase);
    (*slope) = *slope + kDivDir * (stokesDiv * train * resD * mix(0.14f, 0.25f, pace) * windSteep);
    // Curved transverse stern waves spanning between the two Kelvin arms behind the transom.
    insideWedge = 1f - smoothstep(-0.25f * lambdaD, 0.38f * lambdaD, wing);
    transDen = max(travel + 0.6f * *L, 1.2f);
    transArc = travel + 0.19f * (across * across) / transDen;
    transPhase = transArc * (6.2831855f / lambdaT) + 0.35f * (*eddy - 0.5f);
    resT = 1f - smoothstep(0.16f, 0.66f, *fp / lambdaT);
    transEnv = insideWedge * smoothstep(0.14f, 1.05f * *L, travel) * exp2(-t * mix(0.2f, 0.46f, seaTurb)) * strength * calmCoherence;
    kTransDir = normalize((*h).aft + normal * (0.38f * across / transDen));
    stokesTrans = sin(transPhase) + 0.2f * sin(2f * transPhase);
    (*slope) = *slope + kTransDir * (stokesTrans * transEnv * resT * mix(0.075f, 0.145f, pace));
    // Breaking echelon cusp feathers (stronger on fast hulls and the wind-opposed arm).
    ridge = pow(0.5f + 0.5f * cos(divPhase), 4f) * exp(-0.82f * wing * wing / (lambdaD * lambdaD));
    cuspBreak = ridge * train * pace * (0.07f + 0.26f * *cells) * resD * (0.85f + 0.38f * max(0f, armVsWind) * windMag);
    // The divergent bow crest is already outboard when it reaches the
    // transom. Continue it along the recorded course, including around a turn.
    bowWing = abs(across + swirl) - (0.35f * *L + 0.12f + 0.24f * *halfBeam) - 0.3536f * travel;
    widthAtStern = 0.16f + 0.15f * *halfBeam + 0.035f * *L + 0.037f * travel;
    atWing = bowWing / widthAtStern;
    runout = emission * pace * exp2(-travel / max(2f, 1.1f * *L)) * sideBias;
    rimWave = exp(-atWing * atWing) * runout;
    (*slope) = *slope + (normal * signX - (*h).aft * 0.3536f) * (0.62f * atWing * rimWave) * resD * windSteep;
    foamEdge = rimWave * (0.12f + 0.56f * web + 0.28f * pocket) * smoothstep(0.18f, 0.78f, *grains * 0.55f + *cells * 0.45f);
    wash = jetFoam + cuspBreak + foamEdge;
    (*foam) = 1f - (1f - *foam) * (1f - clamp(wash, 0f, 0.95f));
    (*core) = 1f - (1f - *core) * (1f - clamp(dye, 0f, 1f));
    // Aged central bubble scar damps fine wind-capillaries, leaving a silky wake ribbon.
    scarCell = dye * smoothstep(0.45f, 2.4f, t) * (1f - 0.58f * seaTurb) * (1f - 0.65f * jetFoam);
    (*scar) = max(*scar, clamp(scarCell, 0f, 1f));
    (*wake) = max(*wake, max(*core * young, train * 0.55f));
    return;


}

// The wake follows emitted knots in world space, not the current boat transform.
fn closestEmission(best: ptr<function, SternTrack>, water: ptr<function, vec2<f32>>, a_12: ptr<function, vec4<f32>>, b: ptr<function, vec4<f32>>, loadA: ptr<function, vec2<f32>>, loadB: ptr<function, vec2<f32>>, first: ptr<function, bool>, last: ptr<function, bool>) {
    var segment: vec2<f32>;
    var rel: vec2<f32>;
    var len2_: f32;
    var raw: f32;
    var f: f32;
    var offset_2: vec2<f32>;
    var d2_: f32;
    var loads: vec2<f32>;
    var normal: vec2<f32>;
    var endDistance: f32;
    var localOverrunBeforeFirstKnot: f32;
    var overrunAfterLastKnot: f32;
    segment = (*b).xy - (*a_12).xy;
    rel = *water - (*a_12).xy;
    len2_ = dot(segment, segment);
    if (len2_ < 0.000064f) {
        return;
    }
    raw = dot(rel, segment) / len2_;
    f = clamp(raw, 0f, 1f);
    offset_2 = rel - segment * f;
    d2_ = dot(offset_2, offset_2);
    if (d2_ >= (*best).d2_) {
        return;
    }
    (*best).d2_ = d2_;
    (*best).offset = offset_2;
    (*best).aft = segment * inverseSqrt(len2_);
    (*best).age = mix((*a_12)[2u], (*b)[2u], f);
    (*best).speed = mix((*a_12)[3u], (*b)[3u], f);
    loads = mix(*loadA, *loadB, vec2(f));
    normal = vec2<f32>(-(*best).aft[1u], (*best).aft[0u]);
    (*best).load = mix(loads[1u], loads[0u], smoothstep(-0.18f, 0.18f, dot(offset_2, normal)));
    (*best).asym = clamp(loads[0u] - loads[1u], -1.2f, 1.2f);
    if *first {
        localOverrunBeforeFirstKnot = max(-raw, 0f);
    } else {
        localOverrunBeforeFirstKnot = 0f;
    }
    let localValue = localOverrunBeforeFirstKnot;
    if *last {
        overrunAfterLastKnot = max(raw - 1f, 0f);
    } else {
        overrunAfterLastKnot = 0f;
    }
    endDistance = (localValue + overrunAfterLastKnot) * sqrt(len2_);
    (*best).tip = 1f - smoothstep(0.02f, 0.41f + 0.16f * unnamed.uHullSize[0u], endDistance);
    return;


}

fn trailFlowAt(i: i32) -> vec4<f32> {
    let v: u32 = unnamed.uTrailFlow[i / 4i][i - i32(floor(f32(i) / f32(4i))) * 4i];
    let halfSpan: vec2<f32> = (vec2<f32>(f32((v & 255u)), f32(((v >> bitcast<u32>(8u)) & 255u))) - vec2(128f)) * (1.5f
        * unnamed.uHullSize[3u] / 127f);
    return vec4<f32>(halfSpan.x, halfSpan.y, f32(((v >> bitcast<u32>(16u)) & 255u)) / 127.5f, f32((v >> bitcast<u32>(24u)))
        / 127.5f);
}

fn foamTex(p: vec2<f32>, footprint: f32) -> f32 {
    let a_13: f32 = pnoise(p * 0.5f + vec2<f32>(unnamed.uWorldT * 0.05f, 0f), vec2<f32>(128f, 128f));
    let pnoiseP = mat2x2<f32>(vec2<f32>(2f, 1f), vec2<f32>(-1f, 2f)) * p + vec2<f32>(0f, unnamed.uWorldT * 0.11f);
    var b: f32 = pnoise(pnoiseP, vec2<f32>(256f, 256f));
    let pnoiseP2 = mat2x2<f32>(vec2<f32>(7f, -4f), vec2<f32>(4f, 7f)) * p;
    var c: f32 = pnoise(pnoiseP2, vec2<f32>(256f, 256f));
    b = mix(b, 0.5f, smoothstep(0.2f, 0.55f, footprint));
    c = mix(c, 0.5f, smoothstep(0.045f, 0.16f, footprint));
    return a_13 * 0.5f + b * 0.33f + c * 0.17f;
}

fn basinWeight(xz: vec2<f32>, area: vec4<f32>, shape: vec4<f32>) -> f32 {
    var basinHeading: f32;
    let d: vec2<f32> = xz - area.xy;
    if (dot(d, d) > (area[3u] * 1.46f)) {
        return 0f;
    }
    let p: vec2<f32> = vec2<f32>(dot(d, shape.xy), dot(d, vec2<f32>(-shape[1u], shape[0u])) * shape[2u]);
    if (dot(p, p) < 0.0001f) {
        basinHeading = 0f;
    } else {
        basinHeading = atan2(p[1u], p[0u]);
    }
    let heading: f32 = basinHeading;
    let edge: f32 = 1f + 0.12f * sin(2f * heading + shape[3u]) + 0.07f * sin(3f * heading - shape[3u]);
    return 1f - smoothstep(area[2u], area[3u], dot(p, p) / (edge * edge));
}

fn farSeaRegionAt(xz: ptr<function, vec2<f32>>) -> vec4<f32> {
    var i: i32;
    var w: vec4<f32>;
    var basinWeightXz: vec2<f32>;
    var basinWeightArea: vec4<f32>;
    var basinWeightShape: vec4<f32>;
    i = 0i;
    loop {
        if (i < 4i) {
            let iValue = i;
            let iValue2 = i;
            let iValue3 = i;
            basinWeightXz = *xz;
            basinWeightArea = unnamed.uFarSeaArea[iValue2];
            basinWeightShape = unnamed.uSeaShape[iValue3 + 4i];
            let basinWeightSample = basinWeight(basinWeightXz, basinWeightArea, basinWeightShape);
            w[iValue] = basinWeightSample;
            continue;
        } else {
            break;
        }
        continuing {
            i = i + 1i;
        }
    }
    return w;


}

fn seaRegionAt(xz: ptr<function, vec2<f32>>) -> vec4<f32> {
    var i: i32;
    var w: vec4<f32>;
    var basinWeightXz: vec2<f32>;
    var basinWeightArea: vec4<f32>;
    var basinWeightShape: vec4<f32>;
    i = 0i;
    loop {
        if (i < 4i) {
            let iValue = i;
            let iValue2 = i;
            let iValue3 = i;
            basinWeightXz = *xz;
            basinWeightArea = unnamed.uSeaArea[iValue2];
            basinWeightShape = unnamed.uSeaShape[iValue3];
            let basinWeightSample = basinWeight(basinWeightXz, basinWeightArea, basinWeightShape);
            w[iValue] = basinWeightSample;
            continue;
        } else {
            break;
        }
        continuing {
            i = i + 1i;
        }
    }
    return w;


}

fn hullHB(z: f32) -> f32 {
    var sectionHalfBeam: f32;
    let t: f32 = z / 3.5f;
    if (z > 0f) {
        sectionHalfBeam = 1.12f * pow(max(1f - t * t, 0f), 0.62f);
    } else {
        sectionHalfBeam = 1.12f * sqrt(max(1f - unnamed.uAftTaper * t * t, 0f));
    }
    return sectionHalfBeam;
}

// Keep the material-space wave, shore and wake terms separate from view-space lighting. Their signs and footprints feed both foam and reflection.
fn shadeOceanSurface() {
    // Keep the separate reads and writes in this path. Collapsing them across the
    // region and wake calls moved a final blue channel by one 8-bit step on Metal.
    // These locals follow the frozen material in use order, from the hull cut to haze.
    var V: vec3<f32>;
    var dist: f32;
    var hullLocal: vec3<f32>;
    var bl: vec3<f32>;
    var insideHull: bool;
    var blockedSky: f32;
    var wallGap: f32;
    var wallTop: f32;
    var t: f32;
    var keel: f32;
    var deck: f32;
    var waistRiseAtZ: f32;
    var hullT: f32;
    var beam: f32;
    var hullHBZ: f32;
    var height: f32;
    var nearEnd: f32;
    var immersion: f32;
    var lateral: f32;
    var deckGap: vec2<f32>;
    var nearBridge: bool;
    var overhead: f32;
    var bounds: vec4<f32>;
    var projected: vec4<f32>;
    var deckCover: f32;

    // Sea regions, seabed and the floating-origin water coordinates.
    var xz: vec2<f32>;
    var localSea: vec4<f32>;
    var seaRegionAtXz: vec2<f32>;
    var farSea: vec4<f32>;
    var farSeaRegionAtXz: vec2<f32>;
    var fairSea: f32;
    var glass: f32;
    var evening: f32;
    var clearSea: f32;
    var basinOffset: vec2<f32>;
    var basinUV: vec2<f32>;
    var inkWater: f32;
    var fw: vec2<f32>;
    var fp: f32;
    var bd: vec2<f32>;

    // Vessel wakes and the two stored emission tracks.
    var wakeSlope: vec2<f32>;
    var halfBeam: f32;
    var hullLength: f32;
    var wake: f32;
    var wakeC: f32;
    var wakeFoam: f32;
    var wakeScar: f32;

    // Screen-space water footprint and material-space wave normals.
    var waterDx: vec2<f32>;
    var waterDy: vec2<f32>;
    var parcelDx: vec2<f32>;
    var parcelDy: vec2<f32>;
    var ft: f32;
    var foamTexP: vec2<f32>;
    var foamTexFootprint: f32;
    var portTrack: SternTrack;
    var starTrack: SternTrack;
    var twin: bool;
    var fa: vec4<f32>;
    var trailFlowAtI: i32;
    var i: i32;
    var a_14: vec4<f32>;
    var b: vec4<f32>;
    var fb: vec4<f32>;
    var trailFlowAtI2: i32;
    var first: bool;
    var last: bool;
    var closestEmissionBest: SternTrack;
    var closestEmissionWater: vec2<f32>;
    var closestEmissionA: vec4<f32>;
    var closestEmissionB: vec4<f32>;
    var closestEmissionLoadA: vec2<f32>;
    var closestEmissionLoadB: vec2<f32>;
    var closestEmissionFirst: bool;
    var closestEmissionLast: bool;
    var closestEmissionBest2: SternTrack;
    var closestEmissionWater2: vec2<f32>;
    var closestEmissionA2: vec4<f32>;
    var closestEmissionB2: vec4<f32>;
    var closestEmissionLoadA2: vec2<f32>;
    var closestEmissionLoadB2: vec2<f32>;
    var closestEmissionFirst2: bool;
    var closestEmissionLast2: bool;
    var closestEmissionBest3: SternTrack;
    var closestEmissionWater3: vec2<f32>;
    var closestEmissionA3: vec4<f32>;
    var closestEmissionB3: vec4<f32>;
    var closestEmissionLoadA3: vec2<f32>;
    var closestEmissionLoadB3: vec2<f32>;
    var closestEmissionFirst3: bool;
    var closestEmissionLast3: bool;
    var water: vec2<f32>;
    var eddy: f32;
    var pnoiseP: vec2<f32>;
    var pnoiseP2: vec2<f32>;
    var drainage: vec2<f32>;
    var foamUV: vec2<f32>;
    var film: vec4<f32>;
    var grains: f32;
    var brokenFilm: vec4<f32>;
    var fineFilm: vec4<f32>;
    var cells: f32;
    var shadeTrackH: SternTrack;
    var shadeTrackHalfBeam: f32;
    var shadeTrackL: f32;
    var shadeTrackEddy: f32;
    var shadeTrackGrains: f32;
    var shadeTrackCells: f32;
    var shadeTrackFp: f32;
    var shadeTrackSlope: vec2<f32>;
    var shadeTrackWake: f32;
    var shadeTrackCore: f32;
    var shadeTrackFoam: f32;
    var shadeTrackScar: f32;
    var shadeTrackH2: SternTrack;
    var shadeTrackHalfBeam2: f32;
    var shadeTrackL2: f32;
    var shadeTrackEddy2: f32;
    var shadeTrackGrains2: f32;
    var shadeTrackCells2: f32;
    var shadeTrackFp2: f32;
    var shadeTrackSlope2: vec2<f32>;
    var shadeTrackWake2: f32;
    var shadeTrackCore2: f32;
    var shadeTrackFoam2: f32;
    var shadeTrackScar2: f32;
    var bowRange: f32;
    var local: vec3<f32>; // hull local at wave height.
    var ridge: vec4<f32>;
    var bowWaveP: vec3<f32>;
    var port: vec2<f32>;
    var fore: vec2<f32>;
    var lip: f32;
    var bubbles: vec4<f32>;
    var flecks: f32;
    var key: vec3<f32>;
    var localActiveLightDirection: vec3<f32>;
    var grazingKey: f32;
    var keyBearing: vec2<f32>;
    var upwaveSlope: vec3<f32>;
    var N: vec3<f32>;
    var oceanSwell: vec3<f32>;
    var jxx: f32;
    var jzz: f32;
    var jxz: f32;
    var shoulder: f32;
    var i_20: i32;
    var w: vec4<f32>;
    var w2_: vec4<f32>;
    var lod: f32;
    var th: f32;
    var s: f32;
    var c: f32;
    var kA: f32;
    var qk: f32;
    var bound: f32;
    var dh: f32;
    var waveProfileS: f32;
    var waveProfileC: f32;
    var waveProfileShape: f32;
    var along: f32;
    var q: vec3<f32>;
    var gust: f32;
    var catspaw: f32;
    var capillary: f32;
    var chopUV: vec2<f32>;
    var warp: vec2<f32>;
    var pnoiseP3: vec2<f32>;
    var pnoiseP4: vec2<f32>;
    var pnoiseP5: vec2<f32>;
    var pnoiseP6: vec2<f32>;
    var rotChop: vec2<f32>;
    var warp2_: vec2<f32>;
    var pnoiseP7: vec2<f32>;
    var pnoiseP8: vec2<f32>;
    var pnoiseP9: vec2<f32>;
    var pnoiseP10: vec2<f32>;
    var lightAir: f32;
    var breath: f32;
    var windSkin: f32;
    var beaten: f32;
    var J: f32;
    var screenSlope: vec2<f32>;
    var parcelArea: f32;
    var shoreSlope: vec2<f32>;
    var localCoastSlopeFromFootprint: vec2<f32>;
    var analytic: vec3<f32>;
    var swellNormal: vec3<f32>;
    var movingSea: f32;
    var windFace: f32;
    var crestLoad: f32;
    var packetCover: f32;
    var capRidge: f32;
    var unresolvedVariance: f32;
    var carrierSlope: vec2<f32>;
    var i_21: i32;
    var w_5: vec4<f32>;
    var w2: vec4<f32>;
    var transverse: vec2<f32>;
    var cycles: vec2<f32>;
    var breadth: vec2<f32>;
    var footprint: vec2<f32>;
    var frequency: f32;
    var power: f32;
    var directionalLod: f32;
    var capillaryLod: f32;
    var lod_3: f32;
    var band: f32;
    var bend: f32;
    var bandWeight: f32;
    var slopeAmplitude: f32;
    var drift: f32;
    var th_1: f32;
    var c_7: f32;
    var kA_1: f32;
    var carrier: f32;
    var bound_2: f32;
    var harmonic: f32;
    var slope: vec2<f32>;
    var baseUV: vec2<f32>;
    var advUV: vec2<f32>;
    var sheetUV: vec2<f32>;
    var wavelet: vec4<f32>;
    var folded: vec4<f32>;
    var uv0_: vec2<f32>;
    var uv1_: vec2<f32>;
    var uv2_: vec2<f32>;
    var uv3_: vec2<f32>;
    var d0_: vec4<f32>;
    var sampleWaveDetailUv: vec2<f32>;
    var d1_: vec4<f32>;
    var sampleWaveDetailUv2: vec2<f32>;
    var d2: vec4<f32>;
    var sampleWaveDetailUv3: vec2<f32>;
    var sMacro: vec2<f32>;
    var sMedA: vec2<f32>;
    var sCapA: vec2<f32>;
    var sMedB: vec2<f32>;
    var sCapB: vec2<f32>;
    var microFade: f32;
    var sMicro: vec2<f32>;
    var localDetailMicroSlope: vec2<f32>;
    var sampleWaveDetailUv4: vec2<f32>;
    var ultraFade: f32;
    var uv4_: vec2<f32>;
    var sUltra: vec2<f32>;
    var localDetailUltraSlope: vec2<f32>;
    var sampleWaveDetailUv5: vec2<f32>;
    var mediumSlope: vec2<f32>;
    var facetSlope: vec2<f32>;
    var seaWind: f32;
    var energy: f32;
    var lane: f32;
    var shortWeight: f32;
    var rippleExposure: f32;
    var fairSlope: vec2<f32>;
    var galeSlope: vec2<f32>;
    var windAcross: vec2<f32>;
    var shearAxis: vec2<f32>;
    var seaSlope: vec2<f32>;
    var nightAmp: f32;
    var dayAmp: f32;
    var galeAmp: f32;
    var amplitude: f32;
    var scarDamp: f32;
    var crossSea: mat2x2<f32>;
    var otherUV: vec2<f32>;
    var dryNormal: vec3<f32>;
    var rainSheen: f32;
    var rainShadow: f32;
    var footprint_2: f32;
    var shear: f32;
    var layer: i32;
    var g: vec2<f32>;
    var localDropletGrid: vec2<f32>;
    var hit: vec4<f32>;
    var rainStrikeCell: vec2<f32>;
    var rainStrikeTime: f32;
    var rainStrikePeriod: f32;
    var rainStrikeSalt: u32;
    var alive: f32;
    var t_10: f32;
    var dg: vec2<f32>;
    var delta: vec2<f32>;
    var localDropletOffset: vec2<f32>;
    var drift_3: f32;
    var size: f32;
    var r: f32;
    var pace: f32;
    var radial: vec2<f32>;
    var pixel_2: vec2<f32>;
    var radius: f32;
    var spread: f32;
    var sigma: f32;
    var front: f32;
    var back: f32;
    var crests: f32;
    var skirt: f32;
    var dimple: f32;
    var angle: f32;
    var lee: f32;
    var arc: f32;
    var fray: f32;
    var arcCover: f32;
    var impulse: f32;
    var strength: f32;
    var bright: vec2<f32>;
    var lit: f32;
    var ridge_4: f32;
    var crownRadius: f32;
    var crown: f32;
    var event: f32;
    var shower: f32;
    var field: vec2<f32>;
    var crossWind: mat2x2<f32>;
    var filmTime: f32;
    var rainGrain: vec2<f32>;
    var shallow: f32;
    var shore: f32;
    var blackSilt: f32;
    var rockFoam: f32;
    var rockBottom: f32;
    var bedPoint: vec2<f32>;
    var bedOffset: vec2<f32>;
    var bedPath: f32;
    var bedDepth: f32;
    var bedRock: f32;
    var bedWindow: f32;
    var shoalingSlope: vec2<f32>;
    var i_22: i32;
    var dv: vec2<f32>;
    var R: f32;
    var r_3: f32;
    var th_2: f32;
    var a_15: vec4<f32>;
    var p: vec4<f32>;
    var sh: f32;
    var dd: f32;
    var localIslandRelativeXZ: vec2<f32>;
    var survey: vec4<f32>;
    var bed: f32;
    var d: f32;
    var depth: f32;
    var ray: vec3<f32>;
    var path: f32;
    var bedUV: vec2<f32>;
    var hitBed: f32;
    var window: f32;
    var visibility: f32;
    var run: f32;
    var width: f32;
    var seaward: vec2<f32>;
    var facing: f32;
    var exposure: f32;
    var foot: vec2<f32>;
    var swell: f32;
    var crossing: f32;
    var fissures: f32;
    var pnoiseP11: vec2<f32>;
    var pnoiseP12: vec2<f32>;
    var cove: f32;
    var pnoiseP13: vec2<f32>;
    var pnoiseP14: vec2<f32>;
    var advance: f32;
    var cycle: f32;
    var crest: f32;
    var pixel_3: f32;
    var front_5: f32;
    var runoff: vec2<f32>;
    var uv: vec2<f32>;
    var film_1: vec4<f32>;
    var pockets: f32;
    var web: f32;
    var reach: f32;
    var wash: f32;
    var contact: f32;
    var veil: f32;
    var waterline: f32;
    var energy_1: f32;
    var phase: f32;
    var depth_4: f32;
    var ray_6: vec3<f32>;
    var path_2: f32;
    var window_1: f32;
    var visibility_2: f32;
    var run_3: f32;
    var radial_2: vec2<f32>;
    var harmonics: vec4<f32>;
    var bend_3: f32;
    var seaward_2: vec2<f32>;
    var facing_6: f32;
    var exposure_2: f32;
    var line: f32;
    var foot_1: vec2<f32>;
    var swell_2: f32;
    var crossSea_1: f32;
    var shelf: f32;
    var pnoiseP15: vec2<f32>;
    var pnoiseP16: vec2<f32>;
    var crest_4: f32;
    var reach_6: f32;
    var frontAt: f32;
    var width_4: f32;
    var front_6: f32;
    var washUV: vec2<f32>;
    var film_2: vec4<f32>;
    var bubbles_2: f32;
    var pockets_1: f32;
    var wash_2: f32;
    var energy_2: f32;
    var foamJ: f32;
    var lace: f32;
    var foam: f32;
    var streak: f32;
    var spiller: f32;
    var freshBubbles: f32;
    var elevation: f32;
    var water_4: vec2<f32>;
    var group: f32;
    var pnoiseP17: vec2<f32>;
    var pnoiseP18: vec2<f32>;
    var pressure: f32;
    var broken: f32;
    var leading: f32;
    var aa: f32;
    var breaking: f32;
    var face: f32;
    var life: f32;
    var runoff_1: vec2<f32>;
    var tilt: vec2<f32>;
    var axis: vec2<f32>;
    var diagonal: vec2<f32>;
    var bias: f32;
    var windAcross_1: vec2<f32>;
    var curl: vec2<f32>;
    var drainage_1: vec2<f32>;
    var axial: vec2<f32>;
    var skew: vec2<f32>;
    var span: vec2<f32>;
    var parallel: vec4<f32>;
    var slant: vec4<f32>;
    var threads: vec4<f32>;
    var seedFoam: vec4<f32>;
    var fringe: f32;
    var cells_2: f32;
    var squeeze: vec2<f32>;
    var front_7: vec2<f32>;
    var forwardTilt: f32;
    var tear: f32;
    var lipPosition: f32;
    var ribbon: f32;
    var spill: f32;
    var pore: f32;
    var teeth: f32;
    var pores: f32;
    var fresh: f32;
    var wet: f32;
    var strands: f32;
    var spent: f32;
    var pastBreak: vec2<f32>;
    var rafts: f32;
    var bubbleFilm: f32;
    var oldRims: f32;
    var residual: f32;
    var rows: vec4<f32>;
    var channel: f32;
    var filaments: f32;
    var remnant: f32;
    var source: f32;
    var windTear: f32;
    var lips: f32;
    var bubbles_3: f32;
    var breaking_1: f32;
    var envN: vec3<f32>;
    var slick: f32;
    var longFace: vec3<f32>;
    var ruffle: f32;
    var mirrorFace: vec3<f32>;
    var resolvedWind: f32;
    var ridges: f32;
    var R_1: vec3<f32>;
    var rayDx: vec3<f32>;
    var rayDy: vec3<f32>;
    var opticalVariance: f32;
    var skySpread: f32;
    var openSky: f32;
    var crestAngle: f32;
    var windCover: f32;
    var unresolved: f32;
    var slopeSpread: f32;
    var horizonSpread: f32;
    var visibleFace: vec3<f32>;
    var longRay: vec3<f32>;
    var crestRay: f32;
    var visibleHorizon: f32;
    var resolvedCrests: f32;
    var skyUv: vec2<f32>;
    var resolvedDetail: f32;
    var lobe: f32;
    var crestGrain: f32;
    var skyWidth: f32;
    var radial_3: f32;
    var azimuth: vec2<f32>;
    var texelsPerRadian: vec2<f32>;
    var probeDx: vec2<f32>;
    var probeDy: vec2<f32>;
    var reflectedSky: vec3<f32>;
    var skyRadianceAtUv: vec2<f32>;
    var skyRadianceAtLod: f32;
    var lowSun: f32;
    var sunBearing: vec2<f32>;
    var warmBand: f32;
    var skyFacing: f32;
    var horizonLight: vec3<f32>;
    var nearSun: f32;
    var reflectedTrough: vec3<f32>;
    var crestDepth: f32;
    var litSlope: f32;
    var diffuseSea: vec3<f32>;
    var deckLight: f32;
    var deckRadiance: vec3<f32>;
    var towardDeck: vec3<f32>;
    var uv_15: vec2<f32>;
    var skyRadianceAtUv2: vec2<f32>;
    var skyRadianceAtLod2: f32;
    var fill: vec3<f32>;
    var facing_7: f32;
    var warm: f32;
    var twilight: vec3<f32>;
    var returnFraction: vec3<f32>;
    var grazing: f32;
    var bounce: vec3<f32>;
    var skyRadianceAtUv3: vec2<f32>;
    var skyRadianceAtLod3: f32;
    var refl: vec3<f32>;
    var flatRay: vec3<f32>;
    var bend_4: f32;
    var coast: f32;
    var coastRay: vec3<f32>;
    var slack: f32;
    var dayRay: vec3<f32>;
    var rc: vec4<f32>;
    var coastUV: vec2<f32>;
    var border: vec2<f32>;
    var inView: f32;
    var mirrorSize: vec2<f32>;
    var coastDx: vec2<f32>;
    var coastDy: vec2<f32>;
    var shoreSpread: f32;
    var shoreRadius: f32;
    var projected_1: f32;
    var coastLod: f32;
    var reflectedScene: vec4<f32>;
    var ray_7: vec3<f32>;
    var toWall: f32;
    var hit_3: f32;
    var reach_7: f32;
    var point: vec3<f32>;
    var reach_8: f32;
    var point_1: vec3<f32>;
    var clip: vec4<f32>;
    var uv_16: vec2<f32>;
    var edge: vec2<f32>;
    var valid: f32;
    var localFilteredCoastReflection: vec4<f32>;
    var swellFace: f32;
    var shoreWindow: f32;
    var cover: f32;
    var NV: f32;
    var F: f32;
    var facing_8: f32;
    var variance: f32;
    var change: vec2<f32>;
    var angular: f32;
    var positive: f32;
    var broadSky: f32;
    var masking: f32;
    var blocked: f32;
    var bounced: f32;
    var visibility_3: f32;
    var skyShare: f32;
    var L: vec3<f32>;
    var direct: vec2<f32>;
    var cloudLightAtRel: vec3<f32>;
    var cloudLightAtSun: vec3<f32>;
    var cloudLightAtMoon: vec3<f32>;
    var cloudLightAtRadiance: vec2<f32>;
    var nearVessel: bool;
    var glintVisibility: vec2<f32>;
    var localRise: f32;
    var horizon: f32;
    var clearance: f32;
    var width_5: f32;
    var reach_9: f32;
    var incidence: vec2<f32>;
    var rms: f32;
    var projected_2: vec2<f32>;
    var both: f32;
    var visibility_4: f32;
    var skyDirect: vec2<f32>;
    var vesselLightAtWorld: vec3<f32>;
    var vesselLightAtSun: vec3<f32>;
    var vesselLightAtMoon: vec3<f32>;
    var worksLightAtWorld: vec3<f32>;
    var worksLightAtNormal: vec3<f32>;
    var worksLightAtSun: vec3<f32>;
    var worksLightAtMoon: vec3<f32>;
    var sunlight: vec3<f32>;

    // Direct light, transmission and subsurface colour.
    var moonlight: vec3<f32>;
    var amb: vec3<f32>;
    var body: vec3<f32>;
    var crest_5: f32;
    var Lt: vec3<f32>;
    var sssF: f32;
    var sss: vec3<f32>;
    var slopeRelief: f32;
    var troughDepth: f32;
    var deepBody: vec3<f32>;
    var depth_5: f32;
    var filtered: vec3<f32>;
    var broad: f32;
    var thinWave: f32;
    var path_3: f32;
    var transmitted: vec3<f32>;
    var blueWater: vec3<f32>;
    var aerated: f32;
    var seaChroma: f32;
    var wakeTurq: vec3<f32>;
    var wakeLit: vec3<f32>;
    var bank: f32;
    var pnoiseP19: vec2<f32>;
    var pnoiseP20: vec2<f32>;
    var sand: f32;
    var pnoiseP21: vec2<f32>;
    var pnoiseP22: vec2<f32>;
    var light: f32;
    var sandCol: vec3<f32>;
    var stoneCol: vec3<f32>;
    var substrate: vec3<f32>;
    var resolved: f32;
    var grains_3: vec2<f32>;
    var gravel: f32;
    var pnoiseP23: vec2<f32>;
    var pnoiseP24: vec2<f32>;
    var bedBeam: vec2<f32>;
    var keyDir: vec3<f32>;
    var localLeadingReflectionLight: vec3<f32>;
    var through: vec3<f32>;
    var entry: vec2<f32>;
    var blur: f32;
    var vesselLightAtRadiusWorld: vec3<f32>;
    var vesselLightAtRadiusSun: vec3<f32>;
    var vesselLightAtRadiusMoon: vec3<f32>;
    var vesselLightAtRadiusRadius: f32;
    var bedLight: vec3<f32>;
    var sunRay: vec3<f32>;
    var sunPath: f32;
    var focused: f32;
    var sunFoot: vec2<f32>;
    var depthBand: f32;
    var bedGain: f32;
    var causticLightSunFoot: vec2<f32>;
    var causticLightWind: vec2<f32>;
    var causticLightDx: vec2<f32>;
    var causticLightDy: vec2<f32>;
    var ripple: f32;
    var slopeLight: f32;
    var algae: f32;
    var blades: f32;
    var motes: f32;
    var waterRay: vec3<f32>;
    var through_4: vec2<f32>;
    var downLight: vec3<f32>;
    var localOuterRegionOneOffset: vec2<f32>;
    var radial_4: vec2<f32>;
    var tangent: vec2<f32>;
    var water_5: vec2<f32>;
    var lane_4: f32;
    var pnoiseP25: vec2<f32>;
    var pnoiseP26: vec2<f32>;
    var orbit: f32;
    var flow: vec2<f32>;
    var drift_4: vec2<f32>;
    var stream: f32;
    var pnoiseP27: vec2<f32>;
    var pnoiseP28: vec2<f32>;
    var indigo: vec3<f32>;
    var nearLayer: vec2<f32>;
    var deepLayer: vec2<f32>;
    var sparks: f32;
    var gyreMotesQ: vec2<f32>;
    var gyreMotesPixel: f32;
    var gyreMotesT: f32;
    var gyreMotesSeed: f32;
    var gyreMotesQ2: vec2<f32>;
    var gyreMotesPixel2: f32;
    var gyreMotesT2: f32;
    var gyreMotesSeed2: f32;
    var shoal: f32;
    var dark: f32;
    var steel: vec3<f32>;
    var localOuterRegionThreeOffset: vec2<f32>;
    var bed_3: vec2<f32>;
    var hummock: f32;
    var pnoiseP29: vec2<f32>;
    var pnoiseP30: vec2<f32>;
    var sand_1: f32;
    var pnoiseP31: vec2<f32>;
    var pnoiseP32: vec2<f32>;
    var lagoon: vec3<f32>;
    var lightNet: vec4<f32>;
    var current: vec2<f32>;
    var water_6: vec2<f32>;
    var drift_5: vec2<f32>;
    var flow_1: vec2<f32>;
    var meander: f32;
    var pnoiseP33: vec2<f32>;
    var pnoiseP34: vec2<f32>;
    var raft: f32;
    var pnoiseP35: vec2<f32>;
    var pnoiseP36: vec2<f32>;
    var wisp: vec2<f32>;
    var filament: f32;
    var pnoiseP37: vec2<f32>;
    var pnoiseP38: vec2<f32>;
    var outliers: f32;
    var pnoiseP39: vec2<f32>;
    var pnoiseP40: vec2<f32>;
    var mass: f32;
    var fronds: f32;
    var algalFrondsWater: vec2<f32>;
    var algalFrondsPixel: f32;
    var heart: f32;
    var fringe_2: f32;
    var local_outerWaterFourthOffset: vec2<f32>;
    var current_1: vec2<f32>;
    var adrift: vec2<f32>;
    var flow_2: vec2<f32>;
    var tongue: f32;
    var pnoiseP41: vec2<f32>;
    var pnoiseP42: vec2<f32>;
    var glacial: vec3<f32>;
    var localReefTempleOffset: vec2<f32>;
    var ray_8: vec3<f32>;
    var bed_4: vec3<f32>;
    var clarity: f32;
    var travel: f32;
    var trenchRadianceRo: vec3<f32>;
    var trenchRadianceRd: vec3<f32>;
    var trenchRadianceTime: f32;
    var trenchRadianceDaylight: f32;
    var trenchRadianceWeather: f32;
    var trenchRadianceVisibility: f32;
    var trenchRadianceTravel: f32;
    var tr: f32;
    var shoalInk: f32;
    var shoalWake: f32;
    var shoalLight: vec3<f32>;
    var i_23: i32;
    var group_1: vec4<f32>;
    var fromCentre: vec2<f32>;
    var j: i32;
    var fish: vec4<f32>;
    var len: f32;
    var strokePose: vec4<f32>;
    var depth_6: f32;
    var d_15: vec2<f32>;
    var dir: vec2<f32>;
    var q_13: vec2<f32>;
    var crossTrack: f32;
    var wag: f32;
    var along_4: f32;
    var flankTone: vec4<f32>;
    var bank_2: f32;
    var belly: vec4<f32>;
    var crossBody: vec2<f32>;
    var bankCos: f32;
    var oblique: f32;
    var breadth_1: f32;
    var flank: f32;
    var path_4: f32;
    var stroke: f32;
    var bodyEdge: f32;
    var fork: f32;
    var tailEdge: f32;
    var torso: f32;
    var finReach: f32;
    var finEdge: f32;
    var mask: f32;
    var visible: f32;
    var side: f32;
    var dome: f32;
    var facing_9: f32;
    var skinNormal: vec3<f32>;
    var sideLight: f32;
    var scales: f32;
    var eye: f32;
    var pigment: vec3<f32>;
    var sheen: f32;
    var skin: vec3<f32>;
    var stern: f32;
    var ridge_5: f32;
    var depth_7: f32;
    var delta_3: vec2<f32>;
    var side_5: vec2<f32>;
    var q_14: vec2<f32>;
    var eel: bool;
    var eelWaveZ: f32;
    var eelWaveTime: f32;
    var eelWaveVigor: f32;
    var along_5: f32;
    var girth: f32;
    var tail: f32;
    var localTailWidthForHookedFish: f32;
    var inside: f32;
    var shadow: f32;
    var sideFlash: f32;
    var flash: f32;
    var breaking_2: f32;
    var seam: f32;
    var chop: f32;
    var whale: f32;
    var whaleShear: f32;
    var fromWhale: vec2<f32>;
    var immersion_1: f32;
    var dv_1: vec2<f32>;
    var hc: f32;
    var hs: f32;
    var lf: f32;
    var lt: f32;
    var w_6: f32;
    var silhouette: vec2<f32>;
    var e: f32;
    var pectoral: f32;
    var fluke: f32;
    var fins: f32;
    var fl: f32;
    var soft: f32;
    var sh_1: f32;
    var wet_2: f32;
    var longitudinal: f32;
    var girth_1: f32;
    var waterline_1: f32;
    var shear_3: f32;
    var broken_2: f32;
    var offset_3: f32;
    var shoulder_3: f32;
    var trace: f32;

    // Surface colour, reflection and foam.
    var col: vec3<f32>;
    var exposure_3: f32;
    var brokenSky: f32;
    var litSea: f32;
    var incipient: f32;
    var scattered: f32;
    var crestScatter: vec3<f32>;
    var steepSide: f32;
    var transmitted_2: f32;
    var warmFaces: f32;
    var rough: f32;
    var dayRough: f32;
    var sunRough: f32;
    var waterSlope: vec2<f32>;
    var gradientX: vec2<f32>;
    var gradientY: vec2<f32>;
    var pixelVariance: f32;
    var materialVariance: f32;
    var filterVariance: f32;
    var a2_: f32;
    var H: vec3<f32>;
    var NH: f32;
    var denom: f32;
    var sunlitWind: f32;
    var wind3_: vec3<f32>;
    var along_6: vec3<f32>;
    var hx: f32;
    var cross2_: f32;
    var stretch: f32;
    var s2_: f32;
    var D: f32;
    var glintFade: f32;
    var a2Glint: f32;
    var dGlintDen: f32;
    var Dglint: f32;
    var Dtotal: f32;
    var Fh: f32;
    var halfMoon: vec3<f32>;
    var shortFacets: vec2<f32>;
    var ripples: f32;
    var slopeError: vec2<f32>;
    var width_6: f32;
    var ddx: vec2<f32>;
    var ddy: vec2<f32>;
    var variance_3: vec2<f32>;
    var covariance: f32;
    var det: f32;
    var ellipse: vec2<f32>;
    var facet: f32;
    var scatter: f32;
    var glints: f32;
    var incidence_2: f32;
    var fresnel: f32;
    var reach_10: f32;
    var lv: vec3<f32>;
    var ld: f32;
    var fleck: vec2<f32>;
    var sampleWaveDetailUv6: vec2<f32>;
    var facetN: vec3<f32>;
    var halfLamp: vec3<f32>;
    var width_7: f32;
    var incidence_3: f32;
    var glint: f32;
    var daylight: f32;
    var skyFill: f32;
    var contrast: f32;
    var falloff: f32;
    var foamCol: vec3<f32>;
    var rim: f32;
    var crestLight: vec3<f32>;
    var beaconLight: vec3<f32> = vec3(0f);
    var slit: vec3<f32>;
    var halfway: vec3<f32>;
    var facet_2: f32;
    var peak: f32;
    var broken_3: f32;
    var glint_2: f32;
    var overcast: f32;
    var opening: vec3<f32>;
    var radiance: vec3<f32>;
    var skyProbeUVD: vec3<f32>;
    var skyRadianceAtUv4: vec2<f32>;
    var skyRadianceAtLod4: f32;
    var across: vec3<f32>;
    var side_6: f32;
    var height_3: f32;
    var aperture: f32;
    var ridges_1: f32;
    var visible_3: f32;
    var skyFace: f32;
    var night: f32;
    var silver: f32;
    var fronds_1: vec3<f32>;
    var wet_3: vec3<f32>;
    var foamBody: f32;
    var foamMicro: f32;
    var lacyFoam: vec3<f32>;
    var d_16: vec2<f32>;
    var age_1: f32;
    var radius_8: f32;
    var grain: f32;
    var gap: f32;
    var ring: f32;
    var foamCloud: f32;
    var vesselShear: f32;
    var breakers: f32;
    var agitation: f32;
    var drift_6: vec2<f32>;
    var colony: f32;
    var pnoiseP43: vec2<f32>;
    var pnoiseP44: vec2<f32>;
    var uv_17: vec2<f32>;
    var film_3: vec4<f32>;
    var threads_3: f32;
    var colonyUV: vec2<f32>;
    var cell: vec2<f32>;
    var seed: f32;
    var hash12P: vec2<f32>;
    var where_: vec2<f32>;
    var hash12P2: vec2<f32>;
    var hash12P3: vec2<f32>;
    var area: f32;
    var pointLight: f32;
    var pulse: f32;
    var flecks_1: f32;
    var filaments_2: f32;
    var emission: f32;
    var light_7: f32;
    var submergedNormal: vec3<f32>;
    var ray_9: vec3<f32>;
    var uv_18: vec2<f32>;
    var edge_2: f32;
    var swim: vec3<f32>;
    var through_5: f32;
    var scatter_7: f32;
    var lum: vec3<f32>;
    var turn: f32;
    var churnUV: vec2<f32>;
    var torn: vec4<f32>;
    var shreds: f32;
    var beads: f32;
    var delta_4: vec3<f32>;
    var lightningDeltaP: vec3<f32>;
    var strike: vec3<f32>;
    var lit_8: f32;
    var reflected: f32;
    var exposed: f32;
    var kick: f32;
    var lightningIrradianceDelta: vec3<f32>;
    var hd: vec3<f32>;

    // Distance haze and the offshore rain column.
    var horizon_2: vec3<f32>;
    var skyColD: vec3<f32>;
    var skyColWithSun: bool;
    var skyColWithClouds: bool;
    var hz: f32;
    var fogF: f32;
    var rainPath: f32;
    var offshoreViewD: vec3<f32>;
    var offshoreViewRange: f32;
    var offshoreViewFairCover: f32;
    var offshoreViewCol: vec3<f32>;
    var offshoreViewWater: f32;
    var localWriteDepthOrCoverage: f32;
    var conditionAlongHullBelowHeightLimit: bool;
    var conditionInsideHullEnvelope: bool;
    var conditionLiesBetweenKeelAndCoaming: bool;
    var conditionNearBridgeDeck: bool;
    var conditionPassesLowerWakeBounds: bool;
    var conditionPassesUpperWakeBounds: bool;
    var conditionSkipInactiveBand: bool;
    var conditionTowardNearbyHullWall: bool;
    var conditionValidHullWallHit: bool;
    var conditionAscendingUnderBridge: bool;
    var conditionBridgeAftEdgePassed: bool;
    var conditionBridgeFootprintContainsRay: bool;
    var conditionCloseToTemple: bool;
    var conditionDiscardDistantSchool: bool;
    var conditionFishWithinHookRadius: bool;
    var conditionHasNearbyWhale: bool;
    var conditionInSwimmerRegion: bool;
    clearSun = 1f;
    V = unnamed.uCamPos - vWorld_1;
    dist = length(V);
    V = V / vec3(dist);
    let uBoatInvValue = unnamed.uBoatInv;
    let vWorld1Value = vWorld_1;
    // hide water inside hull
    hullLocal = (uBoatInvValue * vec4<f32>(vWorld1Value.x, vWorld1Value.y, vWorld1Value.z, 1f)).xyz;
    bl = vec3<f32>((abs(hullLocal[0u]) - unnamed.uHullSize[3u]) / unnamed.uHullSize[0u], hullLocal[1u] / unnamed.uHullSize[1u],
        hullLocal[2u] / unnamed.uHullSize[2u]);
    // Use the same heeled, immersed section for the contact shade and water cut.
    // A vertical wall covers half the incident hemisphere at its foot.
    insideHull = false;
    blockedSky = 0f;
    wallGap = 1000f;
    wallTop = 0f;
    let blValue = (abs(bl[2u]) < 3.497f);
    conditionAlongHullBelowHeightLimit = blValue;
    if blValue {
        conditionAlongHullBelowHeightLimit = (bl[1u] < 1.2f);
    }
    let phiWithinLengthAndHeight = conditionAlongHullBelowHeightLimit;
    conditionInsideHullEnvelope = phiWithinLengthAndHeight;
    if phiWithinLengthAndHeight {
        conditionInsideHullEnvelope = (abs(bl[0u]) < (1.13f + 2.7f * unnamed.uHullSize[1u] / unnamed.uHullSize[0u]));
    }
    if conditionInsideHullEnvelope {
        t = bl[2u] / 3.5f;
        keel = -0.62f * (1f - pow(abs(bl[2u]) / 3.62f, 3f)) - 0.02f;
        let tValue = t;
        let tValue2 = t;
        let tValue3 = t;
        let tValue4 = t;
        waistRiseAtZ = hullLocal[2u];
        let waistRiseAtSample = waistRiseAt(waistRiseAtZ);
        deck = 0.62f + max(tValue, 0f) * max(tValue2, 0f) * 0.36f + min(tValue3, 0f) * min(tValue4, 0f) * 0.08f + waistRiseAtSample
            / unnamed.uHullSize[1u];
        let blValue2 = (bl[1u] > keel);
        conditionLiesBetweenKeelAndCoaming = blValue2;
        if blValue2 {
            conditionLiesBetweenKeelAndCoaming = (bl[1u] < (deck + unnamed.uCoaming));
        }
        if conditionLiesBetweenKeelAndCoaming {
            hullT = pow(clamp((bl[1u] - keel) / (deck - keel), 0f, 1f), 1.1764706f);
            hullHBZ = bl[2u];
            let hullHBSample = hullHB(hullHBZ);
            beam = hullHBSample * pow(max(hullT * (2f - hullT), 0f), 0.3f);
            insideHull = (abs(bl[0u]) < (beam * 0.977f));
            wallGap = max(0f, abs(bl[0u]) - beam) * unnamed.uHullSize[0u];
            wallTop = (deck + unnamed.uCoaming) * unnamed.uHullSize[1u];
            height = max(0.001f, wallTop - hullLocal[1u]);
            nearEnd = 1f - smoothstep(3.1f, 3.497f, abs(bl[2u]));
            immersion = smoothstep(0f, 0.13f, bl[1u] - keel);
            lateral = 1f - smoothstep(1.5f, 2.6f, wallGap / unnamed.uHullSize[1u]);
            blockedSky = 0.5f * (1f - wallGap * inverseSqrt(wallGap * wallGap + height * height)) * nearEnd * immersion * lateral;
        }
    }
    // On a double canoe the spanned deck also screens skylight between the
    // floats. Its projected angular extent shrinks as the boat clears a trough.
    deckGap = max(vec2<f32>(abs(hullLocal[0u]) - unnamed.uBridgeDeck[0u], max(unnamed.uBridgeDeck[2u] - hullLocal[2u], hullLocal[2u]
        - unnamed.uBridgeDeck[3u])), vec2(0f));
    let uHullSizeValue = (unnamed.uHullSize[3u] > 0f);
    conditionNearBridgeDeck = uHullSizeValue;
    if uHullSizeValue {
        conditionNearBridgeDeck = (max(deckGap[0u], deckGap[1u]) < 2.6f);
    }
    nearBridge = conditionNearBridgeDeck;
    overhead = unnamed.uBridgeDeck[1u] - hullLocal[1u];
    let nearBridgeValue = nearBridge;
    let overheadValue = overhead;
    if (nearBridgeValue && (overheadValue > 0f)) {
        let uBridgeDeck0uValue = unnamed.uBridgeDeck[0u];
        let uBridgeDeck0uValue2 = unnamed.uBridgeDeck[0u];
        let zwValue = unnamed.uBridgeDeck.zw;
        bounds = vec4<f32>(-uBridgeDeck0uValue, uBridgeDeck0uValue2, zwValue.x, zwValue.y) - hullLocal.xxzz;
        projected = bounds * inverseSqrt(bounds * bounds + vec4(overhead * overhead));
        deckCover = 0.23f * (projected[1u] - projected[0u]) * (projected[3u] - projected[2u]) * (1f - smoothstep(1.5f, 2.6f,
            max(deckGap[0u], deckGap[1u])));
        blockedSky = blockedSky + deckCover * (1f - blockedSky);
    }
    xz = vXZ_1;
    seaRegionAtXz = vWorld_1.xz;
    let seaRegionAtSample = seaRegionAt(&seaRegionAtXz);
    localSea = seaRegionAtSample;
    farSeaRegionAtXz = vWorld_1.xz;
    let farSeaRegionAtSample = farSeaRegionAt(&farSeaRegionAtXz);
    farSea = farSeaRegionAtSample;
    // Wind roughness and rain progressively restore the open-ocean surface.
    fairSea = (1f - smoothstep(0.18f, 0.88f, max(unnamed.uGaleSea[0u], unnamed.uGaleSea[1u]))) * (1f - smoothstep(0.32f, 0.86f,
        unnamed.uSkyFog));
    glass = localSea[0u] * fairSea * (0.43f + 0.57f * smoothstep(-0.12f, 0.095f, unnamed.uSunDir[1u])) * (1f - 0.5f * unnamed.uDaySea[1u]);
    evening = localSea[1u] * fairSea * smoothstep(-0.18f, -0.025f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.14f, 0.46f,
        unnamed.uSunDir[1u])) * smoothstep(-0.34f, 0.37f, unnamed.uSunDir[0u]) * (1f - 0.82f * unnamed.uDaySea[2u]);
    clearSea = localSea[3u] * unnamed.uDaySea[0u] * fairSea;
    // The deep pocket follows the volcanic chain, tapering out into ordinary offshore water.
    basinOffset = vWorld_1.xz - unnamed.uInkBasin.xy;
    basinUV = vec2<f32>(dot(basinOffset, vec2<f32>(0.86f, 0.51f)), dot(basinOffset, vec2<f32>(-0.51f, 0.86f))) * unnamed.uInkBasin.zw;
    inkWater = 1f - smoothstep(0.11f, 1f, dot(basinUV, basinUV));
    fw = fwidth(xz);
    fp = max(length(fw), 0.002f);
    // Each emission is tagged with the water parcel beneath the transom.
    // Interpolate the track on that material grid so crests carry old foam.
    bd = vWorld_1.xz - unnamed.uBoatPos.xz;
    wakeSlope = vec2<f32>(0f, 0f);
    halfBeam = 1.12f * unnamed.uHullSize[0u];
    hullLength = 7f * unnamed.uHullSize[2u];
    wake = 0f;
    wakeC = 0f;
    wakeFoam = 0f;
    wakeScar = 0f;
    waterDx = dpdx(vWorld_1.xz);
    waterDy = dpdy(vWorld_1.xz);
    parcelDx = dpdx(vXZ_1);
    parcelDy = dpdy(vXZ_1);
    foamTexP = xz;
    foamTexFootprint = fp;
    let foamTexSample = foamTex(foamTexP, foamTexFootprint);
    ft = foamTexSample;
    let uTrailNValue = (unnamed.uTrailN > 1f);
    conditionPassesLowerWakeBounds = uTrailNValue;
    if uTrailNValue {
        conditionPassesLowerWakeBounds = all((vXZ_1 > unnamed.uTrailBounds.xy));
    }
    let phi_insideWakeLowerBounds = conditionPassesLowerWakeBounds;
    conditionPassesUpperWakeBounds = phi_insideWakeLowerBounds;
    if phi_insideWakeLowerBounds {
        conditionPassesUpperWakeBounds = all((vXZ_1 < unnamed.uTrailBounds.zw));
    }
    if conditionPassesUpperWakeBounds {
        portTrack = SternTrack(vec2<f32>(0f, 0f), vec2<f32>(0f, -1f), 1000000000f, 0f, 0f, 0f, 0f, 0f);
        starTrack = portTrack;
        twin = (unnamed.uHullSize[3u] > 0.01f);
        trailFlowAtI = 0i;
        let trailFlowAtSample = trailFlowAt(trailFlowAtI);
        fa = trailFlowAtSample;
        i = 0i;
        loop {
            if (i < 39i) {
                if (f32(i + 1i) >= unnamed.uTrailN) {
                    break;
                }
                a_14 = unnamed.uTrail[i];
                b = unnamed.uTrail[i + 1i];
                trailFlowAtI2 = i + 1i;
                let trailFlowAtSample2 = trailFlowAt(trailFlowAtI2);
                fb = trailFlowAtSample2;
                if ((b[2u] - a_14[2u]) <= 1.1f) {
                    first = (a_14[2u] <= (unnamed.uTrail[0i][2u] + 0.008f));
                    last = (f32(i + 2i) >= unnamed.uTrailN);
                    if twin {
                        let a14Value = a_14.xy + fa.xy;
                        let zwValue2 = a_14.zw;
                        let bValue = b.xy + fb.xy;
                        let zwValue3 = b.zw;
                        closestEmissionBest = portTrack;
                        closestEmissionWater = vXZ_1;
                        closestEmissionA = vec4<f32>(a14Value.x, a14Value.y, zwValue2.x, zwValue2.y);
                        closestEmissionB = vec4<f32>(bValue.x, bValue.y, zwValue3.x, zwValue3.y);
                        closestEmissionLoadA = fa.zz;
                        closestEmissionLoadB = fb.zz;
                        closestEmissionFirst = first;
                        closestEmissionLast = last;
                        closestEmission((&closestEmissionBest), (&closestEmissionWater), (&closestEmissionA), (&closestEmissionB),
                            (&closestEmissionLoadA), (&closestEmissionLoadB), (&closestEmissionFirst), (&closestEmissionLast));
                        portTrack = closestEmissionBest;
                        let a14Value2 = a_14.xy - fa.xy;
                        let zwValue4 = a_14.zw;
                        let bValue2 = b.xy - fb.xy;
                        let zwValue5 = b.zw;
                        closestEmissionBest2 = starTrack;
                        closestEmissionWater2 = vXZ_1;
                        closestEmissionA2 = vec4<f32>(a14Value2.x, a14Value2.y, zwValue4.x, zwValue4.y);
                        closestEmissionB2 = vec4<f32>(bValue2.x, bValue2.y, zwValue5.x, zwValue5.y);
                        closestEmissionLoadA2 = fa.ww;
                        closestEmissionLoadB2 = fb.ww;
                        closestEmissionFirst2 = first;
                        closestEmissionLast2 = last;
                        closestEmission((&closestEmissionBest2), (&closestEmissionWater2), (&closestEmissionA2), (&closestEmissionB2),
                            (&closestEmissionLoadA2), (&closestEmissionLoadB2), (&closestEmissionFirst2), (&closestEmissionLast2));
                        starTrack = closestEmissionBest2;
                    } else {
                        closestEmissionBest3 = portTrack;
                        closestEmissionWater3 = vXZ_1;
                        closestEmissionA3 = a_14;
                        closestEmissionB3 = b;
                        closestEmissionLoadA3 = fa.zw;
                        closestEmissionLoadB3 = fb.zw;
                        closestEmissionFirst3 = first;
                        closestEmissionLast3 = last;
                        closestEmission((&closestEmissionBest3), (&closestEmissionWater3), (&closestEmissionA3), (&closestEmissionB3),
                            (&closestEmissionLoadA3), (&closestEmissionLoadB3), (&closestEmissionFirst3), (&closestEmissionLast3));
                        portTrack = closestEmissionBest3;
                    }
                }
                fa = fb;
                continue;
            } else {
                break;
            }
            continuing {
                i = i + 1i;
            }
        }
        water = vXZ_1;
        pnoiseP = water * 0.25f + vec2<f32>(unnamed.uWorldT * 0.016f, 4.3f);
        pnoiseP2 = vec2<f32>(64f, 64f);
        let pnoiseSample = pnoise(pnoiseP, pnoiseP2);
        eddy = pnoiseSample;
        drainage = unnamed.uWindDir * ((eddy - 0.5f) * 0.61f + (ft - 0.5f) * 0.39f);
        foamUV = (water + drainage + vec2<f32>(eddy * 0.29f, unnamed.uWorldT * 0.048f)) * 0.375f - unnamed.uWindTravel * 0.008300781f;
        film = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, foamUV, parcelDx * 0.375f, parcelDy * 0.375f);
        grains = smoothstep(0.29f, 0.75f, ft + 0.46f * (eddy - 0.5f) + 0.3f * (film[3u] - 0.5f));
        brokenFilm = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, foamUV * 2f + film.xy * 0.08f + vec2<f32>(0.49f, 0.12f),
            parcelDx * 0.75f, parcelDy * 0.75f);
        fineFilm = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, foamUV * 4f - brokenFilm.xy * 0.11f + vec2<f32>(0.17f, 0.63f),
            parcelDx * 1.5f, parcelDy * 1.5f);
        cells = clamp(film[2u] * (0.26f + 0.92f * brokenFilm[3u]) + 0.52f * brokenFilm[2u] * fineFilm[3u] + 0.28f * fineFilm[2u] + 0.1f
            * film[3u], 0f, 1f);
        shadeTrackH = portTrack;
        shadeTrackHalfBeam = halfBeam;
        shadeTrackL = hullLength;
        shadeTrackEddy = eddy;
        shadeTrackGrains = grains;
        shadeTrackCells = cells;
        shadeTrackFp = fp;
        shadeTrackSlope = wakeSlope;
        shadeTrackWake = wake;
        shadeTrackCore = wakeC;
        shadeTrackFoam = wakeFoam;
        shadeTrackScar = wakeScar;
        shadeTrack((&shadeTrackH), (&shadeTrackHalfBeam), (&shadeTrackL), (&shadeTrackEddy), (&shadeTrackGrains), (&shadeTrackCells),
            (&shadeTrackFp), (&shadeTrackSlope), (&shadeTrackWake), (&shadeTrackCore), (&shadeTrackFoam), (&shadeTrackScar));
        wakeSlope = shadeTrackSlope;
        wake = shadeTrackWake;
        wakeC = shadeTrackCore;
        wakeFoam = shadeTrackFoam;
        wakeScar = shadeTrackScar;
        if twin {
            shadeTrackH2 = starTrack;
            shadeTrackHalfBeam2 = halfBeam;
            shadeTrackL2 = hullLength;
            shadeTrackEddy2 = eddy;
            shadeTrackGrains2 = grains;
            shadeTrackCells2 = cells;
            shadeTrackFp2 = fp;
            shadeTrackSlope2 = wakeSlope;
            shadeTrackWake2 = wake;
            shadeTrackCore2 = wakeC;
            shadeTrackFoam2 = wakeFoam;
            shadeTrackScar2 = wakeScar;
            shadeTrack((&shadeTrackH2), (&shadeTrackHalfBeam2), (&shadeTrackL2), (&shadeTrackEddy2), (&shadeTrackGrains2),
                (&shadeTrackCells2), (&shadeTrackFp2), (&shadeTrackSlope2), (&shadeTrackWake2), (&shadeTrackCore2), (&shadeTrackFoam2),
                (&shadeTrackScar2));
            wakeSlope = shadeTrackSlope2;
            wake = shadeTrackWake2;
            wakeC = shadeTrackCore2;
            wakeFoam = shadeTrackFoam2;
            wakeScar = shadeTrackScar2;
        }
    }
    // Evaluate against the incident surface, before the bow lifts it.
    bowRange = 8f * unnamed.uHullSize[2u] + unnamed.uHullSize[3u];
    if (dot(bd, bd) < (bowRange * bowRange)) {
        // Horizontal displacement moves water through a fixed rock survey.
        // Sample at the actual surface position, including inside the arch.
        local = hullLocal - unnamed.uBoatInv[1].xyz * (vWorld_1[1u] - vH_1);
        bowWaveP = local;
        let bowWaveSample = bowWave(bowWaveP);
        ridge = bowWaveSample;
        port = vec2<f32>(unnamed.uBoatInv[0][0u], unnamed.uBoatInv[2][0u]);
        fore = vec2<f32>(unnamed.uBoatInv[0][2u], unnamed.uBoatInv[2][2u]);
        wakeSlope = wakeSlope - (port * ridge[1u] + fore * ridge[2u]);
        lip = smoothstep(0.045f, 0.42f, ridge[3u]);
        // Fresh beads lie on displaced water parcels. The advancing crest
        // successively picks them up and leaves them behind along the planking.
        bubbles = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, vXZ_1 * 0.5f, parcelDx * 0.5f, parcelDy * 0.5f);
        flecks = smoothstep(0.32f, 0.68f, 0.51f * ft + 0.49f * bubbles[3u] + 0.33f * bubbles[2u]);
        wakeFoam = max(wakeFoam, lip * (0.17f + 0.72f * flecks));
        wake = max(wake, 0.54f * lip);
    }
    if (unnamed.uSunDir[1u] >= unnamed.uMoonDir[1u]) {
        localActiveLightDirection = unnamed.uSunDir;
    } else {
        localActiveLightDirection = unnamed.uMoonDir;
    }
    // Grazing sunlight or moonlight can disappear behind the next wave.
    // Follow the same direct source used by the vessel's shadow map.
    key = localActiveLightDirection;
    grazingKey = (1f - smoothstep(0.22f, 0.42f, key[1u])) * smoothstep(-0.018f, 0.008f, key[1u]);
    keyBearing = key.xz / vec2(max(0.001f, length(key.xz)));
    upwaveSlope = vec3<f32>(0f, 0f, 0f);
    N = vec3<f32>(0f, 1f, 0f);
    oceanSwell = N;
    jxx = 1f;
    jzz = 1f;
    jxz = 0f;
    shoulder = 0f;
    i_20 = 0i;
    loop {
        if (i_20 < 17i) {
            w = unnamed.uW[i_20];
            w2_ = unnamed.uW2_[i_20];
            let i20Value = (i_20 == 16i);
            conditionSkipInactiveBand = i20Value;
            if i20Value {
                conditionSkipInactiveBand = (w[3u] == 0f);
            }
            if conditionSkipInactiveBand {
                break;
            }
            lod = smoothstep(1.5f * fp, 5f * fp, w2_[3u]);
            th = w[2u] * dot(w.xy, xz) + w2_[2u];
            s = sin(th);
            c = cos(th);
            kA = w[2u] * w[3u] * lod;
            qk = w2_[0u] * kA * s;
            bound = w2_[1u] * smoothstep(5f * fp, 10f * fp, w2_[3u]);
            let kAValue = kA;
            waveProfileS = s;
            waveProfileC = c;
            waveProfileShape = bound;
            let waveProfileSample = waveProfile(waveProfileS, waveProfileC, waveProfileShape);
            dh = kAValue * waveProfileSample.y;
            N[0u] = N[0u] - w[0u] * dh;
            N[2u] = N[2u] - w[1u] * dh;
            N[1u] = N[1u] - qk;
            if (grazingKey > 0.001f) {
                // Exponentially average the rise toward the light over three reaches.
                // For sin(phase+k*x), that slope is k*(cos(phase)-k*r*sin(phase))/(1+(k*r)^2).
                along = dot(w.xy, keyBearing);
                q = vec3<f32>(0.85f, 3.6f, 16f) * (w[2u] * along);
                upwaveSlope = upwaveSlope + (vec3(c) - q * s) * (kA * along) / (vec3(1f) + q * q);
            }
            if (i_20 == 2i) {
                oceanSwell = N;
            }
            jxx = jxx - qk * w[0u] * w[0u];
            jzz = jzz - qk * w[1u] * w[1u];
            jxz = jxz - qk * w[0u] * w[1u];
            shoulder = shoulder + w2_[0u] * kA * (0.39f * s + 0.92f * c);
            continue;
        } else {
            break;
        }
        continuing {
            i_20 = i_20 + 1i;
        }
    }
    // The advected puff ruffles short waves ahead of the boat. Swell and
    // emitted wake keep their energy as the front passes through them.
    gust = 0.5f + 0.5f * clamp(vWindPuff_1, -1f, 1f);
    catspaw = smoothstep(0.08f, 0.68f, vWindPuff_1);
    capillary = unnamed.uDetail * mix(0.55f, 1.73f, smoothstep(0.19f, 0.83f, gust));
    chopUV = xz * 0.25f - unnamed.uWindTravel * 0.0625f;
    pnoiseP3 = chopUV;
    pnoiseP4 = vec2<f32>(64f, 64f);
    let pnoiseSample2 = pnoise(pnoiseP3, pnoiseP4);
    pnoiseP5 = chopUV + vec2(22.7f);
    pnoiseP6 = vec2<f32>(64f, 64f);
    let pnoiseSample3 = pnoise(pnoiseP5, pnoiseP6);
    warp = vec2<f32>(pnoiseSample2, pnoiseSample3) - vec2(0.5f);
    rotChop = mat2x2<f32>(vec2<f32>(1f, 1f), vec2<f32>(-1f, 1f)) * chopUV;
    pnoiseP7 = rotChop + vec2<f32>(7.3f, 13.1f);
    pnoiseP8 = vec2<f32>(64f, 64f);
    let pnoiseSample4 = pnoise(pnoiseP7, pnoiseP8);
    pnoiseP9 = rotChop + vec2<f32>(31.7f, 5.9f);
    pnoiseP10 = vec2<f32>(64f, 64f);
    let pnoiseSample5 = pnoise(pnoiseP9, pnoiseP10);
    warp2_ = vec2<f32>(pnoiseSample4, pnoiseSample5) - vec2(0.5f);
    // In light air the first short ripples appear in separate wind patches.
    // A passing swell and the disturbed water behind the boat stay mobile.
    lightAir = unnamed.uDaySea[0u] * (1f - smoothstep(0.33f, 0.87f, unnamed.uDaySea[1u])) * (1f - max(glass, evening));
    breath = smoothstep(0.006f, 0.24f, unnamed.uDaySea[1u]) * smoothstep(0.38f, 0.62f, gust + 0.36f * warp[0u] + 0.13f * warp[1u]);
    windSkin = mix(1f, 0.07f + 1.76f * breath, lightAir);
    // Falling rain dissipates the short wind waves fastest in the absence of
    // a strong wind. The longer waves and the separate impact rings survive.
    beaten = unnamed.uRain * (1f - 0.88f * unnamed.uStreak);
    capillary = capillary * (windSkin * (1f - 0.5f * beaten));
    J = jxx * jzz - jxz * jxz;
    // The two horizontal tangents shear across each other where a crossing sea folds.
    // The change in the actual mesh elevation includes both the refracted
    // phase gradient and the amplitude gradient at the edge of a reef shadow.
    screenSlope = vec2<f32>(dpdx(vShoreSwell_1[2u]), dpdy(vShoreSwell_1[2u]));
    parcelArea = parcelDx[0u] * parcelDy[1u] - parcelDx[1u] * parcelDy[0u];
    if (abs(parcelArea) > 0.0000001f) {
        localCoastSlopeFromFootprint = (vec2<f32>(parcelDy[1u], -parcelDy[0u]) * screenSlope[0u] + vec2<f32>(-parcelDx[1u], parcelDx[0u])
            * screenSlope[1u]) / vec2(parcelArea);
    } else {
        localCoastSlopeFromFootprint = vec2<f32>(0f, 0f);
    }
    shoreSlope = localCoastSlopeFromFootprint;
    let nComponents = N.xz - (vSetSlope_1 + shoreSlope);
    N[0u] = nComponents.x;
    N[2u] = nComponents.y;
    let oceanSwellComponents = oceanSwell.xz - shoreSlope;
    oceanSwell[0u] = oceanSwellComponents.x;
    oceanSwell[2u] = oceanSwellComponents.y;
    analytic = vec3<f32>(N[0u] * jzz - N[2u] * jxz, J, N[2u] * jxx - N[0u] * jxz);
    N = mix(N, analytic, vec3(unnamed.uGaleSea[0u]));
    let nComponents2 = N.xz - vPassageFace_1.xy * N[1u];
    N[0u] = nComponents2.x;
    N[2u] = nComponents2.y;
    let oceanSwellComponents2 = oceanSwell.xz - vPassageFace_1.xy * oceanSwell[1u];
    oceanSwell[0u] = oceanSwellComponents2.x;
    oceanSwell[2u] = oceanSwellComponents2.y;
    let nComponents3 = N.xz + wakeSlope;
    N[0u] = nComponents3.x;
    N[2u] = nComponents3.y;
    swellNormal = normalize(N);
    movingSea = max(unnamed.uDaySea[0u] * unnamed.uDaySea[1u], unnamed.uGaleSea[0u]) * (1f - smoothstep(0.36f, 0.88f, glass)) * (1f
        - 0.83f * evening);
    windFace = smoothstep(-0.15f, 0.26f, dot(swellNormal.xz, unnamed.uWindDir));
    crestLoad = smoothstep(0.018f, 0.24f, 1f - J);
    packetCover = smoothstep(0.26f, 0.75f, gust + 0.15f * (windFace - 0.5f) + 0.12f * crestLoad);
    capRidge = 0f;
    unresolvedVariance = 0f;
    carrierSlope = vec2<f32>(0f, 0f);
    i_21 = 17i;
    if (unnamed.uRippleBake > 0.5f) {
        // The first twelve detail waves, as ripple-bake.frag summed them, filtered over this pixel. What the loop below
        // multiplies into each wave is applied to the sum: the wind and wake on the water, the harmonic's strength and the
        // crest light. The per-wave bend becomes one displacement of the tile, which keeps crossing trains from a lattice.
        let rippleUV = (xz + 0.17f * warp + 0.08f * warp2_) / unnamed.uRippleTile;
        let rippleDx = parcelDx / unnamed.uRippleTile;
        let rippleDy = parcelDy / unnamed.uRippleTile;
        let rippleSlope = textureSampleGrad(uRippleSlope_image, uRippleSlope_sampler, rippleUV, rippleDx, rippleDy);
        let rippleCrest = textureSampleGrad(uRippleCrest_image, uRippleCrest_sampler, rippleUV, rippleDx, rippleDy);
        let rippleAmplitude = (capillary + wake * 0.7f + wakeC * 0.45f) * (0.78f + 0.32f * (warp[0u] + 0.45f * warp2_[1u]));
        let lean = 0.28f * movingSea * (0.2f + 0.8f * packetCover);
        let ripple = (rippleSlope.xy + lean * rippleSlope.zw) * rippleAmplitude;
        N[0u] = N[0u] - ripple.x;
        N[2u] = N[2u] - ripple.y;
        carrierSlope = carrierSlope + rippleCrest.xy * rippleAmplitude;
        capRidge = capRidge + rippleCrest[2u] * rippleAmplitude * (0.2f + 0.8f * windFace);
        unresolvedVariance = unresolvedVariance
            + rippleAmplitude * rippleAmplitude * max(0f, rippleCrest[3u] - dot(rippleSlope.xy, rippleSlope.xy));
        i_21 = 29i;
    }
    loop {
        if (i_21 < 33i) {
            w_5 = unnamed.uW[i_21];
            w2 = unnamed.uW2_[i_21];
            // Short crests lose coherence across their width. At grazing angles a
            // pixel can span several crest lengths even when its along-wave phase is constant.
            transverse = vec2<f32>(-w_5[1u], w_5[0u]);
            cycles = vec2<f32>(dot(w_5.xy, parcelDx), dot(w_5.xy, parcelDy)) / vec2(w2[3u]);
            breadth = vec2<f32>(dot(transverse, parcelDx), dot(transverse, parcelDy)) * 0.18f / vec2(w2[3u]);
            // At arm's length an impact has a short dimple, a travelling capillary
            // crest and a weaker follower. The next drop does not strike the same spot.
            footprint = max(abs(cycles), abs(breadth));
            frequency = max(footprint[0u], footprint[1u]);
            power = dot(cycles, cycles) + dot(breadth, breadth);
            directionalLod = exp2(-2.37f * power) * (1f - smoothstep(0.29f, 0.59f, frequency));
            // Centimetre packets end across their crests as well as along their
            // bearing. Filter them over the full pixel before their intersections
            // resolve into rows of dots; longer trains retain a directional response.
            capillaryLod = smoothstep(2.5f * fp, 9f * fp, w2[3u]);
            lod_3 = mix(capillaryLod, directionalLod, smoothstep(0.22f, 0.58f, w2[3u]));
            band = f32(i_21 - 17i);
            // Keep the directional metre waves, then hand the shorter crests to the
            // filtered high-precision spectral cascades so crossing trains never form a lattice.
            bend = dot(transverse, warp) + 0.45f * dot(w_5.xy, warp2_);
            bandWeight = mix(0.76f, 0.22f, smoothstep(3f, 11f, band));
            slopeAmplitude = w_5[2u] * w_5[3u] * bandWeight * (capillary + wake * 0.7f + wakeC * 0.45f) * (0.78f + 0.32f * bend);
            unresolvedVariance = unresolvedVariance + 0.5f * slopeAmplitude * slopeAmplitude * (1f - lod_3 * lod_3);
            if (lod_3 == 0f) {
                continue;
            }
            // The two scales are sampled in water coordinates so the flashes move
            // with the surface, including when the floating origin is shifted.
            drift = mix(0.72f, 1.28f, smoothstep(0f, 15f, band));
            th_1 = w_5[2u] * dot(w_5.xy, xz) + w2[2u] + drift * bend;
            c_7 = cos(th_1);
            kA_1 = slopeAmplitude * lod_3;
            if (i_21 < 22i) {
                carrier = sin(th_1);
                bound_2 = 0.28f * movingSea * (0.2f + 0.8f * packetCover) * smoothstep(0.03f, 0.58f, carrier + 0.19f);
                capRidge = capRidge + kA_1 * lod_3 * max(0f, carrier) * (0.2f + 0.8f * windFace);
                harmonic = exp2(-7.11f * power) * (1f - smoothstep(0.29f, 0.59f, 2f * frequency));
                c_7 = c_7 + bound_2 * harmonic * (2f * carrier * c_7);
            }
            slope = w_5.xy * (kA_1 * c_7);
            if (i_21 < 20i) {
                carrierSlope = carrierSlope + slope;
            }
            let nComponents4 = N.xz - slope;
            N[0u] = nComponents4.x;
            N[2u] = nComponents4.y;
            continue;
        } else {
            break;
        }
        continuing {
            i_21 = i_21 + 1i;
        }
    }
    // Five non-orthogonal, incommensurate-ratio spectral cascades (31.0m, 16.5m, 14.9m, 8.16m, 5.24m)
    // sampled from the 144-mode Fourier spectrum with anisotropic mipmapping.
    // Integer sixteenths keep phases continuous across 256 m origin shifts and 4096 m wind wrap.
    baseUV = xz * 0.0625f;
    advUV = unnamed.uWindTravel * 0.0625f;
    sheetUV = (xz - unnamed.uWindTravel * 0.25f + warp * 0.74f - swellNormal.xz * 0.63f) * 0.0625f;
    wavelet = textureSample(uSeaFilm_image, uSeaFilm_sampler, sheetUV);
    folded = vec4<f32>(0.5f, 0.5f, 0.5f, 0.5f);
    uv0_ = mat2x2<f32>(vec2<f32>(0.5f, 0.125f), vec2<f32>(-0.125f, 0.5f)) * (baseUV - advUV * 0.1875f + warp * 0.055f - swellNormal.xz
        * 0.035f) + vec2<f32>(0.13f, 0.41f);
    uv1_ = mat2x2<f32>(vec2<f32>(0.9375f, -0.25f), vec2<f32>(0.25f, 0.9375f)) * (baseUV - advUV * 0.25f + warp * 0.048f
        - swellNormal.xz * 0.04f) + vec2<f32>(0.37f, 0.19f);
    uv2_ = mat2x2<f32>(vec2<f32>(0.875f, 0.625f), vec2<f32>(-0.625f, 0.875f)) * (baseUV - advUV * 0.1875f + warp2_ * 0.052f)
        + vec2<f32>(0.61f, 0.29f);
    uv3_ = mat2x2<f32>(vec2<f32>(1.8125f, -0.75f), vec2<f32>(0.75f, 1.8125f)) * (baseUV - advUV * 0.375f + warp * 0.03f)
        + vec2<f32>(0.23f, 0.71f);
    sampleWaveDetailUv = uv0_;
    let sampleWaveDetailSample = sampleWaveDetail(sampleWaveDetailUv);
    d0_ = sampleWaveDetailSample;
    sampleWaveDetailUv2 = uv1_;
    let sampleWaveDetailSample2 = sampleWaveDetail(sampleWaveDetailUv2);
    d1_ = sampleWaveDetailSample2;
    sampleWaveDetailUv3 = uv2_;
    let sampleWaveDetailSample3 = sampleWaveDetail(sampleWaveDetailUv3);
    d2 = sampleWaveDetailSample3;
    sMacro = transpose(mat2x2<f32>(vec2<f32>(0.5f, 0.125f), vec2<f32>(-0.125f, 0.5f))) * d0_.xy * 1.943f;
    sMedA = transpose(mat2x2<f32>(vec2<f32>(0.9375f, -0.25f), vec2<f32>(0.25f, 0.9375f))) * d1_.xy * 1.031f;
    sCapA = transpose(mat2x2<f32>(vec2<f32>(0.9375f, -0.25f), vec2<f32>(0.25f, 0.9375f))) * d1_.zw * 1.031f;
    sMedB = transpose(mat2x2<f32>(vec2<f32>(0.875f, 0.625f), vec2<f32>(-0.625f, 0.875f))) * d2.xy * 0.93f;
    sCapB = transpose(mat2x2<f32>(vec2<f32>(0.875f, 0.625f), vec2<f32>(-0.625f, 0.875f))) * d2.zw * 0.93f;
    microFade = 1f - smoothstep(0.045f, 0.42f, fp);
    if (microFade > 0.001f) {
        sampleWaveDetailUv4 = uv3_;
        let sampleWaveDetailSample4 = sampleWaveDetail(sampleWaveDetailUv4);
        localDetailMicroSlope = transpose(mat2x2<f32>(vec2<f32>(1.8125f, -0.75f), vec2<f32>(0.75f, 1.8125f))) * sampleWaveDetailSample4.zw * 0.51f
            * microFade;
    } else {
        localDetailMicroSlope = vec2<f32>(0f, 0f);
    }
    sMicro = localDetailMicroSlope;
    ultraFade = 1f - smoothstep(0.015f, 0.14f, fp);
    uv4_ = mat2x2<f32>(vec2<f32>(2.8125f, 1.1875f), vec2<f32>(-1.1875f, 2.8125f)) * (baseUV - advUV * 0.4375f + warp2_ * 0.02f)
        + vec2<f32>(0.47f, 0.83f);
    if (ultraFade > 0.001f) {
        sampleWaveDetailUv5 = uv4_;
        let sampleWaveDetailSample5 = sampleWaveDetail(sampleWaveDetailUv5);
        localDetailUltraSlope = transpose(mat2x2<f32>(vec2<f32>(2.8125f, 1.1875f), vec2<f32>(-1.1875f, 2.8125f))) * sampleWaveDetailSample5.zw
            * 0.328f * ultraFade;
    } else {
        localDetailUltraSlope = vec2<f32>(0f, 0f);
    }
    sUltra = localDetailUltraSlope;
    mediumSlope = sMacro * 0.46f + sMedA * 0.48f + sMedB * 0.34f;
    facetSlope = sCapA * 0.52f + sCapB * 0.4f + sMicro * 0.5f + sUltra * 0.44f;
    seaWind = max(unnamed.uDaySea[1u], unnamed.uGaleSea[0u]);
    energy = capillary * (1f - 0.42f * beaten) * (1f - 0.85f * unnamed.uMirror);
    unresolvedVariance = unresolvedVariance + 0.016f * smoothstep(0.035f, 0.38f, fp) * energy * seaWind;
    lane = smoothstep(0.18f, 0.78f, gust);
    shortWeight = 0.76f + 0.22f * lane + 0.12f * min(1f, wake + wakeC);
    N = mix(N, normalize(mix(swellNormal, normalize(N), vec3(shortWeight))), vec3(unnamed.uDaySea[0u]));
    rippleExposure = mix(0.44f, 1.18f, packetCover) * (0.7f + 0.3f * crestLoad);
    fairSlope = mediumSlope * (0.46f + 0.52f * rippleExposure) + facetSlope * (0.46f + 0.56f * windFace) * (0.68f + 0.32f * lane);
    galeSlope = mediumSlope * 0.84f + facetSlope * 0.8f;
    if (unnamed.uGaleSea[0u] > 0.001f) {
        // Wind-sheared capillary striations racing across steep storm wave faces.
        windAcross = vec2<f32>(-unnamed.uWindDir[1u], unnamed.uWindDir[0u]);
        shearAxis = unnamed.uWindDir * dot(facetSlope, unnamed.uWindDir) * 1.38f + windAcross * dot(facetSlope, windAcross) * 0.72f;
        galeSlope = mix(galeSlope, mediumSlope * 0.82f + shearAxis * 0.88f, vec2(unnamed.uGaleSea[0u] * 0.65f));
    }
    seaSlope = mix(fairSlope, galeSlope, vec2(unnamed.uGaleSea[0u]));
    seaSlope = seaSlope * inverseSqrt(1f + 0.65f * dot(seaSlope, seaSlope));
    // Weather and light vary continuously. The same moving facets survive
    // dawn and dusk; wind, shelter and the mirror sea control their strength.
    nightAmp = energy * (0.16f + 0.64f * unnamed.uDaySea[1u]) * (1f - 0.85f * max(glass, evening * 0.7f));
    dayAmp = windSkin * (1f - 0.42f * beaten) * mix(0.4f, 1.06f, unnamed.uDaySea[1u]) * (0.55f + 0.45f * movingSea);
    galeAmp = (1f - 0.46f * beaten) * (0.68f + 0.32f * smoothstep(-0.16f, 0.26f, dot(swellNormal.xz, unnamed.uWindDir)));
    amplitude = mix(mix(nightAmp, dayAmp, unnamed.uDaySea[0u]), galeAmp, unnamed.uGaleSea[0u]);
    // Rising micro-bubbles and surface shear damp fine wind capillaries inside the aged wake scar.
    scarDamp = 1f - 0.48f * wakeScar;
    let nComponents5 = N.xz - seaSlope * (amplitude * scarDamp);
    N[0u] = nComponents5.x;
    N[2u] = nComponents5.y;
    capRidge = capRidge + length(facetSlope) * 0.16f * windFace * movingSea * (1f - smoothstep(0.06f, 0.5f, fp)) * scarDamp;
    if (unnamed.uGaleSea[0u] > 0.001f) {
        crossSea = mat2x2<f32>(vec2<f32>(2f, 1f), vec2<f32>(-1f, 2f));
        otherUV = crossSea * ((xz - unnamed.uWindTravel * 0.125f) * 0.0625f) + warp * 0.031f + vec2<f32>(0.311f, 0.727f);
        folded = textureSample(uSeaFilm_image, uSeaFilm_sampler, otherUV);
    }
    dryNormal = normalize(N);
    rainSheen = 0f;
    rainShadow = 0f;
    if (unnamed.uRain > 0.001f) {
        footprint_2 = max(length(waterDx), length(waterDy));
        shear = smoothstep(0.035f, 0.31f, length(dryNormal.xz) + 0.24f * unnamed.uStreak + 0.1f * crestLoad);
        let footprint2Value = footprint_2;
        let distValue = dist;
        if ((footprint2Value < 0.18f) && (distValue < 57f)) {
            layer = 0i;
            loop {
                if (layer < 2i) {
                    if (layer == 0i) {
                        localDropletGrid = xz * 1.25f;
                    } else {
                        localDropletGrid = mat2x2<f32>(vec2<f32>(2f, 1f), vec2<f32>(-1f, 2f)) * xz + vec2<f32>(17f, 9f);
                    }
                    g = localDropletGrid;
                    let gValue = g;
                    let layerValue = layer;
                    let layerValue2 = layer;
                    rainStrikeCell = floor(gValue);
                    rainStrikeTime = unnamed.uWorldT;
                    rainStrikePeriod = select(256f, 320f, (layerValue == 0i));
                    rainStrikeSalt = select(1039u, 157u, (layerValue2 == 0i));
                    let rainStrikeSample = rainStrike(rainStrikeCell, rainStrikeTime, rainStrikePeriod, rainStrikeSalt);
                    hit = rainStrikeSample;
                    alive = smoothstep(hit[3u] * 0.94f, hit[3u] * 0.94f + 0.057f, unnamed.uRain);
                    t_10 = hit[2u];
                    let t10Value = t_10;
                    let aliveValue = alive;
                    if ((t10Value <= 0f) || (aliveValue < 0.001f)) {
                        continue;
                    }
                    dg = fract(g) - hit.xy;
                    if (layer == 0i) {
                        localDropletOffset = dg * 0.8f;
                    } else {
                        localDropletOffset = mat2x2<f32>(vec2<f32>(0.4f, -0.2f), vec2<f32>(0.2f, 0.4f)) * dg;
                    }
                    // The mirror already contains the channel. An extended cloud source
                    // reaches rough facets and bubbles outside that sharp reflection.
                    delta = localDropletOffset;
                    drift_3 = 0.025f * smoothstep(0f, 0.5f, t_10) * unnamed.uGaleSea[0u];
                    delta = delta - unnamed.uWindDir * drift_3;
                    size = fract((hit[0u] * 0.79f + hit[1u]) * 13.1f);
                    delta = delta - unnamed.uWindDir * dot(delta, unnamed.uWindDir) * 0.24f * unnamed.uGaleSea[0u];
                    r = max(0.002f, length(delta));
                    pace = select(0.29f, 0.34f, (layer == 0i)) * (0.84f + 0.27f * size);
                    // Filter the solid angle subtended by this water pixel. Differentiate
                    // the ray rather than the wrapped longitude at the probe's meridian.
                    radial = delta / vec2(r);
                    pace = pace * (1f + dot(radial, swellNormal.xz) * 0.31f);
                    pixel_2 = vec2<f32>(dot(parcelDx, radial), dot(parcelDy, radial));
                    radius = 0.008f + t_10 * pace;
                    spread = 0.0055f + 0.004f * size + 0.014f * t_10;
                    sigma = sqrt(spread * spread + 0.1f * dot(pixel_2, pixel_2));
                    front = (r - radius) / sigma;
                    back = (r - radius + 0.052f) / sigma;
                    crests = front * exp(-0.5f * front * front) - 0.47f * back * exp(-0.5f * back * back);
                    skirt = 1f - smoothstep(select(0.084f, 0.126f, (layer == 0i)), select(0.113f, 0.187f, (layer == 0i)), radius);
                    dimple = t_10 * exp(-19f * t_10 - 950f * r * r) * 19f;
                    // A new crown is round. As it spreads over a sloping wave the
                    // windward arc steepens and the travelling ripple loses sections.
                    angle = dot(radial, (hit.xy - vec2(0.5f)) * 17f + vec2<f32>(3f, 1.8f)) + hit[3u] * 11f;
                    lee = dot(radial, unnamed.uWindDir + swellNormal.xz * 1.7f);
                    arc = smoothstep(-0.34f, 0.49f, 0.78f * sin(angle) + 0.57f * lee);
                    fray = smoothstep(0.011f, 0.061f, radius) * min(1f, 0.24f + 0.64f * shear + 0.32f * unnamed.uRain);
                    arcCover = mix(1f, 0.035f + 0.965f * arc, fray);
                    impulse = alive * skirt * spread / sigma * arcCover;
                    strength = select(0.23f, 0.32f, (layer == 0i)) * (0.78f + 0.3f * hit[3u]) * impulse;
                    let nComponents6 = N.xz + radial * (crests * smoothstep(0.004f, 0.048f, t_10) - dimple) * strength;
                    N[0u] = nComponents6.x;
                    N[2u] = nComponents6.y;
                    // The face turned to the bright sky catches a short crescent; a new
                    // crown catches all bearings briefly while draining back into the sea.
                    bright = unnamed.uSunDir.xz * 0.59f + V.xz + vec2<f32>(0.002f, 0.001f);
                    lit = smoothstep(-0.12f, 0.93f, dot(radial, bright / vec2(max(0.001f, length(bright)))));
                    ridge_4 = exp(-front * front * 1.9f) + 0.26f * exp(-back * back * 2.5f);
                    crownRadius = (r - 0.01f - 0.17f * t_10) / sigma;
                    crown = exp(-crownRadius * crownRadius - 27f * t_10);
                    event = impulse * (0.37f + 0.63f * size * size) * smoothstep(0f, 0.028f, t_10) * (1f - smoothstep(0.095f, 0.18f,
                        footprint_2)) * (1f - 0.52f * unnamed.uStreak);
                    rainSheen = rainSheen + event * (ridge_4 * (0.045f + 0.65f * lit) + crown * (0.13f + 0.54f * lit));
                    rainShadow = rainShadow + event * ridge_4 * (0.31f - 0.24f * lit);
                    continue;
                } else {
                    break;
                }
                continuing {
                    layer = layer + 1i;
                }
            }
        }
        // Many smaller drops merge into rough moving patches before individual
        // circles shrink below a pixel. Both spatial transforms wrap after 256 m.
        shower = textureSample(uSeaFilm_image, uSeaFilm_sampler, (xz - unnamed.uWindTravel * 0.5f) * 0.0625f + vec2<f32>(0.37f, 0.13f)).z;
        field = xz * 0.25f + warp * 0.21f;
        crossWind = mat2x2<f32>(vec2<f32>(2f, 1f), vec2<f32>(-1f, 2f));
        let uWorldTValue = unnamed.uWorldT;
        filmTime = uWorldTValue - floor(uWorldTValue / 256f) * 256f;
        rainGrain = textureSample(uSeaFilm_image, uSeaFilm_sampler, field + vec2<f32>(0.125f, -0.1875f) * filmTime).xy - vec2(0.5f);
        rainGrain = rainGrain + transpose(crossWind) * (textureSample(uSeaFilm_image, uSeaFilm_sampler, crossWind * field
            + vec2<f32>(-0.0625f, 0.125f) * filmTime).xy - vec2(0.5f)) * 0.34f;
        let nComponents7 = N.xz + rainGrain * (0.056f + 0.28f * shower) * unnamed.uRain * (1f - smoothstep(0.34f, 1.1f, footprint_2));
        N[0u] = nComponents7.x;
        N[2u] = nComponents7.y;
    }
    N = normalize(N);
    // --- islands: shallows & shore surf ---
    shallow = 0f;
    shore = 0f;
    blackSilt = 0f;
    rockFoam = 0f;
    rockBottom = 0f;
    // Tideline (Rino Lovreglio): trace the view through the moving surface and
    // filter the bottom return by its water path. Our source is the keel survey.
    bedPoint = vec2<f32>(0f, 0f);
    bedOffset = vec2<f32>(0f, 0f);
    bedPath = 0f;
    bedDepth = 0f;
    bedRock = 0f;
    bedWindow = 0f;
    shoalingSlope = vec2<f32>(0f, 0f);
    i_22 = 0i;
    loop {
        if (i_22 < 6i) {
            if (f32(i_22) >= unnamed.uIslN) {
                break;
            }
            dv = vWorld_1.xz - unnamed.uIslA[i_22].xy;
            R = unnamed.uIslA[i_22][2u];
            r_3 = length(dv);
            if (r_3 > (R * 1.6f + 300f)) {
                continue;
            }
            th_2 = atan2(dv[1u], dv[0u]);
            a_15 = unnamed.uIslB[i_22];
            p = unnamed.uIslC[i_22];
            sh = 1f + a_15[0u] * sin(2f * th_2 + p[0u]) + a_15[1u] * sin(3f * th_2 + p[1u]) + a_15[2u] * sin(5f * th_2 + p[2u])
                + a_15[3u] * sin(7f * th_2 + p[3u]);
            dd = (r_3 / (R * sh) - 1f) * R;
            if (unnamed.uIslA[i_22][3u] < 0f) {
                blackSilt = max(blackSilt, exp(-max(dd, 0f) / (23f + R * 0.36f)));
            }
            if (unnamed.uSurveyLayer[i_22].value.x > 0i) {
                if (r_3 > (1.7f * R)) {
                    continue;
                }
                localIslandRelativeXZ = vWorld_1.xz - unnamed.uIslA[i_22].xy;
                let local26Value = localIslandRelativeXZ / vec2(3.4f * R) + vec2(0.5f);
                let uSurveyLayerValue = vec3<f32>(local26Value.x, local26Value.y, f32(unnamed.uSurveyLayer[i_22].value.x - 1i));
                survey = textureSampleLevel(uShoreSurvey_image, uShoreSurvey_sampler, vec2<f32>(uSurveyLayerValue.x,
                    uSurveyLayerValue.y), i32(uSurveyLayerValue.z), 0f);
                bed = survey[0u] * 20f + -9f;
                // Follow the view through the moving film to each fish's own depth.
                d = (survey[1u] - 0.5f) * 80f;
                // Longer rays through the trough lose more red; thin raised shoulders
                // scatter more of the sky back toward the eye.
                depth = max(0f, vWorld_1[1u] - bed);
                rockBottom = max(rockBottom, exp(-depth * 0.22f) * (1f - smoothstep(19f, 37f, d)));
                let bedValue = bed;
                let depthValue = depth;
                if ((bedValue > -8.95f) && (depthValue < 12f)) {
                    ray = refract(-V, N, 0.75f);
                    // Longer paths absorb red and green light. The blue of deep water
                    // is visible between the green sunlit shoulders, including in shade.
                    path = depth / max(0.36f, -ray[1u]);
                    bedUV = (localIslandRelativeXZ + ray.xz * path) / vec2(3.4f * R) + vec2(0.5f);
                    let bedUVValue = bedUV;
                    let uSurveyLayerValue2 = vec3<f32>(bedUVValue.x, bedUVValue.y, f32(unnamed.uSurveyLayer[i_22].value.x - 1i));
                    hitBed = textureSampleLevel(uShoreSurvey_image, uShoreSurvey_sampler, vec2<f32>(uSurveyLayerValue2.x,
                        uSurveyLayerValue2.y), i32(uSurveyLayerValue2.z), 0f).x * 20f + -9f;
                    path = path * clamp(depth / max(0.04f, depth + hitBed - bed), 0.52f, 1.75f);
                    window = 1f - smoothstep(6f, 8.95f, -bed);
                    visibility = exp(-path * 0.18f) * window;
                    if (visibility > shallow) {
                        shallow = visibility;
                        bedWindow = window;
                        bedPath = path;
                        bedDepth = path * -ray[1u];
                        bedOffset = ray.xz * path;
                        bedPoint = localIslandRelativeXZ + bedOffset;
                        bedRock = 1f;
                    }
                }
                // Each incoming swell breaks once. Its moving front follows the height
                // and direction of the arriving waves and leaves thinning foam in its lee.
                run = clamp(unnamed.uWaveH, 0.08f, 3f);
                // A partially exposed disk and the projected width of the water pixel
                // soften the moving edge. Diffuse cloud reflections still reach the trough.
                width = 5.6f + 3.4f * run;
                if (abs(d) < (3f * width)) {
                    seaward = survey.zw * 2f - vec2(1f);
                    seaward = seaward / vec2(max(length(seaward), 0.01f));
                    // A near-grazing pixel may include both sides of several crests. Estimate
                    // their mean positive projected area; a point sample clips the whole strip
                    // to dark water when its central wind facet turns away from the eye.
                    facing = smoothstep(-0.73f, 0.68f, -dot(seaward, unnamed.uW[0i].xy));
                    // The rising face receives a wider slice of sky than the sheltered trough.
                    // Let coherent swell shape this illumination before adding sharp sun glints.
                    exposure = 0.28f + 0.72f * facing;
                    foot = vWorld_1.xz - seaward * d;
                    swell = unnamed.uW[0i][2u] * dot(unnamed.uW[0i].xy, foot) + unnamed.uW2_[0i][2u] + vShoreSwell_1[0u];
                    crossing = unnamed.uW[1i][2u] * dot(unnamed.uW[1i].xy, foot) + unnamed.uW2_[1i][2u];
                    pnoiseP11 = (localIslandRelativeXZ + warp * 0.91f) * 0.1875f;
                    pnoiseP12 = vec2<f32>(64f, 64f);
                    let pnoiseSample6 = pnoise(pnoiseP11, pnoiseP12);
                    fissures = pnoiseSample6;
                    pnoiseP13 = localIslandRelativeXZ * 0.0625f;
                    pnoiseP14 = vec2<f32>(64f, 64f);
                    let pnoiseSample7 = pnoise(pnoiseP13, pnoiseP14);
                    cove = pnoiseSample7;
                    advance = swell * 0.15915494f - d / (width * 1.48f) + 0.15f * sin(crossing) + 0.28f * (cove - 0.5f) + 0.1f
                        * (fissures - 0.5f);
                    cycle = fract(advance);
                    crest = abs(fract(advance + 0.5f) - 0.5f);
                    pixel_3 = min(0.075f, fp / (width * 1.48f));
                    front_5 = 1f - smoothstep(0.026f + pixel_3, 0.105f + pixel_3, crest);
                    // Retreating water tears the sheet into thin, intermittent cells.
                    runoff = seaward * (cycle * (1f - cycle) * 6.2f + unnamed.uWaveH * 0.6f * sin(swell));
                    uv = (localIslandRelativeXZ - runoff + warp * 0.75f) * 0.25f;
                    film_1 = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, uv, waterDx * 0.25f, waterDy * 0.25f);
                    pockets = smoothstep(0.25f, 0.74f, 0.45f * cove + 0.33f * fissures + 0.22f * film_1[3u]);
                    web = clamp(0.94f * film_1[2u] + 0.43f * film_1[3u], 0f, 1f);
                    reach = exp(-max(d, 0f) / (width * (0.6f + 0.61f * facing)));
                    wash = smoothstep(0.035f, 0.18f, cycle) * (1f - smoothstep(0.25f, 0.81f, cycle)) * (0.1f + 0.9f * web);
                    contact = exp(-abs(d - vWorld_1[1u] * 1.7f) / (2.4f + run)) * smoothstep(0.13f, 0.71f, pockets + 0.24f
                        * sin(swell)) * (0.35f + 0.65f * web);
                    veil = reach * exposure * (1.38f * front_5 * (0.24f + 0.76f * pockets) + wash * (0.24f + 0.91f * pockets))
                        + contact * 1.1f;
                    waterline = 1f - smoothstep(2.5f + 2.1f * run, 5f + 2.8f * run, depth);
                    energy_1 = waterline * clamp(1f + vShoreSwell_1[1u], 0.2f, 1.35f) * smoothstep(0.045f, 0.43f, run) * (1f
                        - smoothstep(16f, 54f, fp));
                    rockFoam = max(rockFoam, clamp(veil, 0f, 1f) * energy_1 * mix(1f, 0.6f, smoothstep(1.4f, 7.5f, fp)));
                    // A shoaling crest leans toward its bank; the longer rear shoulder
                    // reflects the sky again as the film drains away.
                    phase = 6.2831855f * advance;
                    shoalingSlope = shoalingSlope + seaward * (sin(phase) + 0.4f * sin(2f * phase)) * 0.19f * reach * exposure * energy_1;
                }
                continue;
            }
            depth_4 = max(0f, vWorld_1[1u] + 0.3f + 0.18f * dd);
            if (depth_4 > 20f) {
                continue;
            }
            ray_6 = refract(-V, N, 0.75f);
            path_2 = depth_4 / max(0.36f, -ray_6[1u] - 0.18f * dot(dv / vec2(max(r_3, 0.01f)), ray_6.xz) / sh);
            window_1 = 1f - smoothstep(13f, 20f, depth_4);
            visibility_2 = exp(-path_2 * 0.18f) * window_1;
            if (visibility_2 > shallow) {
                shallow = visibility_2;
                bedWindow = window_1;
                bedPath = path_2;
                bedDepth = path_2 * -ray_6[1u];
                bedOffset = ray_6.xz * path_2;
                bedPoint = dv + bedOffset;
                bedRock = 0f;
            }
            run_3 = clamp(unnamed.uWaveH, 0.1f, 3f);
            if (abs(dd) > (7f + 12f * run_3)) {
                continue;
            }
            radial_2 = dv / vec2(max(r_3, 0.01f));
            harmonics = vec4<f32>(2f, 3f, 5f, 7f);
            bend_3 = dot(a_15 * harmonics, cos(harmonics * th_2 + p)) / sh;
            seaward_2 = normalize(radial_2 - vec2<f32>(-radial_2[1u], radial_2[0u]) * bend_3);
            facing_6 = smoothstep(-0.65f, 0.8f, -dot(seaward_2, unnamed.uW[0i].xy));
            exposure_2 = 0.3f + 0.7f * facing_6;
            line = dd * sh * inverseSqrt(1f + bend_3 * bend_3);
            foot_1 = vWorld_1.xz - seaward_2 * line;
            swell_2 = sin(unnamed.uW[0i][2u] * dot(unnamed.uW[0i].xy, foot_1) + unnamed.uW2_[0i][2u]);
            crossSea_1 = sin(unnamed.uW[1i][2u] * dot(unnamed.uW[1i].xy, foot_1) + unnamed.uW2_[1i][2u]);
            pnoiseP15 = (dv + warp * 0.8f) * 0.107f;
            pnoiseP16 = vec2<f32>(64f, 64f);
            let pnoiseSample8 = pnoise(pnoiseP15, pnoiseP16);
            shelf = pnoiseSample8;
            crest_4 = 0.52f * swell_2 + 0.27f * crossSea_1 + 0.21f * (2f * shelf - 1f);
            reach_6 = 1.8f + run_3 * (2.6f + 3.6f * facing_6);
            frontAt = reach_6 * (0.52f - 0.47f * crest_4);
            width_4 = 0.28f + 0.66f * run_3 + 0.28f * min(fp, 3f);
            front_6 = 1f - smoothstep(0.1f * width_4, 1.5f * width_4, abs(line - frontAt));
            washUV = (dv - seaward_2 * reach_6 * (0.5f + 0.5f * swell_2) + warp * 0.72f) * 0.25f;
            film_2 = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, washUV, waterDx * 0.25f, waterDy * 0.25f);
            bubbles_2 = smoothstep(0.2f, 0.69f, 0.56f * film_2[3u] + 0.44f * film_2[2u]);
            pockets_1 = smoothstep(0.24f, 0.67f, 0.7f * shelf + 0.3f * film_2[3u] + 0.14f * crossSea_1);
            wash_2 = exp(-abs(line - frontAt) / (1f + 0.52f * reach_6)) * bubbles_2;
            energy_2 = exposure_2 * smoothstep(0.045f, 0.55f, run_3) * (1f - smoothstep(8f, 25f, fp));
            shore = max(shore, energy_2 * (front_6 * (0.18f + 0.82f * pockets_1) + wash_2 * (0.27f + 0.56f * pockets_1)));
            continue;
        } else {
            break;
        }
        continuing {
            i_22 = i_22 + 1i;
        }
    }
    if (rockBottom > 0f) {
        N = normalize(N + vec3<f32>(shoalingSlope[0u], 0f, shoalingSlope[1u]));
    }
    foamJ = 1f - smoothstep(unnamed.uFoamTh - 0.16f, unnamed.uFoamTh + 0.24f, J);
    lace = 1f - smoothstep(0.025f, 0.17f, abs(ft - 0.55f));
    foam = foamJ * mix(lace, 1f, foamJ * 0.72f) * unnamed.uFoamAmt;
    streak = 0f;
    spiller = 0f;
    freshBubbles = 0f;
    if (unnamed.uGaleSea[0u] > 0.001f) {
        elevation = clamp(vH_1 / (unnamed.uWaveH + 0.12f), -0.68f, 1f);
        water_4 = xz - unnamed.uWindTravel * 0.25f;
        pnoiseP17 = water_4 * 0.0625f + warp * 0.13f;
        pnoiseP18 = vec2<f32>(16f, 16f);
        let pnoiseSample9 = pnoise(pnoiseP17, pnoiseP18);
        group = pnoiseSample9;
        // The pressure ridge at the advancing face sheds a fresh lip. Older
        // material moves down the back slope while the next crest travels on.
        pressure = 1f - J + 0.074f * elevation + 0.092f * (group - 0.5f);
        broken = shoulder + 0.045f * elevation + 0.067f * (group - 0.5f);
        leading = pressure - broken;
        aa = min(fwidth(pressure), 0.12f);
        breaking = smoothstep(0.11f - aa * 0.22f, 0.3f + aa * 0.3f, pressure);
        face = smoothstep(-0.1f, 0.115f, leading);
        life = clamp(0.5f - leading * 1.95f + (wavelet[3u] - 0.5f) * 0.33f, 0f, 1f);
        runoff_1 = (unnamed.uWindDir * (0.25f + life * 0.9f) + swellNormal.xz * 0.7f) * life;
        // Stretch the perforated film into threads. Preserve unwrapped
        // derivatives: every domain tiles over the 256 m floating-origin shifts.
        // Select neighbouring wind bearings on a 45-degree compass. Every basis
        // wraps over 256 m. Interpolating only adjacent bearings avoids crosshatch
        // at diagonal winds while preserving fine threads at an origin shift.
        tilt = abs(unnamed.uWindDir);
        axis = select(vec2<f32>(0f, 1f), vec2<f32>(1f, 0f), vec2((tilt[0u] > tilt[1u])));
        diagonal = vec2<f32>(1f, select(1f, -1f, ((unnamed.uWindDir[0u] * unnamed.uWindDir[1u]) < 0f)));
        bias = min(tilt[0u], tilt[1u]) / max(0.001f, max(tilt[0u], tilt[1u]));
        windAcross_1 = vec2<f32>(-unnamed.uWindDir[1u], unnamed.uWindDir[0u]);
        curl = unnamed.uWindDir * (folded[3u] - 0.5f) * 0.76f + windAcross_1 * (wavelet[3u] - 0.5f) * 0.46f;
        drainage_1 = water_4 + warp * (0.42f + life * 0.9f) + curl + runoff_1 * (0.58f + 2.8f * life);
        axial = vec2<f32>(dot(drainage_1, axis), dot(drainage_1, vec2<f32>(-axis[1u], axis[0u])));
        skew = vec2<f32>(dot(drainage_1, diagonal), dot(drainage_1, vec2<f32>(-diagonal[1u], diagonal[0u])));
        span = vec2<f32>(0.125f, 0.375f);
        parallel = textureSample(uSeaFilm_image, uSeaFilm_sampler, axial * span + vec2<f32>(0.21f, 0.68f));
        slant = textureSample(uSeaFilm_image, uSeaFilm_sampler, skew * (span * 0.6875f) + vec2<f32>(0.73f, 0.31f));
        threads = mix(parallel, slant, vec4(bias));
        seedFoam = textureSample(uSeaFilm_image, uSeaFilm_sampler, (water_4 + warp * 0.39f + runoff_1 * 0.17f) * 0.5f
            + vec2<f32>(0.49f, 0.23f));
        fringe = 0.4f * threads[3u] + 0.38f * folded[3u] + 0.22f * seedFoam[3u];
        cells_2 = clamp(0.51f * threads[2u] + 0.32f * folded[2u] + 0.39f * seedFoam[2u], 0f, 1f);
        // A newly spilling roller breaks on a narrow, irregular phase boundary.
        // Beyond it lie wet disconnected patches instead of a white slab.
        // Compression has a local bearing on crossing swells. Only a narrow
        // strip on its advancing lip becomes dense white water. The lee side
        // carries small bubbles in longer, lower-contrast wind streaks.
        squeeze = vec2<f32>((1f - jxx) * unnamed.uWindDir[0u] - jxz * unnamed.uWindDir[1u], (1f - jzz) * unnamed.uWindDir[1u] - jxz
            * unnamed.uWindDir[0u]);
        front_7 = squeeze + unnamed.uWindDir * 0.045f;
        front_7 = front_7 / vec2(max(0.001f, length(front_7)));
        forwardTilt = dot(swellNormal.xz, front_7);
        tear = 0.059f * (folded[3u] - 0.5f) + 0.037f * (threads[3u] - 0.5f) + 0.021f * (seedFoam[2u] - 0.5f);
        lipPosition = 0.71f * leading + 0.29f * forwardTilt - (0.073f + tear);
        ribbon = 1f - smoothstep(0.012f + aa * 0.25f, 0.064f + aa * 0.46f, abs(lipPosition));
        spill = breaking * smoothstep(-0.31f, 0.22f, elevation + 0.54f * pressure);
        pore = smoothstep(0.23f, 0.74f, fringe + 0.31f * (cells_2 - 0.45f));
        teeth = smoothstep(0.16f, 0.72f, folded[3u] * 0.61f + seedFoam[2u] * 0.65f);
        // Perforations open before a compact lip becomes a flat white strip.
        // The three source scales come from prefiltered foam coverage channels.
        pores = smoothstep(0.23f, 0.7f, 0.5f * seedFoam[3u] + 0.32f * threads[2u] + 0.24f * folded[3u]);
        fresh = spill * ribbon * (0.25f + 0.75f * pore) * (0.5f + 0.5f * teeth) * (0.3f + 0.7f * pores);
        freshBubbles = unnamed.uGaleSea[0u] * fresh;
        // Water pushed aside by the whale breaks briefly at the shoulder and trails down its flanks.
        // Use the actual water fragment's height so the seam follows waves washing across the back.
        wet = spill * face * (0.15f + 0.85f * wavelet[3u]) * (0.17f + 0.83f * fringe) * (0.2f + 0.8f * cells_2);
        strands = threads[2u] * (0.23f + 0.77f * threads[3u]) * (0.44f + 0.56f * seedFoam[3u]);
        spent = smoothstep(0.11f, 0.33f, broken) * (0.42f * strands + 0.22f * cells_2 + 0.12f * seedFoam[3u]);
        // SeedOcean's persistent breaker foam motivated this short analytic history.
        // Repeated breaking replenishes the film. As it drains, only the rims of
        // the larger bubbles remain; the old trail admits more of the water colour.
        pastBreak = smoothstep(vec2<f32>(0.12f, 0.12f), vec2<f32>(0.34f, 0.34f), vPastCompression_1);
        rafts = smoothstep(0.34f, 0.7f, 0.44f * wavelet[3u] + 0.36f * threads[3u] + 0.2f * ft);
        bubbleFilm = rafts * (0.21f + 0.79f * seedFoam[3u]);
        oldRims = rafts * (0.24f * threads[2u] + 0.76f * seedFoam[2u]);
        residual = pastBreak[0u] * (0.07f + 0.54f * bubbleFilm) + pastBreak[1u] * (0.03f + 0.39f * oldRims);
        spent = max(spent, min(0.61f, residual) * (1f - 0.5f * fresh));
        if (unnamed.uStreak > 0.001f) {
            // The diagonal projection is longer. Both rates advance whole texture
            // periods on a 256 m origin change, even at intermediate wind bearings.
            rows = mix(textureSample(uSeaFilm_image, uSeaFilm_sampler, axial * vec2<f32>(0.01171875f, 0.09375f) + vec2<f32>(0.16f,
                0.59f)), textureSample(uSeaFilm_image, uSeaFilm_sampler, skew * vec2<f32>(0.0078125f, 0.06640625f) + vec2<f32>(0.71f,
                0.13f)), vec4(bias));
            channel = smoothstep(0.29f, 0.76f, rows[3u]);
            filaments = clamp(0.29f * channel + 1.17f * rows[2u], 0f, 1f) * channel;
            remnant = smoothstep(0.005f, 0.26f, broken + 0.1f * elevation + 0.15f * (group - 0.5f));
            source = remnant * (0.19f + 0.41f * remnant) * (0.42f + 0.58f * fringe);
            streak = unnamed.uStreak * (1f - 0.43f * unnamed.uRain) * source * filaments * (1f - smoothstep(1.8f, 7f, fp));
            spent = spent * mix(1f, 0.4f + 0.48f * threads[3u], unnamed.uStreak);
        }
        spent = spent * (1f - 0.48f * beaten);
        wet = wet * (1f - 0.54f * beaten);
        windTear = smoothstep(0.15f, 0.29f, pressure) * smoothstep(-0.035f, 0.15f, forwardTilt) * smoothstep(0.46f, 0.79f, fringe)
            * (0.46f + 0.54f * seedFoam[2u]);
        spiller = unnamed.uGaleSea[0u] * clamp(max(1.35f * fresh, spent * 0.93f) + wet * 0.48f + windTear * 0.41f, 0f, 1f);
        foam = max(foam, spiller);
    }
    if (vPassageFace_1[2u] > 0.026f) {
        // Wind ripples tear the crest on its way out. Foam gathers in patches
        // along the pressure front and dies away across the following trough.
        lips = smoothstep(0.026f, 0.15f, vPassageFace_1[2u]);
        bubbles_3 = smoothstep(0.38f, 0.7f, ft + 0.21f * (wavelet[3u] - 0.5f) + 0.14f * (folded[2u] - 0.5f));
        breaking_1 = lips * bubbles_3 * (0.28f + 0.68f * smoothstep(-0.08f, 0.23f, 1f - J));
        foam = max(foam, breaking_1);
        freshBubbles = max(freshBubbles, breaking_1 * 0.76f);
    }
    foam = clamp(foam + streak + wakeFoam + max(shore, rockFoam), 0f, 1f);
    foam = foam * exp(-dist * 0.0006f);
    envN = normalize(mix(swellNormal, N, vec3(mix(0.82f, 0.93f, unnamed.uGaleSea[0u]))));
    // Glassy patches shed the short wind scales. Swell, the wake and wind
    // lanes still bend the same sky that is visible above the horizon.
    slick = max(glass * (2f - glass), evening * 0.68f) * (1f - 0.85f * clamp(wake + wakeC, 0f, 1f));
    if (slick > 0.001f) {
        longFace = normalize(oceanSwell);
        // Swell passes under a slick. Wind waves roughen its reflection in
        // patches as the breeze picks up; the wake cuts through the slick below.
        ruffle = 0.44f * smoothstep(0.09f, 0.5f, unnamed.uDaySea[1u]) * smoothstep(0.27f, 0.79f, gust + warp[0u] * 0.55f);
        mirrorFace = normalize(mix(longFace, swellNormal, vec3(ruffle)));
        let mirrorFaceComponents = mirrorFace.xz + warp * (0.025f * sqrt(unnamed.uDaySea[1u]));
        mirrorFace[0u] = mirrorFaceComponents.x;
        mirrorFace[2u] = mirrorFaceComponents.y;
        envN = normalize(mix(envN, mirrorFace, vec3(slick)));
    }
    resolvedWind = movingSea * (1f - smoothstep(0.11f, 0.82f, fp));
    if (resolvedWind > 0.001f) {
        ridges = smoothstep(0.035f, 0.22f, capRidge);
        let envNComponents = envN.xz - facetSlope * resolvedWind * (0.15f + 0.28f * ridges) * scarDamp;
        envN[0u] = envNComponents.x;
        envN[2u] = envNComponents.y;
        envN = normalize(envN);
    }
    R_1 = reflect(-V, envN);
    rayDx = dpdx(R_1);
    rayDy = dpdy(R_1);
    // Filter the reflected horizon with the variance of subpixel wave slopes.
    // Their signed mean disappears, but they still see both sky and water.
    // Once the small impact waves fall below the size of a pixel their
    // nearly isotropic slope variance still softens the reflected sky.
    opticalVariance = (unresolvedVariance + 0.009f * beaten * smoothstep(0.045f, 0.26f, fp)) * (1f - 0.85f * slick) * (1f - 0.42f
        * wakeScar);
    skySpread = sqrt(0.030625f + 1.7f * opticalVariance);
    openSky = smoothstep(0.015f - skySpread, 0.015f + skySpread, R_1[1u]);
    // In a trough the water ahead occludes the lower sky and also the lower
    // part of the distant coast. A sloping facet can see above the next crest.
    crestAngle = clamp(-dot(swellNormal.xz, R_1.xz) * 0.32f + (0.29f - vH_1 / (unnamed.uWaveH + 0.06f)) * 0.027f, 0.003f, 0.13f);
    // At the horizon, a distribution of short slopes reflects a mixture of
    // adjacent waves and sky. A hard sky/water cut produces silver flat spots.
    windCover = unnamed.uDaySea[0u] * unnamed.uDaySea[1u];
    unresolved = smoothstep(0.1f, 0.6f, fp);
    slopeSpread = 0.025f + (0.144f + 0.026f * unresolved) * windCover;
    horizonSpread = sqrt(slopeSpread * slopeSpread + 1.7f * opticalVariance + 0.25f * unresolved * (rayDx[1u] * rayDx[1u] + rayDy[1u]
        * rayDy[1u]));
    // Metre-scale wind waves can hide distant sky behind a local shoulder.
    // Their analytic slopes are visible well past the finest capillary glints.
    visibleFace = normalize(swellNormal - vec3<f32>(carrierSlope[0u], 0f, carrierSlope[1u]) * 0.77f);
    longRay = reflect(-V, visibleFace);
    crestRay = mix(R_1[1u], longRay[1u], 0.5f * windCover * unresolved);
    visibleHorizon = smoothstep(crestAngle - horizonSpread, crestAngle + 0.038f + horizonSpread, crestRay);
    resolvedCrests = 1f - smoothstep(130f, 650f, dist);
    openSky = mix(openSky, visibleHorizon, unnamed.uDaySea[0u] * 0.78f * resolvedCrests);
    skyUv = vec2<f32>(atan2(R_1[0u], R_1[2u]) / 6.2831855f + 0.5f, asin(clamp(R_1[1u], 0f, 1f)) / 1.5707963f);
    // When fine spectral facets are resolved up close, keep the sky probe crisp so
    // water reflects sharp clouds and sky gradients like wet liquid instead of frosted plastic.
    resolvedDetail = 1f - smoothstep(0.035f, 0.48f, fp);
    lobe = mix(mix(2.6f, 0.25f, unnamed.uMirror) + unnamed.uRough * 4.5f, 0.55f + min(fp * 0.75f, 1.25f), unnamed.uGaleSea[1u]);
    lobe = mix(lobe, mix(0.42f, 1.35f, 1f - resolvedDetail) + unnamed.uDaySea[1u] * mix(0.85f, 1.85f, 1f - resolvedDetail) + min(fp
        * 0.45f, 1.6f), unnamed.uDaySea[0u]);
    crestGrain = smoothstep(0.025f, 0.205f, capRidge);
    skyWidth = mix(0.28f, 0.85f, 1f - resolvedDetail) + 0.95f * packetCover + min(fp * 0.78f, 2.4f);
    lobe = mix(lobe, skyWidth, resolvedWind);
    lobe = mix(lobe, 0.2f + min(fp * 0.58f, 1.75f), slick);
    radial_3 = max(0.035f, length(R_1.xz));
    azimuth = vec2<f32>(R_1[2u], -R_1[0u]) / vec2(radial_3 * radial_3);
    texelsPerRadian = vec2<f32>(vec2<i32>(textureDimensions(uSkyReflection_image, 0i))) * vec2<f32>(0.15915494f, 0.63661975f);
    probeDx = texelsPerRadian * vec2<f32>(dot(azimuth, rayDx.xz), rayDx[1u] / radial_3);
    probeDy = texelsPerRadian * vec2<f32>(dot(azimuth, rayDy.xz), rayDy[1u] / radial_3);
    lobe = max(lobe, log2(max(1f, max(length(probeDx), length(probeDy)))));
    skyRadianceAtUv = skyUv;
    skyRadianceAtLod = lobe;
    let skyRadianceAtSample = skyRadianceAt(skyRadianceAtUv, skyRadianceAtLod);
    reflectedSky = skyRadianceAtSample;
    // Around sunrise and sunset only facets returning the lit part of the
    // horizon acquire its warm radiance. Swell faces below that band stay cool.
    lowSun = (1f - smoothstep(0.13f, 0.37f, unnamed.uSunDir[1u])) * unnamed.uDaySea[0u] * (1f - unnamed.uDaySea[2u]);
    sunBearing = unnamed.uSunDir.xz / vec2(max(0.001f, length(unnamed.uSunDir.xz)));
    warmBand = smoothstep(0.1f, 0.9f, dot(R_1.xz, sunBearing)) * exp2(-5.5f * abs(R_1[1u] - unnamed.uSunDir[1u]));
    // Only a small angular neighbourhood of the solar horizon can feed a
    // golden facet. Preserve gaps in the reflected clouds and islands.
    skyFacing = clamp(0.5f + 0.5f * dot(R_1.xz, sunBearing), 0f, 1f);
    horizonLight = mix(unnamed.uHorAnti, unnamed.uHorizon, vec3(pow(skyFacing, 1.6f)));
    nearSun = pow(skyFacing, 8f) * exp2(-11f * abs(R_1[1u] - unnamed.uSunDir[1u]));
    reflectedSky = mix(reflectedSky, max(reflectedSky, horizonLight * 0.85f), vec3(lowSun * nearSun * 0.4f));
    reflectedTrough = unnamed.uWaterCol * (unnamed.uAmbTop * 0.72f + vec3(0.03f)) + unnamed.uHorizon * 0.17f;
    reflectedTrough = mix(reflectedTrough, unnamed.uWaterCol * unnamed.uAmbTop * 0.66f + unnamed.uZenith * 0.025f,
        vec3(unnamed.uGaleSea[1u]));
    reflectedTrough = mix(reflectedTrough, unnamed.uWaterCol * (unnamed.uAmbTop * 0.6f + vec3(0.06f)) + unnamed.uHorizon
        * vec3<f32>(0.036f, 0.054f, 0.045f), vec3(unnamed.uDaySea[0u]));
    // A thin breaking shoulder transmits the diffuse horizon through green
    // water; deeper troughs see less of it. This remains lit under rain clouds.
    crestDepth = smoothstep(-0.48f, 0.72f, vH_1 / (unnamed.uWaveH + 0.08f) - 0.35f * dot(swellNormal.xz, unnamed.uWindDir));
    litSlope = smoothstep(-0.32f, 0.43f, dot(N.xz, sunBearing));
    diffuseSea = unnamed.uHorizon * vec3<f32>(0.48f, 0.83f, 0.76f) * (0.14f + 0.4f * crestDepth) * (0.76f + 0.57f * litSlope);
    // A sloping wave receives light from a different part of the cloud ceiling
    // than its neighbour. The wide probe lobe represents diffuse transmission;
    // direct specular reflection keeps its own, much narrower lobe.
    deckLight = max(unnamed.uGaleSea[0u], unnamed.uDaySea[2u] * unnamed.uDaySea[1u]) * (1f - smoothstep(0.63f, 0.92f, unnamed.uSkyFog));
    deckRadiance = vec3<f32>(0f, 0f, 0f);
    if (deckLight > 0.001f) {
        towardDeck = normalize(vec3<f32>(swellNormal[0u] * 0.94f + unnamed.uWindDir[0u] * 0.13f, 0.34f, swellNormal[2u] * 0.94f
            + unnamed.uWindDir[1u] * 0.13f));
        uv_15 = vec2<f32>(atan2(towardDeck[0u], towardDeck[2u]) / 6.2831855f + 0.5f, asin(clamp(towardDeck[1u], 0f, 1f)) / 1.5707963f);
        skyRadianceAtUv2 = uv_15;
        skyRadianceAtLod2 = 5.2f;
        let skyRadianceAtSample2 = skyRadianceAt(skyRadianceAtUv2, skyRadianceAtLod2);
        deckRadiance = skyRadianceAtSample2;
        fill = unnamed.uAmbTop * 0.36f + deckRadiance * 0.78f;
        diffuseSea = mix(diffuseSea, fill * vec3<f32>(0.34f, 0.64f, 0.61f) * (0.21f + 0.58f * crestDepth), vec3(deckLight * 0.72f));
    }
    reflectedTrough = reflectedTrough + diffuseSea * unnamed.uGaleSea[0u];
    if (evening > 0.001f) {
        facing_7 = clamp(0.5f + 0.5f * dot(R_1.xz, sunBearing), 0f, 1f);
        warm = pow(facing_7, 2.8f) * exp2(-3.9f * abs(R_1[1u] - unnamed.uSunDir[1u]));
        twilight = mix(vec3<f32>(0.87f, 0.78f, 1.2f), vec3<f32>(1.27f, 1.01f, 0.7f), vec3(warm));
        reflectedSky = reflectedSky * mix(vec3<f32>(1f, 1f, 1f), twilight, vec3(evening));
        reflectedTrough = mix(reflectedTrough, (unnamed.uHorizon + unnamed.uZenith) * vec3<f32>(0.052f, 0.04f, 0.095f), vec3(evening));
    }
    openSky = openSky * (1f - 0.28f * catspaw * (1f - smoothstep(0.08f, 0.43f, V[1u])) * (1f - 0.7f * unnamed.uRain));
    // Water seen in another wave face returns less light from the column. Thin
    // shoulders keep more of the diffuse light than a line of sight into the trough.
    returnFraction = mix(vec3<f32>(0.19f, 0.29f, 0.4f), vec3<f32>(0.52f, 0.61f, 0.7f), vec3(crestDepth));
    reflectedTrough = reflectedTrough * mix(vec3<f32>(1f, 1f, 1f), returnFraction, vec3(inkWater));
    if (unnamed.uDaySea[0u] > 0.001f) {
        grazing = 1f - smoothstep(0.035f, 0.34f, max(V[1u], 0f));
        let skyUv0uValue = skyUv[0u];
        let r11uValue = R_1[1u];
        let lobeValue = lobe;
        skyRadianceAtUv3 = vec2<f32>(skyUv0uValue, 0.075f + 0.18f * abs(r11uValue));
        skyRadianceAtLod3 = max(4.2f, lobeValue);
        let skyRadianceAtSample3 = skyRadianceAt(skyRadianceAtUv3, skyRadianceAtLod3);
        bounce = skyRadianceAtSample3;
        reflectedTrough = mix(reflectedTrough, bounce, vec3(unnamed.uDaySea[0u] * grazing * (0.15f + 0.28f * unresolved)));
    }
    refl = mix(reflectedTrough, reflectedSky, vec3(openSky));
    // Project the outgoing ray into the mirrored scene. Near the hull its
    // finite distance limits parallax. Distant silhouettes follow the wave slope.
    flatRay = reflect(-V, vec3<f32>(0f, 1f, 0f));
    bend_4 = mix(0.28f, 0.78f, smoothstep(5f, 85f, length(bd)));
    // Windless long swell changes the reflected direction twice per cycle;
    // calm water can still split a headland's reflection into moving strips.
    coast = smoothstep(7f, 65f, length(bd));
    coastRay = mix(flatRay, R_1, vec3(bend_4));
    // R already includes the long swell. Counting it again would stretch
    // the shoreline into dark parallel bands beneath the island.
    slack = (1f - unnamed.uDaySea[1u]) * coast;
    dayRay = mix(flatRay, R_1, vec3(mix(0.5f, 0.92f, coast)));
    let uReflectionVPValue = unnamed.uReflectionVP;
    let coastRayValue = mix(coastRay, dayRay, vec3(unnamed.uDaySea[0u]));
    rc = uReflectionVPValue * vec4<f32>(coastRayValue.x, coastRayValue.y, coastRayValue.z, 0f);
    coastUV = vec2(0.5f) + rc.xy * 0.5f / vec2(max(rc[3u], 0.001f));
    border = min(coastUV, vec2(1f) - coastUV);
    inView = smoothstep(0f, 0.045f, min(border[0u], border[1u])) * step(0.001f, rc[3u]);
    // A pixel covers both lit water and land at a broken shoreline. Include
    // the optical width of unresolved wind facets when filtering its coverage.
    // Blur is measured in texels of the full-size mirror, whichever target was drawn.
    mirrorSize = vec2<f32>(vec2<i32>(textureDimensions(uSceneReflection_image, 0i))) * exp2(unnamed.uMirrorBlur[1u]);
    coastDx = dpdx(coastUV) * mirrorSize;
    coastDy = dpdy(coastUV) * mirrorSize;
    shoreSpread = 0.24f * sqrt(opticalVariance);
    shoreRadius = shoreSpread * mirrorSize[1u] / max(0.27f, rc[3u]);
    projected_1 = max(length(coastDx), length(coastDy));
    coastLod = log2(max(1f, sqrt(shoreRadius * shoreRadius + projected_1 * projected_1)));
    coastLod = coastLod + unnamed.uMirrorBlur[0u];
    reflectedScene = textureSampleLevel(uSceneReflection_image, uSceneReflection_sampler, coastUV, max(0f, coastLod
        - unnamed.uMirrorBlur[1u]));
    let wallGapValue = wallGap;
    let uHullSize1uValue = unnamed.uHullSize[1u];
    let nearBridgeValue2 = nearBridge;
    if ((wallGapValue < (1.4f * uHullSize1uValue)) || nearBridgeValue2) {
        let uBoatInvValue2 = unnamed.uBoatInv;
        let r1Value = R_1;
        ray_7 = (uBoatInvValue2 * vec4<f32>(r1Value.x, r1Value.y, r1Value.z, 0f)).xyz;
        toWall = -ray_7[0u] * sign(bl[0u]) * sign(hullLocal[0u]);
        hit_3 = 10000f;
        let toWallValue = (toWall > 0.025f);
        conditionTowardNearbyHullWall = toWallValue;
        if toWallValue {
            conditionTowardNearbyHullWall = (wallGap < (1.4f * unnamed.uHullSize[1u]));
        }
        if conditionTowardNearbyHullWall {
            reach_7 = wallGap / toWall;
            point = hullLocal + ray_7 * reach_7;
            let pointValue = (point[1u] < wallTop);
            conditionValidHullWallHit = pointValue;
            if pointValue {
                conditionValidHullWallHit = (abs(point[2u]) < (3.48f * unnamed.uHullSize[2u]));
            }
            if conditionValidHullWallHit {
                hit_3 = reach_7;
            }
        }
        let nearBridgeValue3 = nearBridge;
        let overheadValue2 = overhead;
        let sampleValue = (nearBridgeValue3 && (overheadValue2 > 0f));
        conditionAscendingUnderBridge = sampleValue;
        if sampleValue {
            conditionAscendingUnderBridge = (ray_7[1u] > 0.035f);
        }
        if conditionAscendingUnderBridge {
            reach_8 = overhead / ray_7[1u];
            point_1 = hullLocal + ray_7 * reach_8;
            let point1Value = (abs(point_1[0u]) < unnamed.uBridgeDeck[0u]);
            conditionBridgeAftEdgePassed = point1Value;
            if point1Value {
                conditionBridgeAftEdgePassed = (point_1[2u] > unnamed.uBridgeDeck[2u]);
            }
            let phi_pastBridgeAftEdgeForRay = conditionBridgeAftEdgePassed;
            conditionBridgeFootprintContainsRay = phi_pastBridgeAftEdgeForRay;
            if phi_pastBridgeAftEdgeForRay {
                conditionBridgeFootprintContainsRay = (point_1[2u] < unnamed.uBridgeDeck[3u]);
            }
            if conditionBridgeFootprintContainsRay {
                hit_3 = min(hit_3, reach_8);
            }
        }
        if (hit_3 < (2.6f * unnamed.uHullSize[1u])) {
            let uReflectionVPValue2 = unnamed.uReflectionVP;
            let vWorld1Value2 = vWorld_1 + R_1 * hit_3;
            clip = uReflectionVPValue2 * vec4<f32>(vWorld1Value2.x, vWorld1Value2.y, vWorld1Value2.z, 1f);
            uv_16 = vec2(0.5f) + clip.xy * 0.5f / vec2(max(0.001f, clip[3u]));
            edge = min(uv_16, vec2(1f) - uv_16);
            valid = smoothstep(0f, 0.045f, min(edge[0u], edge[1u])) * step(0.001f, clip[3u]);
            localFilteredCoastReflection = textureSampleLevel(uSceneReflection_image, uSceneReflection_sampler, uv_16, max(0f, min(3.2f, coastLod)
                - unnamed.uMirrorBlur[1u]));
            reflectedScene = mix(reflectedScene, localFilteredCoastReflection, vec4(valid * localFilteredCoastReflection[3u] * (1f - smoothstep(1.6f, 2.6f, hit_3
                / unnamed.uHullSize[1u]))));
        }
    }
    // In calm water the coast stays crisp on the upward-facing part of
    // a swell; its leeward shoulder reflects the sky above the shoreline.
    swellFace = dot(swellNormal.xz, R_1.xz);
    shoreWindow = smoothstep(-0.048f, 0.039f, swellFace + 0.024f) + 0.19f;
    inView = inView * mix(1f, visibleHorizon * mix(1f, min(1f, shoreWindow), slack), unnamed.uDaySea[0u] * coast * 0.94f * resolvedCrests);
    cover = reflectedScene[3u] * inView;
    refl = refl * (1f - cover) + reflectedScene.xyz * inView;
    NV = clamp(dot(envN, V) * 0.78f + max(V[1u], 0f) * 0.22f, 0f, 1f);
    NV = mix(NV, clamp(dot(envN, V), 0f, 1f), resolvedWind * 0.92f);
    F = 0.022f + 0.94f * pow(1f - NV, 5f);
    F = mix(F, 0.75f * F, clamp(unnamed.uRough * 2f, 0f, 1f));
    F = mix(F, 0.3f + 0.7f * F, unnamed.uMirror);
    facing_8 = dot(visibleFace, V);
    variance = 0.012f + 0.022f * unnamed.uDaySea[1u];
    change = clamp(vec2<f32>(dpdx(facing_8), dpdy(facing_8)), vec2<f32>(-0.5f, -0.5f), vec2<f32>(0.5f, 0.5f));
    angular = dot(change, change) / 12f + (1f - V[1u] * V[1u]) * (opticalVariance + 0.24f * variance);
    positive = 0.5f * (facing_8 + sqrt(facing_8 * facing_8 + 0.637f * angular));
    // Only a broad sky source illuminates the next face from many directions.
    // A reflected coast or the solar disc keeps its single-bounce shadow.
    broadSky = (1f - smoothstep(0.015f, 0.45f, cover)) * (1f - lowSun * skyFacing * skyFacing);
    facing_8 = clamp(mix(max(facing_8, 0f), positive, broadSky), 0.002f, 1f);
    masking = 2f * facing_8 / (facing_8 + sqrt(facing_8 * facing_8 + variance * (1f - facing_8 * facing_8)));
    blocked = (1f - masking) * unnamed.uDaySea[0u] * unnamed.uDaySea[1u] * resolvedCrests;
    bounced = 0.72f * broadSky * blocked;
    visibility_3 = 1f - blocked + bounced;
    refl = mix(refl, reflectedTrough, vec3(bounced / max(visibility_3, 0.001f)));
    F = F * visibility_3;
    if (slick > 0.001f) {
        skyShare = 0.1f + 0.82f * pow(1f - NV, 1.55f);
        F = mix(F, max(F, skyShare), max(glass * 0.97f, evening * 0.87f));
    }
    L = unnamed.uSunDir;
    let vWorld1Value3 = vWorld_1;
    let uCamPosValue = unnamed.uCamPos;
    let uSunCol0uValue = unnamed.uSunCol[0u];
    let uMoonCol0uValue = unnamed.uMoonCol[0u];
    cloudLightAtRel = vWorld1Value3 - uCamPosValue;
    cloudLightAtSun = L;
    cloudLightAtMoon = unnamed.uMoonDir;
    cloudLightAtRadiance = vec2<f32>(uSunCol0uValue, uMoonCol0uValue);
    let cloudLightAtSample = cloudLightAt(cloudLightAtRel, cloudLightAtSun, cloudLightAtMoon, cloudLightAtRadiance);
    direct = cloudLightAtSample;
    nearVessel = (dot(bd, bd) < 22500f);
    glintVisibility = vec2<f32>(1f, 1f);
    if (grazingKey > 0.001f) {
        localRise = -dot(visibleFace.xz, keyBearing) / max(0.3f, visibleFace[1u]);
        horizon = max(localRise, 1.32f * max(upwaveSlope[0u], max(upwaveSlope[1u], upwaveSlope[2u])));
        clearance = key[1u] / max(0.4f, length(key.xz)) - horizon;
        width_5 = 0.012f + min(0.055f, 0.6f * fwidth(horizon)) + 0.11f * sqrt(opticalVariance);
        reach_9 = mix(1f, smoothstep(-width_5, width_5, clearance), grazingKey);
        // Among the remaining facets, only those seen by both the eye and the
        // disk can glitter. The height-correlated Smith term avoids counting a
        // facet hidden by both directions twice. Distant pixels span many faces.
        incidence = max(vec2<f32>(0.0001f, 0.0001f), vec2<f32>(dot(visibleFace, key), dot(visibleFace, V)));
        rms = 0.015f + 0.09f * unnamed.uDaySea[1u] + 0.5f * unnamed.uRough + 0.035f * unnamed.uGaleSea[0u];
        projected_2 = sqrt(incidence * incidence + (vec2(1f) - incidence * incidence) * (rms * rms));
        both = 2f * incidence[0u] * incidence[1u] / max(0.000001f, dot(incidence, projected_2.yx));
        visibility_4 = mix(1f, both, grazingKey * (1f - 0.66f * smoothstep(0.52f, 4.1f, fp)));
        if (unnamed.uSunDir[1u] >= unnamed.uMoonDir[1u]) {
            direct[0u] = direct[0u] * reach_9;
            glintVisibility[0u] = visibility_4;
        } else {
            direct[1u] = direct[1u] * reach_9;
            glintVisibility[1u] = visibility_4;
        }
    }
    skyDirect = direct;
    if nearVessel {
        vesselLightAtWorld = vWorld_1;
        vesselLightAtSun = L;
        vesselLightAtMoon = unnamed.uMoonDir;
        let vesselLightAtSample = vesselLightAt(vesselLightAtWorld, vesselLightAtSun, vesselLightAtMoon);
        direct = direct * vesselLightAtSample;
    }
    worksLightAtWorld = vWorld_1;
    worksLightAtNormal = vec3<f32>(0f, 1f, 0f);
    worksLightAtSun = L;
    worksLightAtMoon = unnamed.uMoonDir;
    let worksLightAtSample = worksLightAt(worksLightAtWorld, worksLightAtNormal, worksLightAtSun, worksLightAtMoon);
    direct = direct * worksLightAtSample;
    sunlight = unnamed.uSunCol * direct[0u];
    moonlight = unnamed.uMoonCol * direct[1u];
    amb = unnamed.uAmbTop * (1f - 0.88f * blockedSky);
    body = unnamed.uWaterCol * (amb * 0.74f + sunlight * max(dot(N, L), 0f) * 0.29f + moonlight * 0.15f) * (1f - 0.6f * unnamed.uMirror);
    crest_5 = clamp(vH_1 / (unnamed.uWaveH + 0.05f) * 0.6f + 0.35f, 0f, 1f);
    Lt = normalize(L + N * 0.6f);
    sssF = pow(clamp(dot(V, -Lt), 0f, 1f), 4f);
    sss = unnamed.uSSSCol * (sunlight * (sssF * 0.85f + 0.09f) + amb * 0.32f) * crest_5 * crest_5;
    // The sun penetrates a few metres below these slopes. Warm turquoise
    // survives at shoals; in deep water absorption leaves a cooler blue-green.
    // Subtle micro-slope hemisphere relief and trough-to-crest optical absorption depth.
    slopeRelief = 0.82f + 0.18f * N[1u];
    troughDepth = mix(0.84f, 1.1f, crestDepth);
    deepBody = unnamed.uWaterCol * (amb * 0.65f * slopeRelief * troughDepth + sunlight * (0.085f + 0.065f * movingSea) * max(dot(N, L),
        0f));
    deepBody = mix(deepBody, vec3(dot(deepBody, vec3<f32>(0.21f, 0.72f, 0.07f))), vec3(0.12f + 0.22f * unnamed.uDaySea[2u]));
    deepBody = deepBody * vec3<f32>(0.88f, 0.82f, 0.64f);
    deepBody = deepBody + amb * mix(vec3<f32>(0.024f, 0.02f, 0.012f), vec3<f32>(0.082f, 0.148f, 0.118f), vec3(unnamed.uDaySea[2u]));
    if (deckLight > 0.001f) {
        depth_5 = 1f - crestDepth;
        filtered = deckRadiance * mix(vec3<f32>(0.145f, 0.255f, 0.235f), vec3<f32>(0.012f, 0.048f, 0.06f), vec3(depth_5));
        filtered = filtered + unnamed.uAmbTop * vec3<f32>(0.042f, 0.118f, 0.105f) * smoothstep(0.5f, 0.94f, crestDepth);
        broad = unnamed.uDaySea[0u] * unnamed.uDaySea[2u] * deckLight;
        deepBody = mix(deepBody, unnamed.uWaterCol * amb * 0.42f + filtered, vec3(0.66f * broad));
    }
    body = mix(body, deepBody, vec3(unnamed.uDaySea[0u]));
    body = body + diffuseSea * unnamed.uGaleSea[0u];
    sss = sss * mix(1f, 0.38f + 0.28f * unnamed.uDaySea[2u], unnamed.uDaySea[0u]);
    // Thin upper wave crests transmit emerald-jade light under both sun and storm cloud deck.
    thinWave = smoothstep(0.2f, 0.84f, crestDepth) * smoothstep(0.03f, 0.28f, 1f - J) * (1f - foam);
    sss = sss + unnamed.uSSSCol * (sunlight * (0.22f + 0.62f * sssF) + unnamed.uHorizon * vec3<f32>(0.22f, 0.44f, 0.38f)
        * unnamed.uGaleSea[0u]) * thinWave * 0.62f;
    if (clearSea > 0.001f) {
        path_3 = mix(8.8f, 2.5f, crest_5) * mix(1.15f, 0.76f, clamp(dot(N, L), 0f, 1f));
        transmitted = exp(vec3<f32>(0.53f, 0.17f, 0.084f) * -path_3);
        blueWater = amb * vec3<f32>(0.011f, 0.122f, 0.238f);
        blueWater = blueWater + sunlight * transmitted * vec3<f32>(0.012f, 0.25f, 0.16f) * (0.2f + 0.41f * max(dot(N, L), 0f));
        body = mix(body, blueWater, vec3(0.88f * clearSea));
        sss = mix(sss, sss * vec3<f32>(0.29f, 1.16f, 1.15f), vec3(clearSea));
    }
    // The same thin crest catches light under a fair sky. Short whitewater
    // throws a little air into this layer before a distinct foam film appears.
    aerated = smoothstep(-0.34f, 0.75f, vH_1 / (unnamed.uWaveH + 0.07f)) * (0.29f + 0.71f * crestDepth);
    sss = sss + unnamed.uSSSCol * amb * (unnamed.uDaySea[0u] * unnamed.uDaySea[1u] * 0.105f * aerated * resolvedCrests);
    body = body * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.085f, 0.105f, 0.17f), vec3(inkWater));
    sss = sss * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.22f, 0.36f, 0.55f), vec3(inkWater));
    // Churning aerated micro-bubbles just below the surface inherit the local sea
    // hue so turquoise waters glow aqua while ink-dark waters stay cool steel-slate.
    seaChroma = clamp(max(unnamed.uWaterCol[1u], unnamed.uWaterCol[2u]) * 6.5f, 0f, 1f) * (1f - 0.92f * inkWater) * (1f - 0.78f
        * blackSilt);
    wakeTurq = mix(unnamed.uWaterCol * 1.25f + vec3<f32>(0.014f, 0.018f, 0.022f), mix(unnamed.uWaterCol * 1.65f, vec3<f32>(0.034f,
        0.16f, 0.175f), vec3(0.38f)), vec3(seaChroma));
    wakeLit = (amb * 0.68f + sunlight * max(0f, L[1u]) * 0.38f + moonlight * 0.16f) * mix(1f, 0.48f, inkWater);
    body = body + wakeLit * wakeTurq * wakeC * (1f - 0.62f * wakeFoam) * (0.72f + 0.28f * ft);
    if (shallow > 0f) {
        pnoiseP19 = bedPoint * 0.063f;
        pnoiseP20 = vec2<f32>(128f, 128f);
        let pnoiseSample10 = pnoise(pnoiseP19, pnoiseP20);
        bank = pnoiseSample10;
        let bankValue = bank;
        pnoiseP21 = bedPoint * 0.14f + vec2(1.38f * bank);
        pnoiseP22 = vec2<f32>(128f, 128f);
        let pnoiseSample11 = pnoise(pnoiseP21, pnoiseP22);
        sand = smoothstep(0.22f, 0.76f, 0.6f * bankValue + 0.4f * pnoiseSample11);
        light = dot(unnamed.uShallow, vec3<f32>(0.21f, 0.72f, 0.07f));
        sandCol = vec3<f32>(1.65f, 1.32f, 0.86f) * light;
        stoneCol = mix(vec3<f32>(0.44f, 0.55f, 0.48f) * light, vec3<f32>(0.94f, 0.91f, 0.72f) * light, vec3(bank));
        substrate = mix(stoneCol, sandCol, vec3(sand * mix(0.94f, 0.4f, bedRock)));
        resolved = 1f - smoothstep(0.06f, 0.42f, fp);
        grains_3 = mat2x2<f32>(vec2<f32>(0.76f, 0.65f), vec2<f32>(-0.65f, 0.76f)) * bedPoint + vec2(bank * 2.5f);
        pnoiseP23 = grains_3 * 2.6f;
        pnoiseP24 = vec2<f32>(128f, 128f);
        let pnoiseSample12 = pnoise(pnoiseP23, pnoiseP24);
        gravel = pnoiseSample12;
        substrate = substrate * (1f - 0.34f * resolved * (1f - 0.72f * sand) * smoothstep(0.46f, 0.8f, gravel));
        // A shallow bed sees the vessel through two refracted paths. The surface
        // glint and the sand below it therefore receive different silhouettes.
        bedBeam = vec2<f32>(1f, 1f);
        if nearVessel {
            if (L[1u] >= unnamed.uMoonDir[1u]) {
                localLeadingReflectionLight = L;
            } else {
                localLeadingReflectionLight = unnamed.uMoonDir;
            }
            keyDir = localLeadingReflectionLight;
            if (keyDir[1u] > 0f) {
                through = refract(-keyDir, normalize(mix(vec3<f32>(0f, 1f, 0f), swellNormal, vec3(0.55f))), 0.75f);
                entry = vWorld_1.xz + bedOffset - through.xz * bedDepth / vec2(max(0.34f, -through[1u]));
                blur = 0.73f + min(2.6f, bedDepth * (0.36f + 1.8f * unnamed.uRough));
                vesselLightAtRadiusWorld = vec3<f32>(entry[0u], vWorld_1[1u], entry[1u]);
                vesselLightAtRadiusSun = L;
                vesselLightAtRadiusMoon = unnamed.uMoonDir;
                vesselLightAtRadiusRadius = blur;
                let vesselLightAtRadiusSample = vesselLightAtRadius(vesselLightAtRadiusWorld, vesselLightAtRadiusSun,
                    vesselLightAtRadiusMoon, vesselLightAtRadiusRadius);
                bedBeam = vesselLightAtRadiusSample;
            }
        }
        bedLight = unnamed.uAmbTop * (1f - blockedSky * 0.88f / (1f + bedDepth * bedDepth)) * 0.78f + unnamed.uMoonCol * skyDirect[1u]
            * bedBeam[1u] * 0.14f;
        if (L[1u] > 0f) {
            sunRay = refract(-L, vec3<f32>(0f, 1f, 0f), 0.75f);
            sunPath = bedDepth / -sunRay[1u];
            focused = 0f;
            if (resolved > 0f) {
                sunFoot = bedPoint - sunRay.xz * sunPath + N.xz * min(bedDepth * 0.28f, 1f) + warp * 0.32f;
                depthBand = smoothstep(0.08f, 0.62f, bedDepth) * exp(-bedDepth * 0.16f) * (1f - smoothstep(4.5f, 10f, bedDepth));
                bedGain = resolved * (0.4f + 0.6f * sand) * depthBand * (1f - 0.55f * unnamed.uRain);
                causticLightSunFoot = sunFoot;
                causticLightWind = unnamed.uWindTravel;
                causticLightDx = waterDx;
                causticLightDy = waterDy;
                let causticLightSample = causticLight(causticLightSunFoot, causticLightWind, causticLightDx, causticLightDy);
                focused = causticLightSample * bedGain;
            }
            // Short sand ripples follow the shoreline. Only their lit slope shows;
            // unresolved ridges average out as the view looks along the surface.
            ripple = sin(13f * length(bedPoint) + 5.8f * bank + 2.7f * gravel);
            slopeLight = 1f + 0.24f * sand * (1f - bedRock) * resolved * ripple * dot(bedPoint / vec2(max(1f, length(bedPoint))),
                -sunRay.xz);
            bedLight = bedLight + unnamed.uSunCol * skyDirect[0u] * bedBeam[0u] * L[1u] * (0.64f * slopeLight + 1.38f * focused)
                * exp(vec3<f32>(-0.42f, -0.146f, -0.105f) * sunPath);
        }
        body = mix(body, substrate * bedLight, exp(vec3<f32>(-0.42f, -0.146f, -0.105f) * bedPath) * (0.9f * bedWindow));
    }
    body = mix(body, vec3<f32>(0.017f, 0.062f, 0.065f) * (amb * 0.74f + sunlight * 0.16f + moonlight * 0.12f), vec3(blackSilt * 0.91f));
    sss = sss * ((1f + shallow * (1f - 0.85f * rockBottom) * 1.5f) * (1f - blackSilt * 0.76f));
    body = mix(body, body * vec3<f32>(0.82f, 0.77f, 0.76f), vec3(lowSun));
    sss = sss * (1f - 0.48f * lowSun);
    algae = 0f;
    blades = 0f;
    motes = 0f;
    waterRay = refract(-V, normalize(mix(swellNormal, N, vec3(0.55f))), 0.75f);
    through_4 = waterRay.xz / vec2(max(0.31f, -waterRay[1u]));
    downLight = amb + sunlight * (0.12f + 0.47f * max(L[1u], 0f)) + moonlight * 0.35f;
    if (farSea[0u] > 0.001f) {
        localOuterRegionOneOffset = vWorld_1.xz - unnamed.uFarSeaArea[0i].xy;
        radial_4 = localOuterRegionOneOffset + vec2<f32>(-89f, 146f);
        tangent = vec2<f32>(-radial_4[1u], radial_4[0u]) / vec2(max(1f, length(radial_4)));
        water_5 = localOuterRegionOneOffset + through_4 * 0.9f + warp * 0.14f;
        pnoiseP25 = water_5 * 0.047f + vec2<f32>(4.7f, 0f);
        pnoiseP26 = vec2<f32>(256f, 256f);
        let pnoiseSample13 = pnoise(pnoiseP25, pnoiseP26);
        lane_4 = pnoiseSample13;
        orbit = unnamed.uWorldT * 0.00061f;
        flow = mat2x2<f32>(vec2<f32>(cos(orbit), -sin(orbit)), vec2<f32>(sin(orbit), cos(orbit))) * water_5;
        drift_4 = sin(unnamed.uWindTravel * 0.09817477f) * 0.4f;
        flow = flow - drift_4;
        pnoiseP27 = vec2<f32>(dot(flow, tangent) * 0.041f, dot(flow, vec2<f32>(-tangent[1u], tangent[0u])) * 0.13f) + vec2(2.2f * lane_4);
        pnoiseP28 = vec2<f32>(256f, 256f);
        let pnoiseSample14 = pnoise(pnoiseP27, pnoiseP28);
        stream = pnoiseSample14;
        indigo = mix(vec3<f32>(0.012f, 0.021f, 0.102f), vec3<f32>(0.022f, 0.072f, 0.172f), vec3(stream)) * downLight;
        body = mix(body, indigo, vec3(farSea[0u] * 0.97f));
        sss = mix(sss, sss * vec3<f32>(0.38f, 0.71f, 1.48f), vec3(farSea[0u]));
        nearLayer = flow * 1.25f;
        deepLayer = (flow + through_4 * 1.85f - drift_4 * 0.24f) * 0.83f;
        let fpValue = fp;
        gyreMotesQ = nearLayer;
        gyreMotesPixel = fpValue * 1.25f;
        gyreMotesT = unnamed.uWorldT;
        gyreMotesSeed = 12f;
        let gyreMotesSample = gyreMotes(gyreMotesQ, gyreMotesPixel, gyreMotesT, gyreMotesSeed);
        let fpValue2 = fp;
        gyreMotesQ2 = deepLayer;
        gyreMotesPixel2 = fpValue2 * 0.83f;
        gyreMotesT2 = unnamed.uWorldT;
        gyreMotesSeed2 = 194f;
        let gyreMotesSample2 = gyreMotes(gyreMotesQ2, gyreMotesPixel2, gyreMotesT2, gyreMotesSeed2);
        sparks = gyreMotesSample + 0.5f * gyreMotesSample2;
        shoal = smoothstep(0.45f, 0.71f, 0.38f * lane_4 + 0.62f * stream);
        dark = 1f - smoothstep(-0.21f, 0.28f, L[1u]);
        motes = farSea[0u] * sparks * (0.044f + 0.956f * shoal) * (0.06f + 1.04f * dark) * (1f - 0.76f * F) * (1f - 0.65f * unnamed.uRain);
    }
    if (farSea[1u] > 0.001f) {
        steel = mix(vec3<f32>(0.01f, 0.029f, 0.05f), vec3<f32>(0.019f, 0.095f, 0.11f), vec3(crestDepth)) * downLight;
        body = mix(body, steel + diffuseSea * unnamed.uGaleSea[0u] * 0.76f, vec3(farSea[1u] * 0.72f));
    }
    if (farSea[2u] > 0.001f) {
        localOuterRegionThreeOffset = vWorld_1.xz - unnamed.uFarSeaArea[2i].xy;
        bed_3 = localOuterRegionThreeOffset + through_4 * (2f + 0.85f * gust);
        pnoiseP29 = bed_3 * 0.077f;
        pnoiseP30 = vec2<f32>(256f, 256f);
        let pnoiseSample15 = pnoise(pnoiseP29, pnoiseP30);
        hummock = pnoiseSample15;
        pnoiseP31 = bed_3 * 0.031f + vec2(1.7f * hummock);
        pnoiseP32 = vec2<f32>(256f, 256f);
        let pnoiseSample16 = pnoise(pnoiseP31, pnoiseP32);
        sand_1 = smoothstep(0.26f, 0.79f, pnoiseSample16);
        lagoon = mix(vec3<f32>(0.011f, 0.156f, 0.139f), vec3<f32>(0.095f, 0.419f, 0.223f), vec3(sand_1));
        lightNet = textureSampleLevel(uSeaFilm_image, uSeaFilm_sampler, (bed_3 + N.xz * 0.91f + through_4 * 0.15f) * 0.096f, max(0f,
            log2(fp * 98f)));
        lagoon = lagoon + vec3<f32>(0.042f, 0.101f, 0.045f) * lightNet[2u] * (0.3f + 0.7f * hummock) * max(L[1u], 0f) * direct[0u];
        body = mix(body, lagoon * downLight, vec3(farSea[2u] * 0.94f));
        sss = mix(sss, sss * vec3<f32>(0.48f, 1.08f, 0.71f), vec3(farSea[2u]));
        // Separate mats gather in converging surface lanes. Small blades trail
        // the raft behind its dense centre. A passing hull tears an open channel.
        current = vec2<f32>(0.91f, 0.415f);
        water_6 = localOuterRegionThreeOffset - current * (unnamed.uWorldT * 0.081f) - sin(unnamed.uWindTravel * 0.09817477f) * 0.56f;
        drift_5 = vec2<f32>(dot(water_6, current), dot(water_6, vec2<f32>(-current[1u], current[0u])));
        flow_1 = drift_5 * vec2<f32>(0.052f, 0.14f);
        pnoiseP33 = drift_5 * 0.038f;
        pnoiseP34 = vec2<f32>(256f, 256f);
        let pnoiseSample17 = pnoise(pnoiseP33, pnoiseP34);
        meander = pnoiseSample17;
        pnoiseP35 = flow_1 + vec2<f32>(-0.2f, meander * 2.65f);
        pnoiseP36 = vec2<f32>(256f, 256f);
        let pnoiseSample18 = pnoise(pnoiseP35, pnoiseP36);
        raft = pnoiseSample18;
        wisp = drift_5 * vec2<f32>(0.52f, 1.87f) + vec2<f32>(2f * raft, 2.35f * meander);
        pnoiseP37 = wisp;
        pnoiseP38 = vec2<f32>(256f, 256f);
        let pnoiseSample19 = pnoise(pnoiseP37, pnoiseP38);
        filament = pnoiseSample19;
        blades = smoothstep(0.31f, 0.75f, filament);
        pnoiseP39 = drift_5 * vec2<f32>(0.19f, 0.3f) + vec2(2.1f * meander);
        pnoiseP40 = vec2<f32>(256f, 256f);
        let pnoiseSample20 = pnoise(pnoiseP39, pnoiseP40);
        outliers = pnoiseSample20;
        mass = 0.58f * raft + 0.27f * outliers + 0.15f * filament;
        algalFrondsWater = drift_5 + vec2<f32>(filament, meander) * 0.16f;
        algalFrondsPixel = fp;
        let algalFrondsSample = algalFronds(algalFrondsWater, algalFrondsPixel);
        fronds = algalFrondsSample;
        heart = smoothstep(0.57f, 0.71f, mass);
        fringe_2 = smoothstep(0.45f, 0.6f, mass) * fronds;
        algae = heart * (0.25f + 0.57f * blades) + fringe_2 * 0.81f;
        blades = clamp(blades * 0.68f + fronds * 0.45f, 0f, 1f);
        algae = algae * (farSea[2u] * (1f - smoothstep(0.05f, 0.72f, max(wake, wakeC))) * (1f - 0.66f * unnamed.uRain) * (1f
            - smoothstep(0.4f, 1.6f, fp)));
    }
    if (farSea[3u] > 0.001f) {
        local_outerWaterFourthOffset = vWorld_1.xz - unnamed.uFarSeaArea[3i].xy;
        current_1 = vec2<f32>(0.81f, -0.587f);
        adrift = local_outerWaterFourthOffset - current_1 * (unnamed.uWorldT * 0.11f) - sin(unnamed.uWindTravel * 0.09817477f) * 0.85f;
        flow_2 = vec2<f32>(dot(adrift, current_1), dot(adrift, vec2<f32>(-current_1[1u], current_1[0u])));
        pnoiseP41 = flow_2 * vec2<f32>(0.019f, 0.057f);
        pnoiseP42 = vec2<f32>(256f, 256f);
        let pnoiseSample21 = pnoise(pnoiseP41, pnoiseP42);
        tongue = pnoiseSample21;
        glacial = mix(vec3<f32>(0.015f, 0.125f, 0.205f), vec3<f32>(0.056f, 0.255f, 0.305f), vec3(0.4f * tongue + 0.6f * crestDepth));
        body = mix(body, glacial * downLight, vec3(farSea[3u] * 0.93f));
        sss = mix(sss, sss * vec3<f32>(0.72f, 1.22f, 1.62f), vec3(farSea[3u]));
    }
    let uTempleVisValue = (unnamed.uTempleVis > 0f);
    conditionCloseToTemple = uTempleVisValue;
    if uTempleVisValue {
        conditionCloseToTemple = (distance(vWorld_1.xz, unnamed.uTempleXZ) < 76f);
    }
    let phiNearTempleFootprint = conditionCloseToTemple;
    let nVValue = NV;
    if (phiNearTempleFootprint && (nVValue > 0.1f)) {
        localReefTempleOffset = vWorld_1.xz - unnamed.uTempleXZ;
        ray_8 = refract(-V, normalize(mix(vec3<f32>(0f, 1f, 0f), N, vec3(0.7f))), 0.75f);
        trenchRadianceRo = vec3<f32>(localReefTempleOffset[0u], vWorld_1[1u], localReefTempleOffset[1u]);
        trenchRadianceRd = ray_8;
        trenchRadianceTime = unnamed.uWorldT;
        trenchRadianceDaylight = unnamed.uTrenchDay;
        trenchRadianceWeather = unnamed.uElderWeather;
        let trenchRadianceSample = trenchRadiance(trenchRadianceRo, trenchRadianceRd, trenchRadianceTime, trenchRadianceDaylight,
            trenchRadianceWeather, &trenchRadianceVisibility, &trenchRadianceTravel);
        clarity = trenchRadianceVisibility;
        travel = trenchRadianceTravel;
        bed_4 = trenchRadianceSample;
        tr = clarity * unnamed.uTempleVis * (1f - smoothstep(49f, 76f, length(localReefTempleOffset))) * smoothstep(0.1f, 0.55f, NV);
        body = mix(body, bed_4, vec3(tr));
        sss = sss * (1f - tr * 0.74f);
    }
    // Each submerged back follows the same fish as the feeding formation above the film.
    shoalInk = 0f;
    shoalWake = 0f;
    shoalLight = vec3<f32>(0f, 0f, 0f);
    i_23 = 0i;
    loop {
        if (i_23 < 6i) {
            group_1 = unnamed.uSchool[i_23];
            fromCentre = vWorld_1.xz - group_1.xy;
            let group1Value = (group_1[3u] < 0.01f);
            conditionDiscardDistantSchool = group1Value;
            if !(group1Value) {
                conditionDiscardDistantSchool = (dot(fromCentre, fromCentre) > (group_1[2u] * group_1[2u]));
            }
            if conditionDiscardDistantSchool {
                continue;
            }
            j = 0i;
            loop {
                if (j < 10i) {
                    fish = unnamed_1.uSchoolFish[i_23 * 10i + j];
                    len = fish[3u];
                    if (len < 0.03f) {
                        break;
                    }
                    strokePose = unnamed_1.uSchoolStroke[i_23 * 10i + j];
                    depth_6 = max(0f, strokePose[0u]);
                    d_15 = vWorld_1.xz - fish.xy + through_4 * depth_6;
                    if (dot(d_15, d_15) > (2.25f * len * len)) {
                        continue;
                    }
                    dir = vec2<f32>(sin(fish[2u]), cos(fish[2u]));
                    q_13 = vec2<f32>(dot(d_15, dir), dot(d_15, vec2<f32>(dir[1u], -dir[0u]))) / vec2(len);
                    crossTrack = q_13[1u];
                    wag = strokePose[3u] * pow(clamp(0.26f - q_13[0u], 0f, 0.8f), 2f) * sin(strokePose[2u] - 8f * q_13[0u]);
                    q_13[1u] = q_13[1u] - wag;
                    along_4 = (q_13[0u] - 0.055f) / 0.44f;
                    flankTone = unnamed_1.uSchoolFlank[i_23];
                    bank_2 = sin(strokePose[1u]);
                    belly = unnamed_1.uSchoolBelly[i_23];
                    crossBody = vec2<f32>(dir[1u], -dir[0u]);
                    bankCos = cos(strokePose[1u]);
                    oblique = dot(through_4, crossBody);
                    breadth_1 = length(vec2<f32>(flankTone[3u] * (bankCos + oblique * bank_2), belly[3u] * (bank_2 - oblique * bankCos)));
                    flank = breadth_1 * sqrt(max(0f, 1f - along_4 * along_4)) * smoothstep(-0.42f, -0.1f, q_13[0u]);
                    path_4 = depth_6 / max(0.36f, -waterRay[1u]);
                    stroke = clamp((0.54f * fp + 0.011f * path_4) / len, 0.012f, 0.15f);
                    bodyEdge = max(abs(q_13[1u]) - flank, abs(q_13[0u] - 0.055f) - 0.44f);
                    // Two swept lobes meet the narrow tail stock and leave a notch between them.
                    fork = clamp((-0.31f - q_13[0u]) / 0.22f, 0f, 1f);
                    tailEdge = max(abs(abs(q_13[1u]) - 0.108f * fork) - 0.03f, abs(q_13[0u] + 0.42f) - 0.11f);
                    torso = 1f - smoothstep(-stroke, stroke, bodyEdge);
                    finReach = clamp((0.2f - q_13[0u]) / 0.23f, 0f, 1f);
                    finEdge = max(abs(abs(q_13[1u]) - breadth_1 * (0.65f + 0.8f * finReach)) - 0.018f * (1f - 0.72f * finReach),
                        abs(q_13[0u] - 0.085f) - 0.115f);
                    mask = max(torso, max(0.65f * (1f - smoothstep(-stroke, stroke, tailEdge)), 0.5f * (1f - smoothstep(-stroke,
                        stroke, finEdge))));
                    visible = group_1[3u] * (1f - smoothstep(0.12f, 0.48f, fp / len)) * exp(-path_4 * (0.66f + 0.85f * unnamed.uRain));
                    visible = visible * smoothstep(-0.14f, 0.015f, strokePose[0u] / len);
                    side = clamp(q_13[1u] / max(0.032f, flank), -1f, 1f);
                    dome = sqrt(max(0f, 1f - side * side));
                    facing_9 = clamp(side * bankCos + dome * bank_2, -1f, 1f);
                    skinNormal = vec3<f32>(dir[1u] * facing_9, sqrt(max(0f, 1f - facing_9 * facing_9)), -dir[0u] * facing_9);
                    sideLight = dot(L.xz, crossBody);
                    scales = smoothstep(0.12f, 0.78f, abs(facing_9)) * smoothstep(-0.15f, 0.55f, facing_9 * sideLight + 0.34f * dome
                        * abs(bank_2));
                    eye = 1f - smoothstep(0.014f, 0.038f + stroke, length(vec2<f32>(q_13[0u] - 0.35f, abs(q_13[1u]) - 0.052f)));
                    pigment = mix(flankTone.xyz, belly.xyz, vec3(scales * 0.49f));
                    sheen = pow(max(0f, dot(reflect(-L, skinNormal), V)), 10f);
                    skin = pigment * (amb * 0.22f + sunlight * (0.038f + 0.16f * max(0f, dot(skinNormal, L))));
                    skin = skin + (amb * 0.012f + sunlight * (0.011f + 0.18f * sheen)) * scales * smoothstep(-0.34f, -0.09f, q_13[0u]);
                    shoalLight = shoalLight + skin * (torso * visible) * (1f - 0.78f * eye);
                    shoalInk = max(shoalInk, mask * visible * (0.83f + 0.17f * dome));
                    // A surfacing back only dimples the film immediately behind the fish.
                    stern = smoothstep(-0.88f, -0.57f, q_13[0u]) * (1f - smoothstep(-0.29f, -0.07f, q_13[0u]));
                    ridge_5 = abs(abs(crossTrack) - (0.095f - 0.19f * q_13[0u]));
                    shoalWake = max(shoalWake, (1f - smoothstep(0.008f, 0.047f + stroke, ridge_5)) * stern * (1f - smoothstep(0.02f,
                        0.15f, depth_6 / len)) * visible);
                    continue;
                } else {
                    break;
                }
                continuing {
                    j = j + 1i;
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_23 = i_23 + 1i;
        }
    }
    body = body * (1f - 0.9f * shoalInk) + shoalLight;
    sss = sss * (1f - 0.82f * shoalInk);
    let uHookFishValue = (unnamed.uHookFish[3u] > 0f);
    conditionFishWithinHookRadius = uHookFishValue;
    if uHookFishValue {
        conditionFishWithinHookRadius = (distance(vWorld_1.xz, unnamed.uHookFish.xz) < (unnamed.uHookFish[3u] + 1.5f));
    }
    if conditionFishWithinHookRadius {
        depth_7 = vWorld_1[1u] - unnamed.uHookFish[1u];
        delta_3 = vWorld_1.xz - unnamed.uHookFish.xz + N.xz * clamp(depth_7, 0f, 1f) * 0.24f;
        side_5 = vec2<f32>(unnamed.uHookHeading[1u], -unnamed.uHookHeading[0u]);
        q_14 = vec2<f32>(dot(delta_3, unnamed.uHookHeading.xy), dot(delta_3, side_5)) / vec2(unnamed.uHookFish[3u]);
        eel = (unnamed.uHookHeading[3u] < 0f);
        if eel {
            let uHookHeading3uValue = unnamed.uHookHeading[3u];
            eelWaveZ = q_14[0u];
            eelWaveTime = unnamed.uWorldT;
            eelWaveVigor = -uHookHeading3uValue;
            let eelWaveSample = eelWave(eelWaveZ, eelWaveTime, eelWaveVigor);
            q_14[1u] = q_14[1u] - eelWaveSample.x;
        } else {
            q_14[1u] = q_14[1u] + 0.07f * sin(unnamed.uWorldT * 9f + q_14[0u] * 6f) * smoothstep(0.05f, 0.47f, -q_14[0u]);
        }
        along_5 = (q_14[0u] - 0.05f) / 0.44f;
        girth = unnamed.uHookHeading[2u] * sqrt(max(0f, 1f - along_5 * along_5));
        if (unnamed.uHookHeading[3u] > 0f) {
            girth = girth * mix(1f, 0.14f, smoothstep(0.2f, 0.34f, q_14[0u]));
        }
        if eel {
            girth = unnamed.uHookHeading[2u] * pow(clamp(q_14[0u] + 0.5f, 0f, 1f), 0.62f) * (1f - smoothstep(0.38f, 0.505f, q_14[0u]));
        }
        if eel {
            localTailWidthForHookedFish = 0f;
        } else {
            localTailWidthForHookedFish = 0.09f * (1f - smoothstep(-0.51f, -0.32f, q_14[0u])) * smoothstep(-0.55f, -0.49f, q_14[0u]);
        }
        tail = localTailWidthForHookedFish;
        inside = (1f - smoothstep(0f, 0.026f, abs(q_14[1u]) - max(girth, tail))) * smoothstep(-0.56f, -0.49f, q_14[0u]) * (1f
            - smoothstep(0.45f, 0.5f, q_14[0u]));
        shadow = inside * exp(-max(depth_7, 0f) * 1.25f) * smoothstep(-0.07f, 0.09f, depth_7) * unnamed.uSwimmerLight[0u];
        body = body * (1f - shadow * 0.82f);
        sss = sss * (1f - shadow * 0.69f);
        // A fish turning under the film shows a narrow flash along its outside flank.
        sideFlash = 1f - smoothstep(0.012f, 0.065f, abs(q_14[1u] - sign(unnamed.uSwimmerLight[1u]) * 0.58f * girth));
        flash = shadow * sideFlash * abs(unnamed.uSwimmerLight[1u]) * smoothstep(-0.34f, -0.15f, q_14[0u]) * (1f - smoothstep(0.19f,
            0.37f, q_14[0u]));
        body = body + (amb * 0.85f + sunlight * 0.31f) * flash;
        breaking_2 = 1f - smoothstep(0.07f, 0.3f, abs(depth_7) / unnamed.uHookFish[3u]);
        seam = abs(abs(q_14[1u]) - girth - 0.013f * sin(22f * q_14[0u] + unnamed.uWorldT * 2.2f));
        chop = smoothstep(0.4f, 0.65f, textureSample(uSeaFilm_image, uSeaFilm_sampler, fract(vWorld_1.xz * 1.45f)).x);
        foam = max(foam, breaking_2 * (1f - smoothstep(0.003f, 0.016f, seam)) * smoothstep(-0.48f, -0.25f, q_14[0u]) * (1f
            - smoothstep(0.25f, 0.46f, q_14[0u])) * chop * 0.32f);
    }
    // whale shadow beneath the surface
    whale = 0f;
    whaleShear = 0f;
    fromWhale = xz - unnamed.uWhale.xy;
    let uWhaleValue = (unnamed.uWhale[3u] > -64f);
    conditionHasNearbyWhale = uWhaleValue;
    if uWhaleValue {
        conditionHasNearbyWhale = (dot(fromWhale, fromWhale) < 196f);
    }
    if conditionHasNearbyWhale {
        immersion_1 = unnamed.uWhale[3u] + vH_1;
        dv_1 = fromWhale + N.xz * min(max(immersion_1, 0f) * 0.6f, 1.2f);
        hc = cos(unnamed.uWhale[2u]);
        hs = sin(unnamed.uWhale[2u]);
        lf = dv_1[0u] * hs + dv_1[1u] * hc;
        lt = dv_1[0u] * hc - dv_1[1u] * hs;
        w_6 = 1.7f * clamp(1f - pow(max(-lf - 1f, 0f) / 7f, 1.4f), 0.12f, 1f) * clamp(1f - max(lf - 3f, 0f) / 4.8f * (max(lf - 3f, 0f)
            / 4.8f), 0f, 1f);
        silhouette = vec2<f32>(lt / max(w_6, 0.2f), lf / 7.6f);
        e = dot(silhouette, silhouette);
        pectoral = (lf - 2.4f + abs(lt) * 0.35f) / 0.5f;
        fluke = (lf + 7.6f) / 0.6f;
        fins = exp(-pectoral * pectoral) * step(abs(lt), 4.6f);
        fl = exp(-fluke * fluke) * step(abs(lt), 2.4f);
        soft = 0.25f + max(immersion_1, 0f) * 0.04f;
        sh_1 = max(1f - smoothstep(1f - soft, 1f + soft, e), max(fins, fl) * 0.8f);
        whale = sh_1 * exp(-max(immersion_1, 0f) / 16f) * smoothstep(-0.85f, 0.2f, immersion_1);
        body = body * (1f - 0.85f * whale);
        sss = sss * (1f - whale);
        wet_2 = smoothstep(-0.7f, 0.15f, immersion_1) * (1f - smoothstep(1f, 1.7f, immersion_1));
        if (wet_2 > 0.001f) {
            longitudinal = clamp((lf + 7.6f) / 15f, 0f, 1f);
            girth_1 = 0.12f + 1.68f * pow(max(0f, sin(3.14159f * pow(longitudinal, 0.72f))), 0.85f);
            waterline_1 = sqrt(max(0f, girth_1 * girth_1 - immersion_1 * immersion_1));
            shear_3 = abs(lt) - waterline_1;
            broken_2 = textureSample(uSeaFilm_image, uSeaFilm_sampler, fract(vec2<f32>(lf - unnamed.uWorldT * 0.77f, lt) * 0.068f)).x;
            offset_3 = (shear_3 - 0.39f - 0.15f * sin(lf * 2.4f - unnamed.uWorldT * 1.7f)) / 0.42f;
            shoulder_3 = exp(-offset_3 * offset_3);
            trace = shoulder_3 * smoothstep(-7f, -3.3f, lf) * (1f - smoothstep(4.5f, 7.2f, lf));
            foam = max(foam, wet_2 * trace * (0.17f + 0.6f * smoothstep(0.28f, 0.64f, broken_2)));
            whaleShear = unnamed.uWhaleGlow * wet_2 * (trace + 0.12f * sh_1) * (0.31f + 0.69f * broken_2);
        }
    }
    col = mix(body + sss, refl, vec3(F));
    col = col * (1f - shoalInk * 0.15f * (1f - F));
    col = col + (col * 0.085f + amb * 0.006f) * shoalWake;
    exposure_3 = smoothstep(-0.24f, 0.26f, 0.36f * dot(swellNormal.xz, sunBearing) + 0.16f * vH_1 / (unnamed.uWaveH + 0.12f));
    brokenSky = (0.65f + 0.42f * exposure_3) * mix(0.95f, 1f, openSky);
    litSea = unnamed.uDaySea[0u] * (0.45f + 0.55f * unnamed.uDaySea[1u]) * (1f - smoothstep(160f, 600f, dist));
    col = col * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(1f, 0.93f, 0.89f) * brokenSky, vec3(litSea * (1f - lowSun)));
    // Suspended air remains just under the shoulders of short spilling waves.
    // It returns a little sky light before the sheet of foam breaches the face.
    incipient = smoothstep(0.065f, 0.255f, 1f - J) * smoothstep(-0.03f, 0.53f, crestDepth);
    scattered = incipient * (0.28f + 0.72f * litSlope) * (0.7f + 0.3f * wavelet[3u]);
    crestScatter = unnamed.uHorizon * vec3<f32>(0.17f, 0.26f, 0.235f) * scattered;
    // Thin ripple shoulders return more diffuse sky light than an intervening
    // deep valley. The centimetre ripples disappear before they become sub-pixel.
    steepSide = smoothstep(-0.08f, 0.27f, dot(swellNormal.xz, unnamed.uWindDir)) * 0.52f + 0.48f * crestDepth;
    transmitted_2 = crestGrain * steepSide * (0.26f + 0.74f * crestLoad);
    col = col * mix(1f, 0.82f + 0.24f * crestDepth, movingSea * (1f - foam) * resolvedCrests);
    col = col + unnamed.uHorizon * vec3<f32>(0.23f, 0.31f, 0.3f) * transmitted_2 * resolvedWind * (1f - foam);
    col = col + crestScatter * (unnamed.uDaySea[0u] * unnamed.uDaySea[1u] * (0.25f + 0.75f * unnamed.uDaySea[2u]) + 0.87f
        * unnamed.uGaleSea[0u]) * (1f - foam);
    warmFaces = warmBand * (0.16f + 0.84f * openSky) * (0.32f + 0.68f * exposure_3);
    col = col + unnamed.uGlowCol * lowSun * warmFaces * (0.06f + 0.37f * F) * (0.3f + 0.7f * nearSun) * direct[0u] * (1f - cover);
    // sun / moon specular (GGX)
    rough = clamp(0.035f + unnamed.uRough + fp * 0.016f + min(dist * 0.00004f, 0.065f), 0.02f, 0.5f);
    rough = mix(rough, max(0.047f, rough * 0.61f) + min(fp * 0.02f, 0.036f), unnamed.uGaleSea[1u] * 0.86f);
    dayRough = mix(0.046f, 0.111f, unnamed.uDaySea[1u]) * mix(0.78f, 1.25f, gust) + 0.045f * unnamed.uDaySea[2u] + min(fp * 0.026f, 0.07f);
    sunRough = mix(rough, dayRough, unnamed.uDaySea[0u]);
    sunRough = mix(sunRough, 0.032f + min(fp * 0.027f, 0.055f), max(glass * 0.77f, evening * 0.47f));
    // Average unresolved normal slopes over the actual pixel instead of clipping
    // individual bright points as a band of swell recedes into the horizon.
    waterSlope = N.xz / vec2(max(N[1u], 0.25f));
    gradientX = clamp(dpdx(waterSlope), vec2<f32>(-0.35f, -0.35f), vec2<f32>(0.35f, 0.35f));
    gradientY = clamp(dpdy(waterSlope), vec2<f32>(-0.35f, -0.35f), vec2<f32>(0.35f, 0.35f));
    pixelVariance = (dot(gradientX, gradientX) + dot(gradientY, gradientY)) * 0.041667f;
    materialVariance = sunRough * sunRough;
    filterVariance = pixelVariance + 0.31f * opticalVariance;
    a2_ = materialVariance + filterVariance;
    H = L + V;
    H = H * inverseSqrt(max(0.0000001f, dot(H, H)));
    NH = clamp(dot(N, H), 0f, 1f);
    denom = 1f - NH * NH + a2_ * NH * NH;
    sunlitWind = resolvedWind * smoothstep(0f, 0.035f, L[1u]);
    if (sunlitWind > 0.001f) {
        wind3_ = vec3<f32>(unnamed.uWindDir[0u], 0f, unnamed.uWindDir[1u]);
        along_6 = wind3_ - N * dot(wind3_, N);
        hx = dot(H, along_6) * inverseSqrt(max(0.001f, dot(along_6, along_6)));
        cross2_ = max(0f, 1f - NH * NH - hx * hx);
        stretch = 1f + sunlitWind * (0.32f + 0.64f * packetCover) * (0.65f + 0.35f * windFace);
        s2_ = stretch * stretch;
        denom = hx * hx / s2_ + cross2_ * s2_ + a2_ * NH * NH;
    }
    D = a2_ / (3.14159f * max(denom * denom, 0.00000001f));
    glintFade = 1f - smoothstep(0.08f, 0.78f, fp);
    // The brightest facets are smoother, but occupy the same pixel footprint.
    a2Glint = max(materialVariance * 0.14f, 0.00022f) + filterVariance;
    dGlintDen = 1f - NH * NH + a2Glint * NH * NH;
    Dglint = a2Glint / (3.14159f * max(dGlintDen * dGlintDen, 0.00000001f));
    Dtotal = mix(D, D * 0.68f + Dglint * 0.38f, glintFade * (1f - 0.55f * unnamed.uDaySea[2u]));
    Fh = 0.02f + 0.98f * pow(1f - max(dot(H, V), 0f), 5f);
    col = col + sunlight * (1f - cover) * Dtotal * Fh * 0.14f * smoothstep(-0.02f, 0.06f, L[1u]) * smoothstep(-0.04f, 0.09f, dot(N, L))
        * (1f - foam) * glintVisibility[0u];
    if (unnamed.uMoonCol[0u] > 0f) {
        // A facet sends the moon toward the eye when its slope matches the
        // half-vector. Group unresolved slopes by pixel footprint at the horizon.
        halfMoon = V + unnamed.uMoonDir;
        halfMoon = halfMoon * inverseSqrt(max(0.0000001f, dot(halfMoon, halfMoon)));
        shortFacets = facetSlope * 0.58f;
        ripples = smoothstep(0.001f, 0.018f, unnamed.uRough) * (1f - unnamed.uGaleSea[0u]);
        slopeError = waterSlope - shortFacets * (0.48f * ripples) - halfMoon.xz / vec2(max(halfMoon[1u], 0.06f));
        width_6 = 0.028f + 0.27f * unnamed.uRough + min(fp * 0.021f, 0.047f);
        // Partial derivatives supply the projected pixel ellipse. A row of distant
        // waves can cover many more metres in depth than across its crest.
        ddx = clamp(dpdx(slopeError), vec2<f32>(-0.45f, -0.45f), vec2<f32>(0.45f, 0.45f));
        ddy = clamp(dpdy(slopeError), vec2<f32>(-0.45f, -0.45f), vec2<f32>(0.45f, 0.45f));
        variance_3 = vec2(width_6 * width_6) + (ddx * ddx + ddy * ddy) * 0.083333f;
        covariance = (ddx[0u] * ddx[1u] + ddy[0u] * ddy[1u]) * 0.083333f;
        det = max(variance_3[0u] * variance_3[1u] - covariance * covariance, 0.00000001f);
        ellipse = vec2<f32>(variance_3[1u] * slopeError[0u] - covariance * slopeError[1u], variance_3[0u] * slopeError[1u] - covariance
            * slopeError[0u]);
        facet = exp(-0.5f * dot(slopeError, ellipse) / det) * inverseSqrt(det);
        scatter = 4f * width_6 * width_6 + pixelVariance + 0.0024f;
        glints = 0.82f * facet + 0.18f * exp(-0.5f * dot(slopeError, slopeError) / scatter) / scatter;
        incidence_2 = clamp(dot(V, halfMoon), 0f, 1f);
        fresnel = 0.021f + 0.979f * pow(1f - incidence_2, 5f);
        reach_10 = smoothstep(-0.012f, 0.085f, dot(N, unnamed.uMoonDir)) * (1f - cover) * (1f - foam);
        col = col + moonlight * (0.046f * glints * fresnel * reach_10 * glintVisibility[1u]);
    }
    if insideHull {
        if (unnamed.uSeaImage > 0f) {
            o_1 = vec4<f32>(-1f, -1f, -1f, -dist);
            return;
        }
        discard;
    }
    lv = unnamed.uLanternPos - vWorld_1;
    ld = length(lv);
    lv = lv / vec3(max(ld, 0.001f));
    let uLanternCol0uValue = unnamed.uLanternCol[0u];
    let ldValue = ld;
    if ((uLanternCol0uValue > 0.001f) && (ldValue < 32f)) {
        sampleWaveDetailUv6 = uv1_;
        let sampleWaveDetailSample6 = sampleWaveDetail(sampleWaveDetailUv6);
        fleck = sampleWaveDetailSample6.zw * 0.85f;
        facetN = normalize(N - vec3<f32>(fleck[0u], 0f, fleck[1u]) * smoothstep(0.002f, 0.023f, unnamed.uRough) * 0.69f);
        halfLamp = normalize(lv + V);
        width_7 = 0.019f + min(0.045f, 0.024f / max(ld, 0.4f)) + min(0.033f, fp * 0.045f);
        incidence_3 = clamp(dot(facetN, halfLamp), 0f, 1f);
        glint = exp(-(1f - incidence_3) / (width_7 * width_7));
        daylight = smoothstep(-0.12f, 0.23f, unnamed.uSunDir[1u]);
        skyFill = dot(unnamed.uAmbTop + unnamed.uFogCol * 0.45f, vec3<f32>(0.2126f, 0.7152f, 0.0722f));
        contrast = mix(1f, 1f / (1f + 58f * skyFill), daylight);
        falloff = (1f - smoothstep(21f, 32f, ld)) / (1f + ld * ld * 0.34f);
        col = col + unnamed.uLanternCol * (contrast * falloff) * (0.82f * glint + 0.012f * max(dot(N, lv), 0f));
    }
    // The nearest lighthouse sweeps its two opposed beams over the sea. Inside a beam (about 1.5° to 4°
    // off its axis) the wave faces toward the lens catch it, the facets that mirror it toward the eye flash,
    // and the foam (below) turns bright.
    if (unnamed.uBeacon.w > 0.001f) {
        let toLens = unnamed.uBeacon.xyz - vWorld_1;
        let span = length(toLens.xz);
        let axis = abs(dot(-toLens.xz / max(span, 0.001f), unnamed.uBeaconTurn));
        let lensDir = normalize(toLens);
        beaconLight = vec3<f32>(1f, 0.86f, 0.66f) * (unnamed.uBeacon.w * smoothstep(0.9975f, 0.9997f, axis) / (1f + span * span * 0.000004f));
        let mirrored = pow(max(dot(N, normalize(lensDir + V)), 0f), 180f);
        let grazing = 0.021f + 0.979f * pow(1f - max(dot(N, V), 0f), 5f);
        col = col + beaconLight * (0.035f * max(dot(N, lensDir), 0f) + 0.9f * mirrored * grazing);
    }
    foamCol = amb * 0.9f + sunlight * (max(dot(N, L), 0f) * 0.55f + 0.12f) + moonlight * 0.25f + beaconLight * 0.55f;
    // The rim picks up overhead light; the thin foam left in the trough stays blue-grey.
    rim = clamp(0.54f + 0.52f * swellNormal[1u] + 0.23f * vH_1 / (unnamed.uWaveH + 0.12f), 0.58f, 1.43f);
    // Wet bubbles scatter the broad patch of sky above the crest, even when
    // the direct beam is blocked. They lose that fill as cloud light fades at dusk.
    crestLight = max(amb, unnamed.uHorizon * 0.56f + unnamed.uZenith * 0.3f);
    foamCol = foamCol + crestLight * (1.28f * sqrt(spiller) + 2.25f * freshBubbles);
    foamCol = foamCol + crestLight * (0.48f * wakeFoam);
    foamCol = foamCol + crestLight * (1.75f * sqrt(rockFoam) + 0.9f * sqrt(shore));
    foamCol = foamCol * mix(1f, rim * (1.05f + 0.58f * spiller), unnamed.uGaleSea[0u]);
    if (unnamed.uCoastalBank[2u] > 0.002f) {
        // A break in the low deck reflects as scattered silver facets on the windward slopes.
        slit = normalize(vec3<f32>(unnamed.uCoastalBank[0u] + 85f, 245f, unnamed.uCoastalBank[1u] - 44f));
        halfway = normalize(V + slit);
        facet_2 = max(0f, dot(N, halfway));
        peak = smoothstep(0.03f, 0.88f, crest_5);
        broken_3 = smoothstep(0.18f, 0.78f, ft + clamp(0.55f - J, -0.3f, 0.55f) * 0.22f);
        glint_2 = pow(facet_2, 96f) * (0.16f + 0.84f * peak) * (0.21f + 0.79f * broken_3);
        overcast = unnamed.uCoastalBank[2u];
        col = col * (1f - overcast * (0.17f + 0.24f * (1f - peak)));
        col = col + unnamed.uFogCol * vec3<f32>(0.91f, 1f, 1.06f) * glint_2 * overcast * 1.75f;
        foamCol = foamCol + unnamed.uFogCol * vec3<f32>(2.6f, 2.75f, 2.85f) * overcast * (0.32f + 0.68f * peak) * (0.67f + 0.33f
            * broken_3);
    }
    if (unnamed.uMythBank[0u] > 0.002f) {
        // A hole in the bank is an extended light source just above the sea.
        // Each facet returns a different part of it, broken up by the next swell.
        opening = normalize(vec3<f32>(unnamed.uMythBearing[0u], 0.038f, unnamed.uMythBearing[1u]));
        skyProbeUVD = opening;
        let skyProbeUVSample = skyProbeUV(skyProbeUVD);
        skyRadianceAtUv4 = skyProbeUVSample;
        skyRadianceAtLod4 = 1.5f;
        let skyRadianceAtSample4 = skyRadianceAt(skyRadianceAtUv4, skyRadianceAtLod4);
        radiance = skyRadianceAtSample4;
        across = vec3<f32>(opening[2u], 0f, -opening[0u]);
        side_6 = dot(R_1, across);
        height_3 = R_1[1u] - opening[1u];
        aperture = exp(-side_6 * side_6 * 31f - height_3 * height_3 * 57f) * smoothstep(0.62f, 0.98f, dot(R_1, opening));
        ridges_1 = smoothstep(0.21f, 0.78f, ft + 0.22f * clamp(0.72f - J, -0.4f, 0.6f));
        visible_3 = mix(0.26f, 1f, visibleHorizon) * (1f - cover) * (1f - foam);
        skyFace = smoothstep(-0.16f, 0.27f, dot(swellNormal.xz, opening.xz));
        // At the tablet, suspended air in the exposed wave face returns pale
        // morning light. Before dawn the lee side receives very little fill.
        night = unnamed.uMythBank[0u] * unnamed.uMythBank[1u];
        col = col * (1f - night * (0.67f - 0.21f * crestDepth - 0.1f * skyFace));
        col = col + unnamed.uAmbTop * (unnamed.uMythBank[0u] - night) * (0.1f + 0.29f * crestDepth) * (0.45f + 0.55f * skyFace);
        silver = aperture * visible_3 * F * (0.32f + 0.68f * ridges_1);
        col = col + radiance * (1.25f * silver * unnamed.uMythBank[0u]);
        foamCol = foamCol + radiance * (0.28f + 0.64f * crest_5) * (0.34f + 0.66f * ridges_1) * unnamed.uMythBank[0u];
    }
    col = col * (1f - min(0.3f, rainShadow) * (1f - foam));
    col = col + (unnamed.uFogCol * 0.64f + amb * 0.52f + sunlight * 0.18f + moonlight * 0.24f) * rainSheen * (1f - 0.72f * foam);
    if (algae > 0.001f) {
        fronds_1 = mix(vec3<f32>(0.03f, 0.073f, 0.018f), vec3<f32>(0.153f, 0.18f, 0.038f), vec3(blades));
        wet_3 = fronds_1 * downLight + refl * (0.09f + 0.29f * F);
        col = mix(col, wet_3, vec3(algae * 0.9f));
    }
    col = col + vec3<f32>(0.055f, 0.29f, 0.49f) * motes;
    // Separate thick sun-catching foam crests from thin translucent draining lace.
    foamBody = smoothstep(0.08f, 0.78f, foam);
    foamMicro = 0.86f + 0.26f * ft + 0.1f * clamp(dot(N, L), 0f, 1f);
    lacyFoam = mix(mix(body + sss, foamCol * 0.74f, vec3(0.58f)), foamCol * foamMicro, vec3(foamBody));
    col = mix(col, lacyFoam * 0.94f, vec3(foam));
    if (unnamed.uWhaleImpact[3u] > 0.001f) {
        d_16 = xz - unnamed.uWhaleImpact.xy;
        age_1 = unnamed.uWhaleImpact[2u];
        radius_8 = 2.1f + 1.38f * age_1;
        if (dot(d_16, d_16) < ((radius_8 + 4f) * (radius_8 + 4f))) {
            grain = textureSample(uSeaFilm_image, uSeaFilm_sampler, (xz + N.xz * 0.75f) * 0.065f).y;
            gap = length(d_16) - radius_8 + (grain - 0.5f) * 2.2f;
            ring = exp(-gap * gap / (0.64f + 0.2f * age_1));
            foamCloud = exp(-dot(d_16, d_16) / (7f + 3.2f * age_1)) * (1f - smoothstep(0.2f, 4.7f, age_1));
            whaleShear = whaleShear + unnamed.uWhaleImpact[3u] * (0.76f * ring + 0.52f * foamCloud) * (0.12f + 0.88f
                * smoothstep(0.26f, 0.72f, grain));
        }
    }
    col = col + vec3<f32>(0.012f, 0.29f, 0.39f) * whaleShear;
    if (unnamed.uBio > 0.001f) {
        vesselShear = max(wakeC * 0.73f, wakeFoam * 1.47f);
        breakers = max(freshBubbles * 0.85f, foamJ * unnamed.uFoamAmt * 0.6f);
        agitation = max(vesselShear, max(breakers, max(shore, rockFoam) * 0.64f));
        if (agitation > 0.008f) {
            drift_6 = xz + warp * 0.38f + N.xz * 0.11f - unnamed.uWindTravel * 0.0625f;
            pnoiseP43 = drift_6 * 0.5f;
            pnoiseP44 = vec2<f32>(128f, 128f);
            let pnoiseSample22 = pnoise(pnoiseP43, pnoiseP44);
            colony = pnoiseSample22;
            uv_17 = drift_6 * 0.25f + vec2<f32>(0.119f, 0.373f);
            film_3 = textureSampleLevel(uSeaFilm_image, uSeaFilm_sampler, uv_17, max(0f, log2(fp * 0.25f
                * f32(vec2<i32>(textureDimensions(uSeaFilm_image, 0i)).x))));
            threads_3 = smoothstep(0.31f, 0.76f, ft + 0.39f * (colony - 0.5f) + 0.21f * (film_3[3u] - 0.5f));
            // Individual colonies flash as soft points. Integrate their area over
            // the pixel footprint so a distant wake does not blink one square at a time.
            colonyUV = drift_6 * 16f;
            let colonyUVValue = floor(colonyUV);
            let sampleValue2 = vec2(4096f);
            cell = colonyUVValue - floor(colonyUVValue / sampleValue2) * sampleValue2;
            hash12P = cell;
            let hash12Sample = hash12(hash12P);
            seed = hash12Sample;
            let colonyUVValue2 = colonyUV;
            hash12P2 = cell + vec2(4.3f);
            let hash12Sample2 = hash12(hash12P2);
            hash12P3 = cell + vec2(7.1f);
            let hash12Sample3 = hash12(hash12P3);
            where_ = fract(colonyUVValue2) - vec2(0.5f) - (vec2<f32>(hash12Sample2, hash12Sample3) - vec2(0.5f)) * 0.45f;
            area = 0.029f + min(1f, fp * fp * 21.33f);
            pointLight = 0.029f / area * exp(-0.5f * dot(where_, where_) / area);
            pulse = 0.38f + 0.62f * (0.5f + 0.5f * cos(seed * 17f + unnamed.uWorldT * (1.7f + 0.9f * seed))) * (0.5f + 0.5f * cos(seed
                * 17f + unnamed.uWorldT * (1.7f + 0.9f * seed)));
            flecks_1 = pow(seed, 7f) * pulse * mix(pointLight, 0.18f, smoothstep(0.025f, 0.095f, fp));
            filaments_2 = smoothstep(0.18f, 0.83f, film_3[2u]) * (0.42f + 0.58f * film_3[3u]);
            emission = agitation * threads_3 * (0.014f + 0.23f * filaments_2 + 3.9f * flecks_1);
            col = col + unnamed.uBioCol * vec3<f32>(0.3f, 1f, 0.73f) * emission * unnamed.uBio;
        }
    }
    let uSwimmerAreaValue = (unnamed.uSwimmerArea[3u] > 0.001f);
    conditionInSwimmerRegion = uSwimmerAreaValue;
    if uSwimmerAreaValue {
        conditionInSwimmerRegion = (localSea[2u] > 0.001f);
    }
    if conditionInSwimmerRegion {
        light_7 = localSea[2u] * unnamed.uSwimmerArea[3u];
        // Look through the displaced skin into the top metre of water. The
        // bodies and their older shed trails respond to a slightly different depth.
        submergedNormal = normalize(mix(swellNormal, N, vec3(0.24f)));
        ray_9 = refract(-V, submergedNormal, 0.75f);
        uv_18 = (vWorld_1.xz - unnamed.uSwimmerArea.xy + ray_9.xz * 0.86f / vec2(max(0.34f, -ray_9[1u]))) * unnamed.uSwimmerArea[2u]
            + vec2(0.5f);
        edge_2 = max(abs(uv_18[0u] - 0.5f), abs(uv_18[1u] - 0.5f));
        if (edge_2 < 0.5f) {
            swim = textureSample(uSwimmerMap_image, uSwimmerMap_sampler, uv_18).xyz;
            swim[0u] = textureSample(uSwimmerMap_image, uSwimmerMap_sampler, uv_18 - ray_9.xz * 0.45f / vec2(max(0.34f, -ray_9[1u]))
                * unnamed.uSwimmerArea[2u]).x;
            through_5 = (1f - 0.72f * F) * (1f - smoothstep(0.43f, 0.5f, edge_2)) * (1f - 0.83f * foam);
            scatter_7 = 0.62f + 0.38f * ft;
            lum = vec3<f32>(0.011f, 0.21f, 0.81f) * swim[0u] * scatter_7 + vec3<f32>(0.018f, 0.52f, 0.76f) * swim[1u]
                + vec3<f32>(0.17f, 0.87f, 1.3f) * swim[2u];
            col = col + lum * through_5 * light_7;
        }
        // The wake uses the displaced-water track and the breaking bow lip,
        // independently of where schools happen to be swimming.
        turn = max(0.68f * wakeC, 1.2f * wakeFoam);
        if (turn > 0.009f) {
            churnUV = (xz + warp * 0.43f + N.xz * 0.08f) * 0.25f - unnamed.uWindTravel * 0.015625f;
            torn = textureSampleLevel(uSeaFilm_image, uSeaFilm_sampler, churnUV, max(0f, log2(fp * 256f)));
            shreds = smoothstep(0.34f, 0.76f, ft + 0.26f * (torn[3u] - 0.5f));
            beads = smoothstep(0.44f, 0.89f, torn[2u]);
            col = col + (vec3<f32>(0.003f, 0.09f, 0.42f) + vec3<f32>(0.016f, 0.49f, 0.83f) * beads) * (light_7 * turn * shreds);
        }
    }
    if (unnamed.uStrike[3u] > 0.001f) {
        lightningDeltaP = vWorld_1;
        let lightningDeltaSample = lightningDelta(lightningDeltaP);
        delta_4 = lightningDeltaSample;
        strike = delta_4 / vec3(max(length(delta_4), 1f));
        lit_8 = smoothstep(-0.2f, 0.63f, dot(swellNormal, strike));
        reflected = pow(max(dot(R_1, strike), 0f), 12f) * openSky;
        exposed = lit_8 * (0.12f + 0.62f * crestDepth);
        kick = 0.025f + 0.21f * exposed + (0.09f + 0.34f * lit_8) * foam + 0.26f * reflected * F * (1f - cover);
        lightningIrradianceDelta = delta_4;
        let lightningIrradianceSample = lightningIrradiance(lightningIrradianceDelta);
        col = col + vec3<f32>(1.54f, 1.792f, 2.324f) * lightningIrradianceSample * kick;
    }
    // distance haze into horizon
    hd = normalize(vec3<f32>(-V[0u], 0f, -V[2u]) + vec3<f32>(0f, 0.012f, 0f));
    skyColD = hd;
    skyColWithSun = false;
    skyColWithClouds = false;
    let skyColSample = skyCol(skyColD, skyColWithSun, skyColWithClouds);
    horizon_2 = skyColSample;
    hz = smoothstep(1500f, 14000f, dist);
    col = mix(col, horizon_2, vec3(hz));
    fogF = 1f - exp(-dist * unnamed.uFogDen);
    col = mix(col, mix(unnamed.uFogCol, horizon_2, vec3(unnamed.uCoastalBank[2u])), vec3(fogF));
    rainPath = 0f;
    offshoreViewD = -V;
    offshoreViewRange = dist;
    offshoreViewFairCover = 0f;
    offshoreViewCol = col;
    offshoreViewWater = rainPath;
    offshoreView(offshoreViewD, offshoreViewRange, offshoreViewFairCover, (&offshoreViewCol), (&offshoreViewWater));
    col = offshoreViewCol;
    rainPath = offshoreViewWater;
    let colValue = col;
    if (unnamed.uSeaImage > 0f) {
        localWriteDepthOrCoverage = -dist;
    } else {
        localWriteDepthOrCoverage = 1f;
    }
    o_1 = vec4<f32>(colValue.x, colValue.y, colValue.z, localWriteDepthOrCoverage);
    return;


}

@fragment
fn main(@location(1) vWorld: vec3<f32>, @location(4) vXZ: vec2<f32>, @location(6) vH: f32, @location(7) vWindPuff: f32, @location(3) vShoreSwell: vec3<f32>, @location(5) vSetSlope: vec2<f32>, @location(2) vPassageFace: vec3<f32>, @location(0) vPastCompression: vec2<f32>) -> @location(0) vec4<f32> {
    vWorld_1 = vWorld;
    vXZ_1 = vXZ;
    vH_1 = vH;
    vWindPuff_1 = vWindPuff;
    vShoreSwell_1 = vShoreSwell;
    vSetSlope_1 = vSetSlope;
    vPassageFace_1 = vPassageFace;
    vPastCompression_1 = vPastCompression;
    shadeOceanSurface();
    return o_1;


}
