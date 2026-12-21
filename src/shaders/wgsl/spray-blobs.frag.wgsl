// First target: the film's facing, upright, its brightness and its weight. Second: single drops, what the clumps hide,
// and how far that faces up.
struct gl_DefaultUniformBlock {
    uRange: vec2<f32>,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uDepth_image: texture_2d<f32>;

struct Light {
    @location(0) film: vec4<f32>,
    @location(1) fine: vec4<f32>,
}

//!include value-noise.wgsl

@fragment
fn main(@builtin(position) pixel: vec4<f32>, @location(0) corner: vec2<f32>, @location(1) @interpolate(flat) shape: vec4<f32>,
    @location(2) @interpolate(flat) axis: vec2<f32>, @location(3) @interpolate(flat) depth: vec4<f32>) -> Light {
    let scene = textureLoad(uDepth_image, vec2<i32>(pixel.xy), 0i).x;
    if (pixel.z > scene) { discard; }
    let x = corner.x*(1f + shape.x);
    let q = vec2(sign(x)*max(0f, abs(x) - shape.x), corner.y);
    let r2 = dot(q, q);
    if (r2 >= 1f) { discard; }
    if (shape.w < 0f) { return Light(vec4(0f), vec4(shape.z*(1f - r2)*(1f - r2), 0f, 0f, 0f)); }
    // Torn from the rim inward, the more the longer it flies.
    let p = vec2(x, corner.y)*1.5f + vec2(depth.z, 1.7f*depth.z);
    let ragged = .6f*wavering(p) + .4f*wavering(p*2.7f + vec2(5.1f));
    let hold = (1f - r2)*(.25f + 1.5f*ragged);
    let dense = smoothstep(.15f, 1.4f, hold);
    // It comes apart into drops: each stands in a cell of its own, and fewer are left for each cell the wider it spreads.
    // Where they are too small to be seen one by one they run together into a veil, and only the few large ones still show.
    let finest = mix(.007f, .015f, shape.w);
    let apart = smoothstep(.5f, 1.6f, finest/(2.6f*depth.w));
    let size = max(finest, 2.6f*depth.w);
    let spot = vec2(x/(1f + .8f*shape.x), corner.y)*(depth.y/size);
    let pixelSize = depth.w/size;
    let share = min(.8f, 3.4f*shape.z*dense);
    // Two nets of cells turned against each other, so that no rows show. Most drops are small, a few are large.
    var swarm = 0f;
    for (var k = 0; k < 2; k++) {
        let g = select(spot, vec2(.8f*spot.x - .6f*spot.y, .6f*spot.x + .8f*spot.y)*1.37f, k == 1) + vec2(31f*depth.z, 17f*depth.z);
        let cell = floor(g);
        let b = lattice(cell + vec2(37f, 11f));
        let own = .06f + .26f*b*b*b*b;
        let drop = length(vec2(own, .7f*pixelSize));
        let middle = vec2(.3f) + .4f*vec2(lattice(cell), lattice(cell + vec2(19f, 43f)));
        swarm += step(lattice(cell + vec2(5f, 71f)), share*mix(.2f, 1f, apart))*(1f - smoothstep(.3f*drop, drop, length(g - cell - middle)))*own*own/(drop*drop)*mix(.25f + 1.1f*b, 1f, apart);
    }
    // The veil hangs in strands drawn out along the flight, denser where the clump still holds.
    // It has no rim: it thins out from the middle over its whole length.
    let long = x/(1f + shape.x);
    let fade = max(0f, 1f - long*long - corner.y*corner.y);
    let flown = vec2(2.6f*long, 3.2f*corner.y) + vec2(3.1f*depth.z, depth.z);
    let strand = .5f*wavering(flown) + .3f*wavering(2.3f*flown + vec2(7.3f)) + .2f*wavering(5.1f*flown + vec2(2.9f));
    let veil = (1f - apart)*.5f*share*fade*fade*smoothstep(.26f, .8f, strand);
    // A drop is clear: part of what lies behind it shows through.
    // A clump is as thick as it is wide, and does not end in a line where it meets the hull or the sea.
    let room = field.uRange.y/(scene - field.uRange.x) - depth.x;
    let soft = clamp(room/depth.y, 0f, 1f);
    let up = dot(q, axis) + .8f*(ragged - .5f);
    let right = dot(q, vec2(axis.y, -axis.x));
    let film = soft*mix(fade*smoothstep(.3f, .7f, strand), 1f, apart)*dense*dense*shape.y*(.45f + .9f*lattice(floor(.5f*spot) + vec2(depth.z)));
    let hides = soft*(1.5f*swarm*mix(.6f, 1f, apart) + veil);
    return Light(vec4(right*film, up*film, 0f, film), vec4(0f, hides, up*hides, 0f));
}
