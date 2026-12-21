// Hand-maintained ocean displacement (also used by ocean-resolve).
// Frozen GLSL: 5d56a38, ocean.vert; first native WebGPU reference: f83c785.
// Uniform names, order and 16-byte Padded_* array strides are reflected by src/render/gpu.js.
struct Padded_vec2_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uShoreRays: array<vec4<f32>, 2>,
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    uSetBound: f32,
    uPassageWater: vec3<f32>,
    uPassageHull: vec3<f32>,
    uPassageFront: array<vec4<f32>, 6>,
    uPassageAxis: array<Padded_vec2_f32, 6>,
    uStormSwell: array<vec4<f32>, 2>,
    uWaistRise: f32,
    uBoatInv: mat4x4<f32>,
    uHullSize: vec4<f32>,
    uBoatPos: vec3<f32>,
    uAftTaper: f32,
    uCoaming: f32,
    uVP: mat4x4<f32>,
    uCenter: vec2<f32>,
    uSeaCentre: vec3<f32>,
    uFineGrid: vec3<f32>,
    uNearTile: vec4<f32>,
    uNearCentre: vec3<f32>,
    uFrothTile: vec4<f32>,
    uFoamLag: array<vec4<f32>, 17>,
    uGaleSea: vec2<f32>,
    uGustWater: vec4<f32>,
    uShoalA: array<vec4<f32>, 6>,
    uShoalB: array<vec4<f32>, 6>,
    uShoalC: array<vec4<f32>, 6>,
    uShoalTile: array<vec4<f32>, 2>,
    uShoalN: f32,
}

struct WindPatches {
    uPatchGrid: array<vec4<u32>, 1024>,
}

struct gl_PerVertex {
    @builtin(position) @invariant gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

// Depth and colour must rasterize the same position even when the depth pipeline only reads vWorld.
struct VertexOutput {
    @builtin(position) @invariant gl_Position: vec4<f32>,
    @location(0) vPastCompression: vec2<f32>,
    @location(3) vShoreSwell: vec3<f32>,
    @location(2) vPassageFace: vec3<f32>,
    @location(5) vSetSlope: vec2<f32>,
    @location(6) vH: f32,
    @location(4) vXZ: vec2<f32>,
    @location(1) vWorld: vec3<f32>,
    @location(7) vWindPuff: vec2<f32>,
    // Where the foam's pattern lies: shifted with the water beside the hull, or the crests there would draw it out.
    @location(8) vLaid: vec2<f32>,
}

@group(0) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) 
var uShoreTravel_sampler: sampler;
@group(0) @binding(0) 
var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(3) 
var<uniform> unnamed_1: WindPatches;
@group(0) @binding(4)
var uHullWave_image: texture_2d<f32>;
@group(0) @binding(5)
var uFroth_image: texture_2d<f32>;
@group(0) @binding(6)
var uFroth_sampler: sampler;
@group(0) @binding(7)
var uBubbleRaft_image: texture_2d<f32>;
@group(0) @binding(8)
var uBubbleRaft_sampler: sampler;
@group(0) @binding(9)
var uFrothDrift_image: texture_2d<f32>;
@group(0) @binding(10)
var uFrothDrift_sampler: sampler;
@group(0) @binding(11)
var uShoalMap0_image: texture_2d<f32>;
@group(0) @binding(12)
var uShoalMap0_sampler: sampler;
@group(0) @binding(13)
var uShoalMap1_image: texture_2d<f32>;
@group(0) @binding(14)
var uShoalMap1_sampler: sampler;
var<private> aPos_1: vec3<f32>;
var<private> unnamed_2: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vPastCompression: vec2<f32>;
var<private> vShoreSwell: vec3<f32>;
var<private> vPassageFace: vec3<f32>;
var<private> vSetSlope: vec2<f32>;
var<private> vH: f32;
var<private> vXZ: vec2<f32>;
var<private> vWorld: vec3<f32>;
var<private> vLaid: vec2<f32>;
var<private> vWindPuff: vec2<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

// The field repeats every 64 cells. Four packed wind vectors share each uniform slot.
fn windCell(cell: vec2<i32>) -> vec2<f32> {
    let site: vec2<i32> = (cell & vec2<i32>(63i, 63i));
    let i = 64i * site.y + site.x;
    return unpack2x16snorm(unnamed_1.uPatchGrid[i / 4i][i - i32(floor(f32(i) / f32(4i))) * 4i]);
}

// Interpolate adjacent packed cells before projecting the two wind bands onto the current gust.
fn windPuffAt(xz: vec2<f32>) -> f32 {
    let grid: vec2<f32> = (xz + unnamed.uGustWater.xy) * 0.125f;
    let uv: vec2<f32> = fract(grid);
    let cell: vec2<i32> = vec2<i32>(floor(grid));
    let southWest = windCell(cell);
    let southEast = windCell(cell + vec2<i32>(1i, 0i));
    let northWest = windCell(cell + vec2<i32>(0i, 1i));
    let northEast = windCell(cell + vec2<i32>(1i, 1i));
    let field = mix(mix(southWest, southEast, vec2(uv.x)), mix(northWest, northEast, vec2(uv.x)), vec2(uv.y));
    return dot(field, vec2<f32>(1f, unnamed.uGustWater.z));
}

//!include hull-form.wgsl
//!include sea-displacement.wgsl

// Use displacement relative to the floating origin so curvature does not change after a world rebase.
fn curveDrop(rel: vec2<f32>) -> f32 {
    return dot(rel, rel) * 0.00000007848f;
}

// The cheap flat-clip guard includes storm displacement and a triangle diagonal so a visible crest is never culled.
// Project the water column onto the heeled deck before measuring clearance.
// A high crest otherwise shifts its own footprint sideways as it is lowered.
// A bounded slope outside the rail spreads the run-up over metres, not one
// mesh cell. Inside, the deck reservoir takes over before the open cockpit.
fn railRunup(p: vec3<f32>, lengthM: f32, halfBeam: f32) -> f32 {
    let up = unnamed.uBoatInv[1].xyz;
    let vertical = max(.36f,up.y);
    let reach = lengthM*.5f;
    let z0 = clamp(p.z,-reach,reach);
    let y0 = deckHeight(z0/reach,z0);
    let foot = p.xz - up.xz*((p.y-y0)/vertical);
    let z = clamp(foot.y,-reach,reach);
    let deck = deckHeight(z/reach,z);
    let rail = deck + unnamed.uCoaming*unnamed.uHullSize.y;
    let excess = (p.y-rail)/vertical;
    if (excess < -(.33f+(rail-deck+.06f)/vertical)) { return 0f; }
    let shoulder = min(z,.91f*reach);
    let beam = wettedBeam(shoulder,deck,lengthM,halfBeam).x
        * (1f-smoothstep(.91f*reach,1.07f*reach,z));
    let gap = vec2(abs(foot.x)-unnamed.uHullSize.w-beam,abs(foot.y)-reach);
    let outside = length(max(gap,vec2(0f))) + min(max(gap.x,gap.y),0f);
    // Submerge the contact just under the cap. Round the shoulder where
    // the incident surface and the rising sheet meet.
    let cap = .78f*max(0f,outside-.045f) - .042f
              - ((rail-deck+.06f)/vertical)*(1f-smoothstep(-.36f,.06f,outside));
    let d = excess-cap;
    let arc = max(0f,.42f-abs(d));
    return max(0f,d) + arc*arc/1.68f;
}

// The water solved beside the hull (render/passes/hull-water.js): its height, and the pull toward its crests.
fn nearWater(xz: vec2<f32>) -> vec3<f32> {
    let rim = max(abs(xz.x - unnamed.uNearCentre.x), abs(xz.y - unnamed.uNearCentre.y))/unnamed.uNearCentre.z;
    if (rim >= .98f || unnamed.uNearTile.w == 0f) { return vec3(0f); }
    let at = xz*unnamed.uNearTile.z + unnamed.uNearTile.xy - vec2(.5f);
    let i = vec2<i32>(floor(at));
    let f = fract(at);
    let a = textureLoad(uHullWave_image, i & vec2(511i), 0i);
    let b = textureLoad(uHullWave_image, (i + vec2(1i, 0i)) & vec2(511i), 0i);
    let c = textureLoad(uHullWave_image, (i + vec2(0i, 1i)) & vec2(511i), 0i);
    let d = textureLoad(uHullWave_image, (i + vec2(1i)) & vec2(511i), 0i);
    let water = mix(mix(a, b, vec4(f.x)), mix(c, d, vec4(f.x)), vec4(f.y));
    return water.zxw*(unnamed.uNearTile.w*(1f - smoothstep(.86f, .98f, rim)));
}

// A heap of fresh froth stands above the water in lumps.
fn frothLift(xz: vec2<f32>, laid: vec2<f32>) -> f32 {
    let uv = xz*unnamed.uFrothTile.z + unnamed.uFrothTile.xy;
    let heap = textureSampleLevel(uFroth_image, uFroth_sampler, uv, 0f).x;
    if (heap < .002f || unnamed.uNearTile.w == 0f) { return 0f; }
    let drift = textureSampleLevel(uFrothDrift_image, uFrothDrift_sampler, uv, 0f).xy;
    let lumps = textureSampleLevel(uBubbleRaft_image, uBubbleRaft_sampler, ((laid - drift)*unnamed.uFrothTile.z + unnamed.uFrothTile.xy)*unnamed.uFrothTile.w, 5f).w;
    return unnamed.uNearTile.w*heap*(.35f + 1.3f*lumps);
}

// The seabed the waves feel near the nearest coasts, as Islands.shoalDepth
// reads it for the sea height (radialDepth and surveyBed in shoaling.js).
fn radialDepth(d: vec2<f32>, R: f32, a: vec4<f32>, p: vec4<f32>) -> f32 {
    let th = atan2(d.y, d.x);
    let shape = 1f + a.x * sin(2f * th + p.x) + a.y * sin(3f * th + p.y) + a.z * sin(5f * th + p.z) + a.w * sin(7f * th + p.w);
    return (length(d) / (R * shape) - 1f) * R * .18f + .3f;
}

fn surveyBed(height: f32, floor: f32, bed: f32) -> f32 {
    return height + min(0f, bed - floor) * (1f - smoothstep(0f, 1f, height - floor));
}

fn coastDepth(xz: vec2<f32>) -> f32 {
    var depth = 999f;
    for (var i = 0; i < i32(unnamed.uShoalN); i++) {
        let I = unnamed.uShoalA[i];
        let d = xz - I.xy;
        if (length(d) > 1.6f * I.z + 900f) { continue; }
        let radial = radialDepth(d, I.z, unnamed.uShoalB[i], unnamed.uShoalC[i]);
        var below = radial;
        if (I.w > 0f) {
            // A rock coast's survey tile: (texel scale, floor, range); its slot is I.w - 1.
            let tile = unnamed.uShoalTile[i32(I.w) - 1];
            let uv = vec2(.5f) + d * tile.x;
            if (all(abs(uv - vec2(.5f)) < vec2(.495f))) {
                var encoded = textureSampleLevel(uShoalMap0_image, uShoalMap0_sampler, uv, 0f).xy;
                if (I.w > 1.5f) { encoded = textureSampleLevel(uShoalMap1_image, uShoalMap1_sampler, uv, 0f).xy; }
                let height = tile.y + tile.z * dot(encoded, vec2<f32>(0.99610895f, 0.0038910506f));
                below = -surveyBed(height, tile.y + tile.z / 65535f, -radial);
            }
        }
        depth = min(depth, below);
    }
    return depth;
}

// A wave stands no higher than about 0.4 of the depth beneath it; nearer the
// beach it has broken and runs up the sand as swash (island.frag). Same as
// shoalKeep in shoaling.js (tools/shoaling.test.mjs).
fn shoalKeep(y: f32, depth: f32) -> f32 {
    let over = y / (.4f * max(depth, 0f) + .015f);
    return inverseSqrt(sqrt(1f + over * over * over * over));
}

fn displaceOceanVertex() {
    let xz: vec2<f32> = aPos_1.xy + unnamed.uCenter;
    let fromEye = xz - unnamed.uSeaCentre.xy;
    // The fine grid beside the hull marks its vertices with 0, rising to -1 at its rim, where it takes the open
    // mesh's spacing so that both draw the same waves.
    let fine = aPos_1.z <= 0f;
    let sp = select(aPos_1.z, mix(.4f, max(.4f, unnamed.uSeaCentre.z*length(fromEye)), -aPos_1.z), fine);
    // A guard band surrounds the viewing frustum by the full displacement of
    // storm waves, and by more than one diagonal of each triangle.
    let flatClip: vec4<f32> = unnamed.uVP * vec4<f32>(xz.x, -curveDrop(fromEye), xz.y, 1f);
    let focal: vec2<f32> = vec2<f32>(length(vec3<f32>(unnamed.uVP[0][0u], unnamed.uVP[1][0u], unnamed.uVP[2][0u])),
        length(vec3<f32>(unnamed.uVP[0][1u], unnamed.uVP[1][1u], unnamed.uVP[2][1u])));
    let guard: f32 = 128f + 3f * sp;
    if any((abs(flatClip.xy) > (flatClip.ww + (vec2(1f) + focal) * guard))) {
        unnamed_2.gl_Position = flatClip;
        return;
    }
    vPastCompression = vec2<f32>(0f, 0f);
    var P: vec3<f32> = vec3<f32>(xz.x, 0f, xz.y);
    var packet: vec2<f32> = vec2<f32>(0f, 0f);
    var gradSin: vec2<f32> = vec2<f32>(0f, 0f);
    var gradCos: vec2<f32> = vec2<f32>(0f, 0f);
    vShoreSwell = shoreSwell(xz, 0f, smoothstep(2.5f * sp, 5f * sp, unnamed.uW2_[0i][3u]), smoothstep(5f * sp, 10f * sp,
        unnamed.uW2_[0i][3u]));
    P.y = P.y + vShoreSwell.z;
    // Sample each band at the mesh spacing. Past compression follows the moving water parcel.
    for (var i: i32 = 0i; i < 17i; i++) {
        let w_1: vec4<f32> = unnamed.uW[i];
        let w2_: vec4<f32> = unnamed.uW2_[i];
        if ((i == 16i) && (w_1.w == 0f)) {
            break;
        }
        if (w2_.w <= (2.5f * sp)) {
            continue;
        }
        let lod: f32 = smoothstep(2.5f * sp, 5f * sp, w2_.w);
        let th: f32 = w_1.z * dot(w_1.xy, xz) + w2_.z;
        let s: f32 = sin(th);
        let c: f32 = cos(th);
        let A: f32 = w_1.w * lod;
        if (unnamed.uGaleSea.x > 0.001f) {
            let lag: vec4<f32> = unnamed.uFoamLag[i];
            vPastCompression = vPastCompression + (lag.xz * s + lag.yw * c) * (w2_.x * w_1.z * A);
        }
        let harmonicLod: f32 = smoothstep(5f * sp, 10f * sp, w2_.w);
        let bound: f32 = w2_.y * harmonicLod;
        if inWindSet(i) {
            let sc: vec2<f32> = vec2<f32>(s, c) * (A * harmonicLod);
            packet = packet + sc;
            gradSin = gradSin + w_1.xy * (w_1.z * sc.y);
            gradCos = gradCos - w_1.xy * (w_1.z * sc.x);
        }
        P.x = P.x + w2_.x * A * w_1.x * c;
        P.z = P.z + w2_.x * A * w_1.y * c;
        P.y = P.y + A * waveProfile(s, c, bound).x;
    }
    let passage: vec4<f32> = passageSwell(P.xz, 0f);
    vPassageFace = passage.yzw;
    P.y = P.y + (boundSet(packet) + passage.x);
    let keep = shoalKeep(P.y, coastDepth(xz));
    P = vec3<f32>(xz.x, 0f, xz.y) + (P - vec3<f32>(xz.x, 0f, xz.y)) * keep;
    let partials: vec2<f32> = (vec2<f32>(packet.x, -packet.y) * 1.64f - packet.yx * 1.36f) * unnamed.uSetBound;
    vSetSlope = (gradSin * partials.x + gradCos * partials.y) * keep;
    vH = P.y;
    vXZ = xz;
    vLaid = xz;
    if (fine) {
        let moved = nearWater(xz);
        P += moved;
        vLaid += moved.xz;
        P.y += frothLift(xz, vLaid);
        let rel = P.xz - unnamed.uBoatPos.xz;
        let reach = 8f*unnamed.uHullSize.z + unnamed.uHullSize.w;
        if (dot(rel, rel) < reach*reach) {
            let point = (unnamed.uBoatInv * vec4(P,1f)).xyz;
            P.y -= railRunup(point,7f*unnamed.uHullSize.z,1.12f*unnamed.uHullSize.x);
        }
    } else {
        // Beneath the fine grid the open mesh sinks out of sight, below what the rail of a hull
        // under a storm crest holds that grid down to; its rim overlaps that grid's.
        let inside = unnamed.uFineGrid.z - max(abs(xz.x - unnamed.uFineGrid.x), abs(xz.y - unnamed.uFineGrid.y));
        P.y -= smoothstep(1.2f*sp + .3f, 2.4f*sp + 1.2f, inside)*9f;
    }
    vWorld = P;
    // y: the share of the waves the seabed leaves, for their slopes in ocean.frag.
    vWindPuff = vec2<f32>(windPuffAt(P.xz) * unnamed.uGustWater.w * (1f - smoothstep(6f, 24f, sp)), keep);
    P.y = P.y - curveDrop(fromEye);
    unnamed_2.gl_Position = unnamed.uVP * vec4<f32>(P.x, P.y, P.z, 1f);
    return;
}

@vertex
fn main(@location(0) aPos: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aPos_1 = aPos;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    displaceOceanVertex();
    // Offscreen rows retain the GL orientation; WebGPU depth is [0,w], not [-w,w].
    unnamed_2.gl_Position.y = -unnamed_2.gl_Position.y;
    unnamed_2.gl_Position.z = (unnamed_2.gl_Position.z + unnamed_2.gl_Position.w) * 0.5;
    return VertexOutput(unnamed_2.gl_Position, vPastCompression, vShoreSwell, vPassageFace, vSetSlope, vH, vXZ, vWorld, vWindPuff, vLaid);
}
