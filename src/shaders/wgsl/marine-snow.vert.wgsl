// Hand-maintained marine snow vert stage. Frozen GLSL 5c8c6f7aa77f (5d56a38).
struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uVP: mat4x4<f32>,
    uSite: vec2<f32>,
    uT: f32,
    uPixels: f32,
    uLight: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(1) member: f32,
    @location(0) member_1: vec2<f32>,
}

var<private> gl_InstanceIndex_1: i32;
@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> pointSize: f32;
var<private> vLight: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPointCoord: vec2<f32>;

// Tie the jitter to the point instance: the same mote persists between draws.
fn rand(seed: ptr<function, f32>) -> f32 {
    return fract((sin(( * seed)) * 43758.547f));
}

// Drift each mote locally and brighten those that cross the angled shaft.
fn placeMarineSnow() {
    var particleIndex: f32;
    var position: vec3<f32>;
    var xSeed: f32;
    var depthSeed: f32;
    var zSeed: f32;
    var sizeSeed: f32;
    var across: f32;
    var shaft: f32;
    var lightSeed: f32;
    particleIndex = (f32(gl_InstanceIndex_1) + 1f);
    xSeed = (particleIndex * 7.3f);
    let xJitter = rand(( & xSeed));
    depthSeed = (particleIndex * 5.7f);
    let depthJitter = rand(( & depthSeed));
    zSeed = (particleIndex * 8.1f);
    let zJitter = rand(( & zSeed));
    position = vec3<f32>(((xJitter - 0.48f) * 39f), ( - 0.8f - (depthJitter * 15.8f)), ((zJitter - 0.49f) * 54f));
    let driftedXZ = (position.xz + (vec2<f32>(sin((particleIndex + (unnamed.uT * 0.14f))), cos(((particleIndex * 0.7f) + (unnamed.uT * 0.12f)))) * 0.42f));
    position[0u] = driftedXZ.x;
    position[2u] = driftedXZ.y;
    position[1u] = (position[1u] + (0.13f * sin(((particleIndex * 0.2f) + (unnamed.uT * 0.31f)))));
    let viewProjection = unnamed.uVP;
    let worldPosition = (position + vec3<f32>(unnamed.uSite[0u], 0f, unnamed.uSite[1u]));
    unnamed_1.gl_Position = (viewProjection * vec4<f32>(worldPosition.x, worldPosition.y, worldPosition.z, 1f));
    let pixelScale = unnamed.uPixels;
    sizeSeed = (particleIndex * 3.11f);
    let sizeJitter = rand(( & sizeSeed));
    pointSize = clamp(((pixelScale * (0.01f + (0.032f * sizeJitter))) / max(unnamed_1.gl_Position[3u], 0.3f)), 1f, 3.4f);
    across = (((position[0u] + (0.54f * position[1u])) - (0.13f * position[2u])) + 10f);
    shaft = exp((( - 0.067f * across) * across));
    lightSeed = (particleIndex * 9.31f);
    let lightJitter = rand(( & lightSeed));
    vLight = ((((0.25f + (0.75f * lightJitter)) * (0.26f + (1.12f * shaft))) * unnamed.uLight) * exp(( - (max(unnamed_1.gl_Position[3u], 0f)) * 0.028f)));
    return;
}

// Size the camera-facing point, then expand it to two triangles.
fn expandMarineSnow() {
    var triangleCorner: i32;
    var quadCorner: i32;
    var quadOffset: vec2<f32>;
    placeMarineSnow();
    let vertexIndex = gl_VertexIndex_1;
    triangleCorner = (vertexIndex - (i32(floor((f32(vertexIndex) / f32(6i)))) * 6i));
    if (triangleCorner<3i) {
        quadCorner = triangleCorner;
    } else {
        quadCorner = (6i - triangleCorner);
    }
    triangleCorner = quadCorner;
    quadOffset = ((vec2<f32>(f32((triangleCorner & 1i)), f32((triangleCorner >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    let expandedPosition = (unnamed_1.gl_Position.xy + (((quadOffset * clamp(pointSize, 1f, 511f)) * unnamed.uPointPixel) * unnamed_1.gl_Position[3u]));
    unnamed_1.gl_Position[0u] = expandedPosition.x;
    unnamed_1.gl_Position[1u] = expandedPosition.y;
    vPointCoord = ((vec2<f32>(quadOffset[0u], - (quadOffset[1u])) * 0.5f) + vec2(0.5f));
    return;
}

@vertex 
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    expandMarineSnow();
    unnamed_1.gl_Position.y = - (unnamed_1.gl_Position.y);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(unnamed_1.gl_Position, vLight, vPointCoord);
}
