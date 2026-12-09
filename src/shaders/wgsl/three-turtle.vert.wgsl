// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-turtle" (vert, GLSL sha256 f40018143426).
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
    bindMatrix: mat4x4<f32>,
    bindMatrixInverse: mat4x4<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(4) member: vec2<f32>,
    @location(5) member_1: vec2<f32>,
    @location(6) member_2: vec2<f32>,
    @location(7) member_3: vec2<f32>,
    @location(2) member_4: vec3<f32>,
    @location(8) member_5: vec3<f32>,
    @location(1) member_6: vec3<f32>,
    @location(3) member_7: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_8: vec3<f32>,
}

@group(0) @binding(1) 
var boneTexture_image: texture_2d<f32>;
var<private> vMapUv: vec2<f32>;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> uv_1: vec2<f32>;
var<private> vNormalMapUv: vec2<f32>;
var<private> vMetalnessMapUv: vec2<f32>;
var<private> vRoughnessMapUv: vec2<f32>;
var<private> normal_1: vec3<f32>;
var<private> vSceneNormal: vec3<f32>;
var<private> skinIndex_1: vec4<f32>;
var<private> skinWeight_1: vec4<f32>;
var<private> vNormal: vec3<f32>;
var<private> position_1: vec3<f32>;
var<private> vSceneWorld: vec3<f32>;
var<private> turtlePosition: vec3<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vViewPosition: vec3<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn getBoneMatrix_u0028_f1_u003b(i: f32) -> mat4x4<f32> {
    var size: i32;
    var j: i32;
    var x: i32;
    var y: i32;
    var v1_: vec4<f32>;
    var v2_: vec4<f32>;
    var v3_: vec4<f32>;
    var v4_: vec4<f32>;

    let _e15 = textureDimensions(boneTexture_image, 0i);
    size = vec2<i32>(_e15).x;
    j = (i32(i) * 4i);
    let _e20 = j;
    let _e21 = size;
    x = (_e20 - (i32(floor((f32(_e20) / f32(_e21)))) * _e21));
    let _e29 = j;
    let _e30 = size;
    y = (_e29 / _e30);
    let _e32 = x;
    let _e33 = y;
    let _e35 = textureLoad(boneTexture_image, vec2<i32>(_e32, _e33), 0i);
    v1_ = _e35;
    let _e36 = x;
    let _e38 = y;
    let _e40 = textureLoad(boneTexture_image, vec2<i32>((_e36 + 1i), _e38), 0i);
    v2_ = _e40;
    let _e41 = x;
    let _e43 = y;
    let _e45 = textureLoad(boneTexture_image, vec2<i32>((_e41 + 2i), _e43), 0i);
    v3_ = _e45;
    let _e46 = x;
    let _e48 = y;
    let _e50 = textureLoad(boneTexture_image, vec2<i32>((_e46 + 3i), _e48), 0i);
    v4_ = _e50;
    let _e51 = v1_;
    let _e52 = v2_;
    let _e53 = v3_;
    let _e54 = v4_;
    return mat4x4<f32>(vec4<f32>(_e51.x, _e51.y, _e51.z, _e51.w), vec4<f32>(_e52.x, _e52.y, _e52.z, _e52.w), vec4<f32>(_e53.x, _e53.y, _e53.z, _e53.w), vec4<f32>(_e54.x, _e54.y, _e54.z, _e54.w));
}

fn main_1() {
    var objectNormal: vec3<f32>;
    var boneMatX: mat4x4<f32>;
    var boneMatY: mat4x4<f32>;
    var boneMatZ: mat4x4<f32>;
    var boneMatW: mat4x4<f32>;
    var skinMatrix: mat4x4<f32>;
    var transformedNormal: vec3<f32>;
    var transformed: vec3<f32>;
    var skinVertex: vec4<f32>;
    var skinned: vec4<f32>;
    var mvPosition: vec4<f32>;

    let _e36 = unnamed.mapTransform;
    let _e37 = uv_1;
    vMapUv = (_e36 * vec3<f32>(_e37.x, _e37.y, 1f)).xy;
    let _e44 = unnamed.normalMapTransform;
    let _e45 = uv_1;
    vNormalMapUv = (_e44 * vec3<f32>(_e45.x, _e45.y, 1f)).xy;
    let _e52 = unnamed.metalnessMapTransform;
    let _e53 = uv_1;
    vMetalnessMapUv = (_e52 * vec3<f32>(_e53.x, _e53.y, 1f)).xy;
    let _e60 = unnamed.roughnessMapTransform;
    let _e61 = uv_1;
    vRoughnessMapUv = (_e60 * vec3<f32>(_e61.x, _e61.y, 1f)).xy;
    let _e67 = normal_1;
    objectNormal = _e67;
    let _e69 = unnamed.modelMatrix;
    let _e77 = objectNormal;
    vSceneNormal = normalize((mat3x3<f32>(_e69[0].xyz, _e69[1].xyz, _e69[2].xyz) * _e77));
    let _e81 = skinIndex_1[0u];
    let _e82 = getBoneMatrix_u0028_f1_u003b(_e81);
    boneMatX = _e82;
    let _e84 = skinIndex_1[1u];
    let _e85 = getBoneMatrix_u0028_f1_u003b(_e84);
    boneMatY = _e85;
    let _e87 = skinIndex_1[2u];
    let _e88 = getBoneMatrix_u0028_f1_u003b(_e87);
    boneMatZ = _e88;
    let _e90 = skinIndex_1[3u];
    let _e91 = getBoneMatrix_u0028_f1_u003b(_e90);
    boneMatW = _e91;
    skinMatrix = mat4x4<f32>(vec4<f32>(0f, 0f, 0f, 0f), vec4<f32>(0f, 0f, 0f, 0f), vec4<f32>(0f, 0f, 0f, 0f), vec4<f32>(0f, 0f, 0f, 0f));
    let _e93 = skinWeight_1[0u];
    let _e94 = boneMatX;
    let _e95 = (_e94 * _e93);
    let _e96 = skinMatrix;
    skinMatrix = mat4x4<f32>((_e96[0] + _e95[0]), (_e96[1] + _e95[1]), (_e96[2] + _e95[2]), (_e96[3] + _e95[3]));
    let _e111 = skinWeight_1[1u];
    let _e112 = boneMatY;
    let _e113 = (_e112 * _e111);
    let _e114 = skinMatrix;
    skinMatrix = mat4x4<f32>((_e114[0] + _e113[0]), (_e114[1] + _e113[1]), (_e114[2] + _e113[2]), (_e114[3] + _e113[3]));
    let _e129 = skinWeight_1[2u];
    let _e130 = boneMatZ;
    let _e131 = (_e130 * _e129);
    let _e132 = skinMatrix;
    skinMatrix = mat4x4<f32>((_e132[0] + _e131[0]), (_e132[1] + _e131[1]), (_e132[2] + _e131[2]), (_e132[3] + _e131[3]));
    let _e147 = skinWeight_1[3u];
    let _e148 = boneMatW;
    let _e149 = (_e148 * _e147);
    let _e150 = skinMatrix;
    skinMatrix = mat4x4<f32>((_e150[0] + _e149[0]), (_e150[1] + _e149[1]), (_e150[2] + _e149[2]), (_e150[3] + _e149[3]));
    let _e165 = unnamed.bindMatrixInverse;
    let _e166 = skinMatrix;
    let _e169 = unnamed.bindMatrix;
    skinMatrix = ((_e165 * _e166) * _e169);
    let _e171 = skinMatrix;
    let _e172 = objectNormal;
    objectNormal = (_e171 * vec4<f32>(_e172.x, _e172.y, _e172.z, 0f)).xyz;
    let _e179 = objectNormal;
    transformedNormal = _e179;
    let _e181 = unnamed.normalMatrix;
    let _e182 = transformedNormal;
    transformedNormal = (_e181 * _e182);
    let _e184 = transformedNormal;
    vNormal = normalize(_e184);
    let _e186 = position_1;
    transformed = _e186;
    let _e188 = unnamed.modelMatrix;
    let _e189 = transformed;
    vSceneWorld = (_e188 * vec4<f32>(_e189.x, _e189.y, _e189.z, 1f)).xyz;
    let _e197 = unnamed.bindMatrix;
    let _e198 = transformed;
    skinVertex = (_e197 * vec4<f32>(_e198.x, _e198.y, _e198.z, 1f));
    skinned = vec4<f32>(0f, 0f, 0f, 0f);
    let _e204 = boneMatX;
    let _e205 = skinVertex;
    let _e208 = skinWeight_1[0u];
    let _e210 = skinned;
    skinned = (_e210 + ((_e204 * _e205) * _e208));
    let _e212 = boneMatY;
    let _e213 = skinVertex;
    let _e216 = skinWeight_1[1u];
    let _e218 = skinned;
    skinned = (_e218 + ((_e212 * _e213) * _e216));
    let _e220 = boneMatZ;
    let _e221 = skinVertex;
    let _e224 = skinWeight_1[2u];
    let _e226 = skinned;
    skinned = (_e226 + ((_e220 * _e221) * _e224));
    let _e228 = boneMatW;
    let _e229 = skinVertex;
    let _e232 = skinWeight_1[3u];
    let _e234 = skinned;
    skinned = (_e234 + ((_e228 * _e229) * _e232));
    let _e237 = unnamed.bindMatrixInverse;
    let _e238 = skinned;
    transformed = (_e237 * _e238).xyz;
    let _e242 = unnamed.modelMatrix;
    let _e243 = transformed;
    turtlePosition = (_e242 * vec4<f32>(_e243.x, _e243.y, _e243.z, 1f)).xyz;
    let _e250 = transformed;
    mvPosition = vec4<f32>(_e250.x, _e250.y, _e250.z, 1f);
    let _e256 = unnamed.modelViewMatrix;
    let _e257 = mvPosition;
    mvPosition = (_e256 * _e257);
    let _e260 = unnamed.projectionMatrix;
    let _e261 = mvPosition;
    unnamed_1.gl_Position = (_e260 * _e261);
    let _e264 = mvPosition;
    vViewPosition = -(_e264.xyz);
    return;
}

@vertex 
fn main(@location(2) uv: vec2<f32>, @location(1) normal: vec3<f32>, @location(3) skinIndex: vec4<f32>, @location(4) skinWeight: vec4<f32>, @location(0) position: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    uv_1 = uv;
    normal_1 = normal;
    skinIndex_1 = skinIndex;
    skinWeight_1 = skinWeight;
    position_1 = position;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e28 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e28);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e30 = vMapUv;
    let _e31 = vNormalMapUv;
    let _e32 = vMetalnessMapUv;
    let _e33 = vRoughnessMapUv;
    let _e34 = vSceneNormal;
    let _e35 = vNormal;
    let _e36 = vSceneWorld;
    let _e37 = turtlePosition;
    let _e38 = unnamed_1.gl_Position;
    let _e39 = vViewPosition;
    return VertexOutput(_e30, _e31, _e32, _e33, _e34, _e35, _e36, _e37, _e38, _e39);
}
