// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-depth" (vert, GLSL sha256 33444ed7c35c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct gl_DefaultUniformBlock {
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
}

var<private> unnamed: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
@group(0) @binding(0) 
var<uniform> unnamed_1: gl_DefaultUniformBlock;
var<private> position_1: vec3<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    let _e5 = unnamed_1.projectionMatrix;
    let _e7 = unnamed_1.modelViewMatrix;
    let _e9 = position_1;
    unnamed.gl_Position = ((_e5 * _e7) * vec4<f32>(_e9.x, _e9.y, _e9.z, 1f));
    return;
}

@vertex 
fn main(@location(0) position: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> @builtin(position) vec4<f32> {
    position_1 = position;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e11 = unnamed.gl_Position.y;
    unnamed.gl_Position.y = -(_e11);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    let _e13 = unnamed.gl_Position;
    return _e13;
}
