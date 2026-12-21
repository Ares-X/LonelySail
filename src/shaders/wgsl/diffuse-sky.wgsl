// Scene-linear hemispheres and the warm, directional light near the horizon.
// All three colours have the same units: the physical materials supply irradiance
// (including the rig's pi), while the native surfaces already divide by pi.
fn diffuseSky(n: vec3<f32>, sun: vec3<f32>, lower: vec3<f32>, upper: vec3<f32>, bias: vec3<f32>) -> vec3<f32> {
    let base = mix(lower, upper, 0.5f + 0.5f * n.y);
    return max(base * 0.53f, base + bias * dot(n.xz, sun.xz));
}
