// The Evernight's own finishes: bronze gone olive and green, the carver's white wearing off her albatross, and sails
// that were black when they were bent on. All of it is drawn in the ship's frame, in metres.
fn aboard(world: vec3f) -> vec3f {
    let offset = world - unnamed.uModel[3].xyz;
    return vec3f(dot(offset, unnamed.uModel[0].xyz), dot(offset, unnamed.uModel[1].xyz), dot(offset, unnamed.uModel[2].xyz));
}
fn embossed(N: vec3f, relief: f32) -> vec3f {
    let px = dpdx(vW_1);
    let a = cross(dpdy(vW_1), N);
    let b = cross(N, px);
    let det = dot(px, a);
    let slope = (a * dpdx(relief) + b * dpdy(relief)) * sign(det) / max(abs(det), 1e-8f);
    return normalize(N - slope / (1f + 1.2f * length(slope)));
}

// Vertex colour: x how bright the metal is still rubbed, y how much verdigris has settled on it.
fn agedBronze(N: vec3f) -> AgedTimber {
    let here = aboard(vW_1);
    let q = here.zy + here.x * vec2f(.62f, -.47f);
    let pixel = max(fwidth(q.x), fwidth(q.y));
    let cloud = agedNoise(q * 7.3f);
    let grit = mix(.5f, agedNoise(q * 61f + 2f * cloud), 1f - smoothstep(.004f, .016f, pixel));
    let pit = mix(.5f, agedNoise(q * 173f + 3f * grit), 1f - smoothstep(.0015f, .006f, pixel));
    let bright = smoothstep(.45f, .95f, vC_1.x + .55f * (cloud - .5f) + .25f * (grit - .5f));
    let up = .5f + .5f * N.y;
    let green = smoothstep(.52f, .88f, .60f * vC_1.y + .46f * cloud + .20f * grit - .34f * bright + .08f * (1f - up));
    var albedo = mix(vec3f(.044f, .032f, .017f), vec3f(.225f, .142f, .056f), bright) * (.78f + .42f * grit);
    albedo = mix(albedo, mix(vec3f(.036f, .062f, .046f), vec3f(.082f, .142f, .108f), grit * pit * 1.6f), .74f * green);
    let wet = unnamed.uWet;
    albedo *= 1f - .38f * wet;
    let metal = (1f - green) * (.35f + .65f * bright);
    return AgedTimber(albedo, mix(mix(9f, 48f, metal), 82f, .6f * wet), embossed(N, .0011f * grit + .0008f * pit + .0006f * green),
        mix(mix(.012f, .24f, metal), .34f, .55f * wet), .22f * wet);
}

// Vertex colour: x the limewash that is left, y rubbed bare (negative: dirt in a cut), z weed 0-1, or 2 on bill and claws.
fn agedCarving(N: vec3f) -> AgedTimber {
    let here = aboard(vW_1);
    let horn = vC_1.z > 1.5f;
    let q = vec2f(here.z * .8f + abs(here.x) * .6f, here.y);
    let pixel = max(fwidth(q.x), fwidth(q.y));
    let near = 1f - smoothstep(.003f, .012f, pixel);
    let broad = agedNoise(q * 2.1f + 7f);
    let blotch = agedNoise(q * 9.7f + 2f * broad);
    let grain = mix(.5f, agedNoise(vec2f(q.x * 17f + q.y * 9f, q.y * 71f - q.x * 38f)), near);
    let dirt = clamp(-vC_1.y, 0f, 1f);
    let rub = clamp(vC_1.y, 0f, 1f);
    // Bare oak has bleached to grey-brown under a wash that flakes from every edge the sea can reach.
    var albedo = mix(vec3f(.088f, .070f, .050f), vec3f(.165f, .142f, .110f), clamp(.55f * broad + .6f * grain, 0f, 1f));
    let held = vC_1.x * 1.15f - .20f - .52f * blotch - .34f * (1f - grain) - .28f * rub;
    let edge = .04f + .12f * smoothstep(.003f, .02f, pixel);
    let wash = smoothstep(-edge, edge, held);
    albedo = mix(albedo, vec3f(.300f, .268f, .208f) * (.70f + .38f * broad + .14f * grain), .88f * wash);
    if horn {
        let worn = clamp(vC_1.x + .5f * (blotch - .5f) + .4f * rub, 0f, 1f);
        albedo = mix(vec3f(.075f, .052f, .026f), vec3f(.275f, .200f, .105f), worn) * (.74f + .40f * grain);
    } else {
        // Weed climbs out of the hollows first, green-gold where it is alive and copper-green where it dried.
        let creep = vC_1.z + .55f * dirt * smoothstep(.02f, .3f, vC_1.z) + .55f * (blotch - .5f) + .35f * (broad - .5f);
        let weed = smoothstep(.34f, .74f, creep);
        let moss = mix(vec3f(.052f, .060f, .017f), vec3f(.135f, .142f, .043f), agedNoise(q * 43f));
        albedo = mix(albedo, mix(moss, vec3f(.098f, .150f, .108f), smoothstep(.45f, .75f, agedNoise(q * 3.3f + 19f))), .84f * weed);
    }
    let check = 1f - smoothstep(.012f, .05f + .3f * smoothstep(.002f, .01f, pixel), abs(agedNoise(vec2f(q.x * 3.7f - q.y * 2f, q.y * 21f + q.x * 9f)) - .5f));
    albedo *= 1f - .50f * check * near * (1f - .5f * wash);
    albedo *= 1f - .80f * dirt;
    let wet = unnamed.uWet;
    albedo *= mix(vec3f(1f), vec3f(.50f, .48f, .47f), wet);
    return AgedTimber(albedo, mix(select(7f, 24f, horn), 66f, .6f * wet), embossed(N, .0010f * wash + .0010f * grain - .0014f * check * near),
        mix(select(.007f, .05f, horn), .22f, .55f * wet), .28f * wet);
}

struct BlackCanvas {
    sheet: AgedCanvas,
    edge: f32,      // distance to the nearest hole or to the ragged foot; there is no cloth below zero
}
// A hole torn by the wind: a slit down the warp that has opened, with a tongue of cloth hanging in it.
fn tornHole(m: vec2f, centre: vec2f, size: vec2f, key: f32) -> f32 {
    let d = m - centre;
    let a = atan2(d.y, d.x);
    let jag = .34f * agedNoise(vec2f(d.y * 9f + 7f, key + 3f * sign(d.x))) + .62f * agedNoise(vec2f(a * 5.1f + 21f, key)) + .34f * agedNoise(vec2f(a * 13f + 63f, key));
    return (length(d / size) - (.18f + 1.05f * jag)) * min(size.x, size.y);
}

// Dye goes over the old colour of a sail and never quite covers it.
fn overOldCloth(dye: vec3f, taken: f32) -> vec3f {
    let light = dot(dye, vec3f(.21f, .72f, .07f));
    return mix(dye, mix(vec3f(light), dye, .62f) * taken, smoothstep(.08f, .15f, light));
}

fn blackCanvas(uv: vec2f, jib: bool) -> BlackCanvas {
    let size = unnamed.uCanvasMetres;
    let seed = unnamed.uClothSeed;
    let span = size.x * select(1f, 1f - uv.y, jib);
    let m = vec2f(uv.x * span, uv.y * size.y);
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    let fine = 1f - smoothstep(.0014f, .005f, pixel);
    let mid = 1f - smoothstep(.006f, .022f, pixel);
    let faint = 1f - smoothstep(.03f, .13f, pixel);

    // Cloths two feet wide, run up and down. No two were dyed in the same vat, and some have been replaced.
    let width = .62f + .10f * agedHash(vec2f(seed, 4.1f));
    let strips = m.x / width + .10f * (agedNoise(vec2f(m.y * .6f, seed)) - .5f);
    let bolt = floor(strips);
    let kin = agedHash(vec2f(bolt, seed + 3f));
    let toSeam = min(fract(strips), 1f - fract(strips)) * width;
    let lengths = m.y / 2.9f + 5.3f * kin;
    let toJoint = min(fract(lengths), 1f - fract(lengths)) * 2.9f;
    let cut = agedHash(vec2f(bolt + 31f * floor(lengths), seed + 11f));

    // Sun and salt take the black out in clouds and leave the brown of the flax. The folds of the furl fade first.
    let broad = agedNoise(m * vec2f(.42f, .30f) + seed);
    let cloud = agedNoise(m * vec2f(1.5f, .9f) + vec2f(2.3f * broad, 9f * kin));
    let scuff = agedNoise(m * vec2f(6.1f, 3.7f) + 5f * cloud);
    let streak = agedNoise(vec2f(m.x * 7.3f, m.y * .55f) + seed);
    let worn = smoothstep(.40f, .80f, .42f * broad + .30f * cloud + .16f * scuff + .20f * streak + .11f * (cut - .4f) + .06f * (1f - uv.y));
    let slub = (agedNoise(m * vec2f(41f, 3.1f)) - .5f + agedNoise(m * vec2f(3.3f, 47f) + 5f) - .5f) * mid;
    let ply = (agedNoise(m * vec2f(230f, 27f)) - .5f + agedNoise(m * vec2f(29f, 250f) + 3f) - .5f) * fine;
    let cloth = overOldCloth(unnamed.uCanvasColor, .36f);
    let deep = cloth * vec3f(.66f, .72f, .80f);
    let faded = cloth * vec3f(1.95f, 1.62f, 1.22f) + vec3f(.022f, .015f, .008f);
    var albedo = mix(deep, faded, worn) * (.89f + .19f * kin) * (1f + .20f * slub + .36f * ply) * (.86f + .26f * scuff);
    // Rain leaves tide lines; salt whitens the foot of a course.
    let pool = .62f * agedNoise(m * vec2f(.9f, .7f) + 17f) + .28f * agedNoise(m * 3.1f + 3f) + .10f * agedNoise(m * 13f);
    albedo = mix(albedo, albedo * vec3f(1.9f, 1.75f, 1.5f), .40f * exp(-pow((pool - .58f) / .016f, 2f)));
    let low = 1f - smoothstep(.02f, .42f, uv.y);
    let salt = smoothstep(.50f, .70f, .6f * agedNoise(m * vec2f(1.7f, 2.1f) + 41f) + .4f * agedNoise(m * 8.3f)) * low;
    albedo = mix(albedo, vec3f(.150f, .146f, .132f), .30f * salt);

    var trans = (.07f + .34f * worn * worn + .10f * smoothstep(.75f, .95f, cut)) * (1f + .25f * slub);
    var relief = .020f * agedNoise(m * vec2f(1.1f, 2.7f) + 6f) + .006f * agedNoise(m * vec2f(5.1f, 8.3f)) + .0004f * (slub + ply);

    // Selvedges overlap and are sewn with pale twine, big enough to read from the deck.
    let lap = (1f - smoothstep(.016f, .022f + pixel, toSeam)) * faint;
    let row = stitchDash(m.y / .034f + .4f * agedNoise(vec2f(m.y * 6f, bolt)), toSeam - .019f, .0030f, .034f, pixel);
    let joint = (1f - smoothstep(.018f, .024f + pixel, toJoint)) * faint;
    let ends = stitchDash(m.x / .034f, toJoint - .021f, .0030f, .034f, pixel);
    albedo *= (1f - .34f * max(lap, joint)) * (1f - .18f * exp(-toSeam / .045f) * faint);
    albedo = mix(albedo, vec3f(.165f, .142f, .104f), .62f * max(row, ends));
    trans *= 1f - .72f * max(lap, joint);
    relief += .0026f * max(lap, joint) + .010f * exp(-toSeam * 11f) * (agedNoise(vec2f(m.y * 7f, bolt * 3.1f)) - .5f) * faint;

    // Corners are doubled where sheet and earing pull; the hem is turned over its rope.
    let side = min(m.x, span - m.x);
    let corner = side + min(m.y, size.y - m.y) * .85f;
    let layers = 2f - smoothstep(.95f, .96f + pixel, corner) - smoothstep(.52f, .53f + pixel, corner);
    let hem = 1f - smoothstep(.055f, .062f + pixel, min(side, size.y - m.y));
    albedo *= 1f - .13f * layers - .16f * hem;
    trans *= (1f - .40f * layers) * (1f - .6f * hem);
    relief += .0022f * layers + .0018f * hem;

    var sheet = AgedCanvas(albedo, trans, relief);
    // Mended with whatever came aboard: black from an older sail, brown flax, a square of grey hammock.
    for (var i = 0; i < 4; i++) {
        let key = seed + 7.7f * f32(i);
        let at = vec2f(.10f + .80f * agedHash(vec2f(key, 1.3f)), .10f + .76f * agedHash(vec2f(key, 5.9f)));
        let half = vec2f(.20f + .34f * agedHash(vec2f(key, 9.1f)), .18f + .42f * agedHash(vec2f(key, 3.7f)));
        let pick = agedHash(vec2f(key, 8.3f));
        let stock = select(select(deep * 1.05f, vec3f(.066f, .050f, .032f), pick > .38f), vec3f(.074f, .071f, .064f), pick > .80f);
        patchCanvas(&sheet, m, vec2f(at.x * size.x * select(1f, 1f - at.y, jib), at.y * size.y), half, .22f * (pick - .5f), stock, pixel);
    }

    // Holes open as she shakes the sail out, and close with the folds when it is taken in.
    let open = smoothstep(.22f, .80f, unnamed.uReef.y);
    var edge = 9f;
    if (open > 0f) {
        let cell = vec2f(1.75f, 1.55f);
        let home = floor(m / cell);
        for (var i = 0; i < 9; i++) {
            let c = home + vec2f(f32(i % 3) - 1f, f32(i / 3) - 1f);
            let luck = agedHash(c + vec2f(seed, 2.7f));
            if (luck > .30f) { continue; }
            let where_ = (c + .25f + .5f * vec2f(agedHash(c + vec2f(3.1f, seed)), agedHash(c + vec2f(seed, 7.9f)))) * cell;
            let big = .07f + .36f * pow(agedHash(c + vec2f(seed + 5f, 1.1f)), 2.2f);
            edge = min(edge, tornHole(m, where_, vec2f(big, big * (1.3f + 1.9f * agedHash(c + 13f))) * open, luck * 90f + seed));
        }
        // The foot has blown out between the seams, so it hangs in strips. Bolt ropes still hold the leeches.
        let shred = agedNoise(vec2f(m.x * 1.15f, seed + 2f));
        let tooth = agedNoise(vec2f(m.x * 5.3f, seed + 9f));
        let slit = 1f - smoothstep(0f, .11f, abs(fract(strips * .5f + .3f * kin) - .5f) * 2f * width);
        let held = smoothstep(.15f, .75f, side);
        edge = min(edge, m.y - open * held * (.72f * pow(shred, 2f) + .16f * tooth + .42f * slit * step(.55f, kin)));
        let yarn = agedNoise(vec2f(m.x * 63f, m.y * 1.6f));
        edge += .055f * smoothstep(.60f, .92f, yarn) * mid + .030f * (agedNoise(m * 11f) - .5f);
        let fray = 1f - smoothstep(0f, .085f, edge);
        sheet.albedo = mix(sheet.albedo, faded * (.7f + .9f * yarn), .62f * fray);
        sheet.trans *= 1f + .8f * fray;
        sheet.relief += .006f * fray * (yarn - .5f);
    }
    return BlackCanvas(sheet, edge);
}
