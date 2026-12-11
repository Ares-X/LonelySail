// A bow event releases a 20 × 7 grid. Keep the frozen evaluation order and the GL-to-WebGPU clip transform.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) sheetUV: vec2<f32>,
    @location(1) sprayState: vec3<f32>,
}

var<private> gridVertex: i32;
var<private> timing: vec4<f32>;
var<private> drift: vec4<f32>;
var<private> origin: vec4<f32>;
var<private> launch: vec4<f32>;
var<private> clipOutput: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
@group(0) @binding(0) 
var<uniform> unnamed_1: gl_DefaultUniformBlock;
var<private> sheetUVValue: vec2<f32>;
var<private> sprayStateValue: vec3<f32>;
var<private> sheetInstance: i32;

// The lower, aft corner starts last, so the sheet unfolds instead of lifting as a rigid panel.
fn projectSheetGrid() {
    var cell: i32;
    var gridCorner: vec2<i32>;
    var gridCorners: array<vec2<i32>, 6>;
    var along: f32;
    var height: f32;
    var seed: f32;
    var flightTime: f32;
    var crown: f32;
    var ripple: f32;
    var forward: vec2<f32>;
    var side: vec2<f32>;
    var lip: f32;
    var curl: f32;
    var xz: vec2<f32>;
    var y: f32;

    cell = (gridVertex / 6i);
    let _e58 = cell;
    let _e66 = cell;
    let _e69 = gridVertex;
    gridCorners = array<vec2<i32>, 6>(vec2<i32>(0i, 0i), vec2<i32>(1i, 0i), vec2<i32>(1i, 1i), vec2<i32>(0i, 0i), vec2<i32>(1i, 1i), vec2<i32>(0i, 1i));
    gridCorner = (vec2<i32>((_e58 - (i32(floor((f32(_e58) / f32(20i)))) * 20i)), (_e66 / 20i)) + gridCorners[(_e69 - (i32(floor((f32(_e69) / f32(6i)))) * 6i))]);
    along = (f32(gridCorner[0u]) / 20f);
    height = (f32(gridCorner[1u]) / 7f);
    seed = timing[2u];
    flightTime = max(0f, ((timing[0u] - (0.048f * along)) - (0.036f * (1f - height))));
    crown = sin((3.14159f * along));
    ripple = sin((((12f * along) + seed) + (1.25f * sin(((7f * along) - seed)))));
    forward = drift.xy;
    side = (vec2<f32>(forward[1u], -(forward[0u])) * origin[3u]);
    lip = (((0.19f + (0.81f * height)) * (0.71f + (0.29f * crown))) * (0.91f + (0.09f * ripple)));
    curl = smoothstep(0.55f, 1f, height);
    xz = ((origin.xz + (forward * (((drift[2u] * flightTime) - (along * launch[2u])) - (((0.12f + (0.2f * along)) * height) * launch[2u])))) + (side * (((launch[3u] * along) + (((launch[0u] * flightTime) * ((0.17f + ((0.77f * height) * height)) + (0.24f * curl))) * (0.78f + (0.22f * crown)))) + ((drift[3u] * origin[3u]) * flightTime))));
    y = ((origin[1u] + ((launch[1u] * flightTime) * ((lip + (0.19f * sin((3.14159f * height)))) - (0.16f * curl)))) - ((4.905f * flightTime) * flightTime));
    clipOutput.gl_Position = (unnamed_1.uVP * vec4<f32>(xz[0u], y, xz[1u], 1f));
    sheetUVValue = vec2<f32>(along, height);
    sprayStateValue = vec3<f32>((flightTime / timing[1u]), timing[2u], timing[3u]);
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @location(3) aTime: vec4<f32>, @location(1) aDrift: vec4<f32>, @location(0) aOrigin: vec4<f32>, @location(2) aLaunch: vec4<f32>, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gridVertex = i32(gl_VertexIndex);
    timing = aTime;
    drift = aDrift;
    origin = aOrigin;
    launch = aLaunch;
    sheetInstance = i32(gl_InstanceIndex);
    projectSheetGrid();
    clipOutput.gl_Position.y = -(clipOutput.gl_Position.y);
    clipOutput.gl_Position.z = (clipOutput.gl_Position.z + clipOutput.gl_Position.w) * 0.5;
    return VertexOutput(clipOutput.gl_Position, sheetUVValue, sprayStateValue);
}
