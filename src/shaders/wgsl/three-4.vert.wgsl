// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-4" (vert, GLSL sha256 ceaafd7111f2).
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
    @location(4) member: vec4<f32>,
    @location(3) member_1: vec3<f32>,
    @location(5) member_2: vec3<f32>,
    @location(1) member_3: vec2<f32>,
    @location(2) member_4: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_5: vec3<f32>,
}

var<private> vColor: vec4<f32>;
var<private> color_1: vec3<f32>;
var<private> normal_1: vec3<f32>;
var<private> vSceneNormal: vec3<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vNormal: vec3<f32>;
var<private> position_1: vec3<f32>;
var<private> campMetres: vec2<f32>;
var<private> uv_1: vec2<f32>;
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

    vColor = vec4<f32>(1f, 1f, 1f, 1f);
    let _e21 = color_1;
    let _e22 = vColor;
    let _e24 = (_e22.xyz * _e21);
    vColor[0u] = _e24.x;
    vColor[1u] = _e24.y;
    vColor[2u] = _e24.z;
    let _e31 = normal_1;
    objectNormal = _e31;
    let _e33 = unnamed.modelMatrix;
    let _e41 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e33[0].xyz, _e33[1].xyz, _e33[2].xyz) * _e41));
    let _e44 = objectNormal;
    transformedNormal = _e44;
    let _e46 = unnamed.normalMatrix;
    let _e47 = transformedNormal;
    transformedNormal = (_e46 * _e47);
    let _e49 = transformedNormal;
    vNormal = normalize(_e49);
    let _e51 = position_1;
    transformed = _e51;
    let _e52 = uv_1;
    campMetres = _e52;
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
fn main(@location(3) color: vec3<f32>, @location(1) normal: vec3<f32>, @location(0) position: vec3<f32>, @location(2) uv: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    color_1 = color;
    normal_1 = normal;
    position_1 = position;
    uv_1 = uv;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e23 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e23);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e25 = vColor;
    let _e26 = vSceneNormal;
    let _e27 = vNormal;
    let _e28 = campMetres;
    let _e29 = vSceneWorld;
    let _e30 = unnamed_1.gl_Position;
    let _e31 = vViewPosition;
    return VertexOutput(_e25, _e26, _e27, _e28, _e29, _e30, _e31);
}
