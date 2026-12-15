struct gl_DefaultUniformBlock {
    modelMatrix: mat4x4<f32>,
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec3<f32>,
    uPose: array<mat4x4<f32>, 6>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct VertexOutput {
    @location(0) local: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) surface: vec4<f32>,
    @location(3) colour: vec3<f32>,
    @location(4) ray: vec3<f32>,
    @location(5) screen: vec3<f32>,
    @location(6) woodUV: vec2f,
    @builtin(position) clip: vec4<f32>,
}

@vertex
fn main(@location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>,
        @location(2) surface: vec4<f32>, @location(3) colour: vec3<f32>,
        @location(4) woodUV: vec2f) -> VertexOutput {
    var local=vec4f(pos,1.0);
    var n=normal;
    if(surface.z==6.0 && surface.w>0.0) {
        let pose=unnamed.uPose[u32(surface.w)-1u];
        local=pose*local;
        n=(pose*vec4f(n,0.0)).xyz;
    }
    var clip=unnamed.projectionMatrix*(unnamed.modelViewMatrix*local);
    let screen=clip.xyw;
    clip.y=-clip.y;
    clip.z=(clip.z+clip.w)*0.5;
    let ray=unnamed.cameraPosition-(unnamed.modelMatrix*local).xyz;
    return VertexOutput(local.xyz,n,surface,colour,ray,screen,woodUV,clip);
}
