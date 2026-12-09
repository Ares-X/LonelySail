// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "fishing tackle" (frag, GLSL sha256 8b55e5a477d8).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uSun: vec3<f32>,
    uMoon: vec3<f32>,
    uDirect: vec3<f32>,
    uMoonlight: vec3<f32>,
    uAmbient: vec3<f32>,
    uLower: vec3<f32>,
    uFog: vec3<f32>,
    uLamp: vec4<f32>,
    uSkinWater: vec4<f32>,
    uMarking: vec4<f32>,
    uSeaTint: vec3<f32>,
    uMirror: f32,
    uDensity: f32,
    uPattern: f32,
    uKind: f32,
}

@group(1) @binding(2) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(1) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vP_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vC_1: vec3<f32>;
var<private> vM_1: f32;
var<private> vLocal_1: vec3<f32>;
var<private> o: vec4<f32>;

fn skyRadianceAt_u0028_vf2_u003b_f1_u003b(uv: ptr<function, vec2<f32>>, lod: ptr<function, f32>) -> vec3<f32> {
    let _e4 = (*uv);
    let _e5 = (*lod);
    let _e6 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e4, _e5);
    return _e6.xyz;
}

fn main_1() {
    var V: vec3<f32>;
    var N: vec3<f32>;
    var alb: vec3<f32>;
    var shine: f32;
    var metal: f32;
    var edge: f32;
    var z: f32;
    var local: f32;
    var y: f32;
    var flank: f32;
    var bars: f32;
    var patches: f32;
    var band: f32;
    var lateral: f32;
    var side: f32;
    var shoulder: f32;
    var grid: vec2<f32>;
    var cell: vec2<f32>;
    var jitter: vec2<f32>;
    var q: vec2<f32>;
    var size: f32;
    var spot: f32;
    var local_1: vec3<f32>;
    var local_2: vec3<f32>;
    var rows: vec2<f32>;
    var tile: vec2<f32>;
    var ridge: f32;
    var q_1: vec2<f32>;
    var cell_1: vec2<f32>;
    var d: vec2<f32>;
    var dent: f32;
    var uv_1: vec2<f32>;
    var cell_2: vec2<f32>;
    var d_1: vec2<f32>;
    var y_1: f32;
    var local_3: f32;
    var q_2: vec2<f32>;
    var flecks: f32;
    var lambert: vec3<f32>;
    var lamp: vec3<f32>;
    var lampLight: f32;
    var c: vec3<f32>;
    var refl: vec3<f32>;
    var silver: f32;
    var uv_2: vec2<f32>;
    var sky: vec3<f32>;
    var param: vec2<f32>;
    var param_1: f32;
    var immersion: f32;
    var wet: f32;
    var submerged: f32;
    var fog: f32;
    var phi_50_: bool;
    var phi_358_: bool;
    var phi_491_: bool;
    var phi_499_: bool;
    var phi_818_: bool;
    var phi_819_: bool;
    var phi_826_: bool;
    var phi_1111_: bool;

    let _e217 = unnamed.uMirror;
    let _e218 = (_e217 > 0.5f);
    phi_50_ = _e218;
    if _e218 {
        let _e220 = vP_1[1u];
        phi_50_ = (_e220 < 0f);
    }
    let _e223 = phi_50_;
    if _e223 {
        discard;
    }
    let _e225 = unnamed.uEye;
    let _e226 = vP_1;
    V = normalize((_e225 - _e226));
    let _e229 = vN_1;
    N = normalize(_e229);
    let _e231 = N;
    let _e232 = V;
    if (dot(_e231, _e232) < 0f) {
        let _e235 = N;
        N = -(_e235);
    }
    let _e237 = vC_1;
    alb = _e237;
    shine = 27f;
    metal = 0.11f;
    let _e238 = N;
    let _e239 = V;
    let _e243 = N;
    let _e244 = V;
    edge = ((1f - max(0f, dot(_e238, _e239))) * (1f - max(0f, dot(_e243, _e244))));
    let _e249 = vM_1;
    if (_e249 == 1f) {
        let _e252 = vLocal_1[2u];
        let _e254 = unnamed.uKind;
        if (_e254 == 1f) {
            let _e258 = unnamed.uMarking[0u];
            local = _e258;
        } else {
            local = 0f;
        }
        let _e259 = local;
        z = (_e252 + _e259);
        let _e262 = vLocal_1[1u];
        y = _e262;
        let _e263 = z;
        let _e266 = z;
        flank = ((1f - smoothstep(0.23f, 0.31f, _e263)) * smoothstep(-0.27f, -0.18f, _e266));
        let _e269 = z;
        let _e271 = y;
        let _e273 = z;
        let _e279 = z;
        let _e281 = y;
        bars = sin((((_e269 * 112f) + (2.2f * sin(((47f * _e271) + (_e273 * 19f))))) + (1.3f * sin(((_e279 * 61f) + (_e281 * 25f))))));
        let _e289 = unnamed.uPattern;
        if (_e289 == 1f) {
            let _e291 = flank;
            let _e293 = y;
            let _e296 = bars;
            let _e300 = alb;
            alb = (_e300 * (1f - (((0.51f * _e291) * smoothstep(0.003f, 0.065f, _e293)) * smoothstep(0.34f, 0.88f, _e296))));
        }
        let _e303 = unnamed.uPattern;
        if (_e303 == 2f) {
            let _e305 = flank;
            let _e307 = z;
            let _e309 = y;
            let _e316 = y;
            let _e320 = alb;
            alb = (_e320 * (1f - (((0.36f * _e305) * smoothstep(0.12f, 0.85f, sin(((46f * _e307) + sin((_e309 * 19f)))))) * smoothstep(-0.1f, 0.01f, _e316))));
        }
        let _e323 = unnamed.uPattern;
        if (_e323 == 7f) {
            let _e325 = alb;
            let _e326 = alb;
            let _e328 = flank;
            let _e330 = z;
            let _e332 = y;
            alb = mix(_e325, (_e326 * vec3<f32>(0.46f, 0.57f, 0.66f)), vec3(((_e328 * 0.52f) * smoothstep(0.12f, 0.87f, sin(((63f * _e330) + (14f * _e332)))))));
        }
        let _e341 = unnamed.uPattern;
        if (_e341 == 8f) {
            let _e343 = flank;
            let _e345 = z;
            let _e347 = y;
            let _e353 = y;
            let _e357 = alb;
            alb = (_e357 * (1f - (((0.42f * _e343) * smoothstep(0.19f, 0.85f, cos(((78f * _e345) - (25f * _e347))))) * smoothstep(-0.066f, 0.058f, _e353))));
        }
        let _e360 = unnamed.uPattern;
        if (_e360 == 9f) {
            let _e363 = vLocal_1[0u];
            let _e365 = z;
            let _e368 = z;
            let _e373 = z;
            let _e376 = vLocal_1[0u];
            patches = (sin((((57f * _e363) + (15f * _e365)) + sin((39f * _e368)))) * sin(((78f * _e373) - (22f * _e376))));
            let _e381 = patches;
            let _e384 = y;
            let _e388 = alb;
            alb = (_e388 * (0.78f + ((0.4f * smoothstep(-0.4f, 0.85f, _e381)) * smoothstep(-0.01f, 0.045f, _e384))));
        }
        let _e391 = unnamed.uPattern;
        if (_e391 == 13f) {
            let _e393 = z;
            let _e395 = y;
            band = smoothstep(-0.36f, 0.18f, cos((((49f * _e393) + (2.4f * sin((12f * _e395)))) + 1f)));
            let _e403 = band;
            let _e405 = z;
            let _e412 = alb;
            alb = (_e412 * (1f - ((0.86f * _e403) * (1f - smoothstep(0.28f, 0.47f, abs((_e405 - 0.04f)))))));
        }
        let _e415 = unnamed.uPattern;
        let _e416 = (_e415 == 11f);
        phi_358_ = _e416;
        if !(_e416) {
            let _e419 = unnamed.uPattern;
            phi_358_ = (_e419 == 12f);
        }
        let _e422 = phi_358_;
        if _e422 {
            let _e423 = y;
            let _e425 = z;
            lateral = (1f - smoothstep(0.001f, 0.005f, abs(((_e423 - 0.012f) - (0.018f * smoothstep(-0.2f, 0.16f, _e425))))));
            let _e432 = z;
            side = (1f - smoothstep(0.31f, 0.44f, abs(_e432)));
            let _e437 = unnamed.uPattern;
            if (_e437 == 11f) {
                let _e439 = z;
                let _e442 = y;
                shoulder = (1f - smoothstep(0.6f, 1f, length(vec2<f32>(((_e439 - 0.17f) / 0.041f), ((_e442 - 0.042f) / 0.027f)))));
                let _e449 = shoulder;
                let _e450 = lateral;
                let _e454 = side;
                let _e457 = alb;
                alb = (_e457 * (1f - ((0.72f * max(_e449, (_e450 * 0.7f))) * _e454)));
            } else {
                let _e459 = alb;
                let _e460 = lateral;
                let _e462 = side;
                alb = mix(_e459, vec3<f32>(0.49f, 0.48f, 0.39f), vec3(((0.65f * _e460) * _e462)));
            }
        }
        let _e467 = unnamed.uPattern;
        if (_e467 == 10f) {
            let _e469 = z;
            let _e471 = y;
            let _e478 = alb;
            alb = (_e478 * (vec3<f32>(0.84f, 0.94f, 1.06f) * (0.93f + (0.07f * sin(((_e469 * 172f) + (28f * _e471)))))));
        }
        let _e481 = unnamed.uPattern;
        if (_e481 == 5f) {
            let _e483 = flank;
            let _e485 = y;
            let _e489 = y;
            let _e491 = z;
            let _e498 = alb;
            alb = (_e498 * (1f - (((0.36f * _e483) * (1f - smoothstep(-0.07f, 0f, _e485))) * smoothstep(0.36f, 0.89f, cos(((126f * _e489) + (_e491 * 5f)))))));
        }
        let _e501 = unnamed.uPattern;
        let _e502 = (_e501 == 3f);
        phi_491_ = _e502;
        if !(_e502) {
            let _e505 = unnamed.uPattern;
            phi_491_ = (_e505 == 4f);
        }
        let _e508 = phi_491_;
        phi_499_ = _e508;
        if !(_e508) {
            let _e511 = unnamed.uPattern;
            phi_499_ = (_e511 == 6f);
        }
        let _e514 = phi_499_;
        if _e514 {
            let _e515 = z;
            let _e517 = y;
            grid = vec2<f32>((_e515 * 39f), (_e517 * 44f));
            let _e521 = grid[1u];
            let _e525 = grid[0u];
            grid[0u] = (_e525 + (0.48f * floor(_e521)));
            let _e528 = grid;
            cell = floor(_e528);
            let _e530 = cell;
            let _e532 = cell;
            jitter = fract((sin(vec2<f32>(dot(_e530, vec2<f32>(37.2f, 19.7f)), dot(_e532, vec2<f32>(23.4f, 61.2f)))) * 4375f));
            let _e538 = grid;
            let _e542 = jitter;
            q = (((fract(_e538) - vec2(0.5f)) - ((_e542 - vec2(0.5f)) * 0.52f)) * vec2<f32>(1f, 1.18f));
            let _e549 = jitter[1u];
            size = (0.055f + (0.13f * _e549));
            let _e552 = size;
            let _e553 = size;
            let _e555 = q;
            let _e560 = jitter[0u];
            spot = ((1f - smoothstep(_e552, (_e553 + 0.09f), length(_e555))) * smoothstep(0.1f, 0.63f, _e560));
            let _e563 = alb;
            let _e565 = unnamed.uPattern;
            if (_e565 == 3f) {
                local_1 = vec3<f32>(0.016f, 0.077f, 0.11f);
            } else {
                let _e568 = unnamed.uPattern;
                if (_e568 == 6f) {
                    local_2 = vec3<f32>(0.27f, 0.36f, 0.3f);
                } else {
                    let _e570 = alb;
                    local_2 = (_e570 * 0.43f);
                }
                let _e572 = local_2;
                local_1 = _e572;
            }
            let _e573 = local_1;
            let _e574 = spot;
            let _e575 = flank;
            alb = mix(_e563, _e573, vec3((_e574 * _e575)));
        }
        let _e579 = z;
        let _e581 = y;
        rows = vec2<f32>((_e579 * 90f), (_e581 * 88f));
        let _e585 = rows[1u];
        let _e586 = floor(_e585);
        let _e593 = rows[0u];
        rows[0u] = (_e593 + ((_e586 - (floor((_e586 / 2f)) * 2f)) * 0.5f));
        let _e596 = rows;
        tile = (fract(_e596) - vec2(0.5f));
        let _e601 = tile[0u];
        let _e603 = tile[1u];
        let _e612 = rows;
        let _e613 = fwidth(_e612);
        let _e615 = rows;
        let _e616 = fwidth(_e615);
        ridge = ((1f - smoothstep(0.035f, 0.19f, abs((length((vec2<f32>(_e601, (_e603 * 0.83f)) + vec2<f32>(0f, 0.18f))) - 0.48f)))) * (1f - smoothstep(0.2f, 0.85f, max(_e613.x, _e616.y))));
        let _e622 = ridge;
        let _e624 = flank;
        let _e627 = alb;
        alb = (_e627 * (1f + ((0.16f * _e622) * _e624)));
        shine = 74f;
        metal = 0.13f;
        let _e629 = alb;
        let _e630 = alb;
        let _e632 = edge;
        alb = mix(_e629, (_e630 * vec3<f32>(0.76f, 0.98f, 1.14f)), vec3((_e632 * 0.64f)));
    } else {
        let _e636 = vM_1;
        if (_e636 == 8f) {
            metal = 0.08f;
            shine = 103f;
        } else {
            let _e638 = vM_1;
            if (_e638 == 2f) {
                metal = 0.18f;
                shine = 21f;
            } else {
                let _e640 = vM_1;
                if (_e640 == 3f) {
                    metal = 0.44f;
                    shine = 80f;
                } else {
                    let _e642 = vM_1;
                    if (_e642 == 4f) {
                        let _e645 = vLocal_1[2u];
                        let _e648 = vLocal_1[0u];
                        let _e656 = alb;
                        alb = (_e656 * (0.91f + (0.09f * sin(((_e645 * 214f) + (1.4f * sin((_e648 * 370f))))))));
                        metal = 0.035f;
                    } else {
                        let _e658 = vM_1;
                        if (_e658 == 7f) {
                            let _e660 = vLocal_1;
                            q_1 = (_e660.xz * 280f);
                            let _e663 = q_1;
                            cell_1 = floor(_e663);
                            let _e665 = q_1;
                            let _e669 = cell_1;
                            d = ((fract(_e665) - vec2(0.5f)) + vec2((0.13f * sin(dot(_e669, vec2<f32>(2.7f, 6.1f))))));
                            let _e675 = d;
                            dent = (1f - smoothstep(0.06f, 0.46f, length(_e675)));
                            let _e679 = dent;
                            let _e682 = alb;
                            alb = (_e682 * (1f - (0.19f * _e679)));
                            shine = 38f;
                            metal = 0.53f;
                        } else {
                            let _e684 = vM_1;
                            if (_e684 == 5f) {
                                let _e687 = vLocal_1[2u];
                                let _e689 = vLocal_1[0u];
                                let _e693 = vLocal_1[2u];
                                let _e695 = vLocal_1[0u];
                                uv_1 = (vec2<f32>((_e687 + (0.82f * _e689)), (_e693 - (0.82f * _e695))) * 17f);
                                let _e700 = uv_1;
                                cell_2 = fract(_e700);
                                let _e702 = cell_2;
                                let _e703 = cell_2;
                                d_1 = min(_e702, (vec2(1f) - _e703));
                                let _e708 = d_1[0u];
                                let _e710 = d_1[1u];
                                if (min(_e708, _e710) > 0.04f) {
                                    discard;
                                }
                                let _e714 = uv_1[0u];
                                alb = (vec3<f32>(0.034f, 0.058f, 0.044f) * (0.78f + (0.22f * cos((_e714 * 3.14f)))));
                                metal = 0.023f;
                            }
                        }
                    }
                }
            }
        }
    }
    let _e721 = unnamed.uKind;
    let _e722 = (_e721 == 1f);
    phi_819_ = _e722;
    if _e722 {
        let _e723 = vM_1;
        let _e724 = (_e723 == 1f);
        phi_818_ = _e724;
        if !(_e724) {
            let _e726 = vM_1;
            phi_818_ = (_e726 == 8f);
        }
        let _e729 = phi_818_;
        phi_819_ = _e729;
    }
    let _e731 = phi_819_;
    phi_826_ = _e731;
    if _e731 {
        let _e734 = unnamed.uMarking[3u];
        phi_826_ = (_e734 > 0f);
    }
    let _e737 = phi_826_;
    if _e737 {
        let _e739 = unnamed.uPattern;
        if (_e739 == 9f) {
            let _e742 = vLocal_1[0u];
            local_3 = _e742;
        } else {
            let _e744 = vLocal_1[1u];
            local_3 = _e744;
        }
        let _e745 = local_3;
        y_1 = _e745;
        let _e747 = vLocal_1[2u];
        let _e750 = unnamed.uMarking[1u];
        let _e754 = unnamed.uMarking[3u];
        let _e756 = y_1;
        let _e759 = unnamed.uMarking[2u];
        let _e763 = unnamed.uMarking[3u];
        q_2 = vec2<f32>(((_e747 - _e750) / _e754), ((_e756 - _e759) / (0.22f * _e763)));
        let _e768 = q_2[0u];
        let _e771 = unnamed.uMarking[0u];
        let _e776 = q_2[1u];
        q_2[1u] = (_e776 + (_e768 * (0.35f + (_e771 * 21f))));
        let _e779 = q_2;
        let _e780 = q_2;
        let _e784 = q_2;
        let _e786 = q_2;
        flecks = max((1f - smoothstep(0.4f, 1f, dot(_e779, _e780))), (0.76f * (1f - smoothstep(0.08f, 0.64f, dot((_e784 - vec2<f32>(1.36f, 0.75f)), (_e786 - vec2<f32>(1.36f, 0.75f)))))));
        let _e794 = unnamed.uPattern;
        if (_e794 == 9f) {
            let _e797 = vLocal_1[1u];
            let _e799 = flecks;
            flecks = (_e799 * smoothstep(0f, 0.02f, _e797));
        }
        let _e801 = flecks;
        let _e804 = alb;
        alb = (_e804 * (1f - (0.43f * _e801)));
    }
    let _e807 = unnamed.uLower;
    let _e809 = unnamed.uAmbient;
    let _e811 = N[1u];
    lambert = (mix(_e807, _e809, vec3((0.3f + (0.7f * max(_e811, 0f))))) * 0.86f);
    let _e819 = unnamed.uDirect;
    let _e820 = N;
    let _e822 = unnamed.uSun;
    let _e829 = unnamed.uMoonlight;
    let _e830 = N;
    let _e832 = unnamed.uMoon;
    let _e839 = lambert;
    lambert = (_e839 + ((_e819 * (0.055f + (0.55f * max(dot(_e820, _e822), 0f)))) + (_e829 * (0.13f + (0.53f * max(dot(_e830, _e832), 0f))))));
    let _e842 = unnamed.uLamp;
    let _e844 = vP_1;
    lamp = (_e842.xyz - _e844);
    let _e848 = unnamed.uLamp[3u];
    let _e849 = lamp;
    let _e850 = lamp;
    lampLight = (_e848 / (1f + (dot(_e849, _e850) * 0.44f)));
    let _e855 = alb;
    let _e856 = lambert;
    let _e857 = lampLight;
    let _e859 = N;
    let _e860 = lamp;
    c = (_e855 * (_e856 + ((vec3<f32>(0.62f, 0.41f, 0.22f) * _e857) * (0.4f + (0.6f * max(dot(_e859, normalize(_e860)), 0f))))));
    let _e869 = metal;
    let _e871 = unnamed.uDirect;
    let _e872 = N;
    let _e873 = V;
    let _e875 = unnamed.uSun;
    let _e880 = shine;
    let _e884 = unnamed.uMoonlight;
    let _e885 = N;
    let _e886 = V;
    let _e888 = unnamed.uMoon;
    let _e893 = shine;
    let _e899 = c;
    c = (_e899 + (((_e871 * pow(max(dot(_e872, normalize((_e873 + _e875))), 0f), _e880)) + (_e884 * pow(max(dot(_e885, normalize((_e886 + _e888))), 0f), (_e893 * 0.7f)))) * _e869));
    let _e901 = metal;
    let _e902 = edge;
    let _e905 = unnamed.uAmbient;
    let _e908 = c;
    c = (_e908 + ((_e905 * (_e901 * _e902)) * 0.64f));
    let _e910 = vM_1;
    if (_e910 == 1f) {
        let _e912 = V;
        let _e914 = N;
        refl = reflect(-(_e912), _e914);
        let _e917 = vLocal_1[1u];
        let _e920 = edge;
        silver = (smoothstep(-0.05f, 0.09f, -(_e917)) * (0.5f + (0.5f * _e920)));
        let _e925 = refl[0u];
        let _e927 = refl[2u];
        let _e932 = refl[1u];
        uv_2 = vec2<f32>(((atan2(_e925, _e927) / 6.2831855f) + 0.5f), (asin(clamp(_e932, 0f, 1f)) / 1.5707963f));
        let _e937 = uv_2;
        param = _e937;
        param_1 = 2.8f;
        let _e938 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param), (&param_1));
        sky = _e938;
        let _e940 = unnamed.uLower;
        let _e942 = sky;
        let _e944 = refl[1u];
        let _e948 = silver;
        let _e951 = edge;
        let _e955 = c;
        c = (_e955 + (mix((_e940 * 0.28f), _e942, vec3(smoothstep(-0.08f, 0.4f, _e944))) * ((0.037f + (0.095f * _e948)) + (0.045f * _e951))));
    }
    let _e957 = vM_1;
    if (_e957 == 6f) {
        let _e959 = vC_1;
        let _e962 = unnamed.uSun[1u];
        let _e968 = c;
        c = (_e968 + (_e959 * (0.3f + (0.45f * (1f - smoothstep(-0.08f, 0.08f, _e962))))));
    }
    let _e971 = unnamed.uKind;
    let _e972 = (_e971 == 1f);
    phi_1111_ = _e972;
    if _e972 {
        let _e975 = unnamed.uSkinWater[3u];
        phi_1111_ = (_e975 > 0f);
    }
    let _e978 = phi_1111_;
    if _e978 {
        let _e980 = unnamed.uSkinWater;
        let _e982 = vP_1;
        let _e987 = unnamed.uSkinWater[2u];
        let _e990 = vP_1[1u];
        immersion = ((dot(_e980.xy, _e982.xz) + _e987) - _e990);
        let _e992 = immersion;
        wet = smoothstep(-0.009f, 0.02f, _e992);
        let _e994 = immersion;
        let _e997 = unnamed.uSkinWater[3u];
        submerged = smoothstep(0f, 1f, (_e994 * _e997));
        let _e1000 = c;
        let _e1001 = c;
        let _e1004 = unnamed.uSeaTint;
        let _e1005 = submerged;
        let _e1010 = wet;
        let _e1011 = submerged;
        c = mix(_e1000, ((_e1001 * vec3<f32>(0.36f, 0.64f, 0.68f)) + (_e1004 * (0.36f + (_e1005 * 0.57f)))), vec3((_e1010 * (0.81f + (0.19f * _e1011)))));
        let _e1017 = immersion;
        let _e1018 = fwidth(_e1017);
        let _e1020 = immersion;
        let _e1025 = unnamed.uAmbient;
        let _e1028 = c;
        c = (_e1028 + ((_e1025 * (1f - smoothstep(0f, (0.011f + _e1018), abs(_e1020)))) * 0.16f));
    }
    let _e1030 = vP_1;
    let _e1032 = unnamed.uEye;
    let _e1037 = unnamed.uDensity;
    fog = (1f - exp((-(length((_e1030 - _e1032))) * _e1037)));
    let _e1041 = c;
    let _e1043 = unnamed.uFog;
    let _e1044 = fog;
    let _e1046 = mix(_e1041, _e1043, vec3(_e1044));
    o = vec4<f32>(_e1046.x, _e1046.y, _e1046.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(2) vC: vec3<f32>, @location(4) @interpolate(flat) vM: f32, @location(3) vLocal: vec3<f32>) -> @location(0) vec4<f32> {
    vP_1 = vP;
    vN_1 = vN;
    vC_1 = vC;
    vM_1 = vM;
    vLocal_1 = vLocal;
    main_1();
    let _e11 = o;
    return _e11;
}
