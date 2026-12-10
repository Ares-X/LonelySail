// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-mt" (vert, GLSL sha256 49c3c2827540).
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
    mapTransform: mat3x3<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(3) member: vec2<f32>,
    @location(2) member_1: vec3<f32>,
    @location(4) member_2: vec3<f32>,
    @location(1) member_3: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_4: vec3<f32>,
}

var<private> vMapUv: vec2<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> uv_1: vec2<f32>;
var<private> normal_1: vec3<f32>;
var<private> vSceneNormal: vec3<f32>;
var<private> vNormal: vec3<f32>;
var<private> position_1: vec3<f32>;
var<private> vSceneWorld: vec3<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vViewPosition: vec3<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var objectNormal: vec3<f32>;
    var transformedNormal: vec3<f32>;
    var transformed: vec3<f32>;
    var mvPosition: vec4<f32>;

    let _e16 = unnamed.mapTransform;
    let _e17 = uv_1;
    vMapUv = (_e16 * vec3<f32>(_e17.x, _e17.y, 1f)).xy;
    let _e23 = normal_1;
    objectNormal = _e23;
    let _e25 = unnamed.modelMatrix;
    let _e33 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e25[0].xyz, _e25[1].xyz, _e25[2].xyz) * _e33));
    let _e36 = objectNormal;
    transformedNormal = _e36;
    let _e38 = unnamed.normalMatrix;
    let _e39 = transformedNormal;
    transformedNormal = (_e38 * _e39);
    let _e41 = transformedNormal;
    vNormal = normalize(_e41);
    let _e43 = position_1;
    transformed = _e43;
    let _e45 = unnamed.modelMatrix;
    let _e46 = transformed;
    vSceneWorld = (_e45 * vec4<f32>(_e46.x, _e46.y, _e46.z, 1f)).xyz;
    let _e53 = transformed;
    mvPosition = vec4<f32>(_e53.x, _e53.y, _e53.z, 1f);
    let _e59 = unnamed.modelViewMatrix;
    let _e60 = mvPosition;
    mvPosition = (_e59 * _e60);
    let _e63 = unnamed.projectionMatrix;
    let _e64 = mvPosition;
    unnamed_1.gl_Position = (_e63 * _e64);
    let _e67 = mvPosition;
    vViewPosition = -(_e67.xyz);
    return;
}

@vertex 
fn main(@location(2) uv: vec2<f32>, @location(1) normal: vec3<f32>, @location(0) position: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    uv_1 = uv;
    normal_1 = normal;
    position_1 = position;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e20 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e20);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e22 = vMapUv;
    let _e23 = vSceneNormal;
    let _e24 = vNormal;
    let _e25 = vSceneWorld;
    let _e26 = unnamed_1.gl_Position;
    let _e27 = vViewPosition;
    return VertexOutput(_e22, _e23, _e24, _e25, _e26, _e27);
}
