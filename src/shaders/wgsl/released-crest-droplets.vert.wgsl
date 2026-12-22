// Evaluate the source wave at the release instant and expand each released particle to a point quad.
// Hand-maintained WGSL. Preserve the ABI, numeric grouping, and device-portability patches.
struct Padded_vec2_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uShoreRays: array<vec4<f32>, 2>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uSetBound: f32,
    uPassageWater: vec3<f32>,
    uPassageHull: vec3<f32>,
    uPassageFront: array<vec4<f32>, 6>,
    uPassageAxis: array<Padded_vec2_f32, 6>,
    uStormSwell: array<vec4<f32>, 2>,
    uShoalA: array<vec4<f32>, 6>,
    uShoalB: array<vec4<f32>, 6>,
    uShoalC: array<vec4<f32>, 6>,
    uShoalTile: array<vec4<f32>, 2>,
    uShoalN: f32,
    uVP: mat4x4<f32>,
    uCrestSpeed: f32,
    uCrest: array<vec4<f32>, 12>,
    uMotion: array<vec4<f32>, 12>,
    uFocal: f32,
    uAspect: f32,
    uDropStride: f32,
    uWind: vec2<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) @interpolate(flat) spray: vec4<f32>,
    @location(2) @interpolate(flat) jet: vec4<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) pointUV: vec2<f32>,
}

@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(2)
var uShoreTravel_sampler: sampler;
@group(0) @binding(1)
var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(3)
var uShoalMap0_image: texture_2d<f32>;
@group(0) @binding(4)
var uShoalMap0_sampler: sampler;
@group(0) @binding(5)
var uShoalMap1_image: texture_2d<f32>;
@group(0) @binding(6)
var uShoalMap1_sampler: sampler;
var<private> crestInstance: i32;
var<private> meshVertex: i32;
var<private> vSpray: vec4<f32>;
var<private> vJet: vec4<f32>;
var<private> pointSize: f32;
var<private> clipVertex: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vPointCoord: vec2<f32>;

fn crestTaper(spanFraction: f32) -> f32 {
    return (smoothstep(0f, 0.13f, spanFraction) * smoothstep(0f, 0.13f, (1f - spanFraction)));
}

fn passageProfile(frontCoordinate: f32) -> vec2<f32> {
    let leeCoordinate = (frontCoordinate + 1.35f) * 0.64f;
    let lip = max(0f, (1f - (frontCoordinate * frontCoordinate)));
    let lee = max(0f, (1f - (leeCoordinate * leeCoordinate)));
    return vec2<f32>((((lip * lip) * lip) - (((0.59f * lee) * lee) * lee)), (6f * ((((0.3776f * leeCoordinate) * lee) * lee) - ((frontCoordinate * lip) * lip))));
}

fn stormSwell(sampleXZ: vec2<f32>, sampleAge: f32) -> vec4<f32> {
    var result = vec4<f32>(0f, 0f, 0f, 0f);
    for (var coastTrainIndex = 0i; coastTrainIndex < 2i; coastTrainIndex += 1i) {
        let train = unnamed.uStormSwell[coastTrainIndex];
        if (train[3u] <= 0f) {
            continue;
        }
        let wrappedTrainPhase = (((dot(sampleXZ, train.xy) + train[2u]) + (11.6f * sampleAge)) + 108f);
        let phase = (wrappedTrainPhase - (floor((wrappedTrainPhase / 216f)) * 216f)) - 108f;
        let trainCoordinate = phase / 14f;
        if ((trainCoordinate > 1f) || (trainCoordinate < -3f)) {
            continue;
        }
        let trainProfile = passageProfile(trainCoordinate);
        let profile = trainProfile * train[3u];
        result.x = (result.x + profile[0u]);
        let updatedTrainSlope = (result.yz + ((train.xy * profile[1u]) / vec2(14f)));
        result.y = updatedTrainSlope.x;
        result.z = updatedTrainSlope.y;
        result.w = max(result.w, (max(profile[0u], 0f) / 14f));
    }
    return result;
}

fn passageSwell(sampleXZ: vec2<f32>, wakeAge: f32) -> vec4<f32> {
    var adjustedPassage = stormSwell(sampleXZ, wakeAge);
    let passageDisabled = (unnamed.uPassageWater.z <= 0f);
    let passageInactive = passageDisabled || (any((abs((sampleXZ - unnamed.uPassageWater.xy)) > vec2<f32>(2100f, 2100f))));
    if passageInactive {
        return adjustedPassage;
    }
    let fromBody = sampleXZ - unnamed.uPassageWater.xy;
    let lateral = vec2<f32>(unnamed.uPassageHull.y, -(unnamed.uPassageHull.x));
    let run = 156f - dot(fromBody, unnamed.uPassageHull.xy);
    let across = dot(fromBody, lateral);
    let withinHullLength = ((run > -18f) && (run < 355f));
    let atHullWake = withinHullLength && (abs(across) < 245f);
    if atHullWake {
        let span = 65f + (run * (0.48f - (0.00033f * run)));
        let width = 15f + (0.042f * run);
        let wakeCoordinate = (abs(across) - span) / width;
        let rise = clamp(((run + 18f) / 70f), 0f, 1f);
        let tail = clamp(((run - 152f) / 203f), 0f, 1f);
        let lead = (rise * rise) * (3f - (2f * rise));
        let follow = 1f - ((tail * tail) * (3f - (2f * tail)));
        let amplitude = (unnamed.uPassageHull.z * lead) * follow;
        let hullProfile = passageProfile(wakeCoordinate);
        let slope = (amplitude * hullProfile[1u]) / width;
        let edgeSlope = (0.48f - (0.00066f * run)) + (0.042f * wakeCoordinate);
        let along = unnamed.uPassageHull.z * (((((6f * rise) * (1f - rise)) * follow) / 70f) - ((((lead * 6f) * tail) * (1f - tail)) / 203f));
        adjustedPassage[0u] = (adjustedPassage[0u] + (amplitude * hullProfile[0u]));
        let updatedHullSlope = (adjustedPassage.yz + (((lateral * sign(across)) * slope) + (unnamed.uPassageHull.xy * ((slope * edgeSlope) - (hullProfile[0u] * along)))));
        adjustedPassage[1u] = updatedHullSlope.x;
        adjustedPassage[2u] = updatedHullSlope.y;
        adjustedPassage[3u] = max(adjustedPassage[3u], ((amplitude * max(hullProfile[0u], 0f)) / width));
    }
    for (var frontIndex = 0i; frontIndex < 6i; frontIndex += 1i) {
        let front = unnamed.uPassageFront[frontIndex];
        let fromFront = sampleXZ - front.xy;
        let radius = front[2u] - (17.5f * wakeAge);
        let ringWidth = 24f + (0.014f * radius);
        let dist = sqrt((dot(fromFront, fromFront) + 16f));
        let frontCoordinate = (dist - radius) / ringWidth;
        if (((radius <= 0f) || (frontCoordinate > 1f)) || (frontCoordinate < -3f)) {
            continue;
        }
        let radialProfile = passageProfile(frontCoordinate);
        let radial = fromFront / vec2(dist);
        let axis = unnamed.uPassageAxis[frontIndex].value.xy;
        let facing = dot(radial, axis);
        let spread = 0.5f + (0.5f * facing);
        let ringAmplitude = front[3u] * (0.2f + ((0.8f * spread) * spread));
        let ringSlope = (ringAmplitude * radialProfile[1u]) / ringWidth;
        adjustedPassage[0u] = (adjustedPassage[0u] + (ringAmplitude * radialProfile[0u]));
        let updatedFrontSlope = (adjustedPassage.yz + ((radial * ringSlope) + (((axis - (radial * facing)) * (((front[3u] * radialProfile[0u]) * 0.8f) * spread)) / vec2(dist))));
        adjustedPassage[1u] = updatedFrontSlope.x;
        adjustedPassage[2u] = updatedFrontSlope.y;
        adjustedPassage[3u] = max(adjustedPassage[3u], ((ringAmplitude * max(radialProfile[0u], 0f)) / ringWidth));
    }
    return adjustedPassage;
}

fn boundSet(sc: vec2<f32>) -> f32 {
    return (unnamed.uSetBound * ((0.82f * ((sc.x * sc.x) - (sc.y * sc.y))) - ((1.36f * sc.x) * sc.y)));
}

fn waveProfile(waveSin: f32, c: f32, shape: f32) -> vec2<f32> {
    return vec2<f32>((waveSin + (shape * ((0.82f * ((waveSin * waveSin) - (c * c))) - ((1.36f * waveSin) * c)))), (c + (shape * (((3.28f * waveSin) * c) - (1.36f * ((c * c) - (waveSin * waveSin)))))));
}

fn inWindSet(spectralIndex: i32) -> bool {
    return ((spectralIndex >= 3i) && (spectralIndex < 12i));
}

// Read the shore-travel atlas in material coordinates so the spray agrees with the coast wave.
fn shoreSwellControl(material: vec2<f32>, axis: vec2<f32>, waveAmplitude: f32) -> vec2<f32> {
    for (var layer = 0i; layer < 2i; layer += 1i) {
        let region = unnamed.uShoreRays[layer];
        let chartPosition = (material - region.xy) * region[2u];
        let missingShoreLayer = (region[3u] == 0f);
        let outsideShoreGrid = missingShoreLayer || (any((abs(chartPosition) > vec2<f32>(0.67f, 0.67f))));
        if outsideShoreGrid {
            continue;
        }
        let uv = vec2<f32>(dot(chartPosition, axis), dot(chartPosition, vec2<f32>(axis.y, -(axis.x)))) + vec2(0.5f);
        let edge = 0.5f - max(abs((uv.x - 0.5f)), abs((uv.y - 0.5f)));
        if (edge <= 0.035f) {
            continue;
        }
        let shoreUV = uv;
        let atlasAddress = vec3<f32>(shoreUV.x, shoreUV.y, f32(layer));
        let shoreTexel = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(atlasAddress.x, atlasAddress.y), i32(atlasAddress.z), 0f);
        let field = shoreTexel.xyz;
        let weight = region[3u] * smoothstep(0.035f, 0.19f, edge);
        return (vec2<f32>(field[0u], (min(field[1u], (field[2u] / max(0.00001f, waveAmplitude))) - 1f)) * weight);
    }
    return vec2<f32>(0f, 0f);
}

fn shoreSwell(sampleXZ: vec2<f32>, shoreAge: f32, lod: f32, harmonic: f32) -> vec3<f32> {
    let w = unnamed.uW[0i];
    let longSwellParams = unnamed.uW2_[0i];
    let field_1 = shoreSwellControl(sampleXZ, w.xy, w[3u]);
    if all((field_1 == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let phase_1 = ((w[2u] * dot(w.xy, sampleXZ)) + longSwellParams[2u]) + (sqrt((9.81f * w[2u])) * shoreAge);
    let moved = phase_1 + field_1[0u];
    let shape_1 = longSwellParams[1u] * harmonic;
    let displacedProfile = waveProfile((sin(moved)), (cos(moved)), shape_1);
    let openWaterProfile = waveProfile((sin(phase_1)), (cos(phase_1)), shape_1);
    let correction = ((1f + field_1[1u]) * displacedProfile.x) - openWaterProfile.x;
    let shelfOffset = field_1;
    return vec3<f32>(shelfOffset.x, shelfOffset.y, ((w[3u] * lod) * correction));
}

// Follow the crest backwards to the release instant so drops do not drift with the viewer.
//!include shoaling.wgsl

fn breakerRoot(releaseXZ: vec2<f32>, sampleAge: f32, spacing: f32) -> vec3<f32> {
    var wavePosition = vec3<f32>(releaseXZ.x, 0f, releaseXZ.y);
    let swellLength = unnamed.uW2_[0i][3u];
    let shoreCorrection = shoreSwell(releaseXZ, sampleAge, (smoothstep((2.5f * spacing), (5f * spacing), swellLength)), (smoothstep((5f * spacing), (10f * spacing), swellLength)));
    wavePosition.y = (wavePosition.y + shoreCorrection.z);
    var packet = vec2<f32>(0f, 0f);
    for (var bandIndex = 0i; bandIndex < 17i; bandIndex += 1i) {
        let spectralBand = unnamed.uW[bandIndex];
        let bandParams = unnamed.uW2_[bandIndex];
        let isSurgeBand = (bandIndex == 16i);
        let missingSurgeBand = isSurgeBand && (spectralBand[3u] == 0f);
        if missingSurgeBand {
            break;
        }
        if (bandParams[3u] <= (2.5f * spacing)) {
            continue;
        }
        let bandPhase = ((spectralBand[2u] * dot(spectralBand.xy, releaseXZ)) + bandParams[2u]) + (sqrt((9.81f * spectralBand[2u])) * sampleAge);
        let bandSin = sin(bandPhase);
        let waveCos = cos(bandPhase);
        let bandAmplitude = spectralBand[3u] * smoothstep((2.5f * spacing), (5f * spacing), bandParams[3u]);
        let harmonicLOD = smoothstep((5f * spacing), (10f * spacing), bandParams[3u]);
        let windSetMember = inWindSet(bandIndex);
        if windSetMember {
            packet = (packet + (vec2<f32>(bandSin, waveCos) * (bandAmplitude * harmonicLOD)));
        }
        let shiftedPositionXZ = (wavePosition.xz + (spectralBand.xy * ((bandParams[0u] * bandAmplitude) * waveCos)));
        wavePosition.x = shiftedPositionXZ.x;
        wavePosition.z = shiftedPositionXZ.y;
        let bandShape = waveProfile(bandSin, waveCos, (bandParams[1u] * harmonicLOD));
        wavePosition.y = (wavePosition.y + (bandAmplitude * bandShape.x));
    }
    let boundHeight = boundSet(packet);
    let passageContribution = passageSwell(wavePosition.xz, sampleAge);
    wavePosition.y = (wavePosition.y + (boundHeight + passageContribution.x));
    let keep = shoalKeep(wavePosition.y, coastDepth(releaseXZ));
    return mix(vec3<f32>(releaseXZ.x, 0f, releaseXZ.y), wavePosition, keep);
}

fn crestSection(crest: vec4<f32>, motion: vec4<f32>, sectionPosition: f32) -> vec2<f32> {
    let direction = motion.xy;
    let tangent = vec2<f32>(direction[1u], -(direction[0u]));
    let meander = (0.58f * sin((6.2831855f * (sectionPosition + motion.w)))) * sin((3.1415927f * sectionPosition));
    return ((crest.xy + (tangent * (((2f * sectionPosition) - 1f) * crest.z))) + (direction * meander));
}

fn crestPeelTime(peelPosition: f32, seed: f32) -> f32 {
    let peel = mix(peelPosition, (1f - peelPosition), step(0.69f, seed));
    return ((0.2f + (0.89f * peel)) + (0.11f * sin(((12f * peelPosition) + (seed * 6.2832f)))));
}

fn dropletRandom(seedValue: f32) -> f32 {
    return fract((sin(((seedValue * 22.489f) + 3.87f)) * 17943.217f));
}

fn launchCrestParticle() {
    var diameterForKind: f32;
    let crestData = unnamed.uCrest[crestInstance];
    let motionData = unnamed.uMotion[crestInstance];
    let slotNumber = f32((meshVertex / 6i)) * unnamed.uDropStride;
    let family = floor((slotNumber / 4f));
    let seed_1 = ((motionData[3u] * 227f) + (family * 4.92f)) + (slotNumber * 0.193f);
    let sizeNoise = dropletRandom(seed_1);
    let q_2 = dropletRandom((seed_1 + 14.2f));
    let spanFraction = clamp((((family + 0.35f) + (0.32f * sizeNoise)) / 8f), 0.01f, 0.99f);
    let peelTime = crestPeelTime(spanFraction, motionData[3u]);
    let flightTime = (crestData[3u] - peelTime) - (0.48f + (0.17f * q_2));
    vSpray = vec4<f32>(0f, 0f, 0f, 0f);
    vJet = vec4<f32>(0f, 0f, 0f, 0f);
    pointSize = 1f;
    let outsideLifetime = ((flightTime < 0f) || (flightTime > 1.14f));
    let particleExpired = outsideLifetime || (motionData[2u] < 0.02f);
    if particleExpired {
        clipVertex.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let axis_3 = motionData.xy;
    let tangent_1 = vec2<f32>(axis_3[1u], -(axis_3[0u]));
    let currentWaveSection = crestSection(crestData, motionData, spanFraction);
    let release = currentWaveSection - (axis_3 * (unnamed.uCrestSpeed * flightTime));
    let source = breakerRoot(release, flightTime, 1f);
    let spanTaper = crestTaper(spanFraction);
    let lift = (motionData[2u] * smoothstep(0.17f, 1.29f, source[1u])) * spanTaper;
    let fade = smoothstep(0f, 0.11f, flightTime) * (1f - smoothstep(0.66f, 1.14f, flightTime));
    var opacity = (lift * fade) * (0.18f + (0.41f * sizeNoise));
    if (opacity < 0.008f) {
        clipVertex.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let dropSlot = slotNumber;
    let drop = (dropSlot - (floor((dropSlot / 4f)) * 4f)) < 3f;
    let velocity = (axis_3 * (1.9f + (2.9f * sizeNoise))) + ((tangent_1 * (q_2 - 0.5f)) * 2.2f);
    let drag = select(0.27f, 0.11f, drop);
    let pull = flightTime - ((1f - exp((-(flightTime) * 3f))) / 3f);
    let travelled = (velocity * flightTime) + ((unnamed.uWind * drag) * pull);
    let particleXZ = (source.xz + ((axis_3 * 0.93f) * lift)) + travelled;
    let up = 0.8f + (1.35f * sizeNoise);
    let gravity = select(3.2f, 8.5f, drop);
    let y = ((source[1u] + (0.74f * lift)) + (up * flightTime)) - (((0.5f * gravity) * flightTime) * flightTime);
    clipVertex.gl_Position = (unnamed.uVP * vec4<f32>(particleXZ[0u], y, particleXZ[1u], 1f));
    if drop {
        diameterForKind = (0.026f + (0.057f * q_2));
    } else {
        diameterForKind = ((0.27f + (0.62f * flightTime)) * (0.7f + (0.5f * sizeNoise)));
    }
    let diameter = diameterForKind;
    let pixel = (unnamed.uFocal * diameter) / max(0.2f, clipVertex.gl_Position.w);
    pointSize = clamp(pixel, select(2f, 1.2f, drop), select(40f, 10f, drop));
    opacity = (opacity * smoothstep(3f, 12f, clipVertex.gl_Position.w));
    if drop {
        opacity = (opacity * min(1f, ((pixel * pixel) / 1.44f)));
    }
    let flow = velocity + ((unnamed.uWind * drag) * (1f - exp((-(flightTime) * 3f))));
    let dir = unnamed.uVP * vec4<f32>(flow[0u], (up - (gravity * flightTime)), flow[1u], 0f);
    let projected = (dir.xy - ((clipVertex.gl_Position.xy * dir[3u]) / vec2(max(0.2f, clipVertex.gl_Position.w)))) * vec2<f32>(unnamed.uAspect, 1f);
    let jetDirection = normalize((projected + vec2<f32>(0.0001f, 0.0001f)));
    vJet = vec4<f32>(jetDirection.x, jetDirection.y, (sizeNoise * 31f), q_2);
    vSpray = vec4<f32>(opacity, flightTime, q_2, select(0f, 1f, drop));
    return;
}

// Expand each GL point into two triangles. Preserve the original slot, cap, and UV orientation.
fn expandCrestParticle() {
    var quadCorner: i32;
    launchCrestParticle();
    let vertexNumber = meshVertex;
    var corner = vertexNumber - (i32(floor((f32(vertexNumber) / f32(6i)))) * 6i);
    if (corner < 3i) {
        quadCorner = corner;
    } else {
        quadCorner = (6i - corner);
    }
    corner = quadCorner;
    let offset = (vec2<f32>(f32((corner & 1i)), f32((corner >> bitcast<u32>(1i)))) * 2f) - vec2(1f);
    let expandedClipXY = (clipVertex.gl_Position.xy + (((offset * clamp(pointSize, 1f, 511f)) * unnamed.uPointPixel) * clipVertex.gl_Position.w));
    clipVertex.gl_Position.x = expandedClipXY.x;
    clipVertex.gl_Position.y = expandedClipXY.y;
    vPointCoord = ((vec2<f32>(offset[0u], -(offset[1u])) * 0.5f) + vec2(0.5f));
    return;
}

@vertex
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    crestInstance = i32(gl_InstanceIndex);
    meshVertex = i32(gl_VertexIndex);
    expandCrestParticle();
    clipVertex.gl_Position.y = -(clipVertex.gl_Position.y);
    clipVertex.gl_Position.z = (clipVertex.gl_Position.z + clipVertex.gl_Position.w) * 0.5;
    return VertexOutput(vSpray, vJet, clipVertex.gl_Position, vPointCoord);
}
