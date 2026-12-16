struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uWater: vec3<f32>,
}
@group(1) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;

// Tear the advancing lip in both directions, at the scale of a few cm.
fn brokenFilm(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = smoothstep(vec2(0f),vec2(1f),fract(p));
    let k = dot(i,vec2(1f,113f));
    let h = fract(sin(k+vec4(0f,1f,113f,114f))*4321.321f);
    return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}

@fragment
fn main(@location(0) uv: vec2<f32>, @location(1) state: vec3<f32>) -> @location(0) vec4<f32> {
    if (state.x < 0f) {
        let flow = vec2(state.y*1.51f + 2.8f*uv.y,uv.y*6f+.97f*sin(2f*state.y));
        let ridge = brokenFilm(flow);
        let torn = brokenFilm(4.1f*flow+vec2(ridge));
        let body = .61f*ridge+.39f*torn;
        let lace = smoothstep(.43f,.8f,body+.2f*uv.y);
        let foam = mix(scene.uWater,scene.uCol,.074f+.39f*lace);
        let alpha = state.z*smoothstep(0f,.26f,uv.y)*smoothstep(.07f,.41f,body+.31f-.69f*uv.y)*(.22f+.31f*lace);
        return vec4(foam*alpha,alpha);
    }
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
