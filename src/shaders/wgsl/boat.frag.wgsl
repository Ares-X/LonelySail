// Hand-maintained vessel materials, wet timber, canvas and fittings.
// Frozen GLSL: 5d56a38, boat.frag. Keep reflected names and layouts unchanged.
diagnostic(off, derivative_uniformity);
//!include pine-bark.wgsl
//!include board-scan.wgsl
//!include aged-timber.wgsl
//!include aged-canvas.wgsl
//!include torn-canvas.wgsl
//!include aged-masonry.wgsl

// Air caught in blown glass: one bubble to a cell a few centimetres across, bright on its upper lip.
fn seedsInGlass(p: vec3f) -> vec3f {
    let q = p * 41f;
    let cell = floor(q);
    let pick = agedHash(cell.xy + cell.z * vec2f(17.3f, 5.1f));
    let at = fract(q) - vec3f(.3f + .4f * pick, .3f + .4f * fract(pick * 7.1f), .3f + .4f * fract(pick * 13.7f));
    let size = .07f + .20f * fract(pick * 31.3f);
    let blur = max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z)));
    let ball = 1f - smoothstep(size - .04f, size + .02f + blur, length(at));
    return unnamed.uAmbTop * ball * step(.45f, pick) * (1f - smoothstep(.3f, .9f, blur)) * (.10f + .55f * smoothstep(0f, size, at.y));
}
struct gl_DefaultUniformBlock {
    uLightVP: mat4x4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uWorksReady: f32,
    uWorksTexel: f32,
    uWorksDepth: f32,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uSurfaceReady: u32,
    uBreakerReach: f32,
    uHorizonBias: vec3<f32>,
    uDiffuseTop: vec3<f32>,
    uReliefBlend: vec2<f32>,
    uReliefSurvey: vec4<f32>,
    uCamPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uFogCol: vec3<f32>,
    uLanternPos: vec3<f32>,
    uLanternCol: vec3<f32>,
    uSecondLamp: vec4<f32>,
    uShelterLight: vec4<f32>,
    uWaterCol: vec3<f32>,
    uMirrorPlane: vec4<f32>,
    uFogDen: f32,
    uLanternOn: f32,
    uWet: f32,
    uClothSeed: f32,
    uSailSpray: vec4<f32>,
    uRigKind: f32,
    uPineDawn: f32,
    uPineClose: f32,
    uWhaleGlow: f32,
    uCanvasColor: vec3<f32>,
    uCanvasMetres: vec2<f32>,
    uReef: vec2<f32>,
    uSailSize: vec2<f32>,
    uRent: vec2<f32>,
    uModel: mat4x4<f32>,
    uT: f32,
    uLeanShare: f32,
    uVeil: f32,
    uTideMark: f32,
}

@group(1) @binding(2) 
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(1) 
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(3) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6) 
var uCoastSurface_sampler: sampler;
@group(1) @binding(5) 
var uCoastSurface_image: texture_2d_array<f32>;
@group(1) @binding(8) 
var uIslandReliefMap_sampler: sampler;
@group(1) @binding(7) 
var uIslandReliefMap_image: texture_2d<f32>;
@group(1) @binding(10) 
var uLastReliefMap_sampler: sampler;
@group(1) @binding(9) 
var uLastReliefMap_image: texture_2d<f32>;
@group(1) @binding(12) 
var uWood_sampler: sampler;
@group(1) @binding(11) 
var uWood_image: texture_2d_array<f32>;
// False in the lean vessels and harbour works drawn while this one compiles without a program cache
// (src/render/startup.js, #611): plain timber and canvas, without material grain, wear, lamps or coastal foliage.
override richVessel: bool = true;
// Trees carry in vWash the share of their pixels that is drawn and their tone (woodland.vert, near-tree.vert).
override inWoods: bool = false;
var<private> vWash_1: vec2<f32>;
var<private> vW_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vM_1: f32;
var<private> vC_1: vec3<f32>;
var<private> vUV_1: vec2<f32>;
var<private> o: vec4<f32>;

fn lightningIrradiance(delta: ptr<function, vec3<f32>>) -> f32 {
    return (unnamed.uStrike.w/(1f+(dot((*delta), (*delta))*0.00000625f)));
}

fn lightningDelta(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    return (unnamed.uStrike.xyz-(*p));
}

fn strikeSurfaceLight(n: ptr<function, vec3<f32>>, point: ptr<function, vec3<f32>>) -> vec3<f32> {
    var delta_1: vec3<f32>;
    var lightningDeltaP: vec3<f32>;
    var strike: vec3<f32>;
    var lightningIrradianceDelta: vec3<f32>;
    lightningDeltaP = *point;
    let lightningDeltaSample = lightningDelta(&lightningDeltaP);
    delta_1 = lightningDeltaSample;
    strike = delta_1 / vec3(max(length(delta_1), 1f));
    lightningIrradianceDelta = delta_1;
    let lightningIrradianceSample = lightningIrradiance(&lightningIrradianceDelta);
    return ((vec3<f32>(0.54f, 0.66f, 0.86f)*(2.5f*lightningIrradianceSample))*((0.1f+(0.68f*max(dot((*n), strike),
        0f)))+(0.1f*max((*n).y, 0f))));
}

fn lampRadiance(delta_2: ptr<function, vec3<f32>>, power: ptr<function, f32>, N: ptr<function, vec3<f32>>, V: ptr<function, vec3<f32>>, alb: ptr<function, vec3<f32>>, gloss: ptr<function, f32>, specK: ptr<function, f32>) -> vec3<f32> {
    var d2_: f32;
    var incoming: vec3<f32>;
    var ndl: f32;
    var diffuse: f32;
    var grazing: f32;
    var specular: f32;
    d2_ = dot(*delta_2, *delta_2);
    incoming = *delta_2 * inverseSqrt(max(0.0001f, d2_));
    ndl = max(dot(*N, incoming), 0f);
    diffuse = 1.45f * ndl + 0.16f;
    grazing = pow(1f - clamp(dot(*N, *V), 0f, 1f), 3.4f);
    specular = (0.55f * *specK + 0.045f + 0.18f * grazing) * pow(max(dot(*N, normalize(*V + incoming)), 0f), max(*gloss, 14f)) * ndl;
    return ((unnamed.uLanternCol*((*power)/(0.48f+(0.84f*d2_))))*(((*alb)*diffuse)+vec3(specular)));
}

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
fn terrainHorizon(site: ptr<function, vec2<f32>>, height: ptr<function, f32>, ray: ptr<function, vec2<f32>>, reach: ptr<function, f32>) -> f32 {
    var elevation: f32;
    var islandReliefHeightLp: vec2<f32>;
    islandReliefHeightLp = *site + *ray * *reach;
    let islandReliefHeightSample = islandReliefHeight(&islandReliefHeightLp);
    elevation = islandReliefHeightSample;
    return ((elevation-(*height))/(*reach));
}

fn coastalVisibility(site_1: ptr<function, vec2<f32>>, height_1: ptr<function, f32>, light: ptr<function, vec3<f32>>) -> vec2<f32> {
    var cell: f32;
    var span: f32;
    var base: f32;
    var islandReliefHeightLp: vec2<f32>;
    var aperture: f32;
    var dir: vec2<f32>;
    var i: i32;
    var near: f32;
    var terrainHorizonSite: vec2<f32>;
    var terrainHorizonHeight: f32;
    var terrainHorizonRay: vec2<f32>;
    var terrainHorizonReach: f32;
    var far: f32;
    var terrainHorizonSite2: vec2<f32>;
    var terrainHorizonHeight2: f32;
    var terrainHorizonRay2: vec2<f32>;
    var terrainHorizonReach2: f32;
    var slope: f32;
    var sky: f32;
    var horizontal: f32;
    var sun: f32;
    var ray_1: vec2<f32>;
    var run: f32;
    var horizon: f32;
    var i_1: i32;
    var terrainHorizonSite3: vec2<f32>;
    var terrainHorizonHeight3: f32;
    var terrainHorizonRay3: vec2<f32>;
    var terrainHorizonReach3: f32;
    var clearance: f32;
    cell = unnamed.uReliefSurvey.y;
    span = 1f / unnamed.uReliefSurvey.x;
    let height1Value = *height_1;
    islandReliefHeightLp = *site_1;
    let islandReliefHeightSample = islandReliefHeight(&islandReliefHeightLp);
    base = max(height1Value, islandReliefHeightSample) + 0.16f * cell;
    aperture = 0f;
    dir = vec2<f32>(0.93f, 0.37f);
    for (i = 0i; i < 4i; i = i + 1i) {
        let cellValue = cell;
        let spanValue = span;
        terrainHorizonSite = *site_1;
        terrainHorizonHeight = base;
        terrainHorizonRay = dir;
        terrainHorizonReach = max(cellValue * 1.7f, spanValue * 0.013f);
        let terrainHorizonSample = terrainHorizon(&terrainHorizonSite, &terrainHorizonHeight, &terrainHorizonRay, &terrainHorizonReach);
        near = terrainHorizonSample;
        let cellValue2 = cell;
        let spanValue2 = span;
        terrainHorizonSite2 = *site_1;
        terrainHorizonHeight2 = base;
        terrainHorizonRay2 = dir;
        terrainHorizonReach2 = max(cellValue2 * 4f, spanValue2 * 0.073f);
        let terrainHorizonSample2 = terrainHorizon(&terrainHorizonSite2, &terrainHorizonHeight2, &terrainHorizonRay2,
            &terrainHorizonReach2);
        far = terrainHorizonSample2;
        slope = max(0f, max(near, far));
        aperture = aperture + slope * inverseSqrt(1f + slope * slope);
        dir = vec2<f32>(-dir.y, dir.x);
    }
    sky = clamp(1f - 0.31f * aperture, 0.37f, 1f);
    horizontal = length((*light).xz);
    sun = 1f;
    let lightValue = (*light).y;
    let horizontalValue = horizontal;
    if ((lightValue > -0.02f) && (horizontalValue > 0.02f)) {
        ray_1 = (*light).xz / vec2(horizontal);
        run = max(cell * 1.3f, span * 0.0055f);
        horizon = -1f;
        for (i_1 = 0i; i_1 < 7i; i_1 = i_1 + 1i) {
            let horizonValue = horizon;
            terrainHorizonSite3 = *site_1;
            terrainHorizonHeight3 = base;
            terrainHorizonRay3 = ray_1;
            terrainHorizonReach3 = run;
            let terrainHorizonSample3 = terrainHorizon(&terrainHorizonSite3, &terrainHorizonHeight3, &terrainHorizonRay3,
                &terrainHorizonReach3);
            horizon = max(horizonValue, terrainHorizonSample3);
            run = run * 2.08f;
        }
        clearance = (*light).y / horizontal - horizon;
        sun = smoothstep(-0.055f, 0.078f, clearance);
    }
    return vec2<f32>(sky, sun);
}

// Two layers of one depth array follow the higher light. Layer 0 is fitted to
// the vessel. Layer 1 holds the harbour works and lighthouses near the camera,
// so a pier, its cargo or a tower shade themselves, each other and the shore.
// At the horizon both lose their contrast before the map changes direction,
// and each shadow thins out toward the edge of its fitted volume.
fn shadowLayer(position: ptr<function, vec3<f32>>, layer: ptr<function, i32>,
               radius: ptr<function, f32>, slopeBias: ptr<function, f32>) -> f32 {
    let p = *position;
    if (any(p <= vec3(0f)) || any(p >= vec3(1f))) { return 1f; }
    let texel = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uBoatShadow_image, 0i)));
    var visibility = 0f;
    // Four taps, X outermost: accumulate in the original order even at a shadow edge.
    for (var x = -1i; x <= 1i; x += 2i) {
        for (var y = -1i; y <= 1i; y += 2i) {
            let uv = p.xy + vec2<f32>(f32(x), f32(y)) * texel * (*radius);
            visibility += textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler,
                uv, i32(f32(*layer)), p.z - 0.00035f - (*slopeBias));
        }
    }
    let edge = min(min(p.x, 1f - p.x), min(p.y, 1f - p.y));
    return mix(1f, visibility * 0.25f, smoothstep(0f, 0.07f, edge));
}

// The works layer is coarser than the vessel's and lights walls, posts and the
// round tower almost edge-on. A receiver steps one texel along its normal and
// takes a depth bias that grows with the slope, so a lit flank never shades itself.
fn worksLightAt(world: ptr<function, vec3<f32>>, normal: ptr<function, vec3<f32>>, sun_1: ptr<function, vec3<f32>>, moon: ptr<function, vec3<f32>>) -> vec2<f32> {
    var contrast: f32;
    var ndl_1: f32;
    var slope_2: f32;
    var p_2: vec3<f32>;
    var beam: f32;
    var shadowLayerP: vec3<f32>;
    var shadowLayerLayer: i32;
    var shadowLayerRadius: f32;
    var shadowLayerSlope: f32;
    var local: vec2<f32>;
    var conditionValue: bool;
    contrast = smoothstep(0f, 0.046f, max((*sun_1).y, (*moon).y));
    let contrastValue = (contrast == 0f);
    conditionValue = contrastValue;
    if !(contrastValue) {
        conditionValue = (unnamed.uWorksReady <= 0f);
    }
    if conditionValue {
        return vec2<f32>(1f, 1f);
    }
    ndl_1 = max(dot(*normal, select(*moon, *sun_1, vec3(( (*sun_1).y >= (*moon).y)))), 0f);
    slope_2 = unnamed.uWorksTexel * unnamed.uWorksDepth * min(3f, sqrt(max(0f, 1f - ndl_1 * ndl_1)) / max(0.25f, ndl_1));
    let uWorksLightVPValue = unnamed.uWorksLightVP;
    let worldValue = *world + *normal * unnamed.uWorksTexel;
    p_2 = (uWorksLightVPValue * vec4<f32>(worldValue.x, worldValue.y, worldValue.z, 1f)).xyz * 0.5f + vec3(0.5f);
    shadowLayerP = p_2;
    shadowLayerLayer = 1i;
    shadowLayerRadius = 0.9f;
    shadowLayerSlope = slope_2;
    let shadowLayerSample = shadowLayer(&shadowLayerP, &shadowLayerLayer, &shadowLayerRadius, &shadowLayerSlope);
    beam = mix(1f, shadowLayerSample, contrast * unnamed.uWorksReady);
    if ((*sun_1).y >= (*moon).y) {
        local = vec2<f32>(beam, 1f);
    } else {
        local = vec2<f32>(1f, beam);
    }
    return local;
}

fn vesselLightAt(world_1: ptr<function, vec3<f32>>, sun_2: ptr<function, vec3<f32>>, moon_1: ptr<function, vec3<f32>>, radius_1: ptr<function, f32>) -> vec2<f32> {
    var contrast_1: f32;
    var beam_1: f32;
    var shadowLayerP: vec3<f32>;
    var shadowLayerLayer: i32;
    var shadowLayerRadius: f32;
    var shadowLayerSlope: f32;
    var local_1: vec2<f32>;
    contrast_1 = smoothstep(0f, 0.046f, max((*sun_2).y, (*moon_1).y));
    if (contrast_1 == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let uLightVPValue = unnamed.uLightVP;
    let world1Value = *world_1;
    shadowLayerP = (uLightVPValue * vec4<f32>(world1Value.x, world1Value.y, world1Value.z, 1f)).xyz * 0.5f + vec3(0.5f);
    shadowLayerLayer = 0i;
    shadowLayerRadius = *radius_1;
    shadowLayerSlope = 0f;
    let shadowLayerSample = shadowLayer(&shadowLayerP, &shadowLayerLayer, &shadowLayerRadius, &shadowLayerSlope);
    beam_1 = mix(1f, shadowLayerSample, contrast_1);
    if ((*sun_2).y >= (*moon_1).y) {
        local_1 = vec2<f32>(beam_1, 1f);
    } else {
        local_1 = vec2<f32>(1f, beam_1);
    }
    return local_1;
}

// Light that reaches a solid surface past the vessel and the works beside it.
fn solidLightAt(world_2: ptr<function, vec3<f32>>, normal_1: ptr<function, vec3<f32>>, sun_3: ptr<function, vec3<f32>>, moon_2: ptr<function, vec3<f32>>) -> vec2<f32> {
    var vesselLightAtWorld: vec3<f32>;
    var vesselLightAtSun: vec3<f32>;
    var vesselLightAtMoon: vec3<f32>;
    var vesselLightAtRadius: f32;
    var worksLightAtWorld: vec3<f32>;
    var worksLightAtNormal: vec3<f32>;
    var worksLightAtSun: vec3<f32>;
    var worksLightAtMoon: vec3<f32>;
    vesselLightAtWorld = *world_2;
    vesselLightAtSun = *sun_3;
    vesselLightAtMoon = *moon_2;
    vesselLightAtRadius = 0.73f;
    let vesselLightAtSample = vesselLightAt(&vesselLightAtWorld, &vesselLightAtSun, &vesselLightAtMoon, &vesselLightAtRadius);
    worksLightAtWorld = *world_2;
    worksLightAtNormal = *normal_1;
    worksLightAtSun = *sun_3;
    worksLightAtMoon = *moon_2;
    let worksLightAtSample = worksLightAt(&worksLightAtWorld, &worksLightAtNormal, &worksLightAtSun, &worksLightAtMoon);
    return (vesselLightAtSample*worksLightAtSample);
}

fn skyProbeUV(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var local_2: f32;
    if (dot((*d).xz, (*d).xz) > 0.00000001f) {
        local_2 = atan2((*d).x, (*d).z);
    } else {
        local_2 = 0f;
    }
    az = local_2;
    return vec2<f32>(az / 6.2831855f + 0.5f, asin(clamp((*d).y, 0f, 1f)) / 1.5707963f);
}

// Angular transmittance is stored alongside sky radiance. Intersect the
// illumination ray from this point with the deck before looking up its gap.
fn deckTransmission(rel: ptr<function, vec3<f32>>, key: ptr<function, vec3<f32>>, lod: ptr<function, f32>) -> f32 {
    var reach_1: f32;
    var hit: vec3<f32>;
    var skyProbeUVD: vec3<f32>;
    reach_1 = max(0f, unnamed.uCloudBase - (*rel).y) / max((*key).y, 0.032f);
    hit = *rel + *key * reach_1;
    skyProbeUVD = normalize(hit);
    let skyProbeUVSample = skyProbeUV(&skyProbeUVD);
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUVSample, *lod).w;
}

fn cloudLightAt(rel_1: ptr<function, vec3<f32>>, sun_4: ptr<function, vec3<f32>>, moon_3: ptr<function, vec3<f32>>, radiance: ptr<function, vec2<f32>>) -> vec2<f32> {
    var vis_1: vec2<f32>;
    var deckTransmissionRel: vec3<f32>;
    var deckTransmissionKey: vec3<f32>;
    var deckTransmissionLod: f32;
    var deckTransmissionRel2: vec3<f32>;
    var deckTransmissionKey2: vec3<f32>;
    var deckTransmissionLod2: f32;
    vis_1 = vec2<f32>(1f, 1f);
    if ((*radiance).x > 0f) {
        deckTransmissionRel = *rel_1;
        deckTransmissionKey = *sun_4;
        deckTransmissionLod = 1.6f;
        let deckTransmissionSample = deckTransmission(&deckTransmissionRel, &deckTransmissionKey, &deckTransmissionLod);
        vis_1.x = mix(0.14f, 1f, deckTransmissionSample);
    }
    if ((*radiance).y > 0f) {
        deckTransmissionRel2 = *rel_1;
        deckTransmissionKey2 = *moon_3;
        deckTransmissionLod2 = 1.6f;
        let deckTransmissionSample2 = deckTransmission(&deckTransmissionRel2, &deckTransmissionKey2, &deckTransmissionLod2);
        vis_1.y = mix(0.14f, 1f, deckTransmissionSample2);
    }
    return vis_1;
}

//!include diffuse-sky.wgsl

// Even rough wood reflects most of a beam that skims it toward the eye. A high
// sun never meets the eye at that angle, so this appears only morning and evening.
fn grazingSheen(normal: vec3<f32>, view: vec3<f32>, sun: vec3<f32>, gloss: f32) -> f32 {
    let ndl = max(dot(normal, sun), 0f);
    let ndv = max(dot(normal, view), 0.02f);
    let bisector = normalize(sun + view);
    let ndh = max(dot(normal, bisector), 0f);
    let a2 = 2f / (gloss + 2f);
    let spread = ndh * ndh * (a2 - 1f) + 1f;
    let masking = 0.5f / mix(2f * ndl * ndv, ndl + ndv, sqrt(a2));
    return pow(1f - max(dot(view, bisector), 0f), 5f) * a2 / (3.1416f * spread * spread) * masking * ndl;
}

fn skyRadianceAt(uv: ptr<function, vec2<f32>>, lod_1: ptr<function, f32>) -> vec3<f32> {
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, *uv, *lod_1).xyz;
}

// The reflection field is rendered by the game's sky. Below the horizon a
// glossy board faces water, so a downward ray should not return bright sky.
fn wetTimberLight(N_1: ptr<function, vec3<f32>>, V_1: ptr<function, vec3<f32>>, film: ptr<function, f32>, hull: ptr<function, bool>) -> vec3<f32> {
    var ray_2: vec3<f32>;
    var sky_1: vec3<f32>;
    var skyProbeUVD: vec3<f32>;
    var skyRadianceAtUv: vec2<f32>;
    var skyRadianceAtLod: f32;
    var horizon_1: f32;
    var water: vec3<f32>;
    var reflected: vec3<f32>;
    var fresnel: f32;
    var env: vec3<f32>;
    var fresnel_1: f32;
    ray_2 = reflect(-(*V_1), *N_1);
    skyProbeUVD = ray_2;
    let skyProbeUVSample = skyProbeUV(&skyProbeUVD);
    let filmValue = *film;
    skyRadianceAtUv = skyProbeUVSample;
    skyRadianceAtLod = mix(3.2f, 1.15f, filmValue);
    let skyRadianceAtSample = skyRadianceAt(&skyRadianceAtUv, &skyRadianceAtLod);
    sky_1 = skyRadianceAtSample;
    if *hull {
        horizon_1 = smoothstep(-0.86f, -0.06f, ray_2.y);
        water = mix(unnamed.uWaterCol * (unnamed.uAmbTop + unnamed.uSunCol * 0.28f * max(0f, unnamed.uSunDir.y)), sky_1, vec3(0.09f
            + 0.32f * horizon_1));
        reflected = mix(water, sky_1, vec3(smoothstep(-0.38f, 0.22f, ray_2.y)));
        fresnel = 0.058f + 0.64f * pow(clamp(1f - dot(*V_1, *N_1), 0f, 1f), 2.7f);
        return ((reflected*fresnel)*(*film));
    }
    env = mix(unnamed.uAmbBot * 0.35f, sky_1, vec3(smoothstep(-0.25f, 0.12f, ray_2.y)));
    fresnel_1 = 0.028f + 0.46f * pow(1f - clamp(dot(*V_1, *N_1), 0f, 1f), 3.8f);
    return ((env*fresnel_1)*(*film));
}

fn stoneHash(p_3: ptr<function, vec2<f32>>) -> f32 {
    var q: vec3<f32>;
    q = fract((*p_3).xyx * 0.1031f);
    q = q + vec3(dot(q, q.yzx + vec3(33.33f)));
    return fract((q.x + q.y) * q.z);
}

fn stoneNoise(p_4: ptr<function, vec2<f32>>) -> f32 {
    let i = floor(*p_4);
    let f = fract(*p_4);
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

// Beds cross the crown, vault and low shelves at the same elevation.
// The lip thins out on exposed faces, leaving pale carbonate between beds.
fn limestoneBeds(local_3: ptr<function, vec2<f32>>, height_2: ptr<function, f32>, normal_2: ptr<function, vec3<f32>>, albedo: ptr<function, vec3<f32>>) -> f32 {
    var strike_1: f32;
    var face: vec2<f32>;
    var warp: f32;
    var stoneNoiseP: vec2<f32>;
    var grain: f32;
    var stoneNoiseP2: vec2<f32>;
    var course: f32;
    var layer_1: f32;
    var edge: f32;
    var span_1: f32;
    var resolve: f32;
    var split: f32;
    var stoneNoiseP3: vec2<f32>;
    var lip: f32;
    var seam: f32;
    var stoneHashP: vec2<f32>;
    var fault: f32;
    var tone: f32;
    var stoneHashP2: vec2<f32>;
    var gravel: f32;
    var rub: f32;
    var stoneNoiseP4: vec2<f32>;
    var slip: f32;
    var chips: f32;
    var w: vec3<f32>;
    var dip: vec2<f32>;
    var capUV: vec2<f32>;
    var xUV: vec2<f32>;
    var zUV: vec2<f32>;
    var cap: vec3<f32>;
    var faceX: vec3<f32>;
    var faceZ: vec3<f32>;
    var scan: vec3<f32>;
    var patina: f32;
    var marl: vec3<f32>;
    strike_1 = dot(*local_3, vec2<f32>(0.91f, 0.413f));
    face = vec2<f32>(strike_1, *height_2 + 0.24f * dot(*local_3, vec2<f32>(-0.413f, 0.91f)));
    stoneNoiseP = face * 0.23f;
    let stoneNoiseSample = stoneNoise(&stoneNoiseP);
    warp = stoneNoiseSample;
    stoneNoiseP2 = face * vec2<f32>(1.1f, 1.8f) + vec2(0.73f * warp);
    let stoneNoiseSample2 = stoneNoise(&stoneNoiseP2);
    grain = stoneNoiseSample2;
    course = 0.68f * *height_2 + 0.08f * strike_1 + 0.72f * warp + 0.17f * grain;
    layer_1 = floor(course);
    edge = abs(fract(course) - 0.46f);
    span_1 = fwidth(course);
    resolve = 1f - smoothstep(0.24f, 0.66f, span_1);
    stoneNoiseP3 = vec2<f32>(strike_1 * 0.49f, layer_1 * 1.43f) + vec2(warp * 0.41f);
    let stoneNoiseSample3 = stoneNoise(&stoneNoiseP3);
    split = stoneNoiseSample3;
    lip = (1f - smoothstep(0.022f, 0.11f + min(span_1, 0.15f), edge)) * resolve * smoothstep(0.29f, 0.65f, split);
    let strike1Value = strike_1;
    let face1uValue = face.y;
    stoneHashP = vec2<f32>(layer_1, 6.2f);
    let stoneHashSample = stoneHash(&stoneHashP);
    seam = abs(fract(strike1Value * 0.29f + 0.12f * face1uValue + 0.82f * stoneHashSample + 0.24f * grain) - 0.48f);
    fault = (1f - smoothstep(0.024f, 0.12f + min(fwidth(seam), 0.16f), seam)) * resolve * smoothstep(0.46f, 0.77f, warp + 0.23f * grain);
    stoneHashP2 = vec2<f32>(layer_1, 3.7f);
    let stoneHashSample2 = stoneHash(&stoneHashP2);
    tone = (0.5f - stoneHashSample2) * resolve * smoothstep(0.02f, 0.19f, min(fract(course), 1f - fract(course)));
    gravel = (grain - 0.5f) * (1f - smoothstep(0.4f, 1.4f, fwidth(face.x) + fwidth(face.y)));
    stoneNoiseP4 = face * vec2<f32>(0.59f, 0.72f) + vec2<f32>(0.84f, 0.54f) * warp;
    let stoneNoiseSample4 = stoneNoise(&stoneNoiseP4);
    rub = stoneNoiseSample4;
    slip = smoothstep(0.5f, 0.72f, rub + 0.19f * (grain - 0.5f));
    (*albedo) = *albedo * (mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.87f, 0.77f, 0.68f), vec3(0.48f * smoothstep(0.43f, 0.76f, split
        + 0.26f * tone))) * (0.89f + 0.28f * tone + 0.44f * gravel + 0.21f * slip - 0.36f * lip - 0.39f * fault));
    // Fractured limestone exposes bedding on the walls and a weathered scan on
    // the roof. Each uses metres in its own plane, including inside the tunnel.
    chips = 0.46f;
    if (unnamed.uSurfaceReady != 0u) {
        w = *normal_2 * *normal_2;
        w = w * w;
        w = w / vec3(max(0.0001f, dot(w, vec3<f32>(1f, 1f, 1f))));
        dip = vec2<f32>(0.12f * *height_2 + 0.53f * warp, -0.07f * *height_2 + 0.81f * warp);
        capUV = mat2x2<f32>(vec2<f32>(0.91f, -0.415f), vec2<f32>(0.415f, 0.91f)) * *local_3 / vec2(17.5f) + dip * 0.066f;
        xUV = vec2<f32>((*local_3).y + 0.55f * warp, *height_2 - 0.085f * (*local_3).y) / vec2(6.7f);
        zUV = vec2<f32>((*local_3).x + 0.81f * warp, *height_2 + 0.13f * (*local_3).x) / vec2(6.7f);
        let capUVValue = capUV;
        let sampleValue = vec3<f32>(capUVValue.x, capUVValue.y, 0f);
        cap = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleValue.x, sampleValue.y), i32(sampleValue.z)).xyz;
        let xUVValue = xUV;
        let sampleValue2 = vec3<f32>(xUVValue.x, xUVValue.y, 1f);
        faceX = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleValue2.x, sampleValue2.y),
            i32(sampleValue2.z)).xyz;
        let zUVValue = zUV;
        let sampleValue3 = vec3<f32>(zUVValue.x, zUVValue.y, 1f);
        faceZ = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(sampleValue3.x, sampleValue3.y),
            i32(sampleValue3.z)).xyz;
        scan = cap * w.y + faceX * w.x + faceZ * w.z;
        chips = dot(scan, vec3<f32>(0.21f, 0.72f, 0.07f));
        patina = smoothstep(0.36f, 0.71f, 0.51f * warp + 0.24f * split + 0.25f * chips);
        marl = mix(vec3<f32>(0.69f, 0.7f, 0.67f), vec3<f32>(1.03f, 0.93f, 0.76f), vec3(patina));
        (*albedo) = *albedo * (marl * (0.49f + 0.86f * chips + 0.23f * grain));
    }
    return (((((0.12f*warp)+(0.11f*slip))+(0.037f*(grain-0.5f)))+(0.22f*chips))-(0.028f*fault));
}

fn ledgeSky(normal_3: ptr<function, vec3<f32>>, view: ptr<function, vec3<f32>>, wet: ptr<function, f32>) -> vec3<f32> {
    var r: vec3<f32>;
    var uv_1: vec2<f32>;
    var rim: f32;
    var skyRadianceAtUv: vec2<f32>;
    var skyRadianceAtLod: f32;
    r = reflect(-(*view), *normal_3);
    uv_1 = vec2<f32>(atan2(r.x, r.z) / 6.2831855f + 0.5f, asin(clamp(r.y, 0f, 1f)) / 1.5707963f);
    rim = pow(1f - max(dot(*normal_3, *view), 0f), 3f);
    skyRadianceAtUv = uv_1;
    skyRadianceAtLod = 3.6f;
    let skyRadianceAtSample = skyRadianceAt(&skyRadianceAtUv, &skyRadianceAtLod);
    return (((skyRadianceAtSample*(*wet))*(0.025f+(0.21f*rim)))*smoothstep(-0.2f, 0.32f, r.y));
}

fn wetLedge(local_4: ptr<function, vec2<f32>>, height_3: ptr<function, f32>, up: ptr<function, f32>, grain_1: ptr<function, f32>) -> f32 {
    var pools: f32;
    var stoneNoiseP: vec2<f32>;
    var drain: f32;
    if ((*height_3) > (1.6f + unnamed.uBreakerReach)) {
        return 0f;
    }
    stoneNoiseP = *local_4 * 0.32f + vec2<f32>(0.43f, -0.56f) * *grain_1;
    let stoneNoiseSample = stoneNoise(&stoneNoiseP);
    pools = stoneNoiseSample;
    drain = *height_3 + 0.35f * *grain_1 - 0.5f * pools - 0.27f * max(0f, *up);
    return (1f-smoothstep(0.08f, (0.69f+unnamed.uBreakerReach), drain));
}

// Soft occlusion at the feet of the fittings, in tabletop metres.
fn tableContact(p_5: ptr<function, vec2<f32>>, centre: ptr<function, vec2<f32>>, size: ptr<function, vec2<f32>>) -> f32 {
    var delta_3: vec2<f32>;
    delta_3 = (*p_5 - *centre) / (*size);
    return exp(-2.25f * dot(delta_3, delta_3));
}

// Water sheets break into vertical rivulets as they drain; the wood beneath
// stays saturated. Distances are in hull metres, stable under world rebasing.
fn hullMoisture(uv_2: ptr<function, vec2<f32>>, grain_2: ptr<function, f32>) -> vec3<f32> {
    var path: f32;
    var stoneNoiseP: vec2<f32>;
    var drain_1: vec2<f32>;
    var aa: f32;
    var thread: f32;
    var stoneNoiseP2: vec2<f32>;
    var reach_2: f32;
    var damp: f32;
    var film_1: f32;
    var trails: f32;
    stoneNoiseP = *uv_2 * vec2<f32>(5.6f, 0.83f);
    let stoneNoiseSample = stoneNoise(&stoneNoiseP);
    path = stoneNoiseSample;
    drain_1 = *uv_2 * vec2<f32>(20f, 3.4f) + vec2<f32>(1.8f * path + 0.74f * *grain_2, 0.49f * *grain_2);
    aa = max(fwidth(drain_1.x), fwidth(drain_1.y));
    stoneNoiseP2 = drain_1;
    let stoneNoiseSample2 = stoneNoise(&stoneNoiseP2);
    thread = smoothstep(0.45f, 0.72f, stoneNoiseSample2) * (1f - smoothstep(0.27f, 0.78f, aa));
    reach_2 = 0.12f * (path - 0.5f) + 0.065f * (*grain_2 - 0.5f);
    damp = smoothstep(-0.13f, 0.095f, vWash_1.x + reach_2);
    film_1 = smoothstep(-0.105f, 0.155f, vWash_1.y + 0.56f * reach_2 - 0.034f + 0.071f * thread);
    trails = smoothstep(-0.07f, 0.22f, vWash_1.y + reach_2 + 0.095f) * thread;
    film_1 = max(film_1 * (0.82f + 0.14f * path), 0.39f * trails) * damp;
    // The free film edge falls about 7 cm/s, so a board's height above it
    // tells how long ago the sheet left. For a few seconds after, beads run
    // down separate threads; their trails stay glossy behind them.
    let since = max(0f, -(vWash_1.y + reach_2)) / 0.07f;
    let column = (*uv_2).x * 13f + 0.6f * path;
    var columnSeed = vec2<f32>(floor(column), 5.3f);
    let r = stoneHash(&columnSeed);
    columnSeed.y = 8.9f;
    let carries = step(0.6f, stoneHash(&columnSeed));
    var wanderP = vec2<f32>(floor(column) * 1.7f, (*uv_2).y * 4.2f);
    let wander = stoneNoise(&wanderP);
    let across = (fract(column) - 0.5f - 0.3f * (r - 0.5f)) / 13f + 0.022f * (wander - 0.5f);
    let spacing = 0.45f + 0.6f * r;
    // uT wraps every 100 turns (vesselAnimationTime); each bead makes whole
    // trips in that span, so the wrap does not show.
    let trips = round((0.18f + 0.3f * r) * 628.3185f / spacing);
    let behind = fract((*uv_2).y / spacing + trips * unnamed.uT / 628.3185f + 7.3f * r) * spacing;
    let width = 0.004f + 0.004f * r;
    let blur = max(fwidth((*uv_2).x), fwidth((*uv_2).y));
    let thin = 1f - smoothstep(0.3f * width, width + blur, abs(across));
    let bead = 1f - smoothstep(0.8f * width, 1.5f * width + blur, length(vec2<f32>(across, 0.7f * (behind - 1.2f * width))));
    let running = carries * damp * smoothstep(0.08f, 0.3f, vWash_1.x - vWash_1.y) * smoothstep(0.03f, 0.4f, since) * exp(-since / 5f) * (1f - smoothstep(0.004f, 0.016f, blur));
    let track = running * thin * exp(-behind / (0.12f + 0.3f * r));
    let rivulet = max(running * bead, 0.55f * track);
    // While the sheet drains it carries low roll waves down the boards, about
    // 11 cm apart at 0.6 m/s (3393 waves per wrap of uT).
    var sheetP = (*uv_2) * vec2<f32>(2.6f, 1.4f);
    let crests = sin(6.2832f * ((*uv_2).y * 9f + 3393f * unnamed.uT / 628.3185f) + 5f * stoneNoise(&sheetP));
    let sheet = smoothstep(0.03f, 0.2f, vWash_1.x - vWash_1.y) * (0.5f + 0.5f * crests);
    film_1 = max(film_1, 0.9f * rivulet);
    damp = max(damp, unnamed.uWet * (0.77f + 0.23f * path));
    film_1 = max(film_1, unnamed.uWet * (0.35f + 0.36f * unnamed.uWet + 0.2f * thread + 0.09f * path));
    return vec3<f32>(damp, film_1, 0.00055f * thread * film_1 + 0.0016f * running * bead
        + 0.0011f * film_1 * sheet);
}

// Signed distance in cloth coordinates to an off-square piece of sailcloth.
fn patchEdge(uv_3: ptr<function, vec2<f32>>, centre_1: ptr<function, vec2<f32>>, halfSize: ptr<function, vec2<f32>>, skew: ptr<function, f32>) -> f32 {
    var p_6: vec2<f32>;
    var q_1: vec2<f32>;
    p_6 = *uv_3 - *centre_1;
    p_6 = p_6 + vec2<f32>(*skew * p_6.y, -0.35f * *skew * p_6.x);
    q_1 = abs(p_6) - *halfSize;
    return max(q_1.x, q_1.y);
}

// A sprig of leathery leaves. Each springs from the stem at its own angle and length, the last one from its end.
// Farther off, where a leaf is under a few pixels, the sprig closes to a ragged tuft of the same cover.
// `depth` runs from the heart of the crown to its surface.
fn leafSprig(uv: vec2<f32>, seed: f32, depth: f32, sort: f32, view: vec3<f32>, albedo: ptr<function, vec3<f32>>, normal: ptr<function, vec3<f32>>, through: ptr<function, f32>) {
    // Two is added to a mangrove's tone: its twigs end in small rosettes of broad glossy leaves, six to a sprig.
    let grove = step(1.5f, sort);
    let tone = sort - 2f * grove;
    let q = vec2<f32>(2f * uv.x - 1f, uv.y);
    let footprint = max(fwidth(q.x), fwidth(q.y));
    let far = smoothstep(0.030f, 0.085f, footprint * (1f + 0.9f * grove));
    let edge = abs(dot(normalize(cross(dpdx(vW_1), dpdy(vW_1))), view));
    var at = vec2<f32>(0.44f * q.x, q.y);
    var twig = seed;
    if (grove > 0f) {
        let cell = vec2<f32>(floor(q.x + 1f), floor(q.y * 3f));
        twig = fract(sin(dot(cell, vec2<f32>(12.99f, 78.23f)) + 61.7f * seed) * 4375.85f);
        // Its own square, larger than the rosette by the room it has to stand off the middle.
        at = (at - vec2<f32>(0.44f * (cell.x - 0.5f), (cell.y + 0.5f) / 3f) - 0.05f * vec2<f32>(sin(40f * twig), cos(40f * twig))) * 3.1f;
    }
    var cover = -1f;
    var chance = vec2(0.5f);
    var across = 0f;
    var along = 0.5f;
    if (far < 1f) {
        cover = mix(0.007f * (1f - at.y) - abs(at.x) - 9f * step(0.74f, at.y), -1f, grove);
        for (var i = 0f; i < 9f; i += 1f) {
            let h = fract(sin(vec3<f32>(12.99f, 78.23f, 39.35f) * (i + 1f) + twig * vec3<f32>(61.7f, 43.3f, 91.7f)) * 4375.85f);
            let t = i / 8f;
            let hand = select(-1f, 1f, fract(i * 0.5f) > 0.2f);
            let turn = hand * mix(1.32f, 0.42f, t) * step(i, 7.5f) + 0.75f * (h.x - 0.5f) + grove * (2.4f * i + 6.3f * twig);
            let axis = vec2<f32>(sin(turn), cos(turn));
            let from = at - vec2<f32>(0f, (0.05f + 0.62f * t) * (1f - grove));
            let size = mix(mix(0.34f, 0.27f, t), 0.46f, grove) * (0.72f + 0.5f * h.y);
            let run = dot(from, axis) / size;
            let off = dot(from, vec2<f32>(axis.y, -axis.x)) / size + 0.10f * (h.z - 0.5f) * run * run;
            let blade = (0.17f + 0.06f * h.z + 0.05f * grove) * sin(3.14159f * pow(clamp(run, 0f, 1f), 0.82f)) - abs(off);
            if (blade > 0f && run < 1f) {
                cover = blade;
                chance = h.xy;
                across = off;
                along = run;
            }
        }
    }
    var ragged = vec2<f32>(q.x + 7f * seed, q.y * 1.6f + 11f * seed) * 3.3f;
    let clump = stoneNoise(&ragged);
    var finer = ragged * 3.1f;
    var tuft = 0.66f - length(vec2<f32>(0.80f * q.x, 1.72f * (q.y - 0.48f))) + 0.62f * (clump - 0.5f) + 0.52f * (stoneNoise(&finer) - 0.5f);
    // The rosettes still show as light heads and dark gaps long after their leaves have run together.
    var heads = 0.5f;
    if (grove > 0f) {
        var close = vec2<f32>(q.x, 1.25f * q.y) * 6.5f + vec2(31f * seed);
        var leaves = close * 2.3f;
        heads = mix(0.62f * stoneNoise(&close) + 0.38f * stoneNoise(&leaves), 0.5f, smoothstep(0.10f, 0.30f, footprint));
        tuft += 1.9f * (heads - 0.47f);
    }
    // A card seen along its own plane would show as a bar.
    if (mix(4f * cover, tuft, far) < 0.55f * far * (1f - smoothstep(0.08f, 0.34f, edge)) || edge < 0.05f) {
        discard;
    }
    let near = 1f - far;
    let vein = (1f - smoothstep(0.008f, 0.03f, abs(across))) * near;
    let old = smoothstep(0.93f, 0.99f, chance.x) * near;
    var dark = mix(vec3<f32>(0.009f, 0.021f, 0.011f), vec3<f32>(0.017f, 0.024f, 0.011f), vec3(tone));
    var light = mix(vec3<f32>(0.052f, 0.092f, 0.036f), vec3<f32>(0.108f, 0.118f, 0.046f), vec3(tone));
    dark = mix(dark, mix(vec3<f32>(0.011f, 0.027f, 0.016f), vec3<f32>(0.022f, 0.036f, 0.014f), vec3(tone)), vec3(grove));
    light = mix(light, mix(vec3<f32>(0.066f, 0.122f, 0.046f), vec3<f32>(0.142f, 0.164f, 0.052f), vec3(tone)), vec3(grove));
    var colour = mix(dark, light, vec3(clamp(depth * depth * (0.55f + 0.45f * mix(chance.y, clump, far) + 0.12f * along), 0f, 1f)));
    colour *= mix(1f, mix(0.46f, 1.86f, smoothstep(0.36f, 0.68f, heads)), far * grove);
    colour = mix(colour, mix(vec3<f32>(0.115f, 0.078f, 0.032f), vec3<f32>(0.290f, 0.215f, 0.040f), vec3(grove)) * depth, vec3(0.7f * old));
    *albedo = colour * (1f + 0.35f * vein);
    // Each leaf is cupped, and hangs a little differently from the next.
    let tilt = (1.5f * across + 0.42f * (chance.x - 0.5f)) * near;
    *normal = normalize(*normal + vec3<f32>(tilt, 0.12f + 0.3f * (chance.y - 0.5f) * near, -tilt));
    *through = mix(0.34f, 0.55f, grove) * depth;
}

// The bark of an old tree in salt wind: long fissures that run with the limb, grey plates between them and pale lichen.
// uv is metres round the limb and along it.
fn weatheredBark(uv: vec2<f32>, pale: f32, tone: f32, foot: f32, albedo: ptr<function, vec3<f32>>, relief: ptr<function, f32>) {
    let blur = max(fwidth(uv.x), fwidth(uv.y));
    var slow = uv * vec2<f32>(9f, 2.6f) + vec2(5f * tone);
    let drift = stoneNoise(&slow);
    var strands = vec2<f32>(uv.x * 58f + 3.4f * drift, uv.y * 8.5f);
    let ridge = abs(stoneNoise(&strands) - 0.5f) * 2f;
    var chips = vec2<f32>(uv.x * 120f, uv.y * 43f + 2f * drift);
    let grit = mix(stoneNoise(&chips), 0.5f, smoothstep(0.003f, 0.012f, blur));
    let plate = mix(smoothstep(0.05f, 0.46f, ridge), 0.7f, smoothstep(0.006f, 0.03f, blur));
    let lichen = smoothstep(0.60f, 0.74f, drift) * (0.4f + 0.6f * grit);
    var colour = mix(vec3<f32>(0.026f, 0.021f, 0.016f), vec3<f32>(0.128f, 0.112f, 0.090f), vec3(plate * (0.62f + 0.55f * grit)));
    colour = mix(colour, vec3<f32>(0.150f, 0.160f, 0.122f), vec3(0.55f * lichen));
    // Moss and damp stay about the foot.
    colour = mix(colour, vec3<f32>(0.036f, 0.046f, 0.022f), vec3(0.62f * (1f - smoothstep(0.1f, 0.9f, foot + 0.5f * drift))));
    *albedo = colour * pale;
    // A twig is thinner than its own fissures, and in the distance so is a bough.
    *relief = (0.007f * plate + 0.0025f * grit) * (1f - smoothstep(0.0015f, 0.006f, blur));
}

// The stilt of a mangrove and what the tide does to it: silt dried on to just above the highest water, a brown film of
// weed below, a belt of barnacles, and wood still wet up to the last water's mark. Returns how wet it is.
fn stiltRoot(uv: vec2<f32>, pale: f32, at: vec3<f32>, albedo: ptr<function, vec3<f32>>, relief: ptr<function, f32>) -> f32 {
    weatheredBark(uv, pale, 0.37f, 9f, albedo, relief);
    *albedo *= vec3<f32>(1.75f, 1.38f, 1.06f);
    let blur = max(max(fwidth(uv.x), fwidth(uv.y)), 0.0002f);
    var broad = at.xz * 1.7f + vec2(0.9f * at.y);
    let ragged = stoneNoise(&broad) - 0.5f;
    let level = at.y + 0.26f * ragged;
    let silt = smoothstep(1.05f, 0.80f, level) * smoothstep(0.42f, 0.72f, level);
    *albedo = mix(*albedo, vec3<f32>(0.205f, 0.188f, 0.150f), vec3(0.55f * silt));
    let film = smoothstep(0.60f, 0.12f, level);
    *albedo = mix(*albedo, mix(vec3<f32>(0.040f, 0.041f, 0.020f), vec3<f32>(0.061f, 0.052f, 0.031f), vec3(ragged + 0.5f)), vec3(0.82f * film));
    // Shells crowd in patches, each a pale ring about a dark mouth. They sit in cells of the space the root runs through.
    let grid = at * 27f;
    let cell = floor(grid);
    let h = fract(sin(vec3<f32>(dot(cell, vec3<f32>(12.99f, 78.23f, 37.72f)), dot(cell, vec3<f32>(39.35f, 11.13f, 83.16f)), dot(cell, vec3<f32>(73.16f, 52.24f, 9.15f)))) * 4375.85f);
    let belt = smoothstep(0.62f, 0.34f, level) * smoothstep(-1.1f, -0.5f, level);
    var clump = at.xz * 4.1f + vec2(3.1f * at.y);
    let crowd = belt * smoothstep(0.36f, 0.68f, stoneNoise(&clump));
    let shell = length(fract(grid) - 0.5f - 0.40f * (h - 0.5f)) / (0.26f + 0.26f * h.z);
    let ring = smoothstep(1f, 0.82f, shell) * step(fract(7f * h.x + h.y), crowd * 0.9f);
    let far = smoothstep(0.008f, 0.022f, blur);
    *albedo = mix(*albedo, vec3<f32>(0.255f, 0.235f, 0.185f) * (0.6f + 0.6f * h.y) * mix(0.35f, 1f, smoothstep(0.16f, 0.42f, shell)), vec3(mix(ring, 0.42f * crowd, far)));
    *relief += 0.006f * ring * (1f - far) * smoothstep(1f, 0.4f, shell);
    let soaked = 1f - smoothstep(0.02f, 0.20f, at.y + 0.14f * ragged - unnamed.uTideMark);
    *albedo *= 1f - 0.42f * soaked;
    return soaked;
}

// Fallback finish table from the frozen material shader. Unknown/plain colours keep only their rim.
fn finishSkyResponse(material: f32, cloth: bool) -> f32 {
    if (cloth || material == 14f) { return 0.10f; }
    if (material == 26f) { return 0.35f; }
    if (material == 24f || material == 25f || material == 17f || material == 18f) { return 0.22f; }
    if (material == 28f || material == 29f || material == 23f || material == 38f ||
        material == 27f || (material > 5.5f && material < 6.5f) || material == 7.25f ||
        material == 7.375f || material == 7.40625f || material == 7.484375f || material == 7.46875f || material == 7.4375f || material == 7.453125f || material == 7.34375f || material == 7.328125f) { return 0f; }
    if (material == 35f || material == 19.25f || material == 21f) { return 0.25f; }
    if (material == 19f || material == 2f || material == 22f || material == 30f || material == 33f) { return 0.55f; }
    if (material == 34f) { return 0.45f; }
    if (material == 46f) { return 0.75f; }
    if (material == 32f) { return 0.6f; }
    if (material == 8.0625f || material == 8.09375f || material == 8.3125f) { return 0.16f; }
    if (material == 8.4375f) { return 0.7f; }
    if (material > 3.5f && material < 4.5f) { return 0.8f; }
    if (material > 6.5f) { return 0.5f; }
    return 0f;
}

// One pinned bead per wet strip. A larger bead starts moving earlier
// and leaves a dark, narrowing track in the weave below the impact point.
fn drainingCanvas(uv: vec2f, contact: vec2f) -> vec2f {
    let power = contact.y;
    let cloth = uv * select(unnamed.uSailSize, unnamed.uCanvasMetres, unnamed.uCanvasMetres.x > 0f);
    let cell = cloth.x * 19f;
    var seed = vec2f(floor(cell), unnamed.uClothSeed + power);
    let size = stoneHash(&seed);
    seed.x += 73f;
    let fall = stoneHash(&seed);
    let top = (.13f + 1.48f * sqrt(power)) * fall;
    let dx = (fract(cell) - .23f - .54f * fall) / 19f + .0025f * sin(37f * cloth.y + size * 21f);
    let dt = max(0f, contact.x - .38f * (1f - size));
    let head = top - dt * dt * (.14f + .48f * size);
    let width = .002f + .006f * size;
    let aa = max(.001f, .5f * fwidth(cloth.x));
    let track = smoothstep(head - .01f, head + .01f, cloth.y) * (1f - smoothstep(top,top + .012f,cloth.y))
        * (1f - smoothstep(width * .35f, width + aa, abs(dx)));
    let d = length(vec2f(dx, .6f * (cloth.y - head)));
    let bead = 1f - smoothstep(width * .45f, width + aa, d);
    let wet = smoothstep(0f, .12f, contact.x) * (1f - smoothstep(1.1f, 1.75f, contact.x))
        * smoothstep(.03f,.42f,power) * (1f - smoothstep(.009f,.022f,aa));
    let tail = (1f - smoothstep(.02f, .38f, cloth.y - head)) * (.45f + .55f * size);
    return vec2f(track * tail,bead) * wet;
}

fn shadeVessel() {
    var N_2: vec3<f32>;
    var face_1: vec3<f32>;
    var local_5: vec3<f32>;
    var V_2: vec3<f32>;
    var vaultShade: f32;
    var vaultLight: vec2<f32>;
    var alb_1: vec3<f32>;
    var gloss_1: f32;
    var specK_1: f32;
    var trans: f32;
    var relief: f32;
    var timberFilm: f32;
    var hullFilm: f32;
    var envK: f32;
    var emit: vec3<f32>;
    var rubbedOak: bool;
    var loom: vec2<f32>;
    var panel: vec2<f32>;
    var hand: f32;
    var stoneHashP: vec2<f32>;
    var wear: f32;
    var stoneNoiseP: vec2<f32>;
    var edge_1: vec2<f32>;
    var lap: f32;
    var angle: f32;
    var ca: f32;
    var sa: f32;
    var bias: vec2<f32>;
    var reed: vec2<f32>;
    var visible: vec2<f32>;
    var plait: vec2<f32>;
    var over: f32;
    var crossing: f32;
    var split_1: f32;
    var stoneNoiseP2: vec2<f32>;
    var band: f32;
    var stoneHashP2: vec2<f32>;
    var reefWear: f32;
    var stoneNoiseP3: vec2<f32>;
    var foxing: f32;
    var stoneNoiseP4: vec2<f32>;
    var fibre: f32;
    var alongLap: f32;
    var hem: f32;
    var overlap: f32;
    var binding: f32;
    var whip: f32;
    var uv_4: vec2<f32>;
    var metres: vec2<f32>;
    var seed: vec2<f32>;
    var bleach: f32;
    var stoneNoiseP5: vec2<f32>;
    var slub: f32;
    var stoneNoiseP6: vec2<f32>;
    var boltWidth: f32;
    var stoneHashP3: vec2<f32>;
    var bolt: f32;
    var piece: f32;
    var stock: f32;
    var stoneHashP4: vec2<f32>;
    var lengthOfCut: f32;
    var along: f32;
    var cutStock: f32;
    var stoneHashP5: vec2<f32>;
    var seam_1: f32;
    var crossSeam: f32;
    var widthAtHeight: f32;
    var local_6: f32;
    var outer: f32;
    var seamDistance: f32;
    var pixel: f32;
    var aa_1: f32;
    var lap_1: f32;
    var centre_2: vec2<f32>;
    var stoneHashP6: vec2<f32>;
    var stoneHashP7: vec2<f32>;
    var halfCut: vec2<f32>;
    var cut: f32;
    var stoneHashP8: vec2<f32>;
    var patchEdgeUv: vec2<f32>;
    var patchEdgeCentre: vec2<f32>;
    var patchEdgeHalfSize: vec2<f32>;
    var patchEdgeSkew: f32;
    var repair: f32;
    var edge_2: f32;
    var stitch: f32;
    var corner: f32;
    var doubler: f32;
    var oldCut: f32;
    var weathered: f32;
    var stoneNoiseP7: vec2<f32>;
    var chafe: f32;
    var thin: f32;
    var body: f32;
    var yarn: vec2<f32>;
    var resolved: vec2<f32>;
    var ridges: vec2<f32>;
    var pucker: f32;
    var relief_1: f32;
    var du: vec3<f32>;
    var dv: vec3<f32>;
    var across: vec3<f32>;
    var up_1: vec3<f32>;
    var det: f32;
    var uv_5: vec2<f32>;
    var seed_1: vec2<f32>;
    var age: f32;
    var stoneNoiseP8: vec2<f32>;
    var mottling: f32;
    var stoneNoiseP9: vec2<f32>;
    var wick: f32;
    var stoneNoiseP10: vec2<f32>;
    var bloom: f32;
    var stoneNoiseP11: vec2<f32>;
    var hemDist: f32;
    var hem_1: f32;
    var strips: f32;
    var seamDist: f32;
    var lap_2: f32;
    var stripTone: f32;
    var stoneHashP9: vec2<f32>;
    var m: vec2<f32>;
    var stoneHashP10: vec2<f32>;
    var stoneHashP11: vec2<f32>;
    var tearLine: f32;
    var tearSpan: f32;
    var mend: f32;
    var twine: f32;
    var lengthwise: vec2<f32>;
    var tow: vec2<f32>;
    var nap: f32;
    var stoneNoiseP12: vec2<f32>;
    var faded: f32;
    var footStain: f32;
    var seamDirt: f32;
    var grime: f32;
    var ply: f32;
    var seamM: f32;
    var thread_1: f32;
    var stitchPhase: f32;
    var weave: vec2<f32>;
    var resolved_1: vec2<f32>;
    var weaveRib: f32;
    var replacement: vec3<f32>;
    var join: f32;
    var toSpar: f32;
    var sleeve: f32;
    var corner_1: f32;
    var diagonal: f32;
    var aa_3: f32;
    var layers: f32;
    var welt: f32;
    var shoulder: f32;
    var pucker_1: f32;
    var scale: f32;
    var stoneNoiseP14: vec2<f32>;
    var pitting: f32;
    var stoneNoiseP15: vec2<f32>;
    var hammer: f32;
    var stoneNoiseP16: vec2<f32>;
    var rust: f32;
    var metalRelief: f32;
    var dx: vec3<f32>;
    var dy: vec3<f32>;
    var tx: vec3<f32>;
    var ty: vec3<f32>;
    var det_1: f32;
    var ironFr: f32;
    var skyProbeUVD: vec3<f32>;
    var skyRadianceAtUv: vec2<f32>;
    var skyRadianceAtLod: f32;
    var uv_6: vec2<f32>;
    var sweep: f32;
    var stoneNoiseP17: vec2<f32>;
    var rings: f32;
    var stoneNoiseP18: vec2<f32>;
    var pores: f32;
    var stoneNoiseP19: vec2<f32>;
    var fibres: f32;
    var exposed: f32;
    var face_2: f32;
    var pitch: vec3<f32>;
    var greyOak: vec3<f32>;
    var split_2: f32;
    var run_1: f32;
    var stoneNoiseP20: vec2<f32>;
    var moisture: vec3<f32>;
    var hullMoistureUv: vec2<f32>;
    var hullMoistureGrain: f32;
    var wash: f32;
    var film_2: f32;
    var salt: f32;
    var boot: f32;
    var crust: f32;
    var stoneNoiseP21: vec2<f32>;
    var speck: f32;
    var stoneNoiseP22: vec2<f32>;
    var colony: f32;
    var bed: vec2<f32>;
    var cell_2: vec2<f32>;
    var centre_3: vec2<f32>;
    var stoneHashP12: vec2<f32>;
    var stoneHashP13: vec2<f32>;
    var shellDist: f32;
    var fine: f32;
    var shell: f32;
    var chalk: vec3<f32>;
    var relief_2: f32;
    var dx_1: vec3<f32>;
    var dy_1: vec3<f32>;
    var tx_1: vec3<f32>;
    var ty_1: vec3<f32>;
    var det_2: f32;
    var turn: f32;
    var twist: f32;
    var h: f32;
    var section: vec2<f32>;
    var sweep_1: f32;
    var stoneNoiseP23: vec2<f32>;
    var fibre_1: f32;
    var stoneNoiseP24: vec2<f32>;
    var split_3: f32;
    var fine_1: f32;
    var bare: f32;
    var uv_7: vec2<f32>;
    var plank: f32;
    var side: f32;
    var phase: f32;
    var butt: f32;
    var piece_1: f32;
    var stock_1: f32;
    var stoneHashP14: vec2<f32>;
    var sweep_2: f32;
    var stoneNoiseP25: vec2<f32>;
    var grain_3: f32;
    var stoneNoiseP26: vec2<f32>;
    var finePore: f32;
    var stoneNoiseP27: vec2<f32>;
    var seam_2: f32;
    var aa_4: f32;
    var oakum: f32;
    var bevel: f32;
    var seamAO: f32;
    var plugs: vec2<f32>;
    var plug: f32;
    var crown: f32;
    var warmOak: vec3<f32>;
    var puddle: f32;
    var dampSpray: f32;
    var film_3: f32;
    var res: f32;
    var bend: f32;
    var stoneNoiseP28: vec2<f32>;
    var rings_1: f32;
    var resolved_2: f32;
    var shell_1: bool;
    var bend_1: f32;
    var stoneNoiseP29: vec2<f32>;
    var poreUV: vec2<f32>;
    var fine_2: f32;
    var pores_1: f32;
    var stoneNoiseP30: vec2<f32>;
    var cut_2: vec2<f32>;
    var cell_3: vec2<f32>;
    var knotAt: vec2<f32>;
    var stoneHashP15: vec2<f32>;
    var stoneHashP16: vec2<f32>;
    var offset: vec2<f32>;
    var knot: f32;
    var stoneHashP17: vec2<f32>;
    var grain_4: f32;
    var stoneNoiseP31: vec2<f32>;
    var linePhase: f32;
    var fibres_1: f32;
    var lines: f32;
    var salt_1: f32;
    var stoneNoiseP32: vec2<f32>;
    var moisture_1: vec3<f32>;
    var local_7: vec3<f32>;
    var hullMoistureUv2: vec2<f32>;
    var hullMoistureGrain2: f32;
    var wet_1: f32;
    var bleached: f32;
    var bareTimber: f32;
    var sweep_3: f32;
    var resolved_3: f32;
    var latewood: f32;
    var check: f32;
    var grainShade: f32;
    var tool: vec2<f32>;
    var hollow: f32;
    var stoneNoiseP33: vec2<f32>;
    var lip_1: f32;
    var reach_3: f32;
    var wear_1: f32;
    var rainPool: f32;
    var deckFilm: f32;
    var local_8: f32;
    var pooling: f32;
    var satinOil: f32;
    var local_9: f32;
    var deckWood: f32;
    var local_10: f32;
    var flow: f32;
    var stoneNoiseP34: vec2<f32>;
    var ring: f32;
    var resolved_4: f32;
    var grain_5: f32;
    var at: vec2<f32>;
    var lamp: f32;
    var tableContactP: vec2<f32>;
    var tableContactCentre: vec2<f32>;
    var tableContactSize: vec2<f32>;
    var stand: f32;
    var tableContactP2: vec2<f32>;
    var tableContactCentre2: vec2<f32>;
    var tableContactSize2: vec2<f32>;
    var cup: f32;
    var tableContactP3: vec2<f32>;
    var tableContactCentre3: vec2<f32>;
    var tableContactSize3: vec2<f32>;
    var book: f32;
    var tableContactP4: vec2<f32>;
    var tableContactCentre4: vec2<f32>;
    var tableContactSize4: vec2<f32>;
    var oxide: f32;
    var stoneNoiseP35: vec2<f32>;
    var polish: f32;
    var grazing_1: f32;
    var reflected_1: vec3<f32>;
    var skyProbeUVD2: vec3<f32>;
    var skyRadianceAtUv2: vec2<f32>;
    var skyRadianceAtLod2: f32;
    var pebble: vec2<f32>;
    var detail: f32;
    var wear_2: f32;
    var stoneNoiseP36: vec2<f32>;
    var stoneNoiseP37: vec2<f32>;
    var fr: f32;
    var reflected_2: vec3<f32>;
    var skyProbeUVD3: vec3<f32>;
    var skyRadianceAtUv3: vec2<f32>;
    var skyRadianceAtLod3: f32;
    var loom_1: vec2<f32>;
    var cell_4: vec2<f32>;
    var ij: vec2<f32>;
    var rib: vec2<f32>;
    var pick: f32;
    var crown_1: f32;
    var visible_1: f32;
    var strand: f32;
    var stoneHashP18: vec2<f32>;
    var stoneHashP19: vec2<f32>;
    var aged: f32;
    var stoneNoiseP38: vec2<f32>;
    var stoneNoiseP39: vec2<f32>;
    var grain_6: f32;
    var fibre_2: f32;
    var uv_8: vec2<f32>;
    var threads: vec2<f32>;
    var visible_2: vec2<f32>;
    var fade: f32;
    var stoneNoiseP40: vec2<f32>;
    var nap_1: f32;
    var stoneNoiseP41: vec2<f32>;
    var wale: f32;
    var join_1: f32;
    var folded: f32;
    var shade: f32;
    var stoneNoiseP42: vec2<f32>;
    var stoneNoiseP43: vec2<f32>;
    var nap_2: f32;
    var stoneNoiseP44: vec2<f32>;
    var wear_3: f32;
    var stoneNoiseP45: vec2<f32>;
    var streak: f32;
    var stoneNoiseP46: vec2<f32>;
    var thread_2: vec2<f32>;
    var detail_1: vec2<f32>;
    var raised: f32;
    var threads_1: vec2<f32>;
    var weave_1: f32;
    var patina_1: f32;
    var stoneNoiseP47: vec2<f32>;
    var metalness: f32;
    var hwFr: f32;
    var skyProbeUVD4: vec3<f32>;
    var skyRadianceAtUv4: vec2<f32>;
    var skyRadianceAtLod4: f32;
    var uv_9: vec2<f32>;
    var patchiness: f32;
    var stoneNoiseP48: vec2<f32>;
    var fibre_3: f32;
    var stoneNoiseP49: vec2<f32>;
    var facet: f32;
    var stoneNoiseP50: vec2<f32>;
    var bare_1: f32;
    var incised: f32;
    var cut_3: f32;
    var dx_2: vec3<f32>;
    var dy_2: vec3<f32>;
    var tx_2: vec3<f32>;
    var ty_2: vec3<f32>;
    var det_3: f32;
    var oxide_1: f32;
    var stoneNoiseP51: vec2<f32>;
    var pit: f32;
    var stoneNoiseP52: vec2<f32>;
    var exposed_1: f32;
    var tarnish: f32;
    var stoneNoiseP53: vec2<f32>;
    var fleck: f32;
    var stoneNoiseP54: vec2<f32>;
    var ray_3: vec3<f32>;
    var through: vec3<f32>;
    var uv_10: vec2<f32>;
    var fresnel_2: f32;
    var refracted: vec3<f32>;
    var skyRadianceAtUv5: vec2<f32>;
    var skyRadianceAtLod5: f32;
    var uv_11: vec2<f32>;
    var edge_4: vec2<f32>;
    var veil: f32;
    var stoneNoiseP55: vec2<f32>;
    var clear: f32;
    var evening: f32;
    var grazing_2: f32;
    var lamp_1: f32;
    var reflected_3: f32;
    var uv_12: vec2<f32>;
    var edge_5: vec2<f32>;
    var a: f32;
    var r_1: f32;
    var c: f32;
    var sn: f32;
    var view_1: vec3<f32>;
    var ray_4: vec3<f32>;
    var glass: vec3<f32>;
    var pulse: f32;
    var bulb: vec3<f32>;
    var p_7: vec3<f32>;
    var d_1: vec3<f32>;
    var nearest: vec3<f32>;
    var dist2_: f32;
    var lit: f32;
    var rim_2: f32;
    var veil_1: f32;
    var stoneNoiseP56: vec2<f32>;
    var soot: f32;
    var wick_1: f32;
    var halo: f32;
    var reflected_4: f32;
    var view_2: vec3<f32>;
    var behind: vec2<f32>;
    var pool: f32;
    var edge_6: vec2<f32>;
    var clear_1: f32;
    var evening_1: f32;
    var grazing_3: f32;
    var ripple: f32;
    var uv_13: vec2<f32>;
    var localY: f32;
    var bend_2: f32;
    var stoneNoiseP57: vec2<f32>;
    var poreUV_1: vec2<f32>;
    var fine_3: f32;
    var pores_2: f32;
    var stoneNoiseP58: vec2<f32>;
    var brush: f32;
    var stoneNoiseP59: vec2<f32>;
    var paint: f32;
    var runs: f32;
    var stoneNoiseP60: vec2<f32>;
    var wet_2: f32;
    var scum: f32;
    var stoneNoiseP61: vec2<f32>;
    var stoneNoiseP62: vec2<f32>;
    var film_4: f32;
    var stoneNoiseP63: vec2<f32>;
    var foot: f32;
    var strength: f32;
    var local_11: f32;
    var glass_1: vec3<f32>;
    var local_12: vec3<f32>;
    var offset_1: f32;
    var wick_2: f32;
    var skyRay: vec3<f32>;
    var skyUv: vec2<f32>;
    var slick: f32;
    var stoneNoiseP72: vec2<f32>;
    var skinReflection: f32;
    var skyRadianceAtUv6: vec2<f32>;
    var skyRadianceAtLod6: f32;
    var sheet: f32;
    var stoneNoiseP73: vec2<f32>;
    var grazing_4: f32;
    var wet_3: f32;
    var p_8: vec2<f32>;
    var seed_2: f32;
    var uv_15: vec2<f32>;
    var clusters: f32;
    var stoneNoiseP74: vec2<f32>;
    var twigs: f32;
    var stoneNoiseP75: vec2<f32>;
    var pixel_1: f32;
    var needles: f32;
    var stoneNoiseP76: vec2<f32>;
    var side_1: f32;
    var x_1: f32;
    var a_1: vec2<f32>;
    var b: vec2<f32>;
    var c_1: vec2<f32>;
    var outline: f32;
    var density: f32;
    var crown_2: f32;
    var tips: f32;
    var interior: f32;
    var seed_3: f32;
    var retreat: f32;
    var height_4: f32;
    var spread: f32;
    var aa_5: f32;
    var uv_16: vec2<f32>;
    var bough: f32;
    var stoneNoiseP77: vec2<f32>;
    var twigs_1: f32;
    var stoneNoiseP78: vec2<f32>;
    var leader: f32;
    var branchPhase: f32;
    var branches: f32;
    var pointed: f32;
    var crown_3: vec2<f32>;
    var left: f32;
    var right: f32;
    var top: f32;
    var broad: f32;
    var broadleaf: f32;
    var radius_2: f32;
    var trunk: f32;
    var needles_1: f32;
    var skylight: f32;
    var litSpray: f32;
    var lobe: f32;
    var tips_1: vec3<f32>;
    var deepLeaf: vec3<f32>;
    var p_9: vec2<f32>;
    var seed_4: f32;
    var aa_6: f32;
    var uv_17: vec2<f32>;
    var cluster: f32;
    var stoneNoiseP79: vec2<f32>;
    var leaf: f32;
    var stoneNoiseP80: vec2<f32>;
    var s0_: vec2<f32>;
    var s1_: vec2<f32>;
    var s2_: vec2<f32>;
    var profile: f32;
    var silhouette: f32;
    var top_1: f32;
    var shade_1: vec3<f32>;
    var tips_2: vec3<f32>;
    var p_10: vec2<f32>;
    var uv_18: vec2<f32>;
    var bough_1: f32;
    var stoneNoiseP81: vec2<f32>;
    var sprays: f32;
    var stoneNoiseP82: vec2<f32>;
    var footprint: f32;
    var left_1: vec2<f32>;
    var right_1: vec2<f32>;
    var outline_1: f32;
    var sunlit: f32;
    var leaflets: f32;
    var stoneNoiseP83: vec2<f32>;
    var shade_2: vec3<f32>;
    var tips_3: vec3<f32>;
    var face_3: vec2<f32>;
    var split_4: f32;
    var stoneNoiseP84: vec2<f32>;
    var stain: f32;
    var stoneNoiseP85: vec2<f32>;
    var folia: vec2<f32>;
    var bed_1: f32;
    var stoneNoiseP86: vec2<f32>;
    var grit_1: f32;
    var stoneNoiseP87: vec2<f32>;
    var seam_3: f32;
    var resolve_1: f32;
    var pores_3: f32;
    var cleavage: vec2<f32>;
    var fault_1: f32;
    var stoneNoiseP88: vec2<f32>;
    var vein: f32;
    var chips_1: f32;
    var stoneNoiseP89: vec2<f32>;
    var salt_2: f32;
    var streak_2: f32;
    var stoneNoiseP90: vec2<f32>;
    var relief_3: f32;
    var dx_3: vec3<f32>;
    var dy_3: vec3<f32>;
    var tx_3: vec3<f32>;
    var ty_3: vec3<f32>;
    var det_4: f32;
    var slope_3: vec3<f32>;
    var tide: f32;
    var wetLedgeLocal: vec2<f32>;
    var wetLedgeHeight: f32;
    var wetLedgeUp: f32;
    var wetLedgeGrain: f32;
    var rind: f32;
    var shellBand: f32;
    var stoneNoiseP91: vec2<f32>;
    var opening: vec3<f32>;
    var raking: f32;
    var ledgeSkyNormal: vec3<f32>;
    var ledgeSkyView: vec3<f32>;
    var ledgeSkyWet: f32;
    var uv_19: vec2<f32>;
    var erosion: f32;
    var stoneNoiseP92: vec2<f32>;
    var chip: f32;
    var stoneNoiseP93: vec2<f32>;
    var axis: vec2<f32>;
    var mouth: vec2<f32>;
    var relief_4: f32;
    var limestoneBedsLocal: vec2<f32>;
    var limestoneBedsHeight: f32;
    var limestoneBedsNormal: vec3<f32>;
    var limestoneBedsAlbedo: vec3<f32>;
    var block: f32;
    var stoneNoiseP94: vec2<f32>;
    var bed_2: f32;
    var rim_3: f32;
    var joint: f32;
    var dx_4: vec3<f32>;
    var dy_4: vec3<f32>;
    var tx_4: vec3<f32>;
    var ty_4: vec3<f32>;
    var det_5: f32;
    var slope_4: vec3<f32>;
    var tide_1: f32;
    var wetLedgeLocal2: vec2<f32>;
    var wetLedgeHeight2: f32;
    var wetLedgeUp2: f32;
    var wetLedgeGrain2: f32;
    var damp_1: vec3<f32>;
    var ledgeSkyNormal2: vec3<f32>;
    var ledgeSkyView2: vec3<f32>;
    var ledgeSkyWet2: f32;
    var dx_5: vec3<f32>;
    var dy_5: vec3<f32>;
    var across_1: vec3<f32>;
    var along_1: vec3<f32>;
    var det_6: f32;
    var slope_5: vec3<f32>;
    var surfaceWet: f32;
    var local_13: f32;
    var cloth: bool;
    var L: vec3<f32>;
    var ndl_2: f32;
    var waterFilm: f32;
    var wetTimberLightN: vec3<f32>;
    var wetTimberLightV: vec3<f32>;
    var wetTimberLightFilm: f32;
    var wetTimberLightHull: bool;
    var hemi: vec3<f32>;
    var clouds: vec2<f32>;
    var cloudLightAtRel: vec3<f32>;
    var cloudLightAtSun: vec3<f32>;
    var cloudLightAtMoon: vec3<f32>;
    var cloudLightAtRadiance: vec2<f32>;
    var direct: vec2<f32>;
    var solidLightAtWorld: vec3<f32>;
    var solidLightAtNormal: vec3<f32>;
    var solidLightAtSun: vec3<f32>;
    var solidLightAtMoon: vec3<f32>;
    var moonlit: bool;
    var visibility: vec2<f32>;
    var local_14: vec3<f32>;
    var coastalVisibilitySite: vec2<f32>;
    var coastalVisibilityHeight: f32;
    var coastalVisibilityLight: vec3<f32>;
    var local_15: vec2<f32>;
    var sunlight: vec3<f32>;
    var moonlight: vec3<f32>;
    var dye: f32;
    var local_16: f32;
    var scatter: f32;
    var local_17: f32;
    var lit_1: vec3<f32>;
    var col: vec3<f32>;
    var vesselHull: bool;
    var nearSea: f32;
    var seaFace: f32;
    var sunLift: f32;
    var seaBounce: vec3<f32>;
    var causticMod: f32;
    var wp: vec2<f32>;
    var rise: f32;
    var c1_: f32;
    var c2_: f32;
    var caustic: f32;
    var toCandle: vec3<f32>;
    var deckLight: f32;
    var candleLight: f32;
    var fromShelter: vec3<f32>;
    var lampRadianceDelta: vec3<f32>;
    var lampRadiancePower: f32;
    var lampRadianceN: vec3<f32>;
    var lampRadianceV: vec3<f32>;
    var lampRadianceAlb: vec3<f32>;
    var lampRadianceGloss: f32;
    var lampRadianceSpecK: f32;
    var lampRadianceDelta2: vec3<f32>;
    var lampRadiancePower2: f32;
    var lampRadianceN2: vec3<f32>;
    var lampRadianceV2: vec3<f32>;
    var lampRadianceAlb2: vec3<f32>;
    var lampRadianceGloss2: f32;
    var lampRadianceSpecK2: f32;
    var incidence: vec2<f32>;
    var forward: vec2<f32>;
    var sheet_1: f32;
    var fibreTint: vec3<f32>;
    var warmSunFibre: vec3<f32>;
    var skyBehind: vec3<f32>;
    var path_1: vec2<f32>;
    var towardDisk: vec2<f32>;
    var fibreLobe: vec2<f32>;
    var through_1: vec2<f32>;
    var through_2: vec2<f32>;
    var clothSheen: f32;
    var H: vec3<f32>;
    var ndv: f32;
    var coatFr: f32;
    var coatGloss: f32;
    var coatMask: f32;
    var Hm: vec3<f32>;
    var ndm: f32;
    var moonShare: f32;
    var nightFinish: f32;
    var moonDew: f32;
    var upSkylight: f32;
    var nightCoat: vec3<f32>;
    var fr_1: f32;
    var skyRay_1: vec3<f32>;
    var skyEnv: vec3<f32>;
    var skyProbeUVD5: vec3<f32>;
    var skyRadianceAtUv7: vec2<f32>;
    var skyRadianceAtLod7: f32;
    var nearSea_1: vec3<f32>;
    var delta_4: vec3<f32>;
    var lightningDeltaP: vec3<f32>;
    var strike_2: vec3<f32>;
    var rim_4: f32;
    var strikeSurfaceLightN: vec3<f32>;
    var strikeSurfaceLightPoint: vec3<f32>;
    var lightningIrradianceDelta: vec3<f32>;
    var d_2: f32;
    var horizonRay: vec3<f32>;
    var air: vec3<f32>;
    var skyProbeUVD6: vec3<f32>;
    var skyRadianceAtUv8: vec2<f32>;
    var skyRadianceAtLod8: f32;
    var conditionValue22: bool;
    var conditionValue24: bool;
    var conditionValue26: bool;
    var conditionValue92: bool;
    if (dot(unnamed.uMirrorPlane.xyz, vW_1) + unnamed.uMirrorPlane.w < 0f) {
        discard;
    }
    N_2 = normalize(vN_1);
    if (((vM_1 > 0.5f) && (vM_1 < 1.5f)) && (unnamed.uRigKind != 5f)) || (vM_1 == 14f) {
        face_1 = normalize(cross(dpdx(vW_1), dpdy(vW_1)));
        if (unnamed.uRigKind == 2f) {
            local_5 = normalize(mix(face_1, faceForward(N_2, -face_1, N_2), vec3(smoothstep(0.88f, 0.98f, unnamed.uReef.y))));
        } else {
            local_5 = face_1;
        }
        N_2 = local_5;
    }
    V_2 = normalize(unnamed.uCamPos - vW_1);
    // A blade of grass takes the light of the sky above it, from whichever side it is seen.
    if (dot(N_2, V_2) < 0f && vM_1 != 7.40625f && vM_1 != 7.453125f) {
        N_2 = -N_2;
    }
    vaultShade = 0f;
    vaultLight = vec2<f32>(1f, 1f);
    alb_1 = vC_1;
    gloss_1 = 24f;
    specK_1 = 0.25f;
    trans = 0f;
    relief = 0f;
    timberFilm = 0f;
    hullFilm = 0f;
    envK = -1f;
    emit = vec3<f32>(0f, 0f, 0f);
    rubbedOak = (vM_1 == 36f) || (vM_1 == 37f);
    let oldWood = (vM_1 > 46.5f) && (vM_1 < 51.5f);
    let agedKind = (vM_1 > 46.5f) && (vM_1 < 60f);
    var rent = Rent(1f, 1f, 0f);
    // The claw sail keeps its reach along and up the cloth in the vertex colour.
    let clothUV = select(vUV_1, vC_1.xy, unnamed.uRigKind == 4f);
    if (unnamed.uRent.x > 0.01f && ((vM_1 > 0.5f && vM_1 < 1.5f) || vM_1 == 14f)) {
        rent = canvasRent(clothUV);
        if (rent.edge < 0f) {
            discard;
        }
    }
    if richVessel {
        if (vM_1 == 52f) {
            // Hand-laid hemp: three strands round the line, their fibres broken and grey on the crowns.
            let ropeLay = 3f * vUV_1.x + vUV_1.y;
            let twist = cos(6.2831855f * ropeLay) * (1f - smoothstep(0.16f, 0.53f, fwidth(ropeLay)));
            alb_1 = vC_1 * (0.86f + 0.34f * twist) * (0.78f + 0.44f * agedNoise(vUV_1 * vec2<f32>(9f, 1.3f)));
            gloss_1 = 5f;
            specK_1 = 0.006f;
            envK = 0.03f;
        } else if agedKind {
            var surface: AgedTimber;
            if oldWood {
                surface = agedTimber(vM_1, N_2);
            } else if (vM_1 < 53.5f) {
                surface = rustedIron(N_2);
            } else {
                surface = agedMasonry(vM_1, N_2);
            }
            alb_1 = surface.albedo;
            N_2 = surface.normal;
            gloss_1 = surface.gloss;
            specK_1 = surface.spec;
            if (vM_1 == 47f) {
                hullFilm = surface.film;
            } else {
                timberFilm = surface.film;
            }
            envK = 0.05f + 0.20f * surface.film;
        } else if ((vM_1 > 0.5f) && (vM_1 < 1.5f)) && (unnamed.uRigKind == 4f) {
            // Two-over, two-under split bamboo. The reed lifts over its neighbour,
            // with finer longitudinal grain and natural waxy silica sheen across each crown.
            loom = mat2x2<f32>(vec2<f32>(0.985f, -0.174f), vec2<f32>(0.174f, 0.985f)) * vUV_1;
            panel = loom * vec2<f32>(1.04f, 1.4f);
            panel.x = panel.x + (0.47f * floor(panel.y) + 0.028f * sin(loom.y * 8f));
            stoneHashP = floor(panel) + vec2(7.2f);
            let stoneHashSample = stoneHash(&stoneHashP);
            hand = stoneHashSample;
            stoneNoiseP = loom * 3.5f + vec2(2f * hand);
            let stoneNoiseSample = stoneNoise(&stoneNoiseP);
            wear = stoneNoiseSample;
            edge_1 = abs(fract(panel + vec2(0.5f)) - vec2(0.5f));
            lap = 1f - smoothstep(0.004f, 0.016f + clamp(max(fwidth(panel.x), fwidth(panel.y)), 0f, 0.038f), min(edge_1.x, edge_1.y));
            // The strips in a plaited mat cross on the bias. Their cut ends stop at
            // the sewn edge; successive pieces need not share exactly the same grain.
            angle = 0.68f + 0.24f * (hand - 0.5f);
            ca = cos(angle);
            sa = sin(angle);
            // Mending canvas is cut on a different grain. A little of the original
            // seam shows through the single cloth; the turned rim is two plies thick.
            bias = mat2x2<f32>(vec2<f32>(ca, -sa), vec2<f32>(sa, ca)) * loom;
            reed = (bias + vec2<f32>(0.009f * sin(bias.y * 7f + hand * 8f), 0.013f * sin(bias.x * 5f + wear))) * vec2<f32>(25f, 29f);
            visible = vec2(1f) - smoothstep(vec2<f32>(0.18f, 0.18f), vec2<f32>(0.66f, 0.66f), fwidth(reed));
            plait = cos(reed * 6.28318f) * visible;
            let reedValue = floor(reed.x) + floor(reed.y);
            over = reedValue - floor(reedValue / 2f) * 2f;
            crossing = mix(plait.x, plait.y, over);
            stoneNoiseP2 = loom * vec2<f32>(58f, 15f);
            let stoneNoiseSample2 = stoneNoise(&stoneNoiseP2);
            split_1 = stoneNoiseSample2;
            stoneHashP2 = vec2<f32>(floor(reed.x), floor(panel.y));
            let stoneHashSample2 = stoneHash(&stoneHashP2);
            band = stoneHashSample2 - 0.5f;
            stoneNoiseP3 = loom * vec2<f32>(3.3f, 6.2f) + vec2(0.78f * wear);
            let stoneNoiseSample3 = stoneNoise(&stoneNoiseP3);
            reefWear = stoneNoiseSample3;
            stoneNoiseP4 = loom * vec2<f32>(1.9f, 3.7f) + vec2(2f * reefWear);
            let stoneNoiseSample4 = stoneNoise(&stoneNoiseP4);
            foxing = stoneNoiseSample4;
            fibre = 0.3f + 0.15f * hand + 0.39f * reefWear + 0.3f * foxing + 0.22f * crossing + 0.19f * band * visible.x + 0.16f
                * (split_1 - 0.5f);
            alb_1 = unnamed.uCanvasColor * fibre * mix(1f, 0.76f, lap);
            alb_1 = mix(alb_1, alb_1 * vec3<f32>(1.18f, 1.11f, 0.81f), vec3(wear * 0.39f));
            // The top mat covers the cut ends of the one below. Light picks up
            // its folded lip and the diagonal plait before dying in the overlap.
            alongLap = fract(panel.y);
            hem = 1f - smoothstep(0.018f, 0.045f, min(vC_1.x, 1f - vC_1.x) * vC_1.y);
            overlap = 1f - smoothstep(0.018f, 0.085f, alongLap);
            binding = 1f - smoothstep(0.008f, 0.022f + min(fwidth(panel.y), 0.035f), abs(alongLap - 0.048f));
            whip = 0.5f + 0.5f * cos(85f * loom.x + vC_1.y * 15f);
            alb_1 = alb_1 * (1f - 0.18f * overlap - 0.15f * hem);
            alb_1 = alb_1 + unnamed.uCanvasColor * 0.16f * binding * whip * (1f - smoothstep(0.025f, 0.065f, fwidth(loom.x)));
            relief = 0.014f * overlap + 0.012f * hem + 0.0018f * crossing;
            gloss_1 = 4f;
            specK_1 = 0.012f;
            trans = (0.29f + 0.38f * wear + 0.1f * split_1) * (1f - 0.5f * lap) * (1f - 0.61f * overlap) * (1f - 0.55f * hem) * (1f - 0.46f
                * unnamed.uWet);
        } else if ((vM_1 > 0.5f) && (vM_1 < 1.5f)) && (unnamed.uCanvasMetres.x > 0f) {
            uv_4 = vUV_1;
            metres = uv_4 * unnamed.uCanvasMetres;
            // Crown skirts overlap the leader. The notches between boughs are also
            // present in the reflection. At distance the finest needle detail filters out.
            seed = vec2<f32>(unnamed.uClothSeed, -0.73f * unnamed.uClothSeed);
            if (unnamed.uRigKind == 1f) {
                metres.x = metres.x * (1f - uv_4.y);
            }
            stoneNoiseP5 = metres * vec2<f32>(0.68f, 0.41f) + seed;
            let stoneNoiseSample5 = stoneNoise(&stoneNoiseP5);
            bleach = stoneNoiseSample5;
            stoneNoiseP6 = metres * vec2<f32>(15f, 2.7f) + seed;
            let stoneNoiseSample6 = stoneNoise(&stoneNoiseP6);
            slub = stoneNoiseSample6;
            stoneHashP3 = seed;
            let stoneHashSample3 = stoneHash(&stoneHashP3);
            boltWidth = 0.74f + 0.15f * stoneHashSample3;
            bolt = metres.x / boltWidth + 0.18f * (uv_4.y - 0.5f) + 0.022f * (bleach - 0.5f);
            piece = floor(bolt);
            stoneHashP4 = vec2<f32>(piece, unnamed.uClothSeed);
            let stoneHashSample4 = stoneHash(&stoneHashP4);
            stock = stoneHashSample4;
            lengthOfCut = 2.75f + 2.6f * stock;
            along = (metres.y + 0.14f * fract(bolt) + 5.8f * stock) / lengthOfCut;
            stoneHashP5 = vec2<f32>(piece + 31f * floor(along), unnamed.uClothSeed + 17f);
            let stoneHashSample5 = stoneHash(&stoneHashP5);
            cutStock = stoneHashSample5;
            seam_1 = min(fract(bolt), 1f - fract(bolt)) * boltWidth;
            crossSeam = min(fract(along), 1f - fract(along)) * lengthOfCut;
            let uCanvasMetres0uValue = unnamed.uCanvasMetres.x;
            if (unnamed.uRigKind == 1f) {
                local_6 = 1f - uv_4.y;
            } else {
                local_6 = 1f;
            }
            widthAtHeight = uCanvasMetres0uValue * local_6;
            outer = min(min(metres.x, widthAtHeight - metres.x), min(metres.y, unnamed.uCanvasMetres.y - metres.y));
            seamDistance = min(min(seam_1, crossSeam), outer);
            pixel = max(fwidth(metres.x), fwidth(metres.y));
            aa_1 = max(0.002f, min(pixel, 0.12f));
            lap_1 = (1f - smoothstep(0.011f, 0.028f + 0.55f * aa_1, seamDistance)) * (1f - smoothstep(0.08f, 0.22f, pixel));
            let uCanvasMetresValue = unnamed.uCanvasMetres;
            stoneHashP6 = seed;
            let stoneHashSample6 = stoneHash(&stoneHashP6);
            stoneHashP7 = seed + vec2(7f);
            let stoneHashSample7 = stoneHash(&stoneHashP7);
            centre_2 = uCanvasMetresValue * vec2<f32>(0.24f + 0.5f * stoneHashSample6, 0.28f + 0.44f * stoneHashSample7);
            halfCut = min(vec2<f32>(0.49f, 0.38f), unnamed.uCanvasMetres * vec2<f32>(0.12f, 0.1f));
            let halfCutValue = halfCut;
            let slubValue = slub;
            stoneHashP8 = seed + vec2(5f);
            let stoneHashSample8 = stoneHash(&stoneHashP8);
            patchEdgeUv = metres;
            patchEdgeCentre = centre_2;
            patchEdgeHalfSize = halfCutValue + vec2(0.01f * (slubValue - 0.5f));
            patchEdgeSkew = 0.13f - 0.27f * stoneHashSample8;
            let patchEdgeSample = patchEdge(&patchEdgeUv, &patchEdgeCentre, &patchEdgeHalfSize, &patchEdgeSkew);
            // The old main has been mended with separate pieces of heavier cloth.
            // Patches interrupt the bolt seams and pass less light than their surround.
            cut = patchEdgeSample;
            repair = 1f - smoothstep(-aa_1, aa_1, cut);
            edge_2 = min(abs(cut + 0.03f), seamDistance);
            stitch = (1f - smoothstep(0.003f, 0.008f + aa_1, abs(edge_2 - 0.014f))) * (0.48f + 0.52f * cos(6.28318f * (metres.y
                + metres.x) / 0.048f));
            stitch = stitch * (1f - smoothstep(0.013f, 0.045f, pixel));
            // Corner doublings spread the pull of the sheet and halyard. Each
            // smaller triangle laps the one below, with whipped thread at the edge.
            corner = min(uv_4.x, 1f - uv_4.x);
            doubler = 1f - smoothstep(0.88f, 1.03f, corner * unnamed.uCanvasMetres.x / 1.02f + metres.y / 1.18f);
            // A replacement length runs from selvedge to selvedge up to its scarf.
            // The oldest exposed stock has lost most of its black dressing; a fresh
            // overlap stays dark and thick even when the sun is behind the sail.
            oldCut = smoothstep(0.78f, 0.96f, cutStock);
            stoneNoiseP7 = metres * vec2<f32>(0.26f, 0.42f) + seed * 0.5f + vec2(bleach * 0.8f);
            let stoneNoiseSample7 = stoneNoise(&stoneNoiseP7);
            weathered = stoneNoiseSample7;
            chafe = smoothstep(0.3f, 0.82f, weathered * 0.6f + bleach * 0.4f);
            thin = smoothstep(0.35f, 0.88f, 0.32f * slub + 0.38f * chafe + 0.3f * stock) * (1f - repair) * (1f - doubler);
            body = 0.78f + 0.5f * stock + 0.33f * (bleach - 0.5f) + 0.12f * (slub - 0.5f);
            alb_1 = unnamed.uCanvasColor * body * mix(vec3<f32>(0.85f, 0.92f, 1f), vec3<f32>(1.26f, 1.14f, 0.96f), vec3(chafe));
            alb_1 = alb_1 + vec3<f32>(0.021f, 0.022f, 0.02f) * chafe;
            alb_1 = mix(alb_1, vec3<f32>(0.133f, 0.118f, 0.099f) * (0.61f + 0.59f * chafe), vec3(oldCut * (0.67f + 0.27f * bleach)));
            alb_1 = mix(alb_1, unnamed.uCanvasColor * vec3<f32>(0.63f, 0.65f, 0.69f) * (0.82f + 0.32f * slub), vec3(repair));
            alb_1 = alb_1 * (1f - 0.34f * lap_1 - 0.23f * doubler);
            alb_1 = alb_1 + (vec3<f32>(0.023f, 0.022f, 0.02f) * stitch + vec3<f32>(0.012f, 0.013f, 0.014f) * thin);
            yarn = metres * vec2<f32>(42f, 55f) + vec2(0.21f * slub);
            resolved = vec2(1f) - smoothstep(vec2<f32>(0.18f, 0.18f), vec2<f32>(0.62f, 0.62f), fwidth(yarn));
            ridges = resolved * cos(yarn * 6.28318f);
            alb_1 = alb_1 * (1f + 0.042f * ridges.x + 0.027f * ridges.y);
            // Each side pulls toward the same seam. The phase is continuous across
            // the join, including when the camera sees it from the back of the sail.
            pucker = exp(-seam_1 * 13f) * sin(metres.y * 9f + stock * 3f) * (1f - smoothstep(0.06f, 0.24f, pixel));
            relief_1 = 0.0075f * lap_1 + 0.0055f * repair + 0.014f * pucker + 0.00032f * (ridges.x + ridges.y);
            du = dpdx(vW_1);
            dv = dpdy(vW_1);
            across = cross(dv, N_2);
            up_1 = cross(N_2, du);
            det = dot(du, across);
            N_2 = normalize(N_2 * max(abs(det), 0.00000001f) - (across * dpdx(relief_1) + up_1 * dpdy(relief_1)) * sign(det));
            gloss_1 = 4f;
            specK_1 = 0.0009f + 0.0011f * thin;
            trans = (0.09f + 1.39f * thin + 0.21f * oldCut) * (1f - 0.76f * lap_1) * (1f - 0.88f * repair) * (1f - 0.77f * doubler)
                * (1f - 0.64f * unnamed.uWet);
        } else if ((vM_1 > 0.5f) && (vM_1 < 1.5f)) && (unnamed.uRigKind == 5f) {
            let canvas = agedCanvas(vUV_1, unnamed.uSailSize, unnamed.uCanvasColor);
            alb_1 = canvas.albedo;
            trans = canvas.trans * (1f - 0.45f * unnamed.uWet);
            relief = canvas.relief;
            gloss_1 = 3.5f;
            specK_1 = 0.004f;
        } else if (vM_1 > 0.5f) && (vM_1 < 1.5f) {
            uv_5 = vUV_1;
            seed_1 = vec2<f32>(unnamed.uClothSeed, -1.73f * unnamed.uClothSeed);
            stoneNoiseP8 = uv_5 * vec2<f32>(3.7f, 4.8f) + seed_1;
            let stoneNoiseSample8 = stoneNoise(&stoneNoiseP8);
            age = stoneNoiseSample8;
            stoneNoiseP9 = uv_5 * vec2<f32>(13f, 16f) + vec2(2.2f * age) + seed_1;
            let stoneNoiseSample9 = stoneNoise(&stoneNoiseP9);
            mottling = stoneNoiseSample9;
            stoneNoiseP10 = uv_5 * vec2<f32>(41f, 10f) + vec2(mottling * 2.3f) + seed_1;
            let stoneNoiseSample10 = stoneNoise(&stoneNoiseP10);
            wick = stoneNoiseSample10;
            stoneNoiseP11 = uv_5 * vec2<f32>(66f, 71f) + seed_1;
            let stoneNoiseSample11 = stoneNoise(&stoneNoiseP11);
            bloom = stoneNoiseSample11;
            hemDist = min(min(uv_5.x, 1f - uv_5.x), min(uv_5.y, 1f - uv_5.y));
            hem_1 = 1f - smoothstep(0.008f, 0.02f + fwidth(hemDist), hemDist);
            // Canvas is cut from long bolts. Only the overlapped, double-stitched
            // selvedges interrupt a width of fabric, with no transverse tile pattern.
            strips = uv_5.x * (4.1f + 0.75f * uv_5.y) - 0.42f * uv_5.y + 0.025f * (age - 0.5f);
            if (unnamed.uRigKind == 3f) {
                let uv5Value = floor(uv_5.y * 6f);
                strips = strips + 0.38f * (uv5Value - floor(uv5Value / 2f) * 2f);
            }
            seamDist = abs(fract(strips + 0.5f) - 0.5f);
            lap_2 = 1f - smoothstep(0.015f, 0.047f + fwidth(strips), seamDist);
            lap_2 = lap_2 * (1f - smoothstep(0.045f, 0.2f, fwidth(strips)));
            stoneHashP9 = vec2<f32>(floor(strips), unnamed.uClothSeed);
            let stoneHashSample9 = stoneHash(&stoneHashP9);
            stripTone = stoneHashSample9;
            let uv5Value2 = uv_5;
            stoneHashP10 = seed_1;
            let stoneHashSample10 = stoneHash(&stoneHashP10);
            stoneHashP11 = seed_1 + vec2(2f);
            let stoneHashSample11 = stoneHash(&stoneHashP11);
            // A hand-sewn tear: a wandering cut tapers away at both ends and
            // crosses the original weave. Worn fibres show through beside the seam.
            m = uv5Value2 - vec2<f32>(0.48f + 0.22f * (stoneHashSample10 - 0.5f), 0.37f + 0.24f * (stoneHashSample11 - 0.5f));
            tearLine = m.y + 0.37f * m.x + 0.017f * sin(24f * m.x) + 0.024f * (mottling - 0.5f);
            tearSpan = 1f - smoothstep(0.115f, 0.19f, abs(m.x));
            mend = tearSpan * (1f - smoothstep(0.001f, 0.004f + fwidth(tearLine), abs(tearLine)));
            twine = tearSpan * (1f - smoothstep(0.003f, 0.014f + fwidth(tearLine), abs(tearLine))) * smoothstep(0.18f, 0.73f,
                cos(m.x * 440f + tearLine * 220f));
            lengthwise = uv_5 * unnamed.uSailSize;
            // Scouring follows the warp. A wide, clean bolt reads as a single sheet
            // when its individual yarns fall below the projected pixel size.
            tow = lengthwise * vec2<f32>(17.3f, 1.8f) + seed_1 + vec2(0.34f * mottling);
            stoneNoiseP12 = tow;
            let stoneNoiseSample12 = stoneNoise(&stoneNoiseP12);
            nap = (stoneNoiseSample12 - 0.5f) * (1f - smoothstep(0.3f, 1.1f, fwidth(tow.x)));
            faded = 0.38f + 0.28f * age + 0.2f * wick;
            footStain = (1f - smoothstep(0.01f, 0.42f, uv_5.y)) * (0.32f + 0.68f * wick);
            // Salt and dirt wick along warp threads and accumulate in the sheltered
            // folded edges. Away from a join the flax keeps a more even body colour.
            seamDirt = 1f - smoothstep(0.02f, 0.38f, seamDist);
            grime = smoothstep(0.45f, 0.81f, 0.15f * (1f - age) + 0.26f * mottling + 0.59f * wick) * (0.41f + 0.36f * bloom)
                * (0.16f + 0.63f * seamDirt + 0.36f * footStain);
            ply = max(hem_1, lap_2 * 0.75f);
            alb_1 = unnamed.uCanvasColor * (0.76f + 0.15f * faded + 0.13f * (stripTone - 0.32f) + 0.09f * nap - 0.23f * grime
                - 0.24f * footStain);
            alb_1 = alb_1 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(1.035f, 1.005f, 0.955f), vec3(1f - faded));
            alb_1 = mix(alb_1, alb_1 * vec3<f32>(0.64f, 0.54f, 0.41f), vec3(grime * 0.54f + footStain * 0.34f));
            alb_1 = alb_1 * (1f - 0.13f * ply - 0.46f * mend);
            alb_1 = alb_1 + vec3<f32>(0.052f, 0.04f, 0.025f) * twine;
            // Two rows of handwork straddle each overlapped selvedge. Thread size
            // stays in metres, while its contrast disappears below a screen pixel.
            seamM = seamDist * unnamed.uSailSize.x / 4.45f;
            thread_1 = 1f - smoothstep(0.0015f, 0.0045f + 0.45f * fwidth(seamM), abs(seamM - 0.017f));
            stitchPhase = (lengthwise.y + 0.33f * lengthwise.x) / 0.039f;
            thread_1 = thread_1 * ((0.55f + 0.45f * cos(6.28318f * stitchPhase)) * (1f - smoothstep(0.29f, 0.88f,
                fwidth(stitchPhase))));
            alb_1 = alb_1 + unnamed.uCanvasColor * thread_1 * 0.22f;
            // Slubs disappear below pixel scale. Thin bleached areas transmit more
            // light; the rolled hem, doubled seams and damp foot stay dense in silhouette.
            weave = uv_5 * vec2<f32>(177f, 213f) + vec2<f32>(0.31f * mottling, 0.34f * wick);
            resolved_1 = vec2(1f) - smoothstep(vec2<f32>(0.17f, 0.17f), vec2<f32>(0.65f, 0.65f), fwidth(weave));
            weaveRib = dot(resolved_1, cos(weave * 6.28318f));
            alb_1 = alb_1 * (1f + 0.032f * weaveRib);
            gloss_1 = 3.5f;
            specK_1 = 0.016f;
            trans = (0.23f + 0.33f * faded + 0.05f * stripTone) * (1f - 0.67f * ply) * (1f - 0.6f * grime) * (1f - 0.58f
                * footStain) * (1f - 0.5f * unnamed.uWet);
            if (unnamed.uRigKind == 3f) {
                // Tanbark is sheltered under the sewn batten pockets. Their outer folds
                // and the thread that fixes them follow the six individual sail bays.
                toSpar = abs(fract(uv_5.y * 6f + 0.5f) - 0.5f) * unnamed.uSailSize.y / 6f;
                sleeve = 1f - smoothstep(0.045f, 0.083f, toSpar);
                alb_1 = mix(alb_1, alb_1 * vec3<f32>(0.72f, 0.6f, 0.5f), vec3(sleeve));
                trans = trans * (1f - 0.66f * sleeve);
            }
            corner_1 = min(uv_5.x, 1f - uv_5.x) * select(1f, 1.28f, (uv_5.y > 0.54f));
            diagonal = corner_1 + min(uv_5.y, 1f - uv_5.y) * 0.87f;
            aa_3 = max(0.001f, fwidth(diagonal));
            layers = 1f - smoothstep(0.135f - aa_3, 0.135f + aa_3, diagonal);
            layers = layers + (1f - smoothstep(0.074f - aa_3, 0.074f + aa_3, diagonal));
            welt = 1f - smoothstep(0.001f, 0.003f + aa_3, min(abs(diagonal - 0.129f), abs(diagonal - 0.068f)));
            alb_1 = alb_1 * (1f - 0.1f * layers + 0.06f * welt);
            trans = trans * (1f - 0.32f * layers);
            // The folded selvedge and the draw of the stitching cast a very shallow
            // shadow in raking light; the centre of a width of flax stays smooth.
            shoulder = 0.0024f * (1f - smoothstep(0.003f, 0.023f, seamM));
            pucker_1 = 0.0038f * exp(-seamM * 14f) * sin(lengthwise.y * 9f + 0.68f * sin(lengthwise.y * 2.7f + round(strips)));
            relief = (shoulder + pucker_1) * (1f - smoothstep(0.035f, 0.17f, fwidth(strips))) + 0.00034f * weaveRib;
        } else if (vM_1 == 26f) {
            stoneNoiseP14 = vUV_1 * 8.3f;
            let stoneNoiseSample14 = stoneNoise(&stoneNoiseP14);
            scale = stoneNoiseSample14;
            stoneNoiseP15 = vUV_1 * 64f + vec2(scale * 2f);
            let stoneNoiseSample15 = stoneNoise(&stoneNoiseP15);
            pitting = stoneNoiseSample15;
            stoneNoiseP16 = vUV_1 * 22f + vec2(scale * 1.6f);
            let stoneNoiseSample16 = stoneNoise(&stoneNoiseP16);
            hammer = stoneNoiseSample16;
            rust = smoothstep(0.49f, 0.79f, 0.69f * scale + 0.31f * pitting);
            alb_1 = mix(vC_1 * vec3<f32>(0.92f, 0.96f, 1.02f), vec3<f32>(0.116f, 0.054f, 0.026f), vec3(0.72f * rust)) * (0.72f
                + 0.34f * pitting + 0.1f * (hammer - 0.5f));
            metalRelief = (0.0014f * hammer - 0.0009f * pitting) * (1f - smoothstep(0.2f, 0.6f, fwidth(vUV_1.x) * 64f));
            dx = dpdx(vW_1);
            dy = dpdy(vW_1);
            tx = cross(dy, N_2);
            ty = cross(N_2, dx);
            det_1 = dot(dx, tx);
            N_2 = normalize(N_2 - (tx * dpdx(metalRelief) + ty * dpdy(metalRelief)) * sign(det_1) / vec3(max(abs(det_1),
                0.00001f)));
            ironFr = 0.06f + 0.44f * pow(1f - clamp(dot(N_2, V_2), 0f, 1f), 3.8f);
            skyProbeUVD = reflect(-V_2, N_2);
            let skyProbeUVSample = skyProbeUV(&skyProbeUVD);
            let rustValue = rust;
            skyRadianceAtUv = skyProbeUVSample;
            skyRadianceAtLod = mix(1.7f, 3.8f, rustValue);
            let skyRadianceAtSample = skyRadianceAt(&skyRadianceAtUv, &skyRadianceAtLod);
            emit = emit + skyRadianceAtSample * ironFr * (1f - 0.84f * rust);
            gloss_1 = mix(72f, 14f, rust);
            specK_1 = mix(0.36f, 0.038f, rust);
        } else if (vM_1 == 24f) || (vM_1 == 25f) {
            uv_6 = vUV_1;
            stoneNoiseP17 = uv_6 * vec2<f32>(0.33f, 1.58f);
            let stoneNoiseSample17 = stoneNoise(&stoneNoiseP17);
            // Raised latewood follows the growth rings around knots in worn oak.
            sweep = stoneNoiseSample17;
            stoneNoiseP18 = vec2<f32>(uv_6.x * 0.94f, uv_6.y * 21f + 2.6f * sweep);
            let stoneNoiseSample18 = stoneNoise(&stoneNoiseP18);
            rings = stoneNoiseSample18;
            stoneNoiseP19 = uv_6 * vec2<f32>(3.7f, 83f) + vec2<f32>(rings, 2.9f * rings);
            let stoneNoiseSample19 = stoneNoise(&stoneNoiseP19);
            pores = stoneNoiseSample19;
            fibres = 1f - smoothstep(0.23f, 0.84f, fwidth(uv_6.y) * 83f);
            exposed = smoothstep(0.34f, 0.8f, 0.51f * sweep + 0.33f * rings + 0.16f * pores);
            face_2 = smoothstep(0.01f, 0.05f, vC_1.x);
            pitch = vC_1 * vec3<f32>(0.57f, 0.64f, 0.66f);
            greyOak = vec3<f32>(0.121f, 0.126f, 0.121f) * (0.78f + 0.23f * sweep + 0.15f * rings);
            alb_1 = mix(pitch, greyOak, vec3(exposed * (0.31f + 0.55f * face_2)));
            split_2 = 1f - smoothstep(0.02f, 0.125f, abs(pores - 0.36f));
            alb_1 = alb_1 * (1f - 0.29f * split_2 * exposed * fibres);
            stoneNoiseP20 = uv_6 * vec2<f32>(8.1f, 0.69f) + vec2(0.55f * sweep);
            let stoneNoiseSample20 = stoneNoise(&stoneNoiseP20);
            run_1 = stoneNoiseSample20;
            hullMoistureUv = uv_6;
            hullMoistureGrain = rings;
            let hullMoistureSample = hullMoisture(&hullMoistureUv, &hullMoistureGrain);
            moisture = hullMoistureSample;
            wash = moisture.x;
            film_2 = moisture.y * (0.84f + 0.16f * (1f - exposed));
            salt = (1f - smoothstep(0.075f, 0.42f, abs(uv_6.y - 0.21f + 0.21f * sweep))) * smoothstep(0.48f, 0.69f,
                run_1) * exposed;
            alb_1 = mix(alb_1, vec3<f32>(0.206f, 0.2f, 0.166f), vec3(salt * 0.46f * (1f - wash)));
            // The shooting hull has a rough, pale boot-top. Shells sit in patches
            // on the old immersed timber, revealed as the ship climbs out of a wave.
            boot = uv_6.y + 0.29f * (sweep - 0.5f) + 0.13f * (pores - 0.5f);
            stoneNoiseP21 = uv_6 * vec2<f32>(2.7f, 3.4f) + vec2(0.81f * sweep);
            let stoneNoiseSample21 = stoneNoise(&stoneNoiseP21);
            crust = stoneNoiseSample21;
            stoneNoiseP22 = uv_6 * vec2<f32>(15.7f, 17.3f) + vec2(1.7f * crust);
            let stoneNoiseSample22 = stoneNoise(&stoneNoiseP22);
            speck = stoneNoiseSample22;
            colony = smoothstep(-1.12f, -0.64f, boot) * (1f - smoothstep(-0.19f, 0.11f, boot)) * smoothstep(0.31f, 0.7f,
                0.57f * crust + 0.34f * speck + 0.09f * rings);
            // Rough joints run through detached blocks on the same bedding plane.
            // The sunlit fracture shows lighter grains inside the darker rind.
            bed = uv_6 * vec2<f32>(24f, 30f);
            cell_2 = floor(bed);
            stoneHashP12 = cell_2;
            let stoneHashSample12 = stoneHash(&stoneHashP12);
            stoneHashP13 = cell_2 + vec2(4.7f);
            let stoneHashSample13 = stoneHash(&stoneHashP13);
            centre_3 = vec2(0.26f) + vec2<f32>(stoneHashSample12, stoneHashSample13) * 0.48f;
            shellDist = length(fract(bed) - centre_3);
            fine = 1f - smoothstep(0.23f, 0.69f, max(fwidth(bed.x), fwidth(bed.y)));
            shell = (1f - smoothstep(0.05f, 0.24f, shellDist)) * 0.8f - smoothstep(0f, 0.08f, 0.1f - shellDist) * 0.6f;
            chalk = mix(vec3<f32>(0.09f, 0.09f, 0.058f), vec3<f32>(0.3f, 0.285f, 0.218f), vec3(0.39f + 0.33f * pores
                + shell * fine * 0.3f));
            alb_1 = mix(alb_1, chalk, vec3(0.87f * colony));
            alb_1 = alb_1 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.49f, 0.53f, 0.57f), vec3(max(wash, 0.69f * film_2)));
            relief_2 = 0.0047f * rings + 0.0021f * pores * fibres - 0.0026f * split_2 * fibres + 0.006f * shell * fine
                * colony + moisture.z;
            dx_1 = dpdx(vW_1);
            dy_1 = dpdy(vW_1);
            tx_1 = cross(dy_1, N_2);
            ty_1 = cross(N_2, dx_1);
            det_2 = dot(dx_1, tx_1);
            N_2 = normalize(N_2 - (tx_1 * dpdx(relief_2) + ty_1 * dpdy(relief_2)) * sign(det_2) * (1f - 0.46f * film_2)
                / vec3(max(abs(det_2), 0.00001f)));
            gloss_1 = mix(12f, 77f, film_2);
            specK_1 = mix(0.014f, 0.52f, film_2);
            hullFilm = film_2;
        } else if (vM_1 == 35f) {
            // Three hemp strands turn around a standing line. At sailing distance
            // their ridges merge into the diffuse colour of the tarred fibres.
            turn = 3f * vC_1.x + vC_1.y;
            twist = cos(6.2831855f * turn) * (1f - smoothstep(0.16f, 0.53f, fwidth(turn))) * step(0f, vC_1.x);
            alb_1 = vec3<f32>(0.8439f, 0.7395f, 0.5916f) * vC_1.z * (1f + 0.23f * twist);
            gloss_1 = 8f;
            specK_1 = 0.009f;
        } else if (vM_1 == 34f) {
            // Use a longitudinal cut through the timber. Grain continues around the
            // round spar, with only a slow turn along its height as the tree grew.
            h = dot(vW_1 - unnamed.uModel[3].xyz, unnamed.uModel[1].xyz);
            section = vUV_1 * mat2x2<f32>(vec2<f32>(0.93f, 0.37f), vec2<f32>(-0.37f, 0.93f));
            stoneNoiseP23 = section * 4.2f + vec2<f32>(0.52f, -0.25f) * h;
            let stoneNoiseSample23 = stoneNoise(&stoneNoiseP23);
            sweep_1 = stoneNoiseSample23;
            stoneNoiseP24 = section * 41f + vec2<f32>(0.95f, 0.57f) * h + vec2(2.3f * sweep_1);
            let stoneNoiseSample24 = stoneNoise(&stoneNoiseP24);
            fibre_1 = stoneNoiseSample24;
            split_3 = 1f - smoothstep(0.01f, 0.084f, abs(fibre_1 - 0.33f));
            fine_1 = 1f - smoothstep(0.22f, 0.75f, 41f * max(fwidth(section.x), fwidth(section.y)));
            bare = smoothstep(0.38f, 0.77f, 0.61f * sweep_1 + 0.39f * fibre_1);
            alb_1 = mix(vC_1 * vec3<f32>(0.64f, 0.69f, 0.71f), vec3<f32>(0.237f, 0.201f, 0.147f), vec3(bare * 0.84f));
            alb_1 = alb_1 * (1f - 0.29f * split_3 * fine_1);
            gloss_1 = 10f;
            specK_1 = 0.012f;
        } else if (vM_1 == 31f) {
            uv_7 = vUV_1;
            plank = floor(uv_7.x / 0.28f);
            let uv70uValue = uv_7.x;
            // A spray follows the woody bough. Three tapered fans leave gaps
            // between twigs and thin towards the salt-exposed tip.
            side = uv70uValue - floor(uv70uValue / 0.28f) * 0.28f;
            let plankValue = plank;
            phase = (plankValue - floor(plankValue / 4f) * 4f) * 1.21f;
            let uv7Value = uv_7.y + phase;
            butt = uv7Value - floor(uv7Value / 4.84f) * 4.84f;
            piece_1 = floor((uv_7.y + phase) / 4.84f);
            stoneHashP14 = vec2<f32>(plank, piece_1);
            let stoneHashSample14 = stoneHash(&stoneHashP14);
            stock_1 = stoneHashSample14;
            stoneNoiseP25 = uv_7 * vec2<f32>(6f, 0.78f) + vec2(stock_1 * 2f);
            let stoneNoiseSample25 = stoneNoise(&stoneNoiseP25);
            sweep_2 = stoneNoiseSample25;
            stoneNoiseP26 = uv_7 * vec2<f32>(86f, 3f) + vec2<f32>(2.2f * sweep_2, stock_1);
            let stoneNoiseSample26 = stoneNoise(&stoneNoiseP26);
            grain_3 = stoneNoiseSample26;
            stoneNoiseP27 = uv_7 * vec2<f32>(210f, 9f) + vec2<f32>(3.1f * grain_3, stock_1 * 5f);
            let stoneNoiseSample27 = stoneNoise(&stoneNoiseP27);
            finePore = stoneNoiseSample27;
            seam_2 = min(min(side, 0.28f - side), min(butt, 4.84f - butt));
            aa_4 = max(0.001f, fwidth(uv_7.x) + fwidth(uv_7.y) * 0.18f);
            oakum = (1f - smoothstep(0.002f, 0.0065f + aa_4, seam_2)) * 0.0085f / (0.0085f + aa_4);
            bevel = smoothstep(0.003f, 0.02f, seam_2) * (1f - smoothstep(0.02f, 0.042f, seam_2));
            seamAO = 1f - 0.22f * exp(-seam_2 / 0.016f);
            plugs = vec2<f32>(min(side, 0.28f - side) - 0.058f, min(butt, 4.84f - butt) - 0.079f);
            plug = 1f - smoothstep(0.009f, 0.014f + min(0.004f, aa_4), length(plugs));
            plug = plug * (1f - smoothstep(0.01f, 0.045f, aa_4));
            // Overlapping scaffold limbs carry crowns at different heights. Small
            // gaps below outer branches expose sky, grass, or a tree behind them.
            crown = sin(3.14159f * clamp(side / 0.28f, 0f, 1f));
            warmOak = mix(vC_1 * vec3<f32>(1.06f, 0.97f, 0.86f), vC_1 * vec3<f32>(0.92f, 1f, 1.06f)
                + vec3<f32>(0.032f, 0.03f, 0.025f), vec3(0.45f + 0.35f * sweep_2));
            alb_1 = warmOak * (0.62f + 0.32f * stock_1 + 0.24f * sweep_2 + 0.18f * grain_3 + 0.08f * (finePore
                - 0.5f)) * seamAO * (1f - 0.32f * plug);
            alb_1 = mix(alb_1, vec3<f32>(0.022f, 0.021f, 0.019f), vec3(oakum));
            // Rain pools into shallow plank hollows; even dry decks keep a subtle salt-burnished
            // satin sheen and faint damp spray patches along the waterways.
            puddle = unnamed.uWet * smoothstep(0.26f, 0.76f, 0.54f * sweep_2 + 0.26f * (1f - stock_1) + 0.2f
                * grain_3);
            dampSpray = (1f - unnamed.uWet) * smoothstep(0.6f, 0.9f, 0.58f * sweep_2 + 0.26f * (1f - stock_1)
                + 0.16f * grain_3) * 0.26f;
            film_3 = clamp(max(puddle, dampSpray), 0f, 1f) * (1f - 0.85f * oakum);
            alb_1 = alb_1 * (1f - 0.42f * puddle - 0.12f * dampSpray);
            res = 1f - smoothstep(0.012f, 0.065f, aa_4);
            relief = (0.0014f * grain_3 + 0.0007f * finePore + 0.0009f * crown + 0.001f * bevel - 0.0032f
                * oakum - 0.0012f * plug) * res * (1f - 0.58f * puddle);
            timberFilm = max(film_3, 0.18f * (1f - oakum) * (1f - 0.45f * unnamed.uWet));
            gloss_1 = mix(mix(20f, 32f, crown * (1f - oakum)), 112f, puddle);
            specK_1 = mix(mix(0.048f, 0.092f, bevel + 0.5f * crown) * (1f - 0.85f * oakum), 0.34f, puddle);
        } else if rubbedOak {
            stoneNoiseP28 = vUV_1 * vec2<f32>(2f, 6f);
            let stoneNoiseSample28 = stoneNoise(&stoneNoiseP28);
            // Hands burnish the rim and handles. Their turned profile supplies the
            // normal; fine growth rings only tint the surface where a pixel resolves them.
            bend = stoneNoiseSample28;
            rings_1 = vUV_1.y * 18f + 0.65f * bend;
            resolved_2 = 1f - smoothstep(0.16f, 0.5f, fwidth(rings_1));
            alb_1 = alb_1 * (0.95f + 0.13f * (bend - 0.5f) + 0.052f * cos(6.2831855f * rings_1) * resolved_2);
            timberFilm = 0.11f + 0.26f * unnamed.uWet;
            gloss_1 = 36f;
            specK_1 = 0.088f;
        } else if ((((vM_1 == 5f) || (vM_1 == 15f)) || (vM_1 == 17f)) || (vM_1 == 18f)) || (vM_1 == 46f) {
            shell_1 = (vM_1 == 17f) || (vM_1 == 18f);
            stoneNoiseP29 = vUV_1 * vec2<f32>(0.94f, 3.1f);
            let stoneNoiseSample29 = stoneNoise(&stoneNoiseP29);
            bend_1 = stoneNoiseSample29;
            poreUV = vUV_1 * vec2<f32>(4.1f, 70f) + vec2(2.6f * bend_1);
            fine_2 = 1f - smoothstep(0.15f, 0.65f, max(fwidth(poreUV.x), fwidth(poreUV.y)));
            stoneNoiseP30 = poreUV;
            let stoneNoiseSample30 = stoneNoise(&stoneNoiseP30);
            pores_1 = mix(0.5f, stoneNoiseSample30, fine_2);
            cut_2 = vUV_1 * vec2<f32>(0.74f, 3.9f);
            cell_3 = floor(cut_2);
            stoneHashP15 = cell_3;
            let stoneHashSample15 = stoneHash(&stoneHashP15);
            stoneHashP16 = cell_3 + vec2(7.3f);
            let stoneHashSample16 = stoneHash(&stoneHashP16);
            knotAt = vec2(0.2f) + vec2<f32>(stoneHashSample15, stoneHashSample16) * 0.6f;
            offset = (fract(cut_2) - knotAt) * vec2<f32>(4.5f, 3.1f);
            let offsetValue = offset;
            let offsetValue2 = offset;
            stoneHashP17 = cell_3 + vec2(28f);
            let stoneHashSample17 = stoneHash(&stoneHashP17);
            knot = exp(-4f * dot(offsetValue, offsetValue2)) * smoothstep(0.28f, 0.71f, stoneHashSample17);
            stoneNoiseP31 = vUV_1 * vec2<f32>(1.1f, 23f) + vec2<f32>(0f, 4.3f * bend_1 + 1.3f * knot);
            let stoneNoiseSample31 = stoneNoise(&stoneNoiseP31);
            grain_4 = stoneNoiseSample31;
            linePhase = vUV_1.y * 59f + grain_4 * 0.9f + bend_1 * 0.7f;
            fibres_1 = 1f - smoothstep(0.14f, 0.52f, fwidth(linePhase));
            lines = sin(6.283f * linePhase) * fibres_1;
            stoneNoiseP32 = vUV_1 * vec2<f32>(2.6f, 8.5f) + vec2(1.2f * grain_4);
            let stoneNoiseSample32 = stoneNoise(&stoneNoiseP32);
            salt_1 = stoneNoiseSample32;
            if shell_1 {
                hullMoistureUv2 = vUV_1;
                hullMoistureGrain2 = grain_4;
                let hullMoistureSample2 = hullMoisture(&hullMoistureUv2, &hullMoistureGrain2);
                local_7 = hullMoistureSample2;
            } else {
                local_7 = vec3<f32>(0f, 0f, 0f);
            }
            moisture_1 = local_7;
            wet_1 = moisture_1.x;
            bleached = smoothstep(0.4f, 0.75f, 0.72f * salt_1 + 0.28f * grain_4) * (1f - wet_1);
            // Caulking and pitch-soaked strakes keep their dark core even when salt
            // has silvered the exposed oak immediately beside them.
            bareTimber = smoothstep(0.048f, 0.218f, max(alb_1.x, alb_1.y));
            alb_1 = mix(alb_1, vec3<f32>(0.33f, 0.301f, 0.246f), vec3(bleached * (0.038f + 0.27f
                * bareTimber)));
            sweep_3 = vUV_1.y * 19f + 1.15f * bend_1 + 0.59f * grain_4 + 1.7f * knot;
            resolved_3 = 1f - smoothstep(0.19f, 0.51f, fwidth(sweep_3));
            latewood = smoothstep(0.44f, 0.95f, cos(6.283f * sweep_3)) * resolved_3;
            // Unresolved pores merge into the board tone. Grain on planed joinery is
            // shallower than the drawknife marks on the exterior hull.
            check = (1f - smoothstep(0.026f, 0.092f, abs(pores_1 - 0.34f))) * fine_2;
            alb_1 = mix(alb_1 * vec3<f32>(1.08f, 0.97f, 0.87f), alb_1, vec3(0.5f + 0.5f * grain_4));
            grainShade = mix(0.81f + 0.21f * grain_4 + 0.12f * pores_1 + 0.024f * lines - 0.16f * knot
                - 0.088f * latewood - 0.12f * check, 0.64f + 0.46f * grain_4 + 0.22f * pores_1 + 0.068f
                * lines - 0.26f * knot - 0.2f * latewood - 0.32f * check, select(0f, 1f, shell_1));
            alb_1 = alb_1 * (mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.4f, 0.46f, 0.52f), vec3(wet_1))
                * grainShade);
            relief = (0.00084f * latewood + 0.00145f * grain_4 + 0.00042f * pores_1 - 0.00068f * check)
                * resolved_3 * select(0.63f, 1f, shell_1);
            if shell_1 {
                // The drawknife leaves overlapping shallow scoops. Salt first picks
                // out their exposed lips, while deeper runnels darken under a wash.
                tool = vec2<f32>(vUV_1.x * 3.8f + 0.56f * bend_1, vUV_1.y * 14f + 1.6f * bend_1
                    + 0.6f * grain_4);
                stoneNoiseP33 = tool;
                let stoneNoiseSample33 = stoneNoise(&stoneNoiseP33);
                hollow = stoneNoiseSample33;
                lip_1 = smoothstep(0.5f, 0.7f, hollow) * (1f - smoothstep(0.7f, 0.82f, hollow));
                reach_3 = 1f - smoothstep(0.22f, 0.68f, max(fwidth(tool.x), fwidth(tool.y)));
                wear_1 = lip_1 * reach_3 * smoothstep(0.32f, 0.73f, salt_1) * (0.93f - 0.76f * wet_1);
                alb_1 = mix(alb_1, vec3<f32>(0.235f, 0.178f, 0.126f) * (0.71f + 0.4f * grain_4),
                    vec3(0.4f * wear_1));
                relief = relief + reach_3 * (0.0014f * lip_1 - 0.0037f * hollow);
            }
            // Hand-rubbed marine spar oil on deck/cabin joinery catches satin sky sheen;
            // rain deepens the timber and pools into glossy puddles.
            rainPool = unnamed.uWet * smoothstep(0.16f, 0.72f, 0.48f * pores_1 + 0.32f * grain_4 + 0.2f
                * (1f - salt_1));
            if (vM_1 == 15f) {
                local_8 = smoothstep(0.015f, 0.44f, vWash_1.y);
            } else {
                local_8 = 0f;
            }
            deckFilm = local_8;
            pooling = max(rainPool, deckFilm);
            if shell_1 {
                local_9 = 0f;
            } else {
                local_9 = 0.3f * (1f - 0.45f * bleached) * (0.62f + 0.38f * max(0f, N_2.y));
            }
            satinOil = local_9;
            timberFilm = max(pooling, satinOil);
            if shell_1 {
                hullFilm = moisture_1.y;
                timberFilm = 0f;
                relief = relief * (1f - 0.54f * hullFilm) + moisture_1.z;
                gloss_1 = mix(10f, 72f, hullFilm);
                specK_1 = mix(0.039f, 0.48f, hullFilm);
            } else {
                if (vM_1 == 15f) {
                    local_10 = max(0f, vWash_1.x);
                } else {
                    local_10 = 0f;
                }
                if (deckFilm>0f) {
                    let suds = deckSuds(vUV_1, deckFilm);
                    alb_1 = mix(alb_1,vec3(.72f,.8f,.78f),vec3(suds*.68f));
                }
                deckWood = local_10;
                alb_1 = alb_1 * ((1f - 0.26f * pooling) * (1f - 0.36f * deckWood));
                relief = relief * (1f - 0.48f * pooling);
                gloss_1 = mix(32f, 118f, pooling);
                specK_1 = mix(0.086f * (1f - 0.26f * bleached), 0.44f, pooling);
            }
        } else if (vM_1 == 40f) {
            stoneNoiseP34 = vUV_1 * vec2<f32>(2.5f, 8f);
            let stoneNoiseSample34 = stoneNoise(&stoneNoiseP34);
            // Rubbed wood retains broad longitudinal grain and a soft satin sheen.
            flow = stoneNoiseSample34;
            ring = vUV_1.y * 28f + 1.2f * flow;
            resolved_4 = 1f - smoothstep(0.16f, 0.55f, fwidth(ring));
            grain_5 = cos(6.283f * ring) * resolved_4;
            alb_1 = alb_1 * (0.88f + 0.26f * flow + 0.055f * grain_5);
            if (dot(N_2, unnamed.uModel[1].xyz) > 0.72f) {
                at = vUV_1.yx;
                tableContactP = at;
                tableContactCentre = vec2<f32>(-0.81f, -2.62f);
                tableContactSize = vec2<f32>(0.14f, 0.14f);
                let tableContactSample = tableContact(&tableContactP, &tableContactCentre,
                    &tableContactSize);
                lamp = tableContactSample;
                tableContactP2 = at;
                tableContactCentre2 = vec2<f32>(-0.5f, -2.72f);
                tableContactSize2 = vec2<f32>(0.05f, 0.13f);
                let tableContactSample2 = tableContact(&tableContactP2, &tableContactCentre2,
                    &tableContactSize2);
                stand = tableContactSample2;
                tableContactP3 = at;
                tableContactCentre3 = vec2<f32>(-0.8f, -2.9f);
                tableContactSize3 = vec2<f32>(0.067f, 0.067f);
                let tableContactSample3 = tableContact(&tableContactP3, &tableContactCentre3,
                    &tableContactSize3);
                cup = tableContactSample3;
                tableContactP4 = at;
                tableContactCentre4 = vec2<f32>(-0.523f, -3.03f);
                tableContactSize4 = vec2<f32>(0.15f, 0.12f);
                let tableContactSample4 = tableContact(&tableContactP4, &tableContactCentre4,
                    &tableContactSize4);
                book = tableContactSample4;
                alb_1 = alb_1 * (1f - 0.22f * max(max(lamp, stand), max(cup, book)));
            }
            relief = 0.00038f * flow + 0.00014f * grain_5;
            gloss_1 = 30f;
            specK_1 = 0.063f;
            timberFilm = 0.12f;
        } else if (vM_1 == 41f) {
            stoneNoiseP35 = vUV_1 * 19f;
            let stoneNoiseSample35 = stoneNoise(&stoneNoiseP35);
            oxide = stoneNoiseSample35;
            polish = smoothstep(0.29f, 0.79f, oxide);
            alb_1 = alb_1 * mix(vec3<f32>(0.69f, 0.74f, 0.7f), vec3<f32>(1.13f, 1.06f, 0.92f),
                vec3(polish));
            grazing_1 = pow(1f - clamp(dot(N_2, V_2), 0f, 1f), 4f);
            skyProbeUVD2 = reflect(-V_2, N_2);
            let skyProbeUVSample2 = skyProbeUV(&skyProbeUVD2);
            let polishValue = polish;
            skyRadianceAtUv2 = skyProbeUVSample2;
            skyRadianceAtLod2 = mix(3.3f, 2f, polishValue);
            let skyRadianceAtSample2 = skyRadianceAt(&skyRadianceAtUv2, &skyRadianceAtLod2);
            reflected_1 = skyRadianceAtSample2;
            emit = emit + reflected_1 * vec3<f32>(0.53f, 0.34f, 0.16f) * (0.022f + 0.15f
                * grazing_1);
            gloss_1 = mix(20f, 56f, polish);
            specK_1 = mix(0.054f, 0.15f, polish);
        } else if (vM_1 == 42f) {
            pebble = vUV_1 * 178f;
            detail = 1f - smoothstep(0.16f, 0.67f, max(fwidth(pebble.x), fwidth(pebble.y)));
            stoneNoiseP36 = vUV_1 * 19f;
            let stoneNoiseSample36 = stoneNoise(&stoneNoiseP36);
            wear_2 = stoneNoiseSample36;
            let wear2Value = wear_2;
            stoneNoiseP37 = pebble;
            let stoneNoiseSample37 = stoneNoise(&stoneNoiseP37);
            alb_1 = alb_1 * (0.8f + 0.3f * wear2Value + 0.095f * (stoneNoiseSample37
                - 0.5f) * detail);
            gloss_1 = mix(12f, 30f, wear_2);
            specK_1 = 0.028f + 0.026f * wear_2;
        } else if (vM_1 == 43f) {
            fr = 0.018f + 0.31f * pow(1f - clamp(dot(N_2, V_2), 0f, 1f), 4f);
            skyProbeUVD3 = reflect(-V_2, N_2);
            let skyProbeUVSample3 = skyProbeUV(&skyProbeUVD3);
            skyRadianceAtUv3 = skyProbeUVSample3;
            skyRadianceAtLod3 = 1.3f;
            let skyRadianceAtSample3 = skyRadianceAt(&skyRadianceAtUv3, &skyRadianceAtLod3);
            reflected_2 = skyRadianceAtSample3;
            alb_1 = alb_1 * 0.5f;
            emit = emit + reflected_2 * vec3<f32>(0.67f, 0.85f, 1f) * fr;
            gloss_1 = 72f;
            specK_1 = 0.28f;
        } else if (vM_1 == 22f) {
            loom_1 = vUV_1 + vec2<f32>(sin(vUV_1.y * 9f), sin(vUV_1.x * 11f))
                * 0.004f;
            cell_4 = loom_1 * vec2<f32>(32f, 38f);
            ij = floor(cell_4);
            rib = abs(fract(cell_4) - vec2(0.5f)) * 2f;
            let ijValue = ij.x + ij.y;
            pick = step(2f, ijValue - floor(ijValue / 4f) * 4f);
            crown_1 = mix(1f - pow(rib.x, 3f), 1f - pow(rib.y, 3f), pick);
            visible_1 = 1f - smoothstep(0.16f, 0.62f, max(fwidth(cell_4.x),
                fwidth(cell_4.y)));
            stoneHashP18 = vec2<f32>(ij.x, 2f);
            let stoneHashSample18 = stoneHash(&stoneHashP18);
            stoneHashP19 = vec2<f32>(5f, ij.y);
            let stoneHashSample19 = stoneHash(&stoneHashP19);
            strand = mix(stoneHashSample18, stoneHashSample19, pick);
            stoneNoiseP38 = loom_1 * vec2<f32>(2.4f, 3.3f);
            let stoneNoiseSample38 = stoneNoise(&stoneNoiseP38);
            stoneNoiseP39 = loom_1 * vec2<f32>(6.1f, 2.2f);
            let stoneNoiseSample39 = stoneNoise(&stoneNoiseP39);
            aged = stoneNoiseSample38 * 0.61f + stoneNoiseSample39 * 0.39f;
            grain_6 = mix(sin(cell_4.x * 16f + cell_4.y * 0.32f),
                sin(cell_4.y * 15f + cell_4.x * 0.28f), pick);
            fibre_2 = grain_6 * (1f - smoothstep(0.08f, 0.32f,
                max(fwidth(cell_4.x), fwidth(cell_4.y))));
            alb_1 = mix(vec3<f32>(0.095f, 0.054f, 0.022f), vec3<f32>(0.355f,
                0.252f, 0.132f), vec3(aged + 0.18f * vC_1.z));
            alb_1 = alb_1 * (1f + visible_1 * (0.27f * (crown_1 - 0.68f) + 0.18f
                * (strand - 0.5f)) + 0.037f * fibre_2);
            relief = 0.0016f * (crown_1 - 0.68f) * visible_1;
            timberFilm = max(unnamed.uWet * 0.45f, 0.16f * crown_1);
            gloss_1 = mix(10f, 42f, crown_1);
            specK_1 = mix(0.026f, 0.14f, crown_1);
        } else if (vM_1 == 19.25f) {
            uv_8 = vUV_1;
            threads = uv_8 * vec2<f32>(127f, 151f);
            visible_2 = vec2(1f) - smoothstep(vec2<f32>(0.16f, 0.16f),
                vec2<f32>(0.46f, 0.46f), fwidth(threads));
            stoneNoiseP40 = uv_8 * vec2<f32>(1.5f, 2.2f);
            let stoneNoiseSample40 = stoneNoise(&stoneNoiseP40);
            fade = stoneNoiseSample40;
            stoneNoiseP41 = uv_8 * vec2<f32>(16f, 4f);
            let stoneNoiseSample41 = stoneNoise(&stoneNoiseP41);
            nap_1 = stoneNoiseSample41;
            wale = dot(visible_2, cos(threads * 6.283f + vec2<f32>(3f * nap_1,
                2f * fade)));
            join_1 = abs(fract(uv_8.x / 0.54f + 0.24f) - 0.5f) * 0.54f;
            folded = (1f - smoothstep(0.004f, 0.01f + fwidth(uv_8.x),
                join_1)) * (1f - smoothstep(0.012f, 0.09f, fwidth(uv_8.x)));
            alb_1 = alb_1 * (0.89f + 0.14f * fade + 0.068f * nap_1 - 0.047f
                * folded + 0.015f * wale - 0.075f * unnamed.uWet);
            gloss_1 = 8f;
            specK_1 = 0.011f;
            trans = 0.13f * (1f - 0.6f * unnamed.uWet);
        } else if (vM_1 == 21f) {
            stoneNoiseP42 = vUV_1 * vec2<f32>(118f, 95f);
            let stoneNoiseSample42 = stoneNoise(&stoneNoiseP42);
            stoneNoiseP43 = vUV_1 * 43f;
            let stoneNoiseSample43 = stoneNoise(&stoneNoiseP43);
            shade = stoneNoiseSample42 * 0.55f + stoneNoiseSample43 * 0.45f;
            alb_1 = alb_1 * (0.88f + 0.18f * shade);
            gloss_1 = 13f;
            specK_1 = 0.019f;
        } else if (vM_1 == 19f) {
            stoneNoiseP44 = vUV_1 * vec2<f32>(18f, 11f);
            let stoneNoiseSample44 = stoneNoise(&stoneNoiseP44);
            nap_2 = stoneNoiseSample44;
            stoneNoiseP45 = vUV_1 * vec2<f32>(39f, 22f) + vec2(nap_2);
            let stoneNoiseSample45 = stoneNoise(&stoneNoiseP45);
            wear_3 = stoneNoiseSample45;
            stoneNoiseP46 = vUV_1 * vec2<f32>(95f, 7f) + vec2(0.9f * nap_2);
            let stoneNoiseSample46 = stoneNoise(&stoneNoiseP46);
            streak = stoneNoiseSample46;
            thread_2 = vUV_1 * vec2<f32>(273f, 352f);
            detail_1 = vec2(1f) - smoothstep(vec2<f32>(0.18f, 0.18f),
                vec2<f32>(0.6f, 0.6f), fwidth(thread_2));
            raised = smoothstep(0.37f, 0.78f, 0.51f * nap_2 + 0.36f
                * wear_3 + 0.13f * streak);
            threads_1 = cos(thread_2 * 6.283f + vec2<f32>(2.7f * streak
                + wear_3, 3.4f * wear_3 - nap_2));
            weave_1 = dot(detail_1, threads_1) * (0.4f + 0.55f * wear_3);
            alb_1 = alb_1 * (0.55f + 0.65f * raised + 0.22f * wear_3
                + 0.055f * weave_1);
            alb_1 = mix(alb_1, vec3<f32>(0.155f, 0.139f, 0.099f),
                vec3(0.14f * raised * streak));
            relief = (0.0011f * wear_3 + 0.0006f * streak) * (1f
                - smoothstep(0.2f, 0.55f, fwidth(vUV_1.y) * 47f))
                + 0.000042f * weave_1;
            gloss_1 = 7f + 6f * wear_3;
            specK_1 = 0.01f + 0.012f * raised;
        } else if (vM_1 > 1.5f) && (vM_1 < 2.5f) {
            stoneNoiseP47 = vW_1.xz * 16f + vec2(vW_1.y * 11f);
            let stoneNoiseSample47 = stoneNoise(&stoneNoiseP47);
            patina_1 = stoneNoiseSample47;
            metalness = smoothstep(0.05f, 0.24f, max(alb_1.x,
                max(alb_1.y, alb_1.z)));
            alb_1 = alb_1 * (0.86f + 0.26f * patina_1);
            hwFr = 0.05f + 0.38f * pow(1f - clamp(dot(N_2, V_2),
                0f, 1f), 3.6f);
            skyProbeUVD4 = reflect(-V_2, N_2);
            let skyProbeUVSample4 = skyProbeUV(&skyProbeUVD4);
            skyRadianceAtUv4 = skyProbeUVSample4;
            skyRadianceAtLod4 = 2f;
            let skyRadianceAtSample4 = skyRadianceAt(&skyRadianceAtUv4, &skyRadianceAtLod4);
            emit = emit + skyRadianceAtSample4 * hwFr * metalness
                * (0.65f + 0.35f * patina_1);
            gloss_1 = mix(26f, 68f, metalness);
            specK_1 = mix(0.14f, 0.44f, metalness);
        } else if (vM_1 == 30f) {
            uv_9 = vUV_1;
            stoneNoiseP48 = uv_9 * 4.7f;
            let stoneNoiseSample48 = stoneNoise(&stoneNoiseP48);
            patchiness = stoneNoiseSample48;
            stoneNoiseP49 = uv_9 * vec2<f32>(63f, 5.6f)
                + vec2<f32>(2.6f * patchiness, 0f);
            let stoneNoiseSample49 = stoneNoise(&stoneNoiseP49);
            fibre_3 = stoneNoiseSample49;
            stoneNoiseP50 = uv_9 * vec2<f32>(17f, 24f) + vec2(0.92f * fibre_3);
            let stoneNoiseSample50 = stoneNoise(&stoneNoiseP50);
            facet = stoneNoiseSample50;
            bare_1 = smoothstep(0.36f, 0.78f, 0.52f * patchiness + 0.32f * fibre_3 + 0.16f * facet);
            incised = (1f - smoothstep(0.12f, 0.29f, fibre_3))
                * (1f - smoothstep(0.22f, 0.8f, fwidth(uv_9.x) * 63f));
            alb_1 = vC_1 * mix(vec3<f32>(0.47f, 0.48f, 0.48f),
                vec3<f32>(1.11f, 1.01f, 0.87f), vec3(bare_1))
                * (0.88f + 0.28f * facet - 0.28f * incised);
            cut_3 = 0.0041f * facet - 0.0016f * incised;
            dx_2 = dpdx(vW_1);
            dy_2 = dpdy(vW_1);
            tx_2 = cross(dy_2, N_2);
            ty_2 = cross(N_2, dx_2);
            det_3 = dot(dx_2, tx_2);
            N_2 = normalize(N_2 - (tx_2 * dpdx(cut_3) + ty_2
                * dpdy(cut_3)) * sign(det_3) / vec3(max(0.00001f, abs(det_3))));
            gloss_1 = mix(15f, 9f, bare_1);
            specK_1 = mix(0.018f, 0.008f, bare_1);
            emit = emit + alb_1 * unnamed.uLanternCol * unnamed.uLanternOn * vWash_1.x * 1.45f;
        } else if (vM_1 == 32f) {
            stoneNoiseP51 = vUV_1 * 9.2f;
            let stoneNoiseSample51 = stoneNoise(&stoneNoiseP51);
            oxide_1 = stoneNoiseSample51;
            stoneNoiseP52 = vUV_1 * 37f + vec2(oxide_1);
            let stoneNoiseSample52 = stoneNoise(&stoneNoiseP52);
            pit = stoneNoiseSample52;
            exposed_1 = smoothstep(0.47f, 0.8f, 0.62f * oxide_1 + 0.38f * pit);
            alb_1 = mix(vC_1 * vec3<f32>(0.55f, 0.68f, 0.67f), vC_1 * vec3<f32>(1.32f, 1.13f, 0.82f), vec3(exposed_1)) * (0.89f + 0.19f * pit);
            gloss_1 = mix(18f, 55f, exposed_1);
            specK_1 = mix(0.027f, 0.12f, exposed_1);
        } else if (vM_1 == 33f) {
            stoneNoiseP53 = vUV_1 * vec2<f32>(4.7f, 8.1f);
            let stoneNoiseSample53 = stoneNoise(&stoneNoiseP53);
            tarnish = stoneNoiseSample53;
            stoneNoiseP54 = vUV_1 * 59f;
            let stoneNoiseSample54 = stoneNoise(&stoneNoiseP54);
            fleck = stoneNoiseSample54;
            alb_1 = vC_1 * mix(vec3<f32>(0.59f, 0.68f, 0.65f), vec3<f32>(1.2f, 1.13f, 0.94f), vec3(tarnish)) * (0.88f + 0.22f * fleck);
            gloss_1 = 25f + 18f * tarnish;
            specK_1 = 0.023f + 0.037f * tarnish;
            emit = emit + alb_1 * unnamed.uLanternCol * unnamed.uLanternOn * vWash_1.x;
        } else if (vM_1 == 27f) {
            ray_3 = reflect(-V_2, N_2);
            through = refract(-V_2, N_2, 0.65789473f);
            uv_10 = vec2<f32>(atan2(ray_3.x, ray_3.z) / 6.2831855f + 0.5f, asin(clamp(ray_3.y, -1f, 1f)) / 3.1415927f + 0.5f);
            fresnel_2 = 0.05f + 0.65f * pow(1f - clamp(dot(V_2, N_2), 0f, 1f), 4f);
            refracted = mix(unnamed.uFogCol * 0.19f, unnamed.uAmbTop * 0.86f, vec3(smoothstep(-0.21f, 0.42f, through.y)));
            let refractedValue = refracted;
            let vC1Value = vC_1;
            skyRadianceAtUv5 = uv_10;
            skyRadianceAtLod5 = 0.65f;
            let skyRadianceAtSample5 = skyRadianceAt(&skyRadianceAtUv5, &skyRadianceAtLod5);
            // Looking along the wall of a float the light crosses more glass, and it comes out deeper. Seeds of air hang in it.
            let limb = 1f - clamp(dot(V_2, N_2), 0f, 1f);
            let offGlass = vW_1 - unnamed.uModel[3].xyz;
            let blown = vec3<f32>(dot(offGlass, unnamed.uModel[0].xyz), dot(offGlass, unnamed.uModel[1].xyz), dot(offGlass, unnamed.uModel[2].xyz));
            emit = mix(refractedValue * vC1Value * mix(1.5f, 0.45f, limb * limb) + seedsInGlass(blown), skyRadianceAtSample5, vec3(fresnel_2));
            alb_1 = alb_1 * 0.24f;
            gloss_1 = 110f;
            specK_1 = 0.63f;
        } else if (vM_1 == 28f) {
            uv_11 = vC_1.xy;
            edge_4 = min(uv_11, vec2(1f) - uv_11);
            stoneNoiseP55 = uv_11 * vec2<f32>(2.5f, 5.3f) + vec2(vC_1.z * 13f);
            let stoneNoiseSample55 = stoneNoise(&stoneNoiseP55);
            veil = stoneNoiseSample55;
            clear = smoothstep(0.008f, 0.14f, min(edge_4.x, edge_4.y)) * (0.69f + 0.3f * veil);
            evening = 1f - smoothstep(-0.085f, 0.18f, unnamed.uSunDir.y);
            grazing_2 = pow(1f - max(0f, dot(N_2, V_2)), 3f);
            lamp_1 = vC_1.z * vC_1.z * (0.023f + 0.59f * evening) * (0.5f + 0.5f * clear);
            reflected_3 = smoothstep(-0.09f, 0.35f, reflect(-V_2, N_2).y + 0.12f * (veil - 0.5f));
            alb_1 = vec3<f32>(0.042f, 0.034f, 0.026f) * (0.66f + 0.38f * clear);
            emit = vec3<f32>(0.88f, 0.367f, 0.107f) * lamp_1 + mix(unnamed.uAmbBot, unnamed.uAmbTop, vec3(reflected_3)) * (0.009f + 0.105f * grazing_2) * (0.46f + 0.54f * clear);
            gloss_1 = 65f;
            specK_1 = 0.048f + 0.044f * clear;
        } else if (vM_1 == 29f) {
            uv_12 = vC_1.xy;
            edge_5 = min(uv_12, vec2(1f) - uv_12);
            a = vC_1.z;
            r_1 = mix(0.178f, 0.316f, uv_12.y);
            c = cos(a);
            sn = sin(a);
            let uModelValue = unnamed.uModel;
            view_1 = transpose(mat3x3<f32>(uModelValue[0].xyz, uModelValue[1].xyz, uModelValue[2].xyz)) * V_2;
            ray_4 = vec3<f32>(dot(view_1.xz, vec2<f32>(c, sn)), view_1.y, dot(view_1.xz, vec2<f32>(sn, -c)));
            glass = vec3<f32>((uv_12.x - 0.5f) * 0.76537f * r_1, mix(-0.35f, 0.36f, uv_12.y), 0.92388f * r_1);
            pulse = 1f + 0.029f * sin(8.2f * unnamed.uT + 1.7f * vUV_1.x) + 0.018f * sin(12.7f * unnamed.uT);
            bulb = vec3<f32>(0.043f, 0.116f * pulse, 0.043f);
            p_7 = (glass - vec3<f32>(0f, -0.048f, 0f)) / bulb;
            d_1 = ray_4 / bulb;
            nearest = p_7 - d_1 * max(0f, dot(p_7, d_1) / dot(d_1, d_1));
            dist2_ = dot(nearest, nearest);
            lit = max(unnamed.uLanternOn, 0.4f * (1f - smoothstep(-0.09f, 0.105f, unnamed.uSunDir.y)));
            rim_2 = smoothstep(0f, 0.16f, min(edge_5.x, edge_5.y));
            stoneNoiseP56 = uv_12 * vec2<f32>(4.1f, 2.7f) + vec2<f32>(8.7f * a, 0f);
            let stoneNoiseSample56 = stoneNoise(&stoneNoiseP56);
            veil_1 = stoneNoiseSample56;
            soot = (0.57f + 0.37f * rim_2 - 0.28f * smoothstep(0.58f, 0.97f, uv_12.y + 0.13f * veil_1)) * (0.87f + 0.2f * veil_1);
            wick_1 = exp(-1.85f * dist2_);
            halo = exp(-0.16f * dist2_);
            alb_1 = vec3<f32>(0.062f, 0.047f, 0.031f) * soot;
            reflected_4 = smoothstep(-0.1f, 0.4f, reflect(-V_2, N_2).y + 0.12f * (veil_1 - 0.5f));
            emit = vec3<f32>(0.019f, 0.014f, 0.008f) * soot + mix(unnamed.uAmbBot, unnamed.uAmbTop, vec3(reflected_4)) * 0.045f * rim_2 + (vec3<f32>(0.19f, 0.08f, 0.022f) + vec3<f32>(1.2f, 0.48f, 0.095f) * halo + vec3<f32>(3.55f, 2.52f, 1.35f) * wick_1) * lit * soot * pulse;
            gloss_1 = 67f;
            specK_1 = 0.13f;
        } else if (vM_1 == 38f) {
            alb_1 = vec3<f32>(0.029f, 0.019f, 0.009f);
            emit = vec3<f32>(2.35f, 1.06f, 0.3f) * unnamed.uSecondLamp.w;
        } else if (vM_1 == 23f) {
            let uModelValue2 = unnamed.uModel;
            view_2 = transpose(mat3x3<f32>(uModelValue2[0].xyz, uModelValue2[1].xyz, uModelValue2[2].xyz)) * V_2;
            behind = vec2<f32>(vUV_1.x - 0.32f, (vC_1.y - 0.55f) * 0.54f) - view_2.xy * 0.44f / vec2(max(0.35f, abs(view_2.z)));
            behind = behind * vec2<f32>(1.8f, 2.8f);
            pool = 1f / (1f + dot(behind, behind));
            edge_6 = min(vC_1.xy, vec2(1f) - vC_1.xy);
            clear_1 = vC_1.z * mix(0.63f, 1f, smoothstep(0.012f, 0.16f, min(edge_6.x, edge_6.y)));
            evening_1 = 1f - smoothstep(-0.09f, 0.19f, unnamed.uSunDir.y);
            grazing_3 = pow(1f - max(0f, dot(N_2, V_2)), 3f);
            ripple = 0.5f + 0.5f * sin(vUV_1.x * 38f + 1.3f * sin(vUV_1.y * 15f));
            alb_1 = vec3<f32>(0.061f, 0.073f, 0.069f);
            emit = (vec3<f32>(0.53f, 0.17f, 0.035f) + vec3<f32>(1.25f, 0.6f, 0.196f) * pool * pool) * clear_1 * evening_1 * (1f + 0.22f * unnamed.uLanternOn) + mix(unnamed.uAmbBot, unnamed.uAmbTop, vec3(0.7f)) * (0.011f + 0.095f * grazing_3) * (0.7f + 0.3f * ripple);
            gloss_1 = 54f;
            specK_1 = 0.12f;
        } else if (vM_1 == 45f) {
            uv_13 = vUV_1;
            localY = vW_1.y - unnamed.uModel[3][1u];
            stoneNoiseP57 = uv_13 * vec2<f32>(0.94f, 3.1f);
            let stoneNoiseSample57 = stoneNoise(&stoneNoiseP57);
            bend_2 = stoneNoiseSample57;
            poreUV_1 = uv_13 * vec2<f32>(4.1f, 70f) + vec2(2.6f * bend_2);
            fine_3 = 1f - smoothstep(0.15f, 0.65f, max(fwidth(poreUV_1.x), fwidth(poreUV_1.y)));
            stoneNoiseP58 = poreUV_1;
            let stoneNoiseSample58 = stoneNoise(&stoneNoiseP58);
            pores_2 = mix(0.5f, stoneNoiseSample58, fine_3);
            stoneNoiseP59 = uv_13 * vec2<f32>(9f, 2.2f) + vec2(0.8f * bend_2);
            let stoneNoiseSample59 = stoneNoise(&stoneNoiseP59);
            brush = stoneNoiseSample59;
            paint = smoothstep(0.06f, 0.16f, max(vC_1.x, vC_1.y));
            stoneNoiseP60 = uv_13 * vec2<f32>(7.3f, 0.55f) + vec2(0.4f * bend_2);
            let stoneNoiseSample60 = stoneNoise(&stoneNoiseP60);
            runs = stoneNoiseSample60;
            wet_2 = smoothstep(0.46f, 0.04f, localY);
            let localYValue = localY;
            let bend2Value = bend_2;
            stoneNoiseP61 = uv_13 * vec2<f32>(2.4f, 9f);
            let stoneNoiseSample61 = stoneNoise(&stoneNoiseP61);
            scum = exp(-pow((localYValue - 0.3f + 0.035f * (bend2Value - 0.5f)) / 0.045f, 2f)) * smoothstep(0.35f, 0.7f, stoneNoiseSample61);
            alb_1 = vC_1 * (1f + 0.075f * (brush - 0.5f) + 0.035f * (bend_2 - 0.5f) + paint * 0.05f * (pores_2 - 0.5f));
            alb_1 = alb_1 * (1f - 0.13f * smoothstep(0.5f, 0.82f, runs) * smoothstep(0.35f, 1.1f, localY));
            alb_1 = mix(alb_1, vec3<f32>(0.4f, 0.415f, 0.34f), vec3(0.42f * scum * paint));
            let wet2Value = wet_2;
            stoneNoiseP62 = uv_13 * vec2<f32>(3.1f, 1.4f);
            let stoneNoiseSample62 = stoneNoise(&stoneNoiseP62);
            alb_1 = alb_1 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.56f, 0.6f, 0.62f), vec3(wet2Value * (0.78f + 0.22f * stoneNoiseSample62)));
            let wet2Value2 = wet_2;
            stoneNoiseP63 = uv_13 * vec2<f32>(1.8f, 5.5f) + vec2(1.7f * bend_2);
            let stoneNoiseSample63 = stoneNoise(&stoneNoiseP63);
            film_4 = wet2Value2 * (0.62f + 0.38f * stoneNoiseSample63);
            relief = (0.00035f * (pores_2 - 0.5f) + 0.00025f * (brush - 0.5f)) * (1f - 0.6f * film_4);
            gloss_1 = mix(mix(16f, 30f, paint), 84f, film_4);
            specK_1 = mix(mix(0.03f, 0.1f, paint), 0.52f, film_4);
            hullFilm = film_4;
            envK = mix(0.5f, 1f, paint);
        } else if (vM_1 > 2.5f) && (vM_1 < 3.5f) {
            if (vM_1 == 3.25f) {
                local_11 = unnamed.uSecondLamp.w;
            } else {
                local_11 = unnamed.uLanternOn;
            }
            strength = local_11;
            let vW1Value = vW_1;
            if (vM_1 == 3.25f) {
                local_12 = unnamed.uSecondLamp.xyz;
            } else {
                local_12 = unnamed.uLanternPos;
            }
            glass_1 = vW1Value - local_12;
            if (length(glass_1) < 0.45f) {
                offset_1 = length(glass_1 - V_2 * max(dot(glass_1, V_2), 0f));
                wick_2 = exp(-1120f * offset_1 * offset_1);
                emit = unnamed.uLanternCol * strength * (0.3f + 1.12f * max(dot(N_2, V_2), 0f) + 2.9f * wick_2) * (0.47f + 0.65f * vC_1.x);
                gloss_1 = 67f;
                specK_1 = 0.2f;
            } else {
                emit = unnamed.uLanternCol * strength * 2.2f;
            }
            alb_1 = alb_1 * 0.3f;
        } else if (vM_1 > 3.5f) && (vM_1 < 4.5f) {
            gloss_1 = 90f;
            specK_1 = 1.2f;
        } else if (vM_1 > 5.5f) && (vM_1 < 6.5f) {
            // The same prefiltered sky the water mirrors. A painted, oiled or wet surface
            // returns it in proportion to its gloss and to the grazing angle, so a hull
            // carries the sky on its flank instead of ending in a matte edge. The ray
            // just below the horizon meets the neighbouring sea, as on a wet flank.
            skyRay = reflect(-V_2, N_2);
            skyUv = vec2<f32>(atan2(skyRay.x, skyRay.z) / 6.2831855f + 0.5f, asin(clamp(skyRay.y, 0f, 1f)) / 1.5707963f);
            stoneNoiseP72 = vUV_1 * vec2<f32>(1.6f, 0.64f);
            let stoneNoiseSample72 = stoneNoise(&stoneNoiseP72);
            slick = stoneNoiseSample72;
            skinReflection = (0.065f + 0.42f * pow(1f - clamp(dot(N_2, V_2), 0f, 1f), 3f)) * (0.78f + 0.47f * slick);
            skyRadianceAtUv6 = skyUv;
            skyRadianceAtLod6 = 2.4f;
            let skyRadianceAtSample6 = skyRadianceAt(&skyRadianceAtUv6, &skyRadianceAtLod6);
            emit = skyRadianceAtSample6 * skinReflection;
            if (unnamed.uWhaleGlow > 0.001f) {
                stoneNoiseP73 = vUV_1 * vec2<f32>(4.3f, 0.95f) + vec2(1.4f * slick);
                let stoneNoiseSample73 = stoneNoise(&stoneNoiseP73);
                // Skylight enters through the far face even with the disk behind a
                // cloud. A repair or doubled seam scatters much less than a single ply.
                sheet = stoneNoiseSample73;
                grazing_4 = 1f - clamp(dot(V_2, N_2), 0f, 1f);
                wet_3 = (0.78f + 0.22f * sheet) * (0.17f + 0.64f * grazing_4 * grazing_4 + 0.26f * clamp(vC_1.x, 0f, 1f));
                emit = emit + vec3<f32>(0.0018f, 0.026f, 0.044f) * wet_3 * unnamed.uWhaleGlow;
            }
            gloss_1 = 62f;
            specK_1 = 0.3f;
        } else if (vM_1 == 7.25f) {
            emit = alb_1 * (unnamed.uAmbTop * 0.28f + unnamed.uFogCol * 0.12f);
            trans = 0.25f;
            gloss_1 = 6f;
            specK_1 = 0.018f;
        } else if (vM_1 == 7.3125f) {
            let scale = pineBark(vec3(vUV_1.x,vW_1.y,vUV_1.y));
            let close = 1f-smoothstep(5f,14f,length(vW_1-unnamed.uCamPos));
            alb_1 *= mix(1f,scale,close);
            relief += close*.005f*(scale-1f);
            gloss_1 = 4f;
            specK_1 = .013f;
        } else if (vM_1 == 7.328125f || (vM_1 == 7.34375f && vWash_1.y > 1.5f)) {
            let soaked = stiltRoot(vUV_1, vC_1.z, vW_1 - vec3<f32>(unnamed.uModel[3].x, 0f, unnamed.uModel[3].z), &alb_1, &relief);
            gloss_1 = mix(4f, 34f, soaked);
            specK_1 = mix(0.01f, 0.09f, soaked);
        } else if (vM_1 == 7.34375f) {
            weatheredBark(vUV_1, vC_1.z, vWash_1.y, vC_1.y, &alb_1, &relief);
            gloss_1 = 4f;
            specK_1 = 0.01f;
        } else if (vM_1 == 7.40625f) {
            gloss_1 = 4f;
            specK_1 = 0.012f;
        } else if (vM_1 == 7.375f) {
            p_8 = vUV_1 * 2f - vec2(1f);
            p_8.y = p_8.y + 0.14f * p_8.x;
            // Seeds above two identify the boughs with detailed needles ashore.
            let edgePine = step(1.5f,vC_1.z);
            seed_2 = vC_1.z - 2f*edgePine;
            uv_15 = p_8 + vec2(seed_2 * 19.3f);
            stoneNoiseP74 = uv_15 * 3.7f;
            let stoneNoiseSample74 = stoneNoise(&stoneNoiseP74);
            // Keep each spray's three lobes. Resolve successively finer
            // clusters, twigs and needles only when their cells span pixels.
            pixel_1 = max(fwidth(p_8.x), fwidth(p_8.y));
            clusters = mix(stoneNoiseSample74, .5f, smoothstep(.12f,.42f,pixel_1));
            stoneNoiseP75 = uv_15 * 9.7f + vec2(clusters);
            let stoneNoiseSample75 = stoneNoise(&stoneNoiseP75);
            twigs = mix(stoneNoiseSample75, .5f, smoothstep(.05f,.2f,pixel_1));
            stoneNoiseP76 = uv_15 * 25f;
            let stoneNoiseSample76 = stoneNoise(&stoneNoiseP76);
            needles = mix(stoneNoiseSample76, 0.5f, smoothstep(0.025f, 0.12f, pixel_1));
            side_1 = mix(-1f, 1f, step(0.5f, seed_2));
            x_1 = p_8.x * side_1;
            a_1 = vec2<f32>(x_1 + 0.44f, p_8.y + 0.09f + 0.18f * x_1) * vec2<f32>(1.65f, 2.35f);
            b = vec2<f32>(x_1 - 0.015f, p_8.y - 0.18f - 0.28f * x_1) * vec2<f32>(1.85f, 1.88f);
            c_1 = vec2<f32>(x_1 - 0.5f, p_8.y + 0.13f - 0.12f * x_1) * vec2<f32>(2.12f, 2.5f);
            outline = 1f - min(dot(a_1, a_1), min(dot(b, b), dot(c_1, c_1)));
            density = outline + 0.69f * (clusters - 0.52f) + 0.58f * (twigs - 0.49f) + 0.31f * (needles - 0.47f);
            density -= 2f*edgePine*unnamed.uPineClose*(1f-smoothstep(6f,16f,length(unnamed.uCamPos-vW_1)));
            let densityValue = (density < 0.07f);
            conditionValue22 = densityValue;
            if !(densityValue) {
                let densityValue2 = (density < 0.44f);
                let conditionValue21 = densityValue2 && ((twigs + 0.28f * needles) < 0.36f);
                conditionValue22 = conditionValue21;
            }
            if conditionValue22 {
                discard;
            }
            crown_2 = smoothstep(-0.68f, 0.82f, p_8.y + 0.76f * (clusters - 0.51f));
            tips = 0.47f * crown_2 + 0.24f * twigs + 0.15f * needles + 0.12f * seed_2;
            alb_1 = mix(vec3<f32>(0.013f, 0.03f, 0.023f), vec3<f32>(0.099f, 0.14f, 0.073f), vec3(tips * (0.68f + 0.32f * crown_2)));
            interior = smoothstep(0.2f, 0.88f, density) * (1f - 0.56f * crown_2);
            alb_1 = alb_1 * (0.69f + 0.26f * crown_2);
            N_2 = normalize(vec3<f32>(0.7f * vN_1.x, 0.41f + 0.53f * vN_1.y - 0.7f * interior, 0.7f * vN_1.z));
            trans = (1f - smoothstep(0.19f, 0.64f, density)) * (0.47f + 0.53f * crown_2) * unnamed.uPineDawn;
            gloss_1 = 4f;
            specK_1 = 0.012f;
        } else if (vM_1 == 7.484375f) {
            seed_3 = vC_1.z;
            retreat = smoothstep(1350f + 90f * seed_3, 1690f + 70f * seed_3, length(unnamed.uCamPos.xz - vW_1.xz));
            if (retreat > 0.995f) {
                discard;
            }
            height_4 = vUV_1.y / (1f - 0.6f * retreat);
            spread = (vUV_1.x * 2f - 1f) / (1f - retreat);
            aa_5 = max(fwidth(height_4), fwidth(spread));
            uv_16 = vec2<f32>(spread, height_4) + vec2(seed_3 * 23.1f);
            stoneNoiseP77 = uv_16 * vec2<f32>(3.4f, 4.7f);
            let stoneNoiseSample77 = stoneNoise(&stoneNoiseP77);
            bough = stoneNoiseSample77;
            stoneNoiseP78 = uv_16 * 9f + vec2(bough);
            let stoneNoiseSample78 = stoneNoise(&stoneNoiseP78);
            twigs_1 = stoneNoiseSample78;
            twigs_1 = mix(twigs_1, 0.5f, smoothstep(0.06f, 0.2f, aa_5));
            leader = spread - (seed_3 - 0.5f) * 0.34f * height_4 - 0.036f * sin(8f * height_4 + 11f * seed_3);
            branchPhase = (height_4 - 0.21f * abs(leader)) * (29f + seed_3 * 11f) + seed_3 * 17f + 2.4f * bough;
            branches = sin(branchPhase) * (1f - smoothstep(0.55f, 2.8f, fwidth(branchPhase)));
            pointed = clamp((1f - height_4) * 1.33f, 0f, 1f) * (0.71f + 0.23f * branches + 0.34f * (bough - 0.5f));
            crown_3 = vec2<f32>(leader, height_4);
            // Large opposite leaf sprays have open notches and a dense, shaded interior.
            left = 1f - length((crown_3 - vec2<f32>(-0.33f, 0.57f + 0.09f * seed_3)) * vec2<f32>(2.04f, 4f));
            right = 1f - length((crown_3 - vec2<f32>(0.36f, 0.53f + 0.08f * bough)) * vec2<f32>(2.2f, 4.6f));
            top = 1f - length((crown_3 - vec2<f32>(0.03f, 0.71f)) * vec2<f32>(1.91f, 3.65f));
            broad = max(left, max(right, top)) + 0.48f * (bough - 0.47f) + 0.3f * (twigs_1 - 0.5f);
            broadleaf = smoothstep(0.61f, 0.8f, seed_3);
            radius_2 = mix(pointed, abs(leader) + broad, broadleaf) * smoothstep(0.13f, 0.29f, height_4) + 0.12f * (twigs_1 - 0.51f);
            trunk = 0.036f * (1f - height_4);
            if (abs(leader) > max(trunk, radius_2)) {
                discard;
            }
            needles_1 = smoothstep(trunk, 0.13f + trunk, radius_2);
            skylight = 0.53f * height_4 + 0.29f * (1f - min(1f, abs(leader))) + 0.18f * (seed_3 - 0.5f);
            litSpray = smoothstep(0.27f, 0.75f, 0.51f * bough + 0.49f * twigs_1);
            lobe = clamp(0.08f + 0.53f * skylight + 0.14f * branches + 0.72f * (litSpray - 0.38f), 0f, 1f);
            tips_1 = mix(vec3<f32>(0.058f, 0.092f, 0.048f), vec3<f32>(0.112f, 0.128f, 0.052f), vec3(broadleaf));
            deepLeaf = mix(vec3<f32>(0.008f, 0.024f, 0.016f), vec3<f32>(0.012f, 0.028f, 0.014f), vec3(broadleaf));
            alb_1 = mix(vec3<f32>(0.064f, 0.051f, 0.036f), mix(deepLeaf, tips_1, vec3(lobe)), vec3(needles_1)) * (0.76f + 0.28f * seed_3);
            N_2 = normalize(vN_1 + vec3<f32>(0f, 0.26f, 0f));
            trans = 0.14f * lobe * needles_1;
            gloss_1 = 4f;
            specK_1 = 0.005f;
        } else if (vM_1 == 7.46875f) {
            p_9 = vUV_1 * 2f - vec2(1f);
            seed_4 = vC_1.z;
            aa_6 = max(fwidth(p_9.x), fwidth(p_9.y));
            uv_17 = p_9 + vec2(seed_4 * 21.72f);
            stoneNoiseP79 = uv_17 * 3.7f;
            let stoneNoiseSample79 = stoneNoise(&stoneNoiseP79);
            cluster = stoneNoiseSample79;
            stoneNoiseP80 = uv_17 * 11f + vec2(cluster * 1.4f);
            let stoneNoiseSample80 = stoneNoise(&stoneNoiseP80);
            leaf = stoneNoiseSample80;
            leaf = mix(leaf, 0.5f, smoothstep(0.038f, 0.16f, aa_6));
            s0_ = (p_9 - vec2<f32>(-0.52f, 0.03f + 0.21f * seed_4)) * vec2<f32>(1.94f, 1.65f);
            s1_ = (p_9 - vec2<f32>(0.02f, -0.2f + 0.26f * seed_4)) * vec2<f32>(1.78f, 1.4f);
            s2_ = (p_9 - vec2<f32>(0.52f, 0.24f - 0.26f * seed_4)) * vec2<f32>(2.02f, 1.79f);
            profile = 1f - min(dot(s0_, s0_), min(dot(s1_, s1_), dot(s2_, s2_)));
            silhouette = profile + 0.83f * (cluster - 0.49f) + 0.61f * (leaf - 0.5f);
            let silhouetteValue = (silhouette < 0.065f);
            conditionValue24 = silhouetteValue;
            if !(silhouetteValue) {
                let silhouetteValue2 = (silhouette < 0.6f);
                let conditionValue23 = silhouetteValue2 && ((leaf + 0.31f * cluster) < 0.4f);
                conditionValue24 = conditionValue23;
            }
            if conditionValue24 {
                discard;
            }
            top_1 = smoothstep(-0.64f, 0.84f, p_9.y + 0.69f * (cluster - 0.53f));
            shade_1 = mix(vec3<f32>(0.011f, 0.028f, 0.018f), vec3<f32>(0.034f, 0.035f, 0.018f), vec3(smoothstep(0.43f, 0.91f, seed_4)));
            tips_2 = mix(vec3<f32>(0.074f, 0.128f, 0.054f), vec3<f32>(0.155f, 0.146f, 0.06f), vec3(smoothstep(0.29f, 0.96f, seed_4)));
            alb_1 = mix(shade_1, tips_2, vec3(top_1 * (0.39f + 0.58f * leaf))) * (0.58f + 0.38f * cluster);
            N_2 = normalize(vec3<f32>(0f, 0.46f, 0f) + vN_1 * 0.88f);
            trans = 0.15f * top_1;
            gloss_1 = 4f;
            specK_1 = 0.009f;
        } else if (vM_1 == 7.453125f) {
            leafSprig(vUV_1, fract(vC_1.z), floor(vC_1.z) / 7f, vWash_1.y, V_2, &alb_1, &N_2, &trans);
            gloss_1 = 11f;
            specK_1 = 0.03f;
        } else if (vM_1 == 7.4375f) {
            p_10 = vUV_1 * 2f - vec2(1f);
            uv_18 = p_10 + vec2(vC_1.z * 21.72f);
            stoneNoiseP81 = uv_18 * 3.45f;
            let stoneNoiseSample81 = stoneNoise(&stoneNoiseP81);
            bough_1 = stoneNoiseSample81;
            stoneNoiseP82 = uv_18 * 8.2f + vec2(bough_1);
            let stoneNoiseSample82 = stoneNoise(&stoneNoiseP82);
            sprays = stoneNoiseSample82;
            footprint = max(fwidth(p_10.x), fwidth(p_10.y));
            sprays = mix(sprays, 0.5f, smoothstep(0.045f, 0.16f, footprint));
            left_1 = (p_10 - vec2<f32>(-0.42f, 0.16f - 0.22f * vC_1.z)) * vec2<f32>(1.79f, 1.39f);
            right_1 = (p_10 - vec2<f32>(0.35f, 0.2f * vC_1.z)) * vec2<f32>(1.57f, 1.21f);
            outline_1 = 1f - min(dot(left_1, left_1), dot(right_1, right_1)) + 0.85f * (bough_1 - 0.51f) + 0.64f * (sprays - 0.5f);
            let outline1Value = (outline_1 < 0.09f);
            conditionValue26 = outline1Value;
            if !(outline1Value) {
                let outline1Value2 = (outline_1 < 0.58f);
                let conditionValue25 = outline1Value2 && ((sprays + 0.2f * bough_1) < 0.37f);
                conditionValue26 = conditionValue25;
            }
            if conditionValue26 {
                discard;
            }
            sunlit = smoothstep(-0.89f, 0.82f, p_10.y + 0.78f * (bough_1 - 0.49f)) * (0.38f + 0.55f * sprays);
            stoneNoiseP83 = uv_18 * vec2<f32>(22f, 27f) + vec2<f32>(1.3f * bough_1, 0.75f * sprays);
            let stoneNoiseSample83 = stoneNoise(&stoneNoiseP83);
            leaflets = stoneNoiseSample83;
            sunlit = sunlit + 0.18f * (leaflets - 0.5f) * (1f - smoothstep(0.025f, 0.085f, footprint));
            shade_2 = mix(vec3<f32>(0.011f, 0.029f, 0.024f), vec3<f32>(0.024f, 0.039f, 0.019f), vec3(vC_1.z));
            tips_3 = mix(vec3<f32>(0.077f, 0.13f, 0.058f), vec3<f32>(0.134f, 0.161f, 0.066f), vec3(vC_1.z));
            alb_1 = mix(shade_2, tips_3, vec3(sunlit)) * (0.78f + 0.34f * bough_1);
            N_2 = normalize(vec3<f32>(0f, 0.47f, 0f) + vN_1 * 0.83f);
            trans = 0.075f * sunlit * (1f - smoothstep(0.18f, 0.65f, outline_1));
            gloss_1 = 5f;
            specK_1 = 0.01f;
        } else if (vM_1 == 8.4375f) {
            face_3 = vec2<f32>(dot(vUV_1, vec2<f32>(0.91f, 0.414f)), vW_1.y - 0.28f * vUV_1.y);
            stoneNoiseP84 = face_3 * vec2<f32>(0.27f, 0.61f);
            let stoneNoiseSample84 = stoneNoise(&stoneNoiseP84);
            split_4 = stoneNoiseSample84;
            stoneNoiseP85 = face_3 * vec2<f32>(0.64f, 0.25f) + vec2(0.88f * split_4);
            let stoneNoiseSample85 = stoneNoise(&stoneNoiseP85);
            stain = stoneNoiseSample85;
            folia = vec2<f32>(face_3.x, 0.32f * face_3.x + face_3.y + 0.51f * split_4);
            stoneNoiseP86 = folia * vec2<f32>(1.3f, 6.2f);
            let stoneNoiseSample86 = stoneNoise(&stoneNoiseP86);
            bed_1 = stoneNoiseSample86;
            stoneNoiseP87 = face_3 * 8.7f + vec2(2.1f * split_4);
            let stoneNoiseSample87 = stoneNoise(&stoneNoiseP87);
            grit_1 = stoneNoiseSample87;
            seam_3 = 1f - smoothstep(0.025f, 0.17f, abs(bed_1 - 0.53f));
            resolve_1 = 1f - smoothstep(0.11f, 0.36f, fwidth(folia.y));
            pores_3 = smoothstep(0.62f, 0.87f, grit_1) * resolve_1;
            cleavage = vec2<f32>(face_3.x - 0.23f * face_3.y, face_3.y + 0.49f * face_3.x);
            stoneNoiseP88 = cleavage * vec2<f32>(1.37f, 0.21f) + vec2(0.39f * split_4);
            let stoneNoiseSample88 = stoneNoise(&stoneNoiseP88);
            fault_1 = stoneNoiseSample88;
            vein = 1f - smoothstep(0.017f, 0.075f, abs(fault_1 - 0.48f));
            stoneNoiseP89 = cleavage * vec2<f32>(4.4f, 1.95f) + vec2(0.75f * stain);
            let stoneNoiseSample89 = stoneNoise(&stoneNoiseP89);
            chips_1 = stoneNoiseSample89;
            salt_2 = vein * smoothstep(0.47f, 0.72f, chips_1) * (0.35f + 0.65f * resolve_1);
            stoneNoiseP90 = face_3 * vec2<f32>(2.05f, 0.36f) + vec2(split_4);
            let stoneNoiseSample90 = stoneNoise(&stoneNoiseP90);
            streak_2 = smoothstep(0.39f, 0.82f, stoneNoiseSample90);
            relief_3 = 0.055f * split_4 + 0.042f * bed_1 + 0.013f * grit_1 - 0.022f * seam_3 * resolve_1 - 0.061f * vein + 0.033f * chips_1;
            dx_3 = dpdx(vW_1);
            dy_3 = dpdy(vW_1);
            tx_3 = cross(dy_3, N_2);
            ty_3 = cross(N_2, dx_3);
            det_4 = dot(dx_3, tx_3);
            slope_3 = (tx_3 * dpdx(relief_3) + ty_3 * dpdy(relief_3)) * sign(det_4) / vec3(max(0.00001f, abs(det_4)));
            N_2 = normalize(N_2 - slope_3 * 0.78f / vec3(1f + 0.75f * length(slope_3)));
            wetLedgeLocal = vUV_1;
            wetLedgeHeight = vW_1.y;
            wetLedgeUp = N_2.y;
            wetLedgeGrain = split_4;
            let wetLedgeSample = wetLedge(&wetLedgeLocal, &wetLedgeHeight, &wetLedgeUp, &wetLedgeGrain);
            tide = wetLedgeSample;
            rind = smoothstep(0.46f, 0.75f, stain + 0.12f * bed_1);
            alb_1 = alb_1 * (vec3<f32>(0.88f, 0.94f, 0.91f) * (0.54f + 0.58f * grit_1 + 0.33f * stain - 0.21f * seam_3 * resolve_1 - 0.26f * pores_3));
            alb_1 = mix(alb_1, alb_1 * vec3<f32>(1.12f, 1.04f, 0.94f), vec3(rind));
            alb_1 = alb_1 * (0.72f + 0.31f * streak_2 + 0.27f * chips_1);
            alb_1 = alb_1 + vec3<f32>(0.072f, 0.074f, 0.067f) * salt_2 * (0.4f + 0.6f * grit_1);
            let vW11uValue = vW_1.y;
            let stainValue = stain;
            stoneNoiseP91 = face_3 * 1.48f + vec2(0.7f * split_4);
            let stoneNoiseSample91 = stoneNoise(&stoneNoiseP91);
            shellBand = (1f - smoothstep(1.8f, 5.2f, vW11uValue + 0.61f * stainValue)) * smoothstep(0.46f, 0.72f, stoneNoiseSample91);
            alb_1 = alb_1 + vec3<f32>(0.101f, 0.074f, 0.037f) * shellBand * smoothstep(0.58f, 0.85f, grit_1);
            alb_1 = alb_1 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.36f, 0.44f, 0.39f), vec3(tide));
            // The full rock wall sees the low western opening under the cloud deck.
            // Rims tilted toward that opening catch more sky than a carved undercut.
            opening = normalize(vec3<f32>(unnamed.uSunDir.x, 0.46f, unnamed.uSunDir.z + 0.42f));
            raking = max(0f, dot(N_2, opening));
            ledgeSkyNormal = N_2;
            ledgeSkyView = V_2;
            ledgeSkyWet = tide;
            let ledgeSkySample = ledgeSky(&ledgeSkyNormal, &ledgeSkyView, &ledgeSkyWet);
            emit = ledgeSkySample * 0.57f + alb_1 * (unnamed.uAmbTop + unnamed.uFogCol) * vec3<f32>(0.86f, 0.91f, 1.13f) * (0.26f + 1.2f * raking);
            gloss_1 = mix(5f, 31f, tide);
            specK_1 = mix(0.004f, 0.044f, tide);
            envK = mix(0.15f, 1f, tide);
        } else if (vM_1 > 7.5f) && (vM_1 < 8.5f) {
            uv_19 = vec2<f32>(dot(vUV_1, vec2<f32>(0.87f, 0.49f)), vW_1.y + 0.29f * dot(vUV_1, vec2<f32>(-0.49f, 0.87f)));
            stoneNoiseP92 = uv_19 * 0.36f;
            let stoneNoiseSample92 = stoneNoise(&stoneNoiseP92);
            erosion = stoneNoiseSample92;
            stoneNoiseP93 = uv_19 * 1.63f + vec2(1.2f * erosion);
            let stoneNoiseSample93 = stoneNoise(&stoneNoiseP93);
            chip = stoneNoiseSample93;
            if (vM_1 == 8.375f) {
                alb_1 = vec3<f32>(0.56f, 0.53f, 0.426f) * vC_1.x;
                vaultShade = vC_1.y;
                axis = vec2<f32>(0.470626f, 0.882333f) * vC_1.z;
                mouth = vec2<f32>(dot(unnamed.uSunDir.xz, axis), dot(unnamed.uMoonDir.xz, axis)) - vec2<f32>(unnamed.uSunDir.y, unnamed.uMoonDir.y) * 0.8f;
                vaultLight = mix(vec2<f32>(1f, 1f), smoothstep(vec2(0.03f), vec2(0.74f), mouth), vec2(vaultShade));
            }
            relief_4 = 0.17f * erosion + 0.09f * chip;
            if (vM_1 > 8.1f) {
                limestoneBedsLocal = vUV_1;
                limestoneBedsHeight = vW_1.y;
                limestoneBedsNormal = N_2;
                limestoneBedsAlbedo = alb_1;
                let limestoneBedsSample = limestoneBeds(&limestoneBedsLocal, &limestoneBedsHeight, &limestoneBedsNormal, &limestoneBedsAlbedo);
                alb_1 = limestoneBedsAlbedo;
                relief_4 = relief_4 + limestoneBedsSample;
            }
            if (vM_1 == 8.3125f) {
                relief_4 = relief_4 * 0.03f;
            }
            if (vM_1 == 8.09375f) {
                stoneNoiseP94 = vUV_1 * 0.089f + vec2(0.54f * erosion);
                let stoneNoiseSample94 = stoneNoise(&stoneNoiseP94);
                // Resistant beds split along an inclined bedding plane. Tarnish and
                // isolated flaked surfaces remain legible past the fine grains.
                block = stoneNoiseSample94;
                bed_2 = 0.37f * vW_1.y + dot(vUV_1, vec2<f32>(0.087f, -0.053f)) + 0.63f * block;
                rim_3 = abs(fract(bed_2) - 0.46f);
                joint = (1f - smoothstep(0.018f, 0.105f + fwidth(bed_2), rim_3)) * smoothstep(0.31f, 0.68f, block);
                alb_1 = alb_1 * (mix(vec3<f32>(0.44f, 0.45f, 0.42f), vec3<f32>(0.92f, 0.79f, 0.61f), vec3(smoothstep(0.21f, 0.76f, 0.52f * block + 0.32f * chip + 0.16f * erosion))) * (1f - 0.36f * joint));
                relief_4 = 0.17f * block + 0.061f * chip - 0.065f * joint;
            }
            if (vM_1 == 8.0625f && unnamed.uSurfaceReady != 0u) {
                // Loose stone is the cracked cliff scan again, at the scale of a hand.
                var face = N_2 * N_2;
                face = face * face;
                face = face / dot(face, vec3<f32>(1f));
                let at = vec3<f32>(vUV_1.x, vW_1.y, vUV_1.y) / 2.4f;
                let scan = textureSample(uCoastSurface_image, uCoastSurface_sampler, at.zy, 0).xyz * face.x
                    + textureSample(uCoastSurface_image, uCoastSurface_sampler, at.xz, 0).xyz * face.y
                    + textureSample(uCoastSurface_image, uCoastSurface_sampler, at.xy, 0).xyz * face.z;
                let stone = dot(scan, vec3<f32>(0.21f, 0.72f, 0.07f)) / 0.555f;
                alb_1 = alb_1 * mix(vec3<f32>(1f), scan / vec3<f32>(0.579f, 0.552f, 0.514f), vec3(0.5f)) * stone * stone;
                relief_4 = 0.03f * erosion + 0.014f * stone;
            }
            dx_4 = dpdx(vW_1);
            dy_4 = dpdy(vW_1);
            tx_4 = cross(dy_4, N_2);
            ty_4 = cross(N_2, dx_4);
            det_5 = dot(dx_4, tx_4);
            slope_4 = (tx_4 * dpdx(relief_4) + ty_4 * dpdy(relief_4)) * sign(det_5) / vec3(max(0.00001f, abs(det_5)));
            N_2 = normalize(N_2 - slope_4 / vec3(1f + 0.55f * length(slope_4)));
            wetLedgeLocal2 = vUV_1;
            wetLedgeHeight2 = vW_1.y;
            wetLedgeUp2 = N_2.y;
            wetLedgeGrain2 = erosion;
            let wetLedgeSample2 = wetLedge(&wetLedgeLocal2, &wetLedgeHeight2, &wetLedgeUp2, &wetLedgeGrain2);
            tide_1 = wetLedgeSample2;
            damp_1 = mix(vec3<f32>(0.2f, 0.28f, 0.245f), vec3<f32>(0.54f, 0.61f, 0.54f), vec3(erosion));
            alb_1 = alb_1 * (mix(vec3<f32>(1f, 1f, 1f), damp_1, vec3(tide_1)) * (0.75f + 0.27f * erosion + 0.18f * chip));
            if (tide_1 > 0.001f) {
                ledgeSkyNormal2 = N_2;
                ledgeSkyView2 = V_2;
                ledgeSkyWet2 = tide_1;
                let ledgeSkySample2 = ledgeSky(&ledgeSkyNormal2, &ledgeSkyView2, &ledgeSkyWet2);
                emit = ledgeSkySample2 * (1f - 0.75f * vaultShade);
            }
            gloss_1 = mix(5f, 39f, tide_1);
            specK_1 = mix(0.014f, 0.095f, tide_1);
            envK = mix(0.15f, 1f, tide_1);
        } else if (vM_1 > 6.5f) {
            gloss_1 = 4f;
            specK_1 = 0.02f;
        }
    } else {
        // The lean vessels of #611: weathered timber, canvas sails, and no coastal foliage, whose cards take their
        // outline from the full material. (Some parts keep coordinates in their vertex colour, not a colour.)
        if (vM_1 == 7.375f) || (vM_1 == 7.4375f) || (vM_1 == 7.453125f) || (vM_1 == 7.46875f) || (vM_1 == 7.484375f) {
            discard;
        }
        alb_1 = vec3<f32>(0.3f, 0.26f, 0.21f);
        if (vM_1 > 0.5f) && (vM_1 < 1.5f) {
            alb_1 = vec3<f32>(0.62f, 0.57f, 0.48f);
        }
    }
    if (unnamed.uRent.x > 0.01f || unnamed.uRent.y > 0f) {
        if ((vM_1 > 0.5f && vM_1 < 1.5f) || vM_1 == 14f) {
            var cloth = AgedCanvas(alb_1, trans, relief);
            tornCloth(&cloth, clothUV, rent);
            alb_1 = cloth.albedo;
            trans = cloth.trans;
            relief = cloth.relief;
        }
    }
    if ((((((((((vM_1 == 1f) && (unnamed.uCanvasMetres.x == 0f)) || (vM_1 == 5f)) || (vM_1 == 15f)) || (vM_1 == 40f)) || (vM_1 == 46f)) || (vM_1 == 31f)) || (vM_1 == 17f)) || (vM_1 == 18f)) || (vM_1 == 19f)) || (vM_1 == 22f) || (vM_1 == 7.34375f) || (vM_1 == 7.328125f) {
        dx_5 = dpdx(vW_1);
        dy_5 = dpdy(vW_1);
        across_1 = cross(dy_5, N_2);
        along_1 = cross(N_2, dx_5);
        det_6 = dot(dx_5, across_1);
        slope_5 = (across_1 * dpdx(relief) + along_1 * dpdy(relief)) * sign(det_6) / vec3(max(abs(det_6), 0.00000001f));
        if (((vM_1 == 5f) || (vM_1 == 15f)) || (vM_1 == 40f)) || (vM_1 == 22f) {
            slope_5 = slope_5 / vec3(1f + 1.6f * length(slope_5));
        }
        N_2 = normalize(N_2 - slope_5);
    }
    if (vM_1 == 19f) || (vM_1 == 21f) {
        local_13 = 0.13f * unnamed.uWet;
    } else {
        local_13 = unnamed.uWet;
    }
    surfaceWet = local_13;
    if ((((vM_1 == 17f) || (vM_1 == 18f)) || (vM_1 == 24f)) || (vM_1 == 25f)) || (vM_1 == 31f) {
        surfaceWet = 0f;
    }
    if agedKind && (vM_1 != 52f) {
        surfaceWet = 0f;
    }
    if (vM_1 == 26f) {
        surfaceWet = surfaceWet * 0.27f;
    }
    if (((vM_1 == 40f) || (vM_1 == 41f)) || (vM_1 == 42f)) || (vM_1 == 43f) {
        surfaceWet = 0f;
    }
    if (vM_1 == 34f) || (vM_1 == 35f) {
        surfaceWet = surfaceWet * 0.19f;
    }
    if ((((vM_1 == 30f) || (vM_1 == 32f)) || (vM_1 == 33f)) || (vM_1 == 28f)) || (vM_1 == 29f) {
        surfaceWet = surfaceWet * 0.24f;
    }
    cloth = (vM_1 > 0.5f) && (vM_1 < 1.5f);
    // Glass, lamps and whale finishes already sample the sky themselves. Keep an explicit
    // material response when one exists; otherwise use the historic finish table.
    if (!(envK >= 0f)) {
        envK = finishSkyResponse(vM_1, cloth);
    }
    gloss_1 = mix(gloss_1, 90f, surfaceWet * select(0.5f, 0.11f, cloth));
    specK_1 = specK_1 + surfaceWet * select(0.25f, 0.017f, cloth);
    alb_1 = alb_1 * (1f - surfaceWet * select(0.25f, 0.34f, cloth));
    if (cloth && unnamed.uSailSpray.y > 0f) {
        var drops = drainingCanvas(vUV_1, unnamed.uSailSpray.xy);
        if (unnamed.uSailSpray.w > 0f) {
            drops = max(drops, drainingCanvas(vUV_1, unnamed.uSailSpray.zw));
        }
        alb_1 *= 1f - .42f * drops.x;
        emit += (.085f * drops.x + .76f * drops.y) * unnamed.uAmbTop;
    }
    L = unnamed.uSunDir;
    ndl_2 = max(dot(N_2, L), 0f);
    waterFilm = max(hullFilm, timberFilm);
    if (waterFilm > 0.005f) {
        let hullFilmValue = hullFilm;
        wetTimberLightN = N_2;
        wetTimberLightV = V_2;
        wetTimberLightFilm = waterFilm;
        wetTimberLightHull = (hullFilmValue > 0f);
        let wetTimberLightSample = wetTimberLight(&wetTimberLightN, &wetTimberLightV, &wetTimberLightFilm, &wetTimberLightHull);
        emit = emit + wetTimberLightSample;
    }
    hemi = diffuseSky(N_2, L, unnamed.uAmbBot, unnamed.uDiffuseTop, unnamed.uHorizonBias);
    hemi = hemi * (1f - 0.88f * vaultShade) + unnamed.uAmbTop * vec3<f32>(0.034f, 0.25f, 0.235f) * vaultShade;
    let vW1Value2 = vW_1;
    let uCamPosValue = unnamed.uCamPos;
    let uSunCol0uValue = unnamed.uSunCol.x;
    let uMoonCol0uValue = unnamed.uMoonCol.x;
    cloudLightAtRel = vW1Value2 - uCamPosValue;
    cloudLightAtSun = L;
    cloudLightAtMoon = unnamed.uMoonDir;
    cloudLightAtRadiance = vec2<f32>(uSunCol0uValue, uMoonCol0uValue);
    let cloudLightAtSample = cloudLightAt(&cloudLightAtRel, &cloudLightAtSun, &cloudLightAtMoon, &cloudLightAtRadiance);
    clouds = cloudLightAtSample;
    let cloudsValue = clouds;
    solidLightAtWorld = vW_1;
    solidLightAtNormal = N_2;
    solidLightAtSun = L;
    solidLightAtMoon = unnamed.uMoonDir;
    let solidLightAtSample = solidLightAt(&solidLightAtWorld, &solidLightAtNormal, &solidLightAtSun, &solidLightAtMoon);
    direct = cloudsValue * solidLightAtSample;
    if richVessel {
        if (unnamed.uReliefSurvey.x > 0f) {
            moonlit = (unnamed.uMoonCol.x > unnamed.uSunCol.x);
            let vW1Value3 = vW_1;
            let uModelValue3 = unnamed.uModel[3];
            if moonlit {
                local_14 = unnamed.uMoonDir;
            } else {
                local_14 = L;
            }
            coastalVisibilitySite = vW1Value3.xz - uModelValue3.xz;
            coastalVisibilityHeight = vW_1.y;
            coastalVisibilityLight = local_14;
            let coastalVisibilitySample = coastalVisibility(&coastalVisibilitySite, &coastalVisibilityHeight, &coastalVisibilityLight);
            visibility = coastalVisibilitySample;
            hemi = hemi * visibility.x;
            if moonlit {
                local_15 = vec2<f32>(1f, visibility.y);
            } else {
                local_15 = vec2<f32>(visibility.y, 1f);
            }
            direct = direct * local_15;
        }
    }
    sunlight = unnamed.uSunCol * direct.x * vaultLight.x;
    moonlight = unnamed.uMoonCol * direct.y * vaultLight.y;
    if cloth {
        local_16 = smoothstep(0.12f, 0.45f, (unnamed.uCanvasColor.x - unnamed.uCanvasColor.z) / max(0.035f, unnamed.uCanvasColor.x));
    } else {
        local_16 = 0f;
    }
    // Sunlight is an irradiance; dark dyed flax and cured palm scatter only
    // part of it back from the fibres. Keep skylight lifting the shaded folds.
    dye = local_16;
    if cloth && (unnamed.uCanvasMetres.x > 0f) {
        local_17 = 0.56f;
    } else {
        local_17 = mix(1f, select(0.48f, 0.88f, (unnamed.uRigKind == 4f)), dye);
    }
    scatter = local_17;
    lit_1 = hemi + (sunlight * ndl_2 + moonlight * max(dot(N_2, unnamed.uMoonDir), 0f)) * scatter;
    col = alb_1 * lit_1;
    let phi9560Value = ((((((vM_1 == 17f) || (vM_1 == 18f)) || (vM_1 == 24f)) || (vM_1 == 25f)) || (vM_1 == 45f)) || (vM_1 == 5f)) || (vM_1 == 15f);
    let rubbedOakValue = rubbedOak;
    vesselHull = (phi9560Value || rubbedOakValue || (agedKind && (vM_1 < 53.5f)));
    let sampleValue = (vesselHull || cloth);
    let conditionValue86 = sampleValue && (vW_1.y > -0.6f);
    if conditionValue86 && (vW_1.y < 8.5f) {
        nearSea = exp(-max(vW_1.y, 0f) * select(0.62f, 0.34f, cloth));
        seaFace = smoothstep(-0.22f, 0.82f, -N_2.y * select(0.82f, 0.65f, cloth) + select(0.24f, 0.35f, cloth));
        sunLift = max(0f, L.y) * clouds.x;
        seaBounce = (unnamed.uWaterCol * (unnamed.uSunCol * sunLift * 1.15f + unnamed.uAmbTop * 0.52f) + unnamed.uAmbTop * 0.14f
            * (0.35f + 0.65f * sunLift)) * (1f - 0.82f * vaultShade);
        causticMod = 1f;
        let vesselHullValue2 = vesselHull;
        let sunLiftValue = sunLift;
        if (vesselHullValue2 && (sunLiftValue > 0.04f)) {
            // Integer wave counts keep the reflected patches fixed through a 256 m rebase.
            wp = vW_1.xz * 0.024543693f;
            rise = 0.45f * vW_1.y;
            c1_ = sin(dot(wp, vec2<f32>(133f, 82f)) + 3.4f * rise - unnamed.uT * 2.3f + sin(wp.y * 107f + 1.7f * rise + unnamed.uT
                * 1.4f));
            c2_ = sin(dot(wp, vec2<f32>(-88f, 158f)) + 1.1f * rise + unnamed.uT * 1.9f + sin(wp.x * 120f + 1.9f * rise - unnamed.uT
                * 1.2f));
            caustic = smoothstep(0.18f, 0.92f, 0.5f + 0.28f * c1_ + 0.28f * c2_);
            causticMod = causticMod + 0.55f * caustic * exp(-max(vW_1.y, 0f) * 0.9f) * direct.x;
        }
        col = col + alb_1 * seaBounce * seaFace * nearSea * causticMod * select(0.46f, 0.3f, cloth);
    }
    // The bamboo and slatted partition screen the deck lantern from the cabin.
    // The sheltered candle leaves a smaller pool on the table and nearby boards.
    toCandle = unnamed.uSecondLamp.xyz - vW_1;
    deckLight = unnamed.uLanternOn;
    candleLight = unnamed.uSecondLamp.w;
    if (unnamed.uShelterLight.w > 0f) {
        fromShelter = (vW_1 - unnamed.uShelterLight.xyz) * vec3<f32>(0.92f, 0.74f, 0.86f);
        deckLight = deckLight * mix(0.22f, 1f, smoothstep(0.65f, 1.75f, length(fromShelter)));
        candleLight = candleLight * exp2(-0.72f * dot(toCandle, toCandle));
    }
    if (deckLight > 0f) {
        lampRadianceDelta = unnamed.uLanternPos - vW_1;
        lampRadiancePower = deckLight;
        lampRadianceN = N_2;
        lampRadianceV = V_2;
        lampRadianceAlb = alb_1;
        lampRadianceGloss = gloss_1;
        lampRadianceSpecK = specK_1;
        let lampRadianceSample = lampRadiance(&lampRadianceDelta, &lampRadiancePower, &lampRadianceN, &lampRadianceV, &lampRadianceAlb,
            &lampRadianceGloss, &lampRadianceSpecK);
        col = col + lampRadianceSample;
    }
    if (candleLight > 0f) {
        lampRadianceDelta2 = toCandle;
        lampRadiancePower2 = candleLight;
        lampRadianceN2 = N_2;
        lampRadianceV2 = V_2;
        lampRadianceAlb2 = alb_1;
        lampRadianceGloss2 = gloss_1;
        lampRadianceSpecK2 = specK_1;
        let lampRadianceSample2 = lampRadiance(&lampRadianceDelta2, &lampRadiancePower2, &lampRadianceN2, &lampRadianceV2,
            &lampRadianceAlb2, &lampRadianceGloss2, &lampRadianceSpecK2);
        col = col + lampRadianceSample2;
    }
    if (trans > 0f) {
        incidence = max(vec2<f32>(dot(-N_2, L), dot(-N_2, unnamed.uMoonDir)), vec2(0f));
        forward = vec2(0.5f) + max(vec2<f32>(dot(-V_2, L), dot(-V_2, unnamed.uMoonDir)), vec2(0f)) * 0.5f;
        if cloth {
            sheet_1 = clamp(trans, 0f, 0.94f);
            fibreTint = mix(vec3<f32>(1f, 1f, 1f), unnamed.uCanvasColor / vec3(max(0.035f, unnamed.uCanvasColor.x)), vec3(0.47f * dye));
            warmSunFibre = fibreTint * mix(vec3<f32>(1.1f, 1.02f, 0.85f), vec3<f32>(1.18f, 1.01f, 0.78f), vec3(dye));
            skyBehind = diffuseSky(-N_2, L, unnamed.uAmbBot, unnamed.uDiffuseTop, unnamed.uHorizonBias);
            col = col + alb_1 * sheet_1 * (fibreTint * 0.91f * skyBehind - hemi * 0.24f);
            path_1 = incidence / max(vec2<f32>(0.01f, 0.01f), vec2(1f) - (vec2(1f) - incidence) * sheet_1);
            towardDisk = min(vec2<f32>(1f, 1f), vec2<f32>(dot(-V_2, L), dot(-V_2, unnamed.uMoonDir)));
            fibreLobe = exp((vec2(1f) - towardDisk) * -38f);
            through_1 = direct * incidence * path_1 * (forward * 0.82f * forward + fibreLobe * (4.9f * sheet_1));
            col = col + alb_1 * trans * (warmSunFibre * unnamed.uSunCol * through_1.x + fibreTint * unnamed.uMoonCol * through_1.y);
        } else {
            through_2 = mix(direct, clouds, vec2(0.24f)) * incidence * forward * forward;
            col = col + alb_1 * trans * (unnamed.uSunCol * through_2.x + unnamed.uMoonCol * through_2.y);
        }
    }
    if cloth {
        clothSheen = pow(1f - clamp(dot(N_2, V_2), 0f, 1f), 3.2f) * (0.22f + 0.78f * ndl_2) * (1f - surfaceWet * 0.6f);
        col = col + alb_1 * (sunlight * 0.065f + hemi * 0.045f) * clothSheen;
    }
    H = normalize(L + V_2);
    ndv = clamp(dot(N_2, V_2), 0f, 1f);
    col = col + sunlight * pow(max(dot(N_2, H), 0f), gloss_1) * specK_1 * ndl_2;
    if (!cloth) {
        col += sunlight * grazingSheen(N_2, V_2, L, gloss_1) * smoothstep(0.02f, 0.07f, specK_1);
    }
    let phi10069Value = (vM_1 == 5f) || (vM_1 == 15f);
    let rubbedOakValue2 = rubbedOak;
    let sampleValue2 = (phi10069Value || rubbedOakValue2);
    if (sampleValue2 || (vM_1 == 31f)) || (vM_1 == 22f) {
        coatFr = 0.04f + 0.54f * pow(1f - ndv, 3.6f);
        coatGloss = mix(68f, 148f, unnamed.uWet);
        coatMask = (0.28f + 0.72f * timberFilm) * smoothstep(-0.02f, 0.18f, ndl_2);
        col = col + sunlight * pow(max(dot(N_2, H), 0f), coatGloss) * coatFr * coatMask * 0.42f;
    }
    Hm = normalize(unnamed.uMoonDir + V_2);
    ndm = max(dot(N_2, unnamed.uMoonDir), 0f);
    col = col + moonlight * pow(max(dot(N_2, Hm), 0f), gloss_1) * specK_1 * ndm;
    moonShare = unnamed.uMoonCol.x / max(0.0001f, unnamed.uSunCol.x + unnamed.uMoonCol.x);
    nightFinish = smoothstep(0.25f, 0.75f, moonShare);
    let nightFinishValue = (nightFinish > 0f);
    conditionValue92 = nightFinishValue;
    if nightFinishValue {
        conditionValue92 = vesselHull || (vM_1 == 31f);
    }
    if conditionValue92 {
        moonDew = pow(1f - ndv, 3.1f) * (0.32f + 0.68f * ndm) * (1f - 0.8f * vaultShade);
        upSkylight = max(0f, N_2.y) * (1f - 0.8f * vaultShade);
        nightCoat = (unnamed.uAmbTop * 0.58f + moonlight * 1.15f) * mix(vec3<f32>(0.76f, 0.85f, 1f), alb_1 * 1.7f + vec3(0.2f),
            vec3(0.42f)) * moonDew * 0.28f;
        nightCoat = nightCoat + alb_1 * unnamed.uAmbTop * vec3<f32>(0.78f, 0.86f, 1.06f) * upSkylight * 0.38f;
        nightCoat = nightCoat + moonlight * pow(max(dot(N_2, Hm), 0f), max(gloss_1, 20f)) * max(specK_1, 0.12f) * ndm * 0.78f;
        col = col + nightCoat * nightFinish;
    }
    fr_1 = pow(1f - ndv, 5f);
    skyRay_1 = reflect(-V_2, N_2);
    skyProbeUVD5 = skyRay_1;
    let skyProbeUVSample5 = skyProbeUV(&skyProbeUVD5);
    let gloss1Value = gloss_1;
    skyRadianceAtUv7 = skyProbeUVSample5;
    skyRadianceAtLod7 = mix(5f, 1.4f, smoothstep(3f, 110f, gloss1Value));
    let skyRadianceAtSample7 = skyRadianceAt(&skyRadianceAtUv7, &skyRadianceAtLod7);
    skyEnv = skyRadianceAtSample7;
    nearSea_1 = unnamed.uWaterCol * (unnamed.uAmbTop + unnamed.uSunCol * 0.3f * max(0f, unnamed.uSunDir.y) + unnamed.uMoonCol * 0.6f
        * max(0f, unnamed.uMoonDir.y));
    skyEnv = mix(skyEnv, mix(skyEnv, nearSea_1, vec3(0.86f)), vec3(1f - smoothstep(-0.3f, 0.16f, skyRay_1.y)));
    col = col + (hemi * fr_1 * min(specK_1, 0.5f) * 0.6f * (1f - envK) + skyEnv * (0.04f + 0.96f * fr_1) * envK);
    col = col + emit;
    if (unnamed.uStrike.w > 0.001f) {
        lightningDeltaP = vW_1;
        let lightningDeltaSample = lightningDelta(&lightningDeltaP);
        delta_4 = lightningDeltaSample;
        strike_2 = delta_4 / vec3(max(length(delta_4), 1f));
        rim_4 = pow(max(dot(N_2, normalize(V_2 + strike_2)), 0f), gloss_1) * specK_1 * max(dot(N_2, strike_2), 0f);
        let alb1Value = alb_1;
        strikeSurfaceLightN = N_2;
        strikeSurfaceLightPoint = vW_1;
        let strikeSurfaceLightSample = strikeSurfaceLight(&strikeSurfaceLightN, &strikeSurfaceLightPoint);
        lightningIrradianceDelta = delta_4;
        let lightningIrradianceSample = lightningIrradiance(&lightningIrradianceDelta);
        col = col + (alb1Value * strikeSurfaceLightSample + vec3<f32>(0.54f, 0.66f, 0.86f) * (2.5f * lightningIrradianceSample) * rim_4);
    }
    d_2 = length(unnamed.uCamPos - vW_1);
    if (vM_1 == 7.4375f) {
        // Land and treetops share the same daylight or moonlit horizon in both views.
        horizonRay = normalize(vec3<f32>(-V_2.x, 0.015f + 0.5f * max(-V_2.y, 0f), -V_2.z));
        skyProbeUVD6 = horizonRay;
        let skyProbeUVSample6 = skyProbeUV(&skyProbeUVD6);
        skyRadianceAtUv8 = skyProbeUVSample6;
        skyRadianceAtLod8 = 1.3f;
        let skyRadianceAtSample8 = skyRadianceAt(&skyRadianceAtUv8, &skyRadianceAtLod8);
        air = skyRadianceAtSample8;
        col = mix(col, air * 0.97f, vec3(1f - exp(-d_2 * 0.00012f)));
    }
    col = mix(col, unnamed.uFogCol, vec3(1f - exp(-d_2 * unnamed.uFogDen)));
    let colValue = col;
    o = vec4<f32>(colValue.x, colValue.y, colValue.z, 1f);
    return;
}

@fragment
fn main(@location(4) vWash: vec2<f32>, @location(0) vW: vec3<f32>, @location(1) vN: vec3<f32>, @location(3) @interpolate(flat) vM: f32, @location(2) vC: vec3<f32>, @location(5) vUV: vec2<f32>, @builtin(position) leanPixel: vec4<f32>) -> @location(0) vec4<f32> {
    if richVessel {
    } else {
        if leanDissolveCell(leanPixel.xy) >= unnamed.uLeanShare {
            discard;
        }
    }
    // The far card of a tree keeps the grains below its share, the near tree those above.
    if inWoods {
        let grain = leanDissolveCell(leanPixel.xy);
        let hidden = select(1f + vWash.x - grain, grain - vWash.x, vWash.x >= 0f);
        if (hidden > 0f || vWash.x == 0f) {
            discard;
        }
    }
    // The share of a vessel the fog has closed over, the same grain through her whole depth (voyage/fog-ship.js).
    if leanDissolveCell(leanPixel.xy) < unnamed.uVeil {
        discard;
    }
    vWash_1 = vWash;
    vW_1 = vW;
    vN_1 = vN;
    vM_1 = vM;
    vC_1 = vC;
    vUV_1 = vUV;
    shadeVessel();
    return o;
}
//!include lean-dissolve.wgsl
