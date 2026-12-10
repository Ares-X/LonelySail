// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "night swimmers" (vert, GLSL sha256 1b6c7ff87475).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct gl_DefaultUniformBlock {
    uScale: f32,
}

struct VertexOutput {
    @location(0) member: vec2<f32>,
    @location(1) @interpolate(flat) member_1: vec4<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

var<private> uv: vec2<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> tag: vec4<f32>;
var<private> mark_1: vec4<f32>;
var<private> reach_1: vec4<f32>;
var<private> unnamed: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
@group(0) @binding(0) 
var<uniform> unnamed_1: gl_DefaultUniformBlock;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var indexable: array<vec2<f32>, 6>;
    var axis: vec2<f32>;
    var side: vec2<f32>;

    let _e16 = gl_VertexIndex_1;
    indexable = array<vec2<f32>, 6>(vec2<f32>(0f, -1f), vec2<f32>(1f, -1f), vec2<f32>(1f, 1f), vec2<f32>(0f, -1f), vec2<f32>(1f, 1f), vec2<f32>(0f, 1f));
    let _e18 = indexable[_e16];
    uv = _e18;
    let _e19 = mark_1;
    tag = _e19;
    let _e20 = reach_1;
    let _e22 = reach_1;
    axis = (_e20.zw - _e22.xy);
    let _e26 = axis[1u];
    let _e29 = axis[0u];
    let _e31 = axis;
    side = (vec2<f32>(-(_e26), _e29) / vec2(max(0.0001f, length(_e31))));
    let _e36 = reach_1;
    let _e38 = reach_1;
    let _e41 = uv[0u];
    let _e44 = side;
    let _e46 = uv[1u];
    let _e49 = mark_1[0u];
    let _e53 = unnamed_1.uScale;
    let _e54 = ((mix(_e36.xy, _e38.zw, vec2(_e41)) + ((_e44 * _e46) * _e49)) * _e53);
    unnamed.gl_Position = vec4<f32>(_e54.x, _e54.y, 0f, 1f);
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @location(1) mark: vec4<f32>, @location(0) reach: vec4<f32>, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    mark_1 = mark;
    reach_1 = reach;
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e15 = unnamed.gl_Position.y;
    unnamed.gl_Position.y = -(_e15);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    let _e17 = uv;
    let _e18 = tag;
    let _e19 = unnamed.gl_Position;
    return VertexOutput(_e17, _e18, _e19);
}
