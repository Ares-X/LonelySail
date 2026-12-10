// Hand-maintained shared island vertex stage for the shaded, depth and resolve passes.
// Frozen GLSL: 5d56a38, island.vert. Keep reflected names and layouts unchanged.
struct gl_DefaultUniformBlock {
    uIsl: vec4<f32>,
    uIslA2_: vec4<f32>,
    uIslP: vec4<f32>,
    uIslS: vec4<f32>,
    uIslType: f32,
    uLimestone: f32,
    uPineCoast: f32,
    uBedrock: vec3<f32>,
    uReliefBlend: vec2<f32>,
    uReliefSurvey: vec4<f32>,
    uIceParentMix: f32,
    uVP: mat4x4<f32>,
    uCamXZ: vec2<f32>,
    uReliefHalf: f32,
    uSurveyArrival: f32,
}

struct gl_PerVertex {
    @builtin(position) @invariant gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) member: vec3<f32>,
    @location(0) member_1: vec3<f32>,
    @location(2) member_2: vec2<f32>,
    @location(3) member_3: f32,
    @builtin(position) @invariant gl_Position: vec4<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(2) 
var uIslandReliefMap_sampler: sampler;
@group(0) @binding(1) 
var uIslandReliefMap_image: texture_2d<f32>;
@group(0) @binding(4) 
var uLastReliefMap_sampler: sampler;
@group(0) @binding(3) 
var uLastReliefMap_image: texture_2d<f32>;
var<private> aPos_1: vec2<f32>;
var<private> aSurvey_1: vec4<f32>;
var<private> aReliefPatch_1: vec4<f32>;
var<private> aReliefMorph_1: vec4<f32>;
var<private> vN: vec3<f32>;
var<private> aIceParentPos_1: vec2<f32>;
var<private> aIceParentSurvey_1: vec4<f32>;
var<private> vW: vec3<f32>;
var<private> vLP: vec2<f32>;
var<private> vH: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn islShape(th: ptr<function, f32>) -> f32 {
    return ((((1f+(unnamed.uIslA2_[0u]*sin(((2f*(*th))+unnamed.uIslP[0u]))))+(unnamed.uIslA2_[1u]*sin(((3f*(*th))+unnamed.uIslP[1u]))))+(unnamed.uIslA2_[2u]*sin(((5f*(*th))+unnamed.uIslP[2u]))))+(unnamed.uIslA2_[3u]*sin(((7f*(*th))+unnamed.uIslP[3u]))));

}

fn islHeight(lp: ptr<function, vec2<f32>>) -> f32 {
    var R: f32;
    var H: f32;
    var r: f32;
    var th_1: f32;
    var dn: f32;
    var islShapeTh: f32;
    var e: f32;
    var p: vec2<f32>;
    var rid: f32;
    var c: vec2<f32>;
    var f: f32;
    var gullies: f32;
    var terrace: f32;
    var h: f32;
    var joint: f32;
    var shoulder: f32;
    var exposed: f32;
    var strength: f32;
    var survey: f32;
    var sheet: f32;
    var ledge: f32;
    var ribs: f32;
    var worn: f32;
    var along: f32;
    var across: f32;
    R = unnamed.uIsl[2u];
    H = unnamed.uIsl[3u];
    r = length(*lp);
    th_1 = atan2((*lp)[1u], (*lp)[0u]);
    let rValue = r;
    let rValue2 = R;
    islShapeTh = th_1;
    let islShapeSample = islShape(&islShapeTh);
    dn = rValue / (rValue2 * islShapeSample);
    if (dn >= 1f) {
        return (((-((dn-1f))*R)*0.18f)-0.3f);
    }
    e = 1f - dn;
    p = *lp / vec2(R);
    rid = abs(sin(p[0u] * 5.3f + p[1u] * 2.1f + unnamed.uIslS[0u])) * 0.5f + abs(sin(-p[0u] * 3.1f + p[1u] * 6.7f + unnamed.uIslS[1u]))
        * 0.3f + abs(sin(p[0u] * 11f + p[1u] * -9f + unnamed.uIslS[2u])) * 0.2f;
    if (unnamed.uIslType < 0.5f) {
        c = vec2<f32>(0.25f * sin(unnamed.uIslS[0u]), 0.25f * cos(unnamed.uIslS[1u]));
        f = pow(e, 1.25f) * (0.5f + 0.5f * rid) * 0.75f + 0.45f * exp(-dot(p - c, p - c) / 0.07f) * smoothstep(0f, 0.35f, e) * (0.75f
            + 0.25f * rid);
    } else {
        if (unnamed.uIslType < 1.5f) {
            gullies = 0.5f + 0.5f * sin(th_1 * 5f + unnamed.uIslS[1u]);
            terrace = 0.16f * smoothstep(0f, 0.09f, e) + 0.84f * smoothstep(0.06f + 0.14f * gullies, 0.28f + 0.32f * gullies, e);
            f = terrace * (0.5f + 0.5f * e) * (0.64f + 0.36f * rid) * (1f + 0.48f * (p[0u] * cos(unnamed.uIslS[3u]) + p[1u]
                * sin(unnamed.uIslS[3u])));
        } else {
            f = smoothstep(0f, 0.5f, e) * (0.85f + 0.15f * rid);
        }
    }
    h = f * H - 0.3f;
    if (unnamed.uPineCoast > 0.5f) {
        joint = 0.18f * (*lp)[0u] + 0.29f * (*lp)[1u] + 0.89f * sin(0.09f * (*lp)[0u]);
        shoulder = sin(joint);
        exposed = smoothstep(-0.4f, 0.46f, sin(0.071f * (*lp)[0u] - 0.096f * (*lp)[1u] + 0.55f * sin(0.15f * (*lp)[1u])));
        strength = smoothstep(0.015f, 0.11f, e) * (0.18f + exposed);
        survey = h + strength * (0.45f * shoulder + 1.12f * smoothstep(0.46f, 0.85f, shoulder));
        // Thin sheets of granite end at cross-joints instead of piling up in
        // regular domes. The intertidal toes retain their surveyed elevation.
        sheet = 0.61f * shoulder + 0.39f * sin(0.46f * joint - 0.9f + 0.88f * sin(0.12f * (*lp)[1u]));
        ledge = strength * (0.21f * sheet + 0.49f * smoothstep(0.38f, 0.63f, sheet));
        h = mix(survey, max(0.06f, h + ledge), smoothstep(0.06f, 0.66f, survey));
    }
    if (unnamed.uLimestone > 0.5f) {
        // The surf has worn a shallow tidal cut through the two abutments.
        ribs = sin(0.158f * (*lp)[0u] + 0.091f * (*lp)[1u] + 1.38f * sin(0.073f * (*lp)[1u]));
        worn = e + 0.036f * ribs + 0.017f * sin((*lp)[0u] * 0.33f + (*lp)[1u] * 0.17f) + 0.012f * sin((*lp)[1u] * 0.26f);
        h = H * (0.41f * smoothstep(0.004f, 0.075f, worn) + 0.31f * smoothstep(0.107f, 0.173f, worn) + 0.28f * smoothstep(0.2f, 0.38f,
            worn)) * (0.8f + 0.2f * rid) - 0.3f;
        h = h + smoothstep(0.045f, 0.17f, e) * (0.42f * ribs + 0.19f * sin((*lp)[0u] * 0.49f - (*lp)[1u] * 0.23f));
        along = dot(*lp, vec2<f32>(0.470626f, 0.882333f));
        across = dot(*lp, vec2<f32>(0.882333f, -0.470626f)) + 1.55f * sin(along * 0.064f);
        h = mix(min(h, -0.64f + 0.06f * sin(along * 0.1f)), h, smoothstep(8f, 20f, abs(across)));
    }
    return h;

}

fn islandReliefHeight(lp_1: ptr<function, vec2<f32>>) -> f32 {
    var encoded: vec2<f32>;
    encoded = textureSampleLevel(uIslandReliefMap_image, uIslandReliefMap_sampler, vec2(0.5f) + *lp_1 * unnamed.uReliefSurvey[0u], 0f).xy;
    if (unnamed.uReliefBlend[1u] < 1f) {
        encoded = mix(textureSampleLevel(uLastReliefMap_image, uLastReliefMap_sampler, vec2(0.5f) + *lp_1 * unnamed.uReliefBlend[0u],
            0f).xy, encoded, vec2(unnamed.uReliefBlend[1u]));
    }
    return (unnamed.uReliefSurvey[2u]+(unnamed.uReliefSurvey[3u]*dot(encoded, vec2<f32>(0.99610895f, 0.0038910506f))));

}

fn surveyedVertex(lp_2: ptr<function, vec2<f32>>, delta: ptr<function, f32>) -> vec4<f32> {
    var dx: f32;
    var islandReliefHeightLp: vec2<f32>;
    var islandReliefHeightLp2: vec2<f32>;
    var dz: f32;
    var islandReliefHeightLp3: vec2<f32>;
    var islandReliefHeightLp4: vec2<f32>;
    var islandReliefHeightLp5: vec2<f32>;
    islandReliefHeightLp = *lp_2 - vec2<f32>(*delta, 0f);
    let islandReliefHeightSample = islandReliefHeight(&islandReliefHeightLp);
    islandReliefHeightLp2 = *lp_2 + vec2<f32>(*delta, 0f);
    let islandReliefHeightSample2 = islandReliefHeight(&islandReliefHeightLp2);
    dx = islandReliefHeightSample - islandReliefHeightSample2;
    islandReliefHeightLp3 = *lp_2 - vec2<f32>(0f, *delta);
    let islandReliefHeightSample3 = islandReliefHeight(&islandReliefHeightLp3);
    islandReliefHeightLp4 = *lp_2 + vec2<f32>(0f, *delta);
    let islandReliefHeightSample4 = islandReliefHeight(&islandReliefHeightLp4);
    dz = islandReliefHeightSample3 - islandReliefHeightSample4;
    let dxValue = normalize(vec3<f32>(dx, 2f * *delta, dz));
    islandReliefHeightLp5 = *lp_2;
    let islandReliefHeightSample5 = islandReliefHeight(&islandReliefHeightLp5);
    return vec4<f32>(dxValue.x, dxValue.y, dxValue.z, islandReliefHeightSample5);

}

fn positionLand() {
    var R_1: f32;
    var th_2: f32;
    var h_1: f32;
    var parentDrop: f32;
    var lp_3: vec2<f32>;
    var vertex: vec4<f32>;
    var surveyedVertexLp: vec2<f32>;
    var surveyedVertexDelta: f32;
    var cellPixels: f32;
    var morph: f32;
    var node: vec2<f32>;
    var offset: vec2<f32>;
    var parent: vec2<f32>;
    var a: vec4<f32>;
    var surveyedVertexLp2: vec2<f32>;
    var surveyedVertexDelta2: f32;
    var b: vec4<f32>;
    var surveyedVertexLp3: vec2<f32>;
    var surveyedVertexDelta3: f32;
    var initial: f32;
    var islHeightLp: vec2<f32>;
    var delta_1: f32;
    var initialN: vec3<f32>;
    var islHeightLp2: vec2<f32>;
    var islHeightLp3: vec2<f32>;
    var islShapeTh: f32;
    var pa: f32;
    var parent_1: vec2<f32>;
    var islShapeTh2: f32;
    var islHeightLp4: vec2<f32>;
    var e_1: f32;
    var hx: f32;
    var islHeightLp5: vec2<f32>;
    var hz: f32;
    var islHeightLp6: vec2<f32>;
    var w: vec3<f32>;
    var rel: vec2<f32>;
    var coarseParentOffset: bool;
    R_1 = unnamed.uIsl[2u];
    th_2 = aPos_1[1u];
    h_1 = aSurvey_1[3u];
    parentDrop = 0f;
    if (unnamed.uReliefSurvey[0u] > 0f) {
        lp_3 = aReliefPatch_1.xy + aPos_1 * aReliefPatch_1[2u];
        surveyedVertexLp = lp_3;
        surveyedVertexDelta = unnamed.uReliefSurvey[1u];
        let surveyedVertexSample = surveyedVertex(&surveyedVertexLp, &surveyedVertexDelta);
        vertex = surveyedVertexSample;
        // Fine patches beside coarser ones blend by each vertex's own distance.
        // Shared edges lie beyond the fine patch's selection range, so they
        // land exactly on the parent lattice and the seam stays closed.
        cellPixels = aReliefMorph_1[0u] / max(length(unnamed.uIsl.xy + lp_3 - unnamed.uCamXZ), 1f);
        morph = aReliefMorph_1[3u] * (1f - smoothstep(aReliefMorph_1[1u], aReliefMorph_1[2u], cellPixels));
        if (morph > 0f) {
            // A new edge vertex starts on its parent edge. A new cell centre
            // starts on the parent's diagonal, including its interpolated normal.
            node = round((lp_3 + vec2(unnamed.uReliefHalf)) / vec2(aReliefPatch_1[3u]));
            let nodeValue = node;
            let sampleParentCellSpan = vec2(2f);
            offset = nodeValue - floor(nodeValue / sampleParentCellSpan) * sampleParentCellSpan;
            if ((offset[0u] + offset[1u]) > 0f) {
                parent = floor(node * 0.5f);
                let offsetValue = ((offset[0u] * offset[1u]) > 0.5f);
                coarseParentOffset = offsetValue;
                if offsetValue {
                    let parentValue = parent[0u] + parent[1u];
                    coarseParentOffset = ((parentValue - floor(parentValue / 2f) * 2f) > 0.5f);
                }
                if coarseParentOffset {
                    offset[1u] = -offset[1u];
                }
                offset = offset * aReliefPatch_1[3u];
                parentDrop = dot(offset, offset) * morph;
                surveyedVertexLp2 = lp_3 - offset;
                surveyedVertexDelta2 = unnamed.uReliefSurvey[1u];
                let surveyedVertexSample2 = surveyedVertex(&surveyedVertexLp2, &surveyedVertexDelta2);
                a = surveyedVertexSample2;
                surveyedVertexLp3 = lp_3 + offset;
                surveyedVertexDelta3 = unnamed.uReliefSurvey[1u];
                let surveyedVertexSample3 = surveyedVertex(&surveyedVertexLp3, &surveyedVertexDelta3);
                b = surveyedVertexSample3;
                vertex = mix(vertex, (a + b) * 0.5f, vec4(morph));
            }
        }
        vN = vertex.xyz;
        h_1 = vertex[3u];
        if (unnamed.uSurveyArrival < 1f) {
            islHeightLp = lp_3;
            let islHeightSample = islHeight(&islHeightLp);
            initial = islHeightSample;
            delta_1 = max(R_1 * 0.004f, 0.6f);
            let initialValue = initial;
            islHeightLp2 = lp_3 + vec2<f32>(delta_1, 0f);
            let islHeightSample2 = islHeight(&islHeightLp2);
            let delta1Value = delta_1;
            let initialValue2 = initial;
            islHeightLp3 = lp_3 + vec2<f32>(0f, delta_1);
            let islHeightSample3 = islHeight(&islHeightLp3);
            initialN = normalize(vec3<f32>(initialValue - islHeightSample2, delta1Value, initialValue2 - islHeightSample3));
            h_1 = mix(initial, h_1, unnamed.uSurveyArrival);
            vN = mix(initialN, vN, vec3(unnamed.uSurveyArrival));
        }
    } else {
        let aPos10uValue = aPos_1[0u];
        let r1Value = R_1;
        islShapeTh = th_2;
        let islShapeSample = islShape(&islShapeTh);
        lp_3 = vec2<f32>(cos(th_2), sin(th_2)) * (aPos10uValue * r1Value * islShapeSample);
        if (unnamed.uIceParentMix > 0f) {
            pa = aIceParentPos_1[1u];
            let aIceParentPos10uValue = aIceParentPos_1[0u];
            let r1Value2 = R_1;
            islShapeTh2 = pa;
            let islShapeSample2 = islShape(&islShapeTh2);
            parent_1 = vec2<f32>(cos(pa), sin(pa)) * (aIceParentPos10uValue * r1Value2 * islShapeSample2);
            lp_3 = mix(lp_3, parent_1, vec2(unnamed.uIceParentMix));
            h_1 = mix(h_1, aIceParentSurvey_1[3u], unnamed.uIceParentMix);
            vN = mix(aSurvey_1.xyz, aIceParentSurvey_1.xyz, vec3(unnamed.uIceParentMix));
        } else {
            if (dot(aSurvey_1.xyz, aSurvey_1.xyz) > 0.5f) {
                vN = aSurvey_1.xyz;
            } else {
                islHeightLp4 = lp_3;
                let islHeightSample4 = islHeight(&islHeightLp4);
                h_1 = islHeightSample4;
                e_1 = max(R_1 * 0.004f, 0.6f);
                islHeightLp5 = lp_3 + vec2<f32>(e_1, 0f);
                let islHeightSample5 = islHeight(&islHeightLp5);
                hx = islHeightSample5;
                islHeightLp6 = lp_3 + vec2<f32>(0f, e_1);
                let islHeightSample6 = islHeight(&islHeightLp6);
                hz = islHeightSample6;
                vN = normalize(vec3<f32>(-(hx - h_1) / e_1, 1f, -(hz - h_1) / e_1));
            }
        }
    }
    w = vec3<f32>(unnamed.uIsl[0u] + lp_3[0u], h_1, unnamed.uIsl[1u] + lp_3[1u]);
    vW = w;
    vLP = lp_3;
    vH = h_1;
    rel = w.xz - unnamed.uCamXZ;
    w[1u] = w[1u] - (dot(rel, rel) + parentDrop) * 0.00000007848f;
    let uVPValue = unnamed.uVP;
    let wValue = w;
    unnamed_1.gl_Position = uVPValue * vec4<f32>(wValue.x, wValue.y, wValue.z, 1f);
    return;

}

@vertex
fn main(@location(0) aPos: vec2<f32>, @location(1) aSurvey: vec4<f32>, @location(4) aReliefPatch: vec4<f32>, @location(5) aReliefMorph: vec4<f32>, @location(2) aIceParentPos: vec2<f32>, @location(3) aIceParentSurvey: vec4<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aPos_1 = aPos;
    aSurvey_1 = aSurvey;
    aReliefPatch_1 = aReliefPatch;
    aReliefMorph_1 = aReliefMorph;
    aIceParentPos_1 = aIceParentPos;
    aIceParentSurvey_1 = aIceParentSurvey;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    positionLand();
    // Offscreen targets keep the GL row orientation; depth maps from [-w,w] to [0,w].
    unnamed_1.gl_Position.y = -unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(vN, vW, vLP, vH, unnamed_1.gl_Position);

}
