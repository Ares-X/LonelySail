// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-contact" (vert, GLSL sha256 6d7281ae112c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    modelMatrix: mat4x4<f32>,
    modelViewMatrix: mat4x4<f32>,
    projectionMatrix: mat4x4<f32>,
    viewMatrix: mat4x4<f32>,
    normalMatrix: mat3x3<f32>,
    cameraPosition: vec3<f32>,
    isOrthographic: u32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(0) member: vec2<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> position_1: vec3<f32>;
var<private> contact: vec2<f32>;
var<private> contactOpacity_1: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> normal_1: vec3<f32>;
var<private> uv_1: vec2<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var viewPoint: vec4<f32>;

    let _e8 = unnamed.modelViewMatrix;
    let _e9 = position_1;
    viewPoint = (_e8 * vec4<f32>(_e9.x, _e9.y, _e9.z, 1f));
    let _e15 = contactOpacity_1;
    let _e16 = viewPoint;
    contact = vec2<f32>(_e15, length(_e16.xyz));
    let _e21 = unnamed.projectionMatrix;
    let _e22 = viewPoint;
    unnamed_1.gl_Position = (_e21 * _e22);
    return;
}

@vertex 
fn main(@location(0) position: vec3<f32>, @location(3) contactOpacity: f32, @location(1) normal: vec3<f32>, @location(2) uv: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    position_1 = position;
    contactOpacity_1 = contactOpacity;
    normal_1 = normal;
    uv_1 = uv;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e18 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e18);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e20 = contact;
    let _e21 = unnamed_1.gl_Position;
    return VertexOutput(_e20, _e21);
}
