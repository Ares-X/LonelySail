// Shade the shared cloud/drop particle for released crest droplets and windblown sea spray.
// Hand-maintained WGSL. Preserve the ABI, numeric grouping, and device-portability patches.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uTint: vec3<f32>,
}

@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1)
var uCloudNoise_sampler: sampler;
@group(1) @binding(0)
var uCloudNoise_image: texture_3d<f32>;

fn salt2(cell: vec2<f32>) -> vec2<f32> {
    var v = fract((cell.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1099f)));
    v = (v + vec3(dot(v, (v.yzx + vec3(33.33f)))));
    return fract(((v.xx + v.yz) * v.zy));
}

fn droplets(position: vec2<f32>) -> f32 {
    let cell = floor(position);
    let uv = fract(position);
    let s = salt2(cell);
    let delta = (uv - (vec2(0.21f) + (s * 0.58f))) * vec2<f32>(1.18f, 0.78f);
    let r = 0.105f + (0.16f * s[1u]);
    let gridDX = fwidth(position.x);
    let gridDY = fwidth(position.y);
    let a = clamp((max(gridDX, gridDY) * 0.51f), 0.035f, 0.48f);
    let grain = (1f - smoothstep((r - a), (r + a), length(delta))) * (0.46f + (0.54f * s[0u]));
    return mix(grain, 0.088f, smoothstep(0.31f, 0.88f, (a * 2f)));
}

@fragment
fn main(@location(1) @interpolate(flat) vSpray: vec4<f32>, @location(0) vPointCoord: vec2<f32>, @location(2) @interpolate(flat) vJet: vec4<f32>) -> @location(0) vec4<f32> {

    var alpha = vSpray.x;
    let point = (vec2<f32>(vPointCoord.x, (1f - vPointCoord.y)) * 2f) - vec2(1f);
    var alignedPoint = vec2<f32>(dot(point, vec2<f32>(-(vJet.y), vJet.x)), dot(point, vJet.xy));
    // A drop is compact; the rest uses an elongated noisy plume. Both paths are premultiplied.
    if (vSpray.w > 0.5f) {
        // Torn off by the wind, water flies in short threads, thick ahead and thin behind; it is never a round bead.
        let across = alignedPoint.x * (3.4f - 1.5f * alignedPoint.y);
        let inside = 1f - across * across - alignedPoint.y * alignedPoint.y;
        if (inside <= 0f) {
            discard;
        }
        alpha *= .62f * smoothstep(0f, .8f, inside);
        let dropColor = unnamed.uTint * (1.15f * alpha);
        return vec4<f32>(dropColor.x, dropColor.y, dropColor.z, alpha);
    }
    let age = vSpray.y;
    let seed = vJet.z;
    let noiseStretch = (alignedPoint * vec2<f32>(2.7f, 1.7f));
    let noisePosition = vec3<f32>(noiseStretch.x, noiseStretch.y, (age * 0.62f)) + vec3<f32>((seed * 1.7f), seed, (seed * 0.71f));
    let rollTexel = textureSample(uCloudNoise_image, uCloudNoise_sampler, (noisePosition / vec3(32f)));
    let roll = rollTexel.x;
    alignedPoint.x = (alignedPoint.x + ((roll - 0.5f) * 0.39f));
    // Project the cloud as narrow windblown strands. Avoid a lit circular
    // core even when distant particles overlap on the same breaking crest.
    let width = mix(.3f,.62f,vJet.w)*(.82f-.2f*alignedPoint.y);
    let r_2 = length((alignedPoint / vec2<f32>(width, 1f)));
    let edge = 1f - smoothstep((0.25f + (0.2f * roll)), (0.78f + (0.21f * roll)), r_2);
    if (edge < 0.015f) {
        discard;
    }
    let filamentTexel = textureSample(uCloudNoise_image, uCloudNoise_sampler, (((noisePosition * vec3<f32>(5.6f, 2.7f, 2.3f)) + vec3(4f)) / vec3(32f)));
    let filaments = filamentTexel.x;
    // A regular comb across the plume read as blades of grass on the skyline.
    let strands = smoothstep(.26f,.86f,.58f*filaments+.42f*roll);
    let grainUV = (alignedPoint * vec2<f32>(17f, 22f)) + vec2((seed * 17f));
    let coarseDroplets = droplets(grainUV);
    let fineDroplets = droplets(((grainUV * 1.68f) + vec2(6f)));
    let grain_1 = coarseDroplets + (0.55f * fineDroplets);
    alpha = (alpha * ((edge * (.17f*strands + .16f*grain_1)) / (1f + ((0.59f * age) * age))));
    let mistColor = ((unnamed.uTint * ((0.9f + (0.4f * strands)) + (0.32f * min(grain_1, 1f)))) * alpha);
    return vec4<f32>(mistColor.x, mistColor.y, mistColor.z, alpha);
}
