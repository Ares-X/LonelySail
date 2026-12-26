// Hand-maintained ocean resolve: the sea image into the scene (multisampled, or single-sample beneath a smaller sea image).
// Frozen GLSL: 5d56a38, ocean-resolve.frag.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCamPos: vec3<f32>,
    uSeaScale: vec2<f32>,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uWaistRise: f32,
    uAftTaper: f32,
    uCoaming: f32,
    uTide: f32,
    uStrand: array<vec4<f32>, 3>,
}

@group(1) @binding(1) 
var uShaded_image: texture_2d<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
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

// The sea image is smaller than the scene (targets.js seaImageScale). Its four nearest samples, each weighed bilinearly
// and by how well its range matches this surface; beside the hull or a shore, where all four can belong to something
// else, the water in the 4×4 neighbourhood whose range matches best. Alpha 0: no water near.
fn scaledSurface(at: vec2<f32>, world: vec3<f32>) -> vec4<f32> {
    let logRange = log2(length(unnamed.uCamPos - world));
    let lastPixel = vec2<i32>(textureDimensions(uShaded_image, 0i)) - vec2(1i);
    let corner = at - vec2(0.5f);
    let base = vec2<i32>(floor(corner));
    let f = fract(corner);
    var sum = vec4<f32>(0f);
    for (var i = 0i; i < 4i; i++) {
        let o = vec2<i32>(i & 1i, i >> 1u);
        let texel = textureLoad(uShaded_image, clamp(base + o, vec2(0i), lastPixel), 0i);
        let side = mix(vec2(1f) - f, f, vec2<f32>(o));
        if (texel.a < 0f && texel.r > -0.5f) {
            let e = abs(log2(-texel.a) - logRange);
            let w = side.x * side.y / (1f + 40f * e * e);
            sum += vec4(texel.rgb * w, w);
        }
    }
    if (sum.a > 0.0001f) {
        return vec4(sum.rgb / sum.a, 1f);
    }
    var nearest = vec4<f32>(0f);
    var least = 100000000f;
    for (var i = 0i; i < 16i; i++) {
        let texel = textureLoad(uShaded_image, clamp(base + vec2<i32>(i & 3i, i >> 2u) - vec2(1i), vec2(0i), lastPixel), 0i);
        if (texel.a < 0f && texel.r > -0.5f) {
            let e = abs(log2(-texel.a) - logRange);
            if (e < least) {
                least = e;
                nearest = vec4(texel.rgb, 1f);
            }
        }
    }
    return nearest;
}

@fragment
fn main(@builtin(position) gl_FragCoord: vec4<f32>, @location(1) vWorld: vec3<f32>) -> @location(0) vec4<f32> {
    // After resolving distance, leave exposed water at alpha zero as in the direct ocean draw.
    if (overStrand(vWorld.xz, unnamed.uTide)) { discard; }
    if (unnamed.uSeaScale.x < 1f) {
        // The image's hull cut would step with its pixels; cut the hull here, at the scene's size.
        if (insideHull(vWorld)) {
            discard;
        }
        let water = scaledSurface(gl_FragCoord.xy * unnamed.uSeaScale, vWorld);
        if (water.a == 0f) {
            discard;
        }
        return vec4(water.rgb, 0f);
    }
    let best = shadedSurface(vWorld, vec2<i32>(gl_FragCoord.xy), -1f);
    // Keep uncovered pixels and the negative-red occluder sentinel out of the resolved ocean.
    if (!(best.error < 10000000f) || best.sample.r < -0.5f) {
        discard;
    }
    return vec4(best.sample.rgb, 0f);
}

//!include hull-section.wgsl
//!include strand-bed.wgsl
