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

// One pressure ridge on either face of the stem. Its broad foot runs up the
// wet plank. The narrow outer face falls into a trough as the lip peels away.
fn bowShoulder(p: vec3<f32>, head: f32, L: f32, halfBeam: f32) -> vec3<f32> {
    if (head < .001f) { return vec3(0f); }
    // Filter the waterline over the contact patch. The point section
    // collapses at the stem and otherwise leaves a cusp in the normal.
    let arc = .028f*L;
    let fore = wettedBeam(p.z+arc,p.y,L,halfBeam);
    let aftBeam = wettedBeam(p.z-arc,p.y,L,halfBeam);
    let section = .5f*wettedBeam(p.z,p.y,L,halfBeam)+.25f*(fore+aftBeam);
    let stem = .5f * L * min(1f,1.0342857f * pow(clamp((p.y/unnamed.uHullSize.y+.64f)/.62f,0f,1f),.33333334f));
    let s = stem - p.z;
    let aft = max(0f,s);
    let entry = clamp((s+.012f*L)/(.081f*L),0f,1f);
    let heel = entry*entry*(3f-2f*entry);
    let rise = 6f*entry*(1f-entry)/(.081f*L);
    let spread = smoothstep(0f,.29f*L,aft);
    let peel = .055f + .21f*aft*spread;
    let width = .1f+.12f*halfBeam+.085f*aft;
    let x = abs(p.x);
    let q = (x-section.x-peel)/width;
    let sharp = select(.53f,1.65f,q>0f);
    let lip = exp(-sharp*q*q);
    let low = q-1.43f;
    let hollow = .24f*exp(-low*low);
    let face = lip-hollow;
    let aftFade = 1f-smoothstep(.08f*L,.66f*L,aft);
    let root = head*heel*section.y;
    let crest = root*aftFade*(1.16f-.34f*spread);
    let gradient = 2f*crest*(low*hollow-sharp*q*lip)/width;
    let slope = (fore.x-aftBeam.x)/(2f*arc);
    // The waterline washes back down as the shoulder leaves the plating.
    let dx = (x-section.x)/(.065f+.13f*halfBeam);
    let film = root*(.36f+.19f*spread)*exp(-dx*dx)*(1f-smoothstep(.84f*L,L,aft));
    let dh = -2f*dx*film/(.065f+.13f*halfBeam);
    let weight = smoothstep(0f,.5f*L,aft);
    return vec3(crest*face+weight*film,
        (gradient+weight*dh)*sign(p.x),
        gradient*(.21f*spread+.085f*q-slope)-weight*dh*slope
        -rise*head*section.y*(1.16f-.34f*spread)*face);
}

// A hull-length pressure pattern joins the bow shoulder to the existing
// transom relief. Its wavelength grows with speed squared in deep water,
// bounded by the loaded length. Use the same profile for height and slope.
fn hullWave(p: vec3<f32>, bow: vec2<f32>, stern: f32, L: f32, halfBeam: f32) -> vec3<f32> {
    let head = mix(bow.y, bow.x, smoothstep(-0.13f, 0.13f, p.x));
    let shoulder = bowShoulder(p, head, L, halfBeam);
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
    return shoulder + vec3(height * profile, -2f * q * height * profile * sign(p.x) / width, height * slope);
}

fn bowWave(p: vec3<f32>) -> vec3<f32> {
    let L: f32 = 7f * unnamed.uHullSize.z;
    let halfBeam: f32 = 1.12f * unnamed.uHullSize.x;
    let gap: f32 = unnamed.uHullSize.w;
    if (((p.z > (0.66f * L)) || (p.z < (-0.72f * L))) || (abs(p.x) > (gap + halfBeam + 0.46f * L + 1.6f))) {
        return vec3(0f);
    }
    if (gap < 0.01f) {
        let stern = mix(unnamed.uSternHead.y, unnamed.uSternHead.x, smoothstep(-0.2f, 0.2f, p.x));
        return hullWave(p, unnamed.uBowHead.xy, stern, L, halfBeam);
    }
    let offset = vec3<f32>(gap, 0f, 0f);
    return hullWave(p - offset, unnamed.uBowHead.xy, unnamed.uSternHead.x, L, halfBeam)
        + hullWave(p + offset, unnamed.uBowHead.wz, unnamed.uSternHead.y, L, halfBeam);
}
