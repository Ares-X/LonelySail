// Hand-maintained fullscreen triangle shared by offscreen passes. Frozen GLSL: 5d56a38, sea-surface-film.vert.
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
    // The three corners extend to UV 2 so a single triangle covers every texel.
    let index = i32(gl_VertexIndex);
    let uv = vec2<f32>(f32((index << 1u) & 2i), f32(index & 2i));
    var clip = vec4<f32>(uv * 2f - vec2(1f), 1f, 1f);
    // Offscreen rows follow GL texture coordinates; the final canvas pass does not flip Y.
    clip.y = -clip.y;
    clip.z = (clip.z + clip.w) * 0.5f;
    return VertexOutput(uv, clip);
}
