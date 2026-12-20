struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uWater: vec3<f32>,
}
@group(1) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;

// Tear the running film in both directions, at the scale of a few cm.
fn brokenFilm(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = smoothstep(vec2(0f),vec2(1f),fract(p));
    let k = dot(i,vec2(1f,113f));
    let h = fract(sin(k+vec4(0f,1f,113f,114f))*4321.321f);
    return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}

@fragment
fn main(@location(0) uv: vec2<f32>, @location(1) state: vec3<f32>) -> @location(0) vec4<f32> {
    let h = -state.x-1f;
    let head = state.y;
    let wet = state.z;
    let fold = brokenFilm(uv*vec2(5.7f,3.1f));
    let froth = brokenFilm(uv*vec2(42f,26f)+vec2(2.7f*fold));
    let spray = brokenFilm(uv*111f+vec2(froth));
    let front = h-.37f*fold-.16f*froth;
    let lace = smoothstep(.47f,.73f,.51f*froth+.49f*spray);
    let lip = smoothstep(.07f,.39f,front)*head;
    let foam = lace*(.18f+.62f*lip+.19f*wet);
    let depth = mix(head,wet,smoothstep(.14f,.58f,h));
    let transmission = scene.uWater*vec3(.56f,1.23f,1.06f)+scene.uCol*vec3(.015f,.084f,.062f);
    let light = mix(transmission,scene.uCol,foam);
    let edge = 1f-smoothstep(.38f,.62f,front);
    let alpha = depth*edge*smoothstep(0f,.15f,h)*(.15f+.19f*fold+.24f*foam);
    return vec4(light*alpha,alpha);
}
