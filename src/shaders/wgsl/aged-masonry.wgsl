// The wall of an old light: rough courses of stone under coats of limewash that the weather has been taking back.
// The vertex colour is the paint. The material says the rest: 54 round about the mesh's own axis, 55 flat, +2 for a dark
// volcanic stone and +4 for pale coral rock; the fraction is how much of the lime is gone, in eighths. 62 is one hewn
// block of the first stone that never had any lime, and there the fraction is its own tone.
struct WallPoint {
    at: vec2f,    // metres along the wall and up it
    turn: f32,    // where a round wall closes: the distance to the same point counted the other way round
    share: f32,   // and how much of it to take
}

fn wallNoise(w: WallPoint, scale: vec2f, offset: vec2f) -> f32 {
    let here = agedNoise(w.at * scale + offset);
    if (w.share <= 0f) { return here; }
    return mix(here, agedNoise((w.at - vec2f(w.turn, 0f)) * scale + offset), w.share);
}

fn agedMasonry(material: f32, N: vec3f) -> AgedTimber {
    let kind = floor(material) - 54f;
    let hewn = kind > 5.5f;
    let gone = select(fract(material), 2f, hewn);
    let round = !hewn && kind - 2f * floor(kind * .5f) < .5f;
    let stoneKind = select(floor(kind * .5f), 0f, hewn);
    let offset = vW_1 - unnamed.uModel[3].xyz;
    let here = vec3f(dot(offset, unnamed.uModel[0].xyz), dot(offset, unnamed.uModel[1].xyz), dot(offset, unnamed.uModel[2].xyz));
    let pixel = max(length(dpdx(offset)), length(dpdy(offset)));
    let top = smoothstep(.7f, .9f, abs(N.y));

    var wall = WallPoint(vec2f(0f, here.y), 1f, 0f);
    let bearing = atan2(here.z, here.x);
    let radius = 2f;
    if round {
        wall.at.x = bearing * radius;
        wall.turn = TAU_WALL * radius;
        wall.share = .5f * smoothstep(2.6f, 3.1415926f, abs(bearing));
        if (bearing < 0f) { wall.turn = -wall.turn; }
    } else {
        wall.at.x = dot(here, normalize(vec3f(N.z, 0f, -N.x) + vec3f(1e-5f, 0f, 0f)));
        // A block's rough faces turn a little from one triangle to the next. Its grain must not.
        if hewn { wall.at.x = select(here.x, here.z, abs(N.x) > abs(N.z)); }
    }
    wall.at = mix(wall.at, here.xz, step(.5f, top));

    let near = 1f - smoothstep(.004f, .02f, pixel);
    let mid = 1f - smoothstep(.025f, .13f, pixel);
    let broad = wallNoise(wall, vec2f(.41f, .29f), vec2f(3.1f));
    let patchy = wallNoise(wall, vec2f(1.7f, 1.3f), vec2f(7.7f, 1.9f));
    let lump = wallNoise(wall, vec2f(5.3f, 6.1f), vec2f(1.3f * patchy));
    let grit = mix(.5f, wallNoise(wall, vec2f(31f, 37f), vec2f(2.7f * lump)), near);

    // No two courses are of one height, nor two stones of one length. The trowel has lost the joints here and there.
    let rise = (wall.at.y + .035f * (lump - .5f)) / .37f;
    let level = rise + .22f * sin(rise * 1.9f);
    let course = floor(level);
    let pick = agedHash(vec2f(course, 4.7f + 11f * stoneKind));
    var along = wall.at.x / (.46f + .3f * pick) + 7f * pick;
    var count = 0f;
    if round {
        count = floor(17f + 9f * pick);
        along = (bearing / TAU_WALL + .5f + .004f * (patchy - .5f)) * count + pick;
    }
    let column = floor(along);
    let cut = select(agedHash(vec2f(select(column, column - count * floor(column / max(count, 1f)), round), course)), fract(material), hewn);
    let long = select(.46f + .3f * pick, TAU_WALL * radius / max(count, 1f), round);
    let edge = min(min(fract(along), 1f - fract(along)) * long, min(fract(level), 1f - fract(level)) * .33f)
        + .016f * (lump - .5f) + .010f * (grit - .5f);
    let width = .016f + .014f * patchy;
    let joint = select((1f - smoothstep(.35f * width, width + .8f * pixel, edge)) * mix(.35f, 1f, mid), 0f, hewn);
    let shoulder = select(smoothstep(0f, .085f, edge), 1f, hewn);

    // The stone itself, broken grain from the cliff scan and a tone of its own for every block.
    var scan = .555f;
    let at = wall.at / 1.37f + vec2f(cut, 3f * cut);
    let spread = max(length(dpdx(offset)), length(dpdy(offset))) / 1.37f;
    if (unnamed.uSurfaceReady != 0u) {
        scan = dot(textureSampleGrad(uCoastSurface_image, uCoastSurface_sampler, at, 0, vec2f(spread, 0f), vec2f(0f, spread)).rgb, vec3f(.21f, .72f, .07f));
    }
    let light = scan / .555f;
    var rock = mix(vec3f(.215f, .172f, .125f), vec3f(.250f, .226f, .184f), cut);
    if (stoneKind > .5f) { rock = mix(vec3f(.040f, .043f, .047f), vec3f(.082f, .081f, .080f), cut); }
    if (stoneKind > 1.5f) { rock = mix(vec3f(.36f, .325f, .25f), vec3f(.47f, .435f, .35f), cut); }
    rock *= (.55f + .45f * light * light) * (.80f + .34f * lump) * (.86f + .28f * grit);
    let mortar = mix(vec3f(.205f, .190f, .160f), rock, select(.35f, .75f, stoneKind == 1f)) * (.62f + .4f * grit);
    rock = mix(rock, mortar, .8f * joint);

    // Lime holds in the joints and hollows and lets go from the proud faces, more of it low down where the spray reaches.
    let spray = 1f - smoothstep(.4f, 3.4f, here.y);
    let hold = .42f * broad + .27f * patchy + .17f * lump + .08f * grit + .10f * shoulder;
    let blur = .012f + .07f * smoothstep(.004f, .05f, pixel);
    let left = 1.02f - gone - .09f * spray - hold;
    let whole = smoothstep(-blur, blur, left);
    // An older white shows where a coloured band has worn thin over it.
    let tint = clamp((max(vC_1.x, max(vC_1.y, vC_1.z)) - min(vC_1.x, min(vC_1.y, vC_1.z))) / .3f, 0f, 1f);
    let under = vec3f(.60f, .565f, .48f);
    let worn = smoothstep(-blur, blur, left + .03f - .20f * (1f - patchy));
    var coat = mix(under, vC_1, mix(1f, worn, tint));
    coat *= (.80f + .15f * broad + .10f * patchy) * (.94f + .10f * grit);
    // Old skins of lime are never one white. Dirt settles in the trowelled hollows and along the joints beneath.
    coat = mix(coat, coat * vec3f(.70f, .66f, .56f), .55f * smoothstep(.45f, .8f, .6f * patchy + .4f * (1f - lump)));
    coat *= 1f - .20f * joint;
    // Hairlines open between the patches of a coat that is about to go.
    let crack = (1f - smoothstep(.004f, .012f + .6f * pixel, abs(patchy - .5f - .12f * (lump - .5f)) * .5f)) * mid * smoothstep(.22f, .02f, left);
    coat *= 1f - .45f * crack;

    var albedo = mix(rock, coat, whole);
    albedo *= 1f - .34f * near * exp(-pow((left + 1.6f * blur) / (1.4f * blur), 2f)) * (1f - whole);

    // Rain drags rust and soot down from the ironwork, and lets a green skin grow where the foot never dries.
    let threads = wallNoise(wall, vec2f(6.7f, .23f), vec2f(.7f * patchy));
    let fine = wallNoise(wall, vec2f(23f, .55f), vec2f(2.1f * threads));
    let below = smoothstep(9f, 17.6f, here.y) * (1f - top);
    let run = smoothstep(.60f, .84f, .62f * threads + .38f * fine) * (.10f + .72f * below);
    albedo = mix(albedo, albedo * vec3f(.62f, .37f, .21f) + vec3f(.018f, .006f, .001f), run);
    let grey = smoothstep(.50f, .80f, .5f * wallNoise(wall, vec2f(2.9f, .17f), vec2f(17f)) + .5f * threads) * (1f - top);
    albedo *= 1f - .30f * grey;
    let damp = clamp(1f - (here.y - .35f + .9f * (broad - .5f) + .5f * (patchy - .5f)) / 1.5f, 0f, 1f);
    let moss = smoothstep(.35f, .75f, damp * (.55f + .65f * lump) + .25f * joint * damp);
    albedo = mix(albedo, mix(vec3f(.030f, .037f, .018f), vec3f(.066f, .078f, .034f), grit), .74f * moss);
    albedo *= 1f - .26f * damp;

    // Between the tides a hewn block carries weed, thickest where it hardly ever dries.
    if hewn {
        let weed = smoothstep(.30f, .62f, .5f * lump + .3f * grit + .55f * clamp((.62f - here.y) / .9f, 0f, 1f));
        albedo = mix(albedo, mix(vec3f(.020f, .026f, .012f), vec3f(.046f, .058f, .022f), grit), .88f * weed * step(here.y, .75f + .2f * broad));
    }

    let wet = unnamed.uWet;
    albedo *= 1f - .34f * wet * (1f - .3f * whole);

    let relief = mix(.020f * shoulder + .007f * light - .006f * joint, .010f * shoulder + .0035f * whole, whole)
        + .009f * (lump - .5f) * mid + .0016f * grit * near;
    let px = dpdx(vW_1);
    let a = cross(dpdy(vW_1), N);
    let b = cross(N, px);
    let det = dot(px, a);
    let slope = (a * dpdx(relief) + b * dpdy(relief)) * sign(det) / max(abs(det), 1e-8f);
    let normal = normalize(N - 1.25f * slope / (1f + 1.1f * length(slope)));
    // Lime and stone are chalk-dry: nothing of the sky lies on them until it rains.
    return AgedTimber(albedo, mix(5f, 46f, .8f * wet), normal, mix(.006f, .11f, wet), 0f);
}
const TAU_WALL: f32 = 6.2831853f;
