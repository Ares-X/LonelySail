// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "windblown sea spray" (vert, GLSL sha256 e86b8dc4317f).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: six corners of an instanced quad (gl_PointSize, gl_VertexID rewritten, main wrapped); clip Z mapped from -w..w to 0..w; uniform arrays padded to a 16-byte stride: uPassageAxis.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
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
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(2) 
var uShoreTravel_sampler: sampler;
@group(0) @binding(1) 
var uShoreTravel_image: texture_2d_array<f32>;
var<private> gl_InstanceIndex_1: i32;
var<private> gl_VertexIndex_1: i32;
var<private> vSpray: vec4<f32>;
var<private> vJet: vec4<f32>;
var<private> pointSize: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vPointCoord: vec2<f32>;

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
    var phi_114_: bool;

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
            phi_114_ = _e43;
            if !(_e43) {
                let _e45 = d_1;
                phi_114_ = any((abs(_e45) > vec2<f32>(0.67f, 0.67f)));
            }
            let _e50 = phi_114_;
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

fn sprayHash_u0028_vf2_u003b(p_2: ptr<function, vec2<f32>>) -> f32 {
    var v: vec3<f32>;

    let _e7 = (*p_2);
    v = fract((_e7.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1099f)));
    let _e11 = v;
    let _e12 = v;
    let _e17 = v;
    v = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(33.33f)))));
    let _e21 = v[0u];
    let _e23 = v[1u];
    let _e26 = v[2u];
    return fract(((_e21 + _e23) * _e26));
}

fn pointMain_u0028_() {
    var ring: i32;
    var id: i32;
    var vid: i32;
    var spacing: f32;
    var cell: vec2<f32>;
    var key: vec2<f32>;
    var phase_2: f32;
    var param_14: vec2<f32>;
    var cadence: f32;
    var param_15: vec2<f32>;
    var clock: f32;
    var random: vec2<f32>;
    var param_16: vec2<f32>;
    var param_17: vec2<f32>;
    var site: vec2<f32>;
    var age_3: f32;
    var range: f32;
    var fade: f32;
    var scale: f32;
    var centre: vec4<f32>;
    var drops: bool;
    var salt: vec2<f32>;
    var a_4: f32;
    var param_18: vec2<f32>;
    var b_2: f32;
    var param_19: vec2<f32>;
    var c_1: f32;
    var param_20: vec2<f32>;
    var finger: vec2<f32>;
    var along_1: f32;
    var param_21: vec2<f32>;
    var family: f32;
    var param_22: vec2<f32>;
    var release: f32;
    var t: f32;
    var across_1: vec2<f32>;
    var crestSpan: f32;
    var source: vec2<f32>;
    var offset: vec2<f32>;
    var packet: vec2<f32>;
    var elevation: f32;
    var jxx: f32;
    var jzz: f32;
    var jxz: f32;
    var orbital: f32;
    var footprint: f32;
    var param_23: vec2<f32>;
    var param_24: f32;
    var param_25: f32;
    var param_26: f32;
    var i_3: i32;
    var w_1: vec4<f32>;
    var q_1: vec4<f32>;
    var omega: f32;
    var theta: f32;
    var s_1: f32;
    var co: f32;
    var compression: f32;
    var A: f32;
    var harmonicLod: f32;
    var param_27: i32;
    var shape_2: f32;
    var param_28: f32;
    var param_29: f32;
    var param_30: f32;
    var J: f32;
    var param_31: vec2<f32>;
    var param_32: vec2<f32>;
    var param_33: f32;
    var crest: f32;
    var stripping: f32;
    var breaking: f32;
    var gust: f32;
    var lift: f32;
    var local: f32;
    var kick: f32;
    var gravity: f32;
    var y: f32;
    var forward: f32;
    var drag: f32;
    var lateral_1: f32;
    var drift: vec2<f32>;
    var world: vec2<f32>;
    var alive: f32;
    var burst: f32;
    var opacity: f32;
    var diameter: f32;
    var local_1: f32;
    var pixel: f32;
    var flow: vec2<f32>;
    var motion: vec4<f32>;
    var projected: vec2<f32>;
    var param_34: vec2<f32>;
    var phi_1129_: bool;
    var phi_1141_: bool;
    var phi_1352_: bool;

    let _e219 = gl_InstanceIndex_1;
    ring = (_e219 / 441i);
    let _e221 = gl_InstanceIndex_1;
    id = (_e221 - (i32(floor((f32(_e221) / f32(441i)))) * 441i));
    let _e229 = gl_VertexIndex_1;
    vid = (_e229 / 6i);
    let _e231 = ring;
    spacing = select(15f, 5f, (_e231 == 0i));
    let _e235 = unnamed.uOrigin;
    let _e237 = unnamed.uCamPos;
    let _e240 = spacing;
    let _e244 = id;
    let _e254 = id;
    cell = (floor(((_e235 + _e237.xz) / vec2(_e240))) + vec2<f32>(f32(((_e244 - (i32(floor((f32(_e244) / f32(21i)))) * 21i)) - 10i)), f32(((_e254 / 21i) - 10i))));
    let _e260 = cell;
    let _e262 = unnamed.uGridId;
    let _e263 = spacing;
    let _e266 = (_e260 + (_e262 * (15f / _e263)));
    let _e267 = spacing;
    let _e269 = vec2((1966080f / _e267));
    key = (_e266 - (floor((_e266 / _e269)) * _e269));
    let _e274 = key;
    param_14 = (_e274 + vec2(15.3f));
    let _e277 = sprayHash_u0028_vf2_u003b((&param_14));
    phase_2 = _e277;
    let _e278 = key;
    param_15 = (_e278 + vec2(37.1f));
    let _e281 = sprayHash_u0028_vf2_u003b((&param_15));
    cadence = (1.62f + (1.25f * _e281));
    let _e285 = unnamed.uT;
    let _e286 = cadence;
    let _e288 = phase_2;
    clock = ((_e285 / _e286) + _e288);
    let _e290 = clock;
    let _e291 = floor(_e290);
    let _e297 = key;
    key = (_e297 + (vec2<f32>(43f, 59f) * (_e291 - (floor((_e291 / 127f)) * 127f))));
    let _e299 = key;
    param_16 = (_e299 + vec2(5.5f));
    let _e302 = sprayHash_u0028_vf2_u003b((&param_16));
    let _e303 = key;
    param_17 = (_e303 + vec2(7.1f));
    let _e306 = sprayHash_u0028_vf2_u003b((&param_17));
    random = vec2<f32>(_e302, _e306);
    let _e308 = cell;
    let _e311 = random;
    let _e314 = spacing;
    let _e317 = unnamed.uOrigin;
    site = ((((_e308 + vec2(0.12f)) + (_e311 * 0.76f)) * _e314) - _e317);
    let _e319 = clock;
    let _e321 = cadence;
    age_3 = (fract(_e319) * _e321);
    let _e323 = site;
    let _e325 = unnamed.uCamPos;
    range = length((_e323 - _e325.xz));
    let _e329 = spacing;
    let _e331 = spacing;
    let _e333 = range;
    fade = (1f - smoothstep((_e329 * 8f), (_e331 * 10f), _e333));
    let _e336 = ring;
    if (_e336 == 1i) {
        let _e338 = range;
        let _e340 = fade;
        fade = (_e340 * smoothstep(32f, 46f, _e338));
    }
    let _e342 = range;
    let _e344 = fade;
    fade = (_e344 * smoothstep(5f, 12f, _e342));
    let _e346 = cadence;
    let _e348 = age_3;
    let _e351 = fade;
    fade = (_e351 * smoothstep(0f, 0.16f, (min(_e346, 1.78f) - _e348)));
    let _e353 = ring;
    let _e357 = random[0u];
    let _e362 = unnamed.uSeaHeight;
    scale = ((select(1.68f, 1f, (_e353 == 0i)) * (0.77f + (0.49f * _e357))) * (0.77f + (0.12f * min(6f, _e362))));
    let _e368 = unnamed.uVP;
    let _e370 = site[0u];
    let _e372 = site[1u];
    centre = (_e368 * vec4<f32>(_e370, 0f, _e372, 1f));
    let _e375 = vid;
    let _e378 = unnamed.uAerosolCount;
    drops = (f32(_e375) >= _e378);
    let _e380 = drops;
    if _e380 {
        let _e382 = unnamed.uDropStart;
        let _e384 = unnamed.uAerosolCount;
        let _e387 = vid;
        vid = (_e387 + i32((_e382 - _e384)));
    }
    vSpray = vec4<f32>(0f, 0f, 0f, 0f);
    vJet = vec4<f32>(0f, 0f, 0f, 0f);
    pointSize = 1f;
    let _e389 = fade;
    let _e390 = (_e389 < 0.002f);
    phi_1129_ = _e390;
    if !(_e390) {
        let _e393 = centre[3u];
        phi_1129_ = (_e393 < -12f);
    }
    let _e396 = phi_1129_;
    phi_1141_ = _e396;
    if !(_e396) {
        let _e399 = centre[0u];
        let _e402 = centre[3u];
        phi_1141_ = (abs(_e399) > (max(0f, _e402) + 24f));
    }
    let _e407 = phi_1141_;
    if _e407 {
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let _e409 = key;
    let _e410 = vid;
    salt = (_e409 + (vec2<f32>(9.3f, 31.4f) * f32((_e410 + 11i))));
    let _e415 = salt;
    param_18 = (_e415 + vec2(23.7f));
    let _e418 = sprayHash_u0028_vf2_u003b((&param_18));
    a_4 = _e418;
    let _e419 = salt;
    param_19 = (_e419 + vec2(45.9f));
    let _e422 = sprayHash_u0028_vf2_u003b((&param_19));
    b_2 = _e422;
    let _e423 = salt;
    param_20 = (_e423 + vec2(80.2f));
    let _e426 = sprayHash_u0028_vf2_u003b((&param_20));
    c_1 = _e426;
    let _e427 = key;
    let _e428 = vid;
    finger = (_e427 + (vec2<f32>(3.4f, 12.6f) * f32((_e428 / 8i))));
    let _e433 = finger;
    param_21 = (_e433 + vec2(8.9f));
    let _e436 = sprayHash_u0028_vf2_u003b((&param_21));
    let _e437 = a_4;
    along_1 = clamp((_e436 + (0.24f * (_e437 - 0.5f))), 0f, 1f);
    let _e442 = finger;
    param_22 = (_e442 + vec2(45f));
    let _e445 = sprayHash_u0028_vf2_u003b((&param_22));
    let _e446 = b_2;
    family = mix(_e445, _e446, 0.39f);
    let _e448 = family;
    let _e450 = b_2;
    release = ((0.55f * _e448) + (0.12f * (_e450 - 0.5f)));
    let _e454 = along_1;
    let _e456 = release;
    release = (_e456 + (0.13f * _e454));
    let _e458 = age_3;
    let _e459 = release;
    t = max(0f, (_e458 - _e459));
    let _e464 = unnamed.uWind[1u];
    let _e467 = unnamed.uWind[0u];
    across_1 = vec2<f32>(_e464, -(_e467));
    let _e471 = random[1u];
    crestSpan = mix(3.2f, 6.8f, _e471);
    let _e473 = site;
    let _e474 = across_1;
    let _e475 = along_1;
    let _e477 = crestSpan;
    let _e479 = family;
    let _e484 = scale;
    let _e488 = unnamed.uWind;
    let _e489 = along_1;
    let _e492 = random[1u];
    let _e497 = family;
    let _e501 = scale;
    source = ((_e473 + ((_e474 * (((_e475 - 0.5f) * _e477) + ((_e479 - 0.5f) * 0.85f))) * _e484)) + ((_e488 * ((0.38f * sin(((_e489 * 5f) + (6.28f * _e492)))) + (_e497 * 0.46f))) * _e501));
    offset = vec2<f32>(0f, 0f);
    packet = vec2<f32>(0f, 0f);
    elevation = 0f;
    jxx = 1f;
    jzz = 1f;
    jxz = 0f;
    orbital = 0f;
    let _e504 = range;
    let _e507 = range;
    let _e509 = range;
    footprint = mix(max(0.4f, (0.019635f * _e504)), (0.034f * _e507), smoothstep(25f, 28f, _e509));
    let _e512 = footprint;
    let _e514 = footprint;
    let _e519 = unnamed.uW2_[0i][3u];
    let _e521 = footprint;
    let _e523 = footprint;
    let _e528 = unnamed.uW2_[0i][3u];
    let _e530 = source;
    param_23 = _e530;
    let _e531 = t;
    param_24 = _e531;
    param_25 = smoothstep((2.5f * _e512), (5f * _e514), _e519);
    param_26 = smoothstep((5f * _e521), (10f * _e523), _e528);
    let _e532 = shoreSwell_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b((&param_23), (&param_24), (&param_25), (&param_26));
    let _e534 = elevation;
    elevation = (_e534 + _e532.z);
    i_3 = 0i;
    loop {
        let _e536 = i_3;
        if (_e536 < 17i) {
            let _e538 = i_3;
            let _e541 = unnamed.uW[_e538];
            w_1 = _e541;
            let _e542 = i_3;
            let _e545 = unnamed.uW2_[_e542];
            q_1 = _e545;
            let _e546 = i_3;
            let _e547 = (_e546 == 16i);
            phi_1352_ = _e547;
            if _e547 {
                let _e549 = w_1[3u];
                phi_1352_ = (_e549 == 0f);
            }
            let _e552 = phi_1352_;
            if _e552 {
                break;
            }
            let _e554 = w_1[2u];
            omega = sqrt((9.81f * _e554));
            let _e558 = w_1[2u];
            let _e559 = w_1;
            let _e561 = source;
            let _e565 = q_1[2u];
            let _e567 = omega;
            let _e568 = t;
            theta = (((_e558 * dot(_e559.xy, _e561)) + _e565) + (_e567 * _e568));
            let _e571 = theta;
            s_1 = sin(_e571);
            let _e573 = theta;
            co = cos(_e573);
            let _e576 = q_1[0u];
            let _e578 = w_1[2u];
            let _e581 = w_1[3u];
            let _e583 = s_1;
            compression = (((_e576 * _e578) * _e581) * _e583);
            let _e586 = w_1[3u];
            let _e587 = footprint;
            let _e589 = footprint;
            let _e592 = q_1[3u];
            A = (_e586 * smoothstep((2.5f * _e587), (5f * _e589), _e592));
            let _e595 = footprint;
            let _e597 = footprint;
            let _e600 = q_1[3u];
            harmonicLod = smoothstep((5f * _e595), (10f * _e597), _e600);
            let _e602 = i_3;
            param_27 = _e602;
            let _e603 = inWindSet_u0028_i1_u003b((&param_27));
            if _e603 {
                let _e604 = A;
                let _e605 = harmonicLod;
                let _e607 = s_1;
                let _e608 = co;
                let _e611 = packet;
                packet = (_e611 + (vec2<f32>(_e607, _e608) * (_e604 * _e605)));
            }
            let _e614 = q_1[1u];
            let _e615 = harmonicLod;
            shape_2 = (_e614 * _e615);
            let _e617 = A;
            let _e618 = s_1;
            param_28 = _e618;
            let _e619 = co;
            param_29 = _e619;
            let _e620 = shape_2;
            param_30 = _e620;
            let _e621 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_28), (&param_29), (&param_30));
            let _e624 = elevation;
            elevation = (_e624 + (_e617 * _e621.x));
            let _e627 = q_1[0u];
            let _e628 = A;
            let _e630 = co;
            let _e632 = w_1;
            let _e635 = offset;
            offset = (_e635 + (_e632.xy * ((_e627 * _e628) * _e630)));
            let _e637 = compression;
            let _e639 = w_1[0u];
            let _e642 = w_1[0u];
            let _e644 = jxx;
            jxx = (_e644 - ((_e637 * _e639) * _e642));
            let _e646 = compression;
            let _e648 = w_1[1u];
            let _e651 = w_1[1u];
            let _e653 = jzz;
            jzz = (_e653 - ((_e646 * _e648) * _e651));
            let _e655 = compression;
            let _e657 = w_1[0u];
            let _e660 = w_1[1u];
            let _e662 = jxz;
            jxz = (_e662 - ((_e655 * _e657) * _e660));
            let _e665 = q_1[0u];
            let _e667 = w_1[3u];
            let _e669 = omega;
            let _e671 = s_1;
            let _e673 = w_1;
            let _e676 = unnamed.uWind;
            let _e679 = orbital;
            orbital = (_e679 + ((((_e665 * _e667) * _e669) * _e671) * dot(_e673.xy, _e676)));
            continue;
        } else {
            break;
        }
        continuing {
            let _e681 = i_3;
            i_3 = (_e681 + 1i);
        }
    }
    let _e683 = jxx;
    let _e684 = jzz;
    let _e686 = jxz;
    let _e687 = jxz;
    J = ((_e683 * _e684) - (_e686 * _e687));
    let _e690 = packet;
    param_31 = _e690;
    let _e691 = boundSet_u0028_vf2_u003b((&param_31));
    let _e692 = source;
    let _e693 = offset;
    param_32 = (_e692 + _e693);
    let _e695 = t;
    param_33 = _e695;
    let _e696 = passageSwell_u0028_vf2_u003b_f1_u003b((&param_32), (&param_33));
    let _e699 = elevation;
    elevation = (_e699 + (_e691 + _e696.x));
    let _e701 = J;
    let _e703 = elevation;
    let _e705 = unnamed.uSeaHeight;
    crest = ((1f - _e701) + (0.075f * clamp((_e703 / max(0.4f, (0.5f * _e705))), -0.65f, 1f)));
    let _e713 = unnamed.uStrength;
    stripping = smoothstep(0.075f, 0.79f, _e713);
    let _e715 = stripping;
    let _e717 = stripping;
    let _e719 = crest;
    breaking = smoothstep(mix(0.255f, 0.06f, _e715), mix(0.405f, 0.203f, _e717), _e719);
    let _e721 = elevation;
    let _e723 = unnamed.uSeaHeight;
    let _e729 = random[1u];
    let _e731 = stripping;
    let _e734 = breaking;
    breaking = (_e734 * (smoothstep(-0.14f, 0.34f, (_e721 / max(0.5f, (0.43f * _e723)))) * mix(smoothstep(0.48f, 0.9f, _e729), 1f, _e731)));
    let _e736 = along_1;
    let _e739 = random[1u];
    gust = (0.76f + (0.24f * sin(((3.8f * _e736) + (6.28f * _e739)))));
    let _e745 = breaking;
    let _e749 = unnamed.uWindSpeed;
    let _e753 = random[1u];
    let _e756 = random[1u];
    let _e759 = gust;
    let _e761 = scale;
    lift = (((((1.25f + (1.06f * _e745)) + (0.065f * _e749)) + ((0.55f * _e753) * _e756)) * _e759) * sqrt(_e761));
    let _e764 = stripping;
    let _e766 = drops;
    if _e766 {
        local = 1f;
    } else {
        let _e767 = family;
        local = mix(0.6f, 0.91f, _e767);
    }
    let _e769 = local;
    let _e771 = lift;
    lift = (_e771 * (mix(0.36f, 1f, _e764) * _e769));
    let _e773 = c_1;
    kick = mix(0.72f, 1.4f, _e773);
    let _e775 = drops;
    gravity = select(3.6f, 7f, _e775);
    let _e777 = elevation;
    let _e779 = lift;
    let _e780 = kick;
    let _e782 = t;
    let _e785 = gravity;
    let _e787 = t;
    let _e789 = t;
    y = (((_e777 + 0.06f) + ((_e779 * _e780) * _e782)) - (((0.5f * _e785) * _e787) * _e789));
    let _e792 = drops;
    let _e795 = unnamed.uWindSpeed;
    let _e797 = orbital;
    forward = ((select(0.23f, 0.14f, _e792) * _e795) + (max(0f, _e797) * 0.33f));
    let _e801 = drops;
    let _e803 = family;
    let _e807 = unnamed.uWindSpeed;
    drag = ((select(0.21f, 0.13f, _e801) + (0.07f * _e803)) * _e807);
    let _e809 = along_1;
    let _e812 = b_2;
    let _e816 = scale;
    lateral_1 = ((((_e809 - 0.5f) * 0.74f) + ((_e812 - 0.5f) * 0.83f)) * _e816);
    let _e819 = unnamed.uWind;
    let _e820 = forward;
    let _e821 = t;
    let _e823 = drag;
    let _e824 = t;
    let _e826 = t;
    let _e830 = across_1;
    let _e831 = lateral_1;
    let _e833 = t;
    drift = ((_e819 * ((_e820 * _e821) + ((_e823 * _e824) * _e826))) + ((_e830 * _e831) * _e833));
    let _e836 = source;
    let _e837 = offset;
    let _e839 = drift;
    world = ((_e836 + _e837) + _e839);
    let _e841 = age_3;
    let _e842 = release;
    let _e845 = t;
    alive = (smoothstep(0f, 0.1f, (_e841 - _e842)) * (1f - smoothstep(0.69f, 1.5f, _e845)));
    let _e850 = unnamed.uVP;
    let _e852 = world[0u];
    let _e853 = y;
    let _e855 = world[1u];
    unnamed_1.gl_Position = (_e850 * vec4<f32>(_e852, _e853, _e855, 1f));
    let _e860 = random[1u];
    let _e863 = random[1u];
    burst = (0.64f + ((0.36f * _e860) * _e863));
    let _e867 = unnamed.uStrength;
    let _e868 = fade;
    let _e870 = breaking;
    let _e872 = alive;
    let _e874 = burst;
    let _e878 = unnamed_1.gl_Position[3u];
    opacity = (((((_e867 * _e868) * _e870) * _e872) * _e874) * smoothstep(4f, 13f, _e878));
    let _e881 = opacity;
    if (_e881 < 0.002f) {
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let _e884 = drops;
    if _e884 {
        let _e885 = c_1;
        let _e887 = c_1;
        local_1 = (0.01f + ((0.037f * _e885) * _e887));
    } else {
        let _e890 = b_2;
        let _e893 = t;
        let _e896 = c_1;
        local_1 = (((0.18f + (0.3f * _e890)) + (0.73f * _e893)) * (0.81f + (0.4f * _e896)));
    }
    let _e900 = local_1;
    diameter = _e900;
    let _e902 = unnamed.uFocal;
    let _e903 = diameter;
    let _e905 = scale;
    let _e909 = unnamed_1.gl_Position[3u];
    pixel = (((_e902 * _e903) * _e905) / max(0.15f, _e909));
    let _e912 = pixel;
    let _e913 = drops;
    let _e915 = drops;
    pointSize = clamp(_e912, select(2f, 1.2f, _e913), select(76f, 10f, _e915));
    let _e918 = drops;
    if _e918 {
        let _e919 = pixel;
        let _e920 = pixel;
        let _e924 = opacity;
        opacity = (_e924 * min(1f, ((_e919 * _e920) / 1.44f)));
    }
    let _e927 = unnamed.uWind;
    let _e928 = forward;
    let _e929 = drag;
    let _e931 = t;
    let _e935 = across_1;
    let _e936 = lateral_1;
    flow = ((_e927 * (_e928 + ((2f * _e929) * _e931))) + (_e935 * _e936));
    let _e940 = unnamed.uVP;
    let _e942 = flow[0u];
    let _e943 = lift;
    let _e944 = kick;
    let _e946 = gravity;
    let _e947 = t;
    let _e951 = flow[1u];
    motion = (_e940 * vec4<f32>(_e942, ((_e943 * _e944) - (_e946 * _e947)), _e951, 0f));
    let _e954 = motion;
    let _e957 = unnamed_1.gl_Position;
    let _e960 = motion[3u];
    let _e964 = unnamed_1.gl_Position[3u];
    let _e969 = unnamed.uAspect;
    projected = ((_e954.xy - ((_e957.xy * _e960) / vec2(_e964))) * vec2<f32>(_e969, 1f));
    let _e972 = projected;
    let _e974 = normalize((_e972 + vec2<f32>(0.0001f, 0.0001f)));
    let _e975 = salt;
    param_34 = (_e975 + vec2(2f));
    let _e978 = sprayHash_u0028_vf2_u003b((&param_34));
    let _e980 = c_1;
    vJet = vec4<f32>(_e974.x, _e974.y, (_e978 * 31f), _e980);
    let _e984 = opacity;
    let _e985 = t;
    let _e986 = family;
    let _e987 = drops;
    vSpray = vec4<f32>(_e984, _e985, _e986, select(0f, 1f, _e987));
    return;
}

fn main_1() {
    var corner: i32;
    var local_2: i32;
    var offset_1: vec2<f32>;

    pointMain_u0028_();
    let _e18 = gl_VertexIndex_1;
    corner = (_e18 - (i32(floor((f32(_e18) / f32(6i)))) * 6i));
    let _e26 = corner;
    if (_e26 < 3i) {
        let _e28 = corner;
        local_2 = _e28;
    } else {
        let _e29 = corner;
        local_2 = (6i - _e29);
    }
    let _e31 = local_2;
    corner = _e31;
    let _e32 = corner;
    let _e35 = corner;
    offset_1 = ((vec2<f32>(f32((_e32 & 1i)), f32((_e35 >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    let _e43 = offset_1;
    let _e44 = pointSize;
    let _e48 = unnamed.uPointPixel;
    let _e52 = unnamed_1.gl_Position[3u];
    let _e55 = unnamed_1.gl_Position;
    let _e57 = (_e55.xy + (((_e43 * clamp(_e44, 1f, 511f)) * _e48) * _e52));
    unnamed_1.gl_Position[0u] = _e57.x;
    unnamed_1.gl_Position[1u] = _e57.y;
    let _e65 = offset_1[0u];
    let _e67 = offset_1[1u];
    vPointCoord = ((vec2<f32>(_e65, -(_e67)) * 0.5f) + vec2(0.5f));
    return;
}

@vertex 
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    main_1();
    let _e12 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e12);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e14 = vSpray;
    let _e15 = vJet;
    let _e16 = unnamed_1.gl_Position;
    let _e17 = vPointCoord;
    return VertexOutput(_e14, _e15, _e16, _e17);
}
