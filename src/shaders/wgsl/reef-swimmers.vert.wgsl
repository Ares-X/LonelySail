// Hand-maintained reef-swimmers.vert (frozen WebGL2 source 5d56a38).
// Pose the arms and spine against separate samples of the local sea surface.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uStroke: vec2<f32>,
    uSpineWater: vec2<f32>,
    uLiftArm: vec3<f32>,
    uHandWater: vec4<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(3) member: vec3<f32>,
    @location(0) member_1: vec3<f32>,
    @location(1) member_2: vec3<f32>,
    @location(2) member_3: vec3<f32>,
    @location(4) @interpolate(flat) member_4: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

var<private> p_1: vec3<f32>;
var<private> n_1: vec3<f32>;
@group(0) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> material_1: f32;
var<private> vLocal: vec3<f32>;
var<private> vP: vec3<f32>;
var<private> vN: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> col_1: vec3<f32>;
var<private> vMat: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn poseSwimmer() {
    var skin: vec3<f32>;
    var normal: vec3<f32>;
    var waterFit: f32;
    var side: f32;
    var paddle: f32;
    var presented: f32;
    var hand: f32;
    var elbow: f32;
    var reach: f32;
    var sweep: f32;
    var heights: vec2<f32>;
    var handHeights: vec2<f32>;
    var tip: f32;
    var distal: f32;
    var head: f32;
    var turn: f32;
    var cs: f32;
    var sn: f32;
    var twist: mat2x2<f32>;
    var isArmMaterial: bool;

    skin = p_1;
    normal = n_1;
    // Fit the spine first; sample the reaching hand and forearm separately.
    waterFit = unnamed.uSpineWater[0u] * smoothstep(0f, 1.38f, -p_1[2u]) + unnamed.uSpineWater[1u] * smoothstep(0f, 0.6f, p_1[2u]);
    let isPaddlingArm = material_1 == 2f;
    isArmMaterial = isPaddlingArm;
    if !isPaddlingArm {
        isArmMaterial = material_1 >= 4f;
    }
    if isArmMaterial {
        side = sign(p_1[0u]);
        paddle = sin(unnamed.uStroke[0u] * 0.68f + 1.65f * side);
        presented = step(0.5f, side * unnamed.uLiftArm[2u]);
        hand = presented * unnamed.uLiftArm[1u];
        elbow = presented * unnamed.uLiftArm[0u];
        reach = smoothstep(0.48f, 1.72f, abs(p_1[0u]));
        sweep = reach * (0.42f + 0.09f * paddle) * (1f - hand);
        skin[0u] = skin[0u] - side * sweep;
        skin[1u] = skin[1u] + (reach * (-0.48f + 0.09f * paddle) * (1f - hand) - 0.045f * (1f - elbow));
        skin[2u] = skin[2u] + reach * (0.48f * paddle * (1f - hand) + 0.09f * cos(unnamed.uStroke[0u] * 0.49f) * hand);
        skin[0u] = skin[0u] - side * 0.26f * reach;
        skin[2u] = skin[2u] + 0.24f * reach;
        if side > 0f {
            handHeights = unnamed.uHandWater.xy;
        } else {
            handHeights = unnamed.uHandWater.zw;
        }
        heights = handHeights;
        waterFit = mix(waterFit, mix(heights[0u], heights[1u], smoothstep(1.12f, 1.97f, abs(p_1[0u]))), smoothstep(0.45f, 1.14f, abs(p_1[0u])));
        if material_1 == 5f {
            tip = smoothstep(1.46f, 1.98f, abs(p_1[0u]));
            skin[1u] = skin[1u] + tip * 0.034f * cos(unnamed.uStroke[0u] * 0.56f + 3.1f * p_1[2u]);
            distal = max(0f, abs(p_1[0u]) - 1.17f);
            skin[2u] = skin[2u] - 0.54f * distal;
            skin[0u] = skin[0u] - side * 0.28f * distal;
        }
    } else {
        if material_1 == 3f {
            skin[0u] = skin[0u] + sign(p_1[0u]) * 0.021f * (0.5f + 0.5f * sin(unnamed.uStroke[0u] * 0.49f)) * sin(6.3f * p_1[1u]);
        }
        head = smoothstep(-0.57f, 0.05f, p_1[2u]);
        turn = head * unnamed.uStroke[1u];
        cs = cos(turn);
        sn = sin(turn);
        twist = mat2x2<f32>(vec2<f32>(cs, -sn), vec2<f32>(sn, cs));
        let headTurnPosition = twist * (skin.xz + vec2<f32>(0f, 0.26f)) - vec2<f32>(0f, 0.26f);
        skin[0u] = headTurnPosition.x;
        skin[2u] = headTurnPosition.y;
        let turnedHeadNormal = twist * normal.xz;
        normal[0u] = turnedHeadNormal.x;
        normal[2u] = turnedHeadNormal.y;
        skin[1u] = skin[1u] + head * (0.052f + 0.034f * abs(unnamed.uStroke[1u]));
    }
    vLocal = p_1;
    let modelSample = unnamed.uModel;
    let skinInput = skin;
    vP = (modelSample * vec4<f32>(skinInput.x, skinInput.y, skinInput.z, 1f)).xyz;
    vP[1u] = vP[1u] + waterFit;
    let modelSample2 = unnamed.uModel;
    vN = mat3x3<f32>(modelSample2[0].xyz, modelSample2[1].xyz, modelSample2[2].xyz) * normal;
    vC = col_1;
    vMat = material_1;
    let projection = unnamed.uVP;
    let vPInput = vP;
    unnamed_1.gl_Position = projection * vec4<f32>(vPInput.x, vPInput.y, vPInput.z, 1f);
    return;
}

@vertex
fn main(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(3) material: f32, @location(2) col: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    p_1 = p;
    n_1 = n;
    material_1 = material;
    col_1 = col;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    poseSwimmer();
    unnamed_1.gl_Position.y = -unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(vLocal, vP, vN, vC, vMat, unnamed_1.gl_Position);
}
