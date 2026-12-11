// Hand-maintained WGSL. Frozen reference: WebGL2 5d56a38.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uViewport: vec2<f32>,
    uStrike: vec4<f32>,
    uSegments: array<vec4<f32>, 72>,
}

@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

struct VertexOutput {
    @location(1) across: f32,
    @location(0) position: vec3<f32>,
    @location(2) @interpolate(flat) weight: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

// Each instance projects a finite section of the channel to a ribbon. Extend
// its two tips in screen space so adjacent segments meet at sharp bends.
@vertex
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    let segment = 2i * i32(gl_InstanceIndex);
    let a = unnamed.uSegments[segment];
    let b = unnamed.uSegments[segment + 1i];
    let start = unnamed.uStrike.xyz + a.xyz;
    let end = unnamed.uStrike.xyz + b.xyz;
    let head = unnamed.uVP * vec4f(start, 1);
    let tail = unnamed.uVP * vec4f(end, 1);
    let across = select(1.0, -1.0, (i32(gl_VertexIndex) & 1) == 0);
    let atTail = i32(gl_VertexIndex) >= 2;
    let position = select(start, end, atTail);
    var clip = vec4f(2, 2, 2, 1);
    // A ribbon with an endpoint behind the near plane must not span the view.
    if (!(min(head.w, tail.w) < 0.2)) {
        let line = (tail.xy / tail.w - head.xy / head.w) * unnamed.uViewport;
        let axis = line / max(length(line), 0.001);
        let side = vec2f(-axis.y, axis.x);
        clip = select(head, tail, atTail);
        let offset = (side * across * 3.9 + axis * select(-1.4, 1.4, atTail))
            * clip.w / unnamed.uViewport;
        clip = vec4f(clip.xy + offset, clip.zw);
    }
    // Main and mirrored passes both use the offscreen Y and WebGPU depth conventions.
    clip.y = -clip.y;
    clip.z = (clip.z + clip.w) * 0.5;
    return VertexOutput(across, position, a.w, clip);
}
