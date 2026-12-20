// The water in the air as soft blobs, drawn out along their flight. Where they overlap they add up to one body of
// water (spray-surface.frag.wgsl), so a sheet is whole while its blobs are close and tears as they part.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uPixel: vec3<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) var uPlace_image: texture_2d<f32>;
@group(0) @binding(2) var uMotion_image: texture_2d<f32>;

struct Blob {
    @builtin(position) position: vec4<f32>,
    @location(0) corner: vec2<f32>,
    @location(1) @interpolate(flat) shape: vec4<f32>,
    @location(2) @interpolate(flat) axis: vec2<f32>,
}

@vertex
fn main(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> Blob {
    let i = i32(instance);
    let at = vec2(i%256i, i/256i);
    let place = textureLoad(uPlace_image, at, 0i);
    if (place.w < 0f) { return Blob(vec4(2f, 2f, 0f, 1f), vec2(0f), vec4(0f), vec2(0f)); }
    let motion = textureLoad(uMotion_image, at, 0i);
    let look = unnamed.uEye - place.xyz;
    let range = length(look);
    let toEye = look/range;
    let mist = motion.w < .0007f;
    // Fresh water is still part of the sheet; it draws together into its own drop as it flies.
    let fresh = exp(-place.w*20f);
    var radius = min(motion.w*(1f + 3.4f*fresh), .0095f);
    if (mist) { radius = .035f + .12f*min(1f, place.w); }
    let pixel = unnamed.uPixel.z*range;
    let drawn = max(radius, .65f*pixel);
    let across = motion.xyz - toEye*dot(motion.xyz, toEye);
    let speed = length(across);
    var along = normalize(cross(vec3(0f, 1f, 0f), toEye));
    if (speed > .05f) { along = across/speed; }
    let side = cross(toEye, along);
    let streak = select(speed*.0035f + radius*min(.7f, .15f*speed*exp(-place.w*6f)), 0f, mist);
    let corner = vec2(f32(vertex & 1u), f32(vertex >> 1u))*2f - vec2(1f);
    let world = place.xyz + along*(corner.x*(drawn + streak)) + side*(corner.y*drawn);
    var p = unnamed.uVP*vec4(world, 1f);
    p.y = -p.y;
    p.z = (p.z + p.w)*.5f;
    // What the eye takes in while the drop flies past is spread along its way.
    let cover = (radius/drawn)*(radius/drawn)*drawn/(drawn + .5f*streak);
    // Kind: 1 = joins the body of water, 0 = too small to resolve or mist.
    // One fresh blob is only a share of a sheet: alone it does not show as a body of water.
    let body = select(smoothstep(1.3f, 3f, radius/pixel)*(1f - .72f*fresh), 0f, mist);
    // A puff of mist thins as it spreads.
    let fade = select(1f, .028f*(.035f/radius)*(1f - smoothstep(.5f, 2.2f, place.w))*smoothstep(0f, .12f, place.w), mist);
    return Blob(p, corner, vec4(streak/drawn, body, cover*fade, f32(mist)), vec2(dot(along, vec3(0f, 1f, 0f)), dot(side, vec3(0f, 1f, 0f))));
}
