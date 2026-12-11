// Hand-maintained temple water column. Frozen GLSL: 5d56a38, 259471998989.
// The short functions retain the translated arithmetic. The march and pointer calls stay in their
// original order: an earlier rewrite exceeded one 8-bit level on Metal in temple routes 19/20.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uInvVP: mat4x4<f32>,
    uVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uCamPos: vec3<f32>,
    uT: f32,
    uDay: f32,
    uElderWeather: f32,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @builtin(frag_depth) member_1: f32,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;
var<private> gl_FragDepth: f32 = 0f;

// Return the near end of the ray segment inside a submerged tube, plus its visible chord.
fn trenchTube(ro: ptr<function, vec3<f32>>, rd: ptr<function, vec3<f32>>, a: ptr<function, vec3<f32>>, b: ptr<function, vec3<f32>>, radius: ptr<function, f32>) -> vec2<f32> {
    var axis: vec3<f32>;
    var w: vec3<f32>;
    var ad: f32;
    var aa: f32;
    var dw: f32;
    var u: f32;
    var t: f32;
    var offset: vec3<f32>;
    var chord2_: f32;
    var chord: f32;
    axis = ((*b)-(*a));
    w = ((*ro)-(*a));
    ad = dot(axis, (*rd));
    aa = dot(axis, axis);
    dw = dot((*rd), w);
    u = clamp(((dot(axis, w)-(ad * dw)) / max(0.0001f, (aa-(ad * ad)))), 0f, 1f);
    t = ((u * ad)-dw);
    offset = ((w + ((*rd) * t))-(axis * u));
    chord2_ = (((*radius) * (*radius))-dot(offset, offset));
    let _e71 = t;
    let _e73 = chord2_;
    if ((_e71<=0f)||(_e73<=0f)) {
        return vec2<f32>(10000f, 0f);
    }
    chord = sqrt(chord2_);
    return vec2<f32>((t-(chord / sqrt(max(0.12f, (1f-((ad * ad) / aa)))))), (chord / (*radius)));
}

// Position successive links of the submerged arc along the fault.
fn trenchLimb(x: ptr<function, f32>, time: ptr<function, f32>) -> vec3<f32> {
    return vec3<f32>((*x), ((-14.3f + (0.51f * (*x))) + (1.04f * sin((((*x) * 0.28f)-((*time) * 0.12f))))), (-29.3f + (0.91f * sin(((0.21f * (*x))-((*time) * 0.09f))))));
}

// Intersect two travelling spatial bands at the water surface.
fn trenchWave(uv: ptr<function, vec2<f32>>, time_1: ptr<function, f32>) -> f32 {
    (*uv) = ((*uv) + (vec2<f32>(sin((((*uv)[1u] * 0.54f) + ((*time_1) * 0.21f))), sin((((*uv)[0u] * 0.69f)-((*time_1) * 0.18f)))) * 0.42f));
    return((((0.47f * sin((((0.91f * (*uv)[0u]) + (0.42f * (*uv)[1u])) + ((*time_1) * 0.65f)))) + (0.26f * sin((((-1.1f * (*uv)[0u]) + (1.67f * (*uv)[1u]))-((*time_1) * 0.91f))))) + (0.15f * sin((((2.53f * (*uv)[0u]) + (0.98f * (*uv)[1u])) + ((*time_1) * 0.98f))))) + (0.12f * sin((((-2.09f * (*uv)[0u]) + (3.47f * (*uv)[1u]))-((*time_1) * 1.2f)))));
}

// Local geometric noise is deterministic for a given sample position.
fn trenchHash(p: ptr<function, vec2<f32>>) -> f32 {
    var q: vec3<f32>;
    q = fract(((*p).xyx * vec3<f32>(0.1031f, 0.0973f, 0.1137f)));
    q = (q + vec3(dot(q, (q.yzx + vec3(19.19f)))));
    return fract(((q[0u] + q[1u]) * q[2u]));
}

// Interpolate four lattice corners so their derivatives vanish at the edges.
fn trenchNoise(p_1: ptr<function, vec2<f32>>) -> f32 {
    var i: vec2<f32>;
    var f: vec2<f32>;
    var param: vec2<f32>;
    var param_1: vec2<f32>;
    var param_2: vec2<f32>;
    var param_3: vec2<f32>;
    i = floor((*p_1));
    f = fract((*p_1));
    f = ((f * f) * (vec2(3f)-(f * 2f)));
    param = i;
    let _e27 = trenchHash((&param));
    param_1 = (i + vec2<f32>(1f, 0f));
    let _e30 = trenchHash((&param_1));
    let _e32 = f[0u];
    param_2 = (i + vec2<f32>(0f, 1f));
    let _e36 = trenchHash((&param_2));
    param_3 = (i + vec2(1f));
    let sampleHashRead = trenchHash((&param_3));
    return mix(mix(_e27, _e30, _e32), mix(_e36, sampleHashRead, f[0u]), f[1u]);
}

// Deposit height along the side of the shelf. It tapers beyond the stone lip.
fn trenchShelf(p_2: ptr<function, vec2<f32>>) -> f32 {
    var along: f32;
    var slips: f32;
    var param_4: vec2<f32>;
    var param_5: vec2<f32>;
    var dip: f32;
    var a_1: f32;
    var b_1: f32;
    var burial: f32;
    var param_6: vec2<f32>;
    var end: f32;
    var deposit: f32;
    if ((*p_2)[1u]<=-15f) {
        return 0f;
    }
    along = ((*p_2)[1u]-(0.32f * (*p_2)[0u]));
    param_4 = vec2<f32>((0.34f * along), 6f);
    let _e59 = trenchNoise((&param_4));
    param_5 = ((*p_2) * 0.78f);
    let sampleNoiseRead = trenchNoise((&param_5));
    slips = (_e59 + (0.44f * sampleNoiseRead));
    dip = ((*p_2)[0u] + (0.61f * (*p_2)[1u]));
    a_1 = (1f-smoothstep(-0.23f, 0.16f, (((dip + 1.16f) + (0.28f * sin((0.43f * along)))) + (1.04f * (slips-0.72f)))));
    b_1 = (1f-smoothstep(-0.2f, 0.39f, (((dip + 7.4f) + (0.74f * sin(((0.22f * along)-0.6f)))) + (1.31f * (slips-0.72f)))));
    param_6 = ((*p_2) * vec2<f32>(0.21f, 0.31f));
    let _e100 = trenchNoise((&param_6));
    burial = _e100;
    end = smoothstep(-15f, -9f, (*p_2)[1u]);
    deposit = smoothstep(0.23f, 0.77f, (burial + (0.13f * sin((0.23f * along)))));
    return((end * ((a_1 * (0.22f + (0.4f * slips))) + (b_1 * (0.08f + (0.36f * deposit))))) * (0.76f + (0.24f * deposit)));
}

// Shafts and sunlit silt share the three wave openings.
fn trenchSunGate(p_3: ptr<function, vec3<f32>>, t_1: ptr<function, f32>) -> f32 {
    var lightUV: vec2<f32>;
    var s: f32;
    var shoulder: f32;
    var lobe: f32;
    var thread: f32;
    var narrow: f32;
    var aperture: f32;
    var ripple: f32;
    var param_7: vec2<f32>;
    var param_8: f32;
    var filament: f32;
    var param_9: vec2<f32>;
    lightUV = ((*p_3).xz + (vec2<f32>(0.57f, -0.17f) * (*p_3)[1u]));
    s = ((lightUV[0u] + (0.11f * lightUV[1u])) + (0.37f * sin(((lightUV[1u] * 0.29f) + ((*t_1) * 0.17f)))));
    shoulder = exp(((-0.02f * (lightUV[1u]-1.2f)) * (lightUV[1u]-1.2f)));
    lobe = ((exp(((-0.42f * (s + 13.8f)) * (s + 13.8f))) + (0.79f * exp(((-1.28f * (s + 8.4f)) * (s + 8.4f))))) + (0.51f * exp(((-1.04f * (s + 18.9f)) * (s + 18.9f)))));
    thread = ((s + 13.1f) + (0.22f * lightUV[1u]));
    narrow = exp((((-1.08f * thread) * thread)-((0.043f * (lightUV[1u] + 5f)) * (lightUV[1u] + 5f))));
    aperture = ((lobe * (0.14f + (0.86f * shoulder))) + (1.23f * narrow));
    if (aperture<0.00001f) {
        return 0f;
    }
    let _e135 = lightUV;
    let _e137 = (*t_1);
    param_7 = (_e135 * 0.45f);
    param_8 = (_e137 * 0.39f);
    let _e139 = trenchWave((&param_7), (&param_8));
    ripple = (_e139 + (0.29f * sin((dot(lightUV, vec2<f32>(0.46f, 0.73f))-(0.23f * (*t_1))))));
    filament = exp(((-21f * ripple) * ripple));
    let _e153 = aperture;
    let _e154 = filament;
    param_9 = ((lightUV * 0.45f) + vec2(((*t_1) * 0.023f)));
    let sampleNoiseRead = trenchNoise((&param_9));
    return((_e153 * (0.39f + (1.3f * _e154))) * (0.59f + (0.41f * sampleNoiseRead)));
}

// Refraction concentrates the bands of light on the underside and along the bed.
fn trenchCaustic(uv_1: ptr<function, vec2<f32>>, time_2: ptr<function, f32>) -> f32 {
    var a_2: f32;
    var param_10: vec2<f32>;
    var param_11: f32;
    var b_2: f32;
    var param_12: vec2<f32>;
    var param_13: f32;
    var ridge: f32;
    param_10 = (*uv_1);
    param_11 = (*time_2);
    let _e21 = trenchWave((&param_10), (&param_11));
    a_2 = _e21;
    let _e22 = (*uv_1);
    let _e25 = (*time_2);
    param_12 = ((_e22 * 1.31f) + vec2<f32>(2.4f, 7.1f));
    param_13 = (_e25 * 0.84f);
    let sampleWaveRead = trenchWave((&param_12), (&param_13));
    b_2 = sampleWaveRead;
    ridge = abs(((a_2 + (0.42f * b_2))-0.11f));
    return(exp(((-(ridge) * ridge) * 160f)) * (0.36f + (0.64f * smoothstep(-0.35f, 0.65f, b_2))));
}

// Give each cell a distinct flattened and skewed pebble.
fn trenchClast(p_4: ptr<function, vec2<f32>>, seed: ptr<function, f32>) -> f32 {
    var cell: vec2<f32>;
    var f_1: vec2<f32>;
    var size: f32;
    var param_14: vec2<f32>;
    var turn: f32;
    var param_15: vec2<f32>;
    var param_16: vec2<f32>;
    var param_17: vec2<f32>;
    var q_1: vec2<f32>;
    var d: f32;
    var crown: f32;
    cell = floor((*p_4));
    f_1 = (fract((*p_4))-vec2(0.5f));
    param_14 = (cell + vec2((*seed)));
    let _e46 = trenchHash((&param_14));
    size = _e46;
    if (size<=0.36f) {
        return 0f;
    }
    param_15 = ((cell + vec2((*seed))) + vec2(17f));
    let _e55 = trenchHash((&param_15));
    turn = (6.28f * _e55);
    param_16 = cell;
    let _e58 = trenchHash((&param_16));
    param_17 = (cell + vec2(57f));
    let sampleHashRead = trenchHash((&param_17));
    f_1 = (f_1 + ((vec2<f32>(_e58, sampleHashRead)-vec2(0.5f)) * 0.46f));
    q_1 = (mat2x2<f32>(vec2<f32>(cos(turn), sin(turn)), vec2<f32>(-(sin(turn)), cos(turn))) * f_1);
    q_1[1u] = (q_1[1u] * (1.31f + (0.62f * size)));
    d = (max(abs((q_1[0u] + (0.24f * q_1[1u]))), max(abs((q_1[1u]-(0.21f * q_1[0u]))), (0.72f * abs((q_1[0u]-q_1[1u]))))) / (0.1f + (0.14f * size)));
    crown = min(((0.88f-(0.82f * q_1[0u]))-(0.33f * q_1[1u])), ((1f-(0.68f * d))-((0.32f * d) * d)));
    return(smoothstep(0.36f, 0.91f, size) * max(0f, crown));
}

// A split lattice keeps neighbouring pebble silhouettes from aligning.
fn trenchPebble(p_5: ptr<function, vec2<f32>>) -> f32 {
    var cobbles: f32;
    var param_18: vec2<f32>;
    var param_19: f32;
    var gravel: f32;
    var param_20: vec2<f32>;
    var param_21: f32;
    param_18 = (((*p_5) * 0.24f) + vec2(5.13f));
    param_19 = 13f;
    let _e19 = trenchClast((&param_18), (&param_19));
    cobbles = _e19;
    param_20 = ((mat2x2<f32>(vec2<f32>(0.85f, 0.53f), vec2<f32>(-0.53f, 0.85f)) * (*p_5)) * 0.77f);
    param_21 = 42f;
    let sampleClastRead = trenchClast((&param_20), (&param_21));
    gravel = sampleClastRead;
    return((0.54f * cobbles) + (0.13f * gravel));
}

// Ridges pick out cleavage planes at hand scale, independent of the metre-scale cliffs.
fn trenchCleavage(uv_2: ptr<function, vec2<f32>>) -> f32 {
    var p_6: vec2<f32>;
    var slip: f32;
    var param_22: vec2<f32>;
    var a_3: f32;
    var b_3: f32;
    var param_23: vec2<f32>;
    var param_24: vec2<f32>;
    var param_25: vec2<f32>;
    p_6 = (mat2x2<f32>(vec2<f32>(0.85f, 0.53f), vec2<f32>(-0.53f, 0.85f)) * (*uv_2));
    param_22 = (p_6 * 0.56f);
    let _e31 = trenchNoise((&param_22));
    slip = (_e31 * 0.74f);
    a_3 = abs((fract((((0.83f * p_6[1u]) + (0.25f * p_6[0u])) + slip))-0.5f));
    let _e46 = p_6[0u];
    let _e49 = p_6[1u];
    param_23 = (p_6 * 0.84f);
    let _e54 = trenchNoise((&param_23));
    b_3 = abs((fract((((0.61f * _e46)-(0.22f * _e49)) + (0.63f * _e54)))-0.5f));
    let _e60 = a_3;
    let _e62 = b_3;
    param_24 = (p_6 * 2.9f);
    let _e66 = trenchNoise((&param_24));
    param_25 = (p_6 * 3.9f);
    let sampleNoiseRead = trenchNoise((&param_25));
    return((min((_e60 * 1.8f), _e62) * (0.62f + (0.38f * _e66))) + (0.16f * sampleNoiseRead));
}

// Separate larger shadow bands from the finer roughness of the stone.
fn trenchFractal(uv_3: ptr<function, vec2<f32>>) -> f32 {
    var param_26: vec2<f32>;
    var param_27: vec2<f32>;
    var param_28: vec2<f32>;
    var param_29: vec2<f32>;
    param_26 = (*uv_3);
    let _e16 = trenchNoise((&param_26));
    param_27 = (((*uv_3) * 2.11f) + vec2(13.2f));
    let _e22 = trenchNoise((&param_27));
    param_28 = (((*uv_3) * 4.29f)-vec2(9.4f));
    let _e29 = trenchNoise((&param_28));
    param_29 = (((*uv_3) * 9.1f) + vec2(3f));
    let sampleNoiseRead = trenchNoise((&param_29));
    return((((0.56f * _e16) + (0.27f * _e22)) + (0.12f * _e29)) + (0.05f * sampleNoiseRead));
}

// Sloping rock and shelf sediment share a clearance field.
fn trenchFloor(p_7: ptr<function, vec2<f32>>) -> f32 {
    var param_30: vec2<f32>;
    var param_31: vec2<f32>;
    var param_32: vec2<f32>;
    let _e15 = (*p_7)[0u];
    let _e19 = (*p_7)[1u];
    let _e22 = (*p_7)[0u];
    param_30 = ((*p_7) * 0.26f);
    let _e30 = trenchNoise((&param_30));
    param_31 = (*p_7);
    let _e35 = trenchShelf((&param_31));
    param_32 = (*p_7);
    let samplePebbleRead = trenchPebble((&param_32));
    return(((((-14.1f-(0.074f * _e15)) + (0.36f * sin(((0.15f * _e19) + (0.12f * _e22))))) + (0.58f * (_e30-0.5f))) + _e35) + samplePebbleRead);
}

// Round the junction of two surfaces; outside the bevel radius, keep the larger clearance exactly.
fn trenchBevel(a_4: ptr<function, f32>, b_4: ptr<function, f32>, radius_1: ptr<function, f32>) -> f32 {
    var h: f32;
    h = (max(((*radius_1)-abs(((*a_4)-(*b_4)))), 0f) / (*radius_1));
    return(max((*a_4), (*b_4)) + (((0.25f * (*radius_1)) * h) * h));
}

// The leaning buttresses have finite, undercut faces. Position the fault before the local layering.
fn trenchRock(p_8: ptr<function, vec3<f32>>) -> f32 {
    var back: f32;
    var center: f32;
    var width: f32;
    var leftSide: f32;
    var rightSide: f32;
    var front: f32;
    var bankClearance: f32;
    var uv_4: vec2<f32>;
    var bedding: f32;
    var param_33: vec2<f32>;
    var course: f32;
    var joint: f32;
    var param_34: vec2<f32>;
    var ledge: f32;
    var tip: f32;
    var erosion: f32;
    var param_35: vec2<f32>;
    var param_36: vec2<f32>;
    var shear: f32;
    var spur: f32;
    var left: f32;
    var param_37: vec2<f32>;
    var param_38: f32;
    var param_39: f32;
    var param_40: f32;
    var right: f32;
    var crown_1: vec2<f32>;
    var relief: f32;
    var param_41: vec2<f32>;
    var param_42: vec2<f32>;
    var cap: f32;
    var cut: f32;
    var rear: f32;
    var banks: f32;
    var param_43: f32;
    var param_44: f32;
    var param_45: f32;
    var param_46: f32;
    var param_47: f32;
    var param_48: f32;
    var param_49: f32;
    var param_50: f32;
    var param_51: f32;
    back = clamp(((-((*p_8)[2u]) + 9f) / 27f), 0f, 1f);
    center = (((5.4f-(0.17f * (*p_8)[2u])) + (0.48f * ((*p_8)[1u] + 12f))) + (1.15f * sin(((0.14f * (*p_8)[2u]) + 0.7f))));
    width = mix(12.4f, (1.66f + (0.53f * smoothstep(-8f, -2f, (*p_8)[1u]))), back);
    leftSide = (((*p_8)[0u]-center) + width);
    rightSide = (((center + width)-(2.6f * (1f-back)))-(*p_8)[0u]);
    front = ((((*p_8)[2u] + 11.5f) + (0.27f * (*p_8)[0u]))-(0.24f * ((*p_8)[1u] + 8f)));
    bankClearance = min(max((leftSide-5.1f), (front-3.1f)), (rightSide-2.9f));
    if (bankClearance>2f) {
        return bankClearance;
    }
    uv_4 = vec2<f32>(((*p_8)[2u] + (0.34f * (*p_8)[1u])), ((*p_8)[1u]-(0.37f * (*p_8)[2u])));
    let _e214 = (*p_8)[1u];
    let _e217 = (*p_8)[0u];
    let _e221 = (*p_8)[2u];
    param_33 = (uv_4 * 0.14f);
    let _e226 = trenchNoise((&param_33));
    bedding = ((((0.34f * _e214) + (0.115f * _e217)) + (0.074f * _e221)) + (0.44f * _e226));
    course = fract(bedding);
    param_34 = vec2<f32>(((0.24f * (*p_8)[2u]) + (0.13f * (*p_8)[0u])), floor(bedding));
    let _e241 = trenchNoise((&param_34));
    joint = _e241;
    ledge = ((smoothstep(0.03f, 0.32f, course)-course) * (0.48f + (0.83f * joint)));
    tip = (smoothstep(-5f, 5f, (*p_8)[0u]) * smoothstep(8f, 18f, -((*p_8)[2u])));
    param_35 = (uv_4 * 0.16f);
    let _e260 = trenchNoise((&param_35));
    param_36 = (uv_4 * 0.63f);
    let _e265 = trenchNoise((&param_36));
    erosion = ((2.65f * (_e260-0.5f)) + (0.53f * (_e265-0.5f)));
    shear = clamp(((0.22f * ((*p_8)[1u] + 8f))-(0.077f * ((*p_8)[2u] + 18f))), -0.83f, 1.48f);
    spur = ((max(-0.62f, (1.19f-(0.66f * abs((((*p_8)[1u] + (0.26f * (*p_8)[2u])) + 11.7f))))) + (0.43f * sin(((0.91f * (*p_8)[1u]) + (0.24f * (*p_8)[2u]))))) + (0.28f * sin(((0.41f * (*p_8)[1u])-(0.45f * (*p_8)[2u])))));
    left = (((leftSide-erosion)-(ledge * (1f-(0.93f * tip))))-(tip * (shear + spur)));
    let _e325 = front;
    let _e327 = (*p_8)[0u];
    param_37 = ((*p_8).xy * 0.28f);
    let _e335 = trenchNoise((&param_37));
    let _e338 = ledge;
    let _e340 = tip;
    param_38 = left;
    param_39 = (((_e325 + (1.4f * sin((_e327 * 0.2f)))) + (1.83f * _e335))-((1.24f * _e338) * (1f-_e340)));
    param_40 = 0.71f;
    let _e345 = trenchBevel((&param_38), (&param_39), (&param_40));
    left = _e345;
    right = ((rightSide-erosion)-(ledge * (1f-(0.54f * tip))));
    crown_1 = vec2<f32>(((*p_8)[0u] + (0.32f * (*p_8)[2u])), ((*p_8)[2u]-(0.16f * (*p_8)[0u])));
    param_41 = (crown_1 * vec2<f32>(0.19f, 0.28f));
    let _e370 = trenchNoise((&param_41));
    param_42 = (crown_1 * 0.73f);
    let _e373 = trenchNoise((&param_42));
    relief = (_e370 + (0.38f * _e373));
    cap = min(-0.12f, (((-1.34f + (0.93f * sin(((0.15f * (*p_8)[0u]) + (0.072f * (*p_8)[2u]))))) + (0.48f * sin(((0.23f * (*p_8)[2u])-(0.08f * (*p_8)[0u]))))) + (1.51f * (relief-0.69f))));
    cut = (clamp((((0.15f * ((*p_8)[0u] + 18f)) + (0.82f * sin((0.34f * (*p_8)[0u])))) + (1.05f * (0.68f-relief))), 0f, 5.1f) * smoothstep(-24f, -10f, (*p_8)[2u]));
    rear = (((-((*p_8)[2u])-25f) + (1.4f * sin((0.21f * (*p_8)[0u])))) + (tip * ((0.23f * ((*p_8)[1u] + 9f)) + (0.64f * sin(((0.25f * (*p_8)[1u]) + (0.17f * (*p_8)[0u])))))));
    let _e448 = (*p_8)[1u];
    let _e449 = cap;
    let _e451 = cut;
    param_43 = left;
    param_44 = ((_e448-_e449) + _e451);
    param_45 = 1.05f;
    let _e454 = trenchBevel((&param_43), (&param_44), (&param_45));
    let _e456 = (*p_8)[1u];
    let _e457 = cap;
    param_46 = right;
    param_47 = (_e456-_e457);
    param_48 = 0.67f;
    let _e460 = trenchBevel((&param_46), (&param_47), (&param_48));
    banks = min(_e454, _e460);
    param_49 = banks;
    param_50 = rear;
    param_51 = 0.71f;
    let sampleBevelRead = trenchBevel((&param_49), (&param_50), (&param_51));
    return max(sampleBevelRead, max(((*p_8)[2u]-45f), (abs((*p_8)[0u])-46f)));
}

// The submerged sill screens distant water behind the foreground cleft.
fn trenchBanks(p_9: ptr<function, vec3<f32>>) -> f32 {
    var bank: f32;
    var param_52: vec3<f32>;
    var strike: f32;
    var crest: f32;
    var param_53: vec2<f32>;
    var face: f32;
    var param_54: f32;
    var param_55: f32;
    var param_56: f32;
    param_52 = (*p_9);
    let _e29 = trenchRock((&param_52));
    bank = _e29;
    if ((*p_9)[2u]>-25f) {
        return bank;
    }
    strike = ((*p_9)[0u] + (0.28f * (*p_9)[2u]));
    let _e40 = strike;
    param_53 = vec2<f32>((0.22f * strike), (0.12f * (*p_9)[2u]));
    let _e51 = trenchNoise((&param_53));
    crest = ((-11.75f + (0.96f * sin((0.22f * _e40)))) + (1.62f * _e51));
    face = (((((*p_9)[2u] + 35.2f) + (0.19f * ((*p_9)[0u]-9f))) + (0.41f * ((*p_9)[1u] + 11f))) + (1.2f * sin((0.31f * strike))));
    let _e72 = bank;
    let _e74 = (*p_9)[1u];
    let _e75 = crest;
    param_54 = face;
    param_55 = (_e74-_e75);
    param_56 = 0.47f;
    let sampleBevelRead = trenchBevel((&param_54), (&param_55), (&param_56));
    return min(_e72, sampleBevelRead);
}

// Return the closer of the floor and banks. The march treats the minimum as solid.
fn trenchField(p_10: ptr<function, vec3<f32>>) -> f32 {
    var bedClearance: f32;
    var param_57: vec2<f32>;
    var param_58: vec3<f32>;
    bedClearance = (((*p_10)[1u] + 11.15f) + (0.074f * (*p_10)[0u]));
    if (bedClearance<1f) {
        let _e19 = (*p_10)[1u];
        param_57 = (*p_10).xz;
        let _e22 = trenchFloor((&param_57));
        bedClearance = (_e19-_e22);
    }
    param_58 = (*p_10);
    let sampleBanksRead = trenchBanks((&param_58));
    return min(sampleBanksRead, bedClearance);
}

// Resolve the first visible interface, illuminate it, then integrate sunlight through the travelled water.
fn trenchRadiance(ro_1: ptr<function, vec3<f32>>, rd_1: ptr<function, vec3<f32>>, time_3: ptr<function, f32>, daylight: ptr<function, f32>, weather: ptr<function, f32>, visibility: ptr<function, f32>, travel: ptr<function, f32>) -> vec3<f32> {
    var day: f32;
    var storm: f32;
    var light: f32;
    var clear: f32;
    var deep: vec3<f32>;
    var surface: f32;
    var local: f32;
    var stop: f32;
    var first: f32;
    var hit: f32;
    var prev: f32;
    var t_2: f32;
    var i_1: i32;
    var clearance: f32;
    var param_59: vec3<f32>;
    var tolerance: f32;
    var lo: f32;
    var hi: f32;
    var j: i32;
    var m: f32;
    var param_60: vec3<f32>;
    var terminal: f32;
    var p_11: vec3<f32>;
    var exitLight: f32;
    var skyAccess: f32;
    var distant: vec3<f32>;
    var sillDistance: f32;
    var sill: vec3<f32>;
    var high: f32;
    var inlet: f32;
    var col: vec3<f32>;
    var e: vec2<f32>;
    var n: vec3<f32>;
    var param_61: vec3<f32>;
    var param_62: vec3<f32>;
    var param_63: vec3<f32>;
    var param_64: vec3<f32>;
    var param_65: vec3<f32>;
    var param_66: vec3<f32>;
    var rockDistance: f32;
    var param_67: vec3<f32>;
    var wall: bool;
    var param_68: vec2<f32>;
    var an: vec3<f32>;
    var uv_5: vec2<f32>;
    var local_1: vec2<f32>;
    var coarse: f32;
    var param_69: vec2<f32>;
    var fine: f32;
    var param_70: vec2<f32>;
    var pix: f32;
    var grain: f32;
    var param_71: vec2<f32>;
    var layers: f32;
    var joint_1: f32;
    var split: f32;
    var seams: f32;
    var fracture: f32;
    var param_72: vec2<f32>;
    var chips: f32;
    var param_73: vec2<f32>;
    var cutLight: f32;
    var param_74: vec2<f32>;
    var bedding_1: f32;
    var param_75: vec2<f32>;
    var damp: f32;
    var facet: f32;
    var bed: vec3<f32>;
    var fines: f32;
    var param_76: vec2<f32>;
    var grains: f32;
    var ripples: f32;
    var chip: f32;
    var param_77: vec2<f32>;
    var beamDepth: f32;
    var open: f32;
    var param_78: vec3<f32>;
    var incidence: f32;
    var param_79: vec2<f32>;
    var slant: f32;
    var param_80: vec2<f32>;
    var beam: f32;
    var tile: vec2<f32>;
    var cc: f32;
    var param_81: vec2<f32>;
    var param_82: f32;
    var opening: f32;
    var gate: f32;
    var param_83: vec3<f32>;
    var param_84: f32;
    var waterDepth: f32;
    var sunBeam: vec3<f32>;
    var lit: f32;
    var albedo: vec3<f32>;
    var bedding_2: f32;
    var param_85: vec2<f32>;
    var lip: f32;
    var param_86: vec2<f32>;
    var param_87: vec2<f32>;
    var bottomPath: f32;
    var transmittance: vec3<f32>;
    var haze: vec3<f32>;
    var apertureGlow: vec3<f32>;
    var recess: f32;
    var uv_6: vec2<f32>;
    var tide: vec2<f32>;
    var param_88: vec2<f32>;
    var param_89: vec2<f32>;
    var wave: f32;
    var param_90: vec2<f32>;
    var param_91: f32;
    var grad: vec2<f32>;
    var param_92: vec2<f32>;
    var param_93: f32;
    var param_94: vec2<f32>;
    var param_95: f32;
    var chopUV: vec2<f32>;
    var cap_1: vec2<f32>;
    var param_96: vec2<f32>;
    var param_97: vec2<f32>;
    var ruffles: vec2<f32>;
    var param_98: vec2<f32>;
    var param_99: vec2<f32>;
    var interfaceN: vec3<f32>;
    var cosI: f32;
    var skyWindow: f32;
    var glancing: f32;
    var pool: f32;
    var param_100: vec2<f32>;
    var glint: f32;
    var reflected: vec3<f32>;
    var interfaceColor: vec3<f32>;
    var haze_1: vec3<f32>;
    var transmitted: f32;
    var surfaceLight: vec3<f32>;
    var cycle: f32;
    var visit: f32;
    var closest: vec2<f32>;
    var a_5: vec3<f32>;
    var param_101: f32;
    var param_102: f32;
    var i_2: i32;
    var x_1: f32;
    var b_5: vec3<f32>;
    var param_103: f32;
    var param_104: f32;
    var slice: vec2<f32>;
    var param_105: vec3<f32>;
    var param_106: vec3<f32>;
    var param_107: vec3<f32>;
    var param_108: vec3<f32>;
    var param_109: f32;
    var shadow: f32;
    var stepM: f32;
    var shafts: f32;
    var k: i32;
    var along_1: f32;
    var q_2: vec3<f32>;
    var gate_1: f32;
    var param_110: vec3<f32>;
    var param_111: f32;
    var fines_1: f32;
    var param_112: vec2<f32>;
    var extinction: f32;
    var phi_1611_: bool;
    var phi_1637_: bool;
    var phi_1945_: bool;
    day = clamp((*daylight), 0f, 1f);
    storm = clamp((*weather), 0f, 1f);
    light = (day * mix(1f, 0.49f, storm));
    clear = (1f-storm);
    deep = mix(vec3<f32>(0.001f, 0.006f, 0.007f), vec3<f32>(0.009f, 0.071f, 0.071f), vec3(light));
    let _e411 = ((*rd_1)[1u]>0.002f);
    phi_1611_ = _e411;
    if _e411{
        phi_1611_ = ((*ro_1)[1u]<0f);
    }
    if phi_1611_{
        local = (-((*ro_1)[1u]) / (*rd_1)[1u]);
    }else{
        local = 10000f;
    }
    surface = local;
    stop = min(83f, surface);
    first = 0f;
    let _e428 = ((*ro_1)[1u]>0.05f);
    phi_1637_ = _e428;
    if _e428{
        phi_1637_ = ((*rd_1)[1u]<-0.002f);
    }
    if phi_1637_{
        first = max(0f, ((0.05f-(*ro_1)[1u]) / (*rd_1)[1u]));
    }
    hit = 10000f;
    prev = first;
    // Short steps near a surface retain thin tips. Refine the first hit, not every contact.
    if (first<stop) {
        t_2 = first;
        i_1 = 0i;
        loop {
            if (i_1<124i) {
                param_59 = ((*ro_1) + ((*rd_1) * t_2));
                let _e453 = trenchField((&param_59));
                clearance = _e453;
                tolerance = (0.012f + (0.00036f * t_2));
                if (clearance<tolerance) {
                    lo = prev;
                    hi = t_2;
                    j = 0i;
                    loop {
                        if (j<6i) {
                            m = (0.5f * (lo + hi));
                            param_60 = ((*ro_1) + ((*rd_1) * m));
                            let _e473 = trenchField((&param_60));
                            if (_e473>tolerance) {
                                lo = m;
                            }else{
                                hi = m;
                            }
                            continue;
                        }else{
                            break;
                        }
                        continuing {
                            j = (j + 1i);
                        }
                    }
                    hit = (0.5f * (hi + lo));
                    break;
                }
                prev = t_2;
                if (t_2>=stop) {
                    break;
                }
                t_2 = min(stop, (t_2 + clamp((0.63f * clearance), 0.16f, 3.1f)));
                continue;
            }else{
                break;
            }
            continuing {
                i_1 = (i_1 + 1i);
            }
        }
    }
    // Stop at rock, the water surface, or the far limit, whichever comes first.
    terminal = min(hit, surface);
    (*travel) = min(terminal, 83f);
    p_11 = ((*ro_1) + ((*rd_1) * (*travel)));
    exitLight = exp(((-0.012f * abs((p_11[0u]-11f)))-(0.018f * max(0f, (p_11[2u] + 28f)))));
    skyAccess = smoothstep(-0.24f, 0.24f, (*rd_1)[1u]);
    distant = mix(deep, mix(vec3<f32>(0.006f, 0.023f, 0.027f), vec3<f32>(0.033f, 0.56f, 0.52f), vec3(light)), vec3((exitLight * (0.13f + (0.87f * skyAccess)))));
    if ((*rd_1)[2u]<-0.02f) {
        sillDistance = ((-25f-(*ro_1)[2u]) / (*rd_1)[2u]);
        let _e542 = sillDistance;
        let _e544 = sillDistance;
        if ((_e542>0f)&&(_e544<83f)) {
            sill = ((*ro_1) + ((*rd_1) * sillDistance));
            high = smoothstep(-13f, -0.8f, sill[1u]);
            inlet = exp((-0.13f * abs(((sill[0u]-(0.31f * sill[1u]))-13.2f))));
            distant = mix(deep, distant, vec3((0.29f + (high * (0.31f + (0.58f * inlet))))));
            distant = (distant + (((vec3<f32>(0.028f, 0.16f, 0.11f) * day) * inlet) * (0.19f + (0.81f * high))));
        }
    }
    col = distant;
    (*visibility) = 0f;
    // On rock, geometric normals come from the clearance field; finer cleavage only affects light.
    if (hit<stop) {
        e = vec2<f32>(0.065f, 0f);
        param_61 = (p_11 + e.xyy);
        let _e593 = trenchField((&param_61));
        param_62 = (p_11-e.xyy);
        let _e598 = trenchField((&param_62));
        param_63 = (p_11 + e.yxy);
        let _e604 = trenchField((&param_63));
        param_64 = (p_11-e.yxy);
        let _e609 = trenchField((&param_64));
        param_65 = (p_11 + e.yyx);
        let _e615 = trenchField((&param_65));
        param_66 = (p_11-e.yyx);
        let _e620 = trenchField((&param_66));
        n = normalize(vec3<f32>((_e593-_e598), (_e604-_e609), (_e615-_e620)));
        param_67 = p_11;
        let _e625 = trenchBanks((&param_67));
        rockDistance = _e625;
        let _e626 = rockDistance;
        let _e628 = p_11[1u];
        param_68 = p_11.xz;
        let _e631 = trenchFloor((&param_68));
        wall = (_e626<(_e628-_e631));
        an = abs(n);
        uv_5 = p_11.xz;
        let _e638 = wall;
        phi_1945_ = _e638;
        if _e638{
            phi_1945_ = (an[1u]<max(an[0u], an[2u]));
        }
        if phi_1945_{
            if (an[0u]>an[2u]) {
                local_1 = p_11.zy;
            }else{
                local_1 = p_11.xy;
            }
            uv_5 = local_1;
        }
        param_69 = (uv_5 * 0.48f);
        let _e661 = trenchFractal((&param_69));
        coarse = _e661;
        param_70 = (uv_5 * 3.2f);
        let _e664 = trenchFractal((&param_70));
        fine = _e664;
        pix = clamp(((*travel) * 0.0007f), 0.007f, 0.11f);
        param_71 = (uv_5 * 31f);
        let _e670 = trenchNoise((&param_71));
        grain = (_e670 * clamp((1f-(pix * 5f)), 0.36f, 1f));
        if wall{
            layers = (((((p_11[1u] * 0.85f) + (0.34f * p_11[2u])) + (0.35f * p_11[0u])) + (1.8f * coarse)) + (0.34f * fine));
            joint_1 = abs((fract(layers)-0.5f));
            split = abs((fract((((((0.17f * p_11[2u])-(0.34f * p_11[1u])) + (0.24f * p_11[0u])) + (0.72f * coarse)) + (0.18f * fine)))-0.5f));
            seams = mix(0.62f, 1f, smoothstep(0.008f, 0.044f, min(joint_1, split)));
            param_72 = ((uv_5 * 0.7f) + vec2(coarse));
            let _e728 = trenchNoise((&param_72));
            fracture = (smoothstep(0.47f, 0.71f, _e728) * smoothstep(0.36f, 0.59f, fine));
            param_73 = (uv_5 * 3.4f);
            let _e735 = trenchCleavage((&param_73));
            chips = _e735;
            let _e736 = chips;
            param_74 = ((uv_5 * 3.4f) + vec2<f32>(0.11f, 0.19f));
            let _e740 = trenchCleavage((&param_74));
            cutLight = clamp(((_e736-_e740) * 2.65f), -0.37f, 0.47f);
            let _e745 = p_11[1u];
            let _e748 = p_11[0u];
            let _e752 = p_11[2u];
            param_75 = (vec2<f32>((p_11[2u] + (0.34f * p_11[1u])), (p_11[1u]-(0.37f * p_11[2u]))) * 0.14f);
            let _e769 = trenchNoise((&param_75));
            bedding_1 = ((((0.34f * _e745) + (0.115f * _e748)) + (0.074f * _e752)) + (0.44f * _e769));
            damp = (1f-(0.46f * exp((-9f * fract(bedding_1)))));
            facet = (((((((0.28f + (0.65f * coarse)) + (0.4f * fine)) + (0.21f * grain)) + (0.37f * fracture)) + cutLight) * seams) * damp);
            bed = (mix(vec3<f32>(0.034f, 0.056f, 0.056f), vec3<f32>(0.162f, 0.174f, 0.118f), vec3(smoothstep(0.42f, 0.79f, (coarse + (0.13f * fine))))) * facet);
        }else{
            param_76 = (vec2<f32>(((0.46f * p_11[0u]) + (0.25f * p_11[2u])), (0.19f * p_11[2u]))-vec2((coarse * 0.46f)));
            let _e820 = trenchNoise((&param_76));
            fines = _e820;
            grains = (((0.44f + (0.67f * fine)) + (0.42f * grain)) + (0.19f * fines));
            ripples = (0.5f + (0.5f * sin(((((4.1f * p_11[0u]) + (1.7f * p_11[2u])) + (5.6f * coarse)) + (0.7f * sin((0.7f * p_11[2u])))))));
            param_77 = p_11.xz;
            let _e851 = trenchPebble((&param_77));
            chip = smoothstep(0.06f, 0.22f, _e851);
            bed = mix(((vec3<f32>(0.178f, 0.188f, 0.147f) * grains) * (0.78f + ((0.4f * ripples) * smoothstep(0.2f, 0.69f, fines)))), (vec3<f32>(0.109f, 0.126f, 0.103f) * (0.66f + (0.76f * fine))), vec3(chip));
        }
        beamDepth = clamp((-(p_11[1u]) * 0.56f), 1.3f, 8f);
        param_78 = (p_11 + (vec3<f32>(-0.49f, 0.859f, 0.146f) * beamDepth));
        let _e878 = trenchBanks((&param_78));
        open = smoothstep(-0.31f, 0.48f, _e878);
        incidence = (max(0f, dot(n, vec3<f32>(-0.49f, 0.859f, 0.146f))) * open);
        if wall{
            param_79 = (uv_5 * 0.27f);
            let _e888 = trenchFractal((&param_79));
            incidence = (incidence * (0.33f + (0.67f * _e888)));
        }
        param_80 = ((vec2<f32>((p_11[0u] + (0.48f * p_11[1u])), (p_11[2u]-(0.23f * p_11[1u]))) * 0.135f) + (vec2<f32>(0.011f, -0.006f) * (*time_3)));
        let _e910 = trenchFractal((&param_80));
        slant = _e910;
        beam = (smoothstep(0.27f, 0.72f, slant) * (0.72f + (0.28f * cos((((0.65f * p_11[0u]) + (0.31f * p_11[2u])) + ((*time_3) * 0.16f))))));
        tile = (((p_11.xz * 1.63f) + (vec2<f32>(0.16f, -0.21f) * p_11[1u])) + vec2<f32>(fine, coarse));
        let _e938 = (*time_3);
        param_81 = tile;
        param_82 = (_e938 * 0.64f);
        let _e941 = trenchCaustic((&param_81), (&param_82));
        cc = ((_e941 * smoothstep(0.37f, 0.72f, coarse)) * (0.25f + (0.75f * fine)));
        opening = (1f-(0.86f * smoothstep(-6f, 9f, p_11[0u])));
        param_83 = p_11;
        param_84 = (*time_3);
        let _e956 = trenchSunGate((&param_83), (&param_84));
        gate = (_e956 * open);
        waterDepth = max(-(p_11[1u]), 0f);
        sunBeam = exp((vec3<f32>(0.039f, 0.025f, 0.032f) * -(waterDepth)));
        lit = (((incidence * ((0.15f + (0.7f * beam)) + ((0.98f * cc) * clear))) * opening) * (0.4f + (0.6f * clear)));
        albedo = (bed * (vec3<f32>(0.037f, 0.116f, 0.105f) + ((vec3<f32>(0.054f, 0.126f, 0.108f) + ((sunBeam * vec3<f32>(0.89f, 1.15f, 0.82f)) * lit)) * light)));
        if!(wall) {
            param_85 = p_11.xz;
            let _e997 = trenchShelf((&param_85));
            bedding_2 = _e997;
            let beddingValueRead = bedding_2;
            param_86 = (p_11.xz + vec2<f32>(0.31f, 0.17f));
            let _e1002 = trenchShelf((&param_86));
            lip = clamp(((beddingValueRead-_e1002) * 3f), 0f, 1f);
            param_87 = (p_11.xz-vec2<f32>(0.34f, 0.18f));
            let _e1009 = trenchPebble((&param_87));
            albedo = (albedo * (vec3<f32>(0.6f, 0.74f, 0.67f) * (1f-(0.27f * smoothstep(0.02f, 0.26f, _e1009)))));
            albedo = (albedo + (((((bed * vec3<f32>(0.83f, 1.02f, 0.53f)) * light) * (0.2f + (0.8f * clear))) * sunBeam) * ((gate * (0.29f + (0.83f * incidence))) + (lip * ((0.16f + (0.62f * gate)) + ((0.29f * beam) * open))))));
            albedo = (albedo * (0.62f + (0.38f * smoothstep(0.02f, 2.6f, rockDistance))));
        }else{
            albedo = (albedo + ((((bed * sunBeam) * light) * (0.11f + (0.41f * gate))) * incidence));
        }
        bottomPath = (smoothstep(15f, 48f, hit) * (1f-smoothstep(-14f, -7f, (0.5f * (p_11[1u] + (*ro_1)[1u])))));
        transmittance = exp((((vec3<f32>(0.037f, 0.023f, 0.027f) + vec3((0.009f * storm))) + vec3((0.013f * bottomPath))) * -(hit)));
        haze = ((deep * vec3<f32>(0.78f, (1.33f + (0.2f * storm)), 1.11f)) * (0.52f + (0.79f * clamp(((-(p_11[2u]) + 6f) / 40f), 0f, 1f))));
        haze = (haze + ((mix(vec3<f32>(0.002f, 0.013f, 0.013f), vec3<f32>(0.015f, 0.089f, 0.073f), vec3(light)) * bottomPath) * exitLight));
        col = mix(haze, albedo, transmittance);
        apertureGlow = mix(deep, distant, vec3(smoothstep(19f, 35f, -(p_11[2u]))));
        col = mix(col, apertureGlow, vec3(smoothstep(39f, 80f, hit)));
        recess = (smoothstep(8f, 26f, -(p_11[2u])) * exp((-0.16f * abs(((p_11[0u]-(0.32f * p_11[1u]))-13f)))));
        col = (col + (((vec3<f32>(0.021f, 0.112f, 0.096f) * light) * recess) * (0.3f + (0.7f * smoothstep(-14f, -2f, p_11[1u])))));
        (*visibility) = (1f-smoothstep(46f, 78f, length(p_11.xz)));
    }else{
        if (surface<83f) {
            uv_6 = ((mat2x2<f32>(vec2<f32>(0.83f, 0.55f), vec2<f32>(-0.55f, 0.83f)) * p_11.xz) * 0.53f);
            param_88 = ((uv_6 * 0.19f) + vec2(((*time_3) * 0.032f)));
            let _e1173 = trenchNoise((&param_88));
            param_89 = ((uv_6 * 0.22f)-vec2<f32>((0.043f * (*time_3)), 3.3f));
            let _e1180 = trenchNoise((&param_89));
            tide = vec2<f32>(_e1173, _e1180);
            uv_6 = (uv_6 + ((tide-vec2(0.5f)) * 1.6f));
            let _e1188 = (*time_3);
            param_90 = uv_6;
            param_91 = (_e1188 * 0.58f);
            let _e1191 = trenchWave((&param_90), (&param_91));
            wave = _e1191;
            let _e1192 = uv_6;
            let _e1194 = (*time_3);
            param_92 = (_e1192 + vec2<f32>(0.11f, 0f));
            param_93 = (_e1194 * 0.58f);
            let _e1196 = trenchWave((&param_92), (&param_93));
            let _e1197 = uv_6;
            let _e1199 = (*time_3);
            param_94 = (_e1197 + vec2<f32>(0f, 0.11f));
            param_95 = (_e1199 * 0.58f);
            let _e1201 = trenchWave((&param_94), (&param_95));
            grad = (vec2<f32>(_e1196, _e1201)-vec2(wave));
            grad = ((mat2x2<f32>(vec2<f32>(0.83f, -0.55f), vec2<f32>(0.55f, 0.83f)) * grad) * 4.181818f);
            chopUV = (((mat2x2<f32>(vec2<f32>(0.72f, 0.69f), vec2<f32>(-0.69f, 0.72f)) * p_11.xz) * 1.14f) + ((tide-vec2(0.5f)) * 1.9f));
            chopUV = (chopUV + (vec2<f32>(-0.093f, 0.072f) * (*time_3)));
            param_96 = chopUV;
            let _e1223 = trenchNoise((&param_96));
            param_97 = (chopUV + vec2<f32>(3.8f, 5.6f));
            let _e1226 = trenchNoise((&param_97));
            cap_1 = (vec2<f32>(_e1223, _e1226)-vec2(0.5f));
            param_98 = ((chopUV * 2.67f) + cap_1);
            let _e1234 = trenchNoise((&param_98));
            param_99 = (((chopUV * 2.35f) + vec2((0.67f * wave))) + vec2(6f));
            let _e1243 = trenchNoise((&param_99));
            ruffles = (vec2<f32>(_e1234, _e1243)-vec2(0.5f));
            grad = (grad + ((cap_1 * 1.02f) + (ruffles * 0.58f)));
            interfaceN = normalize(vec3<f32>(-(grad[0u]), 1f, -(grad[1u])));
            cosI = clamp(dot((*rd_1), interfaceN), 0f, 1f);
            skyWindow = smoothstep(0.617f, 0.739f, cosI);
            glancing = smoothstep(0.13f, 0.65f, cosI);
            param_100 = ((uv_6 * 0.33f) + (vec2<f32>(0.028f, -0.012f) * (*time_3)));
            let _e1275 = trenchFractal((&param_100));
            pool = _e1275;
            glint = pow(max(0f, dot(normalize(((*rd_1) + vec3<f32>(-0.49f, 0.859f, 0.146f))), interfaceN)), 21f);
            reflected = mix(vec3<f32>(0.011f, 0.045f, 0.046f), vec3<f32>(0.08f, 0.23f, 0.16f), vec3((glancing * (0.33f + (0.67f * pool)))));
            interfaceColor = ((reflected + (vec3<f32>(0.57f, 0.81f, 0.63f) * (skyWindow * (0.43f + (0.76f * pool))))) + (vec3<f32>(0.21f, 0.39f, 0.25f) * glint));
            haze_1 = mix((deep * 0.86f), distant, vec3((0.19f + (0.57f * smoothstep(7f, 36f, -(p_11[2u]))))));
            transmitted = (exp((-(surface) * (0.027f + (0.013f * storm)))) * smoothstep(0.09f, 0.4f, (*rd_1)[1u]));
            surfaceLight = mix(haze_1, ((interfaceColor * (0.07f + light)) * mix(1f, 0.47f, storm)), vec3(transmitted));
            col = mix(surfaceLight, distant, vec3(smoothstep(49f, 83f, surface)));
        }
    }
    // Only the piece of the submerged arc inside the slit should interrupt the view.
    cycle = fract((((*time_3) / 113f) + 0.305f));
    visit = ((smoothstep(0.205f, 0.292f, cycle) * (1f-smoothstep(0.352f, 0.461f, cycle))) * smoothstep(0.44f, 0.83f, storm));
    if (visit>0.002f) {
        closest = vec2<f32>(10000f, 0f);
        param_101 = -6f;
        param_102 = (*time_3);
        let _e1356 = trenchLimb((&param_101), (&param_102));
        a_5 = _e1356;
        i_2 = 1i;
        loop {
            if (i_2<=7i) {
                x_1 = (-6f + (4.7f * f32(i_2)));
                param_103 = x_1;
                param_104 = (*time_3);
                let _e1365 = trenchLimb((&param_103), (&param_104));
                b_5 = _e1365;
                let _e1366 = x_1;
                let _e1368 = (*time_3);
                param_105 = (*ro_1);
                param_106 = (*rd_1);
                param_107 = a_5;
                param_108 = b_5;
                param_109 = (1.16f + (0.25f * sin(((_e1366 * 0.29f)-(_e1368 * 0.08f)))));
                let _e1378 = trenchTube((&param_105), (&param_106), (&param_107), (&param_108), (&param_109));
                slice = _e1378;
                if (slice[0u]<closest[0u]) {
                    closest = slice;
                }
                a_5 = b_5;
                continue;
            }else{
                break;
            }
            continuing {
                i_2 = (i_2 + 1i);
            }
        }
        shadow = ((visit * smoothstep(0.04f, 0.72f, closest[1u])) * smoothstep(0f, 1.1f, ((*travel)-closest[0u])));
        col = mix(col, mix(deep, distant, vec3(0.13f)), vec3((shadow * 0.84f)));
        if (shadow>0.5f) {
            (*travel) = closest[0u];
        }
        (*visibility) = max((*visibility), shadow);
    }
    // Integrate light only as far as the first interface, including the scattered light in front of it.
    stepM = ((*travel) / 12f);
    shafts = 0f;
    k = 0i;
    loop {
        if (k<12i) {
            along_1 = (stepM * (f32(k) + 0.5f));
            q_2 = ((*ro_1) + ((*rd_1) * along_1));
            param_110 = q_2;
            param_111 = (*time_3);
            let _e1431 = trenchSunGate((&param_110), (&param_111));
            gate_1 = _e1431;
            if (gate_1==0f) {
                continue;
            }
            param_112 = (((q_2.xz * 0.29f) + (vec2<f32>(0.15f, -0.19f) * q_2[1u])) + vec2<f32>(((*time_3) * 0.024f), 0f));
            let _e1445 = trenchNoise((&param_112));
            fines_1 = (0.55f + (0.45f * _e1445));
            extinction = exp(((-(along_1) * (0.038f + (0.016f * storm))) + (min(q_2[1u], 0f) * 0.039f)));
            shafts = (shafts + ((gate_1 * fines_1) * extinction));
            continue;
        }else{
            break;
        }
        continuing {
            k = (k + 1i);
        }
    }
    col = (col + (((((vec3<f32>(0.34f, 0.5f, 0.3f) * shafts) * stepM) * 0.109f) * light) * (0.32f + (0.68f * clear))));
    return max(col, vec3<f32>(0f, 0f, 0f));
}

// Trace in fault-relative space; project the returned distance from the world camera for marine snow depth.
fn traceWaterColumn() {
    var ray: vec4<f32>;
    var d_1: vec3<f32>;
    var visibility_1: f32;
    var travel_1: f32;
    var param_113: vec3<f32>;
    var param_114: vec3<f32>;
    var param_115: f32;
    var param_116: f32;
    var param_117: f32;
    var param_118: f32;
    var param_119: f32;
    var clip: vec4<f32>;
    let _e23 = unnamed.uInvVP;
    let _e27 = ((vUv_1 * 2f)-vec2(1f));
    ray = (_e23 * vec4<f32>(_e27.x, _e27.y, 1f, 1f));
    d_1 = normalize((ray.xyz / vec3(ray[3u])));
    param_113 = unnamed.uEye;
    param_114 = d_1;
    param_115 = unnamed.uT;
    param_116 = unnamed.uDay;
    param_117 = unnamed.uElderWeather;
    let _e48 = trenchRadiance((&param_113), (&param_114), (&param_115), (&param_116), (&param_117), (&param_118), (&param_119));
    visibility_1 = param_118;
    travel_1 = param_119;
    o = vec4<f32>(_e48.x, _e48.y, _e48.z, 1f);
    let viewProjectionRead = unnamed.uVP;
    let _e62 = (unnamed.uCamPos + (d_1 * travel_1));
    clip = (viewProjectionRead * vec4<f32>(_e62.x, _e62.y, _e62.z, 1f));
    gl_FragDepth = clamp((0.5f + ((0.5f * clip[2u]) / clip[3u])), 0f, 1f);
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> FragmentOutput {
    vUv_1 = vUv;
    traceWaterColumn();
    return FragmentOutput(o, gl_FragDepth);
}
