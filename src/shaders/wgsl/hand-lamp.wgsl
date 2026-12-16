// The wick is screened from above. A soft falloff keeps the beam on
// the path, with a little bounce under the leaves at the edge.
fn handLamp(delta: vec3<f32>, n: vec3<f32>) -> vec3<f32> {
    let r2 = dot(delta,delta);
    let cosLight = max(0f,dot(n,delta)*inverseSqrt(.04f+r2));
    let glow = (1f-smoothstep(8f,21f,r2))*(.17f+.83f*cosLight);
    return vec3(1f,.51f,.19f)*unnamed.uHandLamp.w*glow*1.72f/(1.7f+r2);
}
