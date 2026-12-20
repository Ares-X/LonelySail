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
fn main(@location(0) uv: vec2<f32>, @location(1) state: vec3<f32>,
        @location(2) film: vec2<f32>) -> @location(0) vec4<f32> {
    if (state.x < 0f) {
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
    let age = state.x;
    let seed = state.y;
    // Tears open at a hand's width and fray to drops, however far the jet has
    // stretched the sheet. Sampling by uv drew each tear out into a column.
    let p = film*7.3f+vec2(seed*3f,seed-age*1.4f);
    let fold = brokenFilm(p);
    let web = brokenFilm(vec2(.8f*p.x-.6f*p.y,.6f*p.x+.8f*p.y)*2.6f+vec2(fold*1.7f));
    let grain = brokenFilm(vec2(.6f*p.x+.8f*p.y,.6f*p.y-.8f*p.x)*7.1f+vec2(web*1.3f));
    let mass = .44f*fold+.34f*web+.22f*grain;
    // Fingers of unequal height replace the even upper edge.
    let finger = brokenFilm(vec2(film.x*8.5f+seed,seed))*.62f+brokenFilm(vec2(film.x*27f-seed,age))*.38f;
    let reach = (.34f+.62f*finger)*(1f-.26f*age)-uv.y;
    let wear = .20f+.36f*smoothstep(.04f,.8f,age)+.30f*uv.y*uv.y;
    let body = smoothstep(wear,wear+.15f,mass);
    let thin = smoothstep(wear,wear+.42f,mass);
    let ends = smoothstep(0f,.16f+.2f*fold,min(uv.x,1f-uv.x));
    let veil = ends*smoothstep(0f,.10f,age)*(1f-smoothstep(.45f,1f,age))*state.z;
    let rim = smoothstep(-.02f,.09f+.12f*grain,reach);
    // Aerated rims around each tear are white; the body between passes the sea's colour.
    let foam = (1f-thin)*smoothstep(.2f,.62f,grain)+.35f*(1f-smoothstep(0f,.2f,reach));
    let light = mix(scene.uWater,scene.uCol,clamp(.10f+.17f*web+.62f*foam,0f,1f));
    let opacity = veil*body*rim*(.15f+.24f*thin+.24f*foam);
    return vec4(light*opacity,opacity);
}
