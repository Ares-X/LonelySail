// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "vessel shadow" (vert, GLSL sha256 0a9604fb1be0).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uRigMastFrame: array<vec4<f32>, 3>,
    uRigMastBend: array<vec4<f32>, 3>,
    uRigFlexTransform: vec4<f32>,
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uBillow: f32,
    uLuff: f32,
    uT: f32,
    uRigKind: f32,
    uBend: f32,
    uFluke: f32,
    uReef: vec2<f32>,
    uApparent: vec2<f32>,
    uCamXZ: vec2<f32>,
    uCanvasMetres: vec2<f32>,
    uGaskets: vec2<f32>,
    uSailSize: vec2<f32>,
    uJib: vec3<f32>,
    uSailFlow: vec3<f32>,
    uGaffFoot: vec4<f32>,
    uGaffHead: vec4<f32>,
    uGaffShift: vec4<f32>,
    uHullWash: array<vec4<f32>, 5>,
    uWashStation: f32,
    uDeckWash: array<vec4<f32>, 3>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(5) member: vec2<f32>,
    @location(4) member_1: vec2<f32>,
    @location(0) member_2: vec3<f32>,
    @location(1) member_3: vec3<f32>,
    @location(2) member_4: vec3<f32>,
    @location(3) @interpolate(flat) member_5: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> aPos_1: vec3<f32>;
var<private> aNor_1: vec3<f32>;
var<private> vUV: vec2<f32>;
var<private> aMat_1: f32;
var<private> aCol_1: vec3<f32>;
var<private> vWash: vec2<f32>;
var<private> aSleeveUV_1: vec2<f32>;
var<private> aBatten_1: vec2<f32>;
var<private> vW: vec3<f32>;
var<private> vN: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> vM: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

fn rigMastBend_u0028_i1_u003b_f1_u003b(i: ptr<function, i32>, height: ptr<function, f32>) -> vec2<f32> {
    var f: vec4<f32>;
    var h: f32;

    let _e10 = (*i);
    let _e13 = unnamed.uRigMastFrame[_e10];
    f = _e13;
    let _e14 = (*height);
    let _e16 = f[1u];
    let _e19 = f[2u];
    h = clamp(((_e14 - _e16) * _e19), 0f, 1f);
    let _e22 = h;
    let _e23 = h;
    let _e25 = h;
    let _e28 = (*i);
    let _e31 = unnamed.uRigMastBend[_e28];
    return (_e31.xy * ((_e22 * _e23) * (2f - _e25)));
}

fn rigFlexOffset_u0028_f1_u003b_f1_u003b(z: ptr<function, f32>, y: ptr<function, f32>) -> vec2<f32> {
    var param: i32;
    var param_1: f32;
    var param_2: i32;
    var param_3: f32;
    var param_4: i32;
    var param_5: f32;
    var param_6: i32;
    var param_7: f32;
    var param_8: i32;
    var param_9: f32;
    var phi_124_: bool;

    let _e24 = unnamed.uRigFlexTransform[3u];
    if (_e24 < 0.5f) {
        return vec2<f32>(0f, 0f);
    }
    let _e28 = unnamed.uRigFlexTransform[3u];
    if (_e28 < 1.5f) {
        param = 0i;
        let _e30 = (*y);
        param_1 = _e30;
        let _e31 = rigMastBend_u0028_i1_u003b_f1_u003b((&param), (&param_1));
        return _e31;
    }
    let _e34 = unnamed.uRigFlexTransform[3u];
    let _e35 = (_e34 < 2.5f);
    phi_124_ = _e35;
    if !(_e35) {
        let _e37 = (*z);
        let _e41 = unnamed.uRigMastFrame[1i][0u];
        phi_124_ = (_e37 < _e41);
    }
    let _e44 = phi_124_;
    if _e44 {
        param_2 = 0i;
        let _e45 = (*y);
        param_3 = _e45;
        let _e46 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_2), (&param_3));
        param_4 = 1i;
        let _e47 = (*y);
        param_5 = _e47;
        let _e48 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_4), (&param_5));
        let _e52 = unnamed.uRigMastFrame[0i][0u];
        let _e56 = unnamed.uRigMastFrame[1i][0u];
        let _e57 = (*z);
        return mix(_e46, _e48, vec2(smoothstep(_e52, _e56, _e57)));
    }
    param_6 = 1i;
    let _e61 = (*y);
    param_7 = _e61;
    let _e62 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_6), (&param_7));
    param_8 = 2i;
    let _e63 = (*y);
    param_9 = _e63;
    let _e64 = rigMastBend_u0028_i1_u003b_f1_u003b((&param_8), (&param_9));
    let _e68 = unnamed.uRigMastFrame[1i][0u];
    let _e72 = unnamed.uRigMastFrame[2i][0u];
    let _e73 = (*z);
    return mix(_e62, _e64, vec2(smoothstep(_e68, _e72, _e73)));
}

fn flexRigPoint_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    var c: f32;
    var s: f32;
    var d: vec2<f32>;
    var param_10: f32;
    var param_11: f32;

    let _e14 = unnamed.uRigFlexTransform[3u];
    if (_e14 < 0.5f) {
        let _e16 = (*p);
        return _e16;
    }
    let _e19 = unnamed.uRigFlexTransform[0u];
    c = _e19;
    let _e22 = unnamed.uRigFlexTransform[1u];
    s = _e22;
    let _e23 = c;
    let _e25 = (*p)[2u];
    let _e27 = s;
    let _e29 = (*p)[0u];
    let _e34 = unnamed.uRigFlexTransform[2u];
    param_10 = (((_e23 * _e25) - (_e27 * _e29)) + _e34);
    let _e37 = (*p)[1u];
    param_11 = _e37;
    let _e38 = rigFlexOffset_u0028_f1_u003b_f1_u003b((&param_10), (&param_11));
    d = _e38;
    let _e39 = c;
    let _e41 = d[0u];
    let _e43 = s;
    let _e45 = d[1u];
    let _e48 = s;
    let _e50 = d[0u];
    let _e52 = c;
    let _e54 = d[1u];
    let _e58 = (*p);
    let _e60 = (_e58.xz + vec2<f32>(((_e39 * _e41) - (_e43 * _e45)), ((_e48 * _e50) + (_e52 * _e54))));
    (*p)[0u] = _e60.x;
    (*p)[2u] = _e60.y;
    let _e65 = (*p);
    return _e65;
}

fn leechWave_u0028_f1_u003b(path: ptr<function, f32>) -> f32 {
    var phase: f32;

    let _e11 = unnamed.uSailFlow[1u];
    let _e12 = (*path);
    phase = (_e11 - (6.6f * _e12));
    let _e15 = phase;
    let _e18 = phase;
    return ((0.74f * sin(_e15)) + (0.26f * sin(((2.17f * _e18) + 0.8f))));
}

fn squareDrape_u0028_vf2_u003b_f1_u003b_f1_u003b_vf2_u003b(uv: ptr<function, vec2<f32>>, span: ptr<function, f32>, x: ptr<function, f32>, slope: ptr<function, vec2<f32>>) -> vec2<f32> {
    var u: f32;
    var v: f32;
    var area: f32;
    var arc: f32;
    var loose: f32;
    var mid: f32;
    var across: f32;
    var belly: f32;
    var shear: f32;
    var draft: f32;
    var looseEdge: f32;
    var load: f32;
    var twist: f32;
    var depth: f32;
    var param_12: f32;
    var slack: f32;
    var phase_1: f32;
    var fluteRate: f32;
    var flute: f32;
    var ribs: f32;
    var cutDepth: f32;
    var amplitude: f32;
    var hem: f32;
    var arcU: f32;
    var midV: f32;
    var ribsD: f32;

    let _e75 = (*uv)[0u];
    u = _e75;
    let _e77 = (*uv)[1u];
    v = _e77;
    let _e80 = unnamed.uReef[1u];
    area = _e80;
    let _e81 = u;
    let _e83 = u;
    arc = ((4f * _e81) * (1f - _e83));
    let _e86 = v;
    loose = (1f - _e86);
    let _e88 = v;
    mid = sin((3.14159f * _e88));
    let _e91 = u;
    let _e95 = unnamed.uSailFlow[2u];
    across = ((_e91 - 0.5f) * _e95);
    let _e97 = arc;
    let _e100 = mid;
    let _e102 = arc;
    let _e104 = loose;
    belly = (((0.26f + (0.74f * _e97)) * _e100) + ((0.32f * _e102) * _e104));
    let _e107 = across;
    shear = (1f - (0.53f * _e107));
    let _e110 = (*span);
    let _e113 = unnamed.uBillow;
    let _e116 = unnamed.uBillow;
    draft = (((0.37f * _e110) * _e113) / (0.34f + abs(_e116)));
    let _e120 = mid;
    let _e121 = u;
    let _e128 = across;
    let _e132 = loose;
    let _e134 = arc;
    looseEdge = (((_e120 * (0.24f + (0.76f * abs(((2f * _e121) - 1f))))) * (1f + (1.1f * _e128))) + ((0.32f * _e132) * _e134));
    let _e137 = draft;
    let _e138 = area;
    load = (_e137 * sqrt(_e138));
    let _e143 = unnamed.uSailFlow[0u];
    let _e145 = area;
    twist = (sin(_e143) * _e145);
    let _e147 = load;
    let _e148 = belly;
    let _e150 = shear;
    let _e152 = twist;
    let _e153 = (*x);
    let _e155 = mid;
    depth = (((_e147 * _e148) * _e150) - ((_e152 * _e153) * _e155));
    let _e158 = (*span);
    let _e162 = unnamed.uLuff;
    let _e164 = looseEdge;
    let _e166 = across;
    let _e167 = loose;
    param_12 = (_e166 + (0.48f * _e167));
    let _e170 = leechWave_u0028_f1_u003b((&param_12));
    let _e172 = depth;
    depth = (_e172 + (((min(0.32f, (0.072f * _e158)) * _e162) * _e164) * _e170));
    let _e174 = area;
    let _e177 = arc;
    let _e179 = loose;
    let _e181 = v;
    let _e183 = u;
    let _e188 = depth;
    depth = (_e188 + (((((1f - _e174) * 0.105f) * _e177) * _e179) * sin(((_e181 * 28f) + (_e183 * 2f)))));
    let _e191 = unnamed.uBillow;
    slack = (1f - smoothstep(0.08f, 0.9f, abs(_e191)));
    let _e197 = unnamed.uReef[0u];
    phase_1 = fract((_e197 * 0.325f));
    let _e200 = phase_1;
    let _e203 = v;
    fluteRate = ((3.65f + (0.85f * _e200)) - (0.79f * _e203));
    let _e206 = u;
    let _e207 = fluteRate;
    let _e209 = v;
    let _e211 = phase_1;
    let _e217 = v;
    let _e220 = phase_1;
    flute = ((((_e206 * _e207) + (0.24f * sin(((3.8f * _e209) + (4f * _e211))))) + (0.4108f * _e217)) + _e220);
    let _e222 = flute;
    let _e225 = flute;
    ribs = (sin((6.28318f * _e222)) + (0.21f * sin(((12.56636f * _e225) - 0.7f))));
    let _e233 = unnamed.uSailSize[0u];
    let _e236 = unnamed.uSailSize[1u];
    let _e240 = unnamed.uCanvasMetres[0u];
    cutDepth = (min(_e233, _e236) * select(0.064f, 0.081f, (_e240 > 0f)));
    let _e244 = cutDepth;
    let _e245 = slack;
    let _e249 = area;
    amplitude = ((_e244 * (0.6f + (0.4f * _e245))) * sqrt(_e249));
    let _e252 = mid;
    let _e253 = loose;
    hem = (_e252 + (0.32f * _e253));
    let _e256 = amplitude;
    let _e257 = arc;
    let _e259 = hem;
    let _e261 = ribs;
    let _e263 = depth;
    depth = (_e263 + (((_e256 * _e257) * _e259) * _e261));
    let _e265 = u;
    arcU = (4f - (8f * _e265));
    let _e268 = v;
    midV = (3.14159f * cos((3.14159f * _e268)));
    let _e272 = load;
    let _e273 = shear;
    let _e274 = arcU;
    let _e275 = mid;
    let _e277 = loose;
    let _e281 = arc;
    let _e284 = midV;
    let _e286 = arc;
    let _e293 = unnamed.uSailFlow[2u];
    let _e295 = belly;
    (*slope) = (((vec2<f32>((_e274 * ((0.74f * _e275) + (0.32f * _e277))), (((0.26f + (0.74f * _e281)) * _e284) - (0.32f * _e286))) * _e273) - vec2<f32>(((0.53f * _e293) * _e295), 0f)) * _e272);
    let _e300 = twist;
    let _e303 = unnamed.uSailSize[0u];
    let _e304 = mid;
    let _e306 = (*x);
    let _e307 = midV;
    let _e311 = (*slope);
    (*slope) = (_e311 - (vec2<f32>((_e303 * _e304), (_e306 * _e307)) * _e300));
    let _e313 = flute;
    let _e316 = flute;
    ribsD = (6.28318f * (cos((6.28318f * _e313)) + (0.42f * cos(((12.56636f * _e316) - 0.7f)))));
    let _e323 = amplitude;
    let _e324 = arcU;
    let _e325 = hem;
    let _e327 = arc;
    let _e328 = midV;
    let _e332 = ribs;
    let _e334 = arc;
    let _e335 = hem;
    let _e337 = ribsD;
    let _e339 = fluteRate;
    let _e340 = v;
    let _e342 = phase_1;
    let _e347 = u;
    let _e355 = (*slope);
    (*slope) = (_e355 + (((vec2<f32>((_e324 * _e325), (_e327 * (_e328 - 0.32f))) * _e332) + (vec2<f32>(_e339, ((0.912f * cos(((3.8f * _e340) + (4f * _e342)))) + ((0.52f - _e347) * 0.79f))) * ((_e334 * _e335) * _e337))) * _e323));
    let _e357 = draft;
    let _e360 = arc;
    let _e362 = loose;
    let _e364 = area;
    let _e366 = depth;
    return vec2<f32>(((((0.1f * abs(_e357)) * _e360) * _e362) * _e364), _e366);
}

fn gaffSurface_u0028_vf2_u003b(uv_1: ptr<function, vec2<f32>>) -> vec3<f32> {
    var u_1: f32;
    var v_1: f32;
    var area_1: f32;
    var gathered: f32;
    var foot: vec2<f32>;
    var head: vec2<f32>;
    var stack: f32;
    var cuff: f32;
    var height_1: f32;
    var middle: f32;
    var chord: f32;
    var freePart: f32;
    var draft_1: f32;
    var clew: vec2<f32>;
    var throat: vec2<f32>;
    var ray: f32;
    var fan: f32;
    var tension: f32;
    var flutter: f32;
    var param_13: f32;
    var spill: f32;
    var belly_1: f32;
    var slack_1: f32;
    var flute_1: f32;
    var folds: f32;

    let _e78 = (*uv_1)[0u];
    u_1 = _e78;
    let _e80 = (*uv_1)[1u];
    v_1 = _e80;
    let _e83 = unnamed.uReef[1u];
    area_1 = _e83;
    let _e84 = area_1;
    gathered = (1f - _e84);
    let _e87 = unnamed.uGaffFoot;
    let _e90 = unnamed.uGaffFoot;
    let _e92 = u_1;
    foot = mix(_e87.xy, _e90.zw, vec2(_e92));
    let _e96 = unnamed.uGaffHead;
    let _e99 = unnamed.uGaffShift;
    let _e103 = unnamed.uGaffHead;
    let _e106 = unnamed.uGaffShift;
    let _e109 = u_1;
    head = mix((_e96.xy + _e99.xy), (_e103.zw + _e106.zw), vec2(_e109));
    let _e113 = head[0u];
    let _e115 = foot[0u];
    stack = (0.115f / max(0.115f, (_e113 - _e115)));
    let _e119 = gathered;
    let _e120 = stack;
    let _e121 = area_1;
    cuff = (_e119 * mix(1f, _e120, smoothstep(0f, 0.12f, _e121)));
    let _e125 = cuff;
    let _e126 = v_1;
    let _e127 = gathered;
    let _e132 = cuff;
    let _e134 = v_1;
    let _e135 = gathered;
    let _e137 = area_1;
    height_1 = ((_e125 * min((_e126 / max(_e127, 0.0001f)), 1f)) + ((1f - _e132) * clamp(((_e134 - _e135) / max(_e137, 0.0001f)), 0f, 1f)));
    let _e143 = v_1;
    if (_e143 > 0.9999f) {
        height_1 = 1f;
    }
    let _e145 = height_1;
    middle = sin((3.14159f * _e145));
    let _e148 = u_1;
    chord = sin((3.14159f * _e148));
    let _e151 = v_1;
    let _e152 = gathered;
    freePart = smoothstep(-0.012f, 0.07f, (_e151 - _e152));
    let _e155 = chord;
    let _e158 = u_1;
    let _e162 = u_1;
    let _e164 = u_1;
    let _e166 = u_1;
    let _e169 = middle;
    draft_1 = (((pow(max(_e155, 0f), 0.88f) * (1.21f - (0.49f * _e158))) + (((0.23f * _e162) * _e164) * _e166)) * _e169);
    let _e171 = u_1;
    let _e174 = v_1;
    clew = vec2<f32>(((1f - _e171) + 0.12f), (_e174 + 0.035f));
    let _e177 = u_1;
    let _e179 = v_1;
    throat = vec2<f32>((_e177 + 0.14f), ((1f - _e179) + 0.035f));
    let _e184 = clew[1u];
    let _e186 = clew[0u];
    let _e189 = clew;
    let _e193 = v_1;
    ray = sin((((13f * atan2(_e184, _e186)) + (2.6f * length(_e189))) + (0.35f * sin((6f * _e193)))));
    let _e199 = ray;
    let _e200 = clew;
    let _e206 = throat[1u];
    let _e208 = throat[0u];
    let _e211 = throat;
    let _e217 = throat;
    fan = ((_e199 * exp((-2.85f * length(_e200)))) + ((0.7f * sin(((11f * atan2(_e206, _e208)) + (2.7f * length(_e211))))) * exp((-2.75f * length(_e217)))));
    let _e223 = fan;
    let _e225 = v_1;
    let _e228 = v_1;
    tension = (((0.089f * _e223) * smoothstep(0.01f, 0.17f, _e225)) * smoothstep(0.01f, 0.15f, (1f - _e228)));
    let _e233 = unnamed.uLuff;
    let _e234 = u_1;
    let _e236 = u_1;
    let _e238 = middle;
    let _e241 = u_1;
    let _e244 = unnamed.uSailFlow[2u];
    let _e246 = v_1;
    param_13 = ((_e241 * _e244) + (0.32f * _e246));
    let _e249 = leechWave_u0028_f1_u003b((&param_13));
    flutter = (((((_e233 * _e234) * _e236) * _e238) * 0.095f) * _e249);
    let _e253 = unnamed.uSailFlow[0u];
    let _e256 = foot[1u];
    let _e258 = head[1u];
    let _e259 = height_1;
    let _e263 = unnamed.uGaffFoot[1u];
    let _e266 = unnamed.uGaffHead[1u];
    let _e267 = height_1;
    let _e271 = u_1;
    let _e273 = middle;
    spill = (((sin(_e253) * (mix(_e256, _e258, _e259) - mix(_e263, _e266, _e267))) * _e271) * _e273);
    let _e275 = freePart;
    let _e277 = unnamed.uBillow;
    let _e279 = draft_1;
    let _e281 = tension;
    let _e283 = unnamed.uBillow;
    let _e289 = flutter;
    let _e291 = spill;
    belly_1 = (_e275 * (((((_e277 * 0.82f) * _e279) + (_e281 * (1f + (0.4f * abs(_e283))))) + _e289) + _e291));
    let _e295 = unnamed.uBillow;
    let _e299 = freePart;
    let _e301 = chord;
    let _e303 = middle;
    slack_1 = ((((1f - smoothstep(0.06f, 0.57f, abs(_e295))) * _e299) * _e301) * _e303);
    let _e305 = u_1;
    let _e307 = height_1;
    let _e310 = height_1;
    let _e312 = u_1;
    flute_1 = sin((((29f * _e305) + (4.5f * _e307)) + (0.72f * sin(((_e310 * 5f) + (_e312 * 3f))))));
    let _e319 = slack_1;
    let _e321 = flute_1;
    let _e323 = belly_1;
    belly_1 = (_e323 + ((0.094f * _e319) * _e321));
    let _e325 = v_1;
    let _e327 = u_1;
    let _e333 = v_1;
    let _e335 = u_1;
    folds = (sin(((35f * _e325) + (0.72f * sin((5f * _e327))))) + (0.21f * sin(((64f * _e333) - (9f * _e335)))));
    let _e341 = gathered;
    let _e343 = freePart;
    let _e346 = folds;
    let _e348 = chord;
    let _e352 = belly_1;
    belly_1 = (_e352 + ((((0.135f * _e341) * (1f - _e343)) * _e346) * (0.15f + (0.85f * _e348))));
    let _e354 = belly_1;
    let _e355 = foot;
    let _e356 = head;
    let _e357 = height_1;
    let _e360 = slack_1;
    let _e363 = (mix(_e355, _e356, vec2(_e357)) - vec2<f32>((0.125f * _e360), 0f));
    return vec3<f32>(_e354, _e363.x, _e363.y);
}

fn main_1() {
    var p_1: vec3<f32>;
    var n: vec3<f32>;
    var local: vec2<f32>;
    var washDeck: bool;
    var station: f32;
    var wet: vec4<f32>;
    var local_1: vec4<f32>;
    var lamp: vec3<f32>;
    var toLamp: vec3<f32>;
    var r2_: f32;
    var local_2: vec2<f32>;
    var tarredSide: bool;
    var tarredEnd: bool;
    var along: f32;
    var local_3: vec2<f32>;
    var local_4: f32;
    var station_1: f32;
    var i_1: i32;
    var levels: vec4<f32>;
    var local_5: vec2<f32>;
    var local_6: f32;
    var canvas: bool;
    var a: f32;
    var local_7: vec2<f32>;
    var local_8: vec2<f32>;
    var local_9: vec2<f32>;
    var local_10: vec2<f32>;
    var local_11: vec2<f32>;
    var uv_2: vec2<f32>;
    var local_12: vec2<f32>;
    var i_2: i32;
    var foot_1: vec2<f32>;
    var head_1: vec2<f32>;
    var left: vec2<f32>;
    var right: vec2<f32>;
    var u_2: f32;
    var v_2: f32;
    var foot_2: vec2<f32>;
    var head_2: vec2<f32>;
    var surface: vec3<f32>;
    var param_14: vec2<f32>;
    var du: f32;
    var dv: f32;
    var tu: vec3<f32>;
    var param_15: vec2<f32>;
    var tv: vec3<f32>;
    var param_16: vec2<f32>;
    var param_17: vec2<f32>;
    var across_1: f32;
    var local_13: f32;
    var turn: f32;
    var fold: mat2x2<f32>;
    var throat_1: vec2<f32>;
    var freedom: f32;
    var edgeWave: f32;
    var param_18: f32;
    var u_3: f32;
    var v_3: f32;
    var area_2: f32;
    var gather: f32;
    var hoist: f32;
    var arc_1: f32;
    var loose_1: f32;
    var depthSlope: vec2<f32>;
    var param_19: vec2<f32>;
    var param_20: f32;
    var param_21: f32;
    var param_22: vec2<f32>;
    var size: vec2<f32>;
    var phase_2: f32;
    var free: f32;
    var bunchedV: f32;
    var exposed: f32;
    var span_1: f32;
    var bay: f32;
    var offset: f32;
    var pocket: f32;
    var fullness: f32;
    var depth_1: f32;
    var loop_: f32;
    var fold_1: f32;
    var luffZ: f32;
    var chord_1: f32;
    var alongStay: f32;
    var freedom_1: f32;
    var leech: f32;
    var twist_1: f32;
    var mid_1: f32;
    var draft_2: f32;
    var flutter_1: f32;
    var param_23: f32;
    var pocket_1: f32;
    var flex: f32;
    var bay_1: f32;
    var round_: f32;
    var ray_1: f32;
    var ridge: f32;
    var clothDepth: f32;
    var localX: f32;
    var spar: vec2<f32>;
    var t: f32;
    var len: f32;
    var hem_1: f32;
    var breeze: f32;
    var extension: f32;
    var flow: vec2<f32>;
    var phase_3: f32;
    var slack_2: f32;
    var wave: f32;
    var zt: f32;
    var w: vec4<f32>;
    var param_24: vec3<f32>;
    var rel: vec2<f32>;
    var phi_973_: bool;
    var phi_980_: bool;
    var phi_987_: bool;
    var phi_1076_: bool;
    var phi_1083_: bool;
    var phi_1153_: bool;
    var phi_1160_: bool;
    var phi_1206_: bool;
    var phi_1213_: bool;
    var phi_1220_: bool;
    var phi_1227_: bool;
    var phi_1234_: bool;
    var phi_1243_: bool;
    var phi_1281_: bool;
    var phi_1289_: bool;
    var phi_1321_: bool;
    var phi_1327_: bool;
    var phi_1415_: bool;
    var phi_1438_: bool;
    var phi_1557_: bool;
    var phi_1755_: bool;
    var phi_2042_: bool;
    var phi_2165_: bool;
    var phi_2554_: bool;
    var phi_2652_: bool;
    var phi_2658_: bool;
    var phi_2816_: bool;
    var phi_2897_: bool;
    var phi_2898_: bool;

    let _e272 = aPos_1;
    p_1 = _e272;
    let _e273 = aNor_1;
    n = _e273;
    let _e274 = aMat_1;
    let _e275 = (_e274 == 7.375f);
    phi_973_ = _e275;
    if !(_e275) {
        let _e277 = aMat_1;
        phi_973_ = (_e277 == 7.4375f);
    }
    let _e280 = phi_973_;
    phi_980_ = _e280;
    if !(_e280) {
        let _e282 = aMat_1;
        phi_980_ = (_e282 == 7.46875f);
    }
    let _e285 = phi_980_;
    phi_987_ = _e285;
    if !(_e285) {
        let _e287 = aMat_1;
        phi_987_ = (_e287 == 7.484375f);
    }
    let _e290 = phi_987_;
    if _e290 {
        let _e291 = aCol_1;
        local = _e291.xy;
    } else {
        let _e293 = aPos_1;
        local = _e293.xz;
    }
    let _e295 = local;
    vUV = _e295;
    vWash = vec2<f32>(-1f, -1f);
    let _e296 = aMat_1;
    washDeck = (_e296 == 39f);
    let _e298 = washDeck;
    if _e298 {
        let _e300 = aPos_1[2u];
        station = clamp((_e300 / 3.2f), -1f, 1f);
        let _e305 = unnamed.uDeckWash[1i];
        let _e306 = station;
        if (_e306 < 0f) {
            let _e310 = unnamed.uDeckWash[0i];
            local_1 = _e310;
        } else {
            let _e313 = unnamed.uDeckWash[2i];
            local_1 = _e313;
        }
        let _e314 = local_1;
        let _e315 = station;
        wet = mix(_e305, _e314, vec4(smoothstep(0f, 1f, abs(_e315))));
        let _e320 = wet;
        let _e322 = wet;
        let _e325 = aPos_1[0u];
        vWash = mix(_e320.zw, _e322.xy, vec2(smoothstep(-0.7f, 0.7f, _e325)));
        let _e329 = aPos_1;
        vUV = _e329.zx;
    }
    let _e331 = aMat_1;
    if (_e331 == 26f) {
        let _e334 = aPos_1[2u];
        let _e336 = aPos_1[0u];
        let _e340 = aPos_1[1u];
        let _e342 = aPos_1[0u];
        vUV = vec2<f32>((_e334 + (_e336 * 0.68f)), (_e340 - (_e342 * 0.54f)));
    }
    let _e346 = aMat_1;
    let _e347 = (_e346 == 30f);
    phi_1076_ = _e347;
    if !(_e347) {
        let _e349 = aMat_1;
        phi_1076_ = (_e349 == 32f);
    }
    let _e352 = phi_1076_;
    phi_1083_ = _e352;
    if !(_e352) {
        let _e354 = aMat_1;
        phi_1083_ = (_e354 == 33f);
    }
    let _e357 = phi_1083_;
    if _e357 {
        let _e359 = aPos_1[0u];
        let _e361 = aPos_1[2u];
        let _e365 = aPos_1[1u];
        let _e367 = aPos_1[2u];
        let _e371 = aPos_1[0u];
        vUV = vec2<f32>((_e359 + (0.43f * _e361)), ((_e365 + (0.31f * _e367)) - (0.19f * _e371)));
        lamp = vec3<f32>(2.27f, 6.44f, -14.06f);
        let _e376 = aPos_1[0u];
        let _e380 = lamp[0u];
        lamp[0u] = (_e380 * select(1f, -1f, (_e376 < 0f)));
        let _e383 = lamp;
        let _e384 = aPos_1;
        toLamp = (_e383 - _e384);
        let _e386 = toLamp;
        let _e387 = toLamp;
        r2_ = dot(_e386, _e387);
        let _e389 = aNor_1;
        let _e390 = toLamp;
        let _e392 = r2_;
        let _e399 = r2_;
        vWash[0u] = ((0.24f + (0.76f * abs((dot(_e389, _e390) * inverseSqrt(max(0.001f, _e392)))))) / (1f + (2.5f * _e399)));
    }
    let _e404 = aMat_1;
    let _e405 = (_e404 == 19f);
    phi_1153_ = _e405;
    if !(_e405) {
        let _e407 = aMat_1;
        phi_1153_ = (_e407 == 21f);
    }
    let _e410 = phi_1153_;
    phi_1160_ = _e410;
    if !(_e410) {
        let _e412 = aMat_1;
        phi_1160_ = (_e412 == 19.25f);
    }
    let _e415 = phi_1160_;
    if _e415 {
        let _e417 = aSleeveUV_1[1u];
        if (_e417 > 0f) {
            let _e419 = aSleeveUV_1;
            local_2 = _e419;
        } else {
            let _e421 = aPos_1[0u];
            let _e424 = aPos_1[2u];
            let _e428 = aPos_1[1u];
            let _e430 = aPos_1[2u];
            local_2 = vec2<f32>(((_e421 * 0.87f) + (_e424 * 0.52f)), (_e428 + (_e430 * 0.38f)));
        }
        let _e434 = local_2;
        vUV = _e434;
    }
    let _e435 = aMat_1;
    tarredSide = (_e435 == 24f);
    let _e437 = aMat_1;
    tarredEnd = (_e437 == 25f);
    let _e439 = tarredSide;
    let _e440 = tarredEnd;
    let _e441 = (_e439 || _e440);
    phi_1206_ = _e441;
    if !(_e441) {
        let _e443 = aMat_1;
        phi_1206_ = (_e443 == 5f);
    }
    let _e446 = phi_1206_;
    phi_1213_ = _e446;
    if !(_e446) {
        let _e448 = aMat_1;
        phi_1213_ = (_e448 == 15f);
    }
    let _e451 = phi_1213_;
    phi_1220_ = _e451;
    if !(_e451) {
        let _e453 = aMat_1;
        phi_1220_ = (_e453 == 17f);
    }
    let _e456 = phi_1220_;
    phi_1227_ = _e456;
    if !(_e456) {
        let _e458 = aMat_1;
        phi_1227_ = (_e458 == 18f);
    }
    let _e461 = phi_1227_;
    phi_1234_ = _e461;
    if !(_e461) {
        let _e463 = aMat_1;
        phi_1234_ = (_e463 == 45f);
    }
    let _e466 = phi_1234_;
    if _e466 {
        let _e467 = tarredSide;
        phi_1243_ = _e467;
        if !(_e467) {
            let _e469 = aMat_1;
            phi_1243_ = (_e469 == 17f);
        }
        let _e472 = phi_1243_;
        if _e472 {
            let _e474 = aPos_1[2u];
            let _e476 = unnamed.uWashStation;
            along = (_e474 * _e476);
            let _e479 = aPos_1[2u];
            let _e481 = aPos_1[1u];
            let _e482 = along;
            let _e485 = along;
            let _e489 = along;
            let _e492 = along;
            vUV = vec2<f32>(_e479, ((_e481 - ((0.18f * max(0f, _e482)) * max(0f, _e485))) - ((0.045f * min(0f, _e489)) * min(0f, _e492))));
        } else {
            let _e497 = tarredEnd;
            phi_1281_ = _e497;
            if !(_e497) {
                let _e499 = aMat_1;
                phi_1281_ = (_e499 == 18f);
            }
            let _e502 = phi_1281_;
            phi_1289_ = _e502;
            if !(_e502) {
                let _e505 = aNor_1[2u];
                phi_1289_ = (abs(_e505) > 0.88f);
            }
            let _e509 = phi_1289_;
            if _e509 {
                let _e510 = aPos_1;
                local_3 = _e510.xy;
            } else {
                let _e513 = aPos_1[2u];
                let _e515 = aNor_1[1u];
                if (abs(_e515) > 0.72f) {
                    let _e519 = aPos_1[0u];
                    local_4 = _e519;
                } else {
                    let _e521 = aPos_1[1u];
                    local_4 = _e521;
                }
                let _e522 = local_4;
                local_3 = vec2<f32>(_e513, _e522);
            }
            let _e524 = local_3;
            vUV = _e524;
        }
        let _e525 = tarredSide;
        let _e526 = tarredEnd;
        let _e527 = (_e525 || _e526);
        phi_1321_ = _e527;
        if !(_e527) {
            let _e529 = aMat_1;
            phi_1321_ = (_e529 == 17f);
        }
        let _e532 = phi_1321_;
        phi_1327_ = _e532;
        if !(_e532) {
            let _e534 = aMat_1;
            phi_1327_ = (_e534 == 18f);
        }
        let _e537 = phi_1327_;
        if _e537 {
            let _e539 = aPos_1[2u];
            let _e542 = unnamed.uWashStation;
            station_1 = clamp((2f + ((2f * _e539) * _e542)), 0f, 4f);
            let _e546 = station_1;
            i_1 = min(i32(_e546), 3i);
            let _e549 = i_1;
            let _e552 = unnamed.uHullWash[_e549];
            let _e553 = i_1;
            let _e557 = unnamed.uHullWash[(_e553 + 1i)];
            let _e558 = station_1;
            let _e559 = i_1;
            levels = mix(_e552, _e557, vec4((_e558 - f32(_e559))));
            let _e564 = levels;
            let _e566 = levels;
            let _e569 = aPos_1[0u];
            let _e574 = aPos_1[1u];
            vWash = (mix(_e564.zw, _e566.xy, vec2(smoothstep(-0.39f, 0.39f, _e569))) - vec2(_e574));
        }
    }
    let _e577 = aMat_1;
    if (_e577 == 40f) {
        let _e580 = aNor_1[1u];
        if (abs(_e580) > 0.72f) {
            let _e583 = aPos_1;
            local_5 = _e583.zx;
        } else {
            let _e586 = aNor_1[0u];
            if (abs(_e586) > 0.72f) {
                let _e590 = aPos_1[2u];
                local_6 = _e590;
            } else {
                let _e592 = aPos_1[0u];
                local_6 = _e592;
            }
            let _e593 = local_6;
            let _e595 = aPos_1[1u];
            local_5 = vec2<f32>(_e593, _e595);
        }
        let _e597 = local_5;
        vUV = _e597;
    }
    let _e598 = aMat_1;
    let _e599 = (_e598 == 41f);
    phi_1415_ = _e599;
    if !(_e599) {
        let _e601 = aMat_1;
        phi_1415_ = (_e601 == 42f);
    }
    let _e604 = phi_1415_;
    if _e604 {
        let _e606 = aPos_1[0u];
        let _e608 = aPos_1[2u];
        let _e612 = aPos_1[1u];
        let _e614 = aPos_1[2u];
        vUV = vec2<f32>((_e606 + (0.38f * _e608)), (_e612 + (0.32f * _e614)));
    }
    let _e618 = aMat_1;
    let _e619 = (_e618 > 0.5f);
    phi_1438_ = _e619;
    if _e619 {
        let _e620 = aMat_1;
        phi_1438_ = (_e620 < 1.5f);
    }
    let _e623 = phi_1438_;
    canvas = _e623;
    let _e624 = aMat_1;
    if (_e624 == 22f) {
        let _e626 = aCol_1;
        vUV = _e626.xy;
    }
    let _e628 = aMat_1;
    if (_e628 == 36f) {
        let _e631 = aPos_1[0u];
        let _e633 = aPos_1[1u];
        let _e636 = aPos_1;
        let _e640 = aPos_1[2u];
        vUV = vec2<f32>((_e631 + (0.63f * _e633)), (length(_e636.xy) + (0.58f * _e640)));
    }
    let _e644 = aMat_1;
    if (_e644 == 37f) {
        let _e647 = aPos_1[0u];
        let _e649 = aPos_1[1u];
        a = (floor(((atan2(_e647, _e649) / 0.7853982f) + 0.5f)) * 0.7853982f);
        let _e655 = aPos_1;
        let _e657 = a;
        let _e659 = a;
        let _e663 = aPos_1;
        let _e665 = a;
        let _e667 = a;
        let _e673 = aPos_1[2u];
        vUV = vec2<f32>(dot(_e655.xy, vec2<f32>(sin(_e657), cos(_e659))), (dot(_e663.xy, vec2<f32>(cos(_e665), -(sin(_e667)))) + (0.65f * _e673)));
    }
    let _e677 = aMat_1;
    if (_e677 == 23f) {
        let _e679 = aPos_1;
        vUV = _e679.xy;
    }
    let _e681 = aMat_1;
    if (_e681 == 46f) {
        let _e684 = aNor_1[1u];
        if (abs(_e684) > 0.72f) {
            let _e687 = aPos_1;
            local_7 = _e687.xz;
        } else {
            let _e690 = aNor_1[0u];
            if (abs(_e690) > 0.72f) {
                let _e693 = aPos_1;
                local_8 = _e693.yz;
            } else {
                let _e695 = aPos_1;
                local_8 = _e695.yx;
            }
            let _e697 = local_8;
            local_7 = _e697;
        }
        let _e698 = local_7;
        vUV = _e698;
    }
    let _e699 = aMat_1;
    if (_e699 == 44f) {
        let _e701 = aPos_1;
        let _e704 = (length(_e701.xz) < 2.6f);
        phi_1557_ = _e704;
        if _e704 {
            let _e706 = aPos_1[1u];
            phi_1557_ = (_e706 > 0.2f);
        }
        let _e709 = phi_1557_;
        if _e709 {
            let _e711 = aPos_1[2u];
            let _e713 = aPos_1[0u];
            let _e717 = aPos_1[1u];
            local_9 = vec2<f32>((atan2(_e711, _e713) * 2.3f), _e717);
        } else {
            let _e720 = aNor_1[1u];
            if (abs(_e720) > 0.6f) {
                let _e724 = aPos_1[0u];
                let _e726 = aPos_1[2u];
                local_10 = vec2<f32>(_e724, (_e726 + 100f));
            } else {
                let _e730 = aNor_1[0u];
                if (abs(_e730) > 0.6f) {
                    let _e734 = aPos_1[2u];
                    let _e736 = aPos_1[1u];
                    local_11 = vec2<f32>(_e734, (_e736 + 100f));
                } else {
                    let _e740 = aPos_1[0u];
                    let _e742 = aPos_1[1u];
                    local_11 = vec2<f32>(_e740, (_e742 + 100f));
                }
                let _e745 = local_11;
                local_10 = _e745;
            }
            let _e746 = local_10;
            local_9 = _e746;
        }
        let _e747 = local_9;
        vUV = _e747;
    }
    let _e749 = unnamed.uRigKind;
    if (_e749 == 5f) {
        let _e751 = canvas;
        if _e751 {
            let _e752 = aCol_1;
            local_12 = _e752.xy;
        } else {
            local_12 = vec2<f32>(0f, 0f);
        }
        let _e754 = local_12;
        uv_2 = _e754;
        let _e755 = canvas;
        if !(_e755) {
            let _e758 = p_1[2u];
            let _e761 = unnamed.uGaffFoot[1u];
            let _e765 = unnamed.uGaffFoot[3u];
            let _e768 = unnamed.uGaffFoot[1u];
            uv_2[0u] = clamp(((_e758 - _e761) / (_e765 - _e768)), 0f, 1f);
            i_2 = 0i;
            loop {
                let _e773 = i_2;
                if (_e773 < 2i) {
                    let _e776 = unnamed.uGaffFoot;
                    let _e779 = unnamed.uGaffFoot;
                    let _e782 = uv_2[0u];
                    foot_1 = mix(_e776.xy, _e779.zw, vec2(_e782));
                    let _e786 = unnamed.uGaffHead;
                    let _e789 = unnamed.uGaffHead;
                    let _e792 = uv_2[0u];
                    head_1 = mix(_e786.xy, _e789.zw, vec2(_e792));
                    let _e796 = p_1[1u];
                    let _e798 = foot_1[0u];
                    let _e801 = head_1[0u];
                    let _e803 = foot_1[0u];
                    uv_2[1u] = clamp(((_e796 - _e798) / (_e801 - _e803)), 0f, 1f);
                    let _e809 = unnamed.uGaffFoot;
                    let _e812 = unnamed.uGaffHead;
                    let _e815 = uv_2[1u];
                    left = mix(_e809.xy, _e812.xy, vec2(_e815));
                    let _e819 = unnamed.uGaffFoot;
                    let _e822 = unnamed.uGaffHead;
                    let _e825 = uv_2[1u];
                    right = mix(_e819.zw, _e822.zw, vec2(_e825));
                    let _e829 = p_1[2u];
                    let _e831 = left[1u];
                    let _e834 = right[1u];
                    let _e836 = left[1u];
                    uv_2[0u] = clamp(((_e829 - _e831) / (_e834 - _e836)), 0f, 1f);
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e841 = i_2;
                    i_2 = (_e841 + 1i);
                }
            }
        }
        let _e844 = uv_2[0u];
        u_2 = _e844;
        let _e846 = uv_2[1u];
        v_2 = _e846;
        let _e848 = unnamed.uGaffFoot;
        let _e851 = unnamed.uGaffFoot;
        let _e853 = u_2;
        foot_2 = mix(_e848.xy, _e851.zw, vec2(_e853));
        let _e857 = unnamed.uGaffHead;
        let _e860 = unnamed.uGaffHead;
        let _e862 = u_2;
        head_2 = mix(_e857.xy, _e860.zw, vec2(_e862));
        let _e865 = canvas;
        phi_1755_ = _e865;
        if !(_e865) {
            let _e867 = aMat_1;
            phi_1755_ = (_e867 == 20f);
        }
        let _e870 = phi_1755_;
        if _e870 {
            let _e871 = uv_2;
            param_14 = _e871;
            let _e872 = gaffSurface_u0028_vf2_u003b((&param_14));
            surface = _e872;
            let _e873 = surface;
            let _e874 = foot_2;
            let _e875 = head_2;
            let _e876 = v_2;
            let _e878 = mix(_e874, _e875, vec2(_e876));
            let _e883 = p_1;
            p_1 = (_e883 + (_e873 - vec3<f32>(0f, _e878.x, _e878.y)));
            let _e885 = canvas;
            if _e885 {
                let _e886 = uv_2;
                vUV = _e886;
                let _e887 = u_2;
                du = select(0.003f, -0.003f, (_e887 > 0.996f));
                let _e890 = v_2;
                dv = select(0.003f, -0.003f, (_e890 > 0.996f));
                let _e893 = uv_2;
                let _e894 = du;
                param_15 = (_e893 + vec2<f32>(_e894, 0f));
                let _e897 = gaffSurface_u0028_vf2_u003b((&param_15));
                let _e898 = surface;
                let _e900 = du;
                tu = ((_e897 - _e898) / vec3(_e900));
                let _e903 = uv_2;
                let _e904 = dv;
                param_16 = (_e903 + vec2<f32>(0f, _e904));
                let _e907 = gaffSurface_u0028_vf2_u003b((&param_16));
                let _e908 = surface;
                let _e910 = dv;
                tv = ((_e907 - _e908) / vec3(_e910));
                let _e913 = tu;
                let _e914 = tv;
                n = normalize((cross(_e913, _e914) + vec3<f32>(0.000001f, 0f, 0f)));
            }
        } else {
            let _e918 = v_2;
            if (_e918 > 0.955f) {
                let _e921 = unnamed.uGaffShift;
                let _e924 = unnamed.uGaffShift;
                let _e926 = u_2;
                let _e929 = p_1;
                let _e931 = (_e929.yz + mix(_e921.xy, _e924.zw, vec2(_e926)));
                p_1[1u] = _e931.x;
                p_1[2u] = _e931.y;
            } else {
                let _e936 = v_2;
                if (_e936 > 0.045f) {
                    let _e938 = uv_2;
                    param_17 = _e938;
                    let _e939 = gaffSurface_u0028_vf2_u003b((&param_17));
                    let _e941 = foot_2;
                    let _e942 = head_2;
                    let _e943 = v_2;
                    let _e947 = p_1;
                    let _e949 = (_e947.yz + (_e939.yz - mix(_e941, _e942, vec2(_e943))));
                    p_1[1u] = _e949.x;
                    p_1[2u] = _e949.y;
                }
            }
        }
    } else {
        let _e955 = unnamed.uRigKind;
        if (_e955 == 4f) {
            let _e957 = canvas;
            if _e957 {
                let _e959 = aCol_1[0u];
                local_13 = _e959;
            } else {
                let _e960 = aMat_1;
                local_13 = select(0f, 1f, (_e960 == 16f));
            }
            let _e963 = local_13;
            across_1 = _e963;
            let _e966 = unnamed.uReef[1u];
            let _e969 = across_1;
            turn = ((-1.53f * (1f - _e966)) * _e969);
            let _e971 = turn;
            let _e973 = turn;
            let _e975 = turn;
            let _e978 = turn;
            fold = mat2x2<f32>(vec2<f32>(cos(_e971), sin(_e973)), vec2<f32>(-(sin(_e975)), cos(_e978)));
            let _e985 = unnamed.uReef[0u];
            let _e988 = unnamed.uJib[0u];
            throat_1 = vec2<f32>(_e985, _e988);
            let _e990 = throat_1;
            let _e991 = fold;
            let _e992 = p_1;
            let _e994 = throat_1;
            let _e997 = (_e990 + (_e991 * (_e992.yz - _e994)));
            p_1[1u] = _e997.x;
            p_1[2u] = _e997.y;
            let _e1002 = fold;
            let _e1003 = n;
            let _e1005 = (_e1002 * _e1003.yz);
            n[1u] = _e1005.x;
            n[2u] = _e1005.y;
            let _e1010 = canvas;
            if _e1010 {
                let _e1012 = aPos_1[2u];
                let _e1014 = throat_1[1u];
                let _e1017 = aPos_1[1u];
                let _e1019 = throat_1[0u];
                vUV = vec2<f32>((_e1012 - _e1014), (_e1017 - _e1019));
                let _e1022 = across_1;
                let _e1026 = aCol_1[1u];
                freedom = (sin((3.14159f * _e1022)) * smoothstep(0.015f, 0.5f, _e1026));
                let _e1029 = across_1;
                let _e1032 = unnamed.uSailFlow[2u];
                let _e1035 = aCol_1[1u];
                param_18 = ((_e1029 * _e1032) + (0.54f * _e1035));
                let _e1038 = leechWave_u0028_f1_u003b((&param_18));
                edgeWave = _e1038;
                let _e1039 = freedom;
                let _e1041 = unnamed.uBillow;
                let _e1044 = aCol_1[1u];
                let _e1051 = unnamed.uLuff;
                let _e1054 = aCol_1[1u];
                let _e1056 = edgeWave;
                let _e1061 = unnamed.uSailFlow[0u];
                let _e1064 = p_1[2u];
                let _e1066 = throat_1[1u];
                let _e1070 = aCol_1[1u];
                let _e1075 = p_1[0u];
                p_1[0u] = (_e1075 + (_e1039 * ((((_e1041 * 0.57f) * (0.3f + (0.7f * sin((2.36f * _e1044))))) + (((0.088f * _e1051) * _e1054) * _e1056)) + ((sin(_e1061) * (_e1064 - _e1066)) * _e1070))));
                let _e1078 = freedom;
                let _e1082 = unnamed.uReef[1u];
                let _e1085 = across_1;
                let _e1090 = p_1[0u];
                p_1[0u] = (_e1090 + (((_e1078 * 0.055f) * (1f - _e1082)) * sin((_e1085 * 35f))));
            } else {
                let _e1094 = aPos_1[2u];
                let _e1096 = aPos_1[0u];
                let _e1099 = aPos_1[1u];
                vUV = vec2<f32>(_e1094, ((_e1096 * 0.46f) + _e1099));
            }
        } else {
            let _e1102 = canvas;
            phi_2042_ = _e1102;
            if !(_e1102) {
                let _e1105 = unnamed.uRigKind;
                phi_2042_ = (_e1105 == 3f);
            }
            let _e1108 = phi_2042_;
            if _e1108 {
                let _e1110 = aCol_1[0u];
                u_3 = _e1110;
                let _e1112 = aCol_1[1u];
                v_3 = _e1112;
                let _e1115 = unnamed.uReef[1u];
                area_2 = _e1115;
                let _e1116 = area_2;
                gather = (1f - _e1116);
                let _e1118 = area_2;
                hoist = mix(0.035f, 1f, _e1118);
                let _e1121 = unnamed.uRigKind;
                if (_e1121 == 3f) {
                    let _e1125 = unnamed.uReef[0u];
                    let _e1127 = aBatten_1[0u];
                    let _e1130 = unnamed.uReef[0u];
                    let _e1132 = hoist;
                    let _e1136 = p_1[1u];
                    let _e1138 = aBatten_1[0u];
                    p_1[1u] = ((_e1125 + ((_e1127 - _e1130) * _e1132)) + (_e1136 - _e1138));
                    let _e1143 = aBatten_1[1u];
                    let _e1145 = aBatten_1[1u];
                    let _e1147 = hoist;
                    let _e1148 = hoist;
                    let _e1155 = p_1[2u];
                    p_1[2u] = (_e1155 * sqrt((1f + ((_e1143 * _e1145) * (1f - (_e1147 * _e1148))))));
                } else {
                    let _e1159 = unnamed.uRigKind;
                    if (_e1159 != 1f) {
                        let _e1163 = unnamed.uReef[0u];
                        let _e1165 = p_1[1u];
                        let _e1168 = unnamed.uReef[0u];
                        let _e1170 = hoist;
                        p_1[1u] = (_e1163 + ((_e1165 - _e1168) * _e1170));
                    }
                }
                let _e1174 = canvas;
                if _e1174 {
                    let _e1175 = aCol_1;
                    vUV = _e1175.xy;
                    let _e1177 = u_3;
                    let _e1179 = u_3;
                    arc_1 = ((4f * _e1177) * (1f - _e1179));
                    let _e1183 = unnamed.uRigKind;
                    if (_e1183 == 2f) {
                        let _e1185 = v_3;
                        loose_1 = (1f - _e1185);
                        let _e1187 = u_3;
                        let _e1188 = v_3;
                        param_19 = vec2<f32>(_e1187, _e1188);
                        let _e1191 = aCol_1[2u];
                        param_20 = _e1191;
                        let _e1193 = aPos_1[0u];
                        param_21 = _e1193;
                        let _e1194 = squareDrape_u0028_vf2_u003b_f1_u003b_f1_u003b_vf2_u003b((&param_19), (&param_20), (&param_21), (&param_22));
                        let _e1195 = param_22;
                        depthSlope = _e1195;
                        let _e1196 = p_1;
                        let _e1198 = (_e1196.yz + _e1194);
                        p_1[1u] = _e1198.x;
                        p_1[2u] = _e1198.y;
                        let _e1203 = area_2;
                        let _e1204 = (_e1203 > 0.88f);
                        phi_2165_ = _e1204;
                        if _e1204 {
                            let _e1206 = aNor_1[2u];
                            phi_2165_ = (abs(_e1206) > 0.04f);
                        }
                        let _e1210 = phi_2165_;
                        if _e1210 {
                            let _e1212 = unnamed.uSailSize;
                            let _e1213 = hoist;
                            size = max(vec2<f32>(0.01f, 0.01f), (_e1212 * vec2<f32>(1f, _e1213)));
                            let _e1217 = aNor_1;
                            let _e1220 = aNor_1[2u];
                            let _e1223 = depthSlope;
                            let _e1224 = size;
                            let _e1226 = ((_e1217.xy / vec2(_e1220)) - (_e1223 / _e1224));
                            n = normalize(vec3<f32>(_e1226.x, _e1226.y, 1f));
                        }
                        let _e1233 = unnamed.uCanvasMetres[0u];
                        if (_e1233 > 0f) {
                            let _e1237 = unnamed.uReef[0u];
                            phase_2 = fract((_e1237 * 0.325f));
                            let _e1240 = gather;
                            if (_e1240 > 0.0001f) {
                                let _e1242 = gather;
                                free = max(0.08f, (1f - (0.92f * _e1242)));
                                let _e1246 = v_3;
                                let _e1247 = free;
                                let _e1249 = free;
                                bunchedV = clamp(((_e1246 - _e1247) / ((1f - _e1249) + 0.00001f)), 0f, 1f);
                                let _e1254 = v_3;
                                let _e1255 = free;
                                exposed = clamp((1f - (_e1254 / _e1255)), 0f, 1f);
                                let _e1261 = unnamed.uReef[0u];
                                let _e1263 = p_1[1u];
                                let _e1266 = unnamed.uReef[0u];
                                let _e1268 = exposed;
                                let _e1270 = v_3;
                                p_1[1u] = (_e1261 + (((_e1263 - _e1266) * _e1268) / max(0.0001f, (1f - _e1270))));
                                let _e1276 = u_3;
                                let _e1279 = unnamed.uGaskets[0u];
                                span_1 = (_e1276 * _e1279);
                                let _e1281 = span_1;
                                bay = fract(_e1281);
                                let _e1283 = span_1;
                                let _e1286 = phase_2;
                                offset = (0.2f * sin(((floor(_e1283) * 2.33f) + (_e1286 * 5.3f))));
                                let _e1291 = bay;
                                let _e1292 = offset;
                                let _e1293 = bay;
                                let _e1295 = bay;
                                pocket = pow(max(sin((3.14159f * (_e1291 + ((_e1292 * _e1293) * (1f - _e1295))))), 0f), 0.7f);
                                let _e1303 = pocket;
                                let _e1304 = span_1;
                                let _e1307 = phase_2;
                                fullness = (_e1303 * (0.81f + (0.26f * sin(((floor(_e1304) * 1.97f) + (_e1307 * 4f))))));
                                let _e1316 = unnamed.uGaskets[1u];
                                let _e1317 = fullness;
                                let _e1321 = gather;
                                depth_1 = ((_e1316 * (0.16f + (0.84f * _e1317))) * _e1321);
                                let _e1323 = bunchedV;
                                loop_ = sin((3.14159f * _e1323));
                                let _e1326 = bunchedV;
                                let _e1328 = pocket;
                                let _e1331 = span_1;
                                fold_1 = sin((((9.42478f * _e1326) + (1.9f * _e1328)) + (0.45f * sin((_e1331 * 2f)))));
                                let _e1338 = p_1[0u];
                                let _e1339 = u_3;
                                let _e1343 = unnamed.uCanvasMetres[0u];
                                let _e1345 = gather;
                                let _e1346 = exposed;
                                p_1[0u] = mix(_e1338, ((_e1339 - 0.5f) * _e1343), (_e1345 * (1f - _e1346)));
                                let _e1351 = depth_1;
                                let _e1352 = loop_;
                                let _e1354 = fold_1;
                                let _e1359 = p_1[1u];
                                p_1[1u] = (_e1359 - ((_e1351 * _e1352) * (1f + (0.085f * _e1354))));
                                let _e1363 = p_1[2u];
                                let _e1365 = aPos_1[2u];
                                let _e1366 = free;
                                let _e1367 = gather;
                                let _e1370 = free;
                                let _e1371 = v_3;
                                p_1[2u] = mix(_e1363, _e1365, smoothstep((_e1366 - (0.045f * _e1367)), _e1370, _e1371));
                                let _e1375 = depth_1;
                                let _e1376 = bunchedV;
                                let _e1380 = loop_;
                                let _e1382 = fold_1;
                                let _e1387 = p_1[2u];
                                p_1[2u] = (_e1387 + (_e1375 * ((0.52f * sin((6.28318f * _e1376))) + ((0.23f * _e1380) * _e1382))));
                            }
                        }
                    } else {
                        let _e1392 = unnamed.uJib[1u];
                        let _e1393 = v_3;
                        luffZ = (_e1392 * _e1393);
                        let _e1396 = p_1[2u];
                        let _e1397 = luffZ;
                        chord_1 = (_e1396 - _e1397);
                        let _e1400 = unnamed.uRigKind;
                        if (_e1400 == 1f) {
                            let _e1404 = unnamed.uReef[0u];
                            let _e1407 = unnamed.uJib[2u];
                            let _e1408 = v_3;
                            alongStay = mix(_e1404, _e1407, _e1408);
                            let _e1410 = alongStay;
                            let _e1412 = p_1[1u];
                            let _e1413 = area_2;
                            p_1[1u] = mix(_e1410, _e1412, _e1413);
                            let _e1416 = area_2;
                            let _e1417 = chord_1;
                            chord_1 = (_e1417 * _e1416);
                            let _e1420 = p_1[0u];
                            let _e1421 = area_2;
                            let _e1423 = gather;
                            let _e1425 = v_3;
                            let _e1428 = u_3;
                            p_1[0u] = ((_e1420 * _e1421) + (((0.04f * _e1423) * (1f - _e1425)) * sin((6.28318f * _e1428))));
                            let _e1434 = gather;
                            let _e1436 = v_3;
                            let _e1439 = u_3;
                            let _e1444 = chord_1;
                            chord_1 = (_e1444 + (((0.04f * _e1434) * (1f - _e1436)) * (cos((6.28318f * _e1439)) - 1f)));
                        }
                        let _e1447 = aCol_1[2u];
                        freedom_1 = (1f - _e1447);
                        let _e1449 = u_3;
                        let _e1451 = chord_1;
                        let _e1455 = v_3;
                        let _e1457 = v_3;
                        leech = (((smoothstep(0f, 0.28f, _e1449) * smoothstep(0.07f, 0.25f, abs(_e1451))) * _e1455) * _e1457);
                        let _e1461 = unnamed.uJib[0u];
                        let _e1464 = unnamed.uSailFlow[0u];
                        let _e1465 = leech;
                        let _e1467 = freedom_1;
                        twist_1 = (_e1461 + ((_e1464 * _e1465) * _e1467));
                        let _e1470 = v_3;
                        mid_1 = sin((3.14159f * _e1470));
                        let _e1473 = arc_1;
                        let _e1474 = u_3;
                        let _e1478 = v_3;
                        let _e1481 = mid_1;
                        draft_2 = ((_e1473 * (1.32f - (0.7f * _e1474))) * ((0.18f * (1f - _e1478)) + (0.82f * _e1481)));
                        let _e1485 = u_3;
                        let _e1487 = u_3;
                        let _e1489 = mid_1;
                        let _e1492 = unnamed.uLuff;
                        let _e1494 = u_3;
                        let _e1497 = unnamed.uSailFlow[2u];
                        let _e1499 = v_3;
                        param_23 = ((_e1494 * _e1497) + (0.39f * _e1499));
                        let _e1502 = leechWave_u0028_f1_u003b((&param_23));
                        flutter_1 = (((((0.112f * _e1485) * _e1487) * _e1489) * _e1492) * _e1502);
                        let _e1505 = unnamed.uRigKind;
                        pocket_1 = select(0.76f, 1.55f, (_e1505 == 3f));
                        let _e1508 = freedom_1;
                        let _e1510 = unnamed.uBillow;
                        let _e1511 = pocket_1;
                        let _e1513 = draft_2;
                        let _e1515 = flutter_1;
                        flex = (_e1508 * (((_e1510 * _e1511) * _e1513) + _e1515));
                        let _e1519 = unnamed.uRigKind;
                        if (_e1519 == 3f) {
                            let _e1521 = v_3;
                            bay_1 = fract((_e1521 * 6f));
                            let _e1524 = bay_1;
                            let _e1527 = bay_1;
                            round_ = (sin((3.14159f * _e1524)) * (1.18f - (0.36f * _e1527)));
                            let _e1533 = unnamed.uSailSize[1u];
                            let _e1536 = unnamed.uBillow;
                            let _e1538 = arc_1;
                            let _e1540 = round_;
                            let _e1542 = flex;
                            flex = (_e1542 + ((((0.047f * _e1533) * _e1536) * _e1538) * _e1540));
                        }
                        let _e1545 = unnamed.uRigKind;
                        let _e1546 = (_e1545 == 1f);
                        phi_2554_ = _e1546;
                        if _e1546 {
                            let _e1549 = unnamed.uCanvasMetres[0u];
                            phi_2554_ = (_e1549 > 0f);
                        }
                        let _e1552 = phi_2554_;
                        if _e1552 {
                            let _e1553 = v_3;
                            let _e1554 = u_3;
                            ray_1 = atan2(_e1553, (1.14f - _e1554));
                            let _e1557 = ray_1;
                            let _e1559 = v_3;
                            let _e1563 = ray_1;
                            ridge = (sin(((16f * _e1557) + (2f * _e1559))) + (0.22f * sin(((27f * _e1563) - 0.75f))));
                            let _e1571 = unnamed.uCanvasMetres[0u];
                            let _e1574 = unnamed.uCanvasMetres[1u];
                            clothDepth = (min(_e1571, _e1574) * 0.089f);
                            let _e1577 = clothDepth;
                            let _e1578 = arc_1;
                            let _e1580 = v_3;
                            let _e1583 = mid_1;
                            let _e1587 = ridge;
                            let _e1589 = area_2;
                            let _e1591 = flex;
                            flex = (_e1591 + (((((_e1577 * _e1578) * (1f - _e1580)) * (0.18f + (0.82f * _e1583))) * _e1587) * _e1589));
                        }
                        let _e1594 = unnamed.uRigKind;
                        if (_e1594 == 0f) {
                            let _e1596 = gather;
                            let _e1598 = arc_1;
                            let _e1600 = v_3;
                            let _e1604 = flex;
                            flex = (_e1604 + (((_e1596 * 0.09f) * _e1598) * sin((_e1600 * 32f))));
                        }
                        let _e1607 = p_1[0u];
                        let _e1608 = flex;
                        localX = (_e1607 + _e1608);
                        let _e1610 = twist_1;
                        let _e1612 = localX;
                        let _e1614 = twist_1;
                        let _e1616 = chord_1;
                        p_1[0u] = ((cos(_e1610) * _e1612) + (sin(_e1614) * _e1616));
                        let _e1620 = luffZ;
                        let _e1621 = twist_1;
                        let _e1623 = localX;
                        let _e1626 = twist_1;
                        let _e1628 = chord_1;
                        p_1[2u] = ((_e1620 - (sin(_e1621) * _e1623)) + (cos(_e1626) * _e1628));
                    }
                }
            }
        }
    }
    let _e1632 = aMat_1;
    let _e1633 = (_e1632 == 20f);
    phi_2652_ = _e1633;
    if _e1633 {
        let _e1635 = unnamed.uRigKind;
        phi_2652_ = (_e1635 == 2f);
    }
    let _e1638 = phi_2652_;
    phi_2658_ = _e1638;
    if _e1638 {
        let _e1641 = unnamed.uCanvasMetres[0u];
        phi_2658_ = (_e1641 > 0f);
    }
    let _e1644 = phi_2658_;
    if _e1644 {
        let _e1647 = unnamed.uReef[0u];
        spar = vec2<f32>((_e1647 + 0.035f), 0.34f);
        let _e1650 = spar;
        let _e1651 = p_1;
        let _e1655 = unnamed.uReef[1u];
        let _e1658 = mix(_e1650, _e1651.yz, vec2((1f - _e1655)));
        p_1[1u] = _e1658.x;
        p_1[2u] = _e1658.y;
    }
    let _e1663 = aMat_1;
    if (_e1663 == 14f) {
        let _e1666 = aNor_1[0u];
        t = _e1666;
        let _e1668 = aNor_1[1u];
        len = _e1668;
        let _e1670 = aNor_1[2u];
        hem_1 = _e1670;
        let _e1672 = unnamed.uApparent;
        breeze = length(_e1672);
        let _e1674 = breeze;
        let _e1675 = breeze;
        let _e1676 = breeze;
        extension = (_e1674 / sqrt(((_e1675 * _e1676) + 3f)));
        let _e1682 = unnamed.uApparent;
        let _e1683 = breeze;
        flow = (_e1682 / vec2(max(_e1683, 0.01f)));
        let _e1688 = unnamed.uT;
        let _e1690 = t;
        let _e1691 = breeze;
        let _e1697 = hem_1;
        phase_3 = (((_e1688 * 8.1f) - (_e1690 * (6f + (min(_e1691, 12f) * 0.32f)))) + (0.7f * _e1697));
        let _e1700 = extension;
        let _e1701 = extension;
        slack_2 = sqrt(max(0f, (1f - (_e1700 * _e1701))));
        let _e1706 = phase_3;
        let _e1708 = phase_3;
        let _e1714 = t;
        let _e1716 = t;
        let _e1718 = len;
        let _e1720 = extension;
        wave = ((((((sin(_e1706) + (0.26f * sin((2.3f * _e1708)))) * 0.075f) * _e1714) * _e1716) * _e1718) * _e1720);
        let _e1722 = t;
        let _e1723 = len;
        let _e1726 = p_1[2u];
        p_1[2u] = (_e1726 + (_e1722 * _e1723));
        let _e1729 = flow;
        let _e1730 = t;
        let _e1732 = len;
        let _e1734 = extension;
        let _e1737 = flow[1u];
        let _e1739 = flow[0u];
        let _e1742 = wave;
        let _e1745 = p_1;
        let _e1747 = (_e1745.xz + ((((_e1729 * _e1730) * _e1732) * _e1734) + (vec2<f32>(_e1737, -(_e1739)) * _e1742)));
        p_1[0u] = _e1747.x;
        p_1[2u] = _e1747.y;
        let _e1752 = len;
        let _e1754 = t;
        let _e1756 = slack_2;
        let _e1759 = p_1[2u];
        p_1[2u] = (_e1759 - (((0.09f * _e1752) * _e1754) * _e1756));
        let _e1762 = len;
        let _e1763 = t;
        let _e1765 = slack_2;
        let _e1767 = t;
        let _e1772 = p_1[1u];
        p_1[1u] = (_e1772 - (((_e1762 * _e1763) * _e1765) * (0.65f + (0.32f * _e1767))));
        n = vec3<f32>(1f, 0f, 0f);
    }
    let _e1775 = aMat_1;
    let _e1776 = (_e1775 > 5.5f);
    phi_2816_ = _e1776;
    if _e1776 {
        let _e1777 = aMat_1;
        phi_2816_ = (_e1777 < 6.5f);
    }
    let _e1780 = phi_2816_;
    if _e1780 {
        let _e1782 = p_1[2u];
        zt = max((-(_e1782) - 1f), 0f);
        let _e1787 = unnamed.uBend;
        let _e1788 = zt;
        let _e1790 = zt;
        let _e1794 = unnamed.uFluke;
        let _e1796 = p_1[2u];
        let _e1801 = p_1[2u];
        let _e1808 = p_1[1u];
        p_1[1u] = (_e1808 + ((((_e1787 * _e1788) * _e1790) * 0.035f) + (((_e1794 * smoothstep(4f, 7.6f, -(_e1796))) * (-(_e1801) - 4f)) * 0.35f)));
    }
    let _e1812 = unnamed.uModel;
    let _e1813 = p_1;
    param_24 = _e1813;
    let _e1814 = flexRigPoint_u0028_vf3_u003b((&param_24));
    w = (_e1812 * vec4<f32>(_e1814.x, _e1814.y, _e1814.z, 1f));
    let _e1820 = w;
    vW = _e1820.xyz;
    let _e1823 = unnamed.uModel;
    let _e1831 = n;
    vN = (mat3x3<f32>(_e1823[0].xyz, _e1823[1].xyz, _e1823[2].xyz) * _e1831);
    let _e1833 = aCol_1;
    vC = _e1833;
    let _e1834 = washDeck;
    phi_2898_ = _e1834;
    if !(_e1834) {
        let _e1837 = unnamed.uRigKind;
        let _e1838 = (_e1837 == 4f);
        phi_2897_ = _e1838;
        if _e1838 {
            let _e1839 = aMat_1;
            phi_2897_ = (_e1839 == 16f);
        }
        let _e1842 = phi_2897_;
        phi_2898_ = _e1842;
    }
    let _e1844 = phi_2898_;
    let _e1845 = aMat_1;
    vM = select(_e1845, 15f, _e1844);
    let _e1847 = aMat_1;
    if (_e1847 == 20f) {
        vM = 2f;
    }
    let _e1849 = w;
    let _e1852 = unnamed.uCamXZ;
    rel = (_e1849.xz - _e1852);
    let _e1854 = rel;
    let _e1855 = rel;
    let _e1859 = w[1u];
    w[1u] = (_e1859 - (dot(_e1854, _e1855) * 0.00000007848f));
    let _e1863 = unnamed.uVP;
    let _e1864 = w;
    unnamed_1.gl_Position = (_e1863 * _e1864);
    return;
}

@vertex 
fn main(@location(0) aPos: vec3<f32>, @location(1) aNor: vec3<f32>, @location(3) aMat: f32, @location(2) aCol: vec3<f32>, @location(4) aSleeveUV: vec2<f32>, @location(5) aBatten: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aPos_1 = aPos;
    aNor_1 = aNor;
    aMat_1 = aMat;
    aCol_1 = aCol;
    aSleeveUV_1 = aSleeveUV;
    aBatten_1 = aBatten;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e27 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e27);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e29 = vUV;
    let _e30 = vWash;
    let _e31 = vW;
    let _e32 = vN;
    let _e33 = vC;
    let _e34 = vM;
    let _e35 = unnamed_1.gl_Position;
    return VertexOutput(_e29, _e30, _e31, _e32, _e33, _e34, _e35);
}
