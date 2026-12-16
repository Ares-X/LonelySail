struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uWater: vec3<f32>,
}
@group(1) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;

@fragment
fn main(@location(0) uv: vec2<f32>, @location(1) state: vec3<f32>) -> @location(0) vec4<f32> {
    let age = state.x;
    let seed = state.y;
    let fold = sin(17f*uv.x+seed+1.6f*sin(8f*uv.x-seed));
    let streak = sin(56f*uv.x+4f*fold+uv.y*2f-age*3f);
    let edge = .76f+.12f*fold+.085f*streak-.42f*age*age;
    let thickness = smoothstep(-.055f,.24f,edge-uv.y);
    let torn = smoothstep(.09f,.44f,thickness+.26f*streak-.22f*age);
    let ends = smoothstep(0f,.14f,min(uv.x,1f-uv.x));
    let veil = ends*smoothstep(0f,.095f,age)*(1f-smoothstep(.4f,.88f,age))*state.z;
    let white = (1f-thickness)*torn*smoothstep(.19f,.74f,state.z);
    let light = mix(scene.uWater,scene.uCol,.12f+.17f*uv.y+.7f*white);
    let opacity = veil*(.51f*thickness*torn+.46f*white);
    return vec4(light*opacity,opacity);
}
