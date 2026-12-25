// Timber that has worked for decades: scanned boards (assets/harbour/wood-*), silvered, tarred, rubbed and split.
// Every board brings the cut it was sawn to in vUV: metres along the grain, and across the grain as a whole number that
// picks one of the scan's boards plus the fraction from edge to edge. Its vertex colour is no colour but its history:
// x what is left of the pitch or paint, y how far it is rubbed bare (negative: grime in a corner), z how new the stock is,
// plus twice the kind of timber (or, on painted boards, of paint) as numbered in src/vessels/parts/aged-timber.js.
struct AgedTimber {
    albedo: vec3f,
    gloss: f32,
    normal: vec3f,
    spec: f32,
    film: f32,
}

// What a yard built with. Albedos are linear, for a board of average light and dark in the scan.
struct Stock {
    aged: vec3f,      // gone grey in the weather
    heart: vec3f,     // tint of the scanned grain where the grey has not reached
    fresh: vec3f,     // a board put in lately
    trodden: vec3f,   // rubbed pale by feet and ropes
    handled: vec3f,   // rubbed dark by hands
    coat: vec3f,      // pitch, oil or paint over it
    grey: f32,        // how much of it has turned
    room: f32,        // spacing of the frames, and so of its fastenings, in metres
    first: f32,
    sheer: f32,       // no nail weeps above this height
    lime: f32,        // seams payed with lime putty instead of pitch
    water: f32,       // how far the sea has wetted her above the drawn waterline, in metres
    hulls: f32,       // how far each hull lies off the middle line, in metres
}
fn stockOf(kind: f32, painted: bool) -> Stock {
    var stock = Stock(vec3f(.208f, .191f, .163f), vec3f(1.55f), vec3f(.225f, .152f, .087f), vec3f(.36f, .312f, .238f),
        vec3f(.150f, .083f, .040f), vec3f(.0185f, .0162f, .0135f), .70f, .565f, -3.15f, .60f, 0f, 0f, 0f);
    if (painted && kind < .5f) { stock.coat = vec3f(.112f, .118f, .083f); }
    if (kind > 4.5f) {
        // Breadfruit wood off a low island: sunned to bone, oiled by hands, blacked below with soot and sap. She has no nail in her.
        stock.aged = vec3f(.262f, .213f, .150f);
        stock.heart = vec3f(1.85f, 1.42f, 1.02f);
        stock.fresh = vec3f(.300f, .180f, .082f);
        stock.trodden = vec3f(.385f, .318f, .224f);
        stock.handled = vec3f(.165f, .090f, .040f);
        stock.coat = vec3f(.0225f, .0185f, .0150f);
        stock.grey = .68f;
        stock.room = 1000f;
        stock.first = 99f;
        stock.sheer = -9f;
        stock.hulls = 1.36f;
    } else if (kind > 3.5f) {
        // Northern oak under years of tar and gun smoke. Her new wood is whatever fir a port could sell.
        stock.aged = vec3f(.132f, .108f, .082f);
        stock.heart = vec3f(1.02f, .80f, .60f);
        stock.fresh = vec3f(.262f, .186f, .108f);
        stock.trodden = vec3f(.262f, .218f, .160f);
        stock.handled = vec3f(.074f, .046f, .027f);
        stock.coat = vec3f(.0265f, .0205f, .0150f);
        if painted { stock.coat = vec3f(.225f, .122f, .050f); }
        stock.grey = .55f;
        stock.room = .60f;
        stock.first = -5.55f;
        stock.sheer = 1.05f;
    } else if (kind > 2.5f && !painted) {
        // Oak charred against the worm. Its replacement grows back in the night, and is no longer oak.
        stock.aged = vec3f(.088f, .076f, .064f);
        stock.heart = vec3f(.70f, .56f, .45f);
        stock.fresh = vec3f(.027f, .037f, .035f);
        stock.trodden = vec3f(.150f, .117f, .083f);
        stock.handled = vec3f(.052f, .070f, .066f);
        stock.coat = vec3f(.0165f, .0158f, .0162f);
        stock.grey = .50f;
        stock.room = .72f;
        stock.first = -12.6f;
        stock.sheer = 1.95f;
        stock.water = .20f;
    } else if (kind > .5f) {
        // Southern hardwood, oiled every season: red-brown where the oil has held, a warm drab where it has not.
        stock.aged = vec3f(.245f, .192f, .138f);
        stock.heart = vec3f(1.32f, 1.02f, .86f);
        stock.fresh = vec3f(.190f, .098f, .048f);
        stock.trodden = vec3f(.255f, .204f, .146f);
        stock.handled = vec3f(.105f, .046f, .022f);
        stock.coat = vec3f(.0600f, .0305f, .0165f);
        stock.grey = .60f;
        stock.room = .74f;
        stock.first = -3.9f;
        stock.sheer = .92f;
        stock.lime = 1f;
        if painted {
            stock.coat = vec3f(.180f, .042f, .023f);
            if (kind > 1.5f) { stock.coat = vec3f(.42f, .395f, .33f); }
            if (kind > 2.5f) { stock.coat = vec3f(.014f, .013f, .012f); }
        }
    }
    return stock;
}

fn agedNoise(p: vec2f) -> f32 {
    var q = p;
    return stoneNoise(&q);
}
fn agedHash(p: vec2f) -> f32 {
    var q = p;
    return stoneHash(&q);
}

// Froth and suds on a deck that is still draining: x along, y across the ship, in metres.
fn deckSuds(plane: vec2f, deckFilm: f32) -> f32 {
    // The free water retreats to the low rail before the wood dries.
    let across = abs(plane.y);
    let drift = agedNoise(vec2(plane.x*3.1f,across*2.3f-unnamed.uT*.7f));
    let clotUV = vec2(plane.x*27f+2.7f*drift,across*11f+1.9f*drift-unnamed.uT*2.2f);
    let clot = agedNoise(clotUV);
    let bubbleUV = vec2(.8f*clotUV.x-.6f*clotUV.y,.6f*clotUV.x+.8f*clotUV.y)*2.7f+vec2(1.3f*clot);
    let bubble = agedNoise(bubbleUV);
    let pop = agedNoise(vec2(.6f*bubbleUV.x-.8f*bubbleUV.y,.8f*bubbleUV.x+.6f*bubbleUV.y)*2.3f);
    // Clots crowd the low rail and break up from their thin edges as the film drains.
    let rim = smoothstep(.70f,1.12f,across+.42f*deckFilm+.34f*(drift-.5f))*deckFilm;
    let mass = .46f*clot+.32f*bubble+.22f*pop;
    let blur = .05f+.3f*smoothstep(.2f,1.2f,max(fwidth(bubbleUV.x),fwidth(bubbleUV.y)));
    let wear = mix(.80f,.47f,rim);
    return smoothstep(wear-blur,wear+blur,mass)*smoothstep(0f,.2f,rim)*(.55f+.45f*pop);
}

fn agedTimber(kind: f32, N: vec3f) -> AgedTimber {
    let deck = kind == 48f;
    let spar = kind == 50f;
    let wide = vec2f(1f / 1.9f, .84f * 78.769f / 1024f);
    let uv = vUV_1;
    let dx = dpdx(uv) * wide;
    let dy = dpdy(uv) * wide;
    // Metres of wood under one pixel, taking a board as 12 cm wide.
    let pixel = max(length(vec2f(dpdx(uv.x), dpdy(uv.x))), .12f * length(vec2f(dpdx(uv.y), dpdy(uv.y))));
    let offset = vW_1 - unnamed.uModel[3].xyz;
    let here = vec3f(dot(offset, unnamed.uModel[0].xyz), dot(offset, unnamed.uModel[1].xyz), dot(offset, unnamed.uModel[2].xyz));

    let kind_1 = floor(.5f * vC_1.z + .01f);
    let painted = kind == 51f;
    let cane = spar && kind_1 == 2f;
    let yard = stockOf(kind_1, painted);
    // Only the outside of a plank meets the sea. Its inner face weathers like the rest of the joinery.
    let shell = kind == 47f && dot(N, unnamed.uModel[0].xyz) * sign(here.x - yard.hulls * sign(here.x)) > -.3f;

    // A round spar shows four faces of the scan in turn, each fading into the next so no joint runs up the mast.
    let group = 4f * floor(uv.y / 4f);
    let turn = uv.y - group;
    var band = floor(uv.y);
    let f = fract(uv.y);
    var scan = BoardScan(vec3f(.121f, .074f, .044f), .8f, vec3f(0f, 0f, 1f));
    if (unnamed.uSurfaceReady != 0u) {
        scan = scanBoard(band, f, uv.x, dx, dy);
        if spar {
            let next = floor(turn + .5f);
            let other = scanBoard(group + next - 4f * floor(next / 4f) + 57f, fract(turn + .5f), uv.x + .83f, dx, dy);
            let share = smoothstep(.2f, .45f, abs(f - .5f));
            scan = BoardScan(mix(scan.colour, other.colour, share), mix(scan.rough, other.rough, share), mix(scan.bump, other.bump, share));
        }
    }
    if spar { band = group; }
    let across = select(uv.y, turn, spar);
    let kin = agedHash(vec2f(band, 3.7f));
    let light = dot(scan.colour, vec3f(.3f, .59f, .11f)) / .083f;
    let near = 1f - smoothstep(.0012f, .006f, pixel);
    let broad = agedNoise(vec2f(uv.x * 1.35f + 9f * kin, across * .9f + 5f * kin));
    let close = 1f - smoothstep(.0004f, .0018f, pixel);
    let fibre = mix(.5f, agedNoise(vec2f(uv.x * 4.5f, across * 31f)), near) + .8f * close * (agedNoise(vec2f(uv.x * 23f, across * 118f)) - .5f);

    // Salt and sun have taken the brown out of old boards; a replaced one is still the colour of honey.
    let stock = clamp(vC_1.z - 2f * kind_1, 0f, 1f);
    let rub = clamp(vC_1.y, 0f, 1f);
    let grime = clamp(-vC_1.y, 0f, 1f);
    let silver = yard.aged * light;
    var wood = mix(scan.colour * yard.heart, silver, clamp(yard.grey - .55f * stock + .7f * (broad - .5f), 0f, 1f));
    wood = mix(wood, yard.fresh * light, .80f * smoothstep(.45f, .9f, stock));
    wood *= (.74f + .5f * kin) * (.88f + .24f * fibre);
    let burnish = rub * smoothstep(.12f, .62f, .55f * broad + .45f * light * .6f + .5f * rub);
    // Boots leave old boards pale; hands leave sound ones dark and close-grained.
    let handled = smoothstep(.55f, .8f, stock);
    wood = mix(wood, mix(yard.trodden, yard.handled, handled) * (.55f + .45f * light), .8f * burnish);

    // What is left of the coat keeps to the low grain and lets go in flakes with a crisp edge.
    let hold = .36f * agedNoise(vec2f(uv.x * 2.3f + 31f * kin, across * 2.7f)) + .24f * agedNoise(vec2f(uv.x * 13f, across * 9f + 17f * kin))
        + .18f * mix(.5f, agedNoise(vec2f(uv.x * 47f, across * 37f + 5f * kin)), near) + .22f * clamp(1.5f - light, 0f, 1f);
    let edge = .035f + .16f * smoothstep(.002f, .02f, pixel);
    let left = vC_1.x * 1.08f - .16f - hold * .86f;
    let coat = smoothstep(-edge, edge, left) * (1f - .9f * burnish);
    let dressing = yard.coat * select(.6f + .55f * light, (.62f + .38f * light) * (.8f + .4f * broad), painted);
    var albedo = mix(wood, dressing, coat * select(.93f, .88f, painted));

    // A flake lets go from its edge: a lifted, greyer lip runs round each island.
    albedo *= 1f + .55f * near * coat * exp(-pow((left - edge) / .035f, 2f));

    // Drying checks: each opens along the grain, widest in its middle, and closes again within an arm's length.
    let reach = uv.x / .62f + 5f * kin;
    let place = agedHash(vec2f(floor(reach), band + .7f));
    let tip = 1f - pow(abs(2f * fract(reach) - 1f) / (.45f + .5f * place), 2f);
    let line = .18f + .64f * agedHash(vec2f(band + .3f, floor(reach))) + .10f * (agedNoise(vec2f(uv.x * 7f, band)) - .5f);
    let gape = .0017f * max(tip, 0f) * step(.42f, place) * (1f - .8f * coat);
    let split = (1f - smoothstep(.4f * gape, gape + .7f * pixel, .13f * abs(f - line))) * min(1f, gape / (.5f * pixel));
    albedo *= 1f - .8f * split;
    var relief = .0009f * coat + .0005f * fibre * near - .0019f * split;
    if cane {
        // Bamboo: a hard skin gone from straw to grey, blotched with mildew, and a pale ring over a dark scar at every node.
        let node = (fract(uv.x / .31f + .5f) - .5f) * .31f;
        let blot = agedNoise(vec2f(uv.x * 7f, turn * 2.1f + 13f * kin)) * .6f + .4f * agedNoise(vec2f(uv.x * 37f, turn * 9f));
        let thread = agedNoise(vec2f(uv.x * 3.1f, turn * 47f)) - .5f;
        let culm = mix(vec3f(.205f, .180f, .138f), vec3f(.262f, .196f, .100f), clamp(1.2f * stock + .5f * (broad - .5f), 0f, 1f));
        albedo = culm * (.80f + .30f * kin + .30f * thread * near) * (1f - .52f * smoothstep(.52f, .74f, blot)) * (1f - .75f * split);
        albedo *= 1f - .55f * exp(-pow((node + .004f) / .0045f, 2f)) * near;
        albedo = mix(albedo, vec3f(.33f, .30f, .24f), .45f * exp(-pow((node - .012f) / .009f, 2f)) * near);
        relief = .0004f * thread * near - .0015f * split;
        scan.bump = vec3f(0f, 0f, 1f);
        scan.rough = .55f + .3f * blot;
    }

    if (kind_1 == 3f && !painted) {
        // What the sea lays down in place of oak has growth lines like a shell, and a skin that never looks quite dry.
        let grown = smoothstep(.86f, .96f, stock);
        let ring = uv.x * (5f + 3f * kin) + 1.6f * (f - .5f) * (f - .5f) + 2.6f * broad + .9f * agedNoise(vec2f(uv.x * 9f, across * 5f));
        let fan = mix(.45f, pow(fract(ring), 3f), 1f - smoothstep(.15f, .5f, fwidth(ring))) * (.5f + .8f * fibre);
        albedo = mix(albedo, yard.fresh * (.62f + .75f * fan + .5f * broad), .88f * grown);
        relief += .0016f * fan * grown;
        scan.rough = mix(scan.rough, .36f, grown);
    }

    var damp = unnamed.uWet * (.78f + .22f * broad);
    let up = smoothstep(.3f, .95f, N.y);
    var film = 0f;
    var landing = 1f;
    if shell {
        // Pitch and weed below the load line, a crust of salt where the topsides dry between seas.
        let beam = here.z + .9f * here.x;
        let swash = (here.y - yard.water) / (1f + 4f * yard.water) + .055f * (agedNoise(vec2f(beam * 1.7f, 2.3f)) - .5f) + .05f * (agedNoise(vec2f(beam * 9f, here.y * 5f)) - .5f);
        let weed = 1f - smoothstep(.10f, .235f, swash);
        let moss = agedNoise(vec2f(beam * 21f, here.y * 9f));
        albedo = mix(albedo, mix(vec3f(.016f, .019f, .012f), vec3f(.040f, .058f, .020f), moss * moss) * (.6f + .5f * light), .9f * weed);
        let crust = smoothstep(.40f, .72f, .6f * agedNoise(vec2f(beam * 3.1f, here.y * 19f)) + .4f * agedNoise(vec2f(beam * 27f, here.y * 31f)));
        let line = smoothstep(.17f, .25f, swash) * (1f - smoothstep(.27f, .43f, swash));
        albedo = mix(albedo, vec3f(.30f, .295f, .265f) * (.7f + .3f * light), (.5f - .2f * yard.lime - yard.water) * line * crust);
        // The clenched fastenings weep rust down the strakes at every frame.
        let frame = round((here.z - yard.first) / yard.room);
        let from = here.z - yard.first - yard.room * frame;
        let bleed = agedHash(vec2f(frame, select(1.3f, 6.1f, here.x > 0f)));
        let wander = .014f * (agedNoise(vec2f(here.y * 7f, frame)) - .5f);
        let streak = exp(-pow((from + wander) / (.008f + .02f * bleed), 2f)) * smoothstep(.12f, .3f, here.y - yard.water) * (1f - smoothstep(yard.sheer - .1f, yard.sheer, here.y));
        let run = streak * smoothstep(.25f, .9f, bleed) * (.45f + .55f * agedNoise(vec2f(here.y * 11f, 4f * frame + here.z * 160f)));
        let head = length(vec2f(from, (f - .17f) * .115f));
        let nail = (1f - smoothstep(.006f, .0085f + pixel, head)) * near * step(abs(here.x), 1.2f + .4f * yard.lime);
        let halo = exp(-pow(head / .03f, 2f)) * (.3f + .7f * bleed);
        albedo = mix(albedo, albedo * vec3f(1.15f, .52f, .24f) + vec3f(.030f, .0085f, .0015f), clamp(.85f * run + .55f * halo * step(.2f, here.y), 0f, 1f));
        albedo = mix(albedo, vec3f(.034f, .020f, .013f), .85f * nail);
        relief -= .0016f * nail;
        // Weed and dirt pack the lap between two strakes, so its thin upper edge never shines.
        landing = smoothstep(.085f, .15f, min(f, 1f - f));
        albedo *= .45f + .55f * landing;
        if (yard.lime > 0f) {
            // Lime and oil, pale where it is sound. It has cracked out of a good third of the seams.
            let putty = (1f - smoothstep(.022f, .040f + 4f * pixel, min(f, 1f - f))) * smoothstep(.40f, .52f, agedNoise(vec2f(here.z * 1.9f, 3.1f * round(uv.y) + select(0f, 9f, here.x > 0f)))
                + .22f * (agedNoise(vec2f(here.z * 23f, uv.y)) - .5f));
            albedo = mix(albedo, vec3f(.27f, .25f, .205f) * (.7f + .5f * broad), .72f * putty * smoothstep(.16f, .32f, here.y) * (1f - smoothstep(.006f, .03f, pixel)));
        }
        var washUV = vec2f(beam, here.y);
        var washGrain = light * .6f;
        let moisture = hullMoisture(&washUV, &washGrain);
        damp = moisture.x;
        film = moisture.y;
        relief = relief * (1f - .5f * film) + moisture.z;
    } else {
        if deck {
            // Trenails over each beam. The wood is stained round them and boot soles have left them proud.
            let from = here.z + 3.15f - .565f * round((here.z + 3.15f) / .565f);
            let head = length(vec2f(from + .012f * (kin - .5f), (abs(f - .5f) - .27f) * .125f));
            albedo *= 1f - .34f * agedHash(vec2f(band, round(here.z / .565f))) * exp(-pow(head / .019f, 2f));
            let peg = 1f - smoothstep(.0075f, .0095f + pixel, head);
            albedo = mix(albedo, vec3f(.050f, .031f, .020f) * light, .8f * peg * near);
            relief += .0007f * peg * near;
            film = max(film, smoothstep(.015f, .44f, vWash_1.y));
            damp = max(damp, max(smoothstep(0f, .3f, vWash_1.x), film));
        }
        // Rain lies in the worn hollows; elsewhere it only soaks in and runs off.
        let hollow = .52f * agedNoise(here.zx * vec2f(1.7f, 3.4f)) + .30f * agedNoise(vec2f(uv.x * 5f, across * 1.7f)) + .24f * clamp(1.35f - light, 0f, 1f);
        film = max(film, unnamed.uWet * mix(.16f + .2f * fibre, .3f + .7f * smoothstep(.38f, .58f, hollow), up));
        relief *= 1f - .9f * film;
    }
    // Seams hold dirt, not light: no water lies there to catch the sky.
    let open = landing * (1f - smoothstep(.12f, .5f, grime));
    film *= open * select(1f, .30f, cane);
    albedo *= 1f - .9f * grime;
    // Bare wood drinks the wet and goes dark. Oil and paint shed it.
    albedo *= mix(vec3f(1f), mix(vec3f(.40f, .385f, .385f), vec3f(.78f, .76f, .75f), coat), damp);
    if (deck && film > 0f && vWash_1.y > 0f) {
        albedo = mix(albedo, vec3f(.72f, .8f, .78f), .68f * deckSuds(here.zx, smoothstep(.015f, .44f, vWash_1.y)));
    }

    // The scan's relief along and across this board, then the shakes, flakes and nail heads.
    let px = dpdx(vW_1);
    let a = cross(dpdy(vW_1), N);
    let b = cross(N, px);
    let det = dot(px, a);
    let gu = (a * dx.x + b * dy.x) * sign(det);
    let gv = (a * dx.y + b * dy.y) * sign(det);
    let lift = 1.15f * (1f - .9f * film);
    var normal = N * max(scan.bump.z, .2f) + lift * (gu * scan.bump.x * inverseSqrt(max(dot(gu, gu), 1e-16f)) - gv * scan.bump.y * inverseSqrt(max(dot(gv, gv), 1e-16f)));
    normal = normalize(normal);
    let slope = (a * dpdx(relief) + b * dpdy(relief)) * sign(det) / max(abs(det), 1e-8f);
    normal = normalize(normal - slope / (1f + .9f * length(slope)));
    let smoothness = clamp(1f - scan.rough + .35f * burnish + .12f * coat, 0f, 1f);
    let polish = burnish * handled;
    // Standing water on a board is a second surface over it, a good deal brighter than the damp wood of the topsides.
    return AgedTimber(albedo, mix(mix(6f, 26f, smoothness) + 24f * polish, 84f, film), normal,
        open * mix(.008f + .05f * smoothness * smoothness + .12f * polish, select(.75f, .40f, shell), film), select(1.9f, 1f, shell) * film);
}

// Iron that nobody has painted for years: scale and pitting over what is left of the black.
fn rustedIron(N: vec3f) -> AgedTimber {
    let offset = vW_1 - unnamed.uModel[3].xyz;
    let here = vec3f(dot(offset, unnamed.uModel[0].xyz), dot(offset, unnamed.uModel[1].xyz), dot(offset, unnamed.uModel[2].xyz));
    let q = here.zy + here.x * vec2f(.68f, -.54f);
    let pixel = max(fwidth(q.x), fwidth(q.y));
    let scale = agedNoise(q * 19f);
    let pit = mix(.5f, agedNoise(q * 118f + 2f * scale), 1f - smoothstep(.002f, .009f, pixel));
    let rust = smoothstep(.36f, .64f, .58f * scale + .42f * pit);
    var albedo = mix(vec3f(.040f, .037f, .034f), mix(vec3f(.046f, .023f, .014f), vec3f(.115f, .056f, .029f), pit * pit), .92f * rust);
    // Painted plate brings its colour; bare iron is grey. The coat lifts in sheets, and rust weeps down from every seam.
    // Each octave is turned and bent, or the edges of the flakes would follow the lattice of the noise.
    var bare = rust;
    let tint = max(vC_1.x, max(vC_1.y, vC_1.z)) - min(vC_1.x, min(vC_1.y, vC_1.z));
    if (tint > .06f) {
        // Laid round the tower. The cut comes 15 degrees off the back, under one of the ribs of the iron cone.
        let wrap = vec2f(1.9f * atan2(.966f * here.z + .259f * here.x, .966f * here.x - .259f * here.z), here.y);
        let bend = wrap + .16f * vec2f(agedNoise(wrap * 3.1f + 4f), agedNoise(wrap.yx * 2.7f + 11f));
        let turned = vec2f(.80f * bend.x - .60f * bend.y, .60f * bend.x + .80f * bend.y);
        let again = vec2f(.28f * bend.x + .96f * bend.y, -.96f * bend.x + .28f * bend.y);
        let sheet = .50f * agedNoise(bend * 1.3f + 7f) + .24f * agedNoise(turned * 4.3f) + .14f * agedNoise(again * 11.9f)
            + .08f * agedNoise(turned * 31f) + .04f * agedNoise(again * 73f);
        let weep = agedNoise(wrap * vec2f(9f, .55f));
        let gone = smoothstep(-.016f, .016f, sheet - .60f);
        let stain = max(.55f * smoothstep(.62f, .85f, weep), .6f * smoothstep(-.09f, 0f, sheet - .60f));
        let coat = vC_1 * (.74f + .26f * agedNoise(turned * 2.3f) + .10f * agedNoise(again * 41f));
        albedo = mix(mix(coat, vec3f(.105f, .043f, .021f), stain), albedo * 1.35f, gone);
        bare = mix(.55f, rust, gone);
    }
    let wet = unnamed.uWet;
    albedo *= 1f - .45f * wet;
    let relief = .0014f * bare + .0013f * pit;
    let px = dpdx(vW_1);
    let a = cross(dpdy(vW_1), N);
    let b = cross(N, px);
    let det = dot(px, a);
    let slope = (a * dpdx(relief) + b * dpdy(relief)) * sign(det) / max(abs(det), 1e-8f);
    return AgedTimber(albedo, mix(mix(26f, 9f, bare), 80f, .7f * wet), normalize(N - slope / (1f + 1.5f * length(slope))), mix(mix(.42f, .05f, bare), .3f, .6f * wet), .25f * wet);
}
