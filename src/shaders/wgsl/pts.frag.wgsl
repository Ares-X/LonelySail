struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
}
@group(1) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;

fn hash2(p: vec2<f32>) -> vec2<f32> {
    return fract(sin(vec2(dot(p,vec2(127.1f,311.7f)),dot(p,vec2(269.5f,183.3f))))*4375.85f);
}

// Water thrown up is a loose handful of drops of every size, each drawn out along its flight, never one bead. x: cover, y: glint.
fn handful(p: vec2<f32>, seed: f32, pixel: f32) -> vec2<f32> {
    var cover = 0f;
    var glint = 0f;
    for (var i = 0; i < 9; i++) {
        let h = hash2(vec2(f32(i)*1.7f+seed*91f, seed*37f+f32(i)));
        let far = sqrt(h.x)*.78f;
        let a = 6.2831853f*fract(h.y+f32(i)*.381966f);
        let r = mix(.07f,.34f,pow(fract(h.x*17f+h.y*5f),3f))*(1.15f-.55f*far);
        let d = (p-far*vec2(cos(a),sin(a)))*vec2(.62f,1f);
        let q = length(d)/r;
        let soft = max(.35f,1.6f*pixel/r);
        cover = max(cover,(1f-smoothstep(1f-soft,1f+.4f*soft,q))*min(1f,r/pixel));
        glint = max(glint,1f-smoothstep(.10f,.42f,length(d/r-vec2(.28f,.34f))));
    }
    return vec2(cover,glint);
}

// Premultiplied, with the long axis following projected velocity.
@fragment
fn main(@location(0) uv: vec2<f32>, @location(4) axis: vec3<f32>,
        @location(3) kind: f32, @location(2) life: f32,
        @location(5) @interpolate(flat) seed: f32,
        @location(1) @interpolate(flat) phosphor: f32) -> @location(0) vec4<f32> {
    let q = (uv*2f-vec2(1f))*vec2(1f,-1f);
    let p = vec2(dot(q,axis.xy), dot(q,vec2(-axis.y,axis.x))*axis.z);
    let t = 1f-life;
    let pixel = max(fwidth(uv.x),fwidth(uv.y))*2f;
    let light = scene.uCol+vec3(.012f,.61f,.82f)*phosphor*(.16f+.58f*seed);
    var alpha: f32;
    if (kind > .5f) {
        // Sparse, wind-stretched filaments share a soft envelope.
        let wisps = sin(p.x*4f+seed*8f+sin(10f*p.y+seed))*.18f;
        let w = vec2(p.x,(p.y+wisps)*1.55f);
        let coverage = max(0f,1f-dot(w,w));
        alpha = .094f*coverage*coverage*life*smoothstep(0f,.18f,t);
    } else {
        // Two pixels across there is no telling them apart: one soft fleck of the same water.
        let drops = handful(p,seed,pixel);
        let fleck = .30f*max(0f,1f-dot(p,p));
        alpha = life*mix(drops.x*(.34f+.46f*drops.y),fleck,smoothstep(.35f,.9f,pixel));
    }
    return vec4(light*alpha,alpha);
}
