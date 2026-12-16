// One 20 by 7 sheet per breaking event. The foot follows the incident
// water while its torn edge carries away the normal impulse of the hull.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
}
@group(0) @binding(0) var<uniform> scene: gl_DefaultUniformBlock;
struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) state: vec3<f32>,
}

@vertex
fn main(@builtin(vertex_index) index: u32, @location(0) origin: vec4<f32>,
        @location(1) drift: vec4<f32>, @location(2) launch: vec4<f32>,
        @location(3) timing: vec4<f32>) -> VertexOutput {
    let corners = array<vec2<f32>,6>(vec2(0f),vec2(1f,0f),vec2(1f),vec2(0f),vec2(1f),vec2(0f,1f));
    let cell = index / 6u;
    let uv = (vec2(f32(cell % 20u), f32(cell / 20u)) + corners[index % 6u])/vec2(20f,7f);
    let h = uv.y;
    // The incoming edge remains attached to the rail. Its inward lip
    // arches above the coaming and falls apart as it meets the boards.
    if (origin.w == 0f) {
        let root = mix(origin.xyz,drift.xyz,vec3(uv.x));
        let head = mix(drift.w,launch.w,uv.x);
        let phase = timing.w - (1f-uv.x)*4.4f*sign(dot(cross(launch.xyz,timing.xyz),root-drift.xyz));
        let ripple = sin(phase + 1.24f*sin(2.3f*phase-h*4f));
        let surge = smoothstep(.02f,.68f,head)*(.92f+.08f*ripple);
        let run = surge*h*(.83f+.06f*sin(phase*3f));
        let lift = surge*(h*(.86f-1.19f*h)+.023f*ripple)-.045f;
        let world = root + launch.xyz*(run-.13f) + timing.xyz*lift;
        let clip = scene.uVP * vec4(world,1f);
        return VertexOutput(vec4(clip.x,-clip.y,.5f*(clip.z+clip.w),clip.w),uv,vec3(-1f,phase,surge));
    }
    let t = max(0f,timing.x-.048f*uv.x);
    let seed = timing.z;
    let rib = sin(19f*uv.x+seed+1.7f*sin(8f*uv.x-seed));
    let fan = (.62f+.38f*sin(3.14159f*uv.x))*(.87f+.13f*rib);
    let flight = t*h;
    let curl = smoothstep(.66f,1f,h)*fan;
    let along = drift.z*t - (uv.x+.12f*h*uv.x)*launch.z;
    let across = launch.w*uv.x + launch.x*flight*fan*(.72f+.48f*curl);
    let xz = origin.xz + drift.xy*along + vec2(drift.y,-drift.x)*(origin.w*across+drift.w*t);
    let y = origin.y + launch.y*flight*(fan-.17f*curl) - 4.905f*t*t;
    let clip = scene.uVP*vec4(xz.x,y,xz.y,1f);
    return VertexOutput(vec4(clip.x,-clip.y,.5f*(clip.z+clip.w),clip.w),uv,vec3(t/timing.y,seed,timing.w));
}
