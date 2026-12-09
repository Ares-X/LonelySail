// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "island" (vert, GLSL sha256 1feb0143bd4a).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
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

fn islShape_u0028_f1_u003b(th: ptr<function, f32>) -> f32 {
    let _e13 = unnamed.uIslA2_[0u];
    let _e14 = (*th);
    let _e18 = unnamed.uIslP[0u];
    let _e25 = unnamed.uIslA2_[1u];
    let _e26 = (*th);
    let _e30 = unnamed.uIslP[1u];
    let _e37 = unnamed.uIslA2_[2u];
    let _e38 = (*th);
    let _e42 = unnamed.uIslP[2u];
    let _e49 = unnamed.uIslA2_[3u];
    let _e50 = (*th);
    let _e54 = unnamed.uIslP[3u];
    return ((((1f + (_e13 * sin(((2f * _e14) + _e18)))) + (_e25 * sin(((3f * _e26) + _e30)))) + (_e37 * sin(((5f * _e38) + _e42)))) + (_e49 * sin(((7f * _e50) + _e54))));
}

fn islHeight_u0028_vf2_u003b(lp: ptr<function, vec2<f32>>) -> f32 {
    var R: f32;
    var H: f32;
    var r: f32;
    var th_1: f32;
    var dn: f32;
    var param: f32;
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

    let _e114 = unnamed.uIsl[2u];
    R = _e114;
    let _e117 = unnamed.uIsl[3u];
    H = _e117;
    let _e118 = (*lp);
    r = length(_e118);
    let _e121 = (*lp)[1u];
    let _e123 = (*lp)[0u];
    th_1 = atan2(_e121, _e123);
    let _e125 = r;
    let _e126 = R;
    let _e127 = th_1;
    param = _e127;
    let _e128 = islShape_u0028_f1_u003b((&param));
    dn = (_e125 / (_e126 * _e128));
    let _e131 = dn;
    if (_e131 >= 1f) {
        let _e133 = dn;
        let _e136 = R;
        return (((-((_e133 - 1f)) * _e136) * 0.18f) - 0.3f);
    }
    let _e140 = dn;
    e = (1f - _e140);
    let _e142 = (*lp);
    let _e143 = R;
    p = (_e142 / vec2(_e143));
    let _e147 = p[0u];
    let _e150 = p[1u];
    let _e155 = unnamed.uIslS[0u];
    let _e161 = p[0u];
    let _e165 = p[1u];
    let _e170 = unnamed.uIslS[1u];
    let _e177 = p[0u];
    let _e180 = p[1u];
    let _e185 = unnamed.uIslS[2u];
    rid = (((abs(sin((((_e147 * 5.3f) + (_e150 * 2.1f)) + _e155))) * 0.5f) + (abs(sin((((-(_e161) * 3.1f) + (_e165 * 6.7f)) + _e170))) * 0.3f)) + (abs(sin((((_e177 * 11f) + (_e180 * -9f)) + _e185))) * 0.2f));
    let _e192 = unnamed.uIslType;
    if (_e192 < 0.5f) {
        let _e196 = unnamed.uIslS[0u];
        let _e201 = unnamed.uIslS[1u];
        c = vec2<f32>((0.25f * sin(_e196)), (0.25f * cos(_e201)));
        let _e205 = e;
        let _e207 = rid;
        let _e212 = p;
        let _e213 = c;
        let _e215 = p;
        let _e216 = c;
        let _e223 = e;
        let _e226 = rid;
        f = (((pow(_e205, 1.25f) * (0.5f + (0.5f * _e207))) * 0.75f) + (((0.45f * exp((-(dot((_e212 - _e213), (_e215 - _e216))) / 0.07f))) * smoothstep(0f, 0.35f, _e223)) * (0.75f + (0.25f * _e226))));
    } else {
        let _e232 = unnamed.uIslType;
        if (_e232 < 1.5f) {
            let _e234 = th_1;
            let _e238 = unnamed.uIslS[1u];
            gullies = (0.5f + (0.5f * sin(((_e234 * 5f) + _e238))));
            let _e243 = e;
            let _e246 = gullies;
            let _e249 = gullies;
            let _e252 = e;
            terrace = ((0.16f * smoothstep(0f, 0.09f, _e243)) + (0.84f * smoothstep((0.06f + (0.14f * _e246)), (0.28f + (0.32f * _e249)), _e252)));
            let _e256 = terrace;
            let _e257 = e;
            let _e261 = rid;
            let _e266 = p[0u];
            let _e269 = unnamed.uIslS[3u];
            let _e273 = p[1u];
            let _e276 = unnamed.uIslS[3u];
            f = (((_e256 * (0.5f + (0.5f * _e257))) * (0.64f + (0.36f * _e261))) * (1f + (0.48f * ((_e266 * cos(_e269)) + (_e273 * sin(_e276))))));
        } else {
            let _e283 = e;
            let _e285 = rid;
            f = (smoothstep(0f, 0.5f, _e283) * (0.85f + (0.15f * _e285)));
        }
    }
    let _e289 = f;
    let _e290 = H;
    h = ((_e289 * _e290) - 0.3f);
    let _e294 = unnamed.uPineCoast;
    if (_e294 > 0.5f) {
        let _e297 = (*lp)[0u];
        let _e300 = (*lp)[1u];
        let _e304 = (*lp)[0u];
        joint = (((0.18f * _e297) + (0.29f * _e300)) + (0.89f * sin((0.09f * _e304))));
        let _e309 = joint;
        shoulder = sin(_e309);
        let _e312 = (*lp)[0u];
        let _e315 = (*lp)[1u];
        let _e319 = (*lp)[1u];
        exposed = smoothstep(-0.4f, 0.46f, sin((((0.071f * _e312) - (0.096f * _e315)) + (0.55f * sin((0.15f * _e319))))));
        let _e326 = e;
        let _e328 = exposed;
        strength = (smoothstep(0.015f, 0.11f, _e326) * (0.18f + _e328));
        let _e331 = h;
        let _e332 = strength;
        let _e333 = shoulder;
        let _e335 = shoulder;
        survey = (_e331 + (_e332 * ((0.45f * _e333) + (1.12f * smoothstep(0.46f, 0.85f, _e335)))));
        let _e341 = shoulder;
        let _e343 = joint;
        let _e347 = (*lp)[1u];
        sheet = ((0.61f * _e341) + (0.39f * sin((((0.46f * _e343) - 0.9f) + (0.88f * sin((0.12f * _e347)))))));
        let _e355 = strength;
        let _e356 = sheet;
        let _e358 = sheet;
        ledge = (_e355 * ((0.21f * _e356) + (0.49f * smoothstep(0.38f, 0.63f, _e358))));
        let _e363 = survey;
        let _e364 = h;
        let _e365 = ledge;
        let _e368 = survey;
        h = mix(_e363, max(0.06f, (_e364 + _e365)), smoothstep(0.06f, 0.66f, _e368));
    }
    let _e372 = unnamed.uLimestone;
    if (_e372 > 0.5f) {
        let _e375 = (*lp)[0u];
        let _e378 = (*lp)[1u];
        let _e382 = (*lp)[1u];
        ribs = sin((((0.158f * _e375) + (0.091f * _e378)) + (1.38f * sin((0.073f * _e382)))));
        let _e388 = e;
        let _e389 = ribs;
        let _e393 = (*lp)[0u];
        let _e396 = (*lp)[1u];
        let _e403 = (*lp)[1u];
        worn = (((_e388 + (0.036f * _e389)) + (0.017f * sin(((_e393 * 0.33f) + (_e396 * 0.17f))))) + (0.012f * sin((_e403 * 0.26f))));
        let _e408 = H;
        let _e409 = worn;
        let _e412 = worn;
        let _e416 = worn;
        let _e421 = rid;
        h = (((_e408 * (((0.41f * smoothstep(0.004f, 0.075f, _e409)) + (0.31f * smoothstep(0.107f, 0.173f, _e412))) + (0.28f * smoothstep(0.2f, 0.38f, _e416)))) * (0.8f + (0.2f * _e421))) - 0.3f);
        let _e426 = e;
        let _e428 = ribs;
        let _e431 = (*lp)[0u];
        let _e434 = (*lp)[1u];
        let _e441 = h;
        h = (_e441 + (smoothstep(0.045f, 0.17f, _e426) * ((0.42f * _e428) + (0.19f * sin(((_e431 * 0.49f) - (_e434 * 0.23f)))))));
        let _e443 = (*lp);
        along = dot(_e443, vec2<f32>(0.470626f, 0.882333f));
        let _e445 = (*lp);
        let _e447 = along;
        across = (dot(_e445, vec2<f32>(0.882333f, -0.470626f)) + (1.55f * sin((_e447 * 0.064f))));
        let _e452 = h;
        let _e453 = along;
        let _e459 = h;
        let _e460 = across;
        h = mix(min(_e452, (-0.64f + (0.06f * sin((_e453 * 0.1f))))), _e459, smoothstep(8f, 20f, abs(_e460)));
    }
    let _e464 = h;
    return _e464;
}

fn islandReliefHeight_u0028_vf2_u003b(lp_1: ptr<function, vec2<f32>>) -> f32 {
    var encoded: vec2<f32>;

    let _e15 = (*lp_1);
    let _e18 = unnamed.uReliefSurvey[0u];
    let _e22 = textureSampleLevel(uIslandReliefMap_image, uIslandReliefMap_sampler, (vec2(0.5f) + (_e15 * _e18)), 0f);
    encoded = _e22.xy;
    let _e26 = unnamed.uReliefBlend[1u];
    if (_e26 < 1f) {
        let _e28 = (*lp_1);
        let _e31 = unnamed.uReliefBlend[0u];
        let _e35 = textureSampleLevel(uLastReliefMap_image, uLastReliefMap_sampler, (vec2(0.5f) + (_e28 * _e31)), 0f);
        let _e37 = encoded;
        let _e40 = unnamed.uReliefBlend[1u];
        encoded = mix(_e35.xy, _e37, vec2(_e40));
    }
    let _e45 = unnamed.uReliefSurvey[2u];
    let _e48 = unnamed.uReliefSurvey[3u];
    let _e49 = encoded;
    return (_e45 + (_e48 * dot(_e49, vec2<f32>(0.99610895f, 0.0038910506f))));
}

fn surveyedVertex_u0028_vf2_u003b_f1_u003b(lp_2: ptr<function, vec2<f32>>, delta: ptr<function, f32>) -> vec4<f32> {
    var dx: f32;
    var param_1: vec2<f32>;
    var param_2: vec2<f32>;
    var dz: f32;
    var param_3: vec2<f32>;
    var param_4: vec2<f32>;
    var param_5: vec2<f32>;

    let _e11 = (*lp_2);
    let _e12 = (*delta);
    param_1 = (_e11 - vec2<f32>(_e12, 0f));
    let _e15 = islandReliefHeight_u0028_vf2_u003b((&param_1));
    let _e16 = (*lp_2);
    let _e17 = (*delta);
    param_2 = (_e16 + vec2<f32>(_e17, 0f));
    let _e20 = islandReliefHeight_u0028_vf2_u003b((&param_2));
    dx = (_e15 - _e20);
    let _e22 = (*lp_2);
    let _e23 = (*delta);
    param_3 = (_e22 - vec2<f32>(0f, _e23));
    let _e26 = islandReliefHeight_u0028_vf2_u003b((&param_3));
    let _e27 = (*lp_2);
    let _e28 = (*delta);
    param_4 = (_e27 + vec2<f32>(0f, _e28));
    let _e31 = islandReliefHeight_u0028_vf2_u003b((&param_4));
    dz = (_e26 - _e31);
    let _e33 = dx;
    let _e34 = (*delta);
    let _e36 = dz;
    let _e38 = normalize(vec3<f32>(_e33, (2f * _e34), _e36));
    let _e39 = (*lp_2);
    param_5 = _e39;
    let _e40 = islandReliefHeight_u0028_vf2_u003b((&param_5));
    return vec4<f32>(_e38.x, _e38.y, _e38.z, _e40);
}

fn main_1() {
    var R_1: f32;
    var th_2: f32;
    var h_1: f32;
    var parentDrop: f32;
    var lp_3: vec2<f32>;
    var vertex: vec4<f32>;
    var param_6: vec2<f32>;
    var param_7: f32;
    var cellPixels: f32;
    var morph: f32;
    var node: vec2<f32>;
    var offset: vec2<f32>;
    var parent: vec2<f32>;
    var a: vec4<f32>;
    var param_8: vec2<f32>;
    var param_9: f32;
    var b: vec4<f32>;
    var param_10: vec2<f32>;
    var param_11: f32;
    var initial: f32;
    var param_12: vec2<f32>;
    var delta_1: f32;
    var initialN: vec3<f32>;
    var param_13: vec2<f32>;
    var param_14: vec2<f32>;
    var param_15: f32;
    var pa: f32;
    var parent_1: vec2<f32>;
    var param_16: f32;
    var param_17: vec2<f32>;
    var e_1: f32;
    var hx: f32;
    var param_18: vec2<f32>;
    var hz: f32;
    var param_19: vec2<f32>;
    var w: vec3<f32>;
    var rel: vec2<f32>;
    var phi_764_: bool;

    let _e62 = unnamed.uIsl[2u];
    R_1 = _e62;
    let _e64 = aPos_1[1u];
    th_2 = _e64;
    let _e66 = aSurvey_1[3u];
    h_1 = _e66;
    parentDrop = 0f;
    let _e69 = unnamed.uReliefSurvey[0u];
    if (_e69 > 0f) {
        let _e71 = aReliefPatch_1;
        let _e74 = aReliefPatch_1[2u];
        let _e75 = aPos_1;
        lp_3 = (_e71.xy + (_e75 * _e74));
        let _e78 = lp_3;
        param_6 = _e78;
        let _e81 = unnamed.uReliefSurvey[1u];
        param_7 = _e81;
        let _e82 = surveyedVertex_u0028_vf2_u003b_f1_u003b((&param_6), (&param_7));
        vertex = _e82;
        let _e84 = aReliefMorph_1[0u];
        let _e86 = unnamed.uIsl;
        let _e88 = lp_3;
        let _e91 = unnamed.uCamXZ;
        cellPixels = (_e84 / max(length(((_e86.xy + _e88) - _e91)), 1f));
        let _e97 = aReliefMorph_1[3u];
        let _e99 = aReliefMorph_1[1u];
        let _e101 = aReliefMorph_1[2u];
        let _e102 = cellPixels;
        morph = (_e97 * (1f - smoothstep(_e99, _e101, _e102)));
        let _e106 = morph;
        if (_e106 > 0f) {
            let _e108 = lp_3;
            let _e110 = unnamed.uReliefHalf;
            let _e114 = aReliefPatch_1[3u];
            node = round(((_e108 + vec2(_e110)) / vec2(_e114)));
            let _e118 = node;
            let _e119 = vec2(2f);
            offset = (_e118 - (floor((_e118 / _e119)) * _e119));
            let _e125 = offset[0u];
            let _e127 = offset[1u];
            if ((_e125 + _e127) > 0f) {
                let _e130 = node;
                parent = floor((_e130 * 0.5f));
                let _e134 = offset[0u];
                let _e136 = offset[1u];
                let _e138 = ((_e134 * _e136) > 0.5f);
                phi_764_ = _e138;
                if _e138 {
                    let _e140 = parent[0u];
                    let _e142 = parent[1u];
                    let _e143 = (_e140 + _e142);
                    phi_764_ = ((_e143 - (floor((_e143 / 2f)) * 2f)) > 0.5f);
                }
                let _e150 = phi_764_;
                if _e150 {
                    let _e152 = offset[1u];
                    offset[1u] = -(_e152);
                }
                let _e156 = aReliefPatch_1[3u];
                let _e157 = offset;
                offset = (_e157 * _e156);
                let _e159 = offset;
                let _e160 = offset;
                let _e162 = morph;
                parentDrop = (dot(_e159, _e160) * _e162);
                let _e164 = lp_3;
                let _e165 = offset;
                param_8 = (_e164 - _e165);
                let _e169 = unnamed.uReliefSurvey[1u];
                param_9 = _e169;
                let _e170 = surveyedVertex_u0028_vf2_u003b_f1_u003b((&param_8), (&param_9));
                a = _e170;
                let _e171 = lp_3;
                let _e172 = offset;
                param_10 = (_e171 + _e172);
                let _e176 = unnamed.uReliefSurvey[1u];
                param_11 = _e176;
                let _e177 = surveyedVertex_u0028_vf2_u003b_f1_u003b((&param_10), (&param_11));
                b = _e177;
                let _e178 = vertex;
                let _e179 = a;
                let _e180 = b;
                let _e183 = morph;
                vertex = mix(_e178, ((_e179 + _e180) * 0.5f), vec4(_e183));
            }
        }
        let _e186 = vertex;
        vN = _e186.xyz;
        let _e189 = vertex[3u];
        h_1 = _e189;
        let _e191 = unnamed.uSurveyArrival;
        if (_e191 < 1f) {
            let _e193 = lp_3;
            param_12 = _e193;
            let _e194 = islHeight_u0028_vf2_u003b((&param_12));
            initial = _e194;
            let _e195 = R_1;
            delta_1 = max((_e195 * 0.004f), 0.6f);
            let _e198 = initial;
            let _e199 = lp_3;
            let _e200 = delta_1;
            param_13 = (_e199 + vec2<f32>(_e200, 0f));
            let _e203 = islHeight_u0028_vf2_u003b((&param_13));
            let _e205 = delta_1;
            let _e206 = initial;
            let _e207 = lp_3;
            let _e208 = delta_1;
            param_14 = (_e207 + vec2<f32>(0f, _e208));
            let _e211 = islHeight_u0028_vf2_u003b((&param_14));
            initialN = normalize(vec3<f32>((_e198 - _e203), _e205, (_e206 - _e211)));
            let _e215 = initial;
            let _e216 = h_1;
            let _e218 = unnamed.uSurveyArrival;
            h_1 = mix(_e215, _e216, _e218);
            let _e220 = initialN;
            let _e221 = vN;
            let _e223 = unnamed.uSurveyArrival;
            vN = mix(_e220, _e221, vec3(_e223));
        }
    } else {
        let _e227 = aPos_1[0u];
        let _e228 = R_1;
        let _e230 = th_2;
        param_15 = _e230;
        let _e231 = islShape_u0028_f1_u003b((&param_15));
        let _e233 = th_2;
        let _e235 = th_2;
        lp_3 = (vec2<f32>(cos(_e233), sin(_e235)) * ((_e227 * _e228) * _e231));
        let _e240 = unnamed.uIceParentMix;
        if (_e240 > 0f) {
            let _e243 = aIceParentPos_1[1u];
            pa = _e243;
            let _e245 = aIceParentPos_1[0u];
            let _e246 = R_1;
            let _e248 = pa;
            param_16 = _e248;
            let _e249 = islShape_u0028_f1_u003b((&param_16));
            let _e251 = pa;
            let _e253 = pa;
            parent_1 = (vec2<f32>(cos(_e251), sin(_e253)) * ((_e245 * _e246) * _e249));
            let _e257 = lp_3;
            let _e258 = parent_1;
            let _e260 = unnamed.uIceParentMix;
            lp_3 = mix(_e257, _e258, vec2(_e260));
            let _e263 = h_1;
            let _e265 = aIceParentSurvey_1[3u];
            let _e267 = unnamed.uIceParentMix;
            h_1 = mix(_e263, _e265, _e267);
            let _e269 = aSurvey_1;
            let _e271 = aIceParentSurvey_1;
            let _e274 = unnamed.uIceParentMix;
            vN = mix(_e269.xyz, _e271.xyz, vec3(_e274));
        } else {
            let _e277 = aSurvey_1;
            let _e279 = aSurvey_1;
            if (dot(_e277.xyz, _e279.xyz) > 0.5f) {
                let _e283 = aSurvey_1;
                vN = _e283.xyz;
            } else {
                let _e285 = lp_3;
                param_17 = _e285;
                let _e286 = islHeight_u0028_vf2_u003b((&param_17));
                h_1 = _e286;
                let _e287 = R_1;
                e_1 = max((_e287 * 0.004f), 0.6f);
                let _e290 = lp_3;
                let _e291 = e_1;
                param_18 = (_e290 + vec2<f32>(_e291, 0f));
                let _e294 = islHeight_u0028_vf2_u003b((&param_18));
                hx = _e294;
                let _e295 = lp_3;
                let _e296 = e_1;
                param_19 = (_e295 + vec2<f32>(0f, _e296));
                let _e299 = islHeight_u0028_vf2_u003b((&param_19));
                hz = _e299;
                let _e300 = hx;
                let _e301 = h_1;
                let _e304 = e_1;
                let _e306 = hz;
                let _e307 = h_1;
                let _e310 = e_1;
                vN = normalize(vec3<f32>((-((_e300 - _e301)) / _e304), 1f, (-((_e306 - _e307)) / _e310)));
            }
        }
    }
    let _e316 = unnamed.uIsl[0u];
    let _e318 = lp_3[0u];
    let _e320 = h_1;
    let _e323 = unnamed.uIsl[1u];
    let _e325 = lp_3[1u];
    w = vec3<f32>((_e316 + _e318), _e320, (_e323 + _e325));
    let _e328 = w;
    vW = _e328;
    let _e329 = lp_3;
    vLP = _e329;
    let _e330 = h_1;
    vH = _e330;
    let _e331 = w;
    let _e334 = unnamed.uCamXZ;
    rel = (_e331.xz - _e334);
    let _e336 = rel;
    let _e337 = rel;
    let _e339 = parentDrop;
    let _e343 = w[1u];
    w[1u] = (_e343 - ((dot(_e336, _e337) + _e339) * 0.00000007848f));
    let _e347 = unnamed.uVP;
    let _e348 = w;
    unnamed_1.gl_Position = (_e347 * vec4<f32>(_e348.x, _e348.y, _e348.z, 1f));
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
    main_1();
    let _e25 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e25);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e27 = vN;
    let _e28 = vW;
    let _e29 = vLP;
    let _e30 = vH;
    let _e31 = unnamed_1.gl_Position;
    return VertexOutput(_e27, _e28, _e29, _e30, _e31);
}
