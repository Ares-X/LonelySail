// The water the wind tears off moving crests: thin streaks of mist drawn out along the wind, low over the sea, and the
// drops among them.
// Safari needs 16-byte uniform array stride, so read the displacement from value.xy.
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
    uTide: f32,
    uStormSwell: array<vec4<f32>, 2>,
    uVP: mat4x4<f32>,
    uCamPos: vec3<f32>,
    uOrigin: vec2<f32>,
    uGridId: vec2<f32>,
    uWind: vec2<f32>,
    uT: f32,
    uSeaHeight: f32,
    uWindSpeed: f32,
    uStrength: f32,
    uAerosolCount: f32,
    uDropStart: f32,
    uFocal: f32,
    uAspect: f32,
    uPortSurvey: vec4<f32>,
    uStrike: vec4<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) @interpolate(flat) member: vec4<f32>,
    @location(2) @interpolate(flat) member_1: vec4<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_2: vec2<f32>,
    // The share of a flash of lightning that reaches it.
    @location(3) @interpolate(flat) strike: f32,
}

@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(2)
var uShoreTravel_sampler: sampler;
@group(0) @binding(1)
var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(3) var uPortBed_image: texture_2d<f32>;
@group(0) @binding(4) var uPortBed_sampler: sampler;
var<private> instanceIndex: i32;
var<private> vertexIndex: i32;
var<private> vSpray: vec4<f32>;
var<private> vJet: vec4<f32>;
var<private> pointSize: f32;
var<private> sprayVertex: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vPointCoord: vec2<f32>;
var<private> vStrike: f32;
// A streak of mist: half of its length in metres, on its way with the wind, and half of its width.
var<private> streakReach: vec3<f32>;
var<private> streakWidth: f32;

fn passageProfile(a: f32) -> vec2<f32> {
    let b = ((a + 1.35f) * 0.64f);
    let lip = max(0f, (1f - (a * a)));
    let lee = max(0f, (1f - (b * b)));
    return vec2<f32>((((lip * lip) * lip) - (((0.59f * lee) * lee) * lee)), (6f * ((((0.3776f * b) * lee) * lee) - ((a * lip) * lip))));
}

fn stormSwell(p: vec2<f32>, age: f32) -> vec4<f32> {
    var result: vec4<f32> = vec4<f32>(0f, 0f, 0f, 0f);
    for (var i = 0i; i < 2i; i++) {
        let train = unnamed.uStormSwell[i];
        if (train.w <= 0f) {
            continue;
        }
        let trainPhase = (((dot(p, train.xy) + train.z) + (11.6f * age)) + 108f);
        let phase = ((trainPhase - (floor((trainPhase / 216f)) * 216f)) - 108f);
        let trainDistance = (phase / 14f);
        let distanceCheck = trainDistance;
        if ((trainDistance > 1f) || (distanceCheck < -3f)) {
            continue;
        }
        let profile = ((passageProfile(trainDistance)) * train.w);
        result.x = (result.x + profile.x);
        let combinedSlope = (result.yz + ((train.xy * profile.y) / vec2(14f)));
        result.y = combinedSlope.x;
        result.z = combinedSlope.y;
        result.w = max(result.w, (max(profile.x, 0f) / 14f));
    }
    return result;
}

fn passageSwell(worldXZ: vec2<f32>, passageAge: f32) -> vec4<f32> {
    var displacement: vec4<f32> = (stormSwell(worldXZ, passageAge));
    let passageDisabled = (unnamed.uPassageWater.z <= 0f);
    var phi_362_: bool = passageDisabled;
    if !(passageDisabled) {
        phi_362_ = any((abs((worldXZ - unnamed.uPassageWater.xy)) > vec2<f32>(2100f, 2100f)));
    }
    if phi_362_ {
        return displacement;
    }
    let fromBody = (worldXZ - unnamed.uPassageWater.xy);
    let lateral = vec2<f32>(unnamed.uPassageHull.y, -(unnamed.uPassageHull.x));
    let run = (156f - dot(fromBody, unnamed.uPassageHull.xy));
    let across = dot(fromBody, lateral);
    let checkRun = run;
    let insideRun = ((run > -18f) && (checkRun < 355f));
    var phi_406_: bool = insideRun;
    if insideRun {
        phi_406_ = (abs(across) < 245f);
    }
    if phi_406_ {
        let span = (65f + (run * (0.48f - (0.00033f * run))));
        let width = (15f + (0.042f * run));
        let hullWakeDistance = ((abs(across) - span) / width);
        let rise = clamp(((run + 18f) / 70f), 0f, 1f);
        let tail = clamp(((run - 152f) / 203f), 0f, 1f);
        let lead = ((rise * rise) * (3f - (2f * rise)));
        let follow = (1f - ((tail * tail) * (3f - (2f * tail))));
        let amplitude = ((unnamed.uPassageHull.z * lead) * follow);
        let hullProfile = (passageProfile(hullWakeDistance));
        let slope = ((amplitude * hullProfile.y) / width);
        let edgeSlope = ((0.48f - (0.00066f * run)) + (0.042f * hullWakeDistance));
        let along = (unnamed.uPassageHull.z * (((((6f * rise) * (1f - rise)) * follow) / 70f) - ((((lead * 6f) * tail) * (1f - tail)) / 203f)));
        displacement.x = (displacement.x + (amplitude * hullProfile.x));
        let hullSlope = (displacement.yz + (((lateral * sign(across)) * slope) + (unnamed.uPassageHull.xy * ((slope * edgeSlope) - (hullProfile.x * along)))));
        displacement.y = hullSlope.x;
        displacement.z = hullSlope.y;
        displacement.w = max(displacement.w, ((amplitude * max(hullProfile.x, 0f)) / width));
    }
    for (var frontIndex = 0i; frontIndex < 6i; frontIndex++) {
        let front = unnamed.uPassageFront[frontIndex];
        let d = (worldXZ - front.xy);
        let radius = (front.z - (17.5f * passageAge));
        let frontWidth = (24f + (0.014f * radius));
        let dist = sqrt((dot(d, d) + 16f));
        let frontDistance = ((dist - radius) / frontWidth);
        let frontMaxCheck = frontDistance;
        let frontMinCheck = frontDistance;
        if (((radius <= 0f) || (frontMaxCheck > 1f)) || (frontMinCheck < -3f)) {
            continue;
        }
        let frontProfile = (passageProfile(frontDistance));
        let radial = (d / vec2(dist));
        let axis = unnamed.uPassageAxis[frontIndex].value.xy;
        let facing = dot(radial, axis);
        let spread = (0.5f + (0.5f * facing));
        let frontAmplitude = (front.w * (0.2f + ((0.8f * spread) * spread)));
        let frontSlope = ((frontAmplitude * frontProfile.y) / frontWidth);
        displacement.x = (displacement.x + (frontAmplitude * frontProfile.x));
        let ringSlope = (displacement.yz + ((radial * frontSlope) + (((axis - (radial * facing)) * (((front.w * frontProfile.x) * 0.8f) * spread)) / vec2(dist))));
        displacement.y = ringSlope.x;
        displacement.z = ringSlope.y;
        displacement.w = max(displacement.w, ((frontAmplitude * max(frontProfile.x, 0f)) / frontWidth));
    }
    return displacement;
}

fn boundSet(sc: vec2<f32>) -> f32 {
    return (unnamed.uSetBound * ((0.82f * ((sc.x * sc.x) - (sc.y * sc.y))) - ((1.36f * sc.x) * sc.y)));
}

fn waveProfile(s: f32, c: f32, shape: f32) -> vec2<f32> {
    return vec2<f32>((s + (shape * ((0.82f * ((s * s) - (c * c))) - ((1.36f * s) * c)))), (c + (shape * (((3.28f * s) * c) - (1.36f * ((c * c) - (s * s)))))));
}

fn inWindSet(waveIndex: i32) -> bool {
    let windIndex = waveIndex;
    return ((waveIndex >= 3i) && (windIndex < 12i));
}

fn shoreSwellControl(material: vec2<f32>, swellAxis: vec2<f32>, swellAmplitude: f32) -> vec2<f32> {
    var layer: i32 = 0i;
    loop {
        if (layer < 2i) {
            let region = unnamed.uShoreRays[layer];
            let localXZ = ((material - region.xy) * region.z);
            let unusedRegion = (region.w == 0f);
            var phi_114_: bool = unusedRegion;
            if !(unusedRegion) {
                phi_114_ = any((abs(localXZ) > vec2<f32>(0.67f, 0.67f)));
            }
            if phi_114_ {
                continue;
            }
            let uv = (vec2<f32>(dot(localXZ, swellAxis), dot(localXZ, vec2<f32>(swellAxis.y, -(swellAxis.x)))) + vec2(0.5f));
            let edge = (0.5f - max(abs((uv.x - 0.5f)), abs((uv.y - 0.5f))));
            if (edge <= 0.035f) {
                continue;
            }
            let shoreSampleUVW = vec3<f32>(uv.x, uv.y, f32(layer));
            let field = (textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(shoreSampleUVW.x, shoreSampleUVW.y), i32(shoreSampleUVW.z), 0f)).xyz;
            let weight = (region.w * smoothstep(0.035f, 0.19f, edge));
            return (vec2<f32>(field.x, (min(field.y, (field.z / max(0.00001f, swellAmplitude))) - 1f)) * weight);
        } else {
            break;
        }
        continuing {
            layer = (layer + 1i);
        }
    }
    return vec2<f32>(0f, 0f);
}

fn shoreSwell(q: vec2<f32>, waveAge: f32, lod: f32, harmonic: f32) -> vec3<f32> {
    let w = unnamed.uW[0i];
    let primaryShape = unnamed.uW2_[0i];
    let shoreField = (shoreSwellControl(q, w.xy, w.w));
    if all((shoreField == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let primaryPhase = (((w.z * dot(w.xy, q)) + primaryShape.z) + (sqrt((9.81f * w.z)) * waveAge));
    let moved = (primaryPhase + shoreField.x);
    let shoreHarmonic = (primaryShape.y * harmonic);
    let heightModifier = shoreField.y;
    let shiftedProfile = waveProfile((sin(moved)), (cos(moved)), shoreHarmonic);
    let correction = (((1f + heightModifier) * shiftedProfile.x) - (waveProfile((sin(primaryPhase)), (cos(primaryPhase)), shoreHarmonic)).x);
    return vec3<f32>(shoreField.x, shoreField.y, ((w.w * lod) * correction));
}

fn sprayHash(hashInput: vec2<f32>) -> f32 {
    var v: vec3<f32> = fract((hashInput.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1099f)));
    v = (v + vec3(dot(v, (v.yzx + vec3(33.33f)))));
    return fract(((v.x + v.y) * v.z));
}

fn emitCrestSpray() {
    var liftFamily: f32;
    let ring = (instanceIndex / 441i);
    let id = (instanceIndex - (i32(floor((f32(instanceIndex) / f32(441i)))) * 441i));
    var vid: i32 = (vertexIndex / 6i);
    let spacing = select(15f, 5f, (ring == 0i));
    let cell = (floor(((unnamed.uOrigin + unnamed.uCamPos.xz) / vec2(spacing))) + vec2<f32>(f32(((id - (i32(floor((f32(id) / f32(21i)))) * 21i)) - 10i)), f32(((id / 21i) - 10i))));
    // Anchor the release clock in a periodic world grid, independent of camera rebasing.
    let worldCell = (cell + (unnamed.uGridId * (15f / spacing)));
    let cellPeriod = vec2((1966080f / spacing));
    var key: vec2<f32> = (worldCell - (floor((worldCell / cellPeriod)) * cellPeriod));
    let burstPhase = (sprayHash((key + vec2(15.3f))));
    let cadence = (1.62f + (1.25f * (sprayHash((key + vec2(37.1f))))));
    let clock = ((unnamed.uT / cadence) + burstPhase);
    let cycle = floor(clock);
    key = (key + (vec2<f32>(43f, 59f) * (cycle - (floor((cycle / 127f)) * 127f))));
    let random = vec2<f32>((sprayHash((key + vec2(5.5f)))), (sprayHash((key + vec2(7.1f)))));
    let site = ((((cell + vec2(0.12f)) + (random * 0.76f)) * spacing) - unnamed.uOrigin);
    let burstAge = (fract(clock) * cadence);
    let range = length((site - unnamed.uCamPos.xz));
    var fade: f32 = (1f - smoothstep((spacing * 8f), (spacing * 10f), range));
    if (ring == 1i) {
        fade = (fade * smoothstep(32f, 46f, range));
    }
    fade = (fade * smoothstep(5f, 12f, range));
    fade = (fade * smoothstep(0f, 0.16f, (min(cadence, 1.78f) - burstAge)));
    let scale = ((select(1.68f, 1f, (ring == 0i)) * (0.77f + (0.49f * random.x))) * (0.77f + (0.12f * min(6f, unnamed.uSeaHeight))));
    let centre = (unnamed.uVP * vec4<f32>(site.x, 0f, site.y, 1f));
    let drops = (f32(vid) >= unnamed.uAerosolCount);
    if drops {
        vid = (vid + i32((unnamed.uDropStart - unnamed.uAerosolCount)));
    }
    vSpray = vec4<f32>(0f, 0f, 0f, 0f);
    vJet = vec4<f32>(0f, 0f, 0f, 0f);
    pointSize = 1f;
    let tooFaint = (fade < 0.002f);
    var outsideNearField: bool = tooFaint;
    if !(tooFaint) {
        outsideNearField = (centre.w < -12f);
    }
    let behindOrFaint = outsideNearField;
    var outsideDrawField: bool = behindOrFaint;
    if !(behindOrFaint) {
        outsideDrawField = (abs(centre.x) > (max(0f, centre.w) + 24f));
    }
    if outsideDrawField {
        sprayVertex.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let salt = (key + (vec2<f32>(9.3f, 31.4f) * f32((vid + 11i))));
    let offsetNoise = (sprayHash((salt + vec2(23.7f))));
    let releaseNoise = (sprayHash((salt + vec2(45.9f))));
    let diameterNoise = (sprayHash((salt + vec2(80.2f))));
    let finger = (key + (vec2<f32>(3.4f, 12.6f) * f32((vid / 8i))));
    let crestFraction = clamp(((sprayHash((finger + vec2(8.9f)))) + (0.24f * (offsetNoise - 0.5f))), 0f, 1f);
    let family = mix((sprayHash((finger + vec2(45f)))), releaseNoise, 0.39f);
    var release: f32 = ((0.55f * family) + (0.12f * (releaseNoise - 0.5f)));
    release = (release + (0.13f * crestFraction));
    let t = max(0f, (burstAge - release));
    let crosswind = vec2<f32>(unnamed.uWind.y, -(unnamed.uWind.x));
    let crestSpan = mix(5f, 11f, random.y);
    let source = ((site + ((crosswind * (((crestFraction - 0.5f) * crestSpan) + ((family - 0.5f) * 0.85f))) * scale)) + ((unnamed.uWind * ((0.38f * sin(((crestFraction * 5f) + (6.28f * random.y)))) + (family * 0.46f))) * scale));
    // Reject inland origins, not spray drifting in from open water.
    let survey=unnamed.uPortSurvey;
    if (survey.z>0.0) {
        let uv=(source-survey.xy)*survey.z;
        if(all(abs(uv)<vec2f(.5))) {
            let bed=textureSampleLevel(uPortBed_image,uPortBed_sampler,uv+.5,0.0).xy;
            if(dot(bed,vec2f(.99610895,.0038910506))>=survey.w) {
                sprayVertex.gl_Position=vec4f(2,2,2,1);
                return;
            }
        }
    }
    var offset: vec2<f32> = vec2<f32>(0f, 0f);
    var packet: vec2<f32> = vec2<f32>(0f, 0f);
    var elevation: f32 = unnamed.uTide;
    var jxx: f32 = 1f;
    var jzz: f32 = 1f;
    var jxz: f32 = 0f;
    var orbital: f32 = 0f;
    // Resolve spectrum detail only where the projected footprint can show it.
    let footprint = mix(max(0.4f, (0.019635f * range)), (0.034f * range), smoothstep(25f, 28f, range));
    let shoreFootprint = footprint;
    let shoreFootprintWide = footprint;
    let swellLength = unnamed.uW2_[0i][3u];
    let harmonicFootprint = footprint;
    let harmonicFootprintWide = footprint;
    let harmonicSwellLength = unnamed.uW2_[0i][3u];
    elevation = (elevation + (shoreSwell(source, t, (smoothstep((2.5f * shoreFootprint), (5f * shoreFootprintWide), swellLength)), (smoothstep((5f * harmonicFootprint), (10f * harmonicFootprintWide), harmonicSwellLength)))).z);
    for (var componentIndex = 0i; componentIndex < 17i; componentIndex++) {
        let wave = unnamed.uW[componentIndex];
        let waveShape = unnamed.uW2_[componentIndex];
        let lastWave = (componentIndex == 16i);
        var inactiveLastWave: bool = lastWave;
        if lastWave {
            inactiveLastWave = (wave.w == 0f);
        }
        if inactiveLastWave {
            break;
        }
        let omega = sqrt((9.81f * wave.z));
        let theta = (((wave.z * dot(wave.xy, source)) + waveShape.z) + (omega * t));
        let sine = sin(theta);
        let co = cos(theta);
        let compression = (((waveShape.x * wave.z) * wave.w) * sine);
        let A = (wave.w * smoothstep((2.5f * footprint), (5f * footprint), waveShape.w));
        let harmonicLod = smoothstep((5f * footprint), (10f * footprint), waveShape.w);
        if (inWindSet(componentIndex)) {
            packet = (packet + (vec2<f32>(sine, co) * (A * harmonicLod)));
        }
        let waveHarmonic = (waveShape.y * harmonicLod);
        elevation = (elevation + (A * (waveProfile(sine, co, waveHarmonic)).x));
        offset = (offset + (wave.xy * ((waveShape.x * A) * co)));
        jxx = (jxx - ((compression * wave.x) * wave.x));
        jzz = (jzz - ((compression * wave.y) * wave.y));
        jxz = (jxz - ((compression * wave.x) * wave.y));
        orbital = (orbital + ((((waveShape.x * wave.w) * omega) * sine) * dot(wave.xy, unnamed.uWind)));
    }
    let J = ((jxx * jzz) - (jxz * jxz));
    elevation = (elevation + ((boundSet(packet)) + (passageSwell((source + offset), t)).x));
    let crest = ((1f - J) + (0.075f * clamp((elevation / max(0.4f, (0.5f * unnamed.uSeaHeight))), -0.65f, 1f)));
    let stripping = smoothstep(0.075f, 0.79f, unnamed.uStrength);
    var breaking: f32 = smoothstep(mix(0.255f, 0.11f, stripping), mix(0.405f, 0.3f, stripping), crest);
    breaking = (breaking * (smoothstep(-0.14f, 0.34f, (elevation / max(0.5f, (0.43f * unnamed.uSeaHeight)))) * mix(smoothstep(0.48f, 0.9f, random.y), 1f, stripping)));
    let gust = (0.76f + (0.24f * sin(((3.8f * crestFraction) + (6.28f * random.y)))));
    var lift: f32 = (((((1.25f + (1.06f * breaking)) + (0.065f * unnamed.uWindSpeed)) + ((0.55f * random.y) * random.y)) * gust) * sqrt(scale));
    let liftStripping = stripping;
    // The mist is blown off level with the crest; only the drops are thrown up.
    if drops {
        liftFamily = 1f;
    } else {
        liftFamily = mix(0.12f, 0.42f, family);
    }
    lift = (lift * (mix(0.36f, 1f, liftStripping) * liftFamily));
    let kick = mix(0.72f, 1.4f, diameterNoise);
    let gravity = select(1.6f, 7f, drops);
    let y = (((elevation + 0.06f) + ((lift * kick) * t)) - (((0.5f * gravity) * t) * t));
    let forward = ((select(0.5f, 0.14f, drops) * unnamed.uWindSpeed) + (max(0f, orbital) * 0.33f));
    let drag = ((select(0.1f, 0.13f, drops) + (0.07f * family)) * unnamed.uWindSpeed);
    let lateralDrift = ((((crestFraction - 0.5f) * 0.74f) + ((releaseNoise - 0.5f) * 0.83f)) * scale);
    let drift = ((unnamed.uWind * ((forward * t) + ((drag * t) * t))) + ((crosswind * lateralDrift) * t));
    let world = ((source + offset) + drift);
    let alive = (smoothstep(0f, 0.1f, (burstAge - release)) * (1f - smoothstep(0.69f, 1.5f, t)));
    sprayVertex.gl_Position = (unnamed.uVP * vec4<f32>(world.x, y, world.y, 1f));
    let burst = (0.64f + ((0.36f * random.y) * random.y));
    var opacity: f32 = (((((unnamed.uStrength * fade) * breaking) * alive) * burst) * smoothstep(4f, 13f, sprayVertex.gl_Position.w));
    if (opacity < 0.002f) {
        sprayVertex.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let toStrike = (unnamed.uStrike.xyz - vec3<f32>(world.x, y, world.y));
    vStrike = (unnamed.uStrike.w / (1f + (dot(toStrike, toStrike) * 0.00000625f)));
    let flow = ((unnamed.uWind * (forward + ((2f * drag) * t))) + (crosswind * lateralDrift));
    if !(drops) {
        streakReach = (normalize(vec3<f32>(flow.x, ((lift * kick) - (gravity * t)), flow.y)) * ((0.5f + (1.5f * diameterNoise) + (1.3f * t)) * scale));
        // Wide enough to lie over one another: apart, each would show as a bar of its own near the eye.
        streakWidth = ((0.12f + (0.2f * releaseNoise) + (0.5f * t)) * scale);
        vJet = vec4<f32>(0f, 0f, ((sprayHash((salt + vec2(2f)))) * 31f), 0f);
        vSpray = vec4<f32>(opacity, t, family, 0f);
        return;
    }
    let diameter = (0.01f + ((0.037f * diameterNoise) * diameterNoise));
    let pixel = (((unnamed.uFocal * diameter) * scale) / max(0.15f, sprayVertex.gl_Position.w));
    pointSize = max(pixel, 1.2f);
    opacity = (opacity * min(1f, ((pixel * pixel) / 1.44f)));
    let motion = (unnamed.uVP * vec4<f32>(flow.x, ((lift * kick) - (gravity * t)), flow.y, 0f));
    let projected = ((motion.xy - ((sprayVertex.gl_Position.xy * motion.w) / vec2(sprayVertex.gl_Position.w))) * vec2<f32>(unnamed.uAspect, 1f));
    let projectedAxis = normalize((projected + vec2<f32>(0.0001f, 0.0001f)));
    vJet = vec4<f32>(projectedAxis.x, projectedAxis.y, 0f, 0f);
    vSpray = vec4<f32>(opacity, t, family, 1f);
}

// The quad of a streak runs along its flight as the eye sees it and is as wide as the streak; seen end on it is round.
fn expandStreak(corner: vec2<f32>) {
    let middle = sprayVertex.gl_Position;
    let reach = (unnamed.uVP * vec4<f32>(streakReach, 0f));
    let ahead = (((reach.xy - ((middle.xy * reach.w) / vec2(middle.w))) / vec2(middle.w)) / unnamed.uPointPixel) * 0.5f;
    let long = length(ahead);
    let along = select(vec2<f32>(1f, 0f), (ahead / vec2(long)), (long > 0.01f));
    let width = ((unnamed.uFocal * streakWidth) / middle.w);
    // One thinner than a pixel is drawn a pixel wide and lets as much more through.
    let drawn = max(width, 0.7f);
    vSpray.x = (vSpray.x * (width / drawn));
    let pixels = ((along * (corner.x * (long + drawn))) + (vec2<f32>(-(along.y), along.x) * (corner.y * drawn)));
    let spread = (middle.xy + (((pixels * 2f) * unnamed.uPointPixel) * middle.w));
    sprayVertex.gl_Position.x = spread.x;
    sprayVertex.gl_Position.y = spread.y;
    vJet.x = (((long + drawn) / width) * streakWidth);
    vJet.y = ((drawn / width) * streakWidth);
    // Foreshortening of the flight, without the extra radius at either end.
    vJet.w = long * middle.w / (unnamed.uFocal * length(streakReach));
    vPointCoord = corner;
}

fn expandSprayQuad() {
    // Six vertices share one release point and expand it into a quad.
    var cornerIndex: i32;
    emitCrestSpray();
    var corner: i32 = (vertexIndex - (i32(floor((f32(vertexIndex) / f32(6i)))) * 6i));
    if (corner < 3i) {
        cornerIndex = corner;
    } else {
        cornerIndex = (6i - corner);
    }
    corner = cornerIndex;
    let quadCorner = ((vec2<f32>(f32((corner & 1i)), f32((corner >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    if ((vSpray.x > 0f) && (vSpray.w < 0.5f)) {
        expandStreak(quadCorner);
        return;
    }
    let quadXY = (sprayVertex.gl_Position.xy + (((quadCorner * clamp(pointSize, 1f, 511f)) * unnamed.uPointPixel) * sprayVertex.gl_Position.w));
    sprayVertex.gl_Position.x = quadXY.x;
    sprayVertex.gl_Position.y = quadXY.y;
    vPointCoord = ((vec2<f32>(quadCorner.x, -(quadCorner.y)) * 0.5f) + vec2(0.5f));
}

@vertex
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    instanceIndex = i32(gl_InstanceIndex);
    vertexIndex = i32(gl_VertexIndex);
    expandSprayQuad();
    // Match the original offscreen clip convention after sprite expansion.
    sprayVertex.gl_Position.y = -(sprayVertex.gl_Position.y);
    sprayVertex.gl_Position.z = (sprayVertex.gl_Position.z + sprayVertex.gl_Position.w) * 0.5;
    return VertexOutput(vSpray, vJet, sprayVertex.gl_Position, vPointCoord, vStrike);
}
