// Hand-maintained breaking crest strip (frozen GLSL 5d56a38).
// Keep the translated control flow and single-use _eN reads: stock packing must remain byte-identical.
// uPassageAxis retains its 16-byte array wrapper for baseline WebGPU/Safari.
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
    uShoalA: array<vec4<f32>, 6>,
    uShoalB: array<vec4<f32>, 6>,
    uShoalC: array<vec4<f32>, 6>,
    uShoalTile: array<vec4<f32>, 2>,
    uShoalN: f32,
    uVP: mat4x4<f32>,
    uOceanCenter: vec2<f32>,
    uAngularPitch: f32,
    uCrestSpeed: f32,
    uCrest: array<vec4<f32>, 12>,
    uMotion: array<vec4<f32>, 12>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) member: vec2<f32>,
    @location(0) member_1: vec3<f32>,
    @location(2) member_2: vec4<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) 
var uShoreTravel_sampler: sampler;
@group(0) @binding(0) 
var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(3)
var uShoalMap0_image: texture_2d<f32>;
@group(0) @binding(4)
var uShoalMap0_sampler: sampler;
@group(0) @binding(5)
var uShoalMap1_image: texture_2d<f32>;
@group(0) @binding(6)
var uShoalMap1_sampler: sampler;
var<private> gl_InstanceIndex_1: i32;
var<private> aPatch_1: vec2<f32>;
var<private> vPatch: vec2<f32>;
var<private> vWorld: vec3<f32>;
var<private> vEvent: vec4<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;

// Taper both ends so each released crest blends into the continuous sea.
fn crestTaper(spanTaperCoordinate: ptr<function, f32>) -> f32 {
    let _e4 = (*spanTaperCoordinate);
    let _e6 = (*spanTaperCoordinate);
    return (smoothstep(0f, 0.13f, _e4) * smoothstep(0f, 0.13f, (1f - _e6)));
}

// The pressure lip is followed by a longer drawdown; the second value is its slope.
fn passageProfile(a_profileCoordinate: ptr<function, f32>) -> vec2<f32> {
    var leeCoordinate: f32;
    var lip: f32;
    var lee: f32;

    let _e11 = (*a_profileCoordinate);
    leeCoordinate = ((_e11 + 1.35f) * 0.64f);
    let _e14 = (*a_profileCoordinate);
    let _e15 = (*a_profileCoordinate);
    lip = max(0f, (1f - (_e14 * _e15)));
    let _e19 = leeCoordinate;
    let _e20 = leeCoordinate;
    lee = max(0f, (1f - (_e19 * _e20)));
    let _e24 = lip;
    let _e25 = lip;
    let _e27 = lip;
    let _e29 = lee;
    let _e31 = lee;
    let _e33 = lee;
    let _e36 = leeCoordinate;
    let _e38 = lee;
    let _e40 = lee;
    let _e42 = (*a_profileCoordinate);
    let _e43 = lip;
    let _e45 = lip;
    return vec2<f32>((((_e24 * _e25) * _e27) - (((0.59f * _e29) * _e31) * _e33)), (6f * ((((0.3776f * _e36) * _e38) * _e40) - ((_e42 * _e43) * _e45))));
}

// Add the two traveling storm packets without changing their wrap, range or gradient order.
fn stormSwell(sampleWorldXZ: ptr<function, vec2<f32>>, sampleAge: ptr<function, f32>) -> vec4<f32> {
    var result: vec4<f32>;
    var stormTrainIndex: i32;
    var train: vec4<f32>;
    var phase: f32;
    var a_1_stormProfileCoordinate: f32;
    var profile: vec2<f32>;
    var param_trainProfileAt: f32;

    result = vec4<f32>(0f, 0f, 0f, 0f);
    stormTrainIndex = 0i;
    loop {
        let _e25 = stormTrainIndex;
        if (_e25 < 2i) {
            let _e27 = stormTrainIndex;
            let _e30 = unnamed.uStormSwell[_e27];
            train = _e30;
            let _e32 = train.w;
            if (_e32 <= 0f) {
                continue;
            }
            let _e34 = (*sampleWorldXZ);
            let _e35 = train;
            let _e39 = train.z;
            let _e41 = (*sampleAge);
            let _e44 = (((dot(_e34, _e35.xy) + _e39) + (11.6f * _e41)) + 108f);
            phase = ((_e44 - (floor((_e44 / 216f)) * 216f)) - 108f);
            let _e50 = phase;
            a_1_stormProfileCoordinate = (_e50 / 14f);
            let _e52 = a_1_stormProfileCoordinate;
            let _e54 = a_1_stormProfileCoordinate;
            if ((_e52 > 1f) || (_e54 < -3f)) {
                continue;
            }
            let _e57 = a_1_stormProfileCoordinate;
            param_trainProfileAt = _e57;
            let _e58 = passageProfile((&param_trainProfileAt));
            let _e60 = train.w;
            profile = (_e58 * _e60);
            let _e63 = profile.x;
            let _e65 = result.x;
            result.x = (_e65 + _e63);
            let _e69 = profile.y;
            let _e70 = train;
            let _e75 = result;
            let _e77 = (_e75.yz + ((_e70.xy * _e69) / vec2(14f)));
            result.y = _e77.x;
            result.z = _e77.y;
            let _e83 = result.w;
            let _e85 = profile.x;
            result.w = max(_e83, (max(_e85, 0f) / 14f));
            continue;
        } else {
            break;
        }
        continuing {
            let _e90 = stormTrainIndex;
            stormTrainIndex = (_e90 + 1i);
        }
    }
    let _e92 = result;
    return _e92;
}

// Keep detached rings and the shoulders of the passage hull in the attachment field.
fn passageSwell(passageWorldXZ: ptr<function, vec2<f32>>, age_1_passageSampleAge: ptr<function, f32>) -> vec4<f32> {
    var result_1: vec4<f32>;
    var param_1_stormPosition: vec2<f32>;
    var param_2_stormSampleAge: f32;
    var fromBody: vec2<f32>;
    var lateral: vec2<f32>;
    var run: f32;
    var across: f32;
    var span: f32;
    var width: f32;
    var a_2_shoulderProfileCoordinate: f32;
    var rise: f32;
    var tail: f32;
    var lead: f32;
    var follow: f32;
    var amplitude: f32;
    var profile_1: vec2<f32>;
    var param_3_shoulderProfileAt: f32;
    var slope: f32;
    var edgeSlope: f32;
    var along: f32;
    var frontIndex: i32;
    var front: vec4<f32>;
    var d_frontRelativeXZ: vec2<f32>;
    var radius: f32;
    var width_1: f32;
    var dist: f32;
    var a_3_frontProfileCoordinate: f32;
    var profile_2: vec2<f32>;
    var param_4_detachedProfileAt: f32;
    var radial: vec2<f32>;
    var axis: vec2<f32>;
    var facing: f32;
    var spread: f32;
    var amplitude_1: f32;
    var slope_1: f32;
    var phi_381_inHullShoulderSpan: bool;
    var phi_425_withinShoulderWidth: bool;

    let _e73 = (*passageWorldXZ);
    param_1_stormPosition = _e73;
    let _e74 = (*age_1_passageSampleAge);
    param_2_stormSampleAge = _e74;
    let _e75 = stormSwell((&param_1_stormPosition), (&param_2_stormSampleAge));
    result_1 = _e75;
    let _e78 = unnamed.uPassageWater.z;
    let _e79 = (_e78 <= 0f);
    phi_381_inHullShoulderSpan = _e79;
    if !(_e79) {
        let _e81 = (*passageWorldXZ);
        let _e83 = unnamed.uPassageWater;
        phi_381_inHullShoulderSpan = any((abs((_e81 - _e83.xy)) > vec2<f32>(2100f, 2100f)));
    }
    let _e90 = phi_381_inHullShoulderSpan;
    if _e90 {
        let _e91 = result_1;
        return _e91;
    }
    let _e92 = (*passageWorldXZ);
    let _e94 = unnamed.uPassageWater;
    fromBody = (_e92 - _e94.xy);
    let _e99 = unnamed.uPassageHull.y;
    let _e102 = unnamed.uPassageHull.x;
    lateral = vec2<f32>(_e99, -(_e102));
    let _e105 = fromBody;
    let _e107 = unnamed.uPassageHull;
    run = (156f - dot(_e105, _e107.xy));
    let _e111 = fromBody;
    let _e112 = lateral;
    across = dot(_e111, _e112);
    let _e114 = run;
    let _e116 = run;
    let _e118 = ((_e114 > -18f) && (_e116 < 355f));
    phi_425_withinShoulderWidth = _e118;
    if _e118 {
        let _e119 = across;
        phi_425_withinShoulderWidth = (abs(_e119) < 245f);
    }
    let _e123 = phi_425_withinShoulderWidth;
    if _e123 {
        let _e124 = run;
        let _e125 = run;
        span = (65f + (_e124 * (0.48f - (0.00033f * _e125))));
        let _e130 = run;
        width = (15f + (0.042f * _e130));
        let _e133 = across;
        let _e135 = span;
        let _e137 = width;
        a_2_shoulderProfileCoordinate = ((abs(_e133) - _e135) / _e137);
        let _e139 = run;
        rise = clamp(((_e139 + 18f) / 70f), 0f, 1f);
        let _e143 = run;
        tail = clamp(((_e143 - 152f) / 203f), 0f, 1f);
        let _e147 = rise;
        let _e148 = rise;
        let _e150 = rise;
        lead = ((_e147 * _e148) * (3f - (2f * _e150)));
        let _e154 = tail;
        let _e155 = tail;
        let _e157 = tail;
        follow = (1f - ((_e154 * _e155) * (3f - (2f * _e157))));
        let _e164 = unnamed.uPassageHull.z;
        let _e165 = lead;
        let _e167 = follow;
        amplitude = ((_e164 * _e165) * _e167);
        let _e169 = a_2_shoulderProfileCoordinate;
        param_3_shoulderProfileAt = _e169;
        let _e170 = passageProfile((&param_3_shoulderProfileAt));
        profile_1 = _e170;
        let _e171 = amplitude;
        let _e173 = profile_1.y;
        let _e175 = width;
        slope = ((_e171 * _e173) / _e175);
        let _e177 = run;
        let _e180 = a_2_shoulderProfileCoordinate;
        edgeSlope = ((0.48f - (0.00066f * _e177)) + (0.042f * _e180));
        let _e185 = unnamed.uPassageHull.z;
        let _e186 = rise;
        let _e188 = rise;
        let _e191 = follow;
        let _e194 = lead;
        let _e196 = tail;
        let _e198 = tail;
        along = (_e185 * (((((6f * _e186) * (1f - _e188)) * _e191) / 70f) - ((((_e194 * 6f) * _e196) * (1f - _e198)) / 203f)));
        let _e204 = amplitude;
        let _e206 = profile_1.x;
        let _e209 = result_1.x;
        result_1.x = (_e209 + (_e204 * _e206));
        let _e212 = across;
        let _e214 = lateral;
        let _e216 = slope;
        let _e219 = unnamed.uPassageHull;
        let _e221 = slope;
        let _e222 = edgeSlope;
        let _e225 = profile_1.x;
        let _e226 = along;
        let _e231 = result_1;
        let _e233 = (_e231.yz + (((_e214 * sign(_e212)) * _e216) + (_e219.xy * ((_e221 * _e222) - (_e225 * _e226)))));
        result_1.y = _e233.x;
        result_1.z = _e233.y;
        let _e239 = result_1.w;
        let _e240 = amplitude;
        let _e242 = profile_1.x;
        let _e245 = width;
        result_1.w = max(_e239, ((_e240 * max(_e242, 0f)) / _e245));
    }
    frontIndex = 0i;
    loop {
        let _e249 = frontIndex;
        if (_e249 < 6i) {
            let _e251 = frontIndex;
            let _e254 = unnamed.uPassageFront[_e251];
            front = _e254;
            let _e255 = (*passageWorldXZ);
            let _e256 = front;
            d_frontRelativeXZ = (_e255 - _e256.xy);
            let _e260 = front.z;
            let _e261 = (*age_1_passageSampleAge);
            radius = (_e260 - (17.5f * _e261));
            let _e264 = radius;
            width_1 = (24f + (0.014f * _e264));
            let _e267 = d_frontRelativeXZ;
            let _e268 = d_frontRelativeXZ;
            dist = sqrt((dot(_e267, _e268) + 16f));
            let _e272 = dist;
            let _e273 = radius;
            let _e275 = width_1;
            a_3_frontProfileCoordinate = ((_e272 - _e273) / _e275);
            let _e277 = radius;
            let _e279 = a_3_frontProfileCoordinate;
            let _e282 = a_3_frontProfileCoordinate;
            if (((_e277 <= 0f) || (_e279 > 1f)) || (_e282 < -3f)) {
                continue;
            }
            let _e285 = a_3_frontProfileCoordinate;
            param_4_detachedProfileAt = _e285;
            let _e286 = passageProfile((&param_4_detachedProfileAt));
            profile_2 = _e286;
            let _e287 = d_frontRelativeXZ;
            let _e288 = dist;
            radial = (_e287 / vec2(_e288));
            let _e291 = frontIndex;
            let _e294 = unnamed.uPassageAxis[_e291].value.xy;
            axis = _e294;
            let _e295 = radial;
            let _e296 = axis;
            facing = dot(_e295, _e296);
            let _e298 = facing;
            spread = (0.5f + (0.5f * _e298));
            let _e302 = front.w;
            let _e303 = spread;
            let _e305 = spread;
            amplitude_1 = (_e302 * (0.2f + ((0.8f * _e303) * _e305)));
            let _e309 = amplitude_1;
            let _e311 = profile_2.y;
            let _e313 = width_1;
            slope_1 = ((_e309 * _e311) / _e313);
            let _e315 = amplitude_1;
            let _e317 = profile_2.x;
            let _e320 = result_1.x;
            result_1.x = (_e320 + (_e315 * _e317));
            let _e323 = slope_1;
            let _e324 = radial;
            let _e327 = front.w;
            let _e329 = profile_2.x;
            let _e332 = spread;
            let _e334 = axis;
            let _e335 = facing;
            let _e336 = radial;
            let _e340 = dist;
            let _e344 = result_1;
            let _e346 = (_e344.yz + ((_e324 * _e323) + (((_e334 - (_e336 * _e335)) * (((_e327 * _e329) * 0.8f) * _e332)) / vec2(_e340))));
            result_1.y = _e346.x;
            result_1.z = _e346.y;
            let _e352 = result_1.w;
            let _e353 = amplitude_1;
            let _e355 = profile_2.x;
            let _e358 = width_1;
            result_1.w = max(_e352, ((_e353 * max(_e355, 0f)) / _e358));
            continue;
        } else {
            break;
        }
        continuing {
            let _e362 = frontIndex;
            frontIndex = (_e362 + 1i);
        }
    }
    let _e364 = result_1;
    return _e364;
}

fn boundSet(packetSineCosine: ptr<function, vec2<f32>>) -> f32 {
    let _e7 = unnamed.uSetBound;
    let _e9 = (*packetSineCosine).x;
    let _e11 = (*packetSineCosine).x;
    let _e14 = (*packetSineCosine).y;
    let _e16 = (*packetSineCosine).y;
    let _e21 = (*packetSineCosine).x;
    let _e24 = (*packetSineCosine).y;
    return (_e7 * ((0.82f * ((_e9 * _e11) - (_e14 * _e16))) - ((1.36f * _e21) * _e24)));
}

fn waveProfile(phaseSine: ptr<function, f32>, phaseCosine: ptr<function, f32>, shape: ptr<function, f32>) -> vec2<f32> {
    let _e6 = (*phaseSine);
    let _e7 = (*shape);
    let _e8 = (*phaseSine);
    let _e9 = (*phaseSine);
    let _e11 = (*phaseCosine);
    let _e12 = (*phaseCosine);
    let _e16 = (*phaseSine);
    let _e18 = (*phaseCosine);
    let _e23 = (*phaseCosine);
    let _e24 = (*shape);
    let _e25 = (*phaseSine);
    let _e27 = (*phaseCosine);
    let _e29 = (*phaseCosine);
    let _e30 = (*phaseCosine);
    let _e32 = (*phaseSine);
    let _e33 = (*phaseSine);
    return vec2<f32>((_e6 + (_e7 * ((0.82f * ((_e8 * _e9) - (_e11 * _e12))) - ((1.36f * _e16) * _e18)))), (_e23 + (_e24 * (((3.28f * _e25) * _e27) - (1.36f * ((_e29 * _e30) - (_e32 * _e33)))))));
}

fn inWindSet(waveBandIndex: ptr<function, i32>) -> bool {
    let _e3 = (*waveBandIndex);
    let _e5 = (*waveBandIndex);
    return ((_e3 >= 3i) && (_e5 < 12i));
}

// Use the original shared shore travel atlas and its ready/edge weighting.
fn shoreSwellControl(material: ptr<function, vec2<f32>>, axis_1_shoreSweepAxis: ptr<function, vec2<f32>>, incomingBandAmplitude: ptr<function, f32>) -> vec2<f32> {
    var layer: i32;
    var region: vec4<f32>;
    var d_1_localShoreXZ: vec2<f32>;
    var uv: vec2<f32>;
    var edge: f32;
    var field: vec3<f32>;
    var weight: f32;
    var phi_132_: bool;

    layer = 0i;
    loop {
        let _e28 = layer;
        if (_e28 < 2i) {
            let _e30 = layer;
            let _e33 = unnamed.uShoreRays[_e30];
            region = _e33;
            let _e34 = (*material);
            let _e35 = region;
            let _e39 = region.z;
            d_1_localShoreXZ = ((_e34 - _e35.xy) * _e39);
            let _e42 = region.w;
            let _e43 = (_e42 == 0f);
            phi_132_ = _e43;
            if !(_e43) {
                let _e45 = d_1_localShoreXZ;
                phi_132_ = any((abs(_e45) > vec2<f32>(0.67f, 0.67f)));
            }
            let _e50 = phi_132_;
            if _e50 {
                continue;
            }
            let _e51 = d_1_localShoreXZ;
            let _e52 = (*axis_1_shoreSweepAxis);
            let _e54 = d_1_localShoreXZ;
            let _e56 = (*axis_1_shoreSweepAxis).y;
            let _e58 = (*axis_1_shoreSweepAxis).x;
            uv = (vec2<f32>(dot(_e51, _e52), dot(_e54, vec2<f32>(_e56, -(_e58)))) + vec2(0.5f));
            let _e66 = uv.x;
            let _e70 = uv.y;
            edge = (0.5f - max(abs((_e66 - 0.5f)), abs((_e70 - 0.5f))));
            let _e75 = edge;
            if (_e75 <= 0.035f) {
                continue;
            }
            let _e77 = uv;
            let _e78 = layer;
            let _e82 = vec3<f32>(_e77.x, _e77.y, f32(_e78));
            let _e88 = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(_e82.x, _e82.y), i32(_e82.z), 0f);
            field = _e88.xyz;
            let _e91 = region.w;
            let _e92 = edge;
            weight = (_e91 * smoothstep(0.035f, 0.19f, _e92));
            let _e96 = field.x;
            let _e98 = field.y;
            let _e100 = field.z;
            let _e101 = (*incomingBandAmplitude);
            let _e107 = weight;
            return (vec2<f32>(_e96, (min(_e98, (_e100 / max(0.00001f, _e101))) - 1f)) * _e107);
        } else {
            break;
        }
        continuing {
            let _e109 = layer;
            layer = (_e109 + 1i);
        }
    }
    return vec2<f32>(0f, 0f);
}

fn shoreSwell(shoreSampleXZ: ptr<function, vec2<f32>>, age_2_shoreSampleAge: ptr<function, f32>, shoreWeight: ptr<function, f32>, harmonic: ptr<function, f32>) -> vec3<f32> {
    var w: vec4<f32>;
    var leadingBandDetail: vec4<f32>;
    var shorePhaseAndGain: vec2<f32>;
    var param_5_shoreMaterialAt: vec2<f32>;
    var param_6_shoreIncomingAxis: vec2<f32>;
    var param_7_shoreAmplitude: f32;
    var phase_1: f32;
    var moved: f32;
    var shape_1: f32;
    var correction: f32;
    var param_8_refractedPhaseSine: f32;
    var refractedPhaseCosine: f32;
    var param_10_refractedBandShape: f32;
    var param_11_originalPhaseSine: f32;
    var param_12_originalPhaseCosine: f32;
    var param_13_originalBandShape: f32;

    let _e32 = unnamed.uW[0i];
    w = _e32;
    let _e35 = unnamed.uW2_[0i];
    leadingBandDetail = _e35;
    let _e36 = (*shoreSampleXZ);
    param_5_shoreMaterialAt = _e36;
    let _e37 = w;
    param_6_shoreIncomingAxis = _e37.xy;
    let _e40 = w.w;
    param_7_shoreAmplitude = _e40;
    let _e41 = shoreSwellControl((&param_5_shoreMaterialAt), (&param_6_shoreIncomingAxis), (&param_7_shoreAmplitude));
    shorePhaseAndGain = _e41;
    let _e42 = shorePhaseAndGain;
    if all((_e42 == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let _e46 = w.z;
    let _e47 = w;
    let _e49 = (*shoreSampleXZ);
    let _e53 = leadingBandDetail.z;
    let _e56 = w.z;
    let _e59 = (*age_2_shoreSampleAge);
    phase_1 = (((_e46 * dot(_e47.xy, _e49)) + _e53) + (sqrt((9.81f * _e56)) * _e59));
    let _e62 = phase_1;
    let _e64 = shorePhaseAndGain.x;
    moved = (_e62 + _e64);
    let _e67 = leadingBandDetail.y;
    let _e68 = (*harmonic);
    shape_1 = (_e67 * _e68);
    let _e71 = shorePhaseAndGain.y;
    let _e73 = moved;
    let _e75 = moved;
    param_8_refractedPhaseSine = sin(_e73);
    refractedPhaseCosine = cos(_e75);
    let _e77 = shape_1;
    param_10_refractedBandShape = _e77;
    let _e78 = waveProfile((&param_8_refractedPhaseSine), (&refractedPhaseCosine), (&param_10_refractedBandShape));
    let _e81 = phase_1;
    let _e83 = phase_1;
    param_11_originalPhaseSine = sin(_e81);
    param_12_originalPhaseCosine = cos(_e83);
    let _e85 = shape_1;
    param_13_originalBandShape = _e85;
    let _e86 = waveProfile((&param_11_originalPhaseSine), (&param_12_originalPhaseCosine), (&param_13_originalBandShape));
    correction = (((1f + _e71) * _e78.x) - _e86.x);
    let _e89 = shorePhaseAndGain;
    let _e91 = w.w;
    let _e92 = (*shoreWeight);
    let _e94 = correction;
    return vec3<f32>(_e89.x, _e89.y, ((_e91 * _e92) * _e94));
}

// Reproduce the near-ocean attachment and the original wavelength cutoffs; this is a visual sheet, not new buoyancy.
//!include shoaling.wgsl

fn breakerRoot(q_1_attachmentXZ: ptr<function, vec2<f32>>, attachmentSampleAge: ptr<function, f32>, spacing: ptr<function, f32>) -> vec3<f32> {
    var attachmentPosition: vec3<f32>;
    var swellLength: f32;
    var anchorShoreXZ: vec2<f32>;
    var param_15_anchorShoreAge: f32;
    var param_16_anchorShoreWeight: f32;
    var param_17_anchorShoreHarmonic: f32;
    var packet: vec2<f32>;
    var attachmentBandIndex: i32;
    var bandWave: vec4<f32>;
    var bandDetail: vec4<f32>;
    var phase_2: f32;
    var s_2_wavePhaseSine: f32;
    var c_1_wavePhaseCosine: f32;
    var a_4_filteredBandAmplitude: f32;
    var harmonic_1: f32;
    var param_18_windClassificationIndex: i32;
    var param_19_attachmentPhaseSine: f32;
    var param_20_attachmentPhaseCosine: f32;
    var param_21_attachmentBandShape: f32;
    var param_22_boundWavePacket: vec2<f32>;
    var param_23_passageAttachmentXZ: vec2<f32>;
    var passageAttachmentAge: f32;
    var phi_949_missingSurgeTerm: bool;

    let _e41 = (*q_1_attachmentXZ).x;
    let _e43 = (*q_1_attachmentXZ).y;
    attachmentPosition = vec3<f32>(_e41, 0f, _e43);
    let _e48 = unnamed.uW2_[0i][3u];
    swellLength = _e48;
    let _e49 = (*spacing);
    let _e51 = (*spacing);
    let _e53 = swellLength;
    let _e55 = (*spacing);
    let _e57 = (*spacing);
    let _e59 = swellLength;
    let _e61 = (*q_1_attachmentXZ);
    anchorShoreXZ = _e61;
    let _e62 = (*attachmentSampleAge);
    param_15_anchorShoreAge = _e62;
    param_16_anchorShoreWeight = smoothstep((2.5f * _e49), (5f * _e51), _e53);
    param_17_anchorShoreHarmonic = smoothstep((5f * _e55), (10f * _e57), _e59);
    let _e63 = shoreSwell((&anchorShoreXZ), (&param_15_anchorShoreAge), (&param_16_anchorShoreWeight), (&param_17_anchorShoreHarmonic));
    let _e66 = attachmentPosition.y;
    attachmentPosition.y = (_e66 + _e63.z);
    packet = vec2<f32>(0f, 0f);
    attachmentBandIndex = 0i;
    loop {
        let _e69 = attachmentBandIndex;
        if (_e69 < 17i) {
            let _e71 = attachmentBandIndex;
            let _e74 = unnamed.uW[_e71];
            bandWave = _e74;
            let _e75 = attachmentBandIndex;
            let _e78 = unnamed.uW2_[_e75];
            bandDetail = _e78;
            let _e79 = attachmentBandIndex;
            let _e80 = (_e79 == 16i);
            phi_949_missingSurgeTerm = _e80;
            if _e80 {
                let _e82 = bandWave.w;
                phi_949_missingSurgeTerm = (_e82 == 0f);
            }
            let _e85 = phi_949_missingSurgeTerm;
            if _e85 {
                break;
            }
            let _e87 = bandDetail.w;
            let _e88 = (*spacing);
            if (_e87 <= (2.5f * _e88)) {
                continue;
            }
            let _e92 = bandWave.z;
            let _e93 = bandWave;
            let _e95 = (*q_1_attachmentXZ);
            let _e99 = bandDetail.z;
            let _e102 = bandWave.z;
            let _e105 = (*attachmentSampleAge);
            phase_2 = (((_e92 * dot(_e93.xy, _e95)) + _e99) + (sqrt((9.81f * _e102)) * _e105));
            let _e108 = phase_2;
            s_2_wavePhaseSine = sin(_e108);
            let _e110 = phase_2;
            c_1_wavePhaseCosine = cos(_e110);
            let _e113 = bandWave.w;
            let _e114 = (*spacing);
            let _e116 = (*spacing);
            let _e119 = bandDetail.w;
            a_4_filteredBandAmplitude = (_e113 * smoothstep((2.5f * _e114), (5f * _e116), _e119));
            let _e122 = (*spacing);
            let _e124 = (*spacing);
            let _e127 = bandDetail.w;
            harmonic_1 = smoothstep((5f * _e122), (10f * _e124), _e127);
            let _e129 = attachmentBandIndex;
            param_18_windClassificationIndex = _e129;
            let _e130 = inWindSet((&param_18_windClassificationIndex));
            if _e130 {
                let _e131 = a_4_filteredBandAmplitude;
                let _e132 = harmonic_1;
                let _e134 = s_2_wavePhaseSine;
                let _e135 = c_1_wavePhaseCosine;
                let _e138 = packet;
                packet = (_e138 + (vec2<f32>(_e134, _e135) * (_e131 * _e132)));
            }
            let _e141 = bandDetail.x;
            let _e142 = a_4_filteredBandAmplitude;
            let _e144 = c_1_wavePhaseCosine;
            let _e146 = bandWave;
            let _e149 = attachmentPosition;
            let _e151 = (_e149.xz + (_e146.xy * ((_e141 * _e142) * _e144)));
            attachmentPosition.x = _e151.x;
            attachmentPosition.z = _e151.y;
            let _e156 = a_4_filteredBandAmplitude;
            let _e158 = bandDetail.y;
            let _e159 = harmonic_1;
            let _e161 = s_2_wavePhaseSine;
            param_19_attachmentPhaseSine = _e161;
            let _e162 = c_1_wavePhaseCosine;
            param_20_attachmentPhaseCosine = _e162;
            param_21_attachmentBandShape = (_e158 * _e159);
            let _e163 = waveProfile((&param_19_attachmentPhaseSine), (&param_20_attachmentPhaseCosine), (&param_21_attachmentBandShape));
            let _e167 = attachmentPosition.y;
            attachmentPosition.y = (_e167 + (_e156 * _e163.x));
            continue;
        } else {
            break;
        }
        continuing {
            let _e170 = attachmentBandIndex;
            attachmentBandIndex = (_e170 + 1i);
        }
    }
    let _e172 = packet;
    param_22_boundWavePacket = _e172;
    let _e173 = boundSet((&param_22_boundWavePacket));
    let _e174 = attachmentPosition;
    param_23_passageAttachmentXZ = _e174.xz;
    let _e176 = (*attachmentSampleAge);
    passageAttachmentAge = _e176;
    let _e177 = passageSwell((&param_23_passageAttachmentXZ), (&passageAttachmentAge));
    let _e181 = attachmentPosition.y;
    attachmentPosition.y = (_e181 + (_e173 + _e177.x));
    let keep = shoalKeep(attachmentPosition.y, coastDepth(*q_1_attachmentXZ));
    let still = vec3<f32>((*q_1_attachmentXZ).x, 0f, (*q_1_attachmentXZ).y);
    return mix(still, attachmentPosition, keep);
}

// Curve each crest section around the same uncurved centre used by the CPU event bounds.
fn crestSection(crest: ptr<function, vec4<f32>>, motion: ptr<function, vec4<f32>>, crestSpanCoordinate: ptr<function, f32>) -> vec2<f32> {
    var axis_2: vec2<f32>;
    var tangent: vec2<f32>;
    var meander: f32;

    let _e15 = (*motion);
    axis_2 = _e15.xy;
    let _e18 = axis_2.y;
    let _e20 = axis_2.x;
    tangent = vec2<f32>(_e18, -(_e20));
    let _e23 = (*crestSpanCoordinate);
    let _e25 = (*motion).w;
    let _e30 = (*crestSpanCoordinate);
    meander = ((0.58f * sin((6.2831855f * (_e23 + _e25)))) * sin((3.1415927f * _e30)));
    let _e34 = (*crest);
    let _e36 = tangent;
    let _e37 = (*crestSpanCoordinate);
    let _e41 = (*crest).z;
    let _e45 = axis_2;
    let _e46 = meander;
    return ((_e34.xy + (_e36 * (((2f * _e37) - 1f) * _e41))) + (_e45 * _e46));
}

// Local peel phase can reverse along the crest; neighbouring sections fold and land at different times.
fn crestPeelTime(peelSpanCoordinate: ptr<function, f32>, seed: ptr<function, f32>) -> f32 {
    var peel: f32;

    let _e10 = (*peelSpanCoordinate);
    let _e11 = (*peelSpanCoordinate);
    let _e13 = (*seed);
    peel = mix(_e10, (1f - _e11), step(0.69f, _e13));
    let _e16 = peel;
    let _e19 = (*peelSpanCoordinate);
    let _e21 = (*seed);
    return ((0.2f + (0.89f * _e16)) + (0.11f * sin(((12f * _e19) + (_e21 * 6.2832f)))));
}

fn buildLipPatch() {
    var crest_1_crestData: vec4<f32>;
    var motion_1_crestMotion: vec4<f32>;
    var axis_3_travelAxis: vec2<f32>;
    var spanCoordinate: f32;
    var sheetCoordinate: f32;
    var sectionSeed: f32;
    var sectionAge: f32;
    var param_25_peelAtCoordinate: f32;
    var param_26_peelWithSeed: f32;
    var foam: f32;
    var sinceLanding: f32;
    var materialPoint: vec2<f32>;
    var param_27_sectionCrest: vec4<f32>;
    var param_28_sectionMotion: vec4<f32>;
    var param_29_sectionAtSpan: f32;
    var relativeOceanCenter: vec2<f32>;
    var range: f32;
    var radialRingSpacing: f32;
    var spacing_1_surfaceLodSpacing: f32;
    var root: vec3<f32>;
    var param_30_rootMaterialPoint: vec2<f32>;
    var param_31_rootAtPresent: f32;
    var param_32_rootLodSpacing: f32;
    var life: f32;
    var waterline: f32;
    var crestLift: f32;
    var param_33_crestTaperAtSpan: f32;
    var fold: f32;
    var angle: f32;
    var height: f32;
    var forward: f32;
    var lift: f32;
    var submerge: f32;
    var wash: f32;
    var param_34_washTaperAtSpan: f32;

    let _e81 = gl_InstanceIndex_1;
    let _e84 = unnamed.uCrest[_e81];
    crest_1_crestData = _e84;
    let _e85 = gl_InstanceIndex_1;
    let _e88 = unnamed.uMotion[_e85];
    motion_1_crestMotion = _e88;
    let _e89 = motion_1_crestMotion;
    axis_3_travelAxis = _e89.xy;
    let _e92 = aPatch_1.x;
    spanCoordinate = _e92;
    let _e94 = aPatch_1.y;
    sheetCoordinate = _e94;
    let _e96 = motion_1_crestMotion.w;
    sectionSeed = _e96;
    let _e98 = crest_1_crestData.w;
    let _e99 = spanCoordinate;
    param_25_peelAtCoordinate = _e99;
    let _e100 = sectionSeed;
    param_26_peelWithSeed = _e100;
    let _e101 = crestPeelTime((&param_25_peelAtCoordinate), (&param_26_peelWithSeed));
    sectionAge = (_e98 - _e101);
    // After landing, whitewater follows water transport rather than crest phase speed.
    let _e103 = sectionAge;
    foam = smoothstep(0.84f, 1.13f, _e103);
    let _e105 = sectionAge;
    sinceLanding = max(0f, (_e105 - 0.94f));
    let _e108 = crest_1_crestData;
    param_27_sectionCrest = _e108;
    let _e109 = motion_1_crestMotion;
    param_28_sectionMotion = _e109;
    let _e110 = spanCoordinate;
    param_29_sectionAtSpan = _e110;
    let _e111 = crestSection((&param_27_sectionCrest), (&param_28_sectionMotion), (&param_29_sectionAtSpan));
    let _e112 = axis_3_travelAxis;
    let _e113 = foam;
    let _e114 = sheetCoordinate;
    let _e119 = unnamed.uCrestSpeed;
    let _e120 = sinceLanding;
    let _e123 = sinceLanding;
    materialPoint = (_e111 + (_e112 * (((_e113 * (0.75f + (1.3f * _e114))) - (_e119 * _e120)) + (0.59f * _e123))));
    // Radius relative to the ocean grid selects the same radial/angular spacing used by the base surface.
    let _e128 = materialPoint;
    let _e130 = unnamed.uOceanCenter;
    relativeOceanCenter = (_e128 - _e130);
    let _e132 = relativeOceanCenter;
    range = length(_e132);
    let _e134 = range;
    let _e136 = range;
    radialRingSpacing = mix(0.4f, (0.032882012f * _e134), smoothstep(26f, 27f, _e136));
    let _e139 = radialRingSpacing;
    let _e141 = unnamed.uAngularPitch;
    let _e142 = range;
    spacing_1_surfaceLodSpacing = max(_e139, (_e141 * _e142));
    let _e145 = materialPoint;
    param_30_rootMaterialPoint = _e145;
    param_31_rootAtPresent = 0f;
    let _e146 = spacing_1_surfaceLodSpacing;
    param_32_rootLodSpacing = _e146;
    let _e147 = breakerRoot((&param_30_rootMaterialPoint), (&param_31_rootAtPresent), (&param_32_rootLodSpacing));
    root = _e147;
    let _e148 = relativeOceanCenter;
    let _e149 = relativeOceanCenter;
    let _e153 = root.y;
    root.y = (_e153 - (dot(_e148, _e149) * 0.00000007848f));
    // Grow the local sheet, curl its leading edge, and fold it back to the waterline.
    let _e156 = sectionAge;
    let _e158 = sectionAge;
    life = (smoothstep(0f, 0.42f, _e156) * (1f - smoothstep(1.05f, 1.56f, _e158)));
    let _e163 = root.y;
    waterline = smoothstep(0.17f, 1.29f, _e163);
    let _e166 = motion_1_crestMotion.z;
    let _e167 = life;
    let _e169 = spanCoordinate;
    param_33_crestTaperAtSpan = _e169;
    let _e170 = crestTaper((&param_33_crestTaperAtSpan));
    let _e172 = waterline;
    crestLift = (((_e166 * _e167) * _e170) * _e172);
    let _e174 = sectionAge;
    fold = smoothstep(0.25f, 0.93f, _e174);
    let _e176 = sheetCoordinate;
    let _e177 = fold;
    angle = (_e176 * mix(2.03f, 3.78f, _e177));
    let _e180 = sectionSeed;
    let _e183 = crestLift;
    height = ((0.6f + (0.57f * _e180)) * _e183);
    let _e185 = height;
    let _e186 = angle;
    let _e190 = sheetCoordinate;
    let _e194 = height;
    let _e196 = sheetCoordinate;
    let _e198 = sheetCoordinate;
    let _e200 = fold;
    forward = ((_e185 * ((0.59f * (1f - cos(_e186))) + (0.45f * _e190))) + ((((0.2f * _e194) * _e196) * _e198) * _e200));
    let _e203 = height;
    let _e204 = angle;
    let _e207 = sheetCoordinate;
    lift = (_e203 * ((0.96f * sin(_e204)) + (0.74f * _e207)));
    // A submerged sliver seals the join between coarse base vertices.
    let _e211 = range;
    submerge = mix(0.32f, 0.64f, smoothstep(34f, 118f, _e211));
    let _e214 = axis_3_travelAxis;
    let _e215 = forward;
    let _e217 = foam;
    let _e220 = root;
    let _e222 = (_e220.xz + ((_e214 * _e215) * (1f - _e217)));
    root.x = _e222.x;
    root.z = _e222.y;
    let _e227 = lift;
    let _e228 = submerge;
    let _e230 = foam;
    let _e233 = root.y;
    root.y = (_e233 + mix((_e227 - _e228), 0.045f, _e230));
    let _e236 = aPatch_1;
    vPatch = _e236;
    let _e237 = root;
    vWorld = _e237;
    let _e239 = motion_1_crestMotion.z;
    let _e240 = foam;
    let _e242 = spanCoordinate;
    param_34_washTaperAtSpan = _e242;
    let _e243 = crestTaper((&param_34_washTaperAtSpan));
    let _e245 = sectionAge;
    wash = (((_e239 * _e240) * _e243) * (1f - smoothstep(1.18f, 1.53f, _e245)));
    let _e249 = crestLift;
    let _e250 = foam;
    let _e253 = sectionAge;
    let _e254 = sectionSeed;
    let _e255 = wash;
    vEvent = vec4<f32>((_e249 * (1f - _e250)), _e253, _e254, _e255);
    let _e258 = unnamed.uVP;
    let _e259 = root;
    unnamed_1.gl_Position = (_e258 * vec4<f32>(_e259.x, _e259.y, _e259.z, 1f));
    return;
}

@vertex 
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @location(0) aPatch: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    aPatch_1 = aPatch;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    buildLipPatch();
    // Match the translated offscreen Y orientation and GL-to-WebGPU clip depth.
    let _e14 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e14);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e16 = vPatch;
    let _e17 = vWorld;
    let _e18 = vEvent;
    let _e19 = unnamed_1.gl_Position;
    return VertexOutput(_e16, _e17, _e18, _e19);
}
