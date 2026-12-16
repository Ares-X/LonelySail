// Integrate sun- and moonlit spray, coastal fog and rain along the visible sea ray.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uInvRotationVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uForward: vec3<f32>,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uShade: vec3<f32>,
    uLit: vec3<f32>,
    uWorldOrigin: vec2<f32>,
    uTravel: vec2<f32>,
    uWind: vec2<f32>,
    uMist: vec4<f32>,
    uFogBank: vec4<f32>,
    uCoastalFog: vec2<f32>,
    uPineMist: vec3<f32>,
    uForest: vec4<f32>,
    uHearth: vec4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uTabletSpray: vec3<f32>,
    uSwell0_: vec4<f32>,
    uSwell1_: vec4<f32>,
    uSwell2_: vec4<f32>,
    uPhase: vec3<f32>,
    uSea: f32,
    uLantern: vec4<f32>,
    uBeacon: vec4<f32>,
}

@group(1) @binding(1)
var uDepth_sampler: sampler;
@group(1) @binding(0)
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4)
var uSkyReflection_sampler: sampler;
@group(1) @binding(3)
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6)
var uNoise_sampler: sampler;
@group(1) @binding(5)
var uNoise_image: texture_3d<f32>;
var<private> mistUV: vec2<f32>;
var<private> mistOutput: vec4<f32>;
@group(1) @binding(8)
var uPineShadow_sampler: sampler;
@group(1) @binding(7)
var uPineShadow_image: texture_2d<f32>;

@group(1) @binding(9)
var uPineHeights_image: texture_2d<f32>;
@group(1) @binding(10)
var uPineHeights_sampler: sampler;
@group(1) @binding(11)
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(12)
var uBoatShadow_sampler: sampler_comparison;

// The offshore march steps over entire trees. Integrate the last few metres
// to the eye separately, with small steps around the fire and roots.
fn forestAir(ray: vec3<f32>, distance: f32) -> vec4<f32> {
    let dawn = unnamed.uForest.x;
    let pools = unnamed.uForest.y;
    let fire = unnamed.uHearth;
    let fireOnly = dawn + pools <= 0.002f;
    let along = dot(ray,fire.xyz - unnamed.uEye);
    let start = select(0f, max(0f, along - 2.5f), fireOnly);
    let reach = min(distance, select(23f, along + 2.5f, fireOnly));
    if (fireOnly && (start >= reach || length(unnamed.uEye + ray*along - fire.xyz)>2.5f)) {
        return vec4(0f);
    }
    let forward = pow(max(dot(ray, unnamed.uSunDir), 0f), 6f);
    var light = vec3(0f);
    var trans = 1f;
    var prev = start;
    for (var i=1i; i<=24i; i++) {
        let q = f32(i) / 24f;
        let next = start + (reach-start) * q * (0.44f + 0.56f*q);
        let ds = next - prev;
        let t = (prev + next) * 0.5f;
        prev = next;
        let p = unnamed.uEye + ray*t;
        var above = p.y;
        if (unnamed.uForest.w>0f) {
            let groundUV = (p.xz - unnamed.uPineMist.xy) / 256f + vec2(0.5f);
            above -= textureSample(uPineHeights_image,uPineHeights_sampler,groundUV).x * 63.75f;
        }
        let drift = vec3((p.xz - unnamed.uTravel * 0.08f)*0.062f,p.y*0.14f);
        let veil = smoothstep(0.19f,0.78f,textureSampleLevel(uNoise_image,uNoise_sampler,drift,0f).x);
        let shelf = 1f - smoothstep(0.24f,1.35f+veil,above);
        let haze = dawn * (1f-smoothstep(2f,9f,above));
        let cool = pools * shelf;
        var density = (0.009f*haze + 0.043f*cool)*(0.3f + veil);
        var source = unnamed.uLit * (0.18f + shelf*0.27f);
        if (haze > 0.001f) {
            let s = (unnamed.uWorksLightVP * vec4(p,1f)).xyz * 0.5f + vec3(0.5f);
            let sun = textureSampleCompare(uBoatShadow_image,uBoatShadow_sampler,s.xy,1i,s.z-0.0002f);
            source += unnamed.uSunCol * (sun * (0.5f+forward*1.25f) * haze);
        }
        if (fire.w>0f) {
            let delta = p-fire.xyz;
            let d2 = dot(delta,delta);
            let warm = (1f-smoothstep(0.3f,6f,d2)) * fire.w;
            density += warm*(0.004f+veil*0.007f);
            source += vec3(1f,0.35f,0.09f) * (warm * 0.08f / (0.23f+d2));
        }
        let extinction = exp(-density * ds * (1f-smoothstep(14f,23f,t)));
        light += trans * (1f-extinction) * source;
        trans *= extinction;
    }
    return vec4(light,1f-trans);
}

fn lightningIrradiance(delta: vec3<f32>) -> f32 {
    return (unnamed.uStrike.w / (1f + (dot(delta, delta) * 0.00000625f)));
}

fn lightningDelta(p: vec3<f32>) -> vec3<f32> {
    return (unnamed.uStrike.xyz - p);
}

fn lightningSource(samplePosition: vec3<f32>, optical: f32) -> vec3<f32> {
    let spread = (lightningIrradiance((lightningDelta(samplePosition))));
    return (((vec3<f32>(0.67f, 0.79f, 1f) * spread) * 2.65f) * exp((-(max(0f, optical)) * 3f)));
}

fn noise3(noisePosition: vec3<f32>) -> f32 {
    return (textureSample(uNoise_image, uNoise_sampler, (noisePosition / vec3(32f)))).x;
}

fn skyRadianceAt(uv: vec2<f32>, lod: f32) -> vec3<f32> {
    return (textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, lod)).xyz;
}

fn skyProbeUV(d: vec3<f32>) -> vec2<f32> {
    var azimuth: f32;
    if (dot(d.xz, d.xz) > 0.00000001f) {
        azimuth = atan2(d.x, d.z);
    } else {
        azimuth = 0f;
    }
    let az = azimuth;
    return vec2<f32>(((az / 6.2831855f) + 0.5f), (asin(clamp(d.y, 0f, 1f)) / 1.5707963f));
}

fn deckTransmission(rel: vec3<f32>, key: vec3<f32>, probeMip: f32) -> f32 {
    let reach = (max(0f, (unnamed.uCloudBase - rel.y)) / max(key.y, 0.032f));
    let hit = (rel + (key * reach));
    return (textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, (skyProbeUV((normalize(hit)))), probeMip)).w;
}

fn forwardDepth(depthUV: vec2<f32>) -> f32 {
    let depthSample = (textureSample(uDepth_image, uDepth_sampler, depthUV)).x;
    return (unnamed.uProjZ.y / min(-0.000001f, (((2f * depthSample) - 1f) + unnamed.uProjZ.x)));
}

fn shadeSeaMist() {
    var verticalRay: f32;
    var sourceWeight: f32;
    var sourceDirection: vec3<f32>;
    var sourceColour: vec3<f32>;
    var pineForwardScatter: f32;
    var stationIndex: i32;
    let inverseViewProjection = unnamed.uInvRotationVP;
    let clipXY = ((mistUV * 2f) - vec2(1f));
    let h = (inverseViewProjection * vec4<f32>(clipXY.x, clipXY.y, 1f, 1f));
    let ray = normalize((h.xyz / vec3(h.w)));
    let dist = min(760f, ((forwardDepth(mistUV)) / max(0.18f, dot(ray, unnamed.uForward))));
    let ceiling = max(mix(((19f + (36f * unnamed.uMist.y)) + (5f * unnamed.uMist.x)), 129f, unnamed.uFogBank.z), (94f * unnamed.uMist.z));
    let bottom = -(max(6f, unnamed.uSea));
    if (abs(ray.y) > 0.0001f) {
        verticalRay = ray.y;
    } else {
        verticalRay = 0.0001f;
    }
    let invY = (1f / verticalRay);
    let a = ((bottom - unnamed.uEye.y) * invY);
    let b = ((ceiling - unnamed.uEye.y) * invY);
    let begin = max(0f, min(a, b));
    let end = min(dist, max(a, b));
    if (end <= begin) {
        mistOutput = vec4<f32>(0f, 0f, 0f, 0f);
        return;
    }
    var nearAir = vec4(0f);
    if (unnamed.uForest.x + unnamed.uForest.y + unnamed.uHearth.w > 0.002f) {
        nearAir = forestAir(ray,end);
    }
    if (unnamed.uForest.z < 0.5f) {
        mistOutput = nearAir;
        return;
    }
    // Blend light from the two horizons over one density field.
    let day = smoothstep(-0.13f, -0.016f, unnamed.uSunDir.y);
    var backlight: f32 = 0f;
    var cloudLight: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    var scatterDir: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    var beam: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    for (var i = 0i; i < 2i; i++) {
        if (i == 0i) {
            sourceWeight = day;
        } else {
            sourceWeight = (1f - day);
        }
        let weight = sourceWeight;
        if (weight <= 0f) {
            continue;
        }
        if (i == 0i) {
            sourceDirection = unnamed.uSunDir;
        } else {
            sourceDirection = unnamed.uMoonDir;
        }
        let sourceSkyDirection = sourceDirection;
        let toward = normalize((sourceSkyDirection + vec3<f32>(0f, 0.15f, 0f)));
        scatterDir = (scatterDir + (toward * weight));
        backlight = (backlight + (weight * pow(max(dot(ray, toward), 0f), 2.6f)));
        let mu = clamp(dot(ray, sourceSkyDirection), -1f, 1f);
        let phase = (0.51f / pow((1.49f - (1.4f * mu)), 1.5f));
        let beamWeight = weight;
        if (i == 0i) {
            sourceColour = unnamed.uSunCol;
        } else {
            sourceColour = unnamed.uMoonCol;
        }
        beam = (beam + (((sourceColour * beamWeight) * (0.042f * phase)) * smoothstep(-0.012f, 0.06f, sourceSkyDirection.y)));
        let probeWeight = weight;
        let nearTransmission = deckTransmission((ray * begin), sourceSkyDirection, 2.3f);
        cloudLight = (cloudLight + (vec3<f32>(nearTransmission, (deckTransmission((ray * mix(begin, end, 0.5f)), sourceSkyDirection, 2.3f)), (deckTransmission((ray * end), sourceSkyDirection, 2.3f))) * probeWeight));
    }
    let skyFill = (skyRadianceAt((skyProbeUV((normalize(vec3<f32>(ray.x, (0.32f + (0.32f * max(ray.y, 0f))), ray.z))))), 3.6f));
    let skyRim = min((skyFill * 1.15f), (unnamed.uLit * 1.9f));
    if (unnamed.uPineMist.z > 0.001f) {
        pineForwardScatter = pow(max(dot(ray, unnamed.uSunDir), 0f), 12f);
    } else {
        pineForwardScatter = 0f;
    }
    let pinePhase = pineForwardScatter;
    let waveOrigin = (vec3<f32>((unnamed.uSwell0_.z * dot(unnamed.uSwell0_.xy, unnamed.uEye.xz)), (unnamed.uSwell1_.z * dot(unnamed.uSwell1_.xy, unnamed.uEye.xz)), (unnamed.uSwell2_.z * dot(unnamed.uSwell2_.xy, unnamed.uEye.xz))) + unnamed.uPhase);
    let waveRate = vec3<f32>((unnamed.uSwell0_.z * dot(unnamed.uSwell0_.xy, ray.xz)), (unnamed.uSwell1_.z * dot(unnamed.uSwell1_.xy, ray.xz)), (unnamed.uSwell2_.z * dot(unnamed.uSwell2_.xy, ray.xz)));
    // Accumulate optical depth and radiance front to back along the depth-limited ray.
    var trans: f32 = 1f - nearAir.w;
    var previous: f32 = begin;
    var light: vec3<f32> = nearAir.xyz;
    let innerReef = (1f - smoothstep(735f, 846f, length((unnamed.uEye.xz - unnamed.uFogBank.xy))));
    let reefWeather = (unnamed.uFogBank.z * (1f - smoothstep(900f, 1320f, length((unnamed.uEye.xz - unnamed.uFogBank.xy)))));
    let blownSpray = ((smoothstep(0.08f, 0.56f, unnamed.uMist.x) * (1f - unnamed.uCoastalFog.y)) * (1f - reefWeather));
    let settledFog = (((unnamed.uMist.y * (1f - unnamed.uMist.z)) * (1f - smoothstep(0.05f, 0.52f, unnamed.uMist.x))) * (1f - reefWeather));
    let windPhase = vec3<f32>((unnamed.uSwell0_.z * dot(unnamed.uSwell0_.xy, unnamed.uWind)), (unnamed.uSwell1_.z * dot(unnamed.uSwell1_.xy, unnamed.uWind)), (unnamed.uSwell2_.z * dot(unnamed.uSwell2_.xy, unnamed.uWind)));
    for (var i_1 = 0i; i_1 < 28i; i_1++) {
        if (i_1 < 16i) {
            stationIndex = (i_1 + 1i);
        } else {
            stationIndex = (16i + (2i * (i_1 - 15i)));
        }
        let station = f32(stationIndex);
        let q = (station / 40f);
        let next = min(end, ((760f * q) * (0.06f + (0.94f * q))));
        if (next <= previous) {
            continue;
        }
        let ds = (next - previous);
        let t = (previous + (0.5f * ds));
        previous = next;
        let footprint = min(ds, (1.14f + (0.893f * (station - 0.5f))));
        let samplePoint = (unnamed.uEye + (ray * t));
        let world = (samplePoint.xz + unnamed.uWorldOrigin);
        let swellPhase = (waveOrigin + (waveRate * t));
        let swell = dot(sin(swellPhase), vec3<f32>(unnamed.uSwell0_.w, unnamed.uSwell1_.w, unnamed.uSwell2_.w));
        let z = (samplePoint.y - (swell * 0.85f));
        let drift = (world - (unnamed.uTravel * 3f));
        var mass: vec3<f32> = vec3<f32>((drift.x / 96f), (drift.y / 128f), (z / 27f));
        let bend = ((textureSample(uNoise_image, uNoise_sampler, ((mass * 0.125f) + vec3(0.23f)))).ywz - vec3(0.5f));
        mass = (mass + (bend * 1.6f));
        let curlOffset = (mass.xy - ((unnamed.uWind * z) * 0.0068f));
        mass.x = curlOffset.x;
        mass.y = curlOffset.y;
        let coarse = (noise3(mass));
        let roll = (noise3((((mass * 2f) + (bend * 0.72f)) + vec3(5f))));
        let billow = ((0.67f * coarse) + (0.33f * roll));
        let ridge = ((0.65f * billow) + (0.35f * (noise3((((mass * 0.5f) + bend) + vec3(8.7f))))));
        let bankTop = (3f + ((25f + (32f * unnamed.uMist.y)) * smoothstep(0.38f, 0.69f, ridge)));
        let curlP = (vec3<f32>((drift.x / 32f), (drift.y / 48f), (z / 9f)) + (bend * 2f));
        let curl = (((noise3(curlP)) * 0.66f) + ((noise3(((curlP * 2f) + vec3(5.4f)))) * 0.34f));
        let heightBand = (1f - smoothstep((bankTop * 0.56f), bankTop, (z + ((curl - 0.5f) * 13f))));
        let cloud = (smoothstep(0.415f, 0.63f, (ridge + ((curl - 0.5f) * 0.21f))) * heightBand);
        let strip = ((world - (unnamed.uTravel * 5f)) - ((unnamed.uWind * max(z, 0f)) * 1.6f));
        let loom = (vec3<f32>(((strip.x - (0.25f * strip.y)) / 16f), ((strip.y + (0.25f * strip.x)) / 32f), (z / 3.3f)) + (bend * 2f));
        var folded: f32 = 0.49f;
        var vapour: f32 = 0f;
        var edge: f32 = 0f;
        let foldFootprint = footprint;
        if ((z < 30f) && (foldFootprint < 34f)) {
            folded = mix(0.49f, (((noise3(loom)) * 0.62f) + ((noise3(((loom * 2f) + (bend * 1.8f)))) * 0.38f)), (1f - smoothstep(10f, 34f, footprint)));
            let detailFootprint = footprint;
            if ((z < 21f) && (detailFootprint < 33f)) {
                let swirl = (textureSample(uNoise_image, uNoise_sampler, ((loom * 0.125f) + vec3(0.71f)))).ywz;
                let detail = ((loom * 1.75f) + ((swirl - vec3(0.5f)) * 3.7f));
                let strand = (((0.63f * (noise3(detail))) + (0.25f * (noise3(((detail * 2f) + (swirl * 1.5f)))))) + (0.12f * (noise3((detail * 4f)))));
                let lift = ((0.6f + (2.8f * (1f + sin((swellPhase.x + (0.55f * sin(swellPhase.y))))))) + (2.7f * swirl.y));
                let shell = (abs((z - lift)) / (2f + (5f * swirl.z)));
                let shape = (strand - (0.21f * shell));
                vapour = ((smoothstep(0.39f, 0.64f, shape) * smoothstep(0.4f, 0.69f, (folded + (0.09f * swirl.x)))) * (1f - smoothstep(10f, 30f, footprint)));
                edge = ((1f - smoothstep(0.42f, 0.66f, shape)) * (0.48f + (0.52f * swirl.z)));
            }
        }
        let wispTop = ((1.1f + (unnamed.uSea * 0.26f)) + (5.2f * smoothstep(0.38f, 0.72f, folded)));
        let ribbons = (smoothstep(0.42f, 0.71f, folded) * (1f - smoothstep((wispTop * 0.33f), wispTop, z)));
        let blown = (strip + ((unnamed.uWind * (curl - 0.5f)) * 10f));
        let cellUV = (vec3<f32>(((blown.x - (0.25f * blown.y)) / 128f), ((blown.y + (0.25f * blown.x)) / 192f), (z / 50f)) + (bend * 0.12f));
        let cells = (textureSample(uNoise_image, uNoise_sampler, cellUV));
        let layerHeight = ((1f + (13f * cells.w)) + (6f * (curl - 0.42f)));
        let layerDensity = (((((cells.z * 0.71f) + (cells.y * 0.29f)) + (0.23f * (cells.x - 0.5f))) + (0.18f * (folded - 0.5f))) - (abs((z - layerHeight)) / 31f));
        let scud = ((smoothstep(0.46f, 0.68f, layerDensity) * smoothstep(1f, 4f, z)) * (1f - smoothstep(16f, 30f, z)));
        let fetch = smoothstep(16f, 115f, t);
        var density: f32 = ((((unnamed.uMist.x * 0.0027f) + (unnamed.uMist.y * 0.0022f)) * ribbons) + ((((unnamed.uMist.x * 0.045f) + (unnamed.uMist.y * 0.035f)) * vapour) * smoothstep(5f, 27f, t)));
        density = (density * (1f - ((0.54f * unnamed.uCoastalFog.x) * smoothstep(46f, 165f, t))));
        density = (density + (((1f - (0.81f * unnamed.uCoastalFog.x)) * fetch) * (((((unnamed.uMist.x * 0.0028f) + (unnamed.uMist.y * 0.0068f)) * cloud) + ((unnamed.uMist.y * 0.00022f) * heightBand)) + (((unnamed.uMist.x * 0.013f) + (unnamed.uMist.y * 0.028f)) * scud))));
        if (blownSpray > 0.001f) {
            let driftUV = ((drift - ((unnamed.uWind * z) * 0.9f)) / vec2<f32>(512f, 384f));
            let gustCell = (textureSample(uNoise_image, uNoise_sampler, vec3<f32>(driftUV.x, driftUV.y, (0.38f + (z / 112f)))));
            let pocket = smoothstep(0.37f, 0.68f, (((0.63f * gustCell.y) + (0.37f * gustCell.z)) + (0.2f * (curl - 0.5f))));
            let loft = max(samplePoint.y, 0f);
            let run = ((3f + (2.5f * loft)) + (8f * curl));
            let source = dot(sin((swellPhase - (windPhase * run))), vec3<f32>(unnamed.uSwell0_.w, unnamed.uSwell1_.w, unnamed.uSwell2_.w));
            let crestLift = smoothstep(-0.04f, 0.34f, (source / max(0.5f, unnamed.uSea)));
            let plumeHeight = ((source + 0.7f) + (run * (0.09f + (0.19f * gustCell.w))));
            let plume = exp((-(abs((samplePoint.y - plumeHeight))) / (0.85f + (2.4f * gustCell.y))));
            let fibres = smoothstep(0.31f, 0.69f, (((0.48f * folded) + (0.32f * curl)) + (0.2f * cells.z)));
            density = mix(density, (((density * (0.027f + (((0.29f * pocket) * pocket) * pocket))) * smoothstep(5f, 32f, t)) + (((((0.02f * pocket) * crestLift) * plume) * fibres) * smoothstep(9f, 36f, t))), blownSpray);
        }
        density = (density * (mix(1f, mix(0.085f, 0.48f, smoothstep(18f, 115f, t)), unnamed.uCoastalFog.y) * smoothstep(-4f, 1f, (z + (unnamed.uSea * 0.42f)))));
        if (settledFog > 0.001f) {
            let top = ((2.2f + (9f * unnamed.uMist.y)) * (0.45f + (1.25f * ridge)));
            let inversion = (1f - smoothstep((top * 0.35f), (top + 1.5f), (z + (1.9f * (curl - 0.5f)))));
            let patchCover = smoothstep(0.31f, 0.63f, (billow + (0.17f * (curl - 0.5f))));
            // Let still fog gather just beyond the rig, with gaps between
            // wind-blown folds. Rain and high scud retain their longer fetch.
            let reach = mix(fetch, smoothstep(16f, 42f, t), unnamed.uCoastalFog.y);
            let shelf = settledFog * inversion * patchCover * reach * (1f - unnamed.uPineMist.z);
            let pockets = smoothstep(0.45f, 0.67f, folded);
            let extinction = 0.0024f + 0.026f * pockets * unnamed.uCoastalFog.y;
            density += extinction * shelf * smoothstep(-2f, 1f, z);
        }
        // The surface pass already accounts for uniform marine extinction.
        // Still fog pools at sea level. Keep the broken banks, thinning
        // the extra layer above the inversion on a rising sight line.
        density *= 1f - unnamed.uCoastalFog.y * mix(.32f,.94f,smoothstep(3f,16f,z));
        let coast = (samplePoint.xz - unnamed.uFogBank.xy);
        let foreground = smoothstep(25f, 135f, t);
        let spume = (smoothstep(0.3f, 0.77f, vapour) * (1f - smoothstep(1.4f, 5.8f, z)));
        let bank = ((unnamed.uFogBank.z * (1f - smoothstep(620f, 1100f, length(coast)))) * mix(foreground, (1f - ((0.48f * (1f - foreground)) * spume)), innerReef));
        var seam: f32 = 0f;
        var wisp: f32 = 0f;
        var coastLight: f32 = 0f;
        var innerGlint: f32 = 0f;
        if (bank > 0.001f) {
            let crosswind = dot(coast, vec2<f32>(0.727f, -0.687f));
            let downwind = dot(coast, vec2<f32>(0.687f, 0.727f));
            let curlHeight = ((14f * (curl - 0.48f)) + (8f * sin(((crosswind * 0.017f) + (downwind * 0.013f)))));
            let alt = (z - (((22f + (0.22f * crosswind)) - (0.073f * downwind)) + curlHeight));
            let flank = exp((-(((downwind - 110f) / 167f)) * ((downwind - 110f) / 167f)));
            let fogShelf = (exp((-((alt / (12f + (12f * roll)))) * (alt / (12f + (12f * roll))))) * flank);
            let second = exp(((-((((alt - 33f) - (12f * curl)) / 15f)) * (((alt - 33f) - (12f * curl)) / 15f)) - (((downwind + 53f) / 96f) * ((downwind + 53f) / 96f))));
            let scoured = (vec3<f32>((crosswind * 0.051f), (alt * 0.119f), (downwind * 0.059f)) + (bend * 0.9f));
            let fibre = (noise3((scoured + vec3<f32>((curl * 2.1f), (roll * 1.42f), 0f))));
            let tuft = vec3<f32>(((crosswind + (0.11f * downwind)) / 11.8f), (((z - (0.32f * crosswind)) + (0.055f * downwind)) / 4.85f), (downwind / 61f));
            let helix = (noise3((tuft + vec3<f32>((0.71f * roll), (1.8f * curl), (0.33f * fibre)))));
            let splinter = (noise3(((tuft * 1.89f) + vec3<f32>(helix, (-1.16f * roll), fibre))));
            let lint = ((0.63f * helix) + (0.37f * splinter));
            let shred = (((0.33f * curl) + (0.4f * fibre)) + (0.27f * lint));
            seam = (fogShelf * smoothstep(0.32f, 0.69f, shred));
            wisp = (second * smoothstep(0.43f, 0.73f, ((0.65f * shred) + (0.35f * ridge))));
            let crestAir = (((0.00082f * ribbons) + (0.0018f * scud)) + (0.0042f * vapour));
            var brine: f32 = exp(((-(((downwind - 312f) / 94f)) * ((downwind - 312f) / 94f)) - ((((z - 6f) - (6f * curl)) / 11f) * (((z - 6f) - (6f * curl)) / 11f))));
            brine = (brine * smoothstep(0.26f, 0.61f, ((0.51f * ridge) + (0.49f * fibre))));
            let apron = (((exp((-(((downwind - 282f) / 122f)) * ((downwind - 282f) / 122f))) * smoothstep(0.36f, 0.66f, lint)) * smoothstep(-3f, 3.5f, z)) * (1f - smoothstep(14f, 74f, z)));
            var lifted: f32 = (fetch * ((((0.017f * seam) + (0.021f * wisp)) + (0.022f * brine)) + (0.013f * apron)));
            if (innerReef > 0.001f) {
                let lipUVW = (vec3<f32>((crosswind / 43f), (((z - (0.34f * crosswind)) + (0.035f * downwind)) / 14f), (downwind / 79f)) + vec3<f32>((-(unnamed.uTravel.x) * 0.033f), (1.33f * curl), (unnamed.uTravel.y * 0.02f)));
                let sprayRoll = (noise3((lipUVW + (bend * 1.9f))));
                let fillet = (noise3(((lipUVW * 2.83f) + vec3<f32>((2.1f * sprayRoll), lint, -(fibre)))));
                let breaking = smoothstep(0.36f, 0.8f, (noise3(((lipUVW * 6.8f) + vec3<f32>((1.4f * fillet), (1.9f * fibre), lint)))));
                let airPocket = smoothstep(0.34f, 0.73f, (((0.56f * sprayRoll) + (0.29f * lint)) + (0.15f * fillet)));
                let surf = (smoothstep(2f, 13f, z) * smoothstep(43f, 145f, t));
                lifted = (lifted * mix(1f, (0.1f + (1.57f * airPocket)), (innerReef * surf)));
                innerGlint = ((innerReef * surf) * (((airPocket - 0.51f) * ((0.53f + (0.53f * fillet)) + (0.37f * breaking))) - ((0.29f * (1f - smoothstep(12f, 52f, z))) * (1f - (0.84f * exp(-(pow(abs(((crosswind + 120f) / 62f)), 2f))))))));
            }
            let seaAir = ((crestAir + lifted) * smoothstep(-4f, 1f, (z + (unnamed.uSea * 0.42f))));
            density = mix(density, seaAir, bank);
            let exposed = smoothstep(0.35f, 0.71f, ((lint + (0.13f * fibre)) - (0.09f * ridge)));
            coastLight = ((((((0.07f + (0.18f * curl)) + (0.12f * fibre)) + (0.28f * exposed)) + ((0.49f * smoothstep(0.32f, 0.7f, fibre)) * fogShelf)) + (0.17f * brine)) + ((0.2f * apron) * exposed));
        }
        let clearWaterline = (unnamed.uFogBank.w * (1f - smoothstep(950f, 1520f, length(coast))));
        density = (density * mix(1f, mix(0.21f, 0.84f, smoothstep(8f, 52f, z)), clearWaterline));
        let pineAir = (unnamed.uPineMist.z * (1f - smoothstep(105f, 225f, length((samplePoint.xz - unnamed.uPineMist.xy)))));
        if (pineAir > 0.001f) {
            let pineFogShelf = exp((-(abs((z - (7f + (7f * curl))))) * 0.09f));
            density = (density + ((((pineAir * 0.0031f) * pineFogShelf) * (0.38f + (1.2f * cloud))) * fetch));
        }
        var rainExt: f32 = 0f;
        if (unnamed.uMist.z > 0.001f) {
            let fallFoot = ((world - (unnamed.uTravel * 4f)) + ((unnamed.uWind * max(samplePoint.y, 0f)) * unnamed.uMist.w));
            let rainUV = (fallFoot / vec2<f32>(384f, 512f));
            let rainCell = (textureSample(uNoise_image, uNoise_sampler, vec3<f32>(rainUV.x, rainUV.y, (0.43f + (samplePoint.y / 320f)))));
            let wet = smoothstep(0.3f, 0.73f, (((0.66f * rainCell.y) + (0.34f * rainCell.z)) + (0.13f * (curl - 0.5f))));
            let aloft = (1f - smoothstep((18f * unnamed.uMist.z), (94f * unnamed.uMist.z), samplePoint.y));
            rainExt = (((((((0.0023f * unnamed.uMist.z) * wet) * wet) * aloft) * fetch) * (1f - bank)) * smoothstep(-4f, 1f, (z + (unnamed.uSea * 0.42f))));
            density = (density + rainExt);
        }
        var breakingShelf: f32 = 0f;
        let reefHeight = z;
        if ((unnamed.uTabletSpray.z > 0.001f) && (reefHeight < 11f)) {
            let reef = (samplePoint.xz - unnamed.uTabletSpray.xy);
            let spraySourcePosition = (reef - ((unnamed.uWind * max(0f, z)) * 1.32f));
            let right = ((spraySourcePosition - vec2<f32>(18f, 21f)) / vec2<f32>(22f, 16f));
            let left = ((spraySourcePosition - vec2<f32>(-17f, 25f)) / vec2<f32>(19f, 13f));
            let reefSource = max(exp(-(dot(right, right))), (0.77f * exp(-(dot(left, left)))));
            let kick = (0.45f + (0.55f * smoothstep(-0.45f, 0.48f, (swell / max(0.25f, (unnamed.uSea * 0.5f))))));
            let height = ((1.55f + ((4.9f * curl) * kick)) + (1.8f * folded));
            breakingShelf = ((((unnamed.uTabletSpray.z * reefSource) * (1f - smoothstep(0.7f, height, max(z, 0f)))) * smoothstep(0.23f, 0.76f, ((0.66f * folded) + (0.34f * curl)))) * (0.42f + (0.58f * kick)));
            density = (density + (0.094f * breakingShelf));
        }
        let attenuation = exp((-(density) * ds));
        let rim = clamp(((((0.56f - (0.74f * cloud)) + (0.38f * curl)) + ((0.3f * heightBand) * roll)) + (backlight * 0.42f)), 0f, 1f);
        var radiance: vec3<f32> = mix(unnamed.uShade, unnamed.uLit, vec3(rim));
        radiance = mix(radiance, (unnamed.uLit * (1f + (edge * 0.6f))), vec3((smoothstep(0.045f, 0.46f, vapour) * 0.84f)));
        if (scud > 0.01f) {
            let upwind = (textureSample(uNoise_image, uNoise_sampler, (cellUV + (vec3<f32>((scatterDir.x / 128f), (scatterDir.z / 192f), (max(0.35f, scatterDir.y) / 50f)) * 6f))));
            let scudExposure = clamp((((0.56f + ((cells.z - upwind.z) * 1.6f)) + (0.4f * (curl - 0.45f))) + (backlight * 0.25f)), 0f, 1f);
            radiance = mix(radiance, mix((unnamed.uShade * 0.85f), (unnamed.uLit * 1.23f), vec3(scudExposure)), vec3(smoothstep(0.02f, 0.65f, scud)));
        }
        let lane = ((t - begin) / max(1f, (end - begin)));
        let opening = mix(mix(cloudLight.x, cloudLight.y, min((2f * lane), 1f)), cloudLight.z, max(((2f * lane) - 1f), 0f));
        let skySide = clamp((((0.23f + (0.44f * edge)) + (0.25f * backlight)) - (0.18f * cloud)), 0f, 0.86f);
        radiance = mix((radiance * (0.73f + (0.27f * opening))), skyRim, vec3((skySide * (0.44f + (0.42f * opening)))));
        if (unnamed.uCoastalFog.y > 0.001f) {
            let skin = ((1f - smoothstep(0.06f, 0.8f, cloud)) * (0.57f + (0.43f * edge)));
            let marine = ((radiance * ((0.69f + (0.2f * skin)) + (0.11f * opening))) + (((skyRim * skin) * (0.13f + (0.61f * backlight))) * (0.67f + (0.33f * opening))));
            radiance = mix(radiance, marine, vec3(unnamed.uCoastalFog.y));
        }
        let clearAirLight = ((1f - (0.78f * cloud)) * (0.42f + (0.58f * curl)));
        radiance = (radiance + ((beam * opening) * clearAirLight));
        if (bank > 0.001f) {
            let shade = (unnamed.uShade * vec3<f32>(0.49f, 0.51f, 0.49f));
            var gleam: vec3<f32> = (unnamed.uLit * vec3<f32>(0.65f, 0.66f, 0.63f));
            gleam = (gleam * (1f + (0.54f * max(0f, innerGlint))));
            radiance = mix(radiance, mix(shade, gleam, vec3(clamp(((coastLight + (0.12f * wisp)) + innerGlint), 0f, 1f))), vec3(bank));
        }
        if (pineAir > 0.001f) {
            let skyline = ((textureSample(uPineShadow_image, uPineShadow_sampler, (((samplePoint.xz - unnamed.uPineMist.xy) / vec2(480f)) + vec2(0.5f)))).xy * 63.75f);
            let block = (smoothstep(vec2((samplePoint.y - 1.1f)), vec2((samplePoint.y + 1.1f)), skyline) * smoothstep(vec2<f32>(0f, 0f), vec2<f32>(0.7f, 0.7f), skyline));
            let sun = (1f - max(block.x, (0.74f * block.y)));
            let pineShade = ((unnamed.uShade * vec3<f32>(0.72f, 0.85f, 1f)) * (0.72f + (0.32f * curl)));
            let illuminated = (pineShade + (((unnamed.uSunCol * vec3<f32>(1.24f, 0.84f, 0.58f)) * ((0.24f * pinePhase) + (sun * (0.13f + (3f * pinePhase))))) * (0.63f + (0.59f * curl))));
            radiance = mix(radiance, illuminated, vec3(pineAir));
        }
        if (rainExt > 0f) {
            let scattered = mix(unnamed.uShade, skyRim, vec3(((0.36f + (0.34f * backlight)) + (0.19f * opening))));
            radiance = mix(radiance, scattered, vec3((rainExt / max(density, 0.0000001f))));
        }
        radiance = mix(radiance, ((unnamed.uLit * vec3<f32>(0.94f, 1.02f, 1.04f)) * (1.04f + (0.36f * curl))), vec3(min(1f, (breakingShelf * 2.1f))));
        if (unnamed.uStrike.w > 0.001f) {
            radiance = (radiance + ((lightningSource(samplePoint, 0f)) * 0.7f));
        }
        light = (light + (radiance * (trans * (1f - attenuation))));
        trans = (trans * attenuation);
        let nextDistance = next;
        let lastDistance = end;
        if ((trans < 0.025f) || (nextDistance >= lastDistance)) {
            break;
        }
    }
    mistOutput = vec4<f32>(light.x, light.y, light.z, (1f - trans));
}

//!include lantern-in-fog.wgsl

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    mistUV = vUv;
    shadeSeaMist();
    // uLantern and uBeacon: the ship's lantern and the nearest lighthouse, each with the scattering coefficient per
    // metre of the fog droplets around it while it burns.
    var glow = vec3<f32>(0f);
    if (unnamed.uLantern.w > 0f) { glow += LAMP * lampGlow(vUv, unnamed.uLantern.xyz, LAMP_REACH, unnamed.uLantern.w); }
    if (unnamed.uBeacon.w > 0f) { glow += BEACON * lampGlow(vUv, unnamed.uBeacon.xyz, 0f, unnamed.uBeacon.w); }
    mistOutput = vec4<f32>(mistOutput.rgb + glow, mistOutput.a);
    return mistOutput;
}
