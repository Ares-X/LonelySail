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
    uFroude: f32,
    uBowHead: vec4<f32>,
    uAftTaper: f32,
    uCoaming: f32,
    uSternHead: vec2<f32>,
    uVP: mat4x4<f32>,
    uCenter: vec2<f32>,
    uFoamLag: array<vec4<f32>, 17>,
    uGaleSea: vec2<f32>,
    uGustWater: vec4<f32>,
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
    @location(7) vWindPuff: f32,
}

@group(0) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) 
var uShoreTravel_sampler: sampler;
@group(0) @binding(0) 
var uShoreTravel_image: texture_2d_array<f32>;
@group(0) @binding(3) 
var<uniform> unnamed_1: WindPatches;
var<private> aPos_1: vec3<f32>;
var<private> unnamed_2: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vPastCompression: vec2<f32>;
var<private> vShoreSwell: vec3<f32>;
var<private> vPassageFace: vec3<f32>;
var<private> vSetSlope: vec2<f32>;
var<private> vH: f32;
var<private> vXZ: vec2<f32>;
var<private> vWorld: vec3<f32>;
var<private> vWindPuff: f32;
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

fn sternShoulder(p: vec3<f32>, headL: f32, headR: f32, L: f32, halfBeam: f32) -> f32 {
    let head: f32 = 0.5f * (headL + headR);
    if (((head < 0.002f) || (p.z > (-0.44f * L))) || (p.z < (-3.39f * L))) {
        return 0f;
    }
    let aft: f32 = max(0f, -0.44f * L - p.z);
    let x: f32 = abs(p.x);
    let sideHead: f32 = mix(headR, headL, smoothstep(-0.2f, 0.2f, p.x));
    let fade: f32 = smoothstep(0f, 0.18f * L, aft) * (1f - smoothstep(1.95f * L, 2.95f * L, aft));
    let trough: vec2<f32> = vec2<f32>(aft / (0.32f * L), x / max(0.22f, 0.88f * halfBeam));
    let jet: vec2<f32> = vec2<f32>((aft - 0.74f * L) / (0.48f * L), x / max(0.3f, 1.02f * halfBeam + 0.14f * aft));
    let swell: vec2<f32> = vec2<f32>((aft - 1.48f * L) / (0.52f * L), x / max(0.36f, 1.15f * halfBeam + 0.18f * aft));
    let axial: f32 = head * (-0.22f * exp(-dot(trough, trough)) + 0.28f * exp(-dot(jet, jet)) - 0.11f * exp(-dot(swell, swell)));
    let armX: f32 = 0.6f * halfBeam + 0.3536f * aft;
    let armW: f32 = 0.24f + 0.22f * halfBeam + 0.075f * aft;
    let qArm: f32 = (x - armX) / armW;
    let qTrough: f32 = qArm + 1.15f;
    let kelvin: f32 = 0.24f * sideHead * (exp(-qArm * qArm) - 0.36f * exp(-qTrough * qTrough)) * smoothstep(0.08f * L, 0.55f * L, aft);
    return (axial + kelvin) * fade;
}

fn sternRelief(p: vec3<f32>) -> f32 {
    let L: f32 = 7f * unnamed.uHullSize.z;
    let halfBeam: f32 = 1.12f * unnamed.uHullSize.x;
    let gap: f32 = unnamed.uHullSize.w;
    if (((p.z > (-0.44f * L)) || (p.z < (-3.39f * L))) || (abs(p.x) > (gap + halfBeam + 1.45f * L + 2.4f))) {
        return 0f;
    }
    if (gap < 0.01f) {
        return sternShoulder(p, unnamed.uSternHead.x, unnamed.uSternHead.y, L, halfBeam);
    }
    let sternShoulderSample = sternShoulder(p - vec3<f32>(gap, 0f, 0f), unnamed.uSternHead.x, unnamed.uSternHead.x, L, halfBeam);
    return sternShoulderSample + sternShoulder(p + vec3<f32>(gap, 0f, 0f), unnamed.uSternHead.y, unnamed.uSternHead.y, L, halfBeam);
}

fn waistRiseAt(z: f32) -> f32 {
    return unnamed.uWaistRise * smoothstep(-6.55f, -3.8f, z) * (1f - smoothstep(7.4f, 10f, z));
}

//!include bow-wave.wgsl

// The sine/cosine pair is a moving wave packet. Its bound crest vanishes as its component waves disperse.
fn boundSet(sc: vec2<f32>) -> f32 {
    return unnamed.uSetBound * (0.82f * (sc.x * sc.x - sc.y * sc.y) - 1.36f * sc.x * sc.y);
}

fn passageProfile(a: f32) -> vec2<f32> {
    let b: f32 = (a + 1.35f) * 0.64f;
    let lip: f32 = max(0f, 1f - a * a);
    let lee: f32 = max(0f, 1f - b * b);
    return vec2<f32>(lip * lip * lip - 0.59f * lee * lee * lee, 6f * (0.3776f * b * lee * lee - a * lip * lip));
}

fn stormSwell(p: vec2<f32>, age: f32) -> vec4<f32> {
    var result: vec4<f32> = vec4<f32>(0f, 0f, 0f, 0f);
    for (var i: i32 = 0i; i < 2i; i++) {
        let train: vec4<f32> = unnamed.uStormSwell[i];
        if (train.w <= 0f) {
            continue;
        }
        let pValue = dot(p, train.xy) + train.z + 11.6f * age + 108f;
        let phase: f32 = pValue - floor(pValue / 216f) * 216f - 108f;
        let a_1: f32 = phase / 14f;
        if ((a_1 > 1f) || (a_1 < -3f)) {
            continue;
        }
        let profile: vec2<f32> = passageProfile(a_1) * train.w;
        result.x = result.x + profile.x;
        let resultComponents = result.yz + train.xy * profile.y / vec2(14f);
        result.y = resultComponents.x;
        result.z = resultComponents.y;
        result.w = max(result.w, max(profile.x, 0f) / 14f);
    }
    return result;
}

// Accumulate the attached shoulder and detached fronts in world XZ: a following drawdown must keep its signed slope.
fn passageSwell(p: vec2<f32>, age: f32) -> vec4<f32> {
    var result: vec4<f32> = stormSwell(p, age);
    if ((unnamed.uPassageWater.z <= 0f) || any((abs(p - unnamed.uPassageWater.xy) > vec2<f32>(2100f, 2100f)))) {
        return result;
    }
    let fromBody: vec2<f32> = p - unnamed.uPassageWater.xy;
    let lateral: vec2<f32> = vec2<f32>(unnamed.uPassageHull.y, -unnamed.uPassageHull.x);
    let run: f32 = 156f - dot(fromBody, unnamed.uPassageHull.xy);
    let across: f32 = dot(fromBody, lateral);
    if (((run > -18f) && (run < 355f)) && (abs(across) < 245f)) {
        // The submerged brow piles water against its flanks. The two shoulders
        // widen along the body, lose height and peel into the detached rolls.
        let span: f32 = 65f + run * (0.48f - 0.00033f * run);
        let width: f32 = 15f + 0.042f * run;
        let a_2: f32 = (abs(across) - span) / width;
        let rise: f32 = clamp((run + 18f) / 70f, 0f, 1f);
        let tail: f32 = clamp((run - 152f) / 203f, 0f, 1f);
        let lead: f32 = rise * rise * (3f - 2f * rise);
        let follow: f32 = 1f - tail * tail * (3f - 2f * tail);
        let amplitude: f32 = unnamed.uPassageHull.z * lead * follow;
        let profile: vec2<f32> = passageProfile(a_2);
        let slope: f32 = amplitude * profile.y / width;
        let edgeSlope: f32 = 0.48f - 0.00066f * run + 0.042f * a_2;
        let along: f32 = unnamed.uPassageHull.z * (6f * rise * (1f - rise) * follow / 70f - lead * 6f * tail * (1f - tail) / 203f);
        result.x = result.x + amplitude * profile.x;
        let resultComponents = result.yz + (lateral * sign(across) * slope + unnamed.uPassageHull.xy * (slope * edgeSlope - profile.x
            * along));
        result.y = resultComponents.x;
        result.z = resultComponents.y;
        result.w = max(result.w, amplitude * max(profile.x, 0f) / width);
    }
    for (var i: i32 = 0i; i < 6i; i++) {
        let front: vec4<f32> = unnamed.uPassageFront[i];
        let d: vec2<f32> = p - front.xy;
        let radius: f32 = front.z - 17.5f * age;
        let width_2: f32 = 24f + 0.014f * radius;
        let dist: f32 = sqrt(dot(d, d) + 16f);
        let a_3: f32 = (dist - radius) / width_2;
        if (((radius <= 0f) || (a_3 > 1f)) || (a_3 < -3f)) {
            continue;
        }
        let profile_3: vec2<f32> = passageProfile(a_3);
        let radial: vec2<f32> = d / vec2(dist);
        let axis: vec2<f32> = unnamed.uPassageAxis[i].value.xy;
        let facing: f32 = dot(radial, axis);
        let spread: f32 = 0.5f + 0.5f * facing;
        let amplitude_1: f32 = front.w * (0.2f + 0.8f * spread * spread);
        let slope_1: f32 = amplitude_1 * profile_3.y / width_2;
        result.x = result.x + amplitude_1 * profile_3.x;
        let resultComponents2 = result.yz + (radial * slope_1 + (axis - radial * facing) * (front.w * profile_3.x * 0.8f * spread)
            / vec2(dist));
        result.y = resultComponents2.x;
        result.z = resultComponents2.y;
        result.w = max(result.w, amplitude_1 * max(profile_3.x, 0f) / width_2);
    }
    return result;
}

fn waveProfile(s: f32, c: f32, shape: f32) -> vec2<f32> {
    return vec2<f32>(s + shape * (0.82f * (s * s - c * c) - 1.36f * s * c), c + shape * (3.28f * s * c - 1.36f * (c * c - s * s)));
}

fn inWindSet(i: i32) -> bool {
    return ((i >= 3i) && (i < 12i));
}

// Blend shore travel time into the offshore swell only inside a ready tile; its rim fades before the next tile takes over.
fn shoreSwellControl(material: vec2<f32>, axis: vec2<f32>, amplitude: f32) -> vec2<f32> {
    for (var layer: i32 = 0i; layer < 2i; layer++) {
        let region: vec4<f32> = unnamed.uShoreRays[layer];
        let d: vec2<f32> = (material - region.xy) * region.z;
        if ((region.w == 0f) || any((abs(d) > vec2<f32>(0.67f, 0.67f)))) {
            continue;
        }
        let uv: vec2<f32> = vec2<f32>(dot(d, axis), dot(d, vec2<f32>(axis.y, -axis.x))) + vec2(0.5f);
        let edge: f32 = 0.5f - max(abs(uv.x - 0.5f), abs(uv.y - 0.5f));
        if (edge <= 0.035f) {
            continue;
        }
        let field: vec3<f32> = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y,
            f32(layer)).x, vec3<f32>(uv.x, uv.y, f32(layer)).y), i32(vec3<f32>(uv.x, uv.y, f32(layer)).z), 0f).xyz;
        let weight: f32 = region.w * smoothstep(0.035f, 0.19f, edge);
        return vec2<f32>(field.x, min(field.y, field.z / max(0.00001f, amplitude)) - 1f) * weight;
    }
    return vec2<f32>(0f, 0f);
}

fn shoreSwell(q: vec2<f32>, age: f32, lod: f32, harmonic: f32) -> vec3<f32> {
    let w: vec4<f32> = unnamed.uW[0i];
    let b: vec4<f32> = unnamed.uW2_[0i];
    let field: vec2<f32> = shoreSwellControl(q, w.xy, w.w);
    if all((field == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let phase: f32 = w.z * dot(w.xy, q) + b.z + sqrt(9.81f * w.z) * age;
    let moved: f32 = phase + field.x;
    let shape: f32 = b.y * harmonic;
    let waveProfileSample = waveProfile(sin(moved), cos(moved), shape);
    let correction: f32 = (1f + field.y) * waveProfileSample.x - waveProfile(sin(phase), cos(phase), shape).x;
    return vec3<f32>(field.x, field.y, w.w * lod * correction);
}

// Use displacement relative to the floating origin so curvature does not change after a world rebase.
fn curveDrop(rel: vec2<f32>) -> f32 {
    return dot(rel, rel) * 0.00000007848f;
}

// The cheap flat-clip guard includes storm displacement and a triangle diagonal so a visible crest is never culled.
fn displaceOceanVertex() {
    let xz: vec2<f32> = aPos_1.xy + unnamed.uCenter;
    let sp: f32 = aPos_1.z;
    // A guard band surrounds the viewing frustum by the full displacement of
    // storm waves, and by more than one diagonal of each triangle.
    let flatClip: vec4<f32> = unnamed.uVP * vec4<f32>(xz.x, -curveDrop(aPos_1.xy), xz.y, 1f);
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
    let partials: vec2<f32> = (vec2<f32>(packet.x, -packet.y) * 1.64f - packet.yx * 1.36f) * unnamed.uSetBound;
    vSetSlope = gradSin * partials.x + gradCos * partials.y;
    vH = P.y;
    vXZ = xz;
    let rel: vec2<f32> = P.xz - unnamed.uBoatPos.xz;
    let bowRange: f32 = 8f * unnamed.uHullSize.z + unnamed.uHullSize.w;
    let sternRange: f32 = 26f * unnamed.uHullSize.z + unnamed.uHullSize.w;
    if ((dot(rel, rel) < (sternRange * sternRange)) && (sp < 1.6f)) {
        let local: vec3<f32> = (unnamed.uBoatInv * vec4<f32>(P.x, P.y, P.z, 1f)).xyz;
        let meshFade: f32 = 1f - smoothstep(0.6f, 1.6f, sp);
        if (dot(rel, rel) < (bowRange * bowRange)) {
            P.y = P.y + bowWave(local).x * meshFade;
        }
        P.y = P.y + sternRelief(local) * meshFade;
        // Sea that tops the gunwale pours in as deck wash. The passing wave
        // stands outside the open hull and cannot fill it above the rail.
        let L: f32 = 7f * unnamed.uHullSize.z;
        let t: f32 = 2f * local.z / L;
        let rail: f32 = deckHeight(t, local.z) + unnamed.uCoaming * unnamed.uHullSize.y;
        let across: f32 = abs(local.x) - unnamed.uHullSize.w;
        let height: f32 = (unnamed.uBoatInv * vec4<f32>(P.x, P.y, P.z, 1f)).y;
        if ((abs(t) < 1f) && (across < wettedBeam(local.z, rail, L, 1.12f * unnamed.uHullSize.x).x) && (height > rail)) {
            P.y = P.y - (height - rail + 0.02f * unnamed.uHullSize.y) / unnamed.uBoatInv[1u][1u];
        }
    }
    vWorld = P;
    vWindPuff = windPuffAt(P.xz) * unnamed.uGustWater.w * (1f - smoothstep(6f, 24f, sp));
    P.y = P.y - curveDrop(xz - unnamed.uCenter);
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
    return VertexOutput(unnamed_2.gl_Position, vPastCompression, vShoreSwell, vPassageFace, vSetSlope, vH, vXZ, vWorld, vWindPuff);
}
