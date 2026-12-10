// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-5" (vert, GLSL sha256 f009b2c28311).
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
    @location(9) member_7: vec3<f32>,
    @location(10) member_8: vec3<f32>,
    @location(1) member_9: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_10: vec3<f32>,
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
var<private> tangent_1: vec4<f32>;
var<private> vSceneNormal: vec3<f32>;
var<private> vNormal: vec3<f32>;
var<private> vTangent: vec3<f32>;
var<private> vBitangent: vec3<f32>;
var<private> position_1: vec3<f32>;
var<private> vSceneWorld: vec3<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vViewPosition: vec3<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var objectNormal: vec3<f32>;
    var objectTangent: vec3<f32>;
    var transformedNormal: vec3<f32>;
    var transformedTangent: vec3<f32>;
    var transformed: vec3<f32>;
    var mvPosition: vec4<f32>;

    let _e27 = unnamed.mapTransform;
    let _e28 = uv_1;
    vMapUv = (_e27 * vec3<f32>(_e28.x, _e28.y, 1f)).xy;
    let _e35 = unnamed.aoMapTransform;
    let _e36 = uv_1;
    vAoMapUv = (_e35 * vec3<f32>(_e36.x, _e36.y, 1f)).xy;
    let _e43 = unnamed.normalMapTransform;
    let _e44 = uv_1;
    vNormalMapUv = (_e43 * vec3<f32>(_e44.x, _e44.y, 1f)).xy;
    let _e51 = unnamed.metalnessMapTransform;
    let _e52 = uv_1;
    vMetalnessMapUv = (_e51 * vec3<f32>(_e52.x, _e52.y, 1f)).xy;
    let _e59 = unnamed.roughnessMapTransform;
    let _e60 = uv_1;
    vRoughnessMapUv = (_e59 * vec3<f32>(_e60.x, _e60.y, 1f)).xy;
    let _e66 = normal_1;
    objectNormal = _e66;
    let _e67 = tangent_1;
    objectTangent = _e67.xyz;
    let _e70 = unnamed.modelMatrix;
    let _e78 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e70[0].xyz, _e70[1].xyz, _e70[2].xyz) * _e78));
    let _e81 = objectNormal;
    transformedNormal = _e81;
    let _e82 = objectTangent;
    transformedTangent = _e82;
    let _e84 = unnamed.normalMatrix;
    let _e85 = transformedNormal;
    transformedNormal = (_e84 * _e85);
    let _e88 = unnamed.modelViewMatrix;
    let _e89 = transformedTangent;
    transformedTangent = (_e88 * vec4<f32>(_e89.x, _e89.y, _e89.z, 0f)).xyz;
    let _e96 = transformedNormal;
    vNormal = normalize(_e96);
    let _e98 = transformedTangent;
    vTangent = normalize(_e98);
    let _e100 = vNormal;
    let _e101 = vTangent;
    let _e104 = tangent_1[3u];
    vBitangent = normalize((cross(_e100, _e101) * _e104));
    let _e107 = position_1;
    transformed = _e107;
    let _e109 = unnamed.modelMatrix;
    let _e110 = transformed;
    vSceneWorld = (_e109 * vec4<f32>(_e110.x, _e110.y, _e110.z, 1f)).xyz;
    let _e117 = transformed;
    mvPosition = vec4<f32>(_e117.x, _e117.y, _e117.z, 1f);
    let _e123 = unnamed.modelViewMatrix;
    let _e124 = mvPosition;
    mvPosition = (_e123 * _e124);
    let _e127 = unnamed.projectionMatrix;
    let _e128 = mvPosition;
    unnamed_1.gl_Position = (_e127 * _e128);
    let _e131 = mvPosition;
    vViewPosition = -(_e131.xyz);
    return;
}

@vertex 
fn main(@location(2) uv: vec2<f32>, @location(1) normal: vec3<f32>, @location(3) tangent: vec4<f32>, @location(0) position: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    uv_1 = uv;
    normal_1 = normal;
    tangent_1 = tangent;
    position_1 = position;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e28 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e28);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e30 = vMapUv;
    let _e31 = vAoMapUv;
    let _e32 = vNormalMapUv;
    let _e33 = vMetalnessMapUv;
    let _e34 = vRoughnessMapUv;
    let _e35 = vSceneNormal;
    let _e36 = vNormal;
    let _e37 = vTangent;
    let _e38 = vBitangent;
    let _e39 = vSceneWorld;
    let _e40 = unnamed_1.gl_Position;
    let _e41 = vViewPosition;
    return VertexOutput(_e30, _e31, _e32, _e33, _e34, _e35, _e36, _e37, _e38, _e39, _e40, _e41);
}
