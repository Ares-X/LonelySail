// Drops that met the sea in this step, each drawn over a few texels of the hull's water.
struct gl_DefaultUniformBlock {
    uNearTile: vec4<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) var uPlace_image: texture_2d<f32>;
@group(0) @binding(2) var uMotion_image: texture_2d<f32>;

struct Landing {
    @builtin(position) position: vec4<f32>,
    @location(0) corner: vec2<f32>,
    @location(1) @interpolate(flat) load: vec3<f32>,
}

@vertex
fn main(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> Landing {
    let i = i32(instance);
    let at = vec2(i%256i, i/256i);
    let place = textureLoad(uPlace_image, at, 0i);
    if (place.w != -2f) { return Landing(vec4(2f, 2f, 0f, 1f), vec2(0f), vec3(0f)); }
    let motion = textureLoad(uMotion_image, at, 0i);
    let corner = vec2(f32(vertex & 1u), f32(vertex >> 1u))*2f - vec2(1f);
    let raw = place.xz*unnamed.uNearTile.z + unnamed.uNearTile.xy;
    let spread = 1.5f;
    let p = (raw - 512f*floor(raw/512f) + corner*spread)/256f - vec2(1f);
    // A drop stands for those too small to draw beside it, a clump for a small cupful.
    let volume = select(110f*motion.w*motion.w*motion.w, .0000022f, at.y < 96i)*unnamed.uNearTile.z*unnamed.uNearTile.z/(1.05f*spread*spread);
    return Landing(vec4(p.x, -p.y, 0f, 1f), corner, vec3(volume, volume*min(4f, -motion.y)*.6f, select(min(.06f, 5f*motion.w), .03f, at.y < 96i)));
}
