// Eclipses of the sun and the moon in the sky (eclipse.js, sky.js), shared by the view sky (sky.frag) and its probe in
// the water (sky-reflection.frag). The website never meets one; its bundle carries a calm stand-in (tools/bundle-game.cjs).

// In an eclipse of the sun (uEclipse, sky.js) the moon's dark disk covers part of the sun's. uSunDisk carries only the
// light left, so the uncovered part is drawn at the disk's own brightness. When the sun is covered whole the corona stands
// round the moon in pearly streamers, and a thin pink rim shows where the sun's edge is just uncovered.
fn coveredSun(d: vec3<f32>, disk: f32) -> vec3<f32> {
    if (unnamed.uEclipse.z >= 1f || dot(d, unnamed.uSunDir) < 0.97f) {
        return unnamed.uSunDisk * disk;
    }
    let east = normalize(cross(unnamed.uSunDir, vec3<f32>(0f, 1f, 0f)) + vec3<f32>(0.00001f, 0f, 0f));
    let up = cross(east, unnamed.uSunDir);
    // In sun radii: the disk's edge is where off reaches 0.00011.
    let q = vec2<f32>(dot(d, east), dot(d, up)) / 0.01483f;
    let aa = clamp(unnamed.uPixAngle / 0.01483f, 0.02f, 0.3f);
    let moon = length(q - unnamed.uEclipse.xy);
    let open = smoothstep(1.03f - aa, 1.03f + aa, moon);
    var col = unnamed.uSunDisk * (disk * open / max(unnamed.uEclipse.z, 0.0005f));
    let corona = unnamed.uEclipse.w;
    if (corona > 0f) {
        let r = length(q);
        let angle = atan2(q.y, q.x);
        let streamers = 0.55f + 0.45f * sin(7f * angle + 2.1f * sin(3f * angle + 1.3f)) * sin(4f * angle + 0.7f);
        // Streamers reach out some two radii past the edge; between them the corona thins sooner.
        let reach = mix(0.5f, 2.4f, streamers * streamers);
        let glow = pow(max(r, 1f), -1.8f) * exp(-max(r - 1f, 0f) / reach) * (0.5f + 0.5f * streamers);
        let rim = exp(-pow((r - 1.015f) / 0.014f, 2f));
        col += corona * open * (vec3<f32>(1f, 0.97f, 0.93f) * 1.7f * glow + vec3<f32>(1f, 0.32f, 0.42f) * 0.9f * rim);
    }
    return col;
}

// The earth's shadow across the moon's disk in an eclipse of the moon (uUmbra, sky.js); mp is on the disk in moon
// radii. In the dark core the moon keeps a dim copper light, darkest toward the middle, with a faint blue-green edge;
// the half shadow about it only dims it. uMoonDisk carries the moonlight left, so this divides it back out.
fn moonShade(mp: vec2<f32>) -> vec3<f32> {
    let shadow = unnamed.uUmbra;
    let c = length(mp - shadow.xy);
    // The core's edge is soft over a third of the moon's width, and the half shadow darkens toward it.
    let core = smoothstep(3.0f, 2.25f, c);
    let lit = 1f - 0.7f * smoothstep(4.6f, 2.3f, c);
    let copper = mix(vec3<f32>(0.42f, 0.13f, 0.06f), vec3<f32>(0.9f, 0.42f, 0.18f), clamp((shadow.w - 1f) / 2.5f, 0f, 1f))
        * (0.012f * shadow.w) * (0.5f + 0.8f * smoothstep(0f, 2.6f, c));
    let fringe = vec3<f32>(0.25f, 0.55f, 0.5f) * 0.04f * exp(-pow((c - 2.8f) / 0.18f, 2f));
    return (mix(vec3<f32>(lit), copper, core) + fringe) / max(shadow.z, 0.0005f);
}
