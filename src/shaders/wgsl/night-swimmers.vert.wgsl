// Hand-maintained night swimmers vert stage. Frozen GLSL 1b6c7ff87475 (5d56a38).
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

// Lay each animal or trail segment into the world-space wake map used by the ocean.
fn placeSwimmerTrail() {
    var quadCorners: array<vec2<f32>, 6>;
    var axis: vec2<f32>;
    var side: vec2<f32>;
    let vertexIndex = gl_VertexIndex_1;
    quadCorners = array<vec2<f32>, 6>(vec2<f32>(0f, - 1f), vec2<f32>(1f, - 1f), vec2<f32>(1f, 1f), vec2<f32>(0f, - 1f), vec2<f32>(1f, 1f), vec2<f32>(0f, 1f));
    uv = quadCorners[vertexIndex];
    tag = mark_1;
    axis = (reach_1.zw - reach_1.xy);
    side = (vec2<f32>( - (axis[1u]), axis[0u]) / vec2(max(0.0001f, length(axis))));
    let wakeMapPosition = ((mix(reach_1.xy, reach_1.zw, vec2(uv[0u])) + ((side * uv[1u]) * mark_1[0u])) * unnamed_1.uScale);
    unnamed.gl_Position = vec4<f32>(wakeMapPosition.x, wakeMapPosition.y, 0f, 1f);
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @location(1) mark: vec4<f32>, @location(0) reach: vec4<f32>, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    mark_1 = mark;
    reach_1 = reach;
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    placeSwimmerTrail();
    unnamed.gl_Position.y = - (unnamed.gl_Position.y);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    return VertexOutput(uv, tag, unnamed.gl_Position);
}
