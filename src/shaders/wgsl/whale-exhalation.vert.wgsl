// Hand-maintained whale exhalation vert stage. Frozen GLSL dc96cbdffbf7 (5d56a38).
struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uVP: mat4x4<f32>,
    uOrigin: vec3<f32>,
    uCourse: vec2<f32>,
    uWind: vec2<f32>,
    uAge: f32,
    uFocal: f32,
    uSpout: vec4<f32>, // height, lateral spread, swimming speed, visibility
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(1) member: f32,
    @location(2) member_1: f32,
    @location(0) member_2: vec2<f32>,
}

var<private> gl_InstanceIndex_1: i32;
@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> pointSize: f32;
var<private> vAlpha: f32;
var<private> vPhase: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPointCoord: vec2<f32>;

// Use a stable instance seed so a pair of spray puffs retains its shape throughout the breath.
fn hash(seed: ptr<function, f32>) -> f32 {
    return fract((sin(((( * seed) * 39.337f) + 4.16f)) * 3748.31f));
}

// Move each puff relative to the original surfacing point, then size it in projected pixels.
fn placeWhaleSpray() {
    var particleIndex: f32;
    var phase: f32;
    var phaseSeed: f32;
    var side: f32;
    var pairIndex: f32;
    var birth: f32;
    var birthSeed: f32;
    var ageSinceBirth: f32;
    var pressure: f32;
    var rise: f32;
    var roll: f32;
    var spread: f32;
    var crosswind: vec2<f32>;
    var position: vec3<f32>;
    var spreadSeed: f32;
    var heightSeed: f32;
    var clip: vec4<f32>;
    var diameter: f32;
    particleIndex = f32(gl_InstanceIndex_1);
    phaseSeed = (particleIndex + 0.63f);
    let emissionPhase = hash(( & phaseSeed));
    phase = emissionPhase;
    let particleNumber = particleIndex;
    side = (((particleNumber - (floor((particleNumber / 2f)) * 2f)) * 2f) - 1f);
    pairIndex = floor((particleIndex * 0.5f));
    let nozzlePair = pairIndex;
    birthSeed = (pairIndex + 0.2f);
    let birthJitter = hash(( & birthSeed));
    birth = (((nozzlePair + (0.42f * birthJitter)) * 1.62f) / 72f);
    ageSinceBirth = clamp((unnamed.uAge - birth), 0f, 3.9f);
    pressure = (1f - smoothstep(0.62f, 1.64f, birth));
    rise = (1f - exp(( - 1.75f * ageSinceBirth)));
    roll = smoothstep(0.18f, 1.55f, ageSinceBirth);
    spread = (ageSinceBirth * (0.46f + (0.17f * ageSinceBirth)));
    crosswind = vec2<f32>(unnamed.uCourse.y, - (unnamed.uCourse.x));
    position = unnamed.uOrigin;
    let courseAxis = unnamed.uCourse;
    let emissionTime = birth;
    let upwardFraction = rise;
    let nozzleSide = side;
    let travelTime = ageSinceBirth;
    spreadSeed = (particleIndex + 8f);
    let spreadJitter = hash(( & spreadSeed));
    let shape = unnamed.uSpout;
    // In a bushy blow the two jets merge. Keep the coastal fork and
    // the original untyped encounter's paired jets distinct.
    let jet = nozzleSide * smoothstep(0.84f,1f,shape.y);
    let drift = jet * (0.065f + 0.72f * travelTime) + (spreadJitter - 0.5f) * spread;
    let forwardXZ = position.xz + courseAxis * (shape.z * emissionTime + 0.45f * upwardFraction + shape.y * drift);
    position.x = forwardXZ.x;
    position.z = forwardXZ.y;
    let fork = max(0f,shape.y-1f) * rise;
    let crosswindXZ = position.xz + crosswind * (shape.y * ((phase - 0.5f) * spread * 2f + jet * (0.1f + 0.65f * ageSinceBirth)) + side * fork);
    position.x = crosswindXZ.x;
    position.z = crosswindXZ.y;
    let driftedXZ = (position.xz + (unnamed.uWind * ((0.045f * ageSinceBirth) + ((0.095f * ageSinceBirth) * ageSinceBirth))));
    position.x = driftedXZ.x;
    position.z = driftedXZ.y;
    let launchPressure = pressure;
    heightSeed = (particleIndex + 3f);
    let launchJitter = hash(( & heightSeed));
    position.y = (position.y + shape.x * (((((2.35f + (1.95f * launchPressure)) + (0.72f * launchJitter)) * rise) + (0.23f * ageSinceBirth)) - ((0.13f * ageSinceBirth) * ageSinceBirth)));
    position.y = (position.y + ((0.19f * roll) * sin(((2.4f * ageSinceBirth) + (phase * 6.28f)))));
    let viewProjection = unnamed.uVP;
    let puffPosition = position;
    clip = (viewProjection * vec4<f32>(puffPosition.x, puffPosition.y, puffPosition.z, 1f));
    unnamed_1.gl_Position = clip;
    diameter = ((0.25f + ((0.55f + (0.61f * phase)) * ageSinceBirth)) + (((0.31f + (0.2f * phase)) * roll) * ageSinceBirth));
    diameter *= min(1f,0.52f+0.48f*shape.y);
    pointSize = clamp(((diameter * unnamed.uFocal) / max(0.3f, clip.w)), 1f, 90f);
    vAlpha = (((smoothstep(0f, 0.04f, (unnamed.uAge - birth)) * (1f - smoothstep(0.6f, 3.25f, ageSinceBirth))) * (0.163f + (0.066f * phase))) * (0.61f + (0.39f * pressure)));
    vAlpha *= shape.w;
    vPhase = ((phase * 6.283f) + (ageSinceBirth * 0.77f));
    return;
}

// Use six corners for one point instance without changing its position or interpolation.
fn expandWhaleSpray() {
    var triangleCorner: i32;
    var quadCorner: i32;
    var quadOffset: vec2<f32>;
    placeWhaleSpray();
    let vertexIndex = gl_VertexIndex_1;
    triangleCorner = (vertexIndex - (i32(floor((f32(vertexIndex) / f32(6i)))) * 6i));
    if (triangleCorner<3i) {
        quadCorner = triangleCorner;
    } else {
        quadCorner = (6i - triangleCorner);
    }
    triangleCorner = quadCorner;
    quadOffset = ((vec2<f32>(f32((triangleCorner & 1i)), f32((triangleCorner >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    let expandedPosition = (unnamed_1.gl_Position.xy + (((quadOffset * clamp(pointSize, 1f, 511f)) * unnamed.uPointPixel) * unnamed_1.gl_Position.w));
    unnamed_1.gl_Position.x = expandedPosition.x;
    unnamed_1.gl_Position.y = expandedPosition.y;
    vPointCoord = ((vec2<f32>(quadOffset.x, - (quadOffset.y)) * 0.5f) + vec2(0.5f));
    return;
}

@vertex 
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    expandWhaleSpray();
    unnamed_1.gl_Position.y = - (unnamed_1.gl_Position.y);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(unnamed_1.gl_Position, vAlpha, vPhase, vPointCoord);
}
