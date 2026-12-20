// Resolve low-resolution mist against full-resolution scene depth.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
}
@group(1) @binding(1)
var uDepth_sampler: sampler;
@group(1) @binding(0)
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4)
var uMistImage_sampler: sampler;
@group(1) @binding(3)
var uMistImage_image: texture_2d<f32>;

fn forwardDepth(uv: vec2<f32>) -> f32 {
    let depth = textureSample(uDepth_image, uDepth_sampler, uv).x;
    return unnamed.uProjZ.y / min(-0.000001f, (2f * depth - 1f) + unnamed.uProjZ.x);
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let size = vec2<f32>(vec2<i32>(textureDimensions(uMistImage_image, 0i)));
    let xy = vUv * size - vec2(0.5f);
    let base = floor(xy);
    let sub = fract(xy);
    let sceneDepth = min(1300f, forwardDepth(vUv));
    var total = 0f;
    var weightedMist = vec4<f32>(0f);
    var nearest = vec4<f32>(0f);
    var smallestGap = 100000000f;
    var closestDepth = 0f;
    for (var i = 0i; i < 4i; i++) {
        let corner = vec2<f32>(f32(i & 1i), f32(i >> 1u));
        let uv = ((base + corner) + vec2(0.5f)) / size;
        let sampleDepth = min(1300f, forwardDepth(uv));
        let gap = abs(sampleDepth - sceneDepth);
        let depthWeight = exp2(-gap / max(0.45f, 0.055f * min(sceneDepth, sampleDepth)));
        let fracWeight = mix(vec2(1f) - sub, sub, corner);
        let weight = depthWeight * (fracWeight.x * fracWeight.y);
        let mist = textureSample(uMistImage_image, uMistImage_sampler, uv);
        weightedMist = weightedMist + mist * weight;
        total = total + weight;
        if gap < smallestGap {
            nearest = mist;
            closestDepth = sampleDepth;
            smallestGap = gap;
        }
    }
    if total > 0.004f {
        return weightedMist / vec4(total);
    }

    // Leaves and stems against a far background miss all four rays too. One of the twelve rays around them
    // usually meets the same plant or the ground at its foot; take that one's mist.
    for (var i = 0i; i < 16i; i++) {
        let corner = vec2<f32>(f32(i & 3i), f32(i >> 2u)) - vec2(1f);
        let uv = ((base + corner) + vec2(0.5f)) / size;
        let sampleDepth = min(1300f, forwardDepth(uv));
        let gap = abs(sampleDepth - sceneDepth);
        if gap < smallestGap {
            nearest = textureSample(uMistImage_image, uMistImage_sampler, uv);
            closestDepth = sampleDepth;
            smallestGap = gap;
        }
    }
    if smallestGap < max(0.9f, 0.11f * min(sceneDepth, closestDepth)) {
        return nearest;
    }

    // Subpixel rigging may miss every ray. Correct the nearest ray's optical
    // thickness instead of bleeding distant fog in front of a nearby rope.
    var path = min(sceneDepth / max(closestDepth, 0.1f), 2f);
    if sceneDepth < closestDepth {
        path *= smoothstep(2f, 22f, sceneDepth);
    }
    let amount = 1f - pow(max(1f - nearest.a, 0.001f), path);
    return vec4<f32>((nearest.rgb * amount) / vec3(max(0.0001f, nearest.a)), amount);
}
