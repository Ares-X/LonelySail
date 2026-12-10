// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "island resolve" (frag, GLSL sha256 3b2c32839a6c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: 2 input location(s) moved to match the vertex stage by name; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uReflectionPass: f32,
    uCamPos: vec3<f32>,
}

var<private> vH_1: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) 
var uShaded_image: texture_2d<f32>;
var<private> gl_FragCoord_1: vec4<f32>;
var<private> vW_1: vec3<f32>;
var<private> o: vec4<f32>;

fn nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b(p: ptr<function, vec2<i32>>, range: ptr<function, f32>, side: ptr<function, f32>, best: ptr<function, vec4<f32>>, error: ptr<function, f32>) {
    var shaded: vec4<f32>;
    var e: f32;
    var local: f32;

    let _e13 = (*p);
    let _e14 = textureLoad(uShaded_image, _e13, 0i);
    shaded = _e14;
    let _e15 = (*side);
    let _e17 = shaded[3u];
    if ((_e15 * _e17) > 0f) {
        let _e21 = shaded[3u];
        let _e24 = (*range);
        local = abs((log2(abs(_e21)) - _e24));
    } else {
        local = 1000000000f;
    }
    let _e27 = local;
    e = _e27;
    let _e28 = e;
    let _e29 = (*error);
    if (_e28 < _e29) {
        let _e31 = e;
        (*error) = _e31;
        let _e32 = shaded;
        (*best) = _e32;
    }
    return;
}

fn shadedSurface_u0028_vf3_u003b_f1_u003b_vf3_u003b(world: ptr<function, vec3<f32>>, side_1: ptr<function, f32>, colour: ptr<function, vec3<f32>>) -> bool {
    var range_1: f32;
    var p_1: vec2<i32>;
    var last: vec2<i32>;
    var best_1: vec4<f32>;
    var error_1: f32;
    var param: vec2<i32>;
    var param_1: f32;
    var param_2: f32;
    var param_3: vec4<f32>;
    var param_4: f32;
    var param_5: vec2<i32>;
    var param_6: f32;
    var param_7: f32;
    var param_8: vec4<f32>;
    var param_9: f32;
    var param_10: vec2<i32>;
    var param_11: f32;
    var param_12: f32;
    var param_13: vec4<f32>;
    var param_14: f32;
    var param_15: vec2<i32>;
    var param_16: f32;
    var param_17: f32;
    var param_18: vec4<f32>;
    var param_19: f32;
    var param_20: vec2<i32>;
    var param_21: f32;
    var param_22: f32;
    var param_23: vec4<f32>;
    var param_24: f32;
    var param_25: vec2<i32>;
    var param_26: f32;
    var param_27: f32;
    var param_28: vec4<f32>;
    var param_29: f32;
    var param_30: vec2<i32>;
    var param_31: f32;
    var param_32: f32;
    var param_33: vec4<f32>;
    var param_34: f32;
    var param_35: vec2<i32>;
    var param_36: f32;
    var param_37: f32;
    var param_38: vec4<f32>;
    var param_39: f32;
    var param_40: vec2<i32>;
    var param_41: f32;
    var param_42: f32;
    var param_43: vec4<f32>;
    var param_44: f32;

    let _e69 = unnamed.uCamPos;
    let _e70 = (*world);
    range_1 = log2(length((_e69 - _e70)));
    let _e74 = gl_FragCoord_1;
    p_1 = vec2<i32>(_e74.xy);
    let _e77 = textureDimensions(uShaded_image, 0i);
    last = (vec2<i32>(_e77) - vec2(1i));
    best_1 = vec4<f32>(0f, 0f, 0f, 0f);
    error_1 = 100000000f;
    let _e81 = p_1;
    param = _e81;
    let _e82 = range_1;
    param_1 = _e82;
    let _e83 = (*side_1);
    param_2 = _e83;
    let _e84 = best_1;
    param_3 = _e84;
    let _e85 = error_1;
    param_4 = _e85;
    nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param), (&param_1), (&param_2), (&param_3), (&param_4));
    let _e86 = param_3;
    best_1 = _e86;
    let _e87 = param_4;
    error_1 = _e87;
    let _e88 = error_1;
    if (_e88 > 0.004f) {
        let _e90 = p_1;
        let _e92 = last;
        param_5 = clamp((_e90 + vec2<i32>(0i, 1i)), vec2<i32>(0i, 0i), _e92);
        let _e94 = range_1;
        param_6 = _e94;
        let _e95 = (*side_1);
        param_7 = _e95;
        let _e96 = best_1;
        param_8 = _e96;
        let _e97 = error_1;
        param_9 = _e97;
        nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_5), (&param_6), (&param_7), (&param_8), (&param_9));
        let _e98 = param_8;
        best_1 = _e98;
        let _e99 = param_9;
        error_1 = _e99;
        let _e100 = p_1;
        let _e102 = last;
        param_10 = clamp((_e100 - vec2<i32>(0i, 1i)), vec2<i32>(0i, 0i), _e102);
        let _e104 = range_1;
        param_11 = _e104;
        let _e105 = (*side_1);
        param_12 = _e105;
        let _e106 = best_1;
        param_13 = _e106;
        let _e107 = error_1;
        param_14 = _e107;
        nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_10), (&param_11), (&param_12), (&param_13), (&param_14));
        let _e108 = param_13;
        best_1 = _e108;
        let _e109 = param_14;
        error_1 = _e109;
        let _e110 = p_1;
        let _e112 = last;
        param_15 = clamp((_e110 + vec2<i32>(1i, 0i)), vec2<i32>(0i, 0i), _e112);
        let _e114 = range_1;
        param_16 = _e114;
        let _e115 = (*side_1);
        param_17 = _e115;
        let _e116 = best_1;
        param_18 = _e116;
        let _e117 = error_1;
        param_19 = _e117;
        nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_15), (&param_16), (&param_17), (&param_18), (&param_19));
        let _e118 = param_18;
        best_1 = _e118;
        let _e119 = param_19;
        error_1 = _e119;
        let _e120 = p_1;
        let _e122 = last;
        param_20 = clamp((_e120 - vec2<i32>(1i, 0i)), vec2<i32>(0i, 0i), _e122);
        let _e124 = range_1;
        param_21 = _e124;
        let _e125 = (*side_1);
        param_22 = _e125;
        let _e126 = best_1;
        param_23 = _e126;
        let _e127 = error_1;
        param_24 = _e127;
        nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_20), (&param_21), (&param_22), (&param_23), (&param_24));
        let _e128 = param_23;
        best_1 = _e128;
        let _e129 = param_24;
        error_1 = _e129;
        let _e130 = error_1;
        if (_e130 > 10000000f) {
            let _e132 = p_1;
            let _e134 = last;
            param_25 = clamp((_e132 + vec2<i32>(1i, 1i)), vec2<i32>(0i, 0i), _e134);
            let _e136 = range_1;
            param_26 = _e136;
            let _e137 = (*side_1);
            param_27 = _e137;
            let _e138 = best_1;
            param_28 = _e138;
            let _e139 = error_1;
            param_29 = _e139;
            nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_25), (&param_26), (&param_27), (&param_28), (&param_29));
            let _e140 = param_28;
            best_1 = _e140;
            let _e141 = param_29;
            error_1 = _e141;
            let _e142 = p_1;
            let _e144 = last;
            param_30 = clamp((_e142 + vec2<i32>(-1i, 1i)), vec2<i32>(0i, 0i), _e144);
            let _e146 = range_1;
            param_31 = _e146;
            let _e147 = (*side_1);
            param_32 = _e147;
            let _e148 = best_1;
            param_33 = _e148;
            let _e149 = error_1;
            param_34 = _e149;
            nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_30), (&param_31), (&param_32), (&param_33), (&param_34));
            let _e150 = param_33;
            best_1 = _e150;
            let _e151 = param_34;
            error_1 = _e151;
            let _e152 = p_1;
            let _e154 = last;
            param_35 = clamp((_e152 + vec2<i32>(1i, -1i)), vec2<i32>(0i, 0i), _e154);
            let _e156 = range_1;
            param_36 = _e156;
            let _e157 = (*side_1);
            param_37 = _e157;
            let _e158 = best_1;
            param_38 = _e158;
            let _e159 = error_1;
            param_39 = _e159;
            nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_35), (&param_36), (&param_37), (&param_38), (&param_39));
            let _e160 = param_38;
            best_1 = _e160;
            let _e161 = param_39;
            error_1 = _e161;
            let _e162 = p_1;
            let _e164 = last;
            param_40 = clamp((_e162 - vec2<i32>(1i, 1i)), vec2<i32>(0i, 0i), _e164);
            let _e166 = range_1;
            param_41 = _e166;
            let _e167 = (*side_1);
            param_42 = _e167;
            let _e168 = best_1;
            param_43 = _e168;
            let _e169 = error_1;
            param_44 = _e169;
            nearestShaded_u0028_vi2_u003b_f1_u003b_f1_u003b_vf4_u003b_f1_u003b((&param_40), (&param_41), (&param_42), (&param_43), (&param_44));
            let _e170 = param_43;
            best_1 = _e170;
            let _e171 = param_44;
            error_1 = _e171;
        }
    }
    let _e172 = best_1;
    (*colour) = _e172.xyz;
    let _e174 = error_1;
    return (_e174 < 10000000f);
}

fn clipIslandBed_u0028_() {
    let _e5 = vH_1;
    let _e7 = unnamed.uReflectionPass;
    if (_e5 < select(-2.5f, 0f, (_e7 > 0.5f))) {
        discard;
    }
    return;
}

fn main_1() {
    var colour_1: vec3<f32>;
    var param_45: vec3<f32>;
    var param_46: f32;
    var param_47: vec3<f32>;

    clipIslandBed_u0028_();
    let _e7 = vW_1;
    param_45 = _e7;
    param_46 = 1f;
    let _e8 = shadedSurface_u0028_vf3_u003b_f1_u003b_vf3_u003b((&param_45), (&param_46), (&param_47));
    let _e9 = param_47;
    colour_1 = _e9;
    if !(_e8) {
        discard;
    }
    let _e11 = colour_1;
    o = vec4<f32>(_e11.x, _e11.y, _e11.z, 1f);
    return;
}

@fragment 
fn main(@location(3) vH: f32, @builtin(position) gl_FragCoord: vec4<f32>, @location(0) vW: vec3<f32>) -> @location(0) vec4<f32> {
    vH_1 = vH;
    gl_FragCoord_1 = gl_FragCoord;
    vW_1 = vW;
    main_1();
    let _e7 = o;
    return _e7;
}
