// Hand-maintained reef-swimmer-wakes.vert (frozen WebGL2 source 5d56a38).
// Carry a wake grid with the same water displacement used for the swimmer surface samples.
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
    uStormSwell: array<vec4<f32>, 2>,
    uVP: mat4x4<f32>,
    uDirection: vec4<f32>,
    uRest: vec2<f32>,
    uLength: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(0) member: vec2<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1)
var uShoreTravel_sampler: sampler;
@group(0) @binding(0)
var uShoreTravel_image: texture_2d_array<f32>;
var<private> aGrid_1: vec2<f32>;
var<private> vWake: vec2<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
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
            if train[3u] <= 0f {
                continue;
            }
            let sharedValue = dot(*p, train.xy) + train[2u] + 11.6f * *age + 108f;
            phase = sharedValue - floor(sharedValue / 216f) * 216f - 108f;
            trainPhase = phase / 14f;
            let trainPhaseInput = trainPhase;
            let trainPhaseInput2 = trainPhase;
            if trainPhaseInput > 1f || trainPhaseInput2 < -3f {
                continue;
            }
            passageProfileA = trainPhase;
            let passageProfileValue = passageProfile(&passageProfileA);
            profile = passageProfileValue * train[3u];
            result[0u] = result[0u] + profile[0u];
            let sharedValue2 = result.yz + train.xy * profile[1u] / vec2(14f);
            result[1u] = sharedValue2.x;
            result[2u] = sharedValue2.y;
            result[3u] = max(result[3u], max(profile[0u], 0f) / 14f);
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
    let passageInactive = unnamed.uPassageWater[2u] <= 0f;
    outsidePassage = passageInactive;
    if !passageInactive {
        outsidePassage = any(abs(*p - unnamed.uPassageWater.xy) > vec2<f32>(2100f, 2100f));
    }
    if outsidePassage {
        return result;
    }
    fromBody = *p - unnamed.uPassageWater.xy;
    lateral = vec2<f32>(unnamed.uPassageHull[1u], -unnamed.uPassageHull[0u]);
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
        amplitude = unnamed.uPassageHull[2u] * lead * follow;
        passageProfileA = shoulderPhase;
        let passageProfileValue = passageProfile(&passageProfileA);
        shoulderProfile = passageProfileValue;
        slope = amplitude * shoulderProfile[1u] / width;
        edgeSlope = 0.48f - 0.00066f * run + 0.042f * shoulderPhase;
        along = unnamed.uPassageHull[2u] * (6f * rise * (1f - rise) * follow / 70f - lead * 6f * tail * (1f - tail) / 203f);
        result[0u] = result[0u] + amplitude * shoulderProfile[0u];
        let passageHullSample = result.yz + (lateral * sign(across) * slope + unnamed.uPassageHull.xy * (slope * edgeSlope - shoulderProfile[0u] * along));
        result[1u] = passageHullSample.x;
        result[2u] = passageHullSample.y;
        result[3u] = max(result[3u], amplitude * max(shoulderProfile[0u], 0f) / width);
    }
    i = 0i;
    loop {
        if i < 6i {
            front = unnamed.uPassageFront[i];
            d = *p - front.xy;
            radius = front[2u] - 17.5f * *age;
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
            frontHeight = front[3u] * (0.2f + 0.8f * spread * spread);
            frontSlope = frontHeight * frontProfile[1u] / frontWidth;
            result[0u] = result[0u] + frontHeight * frontProfile[0u];
            let sharedValue = result.yz + (radial * frontSlope + (axis - radial * facing) * (front[3u] * frontProfile[0u] * 0.8f * spread) / vec2(dist));
            result[1u] = sharedValue.x;
            result[2u] = sharedValue.y;
            result[3u] = max(result[3u], frontHeight * max(frontProfile[0u], 0f) / frontWidth);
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
    return unnamed.uSetBound * (0.82f * ((*sc)[0u] * (*sc)[0u] - (*sc)[1u] * (*sc)[1u]) - 1.36f * (*sc)[0u] * (*sc)[1u]);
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
            offsetFromPatch = (*material - region.xy) * region[2u];
            let rayNotReady = region[3u] == 0f;
            outsideShorePatch = rayNotReady;
            if !rayNotReady {
                outsideShorePatch = any(abs(offsetFromPatch) > vec2<f32>(0.67f, 0.67f));
            }
            if outsideShorePatch {
                continue;
            }
            uv = vec2<f32>(dot(offsetFromPatch, *axis), dot(offsetFromPatch, vec2<f32>((*axis)[1u], -(*axis)[0u]))) + vec2(0.5f);
            edge = 0.5f - max(abs(uv[0u] - 0.5f), abs(uv[1u] - 0.5f));
            if edge <= 0.035f {
                continue;
            }
            let uvInput = uv;
            let condition = vec3<f32>(uvInput.x, uvInput.y, f32(layer));
            field = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(condition.x, condition.y), i32(condition.z), 0f).xyz;
            weight = region[3u] * smoothstep(0.035f, 0.19f, edge);
            return vec2<f32>(field[0u], min(field[1u], field[2u] / max(0.00001f, *amplitude)) - 1f) * weight;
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
    param_7 = w[3u];
    let shoreSwellControlValue = shoreSwellControl(&shoreSwellControlMaterial, &param_6, &param_7);
    field = shoreSwellControlValue;
    if all(field == vec2<f32>(0f, 0f)) {
        return vec3<f32>(0f, 0f, 0f);
    }
    phase = w[2u] * dot(w.xy, *q) + b[2u] + sqrt(9.81f * w[2u]) * *age;
    moved = phase + field[0u];
    shape = b[1u] * *harmonic;
    let sampleValue = field[1u];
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
    return vec3<f32>(fieldInput.x, fieldInput.y, w[3u] * *lod * correction);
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
    y = 0f;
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
                lastBandEmpty = wave[3u] == 0f;
            }
            if lastBandEmpty {
                break;
            }
            th = wave[2u] * dot(wave.xy, *q) + shapeParams[2u] + sqrt(9.81f * wave[2u]) * *age;
            phaseSin = sin(th);
            phaseCos = cos(th);
            waveAmplitude = wave[3u] * smoothstep(1f, 2f, shapeParams[3u]);
            inWindSetI = i;
            let inWindSetValue = inWindSet(&inWindSetI);
            if inWindSetValue {
                packet = packet + vec2<f32>(phaseSin, phaseCos) * waveAmplitude;
            }
            xz = xz + wave.xy * (shapeParams[0u] * waveAmplitude * phaseCos);
            waveShape = shapeParams[1u] * smoothstep(2f, 4f, shapeParams[3u]);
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
    let sampleValue = xz[0u];
    let yInput = y;
    boundSetSc = packet;
    let boundSetValue = boundSet(&boundSetSc);
    passageSwellP = xz;
    param_24 = *age;
    let passageSwellValue = passageSwell(&passageSwellP, &param_24);
    return vec3<f32>(sampleValue, yInput + boundSetValue + passageSwellValue.x, xz[1u]);
}

fn placeSurfaceWake() {
    var f: vec2<f32>;
    var side: vec2<f32>;
    var plane: vec2<f32>;
    var water: vec3<f32>;
    var nearWavePointQ: vec2<f32>;
    var param_26: f32;
    var offset: vec2<f32>;

    f = unnamed.uDirection.zw;
    side = vec2<f32>(f[1u], -f[0u]);
    plane = side * (aGrid_1[0u] * 2.75f) + f * (aGrid_1[1u] * 4.7f - 3.45f);
    nearWavePointQ = unnamed.uRest + plane * unnamed.uLength;
    param_26 = 0f;
    let nearWavePointValue = nearWavePoint(&nearWavePointQ, &param_26);
    water = nearWavePointValue;
    offset = (water.xz - unnamed.uDirection.xy) / vec2(unnamed.uLength);
    vWake = vec2<f32>(dot(offset, side), dot(offset, f));
    let vPSample = unnamed.uVP;
    let condition = water + vec3<f32>(0f, 0.027f, 0f);
    unnamed_1.gl_Position = vPSample * vec4<f32>(condition.x, condition.y, condition.z, 1f);
    return;
}

@vertex
fn main(@location(0) aGrid: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aGrid_1 = aGrid;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    placeSurfaceWake();
    unnamed_1.gl_Position.y = -unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(vWake, unnamed_1.gl_Position);
}
