// Hand-maintained since the lit rain of the prologue (Issue #322). Translated from WebGL2 baseline 5d56a38, program "rain" (vert);
// tools/webgpu/translate.cjs no longer writes it. Clip Z mapped from -w..w to 0..w; uPassageAxis padded to a 16-byte stride.
// Besides sky and lightning, each drop catches the boat lantern and the nearest lighthouse beam, brightest when it lies
// between the eye and the light (forward scattering).
// A future rewrite must keep the lantern and beacon blocks; compare it on the prologue (?practice=prologue&scene=rain-lighthouse)
// at night with the lantern lit, since the daytime calm and storm scenes never reach them.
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
    uTide: f32,
    uStrike: vec4<f32>,
    uVP: mat4x4<f32>,
    uCamPos: vec3<f32>,
    uT: f32,
    uCount: f32,
    uFocal: f32,
    uRain: f32,
    uWindV: vec2<f32>,
    uTravel: vec2<f32>,
    uViewport: vec2<f32>,
    uRainKey: vec3<f32>,
    uRainDirect: vec3<f32>,
    uShelterFromWorld: mat4x4<f32>,
    uSheltered: f32,
    uCampAxes: vec4<f32>,
    uCampBounds: vec4<f32>,
    uCampOrigin: vec2<f32>,
    uCampHeights: vec2<f32>,
    uLantern: vec4<f32>,
    uBeacon: vec4<f32>,
    uBeaconTurn: vec2<f32>,
    uSnow: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) member: vec2<f32>,
    @location(3) member_1: f32,
    @location(4) member_2: f32,
    @location(2) member_3: f32,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) @interpolate(flat) member_4: vec3<f32>,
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
var<private> vDrop: vec2<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> vBead: f32;
var<private> vFlash: f32;
var<private> vA: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vRainLight: vec3<f32>;

fn lightningIrradiance_u0028_vf3_u003b(delta: ptr<function, vec3<f32>>) -> f32 {
    let _e7 = unnamed.uStrike.w;
    let _e8 = (*delta);
    let _e9 = (*delta);
    return (_e7 / (1f + (dot(_e8, _e9) * 0.00000625f)));
}

fn lightningDelta_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    let _e3 = unnamed.uStrike;
    let _e5 = (*p);
    return (_e3.xyz - _e5);
}

fn rainHash_u0028_u1_u003b(v: ptr<function, u32>) -> u32 {
    let _e5 = (*v);
    let _e8 = (*v);
    (*v) = (_e8 ^ (_e5 >> bitcast<u32>(16u)));
    let _e10 = (*v);
    (*v) = (_e10 * 2146121005u);
    let _e12 = (*v);
    let _e15 = (*v);
    (*v) = (_e15 ^ (_e12 >> bitcast<u32>(15u)));
    let _e17 = (*v);
    (*v) = (_e17 * 2221713035u);
    let _e19 = (*v);
    let _e20 = (*v);
    return (_e19 ^ (_e20 >> bitcast<u32>(16u)));
}

fn passageProfile_u0028_f1_u003b(a: ptr<function, f32>) -> vec2<f32> {
    var b: f32;
    var lip: f32;
    var lee: f32;

    let _e11 = (*a);
    b = ((_e11 + 1.35f) * 0.64f);
    let _e14 = (*a);
    let _e15 = (*a);
    lip = max(0f, (1f - (_e14 * _e15)));
    let _e19 = b;
    let _e20 = b;
    lee = max(0f, (1f - (_e19 * _e20)));
    let _e24 = lip;
    let _e25 = lip;
    let _e27 = lip;
    let _e29 = lee;
    let _e31 = lee;
    let _e33 = lee;
    let _e36 = b;
    let _e38 = lee;
    let _e40 = lee;
    let _e42 = (*a);
    let _e43 = lip;
    let _e45 = lip;
    return vec2<f32>((((_e24 * _e25) * _e27) - (((0.59f * _e29) * _e31) * _e33)), (6f * ((((0.3776f * _e36) * _e38) * _e40) - ((_e42 * _e43) * _e45))));
}

fn stormSwell_u0028_vf2_u003b_f1_u003b(p_1: ptr<function, vec2<f32>>, age: ptr<function, f32>) -> vec4<f32> {
    var result: vec4<f32>;
    var i: i32;
    var train: vec4<f32>;
    var phase: f32;
    var a_1: f32;
    var profile: vec2<f32>;
    var param: f32;

    result = vec4<f32>(0f, 0f, 0f, 0f);
    i = 0i;
    loop {
        let _e25 = i;
        if (_e25 < 2i) {
            let _e27 = i;
            let _e30 = unnamed.uStormSwell[_e27];
            train = _e30;
            let _e32 = train.w;
            if (_e32 <= 0f) {
                continue;
            }
            let _e34 = (*p_1);
            let _e35 = train;
            let _e39 = train.z;
            let _e41 = (*age);
            let _e44 = (((dot(_e34, _e35.xy) + _e39) + (11.6f * _e41)) + 108f);
            phase = ((_e44 - (floor((_e44 / 216f)) * 216f)) - 108f);
            let _e50 = phase;
            a_1 = (_e50 / 14f);
            let _e52 = a_1;
            let _e54 = a_1;
            if ((_e52 > 1f) || (_e54 < -3f)) {
                continue;
            }
            let _e57 = a_1;
            param = _e57;
            let _e58 = passageProfile_u0028_f1_u003b((&param));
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
            let _e90 = i;
            i = (_e90 + 1i);
        }
    }
    let _e92 = result;
    return _e92;
}

fn passageSwell_u0028_vf2_u003b_f1_u003b(p_2: ptr<function, vec2<f32>>, age_1: ptr<function, f32>) -> vec4<f32> {
    var result_1: vec4<f32>;
    var param_1: vec2<f32>;
    var param_2: f32;
    var fromBody: vec2<f32>;
    var lateral: vec2<f32>;
    var run: f32;
    var across: f32;
    var span: f32;
    var width: f32;
    var a_2: f32;
    var rise: f32;
    var tail: f32;
    var lead: f32;
    var follow: f32;
    var amplitude: f32;
    var profile_1: vec2<f32>;
    var param_3: f32;
    var slope: f32;
    var edgeSlope: f32;
    var along: f32;
    var i_1: i32;
    var front: vec4<f32>;
    var d: vec2<f32>;
    var radius: f32;
    var width_1: f32;
    var dist: f32;
    var a_3: f32;
    var profile_2: vec2<f32>;
    var param_4: f32;
    var radial: vec2<f32>;
    var axis: vec2<f32>;
    var facing: f32;
    var spread: f32;
    var amplitude_1: f32;
    var slope_1: f32;
    var phi_386_: bool;
    var phi_430_: bool;

    let _e73 = (*p_2);
    param_1 = _e73;
    let _e74 = (*age_1);
    param_2 = _e74;
    let _e75 = stormSwell_u0028_vf2_u003b_f1_u003b((&param_1), (&param_2));
    result_1 = _e75;
    let _e78 = unnamed.uPassageWater.z;
    let _e79 = (_e78 <= 0f);
    phi_386_ = _e79;
    if !(_e79) {
        let _e81 = (*p_2);
        let _e83 = unnamed.uPassageWater;
        phi_386_ = any((abs((_e81 - _e83.xy)) > vec2<f32>(2100f, 2100f)));
    }
    let _e90 = phi_386_;
    if _e90 {
        let _e91 = result_1;
        return _e91;
    }
    let _e92 = (*p_2);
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
    phi_430_ = _e118;
    if _e118 {
        let _e119 = across;
        phi_430_ = (abs(_e119) < 245f);
    }
    let _e123 = phi_430_;
    if _e123 {
        let _e124 = run;
        let _e125 = run;
        span = (65f + (_e124 * (0.48f - (0.00033f * _e125))));
        let _e130 = run;
        width = (15f + (0.042f * _e130));
        let _e133 = across;
        let _e135 = span;
        let _e137 = width;
        a_2 = ((abs(_e133) - _e135) / _e137);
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
        let _e169 = a_2;
        param_3 = _e169;
        let _e170 = passageProfile_u0028_f1_u003b((&param_3));
        profile_1 = _e170;
        let _e171 = amplitude;
        let _e173 = profile_1.y;
        let _e175 = width;
        slope = ((_e171 * _e173) / _e175);
        let _e177 = run;
        let _e180 = a_2;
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
    i_1 = 0i;
    loop {
        let _e249 = i_1;
        if (_e249 < 6i) {
            let _e251 = i_1;
            let _e254 = unnamed.uPassageFront[_e251];
            front = _e254;
            let _e255 = (*p_2);
            let _e256 = front;
            d = (_e255 - _e256.xy);
            let _e260 = front.z;
            let _e261 = (*age_1);
            radius = (_e260 - (17.5f * _e261));
            let _e264 = radius;
            width_1 = (24f + (0.014f * _e264));
            let _e267 = d;
            let _e268 = d;
            dist = sqrt((dot(_e267, _e268) + 16f));
            let _e272 = dist;
            let _e273 = radius;
            let _e275 = width_1;
            a_3 = ((_e272 - _e273) / _e275);
            let _e277 = radius;
            let _e279 = a_3;
            let _e282 = a_3;
            if (((_e277 <= 0f) || (_e279 > 1f)) || (_e282 < -3f)) {
                continue;
            }
            let _e285 = a_3;
            param_4 = _e285;
            let _e286 = passageProfile_u0028_f1_u003b((&param_4));
            profile_2 = _e286;
            let _e287 = d;
            let _e288 = dist;
            radial = (_e287 / vec2(_e288));
            let _e291 = i_1;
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
            let _e362 = i_1;
            i_1 = (_e362 + 1i);
        }
    }
    let _e364 = result_1;
    return _e364;
}

fn boundSet_u0028_vf2_u003b(sc: ptr<function, vec2<f32>>) -> f32 {
    let _e7 = unnamed.uSetBound;
    let _e9 = (*sc).x;
    let _e11 = (*sc).x;
    let _e14 = (*sc).y;
    let _e16 = (*sc).y;
    let _e21 = (*sc).x;
    let _e24 = (*sc).y;
    return (_e7 * ((0.82f * ((_e9 * _e11) - (_e14 * _e16))) - ((1.36f * _e21) * _e24)));
}

fn waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b(s: ptr<function, f32>, c: ptr<function, f32>, shape: ptr<function, f32>) -> vec2<f32> {
    let _e6 = (*s);
    let _e7 = (*shape);
    let _e8 = (*s);
    let _e9 = (*s);
    let _e11 = (*c);
    let _e12 = (*c);
    let _e16 = (*s);
    let _e18 = (*c);
    let _e23 = (*c);
    let _e24 = (*shape);
    let _e25 = (*s);
    let _e27 = (*c);
    let _e29 = (*c);
    let _e30 = (*c);
    let _e32 = (*s);
    let _e33 = (*s);
    return vec2<f32>((_e6 + (_e7 * ((0.82f * ((_e8 * _e9) - (_e11 * _e12))) - ((1.36f * _e16) * _e18)))), (_e23 + (_e24 * (((3.28f * _e25) * _e27) - (1.36f * ((_e29 * _e30) - (_e32 * _e33)))))));
}

fn inWindSet_u0028_i1_u003b(i_2: ptr<function, i32>) -> bool {
    let _e3 = (*i_2);
    let _e5 = (*i_2);
    return ((_e3 >= 3i) && (_e5 < 12i));
}

fn shoreSwellControl_u0028_vf2_u003b_vf2_u003b_f1_u003b(material: ptr<function, vec2<f32>>, axis_1: ptr<function, vec2<f32>>, amplitude_2: ptr<function, f32>) -> vec2<f32> {
    var layer: i32;
    var region: vec4<f32>;
    var d_1: vec2<f32>;
    var uv: vec2<f32>;
    var edge: f32;
    var field: vec3<f32>;
    var weight: f32;
    var phi_138_: bool;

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
            d_1 = ((_e34 - _e35.xy) * _e39);
            let _e42 = region.w;
            let _e43 = (_e42 == 0f);
            phi_138_ = _e43;
            if !(_e43) {
                let _e45 = d_1;
                phi_138_ = any((abs(_e45) > vec2<f32>(0.67f, 0.67f)));
            }
            let _e50 = phi_138_;
            if _e50 {
                continue;
            }
            let _e51 = d_1;
            let _e52 = (*axis_1);
            let _e54 = d_1;
            let _e56 = (*axis_1).y;
            let _e58 = (*axis_1).x;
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
            let _e101 = (*amplitude_2);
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

fn shoreSwell_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b(q: ptr<function, vec2<f32>>, age_2: ptr<function, f32>, lod: ptr<function, f32>, harmonic: ptr<function, f32>) -> vec3<f32> {
    var w: vec4<f32>;
    var b_1: vec4<f32>;
    var field_1: vec2<f32>;
    var param_5: vec2<f32>;
    var param_6: vec2<f32>;
    var param_7: f32;
    var phase_1: f32;
    var moved: f32;
    var shape_1: f32;
    var correction: f32;
    var param_8: f32;
    var param_9: f32;
    var param_10: f32;
    var param_11: f32;
    var param_12: f32;
    var param_13: f32;

    let _e32 = unnamed.uW[0i];
    w = _e32;
    let _e35 = unnamed.uW2_[0i];
    b_1 = _e35;
    let _e36 = (*q);
    param_5 = _e36;
    let _e37 = w;
    param_6 = _e37.xy;
    let _e40 = w.w;
    param_7 = _e40;
    let _e41 = shoreSwellControl_u0028_vf2_u003b_vf2_u003b_f1_u003b((&param_5), (&param_6), (&param_7));
    field_1 = _e41;
    let _e42 = field_1;
    if all((_e42 == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let _e46 = w.z;
    let _e47 = w;
    let _e49 = (*q);
    let _e53 = b_1.z;
    let _e56 = w.z;
    let _e59 = (*age_2);
    phase_1 = (((_e46 * dot(_e47.xy, _e49)) + _e53) + (sqrt((9.81f * _e56)) * _e59));
    let _e62 = phase_1;
    let _e64 = field_1.x;
    moved = (_e62 + _e64);
    let _e67 = b_1.y;
    let _e68 = (*harmonic);
    shape_1 = (_e67 * _e68);
    let _e71 = field_1.y;
    let _e73 = moved;
    let _e75 = moved;
    param_8 = sin(_e73);
    param_9 = cos(_e75);
    let _e77 = shape_1;
    param_10 = _e77;
    let _e78 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_8), (&param_9), (&param_10));
    let _e81 = phase_1;
    let _e83 = phase_1;
    param_11 = sin(_e81);
    param_12 = cos(_e83);
    let _e85 = shape_1;
    param_13 = _e85;
    let _e86 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_11), (&param_12), (&param_13));
    correction = (((1f + _e71) * _e78.x) - _e86.x);
    let _e89 = field_1;
    let _e91 = w.w;
    let _e92 = (*lod);
    let _e94 = correction;
    return vec3<f32>(_e89.x, _e89.y, ((_e91 * _e92) * _e94));
}

//!include shoaling.wgsl

// The drawn sea above a resting point, lowered over shallow water as the mesh is.
fn nearWavePoint_u0028_vf2_u003b_f1_u003b(q_1: ptr<function, vec2<f32>>, age_3: ptr<function, f32>) -> vec3<f32> {
    var xz: vec2<f32>;
    var packet: vec2<f32>;
    var y: f32;
    var param_14: vec2<f32>;
    var param_15: f32;
    var param_16: f32;
    var param_17: f32;
    var i_3: i32;
    var w_1: vec4<f32>;
    var b_2: vec4<f32>;
    var th: f32;
    var s_1: f32;
    var c_1: f32;
    var a_4: f32;
    var param_18: i32;
    var shape_2: f32;
    var param_19: f32;
    var param_20: f32;
    var param_21: f32;
    var param_22: vec2<f32>;
    var param_23: vec2<f32>;
    var param_24: f32;
    var phi_938_: bool;

    let _e39 = (*q_1);
    xz = _e39;
    packet = vec2<f32>(0f, 0f);
    y = 0f;
    let _e43 = unnamed.uW2_[0i][3u];
    let _e48 = unnamed.uW2_[0i][3u];
    let _e50 = (*q_1);
    param_14 = _e50;
    let _e51 = (*age_3);
    param_15 = _e51;
    param_16 = smoothstep(1f, 2f, _e43);
    param_17 = smoothstep(2f, 4f, _e48);
    let _e52 = shoreSwell_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b((&param_14), (&param_15), (&param_16), (&param_17));
    let _e54 = y;
    y = (_e54 + _e52.z);
    i_3 = 0i;
    loop {
        let _e56 = i_3;
        if (_e56 < 17i) {
            let _e58 = i_3;
            let _e61 = unnamed.uW[_e58];
            w_1 = _e61;
            let _e62 = i_3;
            let _e65 = unnamed.uW2_[_e62];
            b_2 = _e65;
            let _e66 = i_3;
            let _e67 = (_e66 == 16i);
            phi_938_ = _e67;
            if _e67 {
                let _e69 = w_1.w;
                phi_938_ = (_e69 == 0f);
            }
            let _e72 = phi_938_;
            if _e72 {
                break;
            }
            let _e74 = w_1.z;
            let _e75 = w_1;
            let _e77 = (*q_1);
            let _e81 = b_2.z;
            let _e84 = w_1.z;
            let _e87 = (*age_3);
            th = (((_e74 * dot(_e75.xy, _e77)) + _e81) + (sqrt((9.81f * _e84)) * _e87));
            let _e90 = th;
            s_1 = sin(_e90);
            let _e92 = th;
            c_1 = cos(_e92);
            let _e95 = w_1.w;
            let _e97 = b_2.w;
            a_4 = (_e95 * smoothstep(1f, 2f, _e97));
            let _e100 = i_3;
            param_18 = _e100;
            let _e101 = inWindSet_u0028_i1_u003b((&param_18));
            if _e101 {
                let _e102 = a_4;
                let _e103 = s_1;
                let _e104 = c_1;
                let _e107 = packet;
                packet = (_e107 + (vec2<f32>(_e103, _e104) * _e102));
            }
            let _e110 = b_2.x;
            let _e111 = a_4;
            let _e113 = c_1;
            let _e115 = w_1;
            let _e118 = xz;
            xz = (_e118 + (_e115.xy * ((_e110 * _e111) * _e113)));
            let _e121 = b_2.y;
            let _e123 = b_2.w;
            shape_2 = (_e121 * smoothstep(2f, 4f, _e123));
            let _e126 = a_4;
            let _e127 = s_1;
            param_19 = _e127;
            let _e128 = c_1;
            param_20 = _e128;
            let _e129 = shape_2;
            param_21 = _e129;
            let _e130 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_19), (&param_20), (&param_21));
            let _e133 = y;
            y = (_e133 + (_e126 * _e130.x));
            continue;
        } else {
            break;
        }
        continuing {
            let _e135 = i_3;
            i_3 = (_e135 + 1i);
        }
    }
    let _e138 = xz.x;
    let _e139 = y;
    let _e140 = packet;
    param_22 = _e140;
    let _e141 = boundSet_u0028_vf2_u003b((&param_22));
    let _e143 = xz;
    param_23 = _e143;
    let _e144 = (*age_3);
    param_24 = _e144;
    let _e145 = passageSwell_u0028_vf2_u003b_f1_u003b((&param_23), (&param_24));
    let _e149 = xz.y;
    let height = (_e139 + _e141) + _e145.x;
    let keep = shoalKeep(height, coastDepth(*q_1));
    let moved = mix(*q_1, vec2<f32>(_e138, _e149), keep);
    return vec3<f32>(moved.x, height * keep + unnamed.uTide, moved.y);
}

fn rainUnit_u0028_u1_u003b(v_1: ptr<function, u32>) -> f32 {
    var param_25: u32;

    let _e4 = (*v_1);
    param_25 = _e4;
    let _e5 = rainHash_u0028_u1_u003b((&param_25));
    return (f32((_e5 >> bitcast<u32>(8u))) * 0.000000059604645f);
}

fn rainStrike_u0028_vf2_u003b_f1_u003b_f1_u003b_u1_u003b(cell: ptr<function, vec2<f32>>, time: ptr<function, f32>, period: ptr<function, f32>, salt: ptr<function, u32>) -> vec4<f32> {
    var c_2: vec2<u32>;
    var site: u32;
    var param_26: u32;
    var rate: f32;
    var beat: f32;
    var param_27: u32;
    var drop: u32;
    var param_28: u32;
    var param_29: u32;
    var param_30: u32;
    var param_31: u32;

    let _e29 = (*cell);
    let _e30 = (*period);
    let _e31 = vec2(_e30);
    c_2 = vec2<u32>((_e29 - (floor((_e29 / _e31)) * _e31)));
    let _e38 = c_2.x;
    let _e40 = c_2.y;
    let _e43 = (*salt);
    param_26 = ((_e38 + (4099u * _e40)) + _e43);
    let _e45 = rainHash_u0028_u1_u003b((&param_26));
    site = _e45;
    let _e46 = site;
    rate = ((10f + f32((_e46 & 7u))) / 16f);
    let _e51 = (*time);
    let _e56 = rate;
    let _e58 = site;
    param_27 = _e58;
    let _e59 = rainUnit_u0028_u1_u003b((&param_27));
    beat = (((_e51 - (floor((_e51 / 256f)) * 256f)) * _e56) + _e59);
    let _e61 = site;
    let _e62 = beat;
    param_28 = (_e61 + (113u * (u32(floor(_e62)) & 15u)));
    let _e68 = rainHash_u0028_u1_u003b((&param_28));
    drop = _e68;
    let _e69 = drop;
    param_29 = (_e69 + 1u);
    let _e71 = rainUnit_u0028_u1_u003b((&param_29));
    let _e72 = drop;
    param_30 = (_e72 + 2u);
    let _e74 = rainUnit_u0028_u1_u003b((&param_30));
    let _e78 = (vec2(0.23f) + (vec2<f32>(_e71, _e74) * 0.54f));
    let _e79 = beat;
    let _e82 = rate;
    let _e84 = drop;
    param_31 = (_e84 + 3u);
    let _e86 = rainUnit_u0028_u1_u003b((&param_31));
    return vec4<f32>(_e78.x, _e78.y, ((fract(_e79) - 0.43f) / _e82), _e86);
}

fn main_1() {
    var i_4: i32;
    var id: u32;
    var indexable: array<vec2<f32>, 4>;
    var param_32: u32;
    var cell_1: vec2<f32>;
    var hit: vec4<f32>;
    var param_33: vec2<f32>;
    var param_34: f32;
    var param_35: f32;
    var param_36: u32;
    var t: f32;
    var alive: f32;
    var rebound: f32;
    var q_2: vec2<f32>;
    var contact: vec3<f32>;
    var param_37: vec2<f32>;
    var param_38: f32;
    var impactWind: vec2<f32>;
    var fall: f32;
    var vel: vec3<f32>;
    var p_3: vec3<f32>;
    var weight_1: f32;
    var diameter: f32;
    var shutter: f32;
    var angle: f32;
    var scatter: vec2<f32>;
    var v0_: f32;
    var seed: u32;
    var param_39: u32;
    var lane: u32;
    var tier: f32;
    var local: f32;
    var local_1: f32;
    var B: f32;
    var sizeRoll: f32;
    var param_40: u32;
    var calibre: f32;
    var slip: f32;
    var param_41: u32;
    var fall_1: f32;
    var r: vec3<f32>;
    var param_42: u32;
    var param_43: u32;
    var param_44: u32;
    var drift: vec3<f32>;
    var range: f32;
    var entry: f32;
    var local_2: f32;
    var exitBand: f32;
    var birth: f32;
    var gust: f32;
    var largeLimit: f32;
    var population: f32;
    var param_45: u32;
    var param_46: u32;
    var range_1: f32;
    var offset: vec2<f32>;
    var local_3: vec2<f32>;
    var front_1: f32;
    var canopy: f32;
    var local_4: vec3<f32>;
    var head: vec4<f32>;
    var tail_1: vec4<f32>;
    var travel: vec2<f32>;
    var side: vec2<f32>;
    var local_5: vec2<f32>;
    var px: f32;
    var halfWidth: f32;
    var clip: vec4<f32>;
    var sight: vec3<f32>;
    var direct: f32;
    var delta_1: vec3<f32>;
    var param_47: vec3<f32>;
    var toward: f32;
    var param_48: vec3<f32>;
    var phi_1771_: bool;
    var phi_1779_: bool;
    var phi_1816_: bool;
    var phi_1823_: bool;
    var phi_1830_: bool;
    var phi_1837_: bool;

    let _e192 = gl_InstanceIndex_1;
    i_4 = _e192;
    let _e193 = i_4;
    id = bitcast<u32>(_e193);
    let _e195 = gl_VertexIndex_1;
    indexable = array<vec2<f32>, 4>(vec2<f32>(-1f, 0f), vec2<f32>(1f, 0f), vec2<f32>(-1f, 1f), vec2<f32>(1f, 1f));
    let _e197 = indexable[_e195];
    vDrop = _e197;
    vBead = 0f;
    let _e198 = id;
    param_32 = (_e198 + 536u);
    let _e200 = rainUnit_u0028_u1_u003b((&param_32));
    vFlash = _e200;
    let snow = unnamed.uSnow > 0.5f;
    let _e201 = i_4;
    if (_e201 < 576i && !snow) {
        let _e204 = unnamed.uCamPos;
        let _e208 = i_4;
        let _e218 = i_4;
        cell_1 = (floor((_e204.xz * 1.25f)) + vec2<f32>(f32(((_e208 - (i32(floor((f32(_e208) / f32(24i)))) * 24i)) - 12i)), f32(((_e218 / 24i) - 12i))));
        let _e224 = cell_1;
        param_33 = _e224;
        let _e226 = unnamed.uT;
        param_34 = _e226;
        param_35 = 320f;
        param_36 = 157u;
        let _e227 = rainStrike_u0028_vf2_u003b_f1_u003b_f1_u003b_u1_u003b((&param_33), (&param_34), (&param_35), (&param_36));
        hit = _e227;
        let _e229 = hit.w;
        let _e232 = hit.x;
        vFlash = ((0.64f * _e229) + (0.36f * _e232));
        let _e236 = hit.z;
        t = _e236;
        let _e238 = hit.w;
        let _e241 = hit.w;
        let _e245 = unnamed.uRain;
        alive = smoothstep((_e238 * 0.94f), ((_e241 * 0.94f) + 0.057f), _e245);
        let _e248 = hit.w;
        rebound = (0.105f + (0.08f * _e248));
        let _e251 = alive;
        let _e253 = t;
        let _e254 = rebound;
        if ((_e251 < 0.001f) || (_e253 > _e254)) {
            vA = 0f;
            unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
            return;
        }
        let _e258 = cell_1;
        let _e259 = hit;
        q_2 = ((_e258 + _e259.xy) * 0.8f);
        let _e263 = q_2;
        param_37 = _e263;
        let _e264 = t;
        param_38 = _e264;
        let _e265 = nearWavePoint_u0028_vf2_u003b_f1_u003b((&param_37), (&param_38));
        contact = _e265;
        let _e267 = unnamed.uWindV;
        let _e269 = hit.w;
        impactWind = (_e267 * (0.79f + (0.28f * _e269)));
        let _e274 = hit.w;
        fall = (5.6f + (2.5f * _e274));
        let _e278 = impactWind.x;
        let _e279 = fall;
        let _e282 = impactWind.y;
        vel = vec3<f32>(_e278, -(_e279), _e282);
        let _e284 = contact;
        let _e286 = vel;
        let _e287 = t;
        p_3 = ((_e284 + vec3<f32>(0f, 0.008f, 0f)) + (_e286 * _e287));
        let _e290 = alive;
        let _e291 = q_2;
        let _e293 = unnamed.uCamPos;
        let _e300 = t;
        weight_1 = ((_e290 * (1f - smoothstep(7.1f, 9.2f, length((_e291 - _e293.xz))))) * smoothstep(-0.64f, -0.35f, _e300));
        let _e304 = hit.w;
        diameter = (0.0029f + (0.0024f * _e304));
        let _e308 = unnamed.uRain;
        shutter = (0.023f + (0.012f * _e308));
        let _e311 = t;
        if (_e311 >= 0f) {
            let _e314 = hit.w;
            let _e317 = hit.x;
            angle = (6.28318f * fract(((13.9f * _e314) + _e317)));
            let _e321 = impactWind;
            let _e323 = angle;
            let _e325 = angle;
            let _e329 = hit.w;
            scatter = ((_e321 * 0.1f) + (vec2<f32>(cos(_e323), sin(_e325)) * (0.34f + (0.4f * _e329))));
            let _e334 = rebound;
            v0_ = (5.7f * _e334);
            let _e336 = contact;
            let _e338 = scatter.x;
            let _e339 = t;
            let _e341 = t;
            let _e342 = v0_;
            let _e343 = t;
            let _e349 = scatter.y;
            let _e350 = t;
            p_3 = (_e336 + vec3<f32>((_e338 * _e339), (0.012f + (_e341 * (_e342 - (5.65f * _e343)))), (_e349 * _e350)));
            let _e355 = scatter.x;
            let _e356 = v0_;
            let _e357 = t;
            let _e361 = scatter.y;
            vel = vec3<f32>(_e355, (_e356 - (11.3f * _e357)), _e361);
            vBead = 1f;
            let _e364 = hit.w;
            diameter = (0.0075f + (0.005f * _e364));
            shutter = 0.013f;
            let _e367 = t;
            let _e369 = rebound;
            let _e371 = rebound;
            let _e372 = t;
            let _e376 = weight_1;
            weight_1 = (_e376 * (smoothstep(0f, 0.018f, _e367) * (1f - smoothstep((0.42f * _e369), _e371, _e372))));
        }
    } else {
        let _e378 = id;
        id = select(_e378 - 576u, _e378, snow);
        let _e380 = id;
        param_39 = (_e380 + select(65537u, 131071u, snow));
        let _e382 = rainHash_u0028_u1_u003b((&param_39));
        seed = _e382;
        let _e383 = id;
        lane = (_e383 & 7u);
        let _e385 = lane;
        if (_e385 < 2u) {
            local = 0f;
        } else {
            let _e387 = lane;
            if (_e387 < 5u) {
                local_1 = 1f;
            } else {
                let _e389 = lane;
                local_1 = select(3f, 2f, (_e389 < 7u));
            }
            let _e392 = local_1;
            local = _e392;
        }
        let _e393 = local;
        tier = _e393;
        let _e394 = tier;
        B = (16f * exp2(_e394));
        let _e397 = seed;
        param_40 = (_e397 + 5u);
        let _e399 = rainUnit_u0028_u1_u003b((&param_40));
        sizeRoll = _e399;
        let _e400 = sizeRoll;
        calibre = pow(_e400, 1.4f);
        let _e402 = calibre;
        let _e405 = seed;
        param_41 = (_e405 + 7u);
        let _e407 = rainUnit_u0028_u1_u003b((&param_41));
        slip = (floor(((((1.3f - (0.63f * _e402)) + (0.08f * (_e407 - 0.5f))) * 32f) + 0.5f)) / 32f);
        let _e415 = calibre;
        let _e418 = B;
        let _e422 = B;
        let fallSpeed = select(mix(3.2f, 9.6f, _e415), mix(0.7f, 1.9f, _e415), snow);
        fall_1 = ((floor((((fallSpeed * 256f) / _e418) + 0.5f)) * _e422) / 256f);
        let _e425 = seed;
        param_42 = (_e425 + 1u);
        let _e427 = rainUnit_u0028_u1_u003b((&param_42));
        let _e428 = seed;
        param_43 = (_e428 + 2u);
        let _e430 = rainUnit_u0028_u1_u003b((&param_43));
        let _e431 = seed;
        param_44 = (_e431 + 3u);
        let _e433 = rainUnit_u0028_u1_u003b((&param_44));
        r = vec3<f32>(_e427, _e430, _e433);
        let _e437 = unnamed.uTravel.x;
        let _e438 = slip;
        let _e440 = fall_1;
        let _e443 = unnamed.uT;
        let _e447 = unnamed.uTravel.y;
        let _e448 = slip;
        drift = vec3<f32>((_e437 * _e438), (-(_e440) * _e443), (_e447 * _e448));
        let _e453 = unnamed.uWindV.x;
        let _e454 = slip;
        let _e456 = fall_1;
        let _e460 = unnamed.uWindV.y;
        let _e461 = slip;
        vel = vec3<f32>((_e453 * _e454), -(_e456), (_e460 * _e461));
        let _e464 = B;
        let _e465 = r;
        let _e467 = drift;
        let _e470 = unnamed.uCamPos;
        let _e472 = B;
        let _e475 = ((((_e465 * _e464) + _e467) - _e470) + vec3((_e472 * 0.5f)));
        let _e476 = B;
        let _e477 = vec3(_e476);
        let _e483 = unnamed.uCamPos;
        let _e485 = B;
        p_3 = (((_e475 - (floor((_e475 / _e477)) * _e477)) + _e483) - vec3((_e485 * 0.5f)));
        if (snow) {
            let flutter = unnamed.uT * 1.5707963f + 6.2831853f * _e427;
            p_3 += vec3<f32>(sin(flutter), 0.22f * sin(2f * flutter), cos(flutter)) * 0.28f;
        }
        let _e489 = p_3;
        let _e491 = unnamed.uCamPos;
        range = length((_e489 - _e491));
        let _e494 = tier;
        if (_e494 == 0f) {
            let _e496 = range;
            local_2 = smoothstep(0.85f, 2.7f, _e496);
        } else {
            let _e498 = B;
            let _e500 = B;
            let _e502 = range;
            local_2 = smoothstep((_e498 * 0.085f), (_e500 * 0.205f), _e502);
        }
        let _e504 = local_2;
        entry = _e504;
        let _e505 = B;
        let _e507 = B;
        let _e509 = range;
        exitBand = (1f - smoothstep((_e505 * 0.38f), (_e507 * 0.49f), _e509));
        let _e513 = unnamed.uCount;
        let _e514 = id;
        birth = smoothstep(0f, 42f, (_e513 - f32(_e514)));
        let _e518 = p_3;
        let _e521 = unnamed.uTravel;
        let _e528 = unnamed.uT;
        gust = (0.8f + (0.2f * sin((((6.2831855f * dot((_e518.xz - (_e521 * 0.5f)), vec2<f32>(3f, -2f))) / 256f) + (0.79f * sin((_e528 * 0.09817477f)))))));
        let _e537 = unnamed.uRain;
        largeLimit = mix(0.54f, 1.16f, smoothstep(0.05f, 0.85f, _e537));
        let _e540 = largeLimit;
        let _e542 = largeLimit;
        let _e544 = sizeRoll;
        population = (1f - smoothstep((_e540 - 0.12f), (_e542 + 0.1f), _e544));
        let _e547 = birth;
        let _e548 = entry;
        let _e550 = exitBand;
        let _e552 = seed;
        param_45 = (_e552 + 4u);
        let _e554 = rainUnit_u0028_u1_u003b((&param_45));
        let _e558 = gust;
        let _e560 = population;
        weight_1 = (((((_e547 * _e548) * _e550) * (0.53f + (0.47f * _e554))) * _e558) * _e560);
        let _e562 = calibre;
        let _e564 = tier;
        diameter = (mix(0.0024f, 0.0096f, _e562) * (1f + (0.54f * _e564)));
        if (snow) {
            diameter *= 2.35f;
        }
        let _e568 = calibre;
        let _e570 = seed;
        param_46 = (_e570 + 6u);
        let _e572 = rainUnit_u0028_u1_u003b((&param_46));
        shutter = (mix(0.019f, 0.046f, _e568) * (0.87f + (0.26f * _e572)));
    }
    let _e576 = p_3;
    let _e578 = unnamed.uCamPos;
    range_1 = length((_e576 - _e578));
    let _e582 = unnamed.uSheltered;
    if (_e582 > 1.5f) {
        let _e584 = p_3;
        let _e587 = unnamed.uCampOrigin;
        offset = (_e584.xz - _e587);
        let _e589 = offset;
        let _e591 = unnamed.uCampAxes;
        let _e594 = offset;
        let _e596 = unnamed.uCampAxes;
        local_3 = vec2<f32>(dot(_e589, _e591.xy), dot(_e594, _e596.zw));
        let _e601 = local_3.y;
        let _e604 = unnamed.uCampBounds.z;
        let _e608 = unnamed.uCampBounds.w;
        let _e611 = unnamed.uCampBounds.z;
        front_1 = ((_e601 - _e604) / (_e608 - _e611));
        let _e616 = unnamed.uCampHeights.x;
        let _e619 = unnamed.uCampHeights.y;
        let _e620 = front_1;
        canopy = mix(_e616, _e619, clamp(_e620, 0f, 1f));
        let _e623 = local_3;
        let _e625 = unnamed.uCampBounds;
        let _e628 = all((_e623 >= _e625.xz));
        phi_1771_ = _e628;
        if _e628 {
            let _e629 = local_3;
            let _e631 = unnamed.uCampBounds;
            phi_1771_ = all((_e629 <= _e631.yw));
        }
        let _e636 = phi_1771_;
        phi_1779_ = _e636;
        if _e636 {
            let _e638 = p_3.y;
            let _e639 = canopy;
            phi_1779_ = (_e638 < (_e639 + 0.12f));
        }
        let _e643 = phi_1779_;
        if _e643 {
            vA = 0f;
            unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
            return;
        }
    } else {
        let _e646 = unnamed.uSheltered;
        let _e648 = range_1;
        if ((_e646 > 0.5f) && (_e648 < 6f)) {
            let _e652 = unnamed.uShelterFromWorld;
            let _e653 = p_3;
            local_4 = (_e652 * vec4<f32>(_e653.x, _e653.y, _e653.z, 1f)).xyz;
            let _e661 = local_4.x;
            let _e663 = (abs(_e661) < 1.13f);
            phi_1816_ = _e663;
            if _e663 {
                let _e665 = local_4.y;
                phi_1816_ = (_e665 > 0.75f);
            }
            let _e668 = phi_1816_;
            phi_1823_ = _e668;
            if _e668 {
                let _e670 = local_4.y;
                phi_1823_ = (_e670 < 2.25f);
            }
            let _e673 = phi_1823_;
            phi_1830_ = _e673;
            if _e673 {
                let _e675 = local_4.z;
                phi_1830_ = (_e675 > -4.4f);
            }
            let _e678 = phi_1830_;
            phi_1837_ = _e678;
            if _e678 {
                let _e680 = local_4.z;
                phi_1837_ = (_e680 < -1.64f);
            }
            let _e683 = phi_1837_;
            if _e683 {
                vA = 0f;
                unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
                return;
            }
        }
    }
    let _e685 = shutter;
    let _e686 = range_1;
    let _e688 = vel;
    shutter = min(_e685, ((_e686 * 0.042f) / max(0.1f, length(_e688))));
    let _e694 = unnamed.uVP;
    let _e695 = p_3;
    head = (_e694 * vec4<f32>(_e695.x, _e695.y, _e695.z, 1f));
    let _e702 = unnamed.uVP;
    let _e703 = p_3;
    let _e704 = vel;
    let _e705 = shutter;
    let _e707 = (_e703 - (_e704 * _e705));
    tail_1 = (_e702 * vec4<f32>(_e707.x, _e707.y, _e707.z, 1f));
    let _e714 = head.w;
    let _e716 = tail_1.w;
    let _e719 = weight_1;
    if ((min(_e714, _e716) < 0.23f) || (_e719 < 0.001f)) {
        vA = 0f;
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let _e723 = tail_1;
    let _e726 = tail_1.w;
    let _e729 = head;
    let _e732 = head.w;
    let _e738 = unnamed.uViewport;
    travel = ((((_e723.xy / vec2(_e726)) - (_e729.xy / vec2(_e732))) * 0.5f) * _e738);
    let _e740 = travel;
    if (length(_e740) > 0.01f) {
        let _e744 = travel.y;
        let _e747 = travel.x;
        local_5 = normalize(vec2<f32>(-(_e744), _e747));
    } else {
        local_5 = vec2<f32>(1f, 0f);
    }
    let _e750 = local_5;
    side = _e750;
    let _e751 = diameter;
    let _e753 = unnamed.uFocal;
    let _e756 = head.w;
    px = ((_e751 * _e753) / _e756);
    let _e758 = px;
    halfWidth = (0.64f + (0.48f * min(3.2f, _e758)));
    let _e762 = head;
    let _e763 = tail_1;
    let _e765 = vDrop.y;
    clip = mix(_e762, _e763, vec4(_e765));
    let _e768 = side;
    let _e769 = halfWidth;
    let _e771 = vDrop.x;
    let _e774 = vDrop.y;
    let _e780 = clip.w;
    let _e784 = unnamed.uViewport;
    let _e786 = clip;
    let _e788 = (_e786.xy + ((((_e768 * ((_e769 * _e771) * (1f - (0.33f * _e774)))) * _e780) * 2f) / _e784));
    clip.x = _e788.x;
    clip.y = _e788.y;
    if (snow) {
        // A compact flake retains its silhouette even if it drifts toward the eye.
        let axis = vec2<f32>(side.y, -side.x);
        let shape = side * vDrop.x + axis * (2f * vDrop.y - 1f);
        let offset = shape * (0.65f + min(2.2f, 0.58f * px)) * head.w * 2f / unnamed.uViewport;
        clip = vec4<f32>(head.xy + offset, head.zw);
    }
    let _e793 = p_3;
    let _e795 = unnamed.uCamPos;
    let _e797 = range_1;
    sight = ((_e793 - _e795) / vec3(max(_e797, 0.01f)));
    let _e801 = sight;
    let _e803 = unnamed.uRainKey;
    direct = max(0f, dot(_e801, _e803));
    let _e807 = unnamed.uRainDirect;
    let _e808 = direct;
    let _e810 = direct;
    let _e812 = direct;
    let _e814 = direct;
    vRainLight = (_e807 * (0.04f + ((((0.62f * _e808) * _e810) * _e812) * _e814)));
    let _e820 = unnamed.uStrike.w;
    if (_e820 > 0.001f) {
        let _e822 = p_3;
        param_47 = _e822;
        let _e823 = lightningDelta_u0028_vf3_u003b((&param_47));
        delta_1 = _e823;
        let _e824 = sight;
        let _e825 = delta_1;
        let _e827 = delta_1;
        toward = max(0f, (dot(_e824, _e825) / max(length(_e827), 1f)));
        let _e832 = delta_1;
        param_48 = _e832;
        let _e833 = lightningIrradiance_u0028_vf3_u003b((&param_48));
        let _e836 = toward;
        let _e841 = vRainLight;
        vRainLight = (_e841 + ((vec3<f32>(0.43f, 0.49f, 0.61f) * (2.5f * _e833)) * (0.12f + (0.97f * pow(_e836, 4f)))));
    }
    // The lantern: an oil lamp lights the drops within a few metres of the boat and none past 14 m.
    if (unnamed.uLantern.w > 0.001f) {
        let toLamp = unnamed.uLantern.xyz - p_3;
        let near = dot(toLamp, toLamp);
        let ahead = max(0f, dot(sight, toLamp) * inverseSqrt(max(near, 1f)));
        let reach = 1f - smoothstep(36f, 196f, near);
        vRainLight = vRainLight + vec3<f32>(1f, 0.6f, 0.26f) * (unnamed.uLantern.w * reach / (1f + near * 0.12f)) * (0.25f + 1.6f * pow(ahead, 6f));
    }
    // The lighthouse: drops inside either of its two opposed beams, which widen as they reach out.
    if (unnamed.uBeacon.w > 0.001f) {
        let fromLens = p_3 - unnamed.uBeacon.xyz;
        let along = dot(fromLens.xz, unnamed.uBeaconTurn);
        let off = sqrt(max(dot(fromLens, fromLens) - along * along, 0f));
        let radius = 1.4f + 0.052f * abs(along);
        let inside = 1f - smoothstep(0.35f * radius, radius, off);
        if (inside > 0f) {
            let ahead = max(0f, -dot(sight, fromLens) / max(length(fromLens), 1f));
            vRainLight = vRainLight + vec3<f32>(1f, 0.86f, 0.66f) * (unnamed.uBeacon.w * inside / (1f + along * along * 0.000004f)) * (0.3f + 2.4f * pow(ahead, 8f));
        }
    }
    let _e843 = weight_1;
    let _e844 = px;
    let _e845 = halfWidth;
    let _e850 = unnamed.uRain;
    vA = ((_e843 * min(1f, (_e844 / _e845))) * (0.59f + (0.24f * _e850)));
    let _e854 = clip;
    unnamed_1.gl_Position = _e854;
    return;
}

@vertex 
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    main_1();
    let _e14 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e14);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e16 = vDrop;
    let _e17 = vBead;
    let _e18 = vFlash;
    let _e19 = vA;
    let _e20 = unnamed_1.gl_Position;
    let _e21 = vRainLight;
    return VertexOutput(_e16, _e17, _e18, _e19, _e20, _e21);
}
