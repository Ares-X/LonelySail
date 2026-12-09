// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "boat" (frag, GLSL sha256 8606fb27882a).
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
    uSurfaceReady: u32,
    uBreakerReach: f32,
    uHorizonBias: vec3<f32>,
    uReliefBlend: vec2<f32>,
    uReliefSurvey: vec4<f32>,
    uCamPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uFogCol: vec3<f32>,
    uLanternPos: vec3<f32>,
    uLanternCol: vec3<f32>,
    uSecondLamp: vec4<f32>,
    uShelterLight: vec4<f32>,
    uWaterCol: vec3<f32>,
    uReflectionPass: f32,
    uFogDen: f32,
    uLanternOn: f32,
    uWet: f32,
    uClothSeed: f32,
    uRigKind: f32,
    uPineDawn: f32,
    uWhaleGlow: f32,
    uCanvasColor: vec3<f32>,
    uCanvasMetres: vec2<f32>,
    uReef: vec2<f32>,
    uSailSize: vec2<f32>,
    uModel: mat4x4<f32>,
    uT: f32,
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
@group(1) @binding(6) 
var uCoastSurface_sampler: sampler;
@group(1) @binding(5) 
var uCoastSurface_image: texture_2d_array<f32>;
@group(1) @binding(8) 
var uIslandReliefMap_sampler: sampler;
@group(1) @binding(7) 
var uIslandReliefMap_image: texture_2d<f32>;
@group(1) @binding(10) 
var uLastReliefMap_sampler: sampler;
@group(1) @binding(9) 
var uLastReliefMap_image: texture_2d<f32>;
var<private> vWash_1: vec2<f32>;
var<private> vW_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vM_1: f32;
var<private> vC_1: vec3<f32>;
var<private> vUV_1: vec2<f32>;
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

fn lampRadiance_u0028_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b(delta_2: ptr<function, vec3<f32>>, power: ptr<function, f32>, N: ptr<function, vec3<f32>>, V: ptr<function, vec3<f32>>, alb: ptr<function, vec3<f32>>, gloss: ptr<function, f32>, specK: ptr<function, f32>) -> vec3<f32> {
    var d2_: f32;
    var incoming: vec3<f32>;
    var ndl: f32;
    var diffuse: f32;
    var grazing: f32;
    var specular: f32;

    let _e26 = (*delta_2);
    let _e27 = (*delta_2);
    d2_ = dot(_e26, _e27);
    let _e29 = (*delta_2);
    let _e30 = d2_;
    incoming = (_e29 * inverseSqrt(max(0.0001f, _e30)));
    let _e34 = (*N);
    let _e35 = incoming;
    ndl = max(dot(_e34, _e35), 0f);
    let _e38 = ndl;
    diffuse = ((1.45f * _e38) + 0.16f);
    let _e41 = (*N);
    let _e42 = (*V);
    grazing = pow((1f - clamp(dot(_e41, _e42), 0f, 1f)), 3.4f);
    let _e47 = (*specK);
    let _e50 = grazing;
    let _e53 = (*N);
    let _e54 = (*V);
    let _e55 = incoming;
    let _e60 = (*gloss);
    let _e64 = ndl;
    specular = (((((0.55f * _e47) + 0.045f) + (0.18f * _e50)) * pow(max(dot(_e53, normalize((_e54 + _e55))), 0f), max(_e60, 14f))) * _e64);
    let _e67 = unnamed.uLanternCol;
    let _e68 = (*power);
    let _e69 = d2_;
    let _e74 = (*alb);
    let _e75 = diffuse;
    let _e77 = specular;
    return ((_e67 * (_e68 / (0.48f + (0.84f * _e69)))) * ((_e74 * _e75) + vec3(_e77)));
}

fn islandReliefHeight_u0028_vf2_u003b(lp: ptr<function, vec2<f32>>) -> f32 {
    var encoded: vec2<f32>;

    let _e15 = (*lp);
    let _e18 = unnamed.uReliefSurvey[0u];
    let _e22 = textureSampleLevel(uIslandReliefMap_image, uIslandReliefMap_sampler, (vec2(0.5f) + (_e15 * _e18)), 0f);
    encoded = _e22.xy;
    let _e26 = unnamed.uReliefBlend[1u];
    if (_e26 < 1f) {
        let _e28 = (*lp);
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

fn terrainHorizon_u0028_vf2_u003b_f1_u003b_vf2_u003b_f1_u003b(site: ptr<function, vec2<f32>>, height: ptr<function, f32>, ray: ptr<function, vec2<f32>>, reach: ptr<function, f32>) -> f32 {
    var elevation: f32;
    var param_2: vec2<f32>;

    let _e6 = (*site);
    let _e7 = (*ray);
    let _e8 = (*reach);
    param_2 = (_e6 + (_e7 * _e8));
    let _e11 = islandReliefHeight_u0028_vf2_u003b((&param_2));
    elevation = _e11;
    let _e12 = elevation;
    let _e13 = (*height);
    let _e15 = (*reach);
    return ((_e12 - _e13) / _e15);
}

fn coastalVisibility_u0028_vf2_u003b_f1_u003b_vf3_u003b(site_1: ptr<function, vec2<f32>>, height_1: ptr<function, f32>, light: ptr<function, vec3<f32>>) -> vec2<f32> {
    var cell: f32;
    var span: f32;
    var base: f32;
    var param_3: vec2<f32>;
    var aperture: f32;
    var dir: vec2<f32>;
    var i: i32;
    var near: f32;
    var param_4: vec2<f32>;
    var param_5: f32;
    var param_6: vec2<f32>;
    var param_7: f32;
    var far: f32;
    var param_8: vec2<f32>;
    var param_9: f32;
    var param_10: vec2<f32>;
    var param_11: f32;
    var slope: f32;
    var sky: f32;
    var horizontal: f32;
    var sun: f32;
    var ray_1: vec2<f32>;
    var run: f32;
    var horizon: f32;
    var i_1: i32;
    var param_12: vec2<f32>;
    var param_13: f32;
    var param_14: vec2<f32>;
    var param_15: f32;
    var clearance: f32;

    let _e60 = unnamed.uReliefSurvey[1u];
    cell = _e60;
    let _e63 = unnamed.uReliefSurvey[0u];
    span = (1f / _e63);
    let _e65 = (*height_1);
    let _e66 = (*site_1);
    param_3 = _e66;
    let _e67 = islandReliefHeight_u0028_vf2_u003b((&param_3));
    let _e69 = cell;
    base = (max(_e65, _e67) + (0.16f * _e69));
    aperture = 0f;
    dir = vec2<f32>(0.93f, 0.37f);
    i = 0i;
    loop {
        let _e72 = i;
        if (_e72 < 4i) {
            let _e74 = cell;
            let _e76 = span;
            let _e79 = (*site_1);
            param_4 = _e79;
            let _e80 = base;
            param_5 = _e80;
            let _e81 = dir;
            param_6 = _e81;
            param_7 = max((_e74 * 1.7f), (_e76 * 0.013f));
            let _e82 = terrainHorizon_u0028_vf2_u003b_f1_u003b_vf2_u003b_f1_u003b((&param_4), (&param_5), (&param_6), (&param_7));
            near = _e82;
            let _e83 = cell;
            let _e85 = span;
            let _e88 = (*site_1);
            param_8 = _e88;
            let _e89 = base;
            param_9 = _e89;
            let _e90 = dir;
            param_10 = _e90;
            param_11 = max((_e83 * 4f), (_e85 * 0.073f));
            let _e91 = terrainHorizon_u0028_vf2_u003b_f1_u003b_vf2_u003b_f1_u003b((&param_8), (&param_9), (&param_10), (&param_11));
            far = _e91;
            let _e92 = near;
            let _e93 = far;
            slope = max(0f, max(_e92, _e93));
            let _e96 = slope;
            let _e97 = slope;
            let _e98 = slope;
            let _e103 = aperture;
            aperture = (_e103 + (_e96 * inverseSqrt((1f + (_e97 * _e98)))));
            let _e106 = dir[1u];
            let _e109 = dir[0u];
            dir = vec2<f32>(-(_e106), _e109);
            continue;
        } else {
            break;
        }
        continuing {
            let _e111 = i;
            i = (_e111 + 1i);
        }
    }
    let _e113 = aperture;
    sky = clamp((1f - (0.31f * _e113)), 0.37f, 1f);
    let _e117 = (*light);
    horizontal = length(_e117.xz);
    sun = 1f;
    let _e121 = (*light)[1u];
    let _e123 = horizontal;
    if ((_e121 > -0.02f) && (_e123 > 0.02f)) {
        let _e126 = (*light);
        let _e128 = horizontal;
        ray_1 = (_e126.xz / vec2(_e128));
        let _e131 = cell;
        let _e133 = span;
        run = max((_e131 * 1.3f), (_e133 * 0.0055f));
        horizon = -1f;
        i_1 = 0i;
        loop {
            let _e136 = i_1;
            if (_e136 < 7i) {
                let _e138 = horizon;
                let _e139 = (*site_1);
                param_12 = _e139;
                let _e140 = base;
                param_13 = _e140;
                let _e141 = ray_1;
                param_14 = _e141;
                let _e142 = run;
                param_15 = _e142;
                let _e143 = terrainHorizon_u0028_vf2_u003b_f1_u003b_vf2_u003b_f1_u003b((&param_12), (&param_13), (&param_14), (&param_15));
                horizon = max(_e138, _e143);
                let _e145 = run;
                run = (_e145 * 2.08f);
                continue;
            } else {
                break;
            }
            continuing {
                let _e147 = i_1;
                i_1 = (_e147 + 1i);
            }
        }
        let _e150 = (*light)[1u];
        let _e151 = horizontal;
        let _e153 = horizon;
        clearance = ((_e150 / _e151) - _e153);
        let _e155 = clearance;
        sun = smoothstep(-0.055f, 0.078f, _e155);
    }
    let _e157 = sky;
    let _e158 = sun;
    return vec2<f32>(_e157, _e158);
}

fn shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b(p_1: ptr<function, vec3<f32>>, layer: ptr<function, i32>, radius: ptr<function, f32>, slope_1: ptr<function, f32>) -> f32 {
    var texel: vec2<f32>;
    var vis: f32;
    var x: i32;
    var y: i32;
    var phi_176_: bool;

    let _e24 = (*p_1);
    let _e26 = any((_e24 <= vec3<f32>(0f, 0f, 0f)));
    phi_176_ = _e26;
    if !(_e26) {
        let _e28 = (*p_1);
        phi_176_ = any((_e28 >= vec3<f32>(1f, 1f, 1f)));
    }
    let _e32 = phi_176_;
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
                    let _e60 = (*slope_1);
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

fn worksLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(world: ptr<function, vec3<f32>>, normal: ptr<function, vec3<f32>>, sun_1: ptr<function, vec3<f32>>, moon: ptr<function, vec3<f32>>) -> vec2<f32> {
    var contrast: f32;
    var ndl_1: f32;
    var slope_2: f32;
    var p_2: vec3<f32>;
    var beam: f32;
    var param_16: vec3<f32>;
    var param_17: i32;
    var param_18: f32;
    var param_19: f32;
    var local: vec2<f32>;
    var phi_346_: bool;

    let _e26 = (*sun_1)[1u];
    let _e28 = (*moon)[1u];
    contrast = smoothstep(0f, 0.046f, max(_e26, _e28));
    let _e31 = contrast;
    let _e32 = (_e31 == 0f);
    phi_346_ = _e32;
    if !(_e32) {
        let _e35 = unnamed.uWorksReady;
        phi_346_ = (_e35 < 0.5f);
    }
    let _e38 = phi_346_;
    if _e38 {
        return vec2<f32>(1f, 1f);
    }
    let _e39 = (*normal);
    let _e41 = (*sun_1)[1u];
    let _e43 = (*moon)[1u];
    let _e45 = (*sun_1);
    let _e46 = (*moon);
    ndl_1 = max(dot(_e39, select(_e46, _e45, vec3((_e41 >= _e43)))), 0f);
    let _e52 = unnamed.uWorksTexel;
    let _e54 = unnamed.uWorksDepth;
    let _e56 = ndl_1;
    let _e57 = ndl_1;
    let _e62 = ndl_1;
    slope_2 = ((_e52 * _e54) * min(3f, (sqrt(max(0f, (1f - (_e56 * _e57)))) / max(0.25f, _e62))));
    let _e68 = unnamed.uWorksLightVP;
    let _e69 = (*world);
    let _e70 = (*normal);
    let _e72 = unnamed.uWorksTexel;
    let _e74 = (_e69 + (_e70 * _e72));
    p_2 = (((_e68 * vec4<f32>(_e74.x, _e74.y, _e74.z, 1f)).xyz * 0.5f) + vec3(0.5f));
    let _e84 = p_2;
    param_16 = _e84;
    param_17 = 1i;
    param_18 = 0.9f;
    let _e85 = slope_2;
    param_19 = _e85;
    let _e86 = shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b((&param_16), (&param_17), (&param_18), (&param_19));
    let _e87 = contrast;
    beam = mix(1f, _e86, _e87);
    let _e90 = (*sun_1)[1u];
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

fn vesselLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b(world_1: ptr<function, vec3<f32>>, sun_2: ptr<function, vec3<f32>>, moon_1: ptr<function, vec3<f32>>, radius_1: ptr<function, f32>) -> vec2<f32> {
    var contrast_1: f32;
    var beam_1: f32;
    var param_20: vec3<f32>;
    var param_21: i32;
    var param_22: f32;
    var param_23: f32;
    var local_1: vec2<f32>;

    let _e20 = (*sun_2)[1u];
    let _e22 = (*moon_1)[1u];
    contrast_1 = smoothstep(0f, 0.046f, max(_e20, _e22));
    let _e25 = contrast_1;
    if (_e25 == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let _e28 = unnamed.uLightVP;
    let _e29 = (*world_1);
    param_20 = (((_e28 * vec4<f32>(_e29.x, _e29.y, _e29.z, 1f)).xyz * 0.5f) + vec3(0.5f));
    param_21 = 0i;
    let _e39 = (*radius_1);
    param_22 = _e39;
    param_23 = 0f;
    let _e40 = shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b((&param_20), (&param_21), (&param_22), (&param_23));
    let _e41 = contrast_1;
    beam_1 = mix(1f, _e40, _e41);
    let _e44 = (*sun_2)[1u];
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

fn solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(world_2: ptr<function, vec3<f32>>, normal_1: ptr<function, vec3<f32>>, sun_3: ptr<function, vec3<f32>>, moon_2: ptr<function, vec3<f32>>) -> vec2<f32> {
    var param_24: vec3<f32>;
    var param_25: vec3<f32>;
    var param_26: vec3<f32>;
    var param_27: f32;
    var param_28: vec3<f32>;
    var param_29: vec3<f32>;
    var param_30: vec3<f32>;
    var param_31: vec3<f32>;

    let _e13 = (*world_2);
    param_24 = _e13;
    let _e14 = (*sun_3);
    param_25 = _e14;
    let _e15 = (*moon_2);
    param_26 = _e15;
    param_27 = 0.73f;
    let _e16 = vesselLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b((&param_24), (&param_25), (&param_26), (&param_27));
    let _e17 = (*world_2);
    param_28 = _e17;
    let _e18 = (*normal_1);
    param_29 = _e18;
    let _e19 = (*sun_3);
    param_30 = _e19;
    let _e20 = (*moon_2);
    param_31 = _e20;
    let _e21 = worksLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_28), (&param_29), (&param_30), (&param_31));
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
    var reach_1: f32;
    var hit: vec3<f32>;
    var param_32: vec3<f32>;

    let _e13 = unnamed.uCloudBase;
    let _e15 = (*rel)[1u];
    let _e19 = (*key)[1u];
    reach_1 = (max(0f, (_e13 - _e15)) / max(_e19, 0.032f));
    let _e22 = (*rel);
    let _e23 = (*key);
    let _e24 = reach_1;
    hit = (_e22 + (_e23 * _e24));
    let _e27 = hit;
    param_32 = normalize(_e27);
    let _e29 = skyProbeUV_u0028_vf3_u003b((&param_32));
    let _e30 = (*lod);
    let _e31 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e29, _e30);
    return _e31.w;
}

fn cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b(rel_1: ptr<function, vec3<f32>>, sun_4: ptr<function, vec3<f32>>, moon_3: ptr<function, vec3<f32>>, radiance: ptr<function, vec2<f32>>) -> vec2<f32> {
    var vis_1: vec2<f32>;
    var param_33: vec3<f32>;
    var param_34: vec3<f32>;
    var param_35: f32;
    var param_36: vec3<f32>;
    var param_37: vec3<f32>;
    var param_38: f32;

    vis_1 = vec2<f32>(1f, 1f);
    let _e19 = (*radiance)[0u];
    if (_e19 > 0f) {
        let _e21 = (*rel_1);
        param_33 = _e21;
        let _e22 = (*sun_4);
        param_34 = _e22;
        param_35 = 1.6f;
        let _e23 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_33), (&param_34), (&param_35));
        vis_1[0u] = mix(0.14f, 1f, _e23);
    }
    let _e27 = (*radiance)[1u];
    if (_e27 > 0f) {
        let _e29 = (*rel_1);
        param_36 = _e29;
        let _e30 = (*moon_3);
        param_37 = _e30;
        param_38 = 1.6f;
        let _e31 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_36), (&param_37), (&param_38));
        vis_1[1u] = mix(0.14f, 1f, _e31);
    }
    let _e34 = vis_1;
    return _e34;
}

fn diffuseSky_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(n_1: ptr<function, vec3<f32>>, sun_5: ptr<function, vec3<f32>>, lower: ptr<function, vec3<f32>>, upper: ptr<function, vec3<f32>>) -> vec3<f32> {
    var base_1: vec3<f32>;

    let _e9 = (*lower);
    let _e10 = (*upper);
    let _e12 = (*n_1)[1u];
    base_1 = mix(_e9, _e10, vec3((0.5f + (0.5f * _e12))));
    let _e17 = base_1;
    let _e19 = base_1;
    let _e21 = unnamed.uHorizonBias;
    let _e22 = (*n_1);
    let _e24 = (*sun_5);
    return max((_e17 * 0.53f), (_e19 + (_e21 * dot(_e22.xz, _e24.xz))));
}

fn skyRadianceAt_u0028_vf2_u003b_f1_u003b(uv: ptr<function, vec2<f32>>, lod_1: ptr<function, f32>) -> vec3<f32> {
    let _e4 = (*uv);
    let _e5 = (*lod_1);
    let _e6 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e4, _e5);
    return _e6.xyz;
}

fn wetTimberLight_u0028_vf3_u003b_vf3_u003b_f1_u003b_b1_u003b(N_1: ptr<function, vec3<f32>>, V_1: ptr<function, vec3<f32>>, film: ptr<function, f32>, hull: ptr<function, bool>) -> vec3<f32> {
    var ray_2: vec3<f32>;
    var sky_1: vec3<f32>;
    var param_39: vec3<f32>;
    var param_40: vec2<f32>;
    var param_41: f32;
    var horizon_1: f32;
    var water: vec3<f32>;
    var reflected: vec3<f32>;
    var fresnel: f32;
    var env: vec3<f32>;
    var fresnel_1: f32;

    let _e37 = (*V_1);
    let _e39 = (*N_1);
    ray_2 = reflect(-(_e37), _e39);
    let _e41 = ray_2;
    param_39 = _e41;
    let _e42 = skyProbeUV_u0028_vf3_u003b((&param_39));
    let _e43 = (*film);
    param_40 = _e42;
    param_41 = mix(3.2f, 1.15f, _e43);
    let _e45 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_40), (&param_41));
    sky_1 = _e45;
    let _e46 = (*hull);
    if _e46 {
        let _e48 = ray_2[1u];
        horizon_1 = smoothstep(-0.86f, -0.06f, _e48);
        let _e51 = unnamed.uWaterCol;
        let _e53 = unnamed.uAmbTop;
        let _e55 = unnamed.uSunCol;
        let _e59 = unnamed.uSunDir[1u];
        let _e64 = sky_1;
        let _e65 = horizon_1;
        water = mix((_e51 * (_e53 + ((_e55 * 0.28f) * max(0f, _e59)))), _e64, vec3((0.09f + (0.32f * _e65))));
        let _e70 = water;
        let _e71 = sky_1;
        let _e73 = ray_2[1u];
        reflected = mix(_e70, _e71, vec3(smoothstep(-0.38f, 0.22f, _e73)));
        let _e77 = (*V_1);
        let _e78 = (*N_1);
        fresnel = (0.058f + (0.64f * pow(clamp((1f - dot(_e77, _e78)), 0f, 1f), 2.7f)));
        let _e85 = reflected;
        let _e86 = fresnel;
        let _e88 = (*film);
        return ((_e85 * _e86) * _e88);
    }
    let _e91 = unnamed.uAmbBot;
    let _e93 = sky_1;
    let _e95 = ray_2[1u];
    env = mix((_e91 * 0.35f), _e93, vec3(smoothstep(-0.25f, 0.12f, _e95)));
    let _e99 = (*V_1);
    let _e100 = (*N_1);
    fresnel_1 = (0.028f + (0.46f * pow((1f - clamp(dot(_e99, _e100), 0f, 1f)), 3.8f)));
    let _e107 = env;
    let _e108 = fresnel_1;
    let _e110 = (*film);
    return ((_e107 * _e108) * _e110);
}

fn stoneHash_u0028_vf2_u003b(p_3: ptr<function, vec2<f32>>) -> f32 {
    var q: vec3<f32>;

    let _e7 = (*p_3);
    q = fract((_e7.xyx * 0.1031f));
    let _e11 = q;
    let _e12 = q;
    let _e17 = q;
    q = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(33.33f)))));
    let _e21 = q[0u];
    let _e23 = q[1u];
    let _e26 = q[2u];
    return fract(((_e21 + _e23) * _e26));
}

fn stoneNoise_u0028_vf2_u003b(p_4: ptr<function, vec2<f32>>) -> f32 {
    var cell_1: vec2<f32>;
    var t: vec2<f32>;
    var param_42: vec2<f32>;
    var param_43: vec2<f32>;
    var param_44: vec2<f32>;
    var param_45: vec2<f32>;

    let _e14 = (*p_4);
    cell_1 = floor(_e14);
    let _e16 = (*p_4);
    t = fract(_e16);
    let _e18 = t;
    let _e19 = t;
    let _e21 = t;
    t = ((_e18 * _e19) * (vec2(3f) - (_e21 * 2f)));
    let _e26 = cell_1;
    param_42 = _e26;
    let _e27 = stoneHash_u0028_vf2_u003b((&param_42));
    let _e28 = cell_1;
    param_43 = (_e28 + vec2<f32>(1f, 0f));
    let _e30 = stoneHash_u0028_vf2_u003b((&param_43));
    let _e32 = t[0u];
    let _e34 = cell_1;
    param_44 = (_e34 + vec2<f32>(0f, 1f));
    let _e36 = stoneHash_u0028_vf2_u003b((&param_44));
    let _e37 = cell_1;
    param_45 = (_e37 + vec2(1f));
    let _e40 = stoneHash_u0028_vf2_u003b((&param_45));
    let _e42 = t[0u];
    let _e45 = t[1u];
    return mix(mix(_e27, _e30, _e32), mix(_e36, _e40, _e42), _e45);
}

fn limestoneBeds_u0028_vf2_u003b_f1_u003b_vf3_u003b_vf3_u003b(local_3: ptr<function, vec2<f32>>, height_2: ptr<function, f32>, normal_2: ptr<function, vec3<f32>>, albedo: ptr<function, vec3<f32>>) -> f32 {
    var strike_1: f32;
    var face: vec2<f32>;
    var warp: f32;
    var param_46: vec2<f32>;
    var grain: f32;
    var param_47: vec2<f32>;
    var course: f32;
    var layer_1: f32;
    var edge: f32;
    var span_1: f32;
    var resolve: f32;
    var split: f32;
    var param_48: vec2<f32>;
    var lip: f32;
    var seam: f32;
    var param_49: vec2<f32>;
    var fault: f32;
    var tone: f32;
    var param_50: vec2<f32>;
    var gravel: f32;
    var rub: f32;
    var param_51: vec2<f32>;
    var slip: f32;
    var chips: f32;
    var w: vec3<f32>;
    var dip: vec2<f32>;
    var capUV: vec2<f32>;
    var xUV: vec2<f32>;
    var zUV: vec2<f32>;
    var cap: vec3<f32>;
    var faceX: vec3<f32>;
    var faceZ: vec3<f32>;
    var scan: vec3<f32>;
    var patina: f32;
    var marl: vec3<f32>;

    let _e114 = (*local_3);
    strike_1 = dot(_e114, vec2<f32>(0.91f, 0.413f));
    let _e116 = strike_1;
    let _e117 = (*height_2);
    let _e118 = (*local_3);
    face = vec2<f32>(_e116, (_e117 + (0.24f * dot(_e118, vec2<f32>(-0.413f, 0.91f)))));
    let _e123 = face;
    param_46 = (_e123 * 0.23f);
    let _e125 = stoneNoise_u0028_vf2_u003b((&param_46));
    warp = _e125;
    let _e126 = face;
    let _e128 = warp;
    param_47 = ((_e126 * vec2<f32>(1.1f, 1.8f)) + vec2((0.73f * _e128)));
    let _e132 = stoneNoise_u0028_vf2_u003b((&param_47));
    grain = _e132;
    let _e133 = (*height_2);
    let _e135 = strike_1;
    let _e138 = warp;
    let _e141 = grain;
    course = ((((0.68f * _e133) + (0.08f * _e135)) + (0.72f * _e138)) + (0.17f * _e141));
    let _e144 = course;
    layer_1 = floor(_e144);
    let _e146 = course;
    edge = abs((fract(_e146) - 0.46f));
    let _e150 = course;
    let _e151 = fwidth(_e150);
    span_1 = _e151;
    let _e152 = span_1;
    resolve = (1f - smoothstep(0.24f, 0.66f, _e152));
    let _e155 = strike_1;
    let _e157 = layer_1;
    let _e160 = warp;
    param_48 = (vec2<f32>((_e155 * 0.49f), (_e157 * 1.43f)) + vec2((_e160 * 0.41f)));
    let _e164 = stoneNoise_u0028_vf2_u003b((&param_48));
    split = _e164;
    let _e165 = span_1;
    let _e168 = edge;
    let _e171 = resolve;
    let _e173 = split;
    lip = (((1f - smoothstep(0.022f, (0.11f + min(_e165, 0.15f)), _e168)) * _e171) * smoothstep(0.29f, 0.65f, _e173));
    let _e176 = strike_1;
    let _e179 = face[1u];
    let _e182 = layer_1;
    param_49 = vec2<f32>(_e182, 6.2f);
    let _e184 = stoneHash_u0028_vf2_u003b((&param_49));
    let _e187 = grain;
    seam = abs((fract(((((_e176 * 0.29f) + (0.12f * _e179)) + (0.82f * _e184)) + (0.24f * _e187))) - 0.48f));
    let _e193 = seam;
    let _e194 = fwidth(_e193);
    let _e197 = seam;
    let _e200 = resolve;
    let _e202 = warp;
    let _e203 = grain;
    fault = (((1f - smoothstep(0.024f, (0.12f + min(_e194, 0.16f)), _e197)) * _e200) * smoothstep(0.46f, 0.77f, (_e202 + (0.23f * _e203))));
    let _e208 = layer_1;
    param_50 = vec2<f32>(_e208, 3.7f);
    let _e210 = stoneHash_u0028_vf2_u003b((&param_50));
    let _e212 = resolve;
    let _e214 = course;
    let _e216 = course;
    tone = (((0.5f - _e210) * _e212) * smoothstep(0.02f, 0.19f, min(fract(_e214), (1f - fract(_e216)))));
    let _e222 = grain;
    let _e225 = face[0u];
    let _e226 = fwidth(_e225);
    let _e228 = face[1u];
    let _e229 = fwidth(_e228);
    gravel = ((_e222 - 0.5f) * (1f - smoothstep(0.4f, 1.4f, (_e226 + _e229))));
    let _e234 = face;
    let _e236 = warp;
    param_51 = ((_e234 * vec2<f32>(0.59f, 0.72f)) + (vec2<f32>(0.84f, 0.54f) * _e236));
    let _e239 = stoneNoise_u0028_vf2_u003b((&param_51));
    rub = _e239;
    let _e240 = rub;
    let _e241 = grain;
    slip = smoothstep(0.5f, 0.72f, (_e240 + (0.19f * (_e241 - 0.5f))));
    let _e246 = tone;
    let _e249 = gravel;
    let _e252 = slip;
    let _e255 = lip;
    let _e258 = fault;
    let _e261 = split;
    let _e262 = tone;
    let _e270 = (*albedo);
    (*albedo) = (_e270 * (mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.87f, 0.77f, 0.68f), vec3((0.48f * smoothstep(0.43f, 0.76f, (_e261 + (0.26f * _e262)))))) * (((((0.89f + (0.28f * _e246)) + (0.44f * _e249)) + (0.21f * _e252)) - (0.36f * _e255)) - (0.39f * _e258))));
    chips = 0.46f;
    let _e273 = unnamed.uSurfaceReady;
    if (_e273 != 0u) {
        let _e275 = (*normal_2);
        let _e276 = (*normal_2);
        w = (_e275 * _e276);
        let _e278 = w;
        let _e279 = w;
        w = (_e279 * _e278);
        let _e281 = w;
        let _e284 = w;
        w = (_e284 / vec3(max(0.0001f, dot(_e281, vec3<f32>(1f, 1f, 1f)))));
        let _e287 = (*height_2);
        let _e289 = warp;
        let _e292 = (*height_2);
        let _e294 = warp;
        dip = vec2<f32>(((0.12f * _e287) + (0.53f * _e289)), ((-0.07f * _e292) + (0.81f * _e294)));
        let _e298 = (*local_3);
        let _e302 = dip;
        capUV = (((mat2x2<f32>(vec2<f32>(0.91f, -0.415f), vec2<f32>(0.415f, 0.91f)) * _e298) / vec2(17.5f)) + (_e302 * 0.066f));
        let _e306 = (*local_3)[1u];
        let _e307 = warp;
        let _e310 = (*height_2);
        let _e312 = (*local_3)[1u];
        xUV = (vec2<f32>((_e306 + (0.55f * _e307)), (_e310 - (0.085f * _e312))) / vec2(6.7f));
        let _e319 = (*local_3)[0u];
        let _e320 = warp;
        let _e323 = (*height_2);
        let _e325 = (*local_3)[0u];
        zUV = (vec2<f32>((_e319 + (0.81f * _e320)), (_e323 + (0.13f * _e325))) / vec2(6.7f));
        let _e331 = capUV;
        let _e334 = vec3<f32>(_e331.x, _e331.y, 0f);
        let _e340 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(_e334.x, _e334.y), i32(_e334.z));
        cap = _e340.xyz;
        let _e342 = xUV;
        let _e345 = vec3<f32>(_e342.x, _e342.y, 1f);
        let _e351 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(_e345.x, _e345.y), i32(_e345.z));
        faceX = _e351.xyz;
        let _e353 = zUV;
        let _e356 = vec3<f32>(_e353.x, _e353.y, 1f);
        let _e362 = textureSample(uCoastSurface_image, uCoastSurface_sampler, vec2<f32>(_e356.x, _e356.y), i32(_e356.z));
        faceZ = _e362.xyz;
        let _e364 = cap;
        let _e366 = w[1u];
        let _e368 = faceX;
        let _e370 = w[0u];
        let _e373 = faceZ;
        let _e375 = w[2u];
        scan = (((_e364 * _e366) + (_e368 * _e370)) + (_e373 * _e375));
        let _e378 = scan;
        chips = dot(_e378, vec3<f32>(0.21f, 0.72f, 0.07f));
        let _e380 = warp;
        let _e382 = split;
        let _e385 = chips;
        patina = smoothstep(0.36f, 0.71f, (((0.51f * _e380) + (0.24f * _e382)) + (0.25f * _e385)));
        let _e389 = patina;
        marl = mix(vec3<f32>(0.69f, 0.7f, 0.67f), vec3<f32>(1.03f, 0.93f, 0.76f), vec3(_e389));
        let _e392 = marl;
        let _e393 = chips;
        let _e396 = grain;
        let _e400 = (*albedo);
        (*albedo) = (_e400 * (_e392 * ((0.49f + (0.86f * _e393)) + (0.23f * _e396))));
    }
    let _e402 = warp;
    let _e404 = slip;
    let _e407 = grain;
    let _e411 = chips;
    let _e414 = fault;
    return (((((0.12f * _e402) + (0.11f * _e404)) + (0.037f * (_e407 - 0.5f))) + (0.22f * _e411)) - (0.028f * _e414));
}

fn ledgeSky_u0028_vf3_u003b_vf3_u003b_f1_u003b(normal_3: ptr<function, vec3<f32>>, view: ptr<function, vec3<f32>>, wet: ptr<function, f32>) -> vec3<f32> {
    var r: vec3<f32>;
    var uv_1: vec2<f32>;
    var rim: f32;
    var param_52: vec2<f32>;
    var param_53: f32;

    let _e22 = (*view);
    let _e24 = (*normal_3);
    r = reflect(-(_e22), _e24);
    let _e27 = r[0u];
    let _e29 = r[2u];
    let _e34 = r[1u];
    uv_1 = vec2<f32>(((atan2(_e27, _e29) / 6.2831855f) + 0.5f), (asin(clamp(_e34, 0f, 1f)) / 1.5707963f));
    let _e39 = (*normal_3);
    let _e40 = (*view);
    rim = pow((1f - max(dot(_e39, _e40), 0f)), 3f);
    let _e45 = uv_1;
    param_52 = _e45;
    param_53 = 3.6f;
    let _e46 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_52), (&param_53));
    let _e47 = (*wet);
    let _e49 = rim;
    let _e54 = r[1u];
    return (((_e46 * _e47) * (0.025f + (0.21f * _e49))) * smoothstep(-0.2f, 0.32f, _e54));
}

fn wetLedge_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b(local_4: ptr<function, vec2<f32>>, height_3: ptr<function, f32>, up: ptr<function, f32>, grain_1: ptr<function, f32>) -> f32 {
    var pools: f32;
    var param_54: vec2<f32>;
    var drain: f32;

    let _e18 = (*height_3);
    let _e20 = unnamed.uBreakerReach;
    if (_e18 > (1.6f + _e20)) {
        return 0f;
    }
    let _e23 = (*local_4);
    let _e25 = (*grain_1);
    param_54 = ((_e23 * 0.32f) + (vec2<f32>(0.43f, -0.56f) * _e25));
    let _e28 = stoneNoise_u0028_vf2_u003b((&param_54));
    pools = _e28;
    let _e29 = (*height_3);
    let _e30 = (*grain_1);
    let _e33 = pools;
    let _e36 = (*up);
    drain = (((_e29 + (0.35f * _e30)) - (0.5f * _e33)) - (0.27f * max(0f, _e36)));
    let _e41 = unnamed.uBreakerReach;
    let _e43 = drain;
    return (1f - smoothstep(0.08f, (0.69f + _e41), _e43));
}

fn tableContact_u0028_vf2_u003b_vf2_u003b_vf2_u003b(p_5: ptr<function, vec2<f32>>, centre: ptr<function, vec2<f32>>, size: ptr<function, vec2<f32>>) -> f32 {
    var delta_3: vec2<f32>;

    let _e5 = (*p_5);
    let _e6 = (*centre);
    let _e8 = (*size);
    delta_3 = ((_e5 - _e6) / _e8);
    let _e10 = delta_3;
    let _e11 = delta_3;
    return exp((-2.25f * dot(_e10, _e11)));
}

fn hullMoisture_u0028_vf2_u003b_f1_u003b(uv_2: ptr<function, vec2<f32>>, grain_2: ptr<function, f32>) -> vec3<f32> {
    var path: f32;
    var param_55: vec2<f32>;
    var drain_1: vec2<f32>;
    var aa: f32;
    var thread: f32;
    var param_56: vec2<f32>;
    var reach_2: f32;
    var damp: f32;
    var film_1: f32;
    var trails: f32;

    let _e48 = (*uv_2);
    param_55 = (_e48 * vec2<f32>(5.6f, 0.83f));
    let _e50 = stoneNoise_u0028_vf2_u003b((&param_55));
    path = _e50;
    let _e51 = (*uv_2);
    let _e53 = path;
    let _e55 = (*grain_2);
    let _e58 = (*grain_2);
    drain_1 = ((_e51 * vec2<f32>(20f, 3.4f)) + vec2<f32>(((1.8f * _e53) + (0.74f * _e55)), (0.49f * _e58)));
    let _e63 = drain_1[0u];
    let _e64 = fwidth(_e63);
    let _e66 = drain_1[1u];
    let _e67 = fwidth(_e66);
    aa = max(_e64, _e67);
    let _e69 = drain_1;
    param_56 = _e69;
    let _e70 = stoneNoise_u0028_vf2_u003b((&param_56));
    let _e72 = aa;
    thread = (smoothstep(0.45f, 0.72f, _e70) * (1f - smoothstep(0.27f, 0.78f, _e72)));
    let _e76 = path;
    let _e79 = (*grain_2);
    reach_2 = ((0.12f * (_e76 - 0.5f)) + (0.065f * (_e79 - 0.5f)));
    let _e84 = vWash_1[0u];
    let _e85 = reach_2;
    damp = smoothstep(-0.13f, 0.095f, (_e84 + _e85));
    let _e89 = vWash_1[1u];
    let _e90 = reach_2;
    let _e94 = thread;
    film_1 = smoothstep(-0.105f, 0.155f, (((_e89 + (0.56f * _e90)) - 0.034f) + (0.071f * _e94)));
    let _e99 = vWash_1[1u];
    let _e100 = reach_2;
    let _e104 = thread;
    trails = (smoothstep(-0.07f, 0.22f, ((_e99 + _e100) + 0.095f)) * _e104);
    let _e106 = film_1;
    let _e107 = path;
    let _e111 = trails;
    let _e114 = damp;
    film_1 = (max((_e106 * (0.82f + (0.14f * _e107))), (0.39f * _e111)) * _e114);
    let _e116 = damp;
    let _e118 = unnamed.uWet;
    let _e119 = path;
    damp = max(_e116, (_e118 * (0.77f + (0.23f * _e119))));
    let _e124 = film_1;
    let _e126 = unnamed.uWet;
    let _e128 = unnamed.uWet;
    let _e131 = thread;
    let _e134 = path;
    film_1 = max(_e124, (_e126 * (((0.35f + (0.36f * _e128)) + (0.2f * _e131)) + (0.09f * _e134))));
    let _e139 = damp;
    let _e140 = film_1;
    let _e141 = thread;
    let _e143 = film_1;
    return vec3<f32>(_e139, _e140, ((0.00055f * _e141) * _e143));
}

fn patchEdge_u0028_vf2_u003b_vf2_u003b_vf2_u003b_f1_u003b(uv_3: ptr<function, vec2<f32>>, centre_1: ptr<function, vec2<f32>>, halfSize: ptr<function, vec2<f32>>, skew: ptr<function, f32>) -> f32 {
    var p_6: vec2<f32>;
    var q_1: vec2<f32>;

    let _e9 = (*uv_3);
    let _e10 = (*centre_1);
    p_6 = (_e9 - _e10);
    let _e12 = (*skew);
    let _e14 = p_6[1u];
    let _e16 = (*skew);
    let _e19 = p_6[0u];
    let _e22 = p_6;
    p_6 = (_e22 + vec2<f32>((_e12 * _e14), ((-0.35f * _e16) * _e19)));
    let _e24 = p_6;
    let _e26 = (*halfSize);
    q_1 = (abs(_e24) - _e26);
    let _e29 = q_1[0u];
    let _e31 = q_1[1u];
    return max(_e29, _e31);
}

fn main_1() {
    var N_2: vec3<f32>;
    var face_1: vec3<f32>;
    var local_5: vec3<f32>;
    var V_2: vec3<f32>;
    var vaultShade: f32;
    var vaultLight: vec2<f32>;
    var alb_1: vec3<f32>;
    var gloss_1: f32;
    var specK_1: f32;
    var trans: f32;
    var relief: f32;
    var timberFilm: f32;
    var hullFilm: f32;
    var envK: f32;
    var emit: vec3<f32>;
    var rubbedOak: bool;
    var loom: vec2<f32>;
    var panel: vec2<f32>;
    var hand: f32;
    var param_57: vec2<f32>;
    var wear: f32;
    var param_58: vec2<f32>;
    var edge_1: vec2<f32>;
    var lap: f32;
    var angle: f32;
    var ca: f32;
    var sa: f32;
    var bias: vec2<f32>;
    var reed: vec2<f32>;
    var visible: vec2<f32>;
    var plait: vec2<f32>;
    var over: f32;
    var crossing: f32;
    var split_1: f32;
    var param_59: vec2<f32>;
    var band: f32;
    var param_60: vec2<f32>;
    var reefWear: f32;
    var param_61: vec2<f32>;
    var foxing: f32;
    var param_62: vec2<f32>;
    var fibre: f32;
    var alongLap: f32;
    var hem: f32;
    var overlap: f32;
    var binding: f32;
    var whip: f32;
    var uv_4: vec2<f32>;
    var metres: vec2<f32>;
    var seed: vec2<f32>;
    var bleach: f32;
    var param_63: vec2<f32>;
    var slub: f32;
    var param_64: vec2<f32>;
    var boltWidth: f32;
    var param_65: vec2<f32>;
    var bolt: f32;
    var piece: f32;
    var stock: f32;
    var param_66: vec2<f32>;
    var lengthOfCut: f32;
    var along: f32;
    var cutStock: f32;
    var param_67: vec2<f32>;
    var seam_1: f32;
    var crossSeam: f32;
    var widthAtHeight: f32;
    var local_6: f32;
    var outer: f32;
    var seamDistance: f32;
    var pixel: f32;
    var aa_1: f32;
    var lap_1: f32;
    var centre_2: vec2<f32>;
    var param_68: vec2<f32>;
    var param_69: vec2<f32>;
    var halfCut: vec2<f32>;
    var cut: f32;
    var param_70: vec2<f32>;
    var param_71: vec2<f32>;
    var param_72: vec2<f32>;
    var param_73: vec2<f32>;
    var param_74: f32;
    var repair: f32;
    var edge_2: f32;
    var stitch: f32;
    var corner: f32;
    var doubler: f32;
    var oldCut: f32;
    var weathered: f32;
    var param_75: vec2<f32>;
    var chafe: f32;
    var thin: f32;
    var body: f32;
    var yarn: vec2<f32>;
    var resolved: vec2<f32>;
    var ridges: vec2<f32>;
    var pucker: f32;
    var relief_1: f32;
    var du: vec3<f32>;
    var dv: vec3<f32>;
    var across: vec3<f32>;
    var up_1: vec3<f32>;
    var det: f32;
    var uv_5: vec2<f32>;
    var seed_1: vec2<f32>;
    var age: f32;
    var param_76: vec2<f32>;
    var mottling: f32;
    var param_77: vec2<f32>;
    var wick: f32;
    var param_78: vec2<f32>;
    var bloom: f32;
    var param_79: vec2<f32>;
    var hemDist: f32;
    var hem_1: f32;
    var strips: f32;
    var seamDist: f32;
    var lap_2: f32;
    var stripTone: f32;
    var param_80: vec2<f32>;
    var m: vec2<f32>;
    var param_81: vec2<f32>;
    var param_82: vec2<f32>;
    var tearLine: f32;
    var tearSpan: f32;
    var mend: f32;
    var twine: f32;
    var lengthwise: vec2<f32>;
    var tow: vec2<f32>;
    var nap: f32;
    var param_83: vec2<f32>;
    var faded: f32;
    var footStain: f32;
    var seamDirt: f32;
    var grime: f32;
    var ply: f32;
    var seamM: f32;
    var thread_1: f32;
    var stitchPhase: f32;
    var weave: vec2<f32>;
    var resolved_1: vec2<f32>;
    var weaveRib: f32;
    var repairLip: f32;
    var cut_1: vec2<f32>;
    var edge_3: f32;
    var param_84: vec2<f32>;
    var param_85: vec2<f32>;
    var param_86: vec2<f32>;
    var param_87: f32;
    var param_88: vec2<f32>;
    var param_89: vec2<f32>;
    var param_90: vec2<f32>;
    var param_91: f32;
    var param_92: vec2<f32>;
    var param_93: vec2<f32>;
    var param_94: vec2<f32>;
    var param_95: f32;
    var aa_2: f32;
    var repairMask: f32;
    var rim_1: f32;
    var stitches: f32;
    var bias_1: vec2<f32>;
    var repairYarn: f32;
    var param_96: vec2<f32>;
    var replacement: vec3<f32>;
    var join: f32;
    var crossLap: f32;
    var level: f32;
    var toBand: f32;
    var band_1: f32;
    var reefEye: f32;
    var eyeTab: f32;
    var toSpar: f32;
    var sleeve: f32;
    var corner_1: f32;
    var diagonal: f32;
    var aa_3: f32;
    var layers: f32;
    var welt: f32;
    var shoulder: f32;
    var pucker_1: f32;
    var scale: f32;
    var param_97: vec2<f32>;
    var pitting: f32;
    var param_98: vec2<f32>;
    var hammer: f32;
    var param_99: vec2<f32>;
    var rust: f32;
    var metalRelief: f32;
    var dx: vec3<f32>;
    var dy: vec3<f32>;
    var tx: vec3<f32>;
    var ty: vec3<f32>;
    var det_1: f32;
    var ironFr: f32;
    var param_100: vec3<f32>;
    var param_101: vec2<f32>;
    var param_102: f32;
    var uv_6: vec2<f32>;
    var sweep: f32;
    var param_103: vec2<f32>;
    var rings: f32;
    var param_104: vec2<f32>;
    var pores: f32;
    var param_105: vec2<f32>;
    var fibres: f32;
    var exposed: f32;
    var face_2: f32;
    var pitch: vec3<f32>;
    var greyOak: vec3<f32>;
    var split_2: f32;
    var run_1: f32;
    var param_106: vec2<f32>;
    var moisture: vec3<f32>;
    var param_107: vec2<f32>;
    var param_108: f32;
    var wash: f32;
    var film_2: f32;
    var salt: f32;
    var boot: f32;
    var crust: f32;
    var param_109: vec2<f32>;
    var speck: f32;
    var param_110: vec2<f32>;
    var colony: f32;
    var bed: vec2<f32>;
    var cell_2: vec2<f32>;
    var centre_3: vec2<f32>;
    var param_111: vec2<f32>;
    var param_112: vec2<f32>;
    var shellDist: f32;
    var fine: f32;
    var shell: f32;
    var chalk: vec3<f32>;
    var relief_2: f32;
    var dx_1: vec3<f32>;
    var dy_1: vec3<f32>;
    var tx_1: vec3<f32>;
    var ty_1: vec3<f32>;
    var det_2: f32;
    var turn: f32;
    var twist: f32;
    var h: f32;
    var section: vec2<f32>;
    var sweep_1: f32;
    var param_113: vec2<f32>;
    var fibre_1: f32;
    var param_114: vec2<f32>;
    var split_3: f32;
    var fine_1: f32;
    var bare: f32;
    var uv_7: vec2<f32>;
    var plank: f32;
    var side: f32;
    var phase: f32;
    var butt: f32;
    var piece_1: f32;
    var stock_1: f32;
    var param_115: vec2<f32>;
    var sweep_2: f32;
    var param_116: vec2<f32>;
    var grain_3: f32;
    var param_117: vec2<f32>;
    var finePore: f32;
    var param_118: vec2<f32>;
    var seam_2: f32;
    var aa_4: f32;
    var oakum: f32;
    var bevel: f32;
    var seamAO: f32;
    var plugs: vec2<f32>;
    var plug: f32;
    var crown: f32;
    var warmOak: vec3<f32>;
    var puddle: f32;
    var dampSpray: f32;
    var film_3: f32;
    var res: f32;
    var bend: f32;
    var param_119: vec2<f32>;
    var rings_1: f32;
    var resolved_2: f32;
    var shell_1: bool;
    var bend_1: f32;
    var param_120: vec2<f32>;
    var poreUV: vec2<f32>;
    var fine_2: f32;
    var pores_1: f32;
    var param_121: vec2<f32>;
    var cut_2: vec2<f32>;
    var cell_3: vec2<f32>;
    var knotAt: vec2<f32>;
    var param_122: vec2<f32>;
    var param_123: vec2<f32>;
    var offset: vec2<f32>;
    var knot: f32;
    var param_124: vec2<f32>;
    var grain_4: f32;
    var param_125: vec2<f32>;
    var linePhase: f32;
    var fibres_1: f32;
    var lines: f32;
    var salt_1: f32;
    var param_126: vec2<f32>;
    var moisture_1: vec3<f32>;
    var local_7: vec3<f32>;
    var param_127: vec2<f32>;
    var param_128: f32;
    var wet_1: f32;
    var bleached: f32;
    var bareTimber: f32;
    var sweep_3: f32;
    var resolved_3: f32;
    var latewood: f32;
    var check: f32;
    var grainShade: f32;
    var tool: vec2<f32>;
    var hollow: f32;
    var param_129: vec2<f32>;
    var lip_1: f32;
    var reach_3: f32;
    var wear_1: f32;
    var rainPool: f32;
    var deckFilm: f32;
    var local_8: f32;
    var pooling: f32;
    var satinOil: f32;
    var local_9: f32;
    var deckWood: f32;
    var local_10: f32;
    var flow: f32;
    var param_130: vec2<f32>;
    var ring: f32;
    var resolved_4: f32;
    var grain_5: f32;
    var at: vec2<f32>;
    var lamp: f32;
    var param_131: vec2<f32>;
    var param_132: vec2<f32>;
    var param_133: vec2<f32>;
    var stand: f32;
    var param_134: vec2<f32>;
    var param_135: vec2<f32>;
    var param_136: vec2<f32>;
    var cup: f32;
    var param_137: vec2<f32>;
    var param_138: vec2<f32>;
    var param_139: vec2<f32>;
    var book: f32;
    var param_140: vec2<f32>;
    var param_141: vec2<f32>;
    var param_142: vec2<f32>;
    var oxide: f32;
    var param_143: vec2<f32>;
    var polish: f32;
    var grazing_1: f32;
    var reflected_1: vec3<f32>;
    var param_144: vec3<f32>;
    var param_145: vec2<f32>;
    var param_146: f32;
    var pebble: vec2<f32>;
    var detail: f32;
    var wear_2: f32;
    var param_147: vec2<f32>;
    var param_148: vec2<f32>;
    var fr: f32;
    var reflected_2: vec3<f32>;
    var param_149: vec3<f32>;
    var param_150: vec2<f32>;
    var param_151: f32;
    var loom_1: vec2<f32>;
    var cell_4: vec2<f32>;
    var ij: vec2<f32>;
    var rib: vec2<f32>;
    var pick: f32;
    var crown_1: f32;
    var visible_1: f32;
    var strand: f32;
    var param_152: vec2<f32>;
    var param_153: vec2<f32>;
    var aged: f32;
    var param_154: vec2<f32>;
    var param_155: vec2<f32>;
    var grain_6: f32;
    var fibre_2: f32;
    var uv_8: vec2<f32>;
    var threads: vec2<f32>;
    var visible_2: vec2<f32>;
    var fade: f32;
    var param_156: vec2<f32>;
    var nap_1: f32;
    var param_157: vec2<f32>;
    var wale: f32;
    var join_1: f32;
    var folded: f32;
    var shade: f32;
    var param_158: vec2<f32>;
    var param_159: vec2<f32>;
    var nap_2: f32;
    var param_160: vec2<f32>;
    var wear_3: f32;
    var param_161: vec2<f32>;
    var streak: f32;
    var param_162: vec2<f32>;
    var thread_2: vec2<f32>;
    var detail_1: vec2<f32>;
    var raised: f32;
    var threads_1: vec2<f32>;
    var weave_1: f32;
    var patina_1: f32;
    var param_163: vec2<f32>;
    var metalness: f32;
    var hwFr: f32;
    var param_164: vec3<f32>;
    var param_165: vec2<f32>;
    var param_166: f32;
    var uv_9: vec2<f32>;
    var patchiness: f32;
    var param_167: vec2<f32>;
    var fibre_3: f32;
    var param_168: vec2<f32>;
    var facet: f32;
    var param_169: vec2<f32>;
    var bare_1: f32;
    var incised: f32;
    var cut_3: f32;
    var dx_2: vec3<f32>;
    var dy_2: vec3<f32>;
    var tx_2: vec3<f32>;
    var ty_2: vec3<f32>;
    var det_3: f32;
    var oxide_1: f32;
    var param_170: vec2<f32>;
    var pit: f32;
    var param_171: vec2<f32>;
    var exposed_1: f32;
    var tarnish: f32;
    var param_172: vec2<f32>;
    var fleck: f32;
    var param_173: vec2<f32>;
    var ray_3: vec3<f32>;
    var through: vec3<f32>;
    var uv_10: vec2<f32>;
    var fresnel_2: f32;
    var refracted: vec3<f32>;
    var param_174: vec2<f32>;
    var param_175: f32;
    var uv_11: vec2<f32>;
    var edge_4: vec2<f32>;
    var veil: f32;
    var param_176: vec2<f32>;
    var clear: f32;
    var evening: f32;
    var grazing_2: f32;
    var lamp_1: f32;
    var reflected_3: f32;
    var uv_12: vec2<f32>;
    var edge_5: vec2<f32>;
    var a: f32;
    var r_1: f32;
    var c: f32;
    var sn: f32;
    var view_1: vec3<f32>;
    var ray_4: vec3<f32>;
    var glass: vec3<f32>;
    var pulse: f32;
    var bulb: vec3<f32>;
    var p_7: vec3<f32>;
    var d_1: vec3<f32>;
    var nearest: vec3<f32>;
    var dist2_: f32;
    var lit: f32;
    var rim_2: f32;
    var veil_1: f32;
    var param_177: vec2<f32>;
    var soot: f32;
    var wick_1: f32;
    var halo: f32;
    var reflected_4: f32;
    var view_2: vec3<f32>;
    var behind: vec2<f32>;
    var pool: f32;
    var edge_6: vec2<f32>;
    var clear_1: f32;
    var evening_1: f32;
    var grazing_3: f32;
    var ripple: f32;
    var uv_13: vec2<f32>;
    var localY: f32;
    var bend_2: f32;
    var param_178: vec2<f32>;
    var poreUV_1: vec2<f32>;
    var fine_3: f32;
    var pores_2: f32;
    var param_179: vec2<f32>;
    var brush: f32;
    var param_180: vec2<f32>;
    var paint: f32;
    var runs: f32;
    var param_181: vec2<f32>;
    var wet_2: f32;
    var scum: f32;
    var param_182: vec2<f32>;
    var param_183: vec2<f32>;
    var film_4: f32;
    var param_184: vec2<f32>;
    var uv_14: vec2<f32>;
    var red: f32;
    var wash_1: f32;
    var param_185: vec2<f32>;
    var bloom_1: f32;
    var param_186: vec2<f32>;
    var runs_1: f32;
    var param_187: vec2<f32>;
    var runEdge: f32;
    var param_188: vec2<f32>;
    var streak_1: f32;
    var belowGallery: f32;
    var foot: f32;
    var soot_1: f32;
    var param_189: vec2<f32>;
    var param_190: vec2<f32>;
    var trowel: f32;
    var param_191: vec2<f32>;
    var grit: f32;
    var param_192: vec2<f32>;
    var cut_4: f32;
    var dxT: vec3<f32>;
    var dyT: vec3<f32>;
    var txT: vec3<f32>;
    var tyT: vec3<f32>;
    var detT: f32;
    var strength: f32;
    var local_11: f32;
    var glass_1: vec3<f32>;
    var local_12: vec3<f32>;
    var offset_1: f32;
    var wick_2: f32;
    var skyRay: vec3<f32>;
    var skyUv: vec2<f32>;
    var slick: f32;
    var param_193: vec2<f32>;
    var skinReflection: f32;
    var param_194: vec2<f32>;
    var param_195: f32;
    var sheet: f32;
    var param_196: vec2<f32>;
    var grazing_4: f32;
    var wet_3: f32;
    var p_8: vec2<f32>;
    var seed_2: f32;
    var uv_15: vec2<f32>;
    var clusters: f32;
    var param_197: vec2<f32>;
    var twigs: f32;
    var param_198: vec2<f32>;
    var pixel_1: f32;
    var needles: f32;
    var param_199: vec2<f32>;
    var side_1: f32;
    var x_1: f32;
    var a_1: vec2<f32>;
    var b: vec2<f32>;
    var c_1: vec2<f32>;
    var outline: f32;
    var density: f32;
    var crown_2: f32;
    var tips: f32;
    var interior: f32;
    var seed_3: f32;
    var retreat: f32;
    var height_4: f32;
    var spread: f32;
    var aa_5: f32;
    var uv_16: vec2<f32>;
    var bough: f32;
    var param_200: vec2<f32>;
    var twigs_1: f32;
    var param_201: vec2<f32>;
    var leader: f32;
    var branchPhase: f32;
    var branches: f32;
    var pointed: f32;
    var crown_3: vec2<f32>;
    var left: f32;
    var right: f32;
    var top: f32;
    var broad: f32;
    var broadleaf: f32;
    var radius_2: f32;
    var trunk: f32;
    var needles_1: f32;
    var skylight: f32;
    var litSpray: f32;
    var lobe: f32;
    var tips_1: vec3<f32>;
    var deepLeaf: vec3<f32>;
    var p_9: vec2<f32>;
    var seed_4: f32;
    var aa_6: f32;
    var uv_17: vec2<f32>;
    var cluster: f32;
    var param_202: vec2<f32>;
    var leaf: f32;
    var param_203: vec2<f32>;
    var s0_: vec2<f32>;
    var s1_: vec2<f32>;
    var s2_: vec2<f32>;
    var profile: f32;
    var silhouette: f32;
    var top_1: f32;
    var shade_1: vec3<f32>;
    var tips_2: vec3<f32>;
    var p_10: vec2<f32>;
    var uv_18: vec2<f32>;
    var bough_1: f32;
    var param_204: vec2<f32>;
    var sprays: f32;
    var param_205: vec2<f32>;
    var footprint: f32;
    var left_1: vec2<f32>;
    var right_1: vec2<f32>;
    var outline_1: f32;
    var sunlit: f32;
    var leaflets: f32;
    var param_206: vec2<f32>;
    var shade_2: vec3<f32>;
    var tips_3: vec3<f32>;
    var face_3: vec2<f32>;
    var split_4: f32;
    var param_207: vec2<f32>;
    var stain: f32;
    var param_208: vec2<f32>;
    var folia: vec2<f32>;
    var bed_1: f32;
    var param_209: vec2<f32>;
    var grit_1: f32;
    var param_210: vec2<f32>;
    var seam_3: f32;
    var resolve_1: f32;
    var pores_3: f32;
    var cleavage: vec2<f32>;
    var fault_1: f32;
    var param_211: vec2<f32>;
    var vein: f32;
    var chips_1: f32;
    var param_212: vec2<f32>;
    var salt_2: f32;
    var streak_2: f32;
    var param_213: vec2<f32>;
    var relief_3: f32;
    var dx_3: vec3<f32>;
    var dy_3: vec3<f32>;
    var tx_3: vec3<f32>;
    var ty_3: vec3<f32>;
    var det_4: f32;
    var slope_3: vec3<f32>;
    var tide: f32;
    var param_214: vec2<f32>;
    var param_215: f32;
    var param_216: f32;
    var param_217: f32;
    var rind: f32;
    var shellBand: f32;
    var param_218: vec2<f32>;
    var opening: vec3<f32>;
    var raking: f32;
    var param_219: vec3<f32>;
    var param_220: vec3<f32>;
    var param_221: f32;
    var uv_19: vec2<f32>;
    var erosion: f32;
    var param_222: vec2<f32>;
    var chip: f32;
    var param_223: vec2<f32>;
    var axis: vec2<f32>;
    var mouth: vec2<f32>;
    var relief_4: f32;
    var param_224: vec2<f32>;
    var param_225: f32;
    var param_226: vec3<f32>;
    var param_227: vec3<f32>;
    var block: f32;
    var param_228: vec2<f32>;
    var bed_2: f32;
    var rim_3: f32;
    var joint: f32;
    var bed_3: vec2<f32>;
    var fissure: f32;
    var param_229: vec2<f32>;
    var seam_4: f32;
    var grain_7: f32;
    var param_230: vec2<f32>;
    var dx_4: vec3<f32>;
    var dy_4: vec3<f32>;
    var tx_4: vec3<f32>;
    var ty_4: vec3<f32>;
    var det_5: f32;
    var slope_4: vec3<f32>;
    var tide_1: f32;
    var param_231: vec2<f32>;
    var param_232: f32;
    var param_233: f32;
    var param_234: f32;
    var damp_1: vec3<f32>;
    var param_235: vec3<f32>;
    var param_236: vec3<f32>;
    var param_237: f32;
    var dx_5: vec3<f32>;
    var dy_5: vec3<f32>;
    var across_1: vec3<f32>;
    var along_1: vec3<f32>;
    var det_6: f32;
    var slope_5: vec3<f32>;
    var surfaceWet: f32;
    var local_13: f32;
    var cloth: bool;
    var L: vec3<f32>;
    var ndl_2: f32;
    var waterFilm: f32;
    var param_238: vec3<f32>;
    var param_239: vec3<f32>;
    var param_240: f32;
    var param_241: bool;
    var hemi: vec3<f32>;
    var param_242: vec3<f32>;
    var param_243: vec3<f32>;
    var param_244: vec3<f32>;
    var param_245: vec3<f32>;
    var clouds: vec2<f32>;
    var param_246: vec3<f32>;
    var param_247: vec3<f32>;
    var param_248: vec3<f32>;
    var param_249: vec2<f32>;
    var direct: vec2<f32>;
    var param_250: vec3<f32>;
    var param_251: vec3<f32>;
    var param_252: vec3<f32>;
    var param_253: vec3<f32>;
    var moonlit: bool;
    var visibility: vec2<f32>;
    var local_14: vec3<f32>;
    var param_254: vec2<f32>;
    var param_255: f32;
    var param_256: vec3<f32>;
    var local_15: vec2<f32>;
    var sunlight: vec3<f32>;
    var moonlight: vec3<f32>;
    var dye: f32;
    var local_16: f32;
    var scatter: f32;
    var local_17: f32;
    var lit_1: vec3<f32>;
    var col: vec3<f32>;
    var vesselHull: bool;
    var nearSea: f32;
    var seaFace: f32;
    var sunLift: f32;
    var seaBounce: vec3<f32>;
    var causticMod: f32;
    var wp: vec2<f32>;
    var rise: f32;
    var c1_: f32;
    var c2_: f32;
    var caustic: f32;
    var toCandle: vec3<f32>;
    var deckLight: f32;
    var candleLight: f32;
    var fromShelter: vec3<f32>;
    var param_257: vec3<f32>;
    var param_258: f32;
    var param_259: vec3<f32>;
    var param_260: vec3<f32>;
    var param_261: vec3<f32>;
    var param_262: f32;
    var param_263: f32;
    var param_264: vec3<f32>;
    var param_265: f32;
    var param_266: vec3<f32>;
    var param_267: vec3<f32>;
    var param_268: vec3<f32>;
    var param_269: f32;
    var param_270: f32;
    var incidence: vec2<f32>;
    var forward: vec2<f32>;
    var sheet_1: f32;
    var fibreTint: vec3<f32>;
    var warmSunFibre: vec3<f32>;
    var skyBehind: vec3<f32>;
    var param_271: vec3<f32>;
    var param_272: vec3<f32>;
    var param_273: vec3<f32>;
    var param_274: vec3<f32>;
    var path_1: vec2<f32>;
    var towardDisk: vec2<f32>;
    var fibreLobe: vec2<f32>;
    var through_1: vec2<f32>;
    var through_2: vec2<f32>;
    var clothSheen: f32;
    var H: vec3<f32>;
    var ndv: f32;
    var coatFr: f32;
    var coatGloss: f32;
    var coatMask: f32;
    var Hm: vec3<f32>;
    var ndm: f32;
    var moonShare: f32;
    var nightFinish: f32;
    var moonDew: f32;
    var upSkylight: f32;
    var nightCoat: vec3<f32>;
    var fr_1: f32;
    var skyRay_1: vec3<f32>;
    var skyEnv: vec3<f32>;
    var param_275: vec3<f32>;
    var param_276: vec2<f32>;
    var param_277: f32;
    var nearSea_1: vec3<f32>;
    var delta_4: vec3<f32>;
    var param_278: vec3<f32>;
    var strike_2: vec3<f32>;
    var rim_4: f32;
    var param_279: vec3<f32>;
    var param_280: vec3<f32>;
    var param_281: vec3<f32>;
    var d_2: f32;
    var horizonRay: vec3<f32>;
    var air: vec3<f32>;
    var param_282: vec3<f32>;
    var param_283: vec2<f32>;
    var param_284: f32;
    var phi_1788_: bool;
    var phi_1804_: bool;
    var phi_1812_: bool;
    var phi_1818_: bool;
    var phi_1891_: bool;
    var phi_1898_: bool;
    var phi_1904_: bool;
    var phi_2258_: bool;
    var phi_2265_: bool;
    var phi_2834_: bool;
    var phi_3849_: bool;
    var phi_4694_: bool;
    var phi_4700_: bool;
    var phi_4706_: bool;
    var phi_4713_: bool;
    var phi_4724_: bool;
    var phi_5830_: bool;
    var phi_7073_: bool;
    var phi_7162_: bool;
    var phi_7174_: bool;
    var phi_7430_: bool;
    var phi_7431_: bool;
    var phi_7911_: bool;
    var phi_7912_: bool;
    var phi_8055_: bool;
    var phi_8056_: bool;
    var phi_8487_: bool;
    var phi_8832_: bool;
    var phi_8838_: bool;
    var phi_8844_: bool;
    var phi_8850_: bool;
    var phi_8856_: bool;
    var phi_8862_: bool;
    var phi_8868_: bool;
    var phi_8874_: bool;
    var phi_8880_: bool;
    var phi_8886_: bool;
    var phi_8932_: bool;
    var phi_8938_: bool;
    var phi_8944_: bool;
    var phi_8966_: bool;
    var phi_8984_: bool;
    var phi_8990_: bool;
    var phi_8996_: bool;
    var phi_9002_: bool;
    var phi_9018_: bool;
    var phi_9024_: bool;
    var phi_9030_: bool;
    var phi_9040_: bool;
    var phi_9052_: bool;
    var phi_9058_: bool;
    var phi_9064_: bool;
    var phi_9070_: bool;
    var phi_9082_: bool;
    var phi_9094_: bool;
    var phi_9110_: bool;
    var phi_9116_: bool;
    var phi_9122_: bool;
    var phi_9133_: bool;
    var phi_9139_: bool;
    var phi_9145_: bool;
    var phi_9151_: bool;
    var phi_9161_: bool;
    var phi_9162_: bool;
    var phi_9168_: bool;
    var phi_9174_: bool;
    var phi_9180_: bool;
    var phi_9186_: bool;
    var phi_9192_: bool;
    var phi_9203_: bool;
    var phi_9209_: bool;
    var phi_9220_: bool;
    var phi_9226_: bool;
    var phi_9232_: bool;
    var phi_9238_: bool;
    var phi_9264_: bool;
    var phi_9270_: bool;
    var phi_9285_: bool;
    var phi_9490_: bool;
    var phi_9530_: bool;
    var phi_9536_: bool;
    var phi_9542_: bool;
    var phi_9548_: bool;
    var phi_9554_: bool;
    var phi_9560_: bool;
    var phi_9572_: bool;
    var phi_9578_: bool;
    var phi_10069_: bool;
    var phi_10077_: bool;
    var phi_10083_: bool;
    var phi_10168_: bool;
    var phi_10169_: bool;

    let _e1479 = unnamed.uReflectionPass;
    let _e1480 = (_e1479 > 0.5f);
    phi_1788_ = _e1480;
    if _e1480 {
        let _e1482 = vW_1[1u];
        phi_1788_ = (_e1482 < 0f);
    }
    let _e1485 = phi_1788_;
    if _e1485 {
        discard;
    }
    let _e1486 = vN_1;
    N_2 = normalize(_e1486);
    let _e1488 = vM_1;
    let _e1489 = (_e1488 > 0.5f);
    phi_1804_ = _e1489;
    if _e1489 {
        let _e1490 = vM_1;
        phi_1804_ = (_e1490 < 1.5f);
    }
    let _e1493 = phi_1804_;
    phi_1812_ = _e1493;
    if _e1493 {
        let _e1495 = unnamed.uRigKind;
        phi_1812_ = (_e1495 != 5f);
    }
    let _e1498 = phi_1812_;
    phi_1818_ = _e1498;
    if !(_e1498) {
        let _e1500 = vM_1;
        phi_1818_ = (_e1500 == 14f);
    }
    let _e1503 = phi_1818_;
    if _e1503 {
        let _e1504 = vW_1;
        let _e1505 = dpdx(_e1504);
        let _e1506 = vW_1;
        let _e1507 = dpdy(_e1506);
        face_1 = normalize(cross(_e1505, _e1507));
        let _e1511 = unnamed.uRigKind;
        if (_e1511 == 2f) {
            let _e1513 = face_1;
            let _e1514 = N_2;
            let _e1515 = face_1;
            let _e1517 = N_2;
            let _e1521 = unnamed.uReef[1u];
            local_5 = normalize(mix(_e1513, faceForward(_e1514, -(_e1515), _e1517), vec3(smoothstep(0.88f, 0.98f, _e1521))));
        } else {
            let _e1526 = face_1;
            local_5 = _e1526;
        }
        let _e1527 = local_5;
        N_2 = _e1527;
    }
    let _e1529 = unnamed.uCamPos;
    let _e1530 = vW_1;
    V_2 = normalize((_e1529 - _e1530));
    let _e1533 = N_2;
    let _e1534 = V_2;
    if (dot(_e1533, _e1534) < 0f) {
        let _e1537 = N_2;
        N_2 = -(_e1537);
    }
    vaultShade = 0f;
    vaultLight = vec2<f32>(1f, 1f);
    let _e1539 = vC_1;
    alb_1 = _e1539;
    gloss_1 = 24f;
    specK_1 = 0.25f;
    trans = 0f;
    relief = 0f;
    timberFilm = 0f;
    hullFilm = 0f;
    envK = -1f;
    emit = vec3<f32>(0f, 0f, 0f);
    let _e1540 = vM_1;
    let _e1541 = (_e1540 == 36f);
    phi_1891_ = _e1541;
    if !(_e1541) {
        let _e1543 = vM_1;
        phi_1891_ = (_e1543 == 37f);
    }
    let _e1546 = phi_1891_;
    rubbedOak = _e1546;
    let _e1547 = vM_1;
    let _e1548 = (_e1547 > 0.5f);
    phi_1898_ = _e1548;
    if _e1548 {
        let _e1549 = vM_1;
        phi_1898_ = (_e1549 < 1.5f);
    }
    let _e1552 = phi_1898_;
    phi_1904_ = _e1552;
    if _e1552 {
        let _e1554 = unnamed.uRigKind;
        phi_1904_ = (_e1554 == 4f);
    }
    let _e1557 = phi_1904_;
    if _e1557 {
        let _e1558 = vUV_1;
        loom = (mat2x2<f32>(vec2<f32>(0.985f, -0.174f), vec2<f32>(0.174f, 0.985f)) * _e1558);
        let _e1560 = loom;
        panel = (_e1560 * vec2<f32>(1.04f, 1.4f));
        let _e1563 = panel[1u];
        let _e1567 = loom[1u];
        let _e1573 = panel[0u];
        panel[0u] = (_e1573 + ((0.47f * floor(_e1563)) + (0.028f * sin((_e1567 * 8f)))));
        let _e1576 = panel;
        param_57 = (floor(_e1576) + vec2(7.2f));
        let _e1580 = stoneHash_u0028_vf2_u003b((&param_57));
        hand = _e1580;
        let _e1581 = loom;
        let _e1583 = hand;
        param_58 = ((_e1581 * 3.5f) + vec2((2f * _e1583)));
        let _e1587 = stoneNoise_u0028_vf2_u003b((&param_58));
        wear = _e1587;
        let _e1588 = panel;
        edge_1 = abs((fract((_e1588 + vec2(0.5f))) - vec2(0.5f)));
        let _e1596 = panel[0u];
        let _e1597 = fwidth(_e1596);
        let _e1599 = panel[1u];
        let _e1600 = fwidth(_e1599);
        let _e1605 = edge_1[0u];
        let _e1607 = edge_1[1u];
        lap = (1f - smoothstep(0.004f, (0.016f + clamp(max(_e1597, _e1600), 0f, 0.038f)), min(_e1605, _e1607)));
        let _e1611 = hand;
        angle = (0.68f + (0.24f * (_e1611 - 0.5f)));
        let _e1615 = angle;
        ca = cos(_e1615);
        let _e1617 = angle;
        sa = sin(_e1617);
        let _e1619 = ca;
        let _e1620 = sa;
        let _e1622 = sa;
        let _e1623 = ca;
        let _e1627 = loom;
        bias = (mat2x2<f32>(vec2<f32>(_e1619, -(_e1620)), vec2<f32>(_e1622, _e1623)) * _e1627);
        let _e1629 = bias;
        let _e1631 = bias[1u];
        let _e1633 = hand;
        let _e1639 = bias[0u];
        let _e1641 = wear;
        reed = ((_e1629 + vec2<f32>((0.009f * sin(((_e1631 * 7f) + (_e1633 * 8f)))), (0.013f * sin(((_e1639 * 5f) + _e1641))))) * vec2<f32>(25f, 29f));
        let _e1648 = reed;
        let _e1649 = fwidth(_e1648);
        visible = (vec2(1f) - smoothstep(vec2<f32>(0.18f, 0.18f), vec2<f32>(0.66f, 0.66f), _e1649));
        let _e1653 = reed;
        let _e1656 = visible;
        plait = (cos((_e1653 * 6.28318f)) * _e1656);
        let _e1659 = reed[0u];
        let _e1662 = reed[1u];
        let _e1664 = (floor(_e1659) + floor(_e1662));
        over = (_e1664 - (floor((_e1664 / 2f)) * 2f));
        let _e1670 = plait[0u];
        let _e1672 = plait[1u];
        let _e1673 = over;
        crossing = mix(_e1670, _e1672, _e1673);
        let _e1675 = loom;
        param_59 = (_e1675 * vec2<f32>(58f, 15f));
        let _e1677 = stoneNoise_u0028_vf2_u003b((&param_59));
        split_1 = _e1677;
        let _e1679 = reed[0u];
        let _e1682 = panel[1u];
        param_60 = vec2<f32>(floor(_e1679), floor(_e1682));
        let _e1685 = stoneHash_u0028_vf2_u003b((&param_60));
        band = (_e1685 - 0.5f);
        let _e1687 = loom;
        let _e1689 = wear;
        param_61 = ((_e1687 * vec2<f32>(3.3f, 6.2f)) + vec2((0.78f * _e1689)));
        let _e1693 = stoneNoise_u0028_vf2_u003b((&param_61));
        reefWear = _e1693;
        let _e1694 = loom;
        let _e1696 = reefWear;
        param_62 = ((_e1694 * vec2<f32>(1.9f, 3.7f)) + vec2((2f * _e1696)));
        let _e1700 = stoneNoise_u0028_vf2_u003b((&param_62));
        foxing = _e1700;
        let _e1701 = hand;
        let _e1704 = reefWear;
        let _e1707 = foxing;
        let _e1710 = crossing;
        let _e1713 = band;
        let _e1716 = visible[0u];
        let _e1719 = split_1;
        fibre = ((((((0.3f + (0.15f * _e1701)) + (0.39f * _e1704)) + (0.3f * _e1707)) + (0.22f * _e1710)) + ((0.19f * _e1713) * _e1716)) + (0.16f * (_e1719 - 0.5f)));
        let _e1724 = unnamed.uCanvasColor;
        let _e1725 = fibre;
        let _e1727 = lap;
        alb_1 = ((_e1724 * _e1725) * mix(1f, 0.76f, _e1727));
        let _e1730 = alb_1;
        let _e1731 = alb_1;
        let _e1733 = wear;
        alb_1 = mix(_e1730, (_e1731 * vec3<f32>(1.18f, 1.11f, 0.81f)), vec3((_e1733 * 0.39f)));
        let _e1738 = panel[1u];
        alongLap = fract(_e1738);
        let _e1741 = vC_1[0u];
        let _e1743 = vC_1[0u];
        let _e1747 = vC_1[1u];
        hem = (1f - smoothstep(0.018f, 0.045f, (min(_e1741, (1f - _e1743)) * _e1747)));
        let _e1751 = alongLap;
        overlap = (1f - smoothstep(0.018f, 0.085f, _e1751));
        let _e1755 = panel[1u];
        let _e1756 = fwidth(_e1755);
        let _e1759 = alongLap;
        binding = (1f - smoothstep(0.008f, (0.022f + min(_e1756, 0.035f)), abs((_e1759 - 0.048f))));
        let _e1765 = loom[0u];
        let _e1768 = vC_1[1u];
        whip = (0.5f + (0.5f * cos(((85f * _e1765) + (_e1768 * 15f)))));
        let _e1774 = overlap;
        let _e1777 = hem;
        let _e1780 = alb_1;
        alb_1 = (_e1780 * ((1f - (0.18f * _e1774)) - (0.15f * _e1777)));
        let _e1783 = unnamed.uCanvasColor;
        let _e1785 = binding;
        let _e1787 = whip;
        let _e1790 = loom[0u];
        let _e1791 = fwidth(_e1790);
        let _e1795 = alb_1;
        alb_1 = (_e1795 + ((((_e1783 * 0.16f) * _e1785) * _e1787) * (1f - smoothstep(0.025f, 0.065f, _e1791))));
        let _e1797 = overlap;
        let _e1799 = hem;
        let _e1802 = crossing;
        relief = (((0.014f * _e1797) + (0.012f * _e1799)) + (0.0018f * _e1802));
        gloss_1 = 4f;
        specK_1 = 0.012f;
        let _e1805 = wear;
        let _e1808 = split_1;
        let _e1811 = lap;
        let _e1815 = overlap;
        let _e1819 = hem;
        let _e1824 = unnamed.uWet;
        trans = ((((((0.29f + (0.38f * _e1805)) + (0.1f * _e1808)) * (1f - (0.5f * _e1811))) * (1f - (0.61f * _e1815))) * (1f - (0.55f * _e1819))) * (1f - (0.46f * _e1824)));
    } else {
        let _e1828 = vM_1;
        let _e1829 = (_e1828 > 0.5f);
        phi_2258_ = _e1829;
        if _e1829 {
            let _e1830 = vM_1;
            phi_2258_ = (_e1830 < 1.5f);
        }
        let _e1833 = phi_2258_;
        phi_2265_ = _e1833;
        if _e1833 {
            let _e1836 = unnamed.uCanvasMetres[0u];
            phi_2265_ = (_e1836 > 0f);
        }
        let _e1839 = phi_2265_;
        if _e1839 {
            let _e1840 = vUV_1;
            uv_4 = _e1840;
            let _e1841 = uv_4;
            let _e1843 = unnamed.uCanvasMetres;
            metres = (_e1841 * _e1843);
            let _e1846 = unnamed.uClothSeed;
            let _e1848 = unnamed.uClothSeed;
            seed = vec2<f32>(_e1846, (-0.73f * _e1848));
            let _e1852 = unnamed.uRigKind;
            if (_e1852 == 1f) {
                let _e1855 = uv_4[1u];
                let _e1858 = metres[0u];
                metres[0u] = (_e1858 * (1f - _e1855));
            }
            let _e1861 = metres;
            let _e1863 = seed;
            param_63 = ((_e1861 * vec2<f32>(0.68f, 0.41f)) + _e1863);
            let _e1865 = stoneNoise_u0028_vf2_u003b((&param_63));
            bleach = _e1865;
            let _e1866 = metres;
            let _e1868 = seed;
            param_64 = ((_e1866 * vec2<f32>(15f, 2.7f)) + _e1868);
            let _e1870 = stoneNoise_u0028_vf2_u003b((&param_64));
            slub = _e1870;
            let _e1871 = seed;
            param_65 = _e1871;
            let _e1872 = stoneHash_u0028_vf2_u003b((&param_65));
            boltWidth = (0.74f + (0.15f * _e1872));
            let _e1876 = metres[0u];
            let _e1877 = boltWidth;
            let _e1880 = uv_4[1u];
            let _e1884 = bleach;
            bolt = (((_e1876 / _e1877) + (0.18f * (_e1880 - 0.5f))) + (0.022f * (_e1884 - 0.5f)));
            let _e1888 = bolt;
            piece = floor(_e1888);
            let _e1890 = piece;
            let _e1892 = unnamed.uClothSeed;
            param_66 = vec2<f32>(_e1890, _e1892);
            let _e1894 = stoneHash_u0028_vf2_u003b((&param_66));
            stock = _e1894;
            let _e1895 = stock;
            lengthOfCut = (2.75f + (2.6f * _e1895));
            let _e1899 = metres[1u];
            let _e1900 = bolt;
            let _e1904 = stock;
            let _e1907 = lengthOfCut;
            along = (((_e1899 + (0.14f * fract(_e1900))) + (5.8f * _e1904)) / _e1907);
            let _e1909 = piece;
            let _e1910 = along;
            let _e1915 = unnamed.uClothSeed;
            param_67 = vec2<f32>((_e1909 + (31f * floor(_e1910))), (_e1915 + 17f));
            let _e1918 = stoneHash_u0028_vf2_u003b((&param_67));
            cutStock = _e1918;
            let _e1919 = bolt;
            let _e1921 = bolt;
            let _e1925 = boltWidth;
            seam_1 = (min(fract(_e1919), (1f - fract(_e1921))) * _e1925);
            let _e1927 = along;
            let _e1929 = along;
            let _e1933 = lengthOfCut;
            crossSeam = (min(fract(_e1927), (1f - fract(_e1929))) * _e1933);
            let _e1937 = unnamed.uCanvasMetres[0u];
            let _e1939 = unnamed.uRigKind;
            if (_e1939 == 1f) {
                let _e1942 = uv_4[1u];
                local_6 = (1f - _e1942);
            } else {
                local_6 = 1f;
            }
            let _e1944 = local_6;
            widthAtHeight = (_e1937 * _e1944);
            let _e1947 = metres[0u];
            let _e1948 = widthAtHeight;
            let _e1950 = metres[0u];
            let _e1954 = metres[1u];
            let _e1957 = unnamed.uCanvasMetres[1u];
            let _e1959 = metres[1u];
            outer = min(min(_e1947, (_e1948 - _e1950)), min(_e1954, (_e1957 - _e1959)));
            let _e1963 = seam_1;
            let _e1964 = crossSeam;
            let _e1966 = outer;
            seamDistance = min(min(_e1963, _e1964), _e1966);
            let _e1969 = metres[0u];
            let _e1970 = fwidth(_e1969);
            let _e1972 = metres[1u];
            let _e1973 = fwidth(_e1972);
            pixel = max(_e1970, _e1973);
            let _e1975 = pixel;
            aa_1 = max(0.002f, min(_e1975, 0.12f));
            let _e1978 = aa_1;
            let _e1981 = seamDistance;
            let _e1984 = pixel;
            lap_1 = ((1f - smoothstep(0.011f, (0.028f + (0.55f * _e1978)), _e1981)) * (1f - smoothstep(0.08f, 0.22f, _e1984)));
            let _e1989 = unnamed.uCanvasMetres;
            let _e1990 = seed;
            param_68 = _e1990;
            let _e1991 = stoneHash_u0028_vf2_u003b((&param_68));
            let _e1994 = seed;
            param_69 = (_e1994 + vec2(7f));
            let _e1997 = stoneHash_u0028_vf2_u003b((&param_69));
            centre_2 = (_e1989 * vec2<f32>((0.24f + (0.5f * _e1991)), (0.28f + (0.44f * _e1997))));
            let _e2003 = unnamed.uCanvasMetres;
            halfCut = min(vec2<f32>(0.49f, 0.38f), (_e2003 * vec2<f32>(0.12f, 0.1f)));
            let _e2006 = halfCut;
            let _e2007 = slub;
            let _e2012 = seed;
            param_70 = (_e2012 + vec2(5f));
            let _e2015 = stoneHash_u0028_vf2_u003b((&param_70));
            let _e2018 = metres;
            param_71 = _e2018;
            let _e2019 = centre_2;
            param_72 = _e2019;
            param_73 = (_e2006 + vec2((0.01f * (_e2007 - 0.5f))));
            param_74 = (0.13f - (0.27f * _e2015));
            let _e2020 = patchEdge_u0028_vf2_u003b_vf2_u003b_vf2_u003b_f1_u003b((&param_71), (&param_72), (&param_73), (&param_74));
            cut = _e2020;
            let _e2021 = aa_1;
            let _e2023 = aa_1;
            let _e2024 = cut;
            repair = (1f - smoothstep(-(_e2021), _e2023, _e2024));
            let _e2027 = cut;
            let _e2030 = seamDistance;
            edge_2 = min(abs((_e2027 + 0.03f)), _e2030);
            let _e2032 = aa_1;
            let _e2034 = edge_2;
            let _e2040 = metres[1u];
            let _e2042 = metres[0u];
            stitch = ((1f - smoothstep(0.003f, (0.008f + _e2032), abs((_e2034 - 0.014f)))) * (0.48f + (0.52f * cos(((6.28318f * (_e2040 + _e2042)) / 0.048f)))));
            let _e2050 = pixel;
            let _e2053 = stitch;
            stitch = (_e2053 * (1f - smoothstep(0.013f, 0.045f, _e2050)));
            let _e2056 = uv_4[0u];
            let _e2058 = uv_4[0u];
            corner = min(_e2056, (1f - _e2058));
            let _e2061 = corner;
            let _e2064 = unnamed.uCanvasMetres[0u];
            let _e2068 = metres[1u];
            doubler = (1f - smoothstep(0.88f, 1.03f, (((_e2061 * _e2064) / 1.02f) + (_e2068 / 1.18f))));
            let _e2073 = cutStock;
            oldCut = smoothstep(0.78f, 0.96f, _e2073);
            let _e2075 = metres;
            let _e2077 = seed;
            let _e2080 = bleach;
            param_75 = (((_e2075 * vec2<f32>(0.26f, 0.42f)) + (_e2077 * 0.5f)) + vec2((_e2080 * 0.8f)));
            let _e2084 = stoneNoise_u0028_vf2_u003b((&param_75));
            weathered = _e2084;
            let _e2085 = weathered;
            let _e2087 = bleach;
            chafe = smoothstep(0.3f, 0.82f, ((_e2085 * 0.6f) + (_e2087 * 0.4f)));
            let _e2091 = slub;
            let _e2093 = chafe;
            let _e2096 = stock;
            let _e2100 = repair;
            let _e2103 = doubler;
            thin = ((smoothstep(0.35f, 0.88f, (((0.32f * _e2091) + (0.38f * _e2093)) + (0.3f * _e2096))) * (1f - _e2100)) * (1f - _e2103));
            let _e2106 = stock;
            let _e2109 = bleach;
            let _e2113 = slub;
            body = (((0.78f + (0.5f * _e2106)) + (0.33f * (_e2109 - 0.5f))) + (0.12f * (_e2113 - 0.5f)));
            let _e2118 = unnamed.uCanvasColor;
            let _e2119 = body;
            let _e2121 = chafe;
            alb_1 = ((_e2118 * _e2119) * mix(vec3<f32>(0.85f, 0.92f, 1f), vec3<f32>(1.26f, 1.14f, 0.96f), vec3(_e2121)));
            let _e2125 = chafe;
            let _e2127 = alb_1;
            alb_1 = (_e2127 + (vec3<f32>(0.021f, 0.022f, 0.02f) * _e2125));
            let _e2129 = alb_1;
            let _e2130 = chafe;
            let _e2134 = oldCut;
            let _e2135 = bleach;
            alb_1 = mix(_e2129, (vec3<f32>(0.133f, 0.118f, 0.099f) * (0.61f + (0.59f * _e2130))), vec3((_e2134 * (0.67f + (0.27f * _e2135)))));
            let _e2141 = alb_1;
            let _e2143 = unnamed.uCanvasColor;
            let _e2145 = slub;
            let _e2149 = repair;
            alb_1 = mix(_e2141, ((_e2143 * vec3<f32>(0.63f, 0.65f, 0.69f)) * (0.82f + (0.32f * _e2145))), vec3(_e2149));
            let _e2152 = lap_1;
            let _e2155 = doubler;
            let _e2158 = alb_1;
            alb_1 = (_e2158 * ((1f - (0.34f * _e2152)) - (0.23f * _e2155)));
            let _e2160 = stitch;
            let _e2162 = thin;
            let _e2165 = alb_1;
            alb_1 = (_e2165 + ((vec3<f32>(0.023f, 0.022f, 0.02f) * _e2160) + (vec3<f32>(0.012f, 0.013f, 0.014f) * _e2162)));
            let _e2167 = metres;
            let _e2169 = slub;
            yarn = ((_e2167 * vec2<f32>(42f, 55f)) + vec2((0.21f * _e2169)));
            let _e2173 = yarn;
            let _e2174 = fwidth(_e2173);
            resolved = (vec2(1f) - smoothstep(vec2<f32>(0.18f, 0.18f), vec2<f32>(0.62f, 0.62f), _e2174));
            let _e2178 = resolved;
            let _e2179 = yarn;
            ridges = (_e2178 * cos((_e2179 * 6.28318f)));
            let _e2184 = ridges[0u];
            let _e2188 = ridges[1u];
            let _e2191 = alb_1;
            alb_1 = (_e2191 * ((1f + (0.042f * _e2184)) + (0.027f * _e2188)));
            let _e2193 = seam_1;
            let _e2198 = metres[1u];
            let _e2200 = stock;
            let _e2205 = pixel;
            pucker = ((exp((-(_e2193) * 13f)) * sin(((_e2198 * 9f) + (_e2200 * 3f)))) * (1f - smoothstep(0.06f, 0.24f, _e2205)));
            let _e2209 = lap_1;
            let _e2211 = repair;
            let _e2214 = pucker;
            let _e2218 = ridges[0u];
            let _e2220 = ridges[1u];
            relief_1 = ((((0.0075f * _e2209) + (0.0055f * _e2211)) + (0.014f * _e2214)) + (0.00032f * (_e2218 + _e2220)));
            let _e2224 = vW_1;
            let _e2225 = dpdx(_e2224);
            du = _e2225;
            let _e2226 = vW_1;
            let _e2227 = dpdy(_e2226);
            dv = _e2227;
            let _e2228 = dv;
            let _e2229 = N_2;
            across = cross(_e2228, _e2229);
            let _e2231 = N_2;
            let _e2232 = du;
            up_1 = cross(_e2231, _e2232);
            let _e2234 = du;
            let _e2235 = across;
            det = dot(_e2234, _e2235);
            let _e2237 = det;
            let _e2240 = N_2;
            let _e2242 = det;
            let _e2244 = across;
            let _e2245 = relief_1;
            let _e2246 = dpdx(_e2245);
            let _e2248 = up_1;
            let _e2249 = relief_1;
            let _e2250 = dpdy(_e2249);
            N_2 = normalize(((_e2240 * max(abs(_e2237), 0.00000001f)) - (((_e2244 * _e2246) + (_e2248 * _e2250)) * sign(_e2242))));
            gloss_1 = 4f;
            let _e2256 = thin;
            specK_1 = (0.0009f + (0.0011f * _e2256));
            let _e2259 = thin;
            let _e2262 = oldCut;
            let _e2265 = lap_1;
            let _e2269 = repair;
            let _e2273 = doubler;
            let _e2278 = unnamed.uWet;
            trans = ((((((0.09f + (1.39f * _e2259)) + (0.21f * _e2262)) * (1f - (0.76f * _e2265))) * (1f - (0.88f * _e2269))) * (1f - (0.77f * _e2273))) * (1f - (0.64f * _e2278)));
        } else {
            let _e2282 = vM_1;
            let _e2283 = (_e2282 > 0.5f);
            phi_2834_ = _e2283;
            if _e2283 {
                let _e2284 = vM_1;
                phi_2834_ = (_e2284 < 1.5f);
            }
            let _e2287 = phi_2834_;
            if _e2287 {
                let _e2288 = vUV_1;
                uv_5 = _e2288;
                let _e2290 = unnamed.uClothSeed;
                let _e2292 = unnamed.uClothSeed;
                seed_1 = vec2<f32>(_e2290, (-1.73f * _e2292));
                let _e2295 = uv_5;
                let _e2297 = seed_1;
                param_76 = ((_e2295 * vec2<f32>(3.7f, 4.8f)) + _e2297);
                let _e2299 = stoneNoise_u0028_vf2_u003b((&param_76));
                age = _e2299;
                let _e2300 = uv_5;
                let _e2302 = age;
                let _e2306 = seed_1;
                param_77 = (((_e2300 * vec2<f32>(13f, 16f)) + vec2((2.2f * _e2302))) + _e2306);
                let _e2308 = stoneNoise_u0028_vf2_u003b((&param_77));
                mottling = _e2308;
                let _e2309 = uv_5;
                let _e2311 = mottling;
                let _e2315 = seed_1;
                param_78 = (((_e2309 * vec2<f32>(41f, 10f)) + vec2((_e2311 * 2.3f))) + _e2315);
                let _e2317 = stoneNoise_u0028_vf2_u003b((&param_78));
                wick = _e2317;
                let _e2318 = uv_5;
                let _e2320 = seed_1;
                param_79 = ((_e2318 * vec2<f32>(66f, 71f)) + _e2320);
                let _e2322 = stoneNoise_u0028_vf2_u003b((&param_79));
                bloom = _e2322;
                let _e2324 = uv_5[0u];
                let _e2326 = uv_5[0u];
                let _e2330 = uv_5[1u];
                let _e2332 = uv_5[1u];
                hemDist = min(min(_e2324, (1f - _e2326)), min(_e2330, (1f - _e2332)));
                let _e2336 = hemDist;
                let _e2337 = fwidth(_e2336);
                let _e2339 = hemDist;
                hem_1 = (1f - smoothstep(0.008f, (0.02f + _e2337), _e2339));
                let _e2343 = uv_5[0u];
                let _e2345 = uv_5[1u];
                let _e2350 = uv_5[1u];
                let _e2353 = age;
                strips = (((_e2343 * (4.1f + (0.75f * _e2345))) - (0.42f * _e2350)) + (0.025f * (_e2353 - 0.5f)));
                let _e2358 = unnamed.uRigKind;
                if (_e2358 == 3f) {
                    let _e2361 = uv_5[1u];
                    let _e2363 = floor((_e2361 * 6f));
                    let _e2369 = strips;
                    strips = (_e2369 + (0.38f * (_e2363 - (floor((_e2363 / 2f)) * 2f))));
                }
                let _e2371 = strips;
                seamDist = abs((fract((_e2371 + 0.5f)) - 0.5f));
                let _e2376 = strips;
                let _e2377 = fwidth(_e2376);
                let _e2379 = seamDist;
                lap_2 = (1f - smoothstep(0.015f, (0.047f + _e2377), _e2379));
                let _e2382 = strips;
                let _e2383 = fwidth(_e2382);
                let _e2386 = lap_2;
                lap_2 = (_e2386 * (1f - smoothstep(0.045f, 0.2f, _e2383)));
                let _e2388 = strips;
                let _e2391 = unnamed.uClothSeed;
                param_80 = vec2<f32>(floor(_e2388), _e2391);
                let _e2393 = stoneHash_u0028_vf2_u003b((&param_80));
                stripTone = _e2393;
                let _e2394 = uv_5;
                let _e2395 = seed_1;
                param_81 = _e2395;
                let _e2396 = stoneHash_u0028_vf2_u003b((&param_81));
                let _e2400 = seed_1;
                param_82 = (_e2400 + vec2(2f));
                let _e2403 = stoneHash_u0028_vf2_u003b((&param_82));
                m = (_e2394 - vec2<f32>((0.48f + (0.22f * (_e2396 - 0.5f))), (0.37f + (0.24f * (_e2403 - 0.5f)))));
                let _e2410 = m[1u];
                let _e2412 = m[0u];
                let _e2416 = m[0u];
                let _e2421 = mottling;
                tearLine = (((_e2410 + (0.37f * _e2412)) + (0.017f * sin((24f * _e2416)))) + (0.024f * (_e2421 - 0.5f)));
                let _e2426 = m[0u];
                tearSpan = (1f - smoothstep(0.115f, 0.19f, abs(_e2426)));
                let _e2430 = tearSpan;
                let _e2431 = tearLine;
                let _e2432 = fwidth(_e2431);
                let _e2434 = tearLine;
                mend = (_e2430 * (1f - smoothstep(0.001f, (0.004f + _e2432), abs(_e2434))));
                let _e2439 = tearSpan;
                let _e2440 = tearLine;
                let _e2441 = fwidth(_e2440);
                let _e2443 = tearLine;
                let _e2449 = m[0u];
                let _e2451 = tearLine;
                twine = ((_e2439 * (1f - smoothstep(0.003f, (0.014f + _e2441), abs(_e2443)))) * smoothstep(0.18f, 0.73f, cos(((_e2449 * 440f) + (_e2451 * 220f)))));
                let _e2457 = uv_5;
                let _e2459 = unnamed.uSailSize;
                lengthwise = (_e2457 * _e2459);
                let _e2461 = lengthwise;
                let _e2463 = seed_1;
                let _e2465 = mottling;
                tow = (((_e2461 * vec2<f32>(17.3f, 1.8f)) + _e2463) + vec2((0.34f * _e2465)));
                let _e2469 = tow;
                param_83 = _e2469;
                let _e2470 = stoneNoise_u0028_vf2_u003b((&param_83));
                let _e2473 = tow[0u];
                let _e2474 = fwidth(_e2473);
                nap = ((_e2470 - 0.5f) * (1f - smoothstep(0.3f, 1.1f, _e2474)));
                let _e2478 = age;
                let _e2481 = wick;
                faded = ((0.38f + (0.28f * _e2478)) + (0.2f * _e2481));
                let _e2485 = uv_5[1u];
                let _e2488 = wick;
                footStain = ((1f - smoothstep(0.01f, 0.42f, _e2485)) * (0.32f + (0.68f * _e2488)));
                let _e2492 = seamDist;
                seamDirt = (1f - smoothstep(0.02f, 0.38f, _e2492));
                let _e2495 = age;
                let _e2498 = mottling;
                let _e2501 = wick;
                let _e2505 = bloom;
                let _e2509 = seamDirt;
                let _e2512 = footStain;
                grime = ((smoothstep(0.45f, 0.81f, (((0.15f * (1f - _e2495)) + (0.26f * _e2498)) + (0.59f * _e2501))) * (0.41f + (0.36f * _e2505))) * ((0.16f + (0.63f * _e2509)) + (0.36f * _e2512)));
                let _e2516 = hem_1;
                let _e2517 = lap_2;
                ply = max(_e2516, (_e2517 * 0.75f));
                let _e2521 = unnamed.uCanvasColor;
                let _e2522 = faded;
                let _e2525 = stripTone;
                let _e2529 = nap;
                let _e2532 = grime;
                let _e2535 = footStain;
                alb_1 = (_e2521 * (((((0.76f + (0.15f * _e2522)) + (0.13f * (_e2525 - 0.32f))) + (0.09f * _e2529)) - (0.23f * _e2532)) - (0.24f * _e2535)));
                let _e2539 = faded;
                let _e2543 = alb_1;
                alb_1 = (_e2543 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(1.035f, 1.005f, 0.955f), vec3((1f - _e2539))));
                let _e2545 = alb_1;
                let _e2546 = alb_1;
                let _e2548 = grime;
                let _e2550 = footStain;
                alb_1 = mix(_e2545, (_e2546 * vec3<f32>(0.64f, 0.54f, 0.41f)), vec3(((_e2548 * 0.54f) + (_e2550 * 0.34f))));
                let _e2555 = ply;
                let _e2558 = mend;
                let _e2561 = alb_1;
                alb_1 = (_e2561 * ((1f - (0.13f * _e2555)) - (0.46f * _e2558)));
                let _e2563 = twine;
                let _e2565 = alb_1;
                alb_1 = (_e2565 + (vec3<f32>(0.052f, 0.04f, 0.025f) * _e2563));
                let _e2567 = seamDist;
                let _e2570 = unnamed.uSailSize[0u];
                seamM = ((_e2567 * _e2570) / 4.45f);
                let _e2573 = seamM;
                let _e2574 = fwidth(_e2573);
                let _e2577 = seamM;
                thread_1 = (1f - smoothstep(0.0015f, (0.0045f + (0.45f * _e2574)), abs((_e2577 - 0.017f))));
                let _e2583 = lengthwise[1u];
                let _e2585 = lengthwise[0u];
                stitchPhase = ((_e2583 + (0.33f * _e2585)) / 0.039f);
                let _e2589 = stitchPhase;
                let _e2594 = stitchPhase;
                let _e2595 = fwidth(_e2594);
                let _e2599 = thread_1;
                thread_1 = (_e2599 * ((0.55f + (0.45f * cos((6.28318f * _e2589)))) * (1f - smoothstep(0.29f, 0.88f, _e2595))));
                let _e2602 = unnamed.uCanvasColor;
                let _e2603 = thread_1;
                let _e2606 = alb_1;
                alb_1 = (_e2606 + ((_e2602 * _e2603) * 0.22f));
                let _e2608 = uv_5;
                let _e2610 = mottling;
                let _e2612 = wick;
                weave = ((_e2608 * vec2<f32>(177f, 213f)) + vec2<f32>((0.31f * _e2610), (0.34f * _e2612)));
                let _e2616 = weave;
                let _e2617 = fwidth(_e2616);
                resolved_1 = (vec2(1f) - smoothstep(vec2<f32>(0.17f, 0.17f), vec2<f32>(0.65f, 0.65f), _e2617));
                let _e2621 = resolved_1;
                let _e2622 = weave;
                weaveRib = dot(_e2621, cos((_e2622 * 6.28318f)));
                let _e2626 = weaveRib;
                let _e2629 = alb_1;
                alb_1 = (_e2629 * (1f + (0.032f * _e2626)));
                gloss_1 = 3.5f;
                specK_1 = 0.016f;
                let _e2631 = faded;
                let _e2634 = stripTone;
                let _e2637 = ply;
                let _e2641 = grime;
                let _e2645 = footStain;
                let _e2650 = unnamed.uWet;
                trans = ((((((0.23f + (0.33f * _e2631)) + (0.05f * _e2634)) * (1f - (0.67f * _e2637))) * (1f - (0.6f * _e2641))) * (1f - (0.58f * _e2645))) * (1f - (0.5f * _e2650)));
                repairLip = 0f;
                let _e2655 = unnamed.uRigKind;
                if (_e2655 == 5f) {
                    let _e2657 = uv_5;
                    let _e2658 = wick;
                    let _e2659 = mottling;
                    cut_1 = (_e2657 + ((vec2<f32>(_e2658, _e2659) - vec2(0.5f)) * 0.004f));
                    let _e2665 = cut_1;
                    param_84 = _e2665;
                    param_85 = vec2<f32>(0.293f, 0.259f);
                    param_86 = vec2<f32>(0.091f, 0.052f);
                    param_87 = -0.09f;
                    let _e2666 = patchEdge_u0028_vf2_u003b_vf2_u003b_vf2_u003b_f1_u003b((&param_84), (&param_85), (&param_86), (&param_87));
                    let _e2667 = cut_1;
                    param_88 = _e2667;
                    param_89 = vec2<f32>(0.744f, 0.647f);
                    param_90 = vec2<f32>(0.071f, 0.083f);
                    param_91 = 0.08f;
                    let _e2668 = patchEdge_u0028_vf2_u003b_vf2_u003b_vf2_u003b_f1_u003b((&param_88), (&param_89), (&param_90), (&param_91));
                    edge_3 = min(_e2666, _e2668);
                    let _e2670 = edge_3;
                    let _e2671 = cut_1;
                    param_92 = _e2671;
                    param_93 = vec2<f32>(0.531f, 0.439f);
                    param_94 = vec2<f32>(0.063f, 0.045f);
                    param_95 = -0.06f;
                    let _e2672 = patchEdge_u0028_vf2_u003b_vf2_u003b_vf2_u003b_f1_u003b((&param_92), (&param_93), (&param_94), (&param_95));
                    edge_3 = min(_e2670, _e2672);
                    let _e2674 = edge_3;
                    let _e2675 = fwidth(_e2674);
                    aa_2 = max(_e2675, 0.0008f);
                    let _e2677 = aa_2;
                    let _e2679 = aa_2;
                    let _e2680 = edge_3;
                    repairMask = (1f - smoothstep(-(_e2677), _e2679, _e2680));
                    let _e2683 = aa_2;
                    let _e2685 = edge_3;
                    rim_1 = (1f - smoothstep(0.001f, (0.004f + _e2683), abs((_e2685 + 0.005f))));
                    let _e2691 = uv_5[0u];
                    let _e2693 = uv_5[1u];
                    stitches = (0.5f + (0.5f * cos(((_e2691 + _e2693) * 513f))));
                    let _e2699 = stitches;
                    let _e2701 = uv_5[0u];
                    let _e2703 = uv_5[1u];
                    let _e2706 = fwidth(((_e2701 + _e2703) * 81.65f));
                    stitches = mix(_e2699, 0.5f, smoothstep(0.09f, 0.42f, _e2706));
                    let _e2709 = lengthwise;
                    bias_1 = (mat2x2<f32>(vec2<f32>(0.93f, -0.37f), vec2<f32>(0.37f, 0.93f)) * _e2709);
                    let _e2711 = bias_1;
                    let _e2713 = seed_1;
                    param_96 = ((_e2711 * vec2<f32>(31f, 5f)) + _e2713);
                    let _e2715 = stoneNoise_u0028_vf2_u003b((&param_96));
                    repairYarn = _e2715;
                    let _e2717 = unnamed.uCanvasColor;
                    let _e2719 = repairYarn;
                    let _e2722 = wick;
                    replacement = ((_e2717 * vec3<f32>(0.69f, 0.655f, 0.59f)) * ((0.88f + (0.24f * _e2719)) + (0.08f * _e2722)));
                    let _e2726 = repairMask;
                    let _e2728 = rim_1;
                    repairLip = ((0.0018f * _e2726) + (0.0011f * _e2728));
                    let _e2731 = lap_2;
                    let _e2734 = replacement;
                    replacement = (_e2734 * (1f - (0.09f * _e2731)));
                    let _e2736 = alb_1;
                    let _e2737 = replacement;
                    let _e2738 = repairMask;
                    let _e2741 = rim_1;
                    alb_1 = (mix(_e2736, _e2737, vec3(_e2738)) * (1f - (_e2741 * 0.16f)));
                    let _e2746 = unnamed.uCanvasColor;
                    let _e2747 = rim_1;
                    let _e2749 = stitches;
                    let _e2752 = alb_1;
                    alb_1 = (_e2752 + (_e2746 * ((0.095f * _e2747) * _e2749)));
                    let _e2754 = repairMask;
                    let _e2757 = trans;
                    trans = (_e2757 * (1f - (_e2754 * 0.67f)));
                    let _e2760 = uv_5[1u];
                    let _e2762 = strips;
                    let _e2766 = age;
                    join = abs((fract((((_e2760 * 2.85f) + (0.51f * floor(_e2762))) + (0.032f * _e2766))) - 0.5f));
                    let _e2772 = join;
                    let _e2773 = fwidth(_e2772);
                    let _e2775 = join;
                    let _e2778 = join;
                    let _e2779 = fwidth(_e2778);
                    crossLap = ((1f - smoothstep(0.003f, (0.01f + _e2773), _e2775)) * (1f - smoothstep(0.03f, 0.11f, _e2779)));
                    let _e2783 = lap_2;
                    let _e2786 = crossLap;
                    let _e2789 = alb_1;
                    alb_1 = (_e2789 * ((1f - (0.23f * _e2783)) - (0.19f * _e2786)));
                    let _e2791 = crossLap;
                    let _e2794 = trans;
                    trans = (_e2794 * (1f - (0.35f * _e2791)));
                    let _e2797 = uv_5[1u];
                    let _e2799 = uv_5[0u];
                    level = (_e2797 + (0.035f * _e2799));
                    let _e2802 = level;
                    let _e2805 = level;
                    toBand = min(abs((_e2802 - 0.24f)), abs((_e2805 - 0.46f)));
                    let _e2809 = level;
                    let _e2810 = fwidth(_e2809);
                    let _e2812 = toBand;
                    band_1 = (1f - smoothstep(0.009f, (0.014f + _e2810), _e2812));
                    let _e2816 = uv_5[0u];
                    let _e2822 = toBand;
                    let _e2825 = unnamed.uSailSize;
                    reefEye = length((vec2<f32>(((fract(((_e2816 * 6f) + 0.5f)) - 0.5f) / 6f), _e2822) * _e2825));
                    let _e2828 = reefEye;
                    let _e2832 = uv_5[0u];
                    let _e2834 = uv_5[0u];
                    eyeTab = ((1f - smoothstep(0.048f, 0.063f, _e2828)) * smoothstep(0.03f, 0.08f, min(_e2832, (1f - _e2834))));
                    let _e2839 = band_1;
                    let _e2840 = wick;
                    let _e2845 = eyeTab;
                    let _e2848 = alb_1;
                    alb_1 = (_e2848 * ((1f - (_e2839 * (0.12f + (0.12f * _e2840)))) - (0.18f * _e2845)));
                    let _e2850 = band_1;
                    let _e2853 = eyeTab;
                    let _e2856 = trans;
                    trans = (_e2856 * ((1f - (0.46f * _e2850)) - (0.24f * _e2853)));
                }
                let _e2859 = unnamed.uRigKind;
                if (_e2859 == 3f) {
                    let _e2862 = uv_5[1u];
                    let _e2870 = unnamed.uSailSize[1u];
                    toSpar = ((abs((fract(((_e2862 * 6f) + 0.5f)) - 0.5f)) * _e2870) / 6f);
                    let _e2873 = toSpar;
                    sleeve = (1f - smoothstep(0.045f, 0.083f, _e2873));
                    let _e2876 = alb_1;
                    let _e2877 = alb_1;
                    let _e2879 = sleeve;
                    alb_1 = mix(_e2876, (_e2877 * vec3<f32>(0.72f, 0.6f, 0.5f)), vec3(_e2879));
                    let _e2882 = sleeve;
                    let _e2885 = trans;
                    trans = (_e2885 * (1f - (0.66f * _e2882)));
                }
                let _e2888 = uv_5[0u];
                let _e2890 = uv_5[0u];
                let _e2894 = uv_5[1u];
                corner_1 = (min(_e2888, (1f - _e2890)) * select(1f, 1.28f, (_e2894 > 0.54f)));
                let _e2898 = corner_1;
                let _e2900 = uv_5[1u];
                let _e2902 = uv_5[1u];
                diagonal = (_e2898 + (min(_e2900, (1f - _e2902)) * 0.87f));
                let _e2907 = diagonal;
                let _e2908 = fwidth(_e2907);
                aa_3 = max(0.001f, _e2908);
                let _e2910 = aa_3;
                let _e2912 = aa_3;
                let _e2914 = diagonal;
                layers = (1f - smoothstep((0.135f - _e2910), (0.135f + _e2912), _e2914));
                let _e2917 = aa_3;
                let _e2919 = aa_3;
                let _e2921 = diagonal;
                let _e2924 = layers;
                layers = (_e2924 + (1f - smoothstep((0.074f - _e2917), (0.074f + _e2919), _e2921)));
                let _e2926 = aa_3;
                let _e2928 = diagonal;
                let _e2931 = diagonal;
                welt = (1f - smoothstep(0.001f, (0.003f + _e2926), min(abs((_e2928 - 0.129f)), abs((_e2931 - 0.068f)))));
                let _e2937 = layers;
                let _e2940 = welt;
                let _e2943 = alb_1;
                alb_1 = (_e2943 * ((1f - (0.1f * _e2937)) + (0.06f * _e2940)));
                let _e2945 = layers;
                let _e2948 = trans;
                trans = (_e2948 * (1f - (0.32f * _e2945)));
                let _e2950 = seamM;
                shoulder = (0.0024f * (1f - smoothstep(0.003f, 0.023f, _e2950)));
                let _e2954 = seamM;
                let _e2960 = lengthwise[1u];
                let _e2963 = lengthwise[1u];
                let _e2965 = strips;
                pucker_1 = ((0.0038f * exp((-(_e2954) * 14f))) * sin(((_e2960 * 9f) + (0.68f * sin(((_e2963 * 2.7f) + round(_e2965)))))));
                let _e2973 = shoulder;
                let _e2974 = pucker_1;
                let _e2976 = repairLip;
                let _e2978 = strips;
                let _e2979 = fwidth(_e2978);
                let _e2983 = weaveRib;
                relief = ((((_e2973 + _e2974) + _e2976) * (1f - smoothstep(0.035f, 0.17f, _e2979))) + (0.00034f * _e2983));
            } else {
                let _e2986 = vM_1;
                if (_e2986 == 26f) {
                    let _e2988 = vUV_1;
                    param_97 = (_e2988 * 8.3f);
                    let _e2990 = stoneNoise_u0028_vf2_u003b((&param_97));
                    scale = _e2990;
                    let _e2991 = vUV_1;
                    let _e2993 = scale;
                    param_98 = ((_e2991 * 64f) + vec2((_e2993 * 2f)));
                    let _e2997 = stoneNoise_u0028_vf2_u003b((&param_98));
                    pitting = _e2997;
                    let _e2998 = vUV_1;
                    let _e3000 = scale;
                    param_99 = ((_e2998 * 22f) + vec2((_e3000 * 1.6f)));
                    let _e3004 = stoneNoise_u0028_vf2_u003b((&param_99));
                    hammer = _e3004;
                    let _e3005 = scale;
                    let _e3007 = pitting;
                    rust = smoothstep(0.49f, 0.79f, ((0.69f * _e3005) + (0.31f * _e3007)));
                    let _e3011 = vC_1;
                    let _e3013 = rust;
                    let _e3017 = pitting;
                    let _e3020 = hammer;
                    alb_1 = (mix((_e3011 * vec3<f32>(0.92f, 0.96f, 1.02f)), vec3<f32>(0.116f, 0.054f, 0.026f), vec3((0.72f * _e3013))) * ((0.72f + (0.34f * _e3017)) + (0.1f * (_e3020 - 0.5f))));
                    let _e3025 = hammer;
                    let _e3027 = pitting;
                    let _e3031 = vUV_1[0u];
                    let _e3032 = fwidth(_e3031);
                    metalRelief = (((0.0014f * _e3025) - (0.0009f * _e3027)) * (1f - smoothstep(0.2f, 0.6f, (_e3032 * 64f))));
                    let _e3037 = vW_1;
                    let _e3038 = dpdx(_e3037);
                    dx = _e3038;
                    let _e3039 = vW_1;
                    let _e3040 = dpdy(_e3039);
                    dy = _e3040;
                    let _e3041 = dy;
                    let _e3042 = N_2;
                    tx = cross(_e3041, _e3042);
                    let _e3044 = N_2;
                    let _e3045 = dx;
                    ty = cross(_e3044, _e3045);
                    let _e3047 = dx;
                    let _e3048 = tx;
                    det_1 = dot(_e3047, _e3048);
                    let _e3050 = N_2;
                    let _e3051 = det_1;
                    let _e3053 = metalRelief;
                    let _e3054 = dpdx(_e3053);
                    let _e3055 = tx;
                    let _e3057 = metalRelief;
                    let _e3058 = dpdy(_e3057);
                    let _e3059 = ty;
                    let _e3063 = det_1;
                    N_2 = normalize((_e3050 - ((((_e3055 * _e3054) + (_e3059 * _e3058)) * sign(_e3051)) / vec3(max(abs(_e3063), 0.00001f)))));
                    let _e3070 = N_2;
                    let _e3071 = V_2;
                    ironFr = (0.06f + (0.44f * pow((1f - clamp(dot(_e3070, _e3071), 0f, 1f)), 3.8f)));
                    let _e3078 = V_2;
                    let _e3080 = N_2;
                    param_100 = reflect(-(_e3078), _e3080);
                    let _e3082 = skyProbeUV_u0028_vf3_u003b((&param_100));
                    let _e3083 = rust;
                    param_101 = _e3082;
                    param_102 = mix(1.7f, 3.8f, _e3083);
                    let _e3085 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_101), (&param_102));
                    let _e3086 = ironFr;
                    let _e3088 = rust;
                    let _e3092 = emit;
                    emit = (_e3092 + ((_e3085 * _e3086) * (1f - (0.84f * _e3088))));
                    let _e3094 = rust;
                    gloss_1 = mix(72f, 14f, _e3094);
                    let _e3096 = rust;
                    specK_1 = mix(0.36f, 0.038f, _e3096);
                } else {
                    let _e3098 = vM_1;
                    let _e3099 = (_e3098 == 24f);
                    phi_3849_ = _e3099;
                    if !(_e3099) {
                        let _e3101 = vM_1;
                        phi_3849_ = (_e3101 == 25f);
                    }
                    let _e3104 = phi_3849_;
                    if _e3104 {
                        let _e3105 = vUV_1;
                        uv_6 = _e3105;
                        let _e3106 = uv_6;
                        param_103 = (_e3106 * vec2<f32>(0.33f, 1.58f));
                        let _e3108 = stoneNoise_u0028_vf2_u003b((&param_103));
                        sweep = _e3108;
                        let _e3110 = uv_6[0u];
                        let _e3113 = uv_6[1u];
                        let _e3115 = sweep;
                        param_104 = vec2<f32>((_e3110 * 0.94f), ((_e3113 * 21f) + (2.6f * _e3115)));
                        let _e3119 = stoneNoise_u0028_vf2_u003b((&param_104));
                        rings = _e3119;
                        let _e3120 = uv_6;
                        let _e3122 = rings;
                        let _e3123 = rings;
                        param_105 = ((_e3120 * vec2<f32>(3.7f, 83f)) + vec2<f32>(_e3122, (2.9f * _e3123)));
                        let _e3127 = stoneNoise_u0028_vf2_u003b((&param_105));
                        pores = _e3127;
                        let _e3129 = uv_6[1u];
                        let _e3130 = fwidth(_e3129);
                        fibres = (1f - smoothstep(0.23f, 0.84f, (_e3130 * 83f)));
                        let _e3134 = sweep;
                        let _e3136 = rings;
                        let _e3139 = pores;
                        exposed = smoothstep(0.34f, 0.8f, (((0.51f * _e3134) + (0.33f * _e3136)) + (0.16f * _e3139)));
                        let _e3144 = vC_1[0u];
                        face_2 = smoothstep(0.01f, 0.05f, _e3144);
                        let _e3146 = vC_1;
                        pitch = (_e3146 * vec3<f32>(0.57f, 0.64f, 0.66f));
                        let _e3148 = sweep;
                        let _e3151 = rings;
                        greyOak = (vec3<f32>(0.121f, 0.126f, 0.121f) * ((0.78f + (0.23f * _e3148)) + (0.15f * _e3151)));
                        let _e3155 = pitch;
                        let _e3156 = greyOak;
                        let _e3157 = exposed;
                        let _e3158 = face_2;
                        alb_1 = mix(_e3155, _e3156, vec3((_e3157 * (0.31f + (0.55f * _e3158)))));
                        let _e3164 = pores;
                        split_2 = (1f - smoothstep(0.02f, 0.125f, abs((_e3164 - 0.36f))));
                        let _e3169 = split_2;
                        let _e3171 = exposed;
                        let _e3173 = fibres;
                        let _e3176 = alb_1;
                        alb_1 = (_e3176 * (1f - (((0.29f * _e3169) * _e3171) * _e3173)));
                        let _e3178 = uv_6;
                        let _e3180 = sweep;
                        param_106 = ((_e3178 * vec2<f32>(8.1f, 0.69f)) + vec2((0.55f * _e3180)));
                        let _e3184 = stoneNoise_u0028_vf2_u003b((&param_106));
                        run_1 = _e3184;
                        let _e3185 = uv_6;
                        param_107 = _e3185;
                        let _e3186 = rings;
                        param_108 = _e3186;
                        let _e3187 = hullMoisture_u0028_vf2_u003b_f1_u003b((&param_107), (&param_108));
                        moisture = _e3187;
                        let _e3189 = moisture[0u];
                        wash = _e3189;
                        let _e3191 = moisture[1u];
                        let _e3192 = exposed;
                        film_2 = (_e3191 * (0.84f + (0.16f * (1f - _e3192))));
                        let _e3198 = uv_6[1u];
                        let _e3200 = sweep;
                        let _e3206 = run_1;
                        let _e3209 = exposed;
                        salt = (((1f - smoothstep(0.075f, 0.42f, abs(((_e3198 - 0.21f) + (0.21f * _e3200))))) * smoothstep(0.48f, 0.69f, _e3206)) * _e3209);
                        let _e3211 = alb_1;
                        let _e3212 = salt;
                        let _e3214 = wash;
                        alb_1 = mix(_e3211, vec3<f32>(0.206f, 0.2f, 0.166f), vec3(((_e3212 * 0.46f) * (1f - _e3214))));
                        let _e3220 = uv_6[1u];
                        let _e3221 = sweep;
                        let _e3225 = pores;
                        boot = ((_e3220 + (0.29f * (_e3221 - 0.5f))) + (0.13f * (_e3225 - 0.5f)));
                        let _e3229 = uv_6;
                        let _e3231 = sweep;
                        param_109 = ((_e3229 * vec2<f32>(2.7f, 3.4f)) + vec2((0.81f * _e3231)));
                        let _e3235 = stoneNoise_u0028_vf2_u003b((&param_109));
                        crust = _e3235;
                        let _e3236 = uv_6;
                        let _e3238 = crust;
                        param_110 = ((_e3236 * vec2<f32>(15.7f, 17.3f)) + vec2((1.7f * _e3238)));
                        let _e3242 = stoneNoise_u0028_vf2_u003b((&param_110));
                        speck = _e3242;
                        let _e3243 = boot;
                        let _e3245 = boot;
                        let _e3249 = crust;
                        let _e3251 = speck;
                        let _e3254 = rings;
                        colony = ((smoothstep(-1.12f, -0.64f, _e3243) * (1f - smoothstep(-0.19f, 0.11f, _e3245))) * smoothstep(0.31f, 0.7f, (((0.57f * _e3249) + (0.34f * _e3251)) + (0.09f * _e3254))));
                        let _e3259 = uv_6;
                        bed = (_e3259 * vec2<f32>(24f, 30f));
                        let _e3261 = bed;
                        cell_2 = floor(_e3261);
                        let _e3263 = cell_2;
                        param_111 = _e3263;
                        let _e3264 = stoneHash_u0028_vf2_u003b((&param_111));
                        let _e3265 = cell_2;
                        param_112 = (_e3265 + vec2(4.7f));
                        let _e3268 = stoneHash_u0028_vf2_u003b((&param_112));
                        centre_3 = (vec2(0.26f) + (vec2<f32>(_e3264, _e3268) * 0.48f));
                        let _e3273 = bed;
                        let _e3275 = centre_3;
                        shellDist = length((fract(_e3273) - _e3275));
                        let _e3279 = bed[0u];
                        let _e3280 = fwidth(_e3279);
                        let _e3282 = bed[1u];
                        let _e3283 = fwidth(_e3282);
                        fine = (1f - smoothstep(0.23f, 0.69f, max(_e3280, _e3283)));
                        let _e3287 = shellDist;
                        let _e3291 = shellDist;
                        shell = (((1f - smoothstep(0.05f, 0.24f, _e3287)) * 0.8f) - (smoothstep(0f, 0.08f, (0.1f - _e3291)) * 0.6f));
                        let _e3296 = pores;
                        let _e3299 = shell;
                        let _e3300 = fine;
                        chalk = mix(vec3<f32>(0.09f, 0.09f, 0.058f), vec3<f32>(0.3f, 0.285f, 0.218f), vec3(((0.39f + (0.33f * _e3296)) + ((_e3299 * _e3300) * 0.3f))));
                        let _e3306 = alb_1;
                        let _e3307 = chalk;
                        let _e3308 = colony;
                        alb_1 = mix(_e3306, _e3307, vec3((0.87f * _e3308)));
                        let _e3312 = wash;
                        let _e3313 = film_2;
                        let _e3318 = alb_1;
                        alb_1 = (_e3318 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.49f, 0.53f, 0.57f), vec3(max(_e3312, (0.69f * _e3313)))));
                        let _e3320 = rings;
                        let _e3322 = pores;
                        let _e3324 = fibres;
                        let _e3327 = split_2;
                        let _e3329 = fibres;
                        let _e3332 = shell;
                        let _e3334 = fine;
                        let _e3336 = colony;
                        let _e3340 = moisture[2u];
                        relief_2 = (((((0.0047f * _e3320) + ((0.0021f * _e3322) * _e3324)) - ((0.0026f * _e3327) * _e3329)) + (((0.006f * _e3332) * _e3334) * _e3336)) + _e3340);
                        let _e3342 = vW_1;
                        let _e3343 = dpdx(_e3342);
                        dx_1 = _e3343;
                        let _e3344 = vW_1;
                        let _e3345 = dpdy(_e3344);
                        dy_1 = _e3345;
                        let _e3346 = dy_1;
                        let _e3347 = N_2;
                        tx_1 = cross(_e3346, _e3347);
                        let _e3349 = N_2;
                        let _e3350 = dx_1;
                        ty_1 = cross(_e3349, _e3350);
                        let _e3352 = dx_1;
                        let _e3353 = tx_1;
                        det_2 = dot(_e3352, _e3353);
                        let _e3355 = N_2;
                        let _e3356 = det_2;
                        let _e3358 = relief_2;
                        let _e3359 = dpdx(_e3358);
                        let _e3360 = tx_1;
                        let _e3362 = relief_2;
                        let _e3363 = dpdy(_e3362);
                        let _e3364 = ty_1;
                        let _e3368 = film_2;
                        let _e3372 = det_2;
                        N_2 = normalize((_e3355 - (((((_e3360 * _e3359) + (_e3364 * _e3363)) * sign(_e3356)) * (1f - (0.46f * _e3368))) / vec3(max(abs(_e3372), 0.00001f)))));
                        let _e3379 = film_2;
                        gloss_1 = mix(12f, 77f, _e3379);
                        let _e3381 = film_2;
                        specK_1 = mix(0.014f, 0.52f, _e3381);
                        let _e3383 = film_2;
                        hullFilm = _e3383;
                    } else {
                        let _e3384 = vM_1;
                        if (_e3384 == 35f) {
                            let _e3387 = vC_1[0u];
                            let _e3390 = vC_1[1u];
                            turn = ((3f * _e3387) + _e3390);
                            let _e3392 = turn;
                            let _e3395 = turn;
                            let _e3396 = fwidth(_e3395);
                            let _e3401 = vC_1[0u];
                            twist = ((cos((6.2831855f * _e3392)) * (1f - smoothstep(0.16f, 0.53f, _e3396))) * step(0f, _e3401));
                            let _e3405 = vC_1[2u];
                            let _e3407 = twist;
                            alb_1 = ((vec3<f32>(0.8439f, 0.7395f, 0.5916f) * _e3405) * (1f + (0.23f * _e3407)));
                            gloss_1 = 8f;
                            specK_1 = 0.009f;
                        } else {
                            let _e3411 = vM_1;
                            if (_e3411 == 34f) {
                                let _e3413 = vW_1;
                                let _e3416 = unnamed.uModel[3];
                                let _e3421 = unnamed.uModel[1];
                                h = dot((_e3413 - _e3416.xyz), _e3421.xyz);
                                let _e3424 = vUV_1;
                                section = (_e3424 * mat2x2<f32>(vec2<f32>(0.93f, 0.37f), vec2<f32>(-0.37f, 0.93f)));
                                let _e3426 = section;
                                let _e3428 = h;
                                param_113 = ((_e3426 * 4.2f) + (vec2<f32>(0.52f, -0.25f) * _e3428));
                                let _e3431 = stoneNoise_u0028_vf2_u003b((&param_113));
                                sweep_1 = _e3431;
                                let _e3432 = section;
                                let _e3434 = h;
                                let _e3437 = sweep_1;
                                param_114 = (((_e3432 * 41f) + (vec2<f32>(0.95f, 0.57f) * _e3434)) + vec2((2.3f * _e3437)));
                                let _e3441 = stoneNoise_u0028_vf2_u003b((&param_114));
                                fibre_1 = _e3441;
                                let _e3442 = fibre_1;
                                split_3 = (1f - smoothstep(0.01f, 0.084f, abs((_e3442 - 0.33f))));
                                let _e3448 = section[0u];
                                let _e3449 = fwidth(_e3448);
                                let _e3451 = section[1u];
                                let _e3452 = fwidth(_e3451);
                                fine_1 = (1f - smoothstep(0.22f, 0.75f, (41f * max(_e3449, _e3452))));
                                let _e3457 = sweep_1;
                                let _e3459 = fibre_1;
                                bare = smoothstep(0.38f, 0.77f, ((0.61f * _e3457) + (0.39f * _e3459)));
                                let _e3463 = vC_1;
                                let _e3465 = bare;
                                alb_1 = mix((_e3463 * vec3<f32>(0.64f, 0.69f, 0.71f)), vec3<f32>(0.237f, 0.201f, 0.147f), vec3((_e3465 * 0.84f)));
                                let _e3469 = split_3;
                                let _e3471 = fine_1;
                                let _e3474 = alb_1;
                                alb_1 = (_e3474 * (1f - ((0.29f * _e3469) * _e3471)));
                                gloss_1 = 10f;
                                specK_1 = 0.012f;
                            } else {
                                let _e3476 = vM_1;
                                if (_e3476 == 31f) {
                                    let _e3478 = vUV_1;
                                    uv_7 = _e3478;
                                    let _e3480 = uv_7[0u];
                                    plank = floor((_e3480 / 0.28f));
                                    let _e3484 = uv_7[0u];
                                    side = (_e3484 - (floor((_e3484 / 0.28f)) * 0.28f));
                                    let _e3489 = plank;
                                    phase = ((_e3489 - (floor((_e3489 / 4f)) * 4f)) * 1.21f);
                                    let _e3496 = uv_7[1u];
                                    let _e3497 = phase;
                                    let _e3498 = (_e3496 + _e3497);
                                    butt = (_e3498 - (floor((_e3498 / 4.84f)) * 4.84f));
                                    let _e3504 = uv_7[1u];
                                    let _e3505 = phase;
                                    piece_1 = floor(((_e3504 + _e3505) / 4.84f));
                                    let _e3509 = plank;
                                    let _e3510 = piece_1;
                                    param_115 = vec2<f32>(_e3509, _e3510);
                                    let _e3512 = stoneHash_u0028_vf2_u003b((&param_115));
                                    stock_1 = _e3512;
                                    let _e3513 = uv_7;
                                    let _e3515 = stock_1;
                                    param_116 = ((_e3513 * vec2<f32>(6f, 0.78f)) + vec2((_e3515 * 2f)));
                                    let _e3519 = stoneNoise_u0028_vf2_u003b((&param_116));
                                    sweep_2 = _e3519;
                                    let _e3520 = uv_7;
                                    let _e3522 = sweep_2;
                                    let _e3524 = stock_1;
                                    param_117 = ((_e3520 * vec2<f32>(86f, 3f)) + vec2<f32>((2.2f * _e3522), _e3524));
                                    let _e3527 = stoneNoise_u0028_vf2_u003b((&param_117));
                                    grain_3 = _e3527;
                                    let _e3528 = uv_7;
                                    let _e3530 = grain_3;
                                    let _e3532 = stock_1;
                                    param_118 = ((_e3528 * vec2<f32>(210f, 9f)) + vec2<f32>((3.1f * _e3530), (_e3532 * 5f)));
                                    let _e3536 = stoneNoise_u0028_vf2_u003b((&param_118));
                                    finePore = _e3536;
                                    let _e3537 = side;
                                    let _e3538 = side;
                                    let _e3541 = butt;
                                    let _e3542 = butt;
                                    seam_2 = min(min(_e3537, (0.28f - _e3538)), min(_e3541, (4.84f - _e3542)));
                                    let _e3547 = uv_7[0u];
                                    let _e3548 = fwidth(_e3547);
                                    let _e3550 = uv_7[1u];
                                    let _e3551 = fwidth(_e3550);
                                    aa_4 = max(0.001f, (_e3548 + (_e3551 * 0.18f)));
                                    let _e3555 = aa_4;
                                    let _e3557 = seam_2;
                                    let _e3561 = aa_4;
                                    oakum = (((1f - smoothstep(0.002f, (0.0065f + _e3555), _e3557)) * 0.0085f) / (0.0085f + _e3561));
                                    let _e3564 = seam_2;
                                    let _e3566 = seam_2;
                                    bevel = (smoothstep(0.003f, 0.02f, _e3564) * (1f - smoothstep(0.02f, 0.042f, _e3566)));
                                    let _e3570 = seam_2;
                                    seamAO = (1f - (0.22f * exp((-(_e3570) / 0.016f))));
                                    let _e3576 = side;
                                    let _e3577 = side;
                                    let _e3581 = butt;
                                    let _e3582 = butt;
                                    plugs = vec2<f32>((min(_e3576, (0.28f - _e3577)) - 0.058f), (min(_e3581, (4.84f - _e3582)) - 0.079f));
                                    let _e3587 = aa_4;
                                    let _e3590 = plugs;
                                    plug = (1f - smoothstep(0.009f, (0.014f + min(0.004f, _e3587)), length(_e3590)));
                                    let _e3594 = aa_4;
                                    let _e3597 = plug;
                                    plug = (_e3597 * (1f - smoothstep(0.01f, 0.045f, _e3594)));
                                    let _e3599 = side;
                                    crown = sin((3.14159f * clamp((_e3599 / 0.28f), 0f, 1f)));
                                    let _e3604 = vC_1;
                                    let _e3606 = vC_1;
                                    let _e3609 = sweep_2;
                                    warmOak = mix((_e3604 * vec3<f32>(1.06f, 0.97f, 0.86f)), ((_e3606 * vec3<f32>(0.92f, 1f, 1.06f)) + vec3<f32>(0.032f, 0.03f, 0.025f)), vec3((0.45f + (0.35f * _e3609))));
                                    let _e3614 = warmOak;
                                    let _e3615 = stock_1;
                                    let _e3618 = sweep_2;
                                    let _e3621 = grain_3;
                                    let _e3624 = finePore;
                                    let _e3629 = seamAO;
                                    let _e3631 = plug;
                                    alb_1 = (((_e3614 * ((((0.62f + (0.32f * _e3615)) + (0.24f * _e3618)) + (0.18f * _e3621)) + (0.08f * (_e3624 - 0.5f)))) * _e3629) * (1f - (0.32f * _e3631)));
                                    let _e3635 = alb_1;
                                    let _e3636 = oakum;
                                    alb_1 = mix(_e3635, vec3<f32>(0.022f, 0.021f, 0.019f), vec3(_e3636));
                                    let _e3640 = unnamed.uWet;
                                    let _e3641 = sweep_2;
                                    let _e3643 = stock_1;
                                    let _e3647 = grain_3;
                                    puddle = (_e3640 * smoothstep(0.26f, 0.76f, (((0.54f * _e3641) + (0.26f * (1f - _e3643))) + (0.2f * _e3647))));
                                    let _e3653 = unnamed.uWet;
                                    let _e3655 = sweep_2;
                                    let _e3657 = stock_1;
                                    let _e3661 = grain_3;
                                    dampSpray = (((1f - _e3653) * smoothstep(0.6f, 0.9f, (((0.58f * _e3655) + (0.26f * (1f - _e3657))) + (0.16f * _e3661)))) * 0.26f);
                                    let _e3667 = puddle;
                                    let _e3668 = dampSpray;
                                    let _e3671 = oakum;
                                    film_3 = (clamp(max(_e3667, _e3668), 0f, 1f) * (1f - (0.85f * _e3671)));
                                    let _e3675 = puddle;
                                    let _e3678 = dampSpray;
                                    let _e3681 = alb_1;
                                    alb_1 = (_e3681 * ((1f - (0.42f * _e3675)) - (0.12f * _e3678)));
                                    let _e3683 = aa_4;
                                    res = (1f - smoothstep(0.012f, 0.065f, _e3683));
                                    let _e3686 = grain_3;
                                    let _e3688 = finePore;
                                    let _e3691 = crown;
                                    let _e3694 = bevel;
                                    let _e3697 = oakum;
                                    let _e3700 = plug;
                                    let _e3703 = res;
                                    let _e3705 = puddle;
                                    relief = ((((((((0.0014f * _e3686) + (0.0007f * _e3688)) + (0.0009f * _e3691)) + (0.001f * _e3694)) - (0.0032f * _e3697)) - (0.0012f * _e3700)) * _e3703) * (1f - (0.58f * _e3705)));
                                    let _e3709 = film_3;
                                    let _e3710 = oakum;
                                    let _e3714 = unnamed.uWet;
                                    timberFilm = max(_e3709, ((0.18f * (1f - _e3710)) * (1f - (0.45f * _e3714))));
                                    let _e3719 = crown;
                                    let _e3720 = oakum;
                                    let _e3724 = puddle;
                                    gloss_1 = mix(mix(20f, 32f, (_e3719 * (1f - _e3720))), 112f, _e3724);
                                    let _e3726 = bevel;
                                    let _e3727 = crown;
                                    let _e3731 = oakum;
                                    let _e3735 = puddle;
                                    specK_1 = mix((mix(0.048f, 0.092f, (_e3726 + (0.5f * _e3727))) * (1f - (0.85f * _e3731))), 0.34f, _e3735);
                                } else {
                                    let _e3737 = rubbedOak;
                                    if _e3737 {
                                        let _e3738 = vUV_1;
                                        param_119 = (_e3738 * vec2<f32>(2f, 6f));
                                        let _e3740 = stoneNoise_u0028_vf2_u003b((&param_119));
                                        bend = _e3740;
                                        let _e3742 = vUV_1[1u];
                                        let _e3744 = bend;
                                        rings_1 = ((_e3742 * 18f) + (0.65f * _e3744));
                                        let _e3747 = rings_1;
                                        let _e3748 = fwidth(_e3747);
                                        resolved_2 = (1f - smoothstep(0.16f, 0.5f, _e3748));
                                        let _e3751 = bend;
                                        let _e3755 = rings_1;
                                        let _e3759 = resolved_2;
                                        let _e3762 = alb_1;
                                        alb_1 = (_e3762 * ((0.95f + (0.13f * (_e3751 - 0.5f))) + ((0.052f * cos((6.2831855f * _e3755))) * _e3759)));
                                        let _e3765 = unnamed.uWet;
                                        timberFilm = (0.11f + (0.26f * _e3765));
                                        gloss_1 = 36f;
                                        specK_1 = 0.088f;
                                    } else {
                                        let _e3768 = vM_1;
                                        let _e3769 = (_e3768 == 5f);
                                        phi_4694_ = _e3769;
                                        if !(_e3769) {
                                            let _e3771 = vM_1;
                                            phi_4694_ = (_e3771 == 15f);
                                        }
                                        let _e3774 = phi_4694_;
                                        phi_4700_ = _e3774;
                                        if !(_e3774) {
                                            let _e3776 = vM_1;
                                            phi_4700_ = (_e3776 == 17f);
                                        }
                                        let _e3779 = phi_4700_;
                                        phi_4706_ = _e3779;
                                        if !(_e3779) {
                                            let _e3781 = vM_1;
                                            phi_4706_ = (_e3781 == 18f);
                                        }
                                        let _e3784 = phi_4706_;
                                        phi_4713_ = _e3784;
                                        if !(_e3784) {
                                            let _e3786 = vM_1;
                                            phi_4713_ = (_e3786 == 46f);
                                        }
                                        let _e3789 = phi_4713_;
                                        if _e3789 {
                                            let _e3790 = vM_1;
                                            let _e3791 = (_e3790 == 17f);
                                            phi_4724_ = _e3791;
                                            if !(_e3791) {
                                                let _e3793 = vM_1;
                                                phi_4724_ = (_e3793 == 18f);
                                            }
                                            let _e3796 = phi_4724_;
                                            shell_1 = _e3796;
                                            let _e3797 = vUV_1;
                                            param_120 = (_e3797 * vec2<f32>(0.94f, 3.1f));
                                            let _e3799 = stoneNoise_u0028_vf2_u003b((&param_120));
                                            bend_1 = _e3799;
                                            let _e3800 = vUV_1;
                                            let _e3802 = bend_1;
                                            poreUV = ((_e3800 * vec2<f32>(4.1f, 70f)) + vec2((2.6f * _e3802)));
                                            let _e3807 = poreUV[0u];
                                            let _e3808 = fwidth(_e3807);
                                            let _e3810 = poreUV[1u];
                                            let _e3811 = fwidth(_e3810);
                                            fine_2 = (1f - smoothstep(0.15f, 0.65f, max(_e3808, _e3811)));
                                            let _e3815 = poreUV;
                                            param_121 = _e3815;
                                            let _e3816 = stoneNoise_u0028_vf2_u003b((&param_121));
                                            let _e3817 = fine_2;
                                            pores_1 = mix(0.5f, _e3816, _e3817);
                                            let _e3819 = vUV_1;
                                            cut_2 = (_e3819 * vec2<f32>(0.74f, 3.9f));
                                            let _e3821 = cut_2;
                                            cell_3 = floor(_e3821);
                                            let _e3823 = cell_3;
                                            param_122 = _e3823;
                                            let _e3824 = stoneHash_u0028_vf2_u003b((&param_122));
                                            let _e3825 = cell_3;
                                            param_123 = (_e3825 + vec2(7.3f));
                                            let _e3828 = stoneHash_u0028_vf2_u003b((&param_123));
                                            knotAt = (vec2(0.2f) + (vec2<f32>(_e3824, _e3828) * 0.6f));
                                            let _e3833 = cut_2;
                                            let _e3835 = knotAt;
                                            offset = ((fract(_e3833) - _e3835) * vec2<f32>(4.5f, 3.1f));
                                            let _e3838 = offset;
                                            let _e3839 = offset;
                                            let _e3843 = cell_3;
                                            param_124 = (_e3843 + vec2(28f));
                                            let _e3846 = stoneHash_u0028_vf2_u003b((&param_124));
                                            knot = (exp((-4f * dot(_e3838, _e3839))) * smoothstep(0.28f, 0.71f, _e3846));
                                            let _e3849 = vUV_1;
                                            let _e3851 = bend_1;
                                            let _e3853 = knot;
                                            param_125 = ((_e3849 * vec2<f32>(1.1f, 23f)) + vec2<f32>(0f, ((4.3f * _e3851) + (1.3f * _e3853))));
                                            let _e3858 = stoneNoise_u0028_vf2_u003b((&param_125));
                                            grain_4 = _e3858;
                                            let _e3860 = vUV_1[1u];
                                            let _e3862 = grain_4;
                                            let _e3865 = bend_1;
                                            linePhase = (((_e3860 * 59f) + (_e3862 * 0.9f)) + (_e3865 * 0.7f));
                                            let _e3868 = linePhase;
                                            let _e3869 = fwidth(_e3868);
                                            fibres_1 = (1f - smoothstep(0.14f, 0.52f, _e3869));
                                            let _e3872 = linePhase;
                                            let _e3875 = fibres_1;
                                            lines = (sin((6.283f * _e3872)) * _e3875);
                                            let _e3877 = vUV_1;
                                            let _e3879 = grain_4;
                                            param_126 = ((_e3877 * vec2<f32>(2.6f, 8.5f)) + vec2((1.2f * _e3879)));
                                            let _e3883 = stoneNoise_u0028_vf2_u003b((&param_126));
                                            salt_1 = _e3883;
                                            let _e3884 = shell_1;
                                            if _e3884 {
                                                let _e3885 = vUV_1;
                                                param_127 = _e3885;
                                                let _e3886 = grain_4;
                                                param_128 = _e3886;
                                                let _e3887 = hullMoisture_u0028_vf2_u003b_f1_u003b((&param_127), (&param_128));
                                                local_7 = _e3887;
                                            } else {
                                                local_7 = vec3<f32>(0f, 0f, 0f);
                                            }
                                            let _e3888 = local_7;
                                            moisture_1 = _e3888;
                                            let _e3890 = moisture_1[0u];
                                            wet_1 = _e3890;
                                            let _e3891 = salt_1;
                                            let _e3893 = grain_4;
                                            let _e3897 = wet_1;
                                            bleached = (smoothstep(0.4f, 0.75f, ((0.72f * _e3891) + (0.28f * _e3893))) * (1f - _e3897));
                                            let _e3901 = alb_1[0u];
                                            let _e3903 = alb_1[1u];
                                            bareTimber = smoothstep(0.048f, 0.218f, max(_e3901, _e3903));
                                            let _e3906 = alb_1;
                                            let _e3907 = bleached;
                                            let _e3908 = bareTimber;
                                            alb_1 = mix(_e3906, vec3<f32>(0.33f, 0.301f, 0.246f), vec3((_e3907 * (0.038f + (0.27f * _e3908)))));
                                            let _e3915 = vUV_1[1u];
                                            let _e3917 = bend_1;
                                            let _e3920 = grain_4;
                                            let _e3923 = knot;
                                            sweep_3 = ((((_e3915 * 19f) + (1.15f * _e3917)) + (0.59f * _e3920)) + (1.7f * _e3923));
                                            let _e3926 = sweep_3;
                                            let _e3927 = fwidth(_e3926);
                                            resolved_3 = (1f - smoothstep(0.19f, 0.51f, _e3927));
                                            let _e3930 = sweep_3;
                                            let _e3934 = resolved_3;
                                            latewood = (smoothstep(0.44f, 0.95f, cos((6.283f * _e3930))) * _e3934);
                                            let _e3936 = pores_1;
                                            let _e3941 = fine_2;
                                            check = ((1f - smoothstep(0.026f, 0.092f, abs((_e3936 - 0.34f)))) * _e3941);
                                            let _e3943 = alb_1;
                                            let _e3945 = alb_1;
                                            let _e3946 = grain_4;
                                            alb_1 = mix((_e3943 * vec3<f32>(1.08f, 0.97f, 0.87f)), _e3945, vec3((0.5f + (0.5f * _e3946))));
                                            let _e3951 = grain_4;
                                            let _e3954 = pores_1;
                                            let _e3957 = lines;
                                            let _e3960 = knot;
                                            let _e3963 = latewood;
                                            let _e3966 = check;
                                            let _e3969 = grain_4;
                                            let _e3972 = pores_1;
                                            let _e3975 = lines;
                                            let _e3978 = knot;
                                            let _e3981 = latewood;
                                            let _e3984 = check;
                                            let _e3987 = shell_1;
                                            grainShade = mix(((((((0.81f + (0.21f * _e3951)) + (0.12f * _e3954)) + (0.024f * _e3957)) - (0.16f * _e3960)) - (0.088f * _e3963)) - (0.12f * _e3966)), ((((((0.64f + (0.46f * _e3969)) + (0.22f * _e3972)) + (0.068f * _e3975)) - (0.26f * _e3978)) - (0.2f * _e3981)) - (0.32f * _e3984)), select(0f, 1f, _e3987));
                                            let _e3990 = grainShade;
                                            let _e3991 = wet_1;
                                            let _e3995 = alb_1;
                                            alb_1 = (_e3995 * (mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.4f, 0.46f, 0.52f), vec3(_e3991)) * _e3990));
                                            let _e3997 = latewood;
                                            let _e3999 = grain_4;
                                            let _e4002 = pores_1;
                                            let _e4005 = check;
                                            let _e4008 = resolved_3;
                                            let _e4010 = shell_1;
                                            relief = ((((((0.00084f * _e3997) + (0.00145f * _e3999)) + (0.00042f * _e4002)) - (0.00068f * _e4005)) * _e4008) * select(0.63f, 1f, _e4010));
                                            let _e4013 = shell_1;
                                            if _e4013 {
                                                let _e4015 = vUV_1[0u];
                                                let _e4017 = bend_1;
                                                let _e4021 = vUV_1[1u];
                                                let _e4023 = bend_1;
                                                let _e4026 = grain_4;
                                                tool = vec2<f32>(((_e4015 * 3.8f) + (0.56f * _e4017)), (((_e4021 * 14f) + (1.6f * _e4023)) + (0.6f * _e4026)));
                                                let _e4030 = tool;
                                                param_129 = _e4030;
                                                let _e4031 = stoneNoise_u0028_vf2_u003b((&param_129));
                                                hollow = _e4031;
                                                let _e4032 = hollow;
                                                let _e4034 = hollow;
                                                lip_1 = (smoothstep(0.5f, 0.7f, _e4032) * (1f - smoothstep(0.7f, 0.82f, _e4034)));
                                                let _e4039 = tool[0u];
                                                let _e4040 = fwidth(_e4039);
                                                let _e4042 = tool[1u];
                                                let _e4043 = fwidth(_e4042);
                                                reach_3 = (1f - smoothstep(0.22f, 0.68f, max(_e4040, _e4043)));
                                                let _e4047 = lip_1;
                                                let _e4048 = reach_3;
                                                let _e4050 = salt_1;
                                                let _e4053 = wet_1;
                                                wear_1 = (((_e4047 * _e4048) * smoothstep(0.32f, 0.73f, _e4050)) * (0.93f - (0.76f * _e4053)));
                                                let _e4057 = alb_1;
                                                let _e4058 = grain_4;
                                                let _e4062 = wear_1;
                                                alb_1 = mix(_e4057, (vec3<f32>(0.235f, 0.178f, 0.126f) * (0.71f + (0.4f * _e4058))), vec3((0.4f * _e4062)));
                                                let _e4066 = reach_3;
                                                let _e4067 = lip_1;
                                                let _e4069 = hollow;
                                                let _e4073 = relief;
                                                relief = (_e4073 + (_e4066 * ((0.0014f * _e4067) - (0.0037f * _e4069))));
                                            }
                                            let _e4076 = unnamed.uWet;
                                            let _e4077 = pores_1;
                                            let _e4079 = grain_4;
                                            let _e4082 = salt_1;
                                            rainPool = (_e4076 * smoothstep(0.16f, 0.72f, (((0.48f * _e4077) + (0.32f * _e4079)) + (0.2f * (1f - _e4082)))));
                                            let _e4088 = vM_1;
                                            if (_e4088 == 15f) {
                                                let _e4091 = vWash_1[1u];
                                                local_8 = smoothstep(0.015f, 0.44f, _e4091);
                                            } else {
                                                local_8 = 0f;
                                            }
                                            let _e4093 = local_8;
                                            deckFilm = _e4093;
                                            let _e4094 = rainPool;
                                            let _e4095 = deckFilm;
                                            pooling = max(_e4094, _e4095);
                                            let _e4097 = shell_1;
                                            if _e4097 {
                                                local_9 = 0f;
                                            } else {
                                                let _e4098 = bleached;
                                                let _e4103 = N_2[1u];
                                                local_9 = ((0.3f * (1f - (0.45f * _e4098))) * (0.62f + (0.38f * max(0f, _e4103))));
                                            }
                                            let _e4108 = local_9;
                                            satinOil = _e4108;
                                            let _e4109 = pooling;
                                            let _e4110 = satinOil;
                                            timberFilm = max(_e4109, _e4110);
                                            let _e4112 = shell_1;
                                            if _e4112 {
                                                let _e4114 = moisture_1[1u];
                                                hullFilm = _e4114;
                                                timberFilm = 0f;
                                                let _e4115 = relief;
                                                let _e4116 = hullFilm;
                                                let _e4121 = moisture_1[2u];
                                                relief = ((_e4115 * (1f - (0.54f * _e4116))) + _e4121);
                                                let _e4123 = hullFilm;
                                                gloss_1 = mix(10f, 72f, _e4123);
                                                let _e4125 = hullFilm;
                                                specK_1 = mix(0.039f, 0.48f, _e4125);
                                            } else {
                                                let _e4127 = vM_1;
                                                if (_e4127 == 15f) {
                                                    let _e4130 = vWash_1[0u];
                                                    local_10 = max(0f, _e4130);
                                                } else {
                                                    local_10 = 0f;
                                                }
                                                let _e4132 = local_10;
                                                deckWood = _e4132;
                                                let _e4133 = pooling;
                                                let _e4136 = deckWood;
                                                let _e4140 = alb_1;
                                                alb_1 = (_e4140 * ((1f - (0.26f * _e4133)) * (1f - (0.36f * _e4136))));
                                                let _e4142 = pooling;
                                                let _e4145 = relief;
                                                relief = (_e4145 * (1f - (0.48f * _e4142)));
                                                let _e4147 = pooling;
                                                gloss_1 = mix(32f, 118f, _e4147);
                                                let _e4149 = bleached;
                                                let _e4153 = pooling;
                                                specK_1 = mix((0.086f * (1f - (0.26f * _e4149))), 0.44f, _e4153);
                                            }
                                        } else {
                                            let _e4155 = vM_1;
                                            if (_e4155 == 40f) {
                                                let _e4157 = vUV_1;
                                                param_130 = (_e4157 * vec2<f32>(2.5f, 8f));
                                                let _e4159 = stoneNoise_u0028_vf2_u003b((&param_130));
                                                flow = _e4159;
                                                let _e4161 = vUV_1[1u];
                                                let _e4163 = flow;
                                                ring = ((_e4161 * 28f) + (1.2f * _e4163));
                                                let _e4166 = ring;
                                                let _e4167 = fwidth(_e4166);
                                                resolved_4 = (1f - smoothstep(0.16f, 0.55f, _e4167));
                                                let _e4170 = ring;
                                                let _e4173 = resolved_4;
                                                grain_5 = (cos((6.283f * _e4170)) * _e4173);
                                                let _e4175 = flow;
                                                let _e4178 = grain_5;
                                                let _e4181 = alb_1;
                                                alb_1 = (_e4181 * ((0.88f + (0.26f * _e4175)) + (0.055f * _e4178)));
                                                let _e4183 = N_2;
                                                let _e4186 = unnamed.uModel[1];
                                                if (dot(_e4183, _e4186.xyz) > 0.72f) {
                                                    let _e4190 = vUV_1;
                                                    at = _e4190.yx;
                                                    let _e4192 = at;
                                                    param_131 = _e4192;
                                                    param_132 = vec2<f32>(-0.81f, -2.62f);
                                                    param_133 = vec2<f32>(0.14f, 0.14f);
                                                    let _e4193 = tableContact_u0028_vf2_u003b_vf2_u003b_vf2_u003b((&param_131), (&param_132), (&param_133));
                                                    lamp = _e4193;
                                                    let _e4194 = at;
                                                    param_134 = _e4194;
                                                    param_135 = vec2<f32>(-0.5f, -2.72f);
                                                    param_136 = vec2<f32>(0.05f, 0.13f);
                                                    let _e4195 = tableContact_u0028_vf2_u003b_vf2_u003b_vf2_u003b((&param_134), (&param_135), (&param_136));
                                                    stand = _e4195;
                                                    let _e4196 = at;
                                                    param_137 = _e4196;
                                                    param_138 = vec2<f32>(-0.8f, -2.9f);
                                                    param_139 = vec2<f32>(0.067f, 0.067f);
                                                    let _e4197 = tableContact_u0028_vf2_u003b_vf2_u003b_vf2_u003b((&param_137), (&param_138), (&param_139));
                                                    cup = _e4197;
                                                    let _e4198 = at;
                                                    param_140 = _e4198;
                                                    param_141 = vec2<f32>(-0.523f, -3.03f);
                                                    param_142 = vec2<f32>(0.15f, 0.12f);
                                                    let _e4199 = tableContact_u0028_vf2_u003b_vf2_u003b_vf2_u003b((&param_140), (&param_141), (&param_142));
                                                    book = _e4199;
                                                    let _e4200 = lamp;
                                                    let _e4201 = stand;
                                                    let _e4203 = cup;
                                                    let _e4204 = book;
                                                    let _e4209 = alb_1;
                                                    alb_1 = (_e4209 * (1f - (0.22f * max(max(_e4200, _e4201), max(_e4203, _e4204)))));
                                                }
                                                let _e4211 = flow;
                                                let _e4213 = grain_5;
                                                relief = ((0.00038f * _e4211) + (0.00014f * _e4213));
                                                gloss_1 = 30f;
                                                specK_1 = 0.063f;
                                                timberFilm = 0.12f;
                                            } else {
                                                let _e4216 = vM_1;
                                                if (_e4216 == 41f) {
                                                    let _e4218 = vUV_1;
                                                    param_143 = (_e4218 * 19f);
                                                    let _e4220 = stoneNoise_u0028_vf2_u003b((&param_143));
                                                    oxide = _e4220;
                                                    let _e4221 = oxide;
                                                    polish = smoothstep(0.29f, 0.79f, _e4221);
                                                    let _e4223 = polish;
                                                    let _e4226 = alb_1;
                                                    alb_1 = (_e4226 * mix(vec3<f32>(0.69f, 0.74f, 0.7f), vec3<f32>(1.13f, 1.06f, 0.92f), vec3(_e4223)));
                                                    let _e4228 = N_2;
                                                    let _e4229 = V_2;
                                                    grazing_1 = pow((1f - clamp(dot(_e4228, _e4229), 0f, 1f)), 4f);
                                                    let _e4234 = V_2;
                                                    let _e4236 = N_2;
                                                    param_144 = reflect(-(_e4234), _e4236);
                                                    let _e4238 = skyProbeUV_u0028_vf3_u003b((&param_144));
                                                    let _e4239 = polish;
                                                    param_145 = _e4238;
                                                    param_146 = mix(3.3f, 2f, _e4239);
                                                    let _e4241 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_145), (&param_146));
                                                    reflected_1 = _e4241;
                                                    let _e4242 = reflected_1;
                                                    let _e4244 = grazing_1;
                                                    let _e4248 = emit;
                                                    emit = (_e4248 + ((_e4242 * vec3<f32>(0.53f, 0.34f, 0.16f)) * (0.022f + (0.15f * _e4244))));
                                                    let _e4250 = polish;
                                                    gloss_1 = mix(20f, 56f, _e4250);
                                                    let _e4252 = polish;
                                                    specK_1 = mix(0.054f, 0.15f, _e4252);
                                                } else {
                                                    let _e4254 = vM_1;
                                                    if (_e4254 == 42f) {
                                                        let _e4256 = vUV_1;
                                                        pebble = (_e4256 * 178f);
                                                        let _e4259 = pebble[0u];
                                                        let _e4260 = fwidth(_e4259);
                                                        let _e4262 = pebble[1u];
                                                        let _e4263 = fwidth(_e4262);
                                                        detail = (1f - smoothstep(0.16f, 0.67f, max(_e4260, _e4263)));
                                                        let _e4267 = vUV_1;
                                                        param_147 = (_e4267 * 19f);
                                                        let _e4269 = stoneNoise_u0028_vf2_u003b((&param_147));
                                                        wear_2 = _e4269;
                                                        let _e4270 = wear_2;
                                                        let _e4273 = pebble;
                                                        param_148 = _e4273;
                                                        let _e4274 = stoneNoise_u0028_vf2_u003b((&param_148));
                                                        let _e4277 = detail;
                                                        let _e4280 = alb_1;
                                                        alb_1 = (_e4280 * ((0.8f + (0.3f * _e4270)) + ((0.095f * (_e4274 - 0.5f)) * _e4277)));
                                                        let _e4282 = wear_2;
                                                        gloss_1 = mix(12f, 30f, _e4282);
                                                        let _e4284 = wear_2;
                                                        specK_1 = (0.028f + (0.026f * _e4284));
                                                    } else {
                                                        let _e4287 = vM_1;
                                                        if (_e4287 == 43f) {
                                                            let _e4289 = N_2;
                                                            let _e4290 = V_2;
                                                            fr = (0.018f + (0.31f * pow((1f - clamp(dot(_e4289, _e4290), 0f, 1f)), 4f)));
                                                            let _e4297 = V_2;
                                                            let _e4299 = N_2;
                                                            param_149 = reflect(-(_e4297), _e4299);
                                                            let _e4301 = skyProbeUV_u0028_vf3_u003b((&param_149));
                                                            param_150 = _e4301;
                                                            param_151 = 1.3f;
                                                            let _e4302 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_150), (&param_151));
                                                            reflected_2 = _e4302;
                                                            let _e4303 = alb_1;
                                                            alb_1 = (_e4303 * 0.5f);
                                                            let _e4305 = reflected_2;
                                                            let _e4307 = fr;
                                                            let _e4309 = emit;
                                                            emit = (_e4309 + ((_e4305 * vec3<f32>(0.67f, 0.85f, 1f)) * _e4307));
                                                            gloss_1 = 72f;
                                                            specK_1 = 0.28f;
                                                        } else {
                                                            let _e4311 = vM_1;
                                                            if (_e4311 == 22f) {
                                                                let _e4313 = vUV_1;
                                                                let _e4315 = vUV_1[1u];
                                                                let _e4319 = vUV_1[0u];
                                                                loom_1 = (_e4313 + (vec2<f32>(sin((_e4315 * 9f)), sin((_e4319 * 11f))) * 0.004f));
                                                                let _e4325 = loom_1;
                                                                cell_4 = (_e4325 * vec2<f32>(32f, 38f));
                                                                let _e4327 = cell_4;
                                                                ij = floor(_e4327);
                                                                let _e4329 = cell_4;
                                                                rib = (abs((fract(_e4329) - vec2(0.5f))) * 2f);
                                                                let _e4336 = ij[0u];
                                                                let _e4338 = ij[1u];
                                                                let _e4339 = (_e4336 + _e4338);
                                                                pick = step(2f, (_e4339 - (floor((_e4339 / 4f)) * 4f)));
                                                                let _e4346 = rib[0u];
                                                                let _e4350 = rib[1u];
                                                                let _e4353 = pick;
                                                                crown_1 = mix((1f - pow(_e4346, 3f)), (1f - pow(_e4350, 3f)), _e4353);
                                                                let _e4356 = cell_4[0u];
                                                                let _e4357 = fwidth(_e4356);
                                                                let _e4359 = cell_4[1u];
                                                                let _e4360 = fwidth(_e4359);
                                                                visible_1 = (1f - smoothstep(0.16f, 0.62f, max(_e4357, _e4360)));
                                                                let _e4365 = ij[0u];
                                                                param_152 = vec2<f32>(_e4365, 2f);
                                                                let _e4367 = stoneHash_u0028_vf2_u003b((&param_152));
                                                                let _e4369 = ij[1u];
                                                                param_153 = vec2<f32>(5f, _e4369);
                                                                let _e4371 = stoneHash_u0028_vf2_u003b((&param_153));
                                                                let _e4372 = pick;
                                                                strand = mix(_e4367, _e4371, _e4372);
                                                                let _e4374 = loom_1;
                                                                param_154 = (_e4374 * vec2<f32>(2.4f, 3.3f));
                                                                let _e4376 = stoneNoise_u0028_vf2_u003b((&param_154));
                                                                let _e4378 = loom_1;
                                                                param_155 = (_e4378 * vec2<f32>(6.1f, 2.2f));
                                                                let _e4380 = stoneNoise_u0028_vf2_u003b((&param_155));
                                                                aged = ((_e4376 * 0.61f) + (_e4380 * 0.39f));
                                                                let _e4384 = cell_4[0u];
                                                                let _e4387 = cell_4[1u];
                                                                let _e4392 = cell_4[1u];
                                                                let _e4395 = cell_4[0u];
                                                                let _e4399 = pick;
                                                                grain_6 = mix(sin(((_e4384 * 16f) + (_e4387 * 0.32f))), sin(((_e4392 * 15f) + (_e4395 * 0.28f))), _e4399);
                                                                let _e4401 = grain_6;
                                                                let _e4403 = cell_4[0u];
                                                                let _e4404 = fwidth(_e4403);
                                                                let _e4406 = cell_4[1u];
                                                                let _e4407 = fwidth(_e4406);
                                                                fibre_2 = (_e4401 * (1f - smoothstep(0.08f, 0.32f, max(_e4404, _e4407))));
                                                                let _e4412 = aged;
                                                                let _e4414 = vC_1[2u];
                                                                alb_1 = mix(vec3<f32>(0.095f, 0.054f, 0.022f), vec3<f32>(0.355f, 0.252f, 0.132f), vec3((_e4412 + (0.18f * _e4414))));
                                                                let _e4419 = visible_1;
                                                                let _e4420 = crown_1;
                                                                let _e4423 = strand;
                                                                let _e4429 = fibre_2;
                                                                let _e4432 = alb_1;
                                                                alb_1 = (_e4432 * ((1f + (_e4419 * ((0.27f * (_e4420 - 0.68f)) + (0.18f * (_e4423 - 0.5f))))) + (0.037f * _e4429)));
                                                                let _e4434 = crown_1;
                                                                let _e4437 = visible_1;
                                                                relief = ((0.0016f * (_e4434 - 0.68f)) * _e4437);
                                                                let _e4440 = unnamed.uWet;
                                                                let _e4442 = crown_1;
                                                                timberFilm = max((_e4440 * 0.45f), (0.16f * _e4442));
                                                                let _e4445 = crown_1;
                                                                gloss_1 = mix(10f, 42f, _e4445);
                                                                let _e4447 = crown_1;
                                                                specK_1 = mix(0.026f, 0.14f, _e4447);
                                                            } else {
                                                                let _e4449 = vM_1;
                                                                if (_e4449 == 19.25f) {
                                                                    let _e4451 = vUV_1;
                                                                    uv_8 = _e4451;
                                                                    let _e4452 = uv_8;
                                                                    threads = (_e4452 * vec2<f32>(127f, 151f));
                                                                    let _e4454 = threads;
                                                                    let _e4455 = fwidth(_e4454);
                                                                    visible_2 = (vec2(1f) - smoothstep(vec2<f32>(0.16f, 0.16f), vec2<f32>(0.46f, 0.46f), _e4455));
                                                                    let _e4459 = uv_8;
                                                                    param_156 = (_e4459 * vec2<f32>(1.5f, 2.2f));
                                                                    let _e4461 = stoneNoise_u0028_vf2_u003b((&param_156));
                                                                    fade = _e4461;
                                                                    let _e4462 = uv_8;
                                                                    param_157 = (_e4462 * vec2<f32>(16f, 4f));
                                                                    let _e4464 = stoneNoise_u0028_vf2_u003b((&param_157));
                                                                    nap_1 = _e4464;
                                                                    let _e4465 = visible_2;
                                                                    let _e4466 = threads;
                                                                    let _e4468 = nap_1;
                                                                    let _e4470 = fade;
                                                                    wale = dot(_e4465, cos(((_e4466 * 6.283f) + vec2<f32>((3f * _e4468), (2f * _e4470)))));
                                                                    let _e4477 = uv_8[0u];
                                                                    join_1 = (abs((fract(((_e4477 / 0.54f) + 0.24f)) - 0.5f)) * 0.54f);
                                                                    let _e4485 = uv_8[0u];
                                                                    let _e4486 = fwidth(_e4485);
                                                                    let _e4488 = join_1;
                                                                    let _e4492 = uv_8[0u];
                                                                    let _e4493 = fwidth(_e4492);
                                                                    folded = ((1f - smoothstep(0.004f, (0.01f + _e4486), _e4488)) * (1f - smoothstep(0.012f, 0.09f, _e4493)));
                                                                    let _e4497 = fade;
                                                                    let _e4500 = nap_1;
                                                                    let _e4503 = folded;
                                                                    let _e4506 = wale;
                                                                    let _e4510 = unnamed.uWet;
                                                                    let _e4513 = alb_1;
                                                                    alb_1 = (_e4513 * (((((0.89f + (0.14f * _e4497)) + (0.068f * _e4500)) - (0.047f * _e4503)) + (0.015f * _e4506)) - (0.075f * _e4510)));
                                                                    gloss_1 = 8f;
                                                                    specK_1 = 0.011f;
                                                                    let _e4516 = unnamed.uWet;
                                                                    trans = (0.13f * (1f - (0.6f * _e4516)));
                                                                } else {
                                                                    let _e4520 = vM_1;
                                                                    if (_e4520 == 21f) {
                                                                        let _e4522 = vUV_1;
                                                                        param_158 = (_e4522 * vec2<f32>(118f, 95f));
                                                                        let _e4524 = stoneNoise_u0028_vf2_u003b((&param_158));
                                                                        let _e4526 = vUV_1;
                                                                        param_159 = (_e4526 * 43f);
                                                                        let _e4528 = stoneNoise_u0028_vf2_u003b((&param_159));
                                                                        shade = ((_e4524 * 0.55f) + (_e4528 * 0.45f));
                                                                        let _e4531 = shade;
                                                                        let _e4534 = alb_1;
                                                                        alb_1 = (_e4534 * (0.88f + (0.18f * _e4531)));
                                                                        gloss_1 = 13f;
                                                                        specK_1 = 0.019f;
                                                                    } else {
                                                                        let _e4536 = vM_1;
                                                                        if (_e4536 == 19f) {
                                                                            let _e4538 = vUV_1;
                                                                            param_160 = (_e4538 * vec2<f32>(18f, 11f));
                                                                            let _e4540 = stoneNoise_u0028_vf2_u003b((&param_160));
                                                                            nap_2 = _e4540;
                                                                            let _e4541 = vUV_1;
                                                                            let _e4543 = nap_2;
                                                                            param_161 = ((_e4541 * vec2<f32>(39f, 22f)) + vec2(_e4543));
                                                                            let _e4546 = stoneNoise_u0028_vf2_u003b((&param_161));
                                                                            wear_3 = _e4546;
                                                                            let _e4547 = vUV_1;
                                                                            let _e4549 = nap_2;
                                                                            param_162 = ((_e4547 * vec2<f32>(95f, 7f)) + vec2((0.9f * _e4549)));
                                                                            let _e4553 = stoneNoise_u0028_vf2_u003b((&param_162));
                                                                            streak = _e4553;
                                                                            let _e4554 = vUV_1;
                                                                            thread_2 = (_e4554 * vec2<f32>(273f, 352f));
                                                                            let _e4556 = thread_2;
                                                                            let _e4557 = fwidth(_e4556);
                                                                            detail_1 = (vec2(1f) - smoothstep(vec2<f32>(0.18f, 0.18f), vec2<f32>(0.6f, 0.6f), _e4557));
                                                                            let _e4561 = nap_2;
                                                                            let _e4563 = wear_3;
                                                                            let _e4566 = streak;
                                                                            raised = smoothstep(0.37f, 0.78f, (((0.51f * _e4561) + (0.36f * _e4563)) + (0.13f * _e4566)));
                                                                            let _e4570 = thread_2;
                                                                            let _e4572 = streak;
                                                                            let _e4574 = wear_3;
                                                                            let _e4576 = wear_3;
                                                                            let _e4578 = nap_2;
                                                                            threads_1 = cos(((_e4570 * 6.283f) + vec2<f32>(((2.7f * _e4572) + _e4574), ((3.4f * _e4576) - _e4578))));
                                                                            let _e4583 = detail_1;
                                                                            let _e4584 = threads_1;
                                                                            let _e4586 = wear_3;
                                                                            weave_1 = (dot(_e4583, _e4584) * (0.4f + (0.55f * _e4586)));
                                                                            let _e4590 = raised;
                                                                            let _e4593 = wear_3;
                                                                            let _e4596 = weave_1;
                                                                            let _e4599 = alb_1;
                                                                            alb_1 = (_e4599 * (((0.55f + (0.65f * _e4590)) + (0.22f * _e4593)) + (0.055f * _e4596)));
                                                                            let _e4601 = alb_1;
                                                                            let _e4602 = raised;
                                                                            let _e4604 = streak;
                                                                            alb_1 = mix(_e4601, vec3<f32>(0.155f, 0.139f, 0.099f), vec3(((0.14f * _e4602) * _e4604)));
                                                                            let _e4608 = wear_3;
                                                                            let _e4610 = streak;
                                                                            let _e4614 = vUV_1[1u];
                                                                            let _e4615 = fwidth(_e4614);
                                                                            let _e4620 = weave_1;
                                                                            relief = ((((0.0011f * _e4608) + (0.0006f * _e4610)) * (1f - smoothstep(0.2f, 0.55f, (_e4615 * 47f)))) + (0.000042f * _e4620));
                                                                            let _e4623 = wear_3;
                                                                            gloss_1 = (7f + (6f * _e4623));
                                                                            let _e4626 = raised;
                                                                            specK_1 = (0.01f + (0.012f * _e4626));
                                                                        } else {
                                                                            let _e4629 = vM_1;
                                                                            let _e4630 = (_e4629 > 1.5f);
                                                                            phi_5830_ = _e4630;
                                                                            if _e4630 {
                                                                                let _e4631 = vM_1;
                                                                                phi_5830_ = (_e4631 < 2.5f);
                                                                            }
                                                                            let _e4634 = phi_5830_;
                                                                            if _e4634 {
                                                                                let _e4635 = vW_1;
                                                                                let _e4639 = vW_1[1u];
                                                                                param_163 = ((_e4635.xz * 16f) + vec2((_e4639 * 11f)));
                                                                                let _e4643 = stoneNoise_u0028_vf2_u003b((&param_163));
                                                                                patina_1 = _e4643;
                                                                                let _e4645 = alb_1[0u];
                                                                                let _e4647 = alb_1[1u];
                                                                                let _e4649 = alb_1[2u];
                                                                                metalness = smoothstep(0.05f, 0.24f, max(_e4645, max(_e4647, _e4649)));
                                                                                let _e4653 = patina_1;
                                                                                let _e4656 = alb_1;
                                                                                alb_1 = (_e4656 * (0.86f + (0.26f * _e4653)));
                                                                                let _e4658 = N_2;
                                                                                let _e4659 = V_2;
                                                                                hwFr = (0.05f + (0.38f * pow((1f - clamp(dot(_e4658, _e4659), 0f, 1f)), 3.6f)));
                                                                                let _e4666 = V_2;
                                                                                let _e4668 = N_2;
                                                                                param_164 = reflect(-(_e4666), _e4668);
                                                                                let _e4670 = skyProbeUV_u0028_vf3_u003b((&param_164));
                                                                                param_165 = _e4670;
                                                                                param_166 = 2f;
                                                                                let _e4671 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_165), (&param_166));
                                                                                let _e4672 = hwFr;
                                                                                let _e4674 = metalness;
                                                                                let _e4676 = patina_1;
                                                                                let _e4680 = emit;
                                                                                emit = (_e4680 + (((_e4671 * _e4672) * _e4674) * (0.65f + (0.35f * _e4676))));
                                                                                let _e4682 = metalness;
                                                                                gloss_1 = mix(26f, 68f, _e4682);
                                                                                let _e4684 = metalness;
                                                                                specK_1 = mix(0.14f, 0.44f, _e4684);
                                                                            } else {
                                                                                let _e4686 = vM_1;
                                                                                if (_e4686 == 30f) {
                                                                                    let _e4688 = vUV_1;
                                                                                    uv_9 = _e4688;
                                                                                    let _e4689 = uv_9;
                                                                                    param_167 = (_e4689 * 4.7f);
                                                                                    let _e4691 = stoneNoise_u0028_vf2_u003b((&param_167));
                                                                                    patchiness = _e4691;
                                                                                    let _e4692 = uv_9;
                                                                                    let _e4694 = patchiness;
                                                                                    param_168 = ((_e4692 * vec2<f32>(63f, 5.6f)) + vec2<f32>((2.6f * _e4694), 0f));
                                                                                    let _e4698 = stoneNoise_u0028_vf2_u003b((&param_168));
                                                                                    fibre_3 = _e4698;
                                                                                    let _e4699 = uv_9;
                                                                                    let _e4701 = fibre_3;
                                                                                    param_169 = ((_e4699 * vec2<f32>(17f, 24f)) + vec2((0.92f * _e4701)));
                                                                                    let _e4705 = stoneNoise_u0028_vf2_u003b((&param_169));
                                                                                    facet = _e4705;
                                                                                    let _e4706 = patchiness;
                                                                                    let _e4708 = fibre_3;
                                                                                    let _e4711 = facet;
                                                                                    bare_1 = smoothstep(0.36f, 0.78f, (((0.52f * _e4706) + (0.32f * _e4708)) + (0.16f * _e4711)));
                                                                                    let _e4715 = fibre_3;
                                                                                    let _e4719 = uv_9[0u];
                                                                                    let _e4720 = fwidth(_e4719);
                                                                                    incised = ((1f - smoothstep(0.12f, 0.29f, _e4715)) * (1f - smoothstep(0.22f, 0.8f, (_e4720 * 63f))));
                                                                                    let _e4725 = vC_1;
                                                                                    let _e4726 = bare_1;
                                                                                    let _e4730 = facet;
                                                                                    let _e4733 = incised;
                                                                                    alb_1 = ((_e4725 * mix(vec3<f32>(0.47f, 0.48f, 0.48f), vec3<f32>(1.11f, 1.01f, 0.87f), vec3(_e4726))) * ((0.88f + (0.28f * _e4730)) - (0.28f * _e4733)));
                                                                                    let _e4737 = facet;
                                                                                    let _e4739 = incised;
                                                                                    cut_3 = ((0.0041f * _e4737) - (0.0016f * _e4739));
                                                                                    let _e4742 = vW_1;
                                                                                    let _e4743 = dpdx(_e4742);
                                                                                    dx_2 = _e4743;
                                                                                    let _e4744 = vW_1;
                                                                                    let _e4745 = dpdy(_e4744);
                                                                                    dy_2 = _e4745;
                                                                                    let _e4746 = dy_2;
                                                                                    let _e4747 = N_2;
                                                                                    tx_2 = cross(_e4746, _e4747);
                                                                                    let _e4749 = N_2;
                                                                                    let _e4750 = dx_2;
                                                                                    ty_2 = cross(_e4749, _e4750);
                                                                                    let _e4752 = dx_2;
                                                                                    let _e4753 = tx_2;
                                                                                    det_3 = dot(_e4752, _e4753);
                                                                                    let _e4755 = N_2;
                                                                                    let _e4756 = det_3;
                                                                                    let _e4758 = cut_3;
                                                                                    let _e4759 = dpdx(_e4758);
                                                                                    let _e4760 = tx_2;
                                                                                    let _e4762 = cut_3;
                                                                                    let _e4763 = dpdy(_e4762);
                                                                                    let _e4764 = ty_2;
                                                                                    let _e4768 = det_3;
                                                                                    N_2 = normalize((_e4755 - ((((_e4760 * _e4759) + (_e4764 * _e4763)) * sign(_e4756)) / vec3(max(0.00001f, abs(_e4768))))));
                                                                                    let _e4775 = bare_1;
                                                                                    gloss_1 = mix(15f, 9f, _e4775);
                                                                                    let _e4777 = bare_1;
                                                                                    specK_1 = mix(0.018f, 0.008f, _e4777);
                                                                                    let _e4779 = alb_1;
                                                                                    let _e4781 = unnamed.uLanternCol;
                                                                                    let _e4784 = unnamed.uLanternOn;
                                                                                    let _e4787 = vWash_1[0u];
                                                                                    let _e4790 = emit;
                                                                                    emit = (_e4790 + ((((_e4779 * _e4781) * _e4784) * _e4787) * 1.45f));
                                                                                } else {
                                                                                    let _e4792 = vM_1;
                                                                                    if (_e4792 == 32f) {
                                                                                        let _e4794 = vUV_1;
                                                                                        param_170 = (_e4794 * 9.2f);
                                                                                        let _e4796 = stoneNoise_u0028_vf2_u003b((&param_170));
                                                                                        oxide_1 = _e4796;
                                                                                        let _e4797 = vUV_1;
                                                                                        let _e4799 = oxide_1;
                                                                                        param_171 = ((_e4797 * 37f) + vec2(_e4799));
                                                                                        let _e4802 = stoneNoise_u0028_vf2_u003b((&param_171));
                                                                                        pit = _e4802;
                                                                                        let _e4803 = oxide_1;
                                                                                        let _e4805 = pit;
                                                                                        exposed_1 = smoothstep(0.47f, 0.8f, ((0.62f * _e4803) + (0.38f * _e4805)));
                                                                                        let _e4809 = vC_1;
                                                                                        let _e4811 = vC_1;
                                                                                        let _e4813 = exposed_1;
                                                                                        let _e4816 = pit;
                                                                                        alb_1 = (mix((_e4809 * vec3<f32>(0.55f, 0.68f, 0.67f)), (_e4811 * vec3<f32>(1.32f, 1.13f, 0.82f)), vec3(_e4813)) * (0.89f + (0.19f * _e4816)));
                                                                                        let _e4820 = exposed_1;
                                                                                        gloss_1 = mix(18f, 55f, _e4820);
                                                                                        let _e4822 = exposed_1;
                                                                                        specK_1 = mix(0.027f, 0.12f, _e4822);
                                                                                    } else {
                                                                                        let _e4824 = vM_1;
                                                                                        if (_e4824 == 33f) {
                                                                                            let _e4826 = vUV_1;
                                                                                            param_172 = (_e4826 * vec2<f32>(4.7f, 8.1f));
                                                                                            let _e4828 = stoneNoise_u0028_vf2_u003b((&param_172));
                                                                                            tarnish = _e4828;
                                                                                            let _e4829 = vUV_1;
                                                                                            param_173 = (_e4829 * 59f);
                                                                                            let _e4831 = stoneNoise_u0028_vf2_u003b((&param_173));
                                                                                            fleck = _e4831;
                                                                                            let _e4832 = vC_1;
                                                                                            let _e4833 = tarnish;
                                                                                            let _e4837 = fleck;
                                                                                            alb_1 = ((_e4832 * mix(vec3<f32>(0.59f, 0.68f, 0.65f), vec3<f32>(1.2f, 1.13f, 0.94f), vec3(_e4833))) * (0.88f + (0.22f * _e4837)));
                                                                                            let _e4841 = tarnish;
                                                                                            gloss_1 = (25f + (18f * _e4841));
                                                                                            let _e4844 = tarnish;
                                                                                            specK_1 = (0.023f + (0.037f * _e4844));
                                                                                            let _e4847 = alb_1;
                                                                                            let _e4849 = unnamed.uLanternCol;
                                                                                            let _e4852 = unnamed.uLanternOn;
                                                                                            let _e4855 = vWash_1[0u];
                                                                                            let _e4857 = emit;
                                                                                            emit = (_e4857 + (((_e4847 * _e4849) * _e4852) * _e4855));
                                                                                        } else {
                                                                                            let _e4859 = vM_1;
                                                                                            if (_e4859 == 27f) {
                                                                                                let _e4861 = V_2;
                                                                                                let _e4863 = N_2;
                                                                                                ray_3 = reflect(-(_e4861), _e4863);
                                                                                                let _e4865 = V_2;
                                                                                                let _e4867 = N_2;
                                                                                                through = refract(-(_e4865), _e4867, 0.65789473f);
                                                                                                let _e4870 = ray_3[0u];
                                                                                                let _e4872 = ray_3[2u];
                                                                                                let _e4877 = ray_3[1u];
                                                                                                uv_10 = vec2<f32>(((atan2(_e4870, _e4872) / 6.2831855f) + 0.5f), ((asin(clamp(_e4877, -1f, 1f)) / 3.1415927f) + 0.5f));
                                                                                                let _e4883 = V_2;
                                                                                                let _e4884 = N_2;
                                                                                                fresnel_2 = (0.05f + (0.65f * pow((1f - clamp(dot(_e4883, _e4884), 0f, 1f)), 4f)));
                                                                                                let _e4892 = unnamed.uFogCol;
                                                                                                let _e4895 = unnamed.uAmbTop;
                                                                                                let _e4898 = through[1u];
                                                                                                refracted = mix((_e4892 * 0.19f), (_e4895 * 0.86f), vec3(smoothstep(-0.21f, 0.42f, _e4898)));
                                                                                                let _e4902 = refracted;
                                                                                                let _e4903 = vC_1;
                                                                                                let _e4905 = uv_10;
                                                                                                param_174 = _e4905;
                                                                                                param_175 = 0.65f;
                                                                                                let _e4906 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_174), (&param_175));
                                                                                                let _e4907 = fresnel_2;
                                                                                                emit = mix((_e4902 * _e4903), _e4906, vec3(_e4907));
                                                                                                let _e4910 = alb_1;
                                                                                                alb_1 = (_e4910 * 0.24f);
                                                                                                gloss_1 = 110f;
                                                                                                specK_1 = 0.63f;
                                                                                            } else {
                                                                                                let _e4912 = vM_1;
                                                                                                if (_e4912 == 28f) {
                                                                                                    let _e4914 = vC_1;
                                                                                                    uv_11 = _e4914.xy;
                                                                                                    let _e4916 = uv_11;
                                                                                                    let _e4917 = uv_11;
                                                                                                    edge_4 = min(_e4916, (vec2(1f) - _e4917));
                                                                                                    let _e4921 = uv_11;
                                                                                                    let _e4924 = vC_1[2u];
                                                                                                    param_176 = ((_e4921 * vec2<f32>(2.5f, 5.3f)) + vec2((_e4924 * 13f)));
                                                                                                    let _e4928 = stoneNoise_u0028_vf2_u003b((&param_176));
                                                                                                    veil = _e4928;
                                                                                                    let _e4930 = edge_4[0u];
                                                                                                    let _e4932 = edge_4[1u];
                                                                                                    let _e4935 = veil;
                                                                                                    clear = (smoothstep(0.008f, 0.14f, min(_e4930, _e4932)) * (0.69f + (0.3f * _e4935)));
                                                                                                    let _e4941 = unnamed.uSunDir[1u];
                                                                                                    evening = (1f - smoothstep(-0.085f, 0.18f, _e4941));
                                                                                                    let _e4944 = N_2;
                                                                                                    let _e4945 = V_2;
                                                                                                    grazing_2 = pow((1f - max(0f, dot(_e4944, _e4945))), 3f);
                                                                                                    let _e4951 = vC_1[2u];
                                                                                                    let _e4953 = vC_1[2u];
                                                                                                    let _e4955 = evening;
                                                                                                    let _e4959 = clear;
                                                                                                    lamp_1 = (((_e4951 * _e4953) * (0.023f + (0.59f * _e4955))) * (0.5f + (0.5f * _e4959)));
                                                                                                    let _e4963 = V_2;
                                                                                                    let _e4965 = N_2;
                                                                                                    let _e4968 = veil;
                                                                                                    reflected_3 = smoothstep(-0.09f, 0.35f, (reflect(-(_e4963), _e4965).y + (0.12f * (_e4968 - 0.5f))));
                                                                                                    let _e4973 = clear;
                                                                                                    alb_1 = (vec3<f32>(0.042f, 0.034f, 0.026f) * (0.66f + (0.38f * _e4973)));
                                                                                                    let _e4977 = lamp_1;
                                                                                                    let _e4980 = unnamed.uAmbBot;
                                                                                                    let _e4982 = unnamed.uAmbTop;
                                                                                                    let _e4983 = reflected_3;
                                                                                                    let _e4986 = grazing_2;
                                                                                                    let _e4990 = clear;
                                                                                                    emit = ((vec3<f32>(0.88f, 0.367f, 0.107f) * _e4977) + ((mix(_e4980, _e4982, vec3(_e4983)) * (0.009f + (0.105f * _e4986))) * (0.46f + (0.54f * _e4990))));
                                                                                                    gloss_1 = 65f;
                                                                                                    let _e4995 = clear;
                                                                                                    specK_1 = (0.048f + (0.044f * _e4995));
                                                                                                } else {
                                                                                                    let _e4998 = vM_1;
                                                                                                    if (_e4998 == 29f) {
                                                                                                        let _e5000 = vC_1;
                                                                                                        uv_12 = _e5000.xy;
                                                                                                        let _e5002 = uv_12;
                                                                                                        let _e5003 = uv_12;
                                                                                                        edge_5 = min(_e5002, (vec2(1f) - _e5003));
                                                                                                        let _e5008 = vC_1[2u];
                                                                                                        a = _e5008;
                                                                                                        let _e5010 = uv_12[1u];
                                                                                                        r_1 = mix(0.178f, 0.316f, _e5010);
                                                                                                        let _e5012 = a;
                                                                                                        c = cos(_e5012);
                                                                                                        let _e5014 = a;
                                                                                                        sn = sin(_e5014);
                                                                                                        let _e5017 = unnamed.uModel;
                                                                                                        let _e5026 = V_2;
                                                                                                        view_1 = (transpose(mat3x3<f32>(_e5017[0].xyz, _e5017[1].xyz, _e5017[2].xyz)) * _e5026);
                                                                                                        let _e5028 = view_1;
                                                                                                        let _e5030 = c;
                                                                                                        let _e5031 = sn;
                                                                                                        let _e5035 = view_1[1u];
                                                                                                        let _e5036 = view_1;
                                                                                                        let _e5038 = sn;
                                                                                                        let _e5039 = c;
                                                                                                        ray_4 = vec3<f32>(dot(_e5028.xz, vec2<f32>(_e5030, _e5031)), _e5035, dot(_e5036.xz, vec2<f32>(_e5038, -(_e5039))));
                                                                                                        let _e5045 = uv_12[0u];
                                                                                                        let _e5048 = r_1;
                                                                                                        let _e5051 = uv_12[1u];
                                                                                                        let _e5053 = r_1;
                                                                                                        glass = vec3<f32>((((_e5045 - 0.5f) * 0.76537f) * _e5048), mix(-0.35f, 0.36f, _e5051), (0.92388f * _e5053));
                                                                                                        let _e5057 = unnamed.uT;
                                                                                                        let _e5060 = vUV_1[0u];
                                                                                                        let _e5067 = unnamed.uT;
                                                                                                        pulse = ((1f + (0.029f * sin(((8.2f * _e5057) + (1.7f * _e5060))))) + (0.018f * sin((12.7f * _e5067))));
                                                                                                        let _e5072 = pulse;
                                                                                                        bulb = vec3<f32>(0.043f, (0.116f * _e5072), 0.043f);
                                                                                                        let _e5075 = glass;
                                                                                                        let _e5077 = bulb;
                                                                                                        p_7 = ((_e5075 - vec3<f32>(0f, -0.048f, 0f)) / _e5077);
                                                                                                        let _e5079 = ray_4;
                                                                                                        let _e5080 = bulb;
                                                                                                        d_1 = (_e5079 / _e5080);
                                                                                                        let _e5082 = p_7;
                                                                                                        let _e5083 = d_1;
                                                                                                        let _e5084 = p_7;
                                                                                                        let _e5085 = d_1;
                                                                                                        let _e5087 = d_1;
                                                                                                        let _e5088 = d_1;
                                                                                                        nearest = (_e5082 - (_e5083 * max(0f, (dot(_e5084, _e5085) / dot(_e5087, _e5088)))));
                                                                                                        let _e5094 = nearest;
                                                                                                        let _e5095 = nearest;
                                                                                                        dist2_ = dot(_e5094, _e5095);
                                                                                                        let _e5098 = unnamed.uLanternOn;
                                                                                                        let _e5101 = unnamed.uSunDir[1u];
                                                                                                        lit = max(_e5098, (0.4f * (1f - smoothstep(-0.09f, 0.105f, _e5101))));
                                                                                                        let _e5107 = edge_5[0u];
                                                                                                        let _e5109 = edge_5[1u];
                                                                                                        rim_2 = smoothstep(0f, 0.16f, min(_e5107, _e5109));
                                                                                                        let _e5112 = uv_12;
                                                                                                        let _e5114 = a;
                                                                                                        param_177 = ((_e5112 * vec2<f32>(4.1f, 2.7f)) + vec2<f32>((8.7f * _e5114), 0f));
                                                                                                        let _e5118 = stoneNoise_u0028_vf2_u003b((&param_177));
                                                                                                        veil_1 = _e5118;
                                                                                                        let _e5119 = rim_2;
                                                                                                        let _e5123 = uv_12[1u];
                                                                                                        let _e5124 = veil_1;
                                                                                                        let _e5130 = veil_1;
                                                                                                        soot = (((0.57f + (0.37f * _e5119)) - (0.28f * smoothstep(0.58f, 0.97f, (_e5123 + (0.13f * _e5124))))) * (0.87f + (0.2f * _e5130)));
                                                                                                        let _e5134 = dist2_;
                                                                                                        wick_1 = exp((-1.85f * _e5134));
                                                                                                        let _e5137 = dist2_;
                                                                                                        halo = exp((-0.16f * _e5137));
                                                                                                        let _e5140 = soot;
                                                                                                        alb_1 = (vec3<f32>(0.062f, 0.047f, 0.031f) * _e5140);
                                                                                                        let _e5142 = V_2;
                                                                                                        let _e5144 = N_2;
                                                                                                        let _e5147 = veil_1;
                                                                                                        reflected_4 = smoothstep(-0.1f, 0.4f, (reflect(-(_e5142), _e5144).y + (0.12f * (_e5147 - 0.5f))));
                                                                                                        let _e5152 = soot;
                                                                                                        let _e5155 = unnamed.uAmbBot;
                                                                                                        let _e5157 = unnamed.uAmbTop;
                                                                                                        let _e5158 = reflected_4;
                                                                                                        let _e5162 = rim_2;
                                                                                                        let _e5165 = halo;
                                                                                                        let _e5168 = wick_1;
                                                                                                        let _e5171 = lit;
                                                                                                        let _e5173 = soot;
                                                                                                        let _e5175 = pulse;
                                                                                                        emit = (((vec3<f32>(0.019f, 0.014f, 0.008f) * _e5152) + ((mix(_e5155, _e5157, vec3(_e5158)) * 0.045f) * _e5162)) + (((((vec3<f32>(0.19f, 0.08f, 0.022f) + (vec3<f32>(1.2f, 0.48f, 0.095f) * _e5165)) + (vec3<f32>(3.55f, 2.52f, 1.35f) * _e5168)) * _e5171) * _e5173) * _e5175));
                                                                                                        gloss_1 = 67f;
                                                                                                        specK_1 = 0.13f;
                                                                                                    } else {
                                                                                                        let _e5178 = vM_1;
                                                                                                        if (_e5178 == 38f) {
                                                                                                            alb_1 = vec3<f32>(0.029f, 0.019f, 0.009f);
                                                                                                            let _e5182 = unnamed.uSecondLamp[3u];
                                                                                                            emit = (vec3<f32>(2.35f, 1.06f, 0.3f) * _e5182);
                                                                                                        } else {
                                                                                                            let _e5184 = vM_1;
                                                                                                            if (_e5184 == 23f) {
                                                                                                                let _e5187 = unnamed.uModel;
                                                                                                                let _e5196 = V_2;
                                                                                                                view_2 = (transpose(mat3x3<f32>(_e5187[0].xyz, _e5187[1].xyz, _e5187[2].xyz)) * _e5196);
                                                                                                                let _e5199 = vUV_1[0u];
                                                                                                                let _e5202 = vC_1[1u];
                                                                                                                let _e5206 = view_2;
                                                                                                                let _e5210 = view_2[2u];
                                                                                                                behind = (vec2<f32>((_e5199 - 0.32f), ((_e5202 - 0.55f) * 0.54f)) - ((_e5206.xy * 0.44f) / vec2(max(0.35f, abs(_e5210)))));
                                                                                                                let _e5216 = behind;
                                                                                                                behind = (_e5216 * vec2<f32>(1.8f, 2.8f));
                                                                                                                let _e5218 = behind;
                                                                                                                let _e5219 = behind;
                                                                                                                pool = (1f / (1f + dot(_e5218, _e5219)));
                                                                                                                let _e5223 = vC_1;
                                                                                                                let _e5225 = vC_1;
                                                                                                                edge_6 = min(_e5223.xy, (vec2(1f) - _e5225.xy));
                                                                                                                let _e5231 = vC_1[2u];
                                                                                                                let _e5233 = edge_6[0u];
                                                                                                                let _e5235 = edge_6[1u];
                                                                                                                clear_1 = (_e5231 * mix(0.63f, 1f, smoothstep(0.012f, 0.16f, min(_e5233, _e5235))));
                                                                                                                let _e5242 = unnamed.uSunDir[1u];
                                                                                                                evening_1 = (1f - smoothstep(-0.09f, 0.19f, _e5242));
                                                                                                                let _e5245 = N_2;
                                                                                                                let _e5246 = V_2;
                                                                                                                grazing_3 = pow((1f - max(0f, dot(_e5245, _e5246))), 3f);
                                                                                                                let _e5252 = vUV_1[0u];
                                                                                                                let _e5255 = vUV_1[1u];
                                                                                                                ripple = (0.5f + (0.5f * sin(((_e5252 * 38f) + (1.3f * sin((_e5255 * 15f)))))));
                                                                                                                alb_1 = vec3<f32>(0.061f, 0.073f, 0.069f);
                                                                                                                let _e5263 = pool;
                                                                                                                let _e5265 = pool;
                                                                                                                let _e5268 = clear_1;
                                                                                                                let _e5270 = evening_1;
                                                                                                                let _e5273 = unnamed.uLanternOn;
                                                                                                                let _e5278 = unnamed.uAmbBot;
                                                                                                                let _e5280 = unnamed.uAmbTop;
                                                                                                                let _e5283 = grazing_3;
                                                                                                                let _e5287 = ripple;
                                                                                                                emit = (((((vec3<f32>(0.53f, 0.17f, 0.035f) + ((vec3<f32>(1.25f, 0.6f, 0.196f) * _e5263) * _e5265)) * _e5268) * _e5270) * (1f + (0.22f * _e5273))) + ((mix(_e5278, _e5280, vec3(0.7f)) * (0.011f + (0.095f * _e5283))) * (0.7f + (0.3f * _e5287))));
                                                                                                                gloss_1 = 54f;
                                                                                                                specK_1 = 0.12f;
                                                                                                            } else {
                                                                                                                let _e5292 = vM_1;
                                                                                                                if (_e5292 == 45f) {
                                                                                                                    let _e5294 = vUV_1;
                                                                                                                    uv_13 = _e5294;
                                                                                                                    let _e5296 = vW_1[1u];
                                                                                                                    let _e5300 = unnamed.uModel[3][1u];
                                                                                                                    localY = (_e5296 - _e5300);
                                                                                                                    let _e5302 = uv_13;
                                                                                                                    param_178 = (_e5302 * vec2<f32>(0.94f, 3.1f));
                                                                                                                    let _e5304 = stoneNoise_u0028_vf2_u003b((&param_178));
                                                                                                                    bend_2 = _e5304;
                                                                                                                    let _e5305 = uv_13;
                                                                                                                    let _e5307 = bend_2;
                                                                                                                    poreUV_1 = ((_e5305 * vec2<f32>(4.1f, 70f)) + vec2((2.6f * _e5307)));
                                                                                                                    let _e5312 = poreUV_1[0u];
                                                                                                                    let _e5313 = fwidth(_e5312);
                                                                                                                    let _e5315 = poreUV_1[1u];
                                                                                                                    let _e5316 = fwidth(_e5315);
                                                                                                                    fine_3 = (1f - smoothstep(0.15f, 0.65f, max(_e5313, _e5316)));
                                                                                                                    let _e5320 = poreUV_1;
                                                                                                                    param_179 = _e5320;
                                                                                                                    let _e5321 = stoneNoise_u0028_vf2_u003b((&param_179));
                                                                                                                    let _e5322 = fine_3;
                                                                                                                    pores_2 = mix(0.5f, _e5321, _e5322);
                                                                                                                    let _e5324 = uv_13;
                                                                                                                    let _e5326 = bend_2;
                                                                                                                    param_180 = ((_e5324 * vec2<f32>(9f, 2.2f)) + vec2((0.8f * _e5326)));
                                                                                                                    let _e5330 = stoneNoise_u0028_vf2_u003b((&param_180));
                                                                                                                    brush = _e5330;
                                                                                                                    let _e5332 = vC_1[0u];
                                                                                                                    let _e5334 = vC_1[1u];
                                                                                                                    paint = smoothstep(0.06f, 0.16f, max(_e5332, _e5334));
                                                                                                                    let _e5337 = uv_13;
                                                                                                                    let _e5339 = bend_2;
                                                                                                                    param_181 = ((_e5337 * vec2<f32>(7.3f, 0.55f)) + vec2((0.4f * _e5339)));
                                                                                                                    let _e5343 = stoneNoise_u0028_vf2_u003b((&param_181));
                                                                                                                    runs = _e5343;
                                                                                                                    let _e5344 = localY;
                                                                                                                    wet_2 = smoothstep(0.46f, 0.04f, _e5344);
                                                                                                                    let _e5346 = localY;
                                                                                                                    let _e5348 = bend_2;
                                                                                                                    let _e5356 = uv_13;
                                                                                                                    param_182 = (_e5356 * vec2<f32>(2.4f, 9f));
                                                                                                                    let _e5358 = stoneNoise_u0028_vf2_u003b((&param_182));
                                                                                                                    scum = (exp(-(pow((((_e5346 - 0.3f) + (0.035f * (_e5348 - 0.5f))) / 0.045f), 2f))) * smoothstep(0.35f, 0.7f, _e5358));
                                                                                                                    let _e5361 = vC_1;
                                                                                                                    let _e5362 = brush;
                                                                                                                    let _e5366 = bend_2;
                                                                                                                    let _e5370 = paint;
                                                                                                                    let _e5372 = pores_2;
                                                                                                                    alb_1 = (_e5361 * (((1f + (0.075f * (_e5362 - 0.5f))) + (0.035f * (_e5366 - 0.5f))) + ((_e5370 * 0.05f) * (_e5372 - 0.5f))));
                                                                                                                    let _e5377 = runs;
                                                                                                                    let _e5380 = localY;
                                                                                                                    let _e5384 = alb_1;
                                                                                                                    alb_1 = (_e5384 * (1f - ((0.13f * smoothstep(0.5f, 0.82f, _e5377)) * smoothstep(0.35f, 1.1f, _e5380))));
                                                                                                                    let _e5386 = alb_1;
                                                                                                                    let _e5387 = scum;
                                                                                                                    let _e5389 = paint;
                                                                                                                    alb_1 = mix(_e5386, vec3<f32>(0.4f, 0.415f, 0.34f), vec3(((0.42f * _e5387) * _e5389)));
                                                                                                                    let _e5393 = wet_2;
                                                                                                                    let _e5394 = uv_13;
                                                                                                                    param_183 = (_e5394 * vec2<f32>(3.1f, 1.4f));
                                                                                                                    let _e5396 = stoneNoise_u0028_vf2_u003b((&param_183));
                                                                                                                    let _e5402 = alb_1;
                                                                                                                    alb_1 = (_e5402 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.56f, 0.6f, 0.62f), vec3((_e5393 * (0.78f + (0.22f * _e5396))))));
                                                                                                                    let _e5404 = wet_2;
                                                                                                                    let _e5405 = uv_13;
                                                                                                                    let _e5407 = bend_2;
                                                                                                                    param_184 = ((_e5405 * vec2<f32>(1.8f, 5.5f)) + vec2((1.7f * _e5407)));
                                                                                                                    let _e5411 = stoneNoise_u0028_vf2_u003b((&param_184));
                                                                                                                    film_4 = (_e5404 * (0.62f + (0.38f * _e5411)));
                                                                                                                    let _e5415 = pores_2;
                                                                                                                    let _e5418 = brush;
                                                                                                                    let _e5422 = film_4;
                                                                                                                    relief = (((0.00035f * (_e5415 - 0.5f)) + (0.00025f * (_e5418 - 0.5f))) * (1f - (0.6f * _e5422)));
                                                                                                                    let _e5426 = paint;
                                                                                                                    let _e5428 = film_4;
                                                                                                                    gloss_1 = mix(mix(16f, 30f, _e5426), 84f, _e5428);
                                                                                                                    let _e5430 = paint;
                                                                                                                    let _e5432 = film_4;
                                                                                                                    specK_1 = mix(mix(0.03f, 0.1f, _e5430), 0.52f, _e5432);
                                                                                                                    let _e5434 = film_4;
                                                                                                                    hullFilm = _e5434;
                                                                                                                    let _e5435 = paint;
                                                                                                                    envK = mix(0.5f, 1f, _e5435);
                                                                                                                } else {
                                                                                                                    let _e5437 = vM_1;
                                                                                                                    if (_e5437 == 44f) {
                                                                                                                        let _e5439 = vUV_1;
                                                                                                                        uv_14 = _e5439;
                                                                                                                        let _e5441 = vC_1[1u];
                                                                                                                        red = smoothstep(0.4f, 0.14f, _e5441);
                                                                                                                        let _e5443 = uv_14;
                                                                                                                        param_185 = (_e5443 * vec2<f32>(0.55f, 0.21f));
                                                                                                                        let _e5445 = stoneNoise_u0028_vf2_u003b((&param_185));
                                                                                                                        wash_1 = _e5445;
                                                                                                                        let _e5446 = uv_14;
                                                                                                                        let _e5448 = wash_1;
                                                                                                                        param_186 = ((_e5446 * vec2<f32>(3.1f, 1.7f)) + vec2((2.2f * _e5448)));
                                                                                                                        let _e5452 = stoneNoise_u0028_vf2_u003b((&param_186));
                                                                                                                        bloom_1 = _e5452;
                                                                                                                        let _e5453 = uv_14;
                                                                                                                        let _e5455 = wash_1;
                                                                                                                        param_187 = ((_e5453 * vec2<f32>(11f, 0.42f)) + vec2((0.61f * _e5455)));
                                                                                                                        let _e5459 = stoneNoise_u0028_vf2_u003b((&param_187));
                                                                                                                        runs_1 = _e5459;
                                                                                                                        let _e5460 = uv_14;
                                                                                                                        let _e5462 = runs_1;
                                                                                                                        param_188 = ((_e5460 * vec2<f32>(23f, 0.9f)) + vec2((1.3f * _e5462)));
                                                                                                                        let _e5466 = stoneNoise_u0028_vf2_u003b((&param_188));
                                                                                                                        runEdge = _e5466;
                                                                                                                        let _e5467 = runs_1;
                                                                                                                        let _e5469 = runEdge;
                                                                                                                        let _e5472 = wash_1;
                                                                                                                        streak_1 = smoothstep(0.52f, 0.8f, (((0.46f * _e5467) + (0.3f * _e5469)) + (0.24f * _e5472)));
                                                                                                                        let _e5477 = uv_14[1u];
                                                                                                                        let _e5480 = uv_14[1u];
                                                                                                                        belowGallery = (smoothstep(12.6f, 17.6f, _e5477) * (1f - smoothstep(17.9f, 18.2f, _e5480)));
                                                                                                                        let _e5485 = uv_14[1u];
                                                                                                                        foot = (1f - smoothstep(0.6f, 3.4f, _e5485));
                                                                                                                        let _e5488 = uv_14;
                                                                                                                        param_189 = ((_e5488 * vec2<f32>(1.3f, 2.9f)) + vec2(7f));
                                                                                                                        let _e5492 = stoneNoise_u0028_vf2_u003b((&param_189));
                                                                                                                        soot_1 = smoothstep(0.46f, 0.78f, _e5492);
                                                                                                                        let _e5494 = vC_1;
                                                                                                                        let _e5495 = bloom_1;
                                                                                                                        let _e5498 = wash_1;
                                                                                                                        let _e5503 = red;
                                                                                                                        let _e5505 = uv_14;
                                                                                                                        param_190 = (_e5505 * vec2<f32>(2f, 9f));
                                                                                                                        let _e5507 = stoneNoise_u0028_vf2_u003b((&param_190));
                                                                                                                        alb_1 = ((_e5494 * ((0.9f + (0.13f * _e5495)) + (0.07f * (_e5498 - 0.5f)))) * (1f - ((0.05f * _e5503) * _e5507)));
                                                                                                                        let _e5511 = alb_1;
                                                                                                                        let _e5512 = streak_1;
                                                                                                                        let _e5513 = belowGallery;
                                                                                                                        let _e5517 = red;
                                                                                                                        alb_1 = mix(_e5511, vec3<f32>(0.235f, 0.128f, 0.066f), vec3(((_e5512 * (0.12f + (0.46f * _e5513))) * (1f - (0.55f * _e5517)))));
                                                                                                                        let _e5523 = alb_1;
                                                                                                                        let _e5524 = soot_1;
                                                                                                                        let _e5525 = belowGallery;
                                                                                                                        let _e5528 = red;
                                                                                                                        alb_1 = mix(_e5523, vec3<f32>(0.036f, 0.037f, 0.034f), vec3((((_e5524 * _e5525) * 0.38f) * (1f - _e5528))));
                                                                                                                        let _e5533 = foot;
                                                                                                                        let _e5534 = wash_1;
                                                                                                                        let _e5540 = alb_1;
                                                                                                                        alb_1 = (_e5540 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.7f, 0.74f, 0.68f), vec3((_e5533 * (0.55f + (0.45f * _e5534))))));
                                                                                                                        let _e5542 = uv_14;
                                                                                                                        let _e5545 = bloom_1;
                                                                                                                        param_191 = (((mat2x2<f32>(vec2<f32>(0.76f, -0.65f), vec2<f32>(0.65f, 0.76f)) * _e5542) * vec2<f32>(2.3f, 5.1f)) + vec2((2.2f * _e5545)));
                                                                                                                        let _e5549 = stoneNoise_u0028_vf2_u003b((&param_191));
                                                                                                                        trowel = _e5549;
                                                                                                                        let _e5550 = uv_14;
                                                                                                                        let _e5553 = trowel;
                                                                                                                        param_192 = (((mat2x2<f32>(vec2<f32>(0.42f, 0.91f), vec2<f32>(-0.91f, 0.42f)) * _e5550) * vec2<f32>(17f, 13f)) + vec2((1.3f * _e5553)));
                                                                                                                        let _e5557 = stoneNoise_u0028_vf2_u003b((&param_192));
                                                                                                                        grit = _e5557;
                                                                                                                        let _e5558 = bloom_1;
                                                                                                                        let _e5560 = wash_1;
                                                                                                                        let _e5563 = trowel;
                                                                                                                        let _e5566 = grit;
                                                                                                                        cut_4 = ((((0.00045f * _e5558) + (0.00035f * _e5560)) + (0.0003f * _e5563)) + (0.00012f * _e5566));
                                                                                                                        let _e5569 = vW_1;
                                                                                                                        let _e5570 = dpdx(_e5569);
                                                                                                                        dxT = _e5570;
                                                                                                                        let _e5571 = vW_1;
                                                                                                                        let _e5572 = dpdy(_e5571);
                                                                                                                        dyT = _e5572;
                                                                                                                        let _e5573 = dyT;
                                                                                                                        let _e5574 = N_2;
                                                                                                                        txT = cross(_e5573, _e5574);
                                                                                                                        let _e5576 = N_2;
                                                                                                                        let _e5577 = dxT;
                                                                                                                        tyT = cross(_e5576, _e5577);
                                                                                                                        let _e5579 = dxT;
                                                                                                                        let _e5580 = txT;
                                                                                                                        detT = dot(_e5579, _e5580);
                                                                                                                        let _e5582 = N_2;
                                                                                                                        let _e5583 = detT;
                                                                                                                        let _e5585 = cut_4;
                                                                                                                        let _e5586 = dpdx(_e5585);
                                                                                                                        let _e5587 = txT;
                                                                                                                        let _e5589 = cut_4;
                                                                                                                        let _e5590 = dpdy(_e5589);
                                                                                                                        let _e5591 = tyT;
                                                                                                                        let _e5595 = detT;
                                                                                                                        N_2 = normalize((_e5582 - ((((_e5587 * _e5586) + (_e5591 * _e5590)) * sign(_e5583)) / vec3(max(0.00001f, abs(_e5595))))));
                                                                                                                        let _e5602 = foot;
                                                                                                                        gloss_1 = mix(34f, 22f, _e5602);
                                                                                                                        let _e5604 = foot;
                                                                                                                        specK_1 = mix(0.075f, 0.03f, _e5604);
                                                                                                                        envK = 1f;
                                                                                                                    } else {
                                                                                                                        let _e5606 = vM_1;
                                                                                                                        let _e5607 = (_e5606 > 2.5f);
                                                                                                                        phi_7073_ = _e5607;
                                                                                                                        if _e5607 {
                                                                                                                            let _e5608 = vM_1;
                                                                                                                            phi_7073_ = (_e5608 < 3.5f);
                                                                                                                        }
                                                                                                                        let _e5611 = phi_7073_;
                                                                                                                        if _e5611 {
                                                                                                                            let _e5612 = vM_1;
                                                                                                                            if (_e5612 == 3.25f) {
                                                                                                                                let _e5616 = unnamed.uSecondLamp[3u];
                                                                                                                                local_11 = _e5616;
                                                                                                                            } else {
                                                                                                                                let _e5618 = unnamed.uLanternOn;
                                                                                                                                local_11 = _e5618;
                                                                                                                            }
                                                                                                                            let _e5619 = local_11;
                                                                                                                            strength = _e5619;
                                                                                                                            let _e5620 = vW_1;
                                                                                                                            let _e5621 = vM_1;
                                                                                                                            if (_e5621 == 3.25f) {
                                                                                                                                let _e5624 = unnamed.uSecondLamp;
                                                                                                                                local_12 = _e5624.xyz;
                                                                                                                            } else {
                                                                                                                                let _e5627 = unnamed.uLanternPos;
                                                                                                                                local_12 = _e5627;
                                                                                                                            }
                                                                                                                            let _e5628 = local_12;
                                                                                                                            glass_1 = (_e5620 - _e5628);
                                                                                                                            let _e5630 = glass_1;
                                                                                                                            if (length(_e5630) < 0.45f) {
                                                                                                                                let _e5633 = glass_1;
                                                                                                                                let _e5634 = V_2;
                                                                                                                                let _e5635 = glass_1;
                                                                                                                                let _e5636 = V_2;
                                                                                                                                offset_1 = length((_e5633 - (_e5634 * max(dot(_e5635, _e5636), 0f))));
                                                                                                                                let _e5642 = offset_1;
                                                                                                                                let _e5644 = offset_1;
                                                                                                                                wick_2 = exp(((-1120f * _e5642) * _e5644));
                                                                                                                                let _e5648 = unnamed.uLanternCol;
                                                                                                                                let _e5649 = strength;
                                                                                                                                let _e5651 = N_2;
                                                                                                                                let _e5652 = V_2;
                                                                                                                                let _e5657 = wick_2;
                                                                                                                                let _e5662 = vC_1[0u];
                                                                                                                                emit = (((_e5648 * _e5649) * ((0.3f + (1.12f * max(dot(_e5651, _e5652), 0f))) + (2.9f * _e5657))) * (0.47f + (0.65f * _e5662)));
                                                                                                                                gloss_1 = 67f;
                                                                                                                                specK_1 = 0.2f;
                                                                                                                            } else {
                                                                                                                                let _e5667 = unnamed.uLanternCol;
                                                                                                                                let _e5668 = strength;
                                                                                                                                emit = ((_e5667 * _e5668) * 2.2f);
                                                                                                                            }
                                                                                                                            let _e5671 = alb_1;
                                                                                                                            alb_1 = (_e5671 * 0.3f);
                                                                                                                        } else {
                                                                                                                            let _e5673 = vM_1;
                                                                                                                            let _e5674 = (_e5673 > 3.5f);
                                                                                                                            phi_7162_ = _e5674;
                                                                                                                            if _e5674 {
                                                                                                                                let _e5675 = vM_1;
                                                                                                                                phi_7162_ = (_e5675 < 4.5f);
                                                                                                                            }
                                                                                                                            let _e5678 = phi_7162_;
                                                                                                                            if _e5678 {
                                                                                                                                gloss_1 = 90f;
                                                                                                                                specK_1 = 1.2f;
                                                                                                                            } else {
                                                                                                                                let _e5679 = vM_1;
                                                                                                                                let _e5680 = (_e5679 > 5.5f);
                                                                                                                                phi_7174_ = _e5680;
                                                                                                                                if _e5680 {
                                                                                                                                    let _e5681 = vM_1;
                                                                                                                                    phi_7174_ = (_e5681 < 6.5f);
                                                                                                                                }
                                                                                                                                let _e5684 = phi_7174_;
                                                                                                                                if _e5684 {
                                                                                                                                    let _e5685 = V_2;
                                                                                                                                    let _e5687 = N_2;
                                                                                                                                    skyRay = reflect(-(_e5685), _e5687);
                                                                                                                                    let _e5690 = skyRay[0u];
                                                                                                                                    let _e5692 = skyRay[2u];
                                                                                                                                    let _e5697 = skyRay[1u];
                                                                                                                                    skyUv = vec2<f32>(((atan2(_e5690, _e5692) / 6.2831855f) + 0.5f), (asin(clamp(_e5697, 0f, 1f)) / 1.5707963f));
                                                                                                                                    let _e5702 = vUV_1;
                                                                                                                                    param_193 = (_e5702 * vec2<f32>(1.6f, 0.64f));
                                                                                                                                    let _e5704 = stoneNoise_u0028_vf2_u003b((&param_193));
                                                                                                                                    slick = _e5704;
                                                                                                                                    let _e5705 = N_2;
                                                                                                                                    let _e5706 = V_2;
                                                                                                                                    let _e5713 = slick;
                                                                                                                                    skinReflection = ((0.065f + (0.42f * pow((1f - clamp(dot(_e5705, _e5706), 0f, 1f)), 3f))) * (0.78f + (0.47f * _e5713)));
                                                                                                                                    let _e5717 = skyUv;
                                                                                                                                    param_194 = _e5717;
                                                                                                                                    param_195 = 2.4f;
                                                                                                                                    let _e5718 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_194), (&param_195));
                                                                                                                                    let _e5719 = skinReflection;
                                                                                                                                    emit = (_e5718 * _e5719);
                                                                                                                                    let _e5722 = unnamed.uWhaleGlow;
                                                                                                                                    if (_e5722 > 0.001f) {
                                                                                                                                        let _e5724 = vUV_1;
                                                                                                                                        let _e5726 = slick;
                                                                                                                                        param_196 = ((_e5724 * vec2<f32>(4.3f, 0.95f)) + vec2((1.4f * _e5726)));
                                                                                                                                        let _e5730 = stoneNoise_u0028_vf2_u003b((&param_196));
                                                                                                                                        sheet = _e5730;
                                                                                                                                        let _e5731 = V_2;
                                                                                                                                        let _e5732 = N_2;
                                                                                                                                        grazing_4 = (1f - clamp(dot(_e5731, _e5732), 0f, 1f));
                                                                                                                                        let _e5736 = sheet;
                                                                                                                                        let _e5739 = grazing_4;
                                                                                                                                        let _e5741 = grazing_4;
                                                                                                                                        let _e5745 = vC_1[0u];
                                                                                                                                        wet_3 = ((0.78f + (0.22f * _e5736)) * ((0.17f + ((0.64f * _e5739) * _e5741)) + (0.26f * clamp(_e5745, 0f, 1f))));
                                                                                                                                        let _e5750 = wet_3;
                                                                                                                                        let _e5753 = unnamed.uWhaleGlow;
                                                                                                                                        let _e5755 = emit;
                                                                                                                                        emit = (_e5755 + ((vec3<f32>(0.0018f, 0.026f, 0.044f) * _e5750) * _e5753));
                                                                                                                                    }
                                                                                                                                    gloss_1 = 62f;
                                                                                                                                    specK_1 = 0.3f;
                                                                                                                                } else {
                                                                                                                                    let _e5757 = vM_1;
                                                                                                                                    if (_e5757 == 7.25f) {
                                                                                                                                        let _e5759 = alb_1;
                                                                                                                                        let _e5761 = unnamed.uAmbTop;
                                                                                                                                        let _e5764 = unnamed.uFogCol;
                                                                                                                                        emit = (_e5759 * ((_e5761 * 0.28f) + (_e5764 * 0.12f)));
                                                                                                                                        trans = 0.25f;
                                                                                                                                        gloss_1 = 6f;
                                                                                                                                        specK_1 = 0.018f;
                                                                                                                                    } else {
                                                                                                                                        let _e5768 = vM_1;
                                                                                                                                        if (_e5768 == 7.375f) {
                                                                                                                                            let _e5770 = vUV_1;
                                                                                                                                            p_8 = ((_e5770 * 2f) - vec2(1f));
                                                                                                                                            let _e5775 = p_8[0u];
                                                                                                                                            let _e5778 = p_8[1u];
                                                                                                                                            p_8[1u] = (_e5778 + (0.14f * _e5775));
                                                                                                                                            let _e5782 = vC_1[2u];
                                                                                                                                            seed_2 = _e5782;
                                                                                                                                            let _e5783 = p_8;
                                                                                                                                            let _e5784 = seed_2;
                                                                                                                                            uv_15 = (_e5783 + vec2((_e5784 * 19.3f)));
                                                                                                                                            let _e5788 = uv_15;
                                                                                                                                            param_197 = (_e5788 * 3.7f);
                                                                                                                                            let _e5790 = stoneNoise_u0028_vf2_u003b((&param_197));
                                                                                                                                            clusters = _e5790;
                                                                                                                                            let _e5791 = uv_15;
                                                                                                                                            let _e5793 = clusters;
                                                                                                                                            param_198 = ((_e5791 * 9.7f) + vec2(_e5793));
                                                                                                                                            let _e5796 = stoneNoise_u0028_vf2_u003b((&param_198));
                                                                                                                                            twigs = _e5796;
                                                                                                                                            let _e5798 = p_8[0u];
                                                                                                                                            let _e5799 = fwidth(_e5798);
                                                                                                                                            let _e5801 = p_8[1u];
                                                                                                                                            let _e5802 = fwidth(_e5801);
                                                                                                                                            pixel_1 = max(_e5799, _e5802);
                                                                                                                                            let _e5804 = uv_15;
                                                                                                                                            param_199 = (_e5804 * 25f);
                                                                                                                                            let _e5806 = stoneNoise_u0028_vf2_u003b((&param_199));
                                                                                                                                            let _e5807 = pixel_1;
                                                                                                                                            needles = mix(_e5806, 0.5f, smoothstep(0.025f, 0.12f, _e5807));
                                                                                                                                            let _e5810 = seed_2;
                                                                                                                                            side_1 = mix(-1f, 1f, step(0.5f, _e5810));
                                                                                                                                            let _e5814 = p_8[0u];
                                                                                                                                            let _e5815 = side_1;
                                                                                                                                            x_1 = (_e5814 * _e5815);
                                                                                                                                            let _e5817 = x_1;
                                                                                                                                            let _e5820 = p_8[1u];
                                                                                                                                            let _e5822 = x_1;
                                                                                                                                            a_1 = (vec2<f32>((_e5817 + 0.44f), ((_e5820 + 0.09f) + (0.18f * _e5822))) * vec2<f32>(1.65f, 2.35f));
                                                                                                                                            let _e5827 = x_1;
                                                                                                                                            let _e5830 = p_8[1u];
                                                                                                                                            let _e5832 = x_1;
                                                                                                                                            b = (vec2<f32>((_e5827 - 0.015f), ((_e5830 - 0.18f) - (0.28f * _e5832))) * vec2<f32>(1.85f, 1.88f));
                                                                                                                                            let _e5837 = x_1;
                                                                                                                                            let _e5840 = p_8[1u];
                                                                                                                                            let _e5842 = x_1;
                                                                                                                                            c_1 = (vec2<f32>((_e5837 - 0.5f), ((_e5840 + 0.13f) - (0.12f * _e5842))) * vec2<f32>(2.12f, 2.5f));
                                                                                                                                            let _e5847 = a_1;
                                                                                                                                            let _e5848 = a_1;
                                                                                                                                            let _e5850 = b;
                                                                                                                                            let _e5851 = b;
                                                                                                                                            let _e5853 = c_1;
                                                                                                                                            let _e5854 = c_1;
                                                                                                                                            outline = (1f - min(dot(_e5847, _e5848), min(dot(_e5850, _e5851), dot(_e5853, _e5854))));
                                                                                                                                            let _e5859 = outline;
                                                                                                                                            let _e5860 = clusters;
                                                                                                                                            let _e5864 = twigs;
                                                                                                                                            let _e5868 = needles;
                                                                                                                                            density = (((_e5859 + (0.69f * (_e5860 - 0.52f))) + (0.58f * (_e5864 - 0.49f))) + (0.31f * (_e5868 - 0.47f)));
                                                                                                                                            let _e5872 = density;
                                                                                                                                            let _e5873 = (_e5872 < 0.07f);
                                                                                                                                            phi_7431_ = _e5873;
                                                                                                                                            if !(_e5873) {
                                                                                                                                                let _e5875 = density;
                                                                                                                                                let _e5876 = (_e5875 < 0.44f);
                                                                                                                                                phi_7430_ = _e5876;
                                                                                                                                                if _e5876 {
                                                                                                                                                    let _e5877 = twigs;
                                                                                                                                                    let _e5878 = needles;
                                                                                                                                                    phi_7430_ = ((_e5877 + (0.28f * _e5878)) < 0.36f);
                                                                                                                                                }
                                                                                                                                                let _e5883 = phi_7430_;
                                                                                                                                                phi_7431_ = _e5883;
                                                                                                                                            }
                                                                                                                                            let _e5885 = phi_7431_;
                                                                                                                                            if _e5885 {
                                                                                                                                                discard;
                                                                                                                                            }
                                                                                                                                            let _e5887 = p_8[1u];
                                                                                                                                            let _e5888 = clusters;
                                                                                                                                            crown_2 = smoothstep(-0.68f, 0.82f, (_e5887 + (0.76f * (_e5888 - 0.51f))));
                                                                                                                                            let _e5893 = crown_2;
                                                                                                                                            let _e5895 = twigs;
                                                                                                                                            let _e5898 = needles;
                                                                                                                                            let _e5901 = seed_2;
                                                                                                                                            tips = ((((0.47f * _e5893) + (0.24f * _e5895)) + (0.15f * _e5898)) + (0.12f * _e5901));
                                                                                                                                            let _e5904 = tips;
                                                                                                                                            let _e5905 = crown_2;
                                                                                                                                            alb_1 = mix(vec3<f32>(0.013f, 0.03f, 0.023f), vec3<f32>(0.099f, 0.14f, 0.073f), vec3((_e5904 * (0.68f + (0.32f * _e5905)))));
                                                                                                                                            let _e5911 = density;
                                                                                                                                            let _e5913 = crown_2;
                                                                                                                                            interior = (smoothstep(0.2f, 0.88f, _e5911) * (1f - (0.56f * _e5913)));
                                                                                                                                            let _e5917 = crown_2;
                                                                                                                                            let _e5920 = alb_1;
                                                                                                                                            alb_1 = (_e5920 * (0.69f + (0.26f * _e5917)));
                                                                                                                                            let _e5923 = vN_1[0u];
                                                                                                                                            let _e5926 = vN_1[1u];
                                                                                                                                            let _e5929 = interior;
                                                                                                                                            let _e5933 = vN_1[2u];
                                                                                                                                            N_2 = normalize(vec3<f32>((0.7f * _e5923), ((0.41f + (0.53f * _e5926)) - (0.7f * _e5929)), (0.7f * _e5933)));
                                                                                                                                            let _e5937 = density;
                                                                                                                                            let _e5940 = crown_2;
                                                                                                                                            let _e5945 = unnamed.uPineDawn;
                                                                                                                                            trans = (((1f - smoothstep(0.19f, 0.64f, _e5937)) * (0.47f + (0.53f * _e5940))) * _e5945);
                                                                                                                                            gloss_1 = 4f;
                                                                                                                                            specK_1 = 0.012f;
                                                                                                                                        } else {
                                                                                                                                            let _e5947 = vM_1;
                                                                                                                                            if (_e5947 == 7.484375f) {
                                                                                                                                                let _e5950 = vC_1[2u];
                                                                                                                                                seed_3 = _e5950;
                                                                                                                                                let _e5951 = seed_3;
                                                                                                                                                let _e5954 = seed_3;
                                                                                                                                                let _e5958 = unnamed.uCamPos;
                                                                                                                                                let _e5960 = vW_1;
                                                                                                                                                retreat = smoothstep((1350f + (90f * _e5951)), (1690f + (70f * _e5954)), length((_e5958.xz - _e5960.xz)));
                                                                                                                                                let _e5965 = retreat;
                                                                                                                                                if (_e5965 > 0.995f) {
                                                                                                                                                    discard;
                                                                                                                                                }
                                                                                                                                                let _e5968 = vUV_1[1u];
                                                                                                                                                let _e5969 = retreat;
                                                                                                                                                height_4 = (_e5968 / (1f - (0.6f * _e5969)));
                                                                                                                                                let _e5974 = vUV_1[0u];
                                                                                                                                                let _e5977 = retreat;
                                                                                                                                                spread = (((_e5974 * 2f) - 1f) / (1f - _e5977));
                                                                                                                                                let _e5980 = height_4;
                                                                                                                                                let _e5981 = fwidth(_e5980);
                                                                                                                                                let _e5982 = spread;
                                                                                                                                                let _e5983 = fwidth(_e5982);
                                                                                                                                                aa_5 = max(_e5981, _e5983);
                                                                                                                                                let _e5985 = spread;
                                                                                                                                                let _e5986 = height_4;
                                                                                                                                                let _e5988 = seed_3;
                                                                                                                                                uv_16 = (vec2<f32>(_e5985, _e5986) + vec2((_e5988 * 23.1f)));
                                                                                                                                                let _e5992 = uv_16;
                                                                                                                                                param_200 = (_e5992 * vec2<f32>(3.4f, 4.7f));
                                                                                                                                                let _e5994 = stoneNoise_u0028_vf2_u003b((&param_200));
                                                                                                                                                bough = _e5994;
                                                                                                                                                let _e5995 = uv_16;
                                                                                                                                                let _e5997 = bough;
                                                                                                                                                param_201 = ((_e5995 * 9f) + vec2(_e5997));
                                                                                                                                                let _e6000 = stoneNoise_u0028_vf2_u003b((&param_201));
                                                                                                                                                twigs_1 = _e6000;
                                                                                                                                                let _e6001 = twigs_1;
                                                                                                                                                let _e6002 = aa_5;
                                                                                                                                                twigs_1 = mix(_e6001, 0.5f, smoothstep(0.06f, 0.2f, _e6002));
                                                                                                                                                let _e6005 = spread;
                                                                                                                                                let _e6006 = seed_3;
                                                                                                                                                let _e6009 = height_4;
                                                                                                                                                let _e6012 = height_4;
                                                                                                                                                let _e6014 = seed_3;
                                                                                                                                                leader = ((_e6005 - (((_e6006 - 0.5f) * 0.34f) * _e6009)) - (0.036f * sin(((8f * _e6012) + (11f * _e6014)))));
                                                                                                                                                let _e6020 = height_4;
                                                                                                                                                let _e6021 = leader;
                                                                                                                                                let _e6025 = seed_3;
                                                                                                                                                let _e6029 = seed_3;
                                                                                                                                                let _e6032 = bough;
                                                                                                                                                branchPhase = ((((_e6020 - (0.21f * abs(_e6021))) * (29f + (_e6025 * 11f))) + (_e6029 * 17f)) + (2.4f * _e6032));
                                                                                                                                                let _e6035 = branchPhase;
                                                                                                                                                let _e6037 = branchPhase;
                                                                                                                                                let _e6038 = fwidth(_e6037);
                                                                                                                                                branches = (sin(_e6035) * (1f - smoothstep(0.55f, 2.8f, _e6038)));
                                                                                                                                                let _e6042 = height_4;
                                                                                                                                                let _e6046 = branches;
                                                                                                                                                let _e6049 = bough;
                                                                                                                                                pointed = (clamp(((1f - _e6042) * 1.33f), 0f, 1f) * ((0.71f + (0.23f * _e6046)) + (0.34f * (_e6049 - 0.5f))));
                                                                                                                                                let _e6054 = leader;
                                                                                                                                                let _e6055 = height_4;
                                                                                                                                                crown_3 = vec2<f32>(_e6054, _e6055);
                                                                                                                                                let _e6057 = crown_3;
                                                                                                                                                let _e6058 = seed_3;
                                                                                                                                                left = (1f - length(((_e6057 - vec2<f32>(-0.33f, (0.57f + (0.09f * _e6058)))) * vec2<f32>(2.04f, 4f))));
                                                                                                                                                let _e6066 = crown_3;
                                                                                                                                                let _e6067 = bough;
                                                                                                                                                right = (1f - length(((_e6066 - vec2<f32>(0.36f, (0.53f + (0.08f * _e6067)))) * vec2<f32>(2.2f, 4.6f))));
                                                                                                                                                let _e6075 = crown_3;
                                                                                                                                                top = (1f - length(((_e6075 - vec2<f32>(0.03f, 0.71f)) * vec2<f32>(1.91f, 3.65f))));
                                                                                                                                                let _e6080 = left;
                                                                                                                                                let _e6081 = right;
                                                                                                                                                let _e6082 = top;
                                                                                                                                                let _e6085 = bough;
                                                                                                                                                let _e6089 = twigs_1;
                                                                                                                                                broad = ((max(_e6080, max(_e6081, _e6082)) + (0.48f * (_e6085 - 0.47f))) + (0.3f * (_e6089 - 0.5f)));
                                                                                                                                                let _e6093 = seed_3;
                                                                                                                                                broadleaf = smoothstep(0.61f, 0.8f, _e6093);
                                                                                                                                                let _e6095 = pointed;
                                                                                                                                                let _e6096 = leader;
                                                                                                                                                let _e6098 = broad;
                                                                                                                                                let _e6100 = broadleaf;
                                                                                                                                                let _e6102 = height_4;
                                                                                                                                                let _e6105 = twigs_1;
                                                                                                                                                radius_2 = ((mix(_e6095, (abs(_e6096) + _e6098), _e6100) * smoothstep(0.13f, 0.29f, _e6102)) + (0.12f * (_e6105 - 0.51f)));
                                                                                                                                                let _e6109 = height_4;
                                                                                                                                                trunk = (0.036f * (1f - _e6109));
                                                                                                                                                let _e6112 = leader;
                                                                                                                                                let _e6114 = trunk;
                                                                                                                                                let _e6115 = radius_2;
                                                                                                                                                if (abs(_e6112) > max(_e6114, _e6115)) {
                                                                                                                                                    discard;
                                                                                                                                                }
                                                                                                                                                let _e6118 = trunk;
                                                                                                                                                let _e6119 = trunk;
                                                                                                                                                let _e6121 = radius_2;
                                                                                                                                                needles_1 = smoothstep(_e6118, (0.13f + _e6119), _e6121);
                                                                                                                                                let _e6123 = height_4;
                                                                                                                                                let _e6125 = leader;
                                                                                                                                                let _e6131 = seed_3;
                                                                                                                                                skylight = (((0.53f * _e6123) + (0.29f * (1f - min(1f, abs(_e6125))))) + (0.18f * (_e6131 - 0.5f)));
                                                                                                                                                let _e6135 = bough;
                                                                                                                                                let _e6137 = twigs_1;
                                                                                                                                                litSpray = smoothstep(0.27f, 0.75f, ((0.51f * _e6135) + (0.49f * _e6137)));
                                                                                                                                                let _e6141 = skylight;
                                                                                                                                                let _e6144 = branches;
                                                                                                                                                let _e6147 = litSpray;
                                                                                                                                                lobe = clamp((((0.08f + (0.53f * _e6141)) + (0.14f * _e6144)) + (0.72f * (_e6147 - 0.38f))), 0f, 1f);
                                                                                                                                                let _e6152 = broadleaf;
                                                                                                                                                tips_1 = mix(vec3<f32>(0.058f, 0.092f, 0.048f), vec3<f32>(0.112f, 0.128f, 0.052f), vec3(_e6152));
                                                                                                                                                let _e6155 = broadleaf;
                                                                                                                                                deepLeaf = mix(vec3<f32>(0.008f, 0.024f, 0.016f), vec3<f32>(0.012f, 0.028f, 0.014f), vec3(_e6155));
                                                                                                                                                let _e6158 = deepLeaf;
                                                                                                                                                let _e6159 = tips_1;
                                                                                                                                                let _e6160 = lobe;
                                                                                                                                                let _e6163 = needles_1;
                                                                                                                                                let _e6166 = seed_3;
                                                                                                                                                alb_1 = (mix(vec3<f32>(0.064f, 0.051f, 0.036f), mix(_e6158, _e6159, vec3(_e6160)), vec3(_e6163)) * (0.76f + (0.28f * _e6166)));
                                                                                                                                                let _e6170 = vN_1;
                                                                                                                                                N_2 = normalize((_e6170 + vec3<f32>(0f, 0.26f, 0f)));
                                                                                                                                                let _e6173 = lobe;
                                                                                                                                                let _e6175 = needles_1;
                                                                                                                                                trans = ((0.14f * _e6173) * _e6175);
                                                                                                                                                gloss_1 = 4f;
                                                                                                                                                specK_1 = 0.005f;
                                                                                                                                            } else {
                                                                                                                                                let _e6177 = vM_1;
                                                                                                                                                if (_e6177 == 7.46875f) {
                                                                                                                                                    let _e6179 = vUV_1;
                                                                                                                                                    p_9 = ((_e6179 * 2f) - vec2(1f));
                                                                                                                                                    let _e6184 = vC_1[2u];
                                                                                                                                                    seed_4 = _e6184;
                                                                                                                                                    let _e6186 = p_9[0u];
                                                                                                                                                    let _e6187 = fwidth(_e6186);
                                                                                                                                                    let _e6189 = p_9[1u];
                                                                                                                                                    let _e6190 = fwidth(_e6189);
                                                                                                                                                    aa_6 = max(_e6187, _e6190);
                                                                                                                                                    let _e6192 = p_9;
                                                                                                                                                    let _e6193 = seed_4;
                                                                                                                                                    uv_17 = (_e6192 + vec2((_e6193 * 21.72f)));
                                                                                                                                                    let _e6197 = uv_17;
                                                                                                                                                    param_202 = (_e6197 * 3.7f);
                                                                                                                                                    let _e6199 = stoneNoise_u0028_vf2_u003b((&param_202));
                                                                                                                                                    cluster = _e6199;
                                                                                                                                                    let _e6200 = uv_17;
                                                                                                                                                    let _e6202 = cluster;
                                                                                                                                                    param_203 = ((_e6200 * 11f) + vec2((_e6202 * 1.4f)));
                                                                                                                                                    let _e6206 = stoneNoise_u0028_vf2_u003b((&param_203));
                                                                                                                                                    leaf = _e6206;
                                                                                                                                                    let _e6207 = leaf;
                                                                                                                                                    let _e6208 = aa_6;
                                                                                                                                                    leaf = mix(_e6207, 0.5f, smoothstep(0.038f, 0.16f, _e6208));
                                                                                                                                                    let _e6211 = p_9;
                                                                                                                                                    let _e6212 = seed_4;
                                                                                                                                                    s0_ = ((_e6211 - vec2<f32>(-0.52f, (0.03f + (0.21f * _e6212)))) * vec2<f32>(1.94f, 1.65f));
                                                                                                                                                    let _e6218 = p_9;
                                                                                                                                                    let _e6219 = seed_4;
                                                                                                                                                    s1_ = ((_e6218 - vec2<f32>(0.02f, (-0.2f + (0.26f * _e6219)))) * vec2<f32>(1.78f, 1.4f));
                                                                                                                                                    let _e6225 = p_9;
                                                                                                                                                    let _e6226 = seed_4;
                                                                                                                                                    s2_ = ((_e6225 - vec2<f32>(0.52f, (0.24f - (0.26f * _e6226)))) * vec2<f32>(2.02f, 1.79f));
                                                                                                                                                    let _e6232 = s0_;
                                                                                                                                                    let _e6233 = s0_;
                                                                                                                                                    let _e6235 = s1_;
                                                                                                                                                    let _e6236 = s1_;
                                                                                                                                                    let _e6238 = s2_;
                                                                                                                                                    let _e6239 = s2_;
                                                                                                                                                    profile = (1f - min(dot(_e6232, _e6233), min(dot(_e6235, _e6236), dot(_e6238, _e6239))));
                                                                                                                                                    let _e6244 = profile;
                                                                                                                                                    let _e6245 = cluster;
                                                                                                                                                    let _e6249 = leaf;
                                                                                                                                                    silhouette = ((_e6244 + (0.83f * (_e6245 - 0.49f))) + (0.61f * (_e6249 - 0.5f)));
                                                                                                                                                    let _e6253 = silhouette;
                                                                                                                                                    let _e6254 = (_e6253 < 0.065f);
                                                                                                                                                    phi_7912_ = _e6254;
                                                                                                                                                    if !(_e6254) {
                                                                                                                                                        let _e6256 = silhouette;
                                                                                                                                                        let _e6257 = (_e6256 < 0.6f);
                                                                                                                                                        phi_7911_ = _e6257;
                                                                                                                                                        if _e6257 {
                                                                                                                                                            let _e6258 = leaf;
                                                                                                                                                            let _e6259 = cluster;
                                                                                                                                                            phi_7911_ = ((_e6258 + (0.31f * _e6259)) < 0.4f);
                                                                                                                                                        }
                                                                                                                                                        let _e6264 = phi_7911_;
                                                                                                                                                        phi_7912_ = _e6264;
                                                                                                                                                    }
                                                                                                                                                    let _e6266 = phi_7912_;
                                                                                                                                                    if _e6266 {
                                                                                                                                                        discard;
                                                                                                                                                    }
                                                                                                                                                    let _e6268 = p_9[1u];
                                                                                                                                                    let _e6269 = cluster;
                                                                                                                                                    top_1 = smoothstep(-0.64f, 0.84f, (_e6268 + (0.69f * (_e6269 - 0.53f))));
                                                                                                                                                    let _e6274 = seed_4;
                                                                                                                                                    shade_1 = mix(vec3<f32>(0.011f, 0.028f, 0.018f), vec3<f32>(0.034f, 0.035f, 0.018f), vec3(smoothstep(0.43f, 0.91f, _e6274)));
                                                                                                                                                    let _e6278 = seed_4;
                                                                                                                                                    tips_2 = mix(vec3<f32>(0.074f, 0.128f, 0.054f), vec3<f32>(0.155f, 0.146f, 0.06f), vec3(smoothstep(0.29f, 0.96f, _e6278)));
                                                                                                                                                    let _e6282 = shade_1;
                                                                                                                                                    let _e6283 = tips_2;
                                                                                                                                                    let _e6284 = top_1;
                                                                                                                                                    let _e6285 = leaf;
                                                                                                                                                    let _e6291 = cluster;
                                                                                                                                                    alb_1 = (mix(_e6282, _e6283, vec3((_e6284 * (0.39f + (0.58f * _e6285))))) * (0.76f + (0.43f * _e6291)));
                                                                                                                                                    let _e6295 = vN_1;
                                                                                                                                                    N_2 = normalize((vec3<f32>(0f, 0.46f, 0f) + (_e6295 * 0.88f)));
                                                                                                                                                    let _e6299 = top_1;
                                                                                                                                                    trans = (0.15f * _e6299);
                                                                                                                                                    gloss_1 = 4f;
                                                                                                                                                    specK_1 = 0.009f;
                                                                                                                                                } else {
                                                                                                                                                    let _e6301 = vM_1;
                                                                                                                                                    if (_e6301 == 7.4375f) {
                                                                                                                                                        let _e6303 = vUV_1;
                                                                                                                                                        p_10 = ((_e6303 * 2f) - vec2(1f));
                                                                                                                                                        let _e6307 = p_10;
                                                                                                                                                        let _e6309 = vC_1[2u];
                                                                                                                                                        uv_18 = (_e6307 + vec2((_e6309 * 21.72f)));
                                                                                                                                                        let _e6313 = uv_18;
                                                                                                                                                        param_204 = (_e6313 * 3.45f);
                                                                                                                                                        let _e6315 = stoneNoise_u0028_vf2_u003b((&param_204));
                                                                                                                                                        bough_1 = _e6315;
                                                                                                                                                        let _e6316 = uv_18;
                                                                                                                                                        let _e6318 = bough_1;
                                                                                                                                                        param_205 = ((_e6316 * 8.2f) + vec2(_e6318));
                                                                                                                                                        let _e6321 = stoneNoise_u0028_vf2_u003b((&param_205));
                                                                                                                                                        sprays = _e6321;
                                                                                                                                                        let _e6323 = p_10[0u];
                                                                                                                                                        let _e6324 = fwidth(_e6323);
                                                                                                                                                        let _e6326 = p_10[1u];
                                                                                                                                                        let _e6327 = fwidth(_e6326);
                                                                                                                                                        footprint = max(_e6324, _e6327);
                                                                                                                                                        let _e6329 = sprays;
                                                                                                                                                        let _e6330 = footprint;
                                                                                                                                                        sprays = mix(_e6329, 0.5f, smoothstep(0.045f, 0.16f, _e6330));
                                                                                                                                                        let _e6333 = p_10;
                                                                                                                                                        let _e6335 = vC_1[2u];
                                                                                                                                                        left_1 = ((_e6333 - vec2<f32>(-0.42f, (0.16f - (0.22f * _e6335)))) * vec2<f32>(1.79f, 1.39f));
                                                                                                                                                        let _e6341 = p_10;
                                                                                                                                                        let _e6343 = vC_1[2u];
                                                                                                                                                        right_1 = ((_e6341 - vec2<f32>(0.35f, (0.2f * _e6343))) * vec2<f32>(1.57f, 1.21f));
                                                                                                                                                        let _e6348 = left_1;
                                                                                                                                                        let _e6349 = left_1;
                                                                                                                                                        let _e6351 = right_1;
                                                                                                                                                        let _e6352 = right_1;
                                                                                                                                                        let _e6356 = bough_1;
                                                                                                                                                        let _e6360 = sprays;
                                                                                                                                                        outline_1 = (((1f - min(dot(_e6348, _e6349), dot(_e6351, _e6352))) + (0.85f * (_e6356 - 0.51f))) + (0.64f * (_e6360 - 0.5f)));
                                                                                                                                                        let _e6364 = outline_1;
                                                                                                                                                        let _e6365 = (_e6364 < 0.09f);
                                                                                                                                                        phi_8056_ = _e6365;
                                                                                                                                                        if !(_e6365) {
                                                                                                                                                            let _e6367 = outline_1;
                                                                                                                                                            let _e6368 = (_e6367 < 0.58f);
                                                                                                                                                            phi_8055_ = _e6368;
                                                                                                                                                            if _e6368 {
                                                                                                                                                                let _e6369 = sprays;
                                                                                                                                                                let _e6370 = bough_1;
                                                                                                                                                                phi_8055_ = ((_e6369 + (0.2f * _e6370)) < 0.37f);
                                                                                                                                                            }
                                                                                                                                                            let _e6375 = phi_8055_;
                                                                                                                                                            phi_8056_ = _e6375;
                                                                                                                                                        }
                                                                                                                                                        let _e6377 = phi_8056_;
                                                                                                                                                        if _e6377 {
                                                                                                                                                            discard;
                                                                                                                                                        }
                                                                                                                                                        let _e6379 = p_10[1u];
                                                                                                                                                        let _e6380 = bough_1;
                                                                                                                                                        let _e6385 = sprays;
                                                                                                                                                        sunlit = (smoothstep(-0.89f, 0.82f, (_e6379 + (0.78f * (_e6380 - 0.49f)))) * (0.38f + (0.55f * _e6385)));
                                                                                                                                                        let _e6389 = uv_18;
                                                                                                                                                        let _e6391 = bough_1;
                                                                                                                                                        let _e6393 = sprays;
                                                                                                                                                        param_206 = ((_e6389 * vec2<f32>(22f, 27f)) + vec2<f32>((1.3f * _e6391), (0.75f * _e6393)));
                                                                                                                                                        let _e6397 = stoneNoise_u0028_vf2_u003b((&param_206));
                                                                                                                                                        leaflets = _e6397;
                                                                                                                                                        let _e6398 = leaflets;
                                                                                                                                                        let _e6401 = footprint;
                                                                                                                                                        let _e6405 = sunlit;
                                                                                                                                                        sunlit = (_e6405 + ((0.18f * (_e6398 - 0.5f)) * (1f - smoothstep(0.025f, 0.085f, _e6401))));
                                                                                                                                                        let _e6408 = vC_1[2u];
                                                                                                                                                        shade_2 = mix(vec3<f32>(0.011f, 0.029f, 0.024f), vec3<f32>(0.024f, 0.039f, 0.019f), vec3(_e6408));
                                                                                                                                                        let _e6412 = vC_1[2u];
                                                                                                                                                        tips_3 = mix(vec3<f32>(0.077f, 0.13f, 0.058f), vec3<f32>(0.134f, 0.161f, 0.066f), vec3(_e6412));
                                                                                                                                                        let _e6415 = shade_2;
                                                                                                                                                        let _e6416 = tips_3;
                                                                                                                                                        let _e6417 = sunlit;
                                                                                                                                                        let _e6420 = bough_1;
                                                                                                                                                        alb_1 = (mix(_e6415, _e6416, vec3(_e6417)) * (0.78f + (0.34f * _e6420)));
                                                                                                                                                        let _e6424 = vN_1;
                                                                                                                                                        N_2 = normalize((vec3<f32>(0f, 0.47f, 0f) + (_e6424 * 0.83f)));
                                                                                                                                                        let _e6428 = sunlit;
                                                                                                                                                        let _e6430 = outline_1;
                                                                                                                                                        trans = ((0.075f * _e6428) * (1f - smoothstep(0.18f, 0.65f, _e6430)));
                                                                                                                                                        gloss_1 = 5f;
                                                                                                                                                        specK_1 = 0.01f;
                                                                                                                                                    } else {
                                                                                                                                                        let _e6434 = vM_1;
                                                                                                                                                        if (_e6434 == 8.4375f) {
                                                                                                                                                            let _e6436 = vUV_1;
                                                                                                                                                            let _e6439 = vW_1[1u];
                                                                                                                                                            let _e6441 = vUV_1[1u];
                                                                                                                                                            face_3 = vec2<f32>(dot(_e6436, vec2<f32>(0.91f, 0.414f)), (_e6439 - (0.28f * _e6441)));
                                                                                                                                                            let _e6445 = face_3;
                                                                                                                                                            param_207 = (_e6445 * vec2<f32>(0.27f, 0.61f));
                                                                                                                                                            let _e6447 = stoneNoise_u0028_vf2_u003b((&param_207));
                                                                                                                                                            split_4 = _e6447;
                                                                                                                                                            let _e6448 = face_3;
                                                                                                                                                            let _e6450 = split_4;
                                                                                                                                                            param_208 = ((_e6448 * vec2<f32>(0.64f, 0.25f)) + vec2((0.88f * _e6450)));
                                                                                                                                                            let _e6454 = stoneNoise_u0028_vf2_u003b((&param_208));
                                                                                                                                                            stain = _e6454;
                                                                                                                                                            let _e6456 = face_3[0u];
                                                                                                                                                            let _e6458 = face_3[0u];
                                                                                                                                                            let _e6461 = face_3[1u];
                                                                                                                                                            let _e6463 = split_4;
                                                                                                                                                            folia = vec2<f32>(_e6456, (((0.32f * _e6458) + _e6461) + (0.51f * _e6463)));
                                                                                                                                                            let _e6467 = folia;
                                                                                                                                                            param_209 = (_e6467 * vec2<f32>(1.3f, 6.2f));
                                                                                                                                                            let _e6469 = stoneNoise_u0028_vf2_u003b((&param_209));
                                                                                                                                                            bed_1 = _e6469;
                                                                                                                                                            let _e6470 = face_3;
                                                                                                                                                            let _e6472 = split_4;
                                                                                                                                                            param_210 = ((_e6470 * 8.7f) + vec2((2.1f * _e6472)));
                                                                                                                                                            let _e6476 = stoneNoise_u0028_vf2_u003b((&param_210));
                                                                                                                                                            grit_1 = _e6476;
                                                                                                                                                            let _e6477 = bed_1;
                                                                                                                                                            seam_3 = (1f - smoothstep(0.025f, 0.17f, abs((_e6477 - 0.53f))));
                                                                                                                                                            let _e6483 = folia[1u];
                                                                                                                                                            let _e6484 = fwidth(_e6483);
                                                                                                                                                            resolve_1 = (1f - smoothstep(0.11f, 0.36f, _e6484));
                                                                                                                                                            let _e6487 = grit_1;
                                                                                                                                                            let _e6489 = resolve_1;
                                                                                                                                                            pores_3 = (smoothstep(0.62f, 0.87f, _e6487) * _e6489);
                                                                                                                                                            let _e6492 = face_3[0u];
                                                                                                                                                            let _e6494 = face_3[1u];
                                                                                                                                                            let _e6498 = face_3[1u];
                                                                                                                                                            let _e6500 = face_3[0u];
                                                                                                                                                            cleavage = vec2<f32>((_e6492 - (0.23f * _e6494)), (_e6498 + (0.49f * _e6500)));
                                                                                                                                                            let _e6504 = cleavage;
                                                                                                                                                            let _e6506 = split_4;
                                                                                                                                                            param_211 = ((_e6504 * vec2<f32>(1.37f, 0.21f)) + vec2((0.39f * _e6506)));
                                                                                                                                                            let _e6510 = stoneNoise_u0028_vf2_u003b((&param_211));
                                                                                                                                                            fault_1 = _e6510;
                                                                                                                                                            let _e6511 = fault_1;
                                                                                                                                                            vein = (1f - smoothstep(0.017f, 0.075f, abs((_e6511 - 0.48f))));
                                                                                                                                                            let _e6516 = cleavage;
                                                                                                                                                            let _e6518 = stain;
                                                                                                                                                            param_212 = ((_e6516 * vec2<f32>(4.4f, 1.95f)) + vec2((0.75f * _e6518)));
                                                                                                                                                            let _e6522 = stoneNoise_u0028_vf2_u003b((&param_212));
                                                                                                                                                            chips_1 = _e6522;
                                                                                                                                                            let _e6523 = vein;
                                                                                                                                                            let _e6524 = chips_1;
                                                                                                                                                            let _e6527 = resolve_1;
                                                                                                                                                            salt_2 = ((_e6523 * smoothstep(0.47f, 0.72f, _e6524)) * (0.35f + (0.65f * _e6527)));
                                                                                                                                                            let _e6531 = face_3;
                                                                                                                                                            let _e6533 = split_4;
                                                                                                                                                            param_213 = ((_e6531 * vec2<f32>(2.05f, 0.36f)) + vec2(_e6533));
                                                                                                                                                            let _e6536 = stoneNoise_u0028_vf2_u003b((&param_213));
                                                                                                                                                            streak_2 = smoothstep(0.39f, 0.82f, _e6536);
                                                                                                                                                            let _e6538 = split_4;
                                                                                                                                                            let _e6540 = bed_1;
                                                                                                                                                            let _e6543 = grit_1;
                                                                                                                                                            let _e6546 = seam_3;
                                                                                                                                                            let _e6548 = resolve_1;
                                                                                                                                                            let _e6551 = vein;
                                                                                                                                                            let _e6554 = chips_1;
                                                                                                                                                            relief_3 = ((((((0.055f * _e6538) + (0.042f * _e6540)) + (0.013f * _e6543)) - ((0.022f * _e6546) * _e6548)) - (0.061f * _e6551)) + (0.033f * _e6554));
                                                                                                                                                            let _e6557 = vW_1;
                                                                                                                                                            let _e6558 = dpdx(_e6557);
                                                                                                                                                            dx_3 = _e6558;
                                                                                                                                                            let _e6559 = vW_1;
                                                                                                                                                            let _e6560 = dpdy(_e6559);
                                                                                                                                                            dy_3 = _e6560;
                                                                                                                                                            let _e6561 = dy_3;
                                                                                                                                                            let _e6562 = N_2;
                                                                                                                                                            tx_3 = cross(_e6561, _e6562);
                                                                                                                                                            let _e6564 = N_2;
                                                                                                                                                            let _e6565 = dx_3;
                                                                                                                                                            ty_3 = cross(_e6564, _e6565);
                                                                                                                                                            let _e6567 = dx_3;
                                                                                                                                                            let _e6568 = tx_3;
                                                                                                                                                            det_4 = dot(_e6567, _e6568);
                                                                                                                                                            let _e6570 = det_4;
                                                                                                                                                            let _e6572 = relief_3;
                                                                                                                                                            let _e6573 = dpdx(_e6572);
                                                                                                                                                            let _e6574 = tx_3;
                                                                                                                                                            let _e6576 = relief_3;
                                                                                                                                                            let _e6577 = dpdy(_e6576);
                                                                                                                                                            let _e6578 = ty_3;
                                                                                                                                                            let _e6582 = det_4;
                                                                                                                                                            slope_3 = ((((_e6574 * _e6573) + (_e6578 * _e6577)) * sign(_e6570)) / vec3(max(0.00001f, abs(_e6582))));
                                                                                                                                                            let _e6587 = N_2;
                                                                                                                                                            let _e6588 = slope_3;
                                                                                                                                                            let _e6590 = slope_3;
                                                                                                                                                            N_2 = normalize((_e6587 - ((_e6588 * 0.78f) / vec3((1f + (0.75f * length(_e6590)))))));
                                                                                                                                                            let _e6598 = vUV_1;
                                                                                                                                                            param_214 = _e6598;
                                                                                                                                                            let _e6600 = vW_1[1u];
                                                                                                                                                            param_215 = _e6600;
                                                                                                                                                            let _e6602 = N_2[1u];
                                                                                                                                                            param_216 = _e6602;
                                                                                                                                                            let _e6603 = split_4;
                                                                                                                                                            param_217 = _e6603;
                                                                                                                                                            let _e6604 = wetLedge_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b((&param_214), (&param_215), (&param_216), (&param_217));
                                                                                                                                                            tide = _e6604;
                                                                                                                                                            let _e6605 = stain;
                                                                                                                                                            let _e6606 = bed_1;
                                                                                                                                                            rind = smoothstep(0.46f, 0.75f, (_e6605 + (0.12f * _e6606)));
                                                                                                                                                            let _e6610 = grit_1;
                                                                                                                                                            let _e6613 = stain;
                                                                                                                                                            let _e6616 = seam_3;
                                                                                                                                                            let _e6618 = resolve_1;
                                                                                                                                                            let _e6621 = pores_3;
                                                                                                                                                            let _e6625 = alb_1;
                                                                                                                                                            alb_1 = (_e6625 * (vec3<f32>(0.88f, 0.94f, 0.91f) * ((((0.54f + (0.58f * _e6610)) + (0.33f * _e6613)) - ((0.21f * _e6616) * _e6618)) - (0.26f * _e6621))));
                                                                                                                                                            let _e6627 = alb_1;
                                                                                                                                                            let _e6628 = alb_1;
                                                                                                                                                            let _e6630 = rind;
                                                                                                                                                            alb_1 = mix(_e6627, (_e6628 * vec3<f32>(1.12f, 1.04f, 0.94f)), vec3(_e6630));
                                                                                                                                                            let _e6633 = streak_2;
                                                                                                                                                            let _e6636 = chips_1;
                                                                                                                                                            let _e6639 = alb_1;
                                                                                                                                                            alb_1 = (_e6639 * ((0.72f + (0.31f * _e6633)) + (0.27f * _e6636)));
                                                                                                                                                            let _e6641 = salt_2;
                                                                                                                                                            let _e6643 = grit_1;
                                                                                                                                                            let _e6647 = alb_1;
                                                                                                                                                            alb_1 = (_e6647 + ((vec3<f32>(0.072f, 0.074f, 0.067f) * _e6641) * (0.4f + (0.6f * _e6643))));
                                                                                                                                                            let _e6650 = vW_1[1u];
                                                                                                                                                            let _e6651 = stain;
                                                                                                                                                            let _e6656 = face_3;
                                                                                                                                                            let _e6658 = split_4;
                                                                                                                                                            param_218 = ((_e6656 * 1.48f) + vec2((0.7f * _e6658)));
                                                                                                                                                            let _e6662 = stoneNoise_u0028_vf2_u003b((&param_218));
                                                                                                                                                            shellBand = ((1f - smoothstep(1.8f, 5.2f, (_e6650 + (0.61f * _e6651)))) * smoothstep(0.46f, 0.72f, _e6662));
                                                                                                                                                            let _e6665 = shellBand;
                                                                                                                                                            let _e6667 = grit_1;
                                                                                                                                                            let _e6670 = alb_1;
                                                                                                                                                            alb_1 = (_e6670 + ((vec3<f32>(0.101f, 0.074f, 0.037f) * _e6665) * smoothstep(0.58f, 0.85f, _e6667)));
                                                                                                                                                            let _e6672 = tide;
                                                                                                                                                            let _e6675 = alb_1;
                                                                                                                                                            alb_1 = (_e6675 * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(0.36f, 0.44f, 0.39f), vec3(_e6672)));
                                                                                                                                                            let _e6679 = unnamed.uSunDir[0u];
                                                                                                                                                            let _e6682 = unnamed.uSunDir[2u];
                                                                                                                                                            opening = normalize(vec3<f32>(_e6679, 0.46f, (_e6682 + 0.42f)));
                                                                                                                                                            let _e6686 = N_2;
                                                                                                                                                            let _e6687 = opening;
                                                                                                                                                            raking = max(0f, dot(_e6686, _e6687));
                                                                                                                                                            let _e6690 = N_2;
                                                                                                                                                            param_219 = _e6690;
                                                                                                                                                            let _e6691 = V_2;
                                                                                                                                                            param_220 = _e6691;
                                                                                                                                                            let _e6692 = tide;
                                                                                                                                                            param_221 = _e6692;
                                                                                                                                                            let _e6693 = ledgeSky_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_219), (&param_220), (&param_221));
                                                                                                                                                            let _e6695 = alb_1;
                                                                                                                                                            let _e6697 = unnamed.uAmbTop;
                                                                                                                                                            let _e6699 = unnamed.uFogCol;
                                                                                                                                                            let _e6703 = raking;
                                                                                                                                                            emit = ((_e6693 * 0.57f) + (((_e6695 * (_e6697 + _e6699)) * vec3<f32>(0.86f, 0.91f, 1.13f)) * (0.26f + (1.2f * _e6703))));
                                                                                                                                                            let _e6708 = tide;
                                                                                                                                                            gloss_1 = mix(5f, 31f, _e6708);
                                                                                                                                                            let _e6710 = tide;
                                                                                                                                                            specK_1 = mix(0.004f, 0.044f, _e6710);
                                                                                                                                                            let _e6712 = tide;
                                                                                                                                                            envK = mix(0.15f, 1f, _e6712);
                                                                                                                                                        } else {
                                                                                                                                                            let _e6714 = vM_1;
                                                                                                                                                            let _e6715 = (_e6714 > 7.5f);
                                                                                                                                                            phi_8487_ = _e6715;
                                                                                                                                                            if _e6715 {
                                                                                                                                                                let _e6716 = vM_1;
                                                                                                                                                                phi_8487_ = (_e6716 < 8.5f);
                                                                                                                                                            }
                                                                                                                                                            let _e6719 = phi_8487_;
                                                                                                                                                            if _e6719 {
                                                                                                                                                                let _e6720 = vUV_1;
                                                                                                                                                                let _e6723 = vW_1[1u];
                                                                                                                                                                let _e6724 = vUV_1;
                                                                                                                                                                uv_19 = vec2<f32>(dot(_e6720, vec2<f32>(0.87f, 0.49f)), (_e6723 + (0.29f * dot(_e6724, vec2<f32>(-0.49f, 0.87f)))));
                                                                                                                                                                let _e6729 = uv_19;
                                                                                                                                                                param_222 = (_e6729 * 0.36f);
                                                                                                                                                                let _e6731 = stoneNoise_u0028_vf2_u003b((&param_222));
                                                                                                                                                                erosion = _e6731;
                                                                                                                                                                let _e6732 = uv_19;
                                                                                                                                                                let _e6734 = erosion;
                                                                                                                                                                param_223 = ((_e6732 * 1.63f) + vec2((1.2f * _e6734)));
                                                                                                                                                                let _e6738 = stoneNoise_u0028_vf2_u003b((&param_223));
                                                                                                                                                                chip = _e6738;
                                                                                                                                                                let _e6739 = vM_1;
                                                                                                                                                                if (_e6739 == 8.375f) {
                                                                                                                                                                    let _e6742 = vC_1[0u];
                                                                                                                                                                    alb_1 = (vec3<f32>(0.56f, 0.53f, 0.426f) * _e6742);
                                                                                                                                                                    let _e6745 = vC_1[1u];
                                                                                                                                                                    vaultShade = _e6745;
                                                                                                                                                                    let _e6747 = vC_1[2u];
                                                                                                                                                                    axis = (vec2<f32>(0.470626f, 0.882333f) * _e6747);
                                                                                                                                                                    let _e6750 = unnamed.uSunDir;
                                                                                                                                                                    let _e6752 = axis;
                                                                                                                                                                    let _e6755 = unnamed.uMoonDir;
                                                                                                                                                                    let _e6757 = axis;
                                                                                                                                                                    let _e6762 = unnamed.uSunDir[1u];
                                                                                                                                                                    let _e6765 = unnamed.uMoonDir[1u];
                                                                                                                                                                    mouth = (vec2<f32>(dot(_e6750.xz, _e6752), dot(_e6755.xz, _e6757)) - (vec2<f32>(_e6762, _e6765) * 0.8f));
                                                                                                                                                                    let _e6769 = mouth;
                                                                                                                                                                    let _e6773 = vaultShade;
                                                                                                                                                                    vaultLight = mix(vec2<f32>(1f, 1f), smoothstep(vec2(0.03f), vec2(0.74f), _e6769), vec2(_e6773));
                                                                                                                                                                }
                                                                                                                                                                let _e6776 = erosion;
                                                                                                                                                                let _e6778 = chip;
                                                                                                                                                                relief_4 = ((0.17f * _e6776) + (0.09f * _e6778));
                                                                                                                                                                let _e6781 = vM_1;
                                                                                                                                                                if (_e6781 > 8.1f) {
                                                                                                                                                                    let _e6783 = vUV_1;
                                                                                                                                                                    param_224 = _e6783;
                                                                                                                                                                    let _e6785 = vW_1[1u];
                                                                                                                                                                    param_225 = _e6785;
                                                                                                                                                                    let _e6786 = N_2;
                                                                                                                                                                    param_226 = _e6786;
                                                                                                                                                                    let _e6787 = alb_1;
                                                                                                                                                                    param_227 = _e6787;
                                                                                                                                                                    let _e6788 = limestoneBeds_u0028_vf2_u003b_f1_u003b_vf3_u003b_vf3_u003b((&param_224), (&param_225), (&param_226), (&param_227));
                                                                                                                                                                    let _e6789 = param_227;
                                                                                                                                                                    alb_1 = _e6789;
                                                                                                                                                                    let _e6790 = relief_4;
                                                                                                                                                                    relief_4 = (_e6790 + _e6788);
                                                                                                                                                                }
                                                                                                                                                                let _e6792 = vM_1;
                                                                                                                                                                if (_e6792 == 8.3125f) {
                                                                                                                                                                    let _e6794 = relief_4;
                                                                                                                                                                    relief_4 = (_e6794 * 0.03f);
                                                                                                                                                                }
                                                                                                                                                                let _e6796 = vM_1;
                                                                                                                                                                if (_e6796 == 8.09375f) {
                                                                                                                                                                    let _e6798 = vUV_1;
                                                                                                                                                                    let _e6800 = erosion;
                                                                                                                                                                    param_228 = ((_e6798 * 0.089f) + vec2((0.54f * _e6800)));
                                                                                                                                                                    let _e6804 = stoneNoise_u0028_vf2_u003b((&param_228));
                                                                                                                                                                    block = _e6804;
                                                                                                                                                                    let _e6806 = vW_1[1u];
                                                                                                                                                                    let _e6808 = vUV_1;
                                                                                                                                                                    let _e6811 = block;
                                                                                                                                                                    bed_2 = (((0.37f * _e6806) + dot(_e6808, vec2<f32>(0.087f, -0.053f))) + (0.63f * _e6811));
                                                                                                                                                                    let _e6814 = bed_2;
                                                                                                                                                                    rim_3 = abs((fract(_e6814) - 0.46f));
                                                                                                                                                                    let _e6818 = bed_2;
                                                                                                                                                                    let _e6819 = fwidth(_e6818);
                                                                                                                                                                    let _e6821 = rim_3;
                                                                                                                                                                    let _e6824 = block;
                                                                                                                                                                    joint = ((1f - smoothstep(0.018f, (0.105f + _e6819), _e6821)) * smoothstep(0.31f, 0.68f, _e6824));
                                                                                                                                                                    let _e6827 = block;
                                                                                                                                                                    let _e6829 = chip;
                                                                                                                                                                    let _e6832 = erosion;
                                                                                                                                                                    let _e6838 = joint;
                                                                                                                                                                    let _e6842 = alb_1;
                                                                                                                                                                    alb_1 = (_e6842 * (mix(vec3<f32>(0.44f, 0.45f, 0.42f), vec3<f32>(0.92f, 0.79f, 0.61f), vec3(smoothstep(0.21f, 0.76f, (((0.52f * _e6827) + (0.32f * _e6829)) + (0.16f * _e6832))))) * (1f - (0.36f * _e6838))));
                                                                                                                                                                    let _e6844 = block;
                                                                                                                                                                    let _e6846 = chip;
                                                                                                                                                                    let _e6849 = joint;
                                                                                                                                                                    relief_4 = (((0.17f * _e6844) + (0.061f * _e6846)) - (0.065f * _e6849));
                                                                                                                                                                }
                                                                                                                                                                let _e6852 = vM_1;
                                                                                                                                                                if (_e6852 == 8.0625f) {
                                                                                                                                                                    let _e6855 = uv_19[0u];
                                                                                                                                                                    let _e6858 = uv_19[1u];
                                                                                                                                                                    let _e6860 = erosion;
                                                                                                                                                                    bed_3 = vec2<f32>((_e6855 * 0.89f), ((_e6858 * 3.7f) + (0.9f * _e6860)));
                                                                                                                                                                    let _e6864 = bed_3;
                                                                                                                                                                    param_229 = _e6864;
                                                                                                                                                                    let _e6865 = stoneNoise_u0028_vf2_u003b((&param_229));
                                                                                                                                                                    fissure = abs((_e6865 - 0.48f));
                                                                                                                                                                    let _e6868 = fissure;
                                                                                                                                                                    let _e6869 = fwidth(_e6868);
                                                                                                                                                                    let _e6871 = fissure;
                                                                                                                                                                    let _e6874 = chip;
                                                                                                                                                                    seam_4 = ((1f - smoothstep(0.018f, (0.073f + _e6869), _e6871)) * smoothstep(0.39f, 0.63f, _e6874));
                                                                                                                                                                    let _e6877 = uv_19;
                                                                                                                                                                    let _e6879 = chip;
                                                                                                                                                                    param_230 = ((_e6877 * 8.4f) + vec2((2f * _e6879)));
                                                                                                                                                                    let _e6883 = stoneNoise_u0028_vf2_u003b((&param_230));
                                                                                                                                                                    grain_7 = _e6883;
                                                                                                                                                                    let _e6884 = grain_7;
                                                                                                                                                                    let _e6887 = seam_4;
                                                                                                                                                                    let _e6890 = alb_1;
                                                                                                                                                                    alb_1 = (_e6890 * ((0.85f + (0.26f * _e6884)) - (0.28f * _e6887)));
                                                                                                                                                                    let _e6892 = grain_7;
                                                                                                                                                                    let _e6894 = seam_4;
                                                                                                                                                                    let _e6897 = relief_4;
                                                                                                                                                                    relief_4 = (_e6897 + ((0.028f * _e6892) - (0.055f * _e6894)));
                                                                                                                                                                }
                                                                                                                                                                let _e6899 = vW_1;
                                                                                                                                                                let _e6900 = dpdx(_e6899);
                                                                                                                                                                dx_4 = _e6900;
                                                                                                                                                                let _e6901 = vW_1;
                                                                                                                                                                let _e6902 = dpdy(_e6901);
                                                                                                                                                                dy_4 = _e6902;
                                                                                                                                                                let _e6903 = dy_4;
                                                                                                                                                                let _e6904 = N_2;
                                                                                                                                                                tx_4 = cross(_e6903, _e6904);
                                                                                                                                                                let _e6906 = N_2;
                                                                                                                                                                let _e6907 = dx_4;
                                                                                                                                                                ty_4 = cross(_e6906, _e6907);
                                                                                                                                                                let _e6909 = dx_4;
                                                                                                                                                                let _e6910 = tx_4;
                                                                                                                                                                det_5 = dot(_e6909, _e6910);
                                                                                                                                                                let _e6912 = det_5;
                                                                                                                                                                let _e6914 = relief_4;
                                                                                                                                                                let _e6915 = dpdx(_e6914);
                                                                                                                                                                let _e6916 = tx_4;
                                                                                                                                                                let _e6918 = relief_4;
                                                                                                                                                                let _e6919 = dpdy(_e6918);
                                                                                                                                                                let _e6920 = ty_4;
                                                                                                                                                                let _e6924 = det_5;
                                                                                                                                                                slope_4 = ((((_e6916 * _e6915) + (_e6920 * _e6919)) * sign(_e6912)) / vec3(max(0.00001f, abs(_e6924))));
                                                                                                                                                                let _e6929 = N_2;
                                                                                                                                                                let _e6930 = slope_4;
                                                                                                                                                                let _e6931 = slope_4;
                                                                                                                                                                N_2 = normalize((_e6929 - (_e6930 / vec3((1f + (0.55f * length(_e6931)))))));
                                                                                                                                                                let _e6939 = vUV_1;
                                                                                                                                                                param_231 = _e6939;
                                                                                                                                                                let _e6941 = vW_1[1u];
                                                                                                                                                                param_232 = _e6941;
                                                                                                                                                                let _e6943 = N_2[1u];
                                                                                                                                                                param_233 = _e6943;
                                                                                                                                                                let _e6944 = erosion;
                                                                                                                                                                param_234 = _e6944;
                                                                                                                                                                let _e6945 = wetLedge_u0028_vf2_u003b_f1_u003b_f1_u003b_f1_u003b((&param_231), (&param_232), (&param_233), (&param_234));
                                                                                                                                                                tide_1 = _e6945;
                                                                                                                                                                let _e6946 = erosion;
                                                                                                                                                                damp_1 = mix(vec3<f32>(0.2f, 0.28f, 0.245f), vec3<f32>(0.54f, 0.61f, 0.54f), vec3(_e6946));
                                                                                                                                                                let _e6949 = damp_1;
                                                                                                                                                                let _e6950 = tide_1;
                                                                                                                                                                let _e6953 = erosion;
                                                                                                                                                                let _e6956 = chip;
                                                                                                                                                                let _e6960 = alb_1;
                                                                                                                                                                alb_1 = (_e6960 * (mix(vec3<f32>(1f, 1f, 1f), _e6949, vec3(_e6950)) * ((0.75f + (0.27f * _e6953)) + (0.18f * _e6956))));
                                                                                                                                                                let _e6962 = tide_1;
                                                                                                                                                                if (_e6962 > 0.001f) {
                                                                                                                                                                    let _e6964 = N_2;
                                                                                                                                                                    param_235 = _e6964;
                                                                                                                                                                    let _e6965 = V_2;
                                                                                                                                                                    param_236 = _e6965;
                                                                                                                                                                    let _e6966 = tide_1;
                                                                                                                                                                    param_237 = _e6966;
                                                                                                                                                                    let _e6967 = ledgeSky_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_235), (&param_236), (&param_237));
                                                                                                                                                                    let _e6968 = vaultShade;
                                                                                                                                                                    emit = (_e6967 * (1f - (0.75f * _e6968)));
                                                                                                                                                                }
                                                                                                                                                                let _e6972 = tide_1;
                                                                                                                                                                gloss_1 = mix(5f, 39f, _e6972);
                                                                                                                                                                let _e6974 = tide_1;
                                                                                                                                                                specK_1 = mix(0.014f, 0.095f, _e6974);
                                                                                                                                                                let _e6976 = tide_1;
                                                                                                                                                                envK = mix(0.15f, 1f, _e6976);
                                                                                                                                                            } else {
                                                                                                                                                                let _e6978 = vM_1;
                                                                                                                                                                if (_e6978 > 6.5f) {
                                                                                                                                                                    gloss_1 = 4f;
                                                                                                                                                                    specK_1 = 0.02f;
                                                                                                                                                                }
                                                                                                                                                            }
                                                                                                                                                        }
                                                                                                                                                    }
                                                                                                                                                }
                                                                                                                                            }
                                                                                                                                        }
                                                                                                                                    }
                                                                                                                                }
                                                                                                                            }
                                                                                                                        }
                                                                                                                    }
                                                                                                                }
                                                                                                            }
                                                                                                        }
                                                                                                    }
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    let _e6980 = vM_1;
    let _e6981 = (_e6980 == 1f);
    phi_8832_ = _e6981;
    if _e6981 {
        let _e6984 = unnamed.uCanvasMetres[0u];
        phi_8832_ = (_e6984 == 0f);
    }
    let _e6987 = phi_8832_;
    phi_8838_ = _e6987;
    if !(_e6987) {
        let _e6989 = vM_1;
        phi_8838_ = (_e6989 == 5f);
    }
    let _e6992 = phi_8838_;
    phi_8844_ = _e6992;
    if !(_e6992) {
        let _e6994 = vM_1;
        phi_8844_ = (_e6994 == 15f);
    }
    let _e6997 = phi_8844_;
    phi_8850_ = _e6997;
    if !(_e6997) {
        let _e6999 = vM_1;
        phi_8850_ = (_e6999 == 40f);
    }
    let _e7002 = phi_8850_;
    phi_8856_ = _e7002;
    if !(_e7002) {
        let _e7004 = vM_1;
        phi_8856_ = (_e7004 == 46f);
    }
    let _e7007 = phi_8856_;
    phi_8862_ = _e7007;
    if !(_e7007) {
        let _e7009 = vM_1;
        phi_8862_ = (_e7009 == 31f);
    }
    let _e7012 = phi_8862_;
    phi_8868_ = _e7012;
    if !(_e7012) {
        let _e7014 = vM_1;
        phi_8868_ = (_e7014 == 17f);
    }
    let _e7017 = phi_8868_;
    phi_8874_ = _e7017;
    if !(_e7017) {
        let _e7019 = vM_1;
        phi_8874_ = (_e7019 == 18f);
    }
    let _e7022 = phi_8874_;
    phi_8880_ = _e7022;
    if !(_e7022) {
        let _e7024 = vM_1;
        phi_8880_ = (_e7024 == 19f);
    }
    let _e7027 = phi_8880_;
    phi_8886_ = _e7027;
    if !(_e7027) {
        let _e7029 = vM_1;
        phi_8886_ = (_e7029 == 22f);
    }
    let _e7032 = phi_8886_;
    if _e7032 {
        let _e7033 = vW_1;
        let _e7034 = dpdx(_e7033);
        dx_5 = _e7034;
        let _e7035 = vW_1;
        let _e7036 = dpdy(_e7035);
        dy_5 = _e7036;
        let _e7037 = dy_5;
        let _e7038 = N_2;
        across_1 = cross(_e7037, _e7038);
        let _e7040 = N_2;
        let _e7041 = dx_5;
        along_1 = cross(_e7040, _e7041);
        let _e7043 = dx_5;
        let _e7044 = across_1;
        det_6 = dot(_e7043, _e7044);
        let _e7046 = det_6;
        let _e7048 = relief;
        let _e7049 = dpdx(_e7048);
        let _e7050 = across_1;
        let _e7052 = relief;
        let _e7053 = dpdy(_e7052);
        let _e7054 = along_1;
        let _e7058 = det_6;
        slope_5 = ((((_e7050 * _e7049) + (_e7054 * _e7053)) * sign(_e7046)) / vec3(max(abs(_e7058), 0.00000001f)));
        let _e7063 = vM_1;
        let _e7064 = (_e7063 == 5f);
        phi_8932_ = _e7064;
        if !(_e7064) {
            let _e7066 = vM_1;
            phi_8932_ = (_e7066 == 15f);
        }
        let _e7069 = phi_8932_;
        phi_8938_ = _e7069;
        if !(_e7069) {
            let _e7071 = vM_1;
            phi_8938_ = (_e7071 == 40f);
        }
        let _e7074 = phi_8938_;
        phi_8944_ = _e7074;
        if !(_e7074) {
            let _e7076 = vM_1;
            phi_8944_ = (_e7076 == 22f);
        }
        let _e7079 = phi_8944_;
        if _e7079 {
            let _e7080 = slope_5;
            let _e7084 = slope_5;
            slope_5 = (_e7084 / vec3((1f + (1.6f * length(_e7080)))));
        }
        let _e7087 = N_2;
        let _e7088 = slope_5;
        N_2 = normalize((_e7087 - _e7088));
    }
    let _e7091 = vM_1;
    let _e7092 = (_e7091 == 19f);
    phi_8966_ = _e7092;
    if !(_e7092) {
        let _e7094 = vM_1;
        phi_8966_ = (_e7094 == 21f);
    }
    let _e7097 = phi_8966_;
    if _e7097 {
        let _e7099 = unnamed.uWet;
        local_13 = (0.13f * _e7099);
    } else {
        let _e7102 = unnamed.uWet;
        local_13 = _e7102;
    }
    let _e7103 = local_13;
    surfaceWet = _e7103;
    let _e7104 = vM_1;
    let _e7105 = (_e7104 == 17f);
    phi_8984_ = _e7105;
    if !(_e7105) {
        let _e7107 = vM_1;
        phi_8984_ = (_e7107 == 18f);
    }
    let _e7110 = phi_8984_;
    phi_8990_ = _e7110;
    if !(_e7110) {
        let _e7112 = vM_1;
        phi_8990_ = (_e7112 == 24f);
    }
    let _e7115 = phi_8990_;
    phi_8996_ = _e7115;
    if !(_e7115) {
        let _e7117 = vM_1;
        phi_8996_ = (_e7117 == 25f);
    }
    let _e7120 = phi_8996_;
    phi_9002_ = _e7120;
    if !(_e7120) {
        let _e7122 = vM_1;
        phi_9002_ = (_e7122 == 31f);
    }
    let _e7125 = phi_9002_;
    if _e7125 {
        surfaceWet = 0f;
    }
    let _e7126 = vM_1;
    if (_e7126 == 26f) {
        let _e7128 = surfaceWet;
        surfaceWet = (_e7128 * 0.27f);
    }
    let _e7130 = vM_1;
    let _e7131 = (_e7130 == 40f);
    phi_9018_ = _e7131;
    if !(_e7131) {
        let _e7133 = vM_1;
        phi_9018_ = (_e7133 == 41f);
    }
    let _e7136 = phi_9018_;
    phi_9024_ = _e7136;
    if !(_e7136) {
        let _e7138 = vM_1;
        phi_9024_ = (_e7138 == 42f);
    }
    let _e7141 = phi_9024_;
    phi_9030_ = _e7141;
    if !(_e7141) {
        let _e7143 = vM_1;
        phi_9030_ = (_e7143 == 43f);
    }
    let _e7146 = phi_9030_;
    if _e7146 {
        surfaceWet = 0f;
    }
    let _e7147 = vM_1;
    let _e7148 = (_e7147 == 34f);
    phi_9040_ = _e7148;
    if !(_e7148) {
        let _e7150 = vM_1;
        phi_9040_ = (_e7150 == 35f);
    }
    let _e7153 = phi_9040_;
    if _e7153 {
        let _e7154 = surfaceWet;
        surfaceWet = (_e7154 * 0.19f);
    }
    let _e7156 = vM_1;
    let _e7157 = (_e7156 == 30f);
    phi_9052_ = _e7157;
    if !(_e7157) {
        let _e7159 = vM_1;
        phi_9052_ = (_e7159 == 32f);
    }
    let _e7162 = phi_9052_;
    phi_9058_ = _e7162;
    if !(_e7162) {
        let _e7164 = vM_1;
        phi_9058_ = (_e7164 == 33f);
    }
    let _e7167 = phi_9058_;
    phi_9064_ = _e7167;
    if !(_e7167) {
        let _e7169 = vM_1;
        phi_9064_ = (_e7169 == 28f);
    }
    let _e7172 = phi_9064_;
    phi_9070_ = _e7172;
    if !(_e7172) {
        let _e7174 = vM_1;
        phi_9070_ = (_e7174 == 29f);
    }
    let _e7177 = phi_9070_;
    if _e7177 {
        let _e7178 = surfaceWet;
        surfaceWet = (_e7178 * 0.24f);
    }
    let _e7180 = vM_1;
    let _e7181 = (_e7180 > 0.5f);
    phi_9082_ = _e7181;
    if _e7181 {
        let _e7182 = vM_1;
        phi_9082_ = (_e7182 < 1.5f);
    }
    let _e7185 = phi_9082_;
    cloth = _e7185;
    let _e7186 = envK;
    if (_e7186 >= 0f) {
    } else {
        let _e7188 = cloth;
        phi_9094_ = _e7188;
        if !(_e7188) {
            let _e7190 = vM_1;
            phi_9094_ = (_e7190 == 14f);
        }
        let _e7193 = phi_9094_;
        if _e7193 {
            envK = 0.1f;
        } else {
            let _e7194 = vM_1;
            if (_e7194 == 26f) {
                envK = 0.35f;
            } else {
                let _e7196 = vM_1;
                let _e7197 = (_e7196 == 24f);
                phi_9110_ = _e7197;
                if !(_e7197) {
                    let _e7199 = vM_1;
                    phi_9110_ = (_e7199 == 25f);
                }
                let _e7202 = phi_9110_;
                phi_9116_ = _e7202;
                if !(_e7202) {
                    let _e7204 = vM_1;
                    phi_9116_ = (_e7204 == 17f);
                }
                let _e7207 = phi_9116_;
                phi_9122_ = _e7207;
                if !(_e7207) {
                    let _e7209 = vM_1;
                    phi_9122_ = (_e7209 == 18f);
                }
                let _e7212 = phi_9122_;
                if _e7212 {
                    envK = 0.22f;
                } else {
                    let _e7213 = vM_1;
                    let _e7214 = (_e7213 == 28f);
                    phi_9133_ = _e7214;
                    if !(_e7214) {
                        let _e7216 = vM_1;
                        phi_9133_ = (_e7216 == 29f);
                    }
                    let _e7219 = phi_9133_;
                    phi_9139_ = _e7219;
                    if !(_e7219) {
                        let _e7221 = vM_1;
                        phi_9139_ = (_e7221 == 23f);
                    }
                    let _e7224 = phi_9139_;
                    phi_9145_ = _e7224;
                    if !(_e7224) {
                        let _e7226 = vM_1;
                        phi_9145_ = (_e7226 == 38f);
                    }
                    let _e7229 = phi_9145_;
                    phi_9151_ = _e7229;
                    if !(_e7229) {
                        let _e7231 = vM_1;
                        phi_9151_ = (_e7231 == 27f);
                    }
                    let _e7234 = phi_9151_;
                    phi_9162_ = _e7234;
                    if !(_e7234) {
                        let _e7236 = vM_1;
                        let _e7237 = (_e7236 > 5.5f);
                        phi_9161_ = _e7237;
                        if _e7237 {
                            let _e7238 = vM_1;
                            phi_9161_ = (_e7238 < 6.5f);
                        }
                        let _e7241 = phi_9161_;
                        phi_9162_ = _e7241;
                    }
                    let _e7243 = phi_9162_;
                    phi_9168_ = _e7243;
                    if !(_e7243) {
                        let _e7245 = vM_1;
                        phi_9168_ = (_e7245 == 7.25f);
                    }
                    let _e7248 = phi_9168_;
                    phi_9174_ = _e7248;
                    if !(_e7248) {
                        let _e7250 = vM_1;
                        phi_9174_ = (_e7250 == 7.375f);
                    }
                    let _e7253 = phi_9174_;
                    phi_9180_ = _e7253;
                    if !(_e7253) {
                        let _e7255 = vM_1;
                        phi_9180_ = (_e7255 == 7.484375f);
                    }
                    let _e7258 = phi_9180_;
                    phi_9186_ = _e7258;
                    if !(_e7258) {
                        let _e7260 = vM_1;
                        phi_9186_ = (_e7260 == 7.46875f);
                    }
                    let _e7263 = phi_9186_;
                    phi_9192_ = _e7263;
                    if !(_e7263) {
                        let _e7265 = vM_1;
                        phi_9192_ = (_e7265 == 7.4375f);
                    }
                    let _e7268 = phi_9192_;
                    if _e7268 {
                        envK = 0f;
                    } else {
                        let _e7269 = vM_1;
                        let _e7270 = (_e7269 == 35f);
                        phi_9203_ = _e7270;
                        if !(_e7270) {
                            let _e7272 = vM_1;
                            phi_9203_ = (_e7272 == 19.25f);
                        }
                        let _e7275 = phi_9203_;
                        phi_9209_ = _e7275;
                        if !(_e7275) {
                            let _e7277 = vM_1;
                            phi_9209_ = (_e7277 == 21f);
                        }
                        let _e7280 = phi_9209_;
                        if _e7280 {
                            envK = 0.25f;
                        } else {
                            let _e7281 = vM_1;
                            let _e7282 = (_e7281 == 19f);
                            phi_9220_ = _e7282;
                            if !(_e7282) {
                                let _e7284 = vM_1;
                                phi_9220_ = (_e7284 == 2f);
                            }
                            let _e7287 = phi_9220_;
                            phi_9226_ = _e7287;
                            if !(_e7287) {
                                let _e7289 = vM_1;
                                phi_9226_ = (_e7289 == 22f);
                            }
                            let _e7292 = phi_9226_;
                            phi_9232_ = _e7292;
                            if !(_e7292) {
                                let _e7294 = vM_1;
                                phi_9232_ = (_e7294 == 30f);
                            }
                            let _e7297 = phi_9232_;
                            phi_9238_ = _e7297;
                            if !(_e7297) {
                                let _e7299 = vM_1;
                                phi_9238_ = (_e7299 == 33f);
                            }
                            let _e7302 = phi_9238_;
                            if _e7302 {
                                envK = 0.55f;
                            } else {
                                let _e7303 = vM_1;
                                if (_e7303 == 34f) {
                                    envK = 0.45f;
                                } else {
                                    let _e7305 = vM_1;
                                    if (_e7305 == 46f) {
                                        envK = 0.75f;
                                    } else {
                                        let _e7307 = vM_1;
                                        if (_e7307 == 32f) {
                                            envK = 0.6f;
                                        } else {
                                            let _e7309 = vM_1;
                                            let _e7310 = (_e7309 == 8.0625f);
                                            phi_9264_ = _e7310;
                                            if !(_e7310) {
                                                let _e7312 = vM_1;
                                                phi_9264_ = (_e7312 == 8.09375f);
                                            }
                                            let _e7315 = phi_9264_;
                                            phi_9270_ = _e7315;
                                            if !(_e7315) {
                                                let _e7317 = vM_1;
                                                phi_9270_ = (_e7317 == 8.3125f);
                                            }
                                            let _e7320 = phi_9270_;
                                            if _e7320 {
                                                envK = 0.16f;
                                            } else {
                                                let _e7321 = vM_1;
                                                if (_e7321 == 8.4375f) {
                                                    envK = 0.7f;
                                                } else {
                                                    let _e7323 = vM_1;
                                                    let _e7324 = (_e7323 > 3.5f);
                                                    phi_9285_ = _e7324;
                                                    if _e7324 {
                                                        let _e7325 = vM_1;
                                                        phi_9285_ = (_e7325 < 4.5f);
                                                    }
                                                    let _e7328 = phi_9285_;
                                                    if _e7328 {
                                                        envK = 0.8f;
                                                    } else {
                                                        let _e7329 = vM_1;
                                                        if (_e7329 > 6.5f) {
                                                            envK = 0.5f;
                                                        } else {
                                                            envK = 0f;
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    let _e7331 = gloss_1;
    let _e7332 = surfaceWet;
    let _e7333 = cloth;
    gloss_1 = mix(_e7331, 90f, (_e7332 * select(0.5f, 0.11f, _e7333)));
    let _e7337 = surfaceWet;
    let _e7338 = cloth;
    let _e7341 = specK_1;
    specK_1 = (_e7341 + (_e7337 * select(0.25f, 0.017f, _e7338)));
    let _e7343 = surfaceWet;
    let _e7344 = cloth;
    let _e7348 = alb_1;
    alb_1 = (_e7348 * (1f - (_e7343 * select(0.25f, 0.34f, _e7344))));
    let _e7351 = unnamed.uSunDir;
    L = _e7351;
    let _e7352 = N_2;
    let _e7353 = L;
    ndl_2 = max(dot(_e7352, _e7353), 0f);
    let _e7356 = hullFilm;
    let _e7357 = timberFilm;
    waterFilm = max(_e7356, _e7357);
    let _e7359 = waterFilm;
    if (_e7359 > 0.005f) {
        let _e7361 = hullFilm;
        let _e7363 = N_2;
        param_238 = _e7363;
        let _e7364 = V_2;
        param_239 = _e7364;
        let _e7365 = waterFilm;
        param_240 = _e7365;
        param_241 = (_e7361 > 0f);
        let _e7366 = wetTimberLight_u0028_vf3_u003b_vf3_u003b_f1_u003b_b1_u003b((&param_238), (&param_239), (&param_240), (&param_241));
        let _e7367 = emit;
        emit = (_e7367 + _e7366);
    }
    let _e7369 = N_2;
    param_242 = _e7369;
    let _e7370 = L;
    param_243 = _e7370;
    let _e7372 = unnamed.uAmbBot;
    param_244 = _e7372;
    let _e7374 = unnamed.uAmbTop;
    param_245 = _e7374;
    let _e7375 = diffuseSky_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_242), (&param_243), (&param_244), (&param_245));
    hemi = _e7375;
    let _e7376 = hemi;
    let _e7377 = vaultShade;
    let _e7382 = unnamed.uAmbTop;
    let _e7384 = vaultShade;
    hemi = ((_e7376 * (1f - (0.88f * _e7377))) + ((_e7382 * vec3<f32>(0.034f, 0.25f, 0.235f)) * _e7384));
    let _e7387 = vW_1;
    let _e7389 = unnamed.uCamPos;
    let _e7393 = unnamed.uSunCol[0u];
    let _e7396 = unnamed.uMoonCol[0u];
    param_246 = (_e7387 - _e7389);
    let _e7398 = L;
    param_247 = _e7398;
    let _e7400 = unnamed.uMoonDir;
    param_248 = _e7400;
    param_249 = vec2<f32>(_e7393, _e7396);
    let _e7401 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_246), (&param_247), (&param_248), (&param_249));
    clouds = _e7401;
    let _e7402 = clouds;
    let _e7403 = vW_1;
    param_250 = _e7403;
    let _e7404 = N_2;
    param_251 = _e7404;
    let _e7405 = L;
    param_252 = _e7405;
    let _e7407 = unnamed.uMoonDir;
    param_253 = _e7407;
    let _e7408 = solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_250), (&param_251), (&param_252), (&param_253));
    direct = (_e7402 * _e7408);
    let _e7412 = unnamed.uReliefSurvey[0u];
    if (_e7412 > 0f) {
        let _e7416 = unnamed.uMoonCol[0u];
        let _e7419 = unnamed.uSunCol[0u];
        moonlit = (_e7416 > _e7419);
        let _e7421 = vW_1;
        let _e7425 = unnamed.uModel[3];
        let _e7428 = moonlit;
        if _e7428 {
            let _e7430 = unnamed.uMoonDir;
            local_14 = _e7430;
        } else {
            let _e7431 = L;
            local_14 = _e7431;
        }
        param_254 = (_e7421.xz - _e7425.xz);
        let _e7433 = vW_1[1u];
        param_255 = _e7433;
        let _e7434 = local_14;
        param_256 = _e7434;
        let _e7435 = coastalVisibility_u0028_vf2_u003b_f1_u003b_vf3_u003b((&param_254), (&param_255), (&param_256));
        visibility = _e7435;
        let _e7437 = visibility[0u];
        let _e7438 = hemi;
        hemi = (_e7438 * _e7437);
        let _e7440 = moonlit;
        if _e7440 {
            let _e7442 = visibility[1u];
            local_15 = vec2<f32>(1f, _e7442);
        } else {
            let _e7445 = visibility[1u];
            local_15 = vec2<f32>(_e7445, 1f);
        }
        let _e7447 = local_15;
        let _e7448 = direct;
        direct = (_e7448 * _e7447);
    }
    let _e7451 = unnamed.uSunCol;
    let _e7453 = direct[0u];
    let _e7456 = vaultLight[0u];
    sunlight = ((_e7451 * _e7453) * _e7456);
    let _e7459 = unnamed.uMoonCol;
    let _e7461 = direct[1u];
    let _e7464 = vaultLight[1u];
    moonlight = ((_e7459 * _e7461) * _e7464);
    let _e7466 = cloth;
    if _e7466 {
        let _e7469 = unnamed.uCanvasColor[0u];
        let _e7472 = unnamed.uCanvasColor[2u];
        let _e7476 = unnamed.uCanvasColor[0u];
        local_16 = smoothstep(0.12f, 0.45f, ((_e7469 - _e7472) / max(0.035f, _e7476)));
    } else {
        local_16 = 0f;
    }
    let _e7480 = local_16;
    dye = _e7480;
    let _e7481 = cloth;
    phi_9490_ = _e7481;
    if _e7481 {
        let _e7484 = unnamed.uCanvasMetres[0u];
        phi_9490_ = (_e7484 > 0f);
    }
    let _e7487 = phi_9490_;
    if _e7487 {
        local_17 = 0.56f;
    } else {
        let _e7489 = unnamed.uRigKind;
        let _e7492 = dye;
        local_17 = mix(1f, select(0.48f, 0.88f, (_e7489 == 4f)), _e7492);
    }
    let _e7494 = local_17;
    scatter = _e7494;
    let _e7495 = hemi;
    let _e7496 = sunlight;
    let _e7497 = ndl_2;
    let _e7499 = moonlight;
    let _e7500 = N_2;
    let _e7502 = unnamed.uMoonDir;
    let _e7507 = scatter;
    lit_1 = (_e7495 + (((_e7496 * _e7497) + (_e7499 * max(dot(_e7500, _e7502), 0f))) * _e7507));
    let _e7510 = alb_1;
    let _e7511 = lit_1;
    col = (_e7510 * _e7511);
    let _e7513 = vM_1;
    let _e7514 = (_e7513 == 17f);
    phi_9530_ = _e7514;
    if !(_e7514) {
        let _e7516 = vM_1;
        phi_9530_ = (_e7516 == 18f);
    }
    let _e7519 = phi_9530_;
    phi_9536_ = _e7519;
    if !(_e7519) {
        let _e7521 = vM_1;
        phi_9536_ = (_e7521 == 24f);
    }
    let _e7524 = phi_9536_;
    phi_9542_ = _e7524;
    if !(_e7524) {
        let _e7526 = vM_1;
        phi_9542_ = (_e7526 == 25f);
    }
    let _e7529 = phi_9542_;
    phi_9548_ = _e7529;
    if !(_e7529) {
        let _e7531 = vM_1;
        phi_9548_ = (_e7531 == 45f);
    }
    let _e7534 = phi_9548_;
    phi_9554_ = _e7534;
    if !(_e7534) {
        let _e7536 = vM_1;
        phi_9554_ = (_e7536 == 5f);
    }
    let _e7539 = phi_9554_;
    phi_9560_ = _e7539;
    if !(_e7539) {
        let _e7541 = vM_1;
        phi_9560_ = (_e7541 == 15f);
    }
    let _e7544 = phi_9560_;
    let _e7545 = rubbedOak;
    vesselHull = (_e7544 || _e7545);
    let _e7547 = vesselHull;
    let _e7548 = cloth;
    let _e7549 = (_e7547 || _e7548);
    phi_9572_ = _e7549;
    if _e7549 {
        let _e7551 = vW_1[1u];
        phi_9572_ = (_e7551 > -0.6f);
    }
    let _e7554 = phi_9572_;
    phi_9578_ = _e7554;
    if _e7554 {
        let _e7556 = vW_1[1u];
        phi_9578_ = (_e7556 < 8.5f);
    }
    let _e7559 = phi_9578_;
    if _e7559 {
        let _e7561 = vW_1[1u];
        let _e7564 = cloth;
        nearSea = exp((-(max(_e7561, 0f)) * select(0.62f, 0.34f, _e7564)));
        let _e7569 = N_2[1u];
        let _e7571 = cloth;
        let _e7574 = cloth;
        seaFace = smoothstep(-0.22f, 0.82f, ((-(_e7569) * select(0.82f, 0.65f, _e7571)) + select(0.24f, 0.35f, _e7574)));
        let _e7579 = L[1u];
        let _e7582 = clouds[0u];
        sunLift = (max(0f, _e7579) * _e7582);
        let _e7585 = unnamed.uWaterCol;
        let _e7587 = unnamed.uSunCol;
        let _e7588 = sunLift;
        let _e7592 = unnamed.uAmbTop;
        let _e7597 = unnamed.uAmbTop;
        let _e7599 = sunLift;
        let _e7604 = vaultShade;
        seaBounce = (((_e7585 * (((_e7587 * _e7588) * 1.15f) + (_e7592 * 0.52f))) + ((_e7597 * 0.14f) * (0.35f + (0.65f * _e7599)))) * (1f - (0.82f * _e7604)));
        causticMod = 1f;
        let _e7608 = vesselHull;
        let _e7609 = sunLift;
        if (_e7608 && (_e7609 > 0.04f)) {
            let _e7612 = vW_1;
            wp = (_e7612.xz * 0.024543693f);
            let _e7616 = vW_1[1u];
            rise = (0.45f * _e7616);
            let _e7618 = wp;
            let _e7620 = rise;
            let _e7624 = unnamed.uT;
            let _e7628 = wp[1u];
            let _e7630 = rise;
            let _e7634 = unnamed.uT;
            c1_ = sin((((dot(_e7618, vec2<f32>(133f, 82f)) + (3.4f * _e7620)) - (_e7624 * 2.3f)) + sin((((_e7628 * 107f) + (1.7f * _e7630)) + (_e7634 * 1.4f)))));
            let _e7640 = wp;
            let _e7642 = rise;
            let _e7646 = unnamed.uT;
            let _e7650 = wp[0u];
            let _e7652 = rise;
            let _e7656 = unnamed.uT;
            c2_ = sin((((dot(_e7640, vec2<f32>(-88f, 158f)) + (1.1f * _e7642)) + (_e7646 * 1.9f)) + sin((((_e7650 * 120f) + (1.9f * _e7652)) - (_e7656 * 1.2f)))));
            let _e7662 = c1_;
            let _e7665 = c2_;
            caustic = smoothstep(0.18f, 0.92f, ((0.5f + (0.28f * _e7662)) + (0.28f * _e7665)));
            let _e7669 = caustic;
            let _e7672 = vW_1[1u];
            let _e7679 = direct[0u];
            let _e7681 = causticMod;
            causticMod = (_e7681 + (((0.55f * _e7669) * exp((-(max(_e7672, 0f)) * 0.9f))) * _e7679));
        }
        let _e7683 = alb_1;
        let _e7684 = seaBounce;
        let _e7686 = seaFace;
        let _e7688 = nearSea;
        let _e7690 = causticMod;
        let _e7692 = cloth;
        let _e7695 = col;
        col = (_e7695 + (((((_e7683 * _e7684) * _e7686) * _e7688) * _e7690) * select(0.46f, 0.3f, _e7692)));
    }
    let _e7698 = unnamed.uSecondLamp;
    let _e7700 = vW_1;
    toCandle = (_e7698.xyz - _e7700);
    let _e7703 = unnamed.uLanternOn;
    deckLight = _e7703;
    let _e7706 = unnamed.uSecondLamp[3u];
    candleLight = _e7706;
    let _e7709 = unnamed.uShelterLight[3u];
    if (_e7709 > 0f) {
        let _e7711 = vW_1;
        let _e7713 = unnamed.uShelterLight;
        fromShelter = ((_e7711 - _e7713.xyz) * vec3<f32>(0.92f, 0.74f, 0.86f));
        let _e7717 = fromShelter;
        let _e7721 = deckLight;
        deckLight = (_e7721 * mix(0.22f, 1f, smoothstep(0.65f, 1.75f, length(_e7717))));
        let _e7723 = toCandle;
        let _e7724 = toCandle;
        let _e7728 = candleLight;
        candleLight = (_e7728 * exp2((-0.72f * dot(_e7723, _e7724))));
    }
    let _e7730 = deckLight;
    if (_e7730 > 0f) {
        let _e7733 = unnamed.uLanternPos;
        let _e7734 = vW_1;
        param_257 = (_e7733 - _e7734);
        let _e7736 = deckLight;
        param_258 = _e7736;
        let _e7737 = N_2;
        param_259 = _e7737;
        let _e7738 = V_2;
        param_260 = _e7738;
        let _e7739 = alb_1;
        param_261 = _e7739;
        let _e7740 = gloss_1;
        param_262 = _e7740;
        let _e7741 = specK_1;
        param_263 = _e7741;
        let _e7742 = lampRadiance_u0028_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b((&param_257), (&param_258), (&param_259), (&param_260), (&param_261), (&param_262), (&param_263));
        let _e7743 = col;
        col = (_e7743 + _e7742);
    }
    let _e7745 = candleLight;
    if (_e7745 > 0f) {
        let _e7747 = toCandle;
        param_264 = _e7747;
        let _e7748 = candleLight;
        param_265 = _e7748;
        let _e7749 = N_2;
        param_266 = _e7749;
        let _e7750 = V_2;
        param_267 = _e7750;
        let _e7751 = alb_1;
        param_268 = _e7751;
        let _e7752 = gloss_1;
        param_269 = _e7752;
        let _e7753 = specK_1;
        param_270 = _e7753;
        let _e7754 = lampRadiance_u0028_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b_f1_u003b((&param_264), (&param_265), (&param_266), (&param_267), (&param_268), (&param_269), (&param_270));
        let _e7755 = col;
        col = (_e7755 + _e7754);
    }
    let _e7757 = trans;
    if (_e7757 > 0f) {
        let _e7759 = N_2;
        let _e7761 = L;
        let _e7763 = N_2;
        let _e7766 = unnamed.uMoonDir;
        incidence = max(vec2<f32>(dot(-(_e7759), _e7761), dot(-(_e7763), _e7766)), vec2(0f));
        let _e7771 = V_2;
        let _e7773 = L;
        let _e7775 = V_2;
        let _e7778 = unnamed.uMoonDir;
        forward = (vec2(0.5f) + (max(vec2<f32>(dot(-(_e7771), _e7773), dot(-(_e7775), _e7778)), vec2(0f)) * 0.5f));
        let _e7786 = cloth;
        if _e7786 {
            let _e7787 = trans;
            sheet_1 = clamp(_e7787, 0f, 0.94f);
            let _e7790 = unnamed.uCanvasColor;
            let _e7793 = unnamed.uCanvasColor[0u];
            let _e7797 = dye;
            fibreTint = mix(vec3<f32>(1f, 1f, 1f), (_e7790 / vec3(max(0.035f, _e7793))), vec3((0.47f * _e7797)));
            let _e7801 = fibreTint;
            let _e7802 = dye;
            warmSunFibre = (_e7801 * mix(vec3<f32>(1.1f, 1.02f, 0.85f), vec3<f32>(1.18f, 1.01f, 0.78f), vec3(_e7802)));
            let _e7806 = N_2;
            param_271 = -(_e7806);
            let _e7808 = L;
            param_272 = _e7808;
            let _e7810 = unnamed.uAmbBot;
            param_273 = _e7810;
            let _e7812 = unnamed.uAmbTop;
            param_274 = _e7812;
            let _e7813 = diffuseSky_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_271), (&param_272), (&param_273), (&param_274));
            skyBehind = _e7813;
            let _e7814 = alb_1;
            let _e7815 = sheet_1;
            let _e7817 = fibreTint;
            let _e7819 = skyBehind;
            let _e7821 = hemi;
            let _e7825 = col;
            col = (_e7825 + ((_e7814 * _e7815) * (((_e7817 * 0.91f) * _e7819) - (_e7821 * 0.24f))));
            let _e7827 = incidence;
            let _e7828 = sheet_1;
            let _e7829 = incidence;
            path_1 = (_e7827 / max(vec2<f32>(0.01f, 0.01f), (vec2(1f) - ((vec2(1f) - _e7829) * _e7828))));
            let _e7837 = V_2;
            let _e7839 = L;
            let _e7841 = V_2;
            let _e7844 = unnamed.uMoonDir;
            towardDisk = min(vec2<f32>(1f, 1f), vec2<f32>(dot(-(_e7837), _e7839), dot(-(_e7841), _e7844)));
            let _e7848 = towardDisk;
            fibreLobe = exp(((vec2(1f) - _e7848) * -38f));
            let _e7853 = direct;
            let _e7854 = incidence;
            let _e7856 = path_1;
            let _e7858 = forward;
            let _e7860 = forward;
            let _e7862 = sheet_1;
            let _e7864 = fibreLobe;
            through_1 = (((_e7853 * _e7854) * _e7856) * (((_e7858 * 0.82f) * _e7860) + (_e7864 * (4.9f * _e7862))));
            let _e7868 = alb_1;
            let _e7869 = trans;
            let _e7871 = warmSunFibre;
            let _e7873 = unnamed.uSunCol;
            let _e7876 = through_1[0u];
            let _e7878 = fibreTint;
            let _e7880 = unnamed.uMoonCol;
            let _e7883 = through_1[1u];
            let _e7887 = col;
            col = (_e7887 + ((_e7868 * _e7869) * (((_e7871 * _e7873) * _e7876) + ((_e7878 * _e7880) * _e7883))));
        } else {
            let _e7889 = direct;
            let _e7890 = clouds;
            let _e7893 = incidence;
            let _e7895 = forward;
            let _e7897 = forward;
            through_2 = (((mix(_e7889, _e7890, vec2(0.24f)) * _e7893) * _e7895) * _e7897);
            let _e7899 = alb_1;
            let _e7900 = trans;
            let _e7903 = unnamed.uSunCol;
            let _e7905 = through_2[0u];
            let _e7908 = unnamed.uMoonCol;
            let _e7910 = through_2[1u];
            let _e7914 = col;
            col = (_e7914 + ((_e7899 * _e7900) * ((_e7903 * _e7905) + (_e7908 * _e7910))));
        }
    }
    let _e7916 = cloth;
    if _e7916 {
        let _e7917 = N_2;
        let _e7918 = V_2;
        let _e7923 = ndl_2;
        let _e7927 = surfaceWet;
        clothSheen = ((pow((1f - clamp(dot(_e7917, _e7918), 0f, 1f)), 3.2f) * (0.22f + (0.78f * _e7923))) * (1f - (_e7927 * 0.6f)));
        let _e7931 = alb_1;
        let _e7932 = sunlight;
        let _e7934 = hemi;
        let _e7938 = clothSheen;
        let _e7940 = col;
        col = (_e7940 + ((_e7931 * ((_e7932 * 0.065f) + (_e7934 * 0.045f))) * _e7938));
    }
    let _e7942 = L;
    let _e7943 = V_2;
    H = normalize((_e7942 + _e7943));
    let _e7946 = N_2;
    let _e7947 = V_2;
    ndv = clamp(dot(_e7946, _e7947), 0f, 1f);
    let _e7950 = sunlight;
    let _e7951 = N_2;
    let _e7952 = H;
    let _e7955 = gloss_1;
    let _e7958 = specK_1;
    let _e7960 = ndl_2;
    let _e7962 = col;
    col = (_e7962 + (((_e7950 * pow(max(dot(_e7951, _e7952), 0f), _e7955)) * _e7958) * _e7960));
    let _e7964 = vM_1;
    let _e7965 = (_e7964 == 5f);
    phi_10069_ = _e7965;
    if !(_e7965) {
        let _e7967 = vM_1;
        phi_10069_ = (_e7967 == 15f);
    }
    let _e7970 = phi_10069_;
    let _e7971 = rubbedOak;
    let _e7972 = (_e7970 || _e7971);
    phi_10077_ = _e7972;
    if !(_e7972) {
        let _e7974 = vM_1;
        phi_10077_ = (_e7974 == 31f);
    }
    let _e7977 = phi_10077_;
    phi_10083_ = _e7977;
    if !(_e7977) {
        let _e7979 = vM_1;
        phi_10083_ = (_e7979 == 22f);
    }
    let _e7982 = phi_10083_;
    if _e7982 {
        let _e7983 = ndv;
        coatFr = (0.04f + (0.54f * pow((1f - _e7983), 3.6f)));
        let _e7989 = unnamed.uWet;
        coatGloss = mix(68f, 148f, _e7989);
        let _e7991 = timberFilm;
        let _e7994 = ndl_2;
        coatMask = ((0.28f + (0.72f * _e7991)) * smoothstep(-0.02f, 0.18f, _e7994));
        let _e7997 = sunlight;
        let _e7998 = N_2;
        let _e7999 = H;
        let _e8002 = coatGloss;
        let _e8005 = coatFr;
        let _e8007 = coatMask;
        let _e8010 = col;
        col = (_e8010 + ((((_e7997 * pow(max(dot(_e7998, _e7999), 0f), _e8002)) * _e8005) * _e8007) * 0.42f));
    }
    let _e8013 = unnamed.uMoonDir;
    let _e8014 = V_2;
    Hm = normalize((_e8013 + _e8014));
    let _e8017 = N_2;
    let _e8019 = unnamed.uMoonDir;
    ndm = max(dot(_e8017, _e8019), 0f);
    let _e8022 = moonlight;
    let _e8023 = N_2;
    let _e8024 = Hm;
    let _e8027 = gloss_1;
    let _e8030 = specK_1;
    let _e8032 = ndm;
    let _e8034 = col;
    col = (_e8034 + (((_e8022 * pow(max(dot(_e8023, _e8024), 0f), _e8027)) * _e8030) * _e8032));
    let _e8038 = unnamed.uMoonCol[0u];
    let _e8041 = unnamed.uSunCol[0u];
    let _e8044 = unnamed.uMoonCol[0u];
    moonShare = (_e8038 / max(0.0001f, (_e8041 + _e8044)));
    let _e8048 = moonShare;
    nightFinish = smoothstep(0.25f, 0.75f, _e8048);
    let _e8050 = nightFinish;
    let _e8051 = (_e8050 > 0f);
    phi_10169_ = _e8051;
    if _e8051 {
        let _e8052 = vesselHull;
        phi_10168_ = _e8052;
        if !(_e8052) {
            let _e8054 = vM_1;
            phi_10168_ = (_e8054 == 31f);
        }
        let _e8057 = phi_10168_;
        phi_10169_ = _e8057;
    }
    let _e8059 = phi_10169_;
    if _e8059 {
        let _e8060 = ndv;
        let _e8063 = ndm;
        let _e8067 = vaultShade;
        moonDew = ((pow((1f - _e8060), 3.1f) * (0.32f + (0.68f * _e8063))) * (1f - (0.8f * _e8067)));
        let _e8072 = N_2[1u];
        let _e8074 = vaultShade;
        upSkylight = (max(0f, _e8072) * (1f - (0.8f * _e8074)));
        let _e8079 = unnamed.uAmbTop;
        let _e8081 = moonlight;
        let _e8084 = alb_1;
        let _e8091 = moonDew;
        nightCoat = (((((_e8079 * 0.58f) + (_e8081 * 1.15f)) * mix(vec3<f32>(0.76f, 0.85f, 1f), ((_e8084 * 1.7f) + vec3(0.2f)), vec3(0.42f))) * _e8091) * 0.28f);
        let _e8094 = alb_1;
        let _e8096 = unnamed.uAmbTop;
        let _e8099 = upSkylight;
        let _e8102 = nightCoat;
        nightCoat = (_e8102 + ((((_e8094 * _e8096) * vec3<f32>(0.78f, 0.86f, 1.06f)) * _e8099) * 0.38f));
        let _e8104 = moonlight;
        let _e8105 = N_2;
        let _e8106 = Hm;
        let _e8109 = gloss_1;
        let _e8113 = specK_1;
        let _e8116 = ndm;
        let _e8119 = nightCoat;
        nightCoat = (_e8119 + ((((_e8104 * pow(max(dot(_e8105, _e8106), 0f), max(_e8109, 20f))) * max(_e8113, 0.12f)) * _e8116) * 0.78f));
        let _e8121 = nightCoat;
        let _e8122 = nightFinish;
        let _e8124 = col;
        col = (_e8124 + (_e8121 * _e8122));
    }
    let _e8126 = ndv;
    fr_1 = pow((1f - _e8126), 5f);
    let _e8129 = V_2;
    let _e8131 = N_2;
    skyRay_1 = reflect(-(_e8129), _e8131);
    let _e8133 = skyRay_1;
    param_275 = _e8133;
    let _e8134 = skyProbeUV_u0028_vf3_u003b((&param_275));
    let _e8135 = gloss_1;
    param_276 = _e8134;
    param_277 = mix(5f, 1.4f, smoothstep(3f, 110f, _e8135));
    let _e8138 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_276), (&param_277));
    skyEnv = _e8138;
    let _e8140 = unnamed.uWaterCol;
    let _e8142 = unnamed.uAmbTop;
    let _e8144 = unnamed.uSunCol;
    let _e8148 = unnamed.uSunDir[1u];
    let _e8153 = unnamed.uMoonCol;
    let _e8157 = unnamed.uMoonDir[1u];
    nearSea_1 = (_e8140 * ((_e8142 + ((_e8144 * 0.3f) * max(0f, _e8148))) + ((_e8153 * 0.6f) * max(0f, _e8157))));
    let _e8162 = skyEnv;
    let _e8163 = skyEnv;
    let _e8164 = nearSea_1;
    let _e8168 = skyRay_1[1u];
    skyEnv = mix(_e8162, mix(_e8163, _e8164, vec3(0.86f)), vec3((1f - smoothstep(-0.3f, 0.16f, _e8168))));
    let _e8173 = hemi;
    let _e8174 = fr_1;
    let _e8176 = specK_1;
    let _e8180 = envK;
    let _e8183 = skyEnv;
    let _e8184 = fr_1;
    let _e8188 = envK;
    let _e8191 = col;
    col = (_e8191 + (((((_e8173 * _e8174) * min(_e8176, 0.5f)) * 0.6f) * (1f - _e8180)) + ((_e8183 * (0.04f + (0.96f * _e8184))) * _e8188)));
    let _e8193 = emit;
    let _e8194 = col;
    col = (_e8194 + _e8193);
    let _e8198 = unnamed.uStrike[3u];
    if (_e8198 > 0.001f) {
        let _e8200 = vW_1;
        param_278 = _e8200;
        let _e8201 = lightningDelta_u0028_vf3_u003b((&param_278));
        delta_4 = _e8201;
        let _e8202 = delta_4;
        let _e8203 = delta_4;
        strike_2 = (_e8202 / vec3(max(length(_e8203), 1f)));
        let _e8208 = N_2;
        let _e8209 = V_2;
        let _e8210 = strike_2;
        let _e8215 = gloss_1;
        let _e8217 = specK_1;
        let _e8219 = N_2;
        let _e8220 = strike_2;
        rim_4 = ((pow(max(dot(_e8208, normalize((_e8209 + _e8210))), 0f), _e8215) * _e8217) * max(dot(_e8219, _e8220), 0f));
        let _e8224 = alb_1;
        let _e8225 = N_2;
        param_279 = _e8225;
        let _e8226 = vW_1;
        param_280 = _e8226;
        let _e8227 = strikeSurfaceLight_u0028_vf3_u003b_vf3_u003b((&param_279), (&param_280));
        let _e8229 = delta_4;
        param_281 = _e8229;
        let _e8230 = lightningIrradiance_u0028_vf3_u003b((&param_281));
        let _e8233 = rim_4;
        let _e8236 = col;
        col = (_e8236 + ((_e8224 * _e8227) + ((vec3<f32>(0.54f, 0.66f, 0.86f) * (2.5f * _e8230)) * _e8233)));
    }
    let _e8239 = unnamed.uCamPos;
    let _e8240 = vW_1;
    d_2 = length((_e8239 - _e8240));
    let _e8243 = vM_1;
    if (_e8243 == 7.4375f) {
        let _e8246 = V_2[0u];
        let _e8249 = V_2[1u];
        let _e8255 = V_2[2u];
        horizonRay = normalize(vec3<f32>(-(_e8246), (0.015f + (0.5f * max(-(_e8249), 0f))), -(_e8255)));
        let _e8259 = horizonRay;
        param_282 = _e8259;
        let _e8260 = skyProbeUV_u0028_vf3_u003b((&param_282));
        param_283 = _e8260;
        param_284 = 1.3f;
        let _e8261 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_283), (&param_284));
        air = _e8261;
        let _e8262 = col;
        let _e8263 = air;
        let _e8265 = d_2;
        let _e8268 = unnamed.uFogDen;
        col = mix(_e8262, (_e8263 * 0.97f), vec3((1f - exp((-(_e8265) * (0.00012f + (0.8f * _e8268)))))));
    }
    let _e8276 = col;
    let _e8278 = unnamed.uFogCol;
    let _e8279 = d_2;
    let _e8282 = unnamed.uFogDen;
    col = mix(_e8276, _e8278, vec3((1f - exp((-(_e8279) * _e8282)))));
    let _e8288 = col;
    o = vec4<f32>(_e8288.x, _e8288.y, _e8288.z, 1f);
    return;
}

@fragment 
fn main(@location(4) vWash: vec2<f32>, @location(0) vW: vec3<f32>, @location(1) vN: vec3<f32>, @location(3) @interpolate(flat) vM: f32, @location(2) vC: vec3<f32>, @location(5) vUV: vec2<f32>) -> @location(0) vec4<f32> {
    vWash_1 = vWash;
    vW_1 = vW;
    vN_1 = vN;
    vM_1 = vM;
    vC_1 = vC;
    vUV_1 = vUV;
    main_1();
    let _e13 = o;
    return _e13;
}
