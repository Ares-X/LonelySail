// The ship's lantern lighting the fog around her, at full size over the resolved scene: within LAMP_REACH of the wick
// the sail, mast and hull throw their shadows through the lit fog, and the fog's drifting unevenness shows.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uInvRotationVP: mat4x4<f32>,
    uLanternVP: mat4x4<f32>,
    uLantern: vec4<f32>,
    uEye: vec3<f32>,
    uForward: vec3<f32>,
    uDrift: vec3<f32>,
    uProjZ: vec2<f32>,
}
@group(1) @binding(1)
var uDepth_sampler: sampler;
@group(1) @binding(0)
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4)
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(3)
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(6)
var uNoise_sampler: sampler;
@group(1) @binding(5)
var uNoise_image: texture_3d<f32>;

fn forwardDepth(uv: vec2<f32>) -> f32 {
    let depth = textureSample(uDepth_image, uDepth_sampler, uv).x;
    return unnamed.uProjZ.y / min(-0.000001f, (2f * depth - 1f) + unnamed.uProjZ.x);
}

//!include lantern-in-fog.wgsl

const STEPS = 14i;

// Whether the wick sees this point: the vessel's depth as the lantern looks at her rig (layer 2).
fn lanternSees(p: vec3<f32>) -> f32 {
    let clip = unnamed.uLanternVP * vec4<f32>(p, 1f);
    if clip.w < 0.3f { return 1f; }
    let q = clip.xyz / vec3(clip.w) * 0.5f + vec3(0.5f);
    if any(q <= vec3(0f)) || any(q >= vec3(1f)) { return 1f; }
    return textureSampleCompareLevel(uBoatShadow_image, uBoatShadow_sampler, q.xy, 2i, q.z - 0.0006f);
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let l = lampRay(vUv, unnamed.uLantern.xyz, LAMP_REACH);
    if l.inside.y <= l.inside.x { return vec4<f32>(0f); }
    let sigma = unnamed.uLantern.w;
    // The light this ray gathers inside LAMP_REACH with nothing in its way. Where that is too faint for a shadow in it
    // to show, the closed form stands.
    let gathered = sigma * (l.inside.y - l.inside.x) / l.off;
    if gathered < 0.0012f {
        return vec4<f32>(LAMP * (gathered * exp(-sigma * (l.off + clamp(l.along, 0f, l.reach)))), 0f);
    }
    let detail = smoothstep(0.0012f, 0.004f, gathered);
    let pixel = vUv * vec2<f32>(vec2<i32>(textureDimensions(uDepth_image, 0i)));
    let jitter = fract(52.9829189f * fract(dot(pixel, vec2<f32>(0.06711056f, 0.00583715f))));
    var sum = 0f;
    // Equal steps of the angle at the wick put the samples where the light is: each then carries the same share.
    for (var i = 0i; i < STEPS; i++) {
        let angle = mix(l.inside.x, l.inside.y, (f32(i) + jitter) / f32(STEPS));
        let t = l.along + l.off * tan(angle);
        let p = unnamed.uEye + l.ray * t;
        let d = p - unnamed.uLantern.xyz;
        let r = l.off / cos(angle);
        // Fog droplets throw most of the light onward: the fog between the eye and the lamp glows brightest.
        let onward = dot(d, -l.ray) / max(length(d), 0.001f);
        // Scaled to one for light turned through a right angle, as the even far field takes it.
        let phase = 0.6f + 0.4f * pow(1.16f / (1.16f - 0.8f * onward), 1.5f);
        let wisps = 0.45f + 1.1f * textureSampleLevel(uNoise_image, uNoise_sampler, (p * vec3<f32>(0.25f, 0.375f, 0.25f) + unnamed.uDrift) / vec3(32f), 0f).x;
        // Light scattered more than once fills a shadow part of the way.
        let lit = mix(0.1f, 1f, lanternSees(p));
        // At LAMP_REACH the near field meets the even far field.
        let near = detail * (1f - smoothstep(0.5f * LAMP_REACH, LAMP_REACH, r));
        sum += mix(1f, lit * phase * wisps, near) * exp(-sigma * (r + t));
    }
    return vec4<f32>(LAMP * (gathered * sum / f32(STEPS)), 0f);
}
