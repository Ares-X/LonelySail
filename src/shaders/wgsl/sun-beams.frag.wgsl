// Hand-maintained: beams of sunlight through gaps in the clouds, at the half-resolution sky's size. The sky's alpha is
// its transmission through the clouds; marching from each pixel toward the sun, the bright sky about the sun is gathered
// as far as the clouds let it through. Where a gap opens near the sun, every pixel whose path crosses it is lit, and the
// beams fan out from the gap; behind a cloud its shadow fans out the same way. The composite (comp.frag) compares the
// result with the mean around the sun and adds the beams to the air in front of the clouds.
// r: how open the path toward the sun is, weighted by the sky's brightness about the sun. g: the sky's transmission here.
// b: the share of that weight outside the frame, where the sky is not drawn; the composite fills it in.
struct gl_DefaultUniformBlock {
    uSunUV: vec2<f32>,
    uAspect: f32,
}

@group(1) @binding(1)
var uSky_sampler: sampler;
@group(1) @binding(0)
var uSky_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;

@fragment
fn main(@location(0) vUv: vec2<f32>, @builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // Interleaved gradient noise staggers the samples between neighbouring pixels; the composite's filter smooths it.
    let jitter = fract(52.982918f * fract(dot(pixel.xy, vec2<f32>(0.06711056f, 0.00583715f))));
    let toSun = unnamed.uSunUV - vUv;
    var lit = 0f;
    var weight = 0f;
    var unseen = 0f;
    for (var i = 0; i < 32; i++) {
        let uv = vUv + toSun * ((f32(i) + jitter) / 32f);
        let inside = step(0f, uv.x) * step(uv.x, 1f) * step(0f, uv.y) * step(uv.y, 1f);
        let off = (uv - unnamed.uSunUV) * vec2<f32>(unnamed.uAspect, 1f);
        let glow = exp(-6f * dot(off, off));
        lit += glow * inside * clamp(textureSampleLevel(uSky_image, uSky_sampler, uv, 0f).a, 0f, 1f);
        weight += glow;
        unseen += glow * (1f - inside);
    }
    let here = clamp(textureSampleLevel(uSky_image, uSky_sampler, vUv, 0f).a, 0f, 1f);
    let total = max(weight, 0.0001f);
    return vec4<f32>(lit / total, here, unseen / total, 1f);
}
