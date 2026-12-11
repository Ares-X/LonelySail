// Project terrain and canopy skylines along the solar ray for the low-mist pass.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLight: vec3<f32>,
}
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1)
var uPineHeights_sampler: sampler;
@group(1) @binding(0)
var uPineHeights_image: texture_2d<f32>;

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let offset = (vUv - vec2(0.5f)) * 480f;
    let sun = normalize(unnamed.uLight.xz);
    let nearDistance = -dot(offset, sun);
    let across = dot(offset, vec2<f32>(-sun.y, sun.x));
    // Integrate only the chord crossing the island's 110-m footprint.
    let chord = sqrt(max(0f, 12100f - across * across));
    let start = max(0f, nearDistance - chord);
    let end = nearDistance + chord;
    var skyline = vec2<f32>(0f);
    if end > start {
        let slope = unnamed.uLight.y / length(unnamed.uLight.xz);
        for (var j = 0i; j < 40i; j++) {
            let t = mix(start, end, (f32(j) + 0.5f) / 40f);
            let heightUV = (offset + sun * t) / vec2(256f) + vec2(0.5f);
            let heights = textureSample(uPineHeights_image, uPineHeights_sampler, heightUV).xy;
            skyline = max(skyline, heights - vec2((t * slope) / 63.75f));
        }
    }
    return vec4<f32>(skyline, 0f, 1f);
}
