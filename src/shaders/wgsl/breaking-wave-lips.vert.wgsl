// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "breaking wave lips" (vert, GLSL sha256 9f9fd580d9ea).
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
var<private> gl_InstanceIndex_1: i32;
var<private> aPatch_1: vec2<f32>;
var<private> vPatch: vec2<f32>;
var<private> vWorld: vec3<f32>;
var<private> vEvent: vec4<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;

fn crestTaper_u0028_f1_u003b(s: ptr<function, f32>) -> f32 {
    let _e4 = (*s);
    let _e6 = (*s);
    return (smoothstep(0f, 0.13f, _e4) * smoothstep(0f, 0.13f, (1f - _e6)));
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
    var phi_381_: bool;
    var phi_425_: bool;

    let _e73 = (*p_1);
    param_1 = _e73;
    let _e74 = (*age_1);
    param_2 = _e74;
    let _e75 = stormSwell_u0028_vf2_u003b_f1_u003b((&param_1), (&param_2));
    result_1 = _e75;
    let _e78 = unnamed.uPassageWater[2u];
    let _e79 = (_e78 <= 0f);
    phi_381_ = _e79;
    if !(_e79) {
        let _e81 = (*p_1);
        let _e83 = unnamed.uPassageWater;
        phi_381_ = any((abs((_e81 - _e83.xy)) > vec2<f32>(2100f, 2100f)));
    }
    let _e90 = phi_381_;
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
    phi_425_ = _e118;
    if _e118 {
        let _e119 = across;
        phi_425_ = (abs(_e119) < 245f);
    }
    let _e123 = phi_425_;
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

fn waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b(s_1: ptr<function, f32>, c: ptr<function, f32>, shape: ptr<function, f32>) -> vec2<f32> {
    let _e6 = (*s_1);
    let _e7 = (*shape);
    let _e8 = (*s_1);
    let _e9 = (*s_1);
    let _e11 = (*c);
    let _e12 = (*c);
    let _e16 = (*s_1);
    let _e18 = (*c);
    let _e23 = (*c);
    let _e24 = (*shape);
    let _e25 = (*s_1);
    let _e27 = (*c);
    let _e29 = (*c);
    let _e30 = (*c);
    let _e32 = (*s_1);
    let _e33 = (*s_1);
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
            let _e39 = region[2u];
            d_1 = ((_e34 - _e35.xy) * _e39);
            let _e42 = region[3u];
            let _e43 = (_e42 == 0f);
            phi_132_ = _e43;
            if !(_e43) {
                let _e45 = d_1;
                phi_132_ = any((abs(_e45) > vec2<f32>(0.67f, 0.67f)));
            }
            let _e50 = phi_132_;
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

fn breakerRoot_u0028_vf2_u003b_f1_u003b_f1_u003b(q_1: ptr<function, vec2<f32>>, age_3: ptr<function, f32>, spacing: ptr<function, f32>) -> vec3<f32> {
    var p_2: vec3<f32>;
    var swellLength: f32;
    var param_14: vec2<f32>;
    var param_15: f32;
    var param_16: f32;
    var param_17: f32;
    var packet: vec2<f32>;
    var i_3: i32;
    var w_1: vec4<f32>;
    var b_2: vec4<f32>;
    var phase_2: f32;
    var s_2: f32;
    var c_1: f32;
    var a_4: f32;
    var harmonic_1: f32;
    var param_18: i32;
    var param_19: f32;
    var param_20: f32;
    var param_21: f32;
    var param_22: vec2<f32>;
    var param_23: vec2<f32>;
    var param_24: f32;
    var phi_949_: bool;

    let _e41 = (*q_1)[0u];
    let _e43 = (*q_1)[1u];
    p_2 = vec3<f32>(_e41, 0f, _e43);
    let _e48 = unnamed.uW2_[0i][3u];
    swellLength = _e48;
    let _e49 = (*spacing);
    let _e51 = (*spacing);
    let _e53 = swellLength;
    let _e55 = (*spacing);
    let _e57 = (*spacing);
    let _e59 = swellLength;
    let _e61 = (*q_1);
    param_14 = _e61;
    let _e62 = (*age_3);
    param_15 = _e62;
    param_16 = smoothstep((2.5f * _e49), (5f * _e51), _e53);
    param_17 = smoothstep((5f * _e55), (10f * _e57), _e59);
    let _e63 = shoreSwell_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b((&param_14), (&param_15), (&param_16), (&param_17));
    let _e66 = p_2[1u];
    p_2[1u] = (_e66 + _e63.z);
    packet = vec2<f32>(0f, 0f);
    i_3 = 0i;
    loop {
        let _e69 = i_3;
        if (_e69 < 17i) {
            let _e71 = i_3;
            let _e74 = unnamed.uW[_e71];
            w_1 = _e74;
            let _e75 = i_3;
            let _e78 = unnamed.uW2_[_e75];
            b_2 = _e78;
            let _e79 = i_3;
            let _e80 = (_e79 == 16i);
            phi_949_ = _e80;
            if _e80 {
                let _e82 = w_1[3u];
                phi_949_ = (_e82 == 0f);
            }
            let _e85 = phi_949_;
            if _e85 {
                break;
            }
            let _e87 = b_2[3u];
            let _e88 = (*spacing);
            if (_e87 <= (2.5f * _e88)) {
                continue;
            }
            let _e92 = w_1[2u];
            let _e93 = w_1;
            let _e95 = (*q_1);
            let _e99 = b_2[2u];
            let _e102 = w_1[2u];
            let _e105 = (*age_3);
            phase_2 = (((_e92 * dot(_e93.xy, _e95)) + _e99) + (sqrt((9.81f * _e102)) * _e105));
            let _e108 = phase_2;
            s_2 = sin(_e108);
            let _e110 = phase_2;
            c_1 = cos(_e110);
            let _e113 = w_1[3u];
            let _e114 = (*spacing);
            let _e116 = (*spacing);
            let _e119 = b_2[3u];
            a_4 = (_e113 * smoothstep((2.5f * _e114), (5f * _e116), _e119));
            let _e122 = (*spacing);
            let _e124 = (*spacing);
            let _e127 = b_2[3u];
            harmonic_1 = smoothstep((5f * _e122), (10f * _e124), _e127);
            let _e129 = i_3;
            param_18 = _e129;
            let _e130 = inWindSet_u0028_i1_u003b((&param_18));
            if _e130 {
                let _e131 = a_4;
                let _e132 = harmonic_1;
                let _e134 = s_2;
                let _e135 = c_1;
                let _e138 = packet;
                packet = (_e138 + (vec2<f32>(_e134, _e135) * (_e131 * _e132)));
            }
            let _e141 = b_2[0u];
            let _e142 = a_4;
            let _e144 = c_1;
            let _e146 = w_1;
            let _e149 = p_2;
            let _e151 = (_e149.xz + (_e146.xy * ((_e141 * _e142) * _e144)));
            p_2[0u] = _e151.x;
            p_2[2u] = _e151.y;
            let _e156 = a_4;
            let _e158 = b_2[1u];
            let _e159 = harmonic_1;
            let _e161 = s_2;
            param_19 = _e161;
            let _e162 = c_1;
            param_20 = _e162;
            param_21 = (_e158 * _e159);
            let _e163 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_19), (&param_20), (&param_21));
            let _e167 = p_2[1u];
            p_2[1u] = (_e167 + (_e156 * _e163.x));
            continue;
        } else {
            break;
        }
        continuing {
            let _e170 = i_3;
            i_3 = (_e170 + 1i);
        }
    }
    let _e172 = packet;
    param_22 = _e172;
    let _e173 = boundSet_u0028_vf2_u003b((&param_22));
    let _e174 = p_2;
    param_23 = _e174.xz;
    let _e176 = (*age_3);
    param_24 = _e176;
    let _e177 = passageSwell_u0028_vf2_u003b_f1_u003b((&param_23), (&param_24));
    let _e181 = p_2[1u];
    p_2[1u] = (_e181 + (_e173 + _e177.x));
    let _e184 = p_2;
    return _e184;
}

fn crestSection_u0028_vf4_u003b_vf4_u003b_f1_u003b(crest: ptr<function, vec4<f32>>, motion: ptr<function, vec4<f32>>, s_3: ptr<function, f32>) -> vec2<f32> {
    var axis_2: vec2<f32>;
    var tangent: vec2<f32>;
    var meander: f32;

    let _e15 = (*motion);
    axis_2 = _e15.xy;
    let _e18 = axis_2[1u];
    let _e20 = axis_2[0u];
    tangent = vec2<f32>(_e18, -(_e20));
    let _e23 = (*s_3);
    let _e25 = (*motion)[3u];
    let _e30 = (*s_3);
    meander = ((0.58f * sin((6.2831855f * (_e23 + _e25)))) * sin((3.1415927f * _e30)));
    let _e34 = (*crest);
    let _e36 = tangent;
    let _e37 = (*s_3);
    let _e41 = (*crest)[2u];
    let _e45 = axis_2;
    let _e46 = meander;
    return ((_e34.xy + (_e36 * (((2f * _e37) - 1f) * _e41))) + (_e45 * _e46));
}

fn crestPeelTime_u0028_f1_u003b_f1_u003b(s_4: ptr<function, f32>, seed: ptr<function, f32>) -> f32 {
    var peel: f32;

    let _e10 = (*s_4);
    let _e11 = (*s_4);
    let _e13 = (*seed);
    peel = mix(_e10, (1f - _e11), step(0.69f, _e13));
    let _e16 = peel;
    let _e19 = (*s_4);
    let _e21 = (*seed);
    return ((0.2f + (0.89f * _e16)) + (0.11f * sin(((12f * _e19) + (_e21 * 6.2832f)))));
}

fn main_1() {
    var crest_1: vec4<f32>;
    var motion_1: vec4<f32>;
    var axis_3: vec2<f32>;
    var s_5: f32;
    var v: f32;
    var seed_1: f32;
    var age_4: f32;
    var param_25: f32;
    var param_26: f32;
    var foam: f32;
    var sinceLanding: f32;
    var q_2: vec2<f32>;
    var param_27: vec4<f32>;
    var param_28: vec4<f32>;
    var param_29: f32;
    var rel: vec2<f32>;
    var range: f32;
    var radial_1: f32;
    var spacing_1: f32;
    var root: vec3<f32>;
    var param_30: vec2<f32>;
    var param_31: f32;
    var param_32: f32;
    var life: f32;
    var waterline: f32;
    var crestLift: f32;
    var param_33: f32;
    var fold: f32;
    var angle: f32;
    var height: f32;
    var forward: f32;
    var lift: f32;
    var submerge: f32;
    var wash: f32;
    var param_34: f32;

    let _e81 = gl_InstanceIndex_1;
    let _e84 = unnamed.uCrest[_e81];
    crest_1 = _e84;
    let _e85 = gl_InstanceIndex_1;
    let _e88 = unnamed.uMotion[_e85];
    motion_1 = _e88;
    let _e89 = motion_1;
    axis_3 = _e89.xy;
    let _e92 = aPatch_1[0u];
    s_5 = _e92;
    let _e94 = aPatch_1[1u];
    v = _e94;
    let _e96 = motion_1[3u];
    seed_1 = _e96;
    let _e98 = crest_1[3u];
    let _e99 = s_5;
    param_25 = _e99;
    let _e100 = seed_1;
    param_26 = _e100;
    let _e101 = crestPeelTime_u0028_f1_u003b_f1_u003b((&param_25), (&param_26));
    age_4 = (_e98 - _e101);
    let _e103 = age_4;
    foam = smoothstep(0.84f, 1.13f, _e103);
    let _e105 = age_4;
    sinceLanding = max(0f, (_e105 - 0.94f));
    let _e108 = crest_1;
    param_27 = _e108;
    let _e109 = motion_1;
    param_28 = _e109;
    let _e110 = s_5;
    param_29 = _e110;
    let _e111 = crestSection_u0028_vf4_u003b_vf4_u003b_f1_u003b((&param_27), (&param_28), (&param_29));
    let _e112 = axis_3;
    let _e113 = foam;
    let _e114 = v;
    let _e119 = unnamed.uCrestSpeed;
    let _e120 = sinceLanding;
    let _e123 = sinceLanding;
    q_2 = (_e111 + (_e112 * (((_e113 * (0.75f + (1.3f * _e114))) - (_e119 * _e120)) + (0.59f * _e123))));
    let _e128 = q_2;
    let _e130 = unnamed.uOceanCenter;
    rel = (_e128 - _e130);
    let _e132 = rel;
    range = length(_e132);
    let _e134 = range;
    let _e136 = range;
    radial_1 = mix(0.4f, (0.032882012f * _e134), smoothstep(26f, 27f, _e136));
    let _e139 = radial_1;
    let _e141 = unnamed.uAngularPitch;
    let _e142 = range;
    spacing_1 = max(_e139, (_e141 * _e142));
    let _e145 = q_2;
    param_30 = _e145;
    param_31 = 0f;
    let _e146 = spacing_1;
    param_32 = _e146;
    let _e147 = breakerRoot_u0028_vf2_u003b_f1_u003b_f1_u003b((&param_30), (&param_31), (&param_32));
    root = _e147;
    let _e148 = rel;
    let _e149 = rel;
    let _e153 = root[1u];
    root[1u] = (_e153 - (dot(_e148, _e149) * 0.00000007848f));
    let _e156 = age_4;
    let _e158 = age_4;
    life = (smoothstep(0f, 0.42f, _e156) * (1f - smoothstep(1.05f, 1.56f, _e158)));
    let _e163 = root[1u];
    waterline = smoothstep(0.17f, 1.29f, _e163);
    let _e166 = motion_1[2u];
    let _e167 = life;
    let _e169 = s_5;
    param_33 = _e169;
    let _e170 = crestTaper_u0028_f1_u003b((&param_33));
    let _e172 = waterline;
    crestLift = (((_e166 * _e167) * _e170) * _e172);
    let _e174 = age_4;
    fold = smoothstep(0.25f, 0.93f, _e174);
    let _e176 = v;
    let _e177 = fold;
    angle = (_e176 * mix(2.03f, 3.78f, _e177));
    let _e180 = seed_1;
    let _e183 = crestLift;
    height = ((0.6f + (0.57f * _e180)) * _e183);
    let _e185 = height;
    let _e186 = angle;
    let _e190 = v;
    let _e194 = height;
    let _e196 = v;
    let _e198 = v;
    let _e200 = fold;
    forward = ((_e185 * ((0.59f * (1f - cos(_e186))) + (0.45f * _e190))) + ((((0.2f * _e194) * _e196) * _e198) * _e200));
    let _e203 = height;
    let _e204 = angle;
    let _e207 = v;
    lift = (_e203 * ((0.96f * sin(_e204)) + (0.74f * _e207)));
    let _e211 = range;
    submerge = mix(0.32f, 0.64f, smoothstep(34f, 118f, _e211));
    let _e214 = axis_3;
    let _e215 = forward;
    let _e217 = foam;
    let _e220 = root;
    let _e222 = (_e220.xz + ((_e214 * _e215) * (1f - _e217)));
    root[0u] = _e222.x;
    root[2u] = _e222.y;
    let _e227 = lift;
    let _e228 = submerge;
    let _e230 = foam;
    let _e233 = root[1u];
    root[1u] = (_e233 + mix((_e227 - _e228), 0.045f, _e230));
    let _e236 = aPatch_1;
    vPatch = _e236;
    let _e237 = root;
    vWorld = _e237;
    let _e239 = motion_1[2u];
    let _e240 = foam;
    let _e242 = s_5;
    param_34 = _e242;
    let _e243 = crestTaper_u0028_f1_u003b((&param_34));
    let _e245 = age_4;
    wash = (((_e239 * _e240) * _e243) * (1f - smoothstep(1.18f, 1.53f, _e245)));
    let _e249 = crestLift;
    let _e250 = foam;
    let _e253 = age_4;
    let _e254 = seed_1;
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
    main_1();
    let _e14 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e14);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e16 = vPatch;
    let _e17 = vWorld;
    let _e18 = vEvent;
    let _e19 = unnamed_1.gl_Position;
    return VertexOutput(_e16, _e17, _e18, _e19);
}
