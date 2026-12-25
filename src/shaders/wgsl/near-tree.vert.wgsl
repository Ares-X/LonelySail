struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uCamXZ: vec2<f32>,
    uShoreAir: vec4<f32>,
    uPulse: vec3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
//!include shore-wind.wgsl
struct Output {
    @location(0) world: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) tint: vec3<f32>,
    @location(3) @interpolate(flat) surface: f32,
    @location(4) wash: vec2<f32>,
    @location(5) uv: vec2<f32>,
    @builtin(position) clip: vec4<f32>,
}
fn turned(p: vec3<f32>, turn: vec2<f32>) -> vec3<f32> {
    return vec3(turn.x*p.x-turn.y*p.z,p.y,turn.y*p.x+turn.x*p.z);
}
// root: island metres and height. pose: turn, width against height, tone. lean: bearing, amount, and the share that is drawn.
@vertex
fn main(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(2) tint: vec3<f32>, @location(3) surface: f32,
        @location(4) spread: vec3<f32>, @location(5) root: vec4<f32>, @location(6) pose: vec4<f32>, @location(7) lean: vec4<f32>) -> Output {
    let size = root.w;
    let up = max(p.y,0f);
    var local = turned(p*vec3(pose.z,1f,pose.z)*size,pose.xy);
    local += vec3(lean.x,0f,lean.y)*lean.z*size*up*sqrt(up);
    let leaf = turned(spread,pose.xy)*pow(size*.2f,.7f);
    let foot = (unnamed.uModel*vec4(root.xyz,1f)).xyz;
    var world = bendWood(foot+local,max(local.y,0f),1f);
    // Leaves shiver on their twigs, more of them as the wind gets up.
    let speed = length(shoreWind(world.xz));
    // Needles are stiff.
    let beat = unnamed.uPulse.z*(5.2f+.12f*speed)+dot(p,vec3(41f,67f,53f));
    let shiver = min(.16f,.012f*speed)*vec3(sin(beat),.6f*sin(1.31f*beat+1f),cos(1.13f*beat));
    world += leaf+shiver*length(leaf)*tint.y*step(7.4f,surface)*select(1f,.35f,pose.w>3.5f);
    let rel = world.xz-unnamed.uCamXZ;
    let clip = unnamed.uVP*vec4(world-vec3(0f,dot(rel,rel)*.00000007848f,0f),1f);
    // Sprigs keep their own square; bark is laid out in metres round the limb and along it.
    let uv = tint.xy*select(size,1f,surface>=7.4f);
    return Output(world,turned(n,pose.xy),vec3(uv.x,max(local.y,0f),tint.z),surface,vec2(lean.w,pose.w),uv,vec4(clip.x,-clip.y,(clip.z+clip.w)*.5f,clip.w));
}
