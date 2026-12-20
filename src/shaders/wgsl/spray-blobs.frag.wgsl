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
    // Too small to be seen one by one, they dim what lies behind them evenly.
    let size = mix(.007f, .015f, min(1f, shape.w));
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
        swarm += step(lattice(cell + vec2(5f, 71f)), share)*(1f - smoothstep(.3f*drop, drop, length(g - cell - middle)))*own*own/(drop*drop);
    }
    // A drop is clear: part of what lies behind it shows through.
    swarm = mix(.09f*share, 1.5f*swarm, 1f - smoothstep(.35f, .8f, pixelSize));
    let left = select(swarm, .6f*shape.z*dense*dense, shape.w > 1.5f);
    // A clump is as thick as it is wide, and does not end in a line where it meets the hull or the sea.
    let room = field.uRange.y/(scene - field.uRange.x) - depth.x;
    let soft = clamp(room/depth.y, 0f, 1f);
    let up = dot(q, axis) + .8f*(ragged - .5f);
    let right = dot(q, vec2(axis.y, -axis.x));
    let film = soft*dense*dense*shape.y*(.45f + .9f*lattice(floor(.5f*spot) + vec2(depth.z)));
    let hides = soft*left;
    return Light(vec4(right*film, up*film, 0f, film), vec4(0f, hides, up*hides, 0f));
}
