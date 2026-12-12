// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-manrx" (vert, GLSL sha256 099e15ba7b6b).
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
    aoMapTransform: mat3x3<f32>,
    normalMapTransform: mat3x3<f32>,
    metalnessMapTransform: mat3x3<f32>,
    roughnessMapTransform: mat3x3<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(3) member: vec2<f32>,
    @location(4) member_1: vec2<f32>,
    @location(5) member_2: vec2<f32>,
    @location(6) member_3: vec2<f32>,
    @location(7) member_4: vec2<f32>,
    @location(2) member_5: vec3<f32>,
    @location(8) member_6: vec3<f32>,
    @location(1) member_7: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_8: vec3<f32>,
}

var<private> vMapUv: vec2<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> uv_1: vec2<f32>;
var<private> vAoMapUv: vec2<f32>;
var<private> vNormalMapUv: vec2<f32>;
var<private> vMetalnessMapUv: vec2<f32>;
var<private> vRoughnessMapUv: vec2<f32>;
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

    let _e20 = unnamed.mapTransform;
    let _e21 = uv_1;
    vMapUv = (_e20 * vec3<f32>(_e21.x, _e21.y, 1f)).xy;
    let _e28 = unnamed.aoMapTransform;
    let _e29 = uv_1;
    vAoMapUv = (_e28 * vec3<f32>(_e29.x, _e29.y, 1f)).xy;
    let _e36 = unnamed.normalMapTransform;
    let _e37 = uv_1;
    vNormalMapUv = (_e36 * vec3<f32>(_e37.x, _e37.y, 1f)).xy;
    let _e44 = unnamed.metalnessMapTransform;
    let _e45 = uv_1;
    vMetalnessMapUv = (_e44 * vec3<f32>(_e45.x, _e45.y, 1f)).xy;
    let _e52 = unnamed.roughnessMapTransform;
    let _e53 = uv_1;
    vRoughnessMapUv = (_e52 * vec3<f32>(_e53.x, _e53.y, 1f)).xy;
    let _e59 = normal_1;
    objectNormal = _e59;
    let _e61 = unnamed.modelMatrix;
    let _e69 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e61[0].xyz, _e61[1].xyz, _e61[2].xyz) * _e69));
    let _e72 = objectNormal;
    transformedNormal = _e72;
    let _e74 = unnamed.normalMatrix;
    let _e75 = transformedNormal;
    transformedNormal = (_e74 * _e75);
    let _e77 = transformedNormal;
    vNormal = normalize(_e77);
    let _e79 = position_1;
    transformed = _e79;
    let _e81 = unnamed.modelMatrix;
    let _e82 = transformed;
    vSceneWorld = (_e81 * vec4<f32>(_e82.x, _e82.y, _e82.z, 1f)).xyz;
    let _e89 = transformed;
    mvPosition = vec4<f32>(_e89.x, _e89.y, _e89.z, 1f);
    let _e95 = unnamed.modelViewMatrix;
    let _e96 = mvPosition;
    mvPosition = (_e95 * _e96);
    let _e99 = unnamed.projectionMatrix;
    let _e100 = mvPosition;
    unnamed_1.gl_Position = (_e99 * _e100);
    let _e103 = mvPosition;
    vViewPosition = -(_e103.xyz);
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
    let _e24 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e24);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e26 = vMapUv;
    let _e27 = vAoMapUv;
    let _e28 = vNormalMapUv;
    let _e29 = vMetalnessMapUv;
    let _e30 = vRoughnessMapUv;
    let _e31 = vSceneNormal;
    let _e32 = vNormal;
    let _e33 = vSceneWorld;
    let _e34 = unnamed_1.gl_Position;
    let _e35 = vViewPosition;
    return VertexOutput(_e26, _e27, _e28, _e29, _e30, _e31, _e32, _e33, _e34, _e35);
}
