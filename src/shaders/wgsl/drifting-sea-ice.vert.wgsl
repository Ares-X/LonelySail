// Hand-maintained drifting-sea-ice.vert (frozen WebGL2 source 5d56a38).
// The floe banks as a rigid slab around three sea contacts, instead of draping over each crest.
struct Padded_vec2_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uShoreRays: array<vec4<f32>, 2>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uSetBound: f32,
    uPassageWater: vec3<f32>,
    uPassageHull: vec3<f32>,
    uPassageFront: array<vec4<f32>, 6>,
    uPassageAxis: array<Padded_vec2_f32, 6>,
    uTide: f32,
    uStormSwell: array<vec4<f32>, 2>,
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uPack: vec4<f32>,
    uPass: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(2) member: f32,
    @location(0) member_1: vec3<f32>,
    @location(1) member_2: vec3<f32>,
    @location(3) @interpolate(flat) member_3: f32,
}

@group(0) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1)
var uShoreTravel_sampler: sampler;
@group(0) @binding(0)
var uShoreTravel_image: texture_2d_array<f32>;
var<private> aSlab_1: vec4<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> aBreak_1: vec4<f32>;
var<private> aRim_1: vec3<f32>;
var<private> vLevel: f32;
var<private> vWorld: vec3<f32>;
var<private> vIce: vec3<f32>;
var<private> vSeed: f32;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

// Include the recovery trough behind the passing pressure crest, and return the phase slope with elevation.
fn passageProfile(a: ptr<function, f32>) -> vec2<f32> {
    var b: f32;
    var lip: f32;
    var lee: f32;

    b = (*a + 1.35f) * 0.64f;
    lip = max(0f, 1f - *a * *a);
    lee = max(0f, 1f - b * b);
    return vec2<f32>(lip * lip * lip - 0.59f * lee * lee * lee, 6f * (0.3776f * b * lee * lee - *a * lip * lip));
}

// Both storm trains use the contact time; the age offset lets a wave travel before it reaches the sample.
fn stormSwell(p: ptr<function, vec2<f32>>, age: ptr<function, f32>) -> vec4<f32> {
    var result: vec4<f32>;
    var i: i32;
    var train: vec4<f32>;
    var phase: f32;
    var trainPhase: f32;
    var profile: vec2<f32>;
    var passageProfileA: f32;

    result = vec4<f32>(0f, 0f, 0f, 0f);
    i = 0i;
    loop {
        if i < 2i {
            train = unnamed.uStormSwell[i];
            if train.w <= 0f {
                continue;
            }
            let sharedValue = dot(*p, train.xy) + train.z + 11.6f * *age + 108f;
            phase = sharedValue - floor(sharedValue / 216f) * 216f - 108f;
            trainPhase = phase / 14f;
            let trainPhaseInput = trainPhase;
            let trainPhaseInput2 = trainPhase;
            if trainPhaseInput > 1f || trainPhaseInput2 < -3f {
                continue;
            }
            passageProfileA = trainPhase;
            let passageProfileValue = passageProfile(&passageProfileA);
            profile = passageProfileValue * train.w;
            result.x = result.x + profile.x;
            let sharedValue2 = result.yz + train.xy * profile.y / vec2(14f);
            result.y = sharedValue2.x;
            result.z = sharedValue2.y;
            result.w = max(result.w, max(profile.x, 0f) / 14f);
            continue;
        } else {
            break;
        }
        continuing {
            i = i + 1i;
        }
    }
    return result;
}

// Add the pressure shoulder and its detached rings to the same sea height and gradient.
fn passageSwell(p: ptr<function, vec2<f32>>, age: ptr<function, f32>) -> vec4<f32> {
    var result: vec4<f32>;
    var stormSwellP: vec2<f32>;
    var param_2: f32;
    var fromBody: vec2<f32>;
    var lateral: vec2<f32>;
    var run: f32;
    var across: f32;
    var span: f32;
    var width: f32;
    var shoulderPhase: f32;
    var rise: f32;
    var tail: f32;
    var lead: f32;
    var follow: f32;
    var amplitude: f32;
    var shoulderProfile: vec2<f32>;
    var passageProfileA: f32;
    var slope: f32;
    var edgeSlope: f32;
    var along: f32;
    var i: i32;
    var front: vec4<f32>;
    var d: vec2<f32>;
    var radius: f32;
    var frontWidth: f32;
    var dist: f32;
    var frontPhase: f32;
    var frontProfile: vec2<f32>;
    var passageProfileA2: f32;
    var radial: vec2<f32>;
    var axis: vec2<f32>;
    var facing: f32;
    var spread: f32;
    var frontHeight: f32;
    var frontSlope: f32;
    var outsidePassage: bool;
    var insideShoulder: bool;

    stormSwellP = *p;
    param_2 = *age;
    let stormSwellValue = stormSwell(&stormSwellP, &param_2);
    result = stormSwellValue;
    let passageInactive = unnamed.uPassageWater.z <= 0f;
    outsidePassage = passageInactive;
    if !passageInactive {
        outsidePassage = any(abs(*p - unnamed.uPassageWater.xy) > vec2<f32>(2100f, 2100f));
    }
    if outsidePassage {
        return result;
    }
    fromBody = *p - unnamed.uPassageWater.xy;
    lateral = vec2<f32>(unnamed.uPassageHull.y, -unnamed.uPassageHull.x);
    run = 156f - dot(fromBody, unnamed.uPassageHull.xy);
    across = dot(fromBody, lateral);
    let runInput = run;
    let runInput2 = run;
    let insideShoulderLength = runInput > -18f && runInput2 < 355f;
    insideShoulder = insideShoulderLength;
    if insideShoulderLength {
        insideShoulder = abs(across) < 245f;
    }
    if insideShoulder {
        span = 65f + run * (0.48f - 0.00033f * run);
        width = 15f + 0.042f * run;
        shoulderPhase = (abs(across) - span) / width;
        rise = clamp((run + 18f) / 70f, 0f, 1f);
        tail = clamp((run - 152f) / 203f, 0f, 1f);
        lead = rise * rise * (3f - 2f * rise);
        follow = 1f - tail * tail * (3f - 2f * tail);
        amplitude = unnamed.uPassageHull.z * lead * follow;
        passageProfileA = shoulderPhase;
        let passageProfileValue = passageProfile(&passageProfileA);
        shoulderProfile = passageProfileValue;
        slope = amplitude * shoulderProfile.y / width;
        edgeSlope = 0.48f - 0.00066f * run + 0.042f * shoulderPhase;
        along = unnamed.uPassageHull.z * (6f * rise * (1f - rise) * follow / 70f - lead * 6f * tail * (1f - tail) / 203f);
        result.x = result.x + amplitude * shoulderProfile.x;
        let passageHullSample = result.yz + (lateral * sign(across) * slope + unnamed.uPassageHull.xy * (slope * edgeSlope - shoulderProfile.x * along));
        result.y = passageHullSample.x;
        result.z = passageHullSample.y;
        result.w = max(result.w, amplitude * max(shoulderProfile.x, 0f) / width);
    }
    i = 0i;
    loop {
        if i < 6i {
            front = unnamed.uPassageFront[i];
            d = *p - front.xy;
            radius = front.z - 17.5f * *age;
            frontWidth = 24f + 0.014f * radius;
            dist = sqrt(dot(d, d) + 16f);
            frontPhase = (dist - radius) / frontWidth;
            let radiusInput = radius;
            let frontPhaseInput = frontPhase;
            let frontPhaseInput2 = frontPhase;
            if radiusInput <= 0f || frontPhaseInput > 1f || frontPhaseInput2 < -3f {
                continue;
            }
            passageProfileA2 = frontPhase;
            let passageProfileValue2 = passageProfile(&passageProfileA2);
            frontProfile = passageProfileValue2;
            radial = d / vec2(dist);
            axis = unnamed.uPassageAxis[i].value.xy;
            facing = dot(radial, axis);
            spread = 0.5f + 0.5f * facing;
            frontHeight = front.w * (0.2f + 0.8f * spread * spread);
            frontSlope = frontHeight * frontProfile.y / frontWidth;
            result.x = result.x + frontHeight * frontProfile.x;
            let sharedValue = result.yz + (radial * frontSlope + (axis - radial * facing) * (front.w * frontProfile.x * 0.8f * spread) / vec2(dist));
            result.y = sharedValue.x;
            result.z = sharedValue.y;
            result.w = max(result.w, frontHeight * max(frontProfile.x, 0f) / frontWidth);
            continue;
        } else {
            break;
        }
        continuing {
            i = i + 1i;
        }
    }
    return result;
}

// The grouped harmonics stay in phase only while wind crests overlap.
fn boundSet(sc: ptr<function, vec2<f32>>) -> f32 {
    return unnamed.uSetBound * (0.82f * ((*sc).x * (*sc).x - (*sc).y * (*sc).y) - 1.36f * (*sc).x * (*sc).y);
}

// Evaluate the crest with the bound harmonic instead of changing its phase.
fn waveProfile(s: ptr<function, f32>, c: ptr<function, f32>, shape: ptr<function, f32>) -> vec2<f32> {
    return vec2<f32>(*s + *shape * (0.82f * (*s * *s - *c * *c) - 1.36f * *s * *c), *c + *shape * (3.28f * *s * *c - 1.36f * (*c * *c - *s * *s)));
}

// Only the ordinary wind bands contribute to the grouped crest.
fn inWindSet(i: ptr<function, i32>) -> bool {
    let sampleValue = *i;
    let sampleValue2 = *i;
    return sampleValue >= 3i && sampleValue2 < 12i;
}

// Select the first loaded shore patch; fade at its edge before sampling the travelling shoal.
fn shoreSwellControl(material: ptr<function, vec2<f32>>, axis: ptr<function, vec2<f32>>, amplitude: ptr<function, f32>) -> vec2<f32> {
    var layer: i32;
    var region: vec4<f32>;
    var offsetFromPatch: vec2<f32>;
    var uv: vec2<f32>;
    var edge: f32;
    var field: vec3<f32>;
    var weight: f32;
    var outsideShorePatch: bool;

    layer = 0i;
    loop {
        if layer < 2i {
            region = unnamed.uShoreRays[layer];
            offsetFromPatch = (*material - region.xy) * region.z;
            let rayNotReady = region.w == 0f;
            outsideShorePatch = rayNotReady;
            if !rayNotReady {
                outsideShorePatch = any(abs(offsetFromPatch) > vec2<f32>(0.67f, 0.67f));
            }
            if outsideShorePatch {
                continue;
            }
            uv = vec2<f32>(dot(offsetFromPatch, *axis), dot(offsetFromPatch, vec2<f32>((*axis).y, -(*axis).x))) + vec2(0.5f);
            edge = 0.5f - max(abs(uv.x - 0.5f), abs(uv.y - 0.5f));
            if edge <= 0.035f {
                continue;
            }
            let uvInput = uv;
            let condition = vec3<f32>(uvInput.x, uvInput.y, f32(layer));
            field = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(condition.x, condition.y), i32(condition.z), 0f).xyz;
            weight = region.w * smoothstep(0.035f, 0.19f, edge);
            return vec2<f32>(field.x, min(field.y, field.z / max(0.00001f, *amplitude)) - 1f) * weight;
        } else {
            break;
        }
        continuing {
            layer = layer + 1i;
        }
    }
    return vec2<f32>(0f, 0f);
}

// The shoaling correction changes the height of the leading band without moving the parcel laterally.
fn shoreSwell(q: ptr<function, vec2<f32>>, age: ptr<function, f32>, lod: ptr<function, f32>, harmonic: ptr<function, f32>) -> vec3<f32> {
    var w: vec4<f32>;
    var b: vec4<f32>;
    var field: vec2<f32>;
    var shoreSwellControlMaterial: vec2<f32>;
    var param_6: vec2<f32>;
    var param_7: f32;
    var phase: f32;
    var moved: f32;
    var shape: f32;
    var correction: f32;
    var waveProfileS: f32;
    var param_9: f32;
    var param_10: f32;
    var waveProfileS2: f32;
    var param_12: f32;
    var param_13: f32;

    w = unnamed.uW[0i];
    b = unnamed.uW2_[0i];
    shoreSwellControlMaterial = *q;
    param_6 = w.xy;
    param_7 = w.w;
    let shoreSwellControlValue = shoreSwellControl(&shoreSwellControlMaterial, &param_6, &param_7);
    field = shoreSwellControlValue;
    if all(field == vec2<f32>(0f, 0f)) {
        return vec3<f32>(0f, 0f, 0f);
    }
    phase = w.z * dot(w.xy, *q) + b.z + sqrt(9.81f * w.z) * *age;
    moved = phase + field.x;
    shape = b.y * *harmonic;
    let sampleValue = field.y;
    let movedInput = moved;
    let movedInput2 = moved;
    waveProfileS = sin(movedInput);
    param_9 = cos(movedInput2);
    param_10 = shape;
    let waveProfileValue = waveProfile(&waveProfileS, &param_9, &param_10);
    let phaseInput = phase;
    let phaseInput2 = phase;
    waveProfileS2 = sin(phaseInput);
    param_12 = cos(phaseInput2);
    param_13 = shape;
    let waveProfileValue2 = waveProfile(&waveProfileS2, &param_12, &param_13);
    correction = (1f + sampleValue) * waveProfileValue.x - waveProfileValue2.x;
    let fieldInput = field;
    return vec3<f32>(fieldInput.x, fieldInput.y, w.w * *lod * correction);
}

// Return the water parcel with the existing lateral displacement and near-contact height.
fn nearWavePoint(q: ptr<function, vec2<f32>>, age: ptr<function, f32>) -> vec3<f32> {
    var xz: vec2<f32>;
    var packet: vec2<f32>;
    var y: f32;
    var shoreSwellQ: vec2<f32>;
    var param_15: f32;
    var param_16: f32;
    var param_17: f32;
    var i: i32;
    var wave: vec4<f32>;
    var shapeParams: vec4<f32>;
    var th: f32;
    var phaseSin: f32;
    var phaseCos: f32;
    var waveAmplitude: f32;
    var inWindSetI: i32;
    var waveShape: f32;
    var waveProfileS: f32;
    var param_20: f32;
    var param_21: f32;
    var boundSetSc: vec2<f32>;
    var passageSwellP: vec2<f32>;
    var param_24: f32;
    var lastBandEmpty: bool;

    xz = *q;
    packet = vec2<f32>(0f, 0f);
    y = unnamed.uTide;
    let w2_Sample = unnamed.uW2_[0i][3u];
    let w2_Sample2 = unnamed.uW2_[0i][3u];
    shoreSwellQ = *q;
    param_15 = *age;
    param_16 = smoothstep(1f, 2f, w2_Sample);
    param_17 = smoothstep(2f, 4f, w2_Sample2);
    let shoreSwellValue = shoreSwell(&shoreSwellQ, &param_15, &param_16, &param_17);
    y = y + shoreSwellValue.z;
    i = 0i;
    loop {
        if i < 17i {
            wave = unnamed.uW[i];
            shapeParams = unnamed.uW2_[i];
            let lastBand = i == 16i;
            lastBandEmpty = lastBand;
            if lastBand {
                lastBandEmpty = wave.w == 0f;
            }
            if lastBandEmpty {
                break;
            }
            th = wave.z * dot(wave.xy, *q) + shapeParams.z + sqrt(9.81f * wave.z) * *age;
            phaseSin = sin(th);
            phaseCos = cos(th);
            waveAmplitude = wave.w * smoothstep(1f, 2f, shapeParams.w);
            inWindSetI = i;
            let inWindSetValue = inWindSet(&inWindSetI);
            if inWindSetValue {
                packet = packet + vec2<f32>(phaseSin, phaseCos) * waveAmplitude;
            }
            xz = xz + wave.xy * (shapeParams.x * waveAmplitude * phaseCos);
            waveShape = shapeParams.y * smoothstep(2f, 4f, shapeParams.w);
            let waveAmplitudeInput = waveAmplitude;
            waveProfileS = phaseSin;
            param_20 = phaseCos;
            param_21 = waveShape;
            let waveProfileValue = waveProfile(&waveProfileS, &param_20, &param_21);
            y = y + waveAmplitudeInput * waveProfileValue.x;
            continue;
        } else {
            break;
        }
        continuing {
            i = i + 1i;
        }
    }
    let sampleValue = xz.x;
    let yInput = y;
    boundSetSc = packet;
    let boundSetValue = boundSet(&boundSetSc);
    passageSwellP = xz;
    param_24 = *age;
    let passageSwellValue = passageSwell(&passageSwellP, &param_24);
    return vec3<f32>(sampleValue, yInput + boundSetValue + passageSwellValue.x, xz.y);
}

fn placeIceSlab() {
    var anchor: vec2<f32>;
    var range: f32;
    var distanceToEye: f32;
    var fade: f32;
    var r: f32;
    var seed: f32;
    var ring: f32;
    var rimDirection: vec2<f32>;
    var cut: f32;
    var ringRadius: f32;
    var ringRadiusFactor: f32;
    var outerRingRadiusFactor: f32;
    var rimRadiusFactor: f32;
    var thickness: f32;
    var height: f32;
    var ringHeightFactor: f32;
    var outerRingHeightFactor: f32;
    var rimHeightFactor: f32;
    var ridge: f32;
    var fractureLift: f32;
    var slabOffset: vec2<f32>;
    var yaw: f32;
    var cosYaw: f32;
    var sinYaw: f32;
    var offset: vec2<f32>;
    var reach: f32;
    var water: vec3<f32>;
    var nearWavePointQ: vec2<f32>;
    var param_26: f32;
    var tilt: f32;
    var n: vec3<f32>;
    var acrossSupport: vec3<f32>;
    var nearWavePointQ2: vec2<f32>;
    var param_28: f32;
    var foreSupport: vec3<f32>;
    var nearWavePointQ3: vec2<f32>;
    var param_30: f32;
    // Apply distance fading to the slab dimensions, not the wave supporting it.
    anchor = unnamed.uPack.xy + aSlab_1.xy;
    range = 65f + 165f * smoothstep(0.18f, 1.7f, aSlab_1.z);
    distanceToEye = distance(anchor, unnamed.uEye.xz);
    fade = (1f - smoothstep(0.68f * range, range, distanceToEye)) * unnamed.uPack.z;
    if fade < 0.004f {
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    r = aSlab_1.z * fade;
    seed = aBreak_1.z;
    ring = aRim_1.y;
    rimDirection = aRim_1.xz;
    cut = 0.83f + 0.13f * sin(dot(rimDirection, vec2<f32>(3.1f, 4.7f)) + seed * 51f) + 0.13f * sin(dot(rimDirection, vec2<f32>(5.2f, -2.4f)) + seed * 19f);
    if ring < 0.5f {
        ringRadiusFactor = 0f;
    } else {
        if ring < 1.5f {
            outerRingRadiusFactor = 0.66f;
        } else {
            if ring < 2.5f {
                rimRadiusFactor = 0.91f;
            } else {
                rimRadiusFactor = select(0.86f, 1f, ring < 3.5f);
            }
            outerRingRadiusFactor = rimRadiusFactor;
        }
        ringRadiusFactor = outerRingRadiusFactor;
    }
    ringRadius = ringRadiusFactor;
    thickness = aBreak_1.y * fade;
    if ring < 0.5f {
        ringHeightFactor = 0.72f;
    } else {
        if ring < 1.5f {
            outerRingHeightFactor = 0.46f;
        } else {
            if ring < 2.5f {
                rimHeightFactor = 0.21f;
            } else {
                rimHeightFactor = select(-1.3f, -0.11f, ring < 3.5f);
            }
            outerRingHeightFactor = rimHeightFactor;
        }
        ringHeightFactor = outerRingHeightFactor;
    }
    height = ringHeightFactor;
    ridge = max(0f, 1f - abs(rimDirection.x * 0.73f + rimDirection.y * 0.46f + 0.19f) * 2.8f);
    if ring < 2.5f {
        fractureLift = 0.35f * (cut - 0.72f) + ridge * aBreak_1.w * 0.45f;
    } else {
        fractureLift = 0.18f * (cut - 0.84f);
    }
    height = height + fractureLift;
    slabOffset = rimDirection * (ringRadius * cut) * vec2<f32>(r, aSlab_1.w * fade);
    if ring < 0.5f {
        slabOffset = vec2<f32>(0.15f, -0.09f) * r;
    }
    yaw = aBreak_1.x + 0.055f * sin(unnamed.uPack.w * 0.22f + 39f * seed);
    cosYaw = cos(yaw);
    sinYaw = sin(yaw);
    offset = mat2x2<f32>(vec2<f32>(cosYaw, -sinYaw), vec2<f32>(sinYaw, cosYaw)) * slabOffset;
    // Three contact samples establish the tilt; the distant slab returns to an upright normal.
    reach = max(0.34f, r * 0.68f);
    nearWavePointQ = anchor;
    param_26 = 0f;
    let nearWavePointValue = nearWavePoint(&nearWavePointQ, &param_26);
    water = nearWavePointValue;
    tilt = 1f - smoothstep(62f, 92f, distanceToEye);
    n = vec3<f32>(0f, 1f, 0f);
    if tilt > 0f {
        nearWavePointQ2 = anchor + vec2<f32>(reach, 0f);
        param_28 = 0f;
        let nearWavePointValue2 = nearWavePoint(&nearWavePointQ2, &param_28);
        acrossSupport = nearWavePointValue2 - water;
        nearWavePointQ3 = anchor + vec2<f32>(0f, reach);
        param_30 = 0f;
        let nearWavePointValue3 = nearWavePoint(&nearWavePointQ3, &param_30);
        foreSupport = nearWavePointValue3 - water;
        n = normalize(mix(n, normalize(cross(foreSupport, acrossSupport)), vec3(tilt)));
    }
    vLevel = height * thickness;
    vWorld = water + vec3<f32>(offset.x, vLevel - dot(n.xz, offset) / max(0.5f, n.y), offset.y);
    vIce = vec3<f32>(slabOffset.x, vLevel, slabOffset.y);
    vSeed = seed;
    let vPSample = unnamed.uVP;
    let vWorldInput = vWorld;
    unnamed_1.gl_Position = vPSample * vec4<f32>(vWorldInput.x, vWorldInput.y, vWorldInput.z, 1f);
    return;
}

@vertex
fn main(@location(1) aSlab: vec4<f32>, @location(2) aBreak: vec4<f32>, @location(0) aRim: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aSlab_1 = aSlab;
    aBreak_1 = aBreak;
    aRim_1 = aRim;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    placeIceSlab();
    unnamed_1.gl_Position.y = -unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    if unnamed.uPass > 0.5f && unnamed.uPass < 1.5f {
        // Under water the ice is as near as where the sight line enters the sea, a hand above its face for the ripples.
        // Whatever stands in front of that point is land, not water, and hides it. The place on the screen stays.
        let along = clamp(1f - (0.25f - vLevel) / max(0.01f, unnamed.uEye.y - vWorld.y), 0.15f, 1f);
        let atEye = unnamed.uVP * vec4<f32>(unnamed.uEye, 1f);
        unnamed_1.gl_Position.z += 0.5f * (atEye.z + atEye.w) * (1f / along - 1f);
    }
    return VertexOutput(unnamed_1.gl_Position, vLevel, vWorld, vIce, vSeed);
}
