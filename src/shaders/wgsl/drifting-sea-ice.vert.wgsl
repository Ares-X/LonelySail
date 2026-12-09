// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "drifting sea ice" (vert, GLSL sha256 2941bdcce0cb).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w; uniform arrays padded to a 16-byte stride: uPassageAxis.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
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
    uEye: vec3<f32>,
    uPack: vec4<f32>,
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

fn stormSwell_u0028_vf2_u003b_f1_u003b(p: ptr<function, vec2<f32>>, age: ptr<function, f32>) -> vec4<f32> {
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
            let _e32 = train[3u];
            if (_e32 <= 0f) {
                continue;
            }
            let _e34 = (*p);
            let _e35 = train;
            let _e39 = train[2u];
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
            let _e60 = train[3u];
            profile = (_e58 * _e60);
            let _e63 = profile[0u];
            let _e65 = result[0u];
            result[0u] = (_e65 + _e63);
            let _e69 = profile[1u];
            let _e70 = train;
            let _e75 = result;
            let _e77 = (_e75.yz + ((_e70.xy * _e69) / vec2(14f)));
            result[1u] = _e77.x;
            result[2u] = _e77.y;
            let _e83 = result[3u];
            let _e85 = profile[0u];
            result[3u] = max(_e83, (max(_e85, 0f) / 14f));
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

fn passageSwell_u0028_vf2_u003b_f1_u003b(p_1: ptr<function, vec2<f32>>, age_1: ptr<function, f32>) -> vec4<f32> {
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
    var phi_362_: bool;
    var phi_406_: bool;

    let _e73 = (*p_1);
    param_1 = _e73;
    let _e74 = (*age_1);
    param_2 = _e74;
    let _e75 = stormSwell_u0028_vf2_u003b_f1_u003b((&param_1), (&param_2));
    result_1 = _e75;
    let _e78 = unnamed.uPassageWater[2u];
    let _e79 = (_e78 <= 0f);
    phi_362_ = _e79;
    if !(_e79) {
        let _e81 = (*p_1);
        let _e83 = unnamed.uPassageWater;
        phi_362_ = any((abs((_e81 - _e83.xy)) > vec2<f32>(2100f, 2100f)));
    }
    let _e90 = phi_362_;
    if _e90 {
        let _e91 = result_1;
        return _e91;
    }
    let _e92 = (*p_1);
    let _e94 = unnamed.uPassageWater;
    fromBody = (_e92 - _e94.xy);
    let _e99 = unnamed.uPassageHull[1u];
    let _e102 = unnamed.uPassageHull[0u];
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
    phi_406_ = _e118;
    if _e118 {
        let _e119 = across;
        phi_406_ = (abs(_e119) < 245f);
    }
    let _e123 = phi_406_;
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
        let _e164 = unnamed.uPassageHull[2u];
        let _e165 = lead;
        let _e167 = follow;
        amplitude = ((_e164 * _e165) * _e167);
        let _e169 = a_2;
        param_3 = _e169;
        let _e170 = passageProfile_u0028_f1_u003b((&param_3));
        profile_1 = _e170;
        let _e171 = amplitude;
        let _e173 = profile_1[1u];
        let _e175 = width;
        slope = ((_e171 * _e173) / _e175);
        let _e177 = run;
        let _e180 = a_2;
        edgeSlope = ((0.48f - (0.00066f * _e177)) + (0.042f * _e180));
        let _e185 = unnamed.uPassageHull[2u];
        let _e186 = rise;
        let _e188 = rise;
        let _e191 = follow;
        let _e194 = lead;
        let _e196 = tail;
        let _e198 = tail;
        along = (_e185 * (((((6f * _e186) * (1f - _e188)) * _e191) / 70f) - ((((_e194 * 6f) * _e196) * (1f - _e198)) / 203f)));
        let _e204 = amplitude;
        let _e206 = profile_1[0u];
        let _e209 = result_1[0u];
        result_1[0u] = (_e209 + (_e204 * _e206));
        let _e212 = across;
        let _e214 = lateral;
        let _e216 = slope;
        let _e219 = unnamed.uPassageHull;
        let _e221 = slope;
        let _e222 = edgeSlope;
        let _e225 = profile_1[0u];
        let _e226 = along;
        let _e231 = result_1;
        let _e233 = (_e231.yz + (((_e214 * sign(_e212)) * _e216) + (_e219.xy * ((_e221 * _e222) - (_e225 * _e226)))));
        result_1[1u] = _e233.x;
        result_1[2u] = _e233.y;
        let _e239 = result_1[3u];
        let _e240 = amplitude;
        let _e242 = profile_1[0u];
        let _e245 = width;
        result_1[3u] = max(_e239, ((_e240 * max(_e242, 0f)) / _e245));
    }
    i_1 = 0i;
    loop {
        let _e249 = i_1;
        if (_e249 < 6i) {
            let _e251 = i_1;
            let _e254 = unnamed.uPassageFront[_e251];
            front = _e254;
            let _e255 = (*p_1);
            let _e256 = front;
            d = (_e255 - _e256.xy);
            let _e260 = front[2u];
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
            let _e302 = front[3u];
            let _e303 = spread;
            let _e305 = spread;
            amplitude_1 = (_e302 * (0.2f + ((0.8f * _e303) * _e305)));
            let _e309 = amplitude_1;
            let _e311 = profile_2[1u];
            let _e313 = width_1;
            slope_1 = ((_e309 * _e311) / _e313);
            let _e315 = amplitude_1;
            let _e317 = profile_2[0u];
            let _e320 = result_1[0u];
            result_1[0u] = (_e320 + (_e315 * _e317));
            let _e323 = slope_1;
            let _e324 = radial;
            let _e327 = front[3u];
            let _e329 = profile_2[0u];
            let _e332 = spread;
            let _e334 = axis;
            let _e335 = facing;
            let _e336 = radial;
            let _e340 = dist;
            let _e344 = result_1;
            let _e346 = (_e344.yz + ((_e324 * _e323) + (((_e334 - (_e336 * _e335)) * (((_e327 * _e329) * 0.8f) * _e332)) / vec2(_e340))));
            result_1[1u] = _e346.x;
            result_1[2u] = _e346.y;
            let _e352 = result_1[3u];
            let _e353 = amplitude_1;
            let _e355 = profile_2[0u];
            let _e358 = width_1;
            result_1[3u] = max(_e352, ((_e353 * max(_e355, 0f)) / _e358));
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
    let _e9 = (*sc)[0u];
    let _e11 = (*sc)[0u];
    let _e14 = (*sc)[1u];
    let _e16 = (*sc)[1u];
    let _e21 = (*sc)[0u];
    let _e24 = (*sc)[1u];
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
    var phi_113_: bool;

    layer = 0i;
    loop {
        let _e28 = layer;
        if (_e28 < 2i) {
            let _e30 = layer;
            let _e33 = unnamed.uShoreRays[_e30];
            region = _e33;
            let _e34 = (*material);
            let _e35 = region;
            let _e39 = region[2u];
            d_1 = ((_e34 - _e35.xy) * _e39);
            let _e42 = region[3u];
            let _e43 = (_e42 == 0f);
            phi_113_ = _e43;
            if !(_e43) {
                let _e45 = d_1;
                phi_113_ = any((abs(_e45) > vec2<f32>(0.67f, 0.67f)));
            }
            let _e50 = phi_113_;
            if _e50 {
                continue;
            }
            let _e51 = d_1;
            let _e52 = (*axis_1);
            let _e54 = d_1;
            let _e56 = (*axis_1)[1u];
            let _e58 = (*axis_1)[0u];
            uv = (vec2<f32>(dot(_e51, _e52), dot(_e54, vec2<f32>(_e56, -(_e58)))) + vec2(0.5f));
            let _e66 = uv[0u];
            let _e70 = uv[1u];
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
            let _e91 = region[3u];
            let _e92 = edge;
            weight = (_e91 * smoothstep(0.035f, 0.19f, _e92));
            let _e96 = field[0u];
            let _e98 = field[1u];
            let _e100 = field[2u];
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
    let _e40 = w[3u];
    param_7 = _e40;
    let _e41 = shoreSwellControl_u0028_vf2_u003b_vf2_u003b_f1_u003b((&param_5), (&param_6), (&param_7));
    field_1 = _e41;
    let _e42 = field_1;
    if all((_e42 == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let _e46 = w[2u];
    let _e47 = w;
    let _e49 = (*q);
    let _e53 = b_1[2u];
    let _e56 = w[2u];
    let _e59 = (*age_2);
    phase_1 = (((_e46 * dot(_e47.xy, _e49)) + _e53) + (sqrt((9.81f * _e56)) * _e59));
    let _e62 = phase_1;
    let _e64 = field_1[0u];
    moved = (_e62 + _e64);
    let _e67 = b_1[1u];
    let _e68 = (*harmonic);
    shape_1 = (_e67 * _e68);
    let _e71 = field_1[1u];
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
    let _e91 = w[3u];
    let _e92 = (*lod);
    let _e94 = correction;
    return vec3<f32>(_e89.x, _e89.y, ((_e91 * _e92) * _e94));
}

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
    var phi_914_: bool;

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
            phi_914_ = _e67;
            if _e67 {
                let _e69 = w_1[3u];
                phi_914_ = (_e69 == 0f);
            }
            let _e72 = phi_914_;
            if _e72 {
                break;
            }
            let _e74 = w_1[2u];
            let _e75 = w_1;
            let _e77 = (*q_1);
            let _e81 = b_2[2u];
            let _e84 = w_1[2u];
            let _e87 = (*age_3);
            th = (((_e74 * dot(_e75.xy, _e77)) + _e81) + (sqrt((9.81f * _e84)) * _e87));
            let _e90 = th;
            s_1 = sin(_e90);
            let _e92 = th;
            c_1 = cos(_e92);
            let _e95 = w_1[3u];
            let _e97 = b_2[3u];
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
            let _e110 = b_2[0u];
            let _e111 = a_4;
            let _e113 = c_1;
            let _e115 = w_1;
            let _e118 = xz;
            xz = (_e118 + (_e115.xy * ((_e110 * _e111) * _e113)));
            let _e121 = b_2[1u];
            let _e123 = b_2[3u];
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
    let _e138 = xz[0u];
    let _e139 = y;
    let _e140 = packet;
    param_22 = _e140;
    let _e141 = boundSet_u0028_vf2_u003b((&param_22));
    let _e143 = xz;
    param_23 = _e143;
    let _e144 = (*age_3);
    param_24 = _e144;
    let _e145 = passageSwell_u0028_vf2_u003b_f1_u003b((&param_23), (&param_24));
    let _e149 = xz[1u];
    return vec3<f32>(_e138, ((_e139 + _e141) + _e145.x), _e149);
}

fn main_1() {
    var anchor: vec2<f32>;
    var range: f32;
    var distanceToEye: f32;
    var fade: f32;
    var r: f32;
    var seed: f32;
    var ring: f32;
    var radial_1: vec2<f32>;
    var cut: f32;
    var span_1: f32;
    var local: f32;
    var local_1: f32;
    var local_2: f32;
    var thickness: f32;
    var height: f32;
    var local_3: f32;
    var local_4: f32;
    var local_5: f32;
    var ridge: f32;
    var local_6: f32;
    var local_7: vec2<f32>;
    var yaw: f32;
    var c_2: f32;
    var s_2: f32;
    var offset: vec2<f32>;
    var reach: f32;
    var water: vec3<f32>;
    var param_25: vec2<f32>;
    var param_26: f32;
    var tilt: f32;
    var n: vec3<f32>;
    var across_1: vec3<f32>;
    var param_27: vec2<f32>;
    var param_28: f32;
    var along_1: vec3<f32>;
    var param_29: vec2<f32>;
    var param_30: f32;

    let _e92 = unnamed.uPack;
    let _e94 = aSlab_1;
    anchor = (_e92.xy + _e94.xy);
    let _e98 = aSlab_1[2u];
    range = (65f + (165f * smoothstep(0.18f, 1.7f, _e98)));
    let _e102 = anchor;
    let _e104 = unnamed.uEye;
    distanceToEye = distance(_e102, _e104.xz);
    let _e107 = range;
    let _e109 = range;
    let _e110 = distanceToEye;
    let _e115 = unnamed.uPack[2u];
    fade = ((1f - smoothstep((0.68f * _e107), _e109, _e110)) * _e115);
    let _e117 = fade;
    if (_e117 < 0.004f) {
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let _e121 = aSlab_1[2u];
    let _e122 = fade;
    r = (_e121 * _e122);
    let _e125 = aBreak_1[2u];
    seed = _e125;
    let _e127 = aRim_1[1u];
    ring = _e127;
    let _e128 = aRim_1;
    radial_1 = _e128.xz;
    let _e130 = radial_1;
    let _e132 = seed;
    let _e138 = radial_1;
    let _e140 = seed;
    cut = ((0.83f + (0.13f * sin((dot(_e130, vec2<f32>(3.1f, 4.7f)) + (_e132 * 51f))))) + (0.13f * sin((dot(_e138, vec2<f32>(5.2f, -2.4f)) + (_e140 * 19f)))));
    let _e146 = ring;
    if (_e146 < 0.5f) {
        local = 0f;
    } else {
        let _e148 = ring;
        if (_e148 < 1.5f) {
            local_1 = 0.66f;
        } else {
            let _e150 = ring;
            if (_e150 < 2.5f) {
                local_2 = 0.91f;
            } else {
                let _e152 = ring;
                local_2 = select(0.86f, 1f, (_e152 < 3.5f));
            }
            let _e155 = local_2;
            local_1 = _e155;
        }
        let _e156 = local_1;
        local = _e156;
    }
    let _e157 = local;
    span_1 = _e157;
    let _e159 = aBreak_1[1u];
    let _e160 = fade;
    thickness = (_e159 * _e160);
    let _e162 = ring;
    if (_e162 < 0.5f) {
        local_3 = 0.72f;
    } else {
        let _e164 = ring;
        if (_e164 < 1.5f) {
            local_4 = 0.46f;
        } else {
            let _e166 = ring;
            if (_e166 < 2.5f) {
                local_5 = 0.21f;
            } else {
                let _e168 = ring;
                local_5 = select(-1.3f, -0.11f, (_e168 < 3.5f));
            }
            let _e171 = local_5;
            local_4 = _e171;
        }
        let _e172 = local_4;
        local_3 = _e172;
    }
    let _e173 = local_3;
    height = _e173;
    let _e175 = radial_1[0u];
    let _e178 = radial_1[1u];
    ridge = max(0f, (1f - (abs((((_e175 * 0.73f) + (_e178 * 0.46f)) + 0.19f)) * 2.8f)));
    let _e186 = ring;
    if (_e186 < 2.5f) {
        let _e188 = cut;
        let _e191 = ridge;
        let _e193 = aBreak_1[3u];
        local_6 = ((0.35f * (_e188 - 0.72f)) + ((_e191 * _e193) * 0.45f));
    } else {
        let _e197 = cut;
        local_6 = (0.18f * (_e197 - 0.84f));
    }
    let _e200 = local_6;
    let _e201 = height;
    height = (_e201 + _e200);
    let _e203 = span_1;
    let _e204 = cut;
    let _e206 = radial_1;
    let _e208 = r;
    let _e210 = aSlab_1[3u];
    let _e211 = fade;
    local_7 = ((_e206 * (_e203 * _e204)) * vec2<f32>(_e208, (_e210 * _e211)));
    let _e215 = ring;
    if (_e215 < 0.5f) {
        let _e217 = r;
        local_7 = (vec2<f32>(0.15f, -0.09f) * _e217);
    }
    let _e220 = aBreak_1[0u];
    let _e223 = unnamed.uPack[3u];
    let _e225 = seed;
    yaw = (_e220 + (0.055f * sin(((_e223 * 0.22f) + (39f * _e225)))));
    let _e231 = yaw;
    c_2 = cos(_e231);
    let _e233 = yaw;
    s_2 = sin(_e233);
    let _e235 = c_2;
    let _e236 = s_2;
    let _e238 = s_2;
    let _e239 = c_2;
    let _e243 = local_7;
    offset = (mat2x2<f32>(vec2<f32>(_e235, -(_e236)), vec2<f32>(_e238, _e239)) * _e243);
    let _e245 = r;
    reach = max(0.34f, (_e245 * 0.68f));
    let _e248 = anchor;
    param_25 = _e248;
    param_26 = 0f;
    let _e249 = nearWavePoint_u0028_vf2_u003b_f1_u003b((&param_25), (&param_26));
    water = _e249;
    let _e250 = distanceToEye;
    tilt = (1f - smoothstep(62f, 92f, _e250));
    n = vec3<f32>(0f, 1f, 0f);
    let _e253 = tilt;
    if (_e253 > 0f) {
        let _e255 = anchor;
        let _e256 = reach;
        param_27 = (_e255 + vec2<f32>(_e256, 0f));
        param_28 = 0f;
        let _e259 = nearWavePoint_u0028_vf2_u003b_f1_u003b((&param_27), (&param_28));
        let _e260 = water;
        across_1 = (_e259 - _e260);
        let _e262 = anchor;
        let _e263 = reach;
        param_29 = (_e262 + vec2<f32>(0f, _e263));
        param_30 = 0f;
        let _e266 = nearWavePoint_u0028_vf2_u003b_f1_u003b((&param_29), (&param_30));
        let _e267 = water;
        along_1 = (_e266 - _e267);
        let _e269 = n;
        let _e270 = along_1;
        let _e271 = across_1;
        let _e274 = tilt;
        n = normalize(mix(_e269, normalize(cross(_e270, _e271)), vec3(_e274)));
    }
    let _e278 = height;
    let _e279 = thickness;
    vLevel = (_e278 * _e279);
    let _e281 = water;
    let _e283 = offset[0u];
    let _e284 = vLevel;
    let _e285 = n;
    let _e287 = offset;
    let _e290 = n[1u];
    let _e295 = offset[1u];
    vWorld = (_e281 + vec3<f32>(_e283, (_e284 - (dot(_e285.xz, _e287) / max(0.5f, _e290))), _e295));
    let _e299 = local_7[0u];
    let _e300 = vLevel;
    let _e302 = local_7[1u];
    vIce = vec3<f32>(_e299, _e300, _e302);
    let _e304 = seed;
    vSeed = _e304;
    let _e306 = unnamed.uVP;
    let _e307 = vWorld;
    unnamed_1.gl_Position = (_e306 * vec4<f32>(_e307.x, _e307.y, _e307.z, 1f));
    return;
}

@vertex 
fn main(@location(1) aSlab: vec4<f32>, @location(2) aBreak: vec4<f32>, @location(0) aRim: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aSlab_1 = aSlab;
    aBreak_1 = aBreak;
    aRim_1 = aRim;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e19 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e19);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e21 = unnamed_1.gl_Position;
    let _e22 = vLevel;
    let _e23 = vWorld;
    let _e24 = vIce;
    let _e25 = vSeed;
    return VertexOutput(_e21, _e22, _e23, _e24, _e25);
}
