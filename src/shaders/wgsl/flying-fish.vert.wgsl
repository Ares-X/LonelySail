// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "flying fish" (vert, GLSL sha256 67009767d42f).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
}

struct VertexOutput {
    @location(0) member: vec3<f32>,
    @location(1) member_1: vec3<f32>,
    @location(2) member_2: vec3<f32>,
    @location(3) member_3: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

var<private> aForward_1: vec4<f32>;
var<private> aBank_1: vec4<f32>;
var<private> aP_1: vec3<f32>;
var<private> aN_1: vec3<f32>;
var<private> aFin_1: f32;
var<private> vP: vec3<f32>;
var<private> aPose_1: vec4<f32>;
var<private> vN: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> aC_1: vec3<f32>;
var<private> vFin: f32;
var<private> unnamed: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
@group(0) @binding(0) 
var<uniform> unnamed_1: gl_DefaultUniformBlock;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var fore: vec3<f32>;
    var side: vec3<f32>;
    var up: vec3<f32>;
    var axes: mat3x3<f32>;
    var p: vec3<f32>;
    var normal: vec3<f32>;
    var w: f32;
    var tip: f32;
    var phi_98_: bool;

    let _e35 = aForward_1;
    fore = _e35.xyz;
    let _e38 = fore[2u];
    let _e40 = fore[0u];
    side = normalize(vec3<f32>(_e38, 0f, -(_e40)));
    let _e44 = fore;
    let _e45 = side;
    up = cross(_e44, _e45);
    let _e47 = side;
    let _e49 = aBank_1[1u];
    let _e51 = up;
    let _e53 = aBank_1[0u];
    let _e55 = ((_e47 * _e49) + (_e51 * _e53));
    let _e56 = up;
    let _e58 = aBank_1[1u];
    let _e60 = side;
    let _e62 = aBank_1[0u];
    let _e64 = ((_e56 * _e58) - (_e60 * _e62));
    let _e65 = fore;
    axes = mat3x3<f32>(vec3<f32>(_e55.x, _e55.y, _e55.z), vec3<f32>(_e64.x, _e64.y, _e64.z), vec3<f32>(_e65.x, _e65.y, _e65.z));
    let _e80 = aP_1[0u];
    let _e82 = aP_1[1u];
    let _e84 = aP_1[2u];
    p = vec3<f32>(_e80, _e82, (1.12f * _e84));
    let _e87 = aN_1;
    normal = _e87;
    let _e88 = aFin_1;
    let _e89 = (_e88 > 0.5f);
    phi_98_ = _e89;
    if _e89 {
        let _e91 = p[0u];
        phi_98_ = (abs(_e91) > 0.024f);
    }
    let _e95 = phi_98_;
    if _e95 {
        let _e97 = p[0u];
        w = abs(_e97);
        let _e100 = aForward_1[3u];
        let _e102 = p[0u];
        p[0u] = (_e102 * _e100);
        let _e105 = w;
        let _e107 = aForward_1[3u];
        let _e112 = p[2u];
        p[2u] = (_e112 - ((_e105 * (1f - _e107)) * 0.88f));
        let _e115 = w;
        let _e117 = aBank_1[2u];
        let _e120 = p[1u];
        p[1u] = (_e120 + (_e115 * _e117));
        let _e124 = aP_1[0u];
        let _e127 = aBank_1[2u];
        let _e130 = normal[1u];
        let _e133 = normal[0u];
        normal[0u] = (_e133 - ((sign(_e124) * _e127) * _e130));
    }
    let _e136 = aPose_1;
    let _e138 = axes;
    let _e139 = p;
    let _e142 = aPose_1[3u];
    vP = (_e136.xyz + ((_e138 * _e139) * _e142));
    let _e145 = axes;
    let _e146 = normal;
    vN = (_e145 * _e146);
    let _e148 = aFin_1;
    let _e150 = aP_1[0u];
    tip = (_e148 * smoothstep(0.18f, 0.32f, abs(_e150)));
    let _e154 = aC_1;
    let _e156 = aBank_1[3u];
    let _e158 = tip;
    vC = ((_e154 * _e156) * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.4f, 0.53f, 0.61f), vec3(_e158)));
    let _e162 = aFin_1;
    vFin = _e162;
    let _e164 = unnamed_1.uVP;
    let _e165 = vP;
    unnamed.gl_Position = (_e164 * vec4<f32>(_e165.x, _e165.y, _e165.z, 1f));
    return;
}

@vertex 
fn main(@location(5) aForward: vec4<f32>, @location(6) aBank: vec4<f32>, @location(0) aP: vec3<f32>, @location(1) aN: vec3<f32>, @location(3) aFin: f32, @location(4) aPose: vec4<f32>, @location(2) aC: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aForward_1 = aForward;
    aBank_1 = aBank;
    aP_1 = aP;
    aN_1 = aN;
    aFin_1 = aFin;
    aPose_1 = aPose;
    aC_1 = aC;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e27 = unnamed.gl_Position.y;
    unnamed.gl_Position.y = -(_e27);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    let _e29 = vP;
    let _e30 = vN;
    let _e31 = vC;
    let _e32 = vFin;
    let _e33 = unnamed.gl_Position;
    return VertexOutput(_e29, _e30, _e31, _e32, _e33);
}
