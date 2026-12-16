// The socket is the root, twig junction or pebble centre, in clearing metres.
// A whole object contracts towards that point as it recedes. Shared joints
// stay attached, even on sloping ground and in the water reflection.
struct gl_DefaultUniformBlock {
    modelMatrix: mat4x4<f32>,
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    normalMatrix: mat3x3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct Output {
    @builtin(position) position: vec4<f32>,
    @location(0) view: vec3<f32>,
    @location(1) metres: vec2<f32>,
    @location(2) world: vec3<f32>,
    @location(3) worldNormal: vec3<f32>,
    @location(4) colour: vec4<f32>,
    @location(5) normal: vec3<f32>,
}

@vertex
fn main(@location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>,
        @location(2) socket: vec4<f32>, @location(3) colour: vec4<f32>) -> Output {
    let distance = length((unnamed.modelViewMatrix * vec4(socket.xyz,1f)).xyz);
    let range = socket.w;
    let detail = 1f - smoothstep(range*.57f,range,distance);
    let local = vec4(mix(socket.xyz,pos,vec3(detail)),1f);
    let eye = unnamed.modelViewMatrix * local;
    let clip = unnamed.projectionMatrix * eye;
    let world = (unnamed.modelMatrix * local).xyz;
    let up = normalize((unnamed.modelMatrix * vec4(normal,0f)).xyz);
    // RGB tint, W selects ordinary foliage, translucent needles or bark.
    let kind = colour.w;
    let uv = select(vec2(0f),pos.xz,kind==3f);
    return Output(vec4(clip.x,-clip.y,(clip.z+clip.w)*.5f,clip.w),-eye.xyz,
                  uv,world,up,colour,normalize(unnamed.normalMatrix*normal));
}
