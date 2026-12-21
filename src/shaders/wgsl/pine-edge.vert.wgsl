// The socket is the root, twig junction or pebble centre, in clearing metres.
// A whole object contracts towards that point as it recedes. Shared joints
// stay attached, even on sloping ground and in the water reflection.
struct gl_DefaultUniformBlock {
    modelMatrix: mat4x4<f32>,
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    normalMatrix: mat3x3<f32>,
    uShoreAir: vec4<f32>,
    uPulse: vec3<f32>,
    uRoot: f32,
    uFootsteps: array<vec4<f32>, 8>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

//!include shore-wind.wgsl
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
    var local = vec4(mix(socket.xyz,pos,vec3(detail)),1f);
    let basis = unnamed.modelMatrix;
    let anchor = (basis*local).xyz;
    var delta = vec3(0f);
    if (colour.w < .75f) {
        let h = max(0f,local.y-socket.y);
        let wind = shoreWind(anchor.xz);
        let ripple = sin(8f*unnamed.uPulse.z+dot(wind,local.xz)*.25f);
        let sway = wind*h*(.028f+.013f*ripple);
        delta = vec3(sway.x,-length(sway)*.31f,sway.y);
        var hit = 0f;
        var offset = vec2(0f);
        for (var i=0;i<8;i++) {
            let step = unnamed.uFootsteps[i];
            let r = socket.xz-step.xy;
            let force = step.w*(1f-smoothstep(.06f,.52f,length(r)))
                      *(1f-smoothstep(.04f,1.15f,unnamed.uPulse.z-step.z));
            if (force>hit) { hit=force;offset=r/max(.04f,length(r)); }
        }
        local += vec4(offset.x,-.72f,offset.y,0f)*(h*.92f*hit);
    } else if (colour.w<2.5f && unnamed.uRoot>=0f) {
        delta = bendWood(anchor,anchor.y-unnamed.uRoot,1f)-anchor;
    }
    local += vec4(dot(delta,basis[0].xyz),delta.y,dot(delta,basis[2].xyz),0f);
    let eye = unnamed.modelViewMatrix * local;
    let clip = unnamed.projectionMatrix * eye;
    let world = (unnamed.modelMatrix * local).xyz;
    let up = normalize((unnamed.modelMatrix * vec4(normal,0f)).xyz);
    // RGB tint, W selects ordinary foliage, translucent needles or bark.
    let kind = select(colour.w,.5f+.5f*smoothstep(0f,.16f,pos.y-socket.y),colour.w<.75f);
    let uv = select(vec2(0f),pos.xz,kind==3f);
    return Output(vec4(clip.x,-clip.y,(clip.z+clip.w)*.5f,clip.w),-eye.xyz,
                  uv,world,up,vec4(colour.rgb,kind),normalize(unnamed.normalMatrix*normal));
}
