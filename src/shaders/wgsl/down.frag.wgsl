// Hand-maintained: Bloom downsample: half the weight at centre, the rest on four diagonal neighbours.
// Frozen GLSL: 5d56a38, down.frag.
diagnostic(off, derivative_uniformity);
@group(1) @binding(1) 
var uTex_sampler: sampler;
@group(1) @binding(0) 
var uTex_image: texture_2d<f32>;

fn bloomRGB(uv: vec2<f32>) -> vec3<f32> {
    return textureSample(uTex_image, uTex_sampler, uv).rgb;
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let texel = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uTex_image, 0i)));
    let centre = bloomRGB(vUv) * 0.5f;
    let diagonals = bloomRGB(vUv + texel * vec2(-1f, -1f))
        + bloomRGB(vUv + texel * vec2(1f, -1f))
        + bloomRGB(vUv + texel * vec2(-1f, 1f))
        + bloomRGB(vUv + texel * vec2(1f, 1f));
    return vec4<f32>(centre + diagonals * 0.125f, 1f);
}
