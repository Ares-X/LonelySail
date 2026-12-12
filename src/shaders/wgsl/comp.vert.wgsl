// Hand-maintained: Canvas fullscreen triangle: unlike offscreen fullscreen passes, do not negate Y.
// Frozen GLSL: 5d56a38, comp.vert.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(0) member: vec2<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

@vertex
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    // Positions are (-1,-1), (3,-1), (-1,3); the triangle covers the canvas without a diagonal seam.
    let index = i32(gl_VertexIndex);
    let uv = vec2<f32>(f32((index << 1u) & 2i), f32(index & 2i));
    var clip = vec4<f32>(uv * 2f - vec2(1f), 1f, 1f);
    clip.z = (clip.z + clip.w) * 0.5f;
    return VertexOutput(uv, clip);
}
