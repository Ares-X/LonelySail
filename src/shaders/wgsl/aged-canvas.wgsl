// The Egret's mainsail: narrow cloths of coarse flax, sewn by hand, stained by rain and salt and mended wherever it has given way.
// uv runs luff to leech and foot to head; every size below is in metres on the cloth.
struct AgedCanvas {
    albedo: vec3f,
    trans: f32,
    relief: f32,
}

// A dash of twine lying across a seam: `along` counts stitches, `off` is the distance from their middle.
fn stitchDash(along: f32, off: f32, half: f32, pitch: f32, pixel: f32) -> f32 {
    let blur = pixel / pitch;
    let dash = 1f - smoothstep(.13f, .22f + blur, abs(fract(along) - .5f));
    return dash * (1f - smoothstep(half, half + .002f + pixel, abs(off))) * (1f - smoothstep(.25f, .7f, blur));
}

// Sew on a piece of whatever canvas was to hand. Its raw edge has come apart into threads.
fn patchCanvas(sheet: ptr<function, AgedCanvas>, m: vec2f, centre: vec2f, half: vec2f, turn: f32, stock: vec3f, pixel: f32) {
    let d = m - centre;
    let p = vec2f(cos(turn) * d.x + sin(turn) * d.y, cos(turn) * d.y - sin(turn) * d.x);
    if (max(abs(p.x) - half.x, abs(p.y) - half.y) > .16f) { return; }
    let seed = centre * 7.3f;
    let ragged = vec2f(agedNoise(vec2f(p.y * 9f, sign(p.x) * 3f) + seed), agedNoise(vec2f(p.x * 8f, sign(p.y) * 3f + 7f) + seed)) - .5f;
    let q = abs(p) - half + .034f * ragged;
    let edge = max(q.x, q.y) + .012f * smoothstep(-.05f, 0f, min(q.x, q.y));
    let run = select(p.x, p.y, q.x > q.y);
    let fine = 1f - smoothstep(.002f, .007f, pixel);
    let fringe = edge - .013f * mix(.4f, smoothstep(.35f, .75f, agedNoise(vec2f(run * 260f, seed.x))), fine);
    let aa = .001f + pixel;
    let body = 1f - smoothstep(-aa, aa, edge);
    let on = max(body, .8f * (1f - smoothstep(-aa, aa, fringe)));
    let soil = agedNoise(p * 5.3f + seed);
    let yarn = agedNoise(p * vec2f(26f, 118f) + seed) - .5f + agedNoise(p * vec2f(133f, 21f) + seed) - .5f;
    let cloth = stock * (.80f + .36f * soil + .34f * yarn * fine) * (1f - .25f * smoothstep(-.03f, 0f, edge));
    let shade = (1f - on) * exp(-max(edge, 0f) / .010f);
    let twine = stitchDash(run / .0135f + .9f * agedNoise(vec2f(run * 17f, seed.y)), edge + .007f + .003f * sin(run * 71f), .0062f, .0135f, pixel);
    (*sheet).albedo = mix((*sheet).albedo * (1f - .38f * shade), cloth, on);
    (*sheet).albedo = mix((*sheet).albedo, vec3f(.066f, .051f, .034f), .72f * twine);
    (*sheet).trans = (*sheet).trans * mix(1f, .50f, on) * (1f - .4f * twine);
    // The stitches gather the sheet round the patch into small radiating folds.
    (*sheet).relief += .0022f * on + .0012f * twine + .0035f * exp(-abs(edge) * 15f) * (agedNoise(vec2f(run * 17f, seed.x)) - .5f);
}

// `cloth` is the bare colour of the stock. The camp cuts its fly from the same sail.
fn agedCanvas(uv: vec2f, size: vec2f, cloth: vec3f) -> AgedCanvas {
    let m = uv * size;
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    let fine = 1f - smoothstep(.0012f, .0042f, pixel);
    let mid = 1f - smoothstep(.005f, .016f, pixel);

    // Cloths run parallel to the leech, no wider than the old loom.
    let strips = uv.x * (5.3f + .9f * uv.y) - .5f * uv.y;
    let bolt = floor(strips);
    let kin = agedHash(vec2f(bolt, 11.3f));
    let width = size.x / 5.7f;
    let toSeam = (abs(fract(strips) - .5f) - .5f) * -width;

    let broad = agedNoise(m * vec2f(.95f, .6f) + 4.1f);
    let patchy = agedNoise(m * vec2f(3.1f, 1.7f) + 9f * kin);
    let bleach = smoothstep(.22f, .80f, .5f * broad + .34f * patchy + .22f * uv.y + .22f * (kin - .5f));
    var albedo = cloth * mix(vec3f(.60f, .535f, .43f), vec3f(.98f, .97f, .93f), bleach) * (.88f + .22f * kin);
    // Uneven homespun: thick and thin places in both warp and weft, and the weave itself close to.
    let slub = (agedNoise(m * vec2f(47f, 3.3f)) - .5f + agedNoise(m * vec2f(3.7f, 55f) + 5f) - .5f) * mid;
    let ply = (agedNoise(m * vec2f(270f, 31f)) - .5f + agedNoise(m * vec2f(33f, 290f) + 3f) - .5f) * fine;
    let yarn = m / .0052f + vec2f(1.1f * agedNoise(m * vec2f(9f, 31f)), 1.1f * agedNoise(m * vec2f(31f, 9f) + 2f));
    let open = vec2f(1f) - smoothstep(vec2f(.16f), vec2f(.45f), fwidth(yarn));
    let weave = open.x * open.y * cos(6.2832f * yarn.x) * cos(6.2832f * yarn.y);
    albedo *= 1f + .13f * slub + .34f * ply + .10f * weave;

    // Rain dries from the middle outward and leaves a brown tide line; spray leaves a white one lower down.
    let low = 1f - smoothstep(.05f, .75f, uv.y);
    let pool = .62f * agedNoise(m * vec2f(1.35f, .95f) + 17f) + .28f * agedNoise(m * 4.3f + 3f) + .10f * agedNoise(m * 17f);
    let reach = .60f - .10f * low;
    let fill = smoothstep(reach - .01f, reach + .03f, pool);
    let rim = exp(-pow((pool - reach) / .018f, 2f)) + .5f * exp(-pow((pool - reach - .055f) / .009f, 2f));
    albedo *= 1f - .17f * fill;
    albedo = mix(albedo, albedo * vec3f(.62f, .49f, .33f), .42f * rim);
    let brine = .6f * agedNoise(m * vec2f(1.9f, 2.4f) + 41f) + .4f * agedNoise(m * 7.7f + 2f);
    let salt = (smoothstep(.50f, .66f, brine) * .35f ) * low * (.4f + .6f * agedNoise(m * 63f));
    albedo = mix(albedo, vec3f(.50f, .485f, .44f), .38f * salt);
    // Hands, tar from the mast, and mildew where the wet sail lay rolled on the boom.
    let handled = max(1f - smoothstep(.02f, .42f, m.y + .25f * (patchy - .5f)), .8f * (1f - smoothstep(.01f, .24f, m.x + .16f * (patchy - .5f))));
    let mould = smoothstep(.62f, .78f, agedNoise(m * 83f + 3f * agedNoise(m * 13f))) * smoothstep(.46f, .72f, agedNoise(m * 1.9f + 23f)) * mid;
    albedo *= 1f - .42f * handled - .15f * mould * (.35f + low);

    var trans = (.25f + .20f * bleach + .05f * kin) * (1f - .16f * fill) * (1f - .45f * handled) * (1f + .15f * slub + .18f * weave);
    // Folds that have been furled into the cloth for years never quite shake out.
    var relief = .013f * agedNoise(m * vec2f(1.6f, 4.4f) + 6f) + .0045f * agedNoise(m * vec2f(6.3f, 11f)) + .00035f * (slub + ply) + .00022f * weave;

    // Overlapped selvedges, two rows of twine, and the pucker each has drawn up.
    let faint = 1f - smoothstep(.02f, .09f, pixel);
    let lap = (1f - smoothstep(.011f, .014f + pixel, toSeam)) * faint;
    let count = m.y / .016f + .33f * m.x / .016f;
    let row = stitchDash(count + .3f * agedNoise(vec2f(m.y * 7f, bolt)), toSeam - .008f, .0011f, .016f, pixel);
    albedo *= 1f - .20f * lap - .16f * exp(-toSeam / .03f) * faint;
    albedo = mix(albedo, vec3f(.075f, .060f, .040f), .5f * row);
    trans *= 1f - .52f * lap;
    relief += .0016f * lap + .0045f * exp(-toSeam * 13f) * (agedNoise(vec2f(m.y * 11f, bolt * 3.1f)) - .5f) * faint;
    // Short lengths are joined end to end, never level with the next cloth.
    let joint = abs(fract(uv.y * 1.9f + .43f * bolt + .02f * patchy) - .5f) * size.y / 1.9f;
    let cross = (1f - smoothstep(.013f, .017f + pixel, joint)) * faint;
    albedo *= 1f - .17f * cross;
    trans *= 1f - .42f * cross;
    relief += .0014f * cross;

    // Reef bands carry the rows of real nettles. Every eyelet has wept rust or verdigris.
    let level = uv.y + .035f * uv.x;
    let band = select(.46f, .24f, abs(level - .24f) < abs(level - .46f));
    let above = (level - band) * size.y;
    let doubled = 1f - smoothstep(.040f, .044f + pixel, abs(above));
    let bandRow = stitchDash(m.x / .024f, abs(above) - .036f, .0016f, .024f, pixel);
    let eye = (fract(uv.x * 6f + .5f) - .5f) / 6f * size.x;
    let ring = length(vec2f(eye, above));
    let hung = smoothstep(.03f, .08f, min(uv.x, 1f - uv.x));
    let weep = exp(-pow((eye + .012f * (agedNoise(vec2f(m.y * 8f, 3f * round(uv.x * 6f))) - .5f)) / .013f, 2f)) * smoothstep(-.42f, -.02f, above) * step(above, 0f);
    albedo *= 1f - .13f * doubled;
    albedo = mix(albedo, vec3f(.075f, .060f, .040f), .7f * bandRow);
    albedo = mix(albedo, albedo * vec3f(.68f, .42f, .23f), hung * clamp(.8f * weep * (.3f + .7f * patchy) + .75f * exp(-pow(ring / .035f, 2f)), 0f, 1f));
    albedo *= 1f - .85f * hung * (1f - smoothstep(.011f, .013f + pixel, ring));
    trans *= 1f - .45f * doubled;
    relief += .0013f * doubled;

    // Corner doublings spread the pull of sheet and halyard; the hem is turned over the rope.
    let corner = min(m.x, size.x - m.x) * select(1f, 1.28f, uv.y > .54f) + min(m.y, size.y - m.y) * .87f;
    let layers = (2f - smoothstep(.46f, .465f + pixel, corner) - smoothstep(.26f, .265f + pixel, corner));
    let hem = 1f - smoothstep(.034f, .038f + pixel, min(min(m.x, size.x - m.x), min(m.y, size.y - m.y)));
    albedo *= 1f - .10f * layers - .12f * hem;
    trans *= (1f - .32f * layers) * (1f - .5f * hem);
    relief += .0015f * layers + .0012f * hem;

    var sheet = AgedCanvas(albedo, trans, relief);
    patchCanvas(&sheet, m, vec2f(.300f, .125f) * size, vec2f(.31f, .17f), -.05f, vec3f(.225f, .172f, .105f), pixel);
    patchCanvas(&sheet, m, vec2f(.735f, .655f) * size, vec2f(.15f, .29f), .06f, vec3f(.215f, .135f, .078f), pixel);
    patchCanvas(&sheet, m, vec2f(.690f, .165f) * size, vec2f(.11f, .21f), .09f, vec3f(.185f, .152f, .102f), pixel);
    patchCanvas(&sheet, m, vec2f(.790f, .115f) * size, vec2f(.14f, .10f), -.07f, vec3f(.290f, .232f, .148f), pixel);
    patchCanvas(&sheet, m, vec2f(.215f, .640f) * size, vec2f(.050f, .40f), .03f, vec3f(.390f, .325f, .215f), pixel);
    patchCanvas(&sheet, m, vec2f(.935f, .400f) * size, vec2f(.12f, .16f), .03f, vec3f(.205f, .160f, .100f), pixel);

    // One long tear was only drawn together. The twine has pulled the edges into a ridge.
    let rip = m - vec2f(.43f, .575f) * size;
    let across = rip.x + .22f * rip.y + .035f * (agedNoise(vec2f(rip.y * 9f, 2f)) - .5f);
    let span = 1f - smoothstep(.25f, .31f, abs(rip.y));
    let sewn = stitchDash(rip.y / .017f + .5f * agedNoise(vec2f(rip.y * 13f, 8f)), across, .011f, .017f, pixel) * span;
    sheet.albedo *= 1f - .6f * span * (1f - smoothstep(.0015f, .003f + pixel, abs(across)));
    sheet.albedo = mix(sheet.albedo, vec3f(.052f, .040f, .027f), .82f * sewn);
    sheet.trans *= 1f - .5f * sewn;
    sheet.relief += span * (.003f * exp(-abs(across) * 60f) + .001f * sewn);
    return sheet;
}
