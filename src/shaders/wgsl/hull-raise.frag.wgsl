// The surface the sea is drawn with beside the hull: the solved waves with the climbing water on them, leaning the way
// it is thrown. RG = height and potential, BA = horizontal displacement.
struct gl_DefaultUniformBlock {
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uAftTaper: f32,
    uWaistRise: f32,
    uBoatAt: vec3<f32>,
    uTile: vec3<f32>,
    uStand: vec2<f32>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uWave_image: texture_2d<f32>;
@group(1) @binding(2) var uClimb_image: texture_2d<f32>;
@group(1) @binding(3) var uNow_image: texture_2d<f32>;

//!include hull-form.wgsl

//!include value-noise.wgsl

// The columns stand a few centimetres apart; water between them does not, nor does it fall away faster than the sea's
// mesh can follow. Columns hidden behind the shell do not count. The last value says how much of the place is open.
struct Raised {
    climb: vec4<f32>,
    wave: vec4<f32>,
    open: f32,
}
fn raised(place: vec2<f32>) -> Raised {
    let middle = vec2<i32>(round(place));
    var climb = vec4(0f);
    var wave = vec4(0f);
    var close = 0f;
    var all = 0f;
    var sum = 0f;
    for (var i = 0i; i < 49i; i++) {
        let at = middle + 2i*(vec2(i%7i, i/7i) - vec2(3i));
        let away = vec2<f32>(at) - place;
        let w = exp(-.075f*dot(away, away));
        let held = textureLoad(uNow_image, at & vec2(511i), 0i).x;
        let open = w*max(.0001f, 1f - smoothstep(.0003f, .005f, held));
        climb += textureLoad(uClimb_image, at & vec2(511i), 0i)*open;
        sum += open;
        all += w;
        // A crest sharper than the mesh's cells would be drawn as a row of teeth.
        let near = exp(-.28f*dot(away, away));
        wave += textureLoad(uWave_image, at & vec2(511i), 0i)*near;
        close += near;
    }
    climb /= sum;
    // Higher than uStand.y the water no longer holds together; it is drops.
    climb.x = unnamed.uStand.y*(1f - exp(-climb.x/unnamed.uStand.y));
    // It goes up in ropes and comes down in lumps.
    let p = place*unnamed.uTile.z;
    let lump = .62f*wavering(p*4.3f + vec2(0f, unnamed.uStand.x*1.3f)) + .38f*wavering(p.yx*8.9f + vec2(unnamed.uStand.x*2.1f, 0f));
    climb.x *= .72f + .56f*lump;
    return Raised(climb, wave/close, sum/all);
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // uBoatAt, uTile: as in hull-imprint.frag.wgsl. uStand: time, how high the climbing water holds together.
    let span = 512f*unnamed.uTile.z;
    let raw = pixel.xy*unnamed.uTile.z - unnamed.uTile.xy;
    let off = raw - span*floor(raw/span + vec2(.5f));
    let reach = unnamed.uBoatAt.z + 3f;
    let at = vec2<i32>(pixel.xy);
    if (unnamed.uBoatAt.z == 0f || dot(off, off) > reach*reach) { return textureLoad(uWave_image, at, 0i); }
    var here = raised(vec2<f32>(at));
    let still = here.wave;
    let open = here.open;
    // Behind the shell the surface carries on level, as it stands just outside the plate at its own height. A step or a
    // slope along the plate there would cut through it in shards.
    let now = textureLoad(uNow_image, at, 0i);
    let ground = vec2(unnamed.uBoatAt.x, unnamed.uBoatAt.y) + off + now.zw;
    let L = 7f*unnamed.uHullSize.z;
    let half = 1.12f*unnamed.uHullSize.x;
    var shift = 0f;
    for (var i = 0i; i < 4i; i++) {
        let local = (unnamed.uBoatInv*vec4(ground.x, now.y + here.wave.x + here.climb.x, ground.y, 1f)).xyz;
        if (abs(local.z) > .5f*L) { break; }
        let lane = select(unnamed.uHullSize.w, -unnamed.uHullSize.w, local.x < 0f);
        let side = select(1f, -1f, local.x < lane);
        let shell = wettedBeam(local.z, local.y, L, half);
        let deep = shell.x - abs(local.x - lane) + .12f;
        // Halfway each time, or a steep ridge would swap sides of the plate for ever.
        shift = mix(shift, shell.y*max(0f, deep), select(.6f, 1f, i == 0i));
        if (shift <= 0f) { break; }
        // The hull's own side, level with the sea: the inverse matrix's first row.
        let aside = normalize(vec2(unnamed.uBoatInv[0].x, unnamed.uBoatInv[2].x));
        here = raised(vec2<f32>(at) + aside*(side*shift/unnamed.uTile.z));
    }
    let lean = here.climb.zw*(.12f*here.climb.x/max(1f, length(here.climb.zw)));
    // Nothing is drawn sideways through the plate: there the surface would fold over itself.
    return vec4(here.wave.x + here.climb.x, still.y, (still.zw + lean)*smoothstep(.45f, .95f, open));
}
