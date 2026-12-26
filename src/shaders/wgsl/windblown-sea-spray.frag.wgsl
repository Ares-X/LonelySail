// Shade the water torn off the crests: the streaks of mist and the drops among them.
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

@fragment
fn main(@location(1) @interpolate(flat) vSpray: vec4<f32>, @location(0) vPointCoord: vec2<f32>, @location(2) @interpolate(flat) vJet: vec4<f32>,
    @location(3) @interpolate(flat) strike: f32) -> @location(0) vec4<f32> {
    var alpha = vSpray.x;
    // A flash lights it as it lights the foam on the sea beside it (ocean.frag.wgsl).
    let light = unnamed.uTint + vec3<f32>(1.54f, 1.792f, 2.324f) * (.24f * strike);
    if (vSpray.w > 0.5f) {
        // Torn off by the wind, water flies in short threads, thick ahead and thin behind; it is never a round bead.
        let point = (vec2<f32>(vPointCoord.x, (1f - vPointCoord.y)) * 2f) - vec2(1f);
        let alignedPoint = vec2<f32>(dot(point, vec2<f32>(-(vJet.y), vJet.x)), dot(point, vJet.xy));
        let across = alignedPoint.x * (3.4f - 1.5f * alignedPoint.y);
        let inside = 1f - across * across - alignedPoint.y * alignedPoint.y;
        if (inside <= 0f) {
            discard;
        }
        alpha *= .62f * smoothstep(0f, .8f, inside);
        return vec4<f32>(light * (1.15f * alpha), alpha);
    }
    // Metres along the wind and across it. The mist hangs in strands many times longer than they are wide.
    // Seen along the flight, the threads overlap in depth. Their narrow
    // ridges shorten with the flight and blend into the surrounding veil.
    let sideOn = smoothstep(.12f, .62f, vJet.w);
    let at = vPointCoord * vJet.xy * vec2(mix(4f, 1f, sideOn), 1f);
    let age = vSpray.y;
    let drift = vec3<f32>(vJet.z * 1.7f, vJet.z, vJet.z * .71f + age * .5f);
    let roll = textureSample(uCloudNoise_image, uCloudNoise_sampler, (vec3<f32>(at.x * 1.1f, at.y * 3f, 0f) + drift) / 32f).x;
    // The strands wander, so none of them runs the whole way as a ruled line.
    let bent = at.y + .5f * (roll - .5f);
    let fine = textureSample(uCloudNoise_image, uCloudNoise_sampler, (vec3<f32>(at.x * 3.4f, bent * 19f, 0f) + drift * 2.3f) / 32f).x;
    // It has no rim: it thins out to both sides and ahead, where it comes apart first.
    let side = vPointCoord.y + 1.6f * (roll - .5f);
    let across = max(0f, 1f - side * side) * (1f - vPointCoord.y * vPointCoord.y);
    let along = smoothstep(-1f, -.5f, vPointCoord.x) * (1f - smoothstep(-.2f, 1f, vPointCoord.x));
    let strands = smoothstep(.38f, .78f, .6f * fine + .4f * roll);
    alpha *= across * along * (.012f + .11f * mix(.23f, strands, sideOn)) / (1f + 1.3f * age);
    return vec4<f32>(light * alpha, alpha);
}
