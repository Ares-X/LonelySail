// The water of a sea going over on a shoaling shore. It is the open sea's own water (sea-light.wgsl): the same ripples, sky,
// depth and film as beside it, on a surface that stands up. What is added is what only such a wave has: light through the
// thin of the lip, the dark under it, and the white water it turns into.
diagnostic(off, derivative_uniformity);
struct Padded_i32 {
    value: vec4<i32>,
}

struct gl_DefaultUniformBlock {
    uTide: f32,
    uCamPos: vec3<f32>,
    uBoatPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uHorizon: vec3<f32>,
    uHorAnti: vec3<f32>,
    uZenith: vec3<f32>,
    uGlowCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uFogDen: f32,
    uSkyFog: f32,
    uNight: f32,
    uCloudBase: f32,
    uWaterCol: vec3<f32>,
    uSSSCol: vec3<f32>,
    uShallow: vec3<f32>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uWaveH: f32,
    uDaySea: vec3<f32>,
    uGaleSea: vec2<f32>,
    uCombSea: vec2<f32>,
    uWindDir: vec2<f32>,
    uWindTravel: vec2<f32>,
    uDetail: f32,
    uStreak: f32,
    uRain: f32,
    uRough: f32,
    uMirror: f32,
    uFineTurn: f32,
    uMirrorBlur: vec2<f32>,
    uReflectionVP: mat4x4<f32>,
    uRippleTile: f32,
    uWorldT: f32,
    uBio: f32,
    uSeaArea: array<vec4<f32>, 4>,
    uSeaShape: array<vec4<f32>, 4>,
    uIslA: array<vec4<f32>, 6>,
    uIslN: f32,
    uSurveyLayer: array<Padded_i32, 6>,
}

@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uSeaFilm_image: texture_2d<f32>;
@group(1) @binding(2) var uSeaFilm_sampler: sampler;
@group(1) @binding(3) var uBubbleRaft_image: texture_2d<f32>;
@group(1) @binding(4) var uBubbleRaft_sampler: sampler;
@group(1) @binding(5) var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6) var uSkyReflection_sampler: sampler;
@group(1) @binding(7) var uWaveDetail_image: texture_2d<f32>;
@group(1) @binding(8) var uWaveDetail_sampler: sampler;
@group(1) @binding(9) var uRipples_image: texture_2d_array<f32>;
@group(1) @binding(10) var uRipples_sampler: sampler;
@group(1) @binding(11) var uShoreSurvey_image: texture_2d_array<f32>;
@group(1) @binding(12) var uShoreSurvey_sampler: sampler;
@group(1) @binding(13) var uSceneReflection_image: texture_2d<f32>;
@group(1) @binding(14) var uSceneReflection_sampler: sampler;

//!include thin-lace.wgsl
//!include sea-light.wgsl

// Height of the froth, 0 to 1: bunches a metre or two across, and bubbles.
fn frothHeight(at: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>) -> f32 {
    return .55f * textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, at * .31f, dx * .31f, dy * .31f).w
        + .45f * textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, at.yx * .97f + vec2<f32>(.3f, .7f), dx.yx * .97f, dy.yx * .97f).w;
}

// How much of the water is there at a point of the strip, and how much of it is white.
struct Laid {
    cover: f32,
    white: f32,
    // Bunches in the froth, 0 to 1, and how far this is the torn edge of the lip.
    heap: f32,
    edge: f32,
    // Height over the sea as a share of the wave's.
    low: f32,
    footprint: f32,
    // Metres along the crest and over the skin, with what one pixel changes them by.
    tumbled: vec2<f32>,
    tumbleX: vec2<f32>,
    tumbleY: vec2<f32>,
}

fn laidWater(vWorld: vec3<f32>, vSkin: vec4<f32>, vWater: vec4<f32>, vBreak: vec4<f32>, vHeading: vec4<f32>, run: f32) -> Laid {
    // At a silhouette the values run past the edge of their triangles.
    let v = clamp(vSkin.z, 0f, 5f);
    // Offshore a crest is white as soon as it goes; on the rock the lip keeps its water until it lands.
    let open = smoothstep(1.5f, 4.5f, run);
    let broken = mix(clamp(vWater.x, 0f, 1f), smoothstep(.08f, .5f, vWater.x), open);
    let height = max(vBreak.x, .05f);
    let bore = vBreak.y;
    let lipOut = vWater.w;
    let low = clamp(vSkin.w / height, 0f, 1f);

    // How much of the strip is there: it runs out into the sea at the back and at the foot, where it takes the sea's place.
    let footprint = max(length(dpdx(vWorld)), length(dpdy(vWorld)));
    // Metres along the crest and over the skin; broken water tumbles down the front.
    let rolled = vec2<f32>(vSkin.x, vSkin.y - 1.5f * max(vBreak.z, 0f));
    // Slow bends far wider than its texture draw the froth aside, so no patch of it comes round again beside itself.
    let tumbled = rolled + 1.3f * sin(rolled.yx * vec2<f32>(.29f, .23f) + 1.7f * sin(rolled * vec2<f32>(.11f, .17f)));
    let tumbleX = dpdx(tumbled);
    let tumbleY = dpdy(tumbled);
    let froth = textureSample(uBubbleRaft_image, uBubbleRaft_sampler, tumbled * .31f);
    let bubbles = textureSample(uBubbleRaft_image, uBubbleRaft_sampler, tumbled.yx * .97f + vec2<f32>(.3f, .7f));
    let clumps = textureSample(uSeaFilm_image, uSeaFilm_sampler, tumbled * .13f + vec2<f32>(.1f, .6f));
    // The edge of the lip tears into strands that hang down the way it falls.
    // None of them hangs straight.
    let hang = vec2<f32>(vSkin.x + .2f * (clumps.w - .5f) + .06f * (froth.w - .5f), vSkin.y);
    let strand = textureSample(uSeaFilm_image, uSeaFilm_sampler, hang * vec2<f32>(.42f, .13f));
    let fine = textureSample(uSeaFilm_image, uSeaFilm_sampler, hang * vec2<f32>(1.3f, .4f) + vec2<f32>(.37f, .11f));
    let finest = textureSample(uSeaFilm_image, uSeaFilm_sampler, hang * vec2<f32>(3.7f, 1.4f) + vec2<f32>(.71f, .43f));
    let threads = .42f * strand.w + .34f * fine.z + .24f * finest.w;
    let edge = clamp(1f - abs(v - 2f), 0f, 1f) * smoothstep(0f, .3f, lipOut) * (1f - bore);
    let heap = mix(.25f * clumps.w + .42f * froth.w + .33f * bubbles.w, .2f + .6f * threads, max(smoothstep(0f, .4f, edge), smoothstep(3.95f, 4.1f, v)));

    // White: the head of a bore, thinning to lace down its back; the torn edge of the lip; the crumbling crown.
    let web = .4f * froth.x + .34f * froth.y + .26f * bubbles.x;
    let drifts = textureSample(uSeaFilm_image, uSeaFilm_sampler, tumbled * .037f + vec2<f32>(.45f, .2f)).w;
    // On a long face it lies thinner the farther down it has run, and what the crest leaves behind it soon opens.
    let behind = .12f + .88f * smoothstep(mix(.2f, .62f, open), 1.1f, v + .9f * (drifts - .4f) + .6f * (clumps.w - .4f));
    let laid = broken * mix(mix(1f, .5f + .7f * smoothstep(.05f, .7f, low + .8f * (clumps.w - .5f)), open), behind * (1f - .25f * smoothstep(.5f, 3f, vBreak.z)), step(v, 1f))
        * mix(1f, (.2f + .8f * smoothstep(0f, .9f, vWater.z)) * (1f - .22f * smoothstep(.8f, 3.5f, vBreak.z)), open);
    var white = mix(thinLace(froth, bubbles, web, laid * (.75f + .5f * heap), footprint).y, 1f, smoothstep(.58f, 1.02f, laid * (.5f + 1.05f * heap)));
    // On the open sea gaps of water stay between the heads of it, more of them the longer it has run.
    white *= mix(1f, smoothstep(.2f, .42f, .55f * clumps.z + .45f * drifts + .3f * low + .4f * vWater.z - .06f * clamp(vBreak.z - 1f, 0f, 3f) - .15f), open);
    // Close by it is a froth of bubbles that thins to a net, not a sheet.
    let net = textureSample(uBubbleRaft_image, uBubbleRaft_sampler, tumbled.yx * 1.953125f);
    white *= mix(1f, .3f + .7f * smoothstep(.22f, .62f, .5f * net.x + .3f * net.y + .35f * (heap - .3f)), open * (1f - smoothstep(.012f, .05f, footprint)));
    white = max(white, smoothstep(.72f, 1.02f, edge * .85f + .5f * threads));
    let crown = .8f * smoothstep(.93f, 1.02f, v) * (1f - smoothstep(1f, 1.5f, v)) * smoothstep(-1f, .15f, vBreak.z);
    white = min(1f, max(white, crown * smoothstep(.45f, .85f, threads)));

    let foot = smoothstep(3.7f, 4.02f, v);
    // What the lip threw up is thick at its root and comes apart into strands higher up.
    let thrown = white * smoothstep(.05f, .5f, broken) * smoothstep(0f, .16f, threads - .12f - .95f * low) * smoothstep(.02f, .12f, vSkin.w);
    var cover = smoothstep(mix(.04f, .25f, open), mix(.5f, .95f, open), v) * mix(1f, thrown, foot);
    // A bore has no edge along its foot: it runs out over the water in tongues.
    let tongues = smoothstep(0f, .22f, 3f / run * low + .75f * (heap - .5f) + .3f * (vHeading.z - .5f) - .12f);
    cover *= mix(1f, tongues, smoothstep(.35f, .8f, bore));
    // The edge that has come down runs out into the water it fell on, and the tube shuts behind it.
    cover *= 1f - smoothstep(0f, .3f, bore) * smoothstep(1.7f, 1.97f, v + .25f * (heap - .5f)) * (1f - smoothstep(2f, 2.05f, v));
    cover *= 1f - smoothstep(.36f, .7f, bore) * smoothstep(1.97f, 2.05f, v) * (1f - smoothstep(4f, 4.03f, v));
    cover *= smoothstep(.05f, mix(.3f, .12f, open), height) * smoothstep(0f, .15f, vWater.z);
    // Low on its back the sheet it lays on the sea shows between what is left of it.
    cover *= mix(1f, max(white, smoothstep(.25f, .75f, v)), bore * step(v, 1f));
    // Where the crest has settled only its foam is left on the water.
    cover *= mix(1f, white, open * (1f - smoothstep(.55f, .95f, vWater.z)));
    let torn = smoothstep(.42f, 1f, edge) * smoothstep(.1f, .5f, lipOut);
    cover *= 1f - smoothstep(0f, .25f, torn) * smoothstep(-.16f, .1f, torn - 1.65f * threads);
    return Laid(cover, white, heap, edge, low, footprint, tumbled, tumbleX, tumbleY);
}

// The solid water alone, for its depth: drawn first, it spares the light on all that lies behind it.
@fragment
fn solidWater(@location(0) vWorld: vec3<f32>, @location(2) vSkin: vec4<f32>, @location(3) vWater: vec4<f32>,
    @location(4) vBreak: vec4<f32>, @location(5) vHeading: vec4<f32>, @location(8) vSea: vec4<f32>) -> @location(0) vec4<f32> {
    if (laidWater(vWorld, vSkin, vWater, vBreak, vHeading, vSea.w).cover < .995f) { discard; }
    return vec4<f32>(0f);
}

@fragment
fn main(@location(0) vWorld: vec3<f32>, @location(1) vNormal: vec3<f32>, @location(2) vSkin: vec4<f32>, @location(3) vWater: vec4<f32>,
    @location(4) vBreak: vec4<f32>, @location(5) vHeading: vec4<f32>, @location(6) vLay: vec4<f32>, @location(7) vSwell: vec4<f32>,
    @location(8) vSea: vec4<f32>) -> @location(0) vec4<f32> {
    let toEye = unnamed.uCamPos - vWorld;
    let dist = length(toEye);
    let V = toEye / dist;
    let L = unnamed.uSunDir;
    let v = clamp(vSkin.z, 0f, 5f);
    let thick = max(vWater.y, .03f);
    let bore = vBreak.y;
    let under = vBreak.w;
    let laid = laidWater(vWorld, vSkin, vWater, vBreak, vHeading, vSea.w);
    let cover = laid.cover;
    let white = laid.white;
    let heap = laid.heap;
    let edge = laid.edge;
    let low = laid.low;
    let footprint = laid.footprint;
    let tumbled = laid.tumbled;
    let tumbleX = laid.tumbleX;
    let tumbleY = laid.tumbleY;
    // Much of a strip is bare sea. Where none of the four pixels that share their derivatives has any of it, nothing is left to light.
    if (cover + abs(dpdxFine(cover)) + abs(dpdyFine(cover)) < .02f) { discard; return vec4<f32>(0f); }

    // The skin, with the ripples it had before the wave drew it up. Along the crest, and on over the outline:
    let parcel = vLay.xy;
    let dx = dpdx(parcel);
    let dy = dpdy(parcel);
    let fw = fwidth(parcel);
    let fp = max(length(fw), .002f);
    var swell = normalize(select(V, vNormal, dot(vNormal, vNormal) > 1e-4f));
    // A skin seen edge on is interpolated from normals that already look away.
    if (dot(swell, V) < 0f) { swell = normalize(swell - V * dot(swell, V) * 1.02f); }
    let heading = vHeading.xy;
    let along = vec3<f32>(heading.y, 0f, -heading.x);
    let onward = cross(along, swell);
    let stretch = clamp(vHeading.w, .12f, 1f);
    let warp = seaWarp(parcel);
    let fair = fairSeas(seaRegionAt(vWorld.xz));
    let glass = fair.x;
    let evening = fair.y;
    let wind = windOnWater(vSea.z, warp, swell, vSea.x, glass, evening);
    let ripples = windRipples(parcel, dx, dy, fp, warp, wind.capillary, wind);
    let facets = windFacets(parcel, fp, warp, swell, wind, max(glass, evening * .7f));
    let resolved = wind.moving * (1f - smoothstep(.11f, .82f, fp));
    let ridge = ripples.ridge + length(facets.facet) * .16f * wind.face * wind.moving * (1f - smoothstep(.06f, .5f, fp));
    let slope = ripples.slope * mix(1f, .76f + .22f * facets.lane, unnamed.uDaySea.x) + facets.slope;
    let N = tilted(swell, along, onward, heading, stretch, slope);
    let mirrorN = tilted(normalize(mix(swell, N, vec3(mix(.82f, .93f, unnamed.uGaleSea.x)))), along, onward, heading, stretch,
        facets.facet * resolved * (.15f + .28f * smoothstep(.035f, .22f, ridge)));
    let broad = tilted(swell, along, onward, heading, stretch, ripples.carrier * .77f);
    let variance = ripples.variance + facets.variance + .009f * wind.beaten * smoothstep(.045f, .26f, fp);
    let skin = Skin(V, dist, fp, vWorld.y - unnamed.uTide, swell, N, mirrorN, broad, variance, resolved, facets.bristle, max(glass * (2f - glass), evening * .68f), evening);

    // The sky, the coast and the next wave on it.
    let mirror = mirrorSky(skin, wind);
    let coast = mirrorCoast(skin, mirror, length(vWorld.xz - unnamed.uBoatPos.xz)).light;
    let fresnel = surfaceShare(skin, mirror, coast.w);
    let reflected = mix(mirror.light * (1f - coast.w) + coast.xyz, mirror.trough, vec3(fresnel.bounced));
    let within = mix(mirror.water * (1f - coast.w), mirror.trail, fresnel.bounced);

    // Under the lip little of the sky comes in.
    let shelter = 1f - .75f * under;
    let direct = cloudLightAt(vWorld - unnamed.uCamPos, L, unnamed.uMoonDir, vec2<f32>(unnamed.uSunCol.x, unnamed.uMoonCol.x));
    let fromDisc = max(0f, 1f - .14f / direct.x) / .86f;
    let sunlight = unnamed.uSunCol * direct.x;
    let moonlight = unnamed.uMoonCol * direct.y;
    let amb = unnamed.uAmbTop * shelter;
    let inside = lightInside() * shelter;
    let depths = deepWater(skin, wind, inside, sunlight * shelter, moonlight * shelter);
    var body = clearWater(depths.colour, fair.z, skin, depths, inside, sunlight * shelter);

    // The bed beneath, and the film the last sea left here. The lip has neither under it.
    var film = 0f;
    var shine = 0f;
    let hangs = smoothstep(1.1f, 1.6f, v) * (1f - smoothstep(2.9f, 3.3f, v)) * (1f - bore);
    for (var i = 0i; i < i32(unnamed.uIslN); i++) {
        let layer = unnamed.uSurveyLayer[i].value.x - 1i;
        let R = unnamed.uIslA[i].z;
        let below = vWorld.xz - unnamed.uIslA[i].xy;
        if (layer < 0i || length(below) > 1.7f * R) { continue; }
        let lay = vLay.zw - unnamed.uIslA[i].xy;
        let survey = textureSampleLevel(uShoreSurvey_image, uShoreSurvey_sampler, below / vec2(3.4f * R) + vec2(.5f), layer, 0f);
        let bed = survey.x * 20f + -9f;
        let view = surveyedBed(layer, below, R, bed, vWorld.y, V, N);
        let lit = bedLight(view, dpdx(view.place), dpdy(view.place), fp, dist, 1f, vec4(0f), 1f - shelter, direct, vec2(1f), fromDisc);
        if (bed > -8.95f && vWorld.y - bed < 12f) {
            // Through a face that stands up the eye looks along the sea and not down at its bed.
            body = mix(body, lit.colour * shelter, lit.share * ((1f - hangs) * smoothstep(.5f, .93f, swell.y)));
            shine = lit.shine;
            body = stirred(body, amb, sunlight, view.shown);
        }
        let left = textureSampleLevel(uShoreSurvey_image, uShoreSurvey_sampler, lay / vec2(3.4f * R) + vec2(.5f), layer, 0f);
        film = rockFilm(left, lay, vLay.zw, vSea.y, parcel + heading * (4f * smoothstep(1f, 1.4f, v)), vSwell, warp.xy, dx, dy, fp).foam;
        break;
    }
    let net = nettedFilm(film, vLay.zw + .4f * warp.xy, dx, dy, fp);
    film = net.x * (1f - white);

    // Only thin water lets the light behind it through.
    let sheer = exp(-2.2f * thick);
    let glow = clearGlow(thinGlow(V, sunlight, inside, crestThin(depths.crest, vSea.x, swell, V), sheer), fair.z);
    let unlit = bedless(shine);
    let share = slickShare(mix(fresnel.share, .3f + .7f * fresnel.share, unnamed.uMirror * unlit) * fresnel.seen, fresnel, glass, evening, unlit);
    var colour = mix(body + glow, (reflected + within * body) * shelter, share);
    colour += nightReturn(N, depths.crest, length(vWorld.xz - unnamed.uBoatPos.xz)) * shelter;
    colour = litSurface(colour, skin, mirror, wind, depths.crest, share, direct.x * shelter, 0f, coast.w);
    colour += sunlight * (fromDisc * shelter * (1f - coast.w) * sunGlitter(skin, wind, max(glass * .77f, evening * .47f), 0f));
    colour += moonlight * (shelter * (1f - coast.w) * moonGlitter(skin, facets));

    // White water. The film lies on the skin; what has broken is a heap of lumps that stand in the light, with hollows and
    // a foot that do not.
    let crestLight = crestSky(amb);
    let grain = foamTex(vLay.xy, fp);
    let spread = amb * .9f + sunlight * ((max(dot(N, L), 0f) * .55f + .12f) * shelter) + moonlight * .25f;
    let dusk = duskShare();
    let film_light = duskless(filmLight(spread, film, 0f, net.y, crestLight, moonlight), dusk) * (1f - .32f * dusk);
    colour = laced(colour, body + glow, film_light, film, grain, dot(N, L));
    if (white > .003f) {
        let e = .06f + footprint;
        let level = frothHeight(tumbled, tumbleX, tumbleY);
        let rise = vec2<f32>(frothHeight(tumbled + vec2<f32>(e, 0f), tumbleX, tumbleY), frothHeight(tumbled + vec2<f32>(0f, e), tumbleX, tumbleY)) - vec2(level);
        // Falling strands let the light through from every side; a heap keeps it from its hollows and its foot.
        let hung = smoothstep(.2f, .8f, edge);
        let face = normalize(mix(swell - (along * rise.x + onward * rise.y) * (.26f / e), L, .45f * hung));
        let open = mix(mix(.4f, 1f, clamp(vHeading.z, 0f, 1f)) * mix(.62f, 1f, smoothstep(-.1f, .7f, low)), 1f, hung);
        let grit = textureSample(uBubbleRaft_image, uBubbleRaft_sampler, tumbled * 2.9f + vec2<f32>(.13f, .57f)).w;
        let hollow = (.5f + .4f * smoothstep(.15f, .6f, heap) + .5f * (grit - .4f)) * open;
        // Lumps toward the sun stand in its way.
        let toward = vec2<f32>(dot(L, along), dot(L, onward));
        let climb = max(.15f, dot(L, swell));
        var hidden = 0f;
        for (var i = 1; i <= 3; i++) {
            let s = .12f * f32(i * i);
            hidden += max(0f, (frothHeight(tumbled + toward * s, tumbleX, tumbleY) - level) * .8f - s * climb);
        }
        let shade = mix((1f - .45f * smoothstep(0f, .5f, hidden)) * mix(.35f, 1f, open), 1f, hung);
        // The top of it is the foam the sea is left with, lit as that is.
        let settled = duskless(filmLight(spread, .8f, 0f, 1f, crestLight, moonlight), dusk) * (1f - .32f * dusk);
        let broke = mix(.6f * brokenLight(face, hollow, shade, 1f, crestLight, sunlight * shelter, moonlight), settled * (.2f + .8f * hollow), .4f + .3f * unnamed.uNight);
        let light = underCeiling(galeFoam(broke + crestLight * (1.2f * unnamed.uGaleSea.x * hollow), 1f, .6f + .4f * heap), (1.35f * hollow - .1f) * (.82f + .26f * face.y));
        colour = mix(colour, light, white);
    }
    // On a night when the sea is alight, the breaking water shines by itself.
    let alight = clamp(unnamed.uBio - 1f, 0f, 1f);
    colour = colour * (1f - .45f * alight * white) + vec3<f32>(.004f, .082f, .165f) * (alight * max(white, .5f * film) * (.12f + 1.3f * grain * grain + .5f * edge));
    if (cover < .02f) { discard; }
    return vec4<f32>(mix(horizonAir(V), colour, airLeft(dist)) * cover, cover);
}

// The ripples' slope, given on the level sea, on a skin that stands up: its share along the crest, and its share the way the
// wave runs, less where the skin has been drawn out. Drawn out, they are lower too.
fn tilted(normal: vec3<f32>, along: vec3<f32>, onward: vec3<f32>, heading: vec2<f32>, stretch: f32, slope: vec2<f32>) -> vec3<f32> {
    return normalize(normal - (along * dot(slope, along.xz) + onward * (dot(slope, heading) * stretch)) * pow(stretch, .8f));
}
