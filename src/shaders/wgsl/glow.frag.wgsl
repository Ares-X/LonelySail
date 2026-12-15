// The same point quad draws both the lamp lens and successive slices of its beam.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uHaze: f32,
}
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

@fragment
fn main(@location(0) vPointCoord: vec2<f32>, @location(1) vScatter: f32) -> @location(0) vec4<f32> {
    let offset = vPointCoord * 2f - vec2(1f);
    let radiusSquared = dot(offset, offset);
    let rim = max(1f - radiusSquared, 0f);
    let lens = exp(-48f * radiusSquared) + 0.13f * exp(-7f * radiusSquared);
    let air = unnamed.uHaze * 0.12f * exp(-2.8f * radiusSquared) * rim;
    var weight: f32;
    if vScatter < 0f {
        weight = lens + air;
    } else {
        // Beam geometry supplies its own scattering weight, not the lamp core.
        weight = vScatter * exp(-2.8f * radiusSquared);
    }
    return vec4<f32>((unnamed.uCol * weight) * rim, 1f);
}
