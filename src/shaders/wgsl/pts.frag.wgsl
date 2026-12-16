struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uBowCol: vec3<f32>,
}
@group(1) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;

// Premultiplied, with the long axis following projected velocity.
@fragment
fn main(@location(0) uv: vec2<f32>, @location(4) axis: vec3<f32>,
        @location(3) kind: f32, @location(2) life: f32,
        @location(5) @interpolate(flat) seed: f32,
        @location(1) @interpolate(flat) phosphor: f32) -> @location(0) vec4<f32> {
    let q = (uv*2f-vec2(1f))*vec2(1f,-1f);
    let p = vec2(dot(q,axis.xy), dot(q,vec2(-axis.y,axis.x))*axis.z);
    let t = 1f-life;
    var light = scene.uCol+vec3(.012f,.61f,.82f)*phosphor*(.16f+.58f*seed);
    var alpha: f32;
    if (kind < -1.5f || kind > .5f) {
        // Sparse, wind-stretched filaments share a soft envelope.
        let wisps = sin(p.x*4f+seed*8f+sin(10f*p.y+seed))*.18f;
        let w = vec2(p.x,(p.y+wisps)*1.55f);
        let coverage = max(0f,1f-dot(w,w));
        alpha = .094f*coverage*coverage*life*smoothstep(0f,.18f,t);
    } else {
        let v = vec2(p.x,p.y*(1.18f-.43f*p.x));
        let profile = 1f-dot(v,v);
        let flash = max(0f,1f-5f*dot(v-vec2(.32f,.2f),v-vec2(.32f,.2f)));
        alpha = smoothstep(0f,.54f,profile)*life*(.2f+.39f*flash);
        if (kind < 0f) {
            light = scene.uBowCol*mix(vec3(.36f,.5f,.62f),vec3(1f),flash);
            alpha *= smoothstep(0f,.1f,t);
        }
    }
    return vec4(light*alpha,alpha);
}
