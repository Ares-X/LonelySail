struct gl_DefaultUniformBlock {
    modelMatrix: mat4x4<f32>,
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    cameraPosition: vec3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct VertexOutput {
    @location(0) local: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) surface: vec3<f32>,
    @location(3) colour: vec3<f32>,
    @location(4) ray: vec3<f32>,
    @builtin(position) clip: vec4<f32>,
}

@vertex
fn main(@location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>,
        @location(2) surface: vec3<f32>, @location(3) colour: vec3<f32>) -> VertexOutput {
    var clip = unnamed.projectionMatrix * (unnamed.modelViewMatrix * vec4f(pos,1.0));
    clip.y = -clip.y;
    clip.z = (clip.z + clip.w)*0.5;
    // Packed in metres. The only model transform left is rebasing at the berth.
    let ray = unnamed.cameraPosition - (unnamed.modelMatrix * vec4f(pos,1.0)).xyz;
    return VertexOutput(pos,normal,surface,colour,ray,clip);
}
