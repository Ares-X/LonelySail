// Spray thrown up by the hull, one a texel: the first rows hold clumps, water still flying together, the rest single
// drops. Free texels look for a place along the line where the shell meets the water: where the plate closes on the water, water leaves along the plate at the speed it was struck.
// First target: position, age in seconds (negative = free, -2 = fell into the sea this step). Second: velocity,
// radius of the drops.
struct gl_DefaultUniformBlock {
    uBoat: mat4x4<f32>,
    uBoatBefore: mat4x4<f32>,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uAftTaper: f32,
    uWaistRise: f32,
    uNearTile: vec4<f32>,
    uStep: vec4<f32>,
    uShift: vec4<f32>,
    uAir: vec4<f32>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uPlace_image: texture_2d<f32>;
@group(1) @binding(2) var uMotion_image: texture_2d<f32>;
@group(1) @binding(3) var uWave_image: texture_2d<f32>;
@group(1) @binding(4) var uNow_image: texture_2d<f32>;
@group(1) @binding(5) var uBefore_image: texture_2d<f32>;
@group(1) @binding(6) var uClimb_image: texture_2d<f32>;

struct Drop {
    @location(0) place: vec4<f32>,
    @location(1) motion: vec4<f32>,
}

//!include hull-form.wgsl

fn random(p: vec3<f32>) -> vec4<f32> {
    var h = fract(p.xyzx*vec4(.1031f, .1030f, .0973f, .1099f));
    h += vec4(dot(h, h.wzxy + vec4(33.33f)));
    return fract((h.xxyz + h.yzzw)*h.zywx);
}
//!include value-noise.wgsl
struct Water {
    height: f32,
    flow: vec3<f32>,
    open: vec3<f32>,
    slope: vec2<f32>,
    climb: vec4<f32>,
}
// The sea and the hull's own waves at a point of the world, with the velocity of the water there and the velocity it
// would have without the hull.
fn waterAt(xz: vec2<f32>) -> Water {
    var parcel = xz;
    for (var i = 0i; i < 2i; i++) {
        parcel = xz - textureLoad(uNow_image, vec2<i32>(floor(parcel*unnamed.uNearTile.z + unnamed.uNearTile.xy)) & vec2(511i), 0i).zw;
    }
    let at = vec2<i32>(floor(parcel*unnamed.uNearTile.z + unnamed.uNearTile.xy));
    let now = textureLoad(uNow_image, at & vec2(511i), 0i);
    let before = textureLoad(uBefore_image, at & vec2(511i), 0i);
    let here = textureLoad(uWave_image, at & vec2(511i), 0i).xy;
    let l = textureLoad(uWave_image, (at - vec2(1i, 0i)) & vec2(511i), 0i).xy;
    let r = textureLoad(uWave_image, (at + vec2(1i, 0i)) & vec2(511i), 0i).xy;
    let d = textureLoad(uWave_image, (at - vec2(0i, 1i)) & vec2(511i), 0i).xy;
    let u = textureLoad(uWave_image, (at + vec2(0i, 1i)) & vec2(511i), 0i).xy;
    let grad = vec4(r - l, u - d)*(.5f*unnamed.uNearTile.z);
    let sway = (now - before)*unnamed.uStep.z;
    return Water(now.y + here.x*unnamed.uNearTile.w, vec3(sway.z + grad.y, sway.y, sway.w + grad.w), sway.zyw, grad.xz, textureLoad(uClimb_image, at & vec2(511i), 0i));
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> Drop {
    // uStep: seconds, steps so far, 1/seconds between the two imprints, 1 when nothing is in the air yet.
    // uShift: how the floating origin moved, hull stations each texel stands for, sea area each texel stands for.
    let at = vec2<i32>(pixel.xy);
    let dt = unnamed.uStep.x;
    var place = textureLoad(uPlace_image, at, 0i);
    var motion = textureLoad(uMotion_image, at, 0i);
    if (unnamed.uStep.w > 0f) { return Drop(vec4(0f, 0f, 0f, -1f), vec4(0f)); }
    place = vec4(place.x + unnamed.uShift.x, place.y, place.z + unnamed.uShift.y, place.w);
    let L = 7f*unnamed.uHullSize.z;
    let half = 1.12f*unnamed.uHullSize.x;
    let clump = at.y < 96i;
    if (place.w >= 0f) {
        // Air drags a drop by its size: mist goes with the wind at once, a large one hardly notices it.
        let air = vec3(unnamed.uAir.x, 0f, unnamed.uAir.y) - motion.xyz;
        let drag = min(8f, .00022f*length(air)/max(.00004f, motion.w) + .0000012f/max(.0000001f, motion.w*motion.w));
        let pull = 1f - exp(-drag*dt);
        motion = vec4(motion.xyz + air*pull + vec3(0f, -9.81f*dt*(1f - .5f*pull), 0f), motion.w);
        place = vec4(place.xyz + motion.xyz*dt, place.w + dt);
        let local = (unnamed.uBoatInv*vec4(place.xyz, 1f)).xyz;
        let shell = wettedBeam(local.z, local.y, L, half);
        let t = 2f*local.z/L;
        if (abs(t) < 1f && local.y < deckHeight(t, local.z) && shell.y > 0f && abs(abs(local.x) - unnamed.uHullSize.w) < shell.x - .03f) {
            return Drop(vec4(place.xyz, -1f), motion);
        }
        if (place.w > select(6f, 1.1f + 1.2f*fract(f32(at.x)*.618f), clump)) { return Drop(vec4(place.xyz, -1f), motion); }
        if (motion.y < 0f && place.y < waterAt(place.xz).height) { return Drop(vec4(place.xyz, -2f), motion); }
        return Drop(place, motion);
    }
    let free = Drop(vec4(0f, 0f, 0f, -1f), vec4(0f));
    let a = random(vec3(vec2<f32>(at), unnamed.uStep.y));
    let b = random(vec3(vec2<f32>(at.yx) + vec2(171f, 57f), unnamed.uStep.y + 11f));
    let c = random(vec3(vec2<f32>(at) + vec2(311f, 131f), unnamed.uStep.y + 29f));
    let time = unnamed.uAir.z;
    if (a.w < .75f) {
        // A station on the shell, port or starboard, of either hull.
        let side = select(-1f, 1f, a.x < .5f);
        let lane = select(-1f, 1f, fract(a.x*2f) < .5f)*unnamed.uHullSize.w;
        // One station in thirty lies on the stem itself, where the blow is hardest.
        let stem = a.y > .967f;
        let z = select((a.y/.967f - .5f)*L*.998f, (.48f + .018f*fract(a.y*30f))*L, stem);
        let t = 2f*z/L;
        let deck = deckHeight(t, z);
        let keel = (-.62f*(1f - pow(abs(t)*3.5f/3.62f, 3f)) - .02f)*unnamed.uHullSize.y;
        var y = 0f;
        var beam = 0f;
        var water: Water;
        for (var i = 0i; i < 3i; i++) {
            beam = wettedBeam(z, y, L, half).x;
            let p = (unnamed.uBoat*vec4(lane + side*(beam + .05f), y, z, 1f)).xyz;
            water = waterAt(p.xz);
            y = clamp(y + (water.height - p.y)/max(.4f, unnamed.uBoat[1].y), keel - .05f, deck);
        }
        if (y <= keel + .01f) { return free; }
        let e = .03f;
        let flare = (wettedBeam(z, y + e, L, half).x - wettedBeam(z, y - e, L, half).x)/(2f*e);
        let taper = (wettedBeam(z + e, y, L, half).x - wettedBeam(z - e, y, L, half).x)/(2f*e);
        let outward = normalize(vec3(side, -flare, select(-taper, 1.1f, stem)));
        let local = vec4(lane + side*beam, y, z, 1f);
        let p = (unnamed.uBoat*local).xyz;
        let plate = (p - (unnamed.uBoatBefore*local).xyz)/dt;
        let n = normalize((unnamed.uBoat*vec4(outward, 0f)).xyz);
        let toss = (c.xyz - vec3(.5f))*2f;
        // A bow running steadily parts the water and lifts it as a smooth wave. It is thrown when the bow comes down on it.
        let pound = smoothstep(.35f, 1.9f, water.open.y - plate.y);
        if (a.w < .25f) {
            // The sheet on the shell tears along its top into drops, which fly on as it was thrown.
            let q = p.xz + normalize(n.xz + vec2(0f, .0001f))*(.04f + .4f*b.x*unnamed.uHullSize.z);
            let sheet = waterAt(q).climb;
            // Only water still on its way up tears off; what slumps and runs out over the sea stays with it.
            let speed = max(0f, sheet.y);
            let tear = wavering(vec2(z*7f + 7f*side + 13f*lane, time*8f))*.6f + wavering(vec2(z*19f + 3f*side, time*17f))*.4f;
            if (sheet.x < .04f || a.z > dt*unnamed.uShift.z*select(16000f, 5200f, clump)*mix(.1f, select(1f, 4f, clump), pound)*sheet.x*speed*smoothstep(.42f, .66f, tear)*select(1f, smoothstep(1f, 2.2f, speed), clump)) { return free; }
            let away = normalize(n.xz + vec2(0f, .0001f))*speed*(.2f + .65f*b.z);
            let velocity = sheet.zyw*vec3(1f, .75f, 1f)*(.8f + .6f*b.y) + vec3(away.x, (.2f + .5f*speed)*b.z*b.z, away.y) + toss*(.15f + .22f*speed);
            return Drop(vec4(q.x, water.height + sheet.x*(.7f + .4f*c.w), q.y, 0f), vec4(velocity, select(.0005f + .0024f*pow(b.w, 9f), .0026f + .0024f*b.w, clump)));
        }
        // Struck at the speed the plate meets water it has not yet moved.
        let closing = dot(plate - water.open, n);
        // The sheet holds together along the plate for a hand's breadth and lets go in gusts.
        let gust = wavering(vec2(z*1.3f + 17f*side + 31f*lane, time*3.1f))*.6f + wavering(vec2(z*3.7f + 5f*side, time*6.3f))*.4f;
        let fine = wavering(vec2(z*11f + 7f*side + 13f*lane, time*15f));
        // Over a flaring plate the waterline runs outward faster than the plate closes, and the water runs with it.
        let run = min(closing*max(0f, -n.y)/max(.3f, sqrt(1f - n.y*n.y)), length(plate - water.open));
        // A section that flares sends the water up it as it falls (see hull-climb.frag.wgsl).
        let plunge = max(0f, water.open.y - plate.y)*smoothstep(0f, .3f, -n.y);
        let force = (closing*closing + .6f*run*run)*mix(.12f, 1f, pound) + .5f*plunge*plunge - select(.45f, 1.5f, clump) - .5f*(1f - gust);
        if (closing <= 0f || force <= 0f) { return free; }
        let chance = dt*unnamed.uShift.z*select(3200f, mix(110f, 2400f, pound), clump)*min(force, 12f)*smoothstep(.3f, .72f, .65f*gust + .35f*fine)/.5f;
        if (a.z > chance) { return free; }
        var up = vec3(0f, 1f, 0f) - n*n.y;
        up = up/max(.2f, length(up));
        // Water cannot leave faster than it was struck; flare turns more of it aside and down.
        let jet = .65f*closing*mix(.45f, 1.1f, pound)*(.25f + .6f*gust*gust + .4f*b.x*b.x) + (run + plunge)*(.15f + .5f*gust*gust + .3f*b.x*b.x);
        let velocity = water.flow + n*closing*(1.15f + .75f*b.y) + up*jet + (c.xyz - vec3(.5f))*(.1f + .16f*closing);
        // The harder the blow, the finer the drops it leaves, but for a few large ones.
        // A clump is a swarm of large ones.
        let radius = select(.0005f + .0024f*pow(b.z, 9f), .0026f + .0024f*b.z, clump);
        return Drop(vec4(p + n*.03f + vec3(0f, .01f, 0f) + velocity*(dt*b.x), dt*b.x), vec4(velocity, radius));
    }
    // Crests that spill throw a little of themselves ahead.
    let q = (b.xy - vec2(.5f))*vec2(6f*half + 2f*unnamed.uHullSize.w, 1.5f*L);
    let p = (unnamed.uBoat*vec4(q.x, 0f, q.y, 1f)).xyz;
    let water = waterAt(p.xz);
    let steep = length(water.slope);
    if (clump || a.z > dt*unnamed.uShift.w*700f*smoothstep(.5f, 1.1f, steep)/.25f) { return free; }
    let down = -water.slope/max(.01f, steep);
    let speed = 1.1f*sqrt(steep);
    let velocity = water.flow + vec3(down.x*speed*(.4f + .7f*c.x), .35f + 1.25f*speed*c.y*c.y, down.y*speed*(.4f + .7f*c.x))
        + (b.wzw - vec3(.5f))*vec3(.5f, 0f, -.5f);
    return Drop(vec4(p.x, water.height + .02f, p.z, 0f), vec4(velocity, .0006f + .0026f*pow(c.z, 6f)));
}
