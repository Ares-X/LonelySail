// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "filtered rigging" (vert, GLSL sha256 7687eeec3d8b).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uRigMastFrame: array<vec4<f32>, 3>,
    uRigMastBend: array<vec4<f32>, 3>,
    uRigFlexTransform: vec4<f32>,
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uViewport: vec2<f32>,
    uFocalPixels: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) @interpolate(flat) member: vec4<f32>,
    @location(1) @interpolate(flat) member_1: vec2<f32>,
    @location(2) @interpolate(flat) member_2: vec3<f32>,
    @location(3) @interpolate(flat) member_3: vec3<f32>,
    @location(4) member_4: vec3<f32>,
    @location(5) member_5: f32,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> aStart_1: vec4<f32>;
var<private> aEnd_1: vec4<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vLine: vec4<f32>;
var<private> vRadii: vec2<f32>;
var<private> vAxis: vec3<f32>;
var<private> vFiber: vec3<f32>;
var<private> aFiberRun_1: vec4<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> vWorld: vec3<f32>;
var<private> vTurns: f32;
var<private> gl_InstanceIndex_1: i32;

fn rigMastBend_u0028_i1_u003b_f1_u003b(i: ptr<function, i32>, height: ptr<function, f32>) -> vec2<f32> {
    var f: vec4<f32>;
    var h: f32;

    let _e10 = (*i);
    let _e13 = unnamed.uRigMastFrame[_e10];
    f = _e13;
    let _e14 = (*height);
    let _e16 = f[1u];
    let _e19 = f[2u];
    h = clamp(((_e14 - _e16) * _e19), 0f, 1f);
    let _e22 = h;
    let _e23 = h;
    let _e25 = h;
    let _e28 = (*i);
    let _e31 = unnamed.uRigMastBend[_e28];
    return (_e31.xy * ((_e22 * _e23) * (2f - _e25)));
}

fn rigFlexOffset_u0028_f1_u003b_f1_u003b(z: ptr<function, f32>, y: ptr<function, f32>) -> vec2<f32> {
    var param: i32;
    var param_1: f32;
    var param_2: i32;
    var param_3: f32;
    var param_4: i32;
    var param_5: f32;
    var param_6: i32;
    var param_7: f32;
    var param_8: i32;
    var param_9: f32;
    var phi_105_: bool;

    let _e24 = unnamed.uRigFlexTransform[3u];
    if (_e24 < 0.5f) {
        return vec2<f32>(0f, 0f);
    }
    let _e28 = unnamed.uRigFlexTransform[3u];
    if (_e28 < 1.5f) {
        param = 0i;
        let _e30 = (*y);
        param_1 = _e30;
        let _e31 = rigMastBend_u0028_i1_u003b_f1_u003b((&param), (&param_1));
        return _e31;
    }
    let _e34 = unnamed.uRigFlexTransform[3u];
    let _e35 = (_e34 < 2.5f);
    phi_105_ = _e35;
    if !(_e35) {
        let _e37 = (*z);
        let _e41 = unnamed.uRigMastFrame[1i][0u];
        phi_105_ = (_e37 < _e41);
    }
    let _e44 = phi_105_;
    if _e44 {
        param_2 = 0i;
        let _e45 = (*y);
        param_3 = _e45;
        let _e46 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_2), (&param_3));
        param_4 = 1i;
        let _e47 = (*y);
        param_5 = _e47;
        let _e48 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_4), (&param_5));
        let _e52 = unnamed.uRigMastFrame[0i][0u];
        let _e56 = unnamed.uRigMastFrame[1i][0u];
        let _e57 = (*z);
        return mix(_e46, _e48, vec2(smoothstep(_e52, _e56, _e57)));
    }
    param_6 = 1i;
    let _e61 = (*y);
    param_7 = _e61;
    let _e62 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_6), (&param_7));
    param_8 = 2i;
    let _e63 = (*y);
    param_9 = _e63;
    let _e64 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_8), (&param_9));
    let _e68 = unnamed.uRigMastFrame[1i][0u];
    let _e72 = unnamed.uRigMastFrame[2i][0u];
    let _e73 = (*z);
    return mix(_e62, _e64, vec2(smoothstep(_e68, _e72, _e73)));
}

fn flexRigPoint_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    var c: f32;
    var s: f32;
    var d: vec2<f32>;
    var param_10: f32;
    var param_11: f32;

    let _e14 = unnamed.uRigFlexTransform[3u];
    if (_e14 < 0.5f) {
        let _e16 = (*p);
        return _e16;
    }
    let _e19 = unnamed.uRigFlexTransform[0u];
    c = _e19;
    let _e22 = unnamed.uRigFlexTransform[1u];
    s = _e22;
    let _e23 = c;
    let _e25 = (*p)[2u];
    let _e27 = s;
    let _e29 = (*p)[0u];
    let _e34 = unnamed.uRigFlexTransform[2u];
    param_10 = (((_e23 * _e25) - (_e27 * _e29)) + _e34);
    let _e37 = (*p)[1u];
    param_11 = _e37;
    let _e38 = rigFlexOffset_u0028_f1_u003b_f1_u003b((&param_10), (&param_11));
    d = _e38;
    let _e39 = c;
    let _e41 = d[0u];
    let _e43 = s;
    let _e45 = d[1u];
    let _e48 = s;
    let _e50 = d[0u];
    let _e52 = c;
    let _e54 = d[1u];
    let _e58 = (*p);
    let _e60 = (_e58.xz + vec2<f32>(((_e39 * _e41) - (_e43 * _e45)), ((_e48 * _e50) + (_e52 * _e54))));
    (*p)[0u] = _e60.x;
    (*p)[2u] = _e60.y;
    let _e65 = (*p);
    return _e65;
}

fn main_1() {
    var a: vec3<f32>;
    var param_12: vec3<f32>;
    var b: vec3<f32>;
    var param_13: vec3<f32>;
    var ca: vec4<f32>;
    var cb: vec4<f32>;
    var tA: f32;
    var local: f32;
    var tB: f32;
    var local_1: f32;
    var c0_: vec4<f32>;
    var c1_: vec4<f32>;
    var p0_: vec2<f32>;
    var p1_: vec2<f32>;
    var vertex: i32;
    var end: bool;
    var side: f32;
    var tangent: vec2<f32>;
    var normal: vec2<f32>;
    var pad: vec2<f32>;
    var local_2: f32;
    var clip: vec4<f32>;
    var t: f32;

    let _e56 = unnamed.uModel;
    let _e57 = aStart_1;
    param_12 = _e57.xyz;
    let _e59 = flexRigPoint_u0028_vf3_u003b((&param_12));
    a = (_e56 * vec4<f32>(_e59.x, _e59.y, _e59.z, 1f)).xyz;
    let _e67 = unnamed.uModel;
    let _e68 = aEnd_1;
    param_13 = _e68.xyz;
    let _e70 = flexRigPoint_u0028_vf3_u003b((&param_13));
    b = (_e67 * vec4<f32>(_e70.x, _e70.y, _e70.z, 1f)).xyz;
    let _e78 = unnamed.uVP;
    let _e79 = a;
    ca = (_e78 * vec4<f32>(_e79.x, _e79.y, _e79.z, 1f));
    let _e86 = unnamed.uVP;
    let _e87 = b;
    cb = (_e86 * vec4<f32>(_e87.x, _e87.y, _e87.z, 1f));
    let _e94 = ca[3u];
    let _e96 = cb[3u];
    if (max(_e94, _e96) < 0.301f) {
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let _e101 = ca[3u];
    if (_e101 < 0.301f) {
        let _e104 = ca[3u];
        let _e107 = cb[3u];
        let _e109 = ca[3u];
        local = ((0.301f - _e104) / (_e107 - _e109));
    } else {
        local = 0f;
    }
    let _e112 = local;
    tA = _e112;
    let _e114 = cb[3u];
    if (_e114 < 0.301f) {
        let _e117 = ca[3u];
        let _e120 = cb[3u];
        let _e122 = ca[3u];
        local_1 = ((0.301f - _e117) / (_e120 - _e122));
    } else {
        local_1 = 1f;
    }
    let _e125 = local_1;
    tB = _e125;
    let _e126 = ca;
    let _e127 = cb;
    let _e128 = tA;
    c0_ = mix(_e126, _e127, vec4(_e128));
    let _e131 = ca;
    let _e132 = cb;
    let _e133 = tB;
    c1_ = mix(_e131, _e132, vec4(_e133));
    let _e136 = c0_;
    let _e139 = c0_[3u];
    let _e146 = unnamed.uViewport;
    p0_ = ((((_e136.xy / vec2(_e139)) * 0.5f) + vec2(0.5f)) * _e146);
    let _e148 = c1_;
    let _e151 = c1_[3u];
    let _e158 = unnamed.uViewport;
    p1_ = ((((_e148.xy / vec2(_e151)) * 0.5f) + vec2(0.5f)) * _e158);
    let _e160 = p0_;
    let _e161 = p1_;
    vLine = vec4<f32>(_e160.x, _e160.y, _e161.x, _e161.y);
    let _e168 = unnamed.uFocalPixels;
    let _e170 = aStart_1[3u];
    let _e173 = aEnd_1[3u];
    let _e175 = tA;
    let _e176 = tB;
    let _e181 = c0_[3u];
    let _e183 = c1_[3u];
    vRadii = ((mix(vec2(_e170), vec2(_e173), vec2<f32>(_e175, _e176)) * _e168) / vec2<f32>(_e181, _e183));
    let _e186 = b;
    let _e187 = a;
    vAxis = normalize((_e186 - _e187));
    let _e190 = aFiberRun_1;
    vFiber = _e190.xyz;
    let _e192 = gl_VertexIndex_1;
    vertex = (_e192 - (i32(floor((f32(_e192) / f32(6i)))) * 6i));
    let _e200 = vertex;
    let _e202 = vertex;
    let _e205 = vertex;
    end = (((_e200 == 2i) || (_e202 == 4i)) || (_e205 == 5i));
    let _e208 = vertex;
    let _e210 = vertex;
    let _e213 = vertex;
    side = select(1f, -1f, (((_e208 == 0i) || (_e210 == 3i)) || (_e213 == 5i)));
    let _e217 = p1_;
    let _e218 = p0_;
    let _e220 = p1_;
    let _e221 = p0_;
    tangent = ((_e217 - _e218) / vec2(max(length((_e220 - _e221)), 0.001f)));
    let _e228 = tangent[1u];
    let _e231 = tangent[0u];
    normal = vec2<f32>(-(_e228), _e231);
    let _e233 = normal;
    let _e234 = side;
    let _e236 = end;
    if _e236 {
        let _e238 = vRadii[1u];
        local_2 = _e238;
    } else {
        let _e240 = vRadii[0u];
        local_2 = _e240;
    }
    let _e241 = local_2;
    let _e244 = tangent;
    let _e245 = end;
    pad = (((_e233 * _e234) * (_e241 + 1f)) + (_e244 * select(-0.6f, 0.6f, _e245)));
    let _e249 = end;
    let _e250 = c1_;
    let _e251 = c0_;
    clip = select(_e251, _e250, vec4(_e249));
    let _e254 = clip;
    let _e255 = pad;
    let _e258 = unnamed.uViewport;
    let _e261 = clip[3u];
    let _e262 = (((_e255 * 2f) / _e258) * _e261);
    unnamed_1.gl_Position = (_e254 + vec4<f32>(_e262.x, _e262.y, 0f, 0f));
    let _e268 = end;
    let _e269 = tB;
    let _e270 = tA;
    t = select(_e270, _e269, _e268);
    let _e272 = a;
    let _e273 = b;
    let _e274 = t;
    vWorld = mix(_e272, _e273, vec3(_e274));
    let _e278 = aFiberRun_1[3u];
    let _e279 = t;
    let _e280 = b;
    let _e281 = a;
    let _e287 = aStart_1[3u];
    let _e289 = aEnd_1[3u];
    let _e290 = t;
    vTurns = ((_e278 + (_e279 * length((_e280 - _e281)))) / (10f * mix(_e287, _e289, _e290)));
    return;
}

@vertex 
fn main(@location(0) aStart: vec4<f32>, @location(1) aEnd: vec4<f32>, @location(2) aFiberRun: vec4<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aStart_1 = aStart;
    aEnd_1 = aEnd;
    aFiberRun_1 = aFiberRun;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e21 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e21);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e23 = unnamed_1.gl_Position;
    let _e24 = vLine;
    let _e25 = vRadii;
    let _e26 = vAxis;
    let _e27 = vFiber;
    let _e28 = vWorld;
    let _e29 = vTurns;
    return VertexOutput(_e23, _e24, _e25, _e26, _e27, _e28, _e29);
}
