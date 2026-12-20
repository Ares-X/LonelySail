struct gl_DefaultUniformBlock {
    modelMatrix: mat4x4<f32>,
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec3<f32>,
    uWindTime: f32,
    uPulse: vec3<f32>,
    uShoreAir: vec4<f32>,
    uOffset: vec2<f32>,
    uPose: array<mat4x4<f32>, 6>,
    uDory: mat4x4<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

//!include shore-wind.wgsl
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
    if(surface.z==9.0) {
        local=mix(local,unnamed.uDory*local,surface.y);
        n=mix(n,(unnamed.uDory*vec4f(n,0.0)).xyz,surface.y);
    }
    if(surface.z==8.0) {
        let base=vec3(unnamed.uOffset.x,0f,unnamed.uOffset.y);
        local=vec4(bendWood(pos+base,surface.y,surface.x)-base,1f);
    }
    if(surface.z==7.0) {
        local.z+=.106*surface.y*surface.y*sin(unnamed.uWindTime*2.5+surface.x*2.8-surface.y);
    }
    var clip=unnamed.projectionMatrix*(unnamed.modelViewMatrix*local);
    let screen=clip.xyw;
    clip.y=-clip.y;
    clip.z=(clip.z+clip.w)*0.5;
    let ray=unnamed.cameraPosition-(unnamed.modelMatrix*local).xyz;
    return VertexOutput(local.xyz,n,surface,colour,ray,screen,woodUV,clip);
}
