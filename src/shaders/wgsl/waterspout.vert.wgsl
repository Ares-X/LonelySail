// Spiralling condensate and spray share one axis. The broad end rises
// inside the thunderhead; the foot moves with the advancing shelf.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uFoot: vec3<f32>,
    uFunnel: vec4<f32>,
    uLight: vec3<f32>,
    uHaze: vec3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
struct Puff {
    @builtin(position) pos: vec4f,
    @location(0) uv: vec2f,
    @location(1) tint: vec4f,
}
fn noise(i: u32) -> f32 {
    var n = i * 1664525u + 1013904223u;
    n = (n ^ (n >> 16u)) * 2246822519u;
    return f32(n ^ (n >> 13u)) / 4294967296f;
}
@vertex
fn main(@builtin(vertex_index) corner: u32, @builtin(instance_index) id: u32) -> Puff {
    let rnd = vec3f(noise(id*3u),noise(id*3u+1u),noise(id*3u+2u));
    let t = unnamed.uFunnel.x;
    let spray = id%4u == 0u;
    // A thin rising core stays connected between the ragged outer wisps.
    let core = id%4u == 1u;
    let level = select(rnd.x,fract(f32(id/4u)*.618034f),core);
    let h = fract(level+t*select(.009f,.18f,spray));
    let height = select(h*unnamed.uFunnel.y, h*h*28f-2f,spray);
    let k = max(0f,height/unnamed.uFunnel.y);
    let width = 11f + 8f*k + 195f*pow(k,4f);
    let angle = rnd.y*6.283185f + 7f*k + t*select(.73f,1.4f,spray);
    let radius = select(width*select(rnd.z,.28f,core),10f+10f*rnd.z+17f*h,spray);
    let lean = k*vec2f(63f+31f*sin(9f*k+t*.3f),39f*cos(7f*k+t*.21f));
    let offset = lean + radius*vec2f(cos(angle),sin(angle));
    let centre = unnamed.uFoot+vec3f(offset.x,height,offset.y);
    let ray = centre-unnamed.uEye;
    let right = normalize(vec3f(ray.z,0f,-ray.x));
    let up = normalize(cross(ray,right));
    let uv = vec2f(f32(corner & 1u),f32(corner >> 1u))*2f-1f;
    let size = select(width*(.55f+.48f*rnd.z),2f+4.5f*h,spray);
    let stretch = select(vec2f(1f),vec2f(.54f,2.55f),core);
    let p = centre+size*(right*uv.x*stretch.x+up*uv.y*stretch.y);
    let clip = unnamed.uVP*vec4f(p,1f);
    let opacity = select(select(.1f,.21f,core)*(1f-smoothstep(.74f,1f,k)),(.07f+.14f*rnd.z)*(1f-h),spray);
    let grey = dot(unnamed.uLight,vec3f(.21f,.72f,.07f));
    let tint = mix(vec3f(grey),unnamed.uLight,.28f)*select(.16f+.14f*cos(angle)+.1f*rnd.z,.7f+.28f*rnd.z,spray);
    let haze = exp(-length(ray)*unnamed.uFunnel.w);
    let alpha = opacity*unnamed.uFunnel.z*smoothstep(1f,15f,length(ray));
    return Puff(vec4f(clip.x,-clip.y,(clip.z+clip.w)*.5f,clip.w),uv,vec4f(mix(unnamed.uHaze,tint,haze),alpha));
}
