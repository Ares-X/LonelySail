// The sleeper's body (assets/creatures/cthulhu.glb). The sculpt carries four fields the slow motions move: how far a point
// follows the head, the tentacles' stroke on its sine and on its cosine, and the wings opening or the flanks filling.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uAnchor: vec3<f32>,
    uLocalEye: vec3<f32>,
    uTurn: vec2<f32>,
    uScale: f32,
    uStand: vec4<f32>, // where the sculpt stands in the sleeper's frame (x, z), its size, and the head's lift with the breath
    uFace: vec2<f32>,  // the way it faces there: sine and cosine
    uNeck: vec3<f32>,  // the joint of the neck, in the sculpt
    uHeadJoint: vec2<f32>, // pitch and turn of the head
    uStroke: vec4<f32>, // the tentacles on the sine and the cosine, the wings, the breath
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct Output {
    @location(0) local: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,
    @location(3) rest: vec3<f32>,
    @builtin(position) clip: vec4<f32>,
}

fn nod(v: vec3<f32>, pitch: vec2<f32>, yaw: vec2<f32>) -> vec3<f32> {
    let q = vec3(v.x, v.y*pitch.y+v.z*pitch.x, v.z*pitch.y-v.y*pitch.x);
    return vec3(q.x*yaw.y+q.z*yaw.x, q.y, q.z*yaw.y-q.x*yaw.x);
}

@vertex
fn main(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(2) uv: vec2<f32>, @location(3) head: f32,
        @location(4) sway: vec3<f32>, @location(5) curl: vec3<f32>, @location(6) spread: vec3<f32>) -> Output {
    let winged = smoothstep(.17f, .24f, abs(p.x))*smoothstep(.10f, .16f, p.y);
    var q = p+sway*unnamed.uStroke.x+curl*unnamed.uStroke.y+spread*mix(unnamed.uStroke.w, unnamed.uStroke.z, winged);
    // The skull turns whole, eyes and all; only the hide of the neck and the roots of the tentacles follow it by a share. The
    // sculpt's own share is two thirds at the lids, where the lamps in the fog have to stay in their sockets.
    let follow = min(head*1.5f, 1f);
    q.y += follow*unnamed.uStand.w;
    let pitch = follow*unnamed.uHeadJoint.x; let yaw = follow*unnamed.uHeadJoint.y;
    let bow = vec2(sin(pitch), cos(pitch)); let turn = vec2(sin(yaw), cos(yaw));
    q = unnamed.uNeck+nod(q-unnamed.uNeck, bow, turn);
    let normal = nod(n, bow, turn);
    let face = unnamed.uFace;
    let local = vec3(unnamed.uStand.x, 0f, unnamed.uStand.y)+unnamed.uStand.z*vec3(q.x*face.y+q.z*face.x, q.y, q.z*face.y-q.x*face.x);
    let world = unnamed.uAnchor+unnamed.uScale*vec3(unnamed.uTurn.x*local.x+unnamed.uTurn.y*local.z, local.y, unnamed.uTurn.x*local.z-unnamed.uTurn.y*local.x);
    let clip = unnamed.uVP*vec4(world, 1f);
    return Output(local, vec3(normal.x*face.y+normal.z*face.x, normal.y, normal.z*face.y-normal.x*face.x), uv, p, vec4(clip.x, -clip.y, (clip.z+clip.w)*.5f, clip.w));
}
