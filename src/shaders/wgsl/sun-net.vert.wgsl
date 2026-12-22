// Sunlight bent by the ripples overhead: a sheet of rays, each moved to where it meets the seabed. One instance draws the
// net at one depth into one channel (render/passes/sun-net.js).
struct gl_DefaultUniformBlock {
    // Waves of the three nets in turn: radians per tile along x and z, phase, and how far a full slope throws the ray, in tiles.
    uTrain: array<vec4<f32>, 42>,
    // Texels in the tile, and in one triangle of the sheet before it is bent.
    uSheet: vec2<f32>,
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct Ray {
    @builtin(position) position: vec4<f32>,
    @location(0) surface: vec2<f32>,
    @location(1) @interpolate(flat) net: vec3<f32>,
    @location(2) @interpolate(flat) sheet: vec2<f32>,
}

@vertex
fn main(@location(0) at: vec2<f32>, @builtin(instance_index) instance: u32) -> Ray {
    let net = i32(instance);
    var bed = at;
    for (var i = 14i*net; i < 14i*net + 14i; i++) {
        let train = unnamed.uTrain[i];
        bed += train.xy*(train.w*cos(dot(train.xy, at) + train.z));
    }
    return Ray(vec4(bed.x*2f - 1f, 1f - bed.y*2f, 0f, 1f), at, vec3(f32(net == 0i), f32(net == 1i), f32(net == 2i)), unnamed.uSheet);
}
