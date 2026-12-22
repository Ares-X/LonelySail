// The open sea's displacement functions, shared by the sea mesh (ocean.vert.wgsl) and the hull's imprint on it
// (hull-imprint.frag.wgsl). Each includes this text and declares the wave uniforms and uShoreTravel.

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
// The share of a breaking sea still running at the place last asked for, 1 where no survey covers it (solveShoreField).
var<private> seaRunning: f32 = 1f;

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
        let field: vec4<f32> = textureSampleLevel(uShoreTravel_image, uShoreTravel_sampler, vec2<f32>(vec3<f32>(uv.x, uv.y,
            f32(layer)).x, vec3<f32>(uv.x, uv.y, f32(layer)).y), i32(vec3<f32>(uv.x, uv.y, f32(layer)).z), 0f);
        let weight: f32 = region.w * smoothstep(0.035f, 0.19f, edge);
        seaRunning = mix(1f, field.w, weight);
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
