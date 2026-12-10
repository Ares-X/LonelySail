// Hand-maintained island surface material and coastal lighting.
// Frozen GLSL: 5d56a38, island.frag. Keep reflected names and layouts unchanged.
diagnostic(off, derivative_uniformity);
struct Padded_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uReflectionPass: f32,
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
    uLightVP: mat4x4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uWorksReady: f32,
    uWorksTexel: f32,
    uWorksDepth: f32,
    uSurfaceReady: u32,
    uBreakerReach: f32,
    uHorizonBias: vec3<f32>,
    uReliefBlend: vec2<f32>,
    uReliefSurvey: vec4<f32>,
    uIsl: vec4<f32>,
    uIslType: f32,
    uWarm: f32,
    uWet: f32,
    uSilt: f32,
    uLimestone: f32,
    uPineCoast: f32,
    uWorldCoast: f32,
    uSandCay: f32,
    uNeedleCoast: f32,
    uKeeperCape: f32,
    uBedrock: vec3<f32>,
    uIslS: vec4<f32>,
    uCampSite: vec4<f32>,
    uCampAxes: vec4<f32>,
    uCampRoof: vec4<f32>,
    uCampRain: vec4<f32>,
    uCampFire: vec4<f32>,
    uCampGlow: vec4<f32>,
    uCampRoofY: vec2<f32>,
    uCamPos: vec3<f32>,
    uLandRange: f32,
}

var<private> clearSun: f32;
var<private> vH_1: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(1) 
var uSkyReflection_image: texture_2d<f32>;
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
@group(1) @binding(14) 
var uCoastSurface_sampler: sampler;
@group(1) @binding(13) 
var uCoastSurface_image: texture_2d_array<f32>;
@group(1) @binding(16) 
var uIslandReliefMap_sampler: sampler;
@group(1) @binding(15) 
var uIslandReliefMap_image: texture_2d<f32>;
@group(1) @binding(18) 
var uLastReliefMap_sampler: sampler;
@group(1) @binding(17) 
var uLastReliefMap_image: texture_2d<f32>;
var<private> vLP_1: vec2<f32>;
var<private> vW_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> o_1: vec4<f32>;

fn lightningIrradiance(delta: ptr<function, vec3<f32>>) -> f32 {
    return (unnamed.uStrike[3u]/(1f+(dot((*delta), (*delta))*0.00000625f)));

}

fn lightningDelta(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    return (unnamed.uStrike.xyz-(*p));

}

fn lightningSource(p_1: ptr<function, vec3<f32>>, optical: ptr<function, f32>) -> vec3<f32> {
    var spread: f32;
    var lightningDeltaP: vec3<f32>;
    var lightningIrradianceDelta: vec3<f32>;
    lightningDeltaP = *p_1;
    let lightningDeltaSample = lightningDelta(&lightningDeltaP);
    lightningIrradianceDelta = lightningDeltaSample;
    let lightningIrradianceSample = lightningIrradiance(&lightningIrradianceDelta);
    spread = lightningIrradianceSample;
    return (((vec3<f32>(0.67f, 0.79f, 1f)*spread)*2.65f)*exp((-(max(0f, (*optical)))*3f)));

}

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
    var x: f32;
    var left: i32;
    var right: i32;
    var leftStrip: i32;
    var rightStrip: i32;
    var a: f32;
    var b: f32;
    var blendShowerLayersUv: vec2<f32>;
    var blendShowerLayersAmount: f32;
    var leftUV: vec2<f32>;
    var rightUV: vec2<f32>;
    var blendShowerLayersUv2: vec2<f32>;
    var blendShowerLayersAmount2: f32;
    var blendShowerLayersUv3: vec2<f32>;
    var blendShowerLayersAmount3: f32;
    let atlasWidth = i32(textureDimensions(atlas_image_1, 0).x);
    let atlasWidthF = f32(atlasWidth);
    let stripWidth = atlasWidth / 16i;
    x = (*uv_1)[0u] * atlasWidthF - 0.5f;
    left = i32(floor(x));
    right = left + 1i;
    let leftValue = left + atlasWidth;
    // Wrap azimuth, including between the final and first strip. Interpolate
    // each neighbour at its own time before filtering across a strip boundary.
    leftStrip = (leftValue - i32(floor(f32(leftValue) / atlasWidthF)) * atlasWidth) / stripWidth;
    let rightValue = right + atlasWidth;
    rightStrip = (rightValue - i32(floor(f32(rightValue) / atlasWidthF)) * atlasWidth) / stripWidth;
    a = unnamed.uShowerBlend[leftStrip].value.x;
    b = unnamed.uShowerBlend[rightStrip].value.x;
    if (a == b) {
        blendShowerLayersUv = *uv_1;
        blendShowerLayersAmount = a;
        let blendShowerLayersSample = blendShowerLayers(atlas_image_1, atlas_sampler_1, &blendShowerLayersUv, &blendShowerLayersAmount);
        return blendShowerLayersSample;
    }
    leftUV = vec2<f32>((f32(left) + 0.5f) / atlasWidthF, (*uv_1)[1u]);
    rightUV = vec2<f32>((f32(right) + 0.5f) / atlasWidthF, (*uv_1)[1u]);
    blendShowerLayersUv2 = leftUV;
    blendShowerLayersAmount2 = a;
    let blendShowerLayersSample2 = blendShowerLayers(atlas_image_1, atlas_sampler_1, &blendShowerLayersUv2, &blendShowerLayersAmount2);
    blendShowerLayersUv3 = rightUV;
    blendShowerLayersAmount3 = b;
    let blendShowerLayersSample3 = blendShowerLayers(atlas_image_1, atlas_sampler_1, &blendShowerLayersUv3, &blendShowerLayersAmount3);
    return mix(blendShowerLayersSample2, blendShowerLayersSample3, vec4(fract(x)));

}

fn showerUV(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var atlasAzimuth: f32;
    var h: f32;
    if (dot((*d).xz, (*d).xz) > 0.0000001f) {
        atlasAzimuth = atan2((*d)[0u], (*d)[2u]);
    } else {
        atlasAzimuth = 0f;
    }
    az = atlasAzimuth;
    h = (asin(clamp((*d)[1u], -1f, 1f)) - -0.23f) / 1.8007963f;
    return vec2<f32>(az / 6.2831855f + 0.5f, sqrt(max(0f, h)));

}

// The atlas stores the first, mean and last scattering distances along the
// ray. Clip the atmospheric contribution at the surface that is actually hit.
fn offshoreView(d_1: ptr<function, vec3<f32>>, range: ptr<function, f32>, fairCover: ptr<function, f32>, col: ptr<function, vec3<f32>>, water: ptr<function, f32>) {
    var visible: f32;
    var uv_2: vec2<f32>;
    var showerUVD: vec3<f32>;
    var cloud: vec4<f32>;
    var sampleShowerAtlasUv: vec2<f32>;
    var path: vec4<f32>;
    var sampleShowerAtlasUv2: vec2<f32>;
    var distances: vec3<f32>;
    var first: f32;
    var centre: f32;
    var last: f32;
    var fraction: f32;
    var localColumnPathFraction: f32;
    var fairRange: f32;
    var lightningSourceP: vec3<f32>;
    var lightningSourceOptical: f32;
    var conditionBeforeVisibleShower: bool;
    var conditionRainColumnOutOfView: bool;
    visible = (1f - unnamed.uWeatherMix[2u]) * (1f - 0.66f * unnamed.uNight) * (1f - unnamed.uSquall[0u]);
    let uShowerReadyValue = unnamed.uShowerReady;
    let visibleValue = visible;
    let sample_rainColumnInvisible = ((uShowerReadyValue < 0.5f) || (visibleValue < 0.002f));
    conditionBeforeVisibleShower = sample_rainColumnInvisible;
    if !(sample_rainColumnInvisible) {
        conditionBeforeVisibleShower = ((*range) < unnamed.uNearestShower);
    }
    let phaseTestBeforeVisibleShower = conditionBeforeVisibleShower;
    conditionRainColumnOutOfView = phaseTestBeforeVisibleShower;
    if !(phaseTestBeforeVisibleShower) {
        conditionRainColumnOutOfView = ((*d_1)[1u] < -0.22797753f);
    }
    if conditionRainColumnOutOfView {
        return;
    }
    showerUVD = *d_1;
    let showerUVSample = showerUV(&showerUVD);
    uv_2 = showerUVSample;
    sampleShowerAtlasUv = uv_2;
    let sampleShowerAtlasSample = sampleShowerAtlas(uShowerLight_image, uShowerLight_sampler, &sampleShowerAtlasUv);
    cloud = sampleShowerAtlasSample;
    if (cloud[3u] < 0.001f) {
        return;
    }
    sampleShowerAtlasUv2 = uv_2;
    let sampleShowerAtlasSample2 = sampleShowerAtlas(uShowerDepth_image, uShowerDepth_sampler, &sampleShowerAtlasUv2);
    path = sampleShowerAtlasSample2;
    // The distance channels are premultiplied too, keeping sky gaps from
    // pulling the depth towards the eye at the sides of a fall.
    distances = path.yzw * (16000f / cloud[3u]);
    first = distances[0u];
    centre = max(first + 1f, distances[1u]);
    last = max(centre + 1f, distances[2u]);
    if ((*range) < centre) {
        localColumnPathFraction = 0.5f * smoothstep(first, centre, *range);
    } else {
        localColumnPathFraction = 0.5f + 0.5f * smoothstep(centre, last, *range);
    }
    fraction = localColumnPathFraction;
    fairRange = unnamed.uCloudBase / max(0.015f, (*d_1)[1u]);
    visible = visible * (fraction * (1f - *fairCover * smoothstep(0.84f * fairRange, 1.24f * fairRange, centre)));
    if (unnamed.uStrike[3u] > 0.001f) {
        let cloud3uValue = cloud[3u];
        let uSkyEyeValue = unnamed.uSkyEye;
        let d1Value = *d_1;
        let centreValue = centre;
        let rangeValue = *range;
        let cloud3uValue2 = cloud[3u];
        lightningSourceP = uSkyEyeValue + d1Value * min(centreValue, rangeValue);
        lightningSourceOptical = 0.32f * cloud3uValue2;
        let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
        let cloudComponents = cloud.xyz + lightningSourceSample * cloud3uValue;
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
    return fract(( (*p3_)[0u] + (*p3_)[1u]) * (*p3_)[2u]);

}

fn bankNoise(p_2: ptr<function, vec3<f32>>) -> f32 {
    var i: vec3<f32>;
    var f: vec3<f32>;
    var lo: vec4<f32>;
    var hash13P3: vec3<f32>;
    var hash13P32: vec3<f32>;
    var hash13P33: vec3<f32>;
    var hash13P34: vec3<f32>;
    var hi: vec4<f32>;
    var hash13P35: vec3<f32>;
    var hash13P36: vec3<f32>;
    var hash13P37: vec3<f32>;
    var hash13P38: vec3<f32>;
    var v: vec4<f32>;
    i = floor(*p_2);
    f = fract(*p_2);
    f = f * f * (vec3(3f) - f * 2f);
    hash13P3 = i;
    let hash13Sample = hash13(&hash13P3);
    hash13P32 = i + vec3<f32>(1f, 0f, 0f);
    let hash13Sample2 = hash13(&hash13P32);
    hash13P33 = i + vec3<f32>(0f, 1f, 0f);
    let hash13Sample3 = hash13(&hash13P33);
    hash13P34 = i + vec3<f32>(1f, 1f, 0f);
    let hash13Sample4 = hash13(&hash13P34);
    lo = vec4<f32>(hash13Sample, hash13Sample2, hash13Sample3, hash13Sample4);
    hash13P35 = i + vec3<f32>(0f, 0f, 1f);
    let hash13Sample5 = hash13(&hash13P35);
    hash13P36 = i + vec3<f32>(1f, 0f, 1f);
    let hash13Sample6 = hash13(&hash13P36);
    hash13P37 = i + vec3<f32>(0f, 1f, 1f);
    let hash13Sample7 = hash13(&hash13P37);
    hash13P38 = i + vec3(1f);
    let hash13Sample8 = hash13(&hash13P38);
    hi = vec4<f32>(hash13Sample5, hash13Sample6, hash13Sample7, hash13Sample8);
    v = mix(lo, hi, vec4(f[2u]));
    return mix(mix(v[0u], v[1u], f[0u]), mix(v[2u], v[3u], f[0u]), f[1u]);

}

fn bankHorizon(d_2: ptr<function, vec3<f32>>) -> vec3<f32> {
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
    var across: f32;
    var fracture: f32;
    var flank: f32;
    var scud: f32;
    var iron: vec3<f32>;
    var silver: vec3<f32>;
    rel = (*d_2).xz * 1250f - unnamed.uCoastalBank.xy;
    h_1 = (*d_2)[1u] * 1250f;
    q = vec3<f32>(rel[0u] * 0.004f, h_1 * 0.019f - rel[0u] * 0.00085f, rel[1u] * 0.005f) - vec3<f32>(unnamed.uCloudOff[0u] * 0.36f, 0f,
        unnamed.uCloudOff[1u] * 0.36f);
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
    across = dot(rel, vec2<f32>(0.727f, -0.687f));
    fracture = exp(-((h_1 - 51f - 0.17f * across - 38f * (tear - 0.5f)) / 91f) * ((h_1 - 51f - 0.17f * across - 38f * (tear - 0.5f))
        / 91f));
    flank = exp(-((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f) * ((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f));
    scud = smoothstep(0.27f, 0.79f, 0.69f * lee + 0.31f * tear);
    iron = unnamed.uFogCol * vec3<f32>(0.21f, 0.24f, 0.24f);
    silver = unnamed.uFogCol * vec3<f32>(0.75f, 0.75f, 0.67f);
    return (mix(iron, silver, vec3(((0.19f+(0.24f*lit))+(((0.52f*fracture)*flank)*scud))))+((unnamed.uFogCol*0.34f)*unnamed.uFlash));

}

fn bankCloudShape(p_3: ptr<function, vec3<f32>>) -> f32 {
    var billow: f32;
    var weight: f32;
    var i_1: i32;
    var bankNoiseP: vec3<f32>;
    billow = 0f;
    weight = 0.53f;
    i_1 = 0i;
    loop {
        if (i_1 < 5i) {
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
            i_1 = i_1 + 1i;
        }
    }
    return billow;

}

fn showerBow(sd: ptr<function, f32>, y: ptr<function, f32>, rainWater: ptr<function, f32>) -> vec3<f32> {
    var angle: f32;
    var spectral: vec3<f32>;
    var bow: vec3<f32>;
    var droplets: f32;
    let uRainbowValue = unnamed.uRainbow;
    let rainWaterValue = *rainWater;
    let sampleElevation = *y;
    if (( (uRainbowValue > 0.001f) && (rainWaterValue > 0.001f)) && (sampleElevation > 0f)) {
        angle = degrees(acos(clamp(-(*sd), -1f, 1f)));
        spectral = (vec3(angle) - vec3<f32>(42.19f, 41.37f, 40.55f)) / vec3<f32>(0.62f, 0.54f, 0.62f);
        bow = exp(spectral * -0.5f * spectral) * vec3<f32>(1f, 0.79f, 0.86f);
        droplets = smoothstep(0.1f, 0.58f, *rainWater) * smoothstep(0.001f, 0.059f, *y);
        return (((bow*unnamed.uRainbow)*droplets)*(0.059f+(0.069f*(*rainWater))));
    }
    return vec3<f32>(0f, 0f, 0f);

}

// Long upwind fetch and narrow crosswind spacing organise cumulus into streets.
// Integer axes keep both samples periodic across the floating-origin wrap.
fn cloudStreet(cell: ptr<function, vec3<f32>>, axis: ptr<function, vec2<f32>>) -> f32 {
    var q_1: vec2<f32>;
    q_1 = vec2<f32>(dot((*cell).xy, *axis), dot((*cell).xy, vec2<f32>(-(*axis)[1u], (*axis)[0u])));
    let q1Value = q_1 * vec2<f32>(1f, 5f);
    return textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(q1Value.x, q1Value.y, (*cell)[2u]) + vec3<f32>(0.31f, 0.23f,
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
    return mix(cloudStreetSample, cloudStreetSample2, unnamed.uCloudWeather[2u]);

}

// Front-to-back transport through a turbulent rain deck. G/B/A of the
// periodic volume hold smooth weather noise, cellular billows and a curl seed.
fn rainCloudMass(p_4: ptr<function, vec3<f32>>) -> f32 {
    var bulk: vec4<f32>;
    var warp: vec3<f32>;
    var lobes: vec4<f32>;
    var fray: vec4<f32>;
    var droplets_1: vec4<f32>;
    bulk = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p_4);
    warp = (bulk.wzy - vec3(0.5f)) * 0.3f;
    lobes = textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p_4).yzx * 3f + warp + vec3(0.27f));
    fray = textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p_4).zxy * 9f - warp.zxy * 1.5f + lobes.wzy * 0.16f);
    droplets_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p_4 * 25f + fray.wzw * 0.12f);
    return ((((((bulk[1u]*0.43f)+(bulk[2u]*0.14f))+(lobes[2u]*0.23f))+(fray[2u]*0.14f))+(droplets_1[1u]*0.035f))+(droplets_1[2u]*0.025f));

}

fn rainDeck(d_3: ptr<function, vec3<f32>>, stopAt: ptr<function, f32>) -> vec4<f32> {
    var y_1: f32;
    var front: f32;
    var light: vec3<f32>;
    var facing: f32;
    var key: vec3<f32>;
    var keyTint: vec3<f32>;
    var silver_1: vec3<f32>;
    var core: vec3<f32>;
    var charge: f32;
    var column: f32;
    var root: vec3<f32>;
    var eddy: vec4<f32>;
    var tower: f32;
    var belly: f32;
    var scattering: vec3<f32>;
    var trans: f32;
    var i_2: i32;
    var h_2: f32;
    var travel: f32;
    var p_5: vec3<f32>;
    var mass: f32;
    var rainCloudMassP: vec3<f32>;
    var rim: f32;
    var threshold: f32;
    var optical_1: f32;
    var opacity: f32;
    var blocker: f32;
    var rainCloudMassP2: vec3<f32>;
    var shade: f32;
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
    var backing: vec3<f32>;
    var col_1: vec3<f32>;
    var scudPos: vec2<f32>;
    var low: vec3<f32>;
    var lump: vec4<f32>;
    var curls: vec4<f32>;
    var tufts: vec4<f32>;
    var scudMass: f32;
    var lane: vec3<f32>;
    var windStreetCell: vec3<f32>;
    var scud_1: f32;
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
    var horizontal: vec2<f32>;
    var j: i32;
    var layer: f32;
    var range_1: f32;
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
    y_1 = max((*d_3)[1u], 0f);
    // A storm also surrounds the viewer horizontally. A curved front gives
    // side-on anvils and scud their vertical span even right at the horizon.
    front = mix(1750f, 920f, smoothstep(-0.04f, 0.68f, y_1)) * (0.84f + 0.16f * unnamed.uCloudBase / 450f);
    let uSunDirValue = mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, vec2(unnamed.uNight));
    light = normalize(vec3<f32>(uSunDirValue.x, uSunDirValue.y, 0.66f));
    facing = clamp(dot((*d_3).xz, light.xy) * 0.5f + 0.5f, 0f, 1f);
    key = unnamed.uSunCol + unnamed.uMoonCol;
    keyTint = key / vec3(max(0.001f, dot(key, vec3<f32>(0.2126f, 0.7152f, 0.0722f))));
    silver_1 = mix(vec3<f32>(0.75f, 0.82f, 0.88f), clamp(keyTint, vec3<f32>(0.28f, 0.28f, 0.28f), vec3<f32>(1.64f, 1.64f, 1.64f)),
        vec3(0.38f + 0.34f * facing)) * unnamed.uSquall[1u];
    core = (vec3<f32>(0.009f, 0.015f, 0.021f) + unnamed.uHorizon * 0.037f) * unnamed.uSquall[1u];
    charge = unnamed.uCloudWeather[1u];
    // Rising columns feed a heavy, scalloped base. The clearer flanks still
    // admit skylight between towers, even when the rain is continuous below.
    column = 0f;
    if (charge > 0.001f) {
        let d3Value = ((*d_3).xz * front + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.49f;
        root = vec3<f32>(d3Value.x, d3Value.y, (*d_3)[1u] * 0.66f + 0.38f);
        eddy = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 0.625f);
        tower = textureSample(uCloudNoise_image, uCloudNoise_sampler, root * 1.75f + eddy.wzy * 0.24f).z;
        column = smoothstep(0.28f, 0.71f, 0.66f * tower + 0.34f * eddy[1u]);
    }
    belly = charge * column;
    core = core * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.53f, 0.57f, 0.67f), vec3(belly));
    scattering = vec3<f32>(0f, 0f, 0f);
    trans = 1f;
    i_2 = 0i;
    loop {
        if (i_2 < 8i) {
            h_2 = (f32(i_2) + 0.42f) / 8f;
            travel = front + h_2 * 560f;
            if (travel > (*stopAt)) {
                break;
            }
            let d3Value2 = ((*d_3).xz * travel + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * (0.43f + 0.12f * h_2);
            p_5 = vec3<f32>(d3Value2.x, d3Value2.y, (*d_3)[1u] * travel / 1430f + 0.1f * h_2 + 0.37f);
            let pComponents = p_5.xy - unnamed.uCloudWind * (h_2 - 0.42f) * unnamed.uCloudWeather[0u] * 0.22f;
            p_5[0u] = pComponents.x;
            p_5[1u] = pComponents.y;
            p_5[2u] = p_5[2u] + belly * (0.13f + 0.07f * h_2);
            p_5 = p_5 + (textureSample(uCloudNoise_image, uCloudNoise_sampler, p_5 * 0.5f + vec3(0.18f)).wzy - vec3(0.5f)) * 0.32f;
            rainCloudMassP = p_5;
            let rainCloudMassSample = rainCloudMass(&rainCloudMassP);
            mass = rainCloudMassSample;
            rim = abs(h_2 - 0.52f) * 1.88f;
            threshold = 0.444f + 0.075f * rim * rim + charge * (0.043f - 0.12f * column);
            optical_1 = max(mass - threshold, 0f);
            opacity = 1f - exp(-optical_1 * 16f / (0.8f + y_1 * 0.35f));
            rainCloudMassP2 = p_5 + light * 0.076f;
            let rainCloudMassSample2 = rainCloudMass(&rainCloudMassP2);
            // Probe towards the light to distinguish lit lobes from dark cavities.
            blocker = rainCloudMassSample2;
            shade = textureSample(uCloudNoise_image, uCloudNoise_sampler, (p_5 + light * 0.16f) * 1.625f + vec3(0.31f)).z;
            lit_1 = exp(-max(blocker - 0.39f, 0f) * 13f - optical_1 * 9f);
            rimLight = smoothstep(-0.029f, 0.085f, mass - blocker);
            // A high shelf occludes the hemispherical light over its denser folds.
            // Exposed eddies on the lower face retain a softer blue ambient contour.
            cavity = smoothstep(0.35f, 0.68f, shade + optical_1 * 0.58f);
            lining = (1f - smoothstep(0.026f, 0.138f, optical_1)) * rimLight;
            diffuse = core * (0.86f + 0.73f * h_2) + silver_1 * (0.03f + 0.041f * rimLight) * (1f - 0.64f * cavity);
            radiance = diffuse + silver_1 * lit_1 * ((0.035f + 0.21f * rimLight + 0.08f * facing) * (1f - 0.62f * cavity) + 0.22f
                * lining);
            radiance = radiance * (1f - 0.44f * belly * (1f - 0.47f * rimLight));
            let uStrike3uValue = unnamed.uStrike[3u];
            let stopAtValue = *stopAt;
            if ((uStrike3uValue > 0.001f) && (stopAtValue > 30000f)) {
                lightningSourceP = unnamed.uSkyEye + *d_3 * travel;
                lightningSourceOptical = optical_1;
                let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
                radiance = radiance + lightningSourceSample;
            }
            scattering = scattering + radiance * (trans * opacity);
            trans = trans * (1f - opacity);
            if (trans < 0.008f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_2 = i_2 + 1i;
        }
    }
    let d3Value3 = ((*d_3).xz * (front + 830f) + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.57f;
    // A higher diffuse veil remains behind breaks in the low deck. Distant
    // texture in the opening keeps transmitted light from clipping to a flat patch.
    upper = vec3<f32>(d3Value3.x, d3Value3.y, (*d_3)[1u] + 0.84f);
    rainCloudMassP3 = upper;
    let rainCloudMassSample3 = rainCloudMass(&rainCloudMassP3);
    veil = rainCloudMassSample3;
    upperGap = 1f - smoothstep(0.389f, 0.552f, veil);
    opening = trans * (0.18f + 0.82f * upperGap);
    farTuft = textureSample(uCloudNoise_image, uCloudNoise_sampler, upper.zxy * 9.5f + vec3(0.29f)).z;
    backing = silver_1 * (0.19f + 0.44f * facing) * (0.44f + 0.84f * upperGap + farTuft * 0.26f) + unnamed.uHorizon * 0.19f;
    col_1 = scattering + backing * trans;
    col_1 = col_1 + silver_1 * charge * pow(1f - column, 3f) * (0.052f + 0.13f * facing) * (0.3f + 0.7f * trans);
    // Fragments below the high shelf occlude its bright breaks at a different
    // height and speed. Their lit flank follows the sun or moon.
    scudPos = ((*d_3).xz * (795f / (0.49f + y_1)) + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * 0.64f;
    let scudPosValue = scudPos;
    low = vec3<f32>(scudPosValue.x, scudPosValue.y, 0.62f + (*d_3)[1u] * 0.8f);
    lump = textureSample(uCloudNoise_image, uCloudNoise_sampler, low * 1.375f + vec3(0.17f));
    curls = textureSample(uCloudNoise_image, uCloudNoise_sampler, low.yzx * 4.8125f + lump.wzy * 0.23f);
    tufts = textureSample(uCloudNoise_image, uCloudNoise_sampler, low.zxy * 14.1875f + curls.zwy * 0.19f);
    scudMass = 0.38f * lump[1u] + 0.2f * lump[2u] + 0.28f * curls[2u] + 0.14f * tufts[1u];
    if (unnamed.uCloudWeather[0u] > 0.002f) {
        let scudPosValue2 = scudPos / vec2(16f);
        lane = vec3<f32>(scudPosValue2.x, scudPosValue2.y, low[2u] * 0.047f);
        let uCloudWeather0uValue = unnamed.uCloudWeather[0u];
        windStreetCell = lane;
        let windStreetSample = windStreet(&windStreetCell);
        scudMass = scudMass + uCloudWeather0uValue * (windStreetSample - 0.48f) * 0.76f;
    }
    scud_1 = smoothstep(0.488f, 0.641f, scudMass) * smoothstep(-0.012f, 0.095f, y_1);
    lightward = textureSample(uCloudNoise_image, uCloudNoise_sampler, (low + light * 0.054f).yzx * 4.8125f + lump.wzy * 0.23f).z;
    relief = clamp(0.41f + 1.47f * (curls[2u] - lightward) + 0.49f * (tufts[1u] - 0.5f), 0f, 1f);
    lower = core * 1.14f + silver_1 * (0.018f + 0.1f * relief * relief) * (1f - 0.56f * smoothstep(0.52f, 0.71f, scudMass));
    lip = 1f - smoothstep(0.008f, 0.07f, abs(scudMass - 0.539f));
    lower = lower + silver_1 * (0.14f * unnamed.uCloudWeather[0u] * lip * relief);
    // Persistent rain saturates the lower air and fills the gaps under the
    // cloud base. Thunderheads keep their separate shafts and deeper cavities.
    sheet = smoothstep(0.45f, 0.94f, unnamed.uCloudWeather[3u]) * (1f - charge);
    surface = 0.68f * lump[1u] + 0.23f * curls[1u] + 0.09f * tufts[1u];
    sheetLight = core * 1.6f + silver_1 * (0.046f + 0.13f * smoothstep(0.31f, 0.7f, surface) * (0.4f + 0.6f * facing));
    sheetOpacity = sheet * (0.48f + 0.43f * smoothstep(0.26f, 0.73f, surface));
    col_1 = mix(col_1, sheetLight, vec3(sheetOpacity));
    opening = opening * (1f - sheetOpacity);
    lowOpacity = scud_1 * (0.75f + 0.17f * unnamed.uCloudWeather[0u]);
    scudDistance = 795f / (0.49f + y_1);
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
    if (unnamed.uStrike[3u] > 0.001f) {
        let uSkyEyeValue = unnamed.uSkyEye;
        let d3Value4 = *d_3;
        let scudDistanceValue = scudDistance;
        let scudMassValue = scudMass;
        lightningSourceP2 = uSkyEyeValue + d3Value4 * scudDistanceValue;
        lightningSourceOptical2 = 0.28f * scudMassValue;
        let lightningSourceSample2 = lightningSource(&lightningSourceP2, &lightningSourceOptical2);
        lower = lower + lightningSourceSample2;
    }
    col_1 = mix(col_1, lower, vec3(lowOpacity));
    opening = opening * (1f - lowOpacity);
    haze = 1f - smoothstep(-0.035f, 0.18f, y_1);
    col_1 = mix(col_1, unnamed.uFogCol * 0.82f, vec3(haze * 0.62f));
    if (y_1 < 0.23f) {
        horizontal = normalize((*d_3).xz + vec2(0.00001f));
        j = 0i;
        loop {
            if (j < 2i) {
                layer = f32(j);
                range_1 = mix(4370f, 2170f, layer);
                fallY = y_1 * range_1;
                place = (horizontal * range_1 + unnamed.uCloudOrigin - unnamed.uCloudWind * (fallY - 230f) * 0.64f) / vec2(2048f);
                let placeValue = place - unnamed.uCloudOff * (0.4f + 0.17f * layer);
                rain = vec3<f32>(placeValue.x, placeValue.y, 0.23f + 0.14f * layer + fallY / 9700f);
                bulky = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain);
                threads = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain * 5f + bulky.ywz * 0.21f).y;
                band = smoothstep(0.31f, 0.73f, 0.73f * bulky[1u] + 0.27f * threads);
                base = mix(180f, 620f, bulky[3u]);
                veilOpacity = (1f - smoothstep(base * 0.5f, base + 130f, fallY)) * band * (0.28f + 0.16f * layer);
                // Rain nearer the eye extinguishes the high veil. Across the farther
                // sheet a break in the shelf backlights the fine streaks.
                exposed = upperGap * (0.18f + 0.82f * opening) * (0.23f + 0.77f * facing * facing);
                waterLight = unnamed.uFogCol * (0.44f + 0.28f * threads + 0.19f * (1f - layer)) + silver_1 * exposed * (0.08f + 0.52f
                    * threads) * (1f - 0.51f * layer);
                col_1 = mix(col_1, waterLight, vec3(veilOpacity));
                continue;
            } else {
                break;
            }
            continuing {
                j = j + 1i;
            }
        }
    }
    let col1Value = col_1;
    return vec4<f32>(col1Value.x, col1Value.y, col1Value.z, opening);

}

fn hash12(p_6: ptr<function, vec2<f32>>) -> f32 {
    var p3_1: vec3<f32>;
    p3_1 = fract((*p_6).xyx * 0.1031f);
    p3_1 = p3_1 + vec3(dot(p3_1, p3_1.yzx + vec3(33.33f)));
    return fract((p3_1[0u] + p3_1[1u]) * p3_1[2u]);

}

fn vnoise(p_7: ptr<function, vec2<f32>>) -> f32 {
    var i_3: vec2<f32>;
    var f_1: vec2<f32>;
    var u: vec2<f32>;
    var hash12P: vec2<f32>;
    var hash12P2: vec2<f32>;
    var hash12P3: vec2<f32>;
    var hash12P4: vec2<f32>;
    i_3 = floor(*p_7);
    f_1 = fract(*p_7);
    u = f_1 * f_1 * (vec2(3f) - f_1 * 2f);
    hash12P = i_3;
    let hash12Sample = hash12(&hash12P);
    hash12P2 = i_3 + vec2<f32>(1f, 0f);
    let hash12Sample2 = hash12(&hash12P2);
    let u0uValue = u[0u];
    hash12P3 = i_3 + vec2<f32>(0f, 1f);
    let hash12Sample3 = hash12(&hash12P3);
    hash12P4 = i_3 + vec2(1f);
    let hash12Sample4 = hash12(&hash12P4);
    return mix(mix(hash12Sample, hash12Sample2, u0uValue), mix(hash12Sample3, hash12Sample4, u[0u]), u[1u]);

}

fn fbm3(p_8: ptr<function, vec2<f32>>) -> f32 {
    var a_1: f32;
    var s: f32;
    var i_4: i32;
    var vnoiseP: vec2<f32>;
    a_1 = 0.5f;
    s = 0f;
    i_4 = 0i;
    loop {
        if (i_4 < 3i) {
            let a1Value = a_1;
            vnoiseP = *p_8;
            let vnoiseSample = vnoise(&vnoiseP);
            s = s + a1Value * vnoiseSample;
            (*p_8) = mat2x2<f32>(vec2<f32>(1.6f, 1.2f), vec2<f32>(-1.2f, 1.6f)) * *p_8 + vec2<f32>(3.1f, 1.7f);
            a_1 = a_1 * 0.5f;
            continue;
        } else {
            break;
        }
        continuing {
            i_4 = i_4 + 1i;
        }
    }
    return s;

}

// Inspired by Takram's three-clouds (clouds.frag): scattered light loses
// directionality and reaches farther into a cloud than the direct solar beam.
// The square root reuses the measured transmission at half the optical depth.
fn cloudBounce(through: ptr<function, f32>) -> f32 {
    return (sqrt((*through))*(1f-(*through)));

}

// periodic value noise (period P lattice cells) — used for ocean textures so origin rebasing is seamless
fn pnoise(p_9: ptr<function, vec2<f32>>, P: ptr<function, vec2<f32>>) -> f32 {
    var i_5: vec2<f32>;
    var f_2: vec2<f32>;
    var u_1: vec2<f32>;
    var a_2: vec2<f32>;
    var b_1: vec2<f32>;
    var hash12P: vec2<f32>;
    var hash12P2: vec2<f32>;
    var hash12P3: vec2<f32>;
    var hash12P4: vec2<f32>;
    i_5 = floor(*p_9);
    f_2 = fract(*p_9);
    u_1 = f_2 * f_2 * (vec2(3f) - f_2 * 2f);
    let i5Value = i_5;
    let pValue = *P;
    a_2 = i5Value - floor(i5Value / pValue) * pValue;
    let i5Value2 = i_5 + vec2(1f);
    let pValue2 = *P;
    b_1 = i5Value2 - floor(i5Value2 / pValue2) * pValue2;
    hash12P = a_2;
    let hash12Sample = hash12(&hash12P);
    hash12P2 = vec2<f32>(b_1[0u], a_2[1u]);
    let hash12Sample2 = hash12(&hash12P2);
    let u10uValue = u_1[0u];
    hash12P3 = vec2<f32>(a_2[0u], b_1[1u]);
    let hash12Sample3 = hash12(&hash12P3);
    hash12P4 = b_1;
    let hash12Sample4 = hash12(&hash12P4);
    return mix(mix(hash12Sample, hash12Sample2, u10uValue), mix(hash12Sample3, hash12Sample4, u_1[0u]), u_1[1u]);

}

fn cloudForward(view: ptr<function, vec3<f32>>, source: ptr<function, vec3<f32>>) -> f32 {
    var alignment: f32;
    var lobe: f32;
    alignment = max(0f, dot(*view, *source));
    lobe = alignment * alignment;
    return (lobe*lobe);

}

// Shallow rolls in a continuous stratus sheet receive diffuse skylight
// through the top. Their relief is gentler than the towers in a rain front.
fn stratusDeck(d_4: ptr<function, vec3<f32>>) -> vec4<f32> {
    var y_2: f32;
    var toLight: vec3<f32>;
    var key_1: vec3<f32>;
    var forward: f32;
    var cloudForwardView: vec3<f32>;
    var cloudForwardSource: vec3<f32>;
    var shade_1: vec3<f32>;
    var silver_2: vec3<f32>;
    var transmission: f32;
    var scatter: vec3<f32>;
    var i_6: i32;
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
    var t: vec2<f32>;
    var tuft: f32;
    var pnoiseP5: vec2<f32>;
    var pnoiseP6: vec2<f32>;
    var fray_1: f32;
    var pnoiseP7: vec2<f32>;
    var pnoiseP8: vec2<f32>;
    var mass_1: f32;
    var density: f32;
    var opacity_1: f32;
    var sun: vec2<f32>;
    var slope: f32;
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
    var gap: f32;
    var upperPass: f32;
    var backing_1: vec3<f32>;
    var opacity_2: f32;
    var deck: vec3<f32>;
    var lift: f32;
    y_2 = max((*d_4)[1u], 0f);
    let uSunDirValue = mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, vec2(unnamed.uNight));
    toLight = normalize(vec3<f32>(uSunDirValue.x, uSunDirValue.y, 0.7f));
    key_1 = unnamed.uSunCol + unnamed.uMoonCol;
    let uSunDirValue2 = unnamed.uSunDir;
    let uMoonDirValue = unnamed.uMoonDir;
    let uNightValue = unnamed.uNight;
    cloudForwardView = *d_4;
    cloudForwardSource = mix(uSunDirValue2, uMoonDirValue, vec3(uNightValue));
    let cloudForwardSample = cloudForward(&cloudForwardView, &cloudForwardSource);
    forward = cloudForwardSample;
    shade_1 = unnamed.uAmbTop * 0.16f + unnamed.uHorizon * 0.03f;
    silver_2 = unnamed.uAmbTop * 0.66f + unnamed.uHorizon * 0.44f + key_1 * (0.09f + 0.92f * forward);
    transmission = 1f;
    scatter = vec3<f32>(0f, 0f, 0f);
    i_6 = 0i;
    loop {
        if (i_6 < 4i) {
            h_3 = (f32(i_6) + 0.4f) * 0.25f;
            range_2 = (710f + h_3 * 320f) / (0.265f + y_2 * 1.08f);
            q_2 = mat2x2<f32>(vec2<f32>(0.5f, 0.5f), vec2<f32>(-0.5f, 0.5f)) * (( (*d_4).xz * range_2 + unnamed.uCloudOrigin)
                / vec2(128f) - unnamed.uCloudOff * (3.8f + 0.23f * h_3));
            ang = h_3 * 0.72f;
            ca = cos(ang);
            sa = sin(ang);
            let q2Value = q_2 / vec2(32f);
            shear = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(q2Value.x, q2Value.y, 0.27f + 0.045f * h_3)).yw
                - vec2(0.5f);
            shear = mat2x2<f32>(vec2<f32>(ca, -sa), vec2<f32>(sa, ca)) * shear;
            q_2 = q_2 + vec2<f32>(2.6f * shear[0u] + 1.1f * shear[1u], 3.1f * shear[1u] - 1.2f * shear[0u]);
            pnoiseP = q_2 * 0.75f + vec2<f32>(0.37f, 0.8f);
            pnoiseP2 = vec2<f32>(24f, 24f);
            let pnoiseSample = pnoise(&pnoiseP, &pnoiseP2);
            bulk_1 = pnoiseSample;
            r = q_2 * vec2<f32>(1.25f, 1.84375f) + vec2<f32>(0.92f, 1.18f) * bulk_1 + vec2<f32>(11.6f, 0.42f * h_3);
            pnoiseP3 = r;
            pnoiseP4 = vec2<f32>(40f, 59f);
            let pnoiseSample2 = pnoise(&pnoiseP3, &pnoiseP4);
            rolls = pnoiseSample2;
            t = q_2 * vec2<f32>(2.8125f, 3.59375f) + vec2<f32>(1.5f * rolls, 0.9f * bulk_1) + vec2<f32>(8.2f, 17.4f);
            pnoiseP5 = t;
            pnoiseP6 = vec2<f32>(90f, 115f);
            let pnoiseSample3 = pnoise(&pnoiseP5, &pnoiseP6);
            tuft = pnoiseSample3;
            pnoiseP7 = q_2 * 7.5f + vec2<f32>(2f * tuft, 1.3f * rolls);
            pnoiseP8 = vec2<f32>(240f, 240f);
            let pnoiseSample4 = pnoise(&pnoiseP7, &pnoiseP8);
            fray_1 = pnoiseSample4;
            mass_1 = 0.44f * bulk_1 + 0.33f * rolls + 0.17f * tuft + 0.06f * fray_1;
            density = max(0f, mass_1 - (0.392f + 0.045f * abs(h_3 - 0.47f)));
            opacity_1 = 1f - exp(-density * (10f + 2.8f * h_3));
            sun = mat2x2<f32>(vec2<f32>(0.5f, 0.5f), vec2<f32>(-0.5f, 0.5f)) * toLight.xy;
            let rollsValue = rolls;
            pnoiseP9 = r + sun * 0.75f + vec2<f32>(0.13f, -0.03f);
            pnoiseP10 = vec2<f32>(40f, 59f);
            let pnoiseSample5 = pnoise(&pnoiseP9, &pnoiseP10);
            slope = rollsValue - pnoiseSample5;
            let tuftValue = tuft;
            pnoiseP11 = t + sun * 0.93f + vec2<f32>(0.1f, -0.08f);
            pnoiseP12 = vec2<f32>(90f, 115f);
            let pnoiseSample6 = pnoise(&pnoiseP11, &pnoiseP12);
            smaller = tuftValue - pnoiseSample6;
            side = clamp(0.52f + 1.65f * slope + 0.68f * smaller + 0.26f * (fray_1 - 0.5f), 0f, 1f);
            through_1 = exp(-density * (4.4f + 11.5f * (1f - side)));
            powder = 1f - exp(-density * 18f);
            light_1 = clamp(through_1 * (0.07f + 0.76f * side + 0.15f * h_3) * (0.52f + 0.48f * powder) + 0.14f * (tuft - 0.49f)
                + 0.09f * (fray_1 - 0.49f), 0f, 1f);
            let uAmbTopValue = unnamed.uAmbTop;
            let key1Value = key_1;
            cloudBounceThrough = through_1;
            let cloudBounceSample = cloudBounce(&cloudBounceThrough);
            bounce = (uAmbTopValue * 0.2f + key1Value * 0.14f) * cloudBounceSample * (0.68f + 0.36f * h_3);
            scatter = scatter + (mix(shade_1, silver_2, vec3(light_1)) + bounce) * (transmission * opacity_1);
            transmission = transmission * (1f - opacity_1);
            continue;
        } else {
            break;
        }
        continuing {
            i_6 = i_6 + 1i;
        }
    }
    fbm3P = (*d_4).xz / vec2(0.32f + y_2) * 1.75f + unnamed.uCloudOff * 0.12f;
    let fbm3Sample = fbm3(&fbm3P);
    high = fbm3Sample;
    gap = smoothstep(0.26f, 0.74f, high);
    upperPass = 0.12f + 0.42f * gap;
    backing_1 = mix(unnamed.uAmbTop * 0.5f + unnamed.uHorizon * 0.25f, unnamed.uAmbTop * 0.78f + unnamed.uHorizon * 0.64f, vec3(gap));
    opacity_2 = 1f - transmission * upperPass;
    deck = (scatter + backing_1 * (transmission * (1f - upperPass))) / vec3(max(opacity_2, 0.001f));
    lift = smoothstep(-0.016f, 0.148f, y_2);
    let uFogColValue = mix(unnamed.uFogCol * 0.83f, deck, vec3(lift));
    return vec4<f32>(uFogColValue.x, uFogColValue.y, uFogColValue.z, mix(1f, opacity_2, lift) * smoothstep(-0.015f, 0.028f, y_2));

}

// Rays cross an advected stratocumulus layer. Wide cells control the openings;
// rolled and entrained edges pick up light before it reaches the flat cloud base.
fn rollClouds(d_5: ptr<function, vec3<f32>>, overcast: ptr<function, f32>) -> vec4<f32> {
    var y_3: f32;
    var front_1: f32;
    var facing_1: f32;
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
    var i_7: i32;
    var h_4: f32;
    var travel_1: f32;
    var P_1: vec2<f32>;
    var p_10: vec3<f32>;
    var mass_2: f32;
    var rainCloudMassP: vec3<f32>;
    var threshold_1: f32;
    var lane_1: vec3<f32>;
    var windStreetCell: vec3<f32>;
    var optical_2: f32;
    var density_1: f32;
    var blocker_1: f32;
    var rainCloudMassP2: vec3<f32>;
    var lit_2: f32;
    var powder_1: f32;
    var rim_1: f32;
    var diffuse_1: vec3<f32>;
    var direct: f32;
    var bounce_1: f32;
    var cloudBounceThrough: f32;
    var radiance_1: vec3<f32>;
    var cover: f32;
    var cloud_1: vec3<f32>;
    var veilLight: f32;
    var veil_1: vec3<f32>;
    var deck_1: vec3<f32>;
    var horizon: vec3<f32>;
    var lift_1: f32;
    var opacity_3: f32;
    y_3 = max((*d_5)[1u], 0f);
    front_1 = 1560f / (0.52f + y_3);
    facing_1 = clamp(0.5f + 0.5f * dot(*d_5, normalize(unnamed.uSunDir + vec3<f32>(0f, 0.04f, 0f))), 0f, 1f);
    dawnLight = smoothstep(-0.08f, -0.018f, unnamed.uSunDir[1u]);
    high_1 = smoothstep(0.37f, 0.7f, unnamed.uSunDir[1u]);
    sunUp = smoothstep(-0.02f, 0.12f, unnamed.uSunDir[1u]);
    sunTint = mix(mix(vec3<f32>(1.04f, 0.58f, 0.45f), vec3<f32>(1.37f, 0.79f, 0.38f), vec3(sunUp)), vec3<f32>(0.85f, 0.9f, 0.94f),
        vec3(high_1));
    // Open cells receive skylight from the sides as well as from above.
    fill = mix(unnamed.uZenith * vec3<f32>(0.89f, 1.06f, 1.12f) + unnamed.uAmbTop * 0.56f, unnamed.uAmbTop * vec3<f32>(0.12f, 0.27f,
        0.25f), vec3(*overcast));
    let xzValue = unnamed.uSunDir.xz;
    sunward = normalize(vec3<f32>(xzValue.x, xzValue.y, max(0.28f, unnamed.uSunDir[1u])));
    trans_1 = 1f;
    thin = sunUp * (1f - *overcast);
    scatter_1 = vec3<f32>(0f, 0f, 0f);
    cloudForwardView = *d_5;
    cloudForwardSource = unnamed.uSunDir;
    let cloudForwardSample = cloudForward(&cloudForwardView, &cloudForwardSource);
    forward_1 = cloudForwardSample;
    i_7 = 0i;
    loop {
        if (i_7 < 6i) {
            h_4 = (f32(i_7) + 0.42f) / 6f;
            travel_1 = front_1 + h_4 * 530f;
            P_1 = ((*d_5).xz * travel_1 + unnamed.uCloudOrigin) / vec2(2048f) - unnamed.uCloudOff * (0.43f + 0.11f * h_4);
            let p1Value = P_1;
            p_10 = vec3<f32>(p1Value.x, p1Value.y, (*d_5)[1u] * travel_1 / 545f + h_4 * 0.1f + 0.37f);
            p_10 = p_10 + (textureSample(uCloudNoise_image, uCloudNoise_sampler, p_10 * 0.5f + vec3(0.18f)).wzy - vec3(0.5f)) * 0.32f;
            rainCloudMassP = p_10;
            let rainCloudMassSample = rainCloudMass(&rainCloudMassP);
            mass_2 = rainCloudMassSample;
            threshold_1 = mix(mix(0.461f, 0.493f, sunUp), 0.424f, *overcast) + 0.064f * (h_4 - 0.51f) * (h_4 - 0.51f) * 3.5f;
            if (unnamed.uCloudWeather[0u] > 0.002f) {
                let p1Value2 = P_1 / vec2(16f);
                lane_1 = vec3<f32>(p1Value2.x, p1Value2.y, (*d_5)[1u] * 0.013f + h_4 * 0.022f);
                windStreetCell = lane_1;
                let windStreetSample = windStreet(&windStreetCell);
                threshold_1 = threshold_1 + (0.5f - windStreetSample) * 0.22f * unnamed.uCloudWeather[0u];
            }
            optical_2 = max(mass_2 - threshold_1, 0f);
            density_1 = 1f - exp(-optical_2 * mix(18f, 23f, *overcast));
            rainCloudMassP2 = p_10 + sunward * 0.075f;
            let rainCloudMassSample2 = rainCloudMass(&rainCloudMassP2);
            blocker_1 = rainCloudMassSample2;
            lit_2 = exp(-max(blocker_1 - 0.38f, 0f) * 14.5f - optical_2 * 7.5f);
            powder_1 = 1f - exp(-optical_2 * 22f);
            rim_1 = smoothstep(-0.018f, 0.082f, mass_2 - blocker_1);
            diffuse_1 = fill * mix(0.52f, 1.22f, h_4) * (0.74f + 0.42f * rim_1);
            // Single scattering picks out thin sun-facing folds with a silver/gold rim
            // while thicker lower bellies hold deeper atmospheric weight.
            direct = lit_2 * (0.035f + 0.68f * rim_1 + 0.42f * forward_1 + thin * (0.2f + 0.36f * rim_1)) * (0.42f + 0.58f * powder_1);
            cloudBounceThrough = lit_2;
            let cloudBounceSample = cloudBounce(&cloudBounceThrough);
            bounce_1 = cloudBounceSample * (0.28f + 0.13f * h_4);
            radiance_1 = diffuse_1 + sunTint * (direct + bounce_1) * dawnLight;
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
            i_7 = i_7 + 1i;
        }
    }
    cover = 1f - trans_1;
    cloud_1 = scatter_1 / vec3(max(cover, 0.0001f));
    // Diffuse light from the higher thin veil shows between the lower rolls.
    veilLight = (0.32f + 0.68f * facing_1 * facing_1) * (1f - 0.43f * high_1);
    veil_1 = unnamed.uHorizon * 0.35f + sunTint * (0.24f + 1.22f * veilLight) * dawnLight;
    deck_1 = mix(veil_1, cloud_1, vec3(cover));
    horizon = unnamed.uFogCol * 0.79f + sunTint * *overcast * (0.038f + 0.15f * trans_1) * facing_1 * dawnLight;
    deck_1 = mix(deck_1, horizon, vec3(exp(-y_3 * 14f) * 0.66f));
    lift_1 = smoothstep(-0.012f, 0.085f, y_3);
    deck_1 = mix(deck_1, unnamed.uAmbTop * 0.48f + unnamed.uHorizon * 0.2f, vec3(0.26f * *overcast * high_1));
    opacity_3 = mix(cover * (1f - 0.39f * sunUp), 0.73f + 0.27f * cover, *overcast);
    let cloud1Value = mix(cloud_1, deck_1, vec3(*overcast));
    return vec4<f32>(cloud1Value.x, cloud1Value.y, cloud1Value.z, opacity_3 * lift_1);

}

fn cloudShape(p_11: ptr<function, vec3<f32>>) -> f32 {
    return ((((textureSample(uCloudNoise_image, uCloudNoise_sampler, (*p_11)).x*0.55f)+(textureSample(uCloudNoise_image,
        uCloudNoise_sampler, (((*p_11)*2f)+vec3(0.23f))).x*0.26f))+(textureSample(uCloudNoise_image, uCloudNoise_sampler,
        (((*p_11)*4f)+vec3(0.57f))).x*0.13f))+(textureSample(uCloudNoise_image, uCloudNoise_sampler, (((*p_11)*8f)+vec3(0.81f))).x*0.06f));

}

fn wmap(P_2: ptr<function, vec2<f32>>) -> vec2<f32> {
    var natural: vec2<f32>;
    var reach: f32;
    natural = textureSample(uWMap_image, uWMap_sampler, (*P_2 + unnamed.uCamMap) / vec2(unnamed.uMapSize) + vec2(0.5f)).xy;
    reach = 1f - smoothstep(2500f, 19000f, length(*P_2 + unnamed.uWeatherEye.xz));
    return ((natural*(vec2(1f)-(unnamed.uWeatherMix.xz*reach)))+(unnamed.uWeatherMix.yw*reach));

}

// Resolve small fair-weather cumuli as individual moist updrafts. Crossing
// their world-space cells avoids slicing distant clouds into horizontal strips.
fn fairCumulus(d_6: ptr<function, vec3<f32>>) -> vec4<f32> {
    var eye: vec2<f32>;
    var ray: vec3<f32>;
    var base_1: f32;
    var t_1: f32;
    var end: f32;
    var signRay: vec2<f32>;
    var stepT: vec2<f32>;
    var tile: vec2<f32>;
    var edgeT: vec2<f32>;
    var transmission_1: f32;
    var scatter_2: vec3<f32>;
    var forward_2: f32;
    var cloudForwardView: vec3<f32>;
    var cloudForwardSource: vec3<f32>;
    var i_8: i32;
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
    var drift: vec3<f32>;
    var mass_3: f32;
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
    var body: f32;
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
    var shade_2: vec3<f32>;
    var opt: f32;
    var through_2: f32;
    var powder_2: f32;
    var rim_2: f32;
    var direct_1: f32;
    var face: vec3<f32>;
    var cloudBounceThrough: f32;
    var distanceHaze: f32;
    var conditionIntersectsCloudCell: bool;
    eye = (unnamed.uCloudOrigin - unnamed.uCloudOff * 1024f) / vec2(2048f);
    ray = normalize(*d_6 + vec3<f32>(0f, 0.028f, 0f));
    base_1 = unnamed.uCloudBase / 2048f - 0.095f;
    t_1 = max(0f, (base_1 - 0.19f) / ray[1u]);
    end = min(11.5f, (base_1 + 0.7f) / ray[1u]);
    signRay = sign(ray.xz);
    stepT = vec2(1f) / max(abs(ray.xz), vec2<f32>(0.00001f, 0.00001f));
    tile = floor(eye + ray.xz * t_1);
    edgeT = mix(vec2<f32>(100000f, 100000f), (tile + step(vec2<f32>(0f, 0f), ray.xz) - eye) * signRay * stepT, step(vec2<f32>(0.00001f,
        0.00001f), abs(ray.xz)));
    transmission_1 = 1f;
    scatter_2 = vec3<f32>(0f, 0f, 0f);
    cloudForwardView = ray;
    cloudForwardSource = unnamed.uSunDir;
    let cloudForwardSample = cloudForward(&cloudForwardView, &cloudForwardSource);
    forward_2 = cloudForwardSample;
    i_8 = 0i;
    loop {
        if (i_8 < 12i) {
            let t1Value = t_1;
            let endValue = end;
            let transmission1Value = transmission_1;
            if ((t1Value >= endValue) || (transmission1Value < 0.028f)) {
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
            moisture = 0.68f * area[1u] + 0.32f * area[3u];
            supply = 0.55f * smoothstep(0.12f, 0.79f, weather[0u]) + 1.17f * (moisture - 0.47f) + 0.52f * age + 0.17f * vigor;
            grown = smoothstep(0.405f, 0.855f, supply) * (1f - smoothstep(0.12f, 0.63f, weather[1u]));
            bound = vec3<f32>(centre_1[0u], base_1 + 0.15f, centre_1[1u]);
            miss = bound - ray * dot(bound, ray);
            let grownValue = (grown > 0.035f);
            conditionIntersectsCloudCell = grownValue;
            if grownValue {
                conditionIntersectsCloudCell = (dot(miss, miss) < 0.48f);
            }
            if conditionIntersectsCloudCell {
                tower_1 = smoothstep(0.6f, 0.96f, 0.71f * grown + 0.36f * vigor);
                radius = (0.39f + 0.5f * grown) * (0.75f + 0.25f * age);
                altitude = base_1 + 0.015f + 0.16f * age + 0.16f * (moisture - 0.5f) + 0.22f * (1f - tower_1) * (vigor - 0.5f);
                side_1 = vec2<f32>(-axis_1[1u], axis_1[0u]);
                localCentre = vec2<f32>(dot(centre_1, axis_1), dot(centre_1, side_1));
                localRay = vec3<f32>(dot(ray.xz, axis_1), ray[1u], dot(ray.xz, side_1));
                localSun = vec3<f32>(dot(unnamed.uSunDir.xz, axis_1), unnamed.uSunDir[1u], dot(unnamed.uSunDir.xz, side_1));
                centre3_ = vec3<f32>(localCentre[0u], altitude + 0.05f, localCentre[1u]);
                section = localRay * dot(localRay, centre3_) - centre3_;
                // Sample the wider eddy on a continuous section through the cloud.
                // Its silken outer vapour then has no grazing-angle surface seam.
                phase = vec3<f32>(id[0u] * 0.37f, age, id[1u] * 0.41f);
                eddy_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, section * 1.68f + phase + vec3(0.27f));
                drift = (eddy_1.ywz - vec3(0.5f)) * vec3<f32>(0.109f, 0.148f, 0.085f);
                mass_3 = -4f;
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
                        c = vec3<f32>(localCentre[0u] + span, altitude + rise * 0.6f + 0.048f * (seed - 0.5f) * (1f - tower_1),
                            localCentre[1u] + 0.118f * (seed - 0.5f));
                        rad = vec3<f32>((0.128f + 0.105f * seed + 0.03f * (1f - tower_1)) * radius, rise + 0.014f, (0.129f + 0.08f
                            * (1f - seed)) * radius);
                        v_1 = localRay / rad;
                        o = (drift - c) / rad;
                        along = -dot(o, v_1) / dot(v_1, v_1);
                        closest = o + v_1 * along;
                        body = 1f - dot(closest, closest);
                        q_3 = closest - v_1 * sqrt(max(0f, body) / dot(v_1, v_1));
                        n = normalize(q_3 / rad + vec3<f32>(0.00001f, 0.00001f, 0.00001f));
                        m = clamp(0.5f + 1.55f * (body - mass_3), 0f, 1f);
                        mass_3 = mix(mass_3, body, m) + 0.32f * m * (1f - m);
                        normal = mix(normal, n, vec3(m));
                        surface_1 = mix(surface_1, q_3 * rad + c - vec3<f32>(localCentre[0u], altitude, localCentre[1u]), vec3(m));
                        continue;
                    } else {
                        break;
                    }
                    continuing {
                        j_1 = j_1 + 1i;
                    }
                }
                if (mass_3 > -0.5f) {
                    uv_3 = mix(section, surface_1, vec3(0.2f)) * 2.45f + phase;
                    curl = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv_3);
                    tuft_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv_3.zxy * 3f + curl.zwy * 0.24f);
                    fray_2 = textureSample(uCloudNoise_image, uCloudNoise_sampler, uv_3.yzx * 8f + tuft_1.ywz * 0.17f);
                    ragged = 0.93f * (curl[1u] - 0.5f) + 0.76f * (curl[2u] - 0.5f) + 0.71f * (tuft_1[2u] - 0.5f) + 0.33f * (fray_2[2u]
                        - 0.5f);
                    fibres = 0.7f * (tuft_1[1u] - 0.53f) + 0.34f * (fray_2[1u] - 0.51f);
                    density_2 = mass_3 + ragged + (1f - tower_1) * (1.28f * fibres - 0.3f);
                    baseLight = smoothstep(-0.077f, 0.073f, surface_1[1u] + 0.137f * (curl[1u] - 0.5f) + 0.073f * (tuft_1[2u] - 0.48f));
                    thin_1 = mix(0.3f + 0.45f * smoothstep(-0.12f, 0.24f, fibres), 1f, tower_1);
                    alpha = (1f - exp(-mix(1.6f, 2.8f, tower_1) * max(0f, density_2 + 0.18f))) * baseLight * thin_1;
                    alpha = alpha * (smoothstep(0.035f, 0.4f, grown) * (1f - 0.87f * smoothstep(4.8f, 10.3f, length(centre_1))));
                    relief_1 = dot(normalize(normal + vec3<f32>(0.00001f, 0.00001f, 0.00001f)), localSun);
                    shadowSample = textureSample(uCloudNoise_image, uCloudNoise_sampler, (uv_3 + localSun * 0.095f).zxy * 3f + curl.zwy
                        * 0.24f).z;
                    light_2 = clamp(0.4f + 0.58f * relief_1 + 0.82f * (tuft_1[2u] - shadowSample) + 0.15f * (fray_2[2u] - 0.47f), 0f, 1f);
                    upper_1 = smoothstep(-0.02f, 0.17f, surface_1[1u]);
                    shade_2 = mix(unnamed.uZenith * 0.38f + unnamed.uAmbTop * 0.2f, unnamed.uZenith * 0.26f + unnamed.uAmbTop * 0.44f,
                        vec3(upper_1));
                    opt = max(0f, density_2 + 0.18f);
                    through_2 = exp(-opt * (2.45f - 2.18f * light_2));
                    powder_2 = 1f - exp(-opt * 4.2f);
                    rim_2 = 1f - smoothstep(0.02f, 0.42f, density_2);
                    direct_1 = through_2 * (0.045f + 0.76f * pow(light_2, 1.35f) + 0.08f * upper_1 + rim_2 * (0.06f + 0.56f
                        * forward_2)) * (0.58f + 0.42f * powder_2);
                    let shade2Value = shade_2;
                    let uSunColValue = unnamed.uSunCol;
                    let direct1Value = direct_1;
                    cloudBounceThrough = through_2;
                    let cloudBounceSample = cloudBounce(&cloudBounceThrough);
                    face = shade2Value + uSunColValue * (direct1Value + 0.24f * cloudBounceSample);
                    distanceHaze = 1f - exp(-length(centre_1) * 0.072f);
                    face = mix(face, unnamed.uHorizon, vec3(distanceHaze));
                    scatter_2 = scatter_2 + face * (transmission_1 * alpha);
                    transmission_1 = transmission_1 * (1f - alpha);
                }
            }
            if (edgeT[0u] < edgeT[1u]) {
                t_1 = edgeT[0u];
                tile[0u] = tile[0u] + signRay[0u];
                edgeT[0u] = edgeT[0u] + stepT[0u];
            } else {
                t_1 = edgeT[1u];
                tile[1u] = tile[1u] + signRay[1u];
                edgeT[1u] = edgeT[1u] + stepT[1u];
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_8 = i_8 + 1i;
        }
    }
    let scatter2Value = scatter_2 / vec3(max(0.0001f, 1f - transmission_1));
    return vec4<f32>(scatter2Value.x, scatter2Value.y, scatter2Value.z, (1f - transmission_1) * smoothstep(0.014f, 0.08f, (*d_6)[1u]));

}

fn cloudLayer(d_7: ptr<function, vec3<f32>>) -> vec4<f32> {
    var convection: f32;
    var cumulus: vec4<f32>;
    var rain_1: f32;
    var wmapP: vec2<f32>;
    var fairCumulusD: vec3<f32>;
    var ray_1: vec2<f32>;
    var lightDir: vec3<f32>;
    var facing_2: f32;
    var moonFacing: f32;
    var light_3: vec3<f32>;
    var scatter_3: vec3<f32>;
    var transmission_2: f32;
    var clearDay: f32;
    var thickness: f32;
    var stable: f32;
    var slope_1: f32;
    var baseRange: f32;
    var i_9: i32;
    var h_5: f32;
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
    var opacity_4: f32;
    var towardSun: vec3<f32>;
    var sunProbe: f32;
    var cloudShapeP2: vec3<f32>;
    var blocker_2: f32;
    var lighting: f32;
    var underside: f32;
    var base_2: vec3<f32>;
    var lit_3: vec3<f32>;
    var rim_3: f32;
    var relief_2: f32;
    var transmissionSun: f32;
    var sunwardLobe: f32;
    var tuft_2: f32;
    var shade_3: vec3<f32>;
    var direct_2: vec3<f32>;
    var altitude_1: f32;
    var lightningSourceP: vec3<f32>;
    var lightningSourceOptical: f32;
    var alpha_1: f32;
    var haze_1: vec3<f32>;
    var cloud_2: vec3<f32>;
    var lowDeck: f32;
    var result: vec4<f32>;
    // Solar heating builds the scattered towers. Rain and the nocturnal
    // stratified layer keep their own cloud field.
    convection = smoothstep(0.028f, 0.3f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.14f, 0.55f, unnamed.uSkyFog)) * (1f
        - unnamed.uSquall[0u]) * (1f - unnamed.uStratus);
    cumulus = vec4<f32>(0f, 0f, 0f, 0f);
    if (convection > 0.001f) {
        wmapP = (*d_7).xz * (unnamed.uCloudBase / max((*d_7)[1u], 0.13f));
        let wmapSample = wmap(&wmapP);
        rain_1 = wmapSample.y;
        convection = convection * (1f - smoothstep(0.18f, 0.68f, rain_1));
        if (convection > 0.001f) {
            fairCumulusD = *d_7;
            let fairCumulusSample = fairCumulus(&fairCumulusD);
            cumulus = fairCumulusSample;
        }
        if (convection > 0.999f) {
            return cumulus;
        }
    }
    ray_1 = (*d_7).xz / vec2(max((*d_7)[1u] + 0.025f, 0.035f));
    lightDir = mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight));
    facing_2 = pow(max(dot(*d_7, unnamed.uSunDir), 0f), 7f);
    moonFacing = clamp(0.5f + 0.5f * dot(*d_7, unnamed.uMoonDir), 0f, 1f);
    light_3 = unnamed.uSunCol + unnamed.uMoonCol * (0.14f + 0.78f * moonFacing * moonFacing * moonFacing);
    scatter_3 = vec3<f32>(0f, 0f, 0f);
    transmission_2 = 1f;
    clearDay = smoothstep(-0.15f, 0.1f, unnamed.uSunDir[1u]) * (1f - unnamed.uSquall[0u]) * (1f - unnamed.uStratus);
    thickness = mix(mix(105f, 440f, smoothstep(0.07f, 0.42f, (*d_7)[1u])), mix(205f, 585f, smoothstep(0.09f, 0.5f, (*d_7)[1u])), clearDay);
    stable = (1f - smoothstep(0.035f, 0.26f, length(unnamed.uCloudWind))) * clearDay;
    thickness = thickness * (1f - 0.39f * stable);
    slope_1 = sqrt((*d_7)[1u] * (*d_7)[1u] + 2f * unnamed.uCloudBase / 145000f);
    baseRange = 2f * unnamed.uCloudBase / (slope_1 + (*d_7)[1u]);
    i_9 = 0i;
    loop {
        if (i_9 < 10i) {
            h_5 = (f32(i_9) + 0.5f) * 0.1f;
            P_3 = mix(ray_1 * (unnamed.uCloudBase + h_5 * thickness), (*d_7).xz * (baseRange + h_5 * thickness / slope_1), vec2(clearDay));
            wmapP2 = P_3;
            let wmapSample2 = wmap(&wmapP2);
            weather_1 = wmapSample2;
            deck_2 = smoothstep(0.54f, 0.93f, weather_1[0u]);
            wet = smoothstep(0.18f, 0.92f, weather_1[1u]);
            let p3Value = (P_3 + unnamed.uCloudOrigin) / vec2(1024f) - unnamed.uCloudOff;
            cell_2 = vec3<f32>(p3Value.x, p3Value.y, h_5 * 0.94f + 3f) / vec3(32f);
            daylight = clearDay * (1f - wet);
            curls_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell_2.yzx * 25f + vec3(0.45f));
            fray_3 = textureSample(uCloudNoise_image, uCloudNoise_sampler, cell_2.zxy * 94f + curls_1.wzy * 0.12f);
            street = 0f;
            if (unnamed.uCloudWeather[0u] > 0.002f) {
                let cell2Value = cell_2;
                let curls1Value = (curls_1.wy - vec2(0.5f)) * 0.002f;
                swept = cell2Value + vec3<f32>(curls1Value.x, curls1Value.y, 0f);
                windStreetCell = swept;
                let windStreetSample = windStreet(&windStreetCell);
                street = (0.5f - windStreetSample) * unnamed.uCloudWeather[0u] * (1f - 0.75f * wet);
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
            lobes_1 = 0.35f * (curls_1[2u] - 0.5f) + 0.17f * (fray_3[2u] - 0.49f) + 0.035f * (fray_3[0u] - 0.5f);
            shape = envelope + daylight * lobes_1;
            profile = abs(h_5 - 0.44f) * 1.9f;
            threshold_2 = mix(0.68f, 0.32f, weather_1[0u]) + 0.12f * profile * profile + 0.93f * street;
            threshold_2 = threshold_2 + (daylight * (1f - deck_2) * (0.047f + 0.085f * smoothstep(0.48f, 0.86f, h_5)) + stable
                * (0.065f + 0.075f * profile));
            depth = (max(shape - threshold_2, 0f) + deck_2 * (0.035f + 0.07f * wet) * (1f - h_5)) * mix(3.3f, 5.2f, wet);
            opacity_4 = 1f - exp(-depth * (1f + 0.5f * daylight) / max((*d_7)[1u] + 0.12f, 0.19f));
            towardSun = lightDir.xzy * mix(0.47f, 0.87f, daylight) / vec3(32f);
            cloudShapeP2 = billowCell + towardSun;
            let cloudShapeSample2 = cloudShape(&cloudShapeP2);
            sunProbe = cloudShapeSample2;
            blocker_2 = max(sunProbe - threshold_2, 0f);
            lighting = exp(-7f * blocker_2 - 1.3f * depth);
            underside = clamp(0.65f + (shape - 0.5f) * 1.75f, 0.29f, 1f);
            base_2 = mix(unnamed.uZenith * 0.56f + unnamed.uAmbTop * 0.08f, unnamed.uAmbTop * 0.69f, vec3(h_5));
            base_2 = base_2 * (mix(1f, mix(0.24f, 0.74f, underside), deck_2) * mix(1f, 0.65f, wet));
            lit_3 = base_2 + light_3 * (0.31f + 0.16f * facing_2) * lighting * (1f - 0.71f * wet);
            if (daylight > 0.001f) {
                rim_3 = clamp((shape - threshold_2) * 5f, 0f, 1f);
                relief_2 = clamp(0.45f + 3.9f * (envelope - sunProbe), 0f, 1f);
                transmissionSun = exp(-11f * blocker_2 - 1.65f * depth) * (0.34f + 0.87f * relief_2);
                sunwardLobe = textureSample(uCloudNoise_image, uCloudNoise_sampler, (cell_2 + towardSun * 0.18f).yzx * 25f + vec3(0.45f)).z;
                tuft_2 = clamp(0.82f + 5.2f * (curls_1[2u] - sunwardLobe) + 2.7f * (fray_3[2u] - 0.47f), 0.16f, 1.75f);
                shade_3 = mix(unnamed.uZenith * 0.43f + unnamed.uAmbTop * 0.17f, unnamed.uAmbTop * 0.82f, vec3(smoothstep(0.16f, 0.85f,
                    h_5)));
                direct_2 = light_3 * (0.56f + 0.12f * facing_2) * transmissionSun * tuft_2;
                lit_3 = mix(lit_3, shade_3 + direct_2 * (1f - 0.28f * rim_3), vec3(daylight * (1f - deck_2)));
            }
            lit_3 = lit_3 + unnamed.uGlowCol * facing_2 * lighting * 0.37f * (1f - 0.78f * wet);
            if (unnamed.uStrike[3u] > 0.001f) {
                altitude_1 = unnamed.uCloudBase + h_5 * thickness;
                let uSkyEyeValue = unnamed.uSkyEye;
                let p30uValue = P_3[0u];
                let altitude1Value = altitude_1;
                let p31uValue = P_3[1u];
                let depthValue = depth;
                lightningSourceP = uSkyEyeValue + vec3<f32>(p30uValue, altitude1Value, p31uValue);
                lightningSourceOptical = depthValue * 0.35f;
                let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
                lit_3 = lit_3 + lightningSourceSample;
            }
            scatter_3 = scatter_3 + lit_3 * (transmission_2 * opacity_4);
            transmission_2 = transmission_2 * (1f - opacity_4);
            if (transmission_2 < 0.012f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            i_9 = i_9 + 1i;
        }
    }
    alpha_1 = 1f - transmission_2;
    haze_1 = mix(unnamed.uZenith, unnamed.uHorizon, vec3(0.78f));
    cloud_2 = mix(scatter_3 / vec3(max(alpha_1, 0.0001f)), haze_1, vec3(1f - exp(-0.052f / max((*d_7)[1u], 0.01f))));
    lowDeck = 1f - smoothstep(420f, 1170f, unnamed.uCloudBase);
    alpha_1 = alpha_1 * smoothstep(0.015f, mix(0.19f, 0.065f, lowDeck), (*d_7)[1u]);
    if (convection < 0.001f) {
        let cloud2Value = cloud_2;
        return vec4<f32>(cloud2Value.x, cloud2Value.y, cloud2Value.z, alpha_1);
    }
    let cloud2Value2 = cloud_2 * alpha_1;
    let alpha1Value = alpha_1;
    let cumulusValue = cumulus.xyz * cumulus[3u];
    result = mix(vec4<f32>(cloud2Value2.x, cloud2Value2.y, cloud2Value2.z, alpha1Value), vec4<f32>(cumulusValue.x, cumulusValue.y,
        cumulusValue.z, cumulus[3u]), vec4(convection));
    let resultValue = result.xyz / vec3(max(0.0001f, result[3u]));
    return vec4<f32>(resultValue.x, resultValue.y, resultValue.z, result[3u]);

}

// A low field of maritime cumulus. Individual updrafts grow out of the
// lower moist layer and dissolve into clear air below their trade inversion.
fn mirrorCumulus(ray_2: ptr<function, vec3<f32>>) -> vec4<f32> {
    var bearing: vec2<f32>;
    var flank_1: vec2<f32>;
    var sector: f32;
    var transmission_3: f32;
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
    var range_3: f32;
    var across_1: f32;
    var altitude_2: f32;
    var height: f32;
    var p_12: vec2<f32>;
    var uv_4: vec2<f32>;
    var rolls_1: f32;
    var fbm3P: vec2<f32>;
    var fray_4: f32;
    var fbm3P2: vec2<f32>;
    var grain: f32;
    var vnoiseP: vec2<f32>;
    var mass_4: f32;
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
    var body_1: f32;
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
    var rim_4: f32;
    var dark: vec3<f32>;
    var daylight_1: vec3<f32>;
    var face_1: vec3<f32>;
    var conditionOutsideCloudStrip: bool;
    bearing = normalize((*ray_2).xz + vec2(0.000001f));
    flank_1 = vec2<f32>(bearing[1u], -bearing[0u]);
    sector = floor(atan2(bearing[0u], bearing[1u]) * 0.7957747f + 0.5f);
    transmission_3 = 1f;
    scatter_4 = vec3<f32>(0f, 0f, 0f);
    k_1 = -1i;
    loop {
        if (k_1 <= 1i) {
            let sectorValue = sector + f32(k_1);
            id_1 = sectorValue - floor(sectorValue / 5f) * 5f;
            hash12P = vec2<f32>(id_1, 19.6f);
            let hash12Sample = hash12(&hash12P);
            seed_1 = hash12Sample;
            az_1 = (id_1 - 0.065f + 0.23f * (seed_1 - 0.5f)) * 1.2566371f;
            axis_2 = vec2<f32>(sin(az_1), cos(az_1));
            hash12P2 = vec2<f32>(id_1, 31.8f);
            let hash12Sample2 = hash12(&hash12P2);
            radius_1 = mix(1330f, 1790f, hash12Sample2);
            center = unnamed.uMirrorSkyCenter + axis_2 * (6700f + 1550f * seed_1) + vec2<f32>(sin(unnamed.uCloudOff[0u] * 0.7f + id_1),
                cos(unnamed.uCloudOff[1u] * 0.8f + id_1)) * 180f;
            range_3 = dot(center, bearing);
            across_1 = -dot(center, flank_1) / radius_1;
            let range3Value = (range_3 < 2800f);
            conditionOutsideCloudStrip = range3Value;
            if !(range3Value) {
                conditionOutsideCloudStrip = (abs(across_1) > 1.65f);
            }
            if conditionOutsideCloudStrip {
                continue;
            }
            altitude_2 = (*ray_2)[1u] / max(length((*ray_2).xz), 0.08f) * range_3;
            height = (altitude_2 - 220f - 115f * seed_1) / radius_1;
            let heightValue = height;
            let heightValue2 = height;
            if ((heightValue < -0.08f) || (heightValue2 > 1.67f)) {
                continue;
            }
            p_12 = vec2<f32>(across_1, height);
            uv_4 = p_12 * vec2<f32>(2.8f, 3.5f) + vec2<f32>(8f * id_1, 12.6f) - unnamed.uCloudOff * 0.16f;
            fbm3P = uv_4;
            let fbm3Sample = fbm3(&fbm3P);
            rolls_1 = fbm3Sample;
            fbm3P2 = uv_4 * 4.1f + vec2(rolls_1 * 2.7f);
            let fbm3Sample2 = fbm3(&fbm3P2);
            fray_4 = fbm3Sample2;
            vnoiseP = uv_4 * 21f + vec2(fray_4 * 3f);
            let vnoiseSample = vnoise(&vnoiseP);
            grain = vnoiseSample;
            p_12 = p_12 + vec2<f32>(0.23f * (rolls_1 - 0.48f) + 0.092f * (fray_4 - 0.5f), 0.24f * (rolls_1 - 0.48f) + 0.1f * (fray_4
                - 0.5f) + 0.033f * (grain - 0.5f));
            mass_4 = -4f;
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
                    q_4 = (p_12 - vec2<f32>(cx, 0.12f + 0.46f * updraft)) / extent;
                    body_1 = 1f - dot(q_4, q_4);
                    normal_1 = normalize(vec3<f32>(flank_1[0u] * q_4[0u], q_4[1u], flank_1[1u] * q_4[0u]) - vec3<f32>(bearing[0u], 0f,
                        bearing[1u]) * sqrt(max(0f, body_1)));
                    merge = clamp(0.5f + (body_1 - mass_4) * 1.35f, 0f, 1f);
                    mass_4 = mix(mass_4, body_1, merge) + 0.37f * merge * (1f - merge);
                    relief_3 = mix(relief_3, dot(normal_1, unnamed.uSunDir), merge);
                    continue;
                } else {
                    break;
                }
                continuing {
                    j_2 = j_2 + 1i;
                }
            }
            outer = mass_4 + 0.37f * (fray_4 - 0.5f) + 0.13f * (grain - 0.5f);
            alpha_2 = smoothstep(-0.2f, 0.14f, outer) * smoothstep(-0.04f, 0.13f, height);
            if (alpha_2 < 0.001f) {
                continue;
            }
            toward = vec2<f32>(dot(flank_1, unnamed.uSunDir.xz), unnamed.uSunDir[1u]);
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
            rim_4 = (1f - smoothstep(0f, 0.44f, outer)) * (0.28f + 0.72f * upper_2);
            dark = (unnamed.uAmbTop * 0.34f + unnamed.uZenith * 0.22f + vec3<f32>(0.035f, 0.031f, 0.028f)) * (0.73f + 0.27f * upper_2);
            daylight_1 = unnamed.uSunCol * (0.018f + 0.46f * volume * volume * (0.12f + 0.88f * upper_2) * clamp(1f + 1.65f
                * curlLight, 0.48f, 1.48f) + 0.035f * upper_2 + 0.14f * rim_4);
            face_1 = mix(dark + daylight_1, unnamed.uHorizon, vec3(0.14f + 0.1f * seed_1));
            scatter_4 = scatter_4 + face_1 * (transmission_3 * alpha_2);
            transmission_3 = transmission_3 * (1f - alpha_2);
            continue;
        } else {
            break;
        }
        continuing {
            k_1 = k_1 + 1i;
        }
    }
    let scatter4Value = scatter_4 / vec3(max(1f - transmission_3, 0.001f));
    return vec4<f32>(scatter4Value.x, scatter4Value.y, scatter4Value.z, 1f - transmission_3);

}

// Ice crystals feather the high deck along the upper wind. Low sunlight
// reaches thin rims while the thicker plumes stay mauve in their own shadow.
fn anvilCirrus(ray_3: ptr<function, vec3<f32>>, dusk: ptr<function, f32>, side_2: ptr<function, f32>) -> vec4<f32> {
    var phase_1: vec2<f32>;
    var drift_1: vec2<f32>;
    var wind: vec2<f32>;
    var p_13: vec2<f32>;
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
    var opacity_5: f32;
    var filament: f32;
    var exposure: f32;
    var summer: vec3<f32>;
    var purple: vec3<f32>;
    var rose: vec3<f32>;
    var apricot: vec3<f32>;
    var ember: vec3<f32>;
    phase_1 = unnamed.uCloudOrigin * 0.0001917476f;
    drift_1 = vec2<f32>(sin(phase_1[0u]) + cos(phase_1[1u]), cos(phase_1[0u]) - sin(phase_1[1u])) * 0.18f;
    wind = mat2x2<f32>(vec2<f32>(0.84f, 0.54f), vec2<f32>(-0.54f, 0.84f)) * ((*ray_3).xz / vec2((*ray_3)[1u] + 0.17f) + drift_1
        - unnamed.uCloudOff * 0.08f);
    p_13 = wind * 0.83f + vec2<f32>(3.7f, -8.2f);
    fbm3P = p_13 * 0.78f;
    let fbm3Sample = fbm3(&fbm3P);
    driftRoll = fbm3Sample;
    fbm3P2 = p_13 * 1.47f + vec2<f32>(driftRoll, -0.71f * driftRoll);
    let fbm3Sample2 = fbm3(&fbm3P2);
    bulk_2 = fbm3Sample2;
    trail = p_13 * vec2<f32>(2.7f, 5.6f) + vec2<f32>(0.73f * bulk_2, 1.25f * driftRoll);
    fbm3P3 = trail;
    let fbm3Sample3 = fbm3(&fbm3P3);
    curls_2 = fbm3Sample3;
    vnoiseP = trail * vec2<f32>(2.7f, 3.8f) + vec2(1.72f * curls_2);
    let vnoiseSample = vnoise(&vnoiseP);
    hairs = vnoiseSample;
    optical_3 = 0.47f * bulk_2 + 0.35f * curls_2 + 0.18f * hairs;
    density_3 = smoothstep(0.33f, 0.67f, optical_3);
    opacity_5 = density_3 * smoothstep(0.002f, 0.16f, (*ray_3)[1u]);
    filament = smoothstep(0.28f, 0.69f, 0.54f * curls_2 + 0.46f * hairs);
    exposure = clamp(0.15f + 0.31f * *side_2 + 0.75f * filament - 0.45f * density_3, 0f, 1f);
    summer = unnamed.uAmbTop * 0.7f + unnamed.uSunCol * (0.14f + 0.26f * exposure);
    purple = vec3<f32>(0.18f, 0.15f, 0.275f);
    rose = vec3<f32>(0.71f, 0.275f, 0.37f);
    apricot = vec3<f32>(1.38f, 0.71f, 0.34f);
    ember = mix(purple, rose, vec3(smoothstep(0.23f, 0.66f, exposure)));
    ember = mix(ember, apricot, vec3(smoothstep(0.51f, 0.89f, exposure + 0.055f * *side_2)));
    let summerValue = mix(summer, ember, vec3(*dusk));
    return vec4<f32>(summerValue.x, summerValue.y, summerValue.z, opacity_5 * (0.67f + 0.25f * *dusk));

}

fn fbm(p_14: ptr<function, vec2<f32>>) -> f32 {
    var a_4: f32;
    var s_1: f32;
    var i_10: i32;
    var vnoiseP: vec2<f32>;
    a_4 = 0.5f;
    s_1 = 0f;
    i_10 = 0i;
    loop {
        if (i_10 < 5i) {
            let a4Value = a_4;
            vnoiseP = *p_14;
            let vnoiseSample = vnoise(&vnoiseP);
            s_1 = s_1 + a4Value * vnoiseSample;
            (*p_14) = mat2x2<f32>(vec2<f32>(1.6f, 1.2f), vec2<f32>(-1.2f, 1.6f)) * *p_14 + vec2<f32>(3.1f, 1.7f);
            a_4 = a_4 * 0.5f;
            continue;
        } else {
            break;
        }
        continuing {
            i_10 = i_10 + 1i;
        }
    }
    return s_1;

}

// A curtain rises from a pleated arc at roughly constant altitude. Distance
// along the line of sight sets the apparent elevation of both its hem and rays.
fn auroralArc(ray_4: ptr<function, vec3<f32>>) -> vec3<f32> {
    var bearing_1: f32;
    var tangent: f32;
    var light_4: vec3<f32>;
    var i_11: i32;
    var farArc: f32;
    var seed_2: f32;
    var a_5: f32;
    var span_1: f32;
    var lean: f32;
    var x_1: f32;
    var bend: f32;
    var fold: f32;
    var range_4: f32;
    var height_1: f32;
    var base_3: f32;
    var h_6: f32;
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
    bearing_1 = atan2((*ray_4)[0u], (*ray_4)[2u] * sign(unnamed.uAurora[0u]));
    tangent = (*ray_4)[1u] / max(0.04f, length((*ray_4).xz));
    light_4 = vec3<f32>(0f, 0f, 0f);
    i_11 = 0i;
    loop {
        if (i_11 < 2i) {
            farArc = f32(i_11);
            seed_2 = farArc * 8.7f;
            a_5 = bearing_1 + mix(0.22f, -0.56f, farArc) + unnamed.uAurora[3u] * 0.17f;
            span_1 = 1f - smoothstep(1.08f, 2f, abs(a_5));
            if (span_1 <= 0f) {
                continue;
            }
            // Field-aligned rays lean together; folds bunch and brighten at the turn.
            lean = 0.13f + 0.28f * sin(a_5 * 1.35f + seed_2);
            x_1 = a_5 + tangent * lean + 0.036f * tangent * tangent * sin(5.1f * a_5 + seed_2) + 0.047f * unnamed.uAurora[1u];
            bend = sin(3.6f * x_1 + seed_2 + 0.23f * unnamed.uAurora[2u]);
            fold = x_1 + 0.23f * bend + 0.062f * sin(9.7f * x_1 + seed_2 + 0.21f * unnamed.uAurora[1u]);
            range_4 = mix(5.05f, 7.9f, farArc) + 1.72f * sin(2.4f * fold + seed_2) + 0.89f * sin(5.7f * fold + 0.69f + seed_2) + 0.51f
                * sin(11.4f * fold + 0.45f * seed_2);
            height_1 = tangent * range_4 + 0.00785f * range_4 * range_4;
            base_3 = 1f + 0.038f * sin(15f * fold + seed_2) + 0.016f * sin(29f * fold + 0.2f * unnamed.uAurora[2u]);
            h_6 = height_1 - base_3;
            let h6Value = h_6;
            let h6Value2 = h_6;
            if ((h6Value < -0.23f) || (h6Value2 > 2.25f)) {
                continue;
            }
            column_1 = fold * 13f + seed_2 + 0.11f * unnamed.uAurora[1u];
            fibres_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(column_1 * 0.068f, 0.37f + seed_2 * 0.053f,
                0.56f + 0.035f * unnamed.uAurora[2u]));
            vnoiseP = vec2<f32>(a_5 * 3.2f + seed_2 + 0.18f * unnamed.uAurora[1u], 2.6f + 0.22f * unnamed.uAurora[2u]);
            let vnoiseSample = vnoise(&vnoiseP);
            activity = vnoiseSample;
            broad = (0.29f + 0.83f * smoothstep(0.23f, 0.73f, fibres_1[1u])) * (0.14f + 1.05f * smoothstep(0.2f, 0.77f, activity));
            fine = textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3<f32>(column_1 * 0.43f, 0.21f + 0.045f * h_6, 0.33f
                + 0.011f * unnamed.uAurora[1u])).x;
            threads_1 = 0.23f + 0.77f * smoothstep(0.18f, 0.82f, 0.69f * fine + 0.31f * fibres_1[2u]);
            hem = smoothstep(-0.1f, 0.072f, h_6);
            rise_1 = max(h_6, 0f);
            crest = exp2(-rise_1 * (3.3f + 2.8f * fibres_1[1u]));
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
            i_11 = i_11 + 1i;
        }
    }
    return ((light_4*abs(unnamed.uAurora[0u]))*smoothstep(0.008f, 0.075f, (*ray_4)[1u]));

}

fn galacticLight(p_15: ptr<function, vec3<f32>>) -> vec3<f32> {
    var bulge: f32;
    var arm: f32;
    var bankNoiseP: vec3<f32>;
    var veil_2: f32;
    var bankNoiseP2: vec3<f32>;
    var wisps: f32;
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
    bulge = smoothstep(-0.28f, 0.98f, dot((*p_15).xy, vec2<f32>(0.9465824f, 0.3224621f)));
    bankNoiseP = *p_15 * 3.2f + vec3(0.37f);
    let bankNoiseSample = bankNoise(&bankNoiseP);
    arm = bankNoiseSample;
    bankNoiseP2 = (*p_15).yzx * 11.3f + vec3(arm * 1.34f);
    let bankNoiseSample2 = bankNoise(&bankNoiseP2);
    veil_2 = bankNoiseSample2;
    bankNoiseP3 = (*p_15).zxy * 34.7f + vec3(veil_2 * 1.43f);
    let bankNoiseSample3 = bankNoise(&bankNoiseP3);
    wisps = bankNoiseSample3;
    lat = (*p_15)[2u] + 0.055f * (arm - 0.5f) + 0.019f * (veil_2 - 0.5f);
    broad_1 = exp(-lat * lat / mix(0.009f, 0.033f, bulge));
    if (broad_1 < 0.002f) {
        return vec3<f32>(0f, 0f, 0f);
    }
    spine = exp(-lat * lat / mix(0.002f, 0.0078f, bulge));
    bankNoiseP4 = (*p_15).yzx * 88f + vec3(1.63f * wisps);
    let bankNoiseSample4 = bankNoise(&bankNoiseP4);
    fine_1 = bankNoiseSample4;
    grain_1 = textureSample(uCloudNoise_image, uCloudNoise_sampler, *p_15 * 9.6f + vec3(0.19f)).x;
    lane_2 = lat + 0.071f * (veil_2 - 0.52f) + 0.036f * (wisps - 0.47f);
    rift = exp(-lane_2 * lane_2 / 0.00036f) * (0.19f + 0.45f * veil_2);
    fork = lane_2 - 0.037f * bulge - 0.039f * (arm - 0.45f);
    rift = max(rift, exp(-fork * fork / 0.00013f) * (0.13f + 0.4f * wisps) * bulge);
    clumps = smoothstep(0.22f, 0.79f, 0.24f * veil_2 + 0.35f * wisps + 0.41f * fine_1);
    haze_2 = vec3<f32>(0.012f, 0.019f, 0.032f) * broad_1 * (0.3f + 0.7f * arm);
    stars = mix(vec3<f32>(0.03f, 0.04f, 0.066f), vec3<f32>(0.074f, 0.067f, 0.059f), vec3(bulge)) * spine * (0.18f + 0.91f * clumps);
    dusting = smoothstep(0.65f, 0.91f, grain_1) * broad_1 * (0.17f + 0.83f * clumps);
    return ((((haze_2+stars)+(vec3<f32>(0.024f, 0.032f, 0.045f)*dusting))*(0.48f+(0.67f*bulge)))*(1f-rift));

}

fn starField(d_8: ptr<function, vec3<f32>>, pixelAngle: ptr<function, f32>, band_1: ptr<function, f32>, altitude_3: ptr<function, f32>) -> vec3<f32> {
    var latitude: f32;
    var lon: f32;
    var col_2: vec3<f32>;
    var i_12: i32;
    var rows: f32;
    var latitudeRowCount: f32;
    var row: f32;
    var phi: f32;
    var columns: f32;
    var cell_3: vec2<f32>;
    var mag: f32;
    var hash12P: vec2<f32>;
    var threshold_3: f32;
    var localBRankThreshold: f32;
    var localBandRankThreshold: f32;
    var rank: f32;
    var center_1: vec2<f32>;
    var hash12P2: vec2<f32>;
    var hash12P3: vec2<f32>;
    var delta_1: vec2<f32>;
    var radius_2: f32;
    var localDAngularRadius: f32;
    var variance: f32;
    var rr: f32;
    var core_1: f32;
    var glow: f32;
    var flux: f32;
    var localSourceFlux: f32;
    var warm: f32;
    var hash12P4: vec2<f32>;
    var tint: vec3<f32>;
    var twinkle: f32;
    // Approximately equal-area cells on the sphere give each star a fixed
    // direction. Integrating its angular footprint keeps tiny stars stable at sea.
    latitude = asin(clamp((*d_8)[1u], -1f, 1f));
    lon = fract(atan2((*d_8)[0u], (*d_8)[2u]) / 6.2831855f + 0.5f);
    col_2 = vec3<f32>(0f, 0f, 0f);
    i_12 = 0i;
    loop {
        if (i_12 < 3i) {
            if (i_12 == 0i) {
                latitudeRowCount = 29f;
            } else {
                latitudeRowCount = select(133f, 66f, (i_12 == 1i));
            }
            rows = latitudeRowCount;
            row = clamp(floor((latitude / 3.1415927f + 0.5f) * rows), 0f, rows - 1f);
            phi = ((row + 0.5f) / rows - 0.5f) * 3.1415927f;
            columns = max(1f, floor(2f * rows * cos(phi) + 0.5f));
            cell_3 = vec2<f32>(floor(lon * columns), row + f32(i_12) * 179f);
            hash12P = cell_3 + vec2<f32>(11f, 31f);
            let hash12Sample = hash12(&hash12P);
            mag = hash12Sample;
            if (i_12 == 0i) {
                localBRankThreshold = 0.862f;
            } else {
                if (i_12 == 1i) {
                    localBandRankThreshold = 0.886f - 0.024f * *band_1;
                } else {
                    localBandRankThreshold = 0.931f - 0.088f * *band_1;
                }
                localBRankThreshold = localBandRankThreshold;
            }
            threshold_3 = localBRankThreshold;
            if (mag <= threshold_3) {
                continue;
            }
            rank = (mag - threshold_3) / (1f - threshold_3);
            hash12P2 = cell_3 + vec2(4.31f);
            let hash12Sample2 = hash12(&hash12P2);
            hash12P3 = cell_3 + vec2(74.67f);
            let hash12Sample3 = hash12(&hash12P3);
            center_1 = vec2(0.15f) + vec2<f32>(hash12Sample2, hash12Sample3) * 0.7f;
            delta_1 = vec2<f32>(fract(lon * columns) - center_1[0u], (latitude / 3.1415927f + 0.5f) * rows - row - center_1[1u]);
            delta_1 = delta_1 * vec2<f32>(6.2831855f * cos(phi) / columns, 3.1415927f / rows);
            if (i_12 == 0i) {
                localDAngularRadius = 0.00085f;
            } else {
                localDAngularRadius = select(0.00036f, 0.00053f, (i_12 == 1i));
            }
            radius_2 = localDAngularRadius * (0.65f + 0.55f * rank);
            variance = radius_2 * radius_2 + 0.27f * *pixelAngle * *pixelAngle;
            rr = dot(delta_1, delta_1);
            core_1 = exp(-0.5f * rr / variance);
            glow = exp(-0.074f * rr / variance);
            if (i_12 == 0i) {
                localSourceFlux = 5.6f;
            } else {
                localSourceFlux = select(1.05f, 2.15f, (i_12 == 1i));
            }
            flux = localSourceFlux * (0.12f + 0.88f * rank * rank) * radius_2 * radius_2 / variance;
            hash12P4 = cell_3 + vec2(38f);
            let hash12Sample4 = hash12(&hash12P4);
            warm = hash12Sample4;
            tint = mix(vec3<f32>(0.78f, 0.87f, 1f), vec3<f32>(1f, 0.85f, 0.71f), vec3(smoothstep(0.42f, 0.9f, warm)));
            tint = mix(tint, vec3<f32>(1f, 0.68f, 0.47f), vec3(smoothstep(0.94f, 0.99f, warm)));
            twinkle = 1f + (0.036f + 0.12f * (1f - *altitude_3)) * sin(unnamed.uTime * (1.2f + warm * 2.1f) + mag * 109f);
            col_2 = col_2 + tint * twinkle * flux * (core_1 + 0.023f * rank * glow);
            continue;
        } else {
            break;
        }
        continuing {
            i_12 = i_12 + 1i;
        }
    }
    return col_2;

}

fn celestialRay(d_9: ptr<function, vec3<f32>>) -> vec3<f32> {
    var eq: vec3<f32>;
    // Express the local line of sight in the equatorial frame. Its positive Z
    // axis is due north on the horizon at the equator, overhead at the north pole.
    eq = vec3<f32>((*d_9)[0u], unnamed.uStarFrame[3u] * (*d_9)[1u] - unnamed.uStarFrame[2u] * (*d_9)[2u], unnamed.uStarFrame[2u]
        * (*d_9)[1u] + unnamed.uStarFrame[3u] * (*d_9)[2u]);
    return vec3<f32>(eq[0u] * unnamed.uStarFrame[0u] - eq[1u] * unnamed.uStarFrame[1u], eq[0u] * unnamed.uStarFrame[1u] + eq[1u]
        * unnamed.uStarFrame[0u], eq[2u]);

}

fn skyCol(d_10: ptr<function, vec3<f32>>, withSun: ptr<function, bool>, withClouds: ptr<function, bool>) -> vec3<f32> {
    var y_4: f32;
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
    var facing_3: f32;
    var mt: vec3<f32>;
    var mb: vec3<f32>;
    var mp: vec2<f32>;
    var r_1: f32;
    var aa: f32;
    var disc: f32;
    var face_2: f32;
    var terrain: vec2<f32>;
    var fbm3P: vec2<f32>;
    var west: vec2<f32>;
    var east: vec2<f32>;
    var seas: f32;
    var rocks: f32;
    var fbm3P2: vec2<f32>;
    var surface_2: f32;
    var disk: f32;
    var celestial: vec3<f32>;
    var celestialRayD: vec3<f32>;
    var pole: vec3<f32>;
    var east_1: vec3<f32>;
    var gal: vec3<f32>;
    var close: f32;
    var visible_1: f32;
    var band_2: f32;
    var pixelAngle_1: f32;
    var localSunDiskPixelAngle: f32;
    var starFieldD: vec3<f32>;
    var starFieldPixelAngle: f32;
    var starFieldBand: f32;
    var starFieldAltitude: f32;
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
    var underside_1: vec3<f32>;
    var rim_5: vec3<f32>;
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
    var phase_2: f32;
    var origin: vec3<f32>;
    var q_5: vec3<f32>;
    var curl_1: f32;
    var bankCloudShapeP: vec3<f32>;
    var cloud_3: f32;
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
    var rim_6: f32;
    var bankCloudShapeP6: vec3<f32>;
    var turbulent: f32;
    var scallop: f32;
    var underside_2: vec3<f32>;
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
    var p_16: vec3<f32>;
    var core_2: f32;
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
    var thickness_1: f32;
    var lightPath: f32;
    var bankNoiseP5: vec3<f32>;
    var erosionLight: f32;
    var bankNoiseP6: vec3<f32>;
    var downlight: f32;
    var slope_2: f32;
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
    var facing_4: vec3<f32>;
    var scud_2: vec3<f32>;
    var curlFront: f32;
    var bankCloudShapeP8: vec3<f32>;
    var front_2: f32;
    var bankCloudShapeP9: vec3<f32>;
    var spall: f32;
    var bankNoiseP7: vec3<f32>;
    var tuft_3: f32;
    var mass_5: f32;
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
    var shade_4: f32;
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
    var coast: f32;
    var bankHorizonD: vec3<f32>;
    var conditionAStarsEnabled: bool;
    var conditionCAuroraEnabled: bool;
    var conditionCirrusEnabled: bool;
    var conditionERegionalCirrusByDay: bool;
    var conditionFRegionalTowersByDay: bool;
    var conditionGSquallLeavesFairSky: bool;
    var conditionHStratusLeavesFairSky: bool;
    var conditionStratusEnabled: bool;
    var condition_squallEnabled: bool;
    var conditionBCoastalBankVisible: bool;
    y_4 = (*d_10)[1u];
    yc = max(y_4, 0f);
    sd_1 = dot(*d_10, unnamed.uSunDir);
    sdp = max(sd_1, 0f);
    hz2_ = normalize((*d_10).xz + vec2(0.00001f));
    sz2_ = normalize(unnamed.uSunDir.xz + vec2(0.00001f));
    side_3 = clamp(dot(hz2_, sz2_) * 0.5f + 0.5f, 0f, 1f);
    hor = mix(unnamed.uHorAnti, unnamed.uHorizon, vec3(pow(side_3, 1.6f)));
    col_3 = mix(unnamed.uZenith, hor, vec3(exp(-yc * mix(6.2f, 8f, 1f - side_3))));
    col_3 = col_3 + hor * 0.12f * exp(-yc * 25f);
    hb = 0.55f + 0.45f * exp(-yc * 3f);
    col_3 = col_3 + unnamed.uGlowCol * (0.024f * sdp * sdp + 0.18f * pow(sdp, 9f) + 1.1f * pow(sdp, 95f)) * hb;
    regionalWeather = (1f - unnamed.uSquall[0u]) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
    // As the sun sets, the Earth's shadow climbs the opposite horizon. The
    // narrow rose belt above it is still lit while the lower air is in shade.
    shadowPhase = smoothstep(-0.17f, -0.083f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.005f, 0.071f, unnamed.uSunDir[1u]));
    antisolar = shadowPhase * smoothstep(0.28f, 0.94f, 1f - side_3) * regionalWeather * (1f - unnamed.uCoastalBank[2u]);
    shadowEdge = 0.021f + 0.98f * max(0f, -unnamed.uSunDir[1u]);
    shadow = 1f - smoothstep(shadowEdge - 0.032f, shadowEdge + 0.052f, yc);
    shadedAir = unnamed.uZenith * vec3<f32>(0.64f, 0.82f, 1.06f) + unnamed.uHorAnti * 0.13f;
    col_3 = mix(col_3, shadedAir, vec3(0.69f * antisolar * shadow));
    belt = (yc - shadowEdge - 0.067f) / 0.079f;
    beltLight = min(0.24f, dot(unnamed.uHorizon, vec3<f32>(0.24f, 0.62f, 0.14f)));
    col_3 = col_3 + vec3<f32>(0.28f, 0.092f, 0.128f) * beltLight * antisolar * exp(-belt * belt);
    region = unnamed.uSeaRegion.xyz * regionalWeather;
    solarDay = smoothstep(-0.15f, -0.025f, unnamed.uSunDir[1u]);
    sunset = solarDay * (1f - smoothstep(0.12f, 0.36f, unnamed.uSunDir[1u])) * smoothstep(-0.34f, 0.37f, unnamed.uSunDir[0u]);
    md = dot(*d_10, unnamed.uMoonDir);
    if (unnamed.uMoonDisk[0u] > 0f) {
        facing_3 = clamp(dot(hz2_, normalize(unnamed.uMoonDir.xz)), 0f, 1f);
        col_3 = col_3 * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.19f, 0.29f, 0.24f), vec3<f32>(1.32f, 1.32f, 1.32f), vec3(facing_3
            * facing_3)), vec3(unnamed.uNight * smoothstep(0f, 0.18f, unnamed.uMoonDisk[0u])));
        let withSunValue = *withSun;
        let mdValue = md;
        if (withSunValue && (mdValue > 0.99978f)) {
            mt = normalize(cross(unnamed.uMoonDir, vec3<f32>(0f, 1f, 0f)));
            mb = cross(mt, unnamed.uMoonDir);
            mp = vec2<f32>(dot(*d_10, mt), dot(*d_10, mb)) / vec2(0.0134f);
            r_1 = length(mp);
            aa = clamp(unnamed.uPixAngle / 0.0134f, 0.015f, 0.32f);
            disc = 1f - smoothstep(1f - aa, 1f + aa, r_1);
            face_2 = sqrt(max(0f, 1f - r_1 * r_1));
            let mpValue = mp;
            fbm3P = mp * 7f + vec2(2.3f);
            let fbm3Sample = fbm3(&fbm3P);
            terrain = mpValue + vec2<f32>(0.07f * fbm3Sample, 0.035f * (1f - face_2));
            west = (terrain + vec2<f32>(0.36f, -0.2f)) * vec2<f32>(2.7f, 2.4f);
            east = (terrain - vec2<f32>(0.25f, 0.04f)) * vec2<f32>(3.6f, 3f);
            seas = clamp(exp(-dot(west, west)) + 0.85f * exp(-dot(east, east)), 0f, 1f);
            fbm3P2 = mp * 12f + vec2(face_2 * 1.7f);
            let fbm3Sample2 = fbm3(&fbm3P2);
            rocks = fbm3Sample2;
            surface_2 = (0.86f - 0.49f * seas + 0.17f * (rocks - 0.45f)) * (0.54f + 0.46f * face_2);
            col_3 = col_3 + unnamed.uMoonDisk * surface_2 * disc;
        }
        col_3 = col_3 + unnamed.uMoonCol * (0.65f * pow(max(md, 0f), 1650f) + 0.16f * pow(max(md, 0f), 126f));
    }
    if *withSun {
        disk = smoothstep(0.99985f, 0.99993f, sd_1);
        col_3 = col_3 + unnamed.uSunDisk * disk;
    }
    let withCloudsValue = *withClouds;
    conditionAStarsEnabled = withCloudsValue;
    if withCloudsValue {
        conditionAStarsEnabled = (unnamed.uStars > 0.001f);
    }
    let phaseATestStarsEnabled = conditionAStarsEnabled;
    let y4Value = y_4;
    let mdValue2 = md;
    if ((phaseATestStarsEnabled && (y4Value > 0f)) && (mdValue2 < 0.99984f)) {
        celestialRayD = *d_10;
        let celestialRaySample = celestialRay(&celestialRayD);
        celestial = celestialRaySample;
        pole = vec3<f32>(0.8216759f, 0.55112404f, 0.14529635f);
        east_1 = normalize(cross(pole, vec3<f32>(0f, 1f, 0f)));
        gal = vec3<f32>(dot(celestial, east_1), dot(celestial, cross(east_1, pole)), dot(celestial, pole));
        close = pow(max(0f, md), 14f) * smoothstep(0.001f, 0.04f, unnamed.uMoonCol[0u]);
        visible_1 = unnamed.uStars * (1f - 0.91f * close) * smoothstep(0.005f, 0.22f, y_4);
        band_2 = exp(-gal[2u] * gal[2u] / 0.023f);
        if *withSun {
            localSunDiskPixelAngle = unnamed.uPixAngle;
        } else {
            localSunDiskPixelAngle = 0.0123f;
        }
        pixelAngle_1 = localSunDiskPixelAngle;
        starFieldD = celestial;
        starFieldPixelAngle = pixelAngle_1;
        starFieldBand = band_2;
        starFieldAltitude = y_4;
        let starFieldSample = starField(&starFieldD, &starFieldPixelAngle, &starFieldBand, &starFieldAltitude);
        col_3 = col_3 + starFieldSample * visible_1 * (1f + 0.23f * region[2u]);
        galacticLightP = gal;
        let galacticLightSample = galacticLight(&galacticLightP);
        col_3 = col_3 + galacticLightSample * visible_1 * (0.71f + 1.34f * region[2u]);
    }
    let withCloudsValue2 = *withClouds;
    conditionCAuroraEnabled = withCloudsValue2;
    if withCloudsValue2 {
        conditionCAuroraEnabled = (abs(unnamed.uAurora[0u]) > 0.0001f);
    }
    let phaseBTestAuroraEnabled = conditionCAuroraEnabled;
    let y4Value2 = y_4;
    if (phaseBTestAuroraEnabled && (y4Value2 > 0.008f)) {
        auroralArcRay = *d_10;
        let auroralArcSample = auroralArc(&auroralArcRay);
        col_3 = col_3 + auroralArcSample;
    }
    let withCloudsValue3 = *withClouds;
    let y4Value3 = y_4;
    let sampleCloudsAboveHorizon = (withCloudsValue3 && (y4Value3 > 0f));
    conditionCirrusEnabled = sampleCloudsAboveHorizon;
    if sampleCloudsAboveHorizon {
        conditionCirrusEnabled = (unnamed.uCirrus > 0.001f);
    }
    if conditionCirrusEnabled {
        cp = (*d_10).xz / vec2(y_4 + 0.12f);
        cp = mat2x2<f32>(vec2<f32>(0.8f, 0.6f), vec2<f32>(-0.6f, 0.8f)) * cp;
        cp = cp * vec2<f32>(0.25f, 1.8f);
        fbmP = cp * 0.5f - unnamed.uCloudOff * 0.35f + vec2<f32>(7f, 7f);
        let fbmSample = fbm(&fbmP);
        cn = fbmSample;
        ci = smoothstep(0.48f, 0.85f, cn) * unnamed.uCirrus * smoothstep(0f, 0.15f, y_4);
        cc = unnamed.uGlowCol * (0.5f + 1.2f * pow(sdp, 3f)) + unnamed.uZenith * 0.6f + unnamed.uSunCol * 0.15f;
        col_3 = mix(col_3, cc, vec3(ci * 0.7f));
        clearSun = clearSun * (1f - ci * 0.45f);
    }
    regionalDay = solarDay * (1f - unnamed.uNight);
    let withCloudsValue4 = *withClouds;
    conditionERegionalCirrusByDay = withCloudsValue4;
    if withCloudsValue4 {
        conditionERegionalCirrusByDay = ((region[1u] * regionalDay) > 0.001f);
    }
    let phaseCTestRegionalCirrusByDay = conditionERegionalCirrusByDay;
    let y4Value4 = y_4;
    if (phaseCTestRegionalCirrusByDay && (y4Value4 > 0f)) {
        upper_4 = smoothstep(0.026f, 0.4f, y_4) * (0.75f - 0.35f * pow(sdp, 12f));
        col_3 = mix(col_3, vec3<f32>(0.168f, 0.147f, 0.292f), vec3(region[1u] * sunset * upper_4));
        anvilCirrusRay = *d_10;
        anvilCirrusDusk = sunset;
        anvilCirrusSide = side_3;
        let anvilCirrusSample = anvilCirrus(&anvilCirrusRay, &anvilCirrusDusk, &anvilCirrusSide);
        high_2 = anvilCirrusSample;
        weight_1 = region[1u] * regionalDay * high_2[3u];
        col_3 = mix(col_3, high_2.xyz, vec3(weight_1));
        clearSun = clearSun * (1f - weight_1 * 0.71f);
    }
    let withCloudsValue5 = *withClouds;
    conditionFRegionalTowersByDay = withCloudsValue5;
    if withCloudsValue5 {
        conditionFRegionalTowersByDay = ((region[0u] * regionalDay) > 0.001f);
    }
    let phaseDTestRegionalTowersByDay = conditionFRegionalTowersByDay;
    let y4Value5 = y_4;
    let y4Value6 = y_4;
    if ((phaseDTestRegionalTowersByDay && (y4Value5 > 0f)) && (y4Value6 < 0.88f)) {
        mirrorCumulusRay = *d_10;
        let mirrorCumulusSample = mirrorCumulus(&mirrorCumulusRay);
        towers = mirrorCumulusSample;
        weight_2 = region[0u] * regionalDay * towers[3u] * smoothstep(0.002f, 0.046f, y_4);
        col_3 = mix(col_3, towers.xyz, vec3(weight_2));
        clearSun = clearSun * (1f - weight_2 * 0.88f);
    }
    fairCover_1 = 0f;
    rainWater_1 = 0f;
    twilightRolls = smoothstep(-0.11f, -0.035f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.12f, 0.31f, unnamed.uSunDir[1u])) * (1f
        - smoothstep(0.32f, 0.65f, unnamed.uSkyFog)) * (1f - smoothstep(0.04f, 0.28f, unnamed.uCoastalBank[2u])) * (1f
        - unnamed.uStratus) * (1f - unnamed.uSquall[0u]);
    let withCloudsValue6 = *withClouds;
    conditionGSquallLeavesFairSky = withCloudsValue6;
    if withCloudsValue6 {
        conditionGSquallLeavesFairSky = (unnamed.uSquall[0u] < 0.999f);
    }
    let phase_testSquallLeavesFairSky = conditionGSquallLeavesFairSky;
    conditionHStratusLeavesFairSky = phase_testSquallLeavesFairSky;
    if phase_testSquallLeavesFairSky {
        conditionHStratusLeavesFairSky = (unnamed.uStratus < 0.999f);
    }
    let phaseETestStratusLeavesFairSky = conditionHStratusLeavesFairSky;
    let y4Value7 = y_4;
    if (phaseETestStratusLeavesFairSky && (y4Value7 > 0f)) {
        twilightRolls = twilightRolls * (1f - region[1u] * sunset);
        fair = vec4<f32>(0f, 0f, 0f, 0f);
        rolls_2 = vec4<f32>(0f, 0f, 0f, 0f);
        if (twilightRolls < 0.999f) {
            cloudLayerD = *d_10;
            let cloudLayerSample = cloudLayer(&cloudLayerD);
            fair = cloudLayerSample;
        }
        if (twilightRolls > 0.001f) {
            rollCloudsD = *d_10;
            rollCloudsOvercast = 0f;
            let rollCloudsSample = rollClouds(&rollCloudsD, &rollCloudsOvercast);
            rolls_2 = rollCloudsSample;
        }
        fair[3u] = fair[3u] * (1f - region[0u] * regionalDay * (0.7f - 0.28f * smoothstep(0.34f, 0.74f, y_4)));
        fair[3u] = fair[3u] * (1f - region[2u] * unnamed.uNight * (0.81f - 0.61f * smoothstep(0.49f, 0.95f, fair[3u])));
        if ((region[1u] * sunset) > 0.001f) {
            value = clamp(dot(fair.xyz, vec3<f32>(0.25f, 0.57f, 0.18f)), 0f, 1f);
            lit_4 = clamp(value * (0.72f + 0.51f * side_3) + 0.1f * side_3, 0f, 1f);
            underside_1 = mix(vec3<f32>(0.19f, 0.16f, 0.28f), vec3<f32>(0.63f, 0.3f, 0.41f), vec3(smoothstep(0.16f, 0.65f, lit_4)));
            rim_5 = mix(underside_1, vec3<f32>(1.39f, 0.69f, 0.34f), vec3(smoothstep(0.51f, 0.91f, lit_4)));
            let fairComponents = mix(fair.xyz, rim_5, vec3(region[1u] * sunset * 0.84f));
            fair[0u] = fairComponents.x;
            fair[1u] = fairComponents.y;
            fair[2u] = fairComponents.z;
        }
        fairCover_1 = mix(fair[3u], rolls_2[3u], twilightRolls);
        col_3 = col_3 * (1f - fairCover_1) + mix(fair.xyz * fair[3u], rolls_2.xyz * rolls_2[3u], vec3(twilightRolls));
        clearSun = clearSun * (1f - fairCover_1);
    }
    if *withClouds {
        offshoreViewD = *d_10;
        offshoreViewRange = 32000f;
        offshoreViewFairCover = fairCover_1;
        offshoreViewCol = col_3;
        offshoreViewWater = rainWater_1;
        offshoreView((&offshoreViewD), (&offshoreViewRange), (&offshoreViewFairCover), (&offshoreViewCol), (&offshoreViewWater));
        col_3 = offshoreViewCol;
        rainWater_1 = offshoreViewWater;
    }
    let withCloudsValue7 = *withClouds;
    conditionStratusEnabled = withCloudsValue7;
    if withCloudsValue7 {
        conditionStratusEnabled = (unnamed.uStratus > 0.001f);
    }
    let phaseFTestStratusEnabled = conditionStratusEnabled;
    let y4Value8 = y_4;
    if (phaseFTestStratusEnabled && (y4Value8 > -0.015f)) {
        broken = smoothstep(-0.11f, -0.03f, unnamed.uSunDir[1u]) * (1f - smoothstep(0.36f, 0.64f, unnamed.uSunDir[1u]));
        c_1 = vec4<f32>(0f, 0f, 0f, 0f);
        if (broken < 0.999f) {
            stratusDeckD = *d_10;
            let stratusDeckSample = stratusDeck(&stratusDeckD);
            c_1 = stratusDeckSample;
        }
        if (broken > 0.001f) {
            let c1Value = c_1;
            rollCloudsD2 = *d_10;
            rollCloudsOvercast2 = 1f;
            let rollCloudsSample2 = rollClouds(&rollCloudsD2, &rollCloudsOvercast2);
            c_1 = mix(c1Value, rollCloudsSample2, vec4(broken));
        }
        cover_1 = c_1[3u] * unnamed.uStratus;
        col_3 = mix(col_3, c_1.xyz, vec3(cover_1));
        clearSun = clearSun * (1f - cover_1);
        rainWater_1 = rainWater_1 * (1f - cover_1);
    }
    let withCloudsValue8 = *withClouds;
    condition_squallEnabled = withCloudsValue8;
    if withCloudsValue8 {
        condition_squallEnabled = (unnamed.uSquall[0u] > 0.001f);
    }
    let phaseTestSquallEnabled = condition_squallEnabled;
    let y4Value9 = y_4;
    if (phaseTestSquallEnabled && (y4Value9 > -0.025f)) {
        rainDeckD = *d_10;
        rainDeckStopAt = 32000f;
        let rainDeckSample = rainDeck(&rainDeckD, &rainDeckStopAt);
        c_2 = rainDeckSample;
        k_2 = unnamed.uSquall[0u] * smoothstep(-0.025f, 0.012f, y_4);
        col_3 = mix(col_3, c_2.xyz, vec3(k_2));
        clearSun = mix(clearSun, c_2[3u], k_2);
        rainWater_1 = rainWater_1 * (1f - k_2);
    }
    if *withClouds {
        showerBowSd = sd_1;
        showerBowY = y_4;
        showerBowRainWater = rainWater_1;
        let showerBowSample = showerBow(&showerBowSd, &showerBowY, &showerBowRainWater);
        col_3 = col_3 + showerBowSample;
    }
    // fog toward horizon
    fh = unnamed.uSkyFog * exp(-yc * mix(10f, 2.5f, unnamed.uSkyFog)) * (1f - 0.79f * unnamed.uSquall[0u]);
    // Broad forward scattering makes the seaward veil lighter toward its source
    // while dense low fog still erases the horizon in either direction.
    fogPhase = mix(pow(sdp, 4f), pow(max(md, 0f), 4f), unnamed.uNight);
    fogLight = unnamed.uFogCol + (unnamed.uSunCol + unnamed.uMoonCol) * fogPhase * 0.29f;
    col_3 = mix(col_3, fogLight, vec3(clamp(fh, 0f, 1f)));
    let uPineDawnValue = unnamed.uPineDawn;
    let sdpValue = sdp;
    if ((uPineDawnValue > 0.001f) && (sdpValue > 0.6f)) {
        phase_2 = 0.34f * pow(sdp, 9f) + 1.12f * pow(sdp, 49f);
        col_3 = col_3 + unnamed.uSunCol * unnamed.uPineDawn * vec3<f32>(1.43f, 0.47f, 0.085f) * phase_2 * exp(-max(0f, yc - 0.055f)
            * 5f) * mix(0.52f, 1f, clearSun);
    }
    let withCloudsValue9 = *withClouds;
    conditionBCoastalBankVisible = withCloudsValue9;
    if withCloudsValue9 {
        conditionBCoastalBankVisible = ((unnamed.uCoastalBank[2u] * (1f - unnamed.uSquall[0u])) > 0.002f);
    }
    let phase_testCoastalBankVisible = conditionBCoastalBankVisible;
    let y4Value10 = y_4;
    if (phase_testCoastalBankVisible && (y4Value10 > -0.014f)) {
        // Two weak seams in the coastal front admit light from above. Both are
        // fixed to the weather cell; their whorled edges advect independently.
        origin = vec3<f32>(-unnamed.uCoastalBank[0u], 0f, -unnamed.uCoastalBank[1u]);
        q_5 = (origin + *d_10 * 1430f) * 0.0048f - vec3<f32>(unnamed.uCloudOff[0u], 0f, unnamed.uCloudOff[1u]) * 0.57f;
        bankCloudShapeP = q_5 * 0.67f + vec3<f32>(6f, 2f, -0.6f);
        let bankCloudShapeSample = bankCloudShape(&bankCloudShapeP);
        curl_1 = bankCloudShapeSample;
        q_5 = q_5 + vec3<f32>(1.02f, -0.79f, 0.71f) * curl_1;
        bankCloudShapeP2 = q_5;
        let bankCloudShapeSample2 = bankCloudShape(&bankCloudShapeP2);
        cloud_3 = bankCloudShapeSample2;
        nearQ = (origin + *d_10 * 1030f) * 0.0097f + vec3<f32>(3.7f, 1f, -0.8f) + vec3<f32>(0.63f, -0.91f, 0.52f) * curl_1;
        bankCloudShapeP3 = nearQ;
        let bankCloudShapeSample3 = bankCloudShape(&bankCloudShapeP3);
        near = bankCloudShapeSample3;
        bankCloudShapeP4 = q_5 * 4.9f + vec3<f32>(near * 2.7f, -cloud_3 * 2.1f, curl_1 * 1.84f);
        let bankCloudShapeSample4 = bankCloudShape(&bankCloudShapeP4);
        fold_1 = bankCloudShapeSample4;
        bankNoiseP = q_5 * 36f + vec3<f32>(near, -curl_1, fold_1) * 4.3f;
        let bankNoiseSample = bankNoise(&bankNoiseP);
        grit = bankNoiseSample;
        bankCloudShapeP5 = q_5 * 1.43f + vec3<f32>(-6.1f, 8.3f, 2.4f) + vec3<f32>(fold_1, -curl_1, near) * 0.86f;
        let bankCloudShapeSample5 = bankCloudShape(&bankCloudShapeP5);
        farCloud = bankCloudShapeSample5;
        clump = 0.61f * cloud_3 + 0.27f * near + 0.12f * fold_1;
        // The inner shelf catches light along two eroded breaks in the offshore front.
        inner = 1f - smoothstep(735f, 846f, length(unnamed.uCoastalBank.xy));
        west_1 = normalize(vec3<f32>(unnamed.uCoastalBank[0u] + mix(-248f, -172f, inner), 170f, unnamed.uCoastalBank[1u] + mix(90f,
            186f, inner)));
        reach_1 = unnamed.uCoastalBank[3u];
        east_2 = normalize(vec3<f32>(unnamed.uCoastalBank[0u] - mix(7f, 230f, reach_1), mix(275f, 258f, reach_1),
            unnamed.uCoastalBank[1u] + mix(-97f, 135f, reach_1)));
        wr = normalize(vec3<f32>(-west_1[2u], 0f, west_1[0u]));
        er = normalize(vec3<f32>(-east_2[2u], 0f, east_2[0u]));
        w = vec2<f32>(dot(*d_10, wr), dot(*d_10, normalize(cross(wr, west_1))));
        e = vec2<f32>(dot(*d_10, er), dot(*d_10, normalize(cross(er, east_2))));
        w = vec2<f32>(w[0u] / mix(0.103f, 0.089f, inner), (w[1u] - mix(0.55f, -0.41f, inner) * w[0u]) / mix(0.037f, 0.043f, inner));
        e = vec2<f32>(e[0u] / mix(0.111f, 0.141f, reach_1), (e[1u] - mix(0.63f, 0.31f, reach_1) * e[0u]) / mix(0.046f, 0.08f, reach_1));
        western = exp(-dot(w, w));
        eastern = exp(-dot(e, e));
        rift_1 = max(0.81f * western, eastern);
        ragged_1 = (0.6f - near) * 0.12f + (fold_1 - 0.5f) * 0.17f + (grit - 0.5f) * 0.029f;
        depth_1 = clump - 0.47f - 0.087f * rift_1 - 0.119f * eastern + ragged_1;
        density_4 = smoothstep(-0.035f, 0.085f, depth_1);
        aperture = 1f - smoothstep(-0.085f, 0.035f, depth_1);
        bankCloudShapeP6 = q_5 + vec3<f32>(-0.19f, 0.2f, 0.07f);
        let bankCloudShapeSample6 = bankCloudShape(&bankCloudShapeP6);
        rim_6 = clamp(6.6f * (bankCloudShapeSample6 - cloud_3), -0.66f, 0.82f);
        turbulent = abs(fold_1 - 0.52f) * 2.2f + abs(grit - 0.53f) * 0.22f;
        scallop = smoothstep(-0.125f, -0.017f, depth_1) * (1f - smoothstep(-0.017f, 0.095f, depth_1));
        underside_2 = mix(unnamed.uFogCol * 0.5f, mix(unnamed.uFogCol * 0.27f, unnamed.uZenith * 0.28f, vec3(0.55f)), vec3(density_4))
            * (0.62f + 0.62f * (near + 0.28f * fold_1) + 0.85f * rim_6);
        filtered = unnamed.uFogCol * (0.75f + 0.4f * turbulent + 0.7f * rim_6 + 1.14f * (farCloud - 0.36f));
        bed = mix(underside_2, filtered, vec3(aperture * 0.72f));
        silver_3 = unnamed.uFogCol * mix(vec3<f32>(0.96f, 1f, 1.01f), vec3<f32>(1.72f, 1.16f, 0.64f), vec3(reach_1)) + unnamed.uSunCol
            * 0.024f;
        farDepth = 0.65f * farCloud + 0.35f * fold_1 + 0.12f * (grit - 0.5f);
        skylight = 1f - smoothstep(0.255f, 0.536f, farDepth);
        turrets = smoothstep(0.05f, 0.51f, 1.77f * (near - farCloud) + 0.3f * rim_6 + turbulent * 0.67f);
        lee_1 = smoothstep(0.1f, 0.39f, (*d_10)[1u]) * (1f - smoothstep(0.1f, 0.32f, dot(*d_10, wr)));
        bed = bed * mix(0.78f, 0.52f, lee_1);
        // The opaque roof slopes down from the inland side. Its seams are finer
        // where the offshore opening catches their recessed, wind-frayed edges.
        roof = (1f - smoothstep(-0.76f, 0.46f, w[0u] + 0.32f * (fold_1 - 0.5f))) * smoothstep(-1.2f, 0.6f, w[1u]);
        bed = bed * (1f - inner * roof * 0.33f);
        // Thin, wind-torn skin on the dark western shelf. Through gaps in its
        // near surface, skylight reaches the more distant rolls from above.
        westMouth = western * smoothstep(-1.12f, -0.42f, w[0u]);
        scudZone = inner * (1f - smoothstep(1.25f, 2.4f, w[0u])) * (1f - smoothstep(0.13f, 0.59f, westMouth)) * smoothstep(0.035f,
            0.19f, (*d_10)[1u]) * smoothstep(0.79f, 0.94f, dot(*d_10, west_1)) * (1f - smoothstep(0.007f, 0.05f, eastern));
        if (scudZone > 0.002f) {
            layer_1 = origin + *d_10 * 1090f;
            p_16 = vec3<f32>(dot(layer_1.xz, vec2<f32>(0.77f, -0.638f)) * 0.014f, layer_1[1u] * 0.017f - 0.0039f * dot(layer_1.xz,
                vec2<f32>(0.77f, -0.638f)), dot(layer_1.xz, vec2<f32>(0.638f, 0.77f)) * 0.014f) - vec3<f32>(unnamed.uCloudOff[0u], 0f,
                unnamed.uCloudOff[1u]) * 1.24f;
            bankCloudShapeP7 = p_16 * 0.61f + vec3<f32>(3.8f, 1.6f, -1.1f);
            let bankCloudShapeSample7 = bankCloudShape(&bankCloudShapeP7);
            core_2 = bankCloudShapeSample7;
            p_16 = p_16 + (vec3<f32>(core_2, farCloud, near) - vec3(0.5f)) * 0.84f;
            elevation = w[1u] - 0.85f * w[0u];
            skyward = smoothstep(0.17f, 2.11f, elevation + 0.95f * (core_2 - 0.5f));
            inland = 1f - smoothstep(-2.2f, -1.02f, w[0u] + 0.61f * (fold_1 - 0.5f));
            edgeRay = vec2<f32>(w[0u] - 1.08f, elevation - 1.55f) + vec2<f32>(near - 0.48f, core_2 - 0.54f) * 1.83f;
            lighting_1 = 0.72f * skyward * inland + 1.2f * exp(-dot(edgeRay, edgeRay * vec2<f32>(3.3f, 0.66f)));
            march = vec3<f32>(dot((*d_10).xz, vec2<f32>(0.77f, -0.638f)), 1.13f * (*d_10)[1u] - 0.26f * dot((*d_10).xz,
                vec2<f32>(0.77f, -0.638f)), 0.93f * dot((*d_10).xz, vec2<f32>(0.638f, 0.77f))) * 0.3f;
            trans_2 = 1f;
            scatter_5 = 0f;
            layerIndex = 0i;
            loop {
                if (layerIndex < 5i) {
                    cell_4 = p_16 * 2.18f + vec3<f32>(2.1f, -1.8f, 3.7f);
                    bankNoiseP2 = cell_4;
                    let bankNoiseSample2 = bankNoise(&bankNoiseP2);
                    dome = bankNoiseSample2;
                    erosion = cell_4 * 2.67f + vec3<f32>(dome, fold_1, core_2) * 1.43f;
                    bankNoiseP3 = erosion;
                    let bankNoiseSample3 = bankNoise(&bankNoiseP3);
                    ripple_1 = bankNoiseSample3;
                    bankNoiseP4 = erosion * 3.46f + vec3<f32>(ripple_1, near, dome) * 1.86f;
                    let bankNoiseSample4 = bankNoise(&bankNoiseP4);
                    fray_5 = bankNoiseSample4;
                    crest_1 = cell_4 * 0.91f + vec3<f32>(0.65f * core_2, 0.87f * ripple_1, 0.79f * dome);
                    outer_1 = fract(crest_1 + vec3(0.5f)) - vec3(0.5f);
                    innerRoll = fract(crest_1) - vec3(0.5f);
                    da = dot(outer_1, outer_1);
                    db = dot(innerRoll, innerRoll);
                    normal_2 = mix(innerRoll, outer_1, vec3(smoothstep(-0.06f, 0.06f, db - da)));
                    billow_1 = 1f - smoothstep(0.23f, 0.58f, sqrt(min(da, db)) + 0.11f * (fray_5 - 0.5f));
                    density_5 = 0.44f * dome + 0.2f * ripple_1 + 0.14f * fray_5 + 0.22f * billow_1 + 0.43f * (core_2 - 0.5f);
                    thickness_1 = 0.67f * smoothstep(0.41f, 0.58f, density_5);
                    bankNoiseP5 = cell_4 + vec3<f32>(0.18f, 0.41f, -0.19f);
                    let bankNoiseSample5 = bankNoise(&bankNoiseP5);
                    lightPath = bankNoiseSample5;
                    bankNoiseP6 = erosion + vec3<f32>(0.32f, 0.46f, -0.12f);
                    let bankNoiseSample6 = bankNoise(&bankNoiseP6);
                    erosionLight = bankNoiseSample6;
                    normal_2 = normal_2 * (vec3(1f) - smoothstep(vec3<f32>(0.32f, 0.32f, 0.32f), vec3<f32>(0.49f, 0.49f, 0.49f),
                        abs(normal_2)));
                    downlight = dot(normal_2, vec3<f32>(-0.34f, 0.8f, -0.47f));
                    slope_2 = clamp(0.3f + 1.84f * (dome - lightPath) + 0.81f * (ripple_1 - erosionLight) + 0.51f * (fray_5 - 0.5f)
                        + 0.68f * downlight, 0f, 1.32f);
                    diffuse_2 = 0.191f + lighting_1 * (0.085f + 1.41f * slope_2 * slope_2);
                    scatter_5 = scatter_5 + trans_2 * thickness_1 * diffuse_2;
                    trans_2 = trans_2 * (1f - thickness_1);
                    p_16 = p_16 + march;
                    continue;
                } else {
                    break;
                }
                continuing {
                    layerIndex = layerIndex + 1i;
                }
            }
            veil_3 = 0.063f * (1f - smoothstep(-0.95f, -0.25f, w[0u])) * (0.18f + 0.82f * skyward);
            ash = unnamed.uFogCol * (veil_3 + scatter_5 + trans_2 * (0.183f + lighting_1 * 1.76f));
            bed = mix(bed, ash, vec3(scudZone * 0.88f));
        }
        unlit = bed;
        bed = bed + silver_3 * rift_1 * (0.055f + aperture * (0.19f + 4.1f * skylight * skylight) + 1.89f * scallop * turrets);
        thin_2 = smoothstep(0.2f, 0.76f, 0.48f - farDepth + aperture * 0.67f + rim_6 * 0.24f);
        split = smoothstep(0.19f, 0.72f, aperture + 0.72f * turbulent + 0.18f * rim_6);
        leak = smoothstep(0.2f, 0.74f, 1f - 0.74f * farCloud - 0.34f * fold_1 + 0.24f * rim_6);
        windCut = e + vec2<f32>((farCloud - 0.47f) * 0.59f, (fold_1 - 0.49f) * 1.03f);
        eye_1 = exp(-dot(windCut, windCut) * 2.35f);
        filaments = clamp(0.54f + 2.1f * (near - farCloud) + 0.84f * (turbulent - 0.22f) + 0.4f * rim_6, 0.13f, 1f);
        bed = bed + silver_3 * (eastern * (0.1f + split * split * (0.36f + 10.7f * thin_2 * thin_2) * (0.25f + 0.75f * leak)) + eye_1
            * (1.16f + 6.2f * filaments));
        if (rift_1 > 0.007f) {
            facing_4 = origin + *d_10 * 1025f;
            scud_2 = vec3<f32>(dot(facing_4.xz, vec2<f32>(0.73f, -0.68f)) * 0.016f, (facing_4[1u] - 0.34f * dot(facing_4.xz,
                vec2<f32>(0.73f, -0.68f))) * 0.026f, dot(facing_4.xz, vec2<f32>(0.68f, 0.73f)) * 0.014f)
                - vec3<f32>(unnamed.uCloudOff[0u] * 0.89f, 0f, unnamed.uCloudOff[1u] * 0.78f);
            bankCloudShapeP8 = scud_2 * 0.53f + vec3<f32>(2.4f, 4.6f, -6f);
            let bankCloudShapeSample8 = bankCloudShape(&bankCloudShapeP8);
            curlFront = bankCloudShapeSample8;
            scud_2 = scud_2 + vec3<f32>(1.31f, -1.56f, 0.86f) * curlFront;
            bankCloudShapeP9 = scud_2;
            let bankCloudShapeSample9 = bankCloudShape(&bankCloudShapeP9);
            front_2 = bankCloudShapeSample9;
            bankNoiseP7 = scud_2 * 7.3f + vec3<f32>(curlFront * 2.3f, front_2 * 2.5f, fold_1);
            let bankNoiseSample7 = bankNoise(&bankNoiseP7);
            spall = bankNoiseSample7;
            tuft_3 = 0.77f * front_2 + 0.17f * spall + 0.06f * grit;
            mass_5 = smoothstep(0.455f, 0.579f, tuft_3);
            lip_1 = exp(-((tuft_3 - 0.472f) / 0.032f) * ((tuft_3 - 0.472f) / 0.032f));
            flicker = smoothstep(0.23f, 0.69f, spall * 0.57f + fold_1 * 0.26f + 0.4f * max(rim_6, 0f));
            lining_1 = silver_3 * (0.39f + 0.62f * spall + 0.4f * farCloud + 1.14f * lip_1 * flicker);
            curtain = smoothstep(0.014f, 0.3f, rift_1) * (0.79f * mass_5);
            bed = mix(bed, lining_1, vec3(curtain)) + silver_3 * rift_1 * lip_1 * flicker * 0.81f;
            bed = bed + silver_3 * eastern * (0.94f * (1f - mass_5) + lip_1 * (0.87f + 5.24f * flicker));
            if (inner > 0f) {
                // Two drifting cloud banks overlap in front of the light. The narrow
                // gaps show silver when their thinner lips face the open water.
                swirled = scud_2 * 2.71f + vec3<f32>(fold_1, front_2, curlFront) * 2.7f;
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
                westAxis = w[1u] + 0.75f * leeLobe + rag;
                westDepth = abs(westAxis) - 0.12f;
                westLight = exp(-1.9f * w[0u] * w[0u] - 3.1f * max(westDepth, 0f));
                rivulet = e[1u] + 1.1f * (front_2 - 0.49f) + 0.57f * leeLobe + 1.17f * (fleece - 0.5f) + 0.36f * (tooth - 0.5f);
                eastLight = exp(-0.95f * e[0u] * e[0u] - 2.7f * abs(rivulet));
                cap = smoothstep(0.34f, 0.64f, 0.55f * farCloud + 0.27f * fold_1 + 0.18f * spall);
                ruffle = smoothstep(0.29f, 0.7f, 0.43f * front_2 + 0.32f * fleece + 0.25f * spall);
                westLip = exp(-5.3f * w[0u] * w[0u] - 12f * abs(westAxis - 0.1f));
                silverEdge = exp(-2.3f * e[0u] * e[0u] - 14f * abs(rivulet + 0.09f));
                leeFork = exp(-3.1f * (e[0u] + 0.28f) * (e[0u] + 0.28f) - 13f * abs(rivulet - 0.48f + 0.37f * e[0u] + 1.35f * (spall
                    - 0.5f)));
                westScatter = exp(-1.51f * (w[0u] - 0.43f) * (w[0u] - 0.43f) - 0.91f * (westAxis + 0.18f) * (westAxis + 0.18f));
                wa = w + vec2<f32>(0.56f * (farCloud - 0.51f) + 0.29f * (spall - 0.49f), 0.75f * (fleece - 0.49f)) - vec2<f32>(-0.03f,
                    0.07f);
                throat = exp(-12f * dot(wa, wa));
                ea = e + vec2<f32>(0.42f * (front_2 - 0.49f), 1.2f * (fleece - 0.5f) + 0.4f * (tooth - 0.5f));
                ridgeA = ea - vec2<f32>(-0.09f, 0.26f);
                ridgeB = ea - vec2<f32>(0.3f, -0.32f);
                breaks = exp(-dot(ridgeA, ridgeA * vec2<f32>(13f, 5f))) + 0.81f * exp(-dot(ridgeB, ridgeB * vec2<f32>(27f, 12f)));
                upwind = smoothstep(0.01f, 0.62f, -w[0u] + 0.49f * w[1u] + 0.83f * (farCloud - 0.49f) + 0.42f * (fold_1 - 0.5f));
                lit_5 = unlit + silver_3 * ((1f - 0.79f * upwind) * (western * (0.02f + 0.17f * ruffle) + westScatter * (0.18f + 1.85f
                    * cap * cap) + westLight * (0.22f + 5.6f * cap) * (0.24f + 0.79f * ruffle) + westLip * (0.6f + 5.5f * cap) * (0.41f
                    + 0.57f * ruffle) + throat * (0.79f + 5f * ruffle)) + eastern * (0.52f + 0.85f * (1f - cap) + 1.04f * ruffle)
                    + eastLight * (0.62f + 15f * cap * cap) + breaks * (1.2f + 6.7f * ruffle) * (0.27f + cap) + (silverEdge + 0.72f
                    * leeFork) * (0.89f + 33f * ruffle * ruffle));
                // The leading edge of the lower cloud catches the light through
                // the rift. Its two fine margins shift with the intervening scud.
                slip = e[0u] + 0.037f * (front_2 - 0.5f);
                bend_1 = 0.062f * (1f - smoothstep(0f, 0.085f, abs(slip - 0.207f))) - 0.075f * (1f - smoothstep(0f, 0.048f, abs(slip
                    - 0.296f)));
                run = e[1u] - 1.22f * slip + 0.89f + bend_1 + 0.13f * (fleece - 0.5f) + 0.059f * (tooth - 0.5f);
                span_2 = 1f - smoothstep(0.123f, 0.273f, abs(slip - 0.231f));
                lipDepth = abs(run);
                filament_1 = exp(-lipDepth * 41f) + 0.039f * exp(-lipDepth * 8f);
                branch = exp(-37f * abs(run - 0.19f + 0.82f * (slip - 0.25f) + 0.23f * (fold_1 - 0.5f))) * exp(-pow(abs((slip
                    - 0.126f) / 0.133f), 2f));
                hole = exp(-pow(abs((e[0u] - 0.025f) / 0.175f), 2f) - pow(abs((e[1u] + 0.01f + 0.54f * (fleece - 0.5f)) / 0.32f), 2f));
                shade_4 = smoothstep(0.048f, 0.22f, lipDepth) * exp(-1.6f * (e[0u] - 0.34f) * (e[0u] - 0.34f) - 1.35f * (e[1u] + 0.39f)
                    * (e[1u] + 0.39f));
                lit_5 = mix(lit_5, unlit + silver_3 * 0.35f, vec3(0.68f * shade_4 * (0.57f + 0.57f * ruffle)));
                lit_5 = lit_5 + silver_3 * (span_2 * (118f * filament_1 + 15f * branch) * (0.53f + 1.5f * cap) * (1f + 1.3f
                    * unnamed.uFlash) + hole * (13f + 18f * ruffle) * (0.46f + 0.77f * (1f - mass_5)));
                // At the western end of this gap, unlit scud passes in front of
                // the light. Broken edges show through as the cloud turns in the wind.
                leeCloud = vec2<f32>((e[0u] + 0.59f) / 0.35f, (e[1u] - 0.75f) / 0.98f);
                shadeLobe = exp(-dot(leeCloud, leeCloud)) * (0.5f + 0.48f * mass_5);
                shadowed = unlit + silver_3 * (0.14f + 0.58f * fleece + 0.54f * ruffle * (1f - mass_5));
                lit_5 = mix(lit_5, shadowed, vec3(shadeLobe));
                bed = mix(bed, lit_5, vec3(inner * smoothstep(0.007f, 0.09f, rift_1)));
            }
        }
        // Skylight diffuses through the thinner, seaward wall beyond the
        // right-hand break. The moving low rolls remain dark in its foreground.
        seaward = vec2<f32>((e[0u] - 1.52f) / 1.48f, (e[1u] + 1.42f * e[0u] - 0.4f) / 2.29f);
        seaGate = inner * smoothstep(0.74f, 1.55f, e[0u]) * exp(-dot(seaward, seaward));
        if (seaGate > 0.001f) {
            mantle = nearQ * 2.73f + vec3<f32>(fold_1 * 1.83f, near * 1.61f, cloud_3 * 1.15f);
            bankCloudShapeP11 = mantle;
            let bankCloudShapeSample11 = bankCloudShape(&bankCloudShapeP11);
            field = bankCloudShapeSample11;
            bankNoiseP9 = mantle * 7.2f + vec3<f32>(2.6f * field, fold_1, grit);
            let bankNoiseSample9 = bankNoise(&bankNoiseP9);
            torn = bankNoiseSample9;
            lip_2 = smoothstep(0.28f, 0.72f, 0.54f * field + 0.28f * torn + 0.18f * farCloud);
            openAir = 0.42f + 0.51f * (1f - density_4) + 0.65f * lip_2;
            nearOpening = (e[0u] - 1.38f) / 0.43f;
            bed = bed + silver_3 * seaGate * (0.25f + 0.72f * openAir) * (0.54f + 0.48f * lip_2) * (1f + 1.17f * exp(-nearOpening
                * nearOpening));
        }
        softDeck = unnamed.uFogCol * mix(0.7f, 0.29f, smoothstep(0.36f, 0.67f, clump)) + silver_3 * eastern * (0.29f + 1.58f * (1f
            - smoothstep(0.34f, 0.6f, farCloud)));
        bed = mix(bed, softDeck, vec3(0.84f * reach_1));
        deck_3 = unnamed.uCoastalBank[2u] * (1f - unnamed.uSquall[0u]) * smoothstep(-0.014f, 0.13f, y_4);
        col_3 = mix(col_3, bed, vec3(deck_3 * 0.97f));
        clearSun = clearSun * (1f - deck_3 * (0.55f + 0.41f * density_4));
    }
    if (y_4 < 0f) {
        col_3 = mix(col_3, unnamed.uFogCol, vec3(1f - smoothstep(-0.05f, 0f, y_4)));
    }
    let uCoastalBank2uValue = unnamed.uCoastalBank[2u];
    let y4Value11 = y_4;
    if ((uCoastalBank2uValue > 0.002f) && (y4Value11 < 0.29f)) {
        coast = unnamed.uCoastalBank[2u] * (1f - smoothstep(0.018f, 0.28f, max(y_4, 0f)));
        let col3Value = col_3;
        bankHorizonD = *d_10;
        let bankHorizonSample = bankHorizon(&bankHorizonD);
        col_3 = mix(col3Value, bankHorizonSample, vec3(coast * 0.91f));
    }
    return col_3;

}

fn skyRadianceAt(uv_5: ptr<function, vec2<f32>>, lod: ptr<function, f32>) -> vec3<f32> {
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, *uv_5, *lod).xyz;

}

fn ledgeSky(normal_3: ptr<function, vec3<f32>>, view_1: ptr<function, vec3<f32>>, wet_1: ptr<function, f32>) -> vec3<f32> {
    var r_2: vec3<f32>;
    var uv_6: vec2<f32>;
    var rim_7: f32;
    var skyRadianceAtUv: vec2<f32>;
    var skyRadianceAtLod: f32;
    r_2 = reflect(-(*view_1), *normal_3);
    uv_6 = vec2<f32>(atan2(r_2[0u], r_2[2u]) / 6.2831855f + 0.5f, asin(clamp(r_2[1u], 0f, 1f)) / 1.5707963f);
    rim_7 = pow(1f - max(dot(*normal_3, *view_1), 0f), 3f);
    skyRadianceAtUv = uv_6;
    skyRadianceAtLod = 3.6f;
    let skyRadianceAtSample = skyRadianceAt(&skyRadianceAtUv, &skyRadianceAtLod);
    return (((skyRadianceAtSample*(*wet_1))*(0.025f+(0.21f*rim_7)))*smoothstep(-0.2f, 0.32f, r_2[1u]));

}

fn skyProbeUV(d_11: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az_2: f32;
    var probeAzimuth: f32;
    if (dot((*d_11).xz, (*d_11).xz) > 0.00000001f) {
        probeAzimuth = atan2((*d_11)[0u], (*d_11)[2u]);
    } else {
        probeAzimuth = 0f;
    }
    az_2 = probeAzimuth;
    return vec2<f32>(az_2 / 6.2831855f + 0.5f, asin(clamp((*d_11)[1u], 0f, 1f)) / 1.5707963f);

}

fn strikeSurfaceLight(n_2: ptr<function, vec3<f32>>, point: ptr<function, vec3<f32>>) -> vec3<f32> {
    var delta_2: vec3<f32>;
    var lightningDeltaP: vec3<f32>;
    var strike: vec3<f32>;
    var lightningIrradianceDelta: vec3<f32>;
    lightningDeltaP = *point;
    let lightningDeltaSample = lightningDelta(&lightningDeltaP);
    delta_2 = lightningDeltaSample;
    strike = delta_2 / vec3(max(length(delta_2), 1f));
    lightningIrradianceDelta = delta_2;
    let lightningIrradianceSample = lightningIrradiance(&lightningIrradianceDelta);
    return ((vec3<f32>(0.54f, 0.66f, 0.86f)*(2.5f*lightningIrradianceSample))*((0.1f+(0.68f*max(dot((*n_2), strike),
        0f)))+(0.1f*max((*n_2)[1u], 0f))));

}

fn diffuseSky(n_3: ptr<function, vec3<f32>>, sun_1: ptr<function, vec3<f32>>, lower_1: ptr<function, vec3<f32>>, upper_5: ptr<function, vec3<f32>>) -> vec3<f32> {
    var base_4: vec3<f32>;
    base_4 = mix(*lower_1, *upper_5, vec3(0.5f + 0.5f * (*n_3)[1u]));
    return max(base_4 * 0.53f, base_4 + unnamed.uHorizonBias * dot((*n_3).xz, (*sun_1).xz));

}

fn islandReliefHeight(lp: ptr<function, vec2<f32>>) -> f32 {
    var encoded: vec2<f32>;
    encoded = textureSampleLevel(uIslandReliefMap_image, uIslandReliefMap_sampler, vec2(0.5f) + *lp * unnamed.uReliefSurvey[0u], 0f).xy;
    if (unnamed.uReliefBlend[1u] < 1f) {
        encoded = mix(textureSampleLevel(uLastReliefMap_image, uLastReliefMap_sampler, vec2(0.5f) + *lp * unnamed.uReliefBlend[0u],
            0f).xy, encoded, vec2(unnamed.uReliefBlend[1u]));
    }
    return (unnamed.uReliefSurvey[2u]+(unnamed.uReliefSurvey[3u]*dot(encoded, vec2<f32>(0.99610895f, 0.0038910506f))));

}

// Horizon angles from the same elevation survey that shapes the coast.
// Distance is in terrain metres. Elevated crowns and boulders can see
// over a ridge which still shades the ground below.
fn terrainHorizon(site: ptr<function, vec2<f32>>, height_2: ptr<function, f32>, ray_5: ptr<function, vec2<f32>>, reach_2: ptr<function, f32>) -> f32 {
    var elevation_1: f32;
    var islandReliefHeightLp: vec2<f32>;
    islandReliefHeightLp = *site + *ray_5 * *reach_2;
    let islandReliefHeightSample = islandReliefHeight(&islandReliefHeightLp);
    elevation_1 = islandReliefHeightSample;
    return ((elevation_1-(*height_2))/(*reach_2));

}

fn coastalVisibility(site_1: ptr<function, vec2<f32>>, height_3: ptr<function, f32>, light_5: ptr<function, vec3<f32>>) -> vec2<f32> {
    var cell_5: f32;
    var span_3: f32;
    var base_5: f32;
    var islandReliefHeightLp: vec2<f32>;
    var aperture_1: f32;
    var dir: vec2<f32>;
    var i_13: i32;
    var near_1: f32;
    var terrainHorizonSite: vec2<f32>;
    var terrainHorizonHeight: f32;
    var terrainHorizonRay: vec2<f32>;
    var terrainHorizonReach: f32;
    var far: f32;
    var terrainHorizonSite2: vec2<f32>;
    var terrainHorizonHeight2: f32;
    var terrainHorizonRay2: vec2<f32>;
    var terrainHorizonReach2: f32;
    var slope_3: f32;
    var sky: f32;
    var horizontal_1: f32;
    var sun_2: f32;
    var ray_6: vec2<f32>;
    var run_1: f32;
    var horizon_1: f32;
    var i_14: i32;
    var terrainHorizonSite3: vec2<f32>;
    var terrainHorizonHeight3: f32;
    var terrainHorizonRay3: vec2<f32>;
    var terrainHorizonReach3: f32;
    var clearance: f32;
    cell_5 = unnamed.uReliefSurvey[1u];
    span_3 = 1f / unnamed.uReliefSurvey[0u];
    let height3Value = *height_3;
    islandReliefHeightLp = *site_1;
    let islandReliefHeightSample = islandReliefHeight(&islandReliefHeightLp);
    base_5 = max(height3Value, islandReliefHeightSample) + 0.16f * cell_5;
    aperture_1 = 0f;
    dir = vec2<f32>(0.93f, 0.37f);
    i_13 = 0i;
    loop {
        if (i_13 < 4i) {
            let cell5Value = cell_5;
            let span3Value = span_3;
            terrainHorizonSite = *site_1;
            terrainHorizonHeight = base_5;
            terrainHorizonRay = dir;
            terrainHorizonReach = max(cell5Value * 1.7f, span3Value * 0.013f);
            let terrainHorizonSample = terrainHorizon(&terrainHorizonSite, &terrainHorizonHeight, &terrainHorizonRay, &terrainHorizonReach);
            near_1 = terrainHorizonSample;
            let cell5Value2 = cell_5;
            let span3Value2 = span_3;
            terrainHorizonSite2 = *site_1;
            terrainHorizonHeight2 = base_5;
            terrainHorizonRay2 = dir;
            terrainHorizonReach2 = max(cell5Value2 * 4f, span3Value2 * 0.073f);
            let terrainHorizonSample2 = terrainHorizon(&terrainHorizonSite2, &terrainHorizonHeight2, &terrainHorizonRay2,
                &terrainHorizonReach2);
            far = terrainHorizonSample2;
            slope_3 = max(0f, max(near_1, far));
            aperture_1 = aperture_1 + slope_3 * inverseSqrt(1f + slope_3 * slope_3);
            dir = vec2<f32>(-dir[1u], dir[0u]);
            continue;
        } else {
            break;
        }
        continuing {
            i_13 = i_13 + 1i;
        }
    }
    sky = clamp(1f - 0.31f * aperture_1, 0.37f, 1f);
    horizontal_1 = length((*light_5).xz);
    sun_2 = 1f;
    let light5Value = (*light_5)[1u];
    let horizontal1Value = horizontal_1;
    if ((light5Value > -0.02f) && (horizontal1Value > 0.02f)) {
        ray_6 = (*light_5).xz / vec2(horizontal_1);
        run_1 = max(cell_5 * 1.3f, span_3 * 0.0055f);
        horizon_1 = -1f;
        i_14 = 0i;
        loop {
            if (i_14 < 7i) {
                let horizon1Value = horizon_1;
                terrainHorizonSite3 = *site_1;
                terrainHorizonHeight3 = base_5;
                terrainHorizonRay3 = ray_6;
                terrainHorizonReach3 = run_1;
                let terrainHorizonSample3 = terrainHorizon(&terrainHorizonSite3, &terrainHorizonHeight3, &terrainHorizonRay3,
                    &terrainHorizonReach3);
                horizon_1 = max(horizon1Value, terrainHorizonSample3);
                run_1 = run_1 * 2.08f;
                continue;
            } else {
                break;
            }
            continuing {
                i_14 = i_14 + 1i;
            }
        }
        clearance = (*light_5)[1u] / horizontal_1 - horizon_1;
        sun_2 = smoothstep(-0.055f, 0.078f, clearance);
    }
    return vec2<f32>(sky, sun_2);

}

// Two layers of one depth array follow the higher light. Layer 0 is fitted to
// the vessel. Layer 1 holds the harbour works and lighthouses near the camera,
// so a pier, its cargo or a tower shade themselves, each other and the shore.
// At the horizon both lose their contrast before the map changes direction,
// and each shadow thins out toward the edge of its fitted volume.
fn shadowLayer(p_17: ptr<function, vec3<f32>>, layer_2: ptr<function, i32>, radius_3: ptr<function, f32>, slope_4: ptr<function, f32>) -> f32 {
    var texel: vec2<f32>;
    var vis: f32;
    var x_2: i32;
    var y_5: i32;
    var outsideShadowVolume: bool;
    let anyValue = any(( (*p_17) <= vec3<f32>(0f, 0f, 0f)));
    outsideShadowVolume = anyValue;
    if !(anyValue) {
        outsideShadowVolume = any(( (*p_17) >= vec3<f32>(1f, 1f, 1f)));
    }
    if outsideShadowVolume {
        return 1f;
    }
    texel = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uBoatShadow_image, 0i)).xy);
    vis = 0f;
    x_2 = -1i;
    loop {
        if (x_2 <= 1i) {
            y_5 = -1i;
            loop {
                if (y_5 <= 1i) {
                    let p17Value = (*p_17).xy + vec2<f32>(f32(x_2), f32(y_5)) * texel * *radius_3;
                    let layer2Value = vec4<f32>(p17Value.x, p17Value.y, f32(*layer_2), (*p_17)[2u] - 0.00035f - *slope_4);
                    vis = vis + textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler, vec2<f32>(layer2Value.x, layer2Value.y),
                        i32(layer2Value.z), layer2Value.w);
                    continue;
                } else {
                    break;
                }
                continuing {
                    y_5 = y_5 + 2i;
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            x_2 = x_2 + 2i;
        }
    }
    return mix(1f, vis * 0.25f, smoothstep(0f, 0.07f, min(min((*p_17)[0u], 1f - (*p_17)[0u]), min((*p_17)[1u], 1f - (*p_17)[1u]))));

}

// The works layer is coarser than the vessel's and lights walls, posts and the
// round tower almost edge-on. A receiver steps one texel along its normal and
// takes a depth bias that grows with the slope, so a lit flank never shades itself.
fn worksLightAt(world: ptr<function, vec3<f32>>, normal_4: ptr<function, vec3<f32>>, sun_3: ptr<function, vec3<f32>>, moon: ptr<function, vec3<f32>>) -> vec2<f32> {
    var contrast: f32;
    var ndl: f32;
    var slope_5: f32;
    var p_18: vec3<f32>;
    var beam_1: f32;
    var shadowLayerP: vec3<f32>;
    var shadowLayerLayer: i32;
    var shadowLayerRadius: f32;
    var shadowLayerSlope: f32;
    var sunMoonVisibility: vec2<f32>;
    var conditionSkipHarbourShadow: bool;
    contrast = smoothstep(0f, 0.046f, max((*sun_3)[1u], (*moon)[1u]));
    let contrastValue = (contrast == 0f);
    conditionSkipHarbourShadow = contrastValue;
    if !(contrastValue) {
        conditionSkipHarbourShadow = (unnamed.uWorksReady < 0.5f);
    }
    if conditionSkipHarbourShadow {
        return vec2<f32>(1f, 1f);
    }
    ndl = max(dot(*normal_4, select(*moon, *sun_3, vec3(( (*sun_3)[1u] >= (*moon)[1u])))), 0f);
    slope_5 = unnamed.uWorksTexel * unnamed.uWorksDepth * min(3f, sqrt(max(0f, 1f - ndl * ndl)) / max(0.25f, ndl));
    let uWorksLightVPValue = unnamed.uWorksLightVP;
    let worldValue = *world + *normal_4 * unnamed.uWorksTexel;
    p_18 = (uWorksLightVPValue * vec4<f32>(worldValue.x, worldValue.y, worldValue.z, 1f)).xyz * 0.5f + vec3(0.5f);
    shadowLayerP = p_18;
    shadowLayerLayer = 1i;
    shadowLayerRadius = 0.9f;
    shadowLayerSlope = slope_5;
    let shadowLayerSample = shadowLayer(&shadowLayerP, &shadowLayerLayer, &shadowLayerRadius, &shadowLayerSlope);
    beam_1 = mix(1f, shadowLayerSample, contrast);
    if ((*sun_3)[1u] >= (*moon)[1u]) {
        sunMoonVisibility = vec2<f32>(beam_1, 1f);
    } else {
        sunMoonVisibility = vec2<f32>(1f, beam_1);
    }
    return sunMoonVisibility;

}

fn vesselLightAt(world_1: ptr<function, vec3<f32>>, sun_4: ptr<function, vec3<f32>>, moon_1: ptr<function, vec3<f32>>, radius_4: ptr<function, f32>) -> vec2<f32> {
    var contrast_1: f32;
    var beam_2: f32;
    var shadowLayerP: vec3<f32>;
    var shadowLayerLayer: i32;
    var shadowLayerRadius: f32;
    var shadowLayerSlope: f32;
    var sunMoonVisibility: vec2<f32>;
    contrast_1 = smoothstep(0f, 0.046f, max((*sun_4)[1u], (*moon_1)[1u]));
    if (contrast_1 == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let uLightVPValue = unnamed.uLightVP;
    let world1Value = *world_1;
    shadowLayerP = (uLightVPValue * vec4<f32>(world1Value.x, world1Value.y, world1Value.z, 1f)).xyz * 0.5f + vec3(0.5f);
    shadowLayerLayer = 0i;
    shadowLayerRadius = *radius_4;
    shadowLayerSlope = 0f;
    let shadowLayerSample = shadowLayer(&shadowLayerP, &shadowLayerLayer, &shadowLayerRadius, &shadowLayerSlope);
    beam_2 = mix(1f, shadowLayerSample, contrast_1);
    if ((*sun_4)[1u] >= (*moon_1)[1u]) {
        sunMoonVisibility = vec2<f32>(beam_2, 1f);
    } else {
        sunMoonVisibility = vec2<f32>(1f, beam_2);
    }
    return sunMoonVisibility;

}

// Light that reaches a solid surface past the vessel and the works beside it.
fn solidLightAt(world_2: ptr<function, vec3<f32>>, normal_5: ptr<function, vec3<f32>>, sun_5: ptr<function, vec3<f32>>, moon_2: ptr<function, vec3<f32>>) -> vec2<f32> {
    var vesselLightAtWorld: vec3<f32>;
    var vesselLightAtSun: vec3<f32>;
    var vesselLightAtMoon: vec3<f32>;
    var vesselLightAtRadius: f32;
    var worksLightAtWorld: vec3<f32>;
    var worksLightAtNormal: vec3<f32>;
    var worksLightAtSun: vec3<f32>;
    var worksLightAtMoon: vec3<f32>;
    vesselLightAtWorld = *world_2;
    vesselLightAtSun = *sun_5;
    vesselLightAtMoon = *moon_2;
    vesselLightAtRadius = 0.73f;
    let vesselLightAtSample = vesselLightAt(&vesselLightAtWorld, &vesselLightAtSun, &vesselLightAtMoon, &vesselLightAtRadius);
    worksLightAtWorld = *world_2;
    worksLightAtNormal = *normal_5;
    worksLightAtSun = *sun_5;
    worksLightAtMoon = *moon_2;
    let worksLightAtSample = worksLightAt(&worksLightAtWorld, &worksLightAtNormal, &worksLightAtSun, &worksLightAtMoon);
    return (vesselLightAtSample*worksLightAtSample);

}

// Angular transmittance is stored alongside sky radiance. Intersect the
// illumination ray from this point with the deck before looking up its gap.
fn deckTransmission(rel_1: ptr<function, vec3<f32>>, key_2: ptr<function, vec3<f32>>, lod_1: ptr<function, f32>) -> f32 {
    var reach_3: f32;
    var hit: vec3<f32>;
    var skyProbeUVD: vec3<f32>;
    reach_3 = max(0f, unnamed.uCloudBase - (*rel_1)[1u]) / max((*key_2)[1u], 0.032f);
    hit = *rel_1 + *key_2 * reach_3;
    skyProbeUVD = normalize(hit);
    let skyProbeUVSample = skyProbeUV(&skyProbeUVD);
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUVSample, *lod_1).w;

}

fn cloudLightAt(rel_2: ptr<function, vec3<f32>>, sun_6: ptr<function, vec3<f32>>, moon_3: ptr<function, vec3<f32>>, radiance_2: ptr<function, vec2<f32>>) -> vec2<f32> {
    var vis_1: vec2<f32>;
    var deckTransmissionRel: vec3<f32>;
    var deckTransmissionKey: vec3<f32>;
    var deckTransmissionLod: f32;
    var deckTransmissionRel2: vec3<f32>;
    var deckTransmissionKey2: vec3<f32>;
    var deckTransmissionLod2: f32;
    vis_1 = vec2<f32>(1f, 1f);
    if ((*radiance_2)[0u] > 0f) {
        deckTransmissionRel = *rel_2;
        deckTransmissionKey = *sun_6;
        deckTransmissionLod = 1.6f;
        let deckTransmissionSample = deckTransmission(&deckTransmissionRel, &deckTransmissionKey, &deckTransmissionLod);
        vis_1[0u] = mix(0.14f, 1f, deckTransmissionSample);
    }
    if ((*radiance_2)[1u] > 0f) {
        deckTransmissionRel2 = *rel_2;
        deckTransmissionKey2 = *moon_3;
        deckTransmissionLod2 = 1.6f;
        let deckTransmissionSample2 = deckTransmission(&deckTransmissionRel2, &deckTransmissionKey2, &deckTransmissionLod2);
        vis_1[1u] = mix(0.14f, 1f, deckTransmissionSample2);
    }
    return vis_1;

}

fn stoneHash(p_19: ptr<function, vec2<f32>>) -> f32 {
    var q_6: vec3<f32>;
    q_6 = fract((*p_19).xyx * 0.1031f);
    q_6 = q_6 + vec3(dot(q_6, q_6.yzx + vec3(33.33f)));
    return fract((q_6[0u] + q_6[1u]) * q_6[2u]);

}

fn stoneNoise(p_20: ptr<function, vec2<f32>>) -> f32 {
    var cell_6: vec2<f32>;
    var t_2: vec2<f32>;
    var stoneHashP: vec2<f32>;
    var stoneHashP2: vec2<f32>;
    var stoneHashP3: vec2<f32>;
    var stoneHashP4: vec2<f32>;
    cell_6 = floor(*p_20);
    t_2 = fract(*p_20);
    t_2 = t_2 * t_2 * (vec2(3f) - t_2 * 2f);
    stoneHashP = cell_6;
    let stoneHashSample = stoneHash(&stoneHashP);
    stoneHashP2 = cell_6 + vec2<f32>(1f, 0f);
    let stoneHashSample2 = stoneHash(&stoneHashP2);
    let t20uValue = t_2[0u];
    stoneHashP3 = cell_6 + vec2<f32>(0f, 1f);
    let stoneHashSample3 = stoneHash(&stoneHashP3);
    stoneHashP4 = cell_6 + vec2(1f);
    let stoneHashSample4 = stoneHash(&stoneHashP4);
    return mix(mix(stoneHashSample, stoneHashSample2, t20uValue), mix(stoneHashSample3, stoneHashSample4, t_2[0u]), t_2[1u]);

}

fn wetLedge(local_11: ptr<function, vec2<f32>>, height_4: ptr<function, f32>, up: ptr<function, f32>, grain_2: ptr<function, f32>) -> f32 {
    var pools: f32;
    var stoneNoiseP: vec2<f32>;
    var drain: f32;
    if ((*height_4) > (1.6f + unnamed.uBreakerReach)) {
        return 0f;
    }
    stoneNoiseP = *local_11 * 0.32f + vec2<f32>(0.43f, -0.56f) * *grain_2;
    let stoneNoiseSample = stoneNoise(&stoneNoiseP);
    pools = stoneNoiseSample;
    drain = *height_4 + 0.35f * *grain_2 - 0.5f * pools - 0.27f * max(0f, *up);
    return (1f-smoothstep(0.08f, (0.69f+unnamed.uBreakerReach), drain));

}

fn outletIce(ground: ptr<function, vec2<f32>>, h_7: ptr<function, f32>, N: ptr<function, vec3<f32>>) -> vec3<f32> {
    var flow: f32;
    var face_3: vec2<f32>;
    var sideNoise: f32;
    var fbm3P: vec2<f32>;
    var granules: f32;
    var fbm3P2: vec2<f32>;
    var top: f32;
    var foldIce: f32;
    var fbm3P3: vec2<f32>;
    var clearIce: f32;
    var strata: f32;
    var layer_3: f32;
    var blueBand: f32;
    var axis_3: f32;
    var fbm3P4: vec2<f32>;
    var jointDist: f32;
    var aa_1: f32;
    var joint: f32;
    var plates: f32;
    var fbm3P5: vec2<f32>;
    var snowSkin: f32;
    var ice: vec3<f32>;
    var fold_2: f32;
    var lens: f32;
    var blueLens: f32;
    var streak: f32;
    var fbm3P6: vec2<f32>;
    var glaze: f32;
    var seamEnd: f32;
    var fbm3P7: vec2<f32>;
    var signedJoint: f32;
    var jointLip: f32;
    var rows_1: f32;
    var rift_2: f32;
    var grit_1: f32;
    var fbm3P8: vec2<f32>;
    var drift_2: f32;
    var firn: vec3<f32>;
    var faceChips: f32;
    var close_1: f32;
    var chipUV: vec2<f32>;
    var brash: f32;
    var fbm3P9: vec2<f32>;
    var grain_3: f32;
    var fbm3P10: vec2<f32>;
    var skin: f32;
    var scar: f32;
    var splinter: f32;
    var snowGrain: f32;
    var fbm3P11: vec2<f32>;
    var apron: f32;
    var trail_1: f32;
    var moraine: f32;
    var fractured: f32;
    var fbm3P12: vec2<f32>;
    var high_3: f32;
    var exposed_1: f32;
    var rockEdge: f32;
    var facet: vec3<f32>;
    var relief_4: f32;
    var dx: vec3<f32>;
    var dy: vec3<f32>;
    var tx: vec3<f32>;
    var ty: vec3<f32>;
    var det: f32;
    flow = (*ground)[0u] + 74f * sin((*ground)[1u] * 0.0017f) + 29f * sin((*ground)[1u] * 0.0041f + 0.5f);
    face_3 = vec2<f32>(atan2((*ground)[0u], -(*ground)[1u]) * 1340f, *h_7);
    fbm3P = face_3 * vec2<f32>(0.038f, 0.052f) + vec2(7.2f);
    let fbm3Sample = fbm3(&fbm3P);
    sideNoise = fbm3Sample;
    fbm3P2 = face_3 * vec2<f32>(0.28f, 0.35f) + vec2(2.6f);
    let fbm3Sample2 = fbm3(&fbm3P2);
    granules = fbm3Sample2;
    top = smoothstep(0.48f, 0.88f, (*N)[1u] + 0.16f * (sideNoise - 0.46f));
    fbm3P3 = vec2<f32>(face_3[0u] * 0.006f + 0.004f * *h_7, *h_7 * 0.018f + 0.46f * sin(face_3[0u] * 0.008f));
    let fbm3Sample3 = fbm3(&fbm3P3);
    // The blue interior surfaces through oblique, folded layers. Wet scars
    // widen towards the waterline and thin out in the dry upper face.
    foldIce = fbm3Sample3;
    clearIce = smoothstep(0.31f, 0.69f, foldIce + 0.15f * (sideNoise - 0.5f));
    strata = *h_7 * 0.034f + face_3[0u] * 0.0024f + 0.37f * sin(face_3[0u] * 0.014f) + sideNoise * 0.23f;
    layer_3 = abs(fract(strata) - 0.5f);
    blueBand = (1f - smoothstep(0.016f, 0.077f + fwidth(strata), layer_3)) * (1f - smoothstep(0.18f, 0.6f, fwidth(strata)));
    let face30uValue = face_3[0u];
    let h7Value = *h_7;
    let face30uValue2 = face_3[0u];
    let h7Value2 = *h_7;
    let face30uValue3 = face_3[0u];
    let h7Value3 = *h_7;
    fbm3P4 = face_3 * vec2<f32>(0.036f, 0.034f);
    let fbm3Sample4 = fbm3(&fbm3P4);
    axis_3 = face30uValue * 0.032f + 0.007f * h7Value + 0.83f * sin(face30uValue2 * 0.019f + h7Value2 * 0.018f) + 0.29f
        * sin(face30uValue3 * 0.046f - h7Value3 * 0.021f) + 0.69f * fbm3Sample4;
    jointDist = abs(fract(axis_3) - 0.5f);
    aa_1 = fwidth(axis_3);
    joint = (1f - smoothstep(0.012f, 0.073f + aa_1, jointDist)) * (1f - smoothstep(0.17f, 0.5f, aa_1));
    fbm3P5 = face_3 * vec2<f32>(0.092f, 0.028f) + vec2<f32>(sideNoise, 0.4f * granules);
    let fbm3Sample5 = fbm3(&fbm3P5);
    plates = fbm3Sample5;
    snowSkin = smoothstep(0.34f, 0.68f, 0.6f * plates + 0.4f * sideNoise + 0.15f * sin(face_3[0u] * 0.036f + 0.016f * *h_7));
    ice = mix(vec3<f32>(0.018f, 0.073f, 0.107f), vec3<f32>(0.22f, 0.39f, 0.42f), vec3(0.63f * plates + 0.19f * granules));
    ice = mix(ice, vec3<f32>(0.4f, 0.53f, 0.54f), vec3(snowSkin * 0.51f));
    fold_2 = 0.058f * *h_7 + 0.0052f * face_3[0u] + 0.66f * sin(face_3[0u] * 0.011f) + 0.32f * sin(face_3[0u] * 0.037f + *h_7 * 0.013f)
        + 0.86f * sideNoise;
    lens = abs(fract(fold_2) - 0.5f);
    blueLens = (1f - smoothstep(0.033f, 0.14f + fwidth(fold_2), lens)) * (1f - smoothstep(0.21f, 0.63f, fwidth(fold_2)));
    fbm3P6 = face_3 * vec2<f32>(0.021f, 0.04f);
    let fbm3Sample6 = fbm3(&fbm3P6);
    streak = smoothstep(0.41f, 0.71f, fbm3Sample6 + 0.21f * sin(face_3[0u] * 0.017f + *h_7 * 0.046f));
    ice = mix(ice, vec3<f32>(0.021f, 0.096f, 0.14f) * (0.57f + 0.62f * granules), vec3(blueLens * (0.06f + 0.56f * streak)));
    glaze = smoothstep(0.57f, 0.77f, 0.73f * sideNoise + 0.27f * granules + 0.18f * sin(face_3[0u] * 0.025f - *h_7 * 0.013f));
    ice = ice + vec3<f32>(0.064f, 0.087f, 0.097f) * glaze;
    ice = mix(ice, ice * vec3<f32>(0.49f, 0.78f, 0.92f) + vec3<f32>(0.009f, 0.026f, 0.034f), vec3(clearIce * (0.75f - 0.22f * top)));
    ice = ice + vec3<f32>(0.016f, 0.031f, 0.037f) * smoothstep(0.22f, 0.69f, sideNoise) * (1f - top);
    fbm3P7 = vec2<f32>(floor(axis_3) + 0.37f, *h_7 * 0.044f);
    let fbm3Sample7 = fbm3(&fbm3P7);
    // Fractures close through individual layers. Frost catches one lip in
    // patches instead of drawing two unbroken outlines from the crest to the toe.
    seamEnd = smoothstep(0.38f, 0.72f, fbm3Sample7 + 0.12f * streak);
    joint = joint * seamEnd;
    ice = mix(ice, vec3<f32>(0.032f, 0.135f, 0.18f), vec3(0.22f * blueBand + 0.55f * joint * smoothstep(0.24f, 0.6f, plates + 0.21f
        * sideNoise)));
    signedJoint = fract(axis_3) - 0.5f;
    jointLip = smoothstep(-0.18f, -0.083f, signedJoint) * (1f - smoothstep(-0.075f, -0.018f, signedJoint));
    ice = ice + vec3<f32>(0.048f, 0.061f, 0.064f) * jointLip * seamEnd * (0.18f + 0.52f * plates) * (1f - smoothstep(0.12f, 0.47f, aa_1));
    ice = ice * (0.74f + 0.26f * smoothstep(-1f, 13f, *h_7 + 0.9f * granules));
    rows_1 = (*ground)[1u] * 0.029f + 0.81f * sin(flow * 0.0073f) + 0.41f * sin(flow * 0.017f + (*ground)[1u] * 0.003f) + 0.73f
        * sin((*ground)[1u] * 0.013f + flow * 0.0017f);
    rift_2 = 1f - smoothstep(0.04f, 0.19f + fwidth(rows_1), abs(sin(rows_1)));
    rift_2 = rift_2 * (1f - smoothstep(0.22f, 0.7f, fwidth(rows_1)));
    fbm3P8 = *ground * 0.045f + vec2<f32>(7f, sideNoise);
    let fbm3Sample8 = fbm3(&fbm3P8);
    grit_1 = fbm3Sample8;
    drift_2 = sin(flow * 0.018f + 0.48f * sin((*ground)[1u] * 0.011f)) * 0.5f + 0.5f;
    firn = mix(vec3<f32>(0.48f, 0.61f, 0.68f), vec3<f32>(0.84f, 0.9f, 0.91f), vec3(0.22f + 0.45f * grit_1 + 0.28f * drift_2));
    faceChips = 0f;
    close_1 = 1f - smoothstep(36f, 210f, length(vW_1 - unnamed.uCamPos));
    if (close_1 > 0.001f) {
        // Keep the two projections in their own coordinates. Blending metres
        // between a curving wall and its roof stretches chips across adjacent pixels.
        chipUV = face_3 * vec2<f32>(0.41f, 0.54f);
        fbm3P9 = chipUV + vec2<f32>(0.38f * granules, 0.8f * grit_1);
        let fbm3Sample9 = fbm3(&fbm3P9);
        brash = fbm3Sample9;
        fbm3P10 = chipUV * 2.1f;
        let fbm3Sample10 = fbm3(&fbm3P10);
        grain_3 = fbm3Sample10 * 0.33f + brash * 0.67f;
        skin = smoothstep(0.22f, 0.68f, plates) * smoothstep(3f, 15f, *h_7);
        faceChips = close_1 * 0.15f * (1f - top) * skin * brash;
        // Fragments along an inclined shear plane expose blue glass and a
        // powdered white upper lip. Their scale is anchored to the face.
        scar = chipUV[1u] * 0.42f + 0.13f * chipUV[0u] + 3.4f * sideNoise + 1.4f * grain_3;
        splinter = (1f - smoothstep(0.1f, 0.34f + fwidth(scar), abs(fract(scar) - 0.5f))) * smoothstep(0.41f, 0.72f, brash + 0.23f
            * granules);
        ice = mix(ice, ice * vec3<f32>(0.61f, 0.83f, 0.89f), vec3(close_1 * splinter * 0.65f));
        ice = ice * (1f + close_1 * (grain_3 - 0.45f) * 0.86f);
        fbm3P11 = *ground * 0.71f + vec2<f32>(0.38f * granules, 0.8f * grit_1);
        let fbm3Sample11 = fbm3(&fbm3P11);
        snowGrain = fbm3Sample11;
        apron = (1f - smoothstep(4f, 12f, *h_7)) * smoothstep(0.27f, 0.63f, snowGrain);
        firn = mix(firn, mix(ice, vec3<f32>(0.32f, 0.47f, 0.5f), vec3(grain_3)), vec3(apron * 0.69f * close_1));
        firn = firn * (1f + close_1 * (snowGrain - 0.45f) * 0.34f);
    }
    trail_1 = min(abs(flow - 184f - 22f * sin((*ground)[1u] * 0.0029f)), abs(flow + 312f + 29f * sin((*ground)[1u] * 0.0043f)));
    moraine = (1f - smoothstep(5f, 27f + 13f * grit_1, trail_1)) * (0.39f + 0.45f * grit_1);
    firn = mix(firn, vec3<f32>(0.24f, 0.29f, 0.31f), vec3(moraine));
    fbm3P12 = *ground * 0.007f;
    let fbm3Sample12 = fbm3(&fbm3P12);
    fractured = smoothstep(0.27f, 0.69f, fbm3Sample12 + 0.18f * sin(flow * 0.013f));
    firn = mix(firn, ice * vec3<f32>(0.54f, 0.73f, 0.81f), vec3(rift_2 * (0.15f + 0.6f * fractured) * smoothstep(0.17f, 0.67f,
        sideNoise + 0.16f * grit_1)));
    high_3 = smoothstep(155f, 315f, *h_7) * smoothstep(-1390f, -710f, (*ground)[1u]);
    exposed_1 = high_3 * (1f - smoothstep(0.61f, 0.87f, (*N)[1u] + 0.19f * (grit_1 - 0.48f)));
    rockEdge = smoothstep(0.35f, 0.61f, grit_1 + 0.18f * sin(flow * 0.02f + 0.017f * *h_7));
    firn = mix(firn, mix(vec3<f32>(0.076f, 0.096f, 0.11f), vec3<f32>(0.22f, 0.25f, 0.26f), vec3(grit_1)), vec3(exposed_1 * (0.38f
        + 0.58f * rockEdge)));
    facet = normalize(cross(dpdx(vW_1), dpdy(vW_1)));
    (*N) = normalize(mix(*N, faceForward(facet, -(*N), facet), vec3(0.55f * (1f - top))));
    relief_4 = faceChips + (1f - top) * (1.24f * plates - 0.4f * joint - 0.17f * blueBand) + top * (0.38f * grit_1 - 0.76f * rift_2);
    dx = dpdx(vW_1);
    dy = dpdy(vW_1);
    tx = cross(dy, *N);
    ty = cross(*N, dx);
    det = dot(dx, tx);
    (*N) = normalize(*N - (tx * dpdx(relief_4) + ty * dpdy(relief_4)) * sign(det) / vec3(max(0.001f, abs(det))));
    return mix(ice, firn, vec3(top * top));

}

fn landColour(srgb: ptr<function, vec3<f32>>) -> vec3<f32> {
    return pow(max(*srgb, vec3<f32>(0.001f, 0.001f, 0.001f)), vec3<f32>(2.2f, 2.2f, 2.2f));

}

// Follow a photographed bed through the face, but start at different points
// in its scan across the outcrop. Adjacent triangular patches share the same
// three corner samples at their common edge, including their tangent normals.
fn outcropScan(uv_7: ptr<function, vec2<f32>>, layer_4: ptr<function, f32>, colour: ptr<function, vec3<f32>>, tilt: ptr<function, vec2<f32>>) {
    var dx_1: vec2<f32>;
    var dy_1: vec2<f32>;
    var lattice: vec2<f32>;
    var cell_7: vec2<f32>;
    var f_3: vec2<f32>;
    var upper_6: f32;
    var weight_3: vec3<f32>;
    var i_15: i32;
    var corner: vec2<f32>;
    var scanDirection: vec2<f32>;
    var shift: vec2<f32>;
    var hash12P: vec2<f32>;
    var hash12P2: vec2<f32>;
    dx_1 = dpdx(*uv_7);
    dy_1 = dpdy(*uv_7);
    lattice = vec2<f32>((*uv_7)[0u] - 0.57735f * (*uv_7)[1u], 1.1547f * (*uv_7)[1u]) * 1.24f;
    cell_7 = floor(lattice);
    f_3 = fract(lattice);
    upper_6 = step(1f, f_3[0u] + f_3[1u]);
    weight_3 = vec3<f32>(abs(1f - f_3[0u] - f_3[1u]), mix(f_3[0u], 1f - f_3[1u], upper_6), mix(f_3[1u], 1f - f_3[0u], upper_6));
    weight_3 = weight_3 * weight_3;
    weight_3 = weight_3 / vec3(dot(weight_3, vec3<f32>(1f, 1f, 1f)));
    (*colour) = vec3<f32>(0f, 0f, 0f);
    (*tilt) = vec2<f32>(0f, 0f);
    i_15 = 0i;
    loop {
        if (i_15 < 3i) {
            let cell7Value = cell_7;
            if (i_15 == 0i) {
                scanDirection = vec2(upper_6);
            } else {
                scanDirection = select(vec2<f32>(0f, 1f), vec2<f32>(1f, 0f), vec2((i_15 == 1i)));
            }
            corner = cell7Value + scanDirection;
            hash12P = corner + vec2(3.1f);
            let hash12Sample = hash12(&hash12P);
            hash12P2 = corner - vec2(13.5f);
            let hash12Sample2 = hash12(&hash12P2);
            shift = vec2<f32>(hash12Sample, hash12Sample2);
            let weight3Value = weight_3[i_15];
            let uv7Value = *uv_7 + shift;
            let layer4Value = vec3<f32>(uv7Value.x, uv7Value.y, *layer_4);
            (*colour) = *colour + textureSampleGrad(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(layer4Value.x,
                layer4Value.y), i32(layer4Value.z), dx_1, dy_1).xyz * weight3Value;
            let weight3Value2 = weight_3[i_15];
            let uv7Value2 = *uv_7 + shift;
            let layer4Value2 = vec3<f32>(uv7Value2.x, uv7Value2.y, *layer_4 + 3f);
            (*tilt) = *tilt + (textureSampleGrad(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(layer4Value2.x, layer4Value2.y),
                i32(layer4Value2.z), dx_1, dy_1).xy * 2f - vec2(1f)) * weight3Value2;
            continue;
        } else {
            break;
        }
        continuing {
            i_15 = i_15 + 1i;
        }
    }
    return;

}

// Scan normals are tangent-space, +Y toward increasing V. Project their
// slopes along the same signed axes as the colour maps, including on cliffs.
fn coastalSurface(alb: ptr<function, vec3<f32>>, normal_6: ptr<function, vec3<f32>>, veg: ptr<function, f32>, sand: ptr<function, vec3<f32>>) {
    var aridity: f32;
    var sandstone: bool;
    var rockLayer: f32;
    var metres: f32;
    var angle_1: f32;
    var spin: mat2x2<f32>;
    var ground_1: vec2<f32>;
    var n_4: vec3<f32>;
    var scale: f32;
    var field_1: vec2<f32>;
    var mass_6: f32;
    var fbm3P: vec2<f32>;
    var fold_3: f32;
    var vnoiseP: vec2<f32>;
    var slip_1: vec2<f32>;
    var p_21: vec3<f32>;
    var s_2: vec3<f32>;
    var flex: vec2<f32>;
    var vnoiseP2: vec2<f32>;
    var vnoiseP3: vec2<f32>;
    var uvX: vec2<f32>;
    var uvZ: vec2<f32>;
    var uvY: vec2<f32>;
    var w_1: vec3<f32>;
    var faceX: vec3<f32>;
    var gx: vec2<f32>;
    var outcropScanUv: vec2<f32>;
    var outcropScanLayer: f32;
    var outcropScanColour: vec3<f32>;
    var outcropScanTilt: vec2<f32>;
    var faceZ: vec3<f32>;
    var gz: vec2<f32>;
    var outcropScanUv2: vec2<f32>;
    var outcropScanLayer2: f32;
    var outcropScanColour2: vec3<f32>;
    var outcropScanTilt2: vec2<f32>;
    var cap_1: vec3<f32>;
    var rock: vec3<f32>;
    var gy: vec2<f32>;
    var stoneRelief: vec3<f32>;
    var bedding: f32;
    var stratum: f32;
    var fbm3P2: vec2<f32>;
    var slipFace: f32;
    var grade: f32;
    var cut: vec2<f32>;
    var fracture_1: f32;
    var inland_1: f32;
    var surveyReach: f32;
    var neighbourhood: f32;
    var islandReliefHeightLp: vec2<f32>;
    var islandReliefHeightLp2: vec2<f32>;
    var islandReliefHeightLp3: vec2<f32>;
    var islandReliefHeightLp4: vec2<f32>;
    var hollow: f32;
    var drainage: f32;
    var fbm3P3: vec2<f32>;
    var ribs: f32;
    var bare: f32;
    var turfPx: f32;
    var fineTurfVis: f32;
    var grainVis: f32;
    var heathUV: vec2<f32>;
    var vnoiseP4: vec2<f32>;
    var vnoiseP5: vec2<f32>;
    var crossUV: vec2<f32>;
    var heathBlend: f32;
    var turf: vec3<f32>;
    var firstSlope: vec2<f32>;
    var nextSlope: vec2<f32>;
    var turfSlope: vec2<f32>;
    var fineUV: vec2<f32>;
    var fineTurf: vec3<f32>;
    var fineSlope: vec2<f32>;
    var fineLuma: f32;
    var tussock: f32;
    var fbm3P4: vec2<f32>;
    var clump_1: f32;
    var vnoiseP6: vec2<f32>;
    var pasture: f32;
    var grassTone: vec3<f32>;
    var raw: vec3<f32>;
    var landColourSrgb: vec3<f32>;
    var soil: vec3<f32>;
    var dryThatch: f32;
    var basin: f32;
    var lithology: vec3<f32>;
    var scan: vec3<f32>;
    var landColourSrgb2: vec3<f32>;
    var iron_1: f32;
    var mineral: vec3<f32>;
    var ledge: vec3<f32>;
    var blocks: vec3<f32>;
    var faults: f32;
    var bermSlope: f32;
    var wrackLine: f32;
    var wind_1: vec2<f32>;
    var windward: f32;
    var swath: vec2<f32>;
    var sweeps: f32;
    var fbm3P5: vec2<f32>;
    var lip_3: f32;
    var rootBed: f32;
    var scaleOfPixel: f32;
    var tussocks: f32;
    var vnoiseP7: vec2<f32>;
    var outcrop: f32;
    var spray: f32;
    var fresh: f32;
    var bent: vec3<f32>;
    var thatch: f32;
    var blades: f32;
    var strike_1: vec2<f32>;
    var along_1: f32;
    var fault: f32;
    var cell_8: f32;
    var split_1: f32;
    var hash12P: vec2<f32>;
    var shear_1: f32;
    var hash12P2: vec2<f32>;
    var offset: f32;
    var vnoiseP8: vec2<f32>;
    var width: f32;
    var hash12P3: vec2<f32>;
    var pixel: f32;
    var joint_1: f32;
    var end_1: f32;
    var vnoiseP9: vec2<f32>;
    var lip_4: vec2<f32>;
    var gravel: f32;
    var ripPhase: f32;
    var ripVis: f32;
    var sandRip: f32;
    var sandGrain: f32;
    var vnoiseP10: vec2<f32>;
    var washOffset: f32;
    var highWash: f32;
    var beachSand: vec3<f32>;
    var strand: vec3<f32>;
    var fan: f32;
    var shingle: f32;
    var pebbles: vec3<f32>;
    var duneFringe: f32;
    var fringeSoil: vec3<f32>;
    var grain_4: vec3<f32>;
    var shoreGrad: vec2<f32>;
    var localShoreFacingDirection: vec2<f32>;
    var sandN: vec3<f32>;
    aridity = clamp((unnamed.uBedrock[0u] - unnamed.uBedrock[2u]) * 4.5f, 0f, 1f);
    sandstone = (unnamed.uBedrock[0u] > (unnamed.uBedrock[2u] * 1.3f));
    rockLayer = select(0f, 1f, sandstone);
    metres = select(20.002f, 1.83f, sandstone);
    angle_1 = 0.37f * unnamed.uIslS[0u] + 0.72f;
    spin = mat2x2<f32>(vec2<f32>(cos(angle_1), sin(angle_1)), vec2<f32>(-sin(angle_1), cos(angle_1)));
    ground_1 = spin * vLP_1;
    n_4 = vec3<f32>(0f, (*normal_6)[1u], 0f);
    let nComponents = spin * (*normal_6).xz;
    n_4[0u] = nComponents.x;
    n_4[2u] = nComponents.y;
    scale = clamp(sqrt(unnamed.uIsl[2u]) * 0.63f, 4f, 42f);
    field_1 = ground_1 / vec2(scale);
    fbm3P = field_1 * 0.32f + unnamed.uIslS.xy;
    let fbm3Sample = fbm3(&fbm3P);
    mass_6 = fbm3Sample;
    vnoiseP = vec2<f32>(field_1[0u] * 0.68f, field_1[1u] * 0.51f) + vec2(2.6f * mass_6);
    let vnoiseSample = vnoise(&vnoiseP);
    fold_3 = vnoiseSample;
    slip_1 = vec2<f32>(mass_6, fold_3) - vec2(0.44f);
    p_21 = vec3<f32>(ground_1[0u], vH_1, ground_1[1u]) / vec3(metres);
    p_21 = p_21 + vec3<f32>(slip_1[0u], slip_1[0u] * 0.29f + slip_1[1u] * 0.23f, slip_1[1u]) * 1.73f;
    s_2 = mix(vec3<f32>(-1f, -1f, -1f), vec3<f32>(1f, 1f, 1f), step(vec3<f32>(0f, 0f, 0f), n_4));
    vnoiseP2 = p_21.xz * 0.46f + vec2(p_21[1u] * 0.17f);
    let vnoiseSample2 = vnoise(&vnoiseP2);
    vnoiseP3 = p_21.xz * 0.39f - vec2(p_21[1u] * 0.21f) + vec2(7f);
    let vnoiseSample3 = vnoise(&vnoiseP3);
    flex = vec2<f32>(vnoiseSample2, vnoiseSample3) - vec2(0.5f);
    let pComponents = p_21.xz + flex * 0.71f;
    p_21[0u] = pComponents.x;
    p_21[2u] = pComponents.y;
    p_21[1u] = p_21[1u] + 0.37f * flex[0u];
    uvX = vec2<f32>(-s_2[0u] * p_21[2u], p_21[1u]);
    uvZ = vec2<f32>(s_2[2u] * p_21[0u], p_21[1u]);
    // The weathered top exposes the jointed cap, even where the vertical
    // sandstone faces retain much finer bedding.
    uvY = vec2<f32>(ground_1[0u], -s_2[1u] * ground_1[1u]) / vec2(20.002f) + slip_1 + flex * 0.12f;
    w_1 = n_4 * n_4;
    w_1 = w_1 * w_1;
    w_1 = w_1 / vec3(max(0.0001f, w_1[0u] + w_1[1u] + w_1[2u]));
    outcropScanUv = uvX;
    outcropScanLayer = rockLayer;
    outcropScan((&outcropScanUv), (&outcropScanLayer), (&outcropScanColour), (&outcropScanTilt));
    faceX = outcropScanColour;
    gx = outcropScanTilt;
    outcropScanUv2 = uvZ;
    outcropScanLayer2 = rockLayer;
    outcropScan((&outcropScanUv2), (&outcropScanLayer2), (&outcropScanColour2), (&outcropScanTilt2));
    faceZ = outcropScanColour2;
    gz = outcropScanTilt2;
    let uvYValue = uvY;
    let sampleATopRockColourCoords = vec3<f32>(uvYValue.x, uvYValue.y, 0f);
    cap_1 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleATopRockColourCoords.x, sampleATopRockColourCoords.y), i32(sampleATopRockColourCoords.z)).xyz;
    rock = faceX * w_1[0u] + cap_1 * w_1[1u] * mix(1f, 0.88f, select(0f, 1f, sandstone)) + faceZ * w_1[2u];
    let uvYValue2 = uvY;
    let sampleCTopRockSlopeCoords = vec3<f32>(uvYValue2.x, uvYValue2.y, 3f);
    gy = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleCTopRockSlopeCoords.x, sampleCTopRockSlopeCoords.y), i32(sampleCTopRockSlopeCoords.z)).xy
        * 2f - vec2(1f);
    stoneRelief = vec3<f32>(w_1[1u] * gy[0u] + w_1[2u] * s_2[2u] * gz[0u], w_1[0u] * gx[1u] + w_1[2u] * gz[1u], -w_1[0u] * s_2[0u]
        * gx[0u] - w_1[1u] * s_2[1u] * gy[1u]);
    bedding = vH_1 / (scale * 0.62f) + field_1[0u] * 0.17f + 1.8f * mass_6 + 0.66f * fold_3;
    fbm3P2 = vec2<f32>(field_1[0u] * 0.66f, bedding * 1.92f);
    let fbm3Sample2 = fbm3(&fbm3P2);
    stratum = fbm3Sample2;
    slipFace = smoothstep(0.49f, 0.73f, stratum + 0.19f * (fold_3 - 0.5f));
    grade = length(n_4.xz);
    // Exposed beds follow the pitch of a hillside. The large-scale scan
    // breaks up the margins into talus and lenses of rock in the turf.
    cut = vec2<f32>(field_1[0u] * 0.19f + 0.07f * field_1[1u], bedding * 0.14f) + slip_1 * 0.24f;
    let cutValue = cut;
    let sampleDWallColourCoords = vec3<f32>(cutValue.x, cutValue.y, 0f);
    fracture_1 = dot(textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleDWallColourCoords.x, sampleDWallColourCoords.y),
        i32(sampleDWallColourCoords.z)).xyz, vec3<f32>(0.21f, 0.72f, 0.07f));
    inland_1 = smoothstep(500f, 1800f, unnamed.uIsl[2u]);
    surveyReach = max(scale * 2f, 2.2f * unnamed.uReliefSurvey[1u]);
    islandReliefHeightLp = vLP_1 + vec2<f32>(surveyReach, 0f);
    let islandReliefHeightSample = islandReliefHeight(&islandReliefHeightLp);
    islandReliefHeightLp2 = vLP_1 - vec2<f32>(surveyReach, 0f);
    let islandReliefHeightSample2 = islandReliefHeight(&islandReliefHeightLp2);
    islandReliefHeightLp3 = vLP_1 + vec2<f32>(0f, surveyReach);
    let islandReliefHeightSample3 = islandReliefHeight(&islandReliefHeightLp3);
    islandReliefHeightLp4 = vLP_1 - vec2<f32>(0f, surveyReach);
    let islandReliefHeightSample4 = islandReliefHeight(&islandReliefHeightLp4);
    neighbourhood = (islandReliefHeightSample + islandReliefHeightSample2 + islandReliefHeightSample3 + islandReliefHeightSample4) * 0.25f;
    hollow = clamp((neighbourhood - vH_1) / surveyReach, -0.38f, 0.38f);
    fbm3P3 = ground_1 / vec2(scale * 6f) + slip_1 * 3.6f;
    let fbm3Sample3 = fbm3(&fbm3P3);
    drainage = fbm3Sample3;
    ribs = 0.85f * grade + 0.3f * (mass_6 - 0.44f) + 0.24f * (fold_3 - 0.48f) + 0.19f * slipFace + 0.88f * (fracture_1 - 0.55f)
        - inland_1 * (0.15f + 0.75f * hollow + 0.26f * (drainage - 0.42f));
    bare = smoothstep(0.28f, 0.68f, ribs);
    turfPx = max(length(dpdx(ground_1)), length(dpdy(ground_1)));
    fineTurfVis = 1f - smoothstep(0.16f, 2.2f, turfPx);
    grainVis = 1f - smoothstep(0.05f, 0.38f, turfPx);
    heathUV = vec2<f32>(ground_1[0u], -ground_1[1u]) / vec2(15f) + slip_1 * 1.32f;
    vnoiseP4 = heathUV * 0.45f;
    let vnoiseSample4 = vnoise(&vnoiseP4);
    vnoiseP5 = heathUV * 0.41f + vec2(8f);
    let vnoiseSample5 = vnoise(&vnoiseP5);
    heathUV = heathUV + (vec2<f32>(vnoiseSample4, vnoiseSample5) - vec2(0.5f)) * 0.68f;
    crossUV = vec2<f32>(-heathUV[1u], heathUV[0u]) * 0.74f + vec2<f32>(0.36f, 0.67f);
    heathBlend = smoothstep(0.3f, 0.71f, fold_3);
    let heathUVValue = heathUV;
    let sampleHeathColourCoords = vec3<f32>(heathUVValue.x, heathUVValue.y, 2f);
    let textureSampleValue = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleHeathColourCoords.x, sampleHeathColourCoords.y),
        i32(sampleHeathColourCoords.z));
    let crossUVValue = crossUV;
    let sample_crossHeathColourCoords = vec3<f32>(crossUVValue.x, crossUVValue.y, 2f);
    turf = mix(textureSampleValue.xyz, textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_crossHeathColourCoords.x,
        sample_crossHeathColourCoords.y), i32(sample_crossHeathColourCoords.z)).xyz, vec3(heathBlend));
    let heathUVValue2 = heathUV;
    let sample_heathSlopeCoords = vec3<f32>(heathUVValue2.x, heathUVValue2.y, 5f);
    firstSlope = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_heathSlopeCoords.x, sample_heathSlopeCoords.y),
        i32(sample_heathSlopeCoords.z)).xy * 2f - vec2(1f);
    let crossUVValue2 = crossUV;
    let sampledCrossHeathSlopeCoords = vec3<f32>(crossUVValue2.x, crossUVValue2.y, 5f);
    nextSlope = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampledCrossHeathSlopeCoords.x, sampledCrossHeathSlopeCoords.y),
        i32(sampledCrossHeathSlopeCoords.z)).xy * 2f - vec2(1f);
    turfSlope = mix(firstSlope, vec2<f32>(nextSlope[1u], -nextSlope[0u]), vec2(heathBlend));
    if (fineTurfVis > 0.001f) {
        fineUV = vec2<f32>(ground_1[0u], -ground_1[1u]) / vec2(4.1f) + slip_1 * 0.68f;
        let fineUVValue = fineUV;
        let sampledFineHeathColourCoords = vec3<f32>(fineUVValue.x, fineUVValue.y, 2f);
        fineTurf = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampledFineHeathColourCoords.x, sampledFineHeathColourCoords.y),
            i32(sampledFineHeathColourCoords.z)).xyz;
        let fineUVValue2 = fineUV;
        let sampledFineHeathSlopeCoords = vec3<f32>(fineUVValue2.x, fineUVValue2.y, 5f);
        fineSlope = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampledFineHeathSlopeCoords.x, sampledFineHeathSlopeCoords.y),
            i32(sampledFineHeathSlopeCoords.z)).xy * 2f - vec2(1f);
        fineLuma = dot(fineTurf, vec3<f32>(0.21f, 0.72f, 0.07f));
        turf = mix(turf, turf * (0.62f + 0.92f * fineLuma) + (fineTurf - turf) * 0.1f, vec3(0.62f * fineTurfVis));
        turfSlope = turfSlope + fineSlope * (0.58f * fineTurfVis);
    }
    fbm3P4 = ground_1 * vec2<f32>(0.22f, 0.34f) + slip_1 * 1.8f;
    let fbm3Sample4 = fbm3(&fbm3P4);
    tussock = fbm3Sample4;
    vnoiseP6 = ground_1 * 1.18f + vec2(2.1f * tussock);
    let vnoiseSample6 = vnoise(&vnoiseP6);
    clump_1 = vnoiseSample6;
    pasture = smoothstep(0.3f, 0.65f, mass_6 + 0.33f * (fold_3 - 0.46f) + 0.38f * (turf[1u] - 0.26f) + 0.24f * (tussock - 0.48f));
    grassTone = mix(vec3<f32>(0.43f, 0.75f, 0.53f), vec3<f32>(1.65f, 1.87f, 0.91f), vec3(pasture));
    grassTone = mix(grassTone, vec3<f32>(1.33f, 1.14f, 0.75f), vec3(0.43f * aridity));
    landColourSrgb = turf;
    let landColourSample = landColour(&landColourSrgb);
    raw = landColourSample;
    soil = mix(raw, grassTone * dot(raw, vec3<f32>(0.21f, 0.72f, 0.07f)), vec3(0.82f)) * (0.8f + 0.44f * fold_3 + 0.24f * (tussock
        - 0.5f) + 0.14f * (clump_1 - 0.5f) * fineTurfVis);
    dryThatch = smoothstep(0.54f, 0.84f, tussock + 0.24f * (clump_1 - 0.45f)) * (1f - smoothstep(2.8f, 18f, vH_1));
    soil = mix(soil, vec3<f32>(0.165f, 0.148f, 0.074f) * (0.68f + 0.62f * dot(turf, vec3<f32>(0.21f, 0.72f, 0.07f))), vec3(0.34f
        * dryThatch));
    basin = inland_1 * smoothstep(-0.03f, 0.24f, hollow + 0.19f * (drainage - 0.5f));
    soil = soil * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.53f, 0.74f, 0.64f), vec3(basin));
    lithology = unnamed.uBedrock / vec3(max(dot(unnamed.uBedrock, vec3<f32>(0.21f, 0.72f, 0.07f)), 0.03f));
    landColourSrgb2 = rock;
    let landColourSample2 = landColour(&landColourSrgb2);
    scan = landColourSample2;
    iron_1 = smoothstep(0.095f, 0.165f, unnamed.uBedrock[0u] - unnamed.uBedrock[1u]);
    mineral = mix(vec3<f32>(1f, 1f, 1f), lithology, vec3(select(0.35f, 0.47f, sandstone)));
    ledge = mix(mineral * dot(scan, vec3<f32>(0.21f, 0.72f, 0.07f)), scan, vec3(0.27f + 0.32f * iron_1));
    let cutValue2 = cut * 0.74f + vec2<f32>(0.23f, 0.57f);
    let sampleBCutRockColourCoords = vec3<f32>(cutValue2.x, cutValue2.y, 0f);
    // Broad fault blocks and mineral weathering survive when the fine bedding
    // falls below a pixel. A pale cap need not make an entire mountainside white.
    blocks = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleBCutRockColourCoords.x, sampleBCutRockColourCoords.y),
        i32(sampleBCutRockColourCoords.z)).xyz;
    faults = smoothstep(0.3f, 0.69f, dot(blocks, vec3<f32>(0.21f, 0.72f, 0.07f)));
    ledge = ledge * ((0.43f + 0.6f * stratum) * (0.57f + 0.59f * faults) * mix(1f, 0.66f, inland_1));
    ledge = mix(ledge, ledge * vec3<f32>(0.61f, 0.7f, 0.68f), vec3(0.44f * (1f - faults)));
    bermSlope = mix(0.22f, 1f, smoothstep(0.03f, 0.28f, grade));
    wrackLine = smoothstep(1.35f - mix(0.78f, 1f, bermSlope), 1.35f + mix(0.88f, 1.34f, bermSlope), vH_1 + (0.72f * (fold_3 - 0.5f)
        + 0.56f * (tussock - 0.5f) + 0.24f * (clump_1 - 0.5f) * fineTurfVis) * mix(0.45f, 1f, bermSlope));
    if (unnamed.uKeeperCape > 0.5f) {
        wind_1 = vec2<f32>(cos(unnamed.uIslS[1u] + 0.45f), sin(unnamed.uIslS[1u] + 0.45f));
        windward = -dot((*normal_6).xz, wind_1);
        swath = vec2<f32>(dot(vLP_1, wind_1), dot(vLP_1, vec2<f32>(-wind_1[1u], wind_1[0u])));
        swath[1u] = swath[1u] + (2.8f * (fold_3 - 0.5f) + 0.18f * vH_1);
        fbm3P5 = swath * vec2<f32>(0.077f, 0.19f) + vec2(1.3f * mass_6);
        let fbm3Sample5 = fbm3(&fbm3P5);
        sweeps = fbm3Sample5;
        lip_3 = grade + 0.09f * windward - 0.37f * hollow + 0.21f * (fold_3 - 0.5f) + 0.12f * (slipFace - 0.5f);
        rootBed = smoothstep(2.4f, 9.6f, vH_1);
        scaleOfPixel = max(length(dpdx(vLP_1)), length(dpdy(vLP_1)));
        vnoiseP7 = swath * vec2<f32>(3.2f, 6.8f) + vec2(3.4f * sweeps);
        let vnoiseSample7 = vnoise(&vnoiseP7);
        tussocks = (vnoiseSample7 - 0.5f) * (1f - smoothstep(0.065f, 0.24f, scaleOfPixel));
        bare = smoothstep(0.53f, 0.87f, lip_3 - 0.16f * rootBed + 0.31f * (sweeps - 0.5f) + 0.26f * (fracture_1 - 0.45f) + 0.095f
            * tussocks);
        // A hard sandstone bed resurfaces on the convex side of a terrace,
        // even on a sheltered slope; its dips keep pockets of deeper turf.
        outcrop = smoothstep(0.47f, 0.7f, stratum + 0.24f * (fracture_1 - 0.48f) + 0.2f * (fold_3 - 0.5f) - 0.36f * hollow);
        bare = max(bare, 0.9f * outcrop * smoothstep(0.25f, 0.67f, grade - 0.52f * hollow));
        spray = 1.9f + 1.22f * windward + 1.15f * (fold_3 - 0.5f) + 0.72f * (sweeps - 0.5f);
        wrackLine = smoothstep(spray - 0.47f, spray + 1.45f, vH_1);
        fresh = smoothstep(-0.26f, 0.5f, 1.25f * hollow - 0.26f * windward + 0.76f * (sweeps - 0.45f));
        bent = mix(vec3<f32>(0.069f, 0.101f, 0.033f), vec3<f32>(0.036f, 0.076f, 0.03f), vec3(fresh));
        thatch = smoothstep(0.54f, 0.82f, sweeps + 0.16f * windward - 0.32f * hollow);
        bent = mix(bent, vec3<f32>(0.125f, 0.129f, 0.052f), vec3(0.62f * thatch));
        blades = dot(turf, vec3<f32>(0.21f, 0.72f, 0.07f));
        soil = bent * (0.44f + 0.68f * blades + 0.37f * fold_3 + 0.38f * stratum + 0.21f * tussocks);
        soil = mix(soil, ledge * vec3<f32>(0.45f, 0.6f, 0.39f), vec3(0.65f * smoothstep(0.12f, 0.76f, bare)));
        ledge = ledge * mix(vec3<f32>(0.34f, 0.44f, 0.44f), vec3<f32>(0.83f, 0.85f, 0.78f), vec3(smoothstep(spray - 1f, spray + 4.8f,
            vH_1)));
    }
    if sandstone {
        strike_1 = vec2<f32>(0.83f, -0.56f);
        along_1 = dot(ground_1, strike_1);
        fault = (along_1 + 0.19f * vH_1) / 5.7f + 0.32f * (mass_6 - 0.5f) + 0.23f * (fold_3 - 0.5f);
        cell_8 = floor(fault);
        let faultValue = fault;
        hash12P = vec2<f32>(cell_8, 9.3f);
        let hash12Sample = hash12(&hash12P);
        split_1 = fract(faultValue) - (0.24f + 0.52f * hash12Sample);
        let vH1Value = vH_1;
        hash12P2 = vec2<f32>(cell_8, 4.9f);
        let hash12Sample2 = hash12(&hash12P2);
        shear_1 = 0.52f * sin(vH1Value * 0.136f + 6.28f * hash12Sample2);
        let split1Value = split_1;
        let shear1Value = shear_1;
        vnoiseP8 = vec2<f32>(cell_8 + 12f, vH_1 * 0.41f);
        let vnoiseSample8 = vnoise(&vnoiseP8);
        offset = split1Value * 5.7f + shear1Value + 0.32f * (vnoiseSample8 - 0.5f);
        hash12P3 = vec2<f32>(cell_8, 7.1f);
        let hash12Sample3 = hash12(&hash12P3);
        width = 0.042f + 0.095f * hash12Sample3;
        pixel = max(0.012f, fwidth(offset));
        joint_1 = (1f - smoothstep(width * 0.28f, width + pixel, abs(offset))) * width / (width + 0.28f * pixel);
        vnoiseP9 = vec2<f32>(cell_8, vH_1 * 0.115f);
        let vnoiseSample9 = vnoise(&vnoiseP9);
        end_1 = smoothstep(0.31f, 0.65f, vnoiseSample9 + 0.36f * (fold_3 - 0.5f));
        joint_1 = joint_1 * (end_1 * smoothstep(0.2f, 0.64f, grade) * bare);
        ledge = ledge * (1f - 0.54f * joint_1);
        lip_4 = transpose(spin) * strike_1 * sign(offset) * joint_1;
        (*normal_6) = normalize(*normal_6 + vec3<f32>(lip_4[0u], 0f, lip_4[1u]) * 0.34f);
    }
    gravel = smoothstep(0.19f, 0.47f, grade + 0.25f * fold_3 + 0.12f * mass_6);
    ripPhase = vH_1 * 3.6f + 0.14f * ground_1[0u] + 1.35f * tussock;
    ripVis = 1f - smoothstep(0.18f, 0.58f, fwidth(ripPhase));
    sandRip = sin(6.2831855f * ripPhase) * ripVis * (1f - gravel) * smoothstep(0.18f, 0.82f, vH_1);
    vnoiseP10 = ground_1 * 4.4f + vec2(1.7f * fold_3);
    let vnoiseSample10 = vnoise(&vnoiseP10);
    sandGrain = (vnoiseSample10 - 0.5f) * grainVis * (1f - gravel);
    washOffset = (vH_1 - 0.78f - 0.24f * (tussock - 0.5f)) / 0.26f;
    highWash = exp(-washOffset * washOffset) * (1f - gravel) * smoothstep(0.34f, 0.72f, tussock + 0.22f * (clump_1 - 0.5f));
    beachSand = *sand * (0.62f + 0.46f * turf[1u] + 0.14f * (tussock - 0.5f) + 0.042f * sandRip + 0.055f * sandGrain);
    beachSand = mix(beachSand, beachSand * vec3<f32>(0.78f, 0.72f, 0.61f), vec3(highWash * 0.48f));
    strand = mix(beachSand, ledge * (0.61f + 0.28f * fold_3), vec3(gravel));
    if (unnamed.uIsl[2u] > 1250f) {
        fan = smoothstep(0.28f, 0.76f, drainage + 0.41f * (mass_6 - 0.48f) + 0.44f * (fold_3 - 0.5f));
        shingle = smoothstep(0.23f, 0.68f, 0.64f * fan + 0.28f * grade + 0.41f * fracture_1);
        pebbles = mix(ledge * 0.74f, *sand * (0.24f + 0.97f * turf[1u]), vec3(0.38f));
        strand = mix(strand, pebbles, vec3(0.79f * shingle));
        wrackLine = smoothstep(0.55f + 1.65f * fan, 2f + 4.4f * fan, vH_1 + 1.08f * (fold_3 - 0.5f) + 0.34f * (tussock - 0.5f));
    }
    duneFringe = smoothstep(0.04f, 0.46f, wrackLine) * (1f - smoothstep(0.46f, 0.94f, wrackLine)) * (1f - gravel) * (1f
        - unnamed.uKeeperCape);
    fringeSoil = mix(soil, mix(vec3<f32>(0.155f, 0.142f, 0.082f), beachSand * 0.84f, vec3(smoothstep(0.38f, 0.74f, clump_1))),
        vec3(0.36f * duneFringe));
    (*alb) = mix(strand, mix(fringeSoil, ledge, vec3(bare)), vec3(wrackLine));
    (*veg) = (1f - bare) * wrackLine;
    grain_4 = mix(vec3<f32>(turfSlope[0u], 0f, -turfSlope[1u]) * (0.54f + 0.22f * fineTurfVis), stoneRelief * 0.9f, vec3(bare));
    let grainComponents = transpose(spin) * grain_4.xz;
    grain_4[0u] = grainComponents.x;
    grain_4[2u] = grainComponents.y;
    if (length((*normal_6).xz) > 0.005f) {
        localShoreFacingDirection = normalize((*normal_6).xz);
    } else {
        localShoreFacingDirection = vec2<f32>(1f, 0f);
    }
    shoreGrad = localShoreFacingDirection;
    sandN = vec3<f32>(shoreGrad[0u], 0f, shoreGrad[1u]) * (0.085f * sandRip) + vec3<f32>(turfSlope[0u], 0f, -turfSlope[1u]) * (0.07f
        * grainVis * (1f - gravel));
    (*normal_6) = normalize(*normal_6 + (grain_4 - *normal_6 * dot(*normal_6, grain_4)) * wrackLine + sandN * (1f - wrackLine));
    return;

}

// Saturated flats give way to partially drained sand and dry wind deposits.
// Tiny ripples turn with the beach normal and average away at grazing angles.
fn cayStrand(alb_1: ptr<function, vec3<f32>>, N_1: ptr<function, vec3<f32>>, veg_1: ptr<function, f32>, beach: ptr<function, f32>) {
    var wind_2: vec2<f32>;
    var p_22: vec2<f32>;
    var drift_3: f32;
    var fbm3P: vec2<f32>;
    var shoal: f32;
    var vnoiseP: vec2<f32>;
    var waterTable: f32;
    var exposed_2: f32;
    var dry: f32;
    var seep: f32;
    var shells: f32;
    var vnoiseP2: vec2<f32>;
    var pixel_1: f32;
    var drySand: vec3<f32>;
    var wetSand: vec3<f32>;
    var sorted: f32;
    var fbm3P2: vec2<f32>;
    var berm: f32;
    var deposit: f32;
    var kelp: f32;
    var vnoiseP3: vec2<f32>;
    var swale: f32;
    var runners: f32;
    var thatch_1: vec3<f32>;
    var uv_8: vec2<f32>;
    var leaves: vec3<f32>;
    var advance: f32;
    var phase_3: f32;
    var vnoiseP4: vec2<f32>;
    var resolved: f32;
    var ripple_2: f32;
    var uphill: vec2<f32>;
    wind_2 = vec2<f32>(cos(unnamed.uIslS[1u]), sin(unnamed.uIslS[1u]));
    p_22 = vec2<f32>(dot(vLP_1, wind_2), dot(vLP_1, vec2<f32>(-wind_2[1u], wind_2[0u])));
    fbm3P = p_22 * vec2<f32>(0.03f, 0.067f) + unnamed.uIslS.zw;
    let fbm3Sample = fbm3(&fbm3P);
    drift_3 = fbm3Sample;
    vnoiseP = p_22 * 0.061f + vec2(2.1f * drift_3);
    let vnoiseSample = vnoise(&vnoiseP);
    shoal = vnoiseSample;
    waterTable = 0.13f + unnamed.uBreakerReach * 0.38f + 0.49f * (drift_3 - 0.5f) + 0.15f * (shoal - 0.5f);
    exposed_2 = vH_1 - waterTable;
    dry = smoothstep(-0.07f, 0.7f, exposed_2);
    seep = 1f - smoothstep(-0.53f, 0.03f, exposed_2);
    vnoiseP2 = p_22 * vec2<f32>(0.48f, 0.83f) + vec2(1.72f * shoal);
    let vnoiseSample2 = vnoise(&vnoiseP2);
    shells = vnoiseSample2;
    pixel_1 = max(length(dpdx(p_22)), length(dpdy(p_22)));
    shells = mix(shells, 0.5f, smoothstep(0.38f, 1.75f, pixel_1));
    drySand = mix(vec3<f32>(0.355f, 0.298f, 0.18f), vec3<f32>(0.7f, 0.616f, 0.416f), vec3(0.22f + 0.57f * drift_3 + 0.19f * shells));
    wetSand = mix(vec3<f32>(0.084f, 0.109f, 0.1f), vec3<f32>(0.37f, 0.311f, 0.226f), vec3(0.16f + 0.49f * drift_3 + 0.3f * shells));
    fbm3P2 = p_22 * vec2<f32>(0.21f, 0.59f) + vec2<f32>(0.8f * shoal, 2.7f * drift_3);
    let fbm3Sample2 = fbm3(&fbm3P2);
    sorted = fbm3Sample2;
    (*alb_1) = mix(wetSand, drySand, vec3(dry)) * (0.62f + 0.43f * sorted + 0.32f * shells);
    // Salt spray deposits broken, narrow wrack at the upper wash line.
    berm = exposed_2 - 0.45f - 0.24f * shoal - 0.11f * shells;
    deposit = (1f - smoothstep(0.022f, 0.19f + fwidth(berm), abs(berm))) * smoothstep(0.45f, 0.66f, drift_3 + 0.32f * (shells - 0.48f));
    vnoiseP3 = p_22 * vec2<f32>(0.82f, 2.7f) + vec2<f32>(1.2f * shells, 1.7f * shoal);
    let vnoiseSample3 = vnoise(&vnoiseP3);
    kelp = vnoiseSample3;
    deposit = deposit * mix(0.28f, smoothstep(0.34f, 0.69f, kelp), 1f - smoothstep(0.22f, 1.1f, pixel_1));
    (*alb_1) = mix(*alb_1, vec3<f32>(0.121f, 0.103f, 0.06f), vec3(deposit * 0.75f));
    // Sand held by pioneer plants is greyer, with bare blowouts between mats.
    swale = sin(0.059f * p_22[1u] + 0.021f * p_22[0u] + unnamed.uIslS[0u] + 0.96f * sin(0.033f * p_22[0u] + unnamed.uIslS[2u]));
    runners = 0.27f * swale + 0.6f * drift_3 + 0.29f * shoal + 0.12f * sorted;
    (*veg_1) = smoothstep(0.73f, 1.45f, vH_1 + 0.5f * (shoal - 0.35f)) * smoothstep(0.23f, 0.62f, runners);
    thatch_1 = mix(vec3<f32>(0.053f, 0.078f, 0.034f), vec3<f32>(0.184f, 0.172f, 0.085f), vec3(0.41f * drift_3 + 0.59f * shells));
    if (unnamed.uSurfaceReady != 0u) {
        uv_8 = p_22 * vec2<f32>(0.081f, 0.13f) + vec2<f32>(1.4f * shoal, 0.73f * drift_3);
        let uv8Value = uv_8;
        let sampleBeachSurfaceLayerCoords = vec3<f32>(uv8Value.x, uv8Value.y, 2f);
        leaves = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleBeachSurfaceLayerCoords.x, sampleBeachSurfaceLayerCoords.y), i32(sampleBeachSurfaceLayerCoords.z)).xyz;
        thatch_1 = thatch_1 * (0.39f + 1.44f * dot(leaves, vec3<f32>(0.21f, 0.72f, 0.07f)));
    }
    (*alb_1) = mix(*alb_1, thatch_1, vec3(*veg_1 * 0.98f));
    advance = length(vLP_1 + wind_2 * (0.44f * unnamed.uIsl[2u])) + 0.27f * p_22[1u];
    let advanceValue = advance;
    vnoiseP4 = p_22 * 0.26f;
    let vnoiseSample4 = vnoise(&vnoiseP4);
    phase_3 = advanceValue * 2.5f + 2.4f * vnoiseSample4 + 1.1f * shoal;
    resolved = 1f - smoothstep(0.14f, 0.49f, fwidth(phase_3));
    ripple_2 = sin(6.2831855f * phase_3) * resolved * (0.26f + 0.74f * shoal) * (1f - 0.65f * *veg_1);
    uphill = (vLP_1 + wind_2 * (0.44f * unnamed.uIsl[2u])) / vec2(max(1f, length(vLP_1 + wind_2 * (0.44f * unnamed.uIsl[2u]))));
    (*N_1) = normalize(*N_1 + vec3<f32>(uphill[0u], 0f, uphill[1u]) * (0.1f * ripple_2));
    (*alb_1) = *alb_1 * (1f + 0.053f * ripple_2 - 0.12f * seep);
    (*beach) = mix(0.12f, 0.95f, dry);
    return;

}

// Beds cross the crown, vault and low shelves at the same elevation.
// The lip thins out on exposed faces, leaving pale carbonate between beds.
fn limestoneBeds(local_14: ptr<function, vec2<f32>>, height_5: ptr<function, f32>, normal_7: ptr<function, vec3<f32>>, albedo: ptr<function, vec3<f32>>) -> f32 {
    var strike_2: f32;
    var face_4: vec2<f32>;
    var warp_1: f32;
    var stoneNoiseP: vec2<f32>;
    var grain_5: f32;
    var stoneNoiseP2: vec2<f32>;
    var course: f32;
    var layer_5: f32;
    var edge: f32;
    var span_4: f32;
    var resolve: f32;
    var split_2: f32;
    var stoneNoiseP3: vec2<f32>;
    var lip_5: f32;
    var seam: f32;
    var stoneHashP: vec2<f32>;
    var fault_1: f32;
    var tone: f32;
    var stoneHashP2: vec2<f32>;
    var gravel_1: f32;
    var rub: f32;
    var stoneNoiseP4: vec2<f32>;
    var slip_2: f32;
    var chips: f32;
    var w_2: vec3<f32>;
    var dip: vec2<f32>;
    var capUV: vec2<f32>;
    var xUV: vec2<f32>;
    var zUV: vec2<f32>;
    var cap_2: vec3<f32>;
    var faceX_1: vec3<f32>;
    var faceZ_1: vec3<f32>;
    var scan_1: vec3<f32>;
    var patina: f32;
    var marl: vec3<f32>;
    strike_2 = dot(*local_14, vec2<f32>(0.91f, 0.413f));
    face_4 = vec2<f32>(strike_2, *height_5 + 0.24f * dot(*local_14, vec2<f32>(-0.413f, 0.91f)));
    stoneNoiseP = face_4 * 0.23f;
    let stoneNoiseSample = stoneNoise(&stoneNoiseP);
    warp_1 = stoneNoiseSample;
    stoneNoiseP2 = face_4 * vec2<f32>(1.1f, 1.8f) + vec2(0.73f * warp_1);
    let stoneNoiseSample2 = stoneNoise(&stoneNoiseP2);
    grain_5 = stoneNoiseSample2;
    course = 0.68f * *height_5 + 0.08f * strike_2 + 0.72f * warp_1 + 0.17f * grain_5;
    layer_5 = floor(course);
    edge = abs(fract(course) - 0.46f);
    span_4 = fwidth(course);
    resolve = 1f - smoothstep(0.24f, 0.66f, span_4);
    stoneNoiseP3 = vec2<f32>(strike_2 * 0.49f, layer_5 * 1.43f) + vec2(warp_1 * 0.41f);
    let stoneNoiseSample3 = stoneNoise(&stoneNoiseP3);
    split_2 = stoneNoiseSample3;
    lip_5 = (1f - smoothstep(0.022f, 0.11f + min(span_4, 0.15f), edge)) * resolve * smoothstep(0.29f, 0.65f, split_2);
    let strike2Value = strike_2;
    let face41uValue = face_4[1u];
    stoneHashP = vec2<f32>(layer_5, 6.2f);
    let stoneHashSample = stoneHash(&stoneHashP);
    seam = abs(fract(strike2Value * 0.29f + 0.12f * face41uValue + 0.82f * stoneHashSample + 0.24f * grain_5) - 0.48f);
    fault_1 = (1f - smoothstep(0.024f, 0.12f + min(fwidth(seam), 0.16f), seam)) * resolve * smoothstep(0.46f, 0.77f, warp_1 + 0.23f
        * grain_5);
    stoneHashP2 = vec2<f32>(layer_5, 3.7f);
    let stoneHashSample2 = stoneHash(&stoneHashP2);
    tone = (0.5f - stoneHashSample2) * resolve * smoothstep(0.02f, 0.19f, min(fract(course), 1f - fract(course)));
    gravel_1 = (grain_5 - 0.5f) * (1f - smoothstep(0.4f, 1.4f, fwidth(face_4[0u]) + fwidth(face_4[1u])));
    stoneNoiseP4 = face_4 * vec2<f32>(0.59f, 0.72f) + vec2<f32>(0.84f, 0.54f) * warp_1;
    let stoneNoiseSample4 = stoneNoise(&stoneNoiseP4);
    rub = stoneNoiseSample4;
    slip_2 = smoothstep(0.5f, 0.72f, rub + 0.19f * (grain_5 - 0.5f));
    (*albedo) = *albedo * (mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.87f, 0.77f, 0.68f), vec3(0.48f * smoothstep(0.43f, 0.76f, split_2
        + 0.26f * tone))) * (0.89f + 0.28f * tone + 0.44f * gravel_1 + 0.21f * slip_2 - 0.36f * lip_5 - 0.39f * fault_1));
    // Fractured limestone exposes bedding on the walls and a weathered scan on
    // the roof. Each uses metres in its own plane, including inside the tunnel.
    chips = 0.46f;
    if (unnamed.uSurfaceReady != 0u) {
        w_2 = *normal_7 * *normal_7;
        w_2 = w_2 * w_2;
        w_2 = w_2 / vec3(max(0.0001f, dot(w_2, vec3<f32>(1f, 1f, 1f))));
        dip = vec2<f32>(0.12f * *height_5 + 0.53f * warp_1, -0.07f * *height_5 + 0.81f * warp_1);
        capUV = mat2x2<f32>(vec2<f32>(0.91f, -0.415f), vec2<f32>(0.415f, 0.91f)) * *local_14 / vec2(17.5f) + dip * 0.066f;
        xUV = vec2<f32>((*local_14)[1u] + 0.55f * warp_1, *height_5 - 0.085f * (*local_14)[1u]) / vec2(6.7f);
        zUV = vec2<f32>((*local_14)[0u] + 0.81f * warp_1, *height_5 + 0.13f * (*local_14)[0u]) / vec2(6.7f);
        let capUVValue = capUV;
        let sampleCapLayerCoords = vec3<f32>(capUVValue.x, capUVValue.y, 0f);
        cap_2 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleCapLayerCoords.x, sampleCapLayerCoords.y), i32(sampleCapLayerCoords.z)).xyz;
        let xUVValue = xUV;
        let sampleXFaceLayerCoords = vec3<f32>(xUVValue.x, xUVValue.y, 1f);
        faceX_1 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleXFaceLayerCoords.x, sampleXFaceLayerCoords.y),
            i32(sampleXFaceLayerCoords.z)).xyz;
        let zUVValue = zUV;
        let sampleZFaceLayerCoords = vec3<f32>(zUVValue.x, zUVValue.y, 1f);
        faceZ_1 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleZFaceLayerCoords.x, sampleZFaceLayerCoords.y),
            i32(sampleZFaceLayerCoords.z)).xyz;
        scan_1 = cap_2 * w_2[1u] + faceX_1 * w_2[0u] + faceZ_1 * w_2[2u];
        chips = dot(scan_1, vec3<f32>(0.21f, 0.72f, 0.07f));
        patina = smoothstep(0.36f, 0.71f, 0.51f * warp_1 + 0.24f * split_2 + 0.25f * chips);
        marl = mix(vec3<f32>(0.69f, 0.7f, 0.67f), vec3<f32>(1.03f, 0.93f, 0.76f), vec3(patina));
        (*albedo) = *albedo * (marl * (0.49f + 0.86f * chips + 0.23f * grain_5));
    }
    return (((((0.12f*warp_1)+(0.11f*slip_2))+(0.037f*(grain_5-0.5f)))+(0.22f*chips))-(0.028f*fault_1));

}

fn basaltFace(uv_9: ptr<function, vec2<f32>>) -> vec3<f32> {
    var q_7: vec2<f32>;
    var vnoiseP: vec2<f32>;
    var cell_9: vec2<f32>;
    var within: vec2<f32>;
    var near_2: f32;
    var next: f32;
    var face_5: f32;
    var j_3: i32;
    var i_16: i32;
    var offset_1: vec2<f32>;
    var id_2: vec2<f32>;
    var seed_3: f32;
    var hash12P: vec2<f32>;
    var delta_3: vec2<f32>;
    var hash12P2: vec2<f32>;
    var d_12: f32;
    var gap_1: f32;
    var joint_2: f32;
    var chips_1: f32;
    var fbm3P: vec2<f32>;
    q_7 = *uv_9 * vec2<f32>(0.34f, 0.09f);
    vnoiseP = *uv_9 * 0.17f;
    let vnoiseSample = vnoise(&vnoiseP);
    q_7[0u] = q_7[0u] + (0.21f * vnoiseSample + 0.13f * q_7[1u]);
    cell_9 = floor(q_7);
    within = fract(q_7);
    near_2 = 8f;
    next = 8f;
    face_5 = 0f;
    j_3 = -1i;
    loop {
        if (j_3 <= 1i) {
            i_16 = -1i;
            loop {
                if (i_16 <= 1i) {
                    offset_1 = vec2<f32>(f32(i_16), f32(j_3));
                    id_2 = cell_9 + offset_1;
                    hash12P = id_2 + vec2(2.79f);
                    let hash12Sample = hash12(&hash12P);
                    seed_3 = hash12Sample;
                    let offset1Value = offset_1;
                    let seed3Value = seed_3;
                    hash12P2 = id_2 + vec2(17.6f);
                    let hash12Sample2 = hash12(&hash12P2);
                    delta_3 = offset1Value + vec2(0.15f) + vec2<f32>(seed3Value, hash12Sample2) * 0.7f - within;
                    d_12 = dot(delta_3, delta_3);
                    if (d_12 < near_2) {
                        next = near_2;
                        near_2 = d_12;
                        face_5 = seed_3;
                    } else {
                        next = min(next, d_12);
                    }
                    continue;
                } else {
                    break;
                }
                continuing {
                    i_16 = i_16 + 1i;
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            j_3 = j_3 + 1i;
        }
    }
    gap_1 = next - near_2;
    joint_2 = 1f - smoothstep(0.018f, 0.11f + fwidth(gap_1), gap_1);
    fbm3P = *uv_9 * vec2<f32>(0.97f, 0.62f) + vec2(face_5);
    let fbm3Sample = fbm3(&fbm3P);
    chips_1 = fbm3Sample;
    return vec3<f32>(joint_2, 0.2f * face_5 + 0.19f * chips_1 - 0.21f * joint_2, 0.45f * face_5 + 0.55f * chips_1);

}

fn clipIslandBed() {
    if (vH_1 < select(-2.5f, 0f, (unnamed.uReflectionPass > 0.5f))) {
        discard;
    }
    return;

}

fn shadeLand() {
    var N_2: vec3<f32>;
    var V: vec3<f32>;
    var dist: f32;
    var slope_6: f32;
    var n1_: f32;
    var vnoiseP: vec2<f32>;
    var n2_: f32;
    var vnoiseP2: vec2<f32>;
    var n3_: f32;
    var vnoiseP3: vec2<f32>;
    var rock_1: vec3<f32>;
    var weight_4: vec3<f32>;
    var xFace: vec2<f32>;
    var zFace: vec2<f32>;
    var crown: vec2<f32>;
    var planes: vec3<f32>;
    var basaltFaceUv: vec2<f32>;
    var basaltFaceUv2: vec2<f32>;
    var basaltFaceUv3: vec2<f32>;
    var luma: f32;
    var grain_6: f32;
    var sx: vec3<f32>;
    var sz: vec3<f32>;
    var top_1: vec3<f32>;
    var stone: vec3<f32>;
    var joint_3: f32;
    var mineral_1: f32;
    var moss: f32;
    var relief_5: f32;
    var close_2: f32;
    var bed_1: vec2<f32>;
    var pocket: f32;
    var fbm3P: vec2<f32>;
    var talus: f32;
    var fracture_2: f32;
    var rockBed: vec2<f32>;
    var flakes: f32;
    var fbm3P2: vec2<f32>;
    var chips_2: f32;
    var vnoiseP4: vec2<f32>;
    var traces: f32;
    var fbm3P3: vec2<f32>;
    var seams: f32;
    var lithology_1: f32;
    var stone_1: vec3<f32>;
    var run_2: f32;
    var crossRun: f32;
    var colCoord: f32;
    var vnoiseP5: vec2<f32>;
    var colId: f32;
    var colF: f32;
    var colFacet: f32;
    var colGroove: f32;
    var colTone: f32;
    var hash12P: vec2<f32>;
    var pitch: f32;
    var vnoiseP6: vec2<f32>;
    var vnoiseP7: vec2<f32>;
    var slab: f32;
    var bend_2: f32;
    var vnoiseP8: vec2<f32>;
    var split_3: f32;
    var mouth: f32;
    var across_2: f32;
    var fbm3P4: vec2<f32>;
    var chips_3: f32;
    var fbm3P5: vec2<f32>;
    var broken_1: f32;
    var plane: f32;
    var exposed_3: f32;
    var basalt: vec3<f32>;
    var runoff: f32;
    var fbm3P6: vec2<f32>;
    var wash: f32;
    var brow: f32;
    var skin_1: vec3<f32>;
    var dx_2: vec3<f32>;
    var dy_2: vec3<f32>;
    var tx_1: vec3<f32>;
    var tz: vec3<f32>;
    var det_1: f32;
    var gradient: vec3<f32>;
    var seam_1: f32;
    var recess: f32;
    var relief_6: f32;
    var limestoneBedsLocal: vec2<f32>;
    var limestoneBedsHeight: f32;
    var limestoneBedsNormal: vec3<f32>;
    var limestoneBedsAlbedo: vec3<f32>;
    var dx_3: vec3<f32>;
    var dy_3: vec3<f32>;
    var tx_2: vec3<f32>;
    var ty_1: vec3<f32>;
    var det_2: f32;
    var reliefSlope: vec3<f32>;
    var clumpM: f32;
    var fbm3P7: vec2<f32>;
    var clumpF: f32;
    var fbm3P8: vec2<f32>;
    var tuftF: f32;
    var vnoiseP9: vec2<f32>;
    var grass: vec3<f32>;
    var forest: vec3<f32>;
    var sand_1: vec3<f32>;
    var vegK: f32;
    var localAVegetationFactor: f32;
    var localBVegetationByIslandType: f32;
    var localCVegetationForRemainingTypes: f32;
    var slopeScale: f32;
    var bermH: f32;
    var bermW: f32;
    var veg_2: f32;
    var vc: vec3<f32>;
    var alb_2: vec3<f32>;
    var beach_1: f32;
    var cayStrandAlb: vec3<f32>;
    var cayStrandN: vec3<f32>;
    var cayStrandVeg: f32;
    var cayStrandBeach: f32;
    var coastalSurfaceAlb: vec3<f32>;
    var coastalSurfaceNormal: vec3<f32>;
    var coastalSurfaceVeg: f32;
    var coastalSurfaceSand: vec3<f32>;
    var coastPx: f32;
    var midVis: f32;
    var fineVis: f32;
    var gSlope: vec2<f32>;
    var turfLuma: f32;
    var uv1_: vec2<f32>;
    var uv2_: vec2<f32>;
    var t1_: vec3<f32>;
    var t2_: vec3<f32>;
    var s1_: vec2<f32>;
    var s2_: vec2<f32>;
    var l1_: f32;
    var l2_: f32;
    var scrubPatch: f32;
    var dryMarram: f32;
    var deepTurf: vec3<f32>;
    var richGrass: vec3<f32>;
    var loamy: f32;
    var ripArg: f32;
    var ripVis_1: f32;
    var sandRip_1: f32;
    var sandGrain_1: f32;
    var wrackH: f32;
    var wrackW: f32;
    var wrackOffset: f32;
    var driftLine: f32;
    var coralSand: vec3<f32>;
    var berm_1: f32;
    var pioneerTuft: f32;
    var pionSand: vec3<f32>;
    var shoreDir: vec2<f32>;
    var localShoreNormalXZ: vec2<f32>;
    var turfN: vec3<f32>;
    var sandN_1: vec3<f32>;
    var upland: f32;
    var ridgeA_1: f32;
    var fbm3P9: vec2<f32>;
    var ridgeB_1: f32;
    var fbm3P10: vec2<f32>;
    var gully: f32;
    var rDx: vec3<f32>;
    var rDy: vec3<f32>;
    var rTx: vec3<f32>;
    var rTy: vec3<f32>;
    var rDet: f32;
    var rGrad: vec3<f32>;
    var strike_3: f32;
    var split_4: f32;
    var outcrop_1: f32;
    var heather: f32;
    var litter: vec3<f32>;
    var granite: vec3<f32>;
    var bedding_1: vec2<f32>;
    var crust: f32;
    var fbm3P11: vec2<f32>;
    var shelf: f32;
    var marl_1: f32;
    var fbm3P12: vec2<f32>;
    var talus_1: vec3<f32>;
    var litter_1: vec3<f32>;
    var sand_2: vec3<f32>;
    var outletIceGround: vec2<f32>;
    var outletIceH: f32;
    var outletIceN: vec3<f32>;
    var southern: f32;
    var a_6: f32;
    var arc: f32;
    var wrapped: f32;
    var broad_2: f32;
    var fbm3P13: vec2<f32>;
    var flutes: f32;
    var fbm3P14: vec2<f32>;
    var fbm3P15: vec2<f32>;
    var bed_2: f32;
    var ribbon: f32;
    var py: vec2<f32>;
    var px: vec2<f32>;
    var side_4: f32;
    var footprint: f32;
    var plateWeight: f32;
    var plates_1: f32;
    var grit_2: f32;
    var split_5: f32;
    var fbm3P16: vec2<f32>;
    var fbm3P17: vec2<f32>;
    var grainWeight: f32;
    var fbm3P18: vec2<f32>;
    var fbm3P19: vec2<f32>;
    var faults_1: vec2<f32>;
    var fw: vec2<f32>;
    var cracks: vec2<f32>;
    var exposed_4: f32;
    var rock_2: f32;
    var ice_1: vec3<f32>;
    var till: vec3<f32>;
    var snowline: f32;
    var snow: vec3<f32>;
    var relief_7: f32;
    var dx_4: vec3<f32>;
    var dy_4: vec3<f32>;
    var tx_3: vec3<f32>;
    var ty_2: vec3<f32>;
    var det_3: f32;
    var grad: vec3<f32>;
    var stratum_1: f32;
    var tide: f32;
    var wetLedgeLocal: vec2<f32>;
    var wetLedgeHeight: f32;
    var wetLedgeUp: f32;
    var wetLedgeGrain: f32;
    var swashReach: f32;
    var swashCurve: f32;
    var swashW: f32;
    var swashBand: f32;
    var swashMask: f32;
    var swash: f32;
    var wetMirror: f32;
    var wrack: f32;
    var campArea: f32;
    var campRoof: f32;
    var campShadow: f32;
    var campPuddle: f32;
    var campContact: f32;
    var delta_4: vec2<f32>;
    var uv_10: vec2<f32>;
    var a_7: vec2<f32>;
    var line: vec2<f32>;
    var path_1: f32;
    var traffic: f32;
    var inside: f32;
    var sun_7: vec3<f32>;
    var local_campLightDirection: vec3<f32>;
    var sunUV: vec2<f32>;
    var span_5: f32;
    var slope_7: f32;
    var roofLine: f32;
    var t_3: f32;
    var hit_1: vec2<f32>;
    var roofEdge: f32;
    var wet_2: f32;
    var grit_3: f32;
    var vnoiseP10: vec2<f32>;
    var earth: vec3<f32>;
    var tex: vec2<f32>;
    var surface_3: vec3<f32>;
    var scan_2: f32;
    var slope_8: vec2<f32>;
    var cover_2: f32;
    var campSoot: f32;
    var bench: vec2<f32>;
    var seatShade: f32;
    var tiled: vec2<f32>;
    var id_3: vec2<f32>;
    var centre_2: vec2<f32>;
    var hash12P2: vec2<f32>;
    var hash12P3: vec2<f32>;
    var r_3: vec2<f32>;
    var phase_4: f32;
    var hash12P4: vec2<f32>;
    var edge_1: f32;
    var ring: f32;
    var ndl_1: f32;
    var clouds: vec2<f32>;
    var cloudLightAtRel: vec3<f32>;
    var cloudLightAtSun: vec3<f32>;
    var cloudLightAtMoon: vec3<f32>;
    var cloudLightAtRadiance: vec2<f32>;
    var solidLightAtWorld: vec3<f32>;
    var solidLightAtNormal: vec3<f32>;
    var solidLightAtSun: vec3<f32>;
    var solidLightAtMoon: vec3<f32>;
    var skyVisibility: f32;
    var moonlit: bool;
    var visibility: vec2<f32>;
    var local_coastalLightDirection: vec3<f32>;
    var coastalVisibilitySite: vec2<f32>;
    var coastalVisibilityHeight: f32;
    var coastalVisibilityLight: vec3<f32>;
    var local_sunMoonVisibility: vec2<f32>;
    var sunlight: vec3<f32>;
    var moonlight: vec3<f32>;
    var lit_6: vec3<f32>;
    var diffuseSkyN: vec3<f32>;
    var diffuseSkySun: vec3<f32>;
    var diffuseSkyLower: vec3<f32>;
    var diffuseSkyUpper: vec3<f32>;
    var strikeSurfaceLightN: vec3<f32>;
    var strikeSurfaceLightPoint: vec3<f32>;
    var col_4: vec3<f32>;
    var toFire: vec3<f32>;
    var d2_: f32;
    var fireLight: vec3<f32>;
    var R: vec3<f32>;
    var fresnel: f32;
    var skyProbeUVD: vec3<f32>;
    var skyRadianceAtUv: vec2<f32>;
    var skyRadianceAtLod: f32;
    var ledgeSkyNormal: vec3<f32>;
    var ledgeSkyView: vec3<f32>;
    var ledgeSkyWet: f32;
    var swR: vec3<f32>;
    var swFr: f32;
    var skyProbeUVD2: vec3<f32>;
    var skyRadianceAtUv2: vec2<f32>;
    var skyRadianceAtLod2: f32;
    var hd: vec3<f32>;
    var hor_1: vec3<f32>;
    var skyColD: vec3<f32>;
    var skyColWithSun: bool;
    var skyColWithClouds: bool;
    var dryHeight: f32;
    var clearUpland: f32;
    var air: f32;
    var a_8: f32;
    var horizonFog: vec3<f32>;
    var salt: vec3<f32>;
    var bankHorizonD: vec3<f32>;
    var localMist: f32;
    var lowBank: vec3<f32>;
    var skyProbeUVD3: vec3<f32>;
    var skyRadianceAtUv3: vec2<f32>;
    var skyRadianceAtLod3: f32;
    var rainPath: f32;
    var rainPath_1: f32;
    var offshoreViewD: vec3<f32>;
    var offshoreViewRange: f32;
    var offshoreViewFairCover: f32;
    var offshoreViewCol: vec3<f32>;
    var offshoreViewWater: f32;
    var conditionAIsTerracedIsland: bool;
    var conditionBIsTerracedBeach: bool;
    var conditionCIslandHasBedrock: bool;
    var conditionDSurveyMaterialAvailable: bool;
    var conditionEOutsideWorldCoast: bool;
    var conditionOutsidePineCoast: bool;
    var conditionOutsideSilt: bool;
    var condition_outsideLimestone: bool;
    var condition_pineCampPresent: bool;
    clearSun = 1f;
    clipIslandBed();
    N_2 = normalize(vN_1);
    V = unnamed.uCamPos - vW_1;
    dist = length(V);
    V = V / vec3(dist);
    slope_6 = 1f - N_2[1u];
    vnoiseP = vLP_1 * 0.09f;
    let vnoiseSample = vnoise(&vnoiseP);
    n1_ = vnoiseSample;
    vnoiseP2 = vLP_1 * 0.6f + vec2(3f);
    let vnoiseSample2 = vnoise(&vnoiseP2);
    n2_ = vnoiseSample2;
    vnoiseP3 = vLP_1 * 0.02f + vec2(7f);
    let vnoiseSample3 = vnoise(&vnoiseP3);
    n3_ = vnoiseSample3;
    rock_1 = mix(vec3<f32>(0.11f, 0.105f, 0.1f), vec3<f32>(0.24f, 0.2f, 0.17f), vec3(unnamed.uWarm)) * (0.7f + 0.5f * n1_) * (0.85f
        + 0.3f * n2_);
    if (unnamed.uIslType > 2.5f) {
        weight_4 = N_2 * N_2;
        weight_4 = weight_4 * weight_4;
        weight_4 = weight_4 / vec3(dot(weight_4, vec3<f32>(1f, 1f, 1f)));
        xFace = vec2<f32>(vLP_1[1u] + 0.13f * vH_1, vH_1);
        zFace = vec2<f32>(vLP_1[0u] - 0.15f * vH_1, vH_1) + vec2(7f);
        crown = mat2x2<f32>(vec2<f32>(0.89f, -0.456f), vec2<f32>(0.456f, 0.89f)) * vLP_1;
        let weight40uValue = weight_4[0u];
        basaltFaceUv = xFace;
        let basaltFaceSample = basaltFace(&basaltFaceUv);
        let weight42uValue = weight_4[2u];
        basaltFaceUv2 = zFace;
        let basaltFaceSample2 = basaltFace(&basaltFaceUv2);
        let weight41uValue = weight_4[1u];
        basaltFaceUv3 = vec2<f32>(crown[0u], 2.6f * crown[1u]);
        let basaltFaceSample3 = basaltFace(&basaltFaceUv3);
        planes = basaltFaceSample * weight40uValue + basaltFaceSample2 * weight42uValue + basaltFaceSample3 * weight41uValue;
        luma = 0.48f;
        grain_6 = 0.5f;
        if (unnamed.uSurfaceReady != 0u) {
            let xFaceValue = xFace / vec2(20.002f);
            let rockXFaceCoords = vec3<f32>(xFaceValue.x, xFaceValue.y, 0f);
            sx = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(rockXFaceCoords.x, rockXFaceCoords.y), i32(rockXFaceCoords.z)).xyz;
            let zFaceValue = zFace / vec2(20.002f);
            let sampleRockZFaceCoords = vec3<f32>(zFaceValue.x, zFaceValue.y, 0f);
            sz = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleRockZFaceCoords.x, sampleRockZFaceCoords.y),
                i32(sampleRockZFaceCoords.z)).xyz;
            let crownValue = crown / vec2(20.002f);
            let sample_crownRockCoords = vec3<f32>(crownValue.x, crownValue.y, 0f);
            top_1 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_crownRockCoords.x, sample_crownRockCoords.y),
                i32(sample_crownRockCoords.z)).xyz;
            stone = sx * weight_4[0u] + top_1 * weight_4[1u] + sz * weight_4[2u];
            luma = dot(stone, vec3<f32>(0.21f, 0.72f, 0.07f));
            let crownValue2 = crown / vec2(6.8f);
            let sample_crownSoilCoords = vec3<f32>(crownValue2.x, crownValue2.y, 2f);
            grain_6 = dot(textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_crownSoilCoords.x, sample_crownSoilCoords.y),
                i32(sample_crownSoilCoords.z)).xyz, vec3<f32>(0.21f, 0.72f, 0.07f));
        }
        joint_3 = planes[0u];
        mineral_1 = smoothstep(0.23f, 0.77f, 0.26f * planes[2u] + 0.52f * luma + 0.22f * n3_);
        rock_1 = mix(vec3<f32>(0.037f, 0.047f, 0.054f), vec3<f32>(0.192f, 0.189f, 0.164f), vec3(mineral_1)) * (0.96f - 0.22f * joint_3);
        moss = smoothstep(0.18f, 0.46f, grain_6) * smoothstep(0.39f, 0.74f, N_2[1u]) * smoothstep(0.36f, 0.67f, n3_);
        rock_1 = mix(rock_1, vec3<f32>(0.13f, 0.129f, 0.071f) * (0.58f + 0.67f * n1_), vec3(0.46f * moss));
        relief_5 = 0.19f * planes[1u] + 0.25f * luma - 0.08f * joint_3;
        let uReliefSurvey0uValue = unnamed.uReliefSurvey[0u];
        let distValue = dist;
        if ((uReliefSurvey0uValue > 0f) && (distValue < 1500f)) {
            close_2 = 1f - smoothstep(750f, 1500f, dist);
            bed_1 = vec2<f32>(crown[0u] * 0.027f + 0.011f * vH_1, crown[1u] * 0.021f - 0.015f * vH_1);
            fbm3P = bed_1 + unnamed.uIslS.xy;
            let fbm3Sample = fbm3(&fbm3P);
            pocket = fbm3Sample;
            talus = smoothstep(0.43f, 0.73f, pocket + 0.17f * (grain_6 - 0.5f)) * smoothstep(0.46f, 0.9f, N_2[1u]);
            fracture_2 = smoothstep(0.58f, 0.78f, pocket + 0.17f * (n1_ - 0.5f)) * (0.17f + 0.66f * (1f - weight_4[1u]));
            rockBed = vec2<f32>(crown[0u] * 0.39f + vH_1 * 0.12f, crown[1u] * 0.18f + vH_1 * 0.48f);
            fbm3P2 = rockBed + vec2<f32>(2.8f * pocket, 1.9f * grain_6);
            let fbm3Sample2 = fbm3(&fbm3P2);
            flakes = fbm3Sample2;
            vnoiseP4 = crown * 1.37f + vec2<f32>(0.28f * vH_1, 2.7f * flakes);
            let vnoiseSample4 = vnoise(&vnoiseP4);
            chips_2 = vnoiseSample4;
            fbm3P3 = vec2<f32>(rockBed[0u] * 0.35f, rockBed[1u] * 1.85f) + vec2(3.2f * flakes);
            let fbm3Sample3 = fbm3(&fbm3P3);
            traces = fbm3Sample3;
            seams = smoothstep(0.51f, 0.74f, traces) * smoothstep(0.33f, 0.65f, pocket);
            lithology_1 = clamp(0.47f + 0.65f * (pocket - 0.5f) + 0.57f * (luma - 0.48f) + 0.8f * (flakes - 0.48f) + 0.32f * (chips_2
                - 0.5f), 0f, 1f);
            stone_1 = mix(vec3<f32>(0.023f, 0.035f, 0.042f), vec3<f32>(0.177f, 0.171f, 0.147f), vec3(lithology_1));
            stone_1 = mix(stone_1, vec3<f32>(0.115f, 0.122f, 0.103f) * (0.52f + 0.66f * flakes + 0.28f * chips_2), vec3(talus * 0.45f));
            stone_1 = stone_1 * (1f - 0.24f * joint_3 * fracture_2 - 0.32f * seams);
            rock_1 = mix(rock_1, stone_1, vec3(close_2));
            relief_5 = mix(relief_5, 0.16f * luma + 0.2f * flakes + 0.085f * chips_2 - 0.11f * seams + fracture_2 * (0.13f * planes[1u]
                - 0.08f * joint_3), close_2);
        }
        if (unnamed.uNeedleCoast > 0.5f) {
            run_2 = dot(vLP_1, vec2<f32>(0.77f, -0.639f));
            crossRun = dot(vLP_1, vec2<f32>(0.639f, 0.77f));
            let run2Value = run_2;
            let crossRunValue = crossRun;
            vnoiseP5 = vec2<f32>(0.06f * run_2, 0.02f * vH_1);
            let vnoiseSample5 = vnoise(&vnoiseP5);
            colCoord = run2Value * 0.27f + crossRunValue * 0.16f + 0.35f * vnoiseSample5;
            colId = floor(colCoord);
            colF = fract(colCoord);
            colFacet = (colF - 0.5f) * 2f;
            colGroove = 1f - smoothstep(0.02f, 0.13f + fwidth(colCoord), min(colF, 1f - colF));
            hash12P = vec2<f32>(colId, 3.7f);
            let hash12Sample = hash12(&hash12P);
            colTone = hash12Sample;
            let vH1Value = vH_1;
            let run2Value2 = run_2;
            vnoiseP6 = vec2<f32>(0.14f * run_2, 0.041f * vH_1);
            let vnoiseSample6 = vnoise(&vnoiseP6);
            vnoiseP7 = crown * 0.087f;
            let vnoiseSample7 = vnoise(&vnoiseP7);
            pitch = 0.136f * vH1Value + 0.062f * run2Value2 + 1.76f * vnoiseSample6 + 1.13f * vnoiseSample7;
            slab = floor(pitch);
            vnoiseP8 = vec2<f32>(0.27f * run_2, slab + 0.8f);
            let vnoiseSample8 = vnoise(&vnoiseP8);
            bend_2 = vnoiseSample8;
            split_3 = abs(fract(pitch) - (0.34f + 0.22f * bend_2));
            mouth = (1f - smoothstep(0.015f, 0.075f + fwidth(pitch), split_3)) * (1f - smoothstep(0.14f, 0.5f, fwidth(pitch)));
            fbm3P4 = vec2<f32>(0.12f * run_2, 0.041f * vH_1) + vec2(2.1f * planes[2u]);
            let fbm3Sample4 = fbm3(&fbm3P4);
            across_2 = fbm3Sample4;
            fbm3P5 = vec2<f32>(run_2 * 0.49f, vH_1 * 0.78f) + vec2<f32>(2.2f * across_2, 1.1f * bend_2);
            let fbm3Sample5 = fbm3(&fbm3P5);
            chips_3 = fbm3Sample5;
            broken_1 = smoothstep(0.45f, 0.7f, 0.51f * across_2 + 0.36f * bend_2 + 0.13f * chips_3) * smoothstep(0.38f, 0.68f, planes[2u]);
            plane = smoothstep(0.3f, 0.72f, 0.4f * planes[2u] + 0.3f * across_2 + 0.16f * chips_3 + 0.28f * colTone);
            exposed_3 = smoothstep(0.2f, 0.66f, 1f - N_2[1u]) * smoothstep(1.2f, 7.5f, vH_1);
            basalt = mix(vec3<f32>(0.022f, 0.032f, 0.042f), vec3<f32>(0.275f, 0.258f, 0.215f), vec3(0.14f + 0.7f * plane + 0.16f * luma));
            basalt = basalt * ((0.68f + 0.34f * luma + 0.22f * chips_3 - 0.32f * mouth * broken_1) * (1f - 0.42f * colGroove));
            basalt = mix(basalt, vec3<f32>(0.215f, 0.192f, 0.146f) * (0.64f + 0.48f * chips_3), vec3(0.36f * broken_1
                * smoothstep(0.38f, 0.72f, grain_6)));
            fbm3P6 = vec2<f32>(run_2 * 0.24f + 0.021f * vH_1 + 0.18f * sin(0.042f * vH_1), vH_1 * 0.024f);
            let fbm3Sample6 = fbm3(&fbm3P6);
            // The salt-rinsed foot is dense and dark. Above it, runoff follows
            // individual cooling joints and weathering catches intermittent ledges.
            runoff = fbm3Sample6;
            wash = smoothstep(4.5f, 13.5f, vH_1 + 1.2f * chips_3 + 1.4f * across_2);
            brow = smoothstep(0.24f, 0.7f, N_2[1u]) * smoothstep(0.32f, 0.66f, across_2 + 0.18f * chips_3);
            skin_1 = mix(vec3<f32>(0.032f, 0.042f, 0.048f), vec3<f32>(0.27f, 0.245f, 0.185f), vec3(0.18f + 0.52f * across_2 + 0.3f
                * runoff));
            skin_1 = mix(skin_1, vec3<f32>(0.285f, 0.275f, 0.215f) * (0.68f + 0.56f * grain_6), vec3(0.48f * brow));
            basalt = mix(basalt, skin_1, vec3(0.48f * wash));
            basalt = basalt * (0.62f + 0.38f * wash - 0.15f * wash * smoothstep(0.55f, 0.75f, runoff) * (1f - brow));
            rock_1 = mix(rock_1, basalt, vec3(exposed_3));
            relief_5 = relief_5 + exposed_3 * (0.18f * across_2 + 0.1f * chips_3 + 0.22f * colFacet - 0.14f * colGroove - 0.04f * mouth
                * broken_1 - 0.04f * runoff * wash);
        }
        dx_2 = dpdx(vW_1);
        dy_2 = dpdy(vW_1);
        tx_1 = cross(dy_2, N_2);
        tz = cross(N_2, dx_2);
        det_1 = dot(dx_2, tx_1);
        gradient = (tx_1 * dpdx(relief_5) + tz * dpdy(relief_5)) * sign(det_1) / vec3(max(0.001f, abs(det_1)));
        N_2 = normalize(N_2 - gradient / vec3(1f + 1.8f * length(gradient)));
    } else {
        let uIslTypeValue = (unnamed.uIslType > 0.5f);
        conditionAIsTerracedIsland = uIslTypeValue;
        if uIslTypeValue {
            conditionAIsTerracedIsland = (unnamed.uIslType < 1.5f);
        }
        if conditionAIsTerracedIsland {
            seam_1 = 0.5f + 0.5f * cos(vH_1 * 1.27f + dot(vLP_1, vec2<f32>(0.081f, 0.034f)) + 2.4f * n3_);
            recess = smoothstep(0.77f, 0.97f, seam_1) * (1f - smoothstep(0.35f, 1.25f, fwidth(seam_1)));
            rock_1 = mix(vec3<f32>(0.13f, 0.115f, 0.093f), vec3<f32>(0.34f, 0.285f, 0.21f), vec3(0.57f * n1_ + 0.43f * n2_)) * (0.99f
                - 0.29f * recess);
        } else {
            if (unnamed.uLimestone > 0.5f) {
                rock_1 = mix(vec3<f32>(0.24f, 0.218f, 0.172f), vec3<f32>(0.54f, 0.5f, 0.401f), vec3(0.52f * n1_ + 0.48f * n2_));
                limestoneBedsLocal = vLP_1;
                limestoneBedsHeight = vH_1;
                limestoneBedsNormal = N_2;
                limestoneBedsAlbedo = rock_1;
                let limestoneBedsSample = limestoneBeds(&limestoneBedsLocal, &limestoneBedsHeight, &limestoneBedsNormal,
                    &limestoneBedsAlbedo);
                rock_1 = limestoneBedsAlbedo;
                relief_6 = limestoneBedsSample;
                dx_3 = dpdx(vW_1);
                dy_3 = dpdy(vW_1);
                tx_2 = cross(dy_3, N_2);
                ty_1 = cross(N_2, dx_3);
                det_2 = dot(dx_3, tx_2);
                reliefSlope = (tx_2 * dpdx(relief_6) + ty_1 * dpdy(relief_6)) * sign(det_2) / vec3(max(0.0001f, abs(det_2)));
                N_2 = normalize(N_2 - reliefSlope / vec3(1f + 0.75f * length(reliefSlope)));
            }
        }
    }
    rock_1 = rock_1 * (0.9f + 0.1f * sin(vH_1 * 0.35f + n1_ * 2f));
    rock_1 = rock_1 * mix(1f, 0.7f, smoothstep(0.6f, 0.95f, slope_6) * n2_);
    fbm3P7 = vLP_1 * 0.095f + unnamed.uIslS.xy;
    let fbm3Sample7 = fbm3(&fbm3P7);
    clumpM = fbm3Sample7;
    fbm3P8 = vLP_1 * 0.34f + vec2(2.1f * clumpM) + unnamed.uIslS.zw;
    let fbm3Sample8 = fbm3(&fbm3P8);
    clumpF = fbm3Sample8;
    vnoiseP9 = vLP_1 * 1.05f + vec2(1.9f * clumpF);
    let vnoiseSample9 = vnoise(&vnoiseP9);
    tuftF = vnoiseSample9;
    grass = mix(vec3<f32>(0.11f, 0.135f, 0.06f), vec3<f32>(0.078f, 0.132f, 0.042f), vec3(unnamed.uWarm)) * (0.66f + 0.56f * n3_ + 0.28f
        * (clumpM - 0.5f));
    forest = mix(vec3<f32>(0.034f, 0.058f, 0.029f), vec3<f32>(0.024f, 0.056f, 0.024f), vec3(unnamed.uWarm)) * (0.58f + 0.72f * n2_
        + 0.26f * (clumpF - 0.5f));
    sand_1 = mix(vec3<f32>(0.32f, 0.3f, 0.27f), vec3<f32>(0.74f, 0.67f, 0.51f), vec3(unnamed.uWarm)) * (0.9f + 0.2f * n2_);
    if (unnamed.uLimestone > 0.5f) {
        localAVegetationFactor = 0.05f;
    } else {
        if (unnamed.uIslType < 0.5f) {
            localBVegetationByIslandType = 1f;
        } else {
            if (unnamed.uIslType < 1.5f) {
                localCVegetationForRemainingTypes = 0.85f;
            } else {
                localCVegetationForRemainingTypes = select(0.12f, 1f, (unnamed.uIslType < 2.5f));
            }
            localBVegetationByIslandType = localCVegetationForRemainingTypes;
        }
        localAVegetationFactor = localBVegetationByIslandType;
    }
    vegK = localAVegetationFactor;
    slopeScale = mix(0.22f, 1f, smoothstep(0.03f, 0.26f, slope_6));
    bermH = mix(1.75f, 2.45f, slopeScale) + (0.92f * (clumpM - 0.5f) + 0.46f * (clumpF - 0.5f) + 0.18f * (tuftF - 0.5f)) * mix(0.58f,
        1.15f, slopeScale);
    bermW = mix(0.95f, 1.24f, slopeScale);
    veg_2 = (1f - smoothstep(0.3f, 0.55f, slope_6 + n1_ * 0.15f)) * smoothstep(bermH - bermW, bermH + bermW, vH_1) * vegK;
    vc = mix(grass, forest, vec3(smoothstep(0.32f, 0.66f, n1_ * 0.52f + n3_ * 0.48f + 0.24f * (clumpM - 0.5f)) * step(unnamed.uIslType,
        0.5f + unnamed.uWarm)));
    alb_2 = mix(rock_1, vc, vec3(veg_2));
    beach_1 = (1f - smoothstep(bermH - bermW * 1.15f, bermH + bermW * 0.55f, vH_1)) * (1f - smoothstep(0.15f, 0.5f, slope_6));
    if (unnamed.uIslType > 2.5f) {
        sand_1 = mix(rock_1, vec3<f32>(0.16f, 0.172f, 0.168f), vec3(0.36f));
        beach_1 = beach_1 * 0.62f;
    }
    if (unnamed.uLimestone > 0.5f) {
        beach_1 = beach_1 * 0.27f;
    }
    let uIslTypeValue2 = (unnamed.uIslType > 0.5f);
    conditionBIsTerracedBeach = uIslTypeValue2;
    if uIslTypeValue2 {
        conditionBIsTerracedBeach = (unnamed.uIslType < 1.5f);
    }
    if conditionBIsTerracedBeach {
        beach_1 = beach_1 * smoothstep(0.34f, 0.77f, n3_ * 0.64f + n1_ * 0.36f);
    }
    alb_2 = mix(alb_2, sand_1, vec3(beach_1));
    if (unnamed.uSandCay > 0.5f) {
        cayStrandAlb = alb_2;
        cayStrandN = N_2;
        cayStrand((&cayStrandAlb), (&cayStrandN), (&cayStrandVeg), (&cayStrandBeach));
        alb_2 = cayStrandAlb;
        N_2 = cayStrandN;
        veg_2 = cayStrandVeg;
        beach_1 = cayStrandBeach;
    } else {
        let uIslTypeValue3 = (unnamed.uIslType < 2.5f);
        conditionCIslandHasBedrock = uIslTypeValue3;
        if uIslTypeValue3 {
            conditionCIslandHasBedrock = (unnamed.uBedrock[0u] > 0f);
        }
        let phaseTestIslandHasBedrock = conditionCIslandHasBedrock;
        let uSurfaceReadyValue = unnamed.uSurfaceReady;
        let sampleSurfaceAndBedrockReady = (phaseTestIslandHasBedrock && (uSurfaceReadyValue != 0u));
        conditionDSurveyMaterialAvailable = sampleSurfaceAndBedrockReady;
        if sampleSurfaceAndBedrockReady {
            conditionDSurveyMaterialAvailable = (unnamed.uReliefSurvey[0u] > 0f);
        }
        if conditionDSurveyMaterialAvailable {
            coastalSurfaceAlb = alb_2;
            coastalSurfaceNormal = N_2;
            coastalSurfaceVeg = veg_2;
            coastalSurfaceSand = sand_1;
            coastalSurface((&coastalSurfaceAlb), (&coastalSurfaceNormal), (&coastalSurfaceVeg), (&coastalSurfaceSand));
            alb_2 = coastalSurfaceAlb;
            N_2 = coastalSurfaceNormal;
            veg_2 = coastalSurfaceVeg;
        } else {
            let uIslTypeValue4 = (unnamed.uIslType < 2.5f);
            conditionEOutsideWorldCoast = uIslTypeValue4;
            if uIslTypeValue4 {
                conditionEOutsideWorldCoast = (unnamed.uWorldCoast < 0.5f);
            }
            let phaseATestOutsideWorldCoast = conditionEOutsideWorldCoast;
            conditionOutsidePineCoast = phaseATestOutsideWorldCoast;
            if phaseATestOutsideWorldCoast {
                conditionOutsidePineCoast = (unnamed.uPineCoast < 0.5f);
            }
            let phaseTestOutsidePineCoast = conditionOutsidePineCoast;
            conditionOutsideSilt = phaseTestOutsidePineCoast;
            if phaseTestOutsidePineCoast {
                conditionOutsideSilt = (unnamed.uSilt < 0.5f);
            }
            let phaseTestOutsideSilt = conditionOutsideSilt;
            condition_outsideLimestone = phaseTestOutsideSilt;
            if phaseTestOutsideSilt {
                condition_outsideLimestone = (unnamed.uLimestone < 0.5f);
            }
            if condition_outsideLimestone {
                // Multi-scale coastal dune grass, wind-rippled coral sand, and scalloped berm transition
                // when a relief survey tile is not active.
                coastPx = sqrt(max(0.000001f, length(dpdx(vLP_1)) * length(dpdy(vLP_1))));
                midVis = 1f - smoothstep(0.55f, 6f, coastPx);
                fineVis = 1f - smoothstep(0.15f, 2.2f, coastPx);
                gSlope = vec2<f32>(0f, 0f);
                turfLuma = 0.52f;
                if (unnamed.uSurfaceReady != 0u) {
                    uv1_ = vLP_1 / vec2(15f) + vec2<f32>(clumpM, n3_) * 0.45f;
                    uv2_ = vLP_1 / vec2(4.6f) + vec2<f32>(clumpF, -clumpM) * 0.38f;
                    let uv1Value = uv1_;
                    let sample_soilFirstCoords = vec3<f32>(uv1Value.x, uv1Value.y, 2f);
                    t1_ = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_soilFirstCoords.x, sample_soilFirstCoords.y),
                        i32(sample_soilFirstCoords.z)).xyz;
                    let uv2Value = uv2_;
                    let sample_soilSecondCoords = vec3<f32>(uv2Value.x, uv2Value.y, 2f);
                    t2_ = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_soilSecondCoords.x, sample_soilSecondCoords.y),
                        i32(sample_soilSecondCoords.z)).xyz;
                    let uv1Value2 = uv1_;
                    let sampledSlopeFirstCoords = vec3<f32>(uv1Value2.x, uv1Value2.y, 5f);
                    s1_ = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampledSlopeFirstCoords.x, sampledSlopeFirstCoords.y),
                        i32(sampledSlopeFirstCoords.z)).xy * 2f - vec2(1f);
                    let uv2Value2 = uv2_;
                    let sampledSlopeSecondCoords = vec3<f32>(uv2Value2.x, uv2Value2.y, 5f);
                    s2_ = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampledSlopeSecondCoords.x, sampledSlopeSecondCoords.y),
                        i32(sampledSlopeSecondCoords.z)).xy * 2f - vec2(1f);
                    l1_ = dot(t1_, vec3<f32>(0.21f, 0.72f, 0.07f));
                    l2_ = dot(t2_, vec3<f32>(0.21f, 0.72f, 0.07f));
                    turfLuma = mix(l1_, l1_ * (0.48f + 1.22f * l2_), 0.75f * midVis);
                    gSlope = s1_ * 0.52f + s2_ * (0.62f * midVis);
                }
                scrubPatch = smoothstep(0.42f, 0.78f, clumpF + 0.34f * (tuftF - 0.45f));
                dryMarram = smoothstep(0.46f, 0.8f, clumpM + 0.32f * (clumpF - 0.45f)) * (1f - smoothstep(2f, 16f, vH_1));
                deepTurf = vc * (0.42f + 1.38f * turfLuma) * mix(vec3<f32>(0.78f, 0.86f, 0.74f), vec3<f32>(1.18f, 1.12f, 0.92f),
                    vec3(scrubPatch));
                richGrass = mix(deepTurf, vec3<f32>(0.165f, 0.15f, 0.066f) * (0.55f + 0.95f * turfLuma), vec3(0.46f * dryMarram));
                loamy = smoothstep(0.14f, 0.42f, slope_6 + 0.18f * (clumpM - 0.5f));
                richGrass = mix(richGrass, vec3<f32>(0.17f, 0.14f, 0.095f) * (0.64f + 0.68f * clumpF), vec3(0.4f * loamy));
                ripArg = vH_1 * 3.8f + dot(vLP_1, vec2<f32>(0.1f, 0.07f)) + 1.6f * clumpM;
                ripVis_1 = 1f - smoothstep(0.18f, 0.62f, fwidth(ripArg));
                sandRip_1 = sin(6.2831855f * ripArg) * ripVis_1 * smoothstep(0.16f, 0.72f, vH_1);
                sandGrain_1 = (tuftF - 0.5f) * fineVis;
                wrackH = mix(0.56f, 1.05f, slopeScale) + 0.24f * (clumpM - 0.5f) + 0.1f * (clumpF - 0.5f);
                wrackW = mix(0.1f, 0.26f, slopeScale);
                wrackOffset = (vH_1 - wrackH) / wrackW;
                driftLine = exp(-wrackOffset * wrackOffset) * smoothstep(0.34f, 0.74f, clumpM + 0.32f * (clumpF - 0.48f));
                coralSand = mix(vec3<f32>(0.3f, 0.28f, 0.25f), vec3<f32>(0.57f, 0.52f, 0.4f), vec3(unnamed.uWarm)) * (0.78f + 0.26f
                    * clumpM + 0.16f * (clumpF - 0.5f) + 0.065f * sandRip_1 + 0.075f * sandGrain_1);
                coralSand = mix(coralSand, coralSand * vec3<f32>(0.62f, 0.56f, 0.44f), vec3(0.54f * driftLine));
                berm_1 = smoothstep(0.02f, 0.48f, veg_2) * (1f - smoothstep(0.48f, 0.96f, veg_2));
                pioneerTuft = smoothstep(0.34f, 0.72f, clumpF + 0.36f * (tuftF - 0.45f));
                pionSand = mix(richGrass, mix(coralSand * 0.86f, vec3<f32>(0.13f, 0.135f, 0.06f), vec3(pioneerTuft)), vec3(0.48f * berm_1));
                alb_2 = mix(mix(rock_1, pionSand, vec3(veg_2)), coralSand, vec3(beach_1));
                if (length(N_2.xz) > 0.005f) {
                    localShoreNormalXZ = normalize(N_2.xz);
                } else {
                    localShoreNormalXZ = vec2<f32>(1f, 0f);
                }
                shoreDir = localShoreNormalXZ;
                turfN = vec3<f32>(gSlope[0u], 0f, -gSlope[1u]) * (0.72f * veg_2 * (1f - beach_1));
                sandN_1 = vec3<f32>(shoreDir[0u], 0f, shoreDir[1u]) * (0.11f * sandRip_1 * beach_1) + vec3<f32>(gSlope[0u], 0f,
                    -gSlope[1u]) * (0.09f * fineVis * beach_1);
                N_2 = normalize(N_2 + turfN + sandN_1);
                // Broad geological ridge-and-gully shading keeps distant mountain slopes
                // legible through horizon haze instead of collapsing into flat triangles.
                upland = smoothstep(10f, 42f, vH_1) * (1f - beach_1);
                if (upland > 0.005f) {
                    fbm3P9 = vLP_1 * 0.013f + unnamed.uIslS.xy;
                    let fbm3Sample9 = fbm3(&fbm3P9);
                    ridgeA_1 = fbm3Sample9;
                    fbm3P10 = vLP_1 * 0.036f + vec2(1.8f * ridgeA_1) + unnamed.uIslS.zw;
                    let fbm3Sample10 = fbm3(&fbm3P10);
                    ridgeB_1 = fbm3Sample10;
                    gully = smoothstep(0.24f, 0.78f, 0.58f * ridgeA_1 + 0.42f * ridgeB_1);
                    alb_2 = alb_2 * mix(1f, 0.74f + 0.52f * gully, upland * 0.75f);
                    rDx = dpdx(vW_1);
                    rDy = dpdy(vW_1);
                    rTx = cross(rDy, N_2);
                    rTy = cross(N_2, rDx);
                    rDet = dot(rDx, rTx);
                    rGrad = (rTx * dpdx(gully) + rTy * dpdy(gully)) * sign(rDet) / vec3(max(0.005f, abs(rDet)));
                    N_2 = normalize(N_2 - rGrad * (0.42f * upland) / vec3(1f + 1.4f * length(rGrad)));
                }
            }
        }
    }
    if (unnamed.uPineCoast > 0.5f) {
        strike_3 = 0.18f * vLP_1[0u] + 0.35f * vLP_1[1u] + 0.14f * vH_1 + 2.6f * n3_;
        split_4 = abs(fract(strike_3 * 0.31f + 0.11f * n1_) - 0.47f);
        outcrop_1 = smoothstep(0.5f, 0.8f, 0.51f * n1_ + 0.31f * n3_ + 0.48f * slope_6 + 0.18f * (1f - split_4));
        heather = smoothstep(0.36f, 0.7f, n1_ + 0.24f * n2_ - 0.18f * n3_);
        litter = mix(vec3<f32>(0.05f, 0.044f, 0.026f), vec3<f32>(0.2f, 0.15f, 0.078f), vec3(heather)) * (0.6f + 0.6f * n2_);
        granite = mix(vec3<f32>(0.15f, 0.143f, 0.124f), vec3<f32>(0.34f, 0.318f, 0.262f), vec3(0.62f * n1_ + 0.38f * n2_));
        granite = granite * (0.73f + 0.27f * smoothstep(0.018f, 0.1f + fwidth(split_4), split_4));
        bedding_1 = vec2<f32>(dot(vLP_1, vec2<f32>(0.85f, 0.53f)), 0.44f * vH_1 + dot(vLP_1, vec2<f32>(-0.53f, 0.85f)));
        fbm3P11 = bedding_1 * vec2<f32>(0.68f, 1.45f);
        let fbm3Sample11 = fbm3(&fbm3P11);
        crust = fbm3Sample11;
        sand_1 = vec3<f32>(0.4f, 0.365f, 0.29f) * (0.8f + 0.35f * crust) * (0.92f + 0.16f * n2_);
        alb_2 = mix(sand_1, mix(litter, granite, vec3(outcrop_1)) * (0.78f + 0.4f * crust), vec3(smoothstep(0.45f, 2.15f, vH_1 + 0.52f
            * n1_)));
    }
    if (unnamed.uWorldCoast > 0.5f) {
        if (unnamed.uWorldCoast < 1.5f) {
            shelf = smoothstep(0.7f, 4.6f, vH_1 + 0.9f * n1_);
            fbm3P12 = vLP_1 * vec2<f32>(0.29f, 0.64f) + vec2(0.42f * n1_);
            let fbm3Sample12 = fbm3(&fbm3P12);
            marl_1 = fbm3Sample12;
            talus_1 = mix(vec3<f32>(0.079f, 0.084f, 0.064f), vec3<f32>(0.39f, 0.343f, 0.23f), vec3(0.58f * n1_ + 0.42f * marl_1));
            litter_1 = mix(vec3<f32>(0.025f, 0.05f, 0.026f), vec3<f32>(0.139f, 0.147f, 0.056f), vec3(smoothstep(0.31f, 0.74f, 0.58f
                * n1_ + 0.42f * n3_)));
            sand_2 = mix(vec3<f32>(0.31f, 0.306f, 0.212f), vec3<f32>(0.73f, 0.665f, 0.455f), vec3(0.45f * n2_ + 0.55f * marl_1));
            alb_2 = mix(mix(sand_2, talus_1, vec3(smoothstep(0.11f, 0.37f, slope_6))), mix(litter_1, talus_1, vec3(smoothstep(0.16f,
                0.55f, slope_6 + 0.2f * n1_))), vec3(shelf));
        } else {
            if (unnamed.uWorldCoast > 2.5f) {
                outletIceGround = vLP_1;
                outletIceH = vH_1;
                outletIceN = N_2;
                let outletIceSample = outletIce(&outletIceGround, &outletIceH, &outletIceN);
                N_2 = outletIceN;
                alb_2 = outletIceSample;
                veg_2 = 0f;
            } else {
                southern = step(2.12f, unnamed.uWorldCoast);
                a_6 = atan2(vLP_1[1u], vLP_1[0u]);
                // Overlap the two phase seams on opposite sides of the cape.
                arc = (a_6 + step(a_6, 0f) * 6.2831855f) * unnamed.uIsl[2u];
                wrapped = a_6 * unnamed.uIsl[2u];
                fbm3P13 = vLP_1 * 0.0017f + unnamed.uIslS.xy;
                let fbm3Sample13 = fbm3(&fbm3P13);
                broad_2 = fbm3Sample13;
                fbm3P14 = vec2<f32>(wrapped * 0.034f + 5f * broad_2, vH_1 * 0.011f);
                let fbm3Sample14 = fbm3(&fbm3P14);
                fbm3P15 = vec2<f32>(arc * 0.034f + 5f * broad_2, vH_1 * 0.011f);
                let fbm3Sample15 = fbm3(&fbm3P15);
                flutes = mix(fbm3Sample14, fbm3Sample15, smoothstep(-0.1f, 0.4f, -cos(a_6)));
                bed_2 = vH_1 + 0.029f * vLP_1[0u] - 0.035f * vLP_1[1u] + 5.8f * sin(dot(vLP_1, vec2<f32>(0.007f, 0.005f))
                    + unnamed.uIslS[2u]) + 3.7f * flutes;
                ribbon = 1f - smoothstep(0.025f, 0.18f + fwidth(bed_2 * 0.063f), abs(fract(bed_2 * 0.063f) - 0.5f));
                ribbon = ribbon * (1f - smoothstep(0.16f, 0.53f, fwidth(bed_2 * 0.063f)));
                // Broad flutes carry metre-scale chips, broken shear cracks and the
                // silty seams of compressed shelf ice. Project height onto both wall axes.
                py = vec2<f32>(vLP_1[1u] + 0.17f * vLP_1[0u], vH_1);
                px = vec2<f32>(vLP_1[0u] - 0.21f * vLP_1[1u], vH_1);
                side_4 = smoothstep(0.13f, 0.89f, abs(sin(a_6)));
                footprint = max(length(dpdx(vW_1)), length(dpdy(vW_1)));
                plateWeight = 1f - smoothstep(1.5f, 5f, footprint);
                plates_1 = 0.44f;
                grit_2 = 0.44f;
                split_5 = 0f;
                if (plateWeight > 0f) {
                    fbm3P16 = py * vec2<f32>(0.21f, 0.24f);
                    let fbm3Sample16 = fbm3(&fbm3P16);
                    fbm3P17 = px * vec2<f32>(0.21f, 0.24f) + vec2(7.4f);
                    let fbm3Sample17 = fbm3(&fbm3P17);
                    plates_1 = mix(0.44f, mix(fbm3Sample16, fbm3Sample17, side_4), plateWeight);
                    grainWeight = 1f - smoothstep(0.33f, 1.5f, footprint);
                    if (grainWeight > 0f) {
                        fbm3P18 = py * vec2<f32>(0.73f, 0.94f) + vec2(plates_1);
                        let fbm3Sample18 = fbm3(&fbm3P18);
                        fbm3P19 = px * vec2<f32>(0.73f, 0.94f) - vec2(plates_1);
                        let fbm3Sample19 = fbm3(&fbm3P19);
                        grit_2 = mix(0.44f, mix(fbm3Sample18, fbm3Sample19, side_4), grainWeight);
                    }
                    faults_1 = vec2<f32>(py[0u], px[0u]) * 0.08f + sin(vec2(vH_1 * 0.067f) + vec2<f32>(0f, 2.1f)) * 0.32f + vec2(1.25f
                        * flutes) + vec2(0.33f * plates_1);
                    fw = fwidth(faults_1);
                    cracks = (vec2(1f) - smoothstep(vec2<f32>(0.012f, 0.012f), vec2(0.082f) + fw, abs(fract(faults_1) - vec2(0.5f))))
                        * (vec2(1f) - smoothstep(vec2<f32>(0.09f, 0.09f), vec2<f32>(0.46f, 0.46f), fw));
                    split_5 = plateWeight * mix(cracks[0u], cracks[1u], side_4) * smoothstep(0.26f, 0.57f, plates_1 + 0.1f * grit_2);
                }
                exposed_4 = 1f - smoothstep(0.4f, 0.86f, N_2[1u] + 0.24f * (flutes - 0.5f));
                rock_2 = southern * smoothstep(0.27f, 0.71f, broad_2 + 0.25f * (flutes - 0.5f)) * (1f - smoothstep(9f, 61f, vH_1 - 23f
                    * broad_2));
                ice_1 = mix(vec3<f32>(0.048f, 0.134f, 0.19f), vec3<f32>(0.51f, 0.66f, 0.68f), vec3(smoothstep(0.19f, 0.72f, 0.75f
                    * flutes + 0.25f * broad_2)));
                ice_1 = ice_1 * (1f - 0.16f * ribbon);
                till = mix(vec3<f32>(0.064f, 0.071f, 0.079f), vec3<f32>(0.23f, 0.22f, 0.21f), vec3(0.65f * flutes + 0.35f * broad_2))
                    * (0.9f + 0.1f * ribbon);
                snowline = smoothstep(0.43f, 0.91f, N_2[1u] + 0.15f * n2_ - 0.18f * flutes) * smoothstep(1f, 7.5f, vH_1 + 2f * n3_);
                snow = mix(vec3<f32>(0.53f, 0.65f, 0.7f), vec3<f32>(0.84f, 0.89f, 0.9f), vec3(0.37f + 0.49f * broad_2 + 0.14f * n2_));
                ice_1 = ice_1 * (mix(0.64f, 1.23f, smoothstep(0.2f, 0.66f, 0.7f * plates_1 + 0.3f * grit_2)) * (1f - 0.36f * split_5));
                ice_1 = mix(ice_1, vec3<f32>(0.044f, 0.13f, 0.18f), vec3(0.36f * ribbon * smoothstep(0.25f, 0.61f, plates_1)));
                till = till * (0.58f + 0.78f * plates_1);
                snow = snow * (0.92f + 0.15f * grit_2);
                alb_2 = mix(mix(ice_1, till, vec3(rock_2)), snow, vec3(snowline * (1f - 0.28f * exposed_4)));
                relief_7 = exposed_4 * (0.75f * plates_1 + 0.2f * grit_2 - 0.42f * split_5 - 0.16f * ribbon);
                dx_4 = dpdx(vW_1);
                dy_4 = dpdy(vW_1);
                tx_3 = cross(dy_4, N_2);
                ty_2 = cross(N_2, dx_4);
                det_3 = dot(dx_4, tx_3);
                grad = (tx_3 * dpdx(relief_7) + ty_2 * dpdy(relief_7)) * sign(det_3) / vec3(max(0.001f, abs(det_3)));
                N_2 = normalize(N_2 - grad / vec3(1f + 0.7f * length(grad)));
                veg_2 = 0f;
            }
        }
    }
    if (unnamed.uSilt > 0.5f) {
        stratum_1 = sin(vH_1 * 1.8f + vLP_1[0u] * 0.07f + n3_ * 3.5f);
        alb_2 = mix(vec3<f32>(0.009f, 0.014f, 0.015f), vec3<f32>(0.055f, 0.069f, 0.058f), vec3(0.48f * n1_ + 0.32f * n3_ + 0.14f
            * stratum_1));
    }
    wetLedgeLocal = vLP_1;
    wetLedgeHeight = vH_1;
    wetLedgeUp = N_2[1u];
    wetLedgeGrain = n1_;
    let wetLedgeSample = wetLedge(&wetLedgeLocal, &wetLedgeHeight, &wetLedgeUp, &wetLedgeGrain);
    tide = wetLedgeSample * select(1f, 0.32f, (unnamed.uWorldCoast > 1.5f));
    swashReach = mix(0.18f, 0.68f, slopeScale) + unnamed.uBreakerReach * mix(0.14f, 0.46f, slopeScale);
    swashCurve = (0.095f * (clumpM - 0.5f) + 0.042f * (n1_ - 0.5f) + 0.028f * sin(unnamed.uTime * 0.72f + dot(vLP_1, vec2<f32>(0.065f,
        0.048f)) + 3.1f * n3_)) * mix(0.55f, 1.35f, slopeScale);
    swashW = mix(0.045f, 0.26f, slopeScale);
    swashBand = 1f - smoothstep(max(0.01f, swashReach + swashCurve - swashW * 1.4f), swashReach + swashCurve + swashW, vH_1);
    swashMask = beach_1 * (1f - veg_2) * (1f - step(1.5f, unnamed.uWorldCoast)) * (1f - step(0.5f, unnamed.uSilt)) * (1f - step(0.5f,
        unnamed.uLimestone));
    swashMask = swashMask * (smoothstep(0f, 0.44f + 0.24f * unnamed.uBreakerReach, vH_1) * (0.5f + 0.5f * n2_));
    swash = swashBand * swashMask;
    wetMirror = (1f - smoothstep(0.01f, swashReach * 0.82f + swashCurve + swashW * 0.8f, vH_1)) * swashMask;
    if (swash > 0.005f) {
        N_2 = normalize(mix(N_2, normalize(vN_1), vec3(0.84f * swash)));
    }
    wrack = tide * smoothstep(0.3f, 0.7f, n3_ + 0.18f * n2_) * smoothstep(0.15f, 0.67f, slope_6);
    alb_2 = alb_2 * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.53f, 0.56f, 0.54f), vec3<f32>(0.34f, 0.42f, 0.29f), vec3(wrack)),
        vec3(tide * (1f - 0.55f * swashMask)));
    alb_2 = alb_2 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.78f, 0.78f, 0.75f), vec3(swash));
    alb_2 = alb_2 * (1f - unnamed.uWet * 0.15f);
    // The clearing uses the surveyed island itself. In the boot-worn strip
    // sand shows through the pine litter; the tarp and rock ring shade the soil.
    campArea = 0f;
    campRoof = 0f;
    campShadow = 0f;
    campPuddle = 0f;
    campContact = 0f;
    let uPineCoastValue = (unnamed.uPineCoast > 0.5f);
    condition_pineCampPresent = uPineCoastValue;
    if uPineCoastValue {
        condition_pineCampPresent = (unnamed.uCampSite[3u] > 0.5f);
    }
    if condition_pineCampPresent {
        delta_4 = vW_1.xz - unnamed.uCampSite.xz;
        uv_10 = vec2<f32>(dot(delta_4, unnamed.uCampAxes.xy), dot(delta_4, unnamed.uCampAxes.zw));
        campArea = 1f - smoothstep(6f, 10f, length(uv_10));
        if (campArea > 0f) {
            a_7 = uv_10 - vec2<f32>(2.4f, -7f);
            line = vec2<f32>(-2.65f, 7.2f);
            path_1 = length(a_7 - line * clamp(dot(a_7, line) / dot(line, line), 0f, 1f));
            traffic = 1f - smoothstep(0.36f, 0.82f + 0.18f * n2_, min(path_1, abs(length(uv_10) - 1f)));
            inside = min(min(uv_10[0u] - unnamed.uCampRoof[0u], unnamed.uCampRoof[1u] - uv_10[0u]), min(uv_10[1u]
                - unnamed.uCampRoof[2u], unnamed.uCampRoof[3u] - uv_10[1u]));
            campRoof = smoothstep(-0.18f, 0.17f, inside);
            if (unnamed.uSunDir[1u] > 0f) {
                local_campLightDirection = unnamed.uSunDir;
            } else {
                local_campLightDirection = unnamed.uMoonDir;
            }
            sun_7 = local_campLightDirection;
            sunUV = vec2<f32>(dot(sun_7.xz, unnamed.uCampAxes.xy), dot(sun_7.xz, unnamed.uCampAxes.zw));
            span_5 = unnamed.uCampRoof[3u] - unnamed.uCampRoof[2u];
            slope_7 = (unnamed.uCampRoofY[1u] - unnamed.uCampRoofY[0u]) / span_5;
            roofLine = unnamed.uCampRoofY[0u] + slope_7 * (uv_10[1u] - unnamed.uCampRoof[2u]);
            t_3 = (roofLine - vW_1[1u]) / max(0.04f, sun_7[1u] - slope_7 * sunUV[1u]);
            hit_1 = uv_10 + sunUV * t_3;
            roofEdge = min(min(hit_1[0u] - unnamed.uCampRoof[0u], unnamed.uCampRoof[1u] - hit_1[0u]), min(hit_1[1u]
                - unnamed.uCampRoof[2u], unnamed.uCampRoof[3u] - hit_1[1u]));
            campShadow = smoothstep(-0.16f, 0.14f, roofEdge) * step(0f, t_3) * campArea;
            wet_2 = mix(unnamed.uCampRain[0u], unnamed.uCampRain[1u], campRoof);
            vnoiseP10 = vLP_1 * 14.2f + vec2(0.35f * n2_);
            let vnoiseSample10 = vnoise(&vnoiseP10);
            grit_3 = vnoiseSample10;
            earth = mix(vec3<f32>(0.075f, 0.049f, 0.027f), vec3<f32>(0.29f, 0.221f, 0.126f), vec3(0.3f + 0.34f * n2_ + 0.3f * grit_3));
            alb_2 = mix(alb_2, earth, vec3(campArea * (0.2f + 0.6f * traffic + 0.15f * campRoof)));
            if (unnamed.uSurfaceReady != 0u) {
                tex = mat2x2<f32>(vec2<f32>(0.88f, 0.47f), vec2<f32>(-0.47f, 0.88f)) * uv_10 / vec2(3.3f) + vec2<f32>(0.1f * n2_, 0.11f
                    * n1_);
                let texValue = tex;
                let sampleCampColourCoords = vec3<f32>(texValue.x, texValue.y, 2f);
                surface_3 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleCampColourCoords.x, sampleCampColourCoords.y),
                    i32(sampleCampColourCoords.z)).xyz;
                scan_2 = dot(surface_3, vec3<f32>(0.21f, 0.72f, 0.07f));
                let texValue2 = tex;
                let sampleCampSlopeCoords = vec3<f32>(texValue2.x, texValue2.y, 5f);
                slope_8 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleCampSlopeCoords.x, sampleCampSlopeCoords.y),
                    i32(sampleCampSlopeCoords.z)).xy * 2f - vec2(1f);
                cover_2 = campArea * (0.43f + 0.5f * (1f - traffic));
                alb_2 = alb_2 * mix(1f, clamp(0.47f + 1.5f * scan_2, 0.44f, 1.47f), cover_2);
                alb_2 = mix(alb_2, alb_2 * vec3<f32>(0.75f, 0.88f, 0.62f), vec3(cover_2 * smoothstep(0.03f, 0.18f, surface_3[1u]
                    - surface_3[0u])));
                N_2 = normalize(N_2 + vec3<f32>(slope_8[0u], 0f, slope_8[1u]) * cover_2 * 0.27f);
            }
            alb_2 = alb_2 * (1f - campArea * (0.24f * wet_2 + 0.2f * campRoof));
            campSoot = (1f - smoothstep(0.52f, 1.03f + 0.08f * n2_, length(uv_10))) * campArea;
            alb_2 = mix(alb_2, vec3<f32>(0.035f, 0.025f, 0.019f) * (0.64f + 0.6f * grit_3), vec3(0.82f * campSoot));
            bench = abs(uv_10 - vec2<f32>(-1.3f, 2.25f));
            seatShade = (1f - smoothstep(0.8f, 1.2f, bench[0u])) * (1f - smoothstep(0.05f, 0.51f, bench[1u]));
            campContact = max(0.58f * seatShade, 0.77f * (1f - smoothstep(0.53f, 0.8f, length(uv_10))));
            campPuddle = wet_2 * wet_2 * campArea * (1f - campRoof) * smoothstep(0.52f, 0.72f, n2_) * smoothstep(0.8f, 0.985f, N_2[1u]);
            if (campPuddle > 0.005f) {
                tiled = uv_10 * 2.7f;
                id_3 = floor(tiled);
                hash12P2 = id_3;
                let hash12Sample2 = hash12(&hash12P2);
                hash12P3 = id_3 + vec2(4.7f);
                let hash12Sample3 = hash12(&hash12P3);
                centre_2 = vec2(0.25f) + vec2<f32>(hash12Sample2, hash12Sample3) * 0.5f;
                r_3 = fract(tiled) - centre_2;
                let uCampRain3uValue = unnamed.uCampRain[3u];
                hash12P4 = id_3 + vec2(7.12f);
                let hash12Sample4 = hash12(&hash12P4);
                phase_4 = fract(uCampRain3uValue * 0.78f + hash12Sample4);
                edge_1 = length(r_3) - phase_4 * 0.42f;
                ring = sin(edge_1 * 115f) * exp(-abs(edge_1) * 40f) * (1f - phase_4) * unnamed.uCampRain[2u];
                N_2 = normalize(N_2 + vec3<f32>(r_3[0u], 0f, r_3[1u]) * ring * 0.19f * campPuddle);
            }
        }
    }
    ndl_1 = max(dot(N_2, unnamed.uSunDir), 0f);
    let vW1Value = vW_1;
    let uCamPosValue = unnamed.uCamPos;
    let uSunCol0uValue = unnamed.uSunCol[0u];
    let uMoonCol0uValue = unnamed.uMoonCol[0u];
    cloudLightAtRel = vW1Value - uCamPosValue;
    cloudLightAtSun = unnamed.uSunDir;
    cloudLightAtMoon = unnamed.uMoonDir;
    cloudLightAtRadiance = vec2<f32>(uSunCol0uValue, uMoonCol0uValue);
    let cloudLightAtSample = cloudLightAt(&cloudLightAtRel, &cloudLightAtSun, &cloudLightAtMoon, &cloudLightAtRadiance);
    solidLightAtWorld = vW_1;
    solidLightAtNormal = N_2;
    solidLightAtSun = unnamed.uSunDir;
    solidLightAtMoon = unnamed.uMoonDir;
    let solidLightAtSample = solidLightAt(&solidLightAtWorld, &solidLightAtNormal, &solidLightAtSun, &solidLightAtMoon);
    clouds = cloudLightAtSample * solidLightAtSample;
    skyVisibility = 1f;
    if (unnamed.uReliefSurvey[0u] > 0f) {
        moonlit = (unnamed.uMoonCol[0u] > unnamed.uSunCol[0u]);
        if moonlit {
            local_coastalLightDirection = unnamed.uMoonDir;
        } else {
            local_coastalLightDirection = unnamed.uSunDir;
        }
        coastalVisibilitySite = vLP_1;
        coastalVisibilityHeight = vH_1;
        coastalVisibilityLight = local_coastalLightDirection;
        let coastalVisibilitySample = coastalVisibility(&coastalVisibilitySite, &coastalVisibilityHeight, &coastalVisibilityLight);
        visibility = coastalVisibilitySample;
        skyVisibility = visibility[0u];
        if moonlit {
            local_sunMoonVisibility = vec2<f32>(1f, visibility[1u]);
        } else {
            local_sunMoonVisibility = vec2<f32>(visibility[1u], 1f);
        }
        clouds = clouds * local_sunMoonVisibility;
    }
    sunlight = unnamed.uSunCol * clouds[0u] * (1f - 0.84f * campShadow);
    moonlight = unnamed.uMoonCol * clouds[1u] * (1f - 0.84f * campShadow);
    let sunlightValue = sunlight;
    let ndl1Value = ndl_1;
    let moonlightValue = moonlight;
    let n2Value = N_2;
    let uMoonDirValue = unnamed.uMoonDir;
    diffuseSkyN = N_2;
    diffuseSkySun = unnamed.uSunDir;
    diffuseSkyLower = unnamed.uAmbBot;
    diffuseSkyUpper = unnamed.uAmbTop;
    let diffuseSkySample = diffuseSky(&diffuseSkyN, &diffuseSkySun, &diffuseSkyLower, &diffuseSkyUpper);
    lit_6 = sunlightValue * ndl1Value * 0.9f + moonlightValue * max(dot(n2Value, uMoonDirValue), 0f) + diffuseSkySample * (0.9f
        * skyVisibility);
    if (unnamed.uStrike[3u] > 0.001f) {
        strikeSurfaceLightN = N_2;
        strikeSurfaceLightPoint = vW_1;
        let strikeSurfaceLightSample = strikeSurfaceLight(&strikeSurfaceLightN, &strikeSurfaceLightPoint);
        lit_6 = lit_6 + strikeSurfaceLightSample;
    }
    col_4 = alb_2 * lit_6;
    if (campArea > 0f) {
        col_4 = col_4 * ((1f - 0.3f * campRoof) * (1f - campContact));
        toFire = unnamed.uCampFire.xyz - vW_1;
        d2_ = dot(toFire, toFire);
        fireLight = unnamed.uCampGlow.xyz * (unnamed.uCampFire[3u] + 0.14f * unnamed.uCampGlow[3u]) * campArea / vec3(1f + d2_);
        col_4 = col_4 + alb_2 * fireLight * (0.12f + 0.76f * max(dot(N_2, toFire * inverseSqrt(max(0.01f, d2_))), 0f));
        if (campPuddle > 0.005f) {
            R = reflect(-V, N_2);
            fresnel = 0.035f + 0.42f * pow(1f - max(dot(N_2, V), 0f), 4f);
            let col4Value = col_4;
            skyProbeUVD = R;
            let skyProbeUVSample = skyProbeUV(&skyProbeUVD);
            skyRadianceAtUv = skyProbeUVSample;
            skyRadianceAtLod = 2.1f;
            let skyRadianceAtSample = skyRadianceAt(&skyRadianceAtUv, &skyRadianceAtLod);
            col_4 = mix(col4Value, skyRadianceAtSample, vec3(campPuddle * fresnel));
            col_4 = col_4 + fireLight * campPuddle * pow(max(dot(R, normalize(toFire)), 0f), 25f) * 0.34f;
        }
    }
    if (tide > 0.001f) {
        ledgeSkyNormal = N_2;
        ledgeSkyView = V;
        ledgeSkyWet = tide;
        let ledgeSkySample = ledgeSky(&ledgeSkyNormal, &ledgeSkyView, &ledgeSkyWet);
        col_4 = col_4 + ledgeSkySample * (1f - beach_1 * 0.8f);
    }
    if (wetMirror > 0.005f) {
        swR = reflect(-V, N_2);
        swFr = 0.038f + 0.62f * pow(1f - clamp(dot(N_2, V), 0f, 1f), 3.4f);
        skyProbeUVD2 = swR;
        let skyProbeUVSample2 = skyProbeUV(&skyProbeUVD2);
        let wetMirrorValue = wetMirror;
        skyRadianceAtUv2 = skyProbeUVSample2;
        skyRadianceAtLod2 = mix(2.4f, 1f, wetMirrorValue);
        let skyRadianceAtSample2 = skyRadianceAt(&skyRadianceAtUv2, &skyRadianceAtLod2);
        col_4 = col_4 + skyRadianceAtSample2 * swFr * wetMirror * smoothstep(-0.06f, 0.24f, swR[1u]) * 0.42f;
        col_4 = col_4 + sunlight * pow(max(dot(reflect(-unnamed.uSunDir, N_2), V), 0f), 112f) * 0.34f * wetMirror * max(0f,
            unnamed.uSunDir[1u]);
    }
    col_4 = col_4 + sunlight * pow(max(dot(reflect(-unnamed.uSunDir, N_2), V), 0f), mix(20f, 46f, tide)) * (0.04f + 0.13f * tide) * (1f
        - veg_2);
    // aerial perspective
    hd = normalize(vec3<f32>(-V[0u], 0.015f + max(-V[1u], 0f) * 0.5f, -V[2u]));
    skyColD = hd;
    skyColWithSun = false;
    skyColWithClouds = false;
    let skyColSample = skyCol(&skyColD, &skyColWithSun, &skyColWithClouds);
    hor_1 = skyColSample;
    // Polar marine haze stays near the apron on clear days. A real fog bank
    // still obscures the source mountains and the front as it moves ashore.
    dryHeight = step(1.5f, unnamed.uWorldCoast) * smoothstep(5f, 43f, vH_1) * (1f - smoothstep(0.28f, 0.7f, unnamed.uSkyFog));
    clearUpland = step(0.000001f, unnamed.uReliefSurvey[0u]) * (1f - smoothstep(0.14f, 0.65f, unnamed.uSkyFog));
    air = 0.00012f * (1f - 0.47f * clearUpland) + unnamed.uNeedleCoast * 0.00024f * (1f - smoothstep(16f, 58f, vH_1));
    a_8 = 1f - exp(-dist * (air + 0.8f * unnamed.uFogDen * (1f - unnamed.uPineCoast)) * (1f - 0.85f * dryHeight));
    col_4 = mix(col_4, hor_1 * 0.97f, vec3(clamp(a_8, 0f, 0.97f)));
    // Distance haze on the low reef receives the same bank light as the water
    // and sky immediately behind it. This also applies in the reflection pass.
    horizonFog = unnamed.uFogCol;
    if (unnamed.uCoastalBank[2u] > 0.002f) {
        bankHorizonD = -V;
        let bankHorizonSample = bankHorizon(&bankHorizonD);
        salt = bankHorizonSample * 0.47f + unnamed.uFogCol * 0.89f;
        horizonFog = mix(horizonFog, salt, vec3(unnamed.uCoastalBank[2u]));
    }
    // The depth-resolved mist already supplies the near pine shore's fog path.
    localMist = unnamed.uPineCoast * unnamed.uPineDawn * (1f - smoothstep(360f, 760f, dist));
    if (unnamed.uMythBank[0u] > 0.002f) {
        skyProbeUVD3 = -V;
        let skyProbeUVSample3 = skyProbeUV(&skyProbeUVD3);
        skyRadianceAtUv3 = skyProbeUVSample3;
        skyRadianceAtLod3 = 3f;
        let skyRadianceAtSample3 = skyRadianceAt(&skyRadianceAtUv3, &skyRadianceAtLod3);
        // A distant headland seen through rain takes its airlight from the same
        // bank behind it. The near reef retains its dark profile below the shelf.
        lowBank = skyRadianceAtSample3;
        rainPath = unnamed.uMythBank[0u] * smoothstep(480f, 6000f, dist);
        horizonFog = mix(horizonFog, lowBank * 0.84f, vec3(rainPath));
        col_4 = mix(col_4, lowBank * 0.78f, vec3(rainPath * (1f - exp(-dist * 0.0004f))));
    }
    col_4 = mix(col_4, horizonFog, vec3(1f - exp(-dist * unnamed.uFogDen * (1f - 0.63f * localMist) * (1f - 0.52f * dryHeight))));
    rainPath_1 = 0f;
    offshoreViewD = -V;
    offshoreViewRange = dist;
    offshoreViewFairCover = 0f;
    offshoreViewCol = col_4;
    offshoreViewWater = rainPath_1;
    offshoreView((&offshoreViewD), (&offshoreViewRange), (&offshoreViewFairCover), (&offshoreViewCol), (&offshoreViewWater));
    col_4 = offshoreViewCol;
    rainPath_1 = offshoreViewWater;
    let col4Value2 = col_4;
    o_1 = vec4<f32>(col4Value2.x, col4Value2.y, col4Value2.z, select(1f, dist, (unnamed.uLandRange > 0f)));
    return;

}

@fragment
fn main(@location(3) vH: f32, @location(2) vLP: vec2<f32>, @location(0) vW: vec3<f32>, @location(1) vN: vec3<f32>) -> @location(0) vec4<f32> {
    vH_1 = vH;
    vLP_1 = vLP;
    vW_1 = vW;
    vN_1 = vN;
    shadeLand();
    return o_1;

}
