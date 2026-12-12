// Hand-maintained: Retinal exposure: encode the local log luminance for the later afterimage lookup.
// Frozen GLSL: 5d56a38, retinal-adaptation.frag.
diagnostic(off, derivative_uniformity);
@group(1) @binding(1) 
var uScene_sampler: sampler;
@group(1) @binding(0) 
var uScene_image: texture_2d<f32>;

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    var sum = vec3(0f);
    // The sampling footprint is calibrated to the retinal field, not to the size of the scene texture.
    for (var y = 0i; y < 4i; y++) {
        for (var x = 0i; x < 4i; x++) {
            let offset = (vec2<f32>(f32(x), f32(y)) - vec2(1.5f)) / vec2(768f, 512f);
            sum += textureSample(uScene_image, uScene_sampler, vUv + offset).rgb;
        }
    }
    let luminance = dot(sum, vec3(0.2126f, 0.7152f, 0.0722f)) / 16f;
    return vec4<f32>(clamp(0.75f + log2(0.003f + luminance) / 12f, 0f, 1f), 0f, 0f, 1f);
}
