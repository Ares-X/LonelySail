// The water in the air. Most of it flies in clumps: a torn film at first (spray-surface.frag.wgsl), then a swarm of drops
// that parts as it falls, or a puff of mist after a hard blow. Single drops are drawn at their own size, which is rarely as much as a pixel.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uPixel: f32,
    uDrift: vec3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) var uPlace_image: texture_2d<f32>;
@group(0) @binding(2) var uMotion_image: texture_2d<f32>;

struct Blob {
    @builtin(position) position: vec4<f32>,
    @location(0) corner: vec2<f32>,
    // How far it is drawn out, the share of it still in one film, how much it hides, how far it is torn (negative: a
    // single drop, 2: mist).
    @location(1) @interpolate(flat) shape: vec4<f32>,
    @location(2) @interpolate(flat) axis: vec2<f32>,
    // Its distance, its thickness, a number of its own and the width of a pixel there.
    @location(3) @interpolate(flat) depth: vec4<f32>,
}

@vertex
fn main(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> Blob {
    let i = i32(instance);
    let at = vec2(i%256i, i/256i);
    let place = textureLoad(uPlace_image, at, 0i);
    if (place.w < 0f) { return Blob(vec4(2f, 2f, 0f, 1f), vec2(0f), vec4(0f), vec2(0f), vec4(0f)); }
    let motion = textureLoad(uMotion_image, at, 0i);
    let age = place.w;
    let look = unnamed.uEye - place.xyz;
    let range = length(look);
    let toEye = look/range;
    let pixel = unnamed.uPixel*range;
    // The eye and the boat travel together, so a drop smears only by what it moves against them, for 1/250 s.
    let pace = motion.xyz - unnamed.uDrift;
    let across = pace - toEye*dot(pace, toEye);
    let speed = length(across);
    var along = normalize(cross(vec3(0f, 1f, 0f), toEye));
    if (speed > .05f) { along = across/speed; }
    let side = cross(toEye, along);
    var streak = speed*.002f;
    // What lies far from where the eye is focused blurs by the width of the pupil.
    let blur = .004f*abs(1f - min(range, 18f)/9f);
    let own = fract(f32(i)*.61803f);
    var drawn: f32;
    var film = 0f;
    var cover: f32;
    var torn = -1f;
    if (at.y < 96i) {
        let first = .02f + .07f*own*own*own;
        drawn = max(first + (.16f + .34f*fract(own*7f))*age, .8f*pixel);
        streak += 1.3f*drawn*min(1f, .25f*speed);
        film = exp(-age*6f);
        torn = min(1f, age*1.6f);
        if (motion.w < .001f) { film = 0f; torn = 2f; }
        let thin = first/drawn;
        cover = .42f*smoothstep(.3f, 1.8f, range)*thin*exp(-age*2f)*(1f - smoothstep(.6f, 1.1f + 1.2f*fract(f32(at.x)*.618f), age));
    } else {
        drawn = length(vec3(motion.w, .6f*pixel, blur));
        // What the drop hides is spread over all it passes while the eye takes it in. Clear water hides half.
        cover = .6f*motion.w*motion.w/(drawn*(drawn + 1.27f*streak));
    }
    cover *= smoothstep(.12f, .7f, range);
    let corner = vec2(f32(vertex & 1u), f32(vertex >> 1u))*2f - vec2(1f);
    let world = place.xyz + along*(corner.x*(drawn + streak)) + side*(corner.y*drawn);
    var p = unnamed.uVP*vec4(world, 1f);
    let far = p.w;
    p.y = -p.y;
    p.z = (p.z + p.w)*.5f;
    return Blob(p, corner, vec4(streak/drawn, film, cover, torn), vec2(dot(along, vec3(0f, 1f, 0f)), dot(side, vec3(0f, 1f, 0f))),
        vec4(far, drawn, 97f*own, pixel));
}
