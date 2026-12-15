// Hand-maintained: Bloom upsample: the additive draw reads a tent filter from the smaller level.
// Frozen GLSL: 5d56a38, up.frag.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uW: f32,
}

@group(1) @binding(1) 
var uTex_sampler: sampler;
@group(1) @binding(0) 
var uTex_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;

fn bloomRGB(uv: vec2<f32>) -> vec3<f32> {
    return textureSample(uTex_image, uTex_sampler, uv).rgb;
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let texel = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uTex_image, 0i)));
    let centre = bloomRGB(vUv) * 4f;
    let cardinal = bloomRGB(vUv + texel * vec2(-1f, 0f))
        + bloomRGB(vUv + texel * vec2(1f, 0f))
        + bloomRGB(vUv + texel * vec2(0f, -1f))
        + bloomRGB(vUv + texel * vec2(0f, 1f));
    let diagonals = bloomRGB(vUv + texel * vec2(-1f, -1f))
        + bloomRGB(vUv + texel * vec2(1f, -1f))
        + bloomRGB(vUv + texel * vec2(-1f, 1f))
        + bloomRGB(vUv + texel * vec2(1f, 1f));
    let weighted = (centre + cardinal * 2f) + diagonals;
    return vec4<f32>((weighted / vec3(16f)) * unnamed.uW, 1f);
}
