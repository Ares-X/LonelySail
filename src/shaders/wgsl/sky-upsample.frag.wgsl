// Hand-maintained: the half-resolution view sky, filtered up to the scene. Alpha carries the weight sky.frag's full-resolution
// layer (the moon's and sun's disks, stars, meteors) is drawn with.
@group(1) @binding(1)
var uSky_sampler: sampler;
@group(1) @binding(0)
var uSky_image: texture_2d<f32>;

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    return textureSample(uSky_image, uSky_sampler, vUv);
}
