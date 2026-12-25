// Gulfweed adrift in the reef seas. The current draws it into long broken lanes (weedLanes); near the eye a lane is made of
// single sprigs, each lying its own way, with slanting leaves and small gas bladders (gulfweed). Farther off only their
// share of the water is left, so a lane closes into one ragged colour.
fn turned(p: vec2<f32>, angle: f32) -> vec2<f32> {
    let c = cos(angle); let s = sin(angle);
    return vec2(c*p.x+s*p.y, c*p.y-s*p.x);
}

// How thick the weed lies, 0 to 1. x runs down the current. Most of the sea is clean: thin threads that keep breaking off,
// a few lone clumps between them, and once in a long while a place where the threads have gathered.
fn weedLanes(water: vec2<f32>) -> f32 {
    let P = vec2(256f);
    let sway = vec2(pnoise(turned(water, .6f)*.031f, P), pnoise(turned(water, 2.1f)*.043f, P))-.5f;
    let curl = pnoise(turned(water, 1.7f)*.13f, P)-.5f;
    let p = water+sway*vec2(16f, 13f)+vec2(0f, 6.5f*curl);
    // Where neighbouring streams meet: a thin crest between two bodies of water.
    let crest = 1f-abs(2f*pnoise(p*vec2(.009f, .071f), P)-1f);
    let second = 1f-abs(2f*pnoise(turned(p, .11f)*vec2(.021f, .19f)+vec2(37f, 11f), P)-1f);
    let gathered = smoothstep(.60f, .84f, pnoise(turned(water, 1.1f)*vec2(.0083f, .0117f)+vec2(71f, 5f), P));
    let whole = smoothstep(.40f, .72f, pnoise(turned(p, .07f)*vec2(.047f, .083f)+vec2(9f, 53f), P)+.12f*gathered);
    let thread = max(smoothstep(.84f-.16f*gathered, 1f, crest), .8f*smoothstep(.88f-.12f*gathered, 1f, second))*whole;
    // Torn at every size.
    let torn = .5f*pnoise(turned(p, .9f)*.23f, P)+.3f*pnoise(turned(p, 2.3f)*.61f, P)+.2f*pnoise(turned(p, 1.5f)*1.45f, P);
    let lone = .42f*smoothstep(.71f, .90f, pnoise(turned(water, 2.6f)*.29f, P))*torn;
    return max(smoothstep(.16f, .86f, thread*(.62f+.38f*gathered)*(4f*torn-1.05f)), lone);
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
    // Too fine to see from afar, where it would only glitter.
    let mottle = mix(.6f*pnoise(turned(water, .4f)*1.9f, P)+.4f*pnoise(turned(water, 1.9f)*5.3f, P), .5f, smoothstep(.12f, .7f, pixel));
    let far = vec2(smoothstep(.10f, 1f, thick+.8f*(mottle-.5f)*smoothstep(0f, .2f, thick))*.62f, .40f+.40f*mottle);
    let close = 1f-smoothstep(.022f, .085f, pixel);
    if (close <= 0f) { return far; }
    // Only the closest tangles hang deep enough to show between the sprigs.
    let tangle = .5f*pnoise(turned(water, 1.2f)*13f, P)+.5f*pnoise(turned(water, 2.7f)*29f, P);
    var cover = .30f*smoothstep(.55f, 1.1f, thick+.5f*(mottle-.5f)+.75f*(tangle-.5f));
    var tone = .12f+.34f*tangle;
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
