// The same packed 8 m cells as the sea. Both coefficients are signed.
struct WindPatches {
    uPatchGrid: array<vec4<u32>, 1024>,
}
@group(0) @binding(1) var<uniform> patches: WindPatches;

fn patchPair(p: vec2<i32>) -> vec2<f32> {
    let cell = p & vec2(63i);
    return unpack2x16snorm(patches.uPatchGrid[16i*cell.y+cell.x/4i][cell.x%4i]);
}

fn shoreWind(site: vec2<f32>) -> vec2<f32> {
    let q = (site+unnamed.uShoreAir.xy)*.125f;
    let p = vec2<i32>(floor(q));
    let f = fract(q);
    let row = mix(patchPair(p),patchPair(p+vec2(1i,0i)),f.x);
    let next = mix(patchPair(p+vec2(0i,1i)),patchPair(p+vec2(1i)),f.x);
    let pulse = dot(mix(row,next,f.y),vec2(1f,unnamed.uPulse.x));
    return unnamed.uShoreAir.zw*(1f+unnamed.uPulse.y*pulse);
}

// Deflection is continuous through the trunk, fork and needle sockets.
// Flex increases with height and lags behind the local pressure front.
fn bendWood(p: vec3<f32>, height: f32, stiffness: f32) -> vec3<f32> {
    let h = max(0f,height);
    let wind = shoreWind(p.xz);
    let t = unnamed.uPulse.z - h*.07f;
    let phase = dot(p.xz+unnamed.uShoreAir.xy,vec2(36f,23f)*.012271846f);
    let speed = length(wind);
    let swing = .88f+.21f*sin(t*2.4f+phase)+.11f*sin(t*4.2f+phase*1.7f);
    let ease = mix(.81f,.105f+.32f*smoothstep(0f,7f,h),stiffness);
    let lean = wind*(.018f*ease*h*swing/(1f+speed*.024f));
    return p+vec3(lean.x,-.47f*dot(lean,lean)/max(.01f,h),lean.y);
}
