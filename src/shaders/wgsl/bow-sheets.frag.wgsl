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
        let h = -state.x-1f;
        let head = state.y;
        let wet = state.z;
        // Water drains in streaks with bubbles caught between them. Folding and
        // turning each octave hides the lattice, which read as chips of green glass.
        let fold = brokenFilm(uv*vec2(5.7f,3.1f));
        let q = vec2(.8f*uv.x-.6f*uv.y,.6f*uv.x+.8f*uv.y);
        let streak = brokenFilm(uv*vec2(17f,4.3f)+vec2(2.1f*fold,1.4f*fold));
        let froth = brokenFilm(q*vec2(29f,23f)+vec2(1.8f*streak,2.2f*fold));
        let spray = brokenFilm(vec2(.6f*q.x-.8f*q.y,.8f*q.x+.6f*q.y)*71f+vec2(1.7f*froth));
        let front = h-.37f*fold-.16f*froth;
        let lace = smoothstep(.36f,.80f,.44f*streak+.33f*froth+.23f*spray);
        let lip = smoothstep(.07f,.39f,front)*head;
        let foam = clamp(lace*(.30f+.62f*lip+.15f*wet)+.34f*lip*spray,0f,1f);
        let depth = mix(head,wet,smoothstep(.14f,.58f,h));
        let transmission = scene.uWater*vec3(.82f,1.08f,1.02f)+scene.uCol*vec3(.022f,.046f,.042f);
        let light = mix(transmission,scene.uCol,foam);
        let edge = 1f-smoothstep(.38f,.62f,front);
        let alpha = depth*edge*smoothstep(0f,.15f,h)*(.15f+.19f*fold+.24f*foam);
        return vec4(light*alpha,alpha);
    }
    let age = state.x;
    let seed = state.y;
    // Pressure thins the free edge before the middle of the sheet lets go.
    // Advect a two-dimensional tear with the sheet, leaving the existing
    // ballistic spray and mist to carry the impact beyond half a second.
    let p = vec2(uv.x*5f+seed,uv.y*3.7f-age*1.26f);
    let fold = brokenFilm(p);
    let grain = brokenFilm(p*3.48f+vec2(fold*1.56f,seed));
    let mass = .64f*fold+.36f*grain;
    let rim = .62f+.34f*fold-.21f*age;
    let wear = smoothstep(.08f,.95f,age)*.62f+uv.y*.41f;
    let film = smoothstep(.02f,.205f,mass+.18f-wear);
    let thickness = smoothstep(-.042f,.23f,rim-uv.y);
    let ends = smoothstep(0f,.14f,min(uv.x,1f-uv.x));
    let veil = ends*smoothstep(0f,.10f,age)*(1f-smoothstep(.58f,1f,age))*state.z;
    let foam = (1f-thickness*film)*smoothstep(.28f,.73f,grain)*smoothstep(.12f,.65f,state.z);
    let light = mix(scene.uWater,scene.uCol,.07f+.16f*mass+.71f*foam);
    let opacity = veil*film*smoothstep(-.048f,.06f,rim-uv.y)*(.2f+.26f*thickness+.22f*foam);
    return vec4(light*opacity,opacity);
}
