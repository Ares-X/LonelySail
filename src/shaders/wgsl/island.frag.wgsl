// Hand-maintained island surface material and coastal lighting.
// Frozen GLSL: 5d56a38, island.frag. Keep reflected names and layouts unchanged.
diagnostic(off, derivative_uniformity);
struct Padded_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uReflectionPass: f32,
    uTide: vec2<f32>,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uTime: f32,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uMoonDisk: vec3<f32>,
    uZenith: vec3<f32>,
    uHorizon: vec3<f32>,
    uHorAnti: vec3<f32>,
    uGlowCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uFogDen: f32,
    uSkyFog: f32,
    uFlash: f32,
    uNight: f32,
    uCloudOff: vec2<f32>,
    uSkyEye: vec3<f32>,
    uSquall: vec2<f32>,
    uStratus: f32,
    uWeatherMix: vec4<f32>,
    uMythBank: vec4<f32>,
    uCoastalBank: vec4<f32>,
    uPineDawn: f32,
    uNearestShower: f32,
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
    uClearing: vec2<f32>,
    uBeach: vec4<f32>,
    uBeachAxes: vec4<f32>,
    uFootsteps: array<vec4<f32>, 8>,
    uClearingAxes: vec4<f32>,
    uCampSite: vec4<f32>,
    uCampAxes: vec4<f32>,
    uCampRoof: vec4<f32>,
    uCampRain: vec4<f32>,
    uCampFire: vec4<f32>,
    uCampGlow: vec4<f32>,
    uHearth: vec4<f32>,
    uHearthAxes: vec4<f32>,
    uRim: array<vec4<f32>, 16>,
    uScreens: array<vec4<f32>, 6>,
    uHandLamp: vec4<f32>,
    uNightSight: f32,
    uCampRoofY: vec2<f32>,
    uCamPos: vec3<f32>,
    uLandRange: f32,
    uLeanShare: f32,
    uSwash: vec4<f32>,
    uShoreRays: array<vec4<f32>, 2>,
    uSurf: f32,
    uSeaFire: f32,
    uStrand: array<vec4<f32>, 3>,
    uShallow: vec3<f32>,
    uRockSplash: array<vec4<f32>, 8>,
    uRockFace: array<vec4<f32>, 8>,
}

// False in the lean land drawn while this one compiles without a program cache (src/render/startup.js, #611): every
// island in common rock and grass, without its own surface (sand cay, basalt, coast, outlet ice), camp, survey or offshore air.
override richLand: bool = true;
var<private> clearSun: f32;
var<private> vH_1: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(1) 
var uSkyReflection_image: texture_2d<f32>;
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
@group(1) @binding(19)
var uShoreTravel_image: texture_2d_array<f32>;
@group(1) @binding(20)
var uShoreTravel_sampler: sampler;
@group(1) @binding(21)
var uBubbleRaft_image: texture_2d<f32>;
@group(1) @binding(22)
var uBubbleRaft_sampler: sampler;
@group(1) @binding(23)
var uStrandMap_image: texture_2d_array<f32>;
@group(1) @binding(24)
var uStrandMap_sampler: sampler;
// The share of a coastal strand that is sand, not gravel or shingle (coastalSurface).
// The water's edge here, shared with the sea (strand.wgsl).
var<private> shoreEdge: Strand;
var<private> vLP_1: vec2<f32>;
var<private> vW_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> o_1: vec4<f32>;

fn lightningIrradiance(delta: ptr<function, vec3<f32>>) -> f32 {
    return (unnamed.uStrike.w/(1f+(dot((*delta), (*delta))*0.00000625f)));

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
    let atlasWidth = i32(textureDimensions(atlas_image_1, 0).x);
    let atlasWidthF = f32(atlasWidth);
    let stripWidth = atlasWidth / 16i;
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
    x = (*uv_1).x * atlasWidthF - 0.5f;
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
    leftUV = vec2<f32>((f32(left) + 0.5f) / atlasWidthF, (*uv_1).y);
    rightUV = vec2<f32>((f32(right) + 0.5f) / atlasWidthF, (*uv_1).y);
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
        atlasAzimuth = atan2((*d).x, (*d).z);
    } else {
        atlasAzimuth = 0f;
    }
    az = atlasAzimuth;
    h = (asin(clamp((*d).y, -1f, 1f)) - -0.23f) / 1.8007963f;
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
    visible = (1f - unnamed.uWeatherMix.z) * (1f - 0.66f * unnamed.uNight) * (1f - unnamed.uSquall.x);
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
        conditionRainColumnOutOfView = ((*d_1).y < -0.22797753f);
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
    if (cloud.w < 0.001f) {
        return;
    }
    sampleShowerAtlasUv2 = uv_2;
    let sampleShowerAtlasSample2 = sampleShowerAtlas(uShowerDepth_image, uShowerDepth_sampler, &sampleShowerAtlasUv2);
    path = sampleShowerAtlasSample2;
    // The distance channels are premultiplied too, keeping sky gaps from
    // pulling the depth towards the eye at the sides of a fall.
    distances = path.yzw * (16000f / cloud.w);
    first = distances.x;
    centre = max(first + 1f, distances.y);
    last = max(centre + 1f, distances.z);
    if ((*range) < centre) {
        localColumnPathFraction = 0.5f * smoothstep(first, centre, *range);
    } else {
        localColumnPathFraction = 0.5f + 0.5f * smoothstep(centre, last, *range);
    }
    fraction = localColumnPathFraction;
    fairRange = unnamed.uCloudBase / max(0.015f, (*d_1).y);
    visible = visible * (fraction * (1f - *fairCover * smoothstep(0.84f * fairRange, 1.24f * fairRange, centre)));
    if (unnamed.uStrike.w > 0.001f) {
        let cloud3uValue = cloud.w;
        let uSkyEyeValue = unnamed.uSkyEye;
        let d1Value = *d_1;
        let centreValue = centre;
        let rangeValue = *range;
        let cloud3uValue2 = cloud.w;
        lightningSourceP = uSkyEyeValue + d1Value * min(centreValue, rangeValue);
        lightningSourceOptical = 0.32f * cloud3uValue2;
        let lightningSourceSample = lightningSource(&lightningSourceP, &lightningSourceOptical);
        let cloudComponents = cloud.xyz + lightningSourceSample * cloud3uValue;
        cloud.x = cloudComponents.x;
        cloud.y = cloudComponents.y;
        cloud.z = cloudComponents.z;
    }
    (*col) = *col + (cloud.xyz - *col * cloud.w) * visible;
    clearSun = clearSun * (1f - visible * cloud.w);
    (*water) = max(*water, visible * path.x);
    return;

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
    h_1 = (*d_2).y * 1250f;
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
    across = dot(rel, vec2<f32>(0.727f, -0.687f));
    fracture = exp(-((h_1 - 51f - 0.17f * across - 38f * (tear - 0.5f)) / 91f) * ((h_1 - 51f - 0.17f * across - 38f * (tear - 0.5f))
        / 91f));
    flank = exp(-((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f) * ((dot(rel, vec2<f32>(0.687f, 0.727f)) + 590f) / 330f));
    scud = smoothstep(0.27f, 0.79f, 0.69f * lee + 0.31f * tear);
    iron = unnamed.uFogCol * vec3<f32>(0.21f, 0.24f, 0.24f);
    silver = unnamed.uFogCol * vec3<f32>(0.75f, 0.75f, 0.67f);
    return (mix(iron, silver, vec3(((0.19f+(0.24f*lit))+(((0.52f*fracture)*flank)*scud))))+((unnamed.uFogCol*0.34f)*unnamed.uFlash));

}

fn hash12(p_6: ptr<function, vec2<f32>>) -> f32 {
    var p3_1: vec3<f32>;
    p3_1 = fract((*p_6).xyx * 0.1031f);
    p3_1 = p3_1 + vec3(dot(p3_1, p3_1.yzx + vec3(33.33f)));
    return fract((p3_1.x + p3_1.y) * p3_1.z);

}

fn vnoise(p_7: ptr<function, vec2<f32>>) -> f32 {
    let i = floor(*p_7);
    let f = fract(*p_7);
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

// The sky colour the aerial perspective fades to: the sky shader's skyCol with the sun disc, stars and cloud layers
// off, as the haze always asked for. Keeping those layers here as dead code made ANGLE's D3D11 compiler spend most of
// this shader's link time on them (#611).
fn horizonSky(d: vec3<f32>) -> vec3<f32> {
    let y: f32 = d.y;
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
    let regionalWeather: f32 = (1f - unnamed.uSquall.x) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
    // As the sun sets, the Earth's shadow climbs the opposite horizon. The
    // narrow rose belt above it is still lit while the lower air is in shade.
    let shadowPhase: f32 = smoothstep(-0.17f, -0.083f, unnamed.uSunDir.y) * (1f - smoothstep(0.005f, 0.071f, unnamed.uSunDir.y));
    let antisolar: f32 = shadowPhase * smoothstep(0.28f, 0.94f, 1f - side) * regionalWeather * (1f - unnamed.uCoastalBank.z);
    let shadowEdge: f32 = 0.021f + 0.98f * max(0f, -unnamed.uSunDir.y);
    let shadow: f32 = 1f - smoothstep(shadowEdge - 0.032f, shadowEdge + 0.052f, yc);
    let shadedAir: vec3<f32> = unnamed.uZenith * vec3<f32>(0.64f, 0.82f, 1.06f) + unnamed.uHorAnti * 0.13f;
    col = mix(col, shadedAir, vec3(0.69f * antisolar * shadow));
    let belt: f32 = (yc - shadowEdge - 0.067f) / 0.079f;
    let beltLight: f32 = min(0.24f, dot(unnamed.uHorizon, vec3<f32>(0.24f, 0.62f, 0.14f)));
    col = col + vec3<f32>(0.28f, 0.092f, 0.128f) * beltLight * antisolar * exp(-belt * belt);
    let md: f32 = dot(d, unnamed.uMoonDir);
    if (unnamed.uMoonDisk.x > 0f) {
        // Separate advancing ragged clouds lie between the bright opening and
        // the sailor. Their scales and travel differ from the deeper cloud wall.
        let facing: f32 = clamp(dot(hz2_, normalize(unnamed.uMoonDir.xz)), 0f, 1f);
        col = col * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.19f, 0.29f, 0.24f), vec3<f32>(1.32f, 1.32f, 1.32f), vec3(facing
            * facing)), vec3(unnamed.uNight * smoothstep(0f, 0.18f, unnamed.uMoonDisk.x)));
        col = col + unnamed.uMoonCol * (0.65f * pow(max(md, 0f), 1650f) + 0.16f * pow(max(md, 0f), 126f));
    }
    let fh: f32 = unnamed.uSkyFog * exp(-yc * mix(10f, 2.5f, unnamed.uSkyFog)) * (1f - 0.79f * unnamed.uSquall.x);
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
    if (y < 0f) {
        col = mix(col, unnamed.uFogCol, vec3(1f - smoothstep(-0.05f, 0f, y)));
    }
    if ((unnamed.uCoastalBank.z > 0.002f) && (y < 0.29f)) {
        let coast: f32 = unnamed.uCoastalBank.z * (1f - smoothstep(0.018f, 0.28f, max(y, 0f)));
        var bankD = d;
        col = mix(col, bankHorizon(&bankD), vec3(coast * 0.91f));
    }
    return col;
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
    uv_6 = vec2<f32>(atan2(r_2.x, r_2.z) / 6.2831855f + 0.5f, asin(clamp(r_2.y, 0f, 1f)) / 1.5707963f);
    rim_7 = pow(1f - max(dot(*normal_3, *view_1), 0f), 3f);
    skyRadianceAtUv = uv_6;
    skyRadianceAtLod = 3.6f;
    let skyRadianceAtSample = skyRadianceAt(&skyRadianceAtUv, &skyRadianceAtLod);
    return (((skyRadianceAtSample*(*wet_1))*(0.025f+(0.21f*rim_7)))*smoothstep(-0.2f, 0.32f, r_2.y));

}

fn skyProbeUV(d_11: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az_2: f32;
    var probeAzimuth: f32;
    if (dot((*d_11).xz, (*d_11).xz) > 0.00000001f) {
        probeAzimuth = atan2((*d_11).x, (*d_11).z);
    } else {
        probeAzimuth = 0f;
    }
    az_2 = probeAzimuth;
    return vec2<f32>(az_2 / 6.2831855f + 0.5f, asin(clamp((*d_11).y, 0f, 1f)) / 1.5707963f);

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
        0f)))+(0.1f*max((*n_2).y, 0f))));

}

//!include diffuse-sky.wgsl

fn islandReliefHeight(lp: ptr<function, vec2<f32>>) -> f32 {
    var encoded: vec2<f32>;
    encoded = textureSampleLevel(uIslandReliefMap_image, uIslandReliefMap_sampler, vec2(0.5f) + *lp * unnamed.uReliefSurvey.x, 0f).xy;
    if (unnamed.uReliefBlend.y < 1f) {
        encoded = mix(textureSampleLevel(uLastReliefMap_image, uLastReliefMap_sampler, vec2(0.5f) + *lp * unnamed.uReliefBlend.x,
            0f).xy, encoded, vec2(unnamed.uReliefBlend.y));
    }
    return (unnamed.uReliefSurvey.z+(unnamed.uReliefSurvey.w*dot(encoded, vec2<f32>(0.99610895f, 0.0038910506f))));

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
    cell_5 = unnamed.uReliefSurvey.y;
    span_3 = 1f / unnamed.uReliefSurvey.x;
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
            dir = vec2<f32>(-dir.y, dir.x);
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
    let light5Value = (*light_5).y;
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
        clearance = (*light_5).y / horizontal_1 - horizon_1;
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
                    let layer2Value = vec4<f32>(p17Value.x, p17Value.y, f32(*layer_2), (*p_17).z - 0.00035f - *slope_4);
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
    return mix(1f, vis * 0.25f, smoothstep(0f, 0.07f, min(min((*p_17).x, 1f - (*p_17).x), min((*p_17).y, 1f - (*p_17).y))));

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
    contrast = smoothstep(0f, 0.046f, max((*sun_3).y, (*moon).y));
    let contrastValue = (contrast == 0f);
    conditionSkipHarbourShadow = contrastValue;
    if !(contrastValue) {
        conditionSkipHarbourShadow = (unnamed.uWorksReady <= 0f);
    }
    if conditionSkipHarbourShadow {
        return vec2<f32>(1f, 1f);
    }
    ndl = max(dot(*normal_4, select(*moon, *sun_3, vec3(( (*sun_3).y >= (*moon).y)))), 0f);
    slope_5 = unnamed.uWorksTexel * unnamed.uWorksDepth * min(3f, sqrt(max(0f, 1f - ndl * ndl)) / max(0.25f, ndl));
    let uWorksLightVPValue = unnamed.uWorksLightVP;
    let worldValue = *world + *normal_4 * unnamed.uWorksTexel;
    p_18 = (uWorksLightVPValue * vec4<f32>(worldValue.x, worldValue.y, worldValue.z, 1f)).xyz * 0.5f + vec3(0.5f);
    shadowLayerP = p_18;
    shadowLayerLayer = 1i;
    shadowLayerRadius = 0.9f;
    shadowLayerSlope = slope_5;
    let shadowLayerSample = shadowLayer(&shadowLayerP, &shadowLayerLayer, &shadowLayerRadius, &shadowLayerSlope);
    beam_1 = mix(1f, shadowLayerSample, contrast * unnamed.uWorksReady);
    if ((*sun_3).y >= (*moon).y) {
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
    contrast_1 = smoothstep(0f, 0.046f, max((*sun_4).y, (*moon_1).y));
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
    if ((*sun_4).y >= (*moon_1).y) {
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
    reach_3 = max(0f, unnamed.uCloudBase - (*rel_1).y) / max((*key_2).y, 0.032f);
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
    if ((*radiance_2).x > 0f) {
        deckTransmissionRel = *rel_2;
        deckTransmissionKey = *sun_6;
        deckTransmissionLod = 1.6f;
        let deckTransmissionSample = deckTransmission(&deckTransmissionRel, &deckTransmissionKey, &deckTransmissionLod);
        vis_1.x = mix(0.14f, 1f, deckTransmissionSample);
    }
    if ((*radiance_2).y > 0f) {
        deckTransmissionRel2 = *rel_2;
        deckTransmissionKey2 = *moon_3;
        deckTransmissionLod2 = 1.6f;
        let deckTransmissionSample2 = deckTransmission(&deckTransmissionRel2, &deckTransmissionKey2, &deckTransmissionLod2);
        vis_1.y = mix(0.14f, 1f, deckTransmissionSample2);
    }
    return vis_1;

}

fn stoneHash(p_19: ptr<function, vec2<f32>>) -> f32 {
    var q_6: vec3<f32>;
    q_6 = fract((*p_19).xyx * 0.1031f);
    q_6 = q_6 + vec3(dot(q_6, q_6.yzx + vec3(33.33f)));
    return fract((q_6.x + q_6.y) * q_6.z);

}

// The phase the first swell band has gained on its way in over the shoals, as the sea draws it (shoreSwellControl in
// sea-displacement.wgsl), and the share of a breaking sea still running there (solveShoreField).
fn shoreRun(material: vec2<f32>) -> vec2<f32> {
    let axis = unnamed.uSwash.xy;
    for (var layer = 0; layer < 2; layer++) {
        let region = unnamed.uShoreRays[layer];
        let d = (material - region.xy) * region.z;
        if (region.w == 0f || any(abs(d) > vec2<f32>(0.67f))) { continue; }
        let uv = vec2<f32>(dot(d, axis), dot(d, vec2<f32>(axis.y, -axis.x))) + vec2(0.5f);
        let edge = 0.5f - max(abs(uv.x - 0.5f), abs(uv.y - 0.5f));
        if (edge <= 0.035f) { continue; }
        let field = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, uv, layer, 0f);
        return field.xw * region.w * smoothstep(0.035f, 0.19f, edge);
    }
    return vec2<f32>(0f);
}

fn stoneNoise(p_20: ptr<function, vec2<f32>>) -> f32 {
    let i = floor(*p_20);
    let f = fract(*p_20);
    let u = f * f * (vec2(3f) - f * 2f);
    // The corners in one loop, x fastest: one hash call site instead of four or eight, since a GPU compiler inlines
    // every call and this noise is inlined dozens of times (#611).
    var h = vec4(0f);
    for (var k = 0u; k < 4u; k++) {
        var corner = i + vec2(f32(k & 1u), f32(k >> 1u));
        h = vec4(h.yzw, stoneHash(&corner));
    }
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}

// White water a sea threw up a rock face (RockSurf). The strike is a burst of broken white low on
// the face; it drains as a holed net of foam that thins as it falls, then as fine rills down the
// slope, narrowing upward and broken. White is brightest in a band at the foot. Each net and rill
// edge closes within a pixel or two, and each octave fades to its mean once finer than a pixel
// (px is the footprint in metres). Returns (white, wet).
fn rockRunoff(p: vec3<f32>, px: f32) -> vec2<f32> {
    var white = 0f;
    var wet = 0f;
    for (var k = 0; k < 8; k++) {
        let splash = unnamed.uRockSplash[k];
        let face = unnamed.uRockFace[k];
        let age = unnamed.uTime - splash.z;
        if (splash.w <= 0f || age < 0f || age > 7f || p.y < -0.3f) { continue; }
        let rel = p.xz - splash.xy;
        let along = dot(rel, vec2<f32>(-face.y, face.x));
        let inland = -dot(rel, face.xy);
        let reach = (1f - smoothstep(0.4f * face.z, face.z + 1.5f, abs(along))) * (1f - smoothstep(1f + 1.5f * face.w, 2.5f + 2.5f * face.w, inland))
            * step(-3f, inland) * (1f - smoothstep(5f, 7f, age));
        // The sheet climbs about as high as the sea that struck, highest mid-strike, with a ragged top.
        var edgeP = vec2<f32>(along * 0.9f, splash.z);
        let crest = max(0f, 1f - 0.7f * (along / face.z) * (along / face.z)) * (0.7f + 0.6f * stoneNoise(&edgeP)) * min(0.7f * splash.w, 1.3f * face.w);
        if (reach <= 0f || p.y > crest + 0.3f) { continue; }
        let rise = sqrt(2f * crest / 9.81f) + 0.05f;
        let top = crest * min(1f, age / rise) - 1.1f * max(0f, age - rise);
        let fall = max(0f, age - rise);
        var laceP = vec2<f32>(along, p.y + 0.8f * fall) * 3.7f + vec2<f32>(7.1f * splash.z, 0f);
        var laceQ = laceP * 2.3f + vec2<f32>(1.7f, 0.4f);
        var laceR = laceQ * 2.2f + vec2<f32>(0.3f, 2.2f);
        let laceN = 0.55f * stoneNoise(&laceP) + 0.3f * mix(0.5f, stoneNoise(&laceQ), 1f - smoothstep(0.2f, 0.6f, px * 8.5f))
            + 0.15f * mix(0.5f, stoneNoise(&laceR), 1f - smoothstep(0.2f, 0.6f, px * 18.7f));
        // Strands thin as the sheet drains.
        let strand = mix(0.03f, 0.2f, exp(-1.6f * age));
        let net = mix(min(1f, 2f * strand), 1f - smoothstep(strand, strand + max(4f * px, 0.012f), abs(laceN - 0.5f)), 1f - smoothstep(0.2f, 0.6f, px * 3.7f));
        let sheet = (1f - smoothstep(top - 0.25f, top + 0.05f, p.y)) * exp(-1.2f * age) * net;
        // Rills follow the slope down, thinner high on the face, broken into beads.
        var rillP = vec2<f32>(along * 1.7f + 0.25f * sin(p.y * 0.9f + splash.z), (p.y + 1.2f * age) * 0.18f);
        var beadP = vec2<f32>(along * 1.7f, p.y * 1.1f - 1.5f * age);
        let low = 1f - smoothstep(0f, crest + 0.01f, p.y);
        let width = mix(0.025f, 0.1f, low);
        let rill = mix(2f * width, (1f - smoothstep(width, width + max(2f * px, 0.01f), abs(stoneNoise(&rillP) - 0.5f))) * smoothstep(0.3f, 0.55f, stoneNoise(&beadP)),
            1f - smoothstep(0.2f, 0.6f, px * 1.7f)) * smoothstep(rise, rise + 0.6f, age) * exp(-0.5f * fall) * (1f - smoothstep(crest - 0.1f, crest + 0.1f, p.y));
        // Near-solid only for the first half second and within a metre of the waterline.
        let ragged = top + 0.6f * (laceN - 0.5f);
        let burst = (1f - smoothstep(0.3f, 0.7f, age)) * (1f - smoothstep(0.4f, 1f, p.y)) * (1f - smoothstep(ragged - 0.15f, ragged + 0.05f, p.y)) * mix(0.25f, 1f, net);
        let foot = exp(-max(0f, p.y) / (0.25f + 0.35f * face.w));
        white = max(white, reach * max(0.9f * burst, max(sheet * mix(0.2f, 0.65f, foot), 0.6f * rill * mix(0.35f, 1f, foot))));
        wet = max(wet, reach * (1f - smoothstep(crest - 0.2f, crest + 0.2f, p.y)) * exp(-0.12f * age));
    }
    return vec2<f32>(white, wet);
}

// Cooling joints cut a basalt ledge into blocks. Returns how open the joint is here, the block's own shade (0 to 1) and
// the way it leans. Each is lost once a block is only a few pixels across.
fn ledgeBlocks(p: vec2<f32>, px: f32, gape: f32) -> vec4<f32> {
    let i = floor(p);
    let f = p - i;
    var near = 9f;
    var next = 9f;
    var lean = vec3<f32>(0f);
    for (var k = 0; k < 9; k++) {
        let g = vec2<f32>(f32(k % 3) - 1f, f32(k / 3) - 1f);
        var a = i + g;
        var b = a + vec2<f32>(37.3f, 11.9f);
        let r = vec2<f32>(stoneHash(&a), stoneHash(&b));
        let d = abs(g + 0.16f + 0.68f * r - f);
        // Between a square and a round cell: blocks with straight sides and knocked-off corners.
        let far = max(max(d.x, d.y), 0.74f * (d.x + d.y));
        if (far < near) { next = near; near = far; lean = vec3<f32>(r, fract(7.3f * r.x + 3.1f * r.y)); }
        else if (far < next) { next = far; }
    }
    let fine = 1f - smoothstep(0.12f, 0.4f, px);
    let open = (1f - smoothstep(0.3f * gape, gape + 1.5f * px, next - near)) * gape / (gape + px);
    return vec4<f32>(open, lean.z - 0.5f, lean.xy - vec2<f32>(0.5f)) * vec4<f32>(fine) + vec4<f32>(0f, 0.5f, 0f, 0f);
}

// The same blocks on a bank of any steepness: seen from the side the ground faces, so that none is drawn out.
fn looseStone(at: vec3<f32>, up: vec3<f32>, px: f32, gape: f32) -> vec4<f32> {
    var side = up * up;
    side = side * side;
    side = side / dot(side, vec3<f32>(1f));
    return side.x * ledgeBlocks(at.zy, px, gape) + side.y * ledgeBlocks(at.xz, px, gape) + side.z * ledgeBlocks(at.xy, px, gape);
}

// The ledge is the cut-off top of tilted beds. Where each crops out, its broken end stands as a low riser over a dark
// seam and its back slopes away behind. The outcrops follow the lie of the ground, and carry the stone's grain to where
// single blocks are too small to see. Returns the seam, the riser and the bed's own shade (0 to 1).
const ledgeDip = vec2<f32>(0.87f, 0.5f);
fn ledgeBeds(at: vec2<f32>, height: f32, up: vec3<f32>, jog: f32) -> vec3<f32> {
    let pole = vec3<f32>(0.25f * ledgeDip.x, 0.97f, 0.25f * ledgeDip.y);
    let level = dot(vec3<f32>(at.x, height, at.y), pole) / 0.62f;
    // Beds crossed for each metre walked: few where the ground lies along them. The broken edge is as wide either way.
    let climb = min(1.2f, length(pole - up * dot(pole, up)) / 0.62f);
    let s = level + 0.3f * sin(1.9f * level) + jog * climb;
    let i = floor(s);
    let f = s - i;
    let px = fwidth(level);
    var bedP = vec2<f32>(i, 4.7f);
    let seen = 1f - smoothstep(0.35f, 0.9f, px);
    let foot = 0.09f * climb;
    let seam = smoothstep(0f, 0.2f * foot + px, f) * (1f - smoothstep(foot, 1.6f * foot + 1.5f * px, f));
    let riser = smoothstep(0.5f * foot, foot + px, f) * (1f - smoothstep(1.6f * foot, 3.4f * foot + px, f));
    return vec3<f32>(seam * seen, riser * seen, mix(0.5f, stoneHash(&bedP), seen));
}

//!include thin-lace.wgsl

// A sea that has broken on the edge of a low ledge runs on over it: each crest of the first swell band sends one bore
// across the stone, in step with the front the sea draws. Its head is a tumbling heap; behind it the froth parts into a net
// that slides back toward the sea, and scraps are left lying in the hollows until the next one.
struct RockSwash {
    white: f32,
    shade: f32,
    sheet: f32,
    wet: f32,
}
fn rockSwash(at: vec3<f32>, up: f32, hollow: f32, dx3: vec3<f32>, dy3: vec3<f32>) -> RockSwash {
    var out = RockSwash(0f, 1f, 0f, 0f);
    let height = (unnamed.uBreakerReach - 0.36f) / 0.65f;
    // Only the surveyed ledges have a travel field. Elsewhere follow the open swell,
    // as ShorePropagation.running and delay do for the spray at the same point.
    let needles = unnamed.uNeedleCoast > 0.5f;
    var run = vec2<f32>(0f, 1f);
    if (needles || unnamed.uLimestone > 0.5f) { run = shoreRun(at.xz); }
    let most = 1.05f * height * run.y;
    if (most < 0.03f || at.y > 1.5f * most || at.y < -1.5f) { return out; }
    let axis = unnamed.uSwash.xy;
    // Laid over the stone, so that a step in the ledge does not draw the froth out into threads.
    let ground = at.xz + axis * (1.6f * at.y);
    let dx = dx3.xz + axis * (1.6f * dx3.y);
    let dy = dy3.xz + axis * (1.6f * dy3.y);
    let px = max(length(dx), length(dy));
    // In step with the crest the sea draws, as on the sand below.
    let cycles = unnamed.uSwash.w - unnamed.uSwash.z * dot(axis, at.xz) - run.x / 6.2831855f + 0.25f;
    let period = 0.8f / sqrt(unnamed.uSwash.z);
    let bore = floor(cycles);
    // A small sea only laps at the stone.
    let sea = smoothstep(0.35f, 1.5f, height);
    // The froth's own lumps fray the edge of the bore.
    let fray = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, ground * 0.31f, dx * 0.31f, dy * 0.31f);
    let torn = 0.6f * fray.w + 0.4f * fray.x - 0.4f;
    for (var j = 0; j < 2; j++) {
        let id = bore - f32(j);
        var seed = vec2<f32>(id, 5.7f);
        var tongueP = at.xz * 0.17f + vec2<f32>(0.61f, 0.23f) * id;
        var fingerP = at.xz * 0.61f - vec2<f32>(0.37f, 0.83f) * id;
        let tongue = 0.62f * stoneNoise(&tongueP) + 0.38f * stoneNoise(&fingerP);
        let reach = most * (0.55f + 0.55f * stoneHash(&seed)) * (0.35f + 1.3f * tongue) + 0.5f * most * torn;
        let over = reach - at.y;
        if (over <= 0f) { continue; }
        // Seconds since the head came by. The bore arrives in tongues.
        let t = (cycles - id) * period - 1.9f * (1f - tongue) * smoothstep(-0.5f, 0.6f, at.y) + 0.9f * torn;
        if (t < 0f) { continue; }
        let depth = reach * smoothstep(0f, 0.35f, t) * (1f - smoothstep(0.7f, 4.6f, t)) - at.y;
        let body = smoothstep(0f, 0.45f * most + 0.05f, over);
        let head = exp(-0.9f * t) * smoothstep(0f, 0.12f, t);
        let left = 0.62f * exp(-0.36f * t) + 0.36f * hollow * exp(-0.14f * t);
        let film = body * mix(0.3f, 1f, sea) * (head + left);
        // The froth is thrown on with the bore and slides back down with the water.
        let p = ground + axis * (0.5f * t - 2.2f * (1f - exp(-1.3f * t))) + vec2<f32>(3.1f, 1.7f) * id;
        var white: f32;
        var shade: f32;
        if (!needles) {
            // The same eddies and broken rafts as at the foot, carried up the face by the impact.
            let wall = 1f - smoothstep(0.45f, 0.95f, up);
            let draining = smoothstep(-0.18f, 0.08f, depth + most * (0.28f * hollow + 0.12f * torn));
            white = swashFoam(p, min(1f, film), sea * body * head, sea * body * left, dx, dy, px) * mix(1f, draining, wall);
            shade = 0.8f + 0.32f * tongue;
        } else {
            let raft = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p * 0.48828125f, dx * 0.48828125f, dy * 0.48828125f);
            let tufts = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p.yx * 0.21f + vec2<f32>(0.37f, 0.11f), dx.yx * 0.21f, dy.yx * 0.21f);
            let web = 0.40f * raft.x + 0.34f * raft.y + 0.26f * tufts.x;
            let lace = thinLace(raft, tufts, web, film, px).y;
            let heap = sea * smoothstep(0.34f, 0.8f, body * head * (0.3f + 1.1f * tufts.w + 0.45f * raft.w));
            white = max(lace, 0.97f * heap);
            shade = 0.5f + 0.3f * raft.w + 0.36f * tufts.w;
        }
        if (white > out.white) {
            out.white = white;
            out.shade = shade;
        }
        out.sheet = max(out.sheet, smoothstep(0f, 0.09f, depth));
        out.wet = max(out.wet, body * exp(-0.03f * t));
    }
    let lying = smoothstep(0.45f, 0.8f, up);
    if (needles) { out.white *= lying; }
    out.sheet *= lying;
    return out;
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
    flow = (*ground).x + 74f * sin((*ground).y * 0.0017f) + 29f * sin((*ground).y * 0.0041f + 0.5f);
    face_3 = vec2<f32>(atan2((*ground).x, -(*ground).y) * 1340f, *h_7);
    fbm3P = face_3 * vec2<f32>(0.038f, 0.052f) + vec2(7.2f);
    let fbm3Sample = fbm3(&fbm3P);
    sideNoise = fbm3Sample;
    fbm3P2 = face_3 * vec2<f32>(0.28f, 0.35f) + vec2(2.6f);
    let fbm3Sample2 = fbm3(&fbm3P2);
    granules = fbm3Sample2;
    top = smoothstep(0.48f, 0.88f, (*N).y + 0.16f * (sideNoise - 0.46f));
    fbm3P3 = vec2<f32>(face_3.x * 0.006f + 0.004f * *h_7, *h_7 * 0.018f + 0.46f * sin(face_3.x * 0.008f));
    let fbm3Sample3 = fbm3(&fbm3P3);
    // The blue interior surfaces through oblique, folded layers. Wet scars
    // widen towards the waterline and thin out in the dry upper face.
    foldIce = fbm3Sample3;
    clearIce = smoothstep(0.31f, 0.69f, foldIce + 0.15f * (sideNoise - 0.5f));
    strata = *h_7 * 0.034f + face_3.x * 0.0024f + 0.37f * sin(face_3.x * 0.014f) + sideNoise * 0.23f;
    layer_3 = abs(fract(strata) - 0.5f);
    blueBand = (1f - smoothstep(0.016f, 0.077f + fwidth(strata), layer_3)) * (1f - smoothstep(0.18f, 0.6f, fwidth(strata)));
    let face30uValue = face_3.x;
    let h7Value = *h_7;
    let face30uValue2 = face_3.x;
    let h7Value2 = *h_7;
    let face30uValue3 = face_3.x;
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
    snowSkin = smoothstep(0.34f, 0.68f, 0.6f * plates + 0.4f * sideNoise + 0.15f * sin(face_3.x * 0.036f + 0.016f * *h_7));
    ice = mix(vec3<f32>(0.018f, 0.073f, 0.107f), vec3<f32>(0.22f, 0.39f, 0.42f), vec3(0.63f * plates + 0.19f * granules));
    ice = mix(ice, vec3<f32>(0.4f, 0.53f, 0.54f), vec3(snowSkin * 0.51f));
    fold_2 = 0.058f * *h_7 + 0.0052f * face_3.x + 0.66f * sin(face_3.x * 0.011f) + 0.32f * sin(face_3.x * 0.037f + *h_7 * 0.013f)
        + 0.86f * sideNoise;
    lens = abs(fract(fold_2) - 0.5f);
    blueLens = (1f - smoothstep(0.033f, 0.14f + fwidth(fold_2), lens)) * (1f - smoothstep(0.21f, 0.63f, fwidth(fold_2)));
    fbm3P6 = face_3 * vec2<f32>(0.021f, 0.04f);
    let fbm3Sample6 = fbm3(&fbm3P6);
    streak = smoothstep(0.41f, 0.71f, fbm3Sample6 + 0.21f * sin(face_3.x * 0.017f + *h_7 * 0.046f));
    ice = mix(ice, vec3<f32>(0.021f, 0.096f, 0.14f) * (0.57f + 0.62f * granules), vec3(blueLens * (0.06f + 0.56f * streak)));
    glaze = smoothstep(0.57f, 0.77f, 0.73f * sideNoise + 0.27f * granules + 0.18f * sin(face_3.x * 0.025f - *h_7 * 0.013f));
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
    rows_1 = (*ground).y * 0.029f + 0.81f * sin(flow * 0.0073f) + 0.41f * sin(flow * 0.017f + (*ground).y * 0.003f) + 0.73f
        * sin((*ground).y * 0.013f + flow * 0.0017f);
    rift_2 = 1f - smoothstep(0.04f, 0.19f + fwidth(rows_1), abs(sin(rows_1)));
    rift_2 = rift_2 * (1f - smoothstep(0.22f, 0.7f, fwidth(rows_1)));
    fbm3P8 = *ground * 0.045f + vec2<f32>(7f, sideNoise);
    let fbm3Sample8 = fbm3(&fbm3P8);
    grit_1 = fbm3Sample8;
    drift_2 = sin(flow * 0.018f + 0.48f * sin((*ground).y * 0.011f)) * 0.5f + 0.5f;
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
        scar = chipUV.y * 0.42f + 0.13f * chipUV.x + 3.4f * sideNoise + 1.4f * grain_3;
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
    trail_1 = min(abs(flow - 184f - 22f * sin((*ground).y * 0.0029f)), abs(flow + 312f + 29f * sin((*ground).y * 0.0043f)));
    moraine = (1f - smoothstep(5f, 27f + 13f * grit_1, trail_1)) * (0.39f + 0.45f * grit_1);
    firn = mix(firn, vec3<f32>(0.24f, 0.29f, 0.31f), vec3(moraine));
    fbm3P12 = *ground * 0.007f;
    let fbm3Sample12 = fbm3(&fbm3P12);
    fractured = smoothstep(0.27f, 0.69f, fbm3Sample12 + 0.18f * sin(flow * 0.013f));
    firn = mix(firn, ice * vec3<f32>(0.54f, 0.73f, 0.81f), vec3(rift_2 * (0.15f + 0.6f * fractured) * smoothstep(0.17f, 0.67f,
        sideNoise + 0.16f * grit_1)));
    high_3 = smoothstep(155f, 315f, *h_7) * smoothstep(-1390f, -710f, (*ground).y);
    exposed_1 = high_3 * (1f - smoothstep(0.61f, 0.87f, (*N).y + 0.19f * (grit_1 - 0.48f)));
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
    lattice = vec2<f32>((*uv_7).x - 0.57735f * (*uv_7).y, 1.1547f * (*uv_7).y) * 1.24f;
    cell_7 = floor(lattice);
    f_3 = fract(lattice);
    upper_6 = step(1f, f_3.x + f_3.y);
    weight_3 = vec3<f32>(abs(1f - f_3.x - f_3.y), mix(f_3.x, 1f - f_3.y, upper_6), mix(f_3.y, 1f - f_3.x, upper_6));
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
    aridity = clamp((unnamed.uBedrock.x - unnamed.uBedrock.z) * 4.5f, 0f, 1f);
    sandstone = (unnamed.uBedrock.x > (unnamed.uBedrock.z * 1.3f));
    rockLayer = select(0f, 1f, sandstone);
    metres = select(20.002f, 1.83f, sandstone);
    angle_1 = 0.37f * unnamed.uIslS.x + 0.72f;
    spin = mat2x2<f32>(vec2<f32>(cos(angle_1), sin(angle_1)), vec2<f32>(-sin(angle_1), cos(angle_1)));
    ground_1 = spin * vLP_1;
    n_4 = vec3<f32>(0f, (*normal_6).y, 0f);
    let nComponents = spin * (*normal_6).xz;
    n_4.x = nComponents.x;
    n_4.z = nComponents.y;
    scale = clamp(sqrt(unnamed.uIsl.z) * 0.63f, 4f, 42f);
    field_1 = ground_1 / vec2(scale);
    fbm3P = field_1 * 0.32f + unnamed.uIslS.xy;
    let fbm3Sample = fbm3(&fbm3P);
    mass_6 = fbm3Sample;
    vnoiseP = vec2<f32>(field_1.x * 0.68f, field_1.y * 0.51f) + vec2(2.6f * mass_6);
    let vnoiseSample = vnoise(&vnoiseP);
    fold_3 = vnoiseSample;
    slip_1 = vec2<f32>(mass_6, fold_3) - vec2(0.44f);
    // The small cape has steep cuts beside the gangway. Keep its strata
    // in metre space instead of stretching them across island-scale folds.
    let warp = mix(1f, .13f, unnamed.uKeeperCape);
    p_21 = vec3<f32>(ground_1.x, vH_1, ground_1.y) / vec3(metres);
    p_21 = p_21 + vec3<f32>(slip_1.x, slip_1.x * 0.29f + slip_1.y * 0.23f, slip_1.y) * (1.73f * warp);
    s_2 = mix(vec3<f32>(-1f, -1f, -1f), vec3<f32>(1f, 1f, 1f), step(vec3<f32>(0f, 0f, 0f), n_4));
    vnoiseP2 = p_21.xz * 0.46f + vec2(p_21.y * 0.17f);
    let vnoiseSample2 = vnoise(&vnoiseP2);
    vnoiseP3 = p_21.xz * 0.39f - vec2(p_21.y * 0.21f) + vec2(7f);
    let vnoiseSample3 = vnoise(&vnoiseP3);
    flex = vec2<f32>(vnoiseSample2, vnoiseSample3) - vec2(0.5f);
    let pComponents = p_21.xz + flex * (0.71f * warp);
    p_21.x = pComponents.x;
    p_21.z = pComponents.y;
    p_21.y = p_21.y + 0.37f * flex.x * warp;
    uvX = vec2<f32>(-s_2.x * p_21.z, p_21.y);
    uvZ = vec2<f32>(s_2.z * p_21.x, p_21.y);
    // The weathered top exposes the jointed cap, even where the vertical
    // sandstone faces retain much finer bedding.
    uvY = vec2<f32>(ground_1.x, -s_2.y * ground_1.y) / vec2(20.002f) + (slip_1 + flex * 0.12f) * warp;
    w_1 = n_4 * n_4;
    w_1 = w_1 * w_1;
    w_1 = w_1 / vec3(max(0.0001f, w_1.x + w_1.y + w_1.z));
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
    rock = faceX * w_1.x + cap_1 * w_1.y * mix(1f, 0.88f, select(0f, 1f, sandstone)) + faceZ * w_1.z;
    let uvYValue2 = uvY;
    let sampleCTopRockSlopeCoords = vec3<f32>(uvYValue2.x, uvYValue2.y, 3f);
    gy = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleCTopRockSlopeCoords.x, sampleCTopRockSlopeCoords.y), i32(sampleCTopRockSlopeCoords.z)).xy
        * 2f - vec2(1f);
    stoneRelief = vec3<f32>(w_1.y * gy.x + w_1.z * s_2.z * gz.x, w_1.x * gx.y + w_1.z * gz.y, -w_1.x * s_2.x
        * gx.x - w_1.y * s_2.y * gy.y);
    bedding = vH_1 / (scale * 0.62f) + field_1.x * 0.17f + 1.8f * mass_6 + 0.66f * fold_3;
    fbm3P2 = vec2<f32>(field_1.x * 0.66f, bedding * 1.92f);
    let fbm3Sample2 = fbm3(&fbm3P2);
    stratum = fbm3Sample2;
    slipFace = smoothstep(0.49f, 0.73f, stratum + 0.19f * (fold_3 - 0.5f));
    grade = length(n_4.xz);
    // Exposed beds follow the pitch of a hillside. The large-scale scan
    // breaks up the margins into talus and lenses of rock in the turf.
    cut = vec2<f32>(field_1.x * 0.19f + 0.07f * field_1.y, bedding * 0.14f) + slip_1 * 0.24f;
    let cutValue = cut;
    let sampleDWallColourCoords = vec3<f32>(cutValue.x, cutValue.y, 0f);
    fracture_1 = dot(textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleDWallColourCoords.x, sampleDWallColourCoords.y),
        i32(sampleDWallColourCoords.z)).xyz, vec3<f32>(0.21f, 0.72f, 0.07f));
    inland_1 = smoothstep(500f, 1800f, unnamed.uIsl.z);
    surveyReach = max(scale * 2f, 2.2f * unnamed.uReliefSurvey.y);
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
    heathUV = vec2<f32>(ground_1.x, -ground_1.y) / vec2(15f) + slip_1 * (1.32f * warp);
    vnoiseP4 = heathUV * 0.45f;
    let vnoiseSample4 = vnoise(&vnoiseP4);
    vnoiseP5 = heathUV * 0.41f + vec2(8f);
    let vnoiseSample5 = vnoise(&vnoiseP5);
    heathUV = heathUV + (vec2<f32>(vnoiseSample4, vnoiseSample5) - vec2(0.5f)) * 0.68f;
    crossUV = vec2<f32>(-heathUV.y, heathUV.x) * 0.74f + vec2<f32>(0.36f, 0.67f);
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
    turfSlope = mix(firstSlope, vec2<f32>(nextSlope.y, -nextSlope.x), vec2(heathBlend));
    if (fineTurfVis > 0.001f) {
        fineUV = vec2<f32>(ground_1.x, -ground_1.y) / vec2(4.1f) + slip_1 * 0.68f;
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
    pasture = smoothstep(0.3f, 0.65f, mass_6 + 0.33f * (fold_3 - 0.46f) + 0.38f * (turf.y - 0.26f) + 0.24f * (tussock - 0.48f));
    grassTone = mix(vec3<f32>(0.43f, 0.75f, 0.53f), vec3<f32>(1.65f, 1.87f, 0.91f), vec3(pasture));
    grassTone = mix(grassTone, vec3<f32>(1.33f, 1.14f, 0.75f), vec3(0.43f * aridity));
    landColourSrgb = turf;
    let landColourSample = landColour(&landColourSrgb);
    raw = landColourSample;
    // Seen along the slope, standing grass hides the gaps and stones between its clumps. Without this the scan's
    // contrast is drawn out into streaks.
    let lying = 0.6f * (1f - smoothstep(0.05f, 0.34f, dot(*normal_6, normalize(unnamed.uCamPos - vW_1))));
    raw = mix(raw, vec3<f32>(0.066f, 0.062f, 0.032f), vec3(lying));
    turfSlope = turfSlope * (1f - lying);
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
    iron_1 = smoothstep(0.095f, 0.165f, unnamed.uBedrock.x - unnamed.uBedrock.y);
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
    // Turf creeps out over the sand in tongues and single clumps, not along one level.
    wrackLine = smoothstep(1.35f - mix(0.34f, 0.8f, bermSlope), 1.35f + mix(0.42f, 1.15f, bermSlope), vH_1 + (0.9f * (fold_3 - 0.5f)
        + 1.5f * (tussock - 0.47f) + 0.7f * (clump_1 - 0.5f) * fineTurfVis) * mix(0.6f, 1f, bermSlope));
    if (unnamed.uKeeperCape > 0.5f) {
        wind_1 = vec2<f32>(cos(unnamed.uIslS.y + 0.45f), sin(unnamed.uIslS.y + 0.45f));
        windward = -dot((*normal_6).xz, wind_1);
        swath = vec2<f32>(dot(vLP_1, wind_1), dot(vLP_1, vec2<f32>(-wind_1.y, wind_1.x)));
        swath.y = swath.y + (2.8f * (fold_3 - 0.5f) + 0.18f * vH_1);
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
        bare = max(bare, 0.9f * outcrop * smoothstep(0.36f, 0.70f, grade - 0.4f * hollow));
        // Turf gives out on a face steeper than it can root in, and under the walls where stones still come down.
        let ragged = 0.16f * (tussock - 0.48f) + 0.10f * (clump_1 - 0.5f) + 0.10f * (fold_3 - 0.5f);
        let rubble = smoothstep(0.10f, 0.27f, hollow + ragged) * smoothstep(9.5f, 5f, vH_1 + 6f * ragged);
        bare = max(max(bare, smoothstep(0.60f, 0.76f, grade + ragged)), rubble);
        spray = 1.9f + 1.22f * windward + 1.15f * (fold_3 - 0.5f) + 0.72f * (sweeps - 0.5f);
        // The quay keeps the sea off the ground behind it at Setsail, the larger of the two shores.
        spray = spray - 0.9f * step(100f, unnamed.uIsl.z);
        wrackLine = smoothstep(spray - 0.47f, spray + 1.45f, vH_1);
        // Close-bitten turf on the open top, rank grass in the hollows, heath in dark patches, straw where the wind dries it.
        fresh = smoothstep(-0.26f, 0.5f, 1.25f * hollow - 0.26f * windward + 0.76f * (sweeps - 0.45f));
        bent = mix(vec3<f32>(0.084f, 0.088f, 0.036f), vec3<f32>(0.041f, 0.062f, 0.024f), vec3(fresh));
        var heathAt = vLP_1 * 0.085f + vec2(1.4f * fold_3);
        let heathField = fbm3(&heathAt);
        let heath = smoothstep(0.47f, 0.60f, heathField + 0.22f * (tussock - 0.48f) + 0.12f * (clump_1 - 0.5f)) * smoothstep(3f, 7f, vH_1);
        thatch = smoothstep(0.42f, 0.74f, sweeps + 0.2f * windward - 0.45f * hollow + 0.3f * (tussock - 0.45f));
        bent = mix(bent, vec3<f32>(0.172f, 0.142f, 0.072f), vec3(0.72f * thatch));
        bent = mix(bent, mix(vec3<f32>(0.030f, 0.036f, 0.019f), vec3<f32>(0.072f, 0.047f, 0.040f), vec3(clump_1)), vec3(0.8f * heath));
        blades = dot(turf, vec3<f32>(0.21f, 0.72f, 0.07f));
        soil = bent * (0.40f + 0.95f * blades + 0.30f * fold_3 + 0.30f * stratum + 0.30f * tussocks);
        // Gully sides and the ragged edge of the turf show earth.
        let earth = smoothstep(0.40f, 0.58f, grade + ragged) * (1f - bare);
        soil = mix(soil, vec3<f32>(0.098f, 0.070f, 0.043f) * (0.5f + 1.1f * blades), vec3(0.75f * earth));
        // The beds of cape-relief.js: each its own tone, parted by a dark, undercut line.
        let bed = (vH_1 + 0.085f * vLP_1.x - 0.045f * vLP_1.y) / 3.1f + 0.07f * (fold_3 - 0.5f);
        let bedPixel = fwidth(bed);
        var bedKey = vec2<f32>(floor(bed), 5.1f);
        let parting = (1f - smoothstep(0.03f, 0.09f + bedPixel, abs(fract(bed) - 0.12f))) * (1f - smoothstep(0.15f, 0.6f, bedPixel));
        let lamina = sin(6.2831855f * (5f * bed + 0.8f * mass_6)) * (1f - smoothstep(0.03f, 0.10f, bedPixel));
        let stoneLight = dot(ledge, vec3<f32>(0.21f, 0.72f, 0.07f));
        ledge = mix(ledge, stoneLight * vec3<f32>(1.16f, 1f, 0.80f), vec3(0.68f)) * (1.08f + 0.46f * hash12(&bedKey) + 0.09f * lamina)
            * (1f - 0.42f * parting * smoothstep(0.5f, 0.75f, grade));
        // Fallen and wave-worn stone lies in blocks, with shadow down between them.
        let broken = max(rubble, smoothstep(4.2f, 2.2f, vH_1));
        // Close to, the cracked face of the cliff scan again at the scale of a stride.
        var faceOn = (*normal_6) * (*normal_6);
        faceOn = faceOn * faceOn;
        faceOn = faceOn / dot(faceOn, vec3<f32>(1f));
        let close = vec3<f32>(vLP_1.x, vH_1, vLP_1.y) / 2.3f;
        let grainScan = textureSample(uCoastSurface_image, uCoastSurface_sampler, close.zy, 0).xyz * faceOn.x
            + textureSample(uCoastSurface_image, uCoastSurface_sampler, close.xz, 0).xyz * faceOn.y
            + textureSample(uCoastSurface_image, uCoastSurface_sampler, close.xy, 0).xyz * faceOn.z;
        let grit = dot(grainScan, vec3<f32>(0.21f, 0.72f, 0.07f)) / 0.555f;
        let gritty = 1f - smoothstep(0.05f, 0.2f, scaleOfPixel);
        ledge = ledge * mix(1f, grit * grit, 0.9f * gritty);
        let pitX = textureSample(uCoastSurface_image, uCoastSurface_sampler, close.zy, 3).xy * 2f - vec2(1f);
        let pitY = textureSample(uCoastSurface_image, uCoastSurface_sampler, close.xz, 3).xy * 2f - vec2(1f);
        let pitZ = textureSample(uCoastSurface_image, uCoastSurface_sampler, close.xy, 3).xy * 2f - vec2(1f);
        (*normal_6) = normalize(*normal_6 - 0.9f * gritty * smoothstep(0.3f, 0.8f, bare) * vec3<f32>(faceOn.y * pitY.x + faceOn.z * pitZ.x,
            faceOn.x * pitX.y + faceOn.z * pitZ.y, faceOn.x * pitX.x + faceOn.y * pitY.y));
        let blocky = broken * smoothstep(0.28f, 0.62f, fracture_1 + 0.1f);
        if (blocky > 0.01f) {
            let at = vec3<f32>(vLP_1.x, vH_1, vLP_1.y);
            let rocks = looseStone(at * 0.8f, *normal_6, 0.8f * scaleOfPixel, 0.07f);
            let cobbles = looseStone(at * 3.1f, *normal_6, 3.1f * scaleOfPixel, 0.12f);
            ledge = ledge * mix(1f, (0.80f + 0.40f * rocks.y) * (1f - 0.45f * rocks.x) * (0.88f + 0.24f * cobbles.y) * (1f - 0.2f * cobbles.x), blocky);
            let lean = (0.15f * rocks.zw + 0.2f * cobbles.zw) * blocky;
            (*normal_6) = normalize(*normal_6 + vec3<f32>(lean.x, 0f, lean.y));
        }
        // Lichen greys the dry stone, black below, ochre in a broken belt over it.
        // Patches are laid over the face with its height, so that a wall shows blotches and not runs of paint.
        var crustAt = vec2<f32>(0.62f * vLP_1.x + 0.48f * vLP_1.y + 0.3f * vH_1, 0.9f * vH_1 + 0.21f * (vLP_1.x - vLP_1.y));
        let crust = fbm3(&crustAt);
        let lichenAt = vH_1 - spray + 2.2f * (crust - 0.45f);
        ledge = ledge * mix(vec3<f32>(0.40f, 0.43f, 0.41f), vec3<f32>(1f, 1f, 0.97f), vec3(smoothstep(-0.9f, 1.7f, lichenAt)));
        ledge = mix(ledge, vec3<f32>(0.205f, 0.128f, 0.035f), vec3(0.34f * smoothstep(0.50f, 0.66f, crust + 0.12f * (clump_1 - 0.5f))
            * smoothstep(1.6f, 2.8f, lichenAt) * smoothstep(6.5f, 3.6f, lichenAt)));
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
        ledge = ledge * (1f - (0.54f - 0.26f * unnamed.uKeeperCape) * joint_1);
        lip_4 = transpose(spin) * strike_1 * sign(offset) * joint_1;
        (*normal_6) = normalize(*normal_6 + vec3<f32>(lip_4.x, 0f, lip_4.y) * 0.34f);
    }
    gravel = smoothstep(0.19f, 0.47f, grade + 0.25f * fold_3 + 0.12f * mass_6);
    // The seas that cut the cape leave cobbles and scoured rock in the coves, and little sand.
    gravel = max(gravel, unnamed.uKeeperCape * (0.72f + 0.28f * smoothstep(0.3f, 0.6f, tussock)));
    // Dry sand lies in low wind ripples a hand apart. Below the reach of the last tide it is packed smooth and dark,
    // and dries out gradually up the slope.
    let beachGrade = grade / max((*normal_6).y, 0.1f);
    let tideReach = 0.24f + 1.1f * unnamed.uSurf * (0.35f * clamp(beachGrade, 0.02f, 0.1f) + 0.05f) + 0.3f * (tussock - 0.5f)
        + 0.12f * (clump_1 - 0.5f) * fineTurfVis;
    let damp = (1f - smoothstep(0.35f * tideReach, tideReach + 0.42f, vH_1 - unnamed.uTide.y)) * (1f - shoreEdge.ashore);
    ripPhase = 6.2f * dot(ground_1, vec2<f32>(0.83f, 0.56f)) + 2.6f * tussock + 0.9f * clump_1;
    ripVis = 1f - smoothstep(0.08f, 0.3f, fwidth(ripPhase));
    sandRip = sin(6.2831855f * ripPhase + 0.8f * sin(6.2831855f * ripPhase)) * ripVis * (1f - gravel) * (1f - damp) * smoothstep(0.35f, 0.7f, clump_1 + 0.3f * fold_3);
    vnoiseP10 = ground_1 * 4.4f + vec2(1.7f * fold_3);
    let vnoiseSample10 = vnoise(&vnoiseP10);
    sandGrain = (vnoiseSample10 - 0.5f) * grainVis * (1f - gravel);
    // The strand scan at arm's length: grit, shell and small stones.
    var grit = vec3<f32>(0f, 0f, 0.269f);
    if (grainVis > 0.001f) {
        let gritUV = vec2<f32>(ground_1.x, -ground_1.y) / 1.37f + 0.21f * slip_1;
        grit = vec3<f32>(textureSample(uCoastSurface_image, uCoastSurface_sampler, gritUV, 5).xy * 2f - vec2(1f),
            textureSample(uCoastSurface_image, uCoastSurface_sampler, gritUV, 2).y);
    }
    let shell = grainVis * smoothstep(0.36f, 0.5f, grit.z);
    // Weed and broken shell strand along the last high water in a thin, interrupted line.
    washOffset = (vH_1 - 0.6f - tideReach - 0.28f - 0.4f * beachGrade * sandGrain) / clamp(0.55f * beachGrade, 0.005f, 0.05f);
    highWash = exp(-washOffset * washOffset) * (1f - gravel) * smoothstep(0.4f, 0.62f, tussock + 0.5f * (clump_1 - 0.5f))
        * mix(0.55f, smoothstep(0.2f, 0.3f, 0.52f - grit.z), grainVis);
    beachSand = *sand * (0.86f + 0.2f * turf.y + 0.16f * (tussock - 0.5f) + 0.1f * (fold_3 - 0.5f) + 0.05f * sandRip + 0.1f * sandGrain
        + 1.1f * grainVis * (grit.z - 0.269f) * (1f - 0.5f * damp));
    beachSand = mix(beachSand, vec3<f32>(0.62f, 0.58f, 0.5f), vec3(0.35f * shell * (1f - damp)));
    beachSand = beachSand * mix(vec3<f32>(1f), vec3<f32>(0.6f, 0.555f, 0.48f), vec3(damp));
    beachSand = mix(beachSand, vec3<f32>(0.085f, 0.068f, 0.04f), vec3(0.72f * highWash));
    strand = mix(beachSand, ledge * (0.61f + 0.28f * fold_3), vec3(gravel));
    if (unnamed.uIsl.z > 1250f) {
        fan = smoothstep(0.28f, 0.76f, drainage + 0.41f * (mass_6 - 0.48f) + 0.44f * (fold_3 - 0.5f));
        shingle = smoothstep(0.23f, 0.68f, 0.64f * fan + 0.28f * grade + 0.41f * fracture_1);
        pebbles = mix(ledge * 0.74f, *sand * (0.24f + 0.97f * turf.y), vec3(0.38f));
        strand = mix(strand, pebbles, vec3(0.79f * shingle));
        wrackLine = smoothstep(0.55f + 1.65f * fan, 2f + 4.4f * fan, vH_1 + 1.08f * (fold_3 - 0.5f) + 0.34f * (tussock - 0.5f));
    }
    duneFringe = smoothstep(0.04f, 0.46f, wrackLine) * (1f - smoothstep(0.46f, 0.94f, wrackLine)) * (1f - gravel) * (1f
        - unnamed.uKeeperCape);
    fringeSoil = mix(soil, mix(vec3<f32>(0.155f, 0.142f, 0.082f), beachSand * 0.84f, vec3(smoothstep(0.38f, 0.74f, clump_1))),
        vec3(0.36f * duneFringe));
    (*alb) = mix(strand, mix(fringeSoil, ledge, vec3(bare)), vec3(wrackLine));
    (*veg) = (1f - bare) * wrackLine;
    grain_4 = mix(vec3<f32>(turfSlope.x, 0f, -turfSlope.y) * (0.54f + 0.22f * fineTurfVis), stoneRelief * 0.9f, vec3(bare));
    let grainComponents = transpose(spin) * grain_4.xz;
    grain_4.x = grainComponents.x;
    grain_4.z = grainComponents.y;
    if (length((*normal_6).xz) > 0.005f) {
        localShoreFacingDirection = normalize((*normal_6).xz);
    } else {
        localShoreFacingDirection = vec2<f32>(1f, 0f);
    }
    shoreGrad = localShoreFacingDirection;
    let ripDir = transpose(spin) * vec2<f32>(0.83f, 0.56f);
    let gritSlope = transpose(spin) * vec2<f32>(grit.x, -grit.y);
    sandN = vec3<f32>(ripDir.x, 0f, ripDir.y) * (0.11f * sandRip) + vec3<f32>(gritSlope.x, 0f, gritSlope.y) * (0.34f
        * grainVis * (1f - 0.6f * damp) * (1f - gravel));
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
    wind_2 = vec2<f32>(cos(unnamed.uIslS.y), sin(unnamed.uIslS.y));
    p_22 = vec2<f32>(dot(vLP_1, wind_2), dot(vLP_1, vec2<f32>(-wind_2.y, wind_2.x)));
    fbm3P = p_22 * vec2<f32>(0.03f, 0.067f) + unnamed.uIslS.zw;
    let fbm3Sample = fbm3(&fbm3P);
    drift_3 = fbm3Sample;
    vnoiseP = p_22 * 0.061f + vec2(2.1f * drift_3);
    let vnoiseSample = vnoise(&vnoiseP);
    shoal = vnoiseSample;
    waterTable = 0.13f + unnamed.uBreakerReach * 0.38f + 0.49f * (drift_3 - 0.5f) + 0.15f * (shoal - 0.5f);
    exposed_2 = vH_1 - unnamed.uTide.y - waterTable;
    dry = max(shoreEdge.ashore, smoothstep(-0.07f, 0.7f, exposed_2));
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
    swale = sin(0.059f * p_22.y + 0.021f * p_22.x + unnamed.uIslS.x + 0.96f * sin(0.033f * p_22.x + unnamed.uIslS.z));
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
    advance = length(vLP_1 + wind_2 * (0.44f * unnamed.uIsl.z)) + 0.27f * p_22.y;
    let advanceValue = advance;
    vnoiseP4 = p_22 * 0.26f;
    let vnoiseSample4 = vnoise(&vnoiseP4);
    phase_3 = advanceValue * 2.5f + 2.4f * vnoiseSample4 + 1.1f * shoal;
    resolved = 1f - smoothstep(0.14f, 0.49f, fwidth(phase_3));
    ripple_2 = sin(6.2831855f * phase_3) * resolved * (0.26f + 0.74f * shoal) * (1f - 0.65f * *veg_1);
    uphill = (vLP_1 + wind_2 * (0.44f * unnamed.uIsl.z)) / vec2(max(1f, length(vLP_1 + wind_2 * (0.44f * unnamed.uIsl.z))));
    (*N_1) = normalize(*N_1 + vec3<f32>(uphill.x, 0f, uphill.y) * (0.1f * ripple_2));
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
    let face41uValue = face_4.y;
    stoneHashP = vec2<f32>(layer_5, 6.2f);
    let stoneHashSample = stoneHash(&stoneHashP);
    seam = abs(fract(strike2Value * 0.29f + 0.12f * face41uValue + 0.82f * stoneHashSample + 0.24f * grain_5) - 0.48f);
    fault_1 = (1f - smoothstep(0.024f, 0.12f + min(fwidth(seam), 0.16f), seam)) * resolve * smoothstep(0.46f, 0.77f, warp_1 + 0.23f
        * grain_5);
    stoneHashP2 = vec2<f32>(layer_5, 3.7f);
    let stoneHashSample2 = stoneHash(&stoneHashP2);
    tone = (0.5f - stoneHashSample2) * resolve * smoothstep(0.02f, 0.19f, min(fract(course), 1f - fract(course)));
    gravel_1 = (grain_5 - 0.5f) * (1f - smoothstep(0.4f, 1.4f, fwidth(face_4.x) + fwidth(face_4.y)));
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
        xUV = vec2<f32>((*local_14).y + 0.55f * warp_1, *height_5 - 0.085f * (*local_14).y) / vec2(6.7f);
        zUV = vec2<f32>((*local_14).x + 0.81f * warp_1, *height_5 + 0.13f * (*local_14).x) / vec2(6.7f);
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
        scan_1 = cap_2 * w_2.y + faceX_1 * w_2.x + faceZ_1 * w_2.z;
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
    q_7.x = q_7.x + (0.21f * vnoiseSample + 0.13f * q_7.y);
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
    if (vH_1 < unnamed.uTide.x + select(-2.5f, 0f, (unnamed.uReflectionPass > 0.5f))) {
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
    var vnoiseP5: vec2<f32>;
    var hash12P: vec2<f32>;
    var vnoiseP6: vec2<f32>;
    var vnoiseP7: vec2<f32>;
    var vnoiseP8: vec2<f32>;
    var fbm3P4: vec2<f32>;
    var fbm3P5: vec2<f32>;
    var fbm3P6: vec2<f32>;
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
    var pineRock: f32;
    var pineSand: f32;
    var bedding: vec2<f32>;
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
    var wetMirror: f32;
    var wrack: f32;
    var campArea: f32;
    var campRoof: f32;
    var campShadow: f32;
    var campPuddle: f32;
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
    var campSoot: f32;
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
    var farAir: f32;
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

    clearSun = 1f;
    clipIslandBed();
    if (unnamed.uReflectionPass < 0.5f && underStrand(vW_1.xz, unnamed.uTide.x)) { discard; }
    shoreEdge = noStrand;
    let laid = vLP_1;
    if richLand {
        // Shade the point where the eye's ray meets the smooth beach, not the coarse cell a little above or below it, or the
        // shadows would jump where the sea takes over.
        let bed = strandAt(vW_1.xz);
        let ray = normalize(unnamed.uCamPos - vW_1);
        let slip = ray.xz * ((bed.at.x - vW_1.y) * smoothstep(0.02f, 0.4f, bed.at.y) * bed.cover * smoothstep(0.03f, 0.2f, ray.y) / max(ray.y, 0.03f));
        let spanX = dpdx(vW_1.xz);
        let spanY = dpdy(vW_1.xz);
        vW_1 = vec3<f32>(vW_1.x + slip.x, mix(vW_1.y, bed.at.x, smoothstep(0.02f, 0.4f, bed.at.y) * bed.cover), vW_1.z + slip.y);
        vLP_1 += slip;
        shoreEdge = strandEdge(vW_1.xz, unnamed.uTide, spanX, spanY);
    }
    // The coarse cells of the terrain meet in creases, which would cross a flat beach as straight lines of light and shade.
    vH_1 = mix(vH_1, shoreEdge.height, shoreEdge.sandy);
    vN_1 = normalize(mix(normalize(vN_1), normalize(vec3<f32>(-shoreEdge.rise.x, 1f, -shoreEdge.rise.y)), vec3(shoreEdge.sandy)));
    N_2 = vN_1;
    V = unnamed.uCamPos - vW_1;
    dist = length(V);
    V = V / vec3(dist);
    slope_6 = 1f - N_2.y;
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
    if richLand {
        if (unnamed.uIslType > 2.5f) {
            weight_4 = N_2 * N_2;
            weight_4 = weight_4 * weight_4;
            weight_4 = weight_4 / vec3(dot(weight_4, vec3<f32>(1f, 1f, 1f)));
            xFace = vec2<f32>(vLP_1.y + 0.13f * vH_1, vH_1);
            zFace = vec2<f32>(vLP_1.x - 0.15f * vH_1, vH_1) + vec2(7f);
            crown = mat2x2<f32>(vec2<f32>(0.89f, -0.456f), vec2<f32>(0.456f, 0.89f)) * vLP_1;
            let weight40uValue = weight_4.x;
            basaltFaceUv = xFace;
            let basaltFaceSample = basaltFace(&basaltFaceUv);
            let weight42uValue = weight_4.z;
            basaltFaceUv2 = zFace;
            let basaltFaceSample2 = basaltFace(&basaltFaceUv2);
            let weight41uValue = weight_4.y;
            basaltFaceUv3 = vec2<f32>(crown.x, 2.6f * crown.y);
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
                stone = sx * weight_4.x + top_1 * weight_4.y + sz * weight_4.z;
                luma = dot(stone, vec3<f32>(0.21f, 0.72f, 0.07f));
                let crownValue2 = crown / vec2(6.8f);
                let sample_crownSoilCoords = vec3<f32>(crownValue2.x, crownValue2.y, 2f);
                grain_6 = dot(textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sample_crownSoilCoords.x, sample_crownSoilCoords.y),
                    i32(sample_crownSoilCoords.z)).xyz, vec3<f32>(0.21f, 0.72f, 0.07f));
            }
            joint_3 = planes.x;
            mineral_1 = smoothstep(0.23f, 0.77f, 0.26f * planes.z + 0.52f * luma + 0.22f * n3_);
            rock_1 = mix(vec3<f32>(0.037f, 0.047f, 0.054f), vec3<f32>(0.192f, 0.189f, 0.164f), vec3(mineral_1)) * (0.96f - 0.22f * joint_3);
            moss = smoothstep(0.18f, 0.46f, grain_6) * smoothstep(0.39f, 0.74f, N_2.y) * smoothstep(0.36f, 0.67f, n3_);
            rock_1 = mix(rock_1, vec3<f32>(0.13f, 0.129f, 0.071f) * (0.58f + 0.67f * n1_), vec3(0.46f * moss));
            relief_5 = 0.19f * planes.y + 0.25f * luma - 0.08f * joint_3;
            let uReliefSurvey0uValue = unnamed.uReliefSurvey.x;
            let distValue = dist;
            if ((uReliefSurvey0uValue > 0f) && (distValue < 1500f)) {
                close_2 = 1f - smoothstep(750f, 1500f, dist);
                bed_1 = vec2<f32>(crown.x * 0.027f + 0.011f * vH_1, crown.y * 0.021f - 0.015f * vH_1);
                fbm3P = bed_1 + unnamed.uIslS.xy;
                let fbm3Sample = fbm3(&fbm3P);
                pocket = fbm3Sample;
                talus = smoothstep(0.43f, 0.73f, pocket + 0.17f * (grain_6 - 0.5f)) * smoothstep(0.46f, 0.9f, N_2.y);
                fracture_2 = smoothstep(0.58f, 0.78f, pocket + 0.17f * (n1_ - 0.5f)) * (0.17f + 0.66f * (1f - weight_4.y));
                rockBed = vec2<f32>(crown.x * 0.39f + vH_1 * 0.12f, crown.y * 0.18f + vH_1 * 0.48f);
                fbm3P2 = rockBed + vec2<f32>(2.8f * pocket, 1.9f * grain_6);
                let fbm3Sample2 = fbm3(&fbm3P2);
                flakes = fbm3Sample2;
                vnoiseP4 = crown * 1.37f + vec2<f32>(0.28f * vH_1, 2.7f * flakes);
                let vnoiseSample4 = vnoise(&vnoiseP4);
                chips_2 = vnoiseSample4;
                fbm3P3 = vec2<f32>(rockBed.x * 0.35f, rockBed.y * 1.85f) + vec2(3.2f * flakes);
                let fbm3Sample3 = fbm3(&fbm3P3);
                traces = fbm3Sample3;
                seams = smoothstep(0.51f, 0.74f, traces) * smoothstep(0.33f, 0.65f, pocket);
                lithology_1 = clamp(0.47f + 0.65f * (pocket - 0.5f) + 0.57f * (luma - 0.48f) + 0.8f * (flakes - 0.48f) + 0.32f * (chips_2
                    - 0.5f), 0f, 1f);
                stone_1 = mix(vec3<f32>(0.023f, 0.035f, 0.042f), vec3<f32>(0.177f, 0.171f, 0.147f), vec3(lithology_1));
                stone_1 = mix(stone_1, vec3<f32>(0.115f, 0.122f, 0.103f) * (0.52f + 0.66f * flakes + 0.28f * chips_2), vec3(talus * 0.45f));
                stone_1 = stone_1 * (1f - 0.24f * joint_3 * fracture_2 - 0.32f * seams);
                rock_1 = mix(rock_1, stone_1, vec3(close_2));
                relief_5 = mix(relief_5, 0.16f * luma + 0.2f * flakes + 0.085f * chips_2 - 0.11f * seams + fracture_2 * (0.13f * planes.y
                    - 0.08f * joint_3), close_2);
            }
            if (unnamed.uNeedleCoast > 0.5f) {
                // The bedded cliff scan stands upright on each wall at nine metres, the cracked one lies on ledges, and a
                // second pass at two metres carries the grain up close.
                let lumaWeight = vec3<f32>(0.21f, 0.72f, 0.07f);
                let sag = vec2<f32>(0f, 5f * n3_ + 2.6f * planes.z);
                let wallX = (xFace + sag) / 9.4f;
                let wallZ = (zFace + sag) / 9.4f;
                let ledge = crown / 5.1f;
                let bedded = dot(textureSample(uCoastSurface_image, uCoastSurface_sampler, wallX, 1).xyz * weight_4.x
                    + textureSample(uCoastSurface_image, uCoastSurface_sampler, wallZ, 1).xyz * weight_4.z, lumaWeight) / 0.35f
                    + dot(textureSample(uCoastSurface_image, uCoastSurface_sampler, ledge, 0).xyz, lumaWeight) * weight_4.y / 0.555f;
                let onX = weight_4.x > weight_4.z;
                let grainP = select(select(zFace, xFace, onX), crown, weight_4.y > max(weight_4.x, weight_4.z)) / 1.7f;
                let grainPx = 0.5f * length(fwidth(vW_1)) / 1.7f;
                let grainScan = dot(textureSampleGrad(uCoastSurface_image, uCoastSurface_sampler, grainP, 0,
                    vec2<f32>(grainPx, 0f), vec2<f32>(0f, grainPx)).xyz, lumaWeight) / 0.555f;
                let tiltX = textureSample(uCoastSurface_image, uCoastSurface_sampler, wallX, 4).xy * 2f - vec2(1f);
                let tiltZ = textureSample(uCoastSurface_image, uCoastSurface_sampler, wallZ, 4).xy * 2f - vec2(1f);
                let tiltY = textureSample(uCoastSurface_image, uCoastSurface_sampler, ledge, 3).xy * 2f - vec2(1f);
                let rubble = mix(1f, pow(grain_6 / 0.265f, 1.6f), 0.85f * weight_4.y);
                let relief = pow(bedded, 1.3f) * mix(1f, grainScan * grainScan, 0.7f) * rubble;
                // Fresh breaks are blue-black. Weathered faces go brown-grey, and salt and birds whiten the high ledges.
                let weathered = smoothstep(0.25f, 0.8f, 0.55f * n3_ + 0.45f * planes.z + 0.2f * (luma - 0.55f));
                let dryRock = smoothstep(4f, 15f, vH_1 + 3f * n1_);
                let shelfTop = smoothstep(0.55f, 0.85f, N_2.y) * smoothstep(9f, 18f, vH_1);
                rock_1 = mix(vec3<f32>(0.066f, 0.071f, 0.076f), vec3<f32>(0.175f, 0.157f, 0.13f), vec3(weathered * (0.35f + 0.65f * dryRock)));
                rock_1 = mix(rock_1, vec3<f32>(0.24f, 0.235f, 0.2f), vec3(0.55f * shelfTop * smoothstep(0.35f, 0.65f, n1_)));
                rock_1 = rock_1 * relief * (0.8f + 0.4f * n3_);
                // The low ledge is bare stone, scoured grey, broken along its joints into blocks a stride across.
                let floorRock = smoothstep(0.45f, 0.8f, weight_4.y) * (1f - smoothstep(5f, 9f, vH_1));
                var blocks = vec4<f32>(0f, 0.5f, 0f, 0f);
                var beds = vec3<f32>(0f, 0f, 0.5f);
                if (floorRock > 0.01f) {
                    let strike = vec2<f32>(dot(vLP_1, ledgeDip) / 2.7f, dot(vLP_1, vec2<f32>(-0.5f, 0.87f)) / 1.5f)
                        + 0.22f * vec2<f32>(n1_ - 0.5f, n2_ - 0.5f);
                    // Seen along the ground a pixel is long but still narrow.
                    let across = dpdx(vLP_1);
                    let along = dpdy(vLP_1);
                    let strikePx = 1.5f * sqrt(abs(across.x * along.y - across.y * along.x)) / 1.9f;
                    blocks = ledgeBlocks(strike, strikePx, 0.045f);
                    let slabs = ledgeBlocks(strike * 0.27f + vec2<f32>(3.7f, 1.3f), strikePx * 0.27f, 0.022f);
                    // Many joints are packed with grit or never opened.
                    let crack = max(blocks.x * (0.35f + 0.65f * smoothstep(0.35f, 0.6f, n2_ + 0.25f * (n1_ - 0.5f))), slabs.x);
                    // A bed breaks off at a joint, so its edge jogs from block to block.
                    beds = ledgeBeds(vLP_1, vH_1, normalize(vN_1), 0.9f * (blocks.y + slabs.y - 1f) + 3f * (n3_ - 0.5f));
                    let scoured = mix(vec3<f32>(0.046f, 0.051f, 0.057f), vec3<f32>(0.148f, 0.153f, 0.156f), vec3(0.24f * blocks.y + 0.26f * slabs.y + 0.5f * beds.z))
                        * mix(1f, relief, 0.75f);
                    rock_1 = mix(rock_1, scoured * (1f - 0.66f * crack) * (1f - 0.7f * beds.x), vec3(floorRock));
                    blocks = vec4<f32>(crack, blocks.y, blocks.zw + 0.25f * slabs.zw);
                }
                let tilt = vec3<f32>(tiltZ.x * weight_4.z + tiltY.x * weight_4.y, tiltX.y * weight_4.x + tiltZ.y * weight_4.z,
                    tiltX.x * weight_4.x + tiltY.y * weight_4.y);
                // Broken rock turns light in planes, not in swells.
                let facet = normalize(cross(dpdy(vW_1), dpdx(vW_1)));
                N_2 = normalize(mix(N_2, facet * sign(dot(facet, N_2)), mix(0.3f, 0.65f, weight_4.y)) + 0.95f * tilt);
                N_2 = normalize(N_2 + floorRock * vec3<f32>(0.36f * blocks.z, 0f, 0.36f * blocks.w)
                    + floorRock * (0.1f - 0.8f * beds.y) * vec3<f32>(ledgeDip.x, 0f, ledgeDip.y));
                relief_5 = -0.05f * blocks.x * floorRock;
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
    if richLand {
        if (unnamed.uIslType > 2.5f) {
            // Basalt keeps no sand: the swell runs over the bare shelf.
            sand_1 = rock_1;
            beach_1 = beach_1 * 0.62f;
        }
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
    if richLand {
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
                conditionCIslandHasBedrock = (unnamed.uBedrock.x > 0f);
            }
            let phaseTestIslandHasBedrock = conditionCIslandHasBedrock;
            let uSurfaceReadyValue = unnamed.uSurfaceReady;
            let sampleSurfaceAndBedrockReady = (phaseTestIslandHasBedrock && (uSurfaceReadyValue != 0u));
            conditionDSurveyMaterialAvailable = sampleSurfaceAndBedrockReady;
            if sampleSurfaceAndBedrockReady {
                conditionDSurveyMaterialAvailable = (unnamed.uReliefSurvey.x > 0f);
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
                    turfN = vec3<f32>(gSlope.x, 0f, -gSlope.y) * (0.72f * veg_2 * (1f - beach_1));
                    sandN_1 = vec3<f32>(shoreDir.x, 0f, shoreDir.y) * (0.11f * sandRip_1 * beach_1) + vec3<f32>(gSlope.x, 0f,
                        -gSlope.y) * (0.09f * fineVis * beach_1);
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
    }
    let pines = unnamed.uPineCoast > .5f;
    if pines {
        // The low, sheltered strand collects sand. Granite breaks through
        // the humus along the steeper faces and the raised sheet edges.
        bedding = vec2(dot(vLP_1,vec2(.85f,.53f)),dot(vLP_1,vec2(-.53f,.85f))+.44f*vH_1);
        var weathering = bedding*vec2(.68f,1.45f);
        let resolved = 1f-smoothstep(.19f,.88f,length(fwidth(weathering)));
        let crust = mix(.4375f,fbm3(&weathering),resolved);
        let grade = length(normalize(vN_1).xz);
        let rise = vH_1 + .54f*(n1_-.5f) + .85f*(crust-.44f);
        pineSand = (1f-smoothstep(1.18f,2.48f,rise))*(1f-smoothstep(.3f,.62f,grade));
        let outcrop = smoothstep(.63f,.91f,.41f*n1_+.24f*n3_+.57f*grade+.36f*crust+.18f*n2_);
        pineRock = outcrop*(1f-pineSand);
        let humus = mix(vec3(.0145f,.0116f,.0087f),vec3(.055f,.045f,.030f),n2_);
        let granite = vec3(.078f,.07f,.058f)*(.64f+.69f*crust);
        let strand = vec3(.214f,.152f,.095f)*(.82f+.24f*crust+.14f*n2_);
        alb_2 = mix(mix(humus,granite,outcrop),strand,pineSand);
    }
    if richLand {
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
                    a_6 = atan2(vLP_1.y, vLP_1.x);
                    // Overlap the two phase seams on opposite sides of the cape.
                    arc = (a_6 + step(a_6, 0f) * 6.2831855f) * unnamed.uIsl.z;
                    wrapped = a_6 * unnamed.uIsl.z;
                    fbm3P13 = vLP_1 * 0.0017f + unnamed.uIslS.xy;
                    let fbm3Sample13 = fbm3(&fbm3P13);
                    broad_2 = fbm3Sample13;
                    fbm3P14 = vec2<f32>(wrapped * 0.034f + 5f * broad_2, vH_1 * 0.011f);
                    let fbm3Sample14 = fbm3(&fbm3P14);
                    fbm3P15 = vec2<f32>(arc * 0.034f + 5f * broad_2, vH_1 * 0.011f);
                    let fbm3Sample15 = fbm3(&fbm3P15);
                    flutes = mix(fbm3Sample14, fbm3Sample15, smoothstep(-0.1f, 0.4f, -cos(a_6)));
                    bed_2 = vH_1 + 0.029f * vLP_1.x - 0.035f * vLP_1.y + 5.8f * sin(dot(vLP_1, vec2<f32>(0.007f, 0.005f))
                        + unnamed.uIslS.z) + 3.7f * flutes;
                    ribbon = 1f - smoothstep(0.025f, 0.18f + fwidth(bed_2 * 0.063f), abs(fract(bed_2 * 0.063f) - 0.5f));
                    ribbon = ribbon * (1f - smoothstep(0.16f, 0.53f, fwidth(bed_2 * 0.063f)));
                    // Broad flutes carry metre-scale chips, broken shear cracks and the
                    // silty seams of compressed shelf ice. Project height onto both wall axes.
                    py = vec2<f32>(vLP_1.y + 0.17f * vLP_1.x, vH_1);
                    px = vec2<f32>(vLP_1.x - 0.21f * vLP_1.y, vH_1);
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
                        faults_1 = vec2<f32>(py.x, px.x) * 0.08f + sin(vec2(vH_1 * 0.067f) + vec2<f32>(0f, 2.1f)) * 0.32f + vec2(1.25f
                            * flutes) + vec2(0.33f * plates_1);
                        fw = fwidth(faults_1);
                        cracks = (vec2(1f) - smoothstep(vec2<f32>(0.012f, 0.012f), vec2(0.082f) + fw, abs(fract(faults_1) - vec2(0.5f))))
                            * (vec2(1f) - smoothstep(vec2<f32>(0.09f, 0.09f), vec2<f32>(0.46f, 0.46f), fw));
                        split_5 = plateWeight * mix(cracks.x, cracks.y, side_4) * smoothstep(0.26f, 0.57f, plates_1 + 0.1f * grit_2);
                    }
                    exposed_4 = 1f - smoothstep(0.4f, 0.86f, N_2.y + 0.24f * (flutes - 0.5f));
                    rock_2 = southern * smoothstep(0.27f, 0.71f, broad_2 + 0.25f * (flutes - 0.5f)) * (1f - smoothstep(9f, 61f, vH_1 - 23f
                        * broad_2));
                    ice_1 = mix(vec3<f32>(0.048f, 0.134f, 0.19f), vec3<f32>(0.51f, 0.66f, 0.68f), vec3(smoothstep(0.19f, 0.72f, 0.75f
                        * flutes + 0.25f * broad_2)));
                    ice_1 = ice_1 * (1f - 0.16f * ribbon);
                    till = mix(vec3<f32>(0.064f, 0.071f, 0.079f), vec3<f32>(0.23f, 0.22f, 0.21f), vec3(0.65f * flutes + 0.35f * broad_2))
                        * (0.9f + 0.1f * ribbon);
                    snowline = smoothstep(0.43f, 0.91f, N_2.y + 0.15f * n2_ - 0.18f * flutes) * smoothstep(1f, 7.5f, vH_1 + 2f * n3_);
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
    }
    if (unnamed.uSilt > 0.5f) {
        stratum_1 = sin(vH_1 * 1.8f + vLP_1.x * 0.07f + n3_ * 3.5f);
        alb_2 = mix(vec3<f32>(0.009f, 0.014f, 0.015f), vec3<f32>(0.055f, 0.069f, 0.058f), vec3(0.48f * n1_ + 0.32f * n3_ + 0.14f
            * stratum_1));
    }
    wetLedgeLocal = vLP_1;
    // Stone and sand stay dark as far up as the ebb has left them wet.
    let above = vH_1 - unnamed.uTide.x;
    wetLedgeHeight = vH_1 - unnamed.uTide.y;
    wetLedgeUp = N_2.y;
    wetLedgeGrain = n1_;
    let wetLedgeSample = wetLedge(&wetLedgeLocal, &wetLedgeHeight, &wetLedgeUp, &wetLedgeGrain);
    tide = wetLedgeSample * select(1f, 0.32f, (unnamed.uWorldCoast > 1.5f));
    let rockWash = rockRunoff(vec3<f32>(vW_1.x, vW_1.y - unnamed.uTide.x, vW_1.z), length(fwidth(vW_1)));
    tide = max(tide, rockWash.y);
    var ledgeSwash = RockSwash(0f, 1f, 0f, 0f);
    let iceFace = unnamed.uWorldCoast > 1.5f;
    if (unnamed.uIslType > 2.5f || iceFace || unnamed.uKeeperCape > 0.5f || unnamed.uLimestone > 0.5f) {
        ledgeSwash = rockSwash(vec3<f32>(vW_1.x, above, vW_1.z), normalize(vN_1).y, smoothstep(0.42f, 0.68f, n2_), dpdx(vW_1), dpdy(vW_1));
        // The ledge is wet as far as the last seas have run, and in its hollows. The rest has dried pale.
        let splashed = tide * (1f - smoothstep(0.2f, 0.75f, wetLedgeHeight + 0.5f * (n2_ - 0.5f)));
        // Keep the light coming through wet ice, especially in the grooves below the lip.
        tide = max(max(rockWash.y, 0.8f * splashed), ledgeSwash.wet * select(1f, 0.42f, iceFace));
    }
    // The clearing in the pines stays dry above the beach.
    let clearDelta = vW_1.xz - unnamed.uClearing;
    let clearUV = vec2<f32>(dot(clearDelta, unnamed.uClearingAxes.xy), dot(clearDelta, unnamed.uClearingAxes.zw));
    let campGround = select(0f, 1f - smoothstep(11f, 16f, length(clearUV * vec2<f32>(1f, 0.86f))),
        unnamed.uPineCoast > 0.5f && dot(unnamed.uClearingAxes.xy, unnamed.uClearingAxes.xy) > 0f) * smoothstep(1.3f, 1.6f, vH_1);
    tide = tide * (1f - shoreEdge.ashore);
    // Two lands that meet on a beach each colour their own sand, so towards the water both take the colour of the strand.
    alb_2 = mix(alb_2, shoreEdge.tone, vec3(0.8f * shoreEdge.sandy * (1f - smoothstep(0.3f, 1.9f, vH_1 - unnamed.uTide.x + 0.8f * (n3_ - 0.5f)))));
    wrack = tide * smoothstep(0.3f, 0.7f, n3_ + 0.18f * n2_) * smoothstep(0.15f, 0.67f, slope_6);
    alb_2 = alb_2 * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.53f, 0.56f, 0.54f), vec3<f32>(0.34f, 0.42f, 0.29f), vec3(wrack)),
        vec3(tide));
    // Soaked basalt goes nearly black, and dries from the top of the band down.
    let basaltFoot = step(2.5f, unnamed.uIslType) * tide;
    alb_2 = alb_2 * (1f - 0.42f * basaltFoot);
    wetMirror = 0.5f * basaltFoot * smoothstep(0.35f, 0.8f, N_2.y) * (0.45f + 0.55f * n2_);
    // Sea water lying on the ledge hides the stone and evens out its facets.
    let sheetTone = select(vec3<f32>(0.022f, 0.036f, 0.036f), vec3<f32>(0.10f, 0.24f, 0.31f), iceFace);
    alb_2 = mix(alb_2, sheetTone, vec3(0.62f * ledgeSwash.sheet));
    N_2 = normalize(mix(N_2, vec3<f32>(0f, 1f, 0f) + 0.35f * vec3<f32>(n1_ - 0.5f, 0f, n2_ - 0.5f), vec3(0.8f * max(ledgeSwash.sheet, ledgeSwash.white))));
    wetMirror = max(wetMirror, ledgeSwash.sheet) * (1f - ledgeSwash.white);
    alb_2 = mix(alb_2, vec3<f32>(0.8f, 0.82f, 0.81f) * ledgeSwash.shade, vec3(ledgeSwash.white));
    alb_2 = mix(alb_2, vec3<f32>(0.8f, 0.82f, 0.81f), vec3(rockWash.x));
    alb_2 = alb_2 * (1f - unnamed.uWet * 0.15f);
    // A camp stands on the surveyed island itself. The tarp and rock ring shade the soil,
    // and on Wind-Pine Isle sand shows through the litter in a boot-worn strip.
    campArea = 0f;
    campRoof = 0f;
    campShadow = 0f;
    campPuddle = 0f;
    var campUV = vec2(99f);
        if pines {
        // Match the dry edge where the grass and fallen needles take root.
        let duff = campGround*smoothstep(-6.6f,-3.1f,clearUV.y+1.4f*(n2_-.5f));
        pineRock *= 1f-duff;
        pineSand *= 1f-duff;
        alb_2 = mix(alb_2,vec3(.035f,.027f,.019f)*(.5f+n2_),duff);
    }
    // The open ground of the other camping beaches, as fine as someone standing on it sees it.
    var strandGlow = vec3(0f);
    if (richLand && unnamed.uBeach.w > 0.5f) {
        let strandDelta = vW_1.xz - unnamed.uBeach.xz;
        let strandUV = vec2<f32>(dot(strandDelta, unnamed.uBeachAxes.xy), dot(strandDelta, unnamed.uBeachAxes.zw));
        let outside = length(max(vec2(0f), max(vec2(-26f, -30f) - strandUV, strandUV - vec2(26f, 13f))));
        let strand2 = (1f - smoothstep(0f, 14f, outside));
        if (strand2 > 0f) {
            let pixel = length(fwidth(vLP_1));
            let near1 = 1f - smoothstep(0.05f, 0.16f, pixel);
            let near2 = 1f - smoothstep(0.012f, 0.05f, pixel);
            // The strand darkens the sand it wets itself.
            let damp = tide;
            let wetted = max(shoreEdge.damp, tide);
            let kind = unnamed.uBeach.w;
            var grainP = vLP_1 * 61f;
            let grain = mix(0.5f, stoneNoise(&grainP), near2);
            var driftP = vLP_1 * vec2(0.9f, 1.3f);
            let drift = stoneNoise(&driftP);
            var tilt = vec2(0f);
            // The fine sand lies smoother than a coast seen from the water.
            var smoothed = 0f;
            if (kind < 1.5f) {
                // Coral sand, with chips of shell and small wind ripples above the wash. A chip is a sliver a centimetre long at
                // most, lies any way round and has a broken edge. From further off it is lost in the sand.
                let crumbs = packedStones(vLP_1 * 21f);
                let turn = vec2<f32>(cos(crumbs.w * 61f), sin(crumbs.w * 61f));
                let across = vec2<f32>(dot(crumbs.xy, turn), dot(crumbs.xy, vec2(-turn.y, turn.x)));
                let sliver = length(vec2<f32>(across.x, 2.4f * across.y + 5f * across.x * across.x)) + 0.05f * (grain - 0.5f);
                let size = 0.05f + 0.12f * fract(crumbs.w * 37f);
                let shell = step(0.93f, crumbs.w) * (1f - smoothstep(size, size + 0.03f, sliver)) * (1f - smoothstep(0.003f, 0.011f, pixel));
                let bare = strand2 * (1f - smoothstep(2.1f, 3f, vH_1 + 0.9f * (n2_ - 0.5f)));
                var sandTone = vec3(0.47f, 0.405f, 0.305f) * (0.80f + 0.22f * drift + 0.24f * grain);
                sandTone = mix(sandTone, mix(vec3(0.66f, 0.60f, 0.50f), vec3(0.40f, 0.29f, 0.22f), smoothstep(0.55f, 0.8f, fract(crumbs.w * 113f))), 0.75f * shell);
                alb_2 = mix(alb_2, sandTone * (1f - 0.42f * damp), 0.9f * bare);
                let run = dot(strandUV, vec2(2.1f, 15f)) + 5f * drift;
                tilt = bare * (1f - wetted) * near2 * (vec2(0.01f, 0.06f) * cos(run) + 0.4f * crumbs.xy * shell);
                smoothed = 0.7f * bare;
            } else if (kind < 2.5f) {
                // Black shingle: stones of three sizes lying over one another on coarse black sand. The seas sort them: the big ones
                // lie in drifts along the storm berm, the small ones nearer the water, and between them the sand shows.
                let bare = strand2 * (1f - smoothstep(2.2f, 3.1f, vH_1 + 1.1f * (n2_ - 0.5f)));
                var bankP = strandUV * vec2(0.21f, 0.46f) + vec2(7.3f);
                var patchP = vLP_1 * 0.83f;
                let bank = 0.62f * stoneNoise(&bankP) + 0.38f * stoneNoise(&patchP);
                let berm = smoothstep(0.7f, 2.1f, vH_1);
                let pea = shingleLayer(vLP_1 * 67f, 0.92f, pixel * 67f);
                let small = shingleLayer(vLP_1 * 29f + vec2(1.3f), 0.42f + 0.5f * smoothstep(0.2f, 0.5f, bank), pixel * 29f);
                let middle = shingleLayer(vLP_1 * 12.7f + vec2(5.7f), 0.1f + 0.75f * smoothstep(0.36f, 0.64f, bank + 0.1f * berm), pixel * 12.7f);
                let large = shingleLayer(vLP_1 * 5.3f + vec2(2.9f), 0.03f + 0.6f * smoothstep(0.48f, 0.76f, bank + 0.14f * berm), pixel * 5.3f);
                // From further off the stones run together into a coarse, uneven grey.
                var clodP = vLP_1 * 11.3f;
                var crumbP = vLP_1 * 27.1f;
                let far = 0.45f * (stoneNoise(&clodP) - 0.5f) * (1f - smoothstep(0.05f, 0.14f, pixel)) + 0.8f * (stoneNoise(&crumbP) - 0.5f) * (1f - smoothstep(0.025f, 0.07f, pixel));
                var sandGrit = vLP_1 * 173f;
                let grit = mix(0.5f, stoneNoise(&sandGrit), 1f - smoothstep(0.002f, 0.006f, pixel));
                var tone = vec3(0.034f, 0.034f, 0.035f) * (0.55f + 0.5f * grain + 0.5f * grit);
                var lift = vec2(grit - 0.5f, grain - 0.5f) * 0.5f * near2;
                tone = mix(tone * pea.shade, shingleTone(pea.id, pea.known) * pea.shape, pea.cover);
                lift = mix(lift, pea.tilt, pea.cover);
                tone = mix(tone * small.shade, shingleTone(small.id, small.known) * small.shape, small.cover);
                lift = mix(lift, small.tilt, small.cover);
                tone = mix(tone * middle.shade, shingleTone(middle.id, middle.known) * middle.shape * (0.84f + 0.32f * grain), middle.cover);
                lift = mix(lift, middle.tilt, middle.cover);
                tone = mix(tone * large.shade, shingleTone(large.id, large.known) * large.shape * (0.76f + 0.30f * grain + 0.18f * grit), large.cover);
                lift = mix(lift, large.tilt + near2 * 0.12f * vec2(grain - 0.5f, grit - 0.5f), large.cover);
                tone = tone * (1f + far * (1f - 0.6f * small.known) + 0.35f * (0.5f - bank));
                alb_2 = mix(alb_2, tone * (1f - 0.45f * damp), 0.96f * bare);
                tilt = bare * lift;
                wetMirror = max(wetMirror, 0.34f * bare * wetted * (0.35f + 0.65f * max(middle.cover, large.cover)));
            } else if (kind < 3.5f) {
                // River sand under the mangroves, with their fallen leaves and the pellets of small crabs.
                let leaves = packedStones(vLP_1 * vec2(7.2f, 9.1f));
                let pellets = packedStones(vLP_1 * 38f);
                let turn = vec2<f32>(cos(leaves.w * 40f), sin(leaves.w * 40f));
                let across = vec2<f32>(dot(leaves.xy, turn), dot(leaves.xy, vec2(-turn.y, turn.x)));
                let fallen = step(0.93f - 0.42f * smoothstep(-2f, 9f, strandUV.y) * drift, leaves.w) * (1f - smoothstep(0.24f, 0.3f, length(across * vec2(1f, 2.5f)))) * near1;
                let balls = step(0.62f + 0.3f * drift, pellets.w) * (1f - smoothstep(0.2f, 0.34f, length(pellets.xy))) * near2;
                let bare = strand2 * (1f - smoothstep(2.6f, 4f, vH_1));
                var tone = vec3(0.235f, 0.196f, 0.138f) * (0.74f + 0.3f * drift + 0.3f * grain) * (1f - 0.22f * balls);
                tone = mix(tone, mix(vec3(0.115f, 0.063f, 0.024f), vec3(0.30f, 0.215f, 0.05f), fract(leaves.w * 23f)), fallen);
                alb_2 = mix(alb_2, tone * (1f - 0.4f * damp), 0.88f * bare);
                smoothed = 0.5f * bare;
                tilt = bare * (pellets.xy * 0.7f * balls + near2 * 0.10f * vec2(grain - 0.5f, drift - 0.5f));
            } else {
                // Old snow blown into low ridges over grit, with crumbs of ice off the cliff.
                // The mesh lies too far off the bed here for the shifted point: at a low angle it would draw the stones out.
                let lumps = packedStones(laid * 5.1f);
                let grit = packedStones(laid * 17f);
                var ridgeP = vec2<f32>(strandUV.x * 0.55f + 0.8f * drift, strandUV.y * 2.3f);
                let ridge = stoneNoise(&ridgeP);
                let thin = smoothstep(0.46f, 0.92f, stoneNoise(&driftP) + 0.45f * wetted + 0.2f * (0.5f - ridge));
                // Where the snow has thinned the grit shows through in ragged patches, with a pebble here and there: round, no two of a
                // size, and never laid side by side.
                var frayP = laid * 9f;
                let fray = stoneNoise(&frayP);
                let gravel = smoothstep(0.42f, 0.72f, thin * (0.55f + 0.45f * fray) + 0.22f * near2 * (grain - 0.5f));
                let girth = 0.10f + 0.22f * fract(grit.w * 29f);
                let stones = step(0.90f - 0.16f * thin, grit.w) * smoothstep(0.1f, 0.35f, thin) * near2
                    * (1f - smoothstep(girth, girth + 0.05f, length(grit.xy * vec2(1f, 1.35f)) + 0.05f * (grain - 0.5f)));
                let ice = step(0.965f, lumps.w) * (1f - smoothstep(0.10f, 0.30f, length(lumps.xy))) * near1;
                var tone = mix(vec3(0.60f, 0.66f, 0.73f) * (0.86f + 0.2f * ridge + 0.1f * grain), vec3(0.19f, 0.184f, 0.18f) * (0.62f + 0.5f * grain + 0.35f * fract(grit.w * 7f) * stones), 0.85f * max(stones, 0.72f * gravel));
                tone = mix(tone, vec3(0.42f, 0.60f, 0.69f), 0.75f * ice);
                let flat1 = strand2 * smoothstep(0.75f, 0.93f, normalize(vN_1).y);
                alb_2 = mix(alb_2, tone, 0.9f * flat1);
                tilt = flat1 * (lumps.xy * 0.5f * ice + grit.xy * 1.1f * stones + near2 * vec2(0.10f) * (grain - 0.5f) + near1 * vec2(0.05f, 0.22f) * (ridge - 0.5f));
            }
            N_2 = normalize(mix(N_2, normalize(vN_1), vec3(smoothed)) + vec3<f32>(tilt.x, 0f, tilt.y));
            // Where the night sea shines (strand.wgsl), a foot wakes its light again in the wet sand.
            if (unnamed.uSeaFire * unnamed.uNight > 0f) {
                var spark = vLP_1 * 19f;
                let sparks = mix(0.3f, smoothstep(0.55f, 0.9f, stoneNoise(&spark)), near2);
                var pressed = 0f;
                for (var i = 0; i < 8; i++) {
                    let print1 = unnamed.uFootsteps[i];
                    if (print1.w <= 0f) { continue; }
                    let ago = max(0f, unnamed.uCampRain.w - print1.z);
                    pressed += (1f - smoothstep(0.07f, 0.25f, length(strandUV - print1.xy))) * exp(-0.75f * ago);
                }
                let wetSand = smoothstep(0.25f, 0.8f, wetted);
                strandGlow = vec3(0.02f, 0.21f, 0.27f) * min(1f, unnamed.uSeaFire) * unnamed.uNight * strand2 * wetSand * min(1.3f, pressed) * (0.25f + 0.9f * sparks);
            }
        }
    }
    if richLand {
        // One with the canvas up. A half is the stones and soot of an old fire, less than that a beach with neither.
        if unnamed.uCampSite.w > .2f {
            let campDelta = vW_1.xz - unnamed.uCampSite.xz;
            campUV = vec2<f32>(dot(campDelta, unnamed.uCampAxes.xy), dot(campDelta, unnamed.uCampAxes.zw));
            campArea = 1f - smoothstep(6f, 10f, length(campUV));
            if (campArea > 0f) {
                a_7 = clearUV - vec2<f32>(2.4f, -7f);
                line = vec2<f32>(-2.65f, 7.2f);
                path_1 = select(9f, length(a_7 - line * clamp(dot(a_7, line) / dot(line, line), 0f, 1f)), pines);
                traffic = 1f - smoothstep(0.36f, 0.82f + 0.18f * n2_, min(path_1, abs(length(campUV) - 1f)));
                inside = min(min(campUV.x - unnamed.uCampRoof.x, unnamed.uCampRoof.y - campUV.x), min(campUV.y
                    - unnamed.uCampRoof.z, unnamed.uCampRoof.w - campUV.y));
                // How far the canvas is up.
                let raised = 2f * unnamed.uCampSite.w - 1f;
                campRoof = smoothstep(-0.18f, 0.17f, inside) * raised;
                if (unnamed.uSunDir.y > 0f) {
                    local_campLightDirection = unnamed.uSunDir;
                } else {
                    local_campLightDirection = unnamed.uMoonDir;
                }
                sun_7 = local_campLightDirection;
                sunUV = vec2<f32>(dot(sun_7.xz, unnamed.uCampAxes.xy), dot(sun_7.xz, unnamed.uCampAxes.zw));
                span_5 = unnamed.uCampRoof.w - unnamed.uCampRoof.z;
                slope_7 = (unnamed.uCampRoofY.y - unnamed.uCampRoofY.x) / span_5;
                roofLine = unnamed.uCampRoofY.x + slope_7 * (campUV.y - unnamed.uCampRoof.z);
                t_3 = (roofLine - vW_1.y) / max(0.04f, sun_7.y - slope_7 * sunUV.y);
                hit_1 = campUV + sunUV * t_3;
                roofEdge = min(min(hit_1.x - unnamed.uCampRoof.x, unnamed.uCampRoof.y - hit_1.x), min(hit_1.y
                    - unnamed.uCampRoof.z, unnamed.uCampRoof.w - hit_1.y));
                campShadow = smoothstep(-0.16f, 0.14f, roofEdge) * step(0f, t_3) * campArea * smoothstep(0f, 0.2f, raised);
                wet_2 = mix(unnamed.uCampRain.x, unnamed.uCampRain.y, campRoof);
                vnoiseP10 = vLP_1 * 14.2f + vec2(0.35f * n2_);
                let vnoiseSample10 = vnoise(&vnoiseP10);
                grit_3 = vnoiseSample10;
                let earth = select(alb_2*(.62f+.26f*grit_3), vec3(.146f,.089f,.046f)*(.61f+.32f*n2_+.46f*grit_3), pines);
                alb_2 = mix(alb_2,earth,campArea*(.76f*traffic+.15f*campRoof));
                alb_2 = alb_2 * (1f - campArea * (0.24f * wet_2 + 0.2f * campRoof));
                campSoot = (1f - smoothstep(0.52f, 1.03f + 0.08f * n2_, length(campUV))) * campArea;
                alb_2 = mix(alb_2, vec3<f32>(0.035f, 0.025f, 0.019f) * (0.64f + 0.6f * grit_3), vec3(0.82f * campSoot));
                campPuddle = wet_2 * wet_2 * campArea * (1f - campRoof) * smoothstep(0.52f, 0.72f, n2_) * smoothstep(0.8f, 0.985f, N_2.y);
                if (campPuddle > 0.005f) {
                    tiled = campUV * 2.7f;
                    id_3 = floor(tiled);
                    hash12P2 = id_3;
                    let hash12Sample2 = hash12(&hash12P2);
                    hash12P3 = id_3 + vec2(4.7f);
                    let hash12Sample3 = hash12(&hash12P3);
                    centre_2 = vec2(0.25f) + vec2<f32>(hash12Sample2, hash12Sample3) * 0.5f;
                    r_3 = fract(tiled) - centre_2;
                    let uCampRain3uValue = unnamed.uCampRain.w;
                    hash12P4 = id_3 + vec2(7.12f);
                    let hash12Sample4 = hash12(&hash12P4);
                    phase_4 = fract(uCampRain3uValue * 0.78f + hash12Sample4);
                    edge_1 = length(r_3) - phase_4 * 0.42f;
                    ring = sin(edge_1 * 115f) * exp(-abs(edge_1) * 40f) * (1f - phase_4) * unnamed.uCampRain.z;
                    N_2 = normalize(N_2 + vec3<f32>(r_3.x, 0f, r_3.y) * ring * 0.19f * campPuddle);
                }
            }
        }
    }
    if richLand && pines && unnamed.uSurfaceReady != 0u {
        // The cliff and ground scans average .55 and .27 in green (unorm).
        // Remap them separately to keep the material albedos at distance.
        var rockUV = bedding/8.6f;
        var layer = 0f;
        var stone: vec3<f32>;
        var stoneTilt: vec2<f32>;
        outcropScan(&rockUV,&layer,&stone,&stoneTilt);
        let uv = vLP_1/3.3f + vec2(.1f*n2_,.11f*n1_);
        let soil = textureSample(uCoastSurface_image,uCoastSurface_sampler,uv,2).xyz;
        let tilt = textureSample(uCoastSurface_image,uCoastSurface_sampler,uv,5).xy*2f-vec2(1f);
        let lichen = smoothstep(-.013f,.038f,soil.y-soil.x)*smoothstep(.22f,.56f,n2_);
        let seam = smoothstep(.4f,.63f,stone.y);
        let mineral = mix(vec3(.18f+1.18f*seam),vec3(.66f,.81f,.39f),lichen);
        let chips = mix(.48f,1.63f,smoothstep(.17f,.39f,soil.y));
        let detail = mix(chips,1f,max(.82f*pineSand,.32f*traffic*campArea));
        alb_2 *= mix(vec3(detail),mineral,pineRock);
        let rockSlope = mat2x2(vec2(.85f,.53f),vec2(-.53f,.85f))*stoneTilt;
        let slope = mix(tilt*(.69f-.46f*pineSand),rockSlope*1.18f,pineRock);
        // A second, centimetre-scale sample resolves grit between chips.
        // Fade it as one pixel spans the grains, including at grazing angles.
        let fineCover = 1f-smoothstep(.006f,.048f,length(fwidth(vLP_1)));
        let grit = textureSample(uCoastSurface_image,uCoastSurface_sampler,vLP_1/.84f,5).xy*2f-vec2(1f);
        alb_2 *= 1f+grit.x*.76f*fineCover;
        let relief = slope+grit*.32f*fineCover;
        N_2 = normalize(N_2+vec3(relief.x,0f,relief.y));
    }
    ndl_1 = max(dot(N_2, unnamed.uSunDir), 0f);
    let vW1Value = vW_1;
    let uCamPosValue = unnamed.uCamPos;
    let uSunCol0uValue = unnamed.uSunCol.x;
    let uMoonCol0uValue = unnamed.uMoonCol.x;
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
    if richLand {
        if (unnamed.uReliefSurvey.x > 0f) {
            moonlit = (unnamed.uMoonCol.x > unnamed.uSunCol.x);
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
            skyVisibility = visibility.x;
            if moonlit {
                local_sunMoonVisibility = vec2<f32>(1f, visibility.y);
            } else {
                local_sunMoonVisibility = vec2<f32>(visibility.y, 1f);
            }
            clouds = clouds * local_sunMoonVisibility;
        } else {
            clouds = clouds * mix(vec2(1f), vec2<f32>(strandSun(vW_1.xz, vH_1, unnamed.uSunDir), strandSun(vW_1.xz, vH_1, unnamed.uMoonDir)), vec2(strandAt(vW_1.xz).cover));
        }
    }
    sunlight = unnamed.uSunCol * clouds.x * (1f - 0.84f * campShadow);
    moonlight = unnamed.uMoonCol * clouds.y * (1f - 0.84f * campShadow);
    let fill = diffuseSky(N_2, unnamed.uSunDir, unnamed.uAmbBot, unnamed.uAmbTop, unnamed.uHorizonBias);
    lit_6 = sunlight * ndl_1 + moonlight * max(dot(N_2, unnamed.uMoonDir), 0f) + fill * skyVisibility;
    if (unnamed.uStrike.w > 0.001f) {
        strikeSurfaceLightN = N_2;
        strikeSurfaceLightPoint = vW_1;
        let strikeSurfaceLightSample = strikeSurfaceLight(&strikeSurfaceLightN, &strikeSurfaceLightPoint);
        lit_6 = lit_6 + strikeSurfaceLightSample;
    }
    if pines && unnamed.uCampSite.w > 0f {
        let beach = 1f-smoothstep(1.25f,2.44f,vW_1.y);
        let clearing = (.24f+.18f*traffic+.14f*n2_)*campArea*(1f-.85f*campRoof);
        let openSand = max(beach,clearing)*max(0f,N_2.y);
        let moon = unnamed.uMoonCol * clouds.y * smoothstep(.01f,.21f,unnamed.uMoonDir.y);
        lit_6 += openSand*moon*vec3(2.2f,2.7f,3.6f);
    }
    // What someone ashore carries or sees by; it falls on the strand too.
    var ashore = vec3(0f);
    if (unnamed.uHandLamp.w > 0f) { ashore = handLamp(unnamed.uHandLamp.xyz-vW_1,N_2); }
    // Someone who has walked ashore sees the ground about them by the sky alone, though not its colours.
    if (unnamed.uNightSight > 0f) {
        let close = unnamed.uNightSight * unnamed.uNight * (1f-smoothstep(30f,190f,length(vW_1-unnamed.uCamPos)));
        ashore += close * skyVisibility * (.35f+.65f*max(0f,N_2.y)) * (moonlight*3.6f + unnamed.uAmbTop*vec3(2.5f,2.1f,1.7f));
    }
    lit_6 += ashore;
    // At sea the wet lower rock catches the reflected sky even on the
    // lee of the headland. Keep the higher silhouette and inland shade.
    let tidalBelt = unnamed.uNight * (1f-smoothstep(1.4f,10f,vH_1)) * skyVisibility;
    let exposure = 0.28f + 0.72f*max(0f,N_2.y);
    let rimLight = moonlight * (0.42f + 1.7f*max(0f,dot(N_2,unnamed.uMoonDir)));
    lit_6 += tidalBelt * (rimLight + unnamed.uAmbTop * 2.2f * exposure);
    col_4 = alb_2 * lit_6;
    let wetEdge = tidalBelt * (1f-smoothstep(0.25f,1.7f,vH_1 - unnamed.uTide.y)) * (1f-veg_2);
    col_4 += wetEdge * (0.28f+0.72f*exposure) * (0.16f*moonlight + 0.26f*unnamed.uHorizon);
    if (campArea > 0f) {
        col_4 = col_4 * (1f - 0.3f * campRoof);
        toFire = unnamed.uCampFire.xyz - vW_1;
        d2_ = dot(toFire, toFire);
        fireLight = unnamed.uCampGlow.xyz * (unnamed.uCampFire.w + 0.14f * unnamed.uCampGlow.w) * campArea / vec3(1f + d2_);
        // The stones, the poles and the bench stand in its light. Contact occlusion follows the resolved scene.
        let seen = fireSeen(vW_1);
        fireLight *= 0.06f + 0.94f * seen;
        col_4 = col_4 + alb_2 * fireLight * 0.52f * (0.11f + 0.64f * max(dot(N_2, toFire * inverseSqrt(max(0.01f, d2_))), 0f));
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
        col_4 = col_4 + skyRadianceAtSample2 * swFr * wetMirror * smoothstep(-0.06f, 0.24f, swR.y) * 0.42f;
        // A film of water throws back a few hundredths of a high sun and a good part of one near the horizon.
        let glance = 1f - max(0f, dot(normalize(unnamed.uSunDir + V), V));
        col_4 = col_4 + sunlight * pow(max(dot(reflect(-unnamed.uSunDir, N_2), V), 0f), 112f) * 4.8f * (0.02f + 0.98f * pow(glance, 5f))
            * wetMirror * smoothstep(0f, 0.08f, unnamed.uSunDir.y);
    }
    col_4 = col_4 + sunlight * pow(max(dot(reflect(-unnamed.uSunDir, N_2), V), 0f), mix(20f, 46f, tide)) * (0.04f + 0.13f * tide) * (1f
        - veg_2);
    if (shoreEdge.ashore > 0f) {
        // Where the sea's mesh cuts the land's, both show the strand's own sand; up the beach it takes on the land's grain.
        let inland = smoothstep(0.02f, 0.35f, vH_1 - unnamed.uTide.x) * (1f - smoothstep(0f, 0.02f, shoreEdge.water));
        shoreEdge.normal = normalize(mix(shoreEdge.normal, N_2, vec3(0.85f * inland)));
        var mirrored = reflect(-V, strandFace(shoreEdge, V));
        mirrored.y = abs(mirrored.y);
        var mirrorUV = skyProbeUV(&mirrored);
        var blur = 1.2f;
        var glow = ashore * inland;
        if (unnamed.uStrike.w > 0.001f) {
            strikeSurfaceLightN = shoreEdge.normal;
            strikeSurfaceLightPoint = vW_1;
            glow += strikeSurfaceLight(&strikeSurfaceLightN, &strikeSurfaceLightPoint);
        }
        let strand = strandLight(shoreEdge, mix(shoreEdge.tone, alb_2, vec3(inland)), V, sunlight, moonlight, glow, skyRadianceAt(&mirrorUV, &blur));
        col_4 = mix(col_4, strand, vec3(shoreEdge.ashore));
    }
    col_4 += strandGlow;
    // aerial perspective
    hd = normalize(vec3<f32>(-V.x, 0.015f + max(-V.y, 0f) * 0.5f, -V.z));
    hor_1 = horizonSky(hd);
    // A distant coast takes its airlight from the sky just above it, rain curtains
    // and cloud included. The plain horizon colour left it a white cut-out under
    // a dark sky. The near reef retains its dark profile below the shelf.
    farAir = smoothstep(480f, 6000f, dist);
    if (farAir > 0f) {
        skyProbeUVD3 = normalize(vec3<f32>(-V.x, max(-V.y, 0f) + 0.045f, -V.z));
        let skyProbeUVSample3 = skyProbeUV(&skyProbeUVD3);
        skyRadianceAtUv3 = skyProbeUVSample3;
        skyRadianceAtLod3 = 2f;
        let skyRadianceAtSample3 = skyRadianceAt(&skyRadianceAtUv3, &skyRadianceAtLod3);
        lowBank = skyRadianceAtSample3;
        hor_1 = mix(hor_1, lowBank, vec3(farAir));
    }
    clearUpland = step(0.000001f, unnamed.uReliefSurvey.x) * (1f - smoothstep(0.14f, 0.65f, unnamed.uSkyFog));
    air = 0.00012f * (1f - 0.47f * clearUpland) + unnamed.uNeedleCoast * 0.00024f * (1f - smoothstep(16f, 58f, vH_1));
    // The fog path below accounts for droplets. Match the water's single extinction path.
    a_8 = 1f - exp(-dist * air);
    col_4 = mix(col_4, hor_1 * 0.97f, vec3(clamp(a_8, 0f, 0.97f)));
    // Distance haze on the low reef receives the same bank light as the water
    // and sky immediately behind it. This also applies in the reflection pass.
    horizonFog = unnamed.uFogCol;
    if (unnamed.uCoastalBank.z > 0.002f) {
        bankHorizonD = -V;
        let bankHorizonSample = bankHorizon(&bankHorizonD);
        salt = bankHorizonSample * 0.47f + unnamed.uFogCol * 0.89f;
        horizonFog = mix(horizonFog, salt, vec3(unnamed.uCoastalBank.z));
    }
    // The depth-resolved mist already supplies the near pine shore's fog path.
    localMist = unnamed.uPineCoast * unnamed.uPineDawn * (1f - smoothstep(360f, 760f, dist));
    if (farAir > 0f) {
        // Only dense fog takes the last of the silhouette.
        horizonFog = mix(horizonFog, lowBank * mix(0.84f, 1f, smoothstep(0.14f, 0.65f, unnamed.uSkyFog)), vec3(farAir));
        col_4 = mix(col_4, lowBank * 0.78f, vec3(unnamed.uMythBank.x * farAir * (1f - exp(-dist * 0.0004f))));
    }
    col_4 = mix(col_4, horizonFog, vec3(1f - exp(-dist * unnamed.uFogDen * (1f - 0.63f * localMist))));
    rainPath_1 = 0f;
    offshoreViewD = -V;
    offshoreViewRange = dist;
    offshoreViewFairCover = 0f;
    offshoreViewCol = col_4;
    offshoreViewWater = rainPath_1;
    if richLand {
        offshoreView((&offshoreViewD), (&offshoreViewRange), (&offshoreViewFairCover), (&offshoreViewCol), (&offshoreViewWater));
        col_4 = offshoreViewCol;
        rainPath_1 = offshoreViewWater;
    }
    let col4Value2 = col_4;
    o_1 = vec4<f32>(col4Value2.x, col4Value2.y, col4Value2.z, select(1f, dist, (unnamed.uLandRange > 0f)));
    return;

}

// Loose stones packed on a beach, one to a cell: the tilt of the face here, how far it stands out of the gaps, and its number.
fn packedStones(p: vec2<f32>) -> vec4<f32> {
    let home = floor(p);
    var near = 9f;
    var next = 9f;
    var tilt = vec2(0f);
    var id = 0f;
    for (var j = -1; j <= 1; j++) {
        for (var i = -1; i <= 1; i++) {
            var cell = home + vec2<f32>(f32(i), f32(j));
            let a = stoneHash(&cell);
            var other = cell + vec2(37.1f, 11.7f);
            let b = stoneHash(&other);
            let r = (p - cell - vec2(0.18f) - 0.64f * vec2(a, b)) * vec2(0.85f + 0.4f * b, 0.85f + 0.4f * a);
            let d = length(r);
            if (d < near) { next = near; near = d; tilt = r; id = fract(a * 7.31f + b * 3.77f); }
            else if (d < next) { next = d; }
        }
    }
    return vec4<f32>(tilt, smoothstep(0f, 0.22f, next - near), id);
}

struct Shingle {
    tilt: vec2<f32>,
    // How far a stone covers the ground here, its own shade towards the edge, and the shade it throws on what lies under it.
    cover: f32,
    shape: f32,
    shade: f32,
    id: f32,
    // Nought once the stones are too small to tell apart: they are then their own average.
    known: f32,
}

// Loose stones, one to a cell at most: each of its own size, breadth and lie, the higher over the lower. `share` is the part of the
// cells that hold one, `pixel` the size of a pixel in cells.
fn shingleLayer(p: vec2<f32>, share: f32, pixel: f32) -> Shingle {
    let known = 1f - smoothstep(0.32f, 1.05f, pixel);
    var out = Shingle(vec2(0f), 0.62f * share, 0.8f, 1f - 0.22f * share, 0.5f, known);
    if (known <= 0f || share <= 0f) { return out; }
    let home = floor(p);
    var top = 0f;
    var base = 0f;
    var tilt = vec2(0f);
    var inside = 0f;
    var id = 0f;
    // The nearest stone beside this point, and how high that one lies.
    var beside = 1f;
    var besideBase = 0f;
    for (var j = -1; j <= 1; j++) {
        for (var i = -1; i <= 1; i++) {
            var cell = home + vec2<f32>(f32(i), f32(j));
            let a = stoneHash(&cell);
            if (a > share) { continue; }
            var other = cell + vec2(37.1f, 11.7f);
            let b = stoneHash(&other);
            let c = fract(a * 91.7f + b * 13.3f);
            let e = fract(a * 23.9f + b * 57.1f);
            // Many small, few large.
            let size = 0.24f + 0.40f * c * c;
            let turn = vec2<f32>(cos(6.283f * e), sin(6.283f * e));
            let r = p - cell - vec2(0.2f) - 0.6f * vec2(b, fract(b * 47.3f + a * 5.1f));
            var q = vec2<f32>(dot(r, turn), dot(r, vec2(-turn.y, turn.x))) / size;
            let broad = 0.62f + 0.36f * fract(c * 17.3f);
            q.y = q.y / broad * (1f + 0.28f * (fract(e * 31f) - 0.5f) * q.x);
            // Not quite an oval: a little squared at the shoulders.
            let d = sqrt(dot(q, q) + 0.5f * q.x * q.x * q.y * q.y);
            let lies = 0.5f * fract(e * 11.7f + c);
            if (d < 1f) {
                let z = lies + size * sqrt(1f - d * d);
                if (z > top) {
                    top = z; base = lies; inside = d; id = fract(b * 7.31f + c * 3.77f);
                    tilt = (turn * q.x + vec2(-turn.y, turn.x) * q.y / broad) * d * d;
                }
            } else {
                let gap = (d - 1f) * size;
                if (gap < beside) { beside = gap; besideBase = lies; }
            }
        }
    }
    let on = step(0.0001f, top);
    let edge = max(pixel, 0.02f);
    let cover = on * (1f - smoothstep(1f - 2.5f * edge, 1f, inside));
    let near = pow(1f - smoothstep(0f, 0.2f, beside), 2f);
    // Under the shoulder of a neighbour that lies higher.
    let under = near * smoothstep(0f, 0.12f, besideBase - base);
    out.tilt = known * 0.85f * tilt;
    out.cover = mix(out.cover, cover, known);
    out.shape = mix(out.shape, (1f - 0.45f * inside * inside * inside * inside) * (1f - 0.5f * under), known);
    out.shade = mix(out.shade, 1f - 0.6f * max(near, on), known);
    out.id = id;
    return out;
}

// Worn basalt, grey when dry, a rusted or pale stone among many.
fn shingleTone(id: f32, known: f32) -> vec3<f32> {
    var tone = mix(vec3(0.030f, 0.032f, 0.036f), vec3(0.092f, 0.094f, 0.098f), fract(id * 5.3f) * fract(id * 5.3f));
    tone = tone * mix(vec3(1f), vec3(1.10f, 0.99f, 0.90f), fract(id * 13.7f));
    tone = mix(tone, vec3(0.088f, 0.060f, 0.047f), step(0.96f, id));
    tone = mix(tone, vec3(0.17f, 0.168f, 0.16f), step(0.985f, id));
    return mix(vec3(0.052f, 0.053f, 0.056f), tone, known);
}

@fragment
fn main(@location(3) vH: f32, @location(2) vLP: vec2<f32>, @location(0) vW: vec3<f32>, @location(1) vN: vec3<f32>, @builtin(position) leanPixel: vec4<f32>) -> @location(0) vec4<f32> {
    if richLand {
    } else {
        if leanDissolveCell(leanPixel.xy) >= unnamed.uLeanShare {
            discard;
        }
    }
    vH_1 = vH;
    vLP_1 = vLP;
    vW_1 = vW;
    vN_1 = vN;
    shadeLand();
    return o_1;

}
//!include lean-dissolve.wgsl

//!include hand-lamp.wgsl

//!include fire-shade.wgsl

//!include strand-bed.wgsl
//!include strand.wgsl
