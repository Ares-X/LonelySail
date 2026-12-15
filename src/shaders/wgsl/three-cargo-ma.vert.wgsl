// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-ma" (vert, GLSL sha256 d27fbd52bf7c).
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
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(3) member: vec2<f32>,
    @location(4) member_1: vec2<f32>,
    @location(2) member_2: vec3<f32>,
    @location(5) member_3: vec3<f32>,
    @location(1) member_4: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_5: vec3<f32>,
}

var<private> vMapUv: vec2<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> uv_1: vec2<f32>;
var<private> vAoMapUv: vec2<f32>;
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

    let _e17 = unnamed.mapTransform;
    let _e18 = uv_1;
    vMapUv = (_e17 * vec3<f32>(_e18.x, _e18.y, 1f)).xy;
    let _e25 = unnamed.aoMapTransform;
    let _e26 = uv_1;
    vAoMapUv = (_e25 * vec3<f32>(_e26.x, _e26.y, 1f)).xy;
    let _e32 = normal_1;
    objectNormal = _e32;
    let _e34 = unnamed.modelMatrix;
    let _e42 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e34[0].xyz, _e34[1].xyz, _e34[2].xyz) * _e42));
    let _e45 = objectNormal;
    transformedNormal = _e45;
    let _e47 = unnamed.normalMatrix;
    let _e48 = transformedNormal;
    transformedNormal = (_e47 * _e48);
    let _e50 = transformedNormal;
    vNormal = normalize(_e50);
    let _e52 = position_1;
    transformed = _e52;
    let _e54 = unnamed.modelMatrix;
    let _e55 = transformed;
    vSceneWorld = (_e54 * vec4<f32>(_e55.x, _e55.y, _e55.z, 1f)).xyz;
    let _e62 = transformed;
    mvPosition = vec4<f32>(_e62.x, _e62.y, _e62.z, 1f);
    let _e68 = unnamed.modelViewMatrix;
    let _e69 = mvPosition;
    mvPosition = (_e68 * _e69);
    let _e72 = unnamed.projectionMatrix;
    let _e73 = mvPosition;
    unnamed_1.gl_Position = (_e72 * _e73);
    let _e76 = mvPosition;
    vViewPosition = -(_e76.xyz);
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
    let _e21 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e21);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e23 = vMapUv;
    let _e24 = vAoMapUv;
    let _e25 = vSceneNormal;
    let _e26 = vNormal;
    let _e27 = vSceneWorld;
    let _e28 = unnamed_1.gl_Position;
    let _e29 = vViewPosition;
    return VertexOutput(_e23, _e24, _e25, _e26, _e27, _e28, _e29);
}
