// The point of the drawn sea over a place, as the sea mesh lays it down at this spacing (displaceOceanVertex in
// ocean.vert.wgsl, without the slopes it hands to its fragments): what stands on that sea takes its foot from here.
// Include it after sea-displacement.wgsl and shoaling.wgsl.
fn seaPoint(xz: vec2<f32>, spacing: f32) -> vec3<f32> {
    let lodAt = unnamed.uW2_[0i].w;
    var lift = shoreSwell(xz, 0f, smoothstep(2.5f * spacing, 5f * spacing, lodAt), smoothstep(5f * spacing, 10f * spacing, lodAt)).z;
    var pull = vec2<f32>(0f);
    var packet = vec2<f32>(0f);
    for (var i = 0i; i < 17i; i++) {
        let wave = unnamed.uW[i];
        let form = unnamed.uW2_[i];
        if (wave.w == 0f || form.w <= 2.5f * spacing) { continue; }
        let phase = wave.z * dot(wave.xy, xz) + form.z;
        let sc = vec2<f32>(sin(phase), cos(phase));
        let amplitude = wave.w * smoothstep(2.5f * spacing, 5f * spacing, form.w);
        let harmonic = smoothstep(5f * spacing, 10f * spacing, form.w);
        if (inWindSet(i)) { packet += sc * (amplitude * harmonic); }
        pull += wave.xy * (form.x * amplitude * sc.y);
        lift += amplitude * waveProfile(sc.x, sc.y, form.y * harmonic).x;
    }
    lift += boundSet(packet) + passageSwell(xz + pull, 0f).x;
    let keep = shoalKeep(lift, coastDepth(xz));
    return vec3<f32>(xz.x + pull.x * keep, lift * keep, xz.y + pull.y * keep);
}
