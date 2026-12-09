// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "ocean" (vert, GLSL sha256 3aebfde769b9).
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
    uWaistRise: f32,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uBoatPos: vec3<f32>,
    uBowHead: vec4<f32>,
    uAftTaper: f32,
    uSternHead: vec2<f32>,
    uVP: mat4x4<f32>,
    uCenter: vec2<f32>,
    uFoamLag: array<vec4<f32>, 17>,
    uGaleSea: vec2<f32>,
    uGustWater: vec4<f32>,
}

struct WindPatches {
    uPatchGrid: array<vec4<u32>, 1024>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member: vec2<f32>,
    @location(3) member_1: vec3<f32>,
    @location(2) member_2: vec3<f32>,
    @location(5) member_3: vec2<f32>,
    @location(6) member_4: f32,
    @location(4) member_5: vec2<f32>,
    @location(1) member_6: vec3<f32>,
    @location(7) member_7: f32,
}

@group(0) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) 
var uShoreTravel_sampler: sampler;
@group(0) @binding(0) 
var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(3) 
var<uniform> unnamed_1: WindPatches;
var<private> aPos_1: vec3<f32>;
var<private> unnamed_2: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vPastCompression: vec2<f32>;
var<private> vShoreSwell: vec3<f32>;
var<private> vPassageFace: vec3<f32>;
var<private> vSetSlope: vec2<f32>;
var<private> vH: f32;
var<private> vXZ: vec2<f32>;
var<private> vWorld: vec3<f32>;
var<private> vWindPuff: f32;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn windCell_u0028_vi2_u003b(cell: ptr<function, vec2<i32>>) -> vec2<f32> {
    var site: vec2<i32>;
    var i: i32;

    let _e9 = (*cell);
    site = (_e9 & vec2<i32>(63i, 63i));
    let _e12 = site[1u];
    let _e15 = site[0u];
    i = ((64i * _e12) + _e15);
    let _e17 = i;
    let _e19 = i;
    let _e30 = unnamed_1.uPatchGrid[(_e17 / 4i)][(_e19 - (i32(floor((f32(_e19) / f32(4i)))) * 4i))];
    return unpack2x16snorm(_e30);
}

fn windPuffAt_u0028_vf2_u003b(xz: ptr<function, vec2<f32>>) -> f32 {
    var grid: vec2<f32>;
    var uv: vec2<f32>;
    var cell_1: vec2<i32>;
    var field: vec2<f32>;
    var param: vec2<i32>;
    var param_1: vec2<i32>;
    var param_2: vec2<i32>;
    var param_3: vec2<i32>;

    let _e18 = (*xz);
    let _e20 = unnamed.uGustWater;
    grid = ((_e18 + _e20.xy) * 0.125f);
    let _e24 = grid;
    uv = fract(_e24);
    let _e26 = grid;
    cell_1 = vec2<i32>(floor(_e26));
    let _e29 = cell_1;
    param = _e29;
    let _e30 = windCell_u0028_vi2_u003b((&param));
    let _e31 = cell_1;
    param_1 = (_e31 + vec2<i32>(1i, 0i));
    let _e33 = windCell_u0028_vi2_u003b((&param_1));
    let _e35 = uv[0u];
    let _e38 = cell_1;
    param_2 = (_e38 + vec2<i32>(0i, 1i));
    let _e40 = windCell_u0028_vi2_u003b((&param_2));
    let _e41 = cell_1;
    param_3 = (_e41 + vec2<i32>(1i, 1i));
    let _e43 = windCell_u0028_vi2_u003b((&param_3));
    let _e45 = uv[0u];
    let _e49 = uv[1u];
    field = mix(mix(_e30, _e33, vec2(_e35)), mix(_e40, _e43, vec2(_e45)), vec2(_e49));
    let _e52 = field;
    let _e55 = unnamed.uGustWater[2u];
    return dot(_e52, vec2<f32>(1f, _e55));
}

fn sternShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b(p: ptr<function, vec3<f32>>, headL: ptr<function, f32>, headR: ptr<function, f32>, L: ptr<function, f32>, halfBeam: ptr<function, f32>) -> f32 {
    var head: f32;
    var aft: f32;
    var x: f32;
    var sideHead: f32;
    var fade: f32;
    var trough: vec2<f32>;
    var jet: vec2<f32>;
    var swell: vec2<f32>;
    var axial: f32;
    var armX: f32;
    var armW: f32;
    var qArm: f32;
    var qTrough: f32;
    var kelvin: f32;
    var phi_1584_: bool;
    var phi_1594_: bool;

    let _e53 = (*headL);
    let _e54 = (*headR);
    head = (0.5f * (_e53 + _e54));
    let _e57 = head;
    let _e58 = (_e57 < 0.002f);
    phi_1584_ = _e58;
    if !(_e58) {
        let _e61 = (*p)[2u];
        let _e62 = (*L);
        phi_1584_ = (_e61 > (-0.44f * _e62));
    }
    let _e66 = phi_1584_;
    phi_1594_ = _e66;
    if !(_e66) {
        let _e69 = (*p)[2u];
        let _e70 = (*L);
        phi_1594_ = (_e69 < (-3.39f * _e70));
    }
    let _e74 = phi_1594_;
    if _e74 {
        return 0f;
    }
    let _e75 = (*L);
    let _e78 = (*p)[2u];
    aft = max(0f, ((-0.44f * _e75) - _e78));
    let _e82 = (*p)[0u];
    x = abs(_e82);
    let _e84 = (*headR);
    let _e85 = (*headL);
    let _e87 = (*p)[0u];
    sideHead = mix(_e84, _e85, smoothstep(-0.2f, 0.2f, _e87));
    let _e90 = (*L);
    let _e92 = aft;
    let _e94 = (*L);
    let _e96 = (*L);
    let _e98 = aft;
    fade = (smoothstep(0f, (0.18f * _e90), _e92) * (1f - smoothstep((1.95f * _e94), (2.95f * _e96), _e98)));
    let _e102 = aft;
    let _e103 = (*L);
    let _e106 = x;
    let _e107 = (*halfBeam);
    trough = vec2<f32>((_e102 / (0.32f * _e103)), (_e106 / max(0.22f, (0.88f * _e107))));
    let _e112 = aft;
    let _e113 = (*L);
    let _e116 = (*L);
    let _e119 = x;
    let _e120 = (*halfBeam);
    let _e122 = aft;
    jet = vec2<f32>(((_e112 - (0.74f * _e113)) / (0.48f * _e116)), (_e119 / max(0.3f, ((1.02f * _e120) + (0.14f * _e122)))));
    let _e128 = aft;
    let _e129 = (*L);
    let _e132 = (*L);
    let _e135 = x;
    let _e136 = (*halfBeam);
    let _e138 = aft;
    swell = vec2<f32>(((_e128 - (1.48f * _e129)) / (0.52f * _e132)), (_e135 / max(0.36f, ((1.15f * _e136) + (0.18f * _e138)))));
    let _e144 = head;
    let _e145 = trough;
    let _e146 = trough;
    let _e151 = jet;
    let _e152 = jet;
    let _e158 = swell;
    let _e159 = swell;
    axial = (_e144 * (((-0.22f * exp(-(dot(_e145, _e146)))) + (0.28f * exp(-(dot(_e151, _e152))))) - (0.11f * exp(-(dot(_e158, _e159))))));
    let _e166 = (*halfBeam);
    let _e168 = aft;
    armX = ((0.6f * _e166) + (0.3536f * _e168));
    let _e171 = (*halfBeam);
    let _e174 = aft;
    armW = ((0.24f + (0.22f * _e171)) + (0.075f * _e174));
    let _e177 = x;
    let _e178 = armX;
    let _e180 = armW;
    qArm = ((_e177 - _e178) / _e180);
    let _e182 = qArm;
    qTrough = (_e182 + 1.15f);
    let _e184 = sideHead;
    let _e186 = qArm;
    let _e188 = qArm;
    let _e191 = qTrough;
    let _e193 = qTrough;
    let _e199 = (*L);
    let _e201 = (*L);
    let _e203 = aft;
    kelvin = (((0.24f * _e184) * (exp((-(_e186) * _e188)) - (0.36f * exp((-(_e191) * _e193))))) * smoothstep((0.08f * _e199), (0.55f * _e201), _e203));
    let _e206 = axial;
    let _e207 = kelvin;
    let _e209 = fade;
    return ((_e206 + _e207) * _e209);
}

fn sternRelief_u0028_vf3_u003b(p_1: ptr<function, vec3<f32>>) -> f32 {
    var L_1: f32;
    var halfBeam_1: f32;
    var gap: f32;
    var param_4: vec3<f32>;
    var param_5: f32;
    var param_6: f32;
    var param_7: f32;
    var param_8: f32;
    var param_9: vec3<f32>;
    var param_10: f32;
    var param_11: f32;
    var param_12: f32;
    var param_13: f32;
    var param_14: vec3<f32>;
    var param_15: f32;
    var param_16: f32;
    var param_17: f32;
    var param_18: f32;
    var phi_1790_: bool;
    var phi_1807_: bool;

    let _e34 = unnamed.uHullSize[2u];
    L_1 = (7f * _e34);
    let _e38 = unnamed.uHullSize[0u];
    halfBeam_1 = (1.12f * _e38);
    let _e42 = unnamed.uHullSize[3u];
    gap = _e42;
    let _e44 = (*p_1)[2u];
    let _e45 = L_1;
    let _e47 = (_e44 > (-0.44f * _e45));
    phi_1790_ = _e47;
    if !(_e47) {
        let _e50 = (*p_1)[2u];
        let _e51 = L_1;
        phi_1790_ = (_e50 < (-3.39f * _e51));
    }
    let _e55 = phi_1790_;
    phi_1807_ = _e55;
    if !(_e55) {
        let _e58 = (*p_1)[0u];
        let _e60 = gap;
        let _e61 = halfBeam_1;
        let _e63 = L_1;
        phi_1807_ = (abs(_e58) > (((_e60 + _e61) + (1.45f * _e63)) + 2.4f));
    }
    let _e69 = phi_1807_;
    if _e69 {
        return 0f;
    }
    let _e70 = gap;
    if (_e70 < 0.01f) {
        let _e72 = (*p_1);
        param_4 = _e72;
        let _e75 = unnamed.uSternHead[0u];
        param_5 = _e75;
        let _e78 = unnamed.uSternHead[1u];
        param_6 = _e78;
        let _e79 = L_1;
        param_7 = _e79;
        let _e80 = halfBeam_1;
        param_8 = _e80;
        let _e81 = sternShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b((&param_4), (&param_5), (&param_6), (&param_7), (&param_8));
        return _e81;
    }
    let _e82 = (*p_1);
    let _e83 = gap;
    param_9 = (_e82 - vec3<f32>(_e83, 0f, 0f));
    let _e88 = unnamed.uSternHead[0u];
    param_10 = _e88;
    let _e91 = unnamed.uSternHead[0u];
    param_11 = _e91;
    let _e92 = L_1;
    param_12 = _e92;
    let _e93 = halfBeam_1;
    param_13 = _e93;
    let _e94 = sternShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b((&param_9), (&param_10), (&param_11), (&param_12), (&param_13));
    let _e95 = (*p_1);
    let _e96 = gap;
    param_14 = (_e95 + vec3<f32>(_e96, 0f, 0f));
    let _e101 = unnamed.uSternHead[1u];
    param_15 = _e101;
    let _e104 = unnamed.uSternHead[1u];
    param_16 = _e104;
    let _e105 = L_1;
    param_17 = _e105;
    let _e106 = halfBeam_1;
    param_18 = _e106;
    let _e107 = sternShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b_f1_u003b((&param_14), (&param_15), (&param_16), (&param_17), (&param_18));
    return (_e94 + _e107);
}

fn waistRiseAt_u0028_f1_u003b(z: ptr<function, f32>) -> f32 {
    let _e8 = unnamed.uWaistRise;
    let _e9 = (*z);
    let _e12 = (*z);
    return ((_e8 * smoothstep(-6.55f, -3.8f, _e9)) * (1f - smoothstep(7.4f, 10f, _e12)));
}

fn wettedBeam_u0028_f1_u003b_f1_u003b_f1_u003b_f1_u003b(z_1: ptr<function, f32>, y: ptr<function, f32>, L_2: ptr<function, f32>, halfBeam_2: ptr<function, f32>) -> vec2<f32> {
    var t: f32;
    var depth: f32;
    var beam: f32;
    var local: f32;
    var deck: f32;
    var param_19: f32;
    var keel: f32;
    var section: f32;

    let _e30 = (*z_1);
    let _e32 = (*L_2);
    t = clamp(((2f * _e30) / _e32), -1f, 1f);
    let _e37 = unnamed.uHullSize[1u];
    depth = _e37;
    let _e38 = (*halfBeam_2);
    let _e39 = t;
    if (_e39 > 0f) {
        let _e41 = t;
        let _e42 = t;
        local = pow(max(0f, (1f - (_e41 * _e42))), 0.62f);
    } else {
        let _e48 = unnamed.uAftTaper;
        let _e49 = t;
        let _e51 = t;
        local = sqrt(max(0f, (1f - ((_e48 * _e49) * _e51))));
    }
    let _e56 = local;
    beam = (_e38 * _e56);
    let _e58 = t;
    let _e61 = t;
    let _e65 = t;
    let _e69 = t;
    let _e74 = depth;
    let _e76 = (*z_1);
    param_19 = _e76;
    let _e77 = waistRiseAt_u0028_f1_u003b((&param_19));
    deck = ((((0.62f + ((0.36f * max(_e58, 0f)) * max(_e61, 0f))) + ((0.08f * max(-(_e65), 0f)) * max(-(_e69), 0f))) * _e74) + _e77);
    let _e79 = t;
    let _e87 = depth;
    keel = (((-0.62f * (1f - pow(((abs(_e79) * 3.5f) / 3.62f), 3f))) - 0.02f) * _e87);
    let _e89 = (*y);
    let _e90 = keel;
    let _e92 = deck;
    let _e93 = keel;
    section = pow(clamp(((_e89 - _e90) / (_e92 - _e93)), 0f, 1f), 1.1764706f);
    let _e98 = beam;
    let _e99 = section;
    let _e100 = section;
    let _e105 = depth;
    let _e107 = depth;
    let _e109 = (*y);
    let _e110 = keel;
    return vec2<f32>((_e98 * pow((_e99 * (2f - _e100)), 0.3f)), smoothstep((-0.07f * _e105), (0.12f * _e107), (_e109 - _e110)));
}

fn bowShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b(p_2: ptr<function, vec3<f32>>, head_1: ptr<function, f32>, L_3: ptr<function, f32>, halfBeam_3: ptr<function, f32>) -> vec4<f32> {
    var run: f32;
    var section_1: vec2<f32>;
    var param_20: f32;
    var param_21: f32;
    var param_22: f32;
    var param_23: f32;
    var stem: f32;
    var reach: f32;
    var rounding: f32;
    var radial: f32;
    var offset: f32;
    var aft_1: f32;
    var widthFree: f32;
    var qFree: f32;
    var curl: f32;
    var freeEnd: f32;
    var freeHead: f32;
    var grad: f32;
    var freeWave: vec4<f32>;
    var s: f32;
    var x_1: f32;
    var ridge: f32;
    var width: f32;
    var q: f32;
    var lip: f32;
    var trough_1: f32;
    var rise: f32;
    var fall: f32;
    var start: f32;
    var end: f32;
    var envelope: f32;
    var profile: f32;
    var lateral: f32;
    var beamSlope: f32;
    var param_24: f32;
    var param_25: f32;
    var param_26: f32;
    var param_27: f32;
    var dz: f32;
    var seamWidth: f32;
    var seam: f32;
    var rail: f32;
    var railHead: f32;
    var railSlope: f32;

    let _e99 = (*L_3);
    let _e102 = (*p_2)[2u];
    run = ((0.5f * _e99) - _e102);
    let _e105 = (*p_2)[2u];
    param_20 = _e105;
    let _e107 = (*p_2)[1u];
    param_21 = _e107;
    let _e108 = (*L_3);
    param_22 = _e108;
    let _e109 = (*halfBeam_3);
    param_23 = _e109;
    let _e110 = wettedBeam_u0028_f1_u003b_f1_u003b_f1_u003b_f1_u003b((&param_20), (&param_21), (&param_22), (&param_23));
    section_1 = _e110;
    let _e111 = (*head_1);
    if (_e111 < 0.001f) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    let _e113 = (*L_3);
    let _e116 = (*p_2)[1u];
    let _e119 = unnamed.uHullSize[1u];
    stem = ((0.5f * _e113) * min(1f, (1.0342857f * pow(clamp((((_e116 / _e119) + 0.64f) / 0.62f), 0f, 1f), 0.33333334f))));
    let _e128 = (*L_3);
    let _e130 = (*head_1);
    reach = min((0.07f * _e128), (2.2f * _e130));
    let _e133 = (*halfBeam_3);
    rounding = (0.13f + (0.24f * _e133));
    let _e137 = (*p_2)[0u];
    let _e139 = (*p_2)[0u];
    let _e141 = rounding;
    let _e142 = rounding;
    radial = sqrt(((_e137 * _e139) + (_e141 * _e142)));
    let _e147 = (*p_2)[2u];
    let _e148 = stem;
    let _e150 = reach;
    let _e153 = radial;
    let _e154 = rounding;
    offset = ((0.36f * ((_e147 - _e148) - _e150)) + (0.933f * (_e153 - _e154)));
    let _e158 = stem;
    let _e160 = (*p_2)[2u];
    aft_1 = max(0f, (_e158 - _e160));
    let _e163 = (*halfBeam_3);
    let _e166 = aft_1;
    widthFree = ((0.095f + (0.12f * _e163)) + (0.035f * _e166));
    let _e169 = offset;
    let _e170 = widthFree;
    qFree = (_e169 / _e170);
    let _e172 = qFree;
    let _e174 = qFree;
    curl = exp((-(_e172) * _e174));
    let _e177 = (*L_3);
    let _e179 = (*L_3);
    let _e181 = aft_1;
    freeEnd = (1f - smoothstep((0.66f * _e177), (1.18f * _e179), _e181));
    let _e184 = (*head_1);
    let _e186 = freeEnd;
    freeHead = ((0.9f * _e184) * _e186);
    let _e188 = qFree;
    let _e190 = curl;
    let _e192 = freeHead;
    let _e194 = widthFree;
    grad = ((((-2f * _e188) * _e190) * _e192) / _e194);
    let _e196 = freeHead;
    let _e197 = curl;
    let _e199 = grad;
    let _e202 = (*p_2)[0u];
    let _e204 = radial;
    let _e206 = grad;
    let _e208 = curl;
    let _e209 = freeHead;
    let _e211 = widthFree;
    freeWave = vec4<f32>((_e196 * _e197), (((_e199 * 0.933f) * _e202) / _e204), (_e206 * 0.36f), ((_e208 * _e209) / _e211));
    let _e215 = section_1[1u];
    let _e216 = (*head_1);
    (*head_1) = (_e216 * _e215);
    let _e218 = (*head_1);
    if (_e218 < 0.001f) {
        let _e220 = freeWave;
        return _e220;
    }
    let _e221 = run;
    s = max(_e221, 0f);
    let _e224 = (*p_2)[0u];
    x_1 = abs(_e224);
    let _e227 = section_1[0u];
    let _e229 = s;
    ridge = ((_e227 + 0.045f) + (0.128f * _e229));
    let _e232 = (*halfBeam_3);
    let _e235 = s;
    width = ((0.14f + (0.16f * _e232)) + (0.059f * _e235));
    let _e238 = x_1;
    let _e239 = ridge;
    let _e241 = width;
    q = ((_e238 - _e239) / _e241);
    let _e243 = q;
    let _e245 = q;
    lip = exp((-(_e243) * _e245));
    let _e248 = q;
    let _e251 = q;
    trough_1 = exp(((-1.5f * (_e248 - 1.38f)) * (_e251 - 1.38f)));
    let _e255 = run;
    let _e257 = (*L_3);
    rise = clamp(((_e255 + 0.1f) / ((0.085f * _e257) + 0.08f)), 0f, 1f);
    let _e262 = run;
    let _e263 = (*L_3);
    let _e266 = (*L_3);
    fall = clamp(((_e262 - (0.15f * _e263)) / (0.74f * _e266)), 0f, 1f);
    let _e270 = rise;
    let _e271 = rise;
    let _e273 = rise;
    start = ((_e270 * _e271) * (3f - (2f * _e273)));
    let _e277 = fall;
    let _e278 = fall;
    let _e280 = fall;
    end = (1f - ((_e277 * _e278) * (3f - (2f * _e280))));
    let _e285 = start;
    let _e286 = end;
    let _e288 = (*head_1);
    envelope = ((_e285 * _e286) * _e288);
    let _e290 = lip;
    let _e291 = trough_1;
    profile = (_e290 - (0.26f * _e291));
    let _e294 = envelope;
    let _e295 = q;
    let _e297 = lip;
    let _e299 = q;
    let _e302 = trough_1;
    let _e306 = width;
    lateral = ((_e294 * (((-2f * _e295) * _e297) + ((0.78f * (_e299 - 1.38f)) * _e302))) / _e306);
    let _e309 = (*p_2)[2u];
    param_24 = (_e309 + 0.09f);
    let _e312 = (*p_2)[1u];
    param_25 = _e312;
    let _e313 = (*L_3);
    param_26 = _e313;
    let _e314 = (*halfBeam_3);
    param_27 = _e314;
    let _e315 = wettedBeam_u0028_f1_u003b_f1_u003b_f1_u003b_f1_u003b((&param_24), (&param_25), (&param_26), (&param_27));
    let _e318 = section_1[0u];
    beamSlope = ((_e315.x - _e318) / 0.09f);
    let _e321 = lateral;
    let _e323 = beamSlope;
    let _e325 = q;
    let _e329 = (*head_1);
    let _e330 = profile;
    let _e332 = start;
    let _e334 = fall;
    let _e336 = fall;
    let _e339 = (*L_3);
    let _e342 = end;
    let _e344 = rise;
    let _e346 = rise;
    let _e349 = (*L_3);
    dz = ((-(_e321) * ((_e323 - 0.128f) - (0.059f * _e325))) + ((_e329 * _e330) * (((((_e332 * 6f) * _e334) * (1f - _e336)) / (0.74f * _e339)) - ((((_e342 * 6f) * _e344) * (1f - _e346)) / ((0.085f * _e349) + 0.08f)))));
    let _e356 = (*halfBeam_3);
    let _e359 = s;
    seamWidth = ((0.065f + (0.11f * _e356)) + (0.012f * _e359));
    let _e362 = x_1;
    let _e364 = section_1[0u];
    let _e367 = seamWidth;
    seam = (((_e362 - _e364) - 0.026f) / _e367);
    let _e369 = seam;
    let _e371 = seam;
    rail = exp((-(_e369) * _e371));
    let _e374 = (*head_1);
    let _e375 = start;
    let _e377 = (*L_3);
    let _e379 = (*L_3);
    let _e381 = run;
    railHead = (((_e374 * _e375) * (1f - smoothstep((0.91f * _e377), (1.015f * _e379), _e381))) * 0.53f);
    let _e386 = seam;
    let _e388 = rail;
    let _e390 = railHead;
    let _e392 = seamWidth;
    railSlope = ((((-2f * _e386) * _e388) * _e390) / _e392);
    let _e394 = freeWave;
    let _e395 = envelope;
    let _e396 = profile;
    let _e398 = rail;
    let _e399 = railHead;
    let _e402 = lateral;
    let _e403 = railSlope;
    let _e406 = (*p_2)[0u];
    let _e409 = dz;
    let _e410 = railSlope;
    let _e411 = beamSlope;
    let _e414 = lip;
    let _e415 = envelope;
    let _e417 = width;
    let _e419 = rail;
    let _e420 = railHead;
    let _e422 = seamWidth;
    return (_e394 + vec4<f32>(((_e395 * _e396) + (_e398 * _e399)), ((_e402 + _e403) * sign(_e406)), (_e409 - (_e410 * _e411)), (((_e414 * _e415) / _e417) + ((_e419 * _e420) / _e422))));
}

fn bowWave_u0028_vf3_u003b(p_3: ptr<function, vec3<f32>>) -> vec4<f32> {
    var L_4: f32;
    var halfBeam_4: f32;
    var gap_1: f32;
    var param_28: vec3<f32>;
    var param_29: f32;
    var param_30: f32;
    var param_31: f32;
    var port: vec3<f32>;
    var star: vec3<f32>;
    var param_32: vec3<f32>;
    var param_33: f32;
    var param_34: f32;
    var param_35: f32;
    var param_36: vec3<f32>;
    var param_37: f32;
    var param_38: f32;
    var param_39: f32;
    var phi_1477_: bool;
    var phi_1494_: bool;

    let _e36 = unnamed.uHullSize[2u];
    L_4 = (7f * _e36);
    let _e40 = unnamed.uHullSize[0u];
    halfBeam_4 = (1.12f * _e40);
    let _e44 = unnamed.uHullSize[3u];
    gap_1 = _e44;
    let _e46 = (*p_3)[2u];
    let _e47 = L_4;
    let _e49 = (_e46 > (0.66f * _e47));
    phi_1477_ = _e49;
    if !(_e49) {
        let _e52 = (*p_3)[2u];
        let _e53 = L_4;
        phi_1477_ = (_e52 < (-0.72f * _e53));
    }
    let _e57 = phi_1477_;
    phi_1494_ = _e57;
    if !(_e57) {
        let _e60 = (*p_3)[0u];
        let _e62 = gap_1;
        let _e63 = halfBeam_4;
        let _e65 = L_4;
        phi_1494_ = (abs(_e60) > (((_e62 + _e63) + (0.46f * _e65)) + 1.6f));
    }
    let _e71 = phi_1494_;
    if _e71 {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    let _e72 = gap_1;
    if (_e72 < 0.01f) {
        let _e76 = unnamed.uBowHead[1u];
        let _e79 = unnamed.uBowHead[0u];
        let _e81 = (*p_3)[0u];
        let _e84 = (*p_3);
        param_28 = _e84;
        param_29 = mix(_e76, _e79, smoothstep(-0.13f, 0.13f, _e81));
        let _e85 = L_4;
        param_30 = _e85;
        let _e86 = halfBeam_4;
        param_31 = _e86;
        let _e87 = bowShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b((&param_28), (&param_29), (&param_30), (&param_31));
        return _e87;
    }
    let _e88 = (*p_3);
    let _e89 = gap_1;
    port = (_e88 - vec3<f32>(_e89, 0f, 0f));
    let _e92 = (*p_3);
    let _e93 = gap_1;
    star = (_e92 + vec3<f32>(_e93, 0f, 0f));
    let _e98 = unnamed.uBowHead[1u];
    let _e101 = unnamed.uBowHead[0u];
    let _e103 = port[0u];
    let _e106 = port;
    param_32 = _e106;
    param_33 = mix(_e98, _e101, smoothstep(-0.13f, 0.13f, _e103));
    let _e107 = L_4;
    param_34 = _e107;
    let _e108 = halfBeam_4;
    param_35 = _e108;
    let _e109 = bowShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b((&param_32), (&param_33), (&param_34), (&param_35));
    let _e112 = unnamed.uBowHead[2u];
    let _e115 = unnamed.uBowHead[3u];
    let _e117 = star[0u];
    let _e120 = star;
    param_36 = _e120;
    param_37 = mix(_e112, _e115, smoothstep(-0.13f, 0.13f, _e117));
    let _e121 = L_4;
    param_38 = _e121;
    let _e122 = halfBeam_4;
    param_39 = _e122;
    let _e123 = bowShoulder_u0028_vf3_u003b_f1_u003b_f1_u003b_f1_u003b((&param_36), (&param_37), (&param_38), (&param_39));
    return (_e109 + _e123);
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

fn passageProfile_u0028_f1_u003b(a: ptr<function, f32>) -> vec2<f32> {
    var b: f32;
    var lip_1: f32;
    var lee: f32;

    let _e11 = (*a);
    b = ((_e11 + 1.35f) * 0.64f);
    let _e14 = (*a);
    let _e15 = (*a);
    lip_1 = max(0f, (1f - (_e14 * _e15)));
    let _e19 = b;
    let _e20 = b;
    lee = max(0f, (1f - (_e19 * _e20)));
    let _e24 = lip_1;
    let _e25 = lip_1;
    let _e27 = lip_1;
    let _e29 = lee;
    let _e31 = lee;
    let _e33 = lee;
    let _e36 = b;
    let _e38 = lee;
    let _e40 = lee;
    let _e42 = (*a);
    let _e43 = lip_1;
    let _e45 = lip_1;
    return vec2<f32>((((_e24 * _e25) * _e27) - (((0.59f * _e29) * _e31) * _e33)), (6f * ((((0.3776f * _e36) * _e38) * _e40) - ((_e42 * _e43) * _e45))));
}

fn stormSwell_u0028_vf2_u003b_f1_u003b(p_4: ptr<function, vec2<f32>>, age: ptr<function, f32>) -> vec4<f32> {
    var result: vec4<f32>;
    var i_1: i32;
    var train: vec4<f32>;
    var phase: f32;
    var a_1: f32;
    var profile_1: vec2<f32>;
    var param_40: f32;

    result = vec4<f32>(0f, 0f, 0f, 0f);
    i_1 = 0i;
    loop {
        let _e25 = i_1;
        if (_e25 < 2i) {
            let _e27 = i_1;
            let _e30 = unnamed.uStormSwell[_e27];
            train = _e30;
            let _e32 = train[3u];
            if (_e32 <= 0f) {
                continue;
            }
            let _e34 = (*p_4);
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
            param_40 = _e57;
            let _e58 = passageProfile_u0028_f1_u003b((&param_40));
            let _e60 = train[3u];
            profile_1 = (_e58 * _e60);
            let _e63 = profile_1[0u];
            let _e65 = result[0u];
            result[0u] = (_e65 + _e63);
            let _e69 = profile_1[1u];
            let _e70 = train;
            let _e75 = result;
            let _e77 = (_e75.yz + ((_e70.xy * _e69) / vec2(14f)));
            result[1u] = _e77.x;
            result[2u] = _e77.y;
            let _e83 = result[3u];
            let _e85 = profile_1[0u];
            result[3u] = max(_e83, (max(_e85, 0f) / 14f));
            continue;
        } else {
            break;
        }
        continuing {
            let _e90 = i_1;
            i_1 = (_e90 + 1i);
        }
    }
    let _e92 = result;
    return _e92;
}

fn passageSwell_u0028_vf2_u003b_f1_u003b(p_5: ptr<function, vec2<f32>>, age_1: ptr<function, f32>) -> vec4<f32> {
    var result_1: vec4<f32>;
    var param_41: vec2<f32>;
    var param_42: f32;
    var fromBody: vec2<f32>;
    var lateral_1: vec2<f32>;
    var run_1: f32;
    var across: f32;
    var span: f32;
    var width_1: f32;
    var a_2: f32;
    var rise_1: f32;
    var tail: f32;
    var lead: f32;
    var follow: f32;
    var amplitude: f32;
    var profile_2: vec2<f32>;
    var param_43: f32;
    var slope: f32;
    var edgeSlope: f32;
    var along: f32;
    var i_2: i32;
    var front: vec4<f32>;
    var d: vec2<f32>;
    var radius: f32;
    var width_2: f32;
    var dist: f32;
    var a_3: f32;
    var profile_3: vec2<f32>;
    var param_44: f32;
    var radial_1: vec2<f32>;
    var axis: vec2<f32>;
    var facing: f32;
    var spread: f32;
    var amplitude_1: f32;
    var slope_1: f32;
    var phi_405_: bool;
    var phi_449_: bool;

    let _e73 = (*p_5);
    param_41 = _e73;
    let _e74 = (*age_1);
    param_42 = _e74;
    let _e75 = stormSwell_u0028_vf2_u003b_f1_u003b((&param_41), (&param_42));
    result_1 = _e75;
    let _e78 = unnamed.uPassageWater[2u];
    let _e79 = (_e78 <= 0f);
    phi_405_ = _e79;
    if !(_e79) {
        let _e81 = (*p_5);
        let _e83 = unnamed.uPassageWater;
        phi_405_ = any((abs((_e81 - _e83.xy)) > vec2<f32>(2100f, 2100f)));
    }
    let _e90 = phi_405_;
    if _e90 {
        let _e91 = result_1;
        return _e91;
    }
    let _e92 = (*p_5);
    let _e94 = unnamed.uPassageWater;
    fromBody = (_e92 - _e94.xy);
    let _e99 = unnamed.uPassageHull[1u];
    let _e102 = unnamed.uPassageHull[0u];
    lateral_1 = vec2<f32>(_e99, -(_e102));
    let _e105 = fromBody;
    let _e107 = unnamed.uPassageHull;
    run_1 = (156f - dot(_e105, _e107.xy));
    let _e111 = fromBody;
    let _e112 = lateral_1;
    across = dot(_e111, _e112);
    let _e114 = run_1;
    let _e116 = run_1;
    let _e118 = ((_e114 > -18f) && (_e116 < 355f));
    phi_449_ = _e118;
    if _e118 {
        let _e119 = across;
        phi_449_ = (abs(_e119) < 245f);
    }
    let _e123 = phi_449_;
    if _e123 {
        let _e124 = run_1;
        let _e125 = run_1;
        span = (65f + (_e124 * (0.48f - (0.00033f * _e125))));
        let _e130 = run_1;
        width_1 = (15f + (0.042f * _e130));
        let _e133 = across;
        let _e135 = span;
        let _e137 = width_1;
        a_2 = ((abs(_e133) - _e135) / _e137);
        let _e139 = run_1;
        rise_1 = clamp(((_e139 + 18f) / 70f), 0f, 1f);
        let _e143 = run_1;
        tail = clamp(((_e143 - 152f) / 203f), 0f, 1f);
        let _e147 = rise_1;
        let _e148 = rise_1;
        let _e150 = rise_1;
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
        param_43 = _e169;
        let _e170 = passageProfile_u0028_f1_u003b((&param_43));
        profile_2 = _e170;
        let _e171 = amplitude;
        let _e173 = profile_2[1u];
        let _e175 = width_1;
        slope = ((_e171 * _e173) / _e175);
        let _e177 = run_1;
        let _e180 = a_2;
        edgeSlope = ((0.48f - (0.00066f * _e177)) + (0.042f * _e180));
        let _e185 = unnamed.uPassageHull[2u];
        let _e186 = rise_1;
        let _e188 = rise_1;
        let _e191 = follow;
        let _e194 = lead;
        let _e196 = tail;
        let _e198 = tail;
        along = (_e185 * (((((6f * _e186) * (1f - _e188)) * _e191) / 70f) - ((((_e194 * 6f) * _e196) * (1f - _e198)) / 203f)));
        let _e204 = amplitude;
        let _e206 = profile_2[0u];
        let _e209 = result_1[0u];
        result_1[0u] = (_e209 + (_e204 * _e206));
        let _e212 = across;
        let _e214 = lateral_1;
        let _e216 = slope;
        let _e219 = unnamed.uPassageHull;
        let _e221 = slope;
        let _e222 = edgeSlope;
        let _e225 = profile_2[0u];
        let _e226 = along;
        let _e231 = result_1;
        let _e233 = (_e231.yz + (((_e214 * sign(_e212)) * _e216) + (_e219.xy * ((_e221 * _e222) - (_e225 * _e226)))));
        result_1[1u] = _e233.x;
        result_1[2u] = _e233.y;
        let _e239 = result_1[3u];
        let _e240 = amplitude;
        let _e242 = profile_2[0u];
        let _e245 = width_1;
        result_1[3u] = max(_e239, ((_e240 * max(_e242, 0f)) / _e245));
    }
    i_2 = 0i;
    loop {
        let _e249 = i_2;
        if (_e249 < 6i) {
            let _e251 = i_2;
            let _e254 = unnamed.uPassageFront[_e251];
            front = _e254;
            let _e255 = (*p_5);
            let _e256 = front;
            d = (_e255 - _e256.xy);
            let _e260 = front[2u];
            let _e261 = (*age_1);
            radius = (_e260 - (17.5f * _e261));
            let _e264 = radius;
            width_2 = (24f + (0.014f * _e264));
            let _e267 = d;
            let _e268 = d;
            dist = sqrt((dot(_e267, _e268) + 16f));
            let _e272 = dist;
            let _e273 = radius;
            let _e275 = width_2;
            a_3 = ((_e272 - _e273) / _e275);
            let _e277 = radius;
            let _e279 = a_3;
            let _e282 = a_3;
            if (((_e277 <= 0f) || (_e279 > 1f)) || (_e282 < -3f)) {
                continue;
            }
            let _e285 = a_3;
            param_44 = _e285;
            let _e286 = passageProfile_u0028_f1_u003b((&param_44));
            profile_3 = _e286;
            let _e287 = d;
            let _e288 = dist;
            radial_1 = (_e287 / vec2(_e288));
            let _e291 = i_2;
            let _e294 = unnamed.uPassageAxis[_e291].value.xy;
            axis = _e294;
            let _e295 = radial_1;
            let _e296 = axis;
            facing = dot(_e295, _e296);
            let _e298 = facing;
            spread = (0.5f + (0.5f * _e298));
            let _e302 = front[3u];
            let _e303 = spread;
            let _e305 = spread;
            amplitude_1 = (_e302 * (0.2f + ((0.8f * _e303) * _e305)));
            let _e309 = amplitude_1;
            let _e311 = profile_3[1u];
            let _e313 = width_2;
            slope_1 = ((_e309 * _e311) / _e313);
            let _e315 = amplitude_1;
            let _e317 = profile_3[0u];
            let _e320 = result_1[0u];
            result_1[0u] = (_e320 + (_e315 * _e317));
            let _e323 = slope_1;
            let _e324 = radial_1;
            let _e327 = front[3u];
            let _e329 = profile_3[0u];
            let _e332 = spread;
            let _e334 = axis;
            let _e335 = facing;
            let _e336 = radial_1;
            let _e340 = dist;
            let _e344 = result_1;
            let _e346 = (_e344.yz + ((_e324 * _e323) + (((_e334 - (_e336 * _e335)) * (((_e327 * _e329) * 0.8f) * _e332)) / vec2(_e340))));
            result_1[1u] = _e346.x;
            result_1[2u] = _e346.y;
            let _e352 = result_1[3u];
            let _e353 = amplitude_1;
            let _e355 = profile_3[0u];
            let _e358 = width_2;
            result_1[3u] = max(_e352, ((_e353 * max(_e355, 0f)) / _e358));
            continue;
        } else {
            break;
        }
        continuing {
            let _e362 = i_2;
            i_2 = (_e362 + 1i);
        }
    }
    let _e364 = result_1;
    return _e364;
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

fn inWindSet_u0028_i1_u003b(i_3: ptr<function, i32>) -> bool {
    let _e3 = (*i_3);
    let _e5 = (*i_3);
    return ((_e3 >= 3i) && (_e5 < 12i));
}

fn shoreSwellControl_u0028_vf2_u003b_vf2_u003b_f1_u003b(material: ptr<function, vec2<f32>>, axis_1: ptr<function, vec2<f32>>, amplitude_2: ptr<function, f32>) -> vec2<f32> {
    var layer: i32;
    var region: vec4<f32>;
    var d_1: vec2<f32>;
    var uv_1: vec2<f32>;
    var edge: f32;
    var field_1: vec3<f32>;
    var weight: f32;
    var phi_157_: bool;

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
            phi_157_ = _e43;
            if !(_e43) {
                let _e45 = d_1;
                phi_157_ = any((abs(_e45) > vec2<f32>(0.67f, 0.67f)));
            }
            let _e50 = phi_157_;
            if _e50 {
                continue;
            }
            let _e51 = d_1;
            let _e52 = (*axis_1);
            let _e54 = d_1;
            let _e56 = (*axis_1)[1u];
            let _e58 = (*axis_1)[0u];
            uv_1 = (vec2<f32>(dot(_e51, _e52), dot(_e54, vec2<f32>(_e56, -(_e58)))) + vec2(0.5f));
            let _e66 = uv_1[0u];
            let _e70 = uv_1[1u];
            edge = (0.5f - max(abs((_e66 - 0.5f)), abs((_e70 - 0.5f))));
            let _e75 = edge;
            if (_e75 <= 0.035f) {
                continue;
            }
            let _e77 = uv_1;
            let _e78 = layer;
            let _e82 = vec3<f32>(_e77.x, _e77.y, f32(_e78));
            let _e88 = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(_e82.x, _e82.y), i32(_e82.z), 0f);
            field_1 = _e88.xyz;
            let _e91 = region[3u];
            let _e92 = edge;
            weight = (_e91 * smoothstep(0.035f, 0.19f, _e92));
            let _e96 = field_1[0u];
            let _e98 = field_1[1u];
            let _e100 = field_1[2u];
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

fn shoreSwell_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b(q_1: ptr<function, vec2<f32>>, age_2: ptr<function, f32>, lod: ptr<function, f32>, harmonic: ptr<function, f32>) -> vec3<f32> {
    var w: vec4<f32>;
    var b_1: vec4<f32>;
    var field_2: vec2<f32>;
    var param_45: vec2<f32>;
    var param_46: vec2<f32>;
    var param_47: f32;
    var phase_1: f32;
    var moved: f32;
    var shape_1: f32;
    var correction: f32;
    var param_48: f32;
    var param_49: f32;
    var param_50: f32;
    var param_51: f32;
    var param_52: f32;
    var param_53: f32;

    let _e32 = unnamed.uW[0i];
    w = _e32;
    let _e35 = unnamed.uW2_[0i];
    b_1 = _e35;
    let _e36 = (*q_1);
    param_45 = _e36;
    let _e37 = w;
    param_46 = _e37.xy;
    let _e40 = w[3u];
    param_47 = _e40;
    let _e41 = shoreSwellControl_u0028_vf2_u003b_vf2_u003b_f1_u003b((&param_45), (&param_46), (&param_47));
    field_2 = _e41;
    let _e42 = field_2;
    if all((_e42 == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let _e46 = w[2u];
    let _e47 = w;
    let _e49 = (*q_1);
    let _e53 = b_1[2u];
    let _e56 = w[2u];
    let _e59 = (*age_2);
    phase_1 = (((_e46 * dot(_e47.xy, _e49)) + _e53) + (sqrt((9.81f * _e56)) * _e59));
    let _e62 = phase_1;
    let _e64 = field_2[0u];
    moved = (_e62 + _e64);
    let _e67 = b_1[1u];
    let _e68 = (*harmonic);
    shape_1 = (_e67 * _e68);
    let _e71 = field_2[1u];
    let _e73 = moved;
    let _e75 = moved;
    param_48 = sin(_e73);
    param_49 = cos(_e75);
    let _e77 = shape_1;
    param_50 = _e77;
    let _e78 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_48), (&param_49), (&param_50));
    let _e81 = phase_1;
    let _e83 = phase_1;
    param_51 = sin(_e81);
    param_52 = cos(_e83);
    let _e85 = shape_1;
    param_53 = _e85;
    let _e86 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_51), (&param_52), (&param_53));
    correction = (((1f + _e71) * _e78.x) - _e86.x);
    let _e89 = field_2;
    let _e91 = w[3u];
    let _e92 = (*lod);
    let _e94 = correction;
    return vec3<f32>(_e89.x, _e89.y, ((_e91 * _e92) * _e94));
}

fn curveDrop_u0028_vf2_u003b(rel: ptr<function, vec2<f32>>) -> f32 {
    let _e2 = (*rel);
    let _e3 = (*rel);
    return (dot(_e2, _e3) * 0.00000007848f);
}

fn main_1() {
    var xz_1: vec2<f32>;
    var sp: f32;
    var flatClip: vec4<f32>;
    var param_54: vec2<f32>;
    var focal: vec2<f32>;
    var guard: f32;
    var P: vec3<f32>;
    var packet: vec2<f32>;
    var gradSin: vec2<f32>;
    var gradCos: vec2<f32>;
    var param_55: vec2<f32>;
    var param_56: f32;
    var param_57: f32;
    var param_58: f32;
    var i_4: i32;
    var w_1: vec4<f32>;
    var w2_: vec4<f32>;
    var lod_1: f32;
    var th: f32;
    var s_2: f32;
    var c_1: f32;
    var A: f32;
    var lag: vec4<f32>;
    var harmonicLod: f32;
    var bound: f32;
    var param_59: i32;
    var sc_1: vec2<f32>;
    var param_60: f32;
    var param_61: f32;
    var param_62: f32;
    var passage: vec4<f32>;
    var param_63: vec2<f32>;
    var param_64: f32;
    var param_65: vec2<f32>;
    var partials: vec2<f32>;
    var rel_1: vec2<f32>;
    var bowRange: f32;
    var sternRange: f32;
    var local_1: vec3<f32>;
    var meshFade: f32;
    var param_66: vec3<f32>;
    var param_67: vec3<f32>;
    var param_68: vec2<f32>;
    var param_69: vec2<f32>;
    var phi_2094_: bool;

    let _e80 = aPos_1;
    let _e83 = unnamed.uCenter;
    xz_1 = (_e80.xy + _e83);
    let _e86 = aPos_1[2u];
    sp = _e86;
    let _e88 = unnamed.uVP;
    let _e90 = xz_1[0u];
    let _e91 = aPos_1;
    param_54 = _e91.xy;
    let _e93 = curveDrop_u0028_vf2_u003b((&param_54));
    let _e96 = xz_1[1u];
    flatClip = (_e88 * vec4<f32>(_e90, -(_e93), _e96, 1f));
    let _e102 = unnamed.uVP[0][0u];
    let _e106 = unnamed.uVP[1][0u];
    let _e110 = unnamed.uVP[2][0u];
    let _e116 = unnamed.uVP[0][1u];
    let _e120 = unnamed.uVP[1][1u];
    let _e124 = unnamed.uVP[2][1u];
    focal = vec2<f32>(length(vec3<f32>(_e102, _e106, _e110)), length(vec3<f32>(_e116, _e120, _e124)));
    let _e128 = sp;
    guard = (128f + (3f * _e128));
    let _e131 = flatClip;
    let _e134 = flatClip;
    let _e136 = guard;
    let _e137 = focal;
    if any((abs(_e131.xy) > (_e134.ww + ((vec2(1f) + _e137) * _e136)))) {
        let _e144 = flatClip;
        unnamed_2.gl_Position = _e144;
        return;
    }
    vPastCompression = vec2<f32>(0f, 0f);
    let _e147 = xz_1[0u];
    let _e149 = xz_1[1u];
    P = vec3<f32>(_e147, 0f, _e149);
    packet = vec2<f32>(0f, 0f);
    gradSin = vec2<f32>(0f, 0f);
    gradCos = vec2<f32>(0f, 0f);
    let _e151 = sp;
    let _e153 = sp;
    let _e158 = unnamed.uW2_[0i][3u];
    let _e160 = sp;
    let _e162 = sp;
    let _e167 = unnamed.uW2_[0i][3u];
    let _e169 = xz_1;
    param_55 = _e169;
    param_56 = 0f;
    param_57 = smoothstep((2.5f * _e151), (5f * _e153), _e158);
    param_58 = smoothstep((5f * _e160), (10f * _e162), _e167);
    let _e170 = shoreSwell_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b((&param_55), (&param_56), (&param_57), (&param_58));
    vShoreSwell = _e170;
    let _e172 = vShoreSwell[2u];
    let _e174 = P[1u];
    P[1u] = (_e174 + _e172);
    i_4 = 0i;
    loop {
        let _e177 = i_4;
        if (_e177 < 17i) {
            let _e179 = i_4;
            let _e182 = unnamed.uW[_e179];
            w_1 = _e182;
            let _e183 = i_4;
            let _e186 = unnamed.uW2_[_e183];
            w2_ = _e186;
            let _e187 = i_4;
            let _e188 = (_e187 == 16i);
            phi_2094_ = _e188;
            if _e188 {
                let _e190 = w_1[3u];
                phi_2094_ = (_e190 == 0f);
            }
            let _e193 = phi_2094_;
            if _e193 {
                break;
            }
            let _e195 = w2_[3u];
            let _e196 = sp;
            if (_e195 <= (2.5f * _e196)) {
                continue;
            }
            let _e199 = sp;
            let _e201 = sp;
            let _e204 = w2_[3u];
            lod_1 = smoothstep((2.5f * _e199), (5f * _e201), _e204);
            let _e207 = w_1[2u];
            let _e208 = w_1;
            let _e210 = xz_1;
            let _e214 = w2_[2u];
            th = ((_e207 * dot(_e208.xy, _e210)) + _e214);
            let _e216 = th;
            s_2 = sin(_e216);
            let _e218 = th;
            c_1 = cos(_e218);
            let _e221 = w_1[3u];
            let _e222 = lod_1;
            A = (_e221 * _e222);
            let _e226 = unnamed.uGaleSea[0u];
            if (_e226 > 0.001f) {
                let _e228 = i_4;
                let _e231 = unnamed.uFoamLag[_e228];
                lag = _e231;
                let _e233 = w2_[0u];
                let _e235 = w_1[2u];
                let _e237 = A;
                let _e239 = s_2;
                let _e240 = lag;
                let _e243 = c_1;
                let _e244 = lag;
                let _e249 = vPastCompression;
                vPastCompression = (_e249 + (((_e240.xz * _e239) + (_e244.yw * _e243)) * ((_e233 * _e235) * _e237)));
            }
            let _e251 = sp;
            let _e253 = sp;
            let _e256 = w2_[3u];
            harmonicLod = smoothstep((5f * _e251), (10f * _e253), _e256);
            let _e259 = w2_[1u];
            let _e260 = harmonicLod;
            bound = (_e259 * _e260);
            let _e262 = i_4;
            param_59 = _e262;
            let _e263 = inWindSet_u0028_i1_u003b((&param_59));
            if _e263 {
                let _e264 = A;
                let _e265 = harmonicLod;
                let _e267 = s_2;
                let _e268 = c_1;
                sc_1 = (vec2<f32>(_e267, _e268) * (_e264 * _e265));
                let _e271 = sc_1;
                let _e272 = packet;
                packet = (_e272 + _e271);
                let _e274 = w_1;
                let _e277 = w_1[2u];
                let _e279 = sc_1[1u];
                let _e282 = gradSin;
                gradSin = (_e282 + (_e274.xy * (_e277 * _e279)));
                let _e284 = w_1;
                let _e287 = w_1[2u];
                let _e289 = sc_1[0u];
                let _e292 = gradCos;
                gradCos = (_e292 - (_e284.xy * (_e287 * _e289)));
            }
            let _e295 = w2_[0u];
            let _e296 = A;
            let _e299 = w_1[0u];
            let _e301 = c_1;
            let _e304 = P[0u];
            P[0u] = (_e304 + (((_e295 * _e296) * _e299) * _e301));
            let _e308 = w2_[0u];
            let _e309 = A;
            let _e312 = w_1[1u];
            let _e314 = c_1;
            let _e317 = P[2u];
            P[2u] = (_e317 + (((_e308 * _e309) * _e312) * _e314));
            let _e320 = A;
            let _e321 = s_2;
            param_60 = _e321;
            let _e322 = c_1;
            param_61 = _e322;
            let _e323 = bound;
            param_62 = _e323;
            let _e324 = waveProfile_u0028_f1_u003b_f1_u003b_f1_u003b((&param_60), (&param_61), (&param_62));
            let _e328 = P[1u];
            P[1u] = (_e328 + (_e320 * _e324.x));
            continue;
        } else {
            break;
        }
        continuing {
            let _e331 = i_4;
            i_4 = (_e331 + 1i);
        }
    }
    let _e333 = P;
    param_63 = _e333.xz;
    param_64 = 0f;
    let _e335 = passageSwell_u0028_vf2_u003b_f1_u003b((&param_63), (&param_64));
    passage = _e335;
    let _e336 = passage;
    vPassageFace = _e336.yzw;
    let _e338 = packet;
    param_65 = _e338;
    let _e339 = boundSet_u0028_vf2_u003b((&param_65));
    let _e341 = passage[0u];
    let _e344 = P[1u];
    P[1u] = (_e344 + (_e339 + _e341));
    let _e348 = unnamed.uSetBound;
    let _e350 = packet[0u];
    let _e352 = packet[1u];
    let _e356 = packet;
    partials = (((vec2<f32>(_e350, -(_e352)) * 1.64f) - (_e356.yx * 1.36f)) * _e348);
    let _e362 = partials[0u];
    let _e363 = gradSin;
    let _e366 = partials[1u];
    let _e367 = gradCos;
    vSetSlope = ((_e363 * _e362) + (_e367 * _e366));
    let _e371 = P[1u];
    vH = _e371;
    let _e372 = xz_1;
    vXZ = _e372;
    let _e373 = P;
    let _e376 = unnamed.uBoatPos;
    rel_1 = (_e373.xz - _e376.xz);
    let _e381 = unnamed.uHullSize[2u];
    let _e385 = unnamed.uHullSize[3u];
    bowRange = ((8f * _e381) + _e385);
    let _e389 = unnamed.uHullSize[2u];
    let _e393 = unnamed.uHullSize[3u];
    sternRange = ((26f * _e389) + _e393);
    let _e395 = rel_1;
    let _e396 = rel_1;
    let _e398 = sternRange;
    let _e399 = sternRange;
    let _e402 = sp;
    if ((dot(_e395, _e396) < (_e398 * _e399)) && (_e402 < 1.6f)) {
        let _e406 = unnamed.uBoatInv;
        let _e407 = P;
        local_1 = (_e406 * vec4<f32>(_e407.x, _e407.y, _e407.z, 1f)).xyz;
        let _e414 = sp;
        meshFade = (1f - smoothstep(0.6f, 1.6f, _e414));
        let _e417 = rel_1;
        let _e418 = rel_1;
        let _e420 = bowRange;
        let _e421 = bowRange;
        if (dot(_e417, _e418) < (_e420 * _e421)) {
            let _e424 = local_1;
            param_66 = _e424;
            let _e425 = bowWave_u0028_vf3_u003b((&param_66));
            let _e427 = meshFade;
            let _e430 = P[1u];
            P[1u] = (_e430 + (_e425.x * _e427));
        }
        let _e433 = local_1;
        param_67 = _e433;
        let _e434 = sternRelief_u0028_vf3_u003b((&param_67));
        let _e435 = meshFade;
        let _e438 = P[1u];
        P[1u] = (_e438 + (_e434 * _e435));
    }
    let _e441 = P;
    vWorld = _e441;
    let _e442 = P;
    param_68 = _e442.xz;
    let _e444 = windPuffAt_u0028_vf2_u003b((&param_68));
    let _e447 = unnamed.uGustWater[3u];
    let _e449 = sp;
    vWindPuff = ((_e444 * _e447) * (1f - smoothstep(6f, 24f, _e449)));
    let _e453 = xz_1;
    let _e455 = unnamed.uCenter;
    param_69 = (_e453 - _e455);
    let _e457 = curveDrop_u0028_vf2_u003b((&param_69));
    let _e459 = P[1u];
    P[1u] = (_e459 - _e457);
    let _e463 = unnamed.uVP;
    let _e464 = P;
    unnamed_2.gl_Position = (_e463 * vec4<f32>(_e464.x, _e464.y, _e464.z, 1f));
    return;
}

@vertex 
fn main(@location(0) aPos: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aPos_1 = aPos;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e19 = unnamed_2.gl_Position.y;
    unnamed_2.gl_Position.y = -(_e19);
    unnamed_2.gl_Position.z = (unnamed_2.gl_Position.z + unnamed_2.gl_Position.w) * 0.5;
    let _e21 = unnamed_2.gl_Position;
    let _e22 = vPastCompression;
    let _e23 = vShoreSwell;
    let _e24 = vPassageFace;
    let _e25 = vSetSlope;
    let _e26 = vH;
    let _e27 = vXZ;
    let _e28 = vWorld;
    let _e29 = vWindPuff;
    return VertexOutput(_e21, _e22, _e23, _e24, _e25, _e26, _e27, _e28, _e29);
}
