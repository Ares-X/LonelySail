// Hand-maintained ocean surface shading.
// Frozen GLSL: 5d56a38, ocean.frag; first native WebGPU reference: f83c785.
// Uniform names, order and 16-byte Padded_* array strides are reflected by src/render/gpu.js.
diagnostic(off, derivative_uniformity);
struct Padded_f32 {
    value: vec4<f32>,
}

struct Padded_i32 {
    value: vec4<i32>,
}

struct gl_DefaultUniformBlock {
    uTide: f32,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uZenith: vec3<f32>,
    uHorizon: vec3<f32>,
    uHorAnti: vec3<f32>,
    uGlowCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uFogDen: f32,
    uSkyFog: f32,
    uNight: f32,
    uSeaFire: f32,
    uSkyEye: vec3<f32>,
    uSquall: vec2<f32>,
    uWeatherMix: vec4<f32>,
    uMythBearing: vec2<f32>,
    uMythBank: vec4<f32>,
    uCoastalBank: vec4<f32>,
    uNearestShower: f32,
    uShowerBlend: array<Padded_f32, 16>,
    uShowerReady: f32,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uWaistRise: f32,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uBoatPos: vec3<f32>,
    uAftTaper: f32,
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
    uFoamAmt: f32,
    uStreak: f32,
    uBio: f32,
    uRain: f32,
    uWaveH: f32,
    uRough: f32,
    uMirror: f32,
    uFineTurn: f32,
    uWorldT: f32,
    uNearTile: vec4<f32>,
    uNearCentre: vec3<f32>,
    uFrothTile: vec4<f32>,
    uIslA: array<vec4<f32>, 6>,
    uIslB: array<vec4<f32>, 6>,
    uIslC: array<vec4<f32>, 6>,
    uIslN: f32,
    uShallow: vec3<f32>,
    uSurveyLayer: array<Padded_i32, 6>,
    uSchool: array<vec4<f32>, 6>,
    uWhale: vec4<f32>,
    uWhalePose: vec4<f32>, // cosine and sine of her pitch, her scale, how flat she lies on her side
    uWhaleWash: array<vec4<f32>, 6>, // where a body broke the sea, for how long by its own measure, and its size
    uPod: array<vec4<f32>, 5>, // dolphins: where, height, metres to a unit of the body (none at 0)
    uPodPose: array<vec4<f32>, 5>, // course, steepness, how far it lies on its side
    uHookFish: vec4<f32>,
    uHookHeading: vec4<f32>,
    uWhaleImpact: vec4<f32>,
    uWhaleGlow: f32,
    uSwimmerLight: vec2<f32>,
    uSwimmerArea: vec4<f32>,
    uDaySea: vec3<f32>,
    uWindDir: vec2<f32>,
    uWindTravel: vec2<f32>,
    uWesterly: f32,
    uGaleSea: vec2<f32>,
    uCombAxes: vec4<f32>,
    uCombSea: vec2<f32>,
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
    // The side of the baked tile of metre and decimetre ripples (render/passes/ripples.js).
    uRippleTile: f32,
    uLeanShare: f32,
    uShower: array<vec4<f32>, 6>,
    uShowerStorm: array<vec4<f32>, 6>,
    uWeatherEye: vec3<f32>,
    uCloudWind: vec2<f32>,
    // Something very large deep under the boat (voyage/deep-shadow.js): x, z, heading and how much of it the water lets
    // through, then the metres down to its back and the turn of its slow swimming.
    uDeep: vec4<f32>,
    uDeepSwim: vec2<f32>,
    // The current around the boat (render/passes/ocean.js): how far it has carried the surface, how plainly that shows,
    // and the share of the second of the two neighbouring bearings in uStreamAxes.
    uStream: vec4<f32>,
    uStreamAxes: vec4<f32>,
    // The strand (strand.wgsl).
    uStrand: array<vec4<f32>, 3>,
    uSwash: vec4<f32>,
    uSurf: f32,
    uWetMark: f32,
}

struct SchoolPoses {
    uSchoolFish: array<vec4<f32>, 60>,
    uSchoolStroke: array<vec4<f32>, 60>,
    uSchoolFlank: array<vec4<f32>, 6>,
    uSchoolBelly: array<vec4<f32>, 6>,
}

// How much of the light from below a long body stops, and the still water it leaves above and behind it. It lies deep, so
// the eye's ray is bent and followed down to it, and the faces of the swell move its edge. The shoulders ride highest;
// the head and the tail hang deeper and go off into the dark, so no view shows the whole of it.
fn deepBody(at: vec2<f32>, V: vec3<f32>, face: vec2<f32>) -> vec2<f32> {
    let depth = unnamed.uDeepSwim.x;
    let bent = V.xz / 1.34f;
    let below = at - bent / sqrt(max(1f - dot(bent, bent), 0.05f)) * depth - face * depth * 0.25f - unnamed.uDeep.xy;
    let above = at - unnamed.uDeep.xy;
    let ahead = vec2<f32>(sin(unnamed.uDeep.z), cos(unnamed.uDeep.z));
    let across = vec2<f32>(ahead.y, -ahead.x);
    let s = 0.5f - dot(below, ahead) / 68f;
    let sway = 4.2f * s * s * sin(unnamed.uDeepSwim.y - 5.4f * s);
    let half_ = 18.5f * pow(clamp(s, 0f, 1f), 0.45f) * pow(clamp(1f - s, 0f, 1f), 1.15f);
    let soft = 1.2f + 0.12f * depth;
    let side = abs(dot(below, across) - sway);
    let hung = 26f * (s - 0.3f) * (s - 0.3f) + 9f * (1f - smoothstep(0f, 0.16f, s));
    let shade = (1f - smoothstep(half_ - soft, half_ + soft, side)) * smoothstep(0f, 0.7f * soft, half_) * exp(-hung / 8f);
    let print = vec2<f32>(dot(above, across) / 11f, (dot(above, ahead) + 9f) / 34f);
    return vec2<f32>(shade, exp(-2.2f * dot(print, print))) * unnamed.uDeep.w;
}

// The reef temple's trench, a third of this shader, in the program drawn near the temple alone (PR.oceanTemple). A
// compiler drops the branch where it is false, and FXC under WebGL2 on Windows did not finish the whole in 89 s (#611).
override withTrench: bool = false;
// False in the lean sea drawn while this one compiles without a program cache (src/render/startup.js, #611): no wakes,
// bow wave, rain, gale streaks, caustics, far-sea life or offshore air.
override richSea: bool = true;
var<private> clearSun: f32;
@group(1) @binding(30)
var uVesselReflection_image: texture_2d<f32>;
@group(1) @binding(31)
var uVesselReflection_sampler: sampler;
@group(1) @binding(28)
var uHullSlope_image: texture_2d<f32>;
@group(1) @binding(29)
var uHullSlope_sampler: sampler;
@group(1) @binding(32)
var uFroth_image: texture_2d<f32>;
@group(1) @binding(33)
var uFroth_sampler: sampler;
@group(1) @binding(34)
var uFrothDrift_image: texture_2d<f32>;
@group(1) @binding(35)
var uFrothDrift_sampler: sampler;
@group(1) @binding(36)
var uBubbleRaft_image: texture_2d<f32>;
@group(1) @binding(37)
var uBubbleRaft_sampler: sampler;
@group(1) @binding(1) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(0) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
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
@group(1) @binding(14) 
var uShoreSurvey_sampler: sampler;
@group(1) @binding(13) 
var uShoreSurvey_image: texture_2d_array<f32>;
@group(1) @binding(23) 
var uSceneReflection_sampler: sampler;
@group(1) @binding(22) 
var uSceneReflection_image: texture_2d<f32>;
@group(1) @binding(15) 
var<uniform> unnamed_1: SchoolPoses;
@group(1) @binding(24)
var uRipples_image: texture_2d_array<f32>;
@group(1) @binding(25)
var uRipples_sampler: sampler;
@group(1) @binding(17) 
var uSwimmerMap_sampler: sampler;
@group(1) @binding(16) 
var uSwimmerMap_image: texture_2d<f32>;
@group(1) @binding(38)
var uStrandMap_image: texture_2d_array<f32>;
@group(1) @binding(39)
var uStrandMap_sampler: sampler;

fn lightningIrradiance(delta: vec3<f32>) -> f32 {
    return unnamed.uStrike.w / (1f + dot(delta, delta) * 0.00000625f);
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
    let atlasWidth = i32(textureDimensions(atlas_image, 0).x);
    let atlasWidthF = f32(atlasWidth);
    let stripWidth = atlasWidth / 16i;
    let x: f32 = uv.x * atlasWidthF - 0.5f;
    let left: i32 = i32(floor(x));
    let right: i32 = left + 1i;
    let leftValue = left + atlasWidth;
    // Wrap azimuth, including between the final and first strip. Interpolate
    // each neighbour at its own time before filtering across a strip boundary.
    let leftStrip: i32 = (leftValue - i32(floor(f32(leftValue) / atlasWidthF)) * atlasWidth) / stripWidth;
    let rightValue = right + atlasWidth;
    let rightStrip: i32 = (rightValue - i32(floor(f32(rightValue) / atlasWidthF)) * atlasWidth) / stripWidth;
    let a: f32 = unnamed.uShowerBlend[leftStrip].value.x;
    let b: f32 = unnamed.uShowerBlend[rightStrip].value.x;
    if (a == b) {
        return blendShowerLayers(atlas_image, atlas_sampler, uv, a);
    }
    let leftUV: vec2<f32> = vec2<f32>((f32(left) + 0.5f) / atlasWidthF, uv.y);
    let rightUV: vec2<f32> = vec2<f32>((f32(right) + 0.5f) / atlasWidthF, uv.y);
    let blendShowerLayersSample = blendShowerLayers(atlas_image, atlas_sampler, leftUV, a);
    return mix(blendShowerLayersSample, blendShowerLayers(atlas_image, atlas_sampler, rightUV, b), vec4(fract(x)));
}

fn showerUV(d: vec3<f32>) -> vec2<f32> {
    var azimuthForAtlas: f32;
    if (dot(d.xz, d.xz) > 0.0000001f) {
        azimuthForAtlas = atan2(d.x, d.z);
    } else {
        azimuthForAtlas = 0f;
    }
    let az: f32 = azimuthForAtlas;
    let h: f32 = (asin(clamp(d.y, -1f, 1f)) - -0.23f) / 1.8007963f;
    return vec2<f32>(az / 6.2831855f + 0.5f, sqrt(max(0f, h)));
}

// Clip the contribution of the rain column at the first actual surface hit, not at the end of the view ray.
fn offshoreView(d: vec3<f32>, range: f32, fairCover: f32, col: ptr<function, vec3<f32>>, water: ptr<function, f32>) {
    var rainPathFraction: f32;
    var visible: f32 = (1f - unnamed.uWeatherMix.z) * (1f - 0.66f * unnamed.uNight) * (1f - unnamed.uSquall.x);
    if ((((unnamed.uShowerReady < 0.5f) || (visible < 0.002f)) || (range < unnamed.uNearestShower)) || (d.y < -0.22797753f)) {
        return;
    }
    let uv: vec2<f32> = showerUV(d);
    var cloud: vec4<f32> = sampleShowerAtlas(uShowerLight_image, uShowerLight_sampler, uv);
    if (cloud.w < 0.001f) {
        return;
    }
    let path: vec4<f32> = sampleShowerAtlas(uShowerDepth_image, uShowerDepth_sampler, uv);
    // The distance channels are premultiplied too, keeping sky gaps from
    // pulling the depth towards the eye at the sides of a fall.
    let distances: vec3<f32> = path.yzw * (16000f / cloud.w);
    let first: f32 = distances.x;
    let centre: f32 = max(first + 1f, distances.y);
    let last: f32 = max(centre + 1f, distances.z);
    if (range < centre) {
        rainPathFraction = 0.5f * smoothstep(first, centre, range);
    } else {
        rainPathFraction = 0.5f + 0.5f * smoothstep(centre, last, range);
    }
    let fraction: f32 = rainPathFraction;
    let fairRange: f32 = unnamed.uCloudBase / max(0.015f, d.y);
    visible = visible * (fraction * (1f - fairCover * smoothstep(0.84f * fairRange, 1.24f * fairRange, centre)));
    if (unnamed.uStrike.w > 0.001f) {
        let cloud3uValue = cloud.w;
        let lightningSourceOptical = 0.32f * cloud.w;
        let cloudComponents = cloud.xyz + lightningSource(unnamed.uSkyEye + d * min(centre, range), lightningSourceOptical) * cloud3uValue;
        cloud.x = cloudComponents.x;
        cloud.y = cloudComponents.y;
        cloud.z = cloudComponents.z;
    }
    (*col) = *col + (cloud.xyz - *col * cloud.w) * visible;
    clearSun = clearSun * (1f - visible * cloud.w);
    (*water) = max(*water, visible * path.x);
    return;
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
    (*uv) = *uv + vec2<f32>(sin((*uv).y * 0.54f + time * 0.21f), sin((*uv).x * 0.69f - time * 0.18f)) * 0.42f;
    return 0.47f * sin(0.91f * (*uv).x + 0.42f * (*uv).y + time * 0.65f) + 0.26f * sin(-1.1f * (*uv).x + 1.67f * (*uv).y - time
        * 0.91f) + 0.15f * sin(2.53f * (*uv).x + 0.98f * (*uv).y + time * 0.98f) + 0.12f * sin(-2.09f * (*uv).x + 3.47f
        * (*uv).y - time * 1.2f);
}

fn trenchHash(p: vec2<f32>) -> f32 {
    var q: vec3<f32> = fract(p.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1137f));
    q = q + vec3(dot(q, q.yzx + vec3(19.19f)));
    return fract((q.x + q.y) * q.z);
}

fn trenchNoise(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (vec2(3f) - f * 2f);
    // The corners in one loop, x fastest: one hash call site instead of four or eight, since a GPU compiler inlines
    // every call and this noise is inlined dozens of times (#611).
    var h = vec4(0f);
    for (var k = 0u; k < 4u; k++) {
        let corner = i + vec2(f32(k & 1u), f32(k >> 1u));
        h = vec4(h.yzw, trenchHash(corner));
    }
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}

fn trenchShelf(p: vec2<f32>) -> f32 {
    if (p.y <= -15f) {
        return 0f;
    }
    let along: f32 = p.y - 0.32f * p.x;
    let trenchNoiseSample = trenchNoise(vec2<f32>(0.34f * along, 6f));
    let slips: f32 = trenchNoiseSample + 0.44f * trenchNoise(p * 0.78f);
    let dip: f32 = p.x + 0.61f * p.y;
    let a_7: f32 = 1f - smoothstep(-0.23f, 0.16f, dip + 1.16f + 0.28f * sin(0.43f * along) + 1.04f * (slips - 0.72f));
    let b: f32 = 1f - smoothstep(-0.2f, 0.39f, dip + 7.4f + 0.74f * sin(0.22f * along - 0.6f) + 1.31f * (slips - 0.72f));
    let burial: f32 = trenchNoise(p * vec2<f32>(0.21f, 0.31f));
    let end: f32 = smoothstep(-15f, -9f, p.y);
    let deposit: f32 = smoothstep(0.23f, 0.77f, burial + 0.13f * sin(0.23f * along));
    return end * (a_7 * (0.22f + 0.4f * slips) + b * (0.08f + 0.36f * deposit)) * (0.76f + 0.24f * deposit);
}

fn trenchSunGate(p: vec3<f32>, t: f32) -> f32 {
    let lightUV: vec2<f32> = p.xz + vec2<f32>(0.57f, -0.17f) * p.y;
    let s: f32 = lightUV.x + 0.11f * lightUV.y + 0.37f * sin(lightUV.y * 0.29f + t * 0.17f);
    let shoulder: f32 = exp(-0.02f * (lightUV.y - 1.2f) * (lightUV.y - 1.2f));
    let lobe: f32 = exp(-0.42f * (s + 13.8f) * (s + 13.8f)) + 0.79f * exp(-1.28f * (s + 8.4f) * (s + 8.4f)) + 0.51f * exp(-1.04f * (s
        + 18.9f) * (s + 18.9f));
    let thread: f32 = s + 13.1f + 0.22f * lightUV.y;
    let narrow: f32 = exp(-1.08f * thread * thread - 0.043f * (lightUV.y + 5f) * (lightUV.y + 5f));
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
    q.y = q.y * (1.31f + 0.62f * size);
    let d: f32 = max(abs(q.x + 0.24f * q.y), max(abs(q.y - 0.21f * q.x), 0.72f * abs(q.x - q.y))) / (0.1f + 0.14f * size);
    let crown: f32 = min(0.88f - 0.82f * q.x - 0.33f * q.y, 1f - 0.68f * d - 0.32f * d * d);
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
    let a_9: f32 = abs(fract(0.83f * p.y + 0.25f * p.x + slip) - 0.5f);
    let b: f32 = abs(fract(0.61f * p.x - 0.22f * p.y + 0.63f * trenchNoise(p * 0.84f)) - 0.5f);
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
    return -14.1f - 0.074f * p.x + 0.36f * sin(0.15f * p.y + 0.12f * p.x) + 0.58f * (trenchNoiseSample - 0.5f)
        + trenchShelfSample + trenchPebble(p);
}

fn trenchBevel(a_10: f32, b: f32, radius: f32) -> f32 {
    let h: f32 = max(radius - abs(a_10 - b), 0f) / radius;
    return max(a_10, b) + 0.25f * radius * h * h;
}

fn trenchRock(p: vec3<f32>) -> f32 {
    let back: f32 = clamp((-p.z + 9f) / 27f, 0f, 1f);
    let center: f32 = 5.4f - 0.17f * p.z + 0.48f * (p.y + 12f) + 1.15f * sin(0.14f * p.z + 0.7f);
    let width: f32 = mix(12.4f, 1.66f + 0.53f * smoothstep(-8f, -2f, p.y), back);
    let leftSide: f32 = p.x - center + width;
    let rightSide: f32 = center + width - 2.6f * (1f - back) - p.x;
    let front: f32 = p.z + 11.5f + 0.27f * p.x - 0.24f * (p.y + 8f);
    // Bound all possible fractures before evaluating their individual noise fields.
    let bankClearance: f32 = min(max(leftSide - 5.1f, front - 3.1f), rightSide - 2.9f);
    if (bankClearance > 2f) {
        return bankClearance;
    }
    let uv: vec2<f32> = vec2<f32>(p.z + 0.34f * p.y, p.y - 0.37f * p.z);
    // The softer interbeds recess beneath dipping slabs. Joints divide each
    // exposed bed into several blocks instead of scalloping the whole wall.
    let bedding: f32 = 0.34f * p.y + 0.115f * p.x + 0.074f * p.z + 0.44f * trenchNoise(uv * 0.14f);
    let course: f32 = fract(bedding);
    let joint: f32 = trenchNoise(vec2<f32>(0.24f * p.z + 0.13f * p.x, floor(bedding)));
    let ledge: f32 = (smoothstep(0.03f, 0.32f, course) - course) * (0.48f + 0.83f * joint);
    let tip: f32 = smoothstep(-5f, 5f, p.x) * smoothstep(8f, 18f, -p.z);
    let trenchNoiseSample = trenchNoise(uv * 0.16f);
    let erosion: f32 = 2.65f * (trenchNoiseSample - 0.5f) + 0.53f * (trenchNoise(uv * 0.63f) - 0.5f);
    // At the nose a crossing fault truncates the horizontal beds. Its rounded
    // shoulder and lower planar spur dip at different angles into the opening.
    let shear: f32 = clamp(0.22f * (p.y + 8f) - 0.077f * (p.z + 18f), -0.83f, 1.48f);
    let spur: f32 = max(-0.62f, 1.19f - 0.66f * abs(p.y + 0.26f * p.z + 11.7f)) + 0.43f * sin(0.91f * p.y + 0.24f * p.z)
        + 0.28f * sin(0.41f * p.y - 0.45f * p.z);
    var left: f32 = leftSide - erosion - ledge * (1f - 0.93f * tip) - tip * (shear + spur);
    let trenchNoiseSample2 = trenchNoise(p.xy * 0.28f);
    let trenchBevelA = left;
    left = trenchBevel(trenchBevelA, front + 1.4f * sin(p.x * 0.2f) + 1.83f * trenchNoiseSample2 - 1.24f * ledge * (1f - tip), 0.71f);
    let right: f32 = rightSide - erosion - ledge * (1f - 0.54f * tip);
    let crown: vec2<f32> = vec2<f32>(p.x + 0.32f * p.z, p.z - 0.16f * p.x);
    let trenchNoiseSample3 = trenchNoise(crown * vec2<f32>(0.19f, 0.28f));
    let relief: f32 = trenchNoiseSample3 + 0.38f * trenchNoise(crown * 0.73f);
    let cap: f32 = min(-0.12f, -1.34f + 0.93f * sin(0.15f * p.x + 0.072f * p.z) + 0.48f * sin(0.23f * p.z - 0.08f * p.x)
        + 1.51f * (relief - 0.69f));
    let cut: f32 = clamp(0.15f * (p.x + 18f) + 0.82f * sin(0.34f * p.x) + 1.05f * (0.68f - relief), 0f, 5.1f) * smoothstep(-24f,
        -10f, p.z);
    let rear: f32 = -p.z - 25f + 1.4f * sin(0.21f * p.x) + tip * (0.23f * (p.y + 9f) + 0.64f * sin(0.25f * p.y + 0.17f * p.x));
    let trenchBevelA2 = left;
    let trenchBevelSample = trenchBevel(trenchBevelA2, p.y - cap + cut, 1.05f);
    let banks: f32 = min(trenchBevelSample, trenchBevel(right, p.y - cap, 0.67f));
    return max(trenchBevel(banks, rear, 0.71f), max(p.z - 45f, abs(p.x) - 46f));
}

fn trenchBanks(p: vec3<f32>) -> f32 {
    let bank: f32 = trenchRock(p);
    if (p.z > -25f) {
        return bank;
    }
    let strike: f32 = p.x + 0.28f * p.z;
    let crest: f32 = -11.75f + 0.96f * sin(0.22f * strike) + 1.62f * trenchNoise(vec2<f32>(0.22f * strike, 0.12f * p.z));
    let face: f32 = p.z + 35.2f + 0.19f * (p.x - 9f) + 0.41f * (p.y + 11f) + 1.2f * sin(0.31f * strike);
    return min(bank, trenchBevel(face, p.y - crest, 0.47f));
}

fn trenchField(p: vec3<f32>) -> f32 {
    var bedClearance: f32 = p.y + 11.15f + 0.074f * p.x;
    if (bedClearance < 1f) {
        bedClearance = p.y - trenchFloor(p.xz);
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
    if ((rd.y > 0.002f) && (ro.y < 0f)) {
        localSurfaceDistance = -ro.y / rd.y;
    } else {
        localSurfaceDistance = 10000f;
    }
    let surface: f32 = localSurfaceDistance;
    let stop: f32 = min(83f, surface);
    var first: f32 = 0f;
    if ((ro.y > 0.05f) && (rd.y < -0.002f)) {
        first = max(0f, (0.05f - ro.y) / rd.y);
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
    let exitLight: f32 = exp(-0.012f * abs(p.x - 11f) - 0.018f * max(0f, p.z + 28f));
    let skyAccess: f32 = smoothstep(-0.24f, 0.24f, rd.y);
    var distant: vec3<f32> = mix(deep, mix(vec3<f32>(0.006f, 0.023f, 0.027f), vec3<f32>(0.033f, 0.56f, 0.52f), vec3(light)),
        vec3(exitLight * (0.13f + 0.87f * skyAccess)));
    if (rd.z < -0.02f) {
        let sillDistance: f32 = (-25f - ro.z) / rd.z;
        if ((sillDistance > 0f) && (sillDistance < 83f)) {
            let sill: vec3<f32> = ro + rd * sillDistance;
            let high: f32 = smoothstep(-13f, -0.8f, sill.y);
            let inlet: f32 = exp(-0.13f * abs(sill.x - 0.31f * sill.y - 13.2f));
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
        let wall: bool = (rockDistance < (p.y - trenchFloor(p.xz)));
        // Project each exposed rock face along its dominant normal so its grain
        // retains scale on roofs, frontal fractures and the near-vertical sides.
        let an: vec3<f32> = abs(n);
        // The air window opens only on facets tilted toward the observer.
        // At grazing incidence the underside returns light already in the water.
        var uv: vec2<f32> = p.xz;
        if (wall && (an.y < max(an.x, an.z))) {
            if (an.x > an.z) {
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
            let layers: f32 = p.y * 0.85f + 0.34f * p.z + 0.35f * p.x + 1.8f * coarse + 0.34f * fine;
            let joint: f32 = abs(fract(layers) - 0.5f);
            let split_1: f32 = abs(fract(0.17f * p.z - 0.34f * p.y + 0.24f * p.x + 0.72f * coarse + 0.18f * fine) - 0.5f);
            let seams: f32 = mix(0.62f, 1f, smoothstep(0.008f, 0.044f, min(joint, split_1)));
            let trenchNoiseP2 = uv * 0.7f + vec2(coarse);
            let fracture: f32 = smoothstep(0.47f, 0.71f, trenchNoise(trenchNoiseP2)) * smoothstep(0.36f, 0.59f, fine);
            let trenchCleavageUv = uv * 3.4f;
            let chips: f32 = trenchCleavage(trenchCleavageUv);
            let trenchCleavageUv2 = uv * 3.4f + vec2<f32>(0.11f, 0.19f);
            let cutLight: f32 = clamp((chips - trenchCleavage(trenchCleavageUv2)) * 2.65f, -0.37f, 0.47f);
            let bedding: f32 = 0.34f * p.y + 0.115f * p.x + 0.074f * p.z + 0.44f * trenchNoise(vec2<f32>(p.z + 0.34f * p.y,
                p.y - 0.37f * p.z) * 0.14f);
            let damp: f32 = 1f - 0.46f * exp(-9f * fract(bedding));
            let facet: f32 = (0.28f + 0.65f * coarse + 0.4f * fine + 0.21f * grain + 0.37f * fracture + cutLight) * seams * damp;
            bed = mix(vec3<f32>(0.034f, 0.056f, 0.056f), vec3<f32>(0.162f, 0.174f, 0.118f), vec3(smoothstep(0.42f, 0.79f, coarse
                + 0.13f * fine))) * facet;
        } else {
            let fines: f32 = trenchNoise(vec2<f32>(0.46f * p.x + 0.25f * p.z, 0.19f * p.z) - vec2(coarse * 0.46f));
            let grains: f32 = 0.44f + 0.67f * fine + 0.42f * grain + 0.19f * fines;
            let ripples: f32 = 0.5f + 0.5f * sin(4.1f * p.x + 1.7f * p.z + 5.6f * coarse + 0.7f * sin(0.7f * p.z));
            let chip: f32 = smoothstep(0.06f, 0.22f, trenchPebble(p.xz));
            bed = mix(vec3<f32>(0.178f, 0.188f, 0.147f) * grains * (0.78f + 0.4f * ripples * smoothstep(0.2f, 0.69f, fines)),
                vec3<f32>(0.109f, 0.126f, 0.103f) * (0.66f + 0.76f * fine), vec3(chip));
        }
        let beamDepth: f32 = clamp(-p.y * 0.56f, 1.3f, 8f);
        let open: f32 = smoothstep(-0.31f, 0.48f, trenchBanks(p + vec3<f32>(-0.49f, 0.859f, 0.146f) * beamDepth));
        var incidence: f32 = max(0f, dot(n, vec3<f32>(-0.49f, 0.859f, 0.146f))) * open;
        if wall {
            let trenchFractalUv3 = uv * 0.27f;
            incidence = incidence * (0.33f + 0.67f * trenchFractal(trenchFractalUv3));
        }
        let slant: f32 = trenchFractal(vec2<f32>(p.x + 0.48f * p.y, p.z - 0.23f * p.y) * 0.135f + vec2<f32>(0.011f, -0.006f)
            * time);
        let beam: f32 = smoothstep(0.27f, 0.72f, slant) * (0.72f + 0.28f * cos(0.65f * p.x + 0.31f * p.z + time * 0.16f));
        let tile: vec2<f32> = p.xz * 1.63f + vec2<f32>(0.16f, -0.21f) * p.y + vec2<f32>(fine, coarse);
        let cc: f32 = trenchCaustic(tile, time * 0.64f) * smoothstep(0.37f, 0.72f, coarse) * (0.25f + 0.75f * fine);
        let opening: f32 = 1f - 0.86f * smoothstep(-6f, 9f, p.x);
        let gate: f32 = trenchSunGate(p, time) * open;
        let waterDepth: f32 = max(-p.y, 0f);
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
        let bottomPath: f32 = smoothstep(15f, 48f, hit) * (1f - smoothstep(-14f, -7f, 0.5f * (p.y + ro.y)));
        let transmittance: vec3<f32> = exp((vec3<f32>(0.037f, 0.023f, 0.027f) + vec3(0.009f * storm) + vec3(0.013f * bottomPath)) * -hit);
        var haze: vec3<f32> = deep * vec3<f32>(0.78f, 1.33f + 0.2f * storm, 1.11f) * (0.52f + 0.79f * clamp((-p.z + 6f) / 40f, 0f, 1f));
        haze = haze + mix(vec3<f32>(0.002f, 0.013f, 0.013f), vec3<f32>(0.015f, 0.089f, 0.073f), vec3(light)) * bottomPath * exitLight;
        col = mix(haze, albedo, transmittance);
        let apertureGlow: vec3<f32> = mix(deep, distant, vec3(smoothstep(19f, 35f, -p.z)));
        col = mix(col, apertureGlow, vec3(smoothstep(39f, 80f, hit)));
        let recess: f32 = smoothstep(8f, 26f, -p.z) * exp(-0.16f * abs(p.x - 0.32f * p.y - 13f));
        col = col + vec3<f32>(0.021f, 0.112f, 0.096f) * light * recess * (0.3f + 0.7f * smoothstep(-14f, -2f, p.y));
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
            let interfaceN: vec3<f32> = normalize(vec3<f32>(-grad.x, 1f, -grad.y));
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
            let haze_4: vec3<f32> = mix(deep * 0.86f, distant, vec3(0.19f + 0.57f * smoothstep(7f, 36f, -p.z)));
            let transmitted: f32 = exp(-surface * (0.027f + 0.013f * storm)) * smoothstep(0.09f, 0.4f, rd.y);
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
            if (slice.x < closest.x) {
                closest = slice;
            }
            a_11 = b;
        }
        let shadow: f32 = visit * smoothstep(0.04f, 0.72f, closest.y) * smoothstep(0f, 1.1f, *travel - closest.x);
        col = mix(col, mix(deep, distant, vec3(0.13f)), vec3(shadow * 0.84f));
        if (shadow > 0.5f) {
            (*travel) = closest.x;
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
        let fines_1: f32 = 0.55f + 0.45f * trenchNoise(q.xz * 0.29f + vec2<f32>(0.15f, -0.19f) * q.y + vec2<f32>(time * 0.024f, 0f));
        let extinction: f32 = exp(-along * (0.038f + 0.016f * storm) + min(q.y, 0f) * 0.039f);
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
    leaf.y = leaf.y + (0.18f * (seed - 0.5f) + 0.12f * sin(leaf.x * 4f + seed * 5f));
    let reach: f32 = 0.24f + 0.18f * hash12(h + vec2(15f));
    let envelope: f32 = smoothstep(0f, 0.14f, reach - abs(leaf.x));
    let branch: f32 = fract(leaf.x * 4.6f + seed);
    let pairs: f32 = abs(branch - 0.5f) * 2f;
    let width: f32 = (0.018f + 0.11f * pairs * pairs) * envelope;
    let coverage: f32 = 1f - smoothstep(-0.008f, 0.01f + min(0.06f, pixel * 0.38f), abs(leaf.y) - width);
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

fn shadowLayer(p: vec3<f32>, layer: i32, radius: f32, slope: f32) -> f32 {
    if (any((p <= vec3<f32>(0f, 0f, 0f))) || any((p >= vec3<f32>(1f, 1f, 1f)))) {
        return 1f;
    }
    let texel: vec2<f32> = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uBoatShadow_image, 0i)).xy);
    var vis: f32 = 0f;
    for (var x: i32 = -1i; x <= 1i; x += 2i) {
        for (var y: i32 = -1i; y <= 1i; y += 2i) {
            let pValue = p.xy + vec2<f32>(f32(x), f32(y)) * texel * radius;
            let layerValue = vec4<f32>(pValue.x, pValue.y, f32(layer), p.z - 0.00035f - slope);
            vis = vis + textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler, vec2<f32>(layerValue.x, layerValue.y),
                i32(layerValue.z), layerValue.w);
        }
    }
    return mix(1f, vis * 0.25f, smoothstep(0f, 0.07f, min(min(p.x, 1f - p.x), min(p.y, 1f - p.y))));
}

fn vesselLightAtRadius(world: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>, radius: f32) -> vec2<f32> {
    var sunMoonVisibility: vec2<f32>;
    let contrast: f32 = smoothstep(0f, 0.046f, max(sun.y, moon.y));
    if (contrast == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let beam: f32 = mix(1f, shadowLayer((unnamed.uLightVP * vec4<f32>(world.x, world.y, world.z, 1f)).xyz * 0.5f + vec3(0.5f), 0i,
        radius, 0f), contrast);
    if (sun.y >= moon.y) {
        sunMoonVisibility = vec2<f32>(beam, 1f);
    } else {
        sunMoonVisibility = vec2<f32>(1f, beam);
    }
    return sunMoonVisibility;
}

fn worksLightAt(world: vec3<f32>, normal: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>) -> vec2<f32> {
    var localSunMoonVisibility: vec2<f32>;
    let contrast: f32 = smoothstep(0f, 0.046f, max(sun.y, moon.y));
    if ((contrast == 0f) || (unnamed.uWorksReady < 0.5f)) {
        return vec2<f32>(1f, 1f);
    }
    let ndl: f32 = max(dot(normal, select(moon, sun, vec3((sun.y >= moon.y)))), 0f);
    let slope: f32 = unnamed.uWorksTexel * unnamed.uWorksDepth * min(3f, sqrt(max(0f, 1f - ndl * ndl)) / max(0.25f, ndl));
    let worldValue = world + normal * unnamed.uWorksTexel;
    let p: vec3<f32> = (unnamed.uWorksLightVP * vec4<f32>(worldValue.x, worldValue.y, worldValue.z, 1f)).xyz * 0.5f + vec3(0.5f);
    let beam: f32 = mix(1f, shadowLayer(p, 1i, 0.9f, slope), contrast);
    if (sun.y >= moon.y) {
        localSunMoonVisibility = vec2<f32>(beam, 1f);
    } else {
        localSunMoonVisibility = vec2<f32>(1f, beam);
    }
    return localSunMoonVisibility;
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
    var rainHashV: u32 = c.x + 4099u * c.y + salt;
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

fn waveProfile(s: f32, c: f32, shape: f32) -> vec2<f32> {
    return vec2<f32>(s + shape * (0.82f * (s * s - c * c) - 1.36f * s * c), c + shape * (3.28f * s * c - 1.36f * (c * c - s * s)));
}

// The B-spline through the hull water's texels, from four bilinear reads: no creases where the eye is close.
fn smoothTexel(uv: vec2<f32>) -> vec4<f32> {
    let at = uv*512f - vec2(.5f);
    let i = floor(at);
    let f = at - i;
    let g = vec2(1f) - f;
    let w0 = g*g*g/6f;
    let w3 = f*f*f/6f;
    let w1 = vec2(2f/3f) - .5f*f*f*(vec2(2f) - f);
    let w2 = vec2(1f) - w0 - w1 - w3;
    let low = w0 + w1;
    let a = (i + vec2(-.5f) + w1/low)/512f;
    let b = (i + vec2(1.5f) + w3/(w2 + w3))/512f;
    return mix(mix(textureSampleLevel(uHullSlope_image, uHullSlope_sampler, b, 0f), textureSampleLevel(uHullSlope_image, uHullSlope_sampler, vec2(a.x, b.y), 0f), vec4(low.x)),
        mix(textureSampleLevel(uHullSlope_image, uHullSlope_sampler, vec2(b.x, a.y), 0f), textureSampleLevel(uHullSlope_image, uHullSlope_sampler, a, 0f), vec4(low.x)), vec4(low.y));
}

// White water beside the hull. cover = how much of the pixel it hides, heap = how far that is thick froth,
// relief = slope of its lumps, shade = light left in the hollows and behind the lumps that stand toward the sun.
struct NearFroth {
    cover: f32,
    heap: f32,
    relief: vec2<f32>,
    shade: f32,
    grain: f32,
    bubbles: f32,
    stir: f32,
}
//!include thin-lace.wgsl

fn nearFroth(xz: vec2<f32>, laid: vec2<f32>, remains: f32, footprint: f32, dx: vec2<f32>, dy: vec2<f32>, light: vec3<f32>) -> NearFroth {
    var out = NearFroth(0f, 0f, vec2(0f), 1f, .5f, 0f, 0f);
    let perMetre = unnamed.uFrothTile.z;
    let uv = xz*perMetre + unnamed.uFrothTile.xy;
    let white = textureSampleLevel(uFroth_image, uFroth_sampler, uv, 0f)*vec4(1f, remains, remains, 1f);
    if (white.x + white.y + white.z < .003f) { return out; }
    let drift = textureSampleLevel(uFrothDrift_image, uFrothDrift_sampler, uv, 0f).xy;
    let scale = perMetre*unnamed.uFrothTile.w;
    let p = ((laid - drift)*perMetre + unnamed.uFrothTile.xy)*unnamed.uFrothTile.w;
    let gx = dx*scale;
    let gy = dy*scale;
    let raft = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p, gx, gy);
    let second = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p.yx*.5f + vec2(.37f, .11f), .5f*gx.yx, .5f*gy.yx);
    out.bubbles = white.z*(.55f + .9f*second.w);
    out.stir = white.w;
    let broad = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p*.13f + vec2(.61f, .23f), .13f*gx, .13f*gy).w;
    // A thick film covers alike. As it drains it opens first in patches of a metre or two.
    let film = white.y*mix(.25f + smoothstep(.1f, .55f, broad), 1f, min(1f, white.y));
    // Then the wide net parts and only its finer threads are left.
    let web = dot(vec3(raft.xy, second.x), mix(vec3(.24f, .44f, .32f), vec3(.40f, .34f, .26f), smoothstep(.2f, .7f, film)));
    let thin = thinLace(raft, second, web, film, footprint);
    let lace = thin.x;
    // Froth: lumps that stand above the water, ragged where the heap thins out.
    let e = max(.012f, footprint);
    let lumpX = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p + vec2(e*scale, 0f), gx, gy).zw;
    let lumpZ = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, p + vec2(0f, e*scale), gx, gy).zw;
    // Single bubbles are only seen close by.
    let close = 1f - smoothstep(.003f, .014f, footprint);
    let t = .09f;
    let heapX = textureSampleLevel(uFroth_image, uFroth_sampler, uv + vec2(t*perMetre, 0f), 0f).x;
    let heapZ = textureSampleLevel(uFroth_image, uFroth_sampler, uv + vec2(0f, t*perMetre), 0f).x;
    let lump = .35f + 1.3f*raft.w;
    out.heap = smoothstep(.004f, .06f, white.x*lump*(.3f + 1.1f*second.w) - .014f*(1f - raft.z));
    out.relief = (vec2(heapX, heapZ) - vec2(white.x))*(lump/t)
        + (white.x + .008f*lace)*1.3f*(vec2(lumpX.y, lumpZ.y) - vec2(raft.w))/e
        + .0055f*close*(vec2(lumpX.x, lumpZ.x) - vec2(raft.z))/e;
    out.relief *= min(1f, 1.3f/max(.01f, length(out.relief)));
    let toward = light.xz/max(.12f, length(light.xz));
    let rise = light.y/max(.12f, length(light.xz));
    var hidden = 0f;
    for (var i = 1i; i <= 3i; i++) {
        let s = .07f*f32(i*i);
        let at = p + toward*(s*scale);
        let h = textureSampleLevel(uFroth_image, uFroth_sampler, uv + toward*(s*perMetre), 0f).x
            *(.35f + 1.3f*textureSampleLevel(uBubbleRaft_image, uBubbleRaft_sampler, at, 4f).w);
        hidden = max(hidden, h - white.x*lump - s*rise);
    }
    out.shade = 1f - .5f*smoothstep(.004f, .07f, hidden);
    // Farther off, the light still varies with how thick the bubbles lie.
    out.grain = mix(.1f + 1.1f*web, raft.z, close);
    out.cover = max(thin.y, .985f*out.heap);
    return out;
}

fn farSeaRegionAt(xz: vec2<f32>) -> vec4<f32> {
    var w: vec4<f32>;
    for (var i = 0i; i < 4i; i++) { w[i] = basinWeight(xz, unnamed.uFarSeaArea[i], unnamed.uSeaShape[i + 4i]); }
    return w;
}

// One section defines the waterline, contact shade and the cut under the coaming.
struct HullContact {
    inside: bool,
    gap: f32,
    top: f32,
    shade: f32,
}

fn hullContact(localPos: vec3<f32>, bl: vec3<f32>) -> HullContact {
    let frame = hullFrame(localPos, bl);
    if (!frame.within) {
        return HullContact(false, 1000f, 0f, 0f);
    }
    let gap = max(0f, abs(bl.x) - frame.beam) * unnamed.uHullSize.x;
    let top = (frame.deck + unnamed.uCoaming) * unnamed.uHullSize.y;
    let height = max(0.001f, top - localPos.y);
    let nearEnd = 1f - smoothstep(3.1f, 3.497f, abs(bl.z));
    let immersion = smoothstep(0f, 0.13f, bl.y - frame.keel);
    let lateral = 1f - smoothstep(1.5f, 2.6f, gap / unnamed.uHullSize.y);
    let shade = 0.5f * (1f - gap * inverseSqrt(gap * gap + height * height)) * nearEnd * immersion * lateral;
    return HullContact(frame.inside, gap, top, shade);
}

@fragment
fn waterDepth(@location(1) world: vec3<f32>) -> @location(0) vec4<f32> {
    if (insideHull(world) || overStrand(world.xz, unnamed.uTide)) {
        discard;
    }
    return vec4<f32>(0f);
}

struct OceanInput {
    @location(1) vWorld: vec3<f32>,
    @location(4) vXZ: vec2<f32>,
    @location(6) vH: f32,
    @location(7) vWindPuff: vec2<f32>,
    @location(8) vLaid: vec2<f32>,
    @location(3) vShoreSwell: vec4<f32>,
    @location(5) vSetSlope: vec2<f32>,
    @location(2) vPassageFace: vec3<f32>,
    @location(0) vPastCompression: vec2<f32>,
}

// The distant rain cells over the water (Weather.showers: offset from the boat,
// radius and strength; uShowerStorm.x their charge), placed as integrateRainCell
// in offshore-air.frag draws them in the sky. A storm's base, some 0.6 radii up,
// shades the sea on the side away from the sun, or the moon by night, and straight
// below once neither is up. Its rain reaches the water downwind of the core, in a
// foot that a charged cell widens; there the sea is beaten grey.
fn stormShade(fromBoat: vec2<f32>) -> vec2<f32> {
    var shade = 0f;
    var rain = 0f;
    let wind = normalize(unnamed.uCloudWind + vec2<f32>(0.0001f, 0f));
    let crosswind = vec2<f32>(wind.y, -wind.x);
    let surfaceWind = min(length(unnamed.uCloudWind), 1.4f);
    let key = mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight));
    let up = smoothstep(-0.02f, 0.06f, key.y);
    for (var k = 0; k < 6; k++) {
        let cell = unnamed.uShower[k];
        if (cell.w < 0.01f) { continue; }
        let charge = unnamed.uShowerStorm[k].x;
        let radius = cell.z;
        let weight = min(1f, cell.w) * mix(0.35f, 1f, charge);
        // The rain has fallen 0.75 radii from its source by the time it meets the sea.
        let toCore = (fromBoat - cell.xy) / radius;
        let foot = (vec2<f32>(dot(toCore, wind), dot(toCore, crosswind)) - vec2<f32>(0.2f + 0.57f * surfaceWind, 0.29f * sin(radius * 0.0563f) + 0.1f))
            * vec2<f32>(0.83f, 1.07f) * (1f - 0.35f * charge);
        rain = max(rain, weight * (1f - smoothstep(0.28f, 1.2f, length(foot))));
        let toShadow = fromBoat - cell.xy + key.xz / max(key.y, 0.35f) * (0.62f * radius) * up;
        // A cloud's shadow is ragged, not a disc.
        let r = length(toShadow) / radius * (1f + 0.18f * sin(3f * atan2(toShadow.y, toShadow.x) + radius));
        shade = max(shade, weight * (1f - smoothstep(0.8f, 1.6f + 0.5f * charge, r)));
    }
    return vec2<f32>(shade, rain);
}

fn shadeOceanSurface(input: OceanInput) -> vec4<f32> {
    let vWorld_1 = input.vWorld;
    if (richSea && overStrand(vWorld_1.xz, unnamed.uTide)) { discard; }
    let vXZ_1 = input.vXZ;
    let vH_1 = input.vH;
    let vWindPuff_1 = input.vWindPuff.x;
    let bedKeep = input.vWindPuff.y;
    let vShoreSwell_1 = input.vShoreSwell;
    let vSetSlope_1 = input.vSetSlope;
    let vPassageFace_1 = input.vPassageFace;
    let vPastCompression_1 = input.vPastCompression;

    // Keep the separate reads and writes in this path. Collapsing them across the
    // region and wake calls moved a final blue channel by one 8-bit step on Metal.
    // These locals follow the frozen material in use order, from the hull cut to haze.
    var V: vec3<f32>;
    var dist: f32;
    var deckGap: vec2<f32>;
    var nearBridge: bool;
    var overhead: f32;
    var bounds: vec4<f32>;
    var projected: vec4<f32>;
    var deckCover: f32;

    // Sea regions, seabed and the floating-origin water coordinates.
    var xz: vec2<f32>;
    var localSea: vec4<f32>;
    var farSea: vec4<f32>;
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
    var grains: f32;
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
    var J: f32;
    var screenSlope: vec2<f32>;
    var parcelArea: f32;
    var shoreSlope: vec2<f32>;
    var localCoastSlopeFromFootprint: vec2<f32>;
    var analytic: vec3<f32>;
    var swellNormal: vec3<f32>;
    var capRidge: f32;
    var drift: f32;
    var sheetUV: vec2<f32>;
    var wavelet: vec4<f32>;
    var folded: vec4<f32>;
    var shortWeight: f32;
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
    var shore: f32;
    var blackSilt: f32;
    var rockFoam: f32;
    var rockBottom: f32;
    var bedRock: f32;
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
    var facing: f32;
    var uv: vec2<f32>;
    var reach: f32;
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
    var foam: f32;
    var freshBubbles: f32;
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
    var opticalVariance: f32;
    var visibleFace: vec3<f32>;
    var refl: vec3<f32>;
    var clip: vec4<f32>;
    var cover: f32;
    var F: f32;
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
    var sss: vec3<f32>;
    var transmitted: vec3<f32>;
    var seaChroma: f32;
    var wakeTurq: vec3<f32>;
    var wakeLit: vec3<f32>;
    var keyDir: vec3<f32>;
    var through: vec3<f32>;
    var entry: vec2<f32>;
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
    var lightNet: f32;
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
    var e: f32;
    var pectoral: f32;
    var fluke: f32;
    var fins: f32;
    var fl: f32;
    var soft: f32;
    var sh_1: f32;
    var wet_2: f32;
    var girth_1: f32;
    var waterline_1: f32;
    var shear_3: f32;
    var broken_2: f32;
    var offset_3: f32;
    var shoulder_3: f32;
    var trace: f32;

    // Surface colour, reflection and foam.
    var col: vec3<f32>;
    var ellipse: vec2<f32>;
    var facet: f32;
    var scatter: f32;
    var lv: vec3<f32>;
    var ld: f32;
    var fleck: vec2<f32>;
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

    // Distance haze and the offshore rain column.
    var rainPath: f32;
    var offshoreViewD: vec3<f32>;
    var offshoreViewRange: f32;
    var offshoreViewFairCover: f32;
    var offshoreViewCol: vec3<f32>;
    var offshoreViewWater: f32;
    var localWriteDepthOrCoverage: f32;
    var conditionNearBridgeDeck: bool;
    var conditionSkipInactiveBand: bool;
    var conditionCloseToTemple: bool;
    var conditionDiscardDistantSchool: bool;
    var conditionFishWithinHookRadius: bool;
    var conditionHasNearbyWhale: bool;
    var conditionInSwimmerRegion: bool;
    clearSun = 1f;
    V = unnamed.uCamPos - vWorld_1;
    dist = length(V);
    V = V / vec3(dist);
    let hullLocal = (unnamed.uBoatInv * vec4<f32>(vWorld_1, 1f)).xyz;
    let bl = hullSection(hullLocal);
    let hull = hullContact(hullLocal, bl);
    var blockedSky = hull.shade;
    let wallGap = hull.gap;
    let wallTop = hull.top;
    // On a double canoe the spanned deck also screens skylight between the
    // floats. Its projected angular extent shrinks as the boat clears a trough.
    deckGap = max(vec2<f32>(abs(hullLocal.x) - unnamed.uBridgeDeck.x, max(unnamed.uBridgeDeck.z - hullLocal.z, hullLocal.z
        - unnamed.uBridgeDeck.w)), vec2(0f));
    let uHullSizeValue = (unnamed.uHullSize.w > 0f);
    conditionNearBridgeDeck = uHullSizeValue;
    if uHullSizeValue {
        conditionNearBridgeDeck = (max(deckGap.x, deckGap.y) < 2.6f);
    }
    nearBridge = conditionNearBridgeDeck;
    overhead = unnamed.uBridgeDeck.y - hullLocal.y;
    let nearBridgeValue = nearBridge;
    let overheadValue = overhead;
    if (nearBridgeValue && (overheadValue > 0f)) {
        let uBridgeDeck0uValue = unnamed.uBridgeDeck.x;
        let uBridgeDeck0uValue2 = unnamed.uBridgeDeck.x;
        let zwValue = unnamed.uBridgeDeck.zw;
        bounds = vec4<f32>(-uBridgeDeck0uValue, uBridgeDeck0uValue2, zwValue.x, zwValue.y) - hullLocal.xxzz;
        projected = bounds * inverseSqrt(bounds * bounds + vec4(overhead * overhead));
        deckCover = 0.23f * (projected.y - projected.x) * (projected.w - projected.z) * (1f - smoothstep(1.5f, 2.6f,
            max(deckGap.x, deckGap.y)));
        blockedSky = blockedSky + deckCover * (1f - blockedSky);
    }
    xz = vXZ_1;
    localSea = seaRegionAt(vWorld_1.xz);
    farSea = farSeaRegionAt(vWorld_1.xz);
    let fair = fairSeas(localSea);
    glass = fair.x;
    evening = fair.y;
    clearSea = fair.z;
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
    // The water solved beside the hull, in the same parcels the mesh displaces.
    let nearRim = max(abs(xz.x - unnamed.uNearCentre.x), abs(xz.y - unnamed.uNearCentre.y))/unnamed.uNearCentre.z;
    let nearFilm = unnamed.uNearTile.w*(1f - smoothstep(.86f, .98f, nearRim));
    // Where the hull has stood the water up into a wall too thin to be dark.
    var wall = 0f;
    if (nearFilm > 0f) {
        let uv = (xz*unnamed.uNearTile.z + unnamed.uNearTile.xy)/512f;
        let near = smoothTexel(uv);
        let face = near.xy;
        wall = nearFilm*smoothstep(.06f, .34f, near.w)*smoothstep(.12f, .7f, length(face))*smoothstep(.3f, .68f, ft);
        wakeSlope -= nearFilm*face;
        // Short waves gather and shiver on a steep face.
        wake = nearFilm*smoothstep(.1f, .6f, length(face));
    }
    let frothFilm = unnamed.uNearTile.w*(1f - smoothstep(.42f, .46f, .5f*nearRim));
    var white = NearFroth(0f, 0f, vec2(0f), 1f, .5f, 0f, 0f);
    if (frothFilm > 0f) {
        // The froth is carried only so far astern: from half way there it thins out, so that none is left to cut off.
        white = nearFroth(xz, input.vLaid, 1f - smoothstep(.2f, .44f, .5f*nearRim), fp, dpdx(input.vLaid), dpdy(input.vLaid),
            select(unnamed.uMoonDir, unnamed.uSunDir, vec3<bool>(unnamed.uSunDir.y >= unnamed.uMoonDir.y)));
        wakeFoam = frothFilm*white.cover;
        wakeC = frothFilm*white.bubbles;
        wake = max(wake, frothFilm*white.stir);
        // Only water that has come to rest behind the hull is smoother than the sea around it.
        wakeScar = min(1f, wakeC + wakeFoam)*(1f - wake);
    }
    if (unnamed.uSunDir.y >= unnamed.uMoonDir.y) {
        localActiveLightDirection = unnamed.uSunDir;
    } else {
        localActiveLightDirection = unnamed.uMoonDir;
    }
    // Grazing sunlight or moonlight can disappear behind the next wave.
    // Follow the same direct source used by the vessel's shadow map.
    key = localActiveLightDirection;
    grazingKey = (1f - smoothstep(0.22f, 0.42f, key.y)) * smoothstep(-0.018f, 0.008f, key.y);
    keyBearing = key.xz / vec2(max(0.001f, length(key.xz)));
    upwaveSlope = vec3<f32>(0f, 0f, 0f);
    N = vec3<f32>(0f, 1f, 0f);
    oceanSwell = N;
    jxx = 1f;
    jzz = 1f;
    jxz = 0f;
    i_20 = 0i;
    loop {
        if (i_20 < 17i) {
            w = unnamed.uW[i_20];
            w2_ = unnamed.uW2_[i_20];
            let i20Value = (i_20 == 16i);
            conditionSkipInactiveBand = i20Value;
            if i20Value {
                conditionSkipInactiveBand = (w.w == 0f);
            }
            if conditionSkipInactiveBand {
                break;
            }
            lod = smoothstep(1.5f * fp, 5f * fp, w2_.w);
            th = w.z * dot(w.xy, xz) + w2_.z;
            s = sin(th);
            c = cos(th);
            kA = w.z * w.w * lod;
            qk = w2_.x * kA * s;
            bound = w2_.y * smoothstep(5f * fp, 10f * fp, w2_.w);
            let kAValue = kA;
            waveProfileS = s;
            waveProfileC = c;
            waveProfileShape = bound;
            let waveProfileSample = waveProfile(waveProfileS, waveProfileC, waveProfileShape);
            dh = kAValue * waveProfileSample.y;
            N.x = N.x - w.x * dh;
            N.z = N.z - w.y * dh;
            N.y = N.y - qk;
            if (grazingKey > 0.001f) {
                // Exponentially average the rise toward the light over three reaches.
                // For sin(phase+k*x), that slope is k*(cos(phase)-k*r*sin(phase))/(1+(k*r)^2).
                along = dot(w.xy, keyBearing);
                q = vec3<f32>(0.85f, 3.6f, 16f) * (w.z * along);
                upwaveSlope = upwaveSlope + (vec3(c) - q * s) * (kA * along) / (vec3(1f) + q * q);
            }
            if (i_20 == 2i) {
                oceanSwell = N;
            }
            jxx = jxx - qk * w.x * w.x;
            jzz = jzz - qk * w.y * w.y;
            jxz = jxz - qk * w.x * w.y;
            continue;
        } else {
            break;
        }
        continuing {
            i_20 = i_20 + 1i;
        }
    }
    // Over a shoal the waves stand lower by the same share at every band (ocean.vert shoalKeep).
    N = vec3<f32>(N.x * bedKeep, 1f - (1f - N.y) * bedKeep, N.z * bedKeep);
    oceanSwell = vec3<f32>(oceanSwell.x * bedKeep, 1f - (1f - oceanSwell.y) * bedKeep, oceanSwell.z * bedKeep);
    jxx = 1f - (1f - jxx) * bedKeep;
    jzz = 1f - (1f - jzz) * bedKeep;
    jxz = jxz * bedKeep;
    upwaveSlope = upwaveSlope * bedKeep;
    let bends = seaWarp(xz);
    let warp = bends.xy;
    J = jxx * jzz - jxz * jxz;
    // The two horizontal tangents shear across each other where a crossing sea folds.
    // The change in the actual mesh elevation includes both the refracted
    // phase gradient and the amplitude gradient at the edge of a reef shadow.
    screenSlope = vec2<f32>(dpdx(vShoreSwell_1.z), dpdy(vShoreSwell_1.z));
    parcelArea = parcelDx.x * parcelDy.y - parcelDx.y * parcelDy.x;
    if (abs(parcelArea) > 0.0000001f) {
        localCoastSlopeFromFootprint = (vec2<f32>(parcelDy.y, -parcelDy.x) * screenSlope.x + vec2<f32>(-parcelDx.y, parcelDx.x)
            * screenSlope.y) / vec2(parcelArea);
    } else {
        localCoastSlopeFromFootprint = vec2<f32>(0f, 0f);
    }
    shoreSlope = localCoastSlopeFromFootprint;
    let nComponents = N.xz - (vSetSlope_1 + shoreSlope);
    N.x = nComponents.x;
    N.z = nComponents.y;
    let oceanSwellComponents = oceanSwell.xz - shoreSlope;
    oceanSwell.x = oceanSwellComponents.x;
    oceanSwell.z = oceanSwellComponents.y;
    analytic = vec3<f32>(N.x * jzz - N.z * jxz, J, N.z * jxx - N.x * jxz);
    N = mix(N, analytic, vec3(unnamed.uGaleSea.x));
    let nComponents2 = N.xz - vPassageFace_1.xy * N.y;
    N.x = nComponents2.x;
    N.z = nComponents2.y;
    let oceanSwellComponents2 = oceanSwell.xz - vPassageFace_1.xy * oceanSwell.y;
    oceanSwell.x = oceanSwellComponents2.x;
    oceanSwell.z = oceanSwellComponents2.y;
    let nComponents3 = N.xz + wakeSlope;
    N.x = nComponents3.x;
    N.z = nComponents3.y;
    swellNormal = normalize(N);
    let wind = windOnWater(vWindPuff_1, bends, swellNormal, J, glass, evening);
    let ripples = windRipples(xz, parcelDx, parcelDy, fp, bends, wind.capillary + wake * 0.7f + wakeC * 0.45f, wind);
    N = vec3<f32>(N.x - ripples.slope.x, N.y, N.z - ripples.slope.y);
    sheetUV = (xz - unnamed.uWindTravel * 0.25f + warp * 0.74f - swellNormal.xz * 0.63f) * 0.0625f;
    wavelet = textureSample(uSeaFilm_image, uSeaFilm_sampler, sheetUV);
    folded = vec4<f32>(0.5f, 0.5f, 0.5f, 0.5f);
    let facets = windFacets(xz, fp, bends, swellNormal, wind, max(glass, evening * 0.7f));
    shortWeight = 0.76f + 0.22f * facets.lane + 0.12f * min(1f, wake + wakeC);
    N = mix(N, normalize(mix(swellNormal, normalize(N), vec3(shortWeight))), vec3(unnamed.uDaySea.x));
    // Rising micro-bubbles and surface shear damp fine wind capillaries inside the aged wake scar.
    scarDamp = 1f - 0.48f * wakeScar;
    N = vec3<f32>(N.x - facets.slope.x * scarDamp, N.y, N.z - facets.slope.y * scarDamp);
    capRidge = ripples.ridge + length(facets.facet) * 0.16f * wind.face * wind.moving * (1f - smoothstep(0.06f, 0.5f, fp)) * scarDamp;
    if richSea {
        if (unnamed.uGaleSea.x > 0.001f) {
            crossSea = mat2x2<f32>(vec2<f32>(2f, 1f), vec2<f32>(-1f, 2f));
            otherUV = crossSea * ((xz - unnamed.uWindTravel * 0.125f) * 0.0625f) + warp * 0.031f + vec2<f32>(0.311f, 0.727f);
            folded = textureSample(uSeaFilm_image, uSeaFilm_sampler, otherUV);
        }
    }
    dryNormal = normalize(N);
    rainSheen = 0f;
    rainShadow = 0f;
    if richSea {
        if (unnamed.uRain > 0.001f) {
            footprint_2 = max(length(waterDx), length(waterDy));
            shear = smoothstep(0.035f, 0.31f, length(dryNormal.xz) + 0.24f * unnamed.uStreak + 0.1f * wind.load);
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
                        alive = smoothstep(hit.w * 0.94f, hit.w * 0.94f + 0.057f, unnamed.uRain);
                        t_10 = hit.z;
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
                        drift_3 = 0.025f * smoothstep(0f, 0.5f, t_10) * unnamed.uGaleSea.x;
                        delta = delta - unnamed.uWindDir * drift_3;
                        size = fract((hit.x * 0.79f + hit.y) * 13.1f);
                        delta = delta - unnamed.uWindDir * dot(delta, unnamed.uWindDir) * 0.24f * unnamed.uGaleSea.x;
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
                        angle = dot(radial, (hit.xy - vec2(0.5f)) * 17f + vec2<f32>(3f, 1.8f)) + hit.w * 11f;
                        lee = dot(radial, unnamed.uWindDir + swellNormal.xz * 1.7f);
                        arc = smoothstep(-0.34f, 0.49f, 0.78f * sin(angle) + 0.57f * lee);
                        fray = smoothstep(0.011f, 0.061f, radius) * min(1f, 0.24f + 0.64f * shear + 0.32f * unnamed.uRain);
                        arcCover = mix(1f, 0.035f + 0.965f * arc, fray);
                        impulse = alive * skirt * spread / sigma * arcCover;
                        strength = select(0.23f, 0.32f, (layer == 0i)) * (0.78f + 0.3f * hit.w) * impulse;
                        let nComponents6 = N.xz + radial * (crests * smoothstep(0.004f, 0.048f, t_10) - dimple) * strength;
                        N.x = nComponents6.x;
                        N.z = nComponents6.y;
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
            N.x = nComponents7.x;
            N.z = nComponents7.y;
        }
    }
    N = normalize(N);
    // --- islands: shallows & shore surf ---
    shore = 0f;
    blackSilt = 0f;
    rockFoam = 0f;
    rockBottom = 0f;
    // Tideline (Rino Lovreglio): trace the view through the moving surface and
    // filter the bottom return by its water path. Our source is the keel survey.
    var view = BedView(0f, 0f, 0f, 0f, vec2(0f), vec2(0f));
    bedRock = 0f;
    shoalingSlope = vec2<f32>(0f, 0f);
    // The bed as the strand has it: the real depth along a shore, and the sand it is made of.
    var strandBed = StrandBed(vec4<f32>(-40f, 0f, 0f, 0f), 0f);
    var edge = noStrand;
    if richSea {
        strandBed = strandAt(vWorld_1.xz);
        edge = strandEdge(vWorld_1.xz, vec2<f32>(unnamed.uTide, unnamed.uWetMark), dpdx(vWorld_1.xz), dpdy(vWorld_1.xz));
    }
    let ground = vec4<f32>(strandTone(strandBed.at), strandBed.at.y * strandBed.cover);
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
            th_2 = atan2(dv.y, dv.x);
            a_15 = unnamed.uIslB[i_22];
            p = unnamed.uIslC[i_22];
            sh = 1f + a_15.x * sin(2f * th_2 + p.x) + a_15.y * sin(3f * th_2 + p.y) + a_15.z * sin(5f * th_2 + p.z)
                + a_15.w * sin(7f * th_2 + p.w);
            // Metres from the water's edge, which the tide carries up and down the beach.
            dd = (r_3 / (R * sh) - 1f) * R + unnamed.uTide / 0.18f;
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
                bed = survey.x * 20f + -9f;
                // Follow the view through the moving film to each fish's own depth.
                d = (survey.y - 0.5f) * 80f;
                // Longer rays through the trough lose more red; thin raised shoulders
                // scatter more of the sky back toward the eye.
                depth = max(0f, vWorld_1.y - bed);
                rockBottom = max(rockBottom, exp(-depth * 0.22f) * (1f - smoothstep(19f, 37f, d)));
                if (bed > -8.95f && depth < 12f) {
                    let seen = surveyedBed(unnamed.uSurveyLayer[i_22].value.x - 1i, localIslandRelativeXZ, R, bed, vWorld_1.y, V, N);
                    if (seen.shown > view.shown) {
                        view = seen;
                        bedRock = 1f;
                    }
                }
                let film = rockFilm(survey, localIslandRelativeXZ, vWorld_1.xz, vWorld_1.y, vXZ_1, vShoreSwell_1, warp, waterDx, waterDy, fp);
                rockFoam = max(rockFoam, film.foam);
                shoalingSlope += film.lean;
                continue;
            }
            depth_4 = mix(max(0f, vWorld_1.y - unnamed.uTide + 0.3f + 0.18f * dd), max(0f, vWorld_1.y - strandBed.at.x), strandBed.cover);
            if (depth_4 > 20f) {
                continue;
            }
            ray_6 = refract(-V, N, 0.75f);
            path_2 = depth_4 / max(0.36f, -ray_6.y - 0.18f * dot(dv / vec2(max(r_3, 0.01f)), ray_6.xz) / sh);
            window_1 = 1f - smoothstep(13f, 20f, depth_4);
            visibility_2 = exp(-path_2 * 0.18f) * window_1;
            if (visibility_2 > view.shown) {
                view = BedView(visibility_2, window_1, path_2, path_2 * -ray_6.y, ray_6.xz * path_2, dv + ray_6.xz * path_2);
                bedRock = 0f;
            }
            run_3 = clamp(unnamed.uWaveH, 0.1f, 3f);
            dd = mix(dd, (unnamed.uTide - strandBed.at.x) / 0.18f, strandBed.cover);
            if (abs(dd) > (7f + 12f * run_3)) {
                continue;
            }
            radial_2 = dv / vec2(max(r_3, 0.01f));
            harmonics = vec4<f32>(2f, 3f, 5f, 7f);
            bend_3 = dot(a_15 * harmonics, cos(harmonics * th_2 + p)) / sh;
            seaward_2 = normalize(radial_2 - vec2<f32>(-radial_2.y, radial_2.x) * bend_3);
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
            bubbles_2 = smoothstep(0.2f, 0.69f, 0.56f * film_2.w + 0.44f * film_2.z);
            pockets_1 = smoothstep(0.24f, 0.67f, 0.7f * shelf + 0.3f * film_2.w + 0.14f * crossSea_1);
            wash_2 = exp(-abs(line - frontAt) / (1f + 0.52f * reach_6)) * bubbles_2;
            energy_2 = (1f - strandBed.at.y * strandBed.cover) * exposure_2 * smoothstep(0.045f, 0.55f, run_3) * (1f - smoothstep(8f, 25f, fp));
            shore = max(shore, energy_2 * (front_6 * (0.18f + 0.82f * pockets_1) + wash_2 * (0.27f + 0.56f * pockets_1)));
            continue;
        } else {
            break;
        }
        continuing {
            i_22 = i_22 + 1i;
        }
    }
    let net = nettedFilm(rockFoam, vWorld_1.xz + 0.4f * warp, waterDx, waterDy, fp);
    rockFoam = net.x;
    let rockShade = net.y;
    let footDx = dpdx(view.place);
    let footDy = dpdy(view.place);
    if (rockBottom > 0f) {
        N = normalize(N + vec3<f32>(shoalingSlope.x, 0f, shoalingSlope.y));
    }
    // Outside the field the vertex stage provides two older samples of
    // horizontal compression. The same torn lip feeds both sides of the fade.
    let rising = smoothstep(.12f,.68f,vH_1/(unnamed.uWaveH+.08f));
    let lip = smoothstep(.2f,.44f,1f-J)*rising*unnamed.uFoamAmt;
    let tears = smoothstep(.27f,.74f,ft+.27f*(wavelet.w-.5f));
    var spiller = lip*tears;
    let past = smoothstep(vec2(.14f),vec2(.36f),vPastCompression_1);
    let remnants = dot(past,vec2(.55f,.28f))*unnamed.uGaleSea.x
        * smoothstep(.32f,.7f,.61f*wavelet.w+.39f*ft) * (1f-.48f*wind.beaten);
    // At storm force a crest breaks across its whole compressed face.
    // The last two crests shed thinner, downwind ribbons in their lee.
    let storm = unnamed.uCombSea.x;
    var streaks = remnants;
    var combLight = 1f;
    let fetch = unnamed.uWesterly * (1f - storm);
    if (storm > 0f || fetch > .001f) {
        let broken = smoothstep(.045f,.29f,1f-J+.13f*(ft-.5f));
        let high = smoothstep(.18f,.7f,vH_1/(unnamed.uWaveH+.08f));
        // Open channels between clumps of bubbles. Carry both scales with
        // the same parcels as the downwind comb, filtering out unresolved flecks.
        let parcel = vXZ_1-.25f*unnamed.uWindTravel;
        let scum = textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,parcel*.25f+warp*.09f,parcelDx*.25f,parcelDy*.25f);
        let fleck = textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,parcel*1.25f+scum.xy*.07f,parcelDx*1.25f,parcelDy*1.25f);
        let holes = smoothstep(.31f,.56f,.43f*scum.z+.30f*fleck.w+.27f*wavelet.w);
        let edge = smoothstep(.07f,.32f,1f-J+.15f*(scum.w-.5f));
        let grains = smoothstep(.27f,.71f,.58f*fleck.z+.42f*scum.w);
        var cap = (.19f+.81f*holes)*(.53f+.23f*grains+.24f*edge);
        combLight = .48f+.25f*grains+.16f*holes+.14f*edge;
        let close = 1f-smoothstep(.009f,.047f,fp);
        if (close > 0f && high*broken > 0f) {
            let fizz = textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,parcel*5f+.24f*fleck.xy,parcelDx*5f,parcelDy*5f);
            let gaps = smoothstep(.23f,.56f,.62f*fizz.z+.38f*fleck.w);
            cap *= mix(1f,.21f+.79f*gaps,close);
            combLight *= 1f+close*(fizz.w-.5f)*.63f;
        }
        spiller = max(spiller,storm*high*broken*(.67f+.33f*tears))*mix(1f,cap,storm);
        let trail = dot(smoothstep(vec2(.055f),vec2(.26f),vPastCompression_1),vec2(.78f,.39f));
        let drift = parcel+warp*.81f+.33f*(wavelet.xy-vec2(.5f));
        let d = unnamed.uCombAxes;
        let axisA = mat2x2(vec2(d.x,-4f*d.y),vec2(d.y,4f*d.x));
        let axisB = mat2x2(vec2(d.z,-4f*d.w),vec2(d.w,4f*d.z));
        let a = textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,axisA*drift,axisA*parcelDx,axisA*parcelDy);
        let b = textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,axisB*drift,axisB*parcelDx,axisB*parcelDy);
        let ribbons = smoothstep(.44f,.71f,.64f*mix(a.z,b.z,unnamed.uCombSea.y)+.23f*wavelet.w+.13f*ft);
        streaks = max(streaks,storm*min(1f,trail)*ribbons*(.44f+.56f*holes));
        // Westerly swell outruns its breaking lip. Residual foam collects
        // in long windrows even after the individual cap has collapsed.
        let rows = smoothstep(.47f,.74f,mix(a.z,b.z,unnamed.uCombSea.y)+.22f*(ft-.5f));
        let lifted = smoothstep(-.08f,.39f,vH_1/(unnamed.uWaveH+.08f));
        let lace = rows*(.16f+.55f*lifted)*(.24f+.76f*holes)*(.57f+.43f*grains);
        var windrow = lace+.32f*lifted*broken*grains;
        // Near the eye a windrow or a ribbon is a net of bubbles, not a slab: its thickness sets how much of the net is left.
        let nearNet = 1f-smoothstep(.02f,.09f,fp);
        if ((fetch+streaks)*nearNet > .001f) {
            let cells = textureSampleGrad(uBubbleRaft_image,uBubbleRaft_sampler,parcel*.48828125f,parcelDx*.48828125f,parcelDy*.48828125f);
            let tufts = textureSampleGrad(uBubbleRaft_image,uBubbleRaft_sampler,parcel.yx*.25f+vec2(.37f,.11f),parcelDx.yx*.25f,parcelDy.yx*.25f);
            // The stretched comb has a smooth outline this close: fray it with the finer films.
            let frayed = smoothstep(.36f,.98f,mix(a.z,b.z,unnamed.uCombSea.y)+.22f*(ft-.5f)+.45f*(fleck.w-.5f)+.3f*(scum.w-.5f));
            // Capped, so that even the thickest of it keeps its cells open.
            let film = .30f*min(1f,1.4f*frayed*(.3f+.7f*lifted)+.45f*lifted*broken)*(.4f+.6f*holes);
            // The raft's walls are a hand wide. Within a few metres a finer net opens them in turn.
            let mesh = textureSampleGrad(uBubbleRaft_image,uBubbleRaft_sampler,parcel.yx*1.953125f,parcelDx.yx*1.953125f,parcelDy.yx*1.953125f);
            let opened = mix(1f,smoothstep(.42f,.86f,.55f*mesh.x+.45f*mesh.y),1f-smoothstep(.008f,.035f,fp));
            let web = .40f*cells.x+.34f*cells.y+.26f*tufts.x;
            windrow = mix(windrow,opened*thinLace(cells,tufts,web,film,fp).y,nearNet);
            streaks = mix(streaks,opened*thinLace(cells,tufts,web,.62f*streaks,fp).y,nearNet);
        }
        streaks = max(streaks,fetch*windrow);
    }
    foam = mix(max(spiller,streaks),max(spiller*(.4f+.48f*storm),streaks*(.7f*storm+.84f*fetch)),frothFilm);
    freshBubbles = spiller*.52f;
    if (vPassageFace_1.z > 0.026f) {
        // Wind ripples tear the crest on its way out. Foam gathers in patches
        // along the pressure front and dies away across the following trough.
        lips = smoothstep(0.026f, 0.15f, vPassageFace_1.z);
        bubbles_3 = smoothstep(0.38f, 0.7f, ft + 0.21f * (wavelet.w - 0.5f) + 0.14f * (folded.z - 0.5f));
        breaking_1 = lips * bubbles_3 * (0.28f + 0.68f * smoothstep(-0.08f, 0.23f, 1f - J));
        foam = max(foam, breaking_1);
        freshBubbles = max(freshBubbles, breaking_1 * 0.76f);
    }
    // Running water gathers its surface into long smooth lanes, with ruffled water between them.
    var lane = 0f;
    if (unnamed.uStream.z > .001f) {
        let carried = vXZ_1 - unnamed.uStream.xy + 2f*warp;
        let d = unnamed.uStreamAxes;
        let axisA = mat2x2(vec2(d.x,-4f*d.y),vec2(d.y,4f*d.x));
        let axisB = mat2x2(vec2(d.z,-4f*d.w),vec2(d.w,4f*d.z));
        let film = mix(textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,axisA*carried,axisA*footDx,axisA*footDy),
            textureSampleGrad(uSeaFilm_image,uSeaFilm_sampler,axisB*carried,axisB*footDx,axisB*footDy),unnamed.uStream.w);
        lane = unnamed.uStream.z*smoothstep(.47f,.58f,film.z);
    }
    foam = clamp(foam + max(shore, rockFoam), 0f, 1f);
    let nearShare = wakeFoam/max(.001f, wakeFoam + (1f - wakeFoam)*foam);
    foam = wakeFoam + (1f - wakeFoam)*foam;
    foam = foam * exp(-dist * 0.0006f);
    envN = normalize(mix(swellNormal, N, vec3(mix(0.82f, 0.93f, unnamed.uGaleSea.x))));
    // Glassy patches shed the short wind scales. Swell, the wake and wind
    // lanes still bend the same sky that is visible above the horizon.
    var deepWay = vec2<f32>(0f);
    if richSea && unnamed.uDeep.w > 0.001f {
        deepWay = deepBody(vWorld_1.xz, V, mix(swellNormal.xz, N.xz, 0.3f));
    }
    slick = max(max(max(glass * (2f - glass), evening * 0.68f), 0.8f * deepWay.y), 0.94f * lane) * (1f - 0.85f * clamp(wake + wakeC, 0f, 1f));
    if (slick > 0.001f) {
        longFace = normalize(oceanSwell);
        // Swell passes under a slick. Wind waves roughen its reflection in
        // patches as the breeze picks up; the wake cuts through the slick below.
        ruffle = 0.44f * smoothstep(0.09f, 0.5f, unnamed.uDaySea.y) * smoothstep(0.27f, 0.79f, wind.gust + warp.x * 0.55f);
        mirrorFace = normalize(mix(longFace, swellNormal, vec3(ruffle)));
        let mirrorFaceComponents = mirrorFace.xz + warp * (0.025f * sqrt(unnamed.uDaySea.y));
        mirrorFace.x = mirrorFaceComponents.x;
        mirrorFace.z = mirrorFaceComponents.y;
        envN = normalize(mix(envN, mirrorFace, vec3(slick)));
    }
    resolvedWind = wind.moving * (1f - smoothstep(0.11f, 0.82f, fp)) * (1f - 0.9f * lane);
    if (resolvedWind > 0.001f) {
        ridges = smoothstep(0.035f, 0.22f, capRidge);
        let envNComponents = envN.xz - facets.facet * resolvedWind * (0.15f + 0.28f * ridges) * scarDamp;
        envN.x = envNComponents.x;
        envN.z = envNComponents.y;
        envN = normalize(envN);
    }
    opticalVariance = (ripples.variance + facets.variance + 0.009f * wind.beaten * smoothstep(0.045f, 0.26f, fp)) * (1f - 0.85f * slick)
        * (1f - 0.42f * wakeScar);
    visibleFace = normalize(swellNormal - vec3<f32>(ripples.carrier.x, 0f, ripples.carrier.y) * 0.77f);
    let water = Skin(V, dist, fp, vH_1, swellNormal, N, envN, visibleFace, opticalVariance, resolvedWind, facets.bristle, slick, evening);
    let mirror = mirrorSky(water, wind);
    R_1 = mirror.ray;
    let seaLight = lightInside()*(1f - .88f*blockedSky);
    refl = mirror.light;
    var waterShare = mirror.water;
    let coast = mirrorCoast(water, mirror, length(bd));
    // The horizon lookup never contains the player's ship: she has a mirror of her own. Over flat water it is read straight
    // ahead, whatever the distance. A sloping face turns the ray, and how far that moves her image depends on how far the
    // ray still has to go: to her side, taken as an ellipse about the nearer hull, or over the rail to the middle of the rig.
    let shipRay = (unnamed.uBoatInv * vec4(R_1, 0f)).xyz;
    let toShip = max(0f, -dot(hullLocal.xz, shipRay.xz)/max(.0001f, dot(shipRay.xz, shipRay.xz)));
    var ownShip = vec4(0f);
    if (length(hullLocal.xz + shipRay.xz*toShip) < 5f*unnamed.uHullSize.z) {
        let halfPlan = vec2(1.12f*unnamed.uHullSize.x, 3.5f*unnamed.uHullSize.z);
        let from = (hullLocal.xz - vec2(select(-1f, 1f, hullLocal.x > 0f)*unnamed.uHullSize.w, 0f))/halfPlan;
        let toward = shipRay.xz/halfPlan;
        let speed = max(.0001f, length(toward));
        let nearest = -dot(from, toward)/(speed*speed);
        let miss = from + toward*nearest;
        let toSide = max(0f, nearest - sqrt(max(0f, 1f - dot(miss, miss)))/speed);
        var reach = mix(toSide, toShip, smoothstep(wallTop, wallTop + unnamed.uHullSize.y, hullLocal.y + shipRay.y*toSide));
        if (nearBridge && overhead > 0f && shipRay.y > .035f) {
            let deck = hullLocal.xz + shipRay.xz*(overhead/shipRay.y);
            if (abs(deck.x) < unnamed.uBridgeDeck.x && deck.y > unnamed.uBridgeDeck.z && deck.y < unnamed.uBridgeDeck.w) {
                reach = min(reach, overhead/shipRay.y);
            }
        }
        clip = unnamed.uReflectionVP * vec4<f32>(vWorld_1 + R_1*reach, 1f);
        let shipUV = vec2(0.5f) + clip.xy * 0.5f / vec2(max(0.001f, clip.w));
        let margin = min(shipUV, vec2(1f) - shipUV);
        let valid = smoothstep(0f, 0.045f, min(margin.x, margin.y)) * step(0.001f, clip.w);
        // Ripples too fine to see spread her image by their slopes, more the farther the ray still has to go.
        let reachShare = reach/(reach + dist);
        // So do the turns of her own ray from one pixel to the next, which on a near wave are the larger part.
        let shipSpread = sqrt(1.7f*opticalVariance + max(dot(mirror.dx, mirror.dx), dot(mirror.dy, mirror.dy)));
        let mirrorLod = log2(max(1f, reachShare*shipSpread*mirrorSize().y/max(.27f, coast.depth)));
        // In wind the waves in between hide her from a facet that looks out too low, unless it lies right beside her.
        let overCrests = mix(1f, mirror.horizon, unnamed.uDaySea.x*unnamed.uDaySea.y*smoothstep(.5f*unnamed.uHullSize.z, 2f*unnamed.uHullSize.z, reach));
        // A face turned away from her shows none of her, though the mirror's eye, under the keel, may look through her there.
        let facing = smoothstep(0f, .4f, nearest*speed);
        ownShip = facing*valid*overCrests*textureSampleLevel(uVesselReflection_image,uVesselReflection_sampler,shipUV,mirrorLod);
    }
    let reflectedScene = coast.light*(1f - ownShip.w) + ownShip;
    cover = reflectedScene.w;
    refl = refl * (1f - cover) + reflectedScene.xyz;
    waterShare *= 1f - cover;
    let fresnel = surfaceShare(water, mirror, cover);
    refl = mix(refl, mirror.trough, vec3(fresnel.bounced));
    waterShare = mix(waterShare, mirror.trail, fresnel.bounced);
    L = unnamed.uSunDir;
    let vWorld1Value3 = vWorld_1;
    let uCamPosValue = unnamed.uCamPos;
    let uSunCol0uValue = unnamed.uSunCol.x;
    let uMoonCol0uValue = unnamed.uMoonCol.x;
    cloudLightAtRel = vWorld1Value3 - uCamPosValue;
    cloudLightAtSun = L;
    cloudLightAtMoon = unnamed.uMoonDir;
    cloudLightAtRadiance = vec2<f32>(uSunCol0uValue, uMoonCol0uValue);
    let cloudLightAtSample = cloudLightAt(cloudLightAtRel, cloudLightAtSun, cloudLightAtMoon, cloudLightAtRadiance);
    direct = cloudLightAtSample;
    // Under cloud, cloudLightAt keeps .14 of the sun: light the cloud lets through from all over. It shows in the body of
    // the water and in foam. A glint is an image of the disc, and takes only what comes straight from it.
    let fromDisc = max(0f, 1f - .14f/cloudLightAtSample.x)/.86f;
    nearVessel = (dot(bd, bd) < 22500f);
    glintVisibility = vec2<f32>(1f, 1f);
    if (grazingKey > 0.001f) {
        localRise = -dot(visibleFace.xz, keyBearing) / max(0.3f, visibleFace.y);
        horizon = max(localRise, 1.32f * max(upwaveSlope.x, max(upwaveSlope.y, upwaveSlope.z)));
        clearance = key.y / max(0.4f, length(key.xz)) - horizon;
        width_5 = 0.012f + min(0.055f, 0.6f * fwidth(horizon)) + 0.11f * sqrt(opticalVariance);
        reach_9 = mix(1f, smoothstep(-width_5, width_5, clearance), grazingKey);
        // Among the remaining facets, only those seen by both the eye and the
        // disk can glitter. The height-correlated Smith term avoids counting a
        // facet hidden by both directions twice. Distant pixels span many faces.
        incidence = max(vec2<f32>(0.0001f, 0.0001f), vec2<f32>(dot(visibleFace, key), dot(visibleFace, V)));
        rms = 0.015f + 0.09f * unnamed.uDaySea.y + 0.5f * unnamed.uRough + 0.035f * unnamed.uGaleSea.x;
        projected_2 = sqrt(incidence * incidence + (vec2(1f) - incidence * incidence) * (rms * rms));
        both = 2f * incidence.x * incidence.y / max(0.000001f, dot(incidence, projected_2.yx));
        visibility_4 = mix(1f, both, grazingKey * (1f - 0.66f * smoothstep(0.52f, 4.1f, fp)));
        if (unnamed.uSunDir.y >= unnamed.uMoonDir.y) {
            direct.x = direct.x * reach_9;
            glintVisibility.x = visibility_4;
        } else {
            direct.y = direct.y * reach_9;
            glintVisibility.y = visibility_4;
        }
    }
    skyDirect = direct;
    if nearVessel {
        vesselLightAtWorld = vWorld_1 + vec3<f32>(2.4f * N.x, 0f, 2.4f * N.z);
        vesselLightAtSun = L;
        vesselLightAtMoon = unnamed.uMoonDir;
        // The water under the surface scatters light into the edge of the shadow.
        let vesselLightAtSample = vesselLightAtRadius(vesselLightAtWorld, vesselLightAtSun, vesselLightAtMoon, 2.6f);
        direct = direct * vesselLightAtSample;
    }
    worksLightAtWorld = vWorld_1;
    worksLightAtNormal = vec3<f32>(0f, 1f, 0f);
    worksLightAtSun = L;
    worksLightAtMoon = unnamed.uMoonDir;
    let worksLightAtSample = worksLightAt(worksLightAtWorld, worksLightAtNormal, worksLightAtSun, worksLightAtMoon);
    direct = direct * worksLightAtSample;
    if (richSea && strandBed.cover > 0f) {
        direct = direct * mix(vec2(1f), vec2<f32>(strandSun(vWorld_1.xz, 0f, L), strandSun(vWorld_1.xz, 0f, unnamed.uMoonDir)), vec2(strandBed.cover));
    }
    sunlight = unnamed.uSunCol * direct.x;
    moonlight = unnamed.uMoonCol * direct.y;
    amb = unnamed.uAmbTop * (1f - 0.88f * blockedSky);
    let depths = deepWater(water, wind, seaLight, sunlight, moonlight);
    body = depths.colour;
    let crestDepth = depths.crest;
    sss = thinGlow(V, sunlight, seaLight, crestThin(crestDepth, J, swellNormal, V), wall)*(1f-foam);
    if (clearSea > 0.001f) {
        body = clearWater(body, clearSea, water, depths, seaLight, sunlight);
        sss = clearGlow(sss, clearSea);
    }
    body = body * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.035f, 0.067f, 0.37f), vec3(inkWater));
    sss = sss * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.22f, 0.36f, 0.55f), vec3(inkWater));
    // Churning aerated micro-bubbles just below the surface inherit the local sea
    // hue so turquoise waters glow aqua while ink-dark waters stay cool steel-slate.
    seaChroma = clamp(max(unnamed.uWaterCol.y, unnamed.uWaterCol.z) * 6.5f, 0f, 1f) * (1f - 0.92f * inkWater) * (1f - 0.78f
        * blackSilt);
    wakeTurq = mix(unnamed.uWaterCol * 1.25f + vec3<f32>(0.014f, 0.018f, 0.022f), mix(unnamed.uWaterCol * 1.65f, vec3<f32>(0.034f,
        0.16f, 0.175f), vec3(0.38f)), vec3(seaChroma));
    wakeLit = (seaLight * 0.68f + sunlight * max(0f, L.y) * 0.38f + moonlight * 0.16f) * mix(1f, 0.48f, inkWater);
    let wakeTint = wakeC * (1f - .68f*wakeFoam);
    body = body + wakeLit * wakeTurq * wakeTint * (0.72f + 0.28f * ft);
    F = fresnel.share;
    var bedShine = 0f;
    if richSea {
        if (view.shown > 0f) {
            // A shallow bed sees the vessel through two refracted paths. The surface
            // glint and the sand below it therefore receive different silhouettes.
            var beam = vec2<f32>(1f, 1f);
            let keyDir = select(unnamed.uMoonDir, L, L.y >= unnamed.uMoonDir.y);
            if (nearVessel && keyDir.y > 0f) {
                let through = refract(-keyDir, normalize(mix(vec3<f32>(0f, 1f, 0f), swellNormal, vec3(0.55f))), 0.75f);
                // Every ripple the light comes through throws it a little aside, and the shadow's outline wavers with them.
                let entry = vWorld_1.xz + view.offset - through.xz * view.depth / vec2(max(0.34f, -through.y)) + 0.9f * min(view.depth, 5f) * N.xz;
                beam = vesselLightAtRadius(vec3<f32>(entry.x, vWorld_1.y, entry.y), L, unnamed.uMoonDir,
                    0.9f + min(4f, view.depth * (0.75f + 1.8f * unnamed.uRough)));
            }
            let bed = bedLight(view, footDx, footDy, fp, dist, bedRock, ground, blockedSky, skyDirect, beam, fromDisc);
            body = mix(body, bed.colour, bed.share);
            bedShine = bed.shine;
        }
    }
    let unlit = bedless(bedShine);
    F = mix(F, 0.3f + 0.7f * F, unnamed.uMirror * unlit) * fresnel.seen;
    F = slickShare(F, fresnel, glass, evening, unlit);
    // The stirred shallows turn a milky grey-green.
    body = stirred(body, amb, sunlight, view.shown);
    body = mix(body, vec3<f32>(0.017f, 0.062f, 0.065f) * (amb * 0.74f + sunlight * 0.16f + moonlight * 0.12f), vec3(blackSilt * 0.91f));
    sss = sss * ((1f + view.shown * (1f - 0.85f * rockBottom) * (1f - 0.7f * unnamed.uGaleSea.y) * 1.5f) * (1f - blackSilt * 0.76f));
    algae = 0f;
    blades = 0f;
    motes = 0f;
    waterRay = refract(-V, normalize(mix(swellNormal, N, vec3(0.55f))), 0.75f);
    through_4 = waterRay.xz / vec2(max(0.31f, -waterRay.y));
    downLight = amb + sunlight * (0.12f + 0.47f * max(L.y, 0f)) + moonlight * 0.35f;
    if richSea {
        if (farSea.x > 0.001f) {
            localOuterRegionOneOffset = vWorld_1.xz - unnamed.uFarSeaArea[0i].xy;
            radial_4 = localOuterRegionOneOffset + vec2<f32>(-89f, 146f);
            tangent = vec2<f32>(-radial_4.y, radial_4.x) / vec2(max(1f, length(radial_4)));
            water_5 = localOuterRegionOneOffset + through_4 * 0.9f + warp * 0.14f;
            pnoiseP25 = water_5 * 0.047f + vec2<f32>(4.7f, 0f);
            pnoiseP26 = vec2<f32>(256f, 256f);
            let pnoiseSample13 = pnoise(pnoiseP25, pnoiseP26);
            lane_4 = pnoiseSample13;
            orbit = unnamed.uWorldT * 0.00061f;
            flow = mat2x2<f32>(vec2<f32>(cos(orbit), -sin(orbit)), vec2<f32>(sin(orbit), cos(orbit))) * water_5;
            drift_4 = sin(unnamed.uWindTravel * 0.09817477f) * 0.4f;
            flow = flow - drift_4;
            pnoiseP27 = vec2<f32>(dot(flow, tangent) * 0.041f, dot(flow, vec2<f32>(-tangent.y, tangent.x)) * 0.13f) + vec2(2.2f * lane_4);
            pnoiseP28 = vec2<f32>(256f, 256f);
            let pnoiseSample14 = pnoise(pnoiseP27, pnoiseP28);
            stream = pnoiseSample14;
            indigo = mix(vec3<f32>(0.012f, 0.021f, 0.102f), vec3<f32>(0.022f, 0.072f, 0.172f), vec3(stream)) * downLight;
            body = mix(body, indigo, vec3(farSea.x * 0.97f));
            sss = mix(sss, sss * vec3<f32>(0.38f, 0.71f, 1.48f), vec3(farSea.x));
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
            dark = 1f - smoothstep(-0.21f, 0.28f, L.y);
            motes = farSea.x * sparks * (0.044f + 0.956f * shoal) * (0.06f + 1.04f * dark) * (1f - 0.76f * F) * (1f - 0.65f * unnamed.uRain);
        }
    }
    if (farSea.y > 0.001f) {
        steel = mix(vec3<f32>(0.01f, 0.029f, 0.05f), vec3<f32>(0.019f, 0.095f, 0.11f), vec3(crestDepth)) * downLight;
        body = mix(body, steel + depths.diffuse * unnamed.uGaleSea.x * 0.76f, vec3(farSea.y * 0.72f));
    }
    if richSea {
        if (farSea.z > 0.001f) {
            localOuterRegionThreeOffset = vWorld_1.xz - unnamed.uFarSeaArea[2i].xy;
            bed_3 = localOuterRegionThreeOffset + through_4 * (2f + 0.85f * wind.gust);
            pnoiseP29 = bed_3 * 0.077f;
            pnoiseP30 = vec2<f32>(256f, 256f);
            let pnoiseSample15 = pnoise(pnoiseP29, pnoiseP30);
            hummock = pnoiseSample15;
            pnoiseP31 = bed_3 * 0.031f + vec2(1.7f * hummock);
            pnoiseP32 = vec2<f32>(256f, 256f);
            let pnoiseSample16 = pnoise(pnoiseP31, pnoiseP32);
            sand_1 = smoothstep(0.26f, 0.79f, pnoiseSample16);
            lagoon = mix(vec3<f32>(0.011f, 0.156f, 0.139f), vec3<f32>(0.095f, 0.419f, 0.223f), vec3(sand_1));
            lightNet = sunNet(bed_3 + through_4 * 0.15f, 2.6f, vec2(fp, 0f), vec2(0f, fp));
            lagoon = lagoon + vec3<f32>(0.042f, 0.101f, 0.045f) * 0.5f * lightNet * (0.3f + 0.7f * hummock) * max(L.y, 0f) * direct.x;
            body = mix(body, lagoon * downLight, vec3(farSea.z * 0.94f));
            sss = mix(sss, sss * vec3<f32>(0.48f, 1.08f, 0.71f), vec3(farSea.z));
            // Separate mats gather in converging surface lanes. Small blades trail
            // the raft behind its dense centre. A passing hull tears an open channel.
            current = vec2<f32>(0.91f, 0.415f);
            water_6 = localOuterRegionThreeOffset - current * (unnamed.uWorldT * 0.081f) - sin(unnamed.uWindTravel * 0.09817477f) * 0.56f;
            drift_5 = vec2<f32>(dot(water_6, current), dot(water_6, vec2<f32>(-current.y, current.x)));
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
            algae = algae * (farSea.z * (1f - smoothstep(0.05f, 0.72f, max(wake, wakeC))) * (1f - 0.66f * unnamed.uRain) * (1f
                - smoothstep(0.4f, 1.6f, fp)));
        }
    }
    if richSea {
        if (farSea.w > 0.001f) {
            local_outerWaterFourthOffset = vWorld_1.xz - unnamed.uFarSeaArea[3i].xy;
            current_1 = vec2<f32>(0.81f, -0.587f);
            adrift = local_outerWaterFourthOffset - current_1 * (unnamed.uWorldT * 0.11f) - sin(unnamed.uWindTravel * 0.09817477f) * 0.85f;
            flow_2 = vec2<f32>(dot(adrift, current_1), dot(adrift, vec2<f32>(-current_1.y, current_1.x)));
            pnoiseP41 = flow_2 * vec2<f32>(0.019f, 0.057f);
            pnoiseP42 = vec2<f32>(256f, 256f);
            let pnoiseSample21 = pnoise(pnoiseP41, pnoiseP42);
            tongue = pnoiseSample21;
            glacial = mix(vec3<f32>(0.015f, 0.125f, 0.205f), vec3<f32>(0.056f, 0.255f, 0.305f), vec3(0.4f * tongue + 0.6f * crestDepth));
            body = mix(body, glacial * downLight, vec3(farSea.w * 0.93f));
            sss = mix(sss, sss * vec3<f32>(0.72f, 1.22f, 1.62f), vec3(farSea.w));
        }
    }
    if withTrench {
        let uTempleVisValue = (unnamed.uTempleVis > 0f);
        conditionCloseToTemple = uTempleVisValue;
        if uTempleVisValue {
            conditionCloseToTemple = (distance(vWorld_1.xz, unnamed.uTempleXZ) < 76f);
        }
        let phiNearTempleFootprint = conditionCloseToTemple;
        let nVValue = fresnel.facing;
        if (phiNearTempleFootprint && (nVValue > 0.1f)) {
            localReefTempleOffset = vWorld_1.xz - unnamed.uTempleXZ;
            ray_8 = refract(-V, normalize(mix(vec3<f32>(0f, 1f, 0f), N, vec3(0.7f))), 0.75f);
            trenchRadianceRo = vec3<f32>(localReefTempleOffset.x, vWorld_1.y, localReefTempleOffset.y);
            trenchRadianceRd = ray_8;
            trenchRadianceTime = unnamed.uWorldT;
            trenchRadianceDaylight = unnamed.uTrenchDay;
            trenchRadianceWeather = unnamed.uElderWeather;
            let trenchRadianceSample = trenchRadiance(trenchRadianceRo, trenchRadianceRd, trenchRadianceTime, trenchRadianceDaylight,
                trenchRadianceWeather, &trenchRadianceVisibility, &trenchRadianceTravel);
            clarity = trenchRadianceVisibility;
            travel = trenchRadianceTravel;
            bed_4 = trenchRadianceSample;
            tr = clarity * unnamed.uTempleVis * (1f - smoothstep(49f, 76f, length(localReefTempleOffset))) * smoothstep(0.1f, 0.55f, fresnel.facing);
            body = mix(body, bed_4, vec3(tr));
            sss = sss * (1f - tr * 0.74f);
        }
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
            let group1Value = (group_1.w < 0.01f);
            conditionDiscardDistantSchool = group1Value;
            if !(group1Value) {
                conditionDiscardDistantSchool = (dot(fromCentre, fromCentre) > (group_1.z * group_1.z));
            }
            if conditionDiscardDistantSchool {
                continue;
            }
            j = 0i;
            loop {
                if (j < 10i) {
                    fish = unnamed_1.uSchoolFish[i_23 * 10i + j];
                    len = fish.w;
                    if (len < 0.03f) {
                        break;
                    }
                    strokePose = unnamed_1.uSchoolStroke[i_23 * 10i + j];
                    depth_6 = max(0f, strokePose.x);
                    d_15 = vWorld_1.xz - fish.xy + through_4 * depth_6;
                    if (dot(d_15, d_15) > (2.25f * len * len)) {
                        continue;
                    }
                    dir = vec2<f32>(sin(fish.z), cos(fish.z));
                    q_13 = vec2<f32>(dot(d_15, dir), dot(d_15, vec2<f32>(dir.y, -dir.x))) / vec2(len);
                    crossTrack = q_13.y;
                    wag = strokePose.w * pow(clamp(0.26f - q_13.x, 0f, 0.8f), 2f) * sin(strokePose.z - 8f * q_13.x);
                    q_13.y = q_13.y - wag;
                    along_4 = (q_13.x - 0.055f) / 0.44f;
                    flankTone = unnamed_1.uSchoolFlank[i_23];
                    bank_2 = sin(strokePose.y);
                    belly = unnamed_1.uSchoolBelly[i_23];
                    crossBody = vec2<f32>(dir.y, -dir.x);
                    bankCos = cos(strokePose.y);
                    oblique = dot(through_4, crossBody);
                    breadth_1 = length(vec2<f32>(flankTone.w * (bankCos + oblique * bank_2), belly.w * (bank_2 - oblique * bankCos)));
                    flank = breadth_1 * sqrt(max(0f, 1f - along_4 * along_4)) * smoothstep(-0.42f, -0.1f, q_13.x);
                    path_4 = depth_6 / max(0.36f, -waterRay.y);
                    stroke = clamp((0.54f * fp + 0.011f * path_4) / len, 0.012f, 0.15f);
                    bodyEdge = max(abs(q_13.y) - flank, abs(q_13.x - 0.055f) - 0.44f);
                    // Two swept lobes meet the narrow tail stock and leave a notch between them.
                    fork = clamp((-0.31f - q_13.x) / 0.22f, 0f, 1f);
                    tailEdge = max(abs(abs(q_13.y) - 0.108f * fork) - 0.03f, abs(q_13.x + 0.42f) - 0.11f);
                    torso = 1f - smoothstep(-stroke, stroke, bodyEdge);
                    finReach = clamp((0.2f - q_13.x) / 0.23f, 0f, 1f);
                    finEdge = max(abs(abs(q_13.y) - breadth_1 * (0.65f + 0.8f * finReach)) - 0.018f * (1f - 0.72f * finReach),
                        abs(q_13.x - 0.085f) - 0.115f);
                    mask = max(torso, max(0.65f * (1f - smoothstep(-stroke, stroke, tailEdge)), 0.5f * (1f - smoothstep(-stroke,
                        stroke, finEdge))));
                    // A weight above one is a pale fish that shows from that many times deeper.
                    visible = min(1f, group_1.w) * (1f - smoothstep(0.12f, 0.48f, fp / len))
                        * exp(-path_4 * (0.66f + 0.85f * unnamed.uRain) / max(1f, group_1.w));
                    visible = visible * smoothstep(-0.14f, 0.015f, strokePose.x / len);
                    side = clamp(q_13.y / max(0.032f, flank), -1f, 1f);
                    dome = sqrt(max(0f, 1f - side * side));
                    facing_9 = clamp(side * bankCos + dome * bank_2, -1f, 1f);
                    skinNormal = vec3<f32>(dir.y * facing_9, sqrt(max(0f, 1f - facing_9 * facing_9)), -dir.x * facing_9);
                    sideLight = dot(L.xz, crossBody);
                    scales = smoothstep(0.12f, 0.78f, abs(facing_9)) * smoothstep(-0.15f, 0.55f, facing_9 * sideLight + 0.34f * dome
                        * abs(bank_2));
                    eye = 1f - smoothstep(0.014f, 0.038f + stroke, length(vec2<f32>(q_13.x - 0.35f, abs(q_13.y) - 0.052f)));
                    pigment = mix(flankTone.xyz, belly.xyz, vec3(scales * 0.49f));
                    sheen = pow(max(0f, dot(reflect(-L, skinNormal), V)), 10f);
                    skin = pigment * (amb * 0.22f + sunlight * (0.038f + 0.16f * max(0f, dot(skinNormal, L))));
                    skin = skin + (amb * 0.012f + sunlight * (0.011f + 0.18f * sheen)) * scales * smoothstep(-0.34f, -0.09f, q_13.x);
                    shoalLight = shoalLight + skin * (torso * visible) * (1f - 0.78f * eye);
                    shoalInk = max(shoalInk, mask * visible * (0.83f + 0.17f * dome));
                    // A surfacing back only dimples the film immediately behind the fish.
                    stern = smoothstep(-0.88f, -0.57f, q_13.x) * (1f - smoothstep(-0.29f, -0.07f, q_13.x));
                    ridge_5 = abs(abs(crossTrack) - (0.095f - 0.19f * q_13.x));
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
    let uHookFishValue = (unnamed.uHookFish.w > 0f);
    conditionFishWithinHookRadius = uHookFishValue;
    if uHookFishValue {
        conditionFishWithinHookRadius = (distance(vWorld_1.xz, unnamed.uHookFish.xz) < (unnamed.uHookFish.w + 1.5f));
    }
    if richSea {
        if conditionFishWithinHookRadius {
            depth_7 = vWorld_1.y - unnamed.uHookFish.y;
            delta_3 = vWorld_1.xz - unnamed.uHookFish.xz + N.xz * clamp(depth_7, 0f, 1f) * 0.24f;
            side_5 = vec2<f32>(unnamed.uHookHeading.y, -unnamed.uHookHeading.x);
            q_14 = vec2<f32>(dot(delta_3, unnamed.uHookHeading.xy), dot(delta_3, side_5)) / vec2(unnamed.uHookFish.w);
            eel = (unnamed.uHookHeading.w < 0f);
            if eel {
                let uHookHeading3uValue = unnamed.uHookHeading.w;
                eelWaveZ = q_14.x;
                eelWaveTime = unnamed.uWorldT;
                eelWaveVigor = -uHookHeading3uValue;
                let eelWaveSample = eelWave(eelWaveZ, eelWaveTime, eelWaveVigor);
                q_14.y = q_14.y - eelWaveSample.x;
            } else {
                q_14.y = q_14.y + 0.07f * sin(unnamed.uWorldT * 9f + q_14.x * 6f) * smoothstep(0.05f, 0.47f, -q_14.x);
            }
            along_5 = (q_14.x - 0.05f) / 0.44f;
            girth = unnamed.uHookHeading.z * sqrt(max(0f, 1f - along_5 * along_5));
            if (unnamed.uHookHeading.w > 0f) {
                girth = girth * mix(1f, 0.14f, smoothstep(0.2f, 0.34f, q_14.x));
            }
            if eel {
                girth = unnamed.uHookHeading.z * pow(clamp(q_14.x + 0.5f, 0f, 1f), 0.62f) * (1f - smoothstep(0.38f, 0.505f, q_14.x));
            }
            if eel {
                localTailWidthForHookedFish = 0f;
            } else {
                localTailWidthForHookedFish = 0.09f * (1f - smoothstep(-0.51f, -0.32f, q_14.x)) * smoothstep(-0.55f, -0.49f, q_14.x);
            }
            tail = localTailWidthForHookedFish;
            inside = (1f - smoothstep(0f, 0.026f, abs(q_14.y) - max(girth, tail))) * smoothstep(-0.56f, -0.49f, q_14.x) * (1f
                - smoothstep(0.45f, 0.5f, q_14.x));
            shadow = inside * exp(-max(depth_7, 0f) * 1.25f) * smoothstep(-0.07f, 0.09f, depth_7) * unnamed.uSwimmerLight.x;
            body = body * (1f - shadow * 0.82f);
            sss = sss * (1f - shadow * 0.69f);
            // A fish turning under the film shows a narrow flash along its outside flank.
            sideFlash = 1f - smoothstep(0.012f, 0.065f, abs(q_14.y - sign(unnamed.uSwimmerLight.y) * 0.58f * girth));
            flash = shadow * sideFlash * abs(unnamed.uSwimmerLight.y) * smoothstep(-0.34f, -0.15f, q_14.x) * (1f - smoothstep(0.19f,
                0.37f, q_14.x));
            body = body + (amb * 0.85f + sunlight * 0.31f) * flash;
            // A big pelagic fish lights up when it hunts. The blue back carries up
            // through a few metres of water, softer at the edge the deeper it runs.
            let blur = 0.03f + 0.05f * max(depth_7, 0f);
            let lit = (1f - smoothstep(-blur, blur, abs(q_14.y) - 0.86f * max(girth, tail))) * smoothstep(-0.58f, -0.46f, q_14.x)
                * (1f - smoothstep(0.42f, 0.52f, q_14.x)) * exp(-max(depth_7, 0f) * 0.42f) * smoothstep(-0.02f, 0.14f, depth_7);
            body = body + (amb * 0.42f + sunlight * 0.13f) * vec3<f32>(0.13f, 0.42f, 0.54f) * lit * unnamed.uSwimmerLight.x
                * smoothstep(1f, 1.5f, unnamed.uHookFish.w);
            breaking_2 = 1f - smoothstep(0.07f, 0.3f, abs(depth_7) / unnamed.uHookFish.w);
            seam = abs(abs(q_14.y) - girth - 0.013f * sin(22f * q_14.x + unnamed.uWorldT * 2.2f));
            chop = smoothstep(0.4f, 0.65f, textureSample(uSeaFilm_image, uSeaFilm_sampler, fract(vWorld_1.xz * 1.45f)).x);
            foam = max(foam, breaking_2 * (1f - smoothstep(0.003f, 0.016f, seam)) * smoothstep(-0.48f, -0.25f, q_14.x) * (1f
                - smoothstep(0.25f, 0.46f, q_14.x)) * chop * 0.32f);
        }
    }
    // The water above it still scatters the light, more of the blue than of the red.
    body = body * mix(vec3<f32>(1f), vec3<f32>(0.15f, 0.38f, 0.45f), deepWay.x);
    sss = sss * (1f - 0.5f * deepWay.x);
    // In a low sun the sky lies over nearly all of the water, and only this much of it gives way to what is below.
    refl = refl * (1f - 0.36f * deepWay.x);
    // Dolphins under the surface, seen where the water bends the eye down to them: a dark back between paler sides.
    if richSea {
        let bent = V.xz / 1.33f;
        let slant = bent / sqrt(max(1f - dot(bent, bent), .3f)) + N.xz * .17f;
        for (var i = 0i; i < 5i; i++) {
            let animal = unnamed.uPod[i];
            if (animal.w <= 0f || distance(xz, animal.xz) > 3.6f) { continue; }
            let pose = unnamed.uPodPose[i];
            let under = vWorld_1.y - animal.y;
            let off = (xz - slant * clamp(under, 0f, 1.8f) - animal.xz) / animal.w;
            let along = dot(off, pose.xy) / max(pose.z, .4f);
            let abeam = abs(dot(off, vec2(pose.y, -pose.x)));
            let trunk = 1.28f * smoothstep(-7.6f, 1.2f, along) * sqrt(max(1f - pow(max(along - 1.2f, 0f) / 4.9f, 2f), 0f)) + .06f;
            let beak = .26f * step(5.4f, along) * step(along, 6.9f);
            let girth = max(trunk * step(-7.8f, along) * step(along, 6.2f), beak);
            let blade = max(abeam - .8f, 0f) * mix(1f, .55f, pose.w);
            let flipper = 1f - smoothstep(.32f, .55f, abs(along - 2.75f + .95f * blade) / max(1f - .55f * blade, .1f));
            let tail = (1f - smoothstep(.30f, .55f, abs(along + 7.15f + .55f * abeam) / max(1f - .42f * abeam, .1f))) * step(abeam, 1.9f);
            let blur = .10f + .22f * max(under, 0f);
            let seen = max((1f - smoothstep(-blur, blur, abeam - girth)) * smoothstep(-7.9f, -7.2f, along) * (1f - smoothstep(6.6f, 7f, along)), .85f * max(flipper * step(blade, 1.6f), tail))
                * exp(-.55f * max(under, 0f)) * smoothstep(-.10f, .12f, under);
            let flank = smoothstep(.52f, .92f, abeam / max(girth, .05f) + .5f * pose.w) * smoothstep(-6f, -1f, along) * step(abeam, 1.4f);
            let hide = mix(vec3(.030f, .032f, .036f), vec3(.24f, .235f, .20f), flank);
            let lit = (amb * .62f + sunlight * .24f) * exp(-max(under, 0f) * vec3(.85f, .20f, .22f));
            body = mix(body, hide * lit, seen);
            sss = sss * (1f - .9f * seen);
        }
    }
    // whale shadow beneath the surface
    whale = 0f;
    whaleShear = 0f;
    fromWhale = xz - unnamed.uWhale.xy;
    let uWhaleValue = (unnamed.uWhale.w > -64f);
    conditionHasNearbyWhale = uWhaleValue;
    if uWhaleValue {
        conditionHasNearbyWhale = (dot(fromWhale, fromWhale) < 260f);
    }
    if richSea {
        if conditionHasNearbyWhale {
            // Up and down her length in body metres: a steep whale is short from above, her tail deeper than her head.
            hc = cos(unnamed.uWhale.z);
            hs = sin(unnamed.uWhale.z);
            let size = unnamed.uWhalePose.z;
            let steep = max(unnamed.uWhalePose.x, .25f);
            let ahead = dot(fromWhale, vec2<f32>(hs, hc)) / size;
            immersion_1 = unnamed.uWhale.w + vH_1 - unnamed.uWhalePose.y * clamp(ahead / steep, -8f, 7f) * size;
            dv_1 = (fromWhale + N.xz * min(max(immersion_1, 0f) * 0.6f, 1.2f)) / size;
            lf = (dv_1.x * hs + dv_1.y * hc) / steep;
            lt = dv_1.x * hc - dv_1.y * hs;
            // The humpback from above: a long stock, the bulk over the fins, a blunt head.
            let aft = smoothstep(-6.8f, 0.3f, lf);
            let fore = max(lf - 2f, 0f) / 5.1f;
            w_6 = (0.28f + 1.52f * aft) * max(1f - fore * fore, 0f) * step(-7.6f, lf);
            e = select(9f, pow(lt / max(w_6, 0.05f), 2f), w_6 > 0.02f);
            // Fins a third of her length swept back from the shoulder, and the crescent of the flukes.
            let outward = max(abs(lt) - 1.5f, 0f) * mix(2.2f, 1f, unnamed.uWhalePose.w);
            pectoral = (lf - 1.9f + 0.62f * outward) / max(0.62f - 0.11f * outward, 0.12f);
            fins = exp(-pectoral * pectoral) * (1f - smoothstep(2.5f, 2.9f, outward)) * step(1.2f, abs(lt));
            fluke = (lf + 6.6f + 0.33f * abs(lt)) / max(0.62f - 0.14f * abs(lt), 0.12f);
            fl = exp(-fluke * fluke) * (1f - smoothstep(2.7f, 3.2f, abs(lt)));
            soft = 0.25f + max(immersion_1, 0f) * 0.04f;
            sh_1 = max(1f - smoothstep(1f - soft, 1f + soft, e), max(fins, fl) * 0.8f);
            whale = sh_1 * exp(-max(immersion_1, 0f) / 16f) * smoothstep(-0.85f, 0.2f, immersion_1);
            body = body * (1f - 0.85f * whale);
            sss = sss * (1f - whale);
            wet_2 = smoothstep(-0.7f, 0.15f, immersion_1) * (1f - smoothstep(1f, 1.7f, immersion_1));
            if (wet_2 > 0.001f) {
                girth_1 = w_6;
                waterline_1 = sqrt(max(0f, girth_1 * girth_1 - immersion_1 * immersion_1));
                shear_3 = abs(lt) - waterline_1;
                broken_2 = textureSample(uSeaFilm_image, uSeaFilm_sampler, fract(vec2<f32>(lf - unnamed.uWorldT * 0.77f, lt) * 0.068f)).x;
                offset_3 = (shear_3 - 0.39f - 0.15f * sin(lf * 2.4f - unnamed.uWorldT * 1.7f)) / 0.42f;
                shoulder_3 = exp(-offset_3 * offset_3);
                trace = shoulder_3 * smoothstep(-7.4f, -4.6f, lf) * (1f - smoothstep(5.2f, 7.4f, lf));
                foam = max(foam, wet_2 * trace * (0.17f + 0.6f * smoothstep(0.28f, 0.64f, broken_2)));
                whaleShear = unnamed.uWhaleGlow * wet_2 * (trace + 0.12f * sh_1) * (0.31f + 0.69f * broken_2);
            }
        }
    }
    // Where she fell the sea stays white: a ring runs out from it, then the froth thins to lace and drifts apart.
    for (var i = 0i; i < 6i; i++) {
        let place = unnamed.uWhaleWash[i];
        if (place.w < 0.001f) { continue; }
        let since = place.z;
        let size = place.w;
        let off = (xz + N.xz * 0.6f * size - place.xy) / size;
        let spread = 4.6f + 3.4f * (1f - exp(-since * 0.55f));
        let far = length(off);
        if (far < spread + 9f) {
            let lace = textureSample(uSeaFilm_image, uSeaFilm_sampler, fract((xz + N.xz * 0.5f) * 0.085f / sqrt(size))).x;
            let fine = textureSample(uSeaFilm_image, uSeaFilm_sampler, fract((xz - N.xz * 0.4f) * 0.31f / sqrt(size))).x;
            let torn = 0.62f * lace + 0.38f * fine;
            let patch_1 = 1f - smoothstep(spread * 0.45f, spread, far + (lace - 0.5f) * mix(9f, 4.2f, min(size, 1f)));
            let thin = smoothstep(0.4f, 15f, since);
            let ringWay = (far - 2.8f - 3.1f * since) / (0.7f + 0.22f * since);
            let front = exp(-ringWay * ringWay) * exp(-since * 0.75f) * smoothstep(0.3f, 0.6f, torn);
            foam = max(foam, smoothstep(0f, 0.18f, since) * max(patch_1 * smoothstep(0.12f + 0.55f * thin, 0.38f + 0.5f * thin, torn) * (1f - thin * thin), 0.8f * front));
        }
    }
    refl += waterShare*body;
    col = mix(body + sss, refl, vec3(F));
    col += nightReturn(N, crestDepth, length(bd));
    col = col * (1f - shoalInk * 0.15f * (1f - F));
    col = col + (col * 0.085f + amb * 0.006f) * shoalWake;
    col = litSurface(col, water, mirror, wind, crestDepth, F, direct.x, foam, cover);
    // sun / moon specular
    let glassy = max(glass * 0.77f, evening * 0.47f);
    col = col + sunlight * fromDisc * (1f - cover) * sunGlitter(water, wind, glassy, wakeFoam) * (1f - foam) * glintVisibility.x;
    if (unnamed.uMoonCol.x > 0f) {
        col = col + moonlight * ((1f - cover) * (1f - foam) * moonGlitter(water, facets) * glintVisibility.y);
    }
    if (hull.inside) {
        return vec4<f32>(-1f, -1f, -1f, -dist);
    }
    lv = unnamed.uLanternPos - vWorld_1;
    ld = length(lv);
    lv = lv / vec3(max(ld, 0.001f));
    var litFoam = vec3<f32>(0f);
    var lamp = vec3<f32>(0f);
    let uLanternCol0uValue = unnamed.uLanternCol.x;
    let ldValue = ld;
    if ((uLanternCol0uValue > 0.001f) && (ldValue < 32f)) {
        fleck = facets.fleck * 0.85f;
        facetN = normalize(N - vec3<f32>(fleck.x, 0f, fleck.y) * smoothstep(0.002f, 0.023f, unnamed.uRough) * 0.69f);
        halfLamp = normalize(lv + V);
        width_7 = 0.019f + min(0.045f, 0.024f / max(ld, 0.4f)) + min(0.033f, fp * 0.045f);
        incidence_3 = clamp(dot(facetN, halfLamp), 0f, 1f);
        glint = exp(-(1f - incidence_3) / (width_7 * width_7));
        daylight = smoothstep(-0.12f, 0.23f, unnamed.uSunDir.y);
        skyFill = dot(unnamed.uAmbTop + unnamed.uFogCol * 0.45f, vec3<f32>(0.2126f, 0.7152f, 0.0722f));
        contrast = mix(1f, 1f / (1f + 58f * skyFill), daylight);
        falloff = (1f - smoothstep(21f, 32f, ld)) / (1f + ld * ld * 0.34f);
        lamp = unnamed.uLanternCol * (contrast * falloff);
        let facingLamp = max(dot(N, lv), 0f);
        col = col + lamp * (0.82f * glint + 0.012f * facingLamp);
        litFoam = lamp * (0.029f + 0.17f * facingLamp);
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
    foamCol = amb * 0.9f + sunlight * (max(dot(N, L), 0f) * 0.55f + 0.12f) + moonlight * 0.25f;
    // The rim picks up overhead light; the thin foam left in the trough stays blue-grey.
    rim = clamp(0.54f + 0.52f * swellNormal.y + 0.23f * vH_1 / (unnamed.uWaveH + 0.12f), 0.58f, 1.43f);
    crestLight = crestSky(amb);
    foamCol = foamCol + crestLight * (1.28f * sqrt(spiller) + 2.25f * freshBubbles);
    foamCol = filmLight(foamCol, rockFoam, shore, rockShade, crestLight, moonlight);
    foamCol = galeFoam(foamCol, rim, spiller);
    if (unnamed.uCoastalBank.z > 0.002f) {
        // A break in the low deck reflects as scattered silver facets on the windward slopes.
        slit = normalize(vec3<f32>(unnamed.uCoastalBank.x + 85f, 245f, unnamed.uCoastalBank.y - 44f));
        halfway = normalize(V + slit);
        facet_2 = max(0f, dot(N, halfway));
        peak = smoothstep(0.03f, 0.88f, crest_5);
        broken_3 = smoothstep(0.18f, 0.78f, ft + clamp(0.55f - J, -0.3f, 0.55f) * 0.22f);
        glint_2 = pow(facet_2, 96f) * (0.16f + 0.84f * peak) * (0.21f + 0.79f * broken_3);
        overcast = unnamed.uCoastalBank.z;
        col = col * (1f - overcast * (0.17f + 0.24f * (1f - peak)));
        col = col + unnamed.uFogCol * vec3<f32>(0.91f, 1f, 1.06f) * glint_2 * overcast * 1.75f;
        foamCol = foamCol + unnamed.uFogCol * vec3<f32>(2.6f, 2.75f, 2.85f) * overcast * (0.32f + 0.68f * peak) * (0.67f + 0.33f
            * broken_3);
    }
    if richSea {
        if (unnamed.uMythBank.x > 0.002f) {
            // A hole in the bank is an extended light source just above the sea.
            // Each facet returns a different part of it, broken up by the next swell.
            opening = normalize(vec3<f32>(unnamed.uMythBearing.x, 0.038f, unnamed.uMythBearing.y));
            skyProbeUVD = opening;
            let skyProbeUVSample = skyProbeUV(skyProbeUVD);
            skyRadianceAtUv4 = skyProbeUVSample;
            skyRadianceAtLod4 = 1.5f;
            let skyRadianceAtSample4 = skyRadianceAt(skyRadianceAtUv4, skyRadianceAtLod4);
            radiance = skyRadianceAtSample4;
            across = vec3<f32>(opening.z, 0f, -opening.x);
            side_6 = dot(R_1, across);
            height_3 = R_1.y - opening.y;
            aperture = exp(-side_6 * side_6 * 31f - height_3 * height_3 * 57f) * smoothstep(0.62f, 0.98f, dot(R_1, opening));
            ridges_1 = smoothstep(0.21f, 0.78f, ft + 0.22f * clamp(0.72f - J, -0.4f, 0.6f));
            visible_3 = mix(0.26f, 1f, mirror.horizon) * (1f - cover) * (1f - foam);
            skyFace = smoothstep(-0.16f, 0.27f, dot(swellNormal.xz, opening.xz));
            // At the tablet, suspended air in the exposed wave face returns pale
            // morning light. Before dawn the lee side receives very little fill.
            night = unnamed.uMythBank.x * unnamed.uMythBank.y;
            col = col * (1f - night * (0.67f - 0.21f * crestDepth - 0.1f * skyFace));
            col = col + unnamed.uAmbTop * (unnamed.uMythBank.x - night) * (0.1f + 0.29f * crestDepth) * (0.45f + 0.55f * skyFace);
            silver = aperture * visible_3 * F * (0.32f + 0.68f * ridges_1);
            col = col + radiance * (1.25f * silver * unnamed.uMythBank.x);
            foamCol = foamCol + radiance * (0.28f + 0.64f * crest_5) * (0.34f + 0.66f * ridges_1) * unnamed.uMythBank.x;
        }
    }
    col = col * (1f - min(0.3f, rainShadow) * (1f - foam));
    col = col + (unnamed.uFogCol * 0.64f + amb * 0.52f + sunlight * 0.18f + moonlight * 0.24f) * rainSheen * (1f - 0.72f * foam);
    if (algae > 0.001f) {
        fronds_1 = mix(vec3<f32>(0.03f, 0.073f, 0.018f), vec3<f32>(0.153f, 0.18f, 0.038f), vec3(blades));
        wet_3 = fronds_1 * downLight + refl * (0.09f + 0.29f * F);
        col = mix(col, wet_3, vec3(algae * 0.9f));
    }
    col = col + vec3<f32>(0.055f, 0.29f, 0.49f) * motes;
    // At night diffuse sky fill is nearly neutral. Keep the colour of local lights.
    let dusk = duskShare();
    foamCol = duskless(foamCol, dusk);
    foamCol = underCeiling(foamCol, combLight);
    foamCol = foamCol * (1f - .32f*dusk) + litFoam + beaconLight*.55f;
    let unfoamed = col;
    col = laced(unfoamed, body + sss, foamCol, foam, ft, dot(N, L));
    if (nearShare > 0f) {
        let face = normalize(N + vec3(-white.relief.x, 0f, -white.relief.y));
        let hollow = .42f + .58f*smoothstep(.1f, .85f, white.grain);
        var froth = brokenLight(face, hollow, white.shade, white.heap, crestLight, sunlight, moonlight)
            + lamp*(hollow*(.02f + .19f*white.shade*(.3f + .7f*hollow)*max(0f, dot(face, lv)))) + beaconLight*(.55f*hollow);
        // A thin film lets the water through it; thick froth does not.
        froth = mix(mix(froth, body + sss, .22f), froth, white.heap);
        col = mix(col, mix(unfoamed, froth * 0.94f, vec3(foam)), nearShare);
    }
    if (unnamed.uWhaleImpact.w > 0.001f) {
        d_16 = xz - unnamed.uWhaleImpact.xy;
        age_1 = unnamed.uWhaleImpact.z;
        radius_8 = 2.1f + 1.38f * age_1;
        if (dot(d_16, d_16) < ((radius_8 + 4f) * (radius_8 + 4f))) {
            grain = textureSample(uSeaFilm_image, uSeaFilm_sampler, (xz + N.xz * 0.75f) * 0.065f).y;
            gap = length(d_16) - radius_8 + (grain - 0.5f) * 2.2f;
            ring = exp(-gap * gap / (0.64f + 0.2f * age_1));
            foamCloud = exp(-dot(d_16, d_16) / (7f + 3.2f * age_1)) * (1f - smoothstep(0.2f, 4.7f, age_1));
            whaleShear = whaleShear + unnamed.uWhaleImpact.w * (0.76f * ring + 0.52f * foamCloud) * (0.12f + 0.88f
                * smoothstep(0.26f, 0.72f, grain));
        }
    }
    col = col + vec3<f32>(0.012f, 0.29f, 0.39f) * whaleShear;
    if richSea {
        if (unnamed.uBio > 0.001f) {
            vesselShear = max(wakeC * 0.73f, wakeFoam * 1.47f);
            breakers = max(freshBubbles * 0.85f, lip * 0.6f);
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
                threads_3 = smoothstep(0.31f, 0.76f, ft + 0.39f * (colony - 0.5f) + 0.21f * (film_3.w - 0.5f));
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
                filaments_2 = smoothstep(0.18f, 0.83f, film_3.z) * (0.42f + 0.58f * film_3.w);
                emission = agitation * threads_3 * (0.014f + 0.23f * filaments_2 + 3.9f * flecks_1);
                col = col + unnamed.uBioCol * mix(vec3<f32>(0.3f, 1f, 0.73f), vec3<f32>(0.15f, 0.72f, 1f), clamp(unnamed.uBio - 1f, 0f, 1f)) * emission * unnamed.uBio;
                let alight = max(0f, unnamed.uBio - 1f) * smoothstep(0.10f, 0.95f, max(breakers, max(shore, 0.7f * vesselShear)));
                col = col * (1f - 0.45f * alight) + vec3<f32>(0.004f, 0.082f, 0.165f) * (alight * (0.12f + 1.5f * ft * ft));
            }
        }
    }
    let uSwimmerAreaValue = (unnamed.uSwimmerArea.w > 0.001f);
    conditionInSwimmerRegion = uSwimmerAreaValue;
    if uSwimmerAreaValue {
        conditionInSwimmerRegion = (localSea.z > 0.001f);
    }
    if richSea {
        if conditionInSwimmerRegion {
            light_7 = localSea.z * unnamed.uSwimmerArea.w;
            // Look through the displaced skin into the top metre of water. The
            // bodies and their older shed trails respond to a slightly different depth.
            submergedNormal = normalize(mix(swellNormal, N, vec3(0.24f)));
            ray_9 = refract(-V, submergedNormal, 0.75f);
            uv_18 = (vWorld_1.xz - unnamed.uSwimmerArea.xy + ray_9.xz * 0.86f / vec2(max(0.34f, -ray_9.y))) * unnamed.uSwimmerArea.z
                + vec2(0.5f);
            edge_2 = max(abs(uv_18.x - 0.5f), abs(uv_18.y - 0.5f));
            if (edge_2 < 0.5f) {
                swim = textureSample(uSwimmerMap_image, uSwimmerMap_sampler, uv_18).xyz;
                swim.x = textureSample(uSwimmerMap_image, uSwimmerMap_sampler, uv_18 - ray_9.xz * 0.45f / vec2(max(0.34f, -ray_9.y))
                    * unnamed.uSwimmerArea.z).x;
                through_5 = (1f - 0.72f * F) * (1f - smoothstep(0.43f, 0.5f, edge_2)) * (1f - 0.83f * foam);
                scatter_7 = 0.62f + 0.38f * ft;
                lum = vec3<f32>(0.011f, 0.21f, 0.81f) * swim.x * scatter_7 + vec3<f32>(0.018f, 0.52f, 0.76f) * swim.y
                    + vec3<f32>(0.17f, 0.87f, 1.3f) * swim.z;
                col = col + lum * through_5 * light_7;
            }
            // The wake uses the displaced-water track and the breaking bow lip,
            // independently of where schools happen to be swimming.
            turn = max(0.68f * wakeC, 1.2f * wakeFoam);
            if (turn > 0.009f) {
                churnUV = (xz + warp * 0.43f + N.xz * 0.08f) * 0.25f - unnamed.uWindTravel * 0.015625f;
                torn = textureSampleLevel(uSeaFilm_image, uSeaFilm_sampler, churnUV, max(0f, log2(fp * 256f)));
                shreds = smoothstep(0.34f, 0.76f, ft + 0.26f * (torn.w - 0.5f));
                beads = smoothstep(0.44f, 0.89f, torn.z);
                col = col + (vec3<f32>(0.003f, 0.09f, 0.42f) + vec3<f32>(0.016f, 0.49f, 0.83f) * beads) * (light_7 * turn * shreds);
            }
        }
    }
    if (unnamed.uStrike.w > 0.001f) {
        lightningDeltaP = vWorld_1;
        let lightningDeltaSample = lightningDelta(lightningDeltaP);
        delta_4 = lightningDeltaSample;
        strike = delta_4 / vec3(max(length(delta_4), 1f));
        lit_8 = smoothstep(-0.2f, 0.63f, dot(swellNormal, strike));
        reflected = pow(max(dot(R_1, strike), 0f), 12f) * mirror.sky;
        exposed = lit_8 * (0.12f + 0.62f * crestDepth);
        kick = 0.025f + 0.21f * exposed + (0.09f + 0.34f * lit_8) * foam + 0.26f * reflected * F * (1f - cover);
        lightningIrradianceDelta = delta_4;
        let lightningIrradianceSample = lightningIrradiance(lightningIrradianceDelta);
        col = col + vec3<f32>(1.54f, 1.792f, 2.324f) * lightningIrradianceSample * kick;
    }
    if (edge.afloat > 0f) {
        var ray = reflect(-V, strandFace(edge, V));
        ray.y = abs(ray.y);
        let sunRay = refract(-L, vec3<f32>(0f, 1f, 0f), 0.75f);
        let net = netOnBed(vWorld_1.xz + (through_4 + sunRay.xz / vec2(min(-0.36f, sunRay.y))) * edge.water, edge.water, dpdx(vWorld_1.xz), dpdy(vWorld_1.xz), dist, fromDisc);
        // The boat's lantern, a lighthouse beam and lightning reach the sand as well.
        var glow = lamp * (0.05f + 0.5f * max(lv.y, 0f)) + beaconLight * 0.4f;
        if (unnamed.uStrike.w > 0.001f) {
            let bolt = lightningDelta(vWorld_1);
            glow += vec3<f32>(0.54f, 0.66f, 0.86f) * (2.5f * lightningIrradiance(bolt) * (0.2f + 0.68f * max(dot(edge.normal, normalize(bolt)), 0f)));
        }
        let strand = strandLight(edge, edge.tone, V, sunlight * net, moonlight, glow, skyRadianceAt(skyProbeUV(ray), 1.2f));
        col = mix(col, strand, vec3(edge.afloat));
    }
    let throughAir = airLeft(dist);
    let farAir = horizonAir(V);
    // Under a storm the sea goes dark and cold, and grey where the rain beats on it. Close by, the weather pass
    // already darkens the water and draws the rain in the air around the boat, so both come in from a few hundred
    // metres out. The air in front of a shaded stretch is a little darker too.
    let overStorm = stormShade(vWorld_1.xz - unnamed.uCamPos.xz + unnamed.uWeatherEye.xz)
        * vec2<f32>(smoothstep(250f, 900f, dist), smoothstep(400f, 2500f, dist));
    col = col * mix(vec3(1f), vec3<f32>(0.4f, 0.45f, 0.53f), overStorm.x);
    col = mix(col, farAir * vec3<f32>(0.5f, 0.53f, 0.56f), 0.6f * overStorm.y);
    col = mix(farAir * (1f - 0.25f * overStorm.x), col, throughAir);
    rainPath = 0f;
    offshoreViewD = -V;
    offshoreViewRange = dist;
    offshoreViewFairCover = 0f;
    offshoreViewCol = col;
    offshoreViewWater = rainPath;
    if richSea {
        offshoreView(offshoreViewD, offshoreViewRange, offshoreViewFairCover, (&offshoreViewCol), (&offshoreViewWater));
        col = offshoreViewCol;
        rainPath = offshoreViewWater;
    }
    let colValue = col;
    if (unnamed.uSeaImage > 0f) {
        localWriteDepthOrCoverage = -dist;
    } else {
        localWriteDepthOrCoverage = 1f;
    }
    return vec4<f32>(colValue, localWriteDepthOrCoverage);
}

@fragment
fn waterColor(input: OceanInput) -> @location(0) vec4<f32> {
    return shadeOceanSurface(input);
}

// The WebGL2 translation uses main alone. An 8-bit scene has no sea image and
// must reject the hull here; elsewhere the resolve rejects it.
@fragment
fn main(input: OceanInput, @builtin(position) leanPixel: vec4<f32>) -> @location(0) vec4<f32> {
    if richSea {
    } else {
        if leanDissolveCell(leanPixel.xy) >= unnamed.uLeanShare {
            discard;
        }
    }
    let color = shadeOceanSurface(input);
    if (unnamed.uSeaImage == 0f && color.a < 0f) {
        discard;
    }
    return color;
}

//!include hull-section.wgsl
//!include lean-dissolve.wgsl
//!include sea-light.wgsl
//!include strand-bed.wgsl
//!include strand.wgsl
