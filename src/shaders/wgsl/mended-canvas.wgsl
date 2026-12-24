// The Night Crow's square sails: flax browned in the smoke of her own tar pots, shot through, and sewn up again each time.
// uv runs leech to leech and foot to head; mean is the sail's average width and its height in metres.
// Her jib is a triangle: its cloths keep their width and lie along the leech, running out one by one at the luff.
fn mendedCanvas(uv: vec2f, mean: vec2f, jib: bool) -> AgedCanvas {
    let size = select(mean, vec2f(2f * mean.x, mean.y), jib);
    let girth = select(size.x, size.x * (1f - uv.y), jib);
    let m = vec2f(select(uv.x, 1f - uv.x, jib) * girth, uv.y * size.y);
    let seed = unnamed.uClothSeed;
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    let fine = 1f - smoothstep(.0013f, .0045f, pixel);
    let mid = 1f - smoothstep(.005f, .018f, pixel);
    let faint = 1f - smoothstep(.025f, .11f, pixel);

    let width = .54f + .05f * agedHash(vec2f(seed, 4.1f));
    let strips = m.x / width + .07f * (agedNoise(vec2f(m.y * .7f, seed)) - .5f);
    let bolt = floor(strips);
    let kin = agedHash(vec2f(bolt, seed + 3f));
    let toSeam = min(fract(strips), 1f - fract(strips)) * width;
    let lengths = m.y / 2.3f + 5.3f * kin;
    let toJoint = min(fract(lengths), 1f - fract(lengths)) * 2.3f;
    let cut = agedHash(vec2f(bolt + 31f * floor(lengths), seed + 11f));

    // Smoke went in from the foot, sun took it out again at the head and along the folds.
    let broad = agedNoise(m * vec2f(.55f, .38f) + seed);
    let cloud = agedNoise(m * vec2f(1.9f, 1.1f) + vec2f(2.1f * broad, 9f * kin));
    let streak = agedNoise(vec2f(m.x * 8.1f, m.y * .6f) + seed);
    let worn = smoothstep(.36f, .82f, .40f * broad + .26f * cloud + .20f * streak + .16f * (cut - .4f) + .20f * uv.y);
    let slub = (agedNoise(m * vec2f(43f, 3.1f)) - .5f + agedNoise(m * vec2f(3.4f, 51f) + 5f) - .5f) * mid;
    let ply = (agedNoise(m * vec2f(250f, 29f)) - .5f + agedNoise(m * vec2f(31f, 270f) + 3f) - .5f) * fine;
    let cloth = overOldCloth(unnamed.uCanvasColor, select(.34f, .55f, jib));
    var albedo = cloth * mix(vec3f(.86f, .74f, .64f), vec3f(2.35f, 1.98f, 1.60f), worn) * (.82f + .32f * kin) * (1f + .17f * slub + .34f * ply);
    let pool = .62f * agedNoise(m * vec2f(1.0f, .8f) + 17f) + .28f * agedNoise(m * 3.6f + 3f) + .10f * agedNoise(m * 14f);
    albedo = mix(albedo, albedo * vec3f(.55f, .46f, .36f), .50f * exp(-pow((pool - .57f) / .018f, 2f)));
    let low = 1f - smoothstep(.02f, .45f, uv.y);
    let salt = smoothstep(.50f, .70f, .6f * agedNoise(m * vec2f(1.8f, 2.3f) + 41f) + .4f * agedNoise(m * 8.3f)) * low;
    albedo = mix(albedo, vec3f(.30f, .28f, .24f), .26f * salt);

    var trans = (.12f + .26f * worn) * (1f + .22f * slub);
    var relief = .015f * agedNoise(m * vec2f(1.3f, 3.1f) + 6f) + .005f * agedNoise(m * vec2f(5.7f, 9.1f)) + .0004f * (slub + ply);

    let lap = (1f - smoothstep(.013f, .018f + pixel, toSeam)) * faint;
    let row = stitchDash(m.y / .026f + .4f * agedNoise(vec2f(m.y * 6f, bolt)), toSeam - .014f, .0022f, .026f, pixel);
    let joint = (1f - smoothstep(.015f, .020f + pixel, toJoint)) * faint;
    let ends = stitchDash(m.x / .026f, toJoint - .017f, .0022f, .026f, pixel);
    albedo *= (1f - .30f * max(lap, joint)) * (1f - .18f * exp(-toSeam / .035f) * faint);
    albedo = mix(albedo, vec3f(.205f, .170f, .118f), .60f * max(row, ends));
    trans *= 1f - .60f * max(lap, joint);
    relief += .0020f * max(lap, joint) + .007f * exp(-toSeam * 12f) * (agedNoise(vec2f(m.y * 8f, bolt * 3.1f)) - .5f) * faint;

    let side = min(m.x, girth - m.x);
    let corner = side + min(m.y, size.y - m.y) * .85f;
    let layers = 2f - smoothstep(.62f, .63f + pixel, corner) - smoothstep(.34f, .35f + pixel, corner);
    let hem = 1f - smoothstep(.040f, .046f + pixel, min(side, min(m.y, size.y - m.y)));
    albedo *= 1f - .12f * layers - .16f * hem;
    trans *= (1f - .36f * layers) * (1f - .55f * hem);
    relief += .0018f * layers + .0015f * hem;

    var sheet = AgedCanvas(albedo, trans, relief);
    // No two patches came out of the same locker: hammock grey, a square of the old jib, red bunting off a prize, sacking.
    // The jib was thought worth better cloth.
    for (var i = 0; i < select(6, 4, jib); i++) {
        let key = seed + 7.7f * f32(i);
        let at = vec2f(.08f + .84f * agedHash(vec2f(key, 1.3f)), .10f + .78f * agedHash(vec2f(key, 5.9f)));
        let half = vec2f(.12f + .24f * agedHash(vec2f(key, 9.1f)), .12f + .30f * agedHash(vec2f(key, 3.7f)));
        let pick = agedHash(vec2f(key, 8.3f));
        var stock = vec3f(.168f, .118f, .066f);
        if (pick > .30f) { stock = vec3f(.122f, .114f, .098f); }
        if (pick > .52f) { stock = vec3f(.295f, .248f, .176f); }
        if (pick > .80f) { stock = vec3f(.128f, .040f, .028f); }
        if jib { stock = mix(cloth, stock, .30f) * 1.15f; }
        patchCanvas(&sheet, m, at * size, half, .30f * (agedHash(vec2f(key, 2.2f)) - .5f), stock, pixel);
    }
    // Rents only drawn together with tarred twine.
    for (var i = 0; i < 3; i++) {
        let key = seed + 5.3f * f32(i);
        let lean = .9f * (agedHash(vec2f(key, 6.1f)) - .5f);
        let d = m - vec2f(.15f + .70f * agedHash(vec2f(key, 7.7f)), .18f + .60f * agedHash(vec2f(key, 4.4f))) * size;
        let along = d.y - lean * d.x;
        let off = d.x + lean * d.y + .04f * (agedNoise(vec2f(along * 8f, key)) - .5f);
        let span = 1f - smoothstep(.24f, .32f, abs(along));
        let sewn = stitchDash(along / .028f, off, .017f, .028f, pixel) * span;
        sheet.albedo *= 1f - .6f * span * (1f - smoothstep(.002f, .004f + pixel, abs(off)));
        sheet.albedo = mix(sheet.albedo, vec3f(.021f, .017f, .013f), .85f * sewn);
        sheet.relief += span * .0035f * exp(-abs(off) * 45f);
    }
    return sheet;
}
