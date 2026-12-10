// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "filtered rigging" (frag, GLSL sha256 a26e8ceff815).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLightVP: mat4x4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uWorksReady: f32,
    uWorksTexel: f32,
    uWorksDepth: f32,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uHorizonBias: vec3<f32>,
    uCamPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uFogCol: vec3<f32>,
    uLanternPos: vec3<f32>,
    uFogDen: f32,
    uWet: f32,
    uLanternOn: f32,
}

@group(1) @binding(2) 
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(1) 
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(3) 
var uSkyReflection_image: texture_2d<f32>;
var<private> vLine_1: vec4<f32>;
var<private> gl_FragCoord_1: vec4<f32>;
var<private> vRadii_1: vec2<f32>;
var<private> vWorld_1: vec3<f32>;
var<private> vAxis_1: vec3<f32>;
var<private> vTurns_1: f32;
var<private> vFiber_1: vec3<f32>;
var<private> o: vec4<f32>;

fn lightningIrradiance_u0028_vf3_u003b(delta: ptr<function, vec3<f32>>) -> f32 {
    let _e7 = unnamed.uStrike[3u];
    let _e8 = (*delta);
    let _e9 = (*delta);
    return (_e7 / (1f + (dot(_e8, _e9) * 0.00000625f)));
}

fn lightningDelta_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    let _e3 = unnamed.uStrike;
    let _e5 = (*p);
    return (_e3.xyz - _e5);
}

fn strikeSurfaceLight_u0028_vf3_u003b_vf3_u003b(n: ptr<function, vec3<f32>>, point: ptr<function, vec3<f32>>) -> vec3<f32> {
    var delta_1: vec3<f32>;
    var param: vec3<f32>;
    var strike: vec3<f32>;
    var param_1: vec3<f32>;

    let _e13 = (*point);
    param = _e13;
    let _e14 = lightningDelta_u0028_vf3_u003b((&param));
    delta_1 = _e14;
    let _e15 = delta_1;
    let _e16 = delta_1;
    strike = (_e15 / vec3(max(length(_e16), 1f)));
    let _e21 = delta_1;
    param_1 = _e21;
    let _e22 = lightningIrradiance_u0028_vf3_u003b((&param_1));
    let _e25 = (*n);
    let _e26 = strike;
    let _e32 = (*n)[1u];
    return ((vec3<f32>(0.54f, 0.66f, 0.86f) * (2.5f * _e22)) * ((0.1f + (0.68f * max(dot(_e25, _e26), 0f))) + (0.1f * max(_e32, 0f))));
}

fn shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b(p_1: ptr<function, vec3<f32>>, layer: ptr<function, i32>, radius: ptr<function, f32>, slope: ptr<function, f32>) -> f32 {
    var texel: vec2<f32>;
    var vis: f32;
    var x: i32;
    var y: i32;
    var phi_98_: bool;

    let _e24 = (*p_1);
    let _e26 = any((_e24 <= vec3<f32>(0f, 0f, 0f)));
    phi_98_ = _e26;
    if !(_e26) {
        let _e28 = (*p_1);
        phi_98_ = any((_e28 >= vec3<f32>(1f, 1f, 1f)));
    }
    let _e32 = phi_98_;
    if _e32 {
        return 1f;
    }
    let _e33 = textureDimensions(uBoatShadow_image, 0i);
    texel = (vec2(1f) / vec2<f32>(vec2<i32>(_e33).xy));
    vis = 0f;
    x = -1i;
    loop {
        let _e39 = x;
        if (_e39 <= 1i) {
            y = -1i;
            loop {
                let _e41 = y;
                if (_e41 <= 1i) {
                    let _e43 = (*p_1);
                    let _e45 = x;
                    let _e47 = y;
                    let _e50 = texel;
                    let _e52 = (*radius);
                    let _e54 = (_e43.xy + ((vec2<f32>(f32(_e45), f32(_e47)) * _e50) * _e52));
                    let _e55 = (*layer);
                    let _e58 = (*p_1)[2u];
                    let _e60 = (*slope);
                    let _e64 = vec4<f32>(_e54.x, _e54.y, f32(_e55), ((_e58 - 0.00035f) - _e60));
                    let _e71 = textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler, vec2<f32>(_e64.x, _e64.y), i32(_e64.z), _e64.w);
                    let _e72 = vis;
                    vis = (_e72 + _e71);
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e74 = y;
                    y = (_e74 + 2i);
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e76 = x;
            x = (_e76 + 2i);
        }
    }
    let _e78 = vis;
    let _e81 = (*p_1)[0u];
    let _e83 = (*p_1)[0u];
    let _e87 = (*p_1)[1u];
    let _e89 = (*p_1)[1u];
    return mix(1f, (_e78 * 0.25f), smoothstep(0f, 0.07f, min(min(_e81, (1f - _e83)), min(_e87, (1f - _e89)))));
}

fn worksLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(world: ptr<function, vec3<f32>>, normal: ptr<function, vec3<f32>>, sun: ptr<function, vec3<f32>>, moon: ptr<function, vec3<f32>>) -> vec2<f32> {
    var contrast: f32;
    var ndl: f32;
    var slope_1: f32;
    var p_2: vec3<f32>;
    var beam: f32;
    var param_2: vec3<f32>;
    var param_3: i32;
    var param_4: f32;
    var param_5: f32;
    var local: vec2<f32>;
    var phi_268_: bool;

    let _e26 = (*sun)[1u];
    let _e28 = (*moon)[1u];
    contrast = smoothstep(0f, 0.046f, max(_e26, _e28));
    let _e31 = contrast;
    let _e32 = (_e31 == 0f);
    phi_268_ = _e32;
    if !(_e32) {
        let _e35 = unnamed.uWorksReady;
        phi_268_ = (_e35 < 0.5f);
    }
    let _e38 = phi_268_;
    if _e38 {
        return vec2<f32>(1f, 1f);
    }
    let _e39 = (*normal);
    let _e41 = (*sun)[1u];
    let _e43 = (*moon)[1u];
    let _e45 = (*sun);
    let _e46 = (*moon);
    ndl = max(dot(_e39, select(_e46, _e45, vec3((_e41 >= _e43)))), 0f);
    let _e52 = unnamed.uWorksTexel;
    let _e54 = unnamed.uWorksDepth;
    let _e56 = ndl;
    let _e57 = ndl;
    let _e62 = ndl;
    slope_1 = ((_e52 * _e54) * min(3f, (sqrt(max(0f, (1f - (_e56 * _e57)))) / max(0.25f, _e62))));
    let _e68 = unnamed.uWorksLightVP;
    let _e69 = (*world);
    let _e70 = (*normal);
    let _e72 = unnamed.uWorksTexel;
    let _e74 = (_e69 + (_e70 * _e72));
    p_2 = (((_e68 * vec4<f32>(_e74.x, _e74.y, _e74.z, 1f)).xyz * 0.5f) + vec3(0.5f));
    let _e84 = p_2;
    param_2 = _e84;
    param_3 = 1i;
    param_4 = 0.9f;
    let _e85 = slope_1;
    param_5 = _e85;
    let _e86 = shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b((&param_2), (&param_3), (&param_4), (&param_5));
    let _e87 = contrast;
    beam = mix(1f, _e86, _e87);
    let _e90 = (*sun)[1u];
    let _e92 = (*moon)[1u];
    if (_e90 >= _e92) {
        let _e94 = beam;
        local = vec2<f32>(_e94, 1f);
    } else {
        let _e96 = beam;
        local = vec2<f32>(1f, _e96);
    }
    let _e98 = local;
    return _e98;
}

fn vesselLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b(world_1: ptr<function, vec3<f32>>, sun_1: ptr<function, vec3<f32>>, moon_1: ptr<function, vec3<f32>>, radius_1: ptr<function, f32>) -> vec2<f32> {
    var contrast_1: f32;
    var beam_1: f32;
    var param_6: vec3<f32>;
    var param_7: i32;
    var param_8: f32;
    var param_9: f32;
    var local_1: vec2<f32>;

    let _e20 = (*sun_1)[1u];
    let _e22 = (*moon_1)[1u];
    contrast_1 = smoothstep(0f, 0.046f, max(_e20, _e22));
    let _e25 = contrast_1;
    if (_e25 == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let _e28 = unnamed.uLightVP;
    let _e29 = (*world_1);
    param_6 = (((_e28 * vec4<f32>(_e29.x, _e29.y, _e29.z, 1f)).xyz * 0.5f) + vec3(0.5f));
    param_7 = 0i;
    let _e39 = (*radius_1);
    param_8 = _e39;
    param_9 = 0f;
    let _e40 = shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b((&param_6), (&param_7), (&param_8), (&param_9));
    let _e41 = contrast_1;
    beam_1 = mix(1f, _e40, _e41);
    let _e44 = (*sun_1)[1u];
    let _e46 = (*moon_1)[1u];
    if (_e44 >= _e46) {
        let _e48 = beam_1;
        local_1 = vec2<f32>(_e48, 1f);
    } else {
        let _e50 = beam_1;
        local_1 = vec2<f32>(1f, _e50);
    }
    let _e52 = local_1;
    return _e52;
}

fn solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(world_2: ptr<function, vec3<f32>>, normal_1: ptr<function, vec3<f32>>, sun_2: ptr<function, vec3<f32>>, moon_2: ptr<function, vec3<f32>>) -> vec2<f32> {
    var param_10: vec3<f32>;
    var param_11: vec3<f32>;
    var param_12: vec3<f32>;
    var param_13: f32;
    var param_14: vec3<f32>;
    var param_15: vec3<f32>;
    var param_16: vec3<f32>;
    var param_17: vec3<f32>;

    let _e13 = (*world_2);
    param_10 = _e13;
    let _e14 = (*sun_2);
    param_11 = _e14;
    let _e15 = (*moon_2);
    param_12 = _e15;
    param_13 = 0.73f;
    let _e16 = vesselLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b((&param_10), (&param_11), (&param_12), (&param_13));
    let _e17 = (*world_2);
    param_14 = _e17;
    let _e18 = (*normal_1);
    param_15 = _e18;
    let _e19 = (*sun_2);
    param_16 = _e19;
    let _e20 = (*moon_2);
    param_17 = _e20;
    let _e21 = worksLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_14), (&param_15), (&param_16), (&param_17));
    return (_e16 * _e21);
}

fn skyProbeUV_u0028_vf3_u003b(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var local_2: f32;

    let _e12 = (*d);
    let _e14 = (*d);
    if (dot(_e12.xz, _e14.xz) > 0.00000001f) {
        let _e19 = (*d)[0u];
        let _e21 = (*d)[2u];
        local_2 = atan2(_e19, _e21);
    } else {
        local_2 = 0f;
    }
    let _e23 = local_2;
    az = _e23;
    let _e24 = az;
    let _e28 = (*d)[1u];
    return vec2<f32>(((_e24 / 6.2831855f) + 0.5f), (asin(clamp(_e28, 0f, 1f)) / 1.5707963f));
}

fn deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b(rel: ptr<function, vec3<f32>>, key: ptr<function, vec3<f32>>, lod: ptr<function, f32>) -> f32 {
    var reach: f32;
    var hit: vec3<f32>;
    var param_18: vec3<f32>;

    let _e13 = unnamed.uCloudBase;
    let _e15 = (*rel)[1u];
    let _e19 = (*key)[1u];
    reach = (max(0f, (_e13 - _e15)) / max(_e19, 0.032f));
    let _e22 = (*rel);
    let _e23 = (*key);
    let _e24 = reach;
    hit = (_e22 + (_e23 * _e24));
    let _e27 = hit;
    param_18 = normalize(_e27);
    let _e29 = skyProbeUV_u0028_vf3_u003b((&param_18));
    let _e30 = (*lod);
    let _e31 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e29, _e30);
    return _e31.w;
}

fn cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b(rel_1: ptr<function, vec3<f32>>, sun_3: ptr<function, vec3<f32>>, moon_3: ptr<function, vec3<f32>>, radiance: ptr<function, vec2<f32>>) -> vec2<f32> {
    var vis_1: vec2<f32>;
    var param_19: vec3<f32>;
    var param_20: vec3<f32>;
    var param_21: f32;
    var param_22: vec3<f32>;
    var param_23: vec3<f32>;
    var param_24: f32;

    vis_1 = vec2<f32>(1f, 1f);
    let _e19 = (*radiance)[0u];
    if (_e19 > 0f) {
        let _e21 = (*rel_1);
        param_19 = _e21;
        let _e22 = (*sun_3);
        param_20 = _e22;
        param_21 = 1.6f;
        let _e23 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_19), (&param_20), (&param_21));
        vis_1[0u] = mix(0.14f, 1f, _e23);
    }
    let _e27 = (*radiance)[1u];
    if (_e27 > 0f) {
        let _e29 = (*rel_1);
        param_22 = _e29;
        let _e30 = (*moon_3);
        param_23 = _e30;
        param_24 = 1.6f;
        let _e31 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_22), (&param_23), (&param_24));
        vis_1[1u] = mix(0.14f, 1f, _e31);
    }
    let _e34 = vis_1;
    return _e34;
}

fn diffuseSky_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(n_1: ptr<function, vec3<f32>>, sun_4: ptr<function, vec3<f32>>, lower: ptr<function, vec3<f32>>, upper: ptr<function, vec3<f32>>) -> vec3<f32> {
    var base: vec3<f32>;

    let _e9 = (*lower);
    let _e10 = (*upper);
    let _e12 = (*n_1)[1u];
    base = mix(_e9, _e10, vec3((0.5f + (0.5f * _e12))));
    let _e17 = base;
    let _e19 = base;
    let _e21 = unnamed.uHorizonBias;
    let _e22 = (*n_1);
    let _e24 = (*sun_4);
    return max((_e17 * 0.53f), (_e19 + (_e21 * dot(_e22.xz, _e24.xz))));
}

fn ropePixel_u0028_f1_u003b_vf2_u003b(x_1: ptr<function, f32>, halfWidth: ptr<function, vec2<f32>>) -> vec2<f32> {
    var a: f32;
    var b: f32;
    var p_3: f32;
    var tail: f32;
    var moment: f32;
    var tip: f32;
    var local_3: f32;

    let _e20 = (*halfWidth)[0u];
    let _e22 = (*halfWidth)[1u];
    a = max(_e20, _e22);
    let _e25 = (*halfWidth)[0u];
    let _e27 = (*halfWidth)[1u];
    b = min(_e25, _e27);
    let _e29 = (*x_1);
    p_3 = abs(_e29);
    let _e31 = p_3;
    let _e32 = a;
    let _e33 = b;
    if (_e31 <= (_e32 - _e33)) {
        let _e36 = p_3;
        let _e37 = a;
        tail = (0.5f - (_e36 / (2f * _e37)));
        let _e41 = p_3;
        let _e42 = p_3;
        let _e44 = a;
        let _e45 = a;
        let _e48 = b;
        let _e49 = b;
        let _e53 = a;
        moment = ((((_e41 * _e42) - (_e44 * _e45)) - ((_e48 * _e49) / 3f)) / (4f * _e53));
    } else {
        let _e56 = a;
        let _e57 = b;
        let _e59 = p_3;
        tip = max(((_e56 + _e57) - _e59), 0f);
        let _e62 = tip;
        let _e63 = tip;
        let _e65 = a;
        let _e67 = b;
        tail = ((_e62 * _e63) / ((8f * _e65) * max(_e67, 0.00001f)));
        let _e71 = tail;
        let _e73 = a;
        let _e74 = b;
        let _e76 = tip;
        moment = (-(_e71) * ((_e73 + _e74) - ((2f * _e76) / 3f)));
    }
    let _e81 = (*x_1);
    if (_e81 < 0f) {
        let _e83 = tail;
        local_3 = _e83;
    } else {
        let _e84 = tail;
        local_3 = (1f - _e84);
    }
    let _e86 = local_3;
    let _e87 = moment;
    return vec2<f32>(_e86, _e87);
}

fn main_1() {
    var line: vec2<f32>;
    var from_: vec2<f32>;
    var len: f32;
    var dir: vec2<f32>;
    var along: f32;
    var d_1: f32;
    var r: f32;
    var halfWidth_1: vec2<f32>;
    var slice: vec2<f32>;
    var param_25: f32;
    var param_26: vec2<f32>;
    var param_27: f32;
    var param_28: vec2<f32>;
    var cover: f32;
    var view: vec3<f32>;
    var side: vec3<f32>;
    var arc: f32;
    var normal_2: vec3<f32>;
    var light: vec3<f32>;
    var param_29: vec3<f32>;
    var param_30: vec3<f32>;
    var param_31: vec3<f32>;
    var param_32: vec3<f32>;
    var direct: vec2<f32>;
    var param_33: vec3<f32>;
    var param_34: vec3<f32>;
    var param_35: vec3<f32>;
    var param_36: vec2<f32>;
    var param_37: vec3<f32>;
    var param_38: vec3<f32>;
    var param_39: vec3<f32>;
    var param_40: vec3<f32>;
    var lamp: vec3<f32>;
    var lay: f32;
    var relief: f32;
    var param_41: vec3<f32>;
    var param_42: vec3<f32>;
    var color: vec3<f32>;

    let _e69 = vLine_1;
    let _e71 = vLine_1;
    line = (_e69.zw - _e71.xy);
    let _e74 = gl_FragCoord_1;
    let _e76 = vLine_1;
    from_ = (_e74.xy - _e76.xy);
    let _e79 = line;
    len = max(length(_e79), 0.001f);
    let _e82 = line;
    let _e83 = len;
    dir = (_e82 / vec2(_e83));
    let _e86 = from_;
    let _e87 = dir;
    along = dot(_e86, _e87);
    let _e89 = from_;
    let _e91 = dir[1u];
    let _e94 = dir[0u];
    d_1 = dot(_e89, vec2<f32>(-(_e91), _e94));
    let _e98 = vRadii_1[0u];
    let _e100 = vRadii_1[1u];
    let _e101 = along;
    let _e102 = len;
    r = mix(_e98, _e100, clamp((_e101 / _e102), 0f, 1f));
    let _e106 = dir;
    halfWidth_1 = max((abs(_e106) * 0.5f), vec2<f32>(0.00001f, 0.00001f));
    let _e110 = d_1;
    let _e111 = r;
    param_25 = (_e110 + _e111);
    let _e113 = halfWidth_1;
    param_26 = _e113;
    let _e114 = ropePixel_u0028_f1_u003b_vf2_u003b((&param_25), (&param_26));
    let _e115 = d_1;
    let _e116 = r;
    param_27 = (_e115 - _e116);
    let _e118 = halfWidth_1;
    param_28 = _e118;
    let _e119 = ropePixel_u0028_f1_u003b_vf2_u003b((&param_27), (&param_28));
    slice = (_e114 - _e119);
    let _e122 = slice[0u];
    cover = _e122;
    let _e123 = along;
    let _e126 = along;
    let _e127 = len;
    let _e132 = cover;
    cover = (_e132 * (clamp((_e123 + 0.5f), 0f, 1f) - clamp(((_e126 - _e127) + 0.5f), 0f, 1f)));
    let _e134 = cover;
    if (_e134 < 0.001f) {
        discard;
    }
    let _e137 = unnamed.uCamPos;
    let _e138 = vWorld_1;
    view = normalize((_e137 - _e138));
    let _e141 = view;
    let _e142 = vAxis_1;
    side = cross(_e141, _e142);
    let _e144 = side;
    let _e147 = side;
    side = (_e147 / vec3(max(length(_e144), 0.001f)));
    let _e150 = d_1;
    let _e152 = slice[1u];
    let _e154 = slice[0u];
    let _e158 = r;
    arc = clamp(((_e150 - (_e152 / max(_e154, 0.00001f))) / max(_e158, 0.001f)), -0.999f, 0.999f);
    let _e162 = vAxis_1;
    let _e163 = side;
    let _e165 = arc;
    let _e166 = arc;
    let _e172 = side;
    let _e173 = arc;
    normal_2 = ((cross(_e162, _e163) * sqrt(max(0f, (1f - (_e165 * _e166))))) + (_e172 * _e173));
    let _e176 = normal_2;
    param_29 = _e176;
    let _e178 = unnamed.uSunDir;
    param_30 = _e178;
    let _e180 = unnamed.uAmbBot;
    param_31 = _e180;
    let _e182 = unnamed.uAmbTop;
    param_32 = _e182;
    let _e183 = diffuseSky_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_29), (&param_30), (&param_31), (&param_32));
    light = _e183;
    let _e184 = vWorld_1;
    let _e186 = unnamed.uCamPos;
    let _e190 = unnamed.uSunCol[0u];
    let _e193 = unnamed.uMoonCol[0u];
    param_33 = (_e184 - _e186);
    let _e196 = unnamed.uSunDir;
    param_34 = _e196;
    let _e198 = unnamed.uMoonDir;
    param_35 = _e198;
    param_36 = vec2<f32>(_e190, _e193);
    let _e199 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_33), (&param_34), (&param_35), (&param_36));
    let _e200 = vWorld_1;
    param_37 = _e200;
    let _e201 = normal_2;
    param_38 = _e201;
    let _e203 = unnamed.uSunDir;
    param_39 = _e203;
    let _e205 = unnamed.uMoonDir;
    param_40 = _e205;
    let _e206 = solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_37), (&param_38), (&param_39), (&param_40));
    direct = (_e199 * _e206);
    let _e209 = direct[0u];
    let _e211 = unnamed.uSunCol;
    let _e213 = normal_2;
    let _e215 = unnamed.uSunDir;
    let _e220 = direct[1u];
    let _e222 = unnamed.uMoonCol;
    let _e224 = normal_2;
    let _e226 = unnamed.uMoonDir;
    let _e231 = light;
    light = (_e231 + (((_e211 * _e209) * max(dot(_e213, _e215), 0f)) + ((_e222 * _e220) * max(dot(_e224, _e226), 0f))));
    let _e234 = unnamed.uLanternPos;
    let _e235 = vWorld_1;
    lamp = (_e234 - _e235);
    let _e238 = unnamed.uLanternOn;
    let _e241 = normal_2;
    let _e242 = lamp;
    let _e247 = lamp;
    let _e248 = lamp;
    let _e254 = light;
    light = (_e254 + ((((vec3<f32>(1f, 0.6f, 0.26f) * _e238) * 0.5f) * max(dot(_e241, normalize(_e242)), 0f)) / vec3((1f + (1.5f * dot(_e247, _e248))))));
    let _e256 = vTurns_1;
    let _e258 = arc;
    lay = ((3f * _e256) + (0.47746f * asin(_e258)));
    let _e262 = lay;
    let _e265 = r;
    let _e268 = lay;
    let _e269 = fwidth(_e268);
    relief = ((cos((6.28318f * _e262)) * smoothstep(1.3f, 3.3f, _e265)) * (1f - smoothstep(0.16f, 0.52f, _e269)));
    let _e275 = unnamed.uStrike[3u];
    if (_e275 > 0.001f) {
        let _e277 = normal_2;
        param_41 = _e277;
        let _e278 = vWorld_1;
        param_42 = _e278;
        let _e279 = strikeSurfaceLight_u0028_vf3_u003b_vf3_u003b((&param_41), (&param_42));
        let _e280 = light;
        light = (_e280 + _e279);
    }
    let _e282 = vFiber_1;
    let _e283 = relief;
    let _e288 = unnamed.uWet;
    let _e292 = light;
    color = (((_e282 * (1f + (0.12f * _e283))) * (1f - (0.28f * _e288))) * _e292);
    let _e295 = unnamed.uFogCol;
    let _e296 = color;
    let _e298 = unnamed.uCamPos;
    let _e299 = vWorld_1;
    let _e304 = unnamed.uFogDen;
    color = mix(_e295, _e296, vec3(exp((-(length((_e298 - _e299))) * _e304))));
    let _e309 = color;
    let _e310 = cover;
    let _e311 = (_e309 * _e310);
    let _e312 = cover;
    o = vec4<f32>(_e311.x, _e311.y, _e311.z, _e312);
    return;
}

@fragment 
fn main(@location(0) @interpolate(flat) vLine: vec4<f32>, @builtin(position) gl_FragCoord: vec4<f32>, @location(1) @interpolate(flat) vRadii: vec2<f32>, @location(4) vWorld: vec3<f32>, @location(2) @interpolate(flat) vAxis: vec3<f32>, @location(5) vTurns: f32, @location(3) @interpolate(flat) vFiber: vec3<f32>) -> @location(0) vec4<f32> {
    vLine_1 = vLine;
    gl_FragCoord_1 = gl_FragCoord;
    vRadii_1 = vRadii;
    vWorld_1 = vWorld;
    vAxis_1 = vAxis;
    vTurns_1 = vTurns;
    vFiber_1 = vFiber;
    main_1();
    let _e15 = o;
    return _e15;
}
