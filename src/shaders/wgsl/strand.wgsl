// The water's edge on a sandy shore, shared by the land (island.frag.wgsl) and the sea (ocean.frag.wgsl). Their two meshes
// cross along the straight sides of the terrain's cells. Both hand this strip over to the same shading, worked out from the
// smooth bed in uStrandMap (world/strand.js) at the point they cover, so the crossing leaves no mark: where the water ends
// is decided here. Each includes this text with strand-bed.wgsl and thin-lace.wgsl, declares uBubbleRaft and the uniforms uSwash,
// uSurf, uSunDir, uMoonDir, uAmbTop, uNight, uShallow and uSeaFire, and gives its own light and mirrored sky.

fn strandHash(p: vec2<f32>) -> f32 {
    var q = fract(vec3<f32>(p.x, p.y, p.x) * 0.1031f);
    q = q + dot(q, q.yzx + 33.33f);
    return fract((q.x + q.y) * q.z);
}

fn strandNoise(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = p - i;
    let u = f * f * f * (f * (f * 6f - 15f) + 10f);
    var h = vec4(0f);
    for (var k = 0u; k < 4u; k++) { h = vec4(h.yzw, strandHash(i + vec2<f32>(f32(k & 1u), f32(k >> 1u)))); }
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}

// How much of a low sun or moon clears the hills behind the beach, for the water and for the islands that have no survey of
// their own relief: as soft as coastalVisibility (island.frag.wgsl), so that a hill's shadow runs on across the water's edge.
fn strandSun(xz: vec2<f32>, height: f32, light: vec3<f32>) -> f32 {
    let wide = unnamed.uStrand[1];
    let level = length(light.xz);
    if (wide.w == 0f || light.y < -0.02f || light.y > 0.75f * level) { return 1f; }
    var horizon = 0f;
    var run = 22f;
    for (var i = 0; i < 5; i++) {
        let at = xz + light.xz * (run / level);
        let off = abs(at - unnamed.uCamPos.xz) * wide.z * 256f;
        let hill = textureSampleLevel(uStrandMap_image, uStrandMap_sampler, (at + wide.xy) * wide.z, 1i, 0f).x;
        horizon = max(horizon, (hill - max(height, 0f) - 2.7f) / run * (1f - smoothstep(90f, 108f, max(off.x, off.y))));
        run *= 2.08f;
    }
    return smoothstep(-0.055f, 0.078f, light.y / level - horizon);
}

fn strandTone(at: vec4<f32>) -> vec3<f32> {
    let ends = abs(at.zw) / max(at.y, 0.001f);
    // The brown sands are redder than the pale ones.
    return vec3<f32>(ends.x, mix(ends.y, ends.x, mix(0.48f, 0.68f, smoothstep(0.2f, 0.32f, ends.x))), ends.y);
}

struct Strand {
    // How far this shading stands in for the land's own, up to where the beach is dry, and for the sea's, out to where it is deep.
    ashore: f32,
    afloat: f32,
    // Metres of the bed above the still water, below it where negative, and of water over it.
    above: f32,
    water: f32,
    // How sandy the ground is, its height and its slopes along x and z once smoothed, and its colour when dry.
    sandy: f32,
    height: f32,
    rise: vec2<f32>,
    tone: vec3<f32>,
    damp: f32,
    sheen: f32,
    foam: f32,
    // How much of it has only just broken.
    fresh: f32,
    normal: vec3<f32>,
}

const noStrand = Strand(0f, 0f, 0f, 0f, 0f, 0f, vec2<f32>(0f), vec3<f32>(0f), 0f, 0f, 0f, 0f, vec3<f32>(0f, 1f, 0f));

// Slope of the small ripples.
fn strandRipple(at: vec2<f32>) -> vec2<f32> {
    return vec2<f32>(strandNoise(at + vec2<f32>(0.15f, 0f)) - strandNoise(at - vec2<f32>(0.15f, 0f)),
        strandNoise(at + vec2<f32>(0f, 0.15f)) - strandNoise(at - vec2<f32>(0f, 0.15f)));
}
fn strandTurn(p: vec2<f32>, angle: f32) -> vec2<f32> {
    let c = cos(angle);
    let s = sin(angle);
    return vec2<f32>(c * p.x - s * p.y, s * p.x + c * p.y);
}
fn strandRaft(at: vec2<f32>, angle: f32, scale: f32, dx: vec2<f32>, dy: vec2<f32>) -> vec4<f32> {
    return textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, strandTurn(at, angle) * scale,
        strandTurn(dx, angle) * scale, strandTurn(dy, angle) * scale);
}
// The white of a bore's foam at a place on its sheet. cover: how much of the sheet is left; lip and mark: the heap at its
// front and the line it leaves on the sand. Eddies bend the walls, and the holes run from a hand's breadth to a metre, so
// that neither the repeat of the texture nor the size of its cells can be read from above.
fn swashFoam(laid: vec2<f32>, cover: f32, lip: f32, mark: f32, dx: vec2<f32>, dy: vec2<f32>, across: f32) -> f32 {
    let slow = vec2<f32>(strandNoise(laid / 1.9f), strandNoise(laid.yx / 1.9f + vec2<f32>(7.7f, 3.1f))) - 0.5f;
    let quick = vec2<f32>(strandNoise(laid / 0.55f + vec2<f32>(1.7f, 0f)), strandNoise(laid.yx / 0.55f + vec2<f32>(9.2f, 4.4f))) - 0.5f;
    let bent = laid + 0.75f * slow + 0.2f * quick;
    let turned = strandTurn(bent, 0.6f);
    let sheet = 0.46f * strandNoise(turned / 3.7f) + 0.32f * strandNoise(turned.yx / 1.5f + vec2<f32>(2.2f, 8.1f)) + 0.22f * (0.5f + quick.x);
    let level = smoothstep(0f, 0.42f, sheet - 0.69f + 0.48f * cover) * smoothstep(0f, 0.12f, cover);
    let wide = strandRaft(bent, 1.03f, 0.17f, dx, dy);
    let middle = strandRaft(bent, 2.2f, 0.43f, dx, dy);
    // Bubbles of two sizes, a few centimetres and too small to tell apart, change places over a metre or less.
    let fine = strandRaft(laid + 0.12f * quick, 0.37f, 1.6f, dx, dy);
    let froth = strandRaft(laid + 0.05f * quick.yx, 1.9f, 3.7f, dx, dy);
    let small = 0.25f + 0.75f * smoothstep(0.28f, 0.6f, 0.6f * strandNoise(turned.yx / 0.8f + vec2<f32>(3.3f, 0f)) + 0.4f * strandNoise(turned / 0.23f + vec2<f32>(0f, 6.1f)));
    let bubbles = mix(fine.y, 0.55f * froth.y + 0.45f * froth.w, small);
    let size = 0.25f + 0.6f * smoothstep(0.3f, 0.7f, strandNoise(turned.yx / 2.6f + vec2<f32>(4f, 1f)));
    let net = 0.84f * mix(middle.x, wide.x, size) + 0.16f * middle.w;
    let edge = mix(0.84f, 0.45f, pow(level, 0.8f));
    let ribbon = smoothstep(edge, edge + 0.26f + min(0.4f, 1.2f * across), net + 0.34f * (bubbles - 0.36f)) * smoothstep(0.02f, 0.12f, level);
    // Where it has worn through, a skin of single bubbles still floats.
    let skin = smoothstep(edge - 0.34f, edge + 0.16f, net) * smoothstep(0.02f, 0.35f, level) * (0.05f + 0.28f * froth.z * froth.z + 0.16f * bubbles);
    // Where it lies thick the cells close into one white; where it thins they open.
    let body = mix(0.24f + 0.85f * bubbles, 0.7f + 0.14f * froth.z + 0.22f * fine.w, smoothstep(0f, 0.3f, net - edge));
    let heap = smoothstep(0f, 0.45f, 1.2f * lip - 0.7f + 0.5f * fine.w + 0.3f * middle.x) * (0.7f + 0.3f * bubbles);
    let left = 0.6f * mark * smoothstep(0.42f, 0.7f, 0.55f * sheet + 0.3f * middle.x + 0.4f * bubbles);
    return clamp(max(max(ribbon * body, skin), max(heap, left)), 0f, 1f);
}

// tide: the level, and how far up the ebb has left the shore wet. dx, dy: the metres one pixel spans.
fn strandEdge(xz: vec2<f32>, tide: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>) -> Strand {
    let bed = strandAt(xz);
    var s = noStrand;
    s.above = bed.at.x - tide.x;
    s.water = max(0f, -s.above);
    let ebb = max(0f, tide.y - tide.x);
    if (bed.at.y * bed.cover < 0.004f || s.above < -1.6f) { return s; }
    s.tone = strandTone(bed.at);
    // The slope of the smooth bed, and the way out to sea.
    let e = 2.5f;
    let rise = vec2<f32>(strandAt(xz + vec2<f32>(e, 0f)).at.x - strandAt(xz - vec2<f32>(e, 0f)).at.x,
        strandAt(xz + vec2<f32>(0f, e)).at.x - strandAt(xz - vec2<f32>(0f, e)).at.x) / (2f * e);
    s.height = bed.at.x;
    s.rise = rise;
    s.sandy = smoothstep(0.02f, 0.4f, bed.at.y) * bed.cover;
    let slope = clamp(length(rise), 0.012f, 0.4f);
    let out = -rise / max(length(rise), 0.0001f);
    let across = max(length(dx), length(dy));
    // Cusps and hollows a few metres across wander over a real beach. Their height follows the slope, so that the edge
    // swings as far on a flat shore as on a steep one.
    let ground = xz + unnamed.uStrand[2].xy;
    let place = ground - floor(ground / 4096f) * 4096f;
    let mids = 1f - smoothstep(0.5f, 2f, across);
    // What bends the edge is read where the slope meets the still water, so it varies along the shore only: varying up the
    // slope as well, it would call a patch of dry sand wet above the edge.
    let foot = place + out * clamp(s.above / slope, -30f, 30f);
    let cusp = 6.5f * (strandNoise(foot / 13f) - 0.5f) + 2f * mids * (strandNoise(foot.yx / 4.1f + vec2<f32>(5.3f, 1.9f)) - 0.5f);
    s.above += cusp * min(slope, 0.09f);
    // A few centimetres of relief break up the advancing edge on a mud flat.
    let mud = bed.at.z < 0f;
    var hummock = 0f;
    if (mud) {
        hummock = mids * (strandNoise(place / 0.85f) - 0.5f);
        s.above += 0.055f * hummock;
    }

    // Run-up above the still water from the offshore height and length of the swell (uSurf = sqrt(Hs L)) over the local
    // slope, after Stockdon et al. (2006): the reach two bores in a hundred exceed. Flat water barely moves.
    let beta = clamp(slope, 0.02f, 0.1f);
    // The silt bank floods in a slower pulse. Only a little froth survives on the thin film.
    let runup = select(1f, 0.56f, mud) * 1.1f * unnamed.uSurf * (0.35f * beta + 0.5f * sqrt(0.563f * beta * beta + 0.004f));
    // Metres of sand across the slope from the still water's edge, and the same for the reach.
    let up = s.above / slope;
    // Each crest of the first swell band sends one bore up the sand, in step with the crest the sea draws. It comes in over
    // the shallows as a low white line, runs up, stands, and drains back more slowly than it came.
    let phase = unnamed.uSwash.w - unnamed.uSwash.z * dot(unnamed.uSwash.xy, xz);
    let cycles = phase * select(1f, 0.5f, mud) + 0.55f * (strandNoise(foot / 31f) - 0.5f);
    let bore = floor(cycles);
    let shoal = (0.10f + 0.55f * runup) / slope;
    let still = max(0f, -s.above);
    let energy = smoothstep(0.08f, 0.9f, runup);
    var film = 0f;
    var dried = 9f;
    let coarse = 1f - smoothstep(0.12f, 0.6f, across);
    for (var j = 0; j < 3; j++) {
        let id = bore - f32(j);
        let t = cycles - id;
        // It spreads in tongues, and no two of them reach as far.
        let tongue = 0.62f * strandNoise(foot / 5.7f + vec2<f32>(0.37f, 0.71f) * id) + 0.38f * strandNoise(foot.yx / 2.1f + vec2<f32>(1.3f, 0.2f) * id);
        let reach = max(0.02f, runup * (0.38f + 0.62f * strandHash(vec2<f32>(id, 17.3f))) * (0.6f + 0.8f * tongue)) / slope;
        let climb = clamp((t - 0.35f) / 0.3f, 0f, 1f);
        let drain = clamp((t - 0.65f) / 0.75f, 0f, 1f);
        // Where the front stands: off the beach, climbing, or falling back.
        var front = reach * sin(1.5708f * climb);
        let wobble = (tongue - 0.5f) * 0.35f * shoal;
        if (t < 0.35f) { front = -(shoal + wobble) * (1f - t / 0.35f); }
        if (t > 0.65f) { front = reach * (1.12f * cos(1.5708f * drain) - 0.12f); }
        let behind = front - up;
        let gone = smoothstep(1.4f, 1.25f, t);
        // The sheet is thin all the way up, and thins further as it drains.
        let sheet = smoothstep(0f, 0.35f + across, behind) * step(0.35f, t) * gone;
        film = max(film, sheet * min(0.05f, 0.012f + 0.35f * slope * max(0f, behind)) * (1f - 0.6f * drain));
        if (up < reach && up > 0f) {
            let level = clamp(up / reach, 0f, 1f);
            if (t >= 0.35f + 0.3f * asin(level) / 1.5708f) { dried = min(dried, max(0f, t - 0.65f - 0.75f * acos(level) / 1.5708f)); }
        }
        // Foam rides the lip. Behind it the sheet of bubbles tears into patches with open water between them.
        let running = 1f - smoothstep(0.55f, 0.75f, t);
        let patchy = smoothstep(0.25f, 0.7f, 0.6f * tongue + 0.5f * strandNoise(place / 9f + vec2<f32>(1.9f, 0.8f) * id));
        let breadth = mix(0.09f, 0.8f, energy) * (0.5f + tongue);
        let since = max(0f, behind);
        let lip = smoothstep(0f, 0.05f + 0.6f * across, behind) * exp(-since / breadth) * running * smoothstep(0.02f, 0.3f, t)
            * (0.45f + 0.55f * patchy);
        let trail = smoothstep(0f, 0.25f, behind) * exp(-since / (1.6f + 5.5f * energy)) * mix(0.6f, 1f, climb) * (1f - 0.55f * drain);
        // The bubbles left where the water turned go out one by one.
        // Mud drains through the silt without leaving a continuous high-water line of bubbles.
        var mark = 0f;
        if (!mud) {
            mark = exp(-pow((up - reach + 0.05f) / (0.07f + 0.7f * across), 2f)) * smoothstep(0.6f, 0.72f, t) * (1f - smoothstep(0.75f, 1.5f, t));
        }
        let strength = gone * mix(0.5f, 1f, energy) * select(1f, 0.32f, mud);
        var cover = min(1f, 1.05f * strength * trail * (0.5f + 0.5f * patchy));
        // A wave breaking over a rock shelf leaves churn in shallow pockets long after its lip has passed.
        // Read the same moving patches on both sides of the mesh crossing, even at a grazing angle.
        if (bed.at.w < 0f) {
            let churn = energy * smoothstep(-1.2f, -0.25f, s.above) * smoothstep(0f, 1.5f, behind);
            cover = max(cover, churn * (0.5f + 0.5f * patchy) * (1f - smoothstep(0.52f, 1.48f, t)));
        }
        if (max(cover, strength * max(lip, mark)) > 0.004f) {
            // Some of the sheet moves with the front, and with the undertow once it falls back, which draws it out down the slope.
            let drawn = 0.06f + 0.3f * drain;
            let laid = place + out * (drawn * up + 0.22f * front * (1f - drawn)) + vec2<f32>(4.97f, 2.31f) * id;
            let white = swashFoam(laid, cover, strength * lip, strength * mark, dx, dy, across);
            s.foam = max(s.foam, white);
            s.fresh = max(s.fresh, white * (0.09f + 0.91f * exp(-since / (0.35f + 0.5f * tongue)) * (1f - 0.8f * drain)));
        }
    }
    s.water = still + film;
    let covered = smoothstep(0f, 0.012f, s.water);
    // Just drained, the sand still mirrors the sky. It stays dark below the highest runs, and where the ebb has lately left
    // it wet, and pales from the top down.
    s.sheen = max(covered, 0.75f * exp(-2.1f * dried));
    // A broken skin of water in the silt reflects less sky than a continuous sheet.
    if (mud) { s.sheen *= mix(0.23f - 0.32f * hummock, 1f, smoothstep(0.01f, 0.16f, s.water)); }
    let top = 1.05f * runup + 0.3f * slope * (cusp - 2f);
    s.damp = max(covered, 1f - smoothstep(top, top + 0.06f + 0.8f * ebb + 1.4f * slope, s.above));
    // Ripples on the moving film, still ones in the damp sand under it. Each of two sets runs out a short way and fades while
    // the other takes over: carried on for minutes along ways out that differ from place to place, they would wind into whorls.
    let run = fract(unnamed.uSwash.w / 3f + vec2<f32>(0f, 0.5f));
    let share = 1f - abs(2f * run - 1f);
    let ripple = (share.x * strandRipple(place * 2.3f + out * (3.3f * run.x)) + share.y * strandRipple(place * 2.3f + vec2<f32>(5.3f, 2.9f) + out * (3.3f * run.y)))
        / length(share);
    let lean = ripple * (1f - smoothstep(0.03f, 0.16f, across)) * covered * (0.05f + 0.11f * smoothstep(0f, 0.15f, s.water));
    s.normal = normalize(vec3<f32>(-rise.x * (1f - covered) - lean.x, 1f, -rise.y * (1f - covered) - lean.y));
    s.ashore = s.sandy * (1f - smoothstep(0.02f, 0.4f, s.above - top - 0.06f - 0.8f * ebb - 1.4f * slope));
    s.afloat = s.sandy * (1f - smoothstep(0.12f, 1.2f, still));
    s.tone = s.tone * (0.93f + 0.1f * strandNoise(place / 3.3f) + 0.06f * coarse * (strandNoise(place * 5.1f) - 0.5f));
    return s;
}

// The facet that mirrors the sky towards the eye. Ripples too small to draw still tilt the water, and at a low angle the eye
// sees mostly the ones that lean towards it: a film on the sand lies nearly flat, knee-deep water is as rough as the sea.
fn strandFace(s: Strand, V: vec3<f32>) -> vec3<f32> {
    let facing = dot(s.normal, V);
    let rough = mix(0.002f, 0.034f, smoothstep(0.01f, 0.4f, s.water)) * (0.35f + 0.65f * smoothstep(1f, 9f, unnamed.uSurf));
    let seen = 0.5f * (facing + sqrt(facing * facing + 0.637f * rough));
    return normalize(s.normal + V * (seen - facing));
}

// base: the sand when dry. sunlight and moonlight: what reaches the ground. fill: what else does. sky: what the wet surface mirrors.
fn strandLight(s: Strand, base: vec3<f32>, V: vec3<f32>, sunlight: vec3<f32>, moonlight: vec3<f32>, fill: vec3<f32>, sky: vec3<f32>) -> vec3<f32> {
    let L = unnamed.uSunDir;
    let facing = max(dot(strandFace(s, V), V), 0.02f);
    let sand = base * mix(vec3<f32>(1f), vec3<f32>(0.53f, 0.485f, 0.41f), vec3(s.damp));
    let night = unnamed.uNight * (0.42f * moonlight + unnamed.uAmbTop * 2.2f);
    // A shaded spot is lit by the sunny sand around it as well as by the blue of the sky.
    let thrown = unnamed.uSunCol * base * (0.11f * max(L.y, 0f));
    let open = sunlight * max(dot(s.normal, L), 0f) + moonlight * max(dot(s.normal, unnamed.uMoonDir), 0f) + unnamed.uAmbTop + thrown + fill + night * (1f - s.foam);
    // Down to the sand and back up through the water, which gives some light of its own.
    let path = s.water * (1f / max(0.36f, sqrt(1f - 0.5625f * (1f - facing * facing))) + 1f / max(0.66f, sqrt(1f - 0.5625f * (1f - L.y * L.y))));
    let left = exp(vec3<f32>(-0.42f, -0.146f, -0.105f) * path);
    var colour = sand * open * left + unnamed.uShallow * open * (vec3<f32>(1f) - left) * 0.45f;
    let mirror = (0.02f + 0.98f * pow(1f - facing, 5f)) * s.sheen;
    colour = mix(colour, sky, mirror);
    let glint = pow(max(dot(reflect(-L, s.normal), V), 0f), 160f) * smoothstep(0f, 0.08f, L.y);
    colour += sunlight * glint * s.sheen * (0.25f + 2.5f * mirror);
    // Foam stands a finger high and lights from every side.
    let froth = vec3<f32>(0.8f, 0.82f, 0.81f) * (sunlight * (0.12f + 0.62f * max(L.y, 0f)) + moonlight * 0.4f + unnamed.uAmbTop * 0.8f + thrown * 1.5f + fill * 0.8f);
    // On the nights when the sea is alight, what breaks on the sand shines by itself, and goes out within a step or two.
    return mix(colour, froth, vec3(0.92f * s.foam)) + vec3<f32>(0.010f, 0.105f, 0.175f) * (unnamed.uNight * unnamed.uSeaFire * s.fresh);
}
