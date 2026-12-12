// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-mnrx" (vert, GLSL sha256 c2c7ddbf762d).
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
    @location(2) member_4: vec3<f32>,
    @location(7) member_5: vec3<f32>,
    @location(1) member_6: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_7: vec3<f32>,
}

var<private> vMapUv: vec2<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> uv_1: vec2<f32>;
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

    let _e19 = unnamed.mapTransform;
    let _e20 = uv_1;
    vMapUv = (_e19 * vec3<f32>(_e20.x, _e20.y, 1f)).xy;
    let _e27 = unnamed.normalMapTransform;
    let _e28 = uv_1;
    vNormalMapUv = (_e27 * vec3<f32>(_e28.x, _e28.y, 1f)).xy;
    let _e35 = unnamed.metalnessMapTransform;
    let _e36 = uv_1;
    vMetalnessMapUv = (_e35 * vec3<f32>(_e36.x, _e36.y, 1f)).xy;
    let _e43 = unnamed.roughnessMapTransform;
    let _e44 = uv_1;
    vRoughnessMapUv = (_e43 * vec3<f32>(_e44.x, _e44.y, 1f)).xy;
    let _e50 = normal_1;
    objectNormal = _e50;
    let _e52 = unnamed.modelMatrix;
    let _e60 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e52[0].xyz, _e52[1].xyz, _e52[2].xyz) * _e60));
    let _e63 = objectNormal;
    transformedNormal = _e63;
    let _e65 = unnamed.normalMatrix;
    let _e66 = transformedNormal;
    transformedNormal = (_e65 * _e66);
    let _e68 = transformedNormal;
    vNormal = normalize(_e68);
    let _e70 = position_1;
    transformed = _e70;
    let _e72 = unnamed.modelMatrix;
    let _e73 = transformed;
    vSceneWorld = (_e72 * vec4<f32>(_e73.x, _e73.y, _e73.z, 1f)).xyz;
    let _e80 = transformed;
    mvPosition = vec4<f32>(_e80.x, _e80.y, _e80.z, 1f);
    let _e86 = unnamed.modelViewMatrix;
    let _e87 = mvPosition;
    mvPosition = (_e86 * _e87);
    let _e90 = unnamed.projectionMatrix;
    let _e91 = mvPosition;
    unnamed_1.gl_Position = (_e90 * _e91);
    let _e94 = mvPosition;
    vViewPosition = -(_e94.xyz);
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
    let _e23 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e23);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e25 = vMapUv;
    let _e26 = vNormalMapUv;
    let _e27 = vMetalnessMapUv;
    let _e28 = vRoughnessMapUv;
    let _e29 = vSceneNormal;
    let _e30 = vNormal;
    let _e31 = vSceneWorld;
    let _e32 = unnamed_1.gl_Position;
    let _e33 = vViewPosition;
    return VertexOutput(_e25, _e26, _e27, _e28, _e29, _e30, _e31, _e32, _e33);
}
