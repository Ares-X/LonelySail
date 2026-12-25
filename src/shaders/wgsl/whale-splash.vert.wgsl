// White water thrown up along the side of a whale: sheets that tear into fingers and fall, and the spray that hangs over
// them. Each instance is one torn piece, a quad drawn out along the way it flies.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uOrigin: vec3<f32>,
    uAge: f32,
    uCourse: vec2<f32>,
    uWind: vec2<f32>,
    uShape: vec4<f32>, // size, length along the course, lift, seed
    uFocal: f32,
    uPointPixel: vec2<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct Output {
    @location(0) at: vec2<f32>,
    @location(1) @interpolate(flat) piece: vec4<f32>, // opacity, tear, light, seed
    @location(2) range: f32,
    @builtin(position) clip: vec4<f32>,
}

fn hash(seed: f32) -> f32 {
    return fract(sin(seed*39.337f+4.16f)*3748.31f);
}
fn ridge(x: f32) -> f32 {
    let i = floor(x); let f = x-i;
    return mix(hash(i), hash(i+1f), f*f*(3f-2f*f));
}

@vertex
fn main(@builtin(instance_index) instance: u32, @builtin(vertex_index) vertex: u32) -> Output {
    let id = f32(instance)+unnamed.uShape.w*17f;
    let a = hash(id+.2f); let b = hash(id+3.1f); let c = hash(id+8.7f); let d = hash(id+13.3f); let e = hash(id+21.9f);
    let size = unnamed.uShape.x; let reach = .5f*unnamed.uShape.y;
    let mist = step(.70f, e);
    let along = 2f*a-1f;
    let side = select(-1f, 1f, b > .5f);
    // The crown stands highest beside the shoulder and breaks into fingers along its lip.
    let crown = (1f-.62f*along*along)*(.42f+.85f*ridge(along*reach*1.7f+side*31f+unnamed.uShape.w));
    let launch = sqrt(size)*unnamed.uShape.z*crown;
    let lip = pow(c, .55f);
    let birth = .10f*abs(along)+.16f*d*(1f-mist)+.35f*d*mist;
    let t = max(unnamed.uAge-birth, 0f);
    let up = launch*mix(3.1f+8.6f*lip, 3.4f+5.6f*c, mist);
    let out = sqrt(size)*mix(1.7f+3.1f*lip+1.4f*d, 1.1f+2.4f*d, mist);
    let drag = mix(.32f, 1.25f, mist);
    let flown = (1f-exp(-drag*t))/drag;
    let fall = mix(9.81f, 2.7f, mist);
    let ahead = vec3(unnamed.uCourse.x, 0f, unnamed.uCourse.y);
    let abeam = vec3(unnamed.uCourse.y, 0f, -unnamed.uCourse.x)*side;
    let drift = vec3(unnamed.uWind.x, 0f, unnamed.uWind.y)*mix(.06f, .30f, mist)*t;
    let scatter = ahead*((d-.5f)*2.2f+along*1.5f);
    let centre = unnamed.uOrigin+ahead*(along*reach)+abeam*(1.15f*size)+(abeam*out+scatter)*flown
        + vec3(0f, up*flown-.5f*fall*t*t, 0f)+drift;
    let flying = (abeam*out+scatter)*exp(-drag*t)+vec3(0f, up*exp(-drag*t)-fall*t, 0f);

    let clip = unnamed.uVP*vec4(centre, 1f);
    let next = unnamed.uVP*vec4(centre+flying*.03f, 1f);
    let aspect = vec2(unnamed.uPointPixel.y/unnamed.uPointPixel.x, 1f);
    var way = (next.xy/max(next.w, .1f)-clip.xy/max(clip.w, .1f))*aspect;
    way = select(vec2(0f, 1f), normalize(way), dot(way, way) > 1e-9f);
    // Small bodies throw the same water in finer pieces.
    let radius = size*mix(.55f, 1f, smoothstep(.1f, .5f, size))*mix(.09f+.24f*d*d+.20f*t, .75f+.7f*c+1.05f*t, mist);
    let drawn = mix(1.35f+1.4f*c*exp(-1.6f*t), 1.05f, mist);
    let turn = i32(vertex%6u);
    let corner = select(6-turn, turn, turn < 3);
    let q = vec2(f32(corner&1), f32((corner>>1u)&1))*2f-1f;
    let tall = radius*unnamed.uFocal*unnamed.uPointPixel.y*2f;
    let offset = (way*q.y*drawn+vec2(way.y, -way.x)*q.x)*tall/aspect;

    let sinks = smoothstep(-.45f, mix(.35f, 1.9f, mist), centre.y-unnamed.uOrigin.y);
    let alpha = step(1e-4f, t)*sinks*mix(
        smoothstep(0f, .05f, t)*(1f-smoothstep(.55f+.7f*b, 1.3f+1.1f*b, t))*(.34f+.5f*b),
        smoothstep(.05f, .5f, t)*(1f-smoothstep(1f, 3.9f, t))*(.04f+.09f*b*crown), mist);
    var result: Output;
    result.at = q;
    result.piece = vec4(alpha, mix(1f, .25f, mist), (.34f+.40f*ridge(along*reach*2.3f+7f*side)+.22f*c)*(.62f+.42f*smoothstep(-.5f, 4.5f*size, centre.y-unnamed.uOrigin.y)), 17f*d+31f*b);
    result.range = clip.w;
    let place = vec4(clip.xy+offset*select(0f, 1f, alpha > 0f), clip.zw);
    result.clip = vec4(place.x, -place.y, (place.z+place.w)*.5f, place.w);
    return result;
}
