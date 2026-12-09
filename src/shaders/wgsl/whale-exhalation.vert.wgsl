// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "whale exhalation" (vert, GLSL sha256 dc96cbdffbf7).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: six corners of an instanced quad (gl_PointSize, gl_VertexID rewritten, main wrapped); clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uVP: mat4x4<f32>,
    uOrigin: vec3<f32>,
    uCourse: vec2<f32>,
    uWind: vec2<f32>,
    uAge: f32,
    uFocal: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(1) member: f32,
    @location(2) member_1: f32,
    @location(0) member_2: vec2<f32>,
}

var<private> gl_InstanceIndex_1: i32;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> pointSize: f32;
var<private> vAlpha: f32;
var<private> vPhase: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPointCoord: vec2<f32>;

fn hash_u0028_f1_u003b(k: ptr<function, f32>) -> f32 {
    let _e4 = (*k);
    return fract((sin(((_e4 * 39.337f) + 4.16f)) * 3748.31f));
}

fn pointMain_u0028_() {
    var id: f32;
    var phase: f32;
    var param: f32;
    var side: f32;
    var pair: f32;
    var birth: f32;
    var param_1: f32;
    var t: f32;
    var pressure: f32;
    var rise: f32;
    var roll: f32;
    var spread: f32;
    var crosswind: vec2<f32>;
    var p: vec3<f32>;
    var param_2: f32;
    var param_3: f32;
    var clip: vec4<f32>;
    var diameter: f32;

    let _e76 = gl_InstanceIndex_1;
    id = f32(_e76);
    let _e78 = id;
    param = (_e78 + 0.63f);
    let _e80 = hash_u0028_f1_u003b((&param));
    phase = _e80;
    let _e81 = id;
    side = (((_e81 - (floor((_e81 / 2f)) * 2f)) * 2f) - 1f);
    let _e88 = id;
    pair = floor((_e88 * 0.5f));
    let _e91 = pair;
    let _e92 = pair;
    param_1 = (_e92 + 0.2f);
    let _e94 = hash_u0028_f1_u003b((&param_1));
    birth = (((_e91 + (0.42f * _e94)) * 1.62f) / 72f);
    let _e100 = unnamed.uAge;
    let _e101 = birth;
    t = clamp((_e100 - _e101), 0f, 3.9f);
    let _e104 = birth;
    pressure = (1f - smoothstep(0.62f, 1.64f, _e104));
    let _e107 = t;
    rise = (1f - exp((-1.75f * _e107)));
    let _e111 = t;
    roll = smoothstep(0.18f, 1.55f, _e111);
    let _e113 = t;
    let _e114 = t;
    spread = (_e113 * (0.46f + (0.17f * _e114)));
    let _e120 = unnamed.uCourse[1u];
    let _e123 = unnamed.uCourse[0u];
    crosswind = vec2<f32>(_e120, -(_e123));
    let _e127 = unnamed.uOrigin;
    p = _e127;
    let _e129 = unnamed.uCourse;
    let _e130 = birth;
    let _e132 = rise;
    let _e135 = side;
    let _e136 = t;
    let _e141 = id;
    param_2 = (_e141 + 8f);
    let _e143 = hash_u0028_f1_u003b((&param_2));
    let _e145 = spread;
    let _e149 = p;
    let _e151 = (_e149.xz + (_e129 * ((((2.2f * _e130) + (0.45f * _e132)) + (_e135 * (0.065f + (0.72f * _e136)))) + ((_e143 - 0.5f) * _e145))));
    p[0u] = _e151.x;
    p[2u] = _e151.y;
    let _e156 = crosswind;
    let _e157 = phase;
    let _e159 = spread;
    let _e162 = side;
    let _e163 = t;
    let _e169 = p;
    let _e171 = (_e169.xz + (_e156 * ((((_e157 - 0.5f) * _e159) * 2f) + (_e162 * (0.1f + (0.65f * _e163))))));
    p[0u] = _e171.x;
    p[2u] = _e171.y;
    let _e177 = unnamed.uWind;
    let _e178 = t;
    let _e180 = t;
    let _e182 = t;
    let _e186 = p;
    let _e188 = (_e186.xz + (_e177 * ((0.045f * _e178) + ((0.095f * _e180) * _e182))));
    p[0u] = _e188.x;
    p[2u] = _e188.y;
    let _e193 = pressure;
    let _e196 = id;
    param_3 = (_e196 + 3f);
    let _e198 = hash_u0028_f1_u003b((&param_3));
    let _e201 = rise;
    let _e203 = t;
    let _e206 = t;
    let _e208 = t;
    let _e212 = p[1u];
    p[1u] = (_e212 + (((((2.35f + (1.95f * _e193)) + (0.72f * _e198)) * _e201) + (0.23f * _e203)) - ((0.13f * _e206) * _e208)));
    let _e215 = roll;
    let _e217 = t;
    let _e219 = phase;
    let _e225 = p[1u];
    p[1u] = (_e225 + ((0.19f * _e215) * sin(((2.4f * _e217) + (_e219 * 6.28f)))));
    let _e229 = unnamed.uVP;
    let _e230 = p;
    clip = (_e229 * vec4<f32>(_e230.x, _e230.y, _e230.z, 1f));
    let _e236 = clip;
    unnamed_1.gl_Position = _e236;
    let _e238 = phase;
    let _e241 = t;
    let _e244 = phase;
    let _e247 = roll;
    let _e249 = t;
    diameter = ((0.25f + ((0.55f + (0.61f * _e238)) * _e241)) + (((0.31f + (0.2f * _e244)) * _e247) * _e249));
    let _e252 = diameter;
    let _e254 = unnamed.uFocal;
    let _e257 = clip[3u];
    pointSize = clamp(((_e252 * _e254) / max(0.3f, _e257)), 1f, 90f);
    let _e262 = unnamed.uAge;
    let _e263 = birth;
    let _e266 = t;
    let _e270 = phase;
    let _e274 = pressure;
    vAlpha = (((smoothstep(0f, 0.04f, (_e262 - _e263)) * (1f - smoothstep(0.6f, 3.25f, _e266))) * (0.163f + (0.066f * _e270))) * (0.61f + (0.39f * _e274)));
    let _e278 = phase;
    let _e280 = t;
    vPhase = ((_e278 * 6.283f) + (_e280 * 0.77f));
    return;
}

fn main_1() {
    var corner: i32;
    var local: i32;
    var offset: vec2<f32>;

    pointMain_u0028_();
    let _e18 = gl_VertexIndex_1;
    corner = (_e18 - (i32(floor((f32(_e18) / f32(6i)))) * 6i));
    let _e26 = corner;
    if (_e26 < 3i) {
        let _e28 = corner;
        local = _e28;
    } else {
        let _e29 = corner;
        local = (6i - _e29);
    }
    let _e31 = local;
    corner = _e31;
    let _e32 = corner;
    let _e35 = corner;
    offset = ((vec2<f32>(f32((_e32 & 1i)), f32((_e35 >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    let _e43 = offset;
    let _e44 = pointSize;
    let _e48 = unnamed.uPointPixel;
    let _e52 = unnamed_1.gl_Position[3u];
    let _e55 = unnamed_1.gl_Position;
    let _e57 = (_e55.xy + (((_e43 * clamp(_e44, 1f, 511f)) * _e48) * _e52));
    unnamed_1.gl_Position[0u] = _e57.x;
    unnamed_1.gl_Position[1u] = _e57.y;
    let _e65 = offset[0u];
    let _e67 = offset[1u];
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
    let _e14 = unnamed_1.gl_Position;
    let _e15 = vAlpha;
    let _e16 = vPhase;
    let _e17 = vPointCoord;
    return VertexOutput(_e14, _e15, _e16, _e17);
}
