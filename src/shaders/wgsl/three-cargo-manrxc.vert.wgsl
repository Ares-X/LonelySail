// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-manrxc" (vert, GLSL sha256 49969e65d616).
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
    @location(8) member_5: vec4<f32>,
    @location(2) member_6: vec3<f32>,
    @location(9) member_7: vec3<f32>,
    @location(1) member_8: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_9: vec3<f32>,
}

var<private> vMapUv: vec2<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> uv_1: vec2<f32>;
var<private> vAoMapUv: vec2<f32>;
var<private> vNormalMapUv: vec2<f32>;
var<private> vMetalnessMapUv: vec2<f32>;
var<private> vRoughnessMapUv: vec2<f32>;
var<private> vColor: vec4<f32>;
var<private> color_1: vec3<f32>;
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

    let _e26 = unnamed.mapTransform;
    let _e27 = uv_1;
    vMapUv = (_e26 * vec3<f32>(_e27.x, _e27.y, 1f)).xy;
    let _e34 = unnamed.aoMapTransform;
    let _e35 = uv_1;
    vAoMapUv = (_e34 * vec3<f32>(_e35.x, _e35.y, 1f)).xy;
    let _e42 = unnamed.normalMapTransform;
    let _e43 = uv_1;
    vNormalMapUv = (_e42 * vec3<f32>(_e43.x, _e43.y, 1f)).xy;
    let _e50 = unnamed.metalnessMapTransform;
    let _e51 = uv_1;
    vMetalnessMapUv = (_e50 * vec3<f32>(_e51.x, _e51.y, 1f)).xy;
    let _e58 = unnamed.roughnessMapTransform;
    let _e59 = uv_1;
    vRoughnessMapUv = (_e58 * vec3<f32>(_e59.x, _e59.y, 1f)).xy;
    vColor = vec4<f32>(1f, 1f, 1f, 1f);
    let _e65 = color_1;
    let _e66 = vColor;
    let _e68 = (_e66.xyz * _e65);
    vColor[0u] = _e68.x;
    vColor[1u] = _e68.y;
    vColor[2u] = _e68.z;
    let _e75 = normal_1;
    objectNormal = _e75;
    let _e77 = unnamed.modelMatrix;
    let _e85 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e77[0].xyz, _e77[1].xyz, _e77[2].xyz) * _e85));
    let _e88 = objectNormal;
    transformedNormal = _e88;
    let _e90 = unnamed.normalMatrix;
    let _e91 = transformedNormal;
    transformedNormal = (_e90 * _e91);
    let _e93 = transformedNormal;
    vNormal = normalize(_e93);
    let _e95 = position_1;
    transformed = _e95;
    let _e97 = unnamed.modelMatrix;
    let _e98 = transformed;
    vSceneWorld = (_e97 * vec4<f32>(_e98.x, _e98.y, _e98.z, 1f)).xyz;
    let _e105 = transformed;
    mvPosition = vec4<f32>(_e105.x, _e105.y, _e105.z, 1f);
    let _e111 = unnamed.modelViewMatrix;
    let _e112 = mvPosition;
    mvPosition = (_e111 * _e112);
    let _e115 = unnamed.projectionMatrix;
    let _e116 = mvPosition;
    unnamed_1.gl_Position = (_e115 * _e116);
    let _e119 = mvPosition;
    vViewPosition = -(_e119.xyz);
    return;
}

@vertex 
fn main(@location(2) uv: vec2<f32>, @location(3) color: vec3<f32>, @location(1) normal: vec3<f32>, @location(0) position: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    uv_1 = uv;
    color_1 = color;
    normal_1 = normal;
    position_1 = position;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e27 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e27);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e29 = vMapUv;
    let _e30 = vAoMapUv;
    let _e31 = vNormalMapUv;
    let _e32 = vMetalnessMapUv;
    let _e33 = vRoughnessMapUv;
    let _e34 = vColor;
    let _e35 = vSceneNormal;
    let _e36 = vNormal;
    let _e37 = vSceneWorld;
    let _e38 = unnamed_1.gl_Position;
    let _e39 = vViewPosition;
    return VertexOutput(_e29, _e30, _e31, _e32, _e33, _e34, _e35, _e36, _e37, _e38, _e39);
}
