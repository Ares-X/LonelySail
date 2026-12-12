// Hand-maintained WGSL. Frozen reference: WebGL2 5d56a38.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRect: vec4<f32>,
    uSize: vec2<f32>,
}

@group(1) @binding(1)
var uDepth_sampler: sampler;
@group(1) @binding(0)
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(3)
var uFireImage_image: texture_2d<f32>;

fn forwardDepth(uv: vec2f) -> f32 {
    let depth = textureSample(uDepth_image, uDepth_sampler, uv).x;
    return unnamed.uProjZ.y / min(-0.000001, (2.0 * depth - 1.0) + unnamed.uProjZ.x);
}

// The fire volume is smaller than the scene. Suppress taps across depth
// discontinuities so flame from behind the hearth doesn't bleed onto its rim.
@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let pixel = vUv * unnamed.uSize - vec2f(0.5);
    let base = floor(pixel);
    let fraction = fract(pixel);
    let depth = forwardDepth(unnamed.uRect.xy + vUv * unnamed.uRect.zw);
    var fire = vec4f(0);
    var totalWeight = 0.0;
    for (var tap = 0; tap < 4; tap++) {
        let corner = vec2f(f32(tap & 1), f32(tap >> 1u));
        let q = clamp(base + corner, vec2f(0), unnamed.uSize - vec2f(1));
        let tapDepth = forwardDepth(unnamed.uRect.xy
            + ((q + vec2f(0.5)) / unnamed.uSize) * unnamed.uRect.zw);
        let weights = mix(vec2f(1) - fraction, fraction, corner);
        let w = (weights.x * weights.y) / (1.0 + abs(tapDepth - depth) * 80.0);
        fire += textureLoad(uFireImage_image, vec2i(q), 0) * w;
        totalWeight += w;
    }
    return fire / max(totalWeight, 0.00001);
}
