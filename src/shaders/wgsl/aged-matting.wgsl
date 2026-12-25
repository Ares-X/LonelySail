// Plaited split bamboo: Danxia's sails and roof, the double canoe's baskets. Sizes are in metres on the mat.

// Two over, two under. x is the crown of the strip on top, y the draw of that strip, z how much of the plait the pixel can still show.
fn plaited(at: vec2f, strip: f32) -> vec3f {
    let cell = at / strip + vec2f(.16f * sin(at.y * 9f), .16f * sin(at.x * 11f));
    let ij = floor(cell);
    let rib = abs(fract(cell) - .5f) * 2f;
    let turn = ij.x + ij.y - 4f * floor((ij.x + ij.y) / 4f);
    let over = step(2f, turn);
    // A strip dives at both ends of its float, so the surface never jumps from one strip to the next.
    let along = turn - 2f * over + mix(fract(cell.y), fract(cell.x), over);
    let float_1 = smoothstep(0f, .30f, min(along, 2f - along));
    let shown = 1f - smoothstep(.16f, .62f, max(fwidth(cell.x), fwidth(cell.y)));
    let draw = mix(agedHash(vec2f(ij.x, 2f + floor(at.y / .9f))), agedHash(vec2f(5f + floor(at.x / .9f), ij.y)), over);
    return vec3f(float_1 * mix(1f - pow(rib.x, 3f), 1f - pow(rib.y, 3f), over), draw, shown);
}

fn agedMatting(uv: vec2f, tone: f32, up: f32) -> AgedCanvas {
    let weave = plaited(uv, .028f);
    let pixel = max(fwidth(uv.x), fwidth(uv.y));
    let fine = 1f - smoothstep(.002f, .010f, pixel);
    let broad = .6f * agedNoise(uv * vec2f(1.3f, 1.9f) + 3f) + .4f * agedNoise(uv * vec2f(5.1f, 3.3f));
    // Rain runs off across the mat; soot and mildew follow it down and settle where it dries last.
    let run = agedNoise(vec2f(uv.x * 9f + 1.5f * broad, uv.y * .9f)) * .65f + .35f * agedNoise(vec2f(uv.x * 31f, uv.y * 2.3f));
    let mould = smoothstep(.42f, .66f, .55f * run + .45f * agedNoise(uv * vec2f(2.9f, 1.7f) + 11f));
    let sheltered = smoothstep(.1f, -.4f, up);
    let sun = clamp(broad + .5f * (weave.y - .5f) * weave.z + .18f * tone, 0f, 1f);
    var albedo = mix(vec3f(.092f, .075f, .052f), vec3f(.215f, .186f, .136f), sun);
    albedo = mix(albedo, vec3f(.170f, .118f, .062f) * (.7f + .6f * sun), .75f * sheltered);
    albedo *= 1f - .55f * mould * (1f - .5f * sheltered);
    let fibre = agedNoise(uv * vec2f(310f, 23f)) + agedNoise(uv * vec2f(23f, 310f)) - 1f;
    albedo *= 1f + weave.z * .42f * (weave.x - .72f) + .22f * fibre * fine;
    // Strips have snapped and dropped out; the ply below shows dark through the gap.
    let lost = step(.93f, weave.y) * weave.z * smoothstep(.45f, .6f, agedNoise(uv * 4.3f + 29f));
    albedo *= 1f - .62f * lost;
    albedo *= 1f - .42f * unnamed.uWet;
    return AgedCanvas(albedo, 0f, .0019f * (weave.x - .7f) * weave.z - .0030f * lost * weave.x + .0002f * fibre * fine);
}

// A battened sail of matting. uv runs luff to leech and foot to head over six bays, as the mesh is cut (parts/junk-rig.js).
fn agedMatSail(uv: vec2f) -> AgedCanvas {
    let size = unnamed.uSailSize;
    let m = uv * size;
    let seed = unnamed.uClothSeed;
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    let fine = 1f - smoothstep(.0015f, .006f, pixel);
    let faint = 1f - smoothstep(.02f, .09f, pixel);
    let bay = min(floor(uv.y * 6f), 5f);
    let share = uv.y * 6f - bay;
    // Every bay is pieced from mats about a metre wide, and no two of them went in the same year.
    let along = uv.x * (3.6f + .9f * agedHash(vec2f(bay, seed))) + .41f * bay + .16f * (uv.y * 6f - bay - .5f) * (agedHash(vec2f(bay, 4f + seed)) - .5f) + .10f * (agedNoise(vec2f(m.y * 1.3f, bay + seed)) - .5f);
    let piece = vec2f(floor(along), bay + 7f * seed);
    let kin = agedHash(piece + 3.1f);
    let toSeam = (.5f - abs(fract(along) - .5f)) * size.x / 4f;
    let toSpar = min(share, 1f - share) * size.y / 6f;

    let turned = select(vec2f(.82f * m.x + .57f * m.y, .82f * m.y - .57f * m.x), vec2f(.76f * m.x - .65f * m.y, .76f * m.y + .65f * m.x), kin > .5f);
    let weave = plaited(turned + 3.7f * kin, .024f);
    let broad = agedNoise(m * vec2f(.8f, .7f) + seed);
    let patchy = agedNoise(m * vec2f(3.3f, 2.1f) + 9f * kin);
    let streak = agedNoise(vec2f(m.x * 13f + 2f * patchy, m.y * .8f + 5f * kin)) * .6f + .4f * agedNoise(vec2f(m.x * 41f, m.y * 2.1f));

    // The dye stood up to the weather only in the lee of the battens and in the newer mats. Elsewhere the bare cane is coming through.
    let shelter = exp(-toSpar / .07f);
    let bleach = clamp(.47f + .62f * (broad - .5f) + .42f * (patchy - .5f) + .50f * (kin - .5f) + .22f * uv.y - .30f * shelter + .25f * (streak - .5f), .04f, .92f);
    let cane = vec3f(.385f, .272f, .158f);
    // Cane never takes a dye as clean as cotton does: its own drab shows through even a new bath.
    let depth = dot(unnamed.uCanvasColor, vec3f(.3f, .59f, .11f));
    let dye = mix(depth * vec3f(1.20f, 1f, .62f), unnamed.uCanvasColor, .66f);
    var albedo = mix(.86f * dye, mix(cane, dye * .22f / max(depth, .08f), .30f), .88f * bleach);
    albedo *= .86f + .32f * kin + .20f * (streak - .5f);
    albedo *= 1f + weave.z * (.40f * (weave.x - .72f) + .34f * (weave.y - .5f));
    let fibre = agedNoise(turned * vec2f(290f, 21f)) + agedNoise(turned * vec2f(21f, 290f)) - 1f;
    albedo *= 1f + .20f * fibre * fine;

    // Wet mats dry last along the battens, and mildew has had the pick of those corners. Salt whitens the foot.
    let mould = smoothstep(.44f, .72f, .6f * agedNoise(m * vec2f(5.3f, 9f) + 17f) + .4f * agedNoise(m * 23f)) * exp(-toSpar / .16f);
    let drip = smoothstep(.56f, .80f, streak) * smoothstep(1f, .35f, share);
    albedo *= 1f - .50f * mould - .24f * drip;
    let brine = smoothstep(.50f, .70f, .6f * agedNoise(m * 2.1f + 41f) + .4f * agedNoise(m * 8.3f)) * (1f - smoothstep(.02f, .45f, uv.y));
    albedo = mix(albedo, vec3f(.40f, .38f, .33f), .26f * brine);

    var trans = (.17f + .26f * bleach) * (1f - .45f * mould) * (1f + .45f * weave.z * (.72f - weave.x));
    var relief = .010f * agedNoise(m * vec2f(2.1f, 5.3f) + 6f) + .0015f * weave.x * weave.z * smoothstep(0f, .008f, min(toSeam, toSpar));
    // Mats overlap a hand's breadth and are sewn through with cane; the batten pocket is a second thickness.
    let lap = (1f - smoothstep(.030f, .036f + pixel, toSeam)) * faint;
    let stitches = stitchDash(m.y / .055f + .4f * kin, toSeam - .020f, .0035f, .055f, pixel);
    let pocket = (1f - smoothstep(.058f, .064f + pixel, toSpar)) * faint;
    albedo *= 1f - (.06f + .22f * kin) * lap - .30f * exp(-toSeam / .02f) * faint * (1f - lap) - .20f * pocket;
    albedo = mix(albedo, vec3f(.135f, .108f, .070f), .75f * stitches);
    trans *= (1f - .38f * lap) * (1f - .6f * pocket);
    relief += .0022f * lap + .0020f * pocket;
    // The leech and the luff have been bound over with rope and rag, and are filthy with handling.
    let edge = min(uv.x, 1f - uv.x) * size.x;
    let hem = (1f - smoothstep(.045f, .055f + pixel, edge)) * faint;
    albedo *= 1f - .34f * hem - .22f * exp(-edge / .16f);
    trans *= 1f - .7f * hem;

    var sheet = AgedCanvas(albedo, trans, relief);
    // Holes have been closed with whatever was aboard: sacking, old flax, a square of somebody's blue jacket.
    let sacking = vec3f(.205f, .158f, .098f);
    let flax = vec3f(.300f, .268f, .205f);
    if (seed < 1.9f) {
        patchCanvas(&sheet, m, vec2f(.63f, .255f) * size, vec2f(.31f, .29f), .16f, sacking, pixel);
        patchCanvas(&sheet, m, vec2f(.30f, .585f) * size, vec2f(.27f, .20f), -.13f, flax, pixel);
        patchCanvas(&sheet, m, vec2f(.81f, .420f) * size, vec2f(.13f, .21f), -.11f, vec3f(.165f, .135f, .098f), pixel);
        patchCanvas(&sheet, m, vec2f(.52f, .905f) * size, vec2f(.33f, .18f), .33f, sacking * .8f, pixel);
        patchCanvas(&sheet, m, vec2f(.16f, .100f) * size, vec2f(.22f, .19f), -.04f, vec3f(.150f, .066f, .042f), pixel);
    } else {
        patchCanvas(&sheet, m, vec2f(.55f, .400f) * size, vec2f(.24f, .17f), .12f, vec3f(.170f, .073f, .046f), pixel);
        patchCanvas(&sheet, m, vec2f(.78f, .720f) * size, vec2f(.15f, .15f), -.18f, sacking, pixel);
    }
    return sheet;
}

// The double canoe's claw: mats a cubit and a half wide, plaited from pandanus leaf and sewn edge to edge along the upper spar.
// at is metres from the tack in the plane of the sail; claw runs spar to spar and tack to leech, 0 to 1.
fn agedClawMat(at: vec2f, claw: vec2f) -> AgedCanvas {
    let m = vec2f(.898f * at.x + .440f * at.y, .898f * at.y - .440f * at.x);
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    let fine = 1f - smoothstep(.0015f, .006f, pixel);
    let faint = 1f - smoothstep(.02f, .09f, pixel);
    let strips = m.x / .58f + .05f * (agedNoise(vec2f(m.y * 1.7f, 3f)) - .5f);
    let strip = floor(strips);
    let lengths = m.y / 2.3f + .37f * strip + .10f * (agedNoise(vec2f(m.x * 2f, 9f)) - .5f);
    let kin = agedHash(vec2f(strip, floor(lengths)) + 6.3f);
    let toSeam = (.5f - abs(fract(strips) - .5f)) * .58f;
    let toJoint = (.5f - abs(fract(lengths) - .5f)) * 2.3f;

    let turned = select(vec2f(.73f * m.x + .68f * m.y, .73f * m.y - .68f * m.x), vec2f(.66f * m.x - .75f * m.y, .66f * m.y + .75f * m.x), kin > .5f);
    let weave = plaited(turned + 3.7f * kin, .021f);
    let broad = agedNoise(m * vec2f(.9f, .6f) + 2.2f);
    let patchy = agedNoise(m * vec2f(3.1f, 2.3f) + 9f * kin);
    let streak = .6f * agedNoise(vec2f(at.x * 11f + 2f * patchy, at.y * .8f + 5f * kin)) + .4f * agedNoise(vec2f(at.x * 37f, at.y * 2.1f));
    // Leaf comes off the drying ground the colour of straw and goes to ash in the sun, the outer mats first.
    let ash = clamp(.24f + .80f * (broad - .5f) + .45f * (patchy - .5f) + .46f * (kin - .5f) + .26f * claw.y * claw.y, .02f, .85f);
    let depth = dot(unnamed.uCanvasColor, vec3f(.3f, .59f, .11f));
    let dye = mix(depth * vec3f(1.20f, 1f, .62f), unnamed.uCanvasColor, .70f);
    var albedo = mix(1.10f * dye, mix(vec3f(.415f, .300f, .160f), dye * .28f / max(depth, .08f), .40f), .85f * ash);
    albedo *= .80f + .28f * kin + .26f * (streak - .5f);
    albedo *= 1f + weave.z * (.42f * (weave.x - .72f) + .38f * (weave.y - .5f));
    let fibre = agedNoise(turned * vec2f(290f, 21f)) + agedNoise(turned * vec2f(21f, 290f)) - 1f;
    albedo *= 1f + .20f * fibre * fine;

    // Spray darkens the mats round the tack; mildew keeps to the spars, where she is rolled away wet.
    let reach = length(at);
    let toSpar = reach * min(sin(1.53f * claw.x), sin(1.53f * (1f - claw.x)));
    let mould = smoothstep(.46f, .74f, .6f * agedNoise(m * vec2f(5.3f, 9f) + 17f) + .4f * agedNoise(m * 23f)) * exp(-toSpar / .20f);
    albedo *= (1f - .45f * mould) * (1f - .34f * exp(-reach / .55f));
    let brine = smoothstep(.50f, .70f, .6f * agedNoise(at * 2.1f + 41f) + .4f * agedNoise(at * 8.3f)) * (1f - smoothstep(.4f, 2.2f, at.y));
    albedo = mix(albedo, vec3f(.42f, .40f, .35f), .30f * brine);
    var trans = (.20f + .26f * ash) * (1f - .4f * mould) * (1f + .45f * weave.z * (.72f - weave.x));
    var relief = .012f * agedNoise(m * vec2f(1.9f, 4.7f) + 6f) + .0014f * weave.x * weave.z;

    let lap = (1f - smoothstep(.024f, .030f + pixel, min(toSeam, toJoint))) * faint;
    let stitches = max(stitchDash(m.y / .050f + .4f * kin, toSeam - .016f, .0034f, .050f, pixel), stitchDash(m.x / .050f, toJoint - .016f, .0034f, .050f, pixel));
    albedo *= 1f - (.06f + .10f * kin) * lap - .16f * exp(-min(toSeam, toJoint) / .02f) * faint * (1f - lap);
    albedo = mix(albedo, vec3f(.150f, .098f, .048f), .75f * stitches);
    trans *= 1f - .42f * lap;
    relief += .0022f * lap;
    // Every edge is turned over a cord. The leech has had the most hands and weather on it.
    let toLeech = (1f - claw.y) * (mix(5.23f, 3.06f, claw.x) + .48f * sin(3.1416f * claw.x));
    let hem = (1f - smoothstep(.050f, .058f + pixel, min(toLeech, toSpar))) * faint;
    albedo *= 1f - .26f * hem - .20f * exp(-toLeech / .16f);
    trans *= 1f - .6f * hem;
    relief += .0020f * hem;

    var sheet = AgedCanvas(albedo, trans, relief);
    // Newer leaf let in where the old had gone through, and one square of a trader's sacking.
    patchCanvas(&sheet, m, vec2f(1.02f, 2.62f), vec2f(.27f, .22f), .14f, vec3f(.360f, .262f, .130f) * (.7f + .5f * weave.y), pixel);
    patchCanvas(&sheet, m, vec2f(2.05f, 1.46f), vec2f(.20f, .27f), -.10f, vec3f(.245f, .172f, .090f), pixel);
    patchCanvas(&sheet, m, vec2f(.42f, 3.70f), vec2f(.19f, .30f), .05f, vec3f(.340f, .240f, .115f) * (.7f + .5f * weave.y), pixel);
    patchCanvas(&sheet, m, vec2f(1.95f, 2.95f), vec2f(.24f, .17f), -.32f, vec3f(.195f, .118f, .058f), pixel);
    return sheet;
}
