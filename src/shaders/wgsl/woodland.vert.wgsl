struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uCamXZ: vec2<f32>,
    uShoreAir: vec4<f32>,
    uPulse: vec3<f32>,
    // Metres from the eye at which the first near trees have given way to their cards, from one turn to the next, and the fade.
    uStand: vec3<f32>,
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
@vertex
fn main(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(2) tint: vec3<f32>,
        @location(3) surface: f32, @location(5) limb: vec2<f32>) -> Output {
    let model = unnamed.uModel;
    var world = (model*vec4(p,1f)).xyz;
    let rel = world.xz-unnamed.uCamXZ;
    let distance = length(rel);
    if (limb.x > 0f && distance < 230f) {
        world = bendWood(world,limb.x*(1f-smoothstep(140f,230f,distance)),fract(limb.y*.5f)*2f);
    }
    // Standing grass sinks into the ground scan before its cells end.
    if (surface == 7.40625f) { world.y -= limb.x*smoothstep(72f,112f,distance); }
    // A stiffness of two or more marks a plant that also stands as a near tree, two for each turn (near-trees.js).
    // Past the eighth turn it is a low plant, which has done so at three tenths of the distance.
    let turn = floor(limb.y*.5f)-1f;
    let low = step(7.5f,turn);
    let taken = unnamed.uStand.x+unnamed.uStand.y*(turn-8f*low);
    let share = select(1f,smoothstep(taken-unnamed.uStand.z,taken,distance/mix(1f,.3f,low)),limb.y>=2f);
    let clip = unnamed.uVP*vec4(world-vec3(0f,dot(rel,rel)*.00000007848f,0f),1f);
    let uv = select(p.xz,tint.xy,(surface>=7.375f && surface<7.5f) || surface==7.328125f);
    return Output(world,(model*vec4(n,0f)).xyz,tint,surface,vec2(share,0f),uv,
                  vec4(clip.x,-clip.y,(clip.z+clip.w)*.5f,clip.w));
}
