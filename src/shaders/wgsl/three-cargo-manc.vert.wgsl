// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-manc" (vert, GLSL sha256 a97794a4b995).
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
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(3) member: vec2<f32>,
    @location(4) member_1: vec2<f32>,
    @location(5) member_2: vec2<f32>,
    @location(6) member_3: vec4<f32>,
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
var<private> vAoMapUv: vec2<f32>;
var<private> vNormalMapUv: vec2<f32>;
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

    let _e24 = unnamed.mapTransform;
    let _e25 = uv_1;
    vMapUv = (_e24 * vec3<f32>(_e25.x, _e25.y, 1f)).xy;
    let _e32 = unnamed.aoMapTransform;
    let _e33 = uv_1;
    vAoMapUv = (_e32 * vec3<f32>(_e33.x, _e33.y, 1f)).xy;
    let _e40 = unnamed.normalMapTransform;
    let _e41 = uv_1;
    vNormalMapUv = (_e40 * vec3<f32>(_e41.x, _e41.y, 1f)).xy;
    vColor = vec4<f32>(1f, 1f, 1f, 1f);
    let _e47 = color_1;
    let _e48 = vColor;
    let _e50 = (_e48.xyz * _e47);
    vColor[0u] = _e50.x;
    vColor[1u] = _e50.y;
    vColor[2u] = _e50.z;
    let _e57 = normal_1;
    objectNormal = _e57;
    let _e59 = unnamed.modelMatrix;
    let _e67 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e59[0].xyz, _e59[1].xyz, _e59[2].xyz) * _e67));
    let _e70 = objectNormal;
    transformedNormal = _e70;
    let _e72 = unnamed.normalMatrix;
    let _e73 = transformedNormal;
    transformedNormal = (_e72 * _e73);
    let _e75 = transformedNormal;
    vNormal = normalize(_e75);
    let _e77 = position_1;
    transformed = _e77;
    let _e79 = unnamed.modelMatrix;
    let _e80 = transformed;
    vSceneWorld = (_e79 * vec4<f32>(_e80.x, _e80.y, _e80.z, 1f)).xyz;
    let _e87 = transformed;
    mvPosition = vec4<f32>(_e87.x, _e87.y, _e87.z, 1f);
    let _e93 = unnamed.modelViewMatrix;
    let _e94 = mvPosition;
    mvPosition = (_e93 * _e94);
    let _e97 = unnamed.projectionMatrix;
    let _e98 = mvPosition;
    unnamed_1.gl_Position = (_e97 * _e98);
    let _e101 = mvPosition;
    vViewPosition = -(_e101.xyz);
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
    let _e25 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e25);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e27 = vMapUv;
    let _e28 = vAoMapUv;
    let _e29 = vNormalMapUv;
    let _e30 = vColor;
    let _e31 = vSceneNormal;
    let _e32 = vNormal;
    let _e33 = vSceneWorld;
    let _e34 = unnamed_1.gl_Position;
    let _e35 = vViewPosition;
    return VertexOutput(_e27, _e28, _e29, _e30, _e31, _e32, _e33, _e34, _e35);
}
