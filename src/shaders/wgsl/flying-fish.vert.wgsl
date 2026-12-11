// Hand-maintained flying fish vert stage. Frozen GLSL 67009767d42f (5d56a38).
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
}

struct VertexOutput {
    @location(0) member: vec3<f32>,
    @location(1) member_1: vec3<f32>,
    @location(2) member_2: vec3<f32>,
    @location(3) member_3: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

var<private> aForward_1: vec4<f32>;
var<private> aBank_1: vec4<f32>;
var<private> aP_1: vec3<f32>;
var<private> aN_1: vec3<f32>;
var<private> aFin_1: f32;
var<private> vP: vec3<f32>;
var<private> aPose_1: vec4<f32>;
var<private> vN: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> aC_1: vec3<f32>;
var<private> vFin: f32;
var<private> unnamed: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
@group(0) @binding(0)
var<uniform> unnamed_1: gl_DefaultUniformBlock;
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

// Fold the outside fin as the school banks. The reflection consumes the same world-space pose.
fn poseFlyingFish() {
    var forwardDirection: vec3<f32>;
    var side: vec3<f32>;
    var up: vec3<f32>;
    var axes: mat3x3<f32>;
    var p: vec3<f32>;
    var normal: vec3<f32>;
    var finSpan: f32;
    var tip: f32;
    var bendOuterFin: bool;
    forwardDirection = aForward_1.xyz;
    side = normalize(vec3<f32>(forwardDirection[2u], 0f, - (forwardDirection[0u])));
    up = cross(forwardDirection, side);
    let bankedSide = ((side * aBank_1[1u]) + (up * aBank_1[0u]));
    let bankedUp = ((up * aBank_1[1u]) - (side * aBank_1[0u]));
    let forwardAxis = forwardDirection;
    axes = mat3x3<f32>(vec3<f32>(bankedSide.x, bankedSide.y, bankedSide.z), vec3<f32>(bankedUp.x, bankedUp.y, bankedUp.z), vec3<f32>(forwardAxis.x, forwardAxis.y, forwardAxis.z));
    p = vec3<f32>(aP_1[0u], aP_1[1u], (1.12f * aP_1[2u]));
    normal = aN_1;
    let outsideFin = (aFin_1>0.5f);
    bendOuterFin = outsideFin;
    if outsideFin {
        bendOuterFin = (abs(p[0u])>0.024f);
    }
    if bendOuterFin {
        finSpan = abs(p[0u]);
        p[0u] = (p[0u] * aForward_1[3u]);
        p[2u] = (p[2u] - ((finSpan * (1f - aForward_1[3u])) * 0.88f));
        p[1u] = (p[1u] + (finSpan * aBank_1[2u]));
        normal[0u] = (normal[0u] - ((sign(aP_1[0u]) * aBank_1[2u]) * normal[1u]));
    }
    vP = (aPose_1.xyz + ((axes * p) * aPose_1[3u]));
    vN = (axes * normal);
    tip = (aFin_1 * smoothstep(0.18f, 0.32f, abs(aP_1[0u])));
    vC = ((aC_1 * aBank_1[3u]) * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.4f, 0.53f, 0.61f), vec3(tip)));
    vFin = aFin_1;
    let viewProjection = unnamed_1.uVP;
    let worldPosition = vP;
    unnamed.gl_Position = (viewProjection * vec4<f32>(worldPosition.x, worldPosition.y, worldPosition.z, 1f));
    return;
}

@vertex 
fn main(@location(5) aForward: vec4<f32>, @location(6) aBank: vec4<f32>, @location(0) aP: vec3<f32>, @location(1) aN: vec3<f32>, @location(3) aFin: f32, @location(4) aPose: vec4<f32>, @location(2) aC: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aForward_1 = aForward;
    aBank_1 = aBank;
    aP_1 = aP;
    aN_1 = aN;
    aFin_1 = aFin;
    aPose_1 = aPose;
    aC_1 = aC;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    poseFlyingFish();
    unnamed.gl_Position.y = - (unnamed.gl_Position.y);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    return VertexOutput(vP, vN, vC, vFin, unnamed.gl_Position);
}
