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
    uPalm: vec2<f32>,
    uShoal: array<vec4<f32>, 50>,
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
var<private> meshVertex: i32;
var<private> clipVertex: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vP: vec3<f32>;
var<private> vN: vec3<f32>;

fn membraneWave(z: f32, front: f32, waveNumber: f32, beat: f32, amplitude: f32) -> vec2<f32> {
    let tail = max(0f, (front - z));
    let phase = (waveNumber * tail) - beat;
    return vec2<f32>(((amplitude * tail) * sin(phase)), ((-(amplitude) * (sin(phase) + ((waveNumber * tail) * cos(phase)))) * step(z, front)));
}

fn positionFishingTackle(modelMatrix: mat4x4<f32>, motion: vec2<f32>, instance: u32) {
    var jointAngle: f32;
    var reelAngle: f32;

    var cuffBend: f32;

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
            let tailLength = max((0.26f - position[2u]), 0f);
            // The local nose points towards +Z, so the wave moves to -Z.
            let disc = unnamed.uPose.z == -1f;
            let frequency = select(-8f, 8f, unnamed.uPose.z < 0f);
            let bendPhase = motion.y + frequency * position.z;
            let flex = motion.x * tailLength * tailLength * sin(bendPhase);
            let slope = motion.x * tailLength * (frequency * tailLength * cos(bendPhase) - 2f * sin(bendPhase));
            let axis = select(vec2(1f, 0f), vec2(0f, 1f), disc);
            normal.z -= dot(normal.xy, axis) * slope;
            position.x += flex * axis.x;
            position.y += flex * axis.y;
        } else {
            if (unnamed.uKind == 2f) {
                let vertexId = f32(meshVertex);
                let entersReel = (vertexId >= unnamed.uWheelParts.x);
                let insideReel = entersReel && (vertexId < unnamed.uWheelParts.w);
                // The handle pivots independently of the spool. The glove follows the handle pin.
                if insideReel {
                    let crank = vertexId >= unnamed.uWheelParts.z;
                    if crank {
                        jointAngle = unnamed.uTurns.z;
                    } else {
                        if (vertexId < unnamed.uWheelParts.y) {
                            reelAngle = unnamed.uTurns.x;
                        } else {
                            reelAngle = unnamed.uTurns.y;
                        }
                        jointAngle = reelAngle;
                    }
                    let rotationAngle = jointAngle;
                    let rotation = mat2x2<f32>(vec2<f32>(cos(rotationAngle), sin(rotationAngle)), vec2<f32>(-(sin(rotationAngle)), cos(rotationAngle)));
                    if crank {
                        let pivot = vec2<f32>(-0.09f, 0.09f);
                        let crankPosition = (pivot + (rotation * (position.yz - pivot)));
                        position[1u] = crankPosition.x;
                        position[2u] = crankPosition.y;
                        let crankNormal = (rotation * normal.yz);
                        normal[1u] = crankNormal.x;
                        normal[2u] = crankNormal.y;
                    } else {
                        if (position[2u] <= 0.27f) {
                            let pivot_1 = vec2<f32>(0f, -0.106f);
                            // The line bed and its turning mark sit between the two brass flanges.
                            let radial = position.xy - pivot_1;
                            let wound = vertexId < unnamed.uWheelParts.y && length(radial) < 0.044f;
                            let spoolPosition = pivot_1 + rotation * radial * select(1f, unnamed.uTurns.w, wound);
                            position[0u] = spoolPosition.x;
                            position[1u] = spoolPosition.y;
                            let spoolNormal = (rotation * normal.xy);
                            normal[0u] = spoolNormal.x;
                            normal[1u] = spoolNormal.y;
                            if (vertexId < unnamed.uWheelParts.y) {
                                position[2u] = (position[2u] + (0.008f * sin(unnamed.uTurns.z)));
                            }
                        }
                    }
                }
                if (vertexId >= unnamed.uPalm.x) {
                    let distal = 1f - smoothstep(0.09f, 0.55f, -(position[2u]));
                    let pin = mat2x2<f32>(vec2<f32>(cos(unnamed.uTurns.z), sin(unnamed.uTurns.z)), vec2<f32>(-(sin(unnamed.uTurns.z)), cos(unnamed.uTurns.z))) * vec2<f32>(-0.045f, -0.041f);
                    let faceNormalZ = normal[2u];
                    if (position[2u] < -0.05f) {
                        cuffBend = (2f * normal[0u]);
                    } else {
                        cuffBend = 0f;
                    }
                    normal = vec3<f32>((-(faceNormalZ) - cuffBend), normal[1u], -(normal[0u]));
                    position = (vec3<f32>(-(position[2u]), position[1u], (-(position[0u]) + (2f * min(0f, (position[2u] + 0.05f))))) * 0.85f);
                    let rotatedPin = pin;
                    position = (position + (vec3<f32>(0.081f, -0.09f, 0.09f) + (vec3<f32>(0f, rotatedPin.x, rotatedPin.y) * distal)));
                    position = (position + (vec3<f32>(0.58f, -0.52f, -0.32f) * (1f - unnamed.uPalm.y)));
                } else {
                    if (position[2u] > 0.27f) {
                        let tipBandActive = (unnamed.uPose.w > 0.5f);
                        let pastTipBand = tipBandActive && (position[2u] > (0.82f * unnamed.uPose.z));
                        let pastPaintedTip = pastTipBand;
                        let paintNonMetal = pastPaintedTip && (vM != 3f);
                        let paintedTipMaterial = paintNonMetal;
                        let paintRodStripe = paintedTipMaterial && (abs(position[1u]) < 0.012f);
                        if paintRodStripe {
                            let band = fract(((unnamed.uPose.z - position[2u]) / 0.095f));
                            vC = select(vec3<f32>(0.92f, 0.105f, 0.026f), vec3<f32>(0.92f, 0.74f, 0.46f), vec3((band < 0.5f)));
                            vM = 6f;
                        }
                        let blankZ = clamp(((position[2u] - 0.27f) / (unnamed.uPose.z - 0.27f)), 0f, 1f) * 16f;
                        let blankSegment = min(15i, i32(blankZ));
                        let forward = normalize(((unnamed.uBlank[(blankSegment + 1i)]) - unnamed.uBlank[blankSegment]));
                        let right = normalize(vec3<f32>(forward[2u], 0f, -(forward[0u])));
                        let up = cross(forward, right);
                        position = ((mix(unnamed.uBlank[blankSegment], (unnamed.uBlank[(blankSegment + 1i)]), vec3((blankZ - f32(blankSegment)))) + (right * position[0u])) + (up * position[1u]));
                        normal = (((right * normal[0u]) + (up * normal[1u])) + (forward * normal[2u]));
                    }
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
    let worldPosition = vP;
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
