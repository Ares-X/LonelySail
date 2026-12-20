// One 20 by 7 sheet per breaking event. The foot follows the incident
// water while its torn edge carries away the normal impulse of the hull.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uDeckUp: vec4<f32>,
}
@group(0) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;
struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) state: vec3<f32>,
    @location(2) film: vec2<f32>,
}

@vertex
fn main(@builtin(vertex_index) index: u32, @location(0) origin: vec4<f32>,
        @location(1) drift: vec4<f32>, @location(2) launch: vec4<f32>,
        @location(3) timing: vec4<f32>) -> VertexOutput {
    let corners = array<vec2<f32>,6>(vec2(0f),vec2(1f,0f),vec2(1f),vec2(0f),vec2(1f),vec2(0f,1f));
    let cell = index / 6u;
    let uv = (vec2(f32(cell % 20u), f32(cell / 20u)) + corners[index % 6u])/vec2(20f,7f);
    let h = uv.y;
    // Two ends of a rail segment share head and retained water with the
    // deck. Only the outside head can lift water above the coaming.
    if (origin.w == 0f) {
        let root = mix(origin.xyz,drift.xyz,vec3(uv.x));
        let head = smoothstep(.012f,.54f,mix(drift.w,launch.w,uv.x));
        let pool = smoothstep(.018f,.54f,mix(timing.x,timing.y,uv.x));
        let z = timing.w-(1f-uv.x)*timing.z;
        let t = scene.uDeckUp.w;
        let swell = sin(5.6f*z-3f*t+1.3f*sin(9f*z+t));
        let run = h*(.15f+.13f*head+.44f*pool)*(.93f+.12f*swell);
        let crown = head*(.091f+.029f*swell)*(1f-smoothstep(.1f,.46f,h));
        let fall = smoothstep(.13f,.37f,h+.18f*(1f-head)+.052f*swell);
        let lift = crown-.018f-fall*(.193f-.029f*pool);
        let world = root + launch.xyz*(run-.042f*head) + scene.uDeckUp.xyz*lift;
        let clip = scene.uVP * vec4(world,1f);
        let flow = vec2(z,run+.23f*fall-t*.95f);
        return VertexOutput(vec4(clip.x,-clip.y,.5f*(clip.z+clip.w),clip.w),flow,vec3(-1f-h,head,pool),vec2(0f));
    }
    let t = max(0f,timing.x-.048f*uv.x);
    let seed = timing.z;
    let fan = .72f+.21f*sin(3.14159f*uv.x)+.07f*sin(6f*uv.x+seed+t*3f);
    let flight = t*h;
    let curl = smoothstep(.66f,1f,h)*fan;
    let along = drift.z*t - (uv.x+.12f*h*uv.x)*launch.z;
    let across = launch.w*uv.x + launch.x*flight*fan*(.72f+.48f*curl);
    let xz = origin.xz + drift.xy*along + vec2(drift.y,-drift.x)*(origin.w*across+drift.w*t);
    let y = origin.y + launch.y*flight*(fan-.17f*curl) - 4.905f*t*t;
    let clip = scene.uVP*vec4(xz.x,y,xz.y,1f);
    // The sheet grows from nothing to metres tall. Tears keep their size in metres.
    return VertexOutput(vec4(clip.x,-clip.y,.5f*(clip.z+clip.w),clip.w),uv,vec3(t/timing.y,seed,timing.w),
        vec2(uv.x*launch.z,flight*length(launch.xy)));
}
