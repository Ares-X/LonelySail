// How deep the hull holds down each parcel of water: the immersed depth of the real section under the open sea,
// averaged over the texel. Its change from one step to the next is the water the hull pushes away or lets back in.
// Water does not close up behind a shell at once: what it leaves is dead water that fills in within a few tenths of a
// second. R = depth, negative where it is only such dead water, G = height of the open sea there, BA = that parcel's horizontal displacement.
struct gl_DefaultUniformBlock {
    uShoreRays: array<vec4<f32>, 2>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uSetBound: f32,
    uPassageWater: vec3<f32>,
    uPassageHull: vec3<f32>,
    uPassageFront: array<vec4<f32>, 6>,
    uPassageAxis: array<Padded_vec2_f32, 6>,
    uTide: f32,
    uStormSwell: array<vec4<f32>, 2>,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uAftTaper: f32,
    uLag: f32,
    uBoatAt: vec3<f32>,
    uTile: vec3<f32>,
    uKeep: f32,
}
struct Padded_vec2_f32 {
    value: vec4<f32>,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uShoreTravel_image: texture_2d_array<f32>;
@group(1) @binding(2) var uShoreTravel_sampler: sampler;
@group(1) @binding(3) var uBefore_image: texture_2d<f32>;

//!include sea-displacement.wgsl

// The mesh of ocean.vert.wgsl at its finest open-sea spacing, 0.4 m.
fn openSea(xz: vec2<f32>) -> vec3<f32> {
    let sp = .4f;
    var P = vec3(xz.x, unnamed.uTide + shoreSwell(xz, unnamed.uLag, 1f, 1f).z, xz.y);
    var packet = vec2(0f);
    for (var i = 0i; i < 17i; i++) {
        let w = unnamed.uW[i];
        let shape = unnamed.uW2_[i];
        if (w.w == 0f || shape.w <= 2.5f*sp) { continue; }
        let A = w.w*smoothstep(2.5f*sp, 5f*sp, shape.w);
        let harmonic = smoothstep(5f*sp, 10f*sp, shape.w);
        let th = w.z*dot(w.xy, xz) + shape.z + sqrt(9.81f*w.z)*unnamed.uLag;
        let s = sin(th);
        let c = cos(th);
        if (inWindSet(i)) { packet += vec2(s, c)*(A*harmonic); }
        P += vec3(shape.x*A*w.x*c, A*waveProfile(s, c, shape.y*harmonic).x, shape.x*A*w.y*c);
    }
    P.y += boundSet(packet) + passageSwell(P.xz, unnamed.uLag).x;
    return P;
}

fn held(world: vec3<f32>) -> f32 {
    let p = (unnamed.uBoatInv*vec4(world, 1f)).xyz;
    let b = vec3(abs(abs(p.x) - unnamed.uHullSize.w), p.yz)/unnamed.uHullSize.xyz;
    let t = b.z/3.5f;
    if (abs(t) >= 1f) { return 0f; }
    let beam = 1.12f*select(sqrt(max(0f, 1f - unnamed.uAftTaper*t*t)), pow(1f - t*t, .62f), t > 0f);
    let across = b.x/max(.001f, beam);
    if (across >= 1f) { return 0f; }
    let keel = -.62f*(1f - pow(abs(b.z)/3.62f, 3f)) - .02f;
    let deck = .62f + max(t, 0f)*max(t, 0f)*.36f + min(t, 0f)*min(t, 0f)*.08f;
    let shell = keel + (deck - keel)*pow(1f - sqrt(1f - pow(across, 3.3333333f)), .85f);
    return max(0f, min(b.y, deck) - shell)*unnamed.uHullSize.y;
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // uTile: the hull's place in the tile in metres, and metres per texel; uBoatAt.z: how far the hull can reach.
    let span = 512f*unnamed.uTile.z;
    let raw = pixel.xy*unnamed.uTile.z - unnamed.uTile.xy;
    let off = raw - span*floor(raw/span + vec2(.5f));
    let xz = unnamed.uBoatAt.xy + off;
    let sea = openSea(xz);
    var depth = 0f;
    let dead = unnamed.uKeep*abs(textureLoad(uBefore_image, vec2<i32>(pixel.xy), 0i).x);
    if (dot(off, off) > unnamed.uBoatAt.z*unnamed.uBoatAt.z) { return vec4(select(-dead, 0f, dead < .002f), sea.y, sea.x - xz.x, sea.z - xz.y); }
    for (var i = 0i; i < 16i; i++) {
        let o = (vec2(f32(i%4i), f32(i/4i)) - vec2(1.5f))*(.25f*unnamed.uTile.z);
        depth += held(sea + vec3(o.x, 0f, o.y));
    }
    return vec4(select(-dead, depth/16f, depth/16f >= dead), sea.y, sea.x - xz.x, sea.z - xz.y);
}
