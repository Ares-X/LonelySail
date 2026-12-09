// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three" (vert, GLSL sha256 0dae330609cf).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: function average renamed average_ (clashes with a GLSL ES 3.10 built-in); clip Z mapped from -w..w to 0..w.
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
    @location(3) member: vec4<f32>,
    @location(2) member_1: vec3<f32>,
    @location(4) member_2: vec3<f32>,
    @location(1) member_3: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_4: vec3<f32>,
}

var<private> vColor: vec4<f32>;
var<private> color_1: vec3<f32>;
var<private> normal_1: vec3<f32>;
var<private> vSceneNormal: vec3<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vNormal: vec3<f32>;
var<private> position_1: vec3<f32>;
var<private> vSceneWorld: vec3<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vViewPosition: vec3<f32>;
var<private> uv_1: vec2<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var objectNormal: vec3<f32>;
    var transformedNormal: vec3<f32>;
    var transformed: vec3<f32>;
    var mvPosition: vec4<f32>;

    vColor = vec4<f32>(1f, 1f, 1f, 1f);
    let _e19 = color_1;
    let _e20 = vColor;
    let _e22 = (_e20.xyz * _e19);
    vColor[0u] = _e22.x;
    vColor[1u] = _e22.y;
    vColor[2u] = _e22.z;
    let _e29 = normal_1;
    objectNormal = _e29;
    let _e31 = unnamed.modelMatrix;
    let _e39 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e31[0].xyz, _e31[1].xyz, _e31[2].xyz) * _e39));
    let _e42 = objectNormal;
    transformedNormal = _e42;
    let _e44 = unnamed.normalMatrix;
    let _e45 = transformedNormal;
    transformedNormal = (_e44 * _e45);
    let _e47 = transformedNormal;
    vNormal = normalize(_e47);
    let _e49 = position_1;
    transformed = _e49;
    let _e51 = unnamed.modelMatrix;
    let _e52 = transformed;
    vSceneWorld = (_e51 * vec4<f32>(_e52.x, _e52.y, _e52.z, 1f)).xyz;
    let _e59 = transformed;
    mvPosition = vec4<f32>(_e59.x, _e59.y, _e59.z, 1f);
    let _e65 = unnamed.modelViewMatrix;
    let _e66 = mvPosition;
    mvPosition = (_e65 * _e66);
    let _e69 = unnamed.projectionMatrix;
    let _e70 = mvPosition;
    unnamed_1.gl_Position = (_e69 * _e70);
    let _e73 = mvPosition;
    vViewPosition = -(_e73.xyz);
    return;
}

@vertex 
fn main(@location(3) color: vec3<f32>, @location(1) normal: vec3<f32>, @location(0) position: vec3<f32>, @location(2) uv: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    color_1 = color;
    normal_1 = normal;
    position_1 = position;
    uv_1 = uv;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e22 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e22);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e24 = vColor;
    let _e25 = vSceneNormal;
    let _e26 = vNormal;
    let _e27 = vSceneWorld;
    let _e28 = unnamed_1.gl_Position;
    let _e29 = vViewPosition;
    return VertexOutput(_e24, _e25, _e26, _e27, _e28, _e29);
}
