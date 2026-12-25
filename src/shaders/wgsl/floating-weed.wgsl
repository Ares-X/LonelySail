// Gulfweed adrift in the reef seas. The current draws it into long broken lanes (weedLanes); near the eye a lane is made of
// single sprigs, each lying its own way, with slanting leaves and small gas bladders (gulfweed). Farther off only their
// share of the water is left, so a lane closes into one ragged colour.
fn turned(p: vec2<f32>, angle: f32) -> vec2<f32> {
    let c = cos(angle); let s = sin(angle);
    return vec2(c*p.x+s*p.y, c*p.y-s*p.x);
}

// How thick the weed lies, 0 to 1. x runs down the current.
fn weedLanes(water: vec2<f32>) -> f32 {
    let P = vec2(256f);
    let sway = vec2(pnoise(turned(water, .6f)*.031f, P), pnoise(turned(water, 2.1f)*.043f, P))-.5f;
    let p = water+sway*vec2(16f, 11f);
    // Where neighbouring streams meet: a thin crest between two bodies of water.
    let crest = 1f-abs(2f*pnoise(p*vec2(.019f, .092f), P)-1f);
    let second = 1f-abs(2f*pnoise(turned(p, .13f)*vec2(.043f, .21f)+vec2(37f, 11f), P)-1f);
    // The lanes part and gather again, and their edges are torn at every size.
    let torn = .55f*pnoise(turned(p, .9f)*.17f, P)+.29f*pnoise(turned(p, 2.3f)*.47f, P)+.16f*pnoise(turned(p, 1.5f)*1.25f, P);
    let gathered = pnoise(turned(water, 1.1f)*vec2(.024f, .037f)+vec2(71f, 5f), P);
    let lane = max(smoothstep(.62f, 1f, crest), .72f*smoothstep(.76f, 1f, second));
    return smoothstep(.40f, .92f, lane*(.36f+.62f*gathered)+1.5f*(torn-.5f)+.16f);
}

// One sprig about its own middle: share covered, and how much of that is bladder. `reach` in metres.
fn weedSprig(p: vec2<f32>, reach: f32, seed: f32, blur: f32) -> vec2<f32> {
    let arms = 3f+floor(3f*fract(seed*7.3f));
    let round = atan2(p.y, p.x)/6.2831853f*arms;
    let arm = floor(round);
    let own = hash12(vec2(arm-floor(arm/arms)*arms+3f, seed*91f));
    // Each stem leaves the middle its own way, curls, and ends where it likes.
    let q = turned(p, (arm+.5f+.5f*(own-.5f))/arms*6.2831853f);
    let stem = reach*(.52f+.48f*own);
    let along = q.x; let v = q.y-(own-.5f)*2.6f*q.x*q.x/reach;
    let out = abs(v);
    let pitch = .030f+.012f*own;
    let row = (along-.75f*out)/pitch+select(0f, .5f, v > 0f);
    let leaf = hash12(vec2(floor(row)+17f, seed*53f+arm+select(0f, 9f, v > 0f)));
    let long = (.030f+.034f*leaf)*smoothstep(stem*1.12f, stem*.45f, along);
    let taper = clamp(out/max(long, .001f), 0f, 1f);
    let half = pitch*.36f*sqrt(taper+.04f)*(1f-taper*taper);
    let blade = 1f-smoothstep(-blur, blur, abs(fract(row)-.5f)*pitch-half);
    let stalk = 1f-smoothstep(-blur, blur, out-.0035f);
    let bead = length(vec2((fract(row+.5f)-.5f)*pitch, out-.012f-.008f*leaf));
    let bladder = (1f-smoothstep(-blur, blur, bead-.0085f))*step(.30f, leaf);
    let inside = smoothstep(-.004f, .010f, along)*(1f-smoothstep(stem-.02f, stem, along));
    return vec2(max(max(blade, stalk), bladder), bladder)*inside;
}

// x: how much of the water it covers. y: from the drowned undergrowth (0) to dry gold at the top (1).
fn gulfweed(water: vec2<f32>, thick: f32, pixel: f32) -> vec2<f32> {
    let P = vec2(256f);
    let mottle = .6f*pnoise(turned(water, .4f)*1.9f, P)+.4f*pnoise(turned(water, 1.9f)*5.3f, P);
    // Under a close mat more weed hangs in the water.
    let tangle = .5f*pnoise(turned(water, 1.2f)*13f, P)+.5f*pnoise(turned(water, 2.7f)*29f, P);
    let under = smoothstep(.30f, .95f, thick+.7f*(mottle-.5f)+.75f*(tangle-.5f));
    let far = vec2(smoothstep(.06f, .85f, thick+.75f*(mottle-.5f))*.80f, .34f+.50f*mottle);
    let close = 1f-smoothstep(.022f, .085f, pixel);
    if (close <= 0f) { return far; }
    var cover = .80f*under;
    var tone = .06f+.34f*tangle;
    let blur = .0012f+.45f*pixel;
    for (var i = 0; i < 6; i++) {
        let k = f32(i);
        let cell = .34f+.10f*k;
        let q = turned(water, .37f+1.31f*k)/cell+vec2(13.7f*k, 5.9f*k);
        let id = floor(q)-floor(floor(q)/vec2(2048f))*vec2(2048f)+vec2(k*31f);
        let chance = hash12(id);
        let grown = smoothstep(0f, .22f, thick*1.7f-chance);
        if (grown <= 0f) { continue; }
        let a = hash12(id+vec2(7.1f, 2.9f)); let b = hash12(id+vec2(1.7f, 11.3f)); let c = hash12(id+vec2(23.9f, 5.3f));
        let p = (fract(q)-vec2(.5f)-(vec2(a, b)-.5f)*.16f)*cell;
        let sprig = weedSprig(turned(p, 6.2831853f*c), cell*(.28f+.13f*b)*(.5f+.5f*grown), a+.13f, blur);
        // Upper sprigs are drier and paler; an odd one lies just under.
        let light = mix(.32f+.09f*k, 1.35f, sprig.y*.7f)*(.72f+.5f*c);
        let here = sprig.x*mix(.94f, .55f, step(.8f, a));
        tone = mix(tone, light, here);
        cover = cover+(1f-cover)*here;
    }
    return mix(far, vec2(cover, tone), close);
}
