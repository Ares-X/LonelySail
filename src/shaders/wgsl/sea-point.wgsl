// The drawn sea over one place, as the sea mesh lays it down at this spacing (displaceOceanVertex in ocean.vert.wgsl) and as
// its fragments then see it: what stands on that sea takes its foot and its slope from here.
// Include it after sea-displacement.wgsl and shoaling.wgsl.
struct SeaPoint {
    at: vec3<f32>,
    // Not of unit length: the tangents of a gathering crest shorten it.
    normal: vec3<f32>,
    // The Jacobian of the waves, less than 1 where a crest gathers.
    fold: f32,
    // Phase and strength the shore adds to the swell, its height, and the share of it that still runs here (vShoreSwell).
    swell: vec4<f32>,
}

fn seaPoint(xz: vec2<f32>, spacing: f32) -> SeaPoint {
    let longest = unnamed.uW2_[0i].w;
    let shown = smoothstep(2.5f * spacing, 5f * spacing, longest);
    let shaped = smoothstep(5f * spacing, 10f * spacing, longest);
    let swell = shoreSwell(xz, 0f, shown, shaped).xyz;
    let running = seaRunning;
    let e = 1.5f;
    let shoreSlope = vec2<f32>(shoreSwell(xz + vec2(e, 0f), 0f, shown, shaped).z, shoreSwell(xz + vec2(0f, e), 0f, shown, shaped).z) - vec2(swell.z);
    var lift = swell.z;
    var pull = vec2<f32>(0f);
    var packet = vec2<f32>(0f);
    var gradSin = vec2<f32>(0f);
    var gradCos = vec2<f32>(0f);
    var slope = vec2<f32>(0f);
    // How far the crests draw the water together, along x, along z and across.
    var drawn = vec3<f32>(0f);
    for (var i = 0i; i < 17i; i++) {
        let wave = unnamed.uW[i];
        let form = unnamed.uW2_[i];
        if (wave.w == 0f || form.w <= 2.5f * spacing) { continue; }
        let phase = wave.z * dot(wave.xy, xz) + form.z;
        let sc = vec2<f32>(sin(phase), cos(phase));
        let amplitude = wave.w * smoothstep(2.5f * spacing, 5f * spacing, form.w);
        let harmonic = smoothstep(5f * spacing, 10f * spacing, form.w);
        if (inWindSet(i)) {
            packet += sc * (amplitude * harmonic);
            gradSin += wave.xy * (wave.z * sc.y * amplitude * harmonic);
            gradCos -= wave.xy * (wave.z * sc.x * amplitude * harmonic);
        }
        let profile = waveProfile(sc.x, sc.y, form.y * harmonic);
        pull += wave.xy * (form.x * amplitude * sc.y);
        lift += amplitude * profile.x;
        slope += wave.xy * (wave.z * amplitude * profile.y);
        drawn += vec3<f32>(wave.x * wave.x, wave.y * wave.y, wave.x * wave.y) * (form.x * wave.z * amplitude * sc.x);
    }
    let passage = passageSwell(xz + pull, 0f);
    lift += boundSet(packet) + passage.x;
    let keep = shoalKeep(lift, coastDepth(xz));
    let partials = (vec2<f32>(packet.x, -packet.y) * 1.64f - packet.yx * 1.36f) * unnamed.uSetBound;
    slope = (slope + gradSin * partials.x + gradCos * partials.y) * keep + shoreSlope / e;
    let left = vec2(1f) - drawn.xy * keep;
    let across = -drawn.z * keep;
    let fold = left.x * left.y - across * across;
    let gathered = vec3<f32>(-slope.x * left.y + slope.y * across, fold, -slope.y * left.x + slope.x * across);
    var normal = mix(vec3<f32>(-slope.x, 1f - (drawn.x + drawn.y) * keep, -slope.y), gathered, unnamed.uGaleSea.x);
    normal = vec3<f32>(normal.x - passage.y * normal.y, normal.y, normal.z - passage.z * normal.y);
    return SeaPoint(vec3<f32>(xz.x + pull.x * keep, lift * keep + unnamed.uTide, xz.y + pull.y * keep), normal, fold, vec4<f32>(swell, running));
}
