// Hand-maintained: Bloom extraction: four half-texel taps, capped HDR and a soft threshold.
// Frozen GLSL: 5d56a38, bright.frag.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uTh: f32,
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
    let taps = bloomRGB(vUv + texel * vec2(-0.5f, -0.5f))
        + bloomRGB(vUv + texel * vec2(0.5f, -0.5f))
        + bloomRGB(vUv + texel * vec2(-0.5f, 0.5f))
        + bloomRGB(vUv + texel * vec2(0.5f, 0.5f));
    let colour = min(taps * 0.25f, vec3(60f));
    let peak = max(colour.r, max(colour.g, colour.b));
    let excess = max(peak - unnamed.uTh, 0f);
    let knee = (excess * excess) / (excess + 0.6f);
    return vec4<f32>(colour * (knee / max(peak, 0.0001f)), 1f);
}
