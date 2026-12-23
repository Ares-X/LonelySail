// A sail that has given way. uRent.x is how far the tear has run, 0 to 1; uRent.y the size of one sewn up at sea.
// uv runs luff to leech and foot to head, as in aged-canvas.wgsl; sizes below are in metres on the cloth.
struct Rent {
    // Distance to the torn edge: below zero there is no cloth left.
    edge: f32,
    thread: f32,
    fray: f32,
}

// The cloth parts down a seam, then kicks sideways along the weft at the reef band.
fn rentShape(m: vec2f, run: f32) -> f32 {
    let size = unnamed.uSailSize;
    let d = m - vec2f(.54f, .47f) * size;
    let reach = .43f * size.y * sqrt(run);
    let along = clamp(d.y / reach, -1f, 1f);
    let wander = .16f * (agedNoise(vec2f(d.y * 2.3f, 4f)) - .5f) + .05f * (agedNoise(vec2f(d.y * 11f, 9f)) - .5f);
    let gape = .17f * size.x * run * pow(1f - along * along, .7f) * (.55f + .9f * agedNoise(vec2f(d.y * 2.9f, 13f)));
    let slit = max(abs(d.x + .13f * d.y + wander) - gape, abs(d.y) - reach);
    let kick = d - vec2f(.02f * size.x, -.38f * reach);
    let across = clamp(kick.x / (.40f * size.x * sqrt(run)), 0f, 1f);
    let droop = .11f * size.y * run * (1f - across) * (.6f + .8f * agedNoise(vec2f(d.x * 3.7f, 21f)));
    let tongue = max(abs(kick.y + .22f * kick.x + .5f * wander) - droop, max(-kick.x, kick.x - .40f * size.x * sqrt(run)));
    return min(slit, tongue);
}

fn canvasRent(uv: vec2f) -> Rent {
    let m = uv * unnamed.uSailSize;
    let shape = rentShape(m, unnamed.uRent.x);
    // Warp ends hang into the gap, a few of them still holding right across.
    let yarn = agedNoise(vec2f(m.x * 74f, m.y * 1.7f));
    let weft = agedNoise(vec2f(m.x * 2.1f, m.y * 61f) + 5f);
    let thread = max(smoothstep(.62f, .92f, yarn), .8f * smoothstep(.70f, .95f, weft));
    let edge = shape + .05f * thread + .035f * (agedNoise(m * 9f) - .5f) + select(0f, .3f, yarn > .945f);
    return Rent(edge, thread, 1f - smoothstep(0f, .07f, edge));
}

fn tornCloth(sheet: ptr<function, AgedCanvas>, uv: vec2f, rent: Rent) {
    let size = unnamed.uSailSize;
    let m = uv * size;
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    // Loose fibre at the edge is paler and thinner than the sheet it came from.
    (*sheet).albedo = mix((*sheet).albedo, (*sheet).albedo * (.72f + .75f * rent.thread), rent.fray);
    (*sheet).trans = (*sheet).trans * (1f + .5f * rent.fray);
    let sewn = unnamed.uRent.y;
    if (sewn <= 0f) { return; }
    // Two lengths of spare canvas laid over the tear and stitched down at sea, in a hurry.
    let centre = vec2f(.54f, .47f) * size;
    let reach = .43f * size.y * sqrt(sewn);
    patchCanvas(sheet, m, centre + vec2f(.01f * size.x, .12f * reach), vec2f(.12f * size.x, 1.02f * reach), .12f, vec3f(.44f, .37f, .25f), pixel);
    patchCanvas(sheet, m, centre + vec2f(.20f * size.x, -.45f * reach), vec2f(.23f * size.x, .11f * size.y), -.2f, vec3f(.27f, .20f, .12f), pixel);
}
