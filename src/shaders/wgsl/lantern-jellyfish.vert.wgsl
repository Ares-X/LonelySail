// Hand-maintained lantern jellyfish vert stage. Frozen GLSL c9b1adecb05e (5d56a38).
// Safari requires the 16-byte uniform array stride; use the wrapper’s .value.xy.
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
    uOffset: vec2<f32>,
    uTime: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(2) @interpolate(flat) member: vec3<f32>,
    @location(3) @interpolate(flat) member_1: vec4<f32>,
    @location(4) @interpolate(flat) member_2: f32,
    @location(0) member_3: vec3<f32>,
    @location(1) member_4: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1)
var uShoreTravel_sampler: sampler;
@group(0) @binding(0)
var uShoreTravel_image: texture_2d_array<f32>;
var<private> aLife_1: vec4<f32>;
var<private> aHead_1: vec4<f32>;
var<private> vCenter: vec3<f32>;
var<private> vLife: vec4<f32>;
var<private> vRadius: f32;
var<private> aGrid_1: vec2<f32>;
var<private> vWater: vec3<f32>;
var<private> vWaterN: vec3<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

// Keep the crest and lee profiles paired: their slopes move the same surface crest.
fn passageProfile(a: ptr<function, f32>) -> vec2<f32> {
    var b: f32;
    var lip: f32;
    var lee: f32;
    b = ((( * a) + 1.35f) * 0.64f);
    lip = max(0f, (1f - (( * a) * ( * a))));
    lee = max(0f, (1f - (b * b)));
    return vec2<f32>((((lip * lip) * lip) - (((0.59f * lee) * lee) * lee)), (6f * ((((0.3776f * b) * lee) * lee) - ((( * a) * lip) * lip))));
}

// Evaluate both storm trains at the particle time rather than following the camera.
fn stormSwell(position: ptr<function, vec2<f32 >>, age: ptr<function, f32>) -> vec4<f32> {
    var result: vec4<f32>;
    var trainIndex: i32;
    var train: vec4<f32>;
    var phase: f32;
    var normalizedPhase: f32;
    var profile: vec2<f32>;
    var profilePosition: f32;
    result = vec4<f32>(0f, 0f, 0f, 0f);
    trainIndex = 0i;
    loop {
        if (trainIndex<2i) {
            train = unnamed.uStormSwell[trainIndex];
            if (train[3u] <= 0f) {
                continue;
            }
            let trainPhase = (((dot(( * position), train.xy) + train[2u]) + (11.6f * ( * age))) + 108f);
            phase = ((trainPhase - (floor((trainPhase / 216f)) * 216f)) - 108f);
            normalizedPhase = (phase / 14f);
            let farPhase = normalizedPhase;
            let nearPhase = normalizedPhase;
            if ((farPhase>1f) || (nearPhase< - 3f)) {
                continue;
            }
            profilePosition = normalizedPhase;
            let trainProfile = passageProfile(( & profilePosition));
            profile = (trainProfile * train[3u]);
            result[0u] = (result[0u] + profile[0u]);
            let combinedSlope = (result.yz + ((train.xy * profile[1u]) / vec2(14f)));
            result[1u] = combinedSlope.x;
            result[2u] = combinedSlope.y;
            result[3u] = max(result[3u], (max(profile[0u], 0f) / 14f));
            continue;
        } else {
            break;
        }
        continuing {
            trainIndex = (trainIndex + 1i);
        }
    }
    return result;
}

// Add the ship wake and fronts only inside the passage footprint.
fn passageSwell(position: ptr<function, vec2<f32 >>, age: ptr<function, f32>) -> vec4<f32> {
    var result_1: vec4<f32>;
    var stormPosition: vec2<f32>;
    var stormAge: f32;
    var fromBody: vec2<f32>;
    var lateral: vec2<f32>;
    var run: f32;
    var across: f32;
    var span: f32;
    var width: f32;
    var wakePhase: f32;
    var rise: f32;
    var tail: f32;
    var lead: f32;
    var follow: f32;
    var amplitude: f32;
    var profile_1: vec2<f32>;
    var wakeProfilePosition: f32;
    var slope: f32;
    var edgeSlope: f32;
    var along: f32;
    var frontIndex: i32;
    var front: vec4<f32>;
    var d: vec2<f32>;
    var radius: f32;
    var width_1: f32;
    var dist: f32;
    var frontPhase: f32;
    var profile_2: vec2<f32>;
    var frontProfilePosition: f32;
    var radial: vec2<f32>;
    var axis: vec2<f32>;
    var facing: f32;
    var spread: f32;
    var amplitude_1: f32;
    var slope_1: f32;
    var outsidePassage: bool;
    var insideWake: bool;
    stormPosition = ( * position);
    stormAge = ( * age);
    let baseSwell = stormSwell(( & stormPosition), ( & stormAge));
    result_1 = baseSwell;
    let passageDisabled = (unnamed.uPassageWater[2u] <= 0f);
    outsidePassage = passageDisabled;
    if!(passageDisabled) {
        outsidePassage = any((abs((( * position) - unnamed.uPassageWater.xy))>vec2<f32>(2100f, 2100f)));
    }
    if outsidePassage {
        return result_1;
    }
    fromBody = (( * position) - unnamed.uPassageWater.xy);
    lateral = vec2<f32>(unnamed.uPassageHull[1u], - (unnamed.uPassageHull[0u]));
    run = (156f - dot(fromBody, unnamed.uPassageHull.xy));
    across = dot(fromBody, lateral);
    let runAtStart = run;
    let runAtEnd = run;
    let insideRun = ((runAtStart> - 18f) && (runAtEnd<355f));
    insideWake = insideRun;
    if insideRun {
        insideWake = (abs(across)<245f);
    }
    if insideWake {
        span = (65f + (run * (0.48f - (0.00033f * run))));
        width = (15f + (0.042f * run));
        wakePhase = ((abs(across) - span) / width);
        rise = clamp(((run + 18f) / 70f), 0f, 1f);
        tail = clamp(((run - 152f) / 203f), 0f, 1f);
        lead = ((rise * rise) * (3f - (2f * rise)));
        follow = (1f - ((tail * tail) * (3f - (2f * tail))));
        amplitude = ((unnamed.uPassageHull[2u] * lead) * follow);
        wakeProfilePosition = wakePhase;
        let wakeProfile = passageProfile(( & wakeProfilePosition));
        profile_1 = wakeProfile;
        slope = ((amplitude * profile_1[1u]) / width);
        edgeSlope = ((0.48f - (0.00066f * run)) + (0.042f * wakePhase));
        along = (unnamed.uPassageHull[2u] * (((((6f * rise) * (1f - rise)) * follow) / 70f) - ((((lead * 6f) * tail) * (1f - tail)) / 203f)));
        result_1[0u] = (result_1[0u] + (amplitude * profile_1[0u]));
        let wakeSlope = (result_1.yz + (((lateral * sign(across)) * slope) + (unnamed.uPassageHull.xy * ((slope * edgeSlope) - (profile_1[0u] * along)))));
        result_1[1u] = wakeSlope.x;
        result_1[2u] = wakeSlope.y;
        result_1[3u] = max(result_1[3u], ((amplitude * max(profile_1[0u], 0f)) / width));
    }
    frontIndex = 0i;
    loop {
        if (frontIndex<6i) {
            front = unnamed.uPassageFront[frontIndex];
            d = (( * position) - front.xy);
            radius = (front[2u] - (17.5f * ( * age)));
            width_1 = (24f + (0.014f * radius));
            dist = sqrt((dot(d, d) + 16f));
            frontPhase = ((dist - radius) / width_1);
            let frontRadius = radius;
            let phaseAtCrest = frontPhase;
            let phaseAtLee = frontPhase;
            if (((frontRadius <= 0f) || (phaseAtCrest>1f)) || (phaseAtLee< - 3f)) {
                continue;
            }
            frontProfilePosition = frontPhase;
            let frontShape = passageProfile(( & frontProfilePosition));
            profile_2 = frontShape;
            radial = (d / vec2(dist));
            axis = unnamed.uPassageAxis[frontIndex].value.xy;
            facing = dot(radial, axis);
            spread = (0.5f + (0.5f * facing));
            amplitude_1 = (front[3u] * (0.2f + ((0.8f * spread) * spread)));
            slope_1 = ((amplitude_1 * profile_2[1u]) / width_1);
            result_1[0u] = (result_1[0u] + (amplitude_1 * profile_2[0u]));
            let ringSlope = (result_1.yz + ((radial * slope_1) + (((axis - (radial * facing)) * (((front[3u] * profile_2[0u]) * 0.8f) * spread)) / vec2(dist))));
            result_1[1u] = ringSlope.x;
            result_1[2u] = ringSlope.y;
            result_1[3u] = max(result_1[3u], ((amplitude_1 * max(profile_2[0u], 0f)) / width_1));
            continue;
        } else {
            break;
        }
        continuing {
            frontIndex = (frontIndex + 1i);
        }
    }
    return result_1;
}

// Use the same second harmonic as the near surface.
fn boundSet(sc: ptr<function, vec2<f32 >>) -> f32 {
    return (unnamed.uSetBound * ((0.82f * ((( * sc)[0u] * ( * sc)[0u]) - (( * sc)[1u] * ( * sc)[1u]))) - ((1.36f * ( * sc)[0u]) * ( * sc)[1u])));
}

// Return height and slope from the same phase and harmonic.
fn waveProfile(s: ptr<function, f32>, c: ptr<function, f32>, shape: ptr<function, f32>) -> vec2<f32> {
    return vec2<f32>((( * s) + (( * shape) * ((0.82f * ((( * s) * ( * s)) - (( * c) * ( * c)))) - ((1.36f * ( * s)) * ( * c))))), (( * c) + (( * shape) * (((3.28f * ( * s)) * ( * c)) - (1.36f * ((( * c) * ( * c)) - (( * s) * ( * s))))))));
}

// Only wave bands 3 through 11 feed this bound harmonic.
fn inWindSet(waveIndex: ptr<function, i32>) -> bool {
    let firstBand = ( * waveIndex);
    let lastBand = ( * waveIndex);
    return ((firstBand >= 3i) && (lastBand<12i));
}

// The nearest valid propagation atlas layer controls the phase shift and amplitude cap.
fn shoreSwellControl(material: ptr<function, vec2<f32 >>, axis: ptr<function, vec2<f32 >>, amplitude: ptr<function, f32>) -> vec2<f32> {
    var layer: i32;
    var region: vec4<f32>;
    var localPosition: vec2<f32>;
    var uv: vec2<f32>;
    var edge: f32;
    var field: vec3<f32>;
    var weight: f32;
    var outsideAtlas: bool;
    layer = 0i;
    loop {
        if (layer<2i) {
            region = unnamed.uShoreRays[layer];
            localPosition = ((( * material) - region.xy) * region[2u]);
            let layerInactive = (region[3u] == 0f);
            outsideAtlas = layerInactive;
            if!(layerInactive) {
                outsideAtlas = any((abs(localPosition)>vec2<f32>(0.67f, 0.67f)));
            }
            if outsideAtlas {
                continue;
            }
            uv = (vec2<f32>(dot(localPosition, ( * axis)), dot(localPosition, vec2<f32>(( * axis)[1u], - (( * axis)[0u])))) + vec2(0.5f));
            edge = (0.5f - max(abs((uv[0u] - 0.5f)), abs((uv[1u] - 0.5f))));
            if (edge <= 0.035f) {
                continue;
            }
            let atlasUV = uv;
            let atlasAddress = vec3<f32>(atlasUV.x, atlasUV.y, f32(layer));
            field = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(atlasAddress.x, atlasAddress.y), i32(atlasAddress.z), 0f).xyz;
            weight = (region[3u] * smoothstep(0.035f, 0.19f, edge));
            return (vec2<f32>(field[0u], (min(field[1u], (field[2u] / max(0.00001f, ( * amplitude)))) - 1f)) * weight);
        } else {
            break;
        }
        continuing {
            layer = (layer + 1i);
        }
    }
    return vec2<f32>(0f, 0f);
}

// Subtract the unmodified swell so the atlas contributes only its correction.
fn shoreSwell(position: ptr<function, vec2<f32 >>, age: ptr<function, f32>, lod: ptr<function, f32>, harmonic: ptr<function, f32>) -> vec3<f32> {
    var w: vec4<f32>;
    var b_1: vec4<f32>;
    var field_1: vec2<f32>;
    var shorePosition: vec2<f32>;
    var shoreAxis: vec2<f32>;
    var shoreAmplitude: f32;
    var phase_1: f32;
    var moved: f32;
    var shape_1: f32;
    var correction: f32;
    var shiftedSin: f32;
    var shiftedCos: f32;
    var shiftedShape: f32;
    var originalSin: f32;
    var originalCos: f32;
    var originalShape: f32;
    w = unnamed.uW[0i];
    b_1 = unnamed.uW2_[0i];
    shorePosition = ( * position);
    shoreAxis = w.xy;
    shoreAmplitude = w[3u];
    let shoreControl = shoreSwellControl(( & shorePosition), ( & shoreAxis), ( & shoreAmplitude));
    field_1 = shoreControl;
    if all((field_1 == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    phase_1 = (((w[2u] * dot(w.xy, ( * position))) + b_1[2u]) + (sqrt((9.81f * w[2u])) * ( * age)));
    moved = (phase_1 + field_1[0u]);
    shape_1 = (b_1[1u] * ( * harmonic));
    let relativeAmplitude = field_1[1u];
    let shiftedPhaseSin = moved;
    let shiftedPhaseCos = moved;
    shiftedSin = sin(shiftedPhaseSin);
    shiftedCos = cos(shiftedPhaseCos);
    shiftedShape = shape_1;
    let shiftedProfile = waveProfile(( & shiftedSin), ( & shiftedCos), ( & shiftedShape));
    let originalPhaseSin = phase_1;
    let originalPhaseCos = phase_1;
    originalSin = sin(originalPhaseSin);
    originalCos = cos(originalPhaseCos);
    originalShape = shape_1;
    let originalProfile = waveProfile(( & originalSin), ( & originalCos), ( & originalShape));
    correction = (((1f + relativeAmplitude) * shiftedProfile.x) - originalProfile.x);
    let shoreField = field_1;
    return vec3<f32>(shoreField.x, shoreField.y, ((w[3u] * ( * lod)) * correction));
}

// Recover the displaced surface in the same operation order as the near-ocean wave calculation.
fn nearWavePoint(position: ptr<function, vec2<f32 >>, age: ptr<function, f32>) -> vec3<f32> {
    var xz: vec2<f32>;
    var packet: vec2<f32>;
    var height: f32;
    var shorePosition: vec2<f32>;
    var shoreAge: f32;
    var shoreLod: f32;
    var shoreHarmonic: f32;
    var waveIndex: i32;
    var wave: vec4<f32>;
    var waveShape: vec4<f32>;
    var phase: f32;
    var phaseSin: f32;
    var phaseCos: f32;
    var amplitude: f32;
    var windBand: i32;
    var shape_2: f32;
    var profileSin: f32;
    var profileCos: f32;
    var profileShape: f32;
    var boundPacket: vec2<f32>;
    var passagePosition: vec2<f32>;
    var passageAge: f32;
    var inactiveLastWave: bool;
    xz = ( * position);
    packet = vec2<f32>(0f, 0f);
    height = 0f;
    let shoreWavelength = unnamed.uW2_[0i][3u];
    let harmonicWavelength = unnamed.uW2_[0i][3u];
    shorePosition = ( * position);
    shoreAge = ( * age);
    shoreLod = smoothstep(1f, 2f, shoreWavelength);
    shoreHarmonic = smoothstep(2f, 4f, harmonicWavelength);
    let shoreCorrection = shoreSwell(( & shorePosition), ( & shoreAge), ( & shoreLod), ( & shoreHarmonic));
    height = (height + shoreCorrection.z);
    waveIndex = 0i;
    loop {
        if (waveIndex<17i) {
            wave = unnamed.uW[waveIndex];
            waveShape = unnamed.uW2_[waveIndex];
            let isLastWave = (waveIndex == 16i);
            inactiveLastWave = isLastWave;
            if isLastWave {
                inactiveLastWave = (wave[3u] == 0f);
            }
            if inactiveLastWave {
                break;
            }
            phase = (((wave[2u] * dot(wave.xy, ( * position))) + waveShape[2u]) + (sqrt((9.81f * wave[2u])) * ( * age)));
            phaseSin = sin(phase);
            phaseCos = cos(phase);
            amplitude = (wave[3u] * smoothstep(1f, 2f, waveShape[3u]));
            windBand = waveIndex;
            let isWindBand = inWindSet(( & windBand));
            if isWindBand {
                packet = (packet + (vec2<f32>(phaseSin, phaseCos) * amplitude));
            }
            xz = (xz + (wave.xy * ((waveShape[0u] * amplitude) * phaseCos)));
            shape_2 = (waveShape[1u] * smoothstep(2f, 4f, waveShape[3u]));
            let profileAmplitude = amplitude;
            profileSin = phaseSin;
            profileCos = phaseCos;
            profileShape = shape_2;
            let sampleProfile = waveProfile(( & profileSin), ( & profileCos), ( & profileShape));
            height = (height + (profileAmplitude * sampleProfile.x));
            continue;
        } else {
            break;
        }
        continuing {
            waveIndex = (waveIndex + 1i);
        }
    }
    let displacedX = xz[0u];
    let baseHeight = height;
    boundPacket = packet;
    let boundHeight = boundSet(( & boundPacket));
    passagePosition = xz;
    passageAge = ( * age);
    let passageHeight = passageSwell(( & passagePosition), ( & passageAge));
    return vec3<f32>(displacedX, ((baseHeight + boundHeight) + passageHeight.x), xz[1u]);
}

// Use nearby wave samples to keep the submerged proxy correctly oriented beneath the refraction.
fn placeLanternJellyfish() {
    var pulseTime: f32;
    var seed: f32;
    var radius: f32;
    var anchor: vec2<f32>;
    var drift: vec2<f32>;
    var water: vec3<f32>;
    var waterAnchor: vec2<f32>;
    var sampleAge: f32;
    var cycle: f32;
    var impulse: f32;
    var lift: f32;
    var surfaceSample: vec2<f32>;
    var xSample: vec2<f32>;
    var xSampleAge: f32;
    var surfaceTangentX: vec3<f32>;
    var zSample: vec2<f32>;
    var zSampleAge: f32;
    var surfaceTangentZ: vec3<f32>;
    var centerSample: vec2<f32>;
    var centerSampleAge: f32;
    pulseTime = unnamed.uTime;
    seed = aLife_1[0u];
    radius = aHead_1[2u];
    anchor = (unnamed.uOffset + aHead_1.xy);
    drift = vec2<f32>(((1.7f * sin((seed + (0.084f * pulseTime)))) + (0.38f * sin(((seed * 2f) + (pulseTime * 0.22f))))), (1.25f * cos((seed + (0.079f * pulseTime)))));
    waterAnchor = (anchor + drift);
    sampleAge = 0f;
    let disturbedAnchor = nearWavePoint(( & waterAnchor), ( & sampleAge));
    water = disturbedAnchor;
    cycle = ((pulseTime * aLife_1[1u]) + seed);
    impulse = pow((0.5f + (0.5f * cos(cycle))), 3f);
    lift = ((0.105f * sin((cycle + 0.1f))) + (0.037f * sin(((2f * cycle) - 0.24f))));
    vCenter = (water - vec3<f32>(0f, (aHead_1[3u] + (radius * ((0.75f + (0.15f * impulse)) - lift))), 0f));
    vLife = vec4<f32>(cycle, seed, impulse, aLife_1[3u]);
    vRadius = radius;
    surfaceSample = ((anchor + drift) + (aGrid_1 * ((3.7f * radius) + 1.25f)));
    xSample = surfaceSample;
    xSampleAge = 0f;
    let xSurface = nearWavePoint(( & xSample), ( & xSampleAge));
    vWater = xSurface;
    zSample = (surfaceSample + vec2<f32>(0.18f, 0f));
    zSampleAge = 0f;
    let zSurface = nearWavePoint(( & zSample), ( & zSampleAge));
    surfaceTangentX = (zSurface - vWater);
    centerSample = (surfaceSample + vec2<f32>(0f, 0.18f));
    centerSampleAge = 0f;
    let centerSurface = nearWavePoint(( & centerSample), ( & centerSampleAge));
    surfaceTangentZ = (centerSurface - vWater);
    vWaterN = normalize(cross(surfaceTangentZ, surfaceTangentX));
    let viewProjection = unnamed.uVP;
    let offsetSurface = (vWater + vec3<f32>(0f, 0.045f, 0f));
    unnamed_1.gl_Position = (viewProjection * vec4<f32>(offsetSurface.x, offsetSurface.y, offsetSurface.z, 1f));
    return;
}

@vertex 
fn main(@location(2) aLife: vec4<f32>, @location(1) aHead: vec4<f32>, @location(0) aGrid: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aLife_1 = aLife;
    aHead_1 = aHead;
    aGrid_1 = aGrid;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    placeLanternJellyfish();
    unnamed_1.gl_Position.y = - (unnamed_1.gl_Position.y);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(vCenter, vLife, vRadius, vWater, vWaterN, unnamed_1.gl_Position);
}
