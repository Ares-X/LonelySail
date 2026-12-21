// At long range the leading face falls into shadow before spray lifts
// above the lip. Both layers depth-test against the intervening sea.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uFog: f32,
    uLight: vec3<f32>,
    uRidge: array<vec4<f32>, 480>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
struct Puff {
    @builtin(position) pos: vec4f,
    @location(0) uv: vec2f,
    @location(1) tint: vec4f,
}
@vertex
fn main(@builtin(vertex_index) corner: u32, @builtin(instance_index) id: u32) -> Puff {
    let sample = unnamed.uRidge[id/2u];
    if (sample.w == 0f) { return Puff(); }
    let lip = id%2u == 1u;
    let ray = sample.xyz-unnamed.uEye;
    let right = normalize(vec3f(ray.z,0f,-ray.x));
    let uv = vec2f(f32(corner & 1u),f32(corner >> 1u))*2f-1f;
    let fleck = fract(sin(f32(id/2u)*34.21f)*397.2f);
    let height = select(-1.2f+uv.y*3.6f,.15f+.56f*fleck+uv.y*(.66f+fleck),lip);
    let p = sample.xyz + (5f+fleck*3f)*right*uv.x + vec3f(0f,height,0f) - normalize(ray)*select(6f,1f,lip);
    let clip = unnamed.uVP*vec4f(p,1f);
    let tint = unnamed.uLight*select(.026f,.68f,lip);
    let alpha = select(.35f,.2f+.46f*fleck,lip)*smoothstep(.25f,4f,sample.w)*exp(-length(ray)*unnamed.uFog*.55f);
    return Puff(vec4f(clip.x,-clip.y,(clip.z+clip.w)*.5f,clip.w),uv,vec4f(tint,alpha));
}
