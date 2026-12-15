fn deckHeight(t: f32, z: f32) -> f32 {
    return (0.62f + 0.36f * max(t, 0f) * max(t, 0f) + 0.08f * max(-t, 0f) * max(-t, 0f)) * unnamed.uHullSize.y + waistRiseAt(z);
}

fn wettedBeam(z: f32, y: f32, L: f32, halfBeam: f32) -> vec2<f32> {
    var local: f32;
    let t: f32 = clamp(2f * z / L, -1f, 1f);
    let depth: f32 = unnamed.uHullSize.y;
    if (t > 0f) {
        local = pow(max(0f, 1f - t * t), 0.62f);
    } else {
        local = sqrt(max(0f, 1f - unnamed.uAftTaper * t * t));
    }
    let beam: f32 = halfBeam * local;
    let deck: f32 = deckHeight(t, z);
    let keel: f32 = (-0.62f * (1f - pow(abs(t) * 3.5f / 3.62f, 3f)) - 0.02f) * depth;
    let section: f32 = pow(clamp((y - keel) / (deck - keel), 0f, 1f), 1.1764706f);
    return vec2<f32>(beam * pow(section * (2f - section), 0.3f), smoothstep(-0.07f * depth, 0.12f * depth, y - keel));
}

// Height and gradients displace and light the same ridge in both stages.
// Only the narrow cap can overturn. The head is the pressure measured at
// each wetted bow, including entry into a passing wave at zero boat speed.
fn breakingTip(profile: f32, head: f32, width: f32) -> f32 {
    return smoothstep(0.66f, 0.98f, profile) * smoothstep(0.23f, 0.86f, head / width);
}

fn bowShoulder(p: vec3<f32>, head: ptr<function, f32>, L: f32, halfBeam: f32) -> vec4<f32> {
    let run: f32 = 0.5f * L - p.z;
    let section: vec2<f32> = wettedBeam(p.z, p.y, L, halfBeam);
    if ((*head) < 0.001f) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    // The free crest wraps the immersed stem and peels away on each side.
    // It continues outside the wet planking, where section.y alone is zero.
    let stem: f32 = 0.5f * L * min(1f, 1.0342857f * pow(clamp((p.y / unnamed.uHullSize.y + 0.64f) / 0.62f, 0f, 1f), 0.33333334f));
    let reach: f32 = min(0.07f * L, 2.2f * *head);
    let rounding: f32 = 0.13f + 0.24f * halfBeam;
    let radial: f32 = sqrt(p.x * p.x + rounding * rounding);
    let offset: f32 = 0.36f * (p.z - stem - reach) + 0.933f * (radial - rounding);
    let aft: f32 = max(0f, stem - p.z);
    let widthFree: f32 = 0.095f + 0.12f * halfBeam + 0.035f * aft;
    let qFree: f32 = offset / widthFree;
    let curl: f32 = exp(-qFree * qFree);
    let freeEnd: f32 = 1f - smoothstep(0.66f * L, 1.18f * L, aft);
    let freeHead: f32 = 0.9f * *head * freeEnd;
    let grad: f32 = -2f * qFree * curl * freeHead / widthFree;
    let freeWave: vec4<f32> = vec4<f32>(freeHead * curl, grad * 0.933f * p.x / radial, grad * 0.36f, breakingTip(curl, freeHead, widthFree));
    (*head) = *head * section.y;
    if ((*head) < 0.001f) {
        return freeWave;
    }
    let s: f32 = max(run, 0f);
    let x: f32 = abs(p.x);
    let ridge: f32 = section.x + 0.045f + 0.128f * s;
    let width: f32 = 0.14f + 0.16f * halfBeam + 0.059f * s;
    let q: f32 = (x - ridge) / width;
    let lip: f32 = exp(-q * q);
    let trough: f32 = exp(-1.5f * (q - 1.38f) * (q - 1.38f));
    let rise: f32 = clamp((run + 0.1f) / (0.085f * L + 0.08f), 0f, 1f);
    let fall: f32 = clamp((run - 0.15f * L) / (0.74f * L), 0f, 1f);
    let start: f32 = rise * rise * (3f - 2f * rise);
    let end: f32 = 1f - fall * fall * (3f - 2f * fall);
    let envelope: f32 = start * end * *head;
    let profile: f32 = lip - 0.26f * trough;
    let lateral: f32 = envelope * (-2f * q * lip + 0.78f * (q - 1.38f) * trough) / width;
    let beamSlope: f32 = (wettedBeam(p.z + 0.09f, p.y, L, halfBeam).x - section.x) / 0.09f;
    let dz: f32 = -lateral * (beamSlope - 0.128f - 0.059f * q) + *head * profile * (start * 6f * fall * (1f - fall) / (0.74f * L) - end
        * 6f * rise * (1f - rise) / (0.085f * L + 0.08f));
    // A narrow seam clings to the wet planking all the way to the transom.
    let seamWidth: f32 = 0.065f + 0.11f * halfBeam + 0.012f * s;
    let seam: f32 = (x - section.x - 0.026f) / seamWidth;
    let rail: f32 = exp(-seam * seam);
    let railHead: f32 = *head * start * (1f - smoothstep(0.91f * L, 1.015f * L, run)) * 0.53f;
    let railSlope: f32 = -2f * seam * rail * railHead / seamWidth;
    return freeWave + vec4<f32>(envelope * profile + rail * railHead, (lateral + railSlope) * sign(p.x), dz - railSlope * beamSlope,
        max(breakingTip(lip, envelope, width), breakingTip(rail, railHead, seamWidth)));
}

// A hull-length pressure pattern joins the bow shoulder to the existing
// transom relief. Its wavelength grows with speed squared in deep water,
// bounded by the loaded length. Use the same profile for height and slope.
fn hullWave(p: vec3<f32>, bow: vec2<f32>, stern: f32, L: f32, halfBeam: f32) -> vec4<f32> {
    var head = mix(bow.y, bow.x, smoothstep(-0.13f, 0.13f, p.x));
    let shoulder = bowShoulder(p, &head, L, halfBeam);
    if (stern <= 0f) {
        return shoulder;
    }
    let span = L * mix(0.29f, 0.42f, smoothstep(0.03f, 0.34f, unnamed.uFroude * unnamed.uFroude));
    let t = abs(p.z) / span;
    if (t >= 1.5f) {
        return shoulder;
    }
    let phase = 3.14159265f * t;
    let fade = max(0f, 2f * (t - 1f));
    let window = 1f - fade * fade * (3f - 2f * fade);
    let profile = -cos(phase) * window;
    let slope = (sin(phase) * 3.14159265f * window + cos(phase) * 12f * fade * (1f - fade)) * sign(p.z) / span;
    let width = 0.28f + 0.62f * halfBeam;
    let q = (abs(p.x) - halfBeam) / width;
    let height = 0.43f * stern * exp(-q * q);
    return shoulder + vec4<f32>(height * profile, -2f * q * height * profile * sign(p.x) / width, height * slope, 0f);
}

fn bowWave(p: vec3<f32>) -> vec4<f32> {
    let L: f32 = 7f * unnamed.uHullSize.z;
    let halfBeam: f32 = 1.12f * unnamed.uHullSize.x;
    let gap: f32 = unnamed.uHullSize.w;
    if (((p.z > (0.66f * L)) || (p.z < (-0.72f * L))) || (abs(p.x) > (gap + halfBeam + 0.46f * L + 1.6f))) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    if (gap < 0.01f) {
        let stern = mix(unnamed.uSternHead.y, unnamed.uSternHead.x, smoothstep(-0.2f, 0.2f, p.x));
        return hullWave(p, unnamed.uBowHead.xy, stern, L, halfBeam);
    }
    let offset = vec3<f32>(gap, 0f, 0f);
    return hullWave(p - offset, unnamed.uBowHead.xy, unnamed.uSternHead.x, L, halfBeam)
        + hullWave(p + offset, unnamed.uBowHead.wz, unnamed.uSternHead.y, L, halfBeam);
}
