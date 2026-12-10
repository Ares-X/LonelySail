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
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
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
    return dot(field, vec2<f32>(1f, unnamed.uGustWater[2u]));
}

fn sternShoulder(p: vec3<f32>, headL: f32, headR: f32, L: f32, halfBeam: f32) -> f32 {
    let head: f32 = 0.5f * (headL + headR);
    if (((head < 0.002f) || (p[2u] > (-0.44f * L))) || (p[2u] < (-3.39f * L))) {
        return 0f;
    }
    let aft: f32 = max(0f, -0.44f * L - p[2u]);
    let x: f32 = abs(p[0u]);
    let sideHead: f32 = mix(headR, headL, smoothstep(-0.2f, 0.2f, p[0u]));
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
    let L: f32 = 7f * unnamed.uHullSize[2u];
    let halfBeam: f32 = 1.12f * unnamed.uHullSize[0u];
    let gap: f32 = unnamed.uHullSize[3u];
    if (((p[2u] > (-0.44f * L)) || (p[2u] < (-3.39f * L))) || (abs(p[0u]) > (gap + halfBeam + 1.45f * L + 2.4f))) {
        return 0f;
    }
    if (gap < 0.01f) {
        return sternShoulder(p, unnamed.uSternHead[0u], unnamed.uSternHead[1u], L, halfBeam);
    }
    let sternShoulderSample = sternShoulder(p - vec3<f32>(gap, 0f, 0f), unnamed.uSternHead[0u], unnamed.uSternHead[0u], L, halfBeam);
    return sternShoulderSample + sternShoulder(p + vec3<f32>(gap, 0f, 0f), unnamed.uSternHead[1u], unnamed.uSternHead[1u], L, halfBeam);
}

fn waistRiseAt(z: f32) -> f32 {
    return unnamed.uWaistRise * smoothstep(-6.55f, -3.8f, z) * (1f - smoothstep(7.4f, 10f, z));
}

fn deckHeight(t: f32, z: f32) -> f32 {
    return (0.62f + 0.36f * max(t, 0f) * max(t, 0f) + 0.08f * max(-t, 0f) * max(-t, 0f)) * unnamed.uHullSize[1u] + waistRiseAt(z);
}

fn wettedBeam(z: f32, y: f32, L: f32, halfBeam: f32) -> vec2<f32> {
    var local: f32;
    let t: f32 = clamp(2f * z / L, -1f, 1f);
    let depth: f32 = unnamed.uHullSize[1u];
    if (t > 0f) {
        local = pow(max(0f, 1f - t * t), 0.62f);
    } else {
        local = sqrt(max(0f, 1f - unnamed.uAftTaper * t * t));
    }
    let beam: f32 = halfBeam * local;
    let deck: f32 = deckHeight(t, z);
    let keel: f32 = (-0.62f * (1f - pow(abs(t) * 3.5f / 3.62f, 3f)) - 0.02f) * depth;
    let section: f32 = pow(clamp((y - keel) / (deck - keel), 0f, 1f), 1.1764706f);
    return vec2<f32>(beam * pow(section * (2f - section), 0.3f), smoothstep(-0.07f * depth, 0.12f * depth, y - keel));
}

fn bowShoulder(p: vec3<f32>, head: ptr<function, f32>, L: f32, halfBeam: f32) -> vec4<f32> {
    let run: f32 = 0.5f * L - p[2u];
    let section: vec2<f32> = wettedBeam(p[2u], p[1u], L, halfBeam);
    if ((*head) < 0.001f) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    // The free crest wraps the immersed stem and peels away on each side.
    // It continues outside the wet planking, where section.y alone is zero.
    let stem: f32 = 0.5f * L * min(1f, 1.0342857f * pow(clamp((p[1u] / unnamed.uHullSize[1u] + 0.64f) / 0.62f, 0f, 1f), 0.33333334f));
    let reach: f32 = min(0.07f * L, 2.2f * *head);
    let rounding: f32 = 0.13f + 0.24f * halfBeam;
    let radial: f32 = sqrt(p[0u] * p[0u] + rounding * rounding);
    let offset: f32 = 0.36f * (p[2u] - stem - reach) + 0.933f * (radial - rounding);
    let aft: f32 = max(0f, stem - p[2u]);
    let widthFree: f32 = 0.095f + 0.12f * halfBeam + 0.035f * aft;
    let qFree: f32 = offset / widthFree;
    let curl: f32 = exp(-qFree * qFree);
    let freeEnd: f32 = 1f - smoothstep(0.66f * L, 1.18f * L, aft);
    let freeHead: f32 = 0.9f * *head * freeEnd;
    let grad: f32 = -2f * qFree * curl * freeHead / widthFree;
    let freeWave: vec4<f32> = vec4<f32>(freeHead * curl, grad * 0.933f * p[0u] / radial, grad * 0.36f, curl * freeHead / widthFree);
    (*head) = *head * section[1u];
    if ((*head) < 0.001f) {
        return freeWave;
    }
    let s: f32 = max(run, 0f);
    let x: f32 = abs(p[0u]);
    let ridge: f32 = section[0u] + 0.045f + 0.128f * s;
    let width: f32 = 0.14f + 0.16f * halfBeam + 0.059f * s;
    let q: f32 = (x - ridge) / width;
    let lip: f32 = exp(-q * q);
    let trough: f32 = exp(-1.5f * (q - 1.38f) * (q - 1.38f));
    let rise: f32 = clamp((run + 0.1f) / (0.085f * L + 0.08f), 0f, 1f);
    let fall: f32 = clamp((run - 0.15f * L) / (0.74f * L), 0f, 1f);
    let start: f32 = rise * rise * (3f - 2f * rise);
    let end: f32 = 1f - fall * fall * (3f - 2f * fall);
    let envelope: f32 = start * end * *head;
    let profile: f32 = lip - 0.26f * trough;
    let lateral: f32 = envelope * (-2f * q * lip + 0.78f * (q - 1.38f) * trough) / width;
    let beamSlope: f32 = (wettedBeam(p[2u] + 0.09f, p[1u], L, halfBeam).x - section[0u]) / 0.09f;
    let dz: f32 = -lateral * (beamSlope - 0.128f - 0.059f * q) + *head * profile * (start * 6f * fall * (1f - fall) / (0.74f * L) - end
        * 6f * rise * (1f - rise) / (0.085f * L + 0.08f));
    // A narrow seam clings to the wet planking all the way to the transom.
    let seamWidth: f32 = 0.065f + 0.11f * halfBeam + 0.012f * s;
    let seam: f32 = (x - section[0u] - 0.026f) / seamWidth;
    let rail: f32 = exp(-seam * seam);
    let railHead: f32 = *head * start * (1f - smoothstep(0.91f * L, 1.015f * L, run)) * 0.53f;
    let railSlope: f32 = -2f * seam * rail * railHead / seamWidth;
    return freeWave + vec4<f32>(envelope * profile + rail * railHead, (lateral + railSlope) * sign(p[0u]), dz - railSlope * beamSlope,
        lip * envelope / width + rail * railHead / seamWidth);
}

fn bowWave(p: vec3<f32>) -> vec4<f32> {
    let L: f32 = 7f * unnamed.uHullSize[2u];
    let halfBeam: f32 = 1.12f * unnamed.uHullSize[0u];
    let gap: f32 = unnamed.uHullSize[3u];
    if (((p[2u] > (0.66f * L)) || (p[2u] < (-0.72f * L))) || (abs(p[0u]) > (gap + halfBeam + 0.46f * L + 1.6f))) {
        return vec4<f32>(0f, 0f, 0f, 0f);
    }
    if (gap < 0.01f) {
        var bowShoulderHead: f32 = mix(unnamed.uBowHead[1u], unnamed.uBowHead[0u], smoothstep(-0.13f, 0.13f, p[0u]));
        return bowShoulder(p, &bowShoulderHead, L, halfBeam);
    }
    let port: vec3<f32> = p - vec3<f32>(gap, 0f, 0f);
    let star: vec3<f32> = p + vec3<f32>(gap, 0f, 0f);
    var bowShoulderHead2: f32 = mix(unnamed.uBowHead[1u], unnamed.uBowHead[0u], smoothstep(-0.13f, 0.13f, port[0u]));
    let bowShoulderSample = bowShoulder(port, &bowShoulderHead2, L, halfBeam);
    var bowShoulderHead3: f32 = mix(unnamed.uBowHead[2u], unnamed.uBowHead[3u], smoothstep(-0.13f, 0.13f, star[0u]));
    return bowShoulderSample + bowShoulder(star, &bowShoulderHead3, L, halfBeam);
}

// The sine/cosine pair is a moving wave packet. Its bound crest vanishes as its component waves disperse.
fn boundSet(sc: vec2<f32>) -> f32 {
    return unnamed.uSetBound * (0.82f * (sc[0u] * sc[0u] - sc[1u] * sc[1u]) - 1.36f * sc[0u] * sc[1u]);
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
        if (train[3u] <= 0f) {
            continue;
        }
        let pValue = dot(p, train.xy) + train[2u] + 11.6f * age + 108f;
        let phase: f32 = pValue - floor(pValue / 216f) * 216f - 108f;
        let a_1: f32 = phase / 14f;
        if ((a_1 > 1f) || (a_1 < -3f)) {
            continue;
        }
        let profile: vec2<f32> = passageProfile(a_1) * train[3u];
        result[0u] = result[0u] + profile[0u];
        let resultComponents = result.yz + train.xy * profile[1u] / vec2(14f);
        result[1u] = resultComponents.x;
        result[2u] = resultComponents.y;
        result[3u] = max(result[3u], max(profile[0u], 0f) / 14f);
    }
    return result;
}

// Accumulate the attached shoulder and detached fronts in world XZ: a following drawdown must keep its signed slope.
fn passageSwell(p: vec2<f32>, age: f32) -> vec4<f32> {
    var result: vec4<f32> = stormSwell(p, age);
    if ((unnamed.uPassageWater[2u] <= 0f) || any((abs(p - unnamed.uPassageWater.xy) > vec2<f32>(2100f, 2100f)))) {
        return result;
    }
    let fromBody: vec2<f32> = p - unnamed.uPassageWater.xy;
    let lateral: vec2<f32> = vec2<f32>(unnamed.uPassageHull[1u], -unnamed.uPassageHull[0u]);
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
        let amplitude: f32 = unnamed.uPassageHull[2u] * lead * follow;
        let profile: vec2<f32> = passageProfile(a_2);
        let slope: f32 = amplitude * profile[1u] / width;
        let edgeSlope: f32 = 0.48f - 0.00066f * run + 0.042f * a_2;
        let along: f32 = unnamed.uPassageHull[2u] * (6f * rise * (1f - rise) * follow / 70f - lead * 6f * tail * (1f - tail) / 203f);
        result[0u] = result[0u] + amplitude * profile[0u];
        let resultComponents = result.yz + (lateral * sign(across) * slope + unnamed.uPassageHull.xy * (slope * edgeSlope - profile[0u]
            * along));
        result[1u] = resultComponents.x;
        result[2u] = resultComponents.y;
        result[3u] = max(result[3u], amplitude * max(profile[0u], 0f) / width);
    }
    for (var i: i32 = 0i; i < 6i; i++) {
        let front: vec4<f32> = unnamed.uPassageFront[i];
        let d: vec2<f32> = p - front.xy;
        let radius: f32 = front[2u] - 17.5f * age;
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
        let amplitude_1: f32 = front[3u] * (0.2f + 0.8f * spread * spread);
        let slope_1: f32 = amplitude_1 * profile_3[1u] / width_2;
        result[0u] = result[0u] + amplitude_1 * profile_3[0u];
        let resultComponents2 = result.yz + (radial * slope_1 + (axis - radial * facing) * (front[3u] * profile_3[0u] * 0.8f * spread)
            / vec2(dist));
        result[1u] = resultComponents2.x;
        result[2u] = resultComponents2.y;
        result[3u] = max(result[3u], amplitude_1 * max(profile_3[0u], 0f) / width_2);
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
        let d: vec2<f32> = (material - region.xy) * region[2u];
        if ((region[3u] == 0f) || any((abs(d) > vec2<f32>(0.67f, 0.67f)))) {
            continue;
        }
        let uv: vec2<f32> = vec2<f32>(dot(d, axis), dot(d, vec2<f32>(axis[1u], -axis[0u]))) + vec2(0.5f);
        let edge: f32 = 0.5f - max(abs(uv[0u] - 0.5f), abs(uv[1u] - 0.5f));
        if (edge <= 0.035f) {
            continue;
        }
        let field: vec3<f32> = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y,
            f32(layer)).x, vec3<f32>(uv.x, uv.y, f32(layer)).y), i32(vec3<f32>(uv.x, uv.y, f32(layer)).z), 0f).xyz;
        let weight: f32 = region[3u] * smoothstep(0.035f, 0.19f, edge);
        return vec2<f32>(field[0u], min(field[1u], field[2u] / max(0.00001f, amplitude)) - 1f) * weight;
    }
    return vec2<f32>(0f, 0f);
}

fn shoreSwell(q: vec2<f32>, age: f32, lod: f32, harmonic: f32) -> vec3<f32> {
    let w: vec4<f32> = unnamed.uW[0i];
    let b: vec4<f32> = unnamed.uW2_[0i];
    let field: vec2<f32> = shoreSwellControl(q, w.xy, w[3u]);
    if all((field == vec2<f32>(0f, 0f))) {
        return vec3<f32>(0f, 0f, 0f);
    }
    let phase: f32 = w[2u] * dot(w.xy, q) + b[2u] + sqrt(9.81f * w[2u]) * age;
    let moved: f32 = phase + field[0u];
    let shape: f32 = b[1u] * harmonic;
    let waveProfileSample = waveProfile(sin(moved), cos(moved), shape);
    let correction: f32 = (1f + field[1u]) * waveProfileSample.x - waveProfile(sin(phase), cos(phase), shape).x;
    return vec3<f32>(field.x, field.y, w[3u] * lod * correction);
}

// Use displacement relative to the floating origin so curvature does not change after a world rebase.
fn curveDrop(rel: vec2<f32>) -> f32 {
    return dot(rel, rel) * 0.00000007848f;
}

// The cheap flat-clip guard includes storm displacement and a triangle diagonal so a visible crest is never culled.
fn displaceOceanVertex() {
    let xz: vec2<f32> = aPos_1.xy + unnamed.uCenter;
    let sp: f32 = aPos_1[2u];
    // A guard band surrounds the viewing frustum by the full displacement of
    // storm waves, and by more than one diagonal of each triangle.
    let flatClip: vec4<f32> = unnamed.uVP * vec4<f32>(xz[0u], -curveDrop(aPos_1.xy), xz[1u], 1f);
    let focal: vec2<f32> = vec2<f32>(length(vec3<f32>(unnamed.uVP[0][0u], unnamed.uVP[1][0u], unnamed.uVP[2][0u])),
        length(vec3<f32>(unnamed.uVP[0][1u], unnamed.uVP[1][1u], unnamed.uVP[2][1u])));
    let guard: f32 = 128f + 3f * sp;
    if any((abs(flatClip.xy) > (flatClip.ww + (vec2(1f) + focal) * guard))) {
        unnamed_2.gl_Position = flatClip;
        return;
    }
    vPastCompression = vec2<f32>(0f, 0f);
    var P: vec3<f32> = vec3<f32>(xz[0u], 0f, xz[1u]);
    var packet: vec2<f32> = vec2<f32>(0f, 0f);
    var gradSin: vec2<f32> = vec2<f32>(0f, 0f);
    var gradCos: vec2<f32> = vec2<f32>(0f, 0f);
    vShoreSwell = shoreSwell(xz, 0f, smoothstep(2.5f * sp, 5f * sp, unnamed.uW2_[0i][3u]), smoothstep(5f * sp, 10f * sp,
        unnamed.uW2_[0i][3u]));
    P[1u] = P[1u] + vShoreSwell[2u];
    // Sample each band at the mesh spacing. Past compression follows the moving water parcel.
    for (var i: i32 = 0i; i < 17i; i++) {
        let w_1: vec4<f32> = unnamed.uW[i];
        let w2_: vec4<f32> = unnamed.uW2_[i];
        if ((i == 16i) && (w_1[3u] == 0f)) {
            break;
        }
        if (w2_[3u] <= (2.5f * sp)) {
            continue;
        }
        let lod: f32 = smoothstep(2.5f * sp, 5f * sp, w2_[3u]);
        let th: f32 = w_1[2u] * dot(w_1.xy, xz) + w2_[2u];
        let s: f32 = sin(th);
        let c: f32 = cos(th);
        let A: f32 = w_1[3u] * lod;
        if (unnamed.uGaleSea[0u] > 0.001f) {
            let lag: vec4<f32> = unnamed.uFoamLag[i];
            vPastCompression = vPastCompression + (lag.xz * s + lag.yw * c) * (w2_[0u] * w_1[2u] * A);
        }
        let harmonicLod: f32 = smoothstep(5f * sp, 10f * sp, w2_[3u]);
        let bound: f32 = w2_[1u] * harmonicLod;
        if inWindSet(i) {
            let sc: vec2<f32> = vec2<f32>(s, c) * (A * harmonicLod);
            packet = packet + sc;
            gradSin = gradSin + w_1.xy * (w_1[2u] * sc[1u]);
            gradCos = gradCos - w_1.xy * (w_1[2u] * sc[0u]);
        }
        P[0u] = P[0u] + w2_[0u] * A * w_1[0u] * c;
        P[2u] = P[2u] + w2_[0u] * A * w_1[1u] * c;
        P[1u] = P[1u] + A * waveProfile(s, c, bound).x;
    }
    let passage: vec4<f32> = passageSwell(P.xz, 0f);
    vPassageFace = passage.yzw;
    P[1u] = P[1u] + (boundSet(packet) + passage[0u]);
    let partials: vec2<f32> = (vec2<f32>(packet[0u], -packet[1u]) * 1.64f - packet.yx * 1.36f) * unnamed.uSetBound;
    vSetSlope = gradSin * partials[0u] + gradCos * partials[1u];
    vH = P[1u];
    vXZ = xz;
    let rel: vec2<f32> = P.xz - unnamed.uBoatPos.xz;
    let bowRange: f32 = 8f * unnamed.uHullSize[2u] + unnamed.uHullSize[3u];
    let sternRange: f32 = 26f * unnamed.uHullSize[2u] + unnamed.uHullSize[3u];
    if ((dot(rel, rel) < (sternRange * sternRange)) && (sp < 1.6f)) {
        let local: vec3<f32> = (unnamed.uBoatInv * vec4<f32>(P.x, P.y, P.z, 1f)).xyz;
        let meshFade: f32 = 1f - smoothstep(0.6f, 1.6f, sp);
        if (dot(rel, rel) < (bowRange * bowRange)) {
            P[1u] = P[1u] + bowWave(local).x * meshFade;
        }
        P[1u] = P[1u] + sternRelief(local) * meshFade;
        // Sea that tops the gunwale pours in as deck wash. The passing wave
        // stands outside the open hull and cannot fill it above the rail.
        let L: f32 = 7f * unnamed.uHullSize[2u];
        let t: f32 = 2f * local.z / L;
        let rail: f32 = deckHeight(t, local.z) + unnamed.uCoaming * unnamed.uHullSize[1u];
        let across: f32 = abs(local.x) - unnamed.uHullSize[3u];
        let height: f32 = (unnamed.uBoatInv * vec4<f32>(P.x, P.y, P.z, 1f)).y;
        if ((abs(t) < 1f) && (across < wettedBeam(local.z, rail, L, 1.12f * unnamed.uHullSize[0u]).x) && (height > rail)) {
            P[1u] = P[1u] - (height - rail + 0.02f * unnamed.uHullSize[1u]) / unnamed.uBoatInv[1u][1u];
        }
    }
    vWorld = P;
    vWindPuff = windPuffAt(P.xz) * unnamed.uGustWater[3u] * (1f - smoothstep(6f, 24f, sp));
    P[1u] = P[1u] - curveDrop(xz - unnamed.uCenter);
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
