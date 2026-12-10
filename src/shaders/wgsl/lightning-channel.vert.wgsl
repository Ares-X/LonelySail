// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "lightning channel" (vert, GLSL sha256 78eff6038400).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uViewport: vec2<f32>,
    uStrike: vec4<f32>,
    uSegments: array<vec4<f32>, 72>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) member: f32,
    @location(0) member_1: vec3<f32>,
    @location(2) @interpolate(flat) member_2: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> gl_InstanceIndex_1: i32;
var<private> vAcross: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPosition: vec3<f32>;
var<private> vWeight: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);

fn main_1() {
    var a: vec4<f32>;
    var b: vec4<f32>;
    var start: vec3<f32>;
    var end: vec3<f32>;
    var head: vec4<f32>;
    var tail: vec4<f32>;
    var next: bool;
    var line: vec2<f32>;
    var axis: vec2<f32>;
    var side: vec2<f32>;
    var clip: vec4<f32>;

    let _e32 = gl_InstanceIndex_1;
    let _e36 = unnamed.uSegments[(2i * _e32)];
    a = _e36;
    let _e37 = gl_InstanceIndex_1;
    let _e42 = unnamed.uSegments[((2i * _e37) + 1i)];
    b = _e42;
    let _e44 = unnamed.uStrike;
    let _e46 = a;
    start = (_e44.xyz + _e46.xyz);
    let _e50 = unnamed.uStrike;
    let _e52 = b;
    end = (_e50.xyz + _e52.xyz);
    let _e56 = unnamed.uVP;
    let _e57 = start;
    head = (_e56 * vec4<f32>(_e57.x, _e57.y, _e57.z, 1f));
    let _e64 = unnamed.uVP;
    let _e65 = end;
    tail = (_e64 * vec4<f32>(_e65.x, _e65.y, _e65.z, 1f));
    let _e71 = gl_VertexIndex_1;
    vAcross = select(1f, -1f, ((_e71 & 1i) == 0i));
    let _e75 = gl_VertexIndex_1;
    next = (_e75 >= 2i);
    let _e77 = next;
    let _e78 = end;
    let _e79 = start;
    vPosition = select(_e79, _e78, vec3(_e77));
    let _e83 = a[3u];
    vWeight = _e83;
    let _e85 = head[3u];
    let _e87 = tail[3u];
    if (min(_e85, _e87) < 0.2f) {
        unnamed_1.gl_Position = vec4<f32>(2f, 2f, 2f, 1f);
        return;
    }
    let _e91 = tail;
    let _e94 = tail[3u];
    let _e97 = head;
    let _e100 = head[3u];
    let _e105 = unnamed.uViewport;
    line = (((_e91.xy / vec2(_e94)) - (_e97.xy / vec2(_e100))) * _e105);
    let _e107 = line;
    let _e108 = line;
    axis = (_e107 / vec2(max(length(_e108), 0.001f)));
    let _e114 = axis[1u];
    let _e117 = axis[0u];
    side = vec2<f32>(-(_e114), _e117);
    let _e119 = next;
    let _e120 = tail;
    let _e121 = head;
    clip = select(_e121, _e120, vec4(_e119));
    let _e124 = side;
    let _e125 = vAcross;
    let _e128 = axis;
    let _e129 = next;
    let _e134 = clip[3u];
    let _e137 = unnamed.uViewport;
    let _e139 = clip;
    let _e141 = (_e139.xy + (((((_e124 * _e125) * 3.9f) + (_e128 * select(-1.4f, 1.4f, _e129))) * _e134) / _e137));
    clip[0u] = _e141.x;
    clip[1u] = _e141.y;
    let _e146 = clip;
    unnamed_1.gl_Position = _e146;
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
    let _e14 = vAcross;
    let _e15 = vPosition;
    let _e16 = vWeight;
    let _e17 = unnamed_1.gl_Position;
    return VertexOutput(_e14, _e15, _e16, _e17);
}
