// A sea going over on a shoaling shore. One instance is the strip between two neighbouring rays of the shore survey
// (src/world/shore-breakers.js); a rib across it runs from the back of the wave over the crest, out along the lip and back
// under it, down the hollow face and on over the water in front. The outline is worked out in the plane of travel, in metres
// from the crest, and stands on the drawn sea.
struct Padded_vec2_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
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
}

@group(0) @binding(0) var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(1) var uShoreTravel_sampler: sampler;
@group(0) @binding(2) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(3) var uShoalMap0_image: texture_2d<f32>;
@group(0) @binding(4) var uShoalMap0_sampler: sampler;
@group(0) @binding(5) var uShoalMap1_image: texture_2d<f32>;
@group(0) @binding(6) var uShoalMap1_sampler: sampler;

// place: x, z and the heading. form: height, steepness (0 to 1), how far it plunges, depth.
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
}

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) vWorld: vec3<f32>,
    @location(1) vNormal: vec3<f32>,
    // Metres along the crest and over the outline, the outline's own coordinate (0 back to 5 front), height above the foot.
    @location(2) vSkin: vec4<f32>,
    // How white, thickness, share, how far the lip has come (0 to 1 as it lands, more after).
    @location(3) vWater: vec4<f32>,
    // Height of the crest, collapse into a bore (0 to 1), seconds since it went over, shelter under the lip.
    @location(4) vBreak: vec4<f32>,
    // The heading, and how open the skin lies.
    @location(5) vHeading: vec3<f32>,
}

//!include sea-displacement.wgsl
//!include shoaling.wgsl
//!include sea-point.wgsl
//!include value-noise.wgsl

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
    let back = h * mix(mix(7.5f, 5f, steep), 3.2f, bore) + 1.5f;
    // The lip leaves the crest level at a steady speed and falls freely; what left first is lowest and thinnest.
    // Along its edge the sheet is thrown a little farther here and falls short there.
    let fray = .78f + .3f * wavering(vec2<f32>(s.shore.x * .75f, 21f)) + .22f * wavering(vec2<f32>(s.shore.x * 2.4f, 5f));
    let throwAt = s.time.z * s.form.z * fall * fray;
    let drop = fall / max(s.time.y, .01f);
    let root = .3f * h * out;
    let segment = min(floor(v), 4f);
    let t = v - segment;
    var p = vec2<f32>(0f);
    var thick = 3f;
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
        // From a rolling shoulder to a wall, and then hollow as the water it stands in is drawn up into the lip.
        let wall = smoothstep(.15f, 1f, steep);
        let b = mix(mix(vec2<f32>(1.7f, 1f), vec2<f32>(.22f, .8f), wall), vec2<f32>(-.5f, .66f), out) * h;
        let c = mix(mix(vec2<f32>(2.2f, 0f), vec2<f32>(.12f, .02f), wall), vec2<f32>(-.42f, 0f), out) * h;
        let toe = vec2<f32>(mix(4.4f, mix(1.1f, .95f, out), wall) * h + .3f, 0f);
        if (segment < 4f) {
            p = cubic(vec2<f32>(0f, h - root), b, c, toe, t);
            thick = mix(.45f * h, 2.5f, t);
        } else {
            p = vec2<f32>(toe.x + (1.8f * h + .5f) * t, 0f);
        }
    }
    // A bore: a steep, rounded head of broken water that runs on from where the lip came down, and a long back. The fallen
    // lip makes its front; the tube behind closes up inside it.
    let head = .5f * s.time.z * s.form.z * s.time.y;
    let broken = .74f * h;
    let snout = 1.5f * broken;
    let down = select(select(t, 1f - t, segment >= 2f), t, segment >= 3f);
    let inward = select(1f, .8f, segment >= 2f);
    var roll = vec2<f32>(head + snout * pow(down, .85f) * inward, broken * (1f - down * down * (1.9f - .9f * down)) * inward);
    if (segment < 1f) {
        roll = vec2<f32>(mix(-back, head, t), broken * t * t * (3f - 2f * t));
    } else if (segment >= 4f) {
        roll = vec2<f32>(head + .8f * snout + (1.6f * h + .5f) * t, 0f);
    }
    p = mix(p, roll, bore);
    // The lip digs in and throws the water ahead of it up again.
    let since = s.time.x - s.time.y;
    let splash = s.form.z * smoothstep(0f, .28f, since) * (1f - smoothstep(.35f, .9f, since));
    let ragged = .45f + .75f * smoothstep(.2f, .95f, .55f * wavering(vec2<f32>(s.shore.x * .7f, 3.7f)) + .6f * wavering(vec2<f32>(s.shore.x * 2.3f, 9.1f)));
    let from = (p.x - 2f * head - .35f * h + .9f * max(since, 0f)) / (.4f * h + .1f);
    p.y += splash * .4f * h * ragged * exp(-from * from) * step(4f, v);
    // Broken water heaves in lumps that tumble down the front as the bore runs over them.
    let front = select(smoothstep(.55f, 1f, v), select(1f - .6f * smoothstep(.75f, 1f, t), 0f, segment >= 2f), segment >= 1f);
    let size = max(.5f, .3f + .25f * h);
    let skin = vec2<f32>(s.shore.x, (v - 1f) * 1.5f * h - 1.7f * max(s.time.x, 0f)) / size;
    // Billows, round on top with creases between them.
    let lumps = .5f * wavering(skin * .55f + vec2<f32>(17f, 3f)) + .55f * abs(2f * wavering(skin * .95f + vec2<f32>(5f, 41f)) - 1f)
        + .3f * abs(2f * wavering(skin * 2.1f + vec2<f32>(29f, 7f)) - 1f);
    let outward = .35f + .85f * clamp(v - 1f, 0f, 1f);
    p.x += bore * front * .5f * h * smoothstep(.5f, 1f, clamp(v - 1f, 0f, 1f)) * (wavering(vec2<f32>(s.shore.x * .6f, 13f - .4f * s.time.x)) - .4f);
    // Along the crest they only ruffle the skyline; lower down they stand out.
    let proud = mix(.45f, 1f, smoothstep(0f, .3f, abs(v - 1.05f)));
    p += vec2<f32>(sin(outward), cos(outward)) * (bore * front * proud * min(.62f * h, .3f + .22f * h) * (min(lumps, .55f + .35f * lumps) - .5f));
    // Unbroken, it still carries the small waves it came in with.
    let carried = wavering(vec2<f32>(s.shore.x * .45f, p.x * .35f + .8f * s.time.x)) + .5f * wavering(vec2<f32>(s.shore.x * 1.2f, 31f + p.x * .8f + s.time.x)) - .75f;
    p += vec2<f32>(.7f, .35f) * (carried * .11f * h * (1f - bore) * smoothstep(.1f, .7f, v) * (1f - smoothstep(3.3f, 3.95f, v)));
    var white = max(bore * smoothstep(0f, .35f, v), splash * step(4f, v));
    // The foot of the strip goes under at both ends, where the sea takes over.
    p.y -= .1f * (1f - smoothstep(0f, .12f, v)) + .1f * smoothstep(4.6f, 5f, v);
    return Outline(p, mix(thick, 3f, bore), white, mix(1f, smoothstep(.12f, .8f, lumps), bore * front));
}

fn between(a: Section, b: Section, t: f32) -> Section {
    let s = 1f - t;
    return Section(a.place * s + b.place * t, a.form * s + b.form * t, a.time * s + b.time * t, a.shore * s + b.shore * t);
}

// Forward metres become a place on the sea; the heading turns a little from ray to ray.
fn placed(s: Section, o: Outline) -> vec3<f32> {
    return vec3<f32>(s.place.xy + s.place.zw * o.at.x, o.at.y).xzy;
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
    // The normal from the outline a little either side, along the rib and along the crest.
    let e = .04f;
    let before = outline(max(0f, v - e), s);
    let after = outline(min(5f, v + e), s);
    var left = between(a, b, aRib.x - .2f);
    left.form.x *= left.shore.y;
    var right = between(a, b, aRib.x + .2f);
    right.form.x *= right.shore.y;
    let over = vec3<f32>(s.place.zw * (after.at.x - before.at.x), after.at.y - before.at.y).xzy;
    let beside = placed(right, outline(v, right)) - placed(left, outline(v, left));
    var normal = cross(over, beside);
    normal = select(vec3<f32>(0f, 1f, 0f), normal * inverseSqrt(max(dot(normal, normal), 1e-12f)), dot(normal, normal) > 1e-10f);
    let place = placed(s, skin);
    let fromEye = place.xz - unnamed.uOceanCenter.xy;
    let sea = seaPoint(place.xz, max(.4f, unnamed.uOceanCenter.z * length(fromEye)));
    let world = sea + vec3<f32>(0f, place.y, 0f);
    // The sea mesh drops with the curve of the globe.
    let drop = dot(world.xz - unnamed.uOceanCenter.xy, world.xz - unnamed.uOceanCenter.xy) * 0.00000007848f;
    var position = unnamed.uVP * vec4<f32>(world.x, world.y - drop, world.z, 1f);
    if (s.form.x < .03f) { position = vec4<f32>(2f, 2f, 2f, 1f); }
    let under = smoothstep(1.7f, 2.4f, v) * (1f - smoothstep(3.2f, 4.1f, v)) * smoothstep(.1f, .6f, s.time.x / max(s.time.y, .01f)) * s.form.z
        * (1f - smoothstep(0f, .3f, collapse(s)));
    let out = VertexOutput(position, world, normal, vec4<f32>(s.shore.x, v * .9f * s.shore.w, v, place.y),
        vec4<f32>(skin.white, skin.thick, s.shore.y, s.time.x / max(s.time.y, .01f)), vec4<f32>(s.form.x, collapse(s), s.time.x, under), vec3<f32>(s.place.zw, skin.open));
    // Offscreen rows keep the GL orientation; WebGPU depth is [0,w], not [-w,w].
    var clip = out;
    clip.position.y = -clip.position.y;
    clip.position.z = (clip.position.z + clip.position.w) * .5f;
    return clip;
}
