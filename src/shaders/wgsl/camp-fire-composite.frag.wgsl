// Hand-maintained WGSL.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRect: vec4<f32>,
    uSize: vec2<f32>,
    // The rectangle in pixels, and how far along the view the fire's air ends.
    uExtent: vec3<f32>,
    // Sparks as the eye catches them, a short streak each: both ends in screen pixels from the corner of the rectangle,
    // then distance along the view, half width in pixels, and brightness.
    uSparks: array<vec4<f32>, 24>,
    uSparkGlow: array<vec4<f32>, 24>,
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
    let pixel = vUv * unnamed.uSize;
    let base = floor(pixel) - vec2f(1.0);
    let within = fract(pixel);
    let depth = forwardDepth(unnamed.uRect.xy + vUv * unnamed.uRect.zw);
    var fire = vec4f(0);
    var totalWeight = 0.0;
    // A square three texels wide about this pixel, which takes the nine starting depths of the volume's samples in equal
    // shares wherever it lies. Along an axis it covers four texels, the outer two in part.
    for (var tap = 0; tap < 16; tap++) {
        let step = vec2f(f32(tap & 3), f32(tap >> 2u));
        let q = clamp(base + step - select(vec2f(0), vec2f(1), within < vec2f(0.5)), vec2f(0), unnamed.uSize - vec2f(1));
        let tapDepth = min(unnamed.uExtent.z, forwardDepth(unnamed.uRect.xy
            + ((q + vec2f(0.5)) / unnamed.uSize) * unnamed.uRect.zw));
        let slide = fract(within + vec2f(0.5));
        let share = select(select(vec2f(1), slide, step > vec2f(2.5)), vec2f(1) - slide, step < vec2f(0.5));
        let w = share.x * share.y / (1.0 + abs(tapDepth - min(unnamed.uExtent.z, depth)) * 80.0);
        fire += textureLoad(uFireImage_image, vec2i(q), 0) * w;
        totalWeight += w;
    }
    fire /= max(totalWeight, 0.00001);
    let here = vUv * unnamed.uExtent.xy;
    for (var i = 0; i < 24; i++) {
        let glow = unnamed.uSparkGlow[i];
        if (glow.z <= 0.0 || glow.x > depth) { continue; }
        let ends = unnamed.uSparks[i];
        let run = ends.zw - ends.xy;
        let along = clamp(dot(here - ends.xy, run) / max(0.0001, dot(run, run)), 0.0, 1.0);
        let off = distance(here, ends.xy + run * along);
        fire += vec4f(vec3f(1.0, 0.34, 0.055) * glow.z * (1.0 - smoothstep(glow.y * 0.4, glow.y + 0.7, off)) * mix(1.0, 0.3, along), 0.0);
    }
    return fire;
}
