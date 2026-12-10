// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "reef swimmers" (vert, GLSL sha256 7c079f53340b).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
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

fn main_1() {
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
    var local: vec2<f32>;
    var tip: f32;
    var distal: f32;
    var head: f32;
    var turn: f32;
    var cs: f32;
    var sn: f32;
    var twist: mat2x2<f32>;
    var phi_60_: bool;

    let _e71 = p_1;
    skin = _e71;
    let _e72 = n_1;
    normal = _e72;
    let _e75 = unnamed.uSpineWater[0u];
    let _e77 = p_1[2u];
    let _e83 = unnamed.uSpineWater[1u];
    let _e85 = p_1[2u];
    waterFit = ((_e75 * smoothstep(0f, 1.38f, -(_e77))) + (_e83 * smoothstep(0f, 0.6f, _e85)));
    let _e89 = material_1;
    let _e90 = (_e89 == 2f);
    phi_60_ = _e90;
    if !(_e90) {
        let _e92 = material_1;
        phi_60_ = (_e92 >= 4f);
    }
    let _e95 = phi_60_;
    if _e95 {
        let _e97 = p_1[0u];
        side = sign(_e97);
        let _e101 = unnamed.uStroke[0u];
        let _e103 = side;
        paddle = sin(((_e101 * 0.68f) + (1.65f * _e103)));
        let _e107 = side;
        let _e110 = unnamed.uLiftArm[2u];
        presented = step(0.5f, (_e107 * _e110));
        let _e113 = presented;
        let _e116 = unnamed.uLiftArm[1u];
        hand = (_e113 * _e116);
        let _e118 = presented;
        let _e121 = unnamed.uLiftArm[0u];
        elbow = (_e118 * _e121);
        let _e124 = p_1[0u];
        reach = smoothstep(0.48f, 1.72f, abs(_e124));
        let _e127 = reach;
        let _e128 = paddle;
        let _e132 = hand;
        sweep = ((_e127 * (0.42f + (0.09f * _e128))) * (1f - _e132));
        let _e135 = side;
        let _e136 = sweep;
        let _e139 = skin[0u];
        skin[0u] = (_e139 - (_e135 * _e136));
        let _e142 = reach;
        let _e143 = paddle;
        let _e147 = hand;
        let _e150 = elbow;
        let _e155 = skin[1u];
        skin[1u] = (_e155 + (((_e142 * (-0.48f + (0.09f * _e143))) * (1f - _e147)) - (0.045f * (1f - _e150))));
        let _e158 = reach;
        let _e159 = paddle;
        let _e161 = hand;
        let _e166 = unnamed.uStroke[0u];
        let _e170 = hand;
        let _e175 = skin[2u];
        skin[2u] = (_e175 + (_e158 * (((0.48f * _e159) * (1f - _e161)) + ((0.09f * cos((_e166 * 0.49f))) * _e170))));
        let _e178 = side;
        let _e180 = reach;
        let _e183 = skin[0u];
        skin[0u] = (_e183 - ((_e178 * 0.26f) * _e180));
        let _e186 = reach;
        let _e189 = skin[2u];
        skin[2u] = (_e189 + (0.24f * _e186));
        let _e192 = side;
        if (_e192 > 0f) {
            let _e195 = unnamed.uHandWater;
            local = _e195.xy;
        } else {
            let _e198 = unnamed.uHandWater;
            local = _e198.zw;
        }
        let _e200 = local;
        heights = _e200;
        let _e201 = waterFit;
        let _e203 = heights[0u];
        let _e205 = heights[1u];
        let _e207 = p_1[0u];
        let _e212 = p_1[0u];
        waterFit = mix(_e201, mix(_e203, _e205, smoothstep(1.12f, 1.97f, abs(_e207))), smoothstep(0.45f, 1.14f, abs(_e212)));
        let _e216 = material_1;
        if (_e216 == 5f) {
            let _e219 = p_1[0u];
            tip = smoothstep(1.46f, 1.98f, abs(_e219));
            let _e222 = tip;
            let _e226 = unnamed.uStroke[0u];
            let _e229 = p_1[2u];
            let _e235 = skin[1u];
            skin[1u] = (_e235 + ((_e222 * 0.034f) * cos(((_e226 * 0.56f) + (3.1f * _e229)))));
            let _e239 = p_1[0u];
            distal = max(0f, (abs(_e239) - 1.17f));
            let _e243 = distal;
            let _e246 = skin[2u];
            skin[2u] = (_e246 - (0.54f * _e243));
            let _e249 = side;
            let _e251 = distal;
            let _e254 = skin[0u];
            skin[0u] = (_e254 - ((_e249 * 0.28f) * _e251));
        }
    } else {
        let _e257 = material_1;
        if (_e257 == 3f) {
            let _e260 = p_1[0u];
            let _e265 = unnamed.uStroke[0u];
            let _e272 = p_1[1u];
            let _e277 = skin[0u];
            skin[0u] = (_e277 + (((sign(_e260) * 0.021f) * (0.5f + (0.5f * sin((_e265 * 0.49f))))) * sin((6.3f * _e272))));
        }
        let _e281 = p_1[2u];
        head = smoothstep(-0.57f, 0.05f, _e281);
        let _e283 = head;
        let _e286 = unnamed.uStroke[1u];
        turn = (_e283 * _e286);
        let _e288 = turn;
        cs = cos(_e288);
        let _e290 = turn;
        sn = sin(_e290);
        let _e292 = cs;
        let _e293 = sn;
        let _e295 = sn;
        let _e296 = cs;
        twist = mat2x2<f32>(vec2<f32>(_e292, -(_e293)), vec2<f32>(_e295, _e296));
        let _e300 = twist;
        let _e301 = skin;
        let _e305 = ((_e300 * (_e301.xz + vec2<f32>(0f, 0.26f))) - vec2<f32>(0f, 0.26f));
        skin[0u] = _e305.x;
        skin[2u] = _e305.y;
        let _e310 = twist;
        let _e311 = normal;
        let _e313 = (_e310 * _e311.xz);
        normal[0u] = _e313.x;
        normal[2u] = _e313.y;
        let _e318 = head;
        let _e321 = unnamed.uStroke[1u];
        let _e327 = skin[1u];
        skin[1u] = (_e327 + (_e318 * (0.052f + (0.034f * abs(_e321)))));
    }
    let _e330 = p_1;
    vLocal = _e330;
    let _e332 = unnamed.uModel;
    let _e333 = skin;
    vP = (_e332 * vec4<f32>(_e333.x, _e333.y, _e333.z, 1f)).xyz;
    let _e340 = waterFit;
    let _e342 = vP[1u];
    vP[1u] = (_e342 + _e340);
    let _e346 = unnamed.uModel;
    let _e354 = normal;
    vN = (mat3x3<f32>(_e346[0].xyz, _e346[1].xyz, _e346[2].xyz) * _e354);
    let _e356 = col_1;
    vC = _e356;
    let _e357 = material_1;
    vMat = _e357;
    let _e359 = unnamed.uVP;
    let _e360 = vP;
    unnamed_1.gl_Position = (_e359 * vec4<f32>(_e360.x, _e360.y, _e360.z, 1f));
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
    main_1();
    let _e22 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e22);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e24 = vLocal;
    let _e25 = vP;
    let _e26 = vN;
    let _e27 = vC;
    let _e28 = vMat;
    let _e29 = unnamed_1.gl_Position;
    return VertexOutput(_e24, _e25, _e26, _e27, _e28, _e29);
}
