// Hand-maintained WGSL. Frozen reference: WebGL2 5d56a38.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uViewport: vec2<f32>,
    uStrike: vec4<f32>,
    uChannel: array<vec4<f32>, 512>,
}

@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

struct VertexOutput {
    @location(1) across: f32,
    @location(0) position: vec3<f32>,
    @location(2) weight: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

fn project(point: vec4<f32>) -> vec4<f32> {
    return unnamed.uVP * vec4f(unnamed.uStrike.xyz + point.xyz, 1);
}

// The way from one point of the channel to the next across the screen, in pixels.
fn way(from: vec4<f32>, to: vec4<f32>) -> vec2<f32> {
    let line = (to.xy / to.w - from.xy / from.w) * unnamed.uViewport;
    return line / max(length(line), 0.001);
}

// Each instance is one stretch of a ribbon, from a point of the channel to the next (world/storm.js). Neighbours share the
// two corners at their joint, so that a bend neither gaps nor adds up twice; where the strength fails the ribbon thins.
@vertex
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    let first = i32(gl_InstanceIndex);
    let last = 511i;
    let a = unnamed.uChannel[first];
    let b = unnamed.uChannel[min(first + 1i, last)];
    let across = select(1.0, -1.0, (i32(gl_VertexIndex) & 1) == 0);
    let atTail = i32(gl_VertexIndex) >= 2;
    let point = select(a, b, atTail);
    let head = project(a);
    let tail = project(b);
    var clip = vec4f(2, 2, 2, 1);
    // A line ends at its negative point. A ribbon with an endpoint behind the near plane must not span the view.
    if (a.w > 0.0 && min(head.w, tail.w) >= 0.2) {
        let axis = way(head, tail);
        var beyond = axis;
        if (atTail && b.w > 0.0) {
            let next = project(unnamed.uChannel[min(first + 2i, last)]);
            if (next.w >= 0.2) { beyond = way(tail, next); }
        } else if (!atTail && first > 0i) {
            let before = unnamed.uChannel[max(first - 1i, 0i)];
            let past = project(before);
            if (before.w > 0.0 && past.w >= 0.2) { beyond = way(past, head); }
        }
        let bend = normalize(axis + beyond + axis * 0.001);
        // A joint widens to keep a gentle bend even, and narrows in a sharp one, whose outer corner would stick out as a thorn.
        let turn = max(dot(bend, axis), 0.05);
        let side = vec2f(-bend.y, bend.x) * min(1.0 / turn, 1.5 * turn);
        let reach = 3.9 * max(1.0, unnamed.uViewport.y / 1080.0) * (0.3 + 0.7 * sqrt(abs(point.w)));
        clip = select(head, tail, atTail);
        clip = vec4f(clip.xy + side * across * reach * clip.w / unnamed.uViewport, clip.zw);
    }
    // Main and mirrored passes both use the offscreen Y and WebGPU depth conventions.
    clip.y = -clip.y;
    clip.z = (clip.z + clip.w) * 0.5;
    return VertexOutput(across, unnamed.uStrike.xyz + point.xyz, abs(point.w), clip);
}
