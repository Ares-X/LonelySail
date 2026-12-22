// The water of a sea going over on a shoaling shore: green where the light comes through the thin of it, drawn up into the
// lip in streaks, torn to threads at the edge, and broken white where it has come down.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCamPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uHorizon: vec3<f32>,
    uZenith: vec3<f32>,
    uFogCol: vec3<f32>,
    uFogDen: f32,
    uNight: f32,
    uWaterCol: vec3<f32>,
    uSSSCol: vec3<f32>,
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

fn sky(d: vec3<f32>, blur: f32) -> vec3<f32> {
    let bearing = atan2(d.x, select(d.z, 1e-5f, abs(d.x) + abs(d.z) < 1e-5f));
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, vec2<f32>(bearing / 6.2831855f + .5f, asin(clamp(d.y, 0f, 1f)) / 1.5707963f), blur).xyz;
}

fn grey(c: vec3<f32>) -> f32 { return dot(c, vec3<f32>(.21f, .72f, .07f)); }

//!include thin-lace.wgsl

// Height of the froth, 0 to 1: bunches a metre or two across, and bubbles.
fn frothHeight(at: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>) -> f32 {
    return .55f * textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, at * .31f, dx * .31f, dy * .31f).w
        + .45f * textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, at.yx * .97f + vec2<f32>(.3f, .7f), dx.yx * .97f, dy.yx * .97f).w;
}

@fragment
fn main(@location(0) vWorld: vec3<f32>, @location(1) vNormal: vec3<f32>, @location(2) vSkin: vec4<f32>, @location(3) vWater: vec4<f32>,
    @location(4) vBreak: vec4<f32>, @location(5) vHeading: vec3<f32>) -> @location(0) vec4<f32> {
    let toEye = unnamed.uCamPos - vWorld;
    let dist = length(toEye);
    let V = toEye / dist;
    // At a silhouette the values run past the edge of their triangles.
    let v = clamp(vSkin.z, 0f, 5f);
    let broken = clamp(vWater.x, 0f, 1f);
    let thick = max(vWater.y, .03f);
    let height = max(vBreak.x, .05f);
    let bore = vBreak.y;
    let lipOut = vWater.w;
    let footprint = max(length(dpdx(vWorld)), length(dpdy(vWorld)));
    // Metres along the crest and over the skin. The skin of the unbroken wave runs up the face into the lip as the wave
    // feeds on the water ahead of it; broken water tumbles down the front.
    let drawn = vec2<f32>(vSkin.x, vSkin.y + 2.2f * vBreak.z);
    let tumbled = vec2<f32>(vSkin.x, vSkin.y - 1.5f * max(vBreak.z, 0f));
    let streaks = textureSample(uSeaFilm_image, uSeaFilm_sampler, drawn * vec2<f32>(.17f, .035f));
    let fine = textureSample(uSeaFilm_image, uSeaFilm_sampler, drawn * vec2<f32>(.8f, .055f) + vec2<f32>(.37f, .11f));
    // Ripples: on the back they lie as they do on the open sea; the face and the lip draw them out the way the water runs.
    let rippled = textureSample(uWaveDetail_image, uWaveDetail_sampler, vWorld.xz * .12f).xy + .6f * textureSample(uWaveDetail_image, uWaveDetail_sampler, vWorld.zx * .31f).xy;
    let ribbed = textureSample(uWaveDetail_image, uWaveDetail_sampler, drawn * vec2<f32>(.11f, .025f)).xy * vec2<f32>(1f, .3f)
        + textureSample(uWaveDetail_image, uWaveDetail_sampler, drawn * vec2<f32>(.29f, .06f)).xy * vec2<f32>(.6f, .15f);
    let steepened = smoothstep(.8f, 1.6f, v);
    let lumps = textureSample(uSeaFilm_image, uSeaFilm_sampler, tumbled * .13f + vec2<f32>(.1f, .6f));
    let froth = textureSample(uBubbleRaft_image, uBubbleRaft_sampler, tumbled * .31f);
    let bubbles = textureSample(uBubbleRaft_image, uBubbleRaft_sampler, tumbled.yx * .97f + vec2<f32>(.3f, .7f));
    let threads = .45f * streaks.w + .55f * fine.z;
    let edge = clamp(1f - abs(v - 2f), 0f, 1f) * smoothstep(0f, .3f, lipOut) * (1f - bore);
    // Falling water stays drawn out in threads until it lands.
    let heap = mix(.25f * lumps.w + .42f * froth.w + .33f * bubbles.w, .2f + .6f * threads, smoothstep(0f, .4f, edge));

    // White: the head of a bore, thinning to lace down its back; the torn edge of the lip; the crumbling crown; and the few
    // threads of old foam the face draws up.
    let web = .4f * froth.x + .34f * froth.y + .26f * bubbles.x;
    let laid = broken * mix(1f, .35f + .65f * smoothstep(.1f, .85f, v), step(v, 1f));
    let lace = thinLace(froth, bubbles, web, laid * (.75f + .5f * heap), footprint).y;
    var white = mix(lace, 1f, smoothstep(.55f, .9f, laid * (.6f + .9f * heap)));
    white = max(white, smoothstep(.72f, 1.02f, edge * .85f + .5f * threads));
    let crown = .8f * smoothstep(.93f, 1.02f, v) * (1f - smoothstep(1f, 1.5f, v)) * smoothstep(-1f, .15f, vBreak.z);
    white = max(white, crown * smoothstep(.45f, .85f, threads));
    let face = smoothstep(2.9f, 3.15f, v) * (1f - smoothstep(3.35f, 3.85f, v));
    white = max(white, .3f * face * smoothstep(.4f, 1f, fine.z) * smoothstep(.5f, .9f, streaks.w));

    // How much of the strip is there: it runs out into the sea at the back and at the foot, the lip ends in threads, and
    // thrown water is full of holes toward its top.
    let foot = smoothstep(3.7f, 4.02f, v);
    let low = clamp(vSkin.w / height, 0f, 1f);
    let thrown = white * smoothstep(.05f, .5f, broken) * smoothstep(.2f, .5f, heap + .42f - 2.4f * low) * smoothstep(.02f, .12f, vSkin.w);
    var cover = smoothstep(.04f, .5f, v) * mix(1f, thrown, foot);
    // A bore has no edge along its foot: it runs out over the water in tongues. What was the tube is shut inside it.
    let tongues = smoothstep(0f, .22f, low + .75f * (heap - .5f) + .3f * (vHeading.z - .5f) - .12f);
    cover *= mix(1f, select(tongues, 0f, v > 2f && v < 4.03f), smoothstep(.35f, .8f, bore));
    cover *= smoothstep(.05f, .3f, height) * smoothstep(0f, .15f, vWater.z);
    // Water that closes over the camera tears open instead of standing in front of it as a wall.
    cover *= smoothstep(-.05f, .05f, smoothstep(.8f, 3f, dist) - .15f - .8f * froth.w);
    // Low on its back the sheet it lays on the sea shows between what is left of it.
    cover *= mix(1f, max(white, smoothstep(.12f, .5f, v)), bore * step(v, 1f));
    let torn = smoothstep(.55f, 1f, edge) * smoothstep(.1f, .5f, lipOut);
    cover *= 1f - torn * (1f - smoothstep(.42f, .6f, threads + .4f * (1f - torn)));
    if (cover < .02f) { discard; }

    var N = normalize(vNormal);
    // Along the crest and on over the outline.
    let along = vec3<f32>(vHeading.y, 0f, -vHeading.x);
    let onward = cross(along, N);
    let near = 1f - smoothstep(.05f, .5f, footprint);
    let e = .06f + footprint;
    let dx = dpdx(tumbled);
    let dy = dpdy(tumbled);
    let level = frothHeight(tumbled, dx, dy);
    let tilt = vec2<f32>(frothHeight(tumbled + vec2<f32>(e, 0f), dx, dy), frothHeight(tumbled + vec2<f32>(0f, e), dx, dy)) - vec2<f32>(level);
    let backward = vec2<f32>(dot(rippled, along.xz), dot(rippled, vHeading.xy));
    let ripple = mix(.2f * backward, .3f * ribbed, steepened) * (near * (1f - white));
    N = normalize(N - along * ripple.x - onward * ripple.y - (along * tilt.x + onward * tilt.y) * (white * .42f / e));
    if (dot(N, V) < 0f) { N = normalize(N - V * dot(N, V) * 1.02f); }
    let L = unnamed.uSunDir;
    let sunlight = unnamed.uSunCol;
    let moonlight = unnamed.uMoonCol;
    let amb = unnamed.uAmbTop;
    let shelter = 1f - .7f * vBreak.w;

    // Water: what it sends back from inside, what the light behind it sends through where it is thin, and the sky on its skin.
    let against = pow(clamp(.5f - .5f * dot(V, L), 0f, 1f), 3f);
    let through = exp(-vec3<f32>(2.4f, 1f, .9f) * thick);
    // The body of the water as the open sea has it (deepBody in ocean.frag.wgsl), greener where less of it stands behind.
    var inside = unnamed.uWaterCol * (amb * (.53f + .12f * N.y) + sunlight * (.15f * max(0f, .3f + .5f * N.y)) + moonlight * .15f);
    inside = mix(inside, vec3<f32>(grey(inside)), .28f) * vec3<f32>(.88f, .82f, .64f) + amb * vec3<f32>(.024f, .02f, .012f);
    inside *= shelter;
    let glow = unnamed.uSSSCol * through * (sunlight * (.04f + 1.1f * against) + amb * .13f + moonlight * .2f);
    let body = inside * (.62f + .3f * low + mix(.17f, .35f * streaks.x, steepened)) + glow;
    let R = reflect(-V, N);
    let F = .045f + .955f * pow(1f - clamp(dot(N, V), 0f, 1f), 5f);
    let mirrored = mix(inside, sky(R, 2.5f), smoothstep(-.3f, .12f, R.y)) * mix(1f, .35f, vBreak.w);
    var water = mix(body, mirrored, F * .85f);
    let H = normalize(L + V);
    water += sunlight * pow(clamp(dot(N, H), 0f, 1f), 90f) * smoothstep(-.02f, .06f, L.y) * smoothstep(.35f, .8f, fine.x) * .04f * shelter;

    // Foam: lumps that stand in the light, and hollows and a foot that do not.
    let crestLight = max(amb, unnamed.uHorizon * .56f + unnamed.uZenith * .3f);
    let hollow = (.62f + .38f * smoothstep(.2f, .6f, heap)) * mix(.36f, 1f, clamp(vHeading.z, 0f, 1f));
    let rise = mix(.55f, 1f, smoothstep(-.1f, .75f, low + .35f * N.y));
    var foam = (amb * .4f + crestLight * (.46f + .4f * N.y)) * hollow * rise + moonlight * .25f
        + sunlight * (.46f * max(dot(N, L), 0f) * (.4f + .6f * hollow) + .1f * hollow + .14f * against);
    foam += unnamed.uNight * (moonlight * .8f + crestLight * .7f) * hollow;
    foam *= mix(1f, shelter, .8f);
    let dusk = 1f - smoothstep(-.15f, .01f, L.y);
    foam = mix(foam, vec3<f32>(grey(foam)), dusk * .76f) * (1f - .32f * dusk);
    var colour = mix(water, foam, white);
    let air = exp(-dist * (.00012f + unnamed.uFogDen));
    colour = mix(sky(vec3<f32>(-V.x, .02f, -V.z), 1f), colour, air);
    return vec4<f32>(colour * cover, cover);
}
