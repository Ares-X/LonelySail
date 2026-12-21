// The water that climbs the shell where a plate closes on it: the ridge at the bow, the sheet squeezed out when the
// bow comes down. It stands on the solved waves, a column a texel, each with the velocity it was thrown with.
// R = its height in metres, G = its upward speed, BA = its speed over the sea.
struct gl_DefaultUniformBlock {
    uBoat: mat4x4<f32>,
    uBoatBefore: mat4x4<f32>,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uAftTaper: f32,
    uWaistRise: f32,
    uBoatAt: vec3<f32>,
    uTile: vec3<f32>,
    uStep: vec3<f32>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uClimb_image: texture_2d<f32>;
@group(1) @binding(2) var uWave_image: texture_2d<f32>;
@group(1) @binding(3) var uNow_image: texture_2d<f32>;
@group(1) @binding(4) var uBefore_image: texture_2d<f32>;

//!include hull-form.wgsl

//!include value-noise.wgsl

fn heaped(at: vec2<i32>) -> f32 {
    return textureLoad(uClimb_image, at & vec2(511i), 0i).x;
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // uBoatAt, uTile: as in hull-imprint.frag.wgsl. uStep: seconds, 1 when the tile starts flat, time.
    let dt = unnamed.uStep.x;
    let span = 512f*unnamed.uTile.z;
    let raw = pixel.xy*unnamed.uTile.z - unnamed.uTile.xy;
    let off = raw - span*floor(raw/span + vec2(.5f));
    let reach = unnamed.uBoatAt.z + 3f;
    if (unnamed.uStep.y > 0f || unnamed.uBoatAt.z == 0f || dot(off, off) > reach*reach) { return vec4(0f); }
    let at = vec2<i32>(pixel.xy);
    // Every column within two texels that ends this step here brings its water and its motion along.
    var height = 0f;
    var motion = vec3(0f);
    for (var i = 0i; i < 25i; i++) {
        let o = vec2(i%5i, i/5i) - vec2(2i);
        let from = textureLoad(uClimb_image, (at + o) & vec2(511i), 0i);
        let gap = max(vec2(0f), vec2(1f) - abs(vec2<f32>(o) + from.zw*(dt/unnamed.uTile.z)));
        let share = from.x*gap.x*gap.y;
        height += share;
        motion += share*from.yzw;
    }
    motion = select(vec3(0f), motion/max(.00001f, height), height > .0005f);

    let now = textureLoad(uNow_image, at, 0i);
    let sway = (now - textureLoad(uBefore_image, at, 0i))/dt;
    let wave = textureLoad(uWave_image, at, 0i);
    let p = vec3(unnamed.uBoatAt.x + off.x + now.z + wave.z, now.y + wave.x, unnamed.uBoatAt.y + off.y + now.w + wave.w);
    let local = (unnamed.uBoatInv*vec4(p, 1f)).xyz;
    let L = 7f*unnamed.uHullSize.z;
    let half = 1.12f*unnamed.uHullSize.x;
    let lane = select(unnamed.uHullSize.w, -unnamed.uHullSize.w, local.x < 0f);
    let side = select(1f, -1f, local.x < lane);
    let z = clamp(local.z, -.497f*L, .497f*L);
    let shell = wettedBeam(z, local.y, L, half);
    if (shell.y > 0f && local.y < deckHeight(2f*z/L, z)) {
        let e = .03f;
        let flare = (wettedBeam(z, local.y + e, L, half).x - wettedBeam(z, local.y - e, L, half).x)/(2f*e);
        let taper = (wettedBeam(z + e, local.y, L, half).x - wettedBeam(z - e, local.y, L, half).x)/(2f*e);
        // Ahead of the stem the water meets its edge, and parts to either side of it.
        let ahead = vec2(abs(local.x - lane)*side, local.z - z);
        let outward = normalize(select(vec3(side, -flare, -taper), vec3(ahead.x, -flare*length(ahead), ahead.y), local.z > z));
        let gap = length(vec2((abs(local.x - lane) - shell.x)/sqrt(1f + taper*taper), local.z - z))
            *select(1f, -1f, abs(local.x - lane) < shell.x && local.z == z);
        // A hand's breadth of water beside the plate, and what the sea's mesh draws of it behind the plate. That part
        // is the hull's: it goes nowhere, and drops when the plate draws back.
        // How deep the plate stands in the water here: a deep hull moves a thicker sheet and sends it higher.
        let keel = (-.62f*(1f - pow(min(1f, abs(2f*z/L)*3.5f/3.62f), 3f)) - .02f)*unnamed.uHullSize.y;
        let draught = max(.03f, local.y - keel);
        let touch = shell.y*(1f - smoothstep(.06f*draught, .24f*draught + .05f, gap))*smoothstep(-.34f, -.2f, gap);
        if (touch > 0f) {
            let n = normalize((unnamed.uBoat*vec4(outward, 0f)).xyz);
            let on = vec4(lane + side*shell.x, local.y, z, 1f);
            let plate = ((unnamed.uBoat*on).xyz - (unnamed.uBoatBefore*on).xyz)/dt;
            let pace = plate - sway.zyw;
            let closing = dot(pace, n);
            if (closing > 0f) {
                // A wedge entering water throws it along its face at up to half pi times the speed it closes with; it
                // climbs as that speed carries it, until it is too thin to hold and flies on as drops. A shallow hull
                // running ahead fast lets most of it slip under: the height goes as 1/(1 + U/sqrt(gD)), the fit to measured
                // bow waves by Noblesse, Delhommeau, Guilbaud, Hendrix and Yang (J. Fluid Mech. 600, 2008).
                // No plate meets smooth water: the sheet goes up in tongues.
                let tongue = .5f + .65f*wavering(vec2(z*1.7f + 41f*side + 17f*lane, unnamed.uStep.z*2.3f))
                    + .55f*wavering(vec2(z*5.3f + 23f*side + 5f*lane, unnamed.uStep.z*6.1f));
                // Where a flaring section comes down on the water, the waterline runs up it ahead of the plate: by up
                // to half pi less one of the speed of the fall for a flat wedge (Wagner, 1932), by less for one as sharp as a bow.
                let plunge = max(0f, -pace.y)*smoothstep(0f, .3f, -n.y);
                let jet = tongue*(1.75f*closing*sqrt(2.8f/(1f + length(pace.xz)/sqrt(9.81f*draught))) + .36f*plunge);
                let face = normalize(vec3(0f, 1f, 0f) - n*n.y + vec3(0f, .0001f, 0f));
                let hold = .6f*unnamed.uHullSize.y;
                let top = hold*(1f - exp(-jet*jet*face.y*face.y/(19.62f*hold)));
                let thrown = face*jet*sqrt(max(0f, 1f - height/max(.001f, top))) + vec3(n.x, 0f, n.z)*closing;
                let take = touch*(1f - exp(-dt/.04f));
                motion += max(0f, thrown.y - motion.x)*take*vec3(1f, 0f, 0f) + vec3(0f, thrown.xz - motion.yz)*take;
            }
        }
        if (gap < 0f) { motion = vec3(motion.x, 0f, 0f); }
    }
    // Where it heaps up it weighs on what lies beside it: the heap slumps and spreads instead of standing as a cone.
    // That goes by its slope over a metre. A ripple no wider than the water is deep hardly presses on what lies beneath,
    // and given its full weight it would swing up and down into a row of creases.
    var lean = vec2(0f);
    for (var i = 2i; i <= 6i; i += 2i) {
        lean += f32(i)*vec2(heaped(at + vec2(i, 0i)) - heaped(at - vec2(i, 0i)), heaped(at + vec2(0i, i)) - heaped(at - vec2(0i, i)));
    }
    motion -= vec3(0f, lean)*(9.81f*dt/(112f*unnamed.uTile.z));
    motion.x -= 9.81f*dt;
    height += motion.x*dt;
    if (height <= 0f) { return vec4(0f); }
    return vec4(min(height, 2.5f), motion);
}
