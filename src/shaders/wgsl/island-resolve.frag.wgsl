// Hand-maintained island multisample coverage resolve. Frozen GLSL: 5d56a38, island-resolve.frag.
// uShaded alpha carries signed range; a positive value belongs to land, a negative one to water.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uReflectionPass: f32,
    uTide: vec2<f32>,
    uCamPos: vec3<f32>,
    uStrand: array<vec4<f32>, 3>,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) 
var uShaded_image: texture_2d<f32>;
@group(1) @binding(2)
var uStrandMap_image: texture_2d_array<f32>;
@group(1) @binding(3)
var uStrandMap_sampler: sampler;

struct ShadedMatch {
    sample: vec4<f32>,
    error: f32,
}

fn nearestShaded(pixel: vec2<i32>, logRange: f32, side: f32, best: ptr<function, ShadedMatch>) {
    let shaded = textureLoad(uShaded_image, pixel, 0i);
    var error = 1000000000f;
    if (side * shaded.a > 0f) {
        error = abs(log2(abs(shaded.a)) - logRange);
    }
    // Keep the first sample at equal error; the neighbour visitation order is observable.
    if (error < (*best).error) {
        (*best).error = error;
        (*best).sample = shaded;
    }
}

fn shadedSurface(world: vec3<f32>, pixel: vec2<i32>, side: f32) -> ShadedMatch {
    let logRange = log2(length(unnamed.uCamPos - world));
    let lastPixel = vec2<i32>(textureDimensions(uShaded_image, 0i)) - vec2(1i);
    let firstPixel = vec2(0i);
    var best = ShadedMatch(vec4<f32>(0f), 100000000f);
    nearestShaded(pixel, logRange, side, &best);
    // A matching centre already covers this triangle or its smooth neighbour.
    if (best.error > 0.004f) {
        nearestShaded(clamp(pixel + vec2(0i, 1i), firstPixel, lastPixel), logRange, side, &best);
        nearestShaded(clamp(pixel - vec2(0i, 1i), firstPixel, lastPixel), logRange, side, &best);
        nearestShaded(clamp(pixel + vec2(1i, 0i), firstPixel, lastPixel), logRange, side, &best);
        nearestShaded(clamp(pixel - vec2(1i, 0i), firstPixel, lastPixel), logRange, side, &best);
        if (best.error > 10000000f) {
            nearestShaded(clamp(pixel + vec2(1i, 1i), firstPixel, lastPixel), logRange, side, &best);
            nearestShaded(clamp(pixel + vec2(-1i, 1i), firstPixel, lastPixel), logRange, side, &best);
            nearestShaded(clamp(pixel + vec2(1i, -1i), firstPixel, lastPixel), logRange, side, &best);
            nearestShaded(clamp(pixel - vec2(1i, 1i), firstPixel, lastPixel), logRange, side, &best);
        }
    }
    return best;
}

@fragment
fn main(@location(3) vH: f32, @builtin(position) gl_FragCoord: vec4<f32>, @location(0) vW: vec3<f32>) -> @location(0) vec4<f32> {
    if (vH < unnamed.uTide.x + select(-2.5f, 0f, unnamed.uReflectionPass > 0.5f) || (unnamed.uReflectionPass < 0.5f && underStrand(vW.xz, unnamed.uTide.x))) {
        discard;
    }
    let best = shadedSurface(vW, vec2<i32>(gl_FragCoord.xy), 1f);
    // A needle-thin spur can reach no single-sample centre. Do not borrow a water sample for it.
    if (!(best.error < 10000000f)) {
        discard;
    }
    return vec4<f32>(best.sample.rgb, 1f);
}

//!include strand-bed.wgsl
