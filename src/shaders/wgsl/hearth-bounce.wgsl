//!include hand-lamp.wgsl
// Diffuse light returned by hot stones, including the underside of leaves.
// The direct term already comes from the fire's moving point source.
fn hearthBounce(position: vec3<f32>, n: vec3<f32>, albedo: vec3<f32>, seen: f32) -> vec3<f32> {
    let lamp = unnamed.pointLights[0];
    let d = lamp.position-position;
    let r2 = dot(d,d);
    let scatter = .21f+.18f*max(0f,dot(n,d)*inverseSqrt(.05f+r2));
    let heat = lamp.color*scatter*(.12f+.88f*seen)*(1f-smoothstep(6f,23f,r2))/(.58f+r2);
    let wick = (unnamed.viewMatrix*vec4(unnamed.uHandLamp.xyz,1f)).xyz;
    return albedo*(heat+handLamp(wick-position,n));
}
