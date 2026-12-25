// A sea going over, on a shoaling shore (src/world/shore-breakers.js) or in open water (storm-breakers.js). One instance is
// the strip between two neighbouring sections of its crest; a rib across it runs from the back of the wave over the crest,
// out along the lip and back under it, down the hollow face and on over the water in front. The outline is worked out in the
// plane of travel, in metres from the crest, and stands on the drawn sea.
struct Padded_vec2_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uCamPos: vec3<f32>,
    uOceanCenter: vec3<f32>,
    uShoreRays: array<vec4<f32>, 2>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uSetBound: f32,
    uPassageWater: vec3<f32>,
    uPassageHull: vec3<f32>,
    uPassageFront: array<vec4<f32>, 6>,
    uPassageAxis: array<Padded_vec2_f32, 6>,
    uStormSwell: array<vec4<f32>, 2>,
    uShoalA: array<vec4<f32>, 6>,
    uShoalB: array<vec4<f32>, 6>,
    uShoalC: array<vec4<f32>, 6>,
    uShoalTile: array<vec4<f32>, 2>,
    uShoalN: f32,
    uTide: f32,
    uGaleSea: vec2<f32>,
    uGustWater: vec4<f32>,
}

@group(0) @binding(0) var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(1) var uShoreTravel_sampler: sampler;
@group(0) @binding(2) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(3) var uShoalMap0_image: texture_2d<f32>;
@group(0) @binding(4) var uShoalMap0_sampler: sampler;
@group(0) @binding(5) var uShoalMap1_image: texture_2d<f32>;
@group(0) @binding(6) var uShoalMap1_sampler: sampler;
@group(0) @binding(7) var<uniform> unnamed_1: WindPatches;

// place: x, z and the heading. form: height, steepness (0 to 1), how far it plunges, and how far the white water runs down the
// face, in heights: a bore on a shelf keeps to its head, the water off a crest at sea slides down the slope of the wave.
// time: seconds since it went over, the lip's fall, its speed over the wave, the wave's own speed.
// shore: metres along the crest, share, how far it only surges, the height it broke at.
struct Section {
    place: vec4<f32>,
    form: vec4<f32>,
    time: vec4<f32>,
    shore: vec4<f32>,
}

struct Outline {
    // Forward and up, in metres.
    at: vec2<f32>,
    // Metres of water between this skin and the other side, for the light that comes through.
    thick: f32,
    white: f32,
    // How far out of the creases between the billows, 0 to 1.
    open: f32,
    // Where the water of this skin lay before the wave drew it up, metres ahead of the crest.
    lay: f32,
}

struct VertexOutput {
    @builtin(position) @invariant position: vec4<f32>,
    @location(0) vWorld: vec3<f32>,
    @location(1) vNormal: vec3<f32>,
    // Metres along the crest and over the outline, the outline's own coordinate (0 back to 5 front), height above the foot.
    @location(2) vSkin: vec4<f32>,
    // How white, thickness, share, how far the lip has come (0 to 1 as it lands, more after).
    @location(3) vWater: vec4<f32>,
    // Height of the crest, collapse into a bore (0 to 1), seconds since it went over, shelter under the lip.
    @location(4) vBreak: vec4<f32>,
    // The heading, how open the skin lies, and how far its pattern is drawn out (1 as it lay, less as it is stretched).
    @location(5) vHeading: vec4<f32>,
    // Where the water of this skin lay: on the grid of the waves (vXZ of the sea) and in the world.
    @location(6) vLay: vec4<f32>,
    // vShoreSwell of the sea beneath.
    @location(7) vSwell: vec4<f32>,
    // Fold and height of the sea beneath, the gust over it, and how far the white water runs down the face, in heights.
    @location(8) vSea: vec4<f32>,
}

//!include sea-displacement.wgsl
//!include shoaling.wgsl
//!include sea-point.wgsl
//!include value-noise.wgsl
//!include wind-patches.wgsl

fn cubic(a: vec2<f32>, b: vec2<f32>, c: vec2<f32>, d: vec2<f32>, t: f32) -> vec2<f32> {
    let s = 1f - t;
    return a * (s * s * s) + b * (3f * s * s * t) + c * (3f * s * t * t) + d * (t * t * t);
}

// How far the curl has fallen in and the wave has become a bore. A spilling crest crumbles from the top at once; a plunging
// one holds its tube until a moment after the lip has landed.
fn collapse(s: Section) -> f32 {
    return mix(smoothstep(-.4f, 1.8f, s.time.x), smoothstep(-.05f, .75f, s.time.x - s.time.y), s.form.z) * (1f - .65f * s.shore.z);
}

// The outline at v: 0 to 1 the back, to 2 the top of the lip, to 3 its underside, to 4 the face, to 5 the water ahead.
fn outline(v: f32, s: Section) -> Outline {
    let h = s.form.x;
    let steep = s.form.y;
    let out = smoothstep(0f, .22f, s.time.x) * s.form.z;
    let fall = clamp(s.time.x, 0f, s.time.y);
    let bore = collapse(s);
    let open = smoothstep(1.5f, 4.5f, s.form.w);
    let back = h * mix(mix(7.5f, 5f, steep), mix(3.2f, 2f, open), bore) + 1.5f;
    // The lip leaves the crest level at a steady speed and falls freely; what left first is lowest and thinnest.
    // Along its edge the sheet is thrown a little farther here and falls short there.
    let fray = .78f + .3f * wavering(vec2<f32>(s.shore.x * .75f, 21f)) + .22f * wavering(vec2<f32>(s.shore.x * 2.4f, 5f));
    let throwAt = s.time.z * s.form.z * fall * fray;
    let drop = fall / max(s.time.y, .01f);
    let root = .3f * h * out;
    let segment = min(floor(v), 4f);
    let t = v - segment;
    // From a rolling shoulder to a wall.
    let wall = smoothstep(.15f, 1f, steep);
    let toe = mix(4.4f, mix(1.1f, .95f, out), wall) * h + .3f;
    var p = vec2<f32>(0f);
    var thick = 3f;
    // The lip digs in and throws the water ahead of it up again, a little farther back as the wave runs over the place.
    let since = s.time.x - s.time.y;
    let splash = s.form.z * smoothstep(-.12f, .08f, since) * (1f - smoothstep(.35f, .9f, since));
    let landing = s.time.z * s.form.z * s.time.y + .15f * h - .9f * max(since, 0f);
    if (segment < 1f) {
        p = vec2<f32>(back * (t - 1f), h * smoothstep(0f, 1f, t));
        thick = mix(4f, .6f * h, t * t);
    } else if (segment < 3f) {
        let q = select(1f - t, t, segment < 2f);
        let along = drop * q;
        p = vec2<f32>(throwAt * q, h * (1f - along * along));
        let normal = normalize(vec2<f32>(2f * h * along, max(s.time.z, .5f) * s.time.y));
        let lip = root * (.12f + .88f * pow(1f - q, 1.3f));
        thick = max(lip, .04f);
        if (segment >= 2f) { p -= normal * lip; }
    } else {
        // The wall goes hollow as the water it stands in is drawn up into the lip.
        let b = mix(mix(vec2<f32>(1.7f, 1f), vec2<f32>(.22f, .8f), wall), vec2<f32>(-.5f, .66f), out) * h;
        let c = mix(mix(vec2<f32>(2.2f, 0f), vec2<f32>(.12f, .02f), wall), vec2<f32>(-.42f, 0f), out) * h;
        if (segment < 4f) {
            p = cubic(vec2<f32>(0f, h - root), b, c, vec2<f32>(toe, 0f), t);
            thick = mix(.45f * h, 2.5f, t);
        } else {
            // The points crowd to where the lip digs in: what it throws up is narrow.
            let ahead = 1.8f * h + .5f;
            let struck = clamp((landing - toe) / ahead, .12f, .8f);
            let crowd = .75f * splash;
            p = vec2<f32>(toe + ahead * mix(t, struck + (t - struck) * (t - struck) * sign(t - struck) / select(struck, 1f - struck, t > struck), crowd), 0f);
        }
    }
    // A bore: a steep, rounded head of broken water that runs on from where the lip came down, and a long back. The fallen
    // lip makes its front; the tube behind closes up inside it.
    let head = .5f * s.time.z * s.form.z * s.time.y;
    let broken = mix(.74f, .55f, open) * h;
    let snout = s.form.w * broken;
    let down = select(t, 1f - t, segment == 2f);
    let inward = select(1f, .8f, segment >= 2f);
    var roll = vec2<f32>(head + snout * pow(down, .85f) * inward, broken * (1f - down * down * (1.9f - .9f * down)) * inward);
    if (segment < 1f) {
        roll = vec2<f32>(mix(-back, head, t), broken * t * t * (3f - 2f * t));
    } else if (segment >= 4f) {
        roll = vec2<f32>(head + .8f * snout + (1.6f * h + .5f) * t, 0f);
    }
    p = mix(p, roll, bore);
    // The face draws the water ahead of the wave up into the lip, over its edge and back to the crest: the skin holds what lay
    // between the toe and the crest, stretched to several times its length.
    let brow = head * bore;
    let foot = mix(toe, head + .8f * snout, bore);
    var lay = p.x;
    if (segment == 1f) { lay = brow + (foot - brow) * .3f * t; }
    if (segment == 2f) { lay = brow + (foot - brow) * (.3f + .3f * t); }
    if (segment == 3f) { lay = brow + (foot - brow) * (.6f + .4f * t); }
    // It goes up in jets, close together and of every height, and leans the way it was thrown: steep behind, hollow ahead.
    let jets = .55f * wavering(vec2<f32>(s.shore.x * .7f, 3.7f)) + .6f * wavering(vec2<f32>(s.shore.x * 2.3f, 9.1f));
    let spiked = wavering(vec2<f32>(s.shore.x * 5.1f, 23f + 2f * max(since, 0f)));
    let ragged = (.35f + .8f * smoothstep(.2f, .95f, jets)) * (.45f + 1.1f * spiked * spiked);
    let past = (p.x - landing) / (.4f * h + .1f);
    let jet = splash * ragged * select(exp(-1.5f * past), exp(-5f * past * past), past < 0f) * smoothstep(4f, 4.2f, v);
    p += vec2<f32>(.45f * jet * jet, .8f * jet) * h;
    // The bore runs ahead in some places and hangs back in others, and stands higher where it does.
    let surge = wavering(vec2<f32>(s.shore.x * .13f, 7f)) + .4f * wavering(vec2<f32>(s.shore.x * .37f, 3f - .15f * s.time.x)) - .7f;
    p.x += bore * smoothstep(.3f, 1f, v) * surge * (.5f + .8f * h);
    p.y *= 1f + bore * mix(.55f, .25f, open) * surge;
    // Broken water heaves in lumps that tumble down the front as the bore runs over them. What was the tube stays inside
    // them, and they settle where it runs out at the foot.
    let shell = select(v, 1f + down, segment >= 2f && segment < 4f);
    let front = select(select(1f - smoothstep(.55f, 1f, shell - 1f), .4f * smoothstep(.1f, .5f, v) + .6f * smoothstep(.55f, 1f, v), segment < 1f), 0f, segment >= 4f);
    let size = max(.5f, .3f + .25f * h) * (1f + .8f * open);
    let skin = vec2<f32>(s.shore.x, (shell - 1f) * 1.5f * h - 1.7f * max(s.time.x, 0f)) / size;
    // Billows, round on top with creases between them.
    let lumps = .5f * wavering(skin * .55f + vec2<f32>(17f, 3f)) + .55f * abs(2f * wavering(skin * .95f + vec2<f32>(5f, 41f)) - 1f)
        + .3f * abs(2f * wavering(skin * 2.1f + vec2<f32>(29f, 7f)) - 1f);
    let lean = clamp(shell - 1f, 0f, 1f);
    let outward = .35f + .85f * lean;
    p.x += bore * front * .5f * h * smoothstep(.5f, 1f, lean) * (wavering(vec2<f32>(s.shore.x * .6f, 13f - .4f * s.time.x)) - .4f);
    // Along the crest they only ruffle the skyline; lower down they stand out.
    let proud = mix(.45f, 1f, smoothstep(0f, .3f, abs(shell - 1.05f)));
    p += vec2<f32>(sin(outward), cos(outward)) * ((1f + .5f * open) * bore * front * proud * min(.62f * h, .3f + .22f * h) * (min(lumps, .55f + .35f * lumps) - .5f));
    // Unbroken, it still carries the small waves it came in with.
    let carried = wavering(vec2<f32>(s.shore.x * .45f, p.x * .35f + .8f * s.time.x)) + .5f * wavering(vec2<f32>(s.shore.x * 1.2f, 31f + p.x * .8f + s.time.x)) - .75f;
    p += vec2<f32>(.7f, .35f) * (carried * .11f * h * (1f - bore) * smoothstep(.1f, .7f, v) * (1f - smoothstep(3.3f, 3.95f, v)));
    var white = max(bore * smoothstep(0f, .35f, v), splash * smoothstep(3.9f, 4f, v));
    // The foot of the strip goes under at both ends, where the sea takes over.
    p.y -= .1f * (1f - smoothstep(0f, .12f, v)) + .1f * smoothstep(4.6f, 5f, v);
    return Outline(p, mix(thick, 3f, bore), white, mix(1f, smoothstep(.12f, .8f, lumps), bore * front), lay);
}

fn between(a: Section, b: Section, t: f32) -> Section {
    let s = 1f - t;
    return Section(a.place * s + b.place * t, a.form * s + b.form * t, a.time * s + b.time * t, a.shore * s + b.shore * t);
}

// A sea that comes over the eye passes beneath it, as it would under a boat that rises to it: within a few metres nothing
// stands higher than a slope that starts below the eye. Level keeps the bend smooth (as shoalKeep does).
// above: how far the eye stands over the drawn sea.
fn beneathEye(place: vec2<f32>, y: f32, above: f32) -> f32 {
    let most = max(.08f, above - .6f) + .6f * max(0f, length(place - unnamed.uCamPos.xz) - .8f);
    let over = max(y, 0f) / most;
    return y * inverseSqrt(sqrt(1f + over * over * over * over));
}

// Forward metres become a place on the sea; the heading turns a little from ray to ray.
fn placed(s: Section, o: Outline, above: f32) -> vec3<f32> {
    let place = s.place.xy + s.place.zw * o.at.x;
    return vec3<f32>(place.x, beneathEye(place, o.at.y, above), place.y);
}

@vertex
fn main(@location(0) aRib: vec2<f32>, @location(1) aPlaceA: vec4<f32>, @location(2) aFormA: vec4<f32>, @location(3) aTimeA: vec4<f32>,
    @location(4) aShoreA: vec4<f32>, @location(5) aPlaceB: vec4<f32>, @location(6) aFormB: vec4<f32>, @location(7) aTimeB: vec4<f32>,
    @location(8) aShoreB: vec4<f32>) -> VertexOutput {
    let a = Section(aPlaceA, aFormA, aTimeA, aShoreA);
    let b = Section(aPlaceB, aFormB, aTimeB, aShoreB);
    var s = between(a, b, aRib.x);
    s.form.x *= s.shore.y;
    let v = aRib.y;
    let skin = outline(v, s);
    let level = s.place.xy + s.place.zw * skin.at.x;
    let fromEye = level - unnamed.uOceanCenter.xy;
    let sea = seaPoint(level, max(.4f, unnamed.uOceanCenter.z * length(fromEye)));
    let above = unnamed.uCamPos.y - sea.at.y;
    let place = placed(s, skin, above);
    // The normal from the outline a little either side, along the rib and along the crest, on the slope of the sea beneath.
    let e = .04f;
    let before = outline(max(0f, v - e), s);
    let after = outline(min(5f, v + e), s);
    var left = between(a, b, aRib.x - .2f);
    left.form.x *= left.shore.y;
    var right = between(a, b, aRib.x + .2f);
    right.form.x *= right.shore.y;
    let slope = -sea.normal.xz / max(sea.normal.y, .2f);
    var over = placed(s, after, above) - placed(s, before, above);
    let drawn = clamp((after.lay - before.lay) / max(length(over), .001f), .12f, 1f);
    over.y += dot(slope, over.xz);
    var beside = placed(right, outline(v, right), above) - placed(left, outline(v, left), above);
    beside.y += dot(slope, beside.xz);
    var normal = cross(over, beside);
    normal = select(vec3<f32>(0f, 1f, 0f), normal * inverseSqrt(max(dot(normal, normal), 1e-12f)), dot(normal, normal) > 1e-10f);
    let world = sea.at + vec3<f32>(0f, place.y, 0f);
    // The sea mesh drops with the curve of the globe.
    let drop = dot(world.xz - unnamed.uOceanCenter.xy, world.xz - unnamed.uOceanCenter.xy) * 0.00000007848f;
    var position = unnamed.uVP * vec4<f32>(world.x, world.y - drop, world.z, 1f);
    if (s.form.x < .03f) { position = vec4<f32>(2f, 2f, 2f, 1f); }
    let under = smoothstep(2.05f, 2.6f, v) * (1f - smoothstep(3.2f, 4.1f, v)) * smoothstep(.1f, .6f, s.time.x / max(s.time.y, .01f)) * s.form.z
        * (1f - smoothstep(0f, .3f, collapse(s)));
    let lay = s.place.zw * (skin.lay - skin.at.x);
    // Offscreen rows keep the GL orientation; WebGPU depth is [0,w], not [-w,w].
    position.y = -position.y;
    position.z = (position.z + position.w) * .5f;
    return VertexOutput(position, world, normal, vec4<f32>(s.shore.x, v * .6f * s.form.w * s.shore.w, v, place.y),
        vec4<f32>(skin.white, skin.thick, s.shore.y, s.time.x / max(s.time.y, .01f)), vec4<f32>(s.form.x, collapse(s), s.time.x, under),
        vec4<f32>(s.place.zw, skin.open, drawn), vec4<f32>(place.xz + lay, world.xz + lay), sea.swell,
        vec4<f32>(sea.fold, sea.at.y, windPuffAt(world.xz) * unnamed.uGustWater.w, s.form.w));
}
