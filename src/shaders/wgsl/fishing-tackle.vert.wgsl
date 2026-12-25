// Fishing tackle: bend the rod, turn the reel, animate the catch and extrude the fishing line.
// Hand-maintained WGSL. Preserve the ABI, numeric grouping, and device-portability patches.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uPose: vec4<f32>,
    uLineA: vec3<f32>,
    uLineB: vec3<f32>,
    uPixels: vec2<f32>,
    uKind: f32,
    uSchoolBatch: f32,
    uBlank: array<vec3<f32>, 17>,
    uTurns: vec4<f32>,
    uWheelParts: vec4<f32>,
    uShoal: array<vec4<f32>, 50>,
    uNearTile: vec4<f32>,
    uNearCentre: vec3<f32>,
    uAfloat: vec4<f32>,
    uRiding: vec2<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(2) color: vec3<f32>,
    @location(3) localPosition: vec3<f32>,
    @location(4) @interpolate(flat) material: f32,
    @location(5) @interpolate(flat) schoolWater: vec2<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) worldPosition: vec3<f32>,
    @location(1) worldNormal: vec3<f32>,
}

var<private> meshPosition: vec3<f32>;
var<private> meshNormal: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> meshColor: vec3<f32>;
var<private> vLocal: vec3<f32>;
var<private> vM: f32;
var<private> meshMaterial: f32;
@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1)
var uHullWave_image: texture_2d<f32>;
var<private> meshVertex: i32;
var<private> clipVertex: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vP: vec3<f32>;
var<private> vN: vec3<f32>;

fn membraneWave(z: f32, front: f32, waveNumber: f32, beat: f32, amplitude: f32) -> vec2<f32> {
    let tail = max(0f, (front - z));
    let phase = (waveNumber * tail) - beat;
    return vec2<f32>(((amplitude * tail) * sin(phase)), ((-(amplitude) * (sin(phase) + ((waveNumber * tail) * cos(phase)))) * step(z, front)));
}

// How far the water solved beside the hull (render/passes/hull-water.js) stands off the open sea here.
fn besideHull(xz: vec2<f32>) -> f32 {
    let rim = max(abs(xz.x - unnamed.uNearCentre.x), abs(xz.y - unnamed.uNearCentre.y))/unnamed.uNearCentre.z;
    if (rim >= .98f || unnamed.uNearTile.w == 0f) { return 0f; }
    let i = vec2<i32>(floor(xz*unnamed.uNearTile.z + unnamed.uNearTile.xy));
    return textureLoad(uHullWave_image, i & vec2(511i), 0i).x*(unnamed.uNearTile.w*(1f - smoothstep(.86f, .98f, rim)));
}

// A fish lashed alongside from uAfloat.xy (head) to .zw (tail) rides on that water: heave and pitch from the straight
// line through it. uRiding: how much of it a vertex takes, at the start of its mesh and further along it.
fn rideBesideHull(at: vec3<f32>, along: f32) -> f32 {
    let weight = unnamed.uRiding.x + unnamed.uRiding.y*along;
    if (weight == 0f) { return 0f; }
    let head = unnamed.uAfloat.xy;
    let tail = unnamed.uAfloat.zw;
    var mean = 0f;
    var tilt = 0f;
    for (var i = 0i; i < 9i; i++) {
        let t = f32(i)/4f - 1f;
        let water = besideHull(mix(tail, head, .5f + .5f*t));
        mean += water/9f;
        tilt += water*t/3.75f;
    }
    let t = 2f*dot(at.xz - tail, head - tail)/dot(head - tail, head - tail) - 1f;
    return weight*(mean + tilt*clamp(t, -1.5f, 1.5f));
}

fn positionFishingTackle(modelMatrix: mat4x4<f32>, motion: vec2<f32>, instance: u32) {
    var position = meshPosition;
    var normal = meshNormal;
    vC = meshColor;
    vLocal = position;
    vM = meshMaterial;
    let isCatch = (unnamed.uKind == 1f);
    let continuousMembrane = isCatch && (unnamed.uPose.z > 0.5f);
    // Eel keeps the original world-clock stroke (z = 1); an authored ribbon
    // supplies its own wave number, front and pursuit/fight phase. The skin
    // and the connected fin both follow this one deformation.
    if continuousMembrane {
        let pose = unnamed.uPose;
        let ribbon = pose.z > 1f;
        let front = select(0.4f, pose.w, ribbon);
        let waveNumber = select(12f, pose.z, ribbon);
        let beat = select((4.5f * motion.y), motion.y, ribbon);
        let amplitude = select((0.06f + (0.22f * motion.x)), motion.x, ribbon);
        let wave = membraneWave(position[2u], front, waveNumber, beat, amplitude);
        position[0u] = (position[0u] + wave[0u]);
        normal[2u] = (normal[2u] - (normal[0u] * wave[1u]));
    } else {
        if (unnamed.uKind == 1f) {
            // Out of the water nothing holds the head still: the whole body bends (z = -3, or -4 across a disc).
            let flop = unnamed.uPose.z < -2.5f;
            let tailLength = max((0.26f - position[2u]), 0f);
            // The local nose points towards +Z, so the wave moves to -Z.
            let disc = unnamed.uPose.z == -1f || unnamed.uPose.z == -4f;
            let frequency = select(-8f, 8f, unnamed.uPose.z < 0f);
            let bendPhase = motion.y + frequency * position.z;
            var flex = motion.x * tailLength * tailLength * sin(bendPhase);
            var slope = motion.x * tailLength * (frequency * tailLength * cos(bendPhase) - 2f * sin(bendPhase));
            if flop {
                let bow = motion.x * sin(motion.y);
                let whip = 0.42f * motion.x * sin(2f * motion.y + 1.1f);
                flex = bow * (2f * position.z * position.z - 0.17f) + whip * position.z * (0.5f - abs(position.z));
                slope = bow * 4f * position.z + whip * (0.5f - 2f * abs(position.z));
            }
            let axis = select(vec2(1f, 0f), vec2(0f, 1f), disc);
            normal.z -= dot(normal.xy, axis) * slope;
            position.x += flex * axis.x;
            position.y += flex * axis.y;
        } else {
            if (unnamed.uKind == 2f) {
                let vertexId = f32(meshVertex);
                let entersReel = (vertexId >= unnamed.uWheelParts.x);
                let insideReel = entersReel && (vertexId < unnamed.uWheelParts.w);
                // The crank turns about x. A fixed spool and its rotor turn about the line of the rod,
                // a drum reel (uPose.x = 1) about the same shaft as its crank.
                let wheel = unnamed.uPose.x > 0.5f;
                if insideReel {
                    let crank = vertexId >= unnamed.uWheelParts.z;
                    let winding = vertexId < unnamed.uWheelParts.y;
                    let angle = select(select(unnamed.uTurns.y, unnamed.uTurns.x, winding), unnamed.uTurns.z, crank);
                    let rotation = mat2x2<f32>(vec2<f32>(cos(angle), sin(angle)), vec2<f32>(-sin(angle), cos(angle)));
                    if crank || wheel {
                        let pivot = select(vec2<f32>(-0.104f, 0.068f), vec2<f32>(-0.074f, 0.070f), wheel);
                        let radial = position.yz - pivot;
                        // The wound line thins as it runs out between the two flanges.
                        let fill = select(1f, unnamed.uTurns.w, meshMaterial == 19f);
                        let turned = pivot + rotation * radial * fill;
                        position = vec3<f32>(position.x, turned);
                        normal = vec3<f32>(normal.x, rotation * normal.yz);
                    } else if position.z <= 0.27f {
                        let pivot = vec2<f32>(0f, -0.106f);
                        let fill = select(1f, unnamed.uTurns.w, meshMaterial == 19f);
                        position = vec3<f32>(pivot + rotation * (position.xy - pivot) * fill, position.z);
                        normal = vec3<f32>(rotation * normal.xy, normal.z);
                        // The spool rises and falls as the rotor lays line on it.
                        if winding { position.z += 0.006f * sin(unnamed.uTurns.z); }
                    }
                }
                if position.z > 0.27f {
                    // A float or lead rod carries a painted tip.
                    if unnamed.uPose.w > 0.5f && position.z > 0.82f * unnamed.uPose.z && vM != 3f && abs(position.y) < 0.0055f {
                        let band = fract((unnamed.uPose.z - position.z) / 0.095f);
                        vC = select(vec3<f32>(0.92f, 0.105f, 0.026f), vec3<f32>(0.92f, 0.74f, 0.46f), band < 0.5f);
                        vM = 6f;
                    }
                    // A curve through the nodes, so neither a loaded blank nor a sleeve shows its joints.
                    let along = clamp((position.z - 0.27f) / (unnamed.uPose.z - 0.27f), 0f, 1f) * 16f;
                    let node = min(15i, i32(along));
                    let t = along - f32(node);
                    let p1 = unnamed.uBlank[node];
                    let p2 = unnamed.uBlank[node + 1i];
                    let p0 = select(2f * p1 - p2, unnamed.uBlank[max(node - 1i, 0i)], node > 0i);
                    let p3 = select(2f * p2 - p1, unnamed.uBlank[min(node + 2i, 16i)], node < 15i);
                    let m1 = 0.5f * (p2 - p0);
                    let m2 = 0.5f * (p3 - p1);
                    let c2 = 3f * (p2 - p1) - 2f * m1 - m2;
                    let c3 = 2f * (p1 - p2) + m1 + m2;
                    let forward = normalize(m1 + t * (2f * c2 + 3f * t * c3));
                    let right = normalize(vec3<f32>(forward.z, 0f, -forward.x));
                    let up = cross(forward, right);
                    position = p1 + t * (m1 + t * (c2 + t * c3)) + right * position.x + up * position.y;
                    normal = right * normal.x + up * normal.y + forward * normal.z;
                }
            } else {
                if (unnamed.uKind == 3f) {
                    let lineFraction = meshPosition.z;
                    // The free span bows under wind and slack. The spans
                    // lying along the face stay taut up to the selected lip.
                    var a = unnamed.uLineA;
                    var b = unnamed.uLineB;
                    if instance > 0u { a = unnamed.uShoal[instance-1u].xyz; }
                    if instance < u32(unnamed.uPose.w) { b = unnamed.uShoal[instance].xyz; }
                    let chord = b - a;
                    let side = vec2<f32>(chord[2u], -(chord[0u])) / vec2(max(0.001f, length(chord.xz)));
                    let bow = select(vec3(0f), vec3(side.x*motion.y, -motion.x, side.y*motion.y), instance == 0u);
                    position = (mix(a, b, vec3(lineFraction)) + (bow * ((4f * lineFraction) * (1f - lineFraction))));
                    let tangent = chord + (bow * (4f * (1f - (2f * lineFraction))));
                    // Widen the projected fishing line in screen pixels rather than increasing its world-space size.
                    let lineWorld = position;
                    let clip = unnamed.uVP * vec4<f32>(lineWorld.x, lineWorld.y, lineWorld.z, 1f);
                    let lineDirection = tangent;
                    let direction = unnamed.uVP * vec4<f32>(lineDirection.x, lineDirection.y, lineDirection.z, 0f);
                    let screen = ((direction.xy * clip[3u]) - (clip.xy * direction[3u])) * unnamed.uPixels;
                    let perp = vec2<f32>(-(screen[1u]), screen[0u]) / vec2(max(length(screen), 0.0001f));
                    clipVertex.gl_Position = clip;
                    let widenedLineXY = (clipVertex.gl_Position.xy + (((((perp * meshPosition.x) / unnamed.uPixels) * clip[3u]) * 1.15f) * unnamed.uPose.z));
                    clipVertex.gl_Position.x = widenedLineXY.x;
                    clipVertex.gl_Position.y = widenedLineXY.y;
                    vC = (vC * (unnamed.uPose.z * unnamed.uPose.z));
                    vP = position;
                    vN = vec3<f32>(0f, 1f, 0f);
                    return;
                }
            }
        }
    }
    let modelPosition = position;
    vP = (modelMatrix * vec4<f32>(modelPosition.x, modelPosition.y, modelPosition.z, 1f)).xyz;
    vN = normalize((mat3x3<f32>(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz) * normal));
    // Shaded where it lay on the open sea, so its own waterline goes up and down with it.
    let worldPosition = vP + vec3<f32>(0f, rideBesideHull(vP, meshPosition.z), 0f);
    clipVertex.gl_Position = (unnamed.uVP * vec4<f32>(worldPosition.x, worldPosition.y, worldPosition.z, 1f));
    return;
}

@vertex
fn main(@location(0) aP: vec3<f32>, @location(1) aN: vec3<f32>, @location(2) aC: vec3<f32>, @location(3) aM: f32, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    meshPosition = aP;
    meshNormal = aN;
    meshColor = aC;
    meshMaterial = aM;
    meshVertex = i32(gl_VertexIndex);
    var model = unnamed.uModel;
    var motion = unnamed.uPose.xy;
    var water = vec2<f32>(0f);
    if (unnamed.uKind == 1f && unnamed.uSchoolBatch > 0.5f) {
        let at = gl_InstanceIndex * 5u;
        model = mat4x4<f32>(unnamed.uShoal[at], unnamed.uShoal[at+1u], unnamed.uShoal[at+2u], unnamed.uShoal[at+3u]);
        motion = unnamed.uShoal[at+4u].xy;
        water = unnamed.uShoal[at+4u].zw;
    }
    positionFishingTackle(model, motion, gl_InstanceIndex);
    clipVertex.gl_Position.y = -(clipVertex.gl_Position.y);
    clipVertex.gl_Position.z = (clipVertex.gl_Position.z + clipVertex.gl_Position.w) * 0.5;
    return VertexOutput(vC, vLocal, vM, water, clipVertex.gl_Position, vP, vN);
}
