// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "low sea mist" (frag, GLSL sha256 3010543ed743).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uInvRotationVP: mat4x4<f32>,
    uEye: vec3<f32>,
    uForward: vec3<f32>,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uShade: vec3<f32>,
    uLit: vec3<f32>,
    uWorldOrigin: vec2<f32>,
    uTravel: vec2<f32>,
    uWind: vec2<f32>,
    uMist: vec4<f32>,
    uFogBank: vec4<f32>,
    uCoastalFog: vec2<f32>,
    uPineMist: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uTabletSpray: vec3<f32>,
    uSwell0_: vec4<f32>,
    uSwell1_: vec4<f32>,
    uSwell2_: vec4<f32>,
    uPhase: vec3<f32>,
    uSea: f32,
}

@group(1) @binding(1) 
var uDepth_sampler: sampler;
@group(1) @binding(0) 
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(3) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6) 
var uNoise_sampler: sampler;
@group(1) @binding(5) 
var uNoise_image: texture_3d<f32>;
var<private> vUv_1: vec2<f32>;
var<private> o: vec4<f32>;
@group(1) @binding(8) 
var uPineShadow_sampler: sampler;
@group(1) @binding(7) 
var uPineShadow_image: texture_2d<f32>;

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

fn lightningSource_u0028_vf3_u003b_f1_u003b(p_1: ptr<function, vec3<f32>>, optical: ptr<function, f32>) -> vec3<f32> {
    var spread: f32;
    var param: vec3<f32>;
    var param_1: vec3<f32>;

    let _e9 = (*p_1);
    param = _e9;
    let _e10 = lightningDelta_u0028_vf3_u003b((&param));
    param_1 = _e10;
    let _e11 = lightningIrradiance_u0028_vf3_u003b((&param_1));
    spread = _e11;
    let _e12 = spread;
    let _e15 = (*optical);
    return (((vec3<f32>(0.67f, 0.79f, 1f) * _e12) * 2.65f) * exp((-(max(0f, _e15)) * 3f)));
}

fn noise3_u0028_vf3_u003b(p_2: ptr<function, vec3<f32>>) -> f32 {
    let _e4 = (*p_2);
    let _e7 = textureSample(uNoise_image, uNoise_sampler, (_e4 / vec3(32f)));
    return _e7.x;
}

fn skyRadianceAt_u0028_vf2_u003b_f1_u003b(uv: ptr<function, vec2<f32>>, lod: ptr<function, f32>) -> vec3<f32> {
    let _e4 = (*uv);
    let _e5 = (*lod);
    let _e6 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e4, _e5);
    return _e6.xyz;
}

fn skyProbeUV_u0028_vf3_u003b(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var local: f32;

    let _e12 = (*d);
    let _e14 = (*d);
    if (dot(_e12.xz, _e14.xz) > 0.00000001f) {
        let _e19 = (*d)[0u];
        let _e21 = (*d)[2u];
        local = atan2(_e19, _e21);
    } else {
        local = 0f;
    }
    let _e23 = local;
    az = _e23;
    let _e24 = az;
    let _e28 = (*d)[1u];
    return vec2<f32>(((_e24 / 6.2831855f) + 0.5f), (asin(clamp(_e28, 0f, 1f)) / 1.5707963f));
}

fn deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b(rel: ptr<function, vec3<f32>>, key: ptr<function, vec3<f32>>, lod_1: ptr<function, f32>) -> f32 {
    var reach: f32;
    var hit: vec3<f32>;
    var param_2: vec3<f32>;

    let _e13 = unnamed.uCloudBase;
    let _e15 = (*rel)[1u];
    let _e19 = (*key)[1u];
    reach = (max(0f, (_e13 - _e15)) / max(_e19, 0.032f));
    let _e22 = (*rel);
    let _e23 = (*key);
    let _e24 = reach;
    hit = (_e22 + (_e23 * _e24));
    let _e27 = hit;
    param_2 = normalize(_e27);
    let _e29 = skyProbeUV_u0028_vf3_u003b((&param_2));
    let _e30 = (*lod_1);
    let _e31 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e29, _e30);
    return _e31.w;
}

fn forwardDepth_u0028_vf2_u003b(uv_1: ptr<function, vec2<f32>>) -> f32 {
    var d_1: f32;

    let _e10 = (*uv_1);
    let _e11 = textureSample(uDepth_image, uDepth_sampler, _e10);
    d_1 = _e11.x;
    let _e15 = unnamed.uProjZ[1u];
    let _e16 = d_1;
    let _e21 = unnamed.uProjZ[0u];
    return (_e15 / min(-0.000001f, (((2f * _e16) - 1f) + _e21)));
}

fn main_1() {
    var h: vec4<f32>;
    var ray: vec3<f32>;
    var dist: f32;
    var param_3: vec2<f32>;
    var ceiling: f32;
    var bottom: f32;
    var invY: f32;
    var local_1: f32;
    var a: f32;
    var b: f32;
    var begin: f32;
    var end: f32;
    var day: f32;
    var backlight: f32;
    var cloudLight: vec3<f32>;
    var scatterDir: vec3<f32>;
    var beam: vec3<f32>;
    var i: i32;
    var weight: f32;
    var local_2: f32;
    var key_1: vec3<f32>;
    var local_3: vec3<f32>;
    var toward: vec3<f32>;
    var mu: f32;
    var phase: f32;
    var local_4: vec3<f32>;
    var param_4: vec3<f32>;
    var param_5: vec3<f32>;
    var param_6: f32;
    var param_7: vec3<f32>;
    var param_8: vec3<f32>;
    var param_9: f32;
    var param_10: vec3<f32>;
    var param_11: vec3<f32>;
    var param_12: f32;
    var skyFill: vec3<f32>;
    var param_13: vec3<f32>;
    var param_14: vec2<f32>;
    var param_15: f32;
    var skyRim: vec3<f32>;
    var pinePhase: f32;
    var local_5: f32;
    var waveOrigin: vec3<f32>;
    var waveRate: vec3<f32>;
    var trans: f32;
    var previous: f32;
    var light: vec3<f32>;
    var innerReef: f32;
    var reefWeather: f32;
    var blownSpray: f32;
    var settledFog: f32;
    var windPhase: vec3<f32>;
    var i_1: i32;
    var station: f32;
    var local_6: i32;
    var q: f32;
    var next: f32;
    var ds: f32;
    var t: f32;
    var footprint: f32;
    var local_7: vec3<f32>;
    var world: vec2<f32>;
    var swellPhase: vec3<f32>;
    var swell: f32;
    var z: f32;
    var drift: vec2<f32>;
    var mass: vec3<f32>;
    var bend: vec3<f32>;
    var coarse: f32;
    var param_16: vec3<f32>;
    var roll: f32;
    var param_17: vec3<f32>;
    var billow: f32;
    var ridge: f32;
    var param_18: vec3<f32>;
    var bankTop: f32;
    var curlP: vec3<f32>;
    var curl: f32;
    var param_19: vec3<f32>;
    var param_20: vec3<f32>;
    var heightBand: f32;
    var cloud: f32;
    var strip: vec2<f32>;
    var loom: vec3<f32>;
    var folded: f32;
    var vapour: f32;
    var edge: f32;
    var param_21: vec3<f32>;
    var param_22: vec3<f32>;
    var swirl: vec3<f32>;
    var detail: vec3<f32>;
    var strand: f32;
    var param_23: vec3<f32>;
    var param_24: vec3<f32>;
    var param_25: vec3<f32>;
    var lift: f32;
    var shell: f32;
    var shape: f32;
    var wispTop: f32;
    var ribbons: f32;
    var blown: vec2<f32>;
    var cellUV: vec3<f32>;
    var cells: vec4<f32>;
    var lift_1: f32;
    var shape_1: f32;
    var scud: f32;
    var fetch: f32;
    var density: f32;
    var gustCell: vec4<f32>;
    var pocket: f32;
    var loft: f32;
    var run: f32;
    var source: f32;
    var crestLift: f32;
    var plumeHeight: f32;
    var plume: f32;
    var fibres: f32;
    var top: f32;
    var inversion: f32;
    var patchCover: f32;
    var shelf: f32;
    var coast: vec2<f32>;
    var foreground: f32;
    var spume: f32;
    var bank: f32;
    var seam: f32;
    var wisp: f32;
    var coastLight: f32;
    var innerGlint: f32;
    var crosswind: f32;
    var downwind: f32;
    var curlHeight: f32;
    var alt: f32;
    var flank: f32;
    var shelf_1: f32;
    var second: f32;
    var scoured: vec3<f32>;
    var fibre: f32;
    var param_26: vec3<f32>;
    var tuft: vec3<f32>;
    var helix: f32;
    var param_27: vec3<f32>;
    var splinter: f32;
    var param_28: vec3<f32>;
    var lint: f32;
    var shred: f32;
    var crestAir: f32;
    var brine: f32;
    var apron: f32;
    var lifted: f32;
    var lipUVW: vec3<f32>;
    var sprayRoll: f32;
    var param_29: vec3<f32>;
    var fillet: f32;
    var param_30: vec3<f32>;
    var breaking: f32;
    var param_31: vec3<f32>;
    var airPocket: f32;
    var surf: f32;
    var seaAir: f32;
    var exposed: f32;
    var clearWaterline: f32;
    var pineAir: f32;
    var shelf_2: f32;
    var rainExt: f32;
    var fallFoot: vec2<f32>;
    var rainCell: vec4<f32>;
    var wet: f32;
    var aloft: f32;
    var breakingShelf: f32;
    var reef: vec2<f32>;
    var plume_1: vec2<f32>;
    var right: vec2<f32>;
    var left: vec2<f32>;
    var source_1: f32;
    var kick: f32;
    var height: f32;
    var attenuation: f32;
    var rim: f32;
    var radiance: vec3<f32>;
    var upwind: vec4<f32>;
    var exposed_1: f32;
    var lane: f32;
    var opening: f32;
    var skySide: f32;
    var skin: f32;
    var marine: vec3<f32>;
    var exposed_2: f32;
    var shade: vec3<f32>;
    var gleam: vec3<f32>;
    var skyline: vec2<f32>;
    var block: vec2<f32>;
    var sun: f32;
    var shade_1: vec3<f32>;
    var illuminated: vec3<f32>;
    var scattered: vec3<f32>;
    var param_32: vec3<f32>;
    var param_33: f32;

    let _e468 = unnamed.uInvRotationVP;
    let _e469 = vUv_1;
    let _e472 = ((_e469 * 2f) - vec2(1f));
    h = (_e468 * vec4<f32>(_e472.x, _e472.y, 1f, 1f));
    let _e477 = h;
    let _e480 = h[3u];
    ray = normalize((_e477.xyz / vec3(_e480)));
    let _e484 = vUv_1;
    param_3 = _e484;
    let _e485 = forwardDepth_u0028_vf2_u003b((&param_3));
    let _e486 = ray;
    let _e488 = unnamed.uForward;
    dist = min(760f, (_e485 / max(0.18f, dot(_e486, _e488))));
    let _e495 = unnamed.uMist[1u];
    let _e500 = unnamed.uMist[0u];
    let _e505 = unnamed.uFogBank[2u];
    let _e509 = unnamed.uMist[2u];
    ceiling = max(mix(((19f + (36f * _e495)) + (5f * _e500)), 129f, _e505), (94f * _e509));
    let _e513 = unnamed.uSea;
    bottom = -(max(6f, _e513));
    let _e517 = ray[1u];
    if (abs(_e517) > 0.0001f) {
        let _e521 = ray[1u];
        local_1 = _e521;
    } else {
        local_1 = 0.0001f;
    }
    let _e522 = local_1;
    invY = (1f / _e522);
    let _e524 = bottom;
    let _e527 = unnamed.uEye[1u];
    let _e529 = invY;
    a = ((_e524 - _e527) * _e529);
    let _e531 = ceiling;
    let _e534 = unnamed.uEye[1u];
    let _e536 = invY;
    b = ((_e531 - _e534) * _e536);
    let _e538 = a;
    let _e539 = b;
    begin = max(0f, min(_e538, _e539));
    let _e542 = dist;
    let _e543 = a;
    let _e544 = b;
    end = min(_e542, max(_e543, _e544));
    let _e547 = end;
    let _e548 = begin;
    if (_e547 <= _e548) {
        o = vec4<f32>(0f, 0f, 0f, 0f);
        return;
    }
    let _e552 = unnamed.uSunDir[1u];
    day = smoothstep(-0.13f, -0.016f, _e552);
    backlight = 0f;
    cloudLight = vec3<f32>(0f, 0f, 0f);
    scatterDir = vec3<f32>(0f, 0f, 0f);
    beam = vec3<f32>(0f, 0f, 0f);
    i = 0i;
    loop {
        let _e554 = i;
        if (_e554 < 2i) {
            let _e556 = i;
            if (_e556 == 0i) {
                let _e558 = day;
                local_2 = _e558;
            } else {
                let _e559 = day;
                local_2 = (1f - _e559);
            }
            let _e561 = local_2;
            weight = _e561;
            let _e562 = weight;
            if (_e562 <= 0f) {
                continue;
            }
            let _e564 = i;
            if (_e564 == 0i) {
                let _e567 = unnamed.uSunDir;
                local_3 = _e567;
            } else {
                let _e569 = unnamed.uMoonDir;
                local_3 = _e569;
            }
            let _e570 = local_3;
            key_1 = _e570;
            let _e571 = key_1;
            toward = normalize((_e571 + vec3<f32>(0f, 0.15f, 0f)));
            let _e574 = weight;
            let _e575 = toward;
            let _e577 = scatterDir;
            scatterDir = (_e577 + (_e575 * _e574));
            let _e579 = weight;
            let _e580 = ray;
            let _e581 = toward;
            let _e586 = backlight;
            backlight = (_e586 + (_e579 * pow(max(dot(_e580, _e581), 0f), 2.6f)));
            let _e588 = ray;
            let _e589 = key_1;
            mu = clamp(dot(_e588, _e589), -1f, 1f);
            let _e592 = mu;
            phase = (0.51f / pow((1.49f - (1.4f * _e592)), 1.5f));
            let _e597 = weight;
            let _e598 = i;
            if (_e598 == 0i) {
                let _e601 = unnamed.uSunCol;
                local_4 = _e601;
            } else {
                let _e603 = unnamed.uMoonCol;
                local_4 = _e603;
            }
            let _e604 = local_4;
            let _e606 = phase;
            let _e610 = key_1[1u];
            let _e613 = beam;
            beam = (_e613 + (((_e604 * _e597) * (0.042f * _e606)) * smoothstep(-0.012f, 0.06f, _e610)));
            let _e615 = weight;
            let _e616 = ray;
            let _e617 = begin;
            param_4 = (_e616 * _e617);
            let _e619 = key_1;
            param_5 = _e619;
            param_6 = 2.3f;
            let _e620 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_4), (&param_5), (&param_6));
            let _e621 = ray;
            let _e622 = begin;
            let _e623 = end;
            param_7 = (_e621 * mix(_e622, _e623, 0.5f));
            let _e626 = key_1;
            param_8 = _e626;
            param_9 = 2.3f;
            let _e627 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_7), (&param_8), (&param_9));
            let _e628 = ray;
            let _e629 = end;
            param_10 = (_e628 * _e629);
            let _e631 = key_1;
            param_11 = _e631;
            param_12 = 2.3f;
            let _e632 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_10), (&param_11), (&param_12));
            let _e635 = cloudLight;
            cloudLight = (_e635 + (vec3<f32>(_e620, _e627, _e632) * _e615));
            continue;
        } else {
            break;
        }
        continuing {
            let _e637 = i;
            i = (_e637 + 1i);
        }
    }
    let _e640 = ray[0u];
    let _e642 = ray[1u];
    let _e647 = ray[2u];
    param_13 = normalize(vec3<f32>(_e640, (0.32f + (0.32f * max(_e642, 0f))), _e647));
    let _e650 = skyProbeUV_u0028_vf3_u003b((&param_13));
    param_14 = _e650;
    param_15 = 3.6f;
    let _e651 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_14), (&param_15));
    skyFill = _e651;
    let _e652 = skyFill;
    let _e655 = unnamed.uLit;
    skyRim = min((_e652 * 1.15f), (_e655 * 1.9f));
    let _e660 = unnamed.uPineMist[2u];
    if (_e660 > 0.001f) {
        let _e662 = ray;
        let _e664 = unnamed.uSunDir;
        local_5 = pow(max(dot(_e662, _e664), 0f), 12f);
    } else {
        local_5 = 0f;
    }
    let _e668 = local_5;
    pinePhase = _e668;
    let _e671 = unnamed.uSwell0_[2u];
    let _e673 = unnamed.uSwell0_;
    let _e676 = unnamed.uEye;
    let _e682 = unnamed.uSwell1_[2u];
    let _e684 = unnamed.uSwell1_;
    let _e687 = unnamed.uEye;
    let _e693 = unnamed.uSwell2_[2u];
    let _e695 = unnamed.uSwell2_;
    let _e698 = unnamed.uEye;
    let _e704 = unnamed.uPhase;
    waveOrigin = (vec3<f32>((_e671 * dot(_e673.xy, _e676.xz)), (_e682 * dot(_e684.xy, _e687.xz)), (_e693 * dot(_e695.xy, _e698.xz))) + _e704);
    let _e708 = unnamed.uSwell0_[2u];
    let _e710 = unnamed.uSwell0_;
    let _e712 = ray;
    let _e718 = unnamed.uSwell1_[2u];
    let _e720 = unnamed.uSwell1_;
    let _e722 = ray;
    let _e728 = unnamed.uSwell2_[2u];
    let _e730 = unnamed.uSwell2_;
    let _e732 = ray;
    waveRate = vec3<f32>((_e708 * dot(_e710.xy, _e712.xz)), (_e718 * dot(_e720.xy, _e722.xz)), (_e728 * dot(_e730.xy, _e732.xz)));
    trans = 1f;
    let _e737 = begin;
    previous = _e737;
    light = vec3<f32>(0f, 0f, 0f);
    let _e739 = unnamed.uEye;
    let _e742 = unnamed.uFogBank;
    innerReef = (1f - smoothstep(735f, 846f, length((_e739.xz - _e742.xy))));
    let _e750 = unnamed.uFogBank[2u];
    let _e752 = unnamed.uEye;
    let _e755 = unnamed.uFogBank;
    reefWeather = (_e750 * (1f - smoothstep(900f, 1320f, length((_e752.xz - _e755.xy)))));
    let _e764 = unnamed.uMist[0u];
    let _e768 = unnamed.uCoastalFog[1u];
    let _e771 = reefWeather;
    blownSpray = ((smoothstep(0.08f, 0.56f, _e764) * (1f - _e768)) * (1f - _e771));
    let _e776 = unnamed.uMist[1u];
    let _e779 = unnamed.uMist[2u];
    let _e784 = unnamed.uMist[0u];
    let _e788 = reefWeather;
    settledFog = (((_e776 * (1f - _e779)) * (1f - smoothstep(0.05f, 0.52f, _e784))) * (1f - _e788));
    let _e793 = unnamed.uSwell0_[2u];
    let _e795 = unnamed.uSwell0_;
    let _e798 = unnamed.uWind;
    let _e803 = unnamed.uSwell1_[2u];
    let _e805 = unnamed.uSwell1_;
    let _e808 = unnamed.uWind;
    let _e813 = unnamed.uSwell2_[2u];
    let _e815 = unnamed.uSwell2_;
    let _e818 = unnamed.uWind;
    windPhase = vec3<f32>((_e793 * dot(_e795.xy, _e798)), (_e803 * dot(_e805.xy, _e808)), (_e813 * dot(_e815.xy, _e818)));
    i_1 = 0i;
    loop {
        let _e822 = i_1;
        if (_e822 < 28i) {
            let _e824 = i_1;
            if (_e824 < 16i) {
                let _e826 = i_1;
                local_6 = (_e826 + 1i);
            } else {
                let _e828 = i_1;
                local_6 = (16i + (2i * (_e828 - 15i)));
            }
            let _e832 = local_6;
            station = f32(_e832);
            let _e834 = station;
            q = (_e834 / 40f);
            let _e836 = end;
            let _e837 = q;
            let _e839 = q;
            next = min(_e836, ((760f * _e837) * (0.06f + (0.94f * _e839))));
            let _e844 = next;
            let _e845 = previous;
            if (_e844 <= _e845) {
                continue;
            }
            let _e847 = next;
            let _e848 = previous;
            ds = (_e847 - _e848);
            let _e850 = previous;
            let _e851 = ds;
            t = (_e850 + (0.5f * _e851));
            let _e854 = next;
            previous = _e854;
            let _e855 = ds;
            let _e856 = station;
            footprint = min(_e855, (1.14f + (0.893f * (_e856 - 0.5f))));
            let _e862 = unnamed.uEye;
            let _e863 = ray;
            let _e864 = t;
            local_7 = (_e862 + (_e863 * _e864));
            let _e867 = local_7;
            let _e870 = unnamed.uWorldOrigin;
            world = (_e867.xz + _e870);
            let _e872 = waveOrigin;
            let _e873 = waveRate;
            let _e874 = t;
            swellPhase = (_e872 + (_e873 * _e874));
            let _e877 = swellPhase;
            let _e881 = unnamed.uSwell0_[3u];
            let _e884 = unnamed.uSwell1_[3u];
            let _e887 = unnamed.uSwell2_[3u];
            swell = dot(sin(_e877), vec3<f32>(_e881, _e884, _e887));
            let _e891 = local_7[1u];
            let _e892 = swell;
            z = (_e891 - (_e892 * 0.85f));
            let _e895 = world;
            let _e897 = unnamed.uTravel;
            drift = (_e895 - (_e897 * 3f));
            let _e901 = drift[0u];
            let _e904 = drift[1u];
            let _e906 = z;
            mass = vec3<f32>((_e901 / 96f), (_e904 / 128f), (_e906 / 27f));
            let _e909 = mass;
            let _e913 = textureSample(uNoise_image, uNoise_sampler, ((_e909 * 0.125f) + vec3(0.23f)));
            bend = (_e913.ywz - vec3(0.5f));
            let _e917 = bend;
            let _e919 = mass;
            mass = (_e919 + (_e917 * 1.6f));
            let _e922 = unnamed.uWind;
            let _e923 = z;
            let _e926 = mass;
            let _e928 = (_e926.xy - ((_e922 * _e923) * 0.0068f));
            mass[0u] = _e928.x;
            mass[1u] = _e928.y;
            let _e933 = mass;
            param_16 = _e933;
            let _e934 = noise3_u0028_vf3_u003b((&param_16));
            coarse = _e934;
            let _e935 = mass;
            let _e937 = bend;
            param_17 = (((_e935 * 2f) + (_e937 * 0.72f)) + vec3(5f));
            let _e942 = noise3_u0028_vf3_u003b((&param_17));
            roll = _e942;
            let _e943 = coarse;
            let _e945 = roll;
            billow = ((0.67f * _e943) + (0.33f * _e945));
            let _e948 = billow;
            let _e950 = mass;
            let _e952 = bend;
            param_18 = (((_e950 * 0.5f) + _e952) + vec3(8.7f));
            let _e956 = noise3_u0028_vf3_u003b((&param_18));
            ridge = ((0.65f * _e948) + (0.35f * _e956));
            let _e961 = unnamed.uMist[1u];
            let _e964 = ridge;
            bankTop = (3f + ((25f + (32f * _e961)) * smoothstep(0.38f, 0.69f, _e964)));
            let _e969 = drift[0u];
            let _e972 = drift[1u];
            let _e974 = z;
            let _e977 = bend;
            curlP = (vec3<f32>((_e969 / 32f), (_e972 / 48f), (_e974 / 9f)) + (_e977 * 2f));
            let _e980 = curlP;
            param_19 = _e980;
            let _e981 = noise3_u0028_vf3_u003b((&param_19));
            let _e983 = curlP;
            param_20 = ((_e983 * 2f) + vec3(5.4f));
            let _e987 = noise3_u0028_vf3_u003b((&param_20));
            curl = ((_e981 * 0.66f) + (_e987 * 0.34f));
            let _e990 = bankTop;
            let _e992 = bankTop;
            let _e993 = z;
            let _e994 = curl;
            heightBand = (1f - smoothstep((_e990 * 0.56f), _e992, (_e993 + ((_e994 - 0.5f) * 13f))));
            let _e1000 = ridge;
            let _e1001 = curl;
            let _e1006 = heightBand;
            cloud = (smoothstep(0.415f, 0.63f, (_e1000 + ((_e1001 - 0.5f) * 0.21f))) * _e1006);
            let _e1008 = world;
            let _e1010 = unnamed.uTravel;
            let _e1014 = unnamed.uWind;
            let _e1015 = z;
            strip = ((_e1008 - (_e1010 * 5f)) - ((_e1014 * max(_e1015, 0f)) * 1.6f));
            let _e1021 = strip[0u];
            let _e1023 = strip[1u];
            let _e1028 = strip[1u];
            let _e1030 = strip[0u];
            let _e1034 = z;
            let _e1037 = bend;
            loom = (vec3<f32>(((_e1021 - (0.25f * _e1023)) / 16f), ((_e1028 + (0.25f * _e1030)) / 32f), (_e1034 / 3.3f)) + (_e1037 * 2f));
            folded = 0.49f;
            vapour = 0f;
            edge = 0f;
            let _e1040 = z;
            let _e1042 = footprint;
            if ((_e1040 < 30f) && (_e1042 < 34f)) {
                let _e1045 = loom;
                param_21 = _e1045;
                let _e1046 = noise3_u0028_vf3_u003b((&param_21));
                let _e1048 = loom;
                let _e1050 = bend;
                param_22 = ((_e1048 * 2f) + (_e1050 * 1.8f));
                let _e1053 = noise3_u0028_vf3_u003b((&param_22));
                let _e1056 = footprint;
                folded = mix(0.49f, ((_e1046 * 0.62f) + (_e1053 * 0.38f)), (1f - smoothstep(10f, 34f, _e1056)));
                let _e1060 = z;
                let _e1062 = footprint;
                if ((_e1060 < 21f) && (_e1062 < 33f)) {
                    let _e1065 = loom;
                    let _e1069 = textureSample(uNoise_image, uNoise_sampler, ((_e1065 * 0.125f) + vec3(0.71f)));
                    swirl = _e1069.ywz;
                    let _e1071 = loom;
                    let _e1073 = swirl;
                    detail = ((_e1071 * 1.75f) + ((_e1073 - vec3(0.5f)) * 3.7f));
                    let _e1078 = detail;
                    param_23 = _e1078;
                    let _e1079 = noise3_u0028_vf3_u003b((&param_23));
                    let _e1081 = detail;
                    let _e1083 = swirl;
                    param_24 = ((_e1081 * 2f) + (_e1083 * 1.5f));
                    let _e1086 = noise3_u0028_vf3_u003b((&param_24));
                    let _e1089 = detail;
                    param_25 = (_e1089 * 4f);
                    let _e1091 = noise3_u0028_vf3_u003b((&param_25));
                    strand = (((0.63f * _e1079) + (0.25f * _e1086)) + (0.12f * _e1091));
                    let _e1095 = swellPhase[0u];
                    let _e1097 = swellPhase[1u];
                    let _e1106 = swirl[1u];
                    lift = ((0.6f + (2.8f * (1f + sin((_e1095 + (0.55f * sin(_e1097))))))) + (2.7f * _e1106));
                    let _e1109 = z;
                    let _e1110 = lift;
                    let _e1114 = swirl[2u];
                    shell = (abs((_e1109 - _e1110)) / (2f + (5f * _e1114)));
                    let _e1118 = strand;
                    let _e1119 = shell;
                    shape = (_e1118 - (0.21f * _e1119));
                    let _e1122 = shape;
                    let _e1124 = folded;
                    let _e1126 = swirl[0u];
                    let _e1131 = footprint;
                    vapour = ((smoothstep(0.39f, 0.64f, _e1122) * smoothstep(0.4f, 0.69f, (_e1124 + (0.09f * _e1126)))) * (1f - smoothstep(10f, 30f, _e1131)));
                    let _e1135 = shape;
                    let _e1139 = swirl[2u];
                    edge = ((1f - smoothstep(0.42f, 0.66f, _e1135)) * (0.48f + (0.52f * _e1139)));
                }
            }
            let _e1144 = unnamed.uSea;
            let _e1147 = folded;
            wispTop = ((1.1f + (_e1144 * 0.26f)) + (5.2f * smoothstep(0.38f, 0.72f, _e1147)));
            let _e1151 = folded;
            let _e1153 = wispTop;
            let _e1155 = wispTop;
            let _e1156 = z;
            ribbons = (smoothstep(0.42f, 0.71f, _e1151) * (1f - smoothstep((_e1153 * 0.33f), _e1155, _e1156)));
            let _e1160 = strip;
            let _e1162 = unnamed.uWind;
            let _e1163 = curl;
            blown = (_e1160 + ((_e1162 * (_e1163 - 0.5f)) * 10f));
            let _e1169 = blown[0u];
            let _e1171 = blown[1u];
            let _e1176 = blown[1u];
            let _e1178 = blown[0u];
            let _e1182 = z;
            let _e1185 = bend;
            cellUV = (vec3<f32>(((_e1169 - (0.25f * _e1171)) / 128f), ((_e1176 + (0.25f * _e1178)) / 192f), (_e1182 / 50f)) + (_e1185 * 0.12f));
            let _e1188 = cellUV;
            let _e1189 = textureSample(uNoise_image, uNoise_sampler, _e1188);
            cells = _e1189;
            let _e1191 = cells[3u];
            let _e1194 = curl;
            lift_1 = ((1f + (13f * _e1191)) + (6f * (_e1194 - 0.42f)));
            let _e1199 = cells[2u];
            let _e1202 = cells[1u];
            let _e1206 = cells[0u];
            let _e1210 = folded;
            let _e1214 = z;
            let _e1215 = lift_1;
            shape_1 = (((((_e1199 * 0.71f) + (_e1202 * 0.29f)) + (0.23f * (_e1206 - 0.5f))) + (0.18f * (_e1210 - 0.5f))) - (abs((_e1214 - _e1215)) / 31f));
            let _e1220 = shape_1;
            let _e1222 = z;
            let _e1225 = z;
            scud = ((smoothstep(0.46f, 0.68f, _e1220) * smoothstep(1f, 4f, _e1222)) * (1f - smoothstep(16f, 30f, _e1225)));
            let _e1229 = t;
            fetch = smoothstep(16f, 115f, _e1229);
            let _e1233 = unnamed.uMist[0u];
            let _e1237 = unnamed.uMist[1u];
            let _e1240 = ribbons;
            let _e1244 = unnamed.uMist[0u];
            let _e1248 = unnamed.uMist[1u];
            let _e1251 = vapour;
            let _e1253 = t;
            density = ((((_e1233 * 0.0027f) + (_e1237 * 0.0022f)) * _e1240) + ((((_e1244 * 0.045f) + (_e1248 * 0.035f)) * _e1251) * smoothstep(5f, 27f, _e1253)));
            let _e1259 = unnamed.uCoastalFog[0u];
            let _e1261 = t;
            let _e1265 = density;
            density = (_e1265 * (1f - ((0.54f * _e1259) * smoothstep(46f, 165f, _e1261))));
            let _e1269 = unnamed.uCoastalFog[0u];
            let _e1272 = fetch;
            let _e1276 = unnamed.uMist[0u];
            let _e1280 = unnamed.uMist[1u];
            let _e1283 = cloud;
            let _e1287 = unnamed.uMist[1u];
            let _e1289 = heightBand;
            let _e1294 = unnamed.uMist[0u];
            let _e1298 = unnamed.uMist[1u];
            let _e1301 = scud;
            let _e1305 = density;
            density = (_e1305 + (((1f - (0.81f * _e1269)) * _e1272) * (((((_e1276 * 0.0028f) + (_e1280 * 0.0068f)) * _e1283) + ((_e1287 * 0.00022f) * _e1289)) + (((_e1294 * 0.013f) + (_e1298 * 0.028f)) * _e1301))));
            let _e1307 = blownSpray;
            if (_e1307 > 0.001f) {
                let _e1309 = drift;
                let _e1311 = unnamed.uWind;
                let _e1312 = z;
                let _e1316 = ((_e1309 - ((_e1311 * _e1312) * 0.9f)) / vec2<f32>(512f, 384f));
                let _e1317 = z;
                let _e1323 = textureSample(uNoise_image, uNoise_sampler, vec3<f32>(_e1316.x, _e1316.y, (0.38f + (_e1317 / 112f))));
                gustCell = _e1323;
                let _e1325 = gustCell[1u];
                let _e1328 = gustCell[2u];
                let _e1331 = curl;
                pocket = smoothstep(0.37f, 0.68f, (((0.63f * _e1325) + (0.37f * _e1328)) + (0.2f * (_e1331 - 0.5f))));
                let _e1337 = local_7[1u];
                loft = max(_e1337, 0f);
                let _e1339 = loft;
                let _e1342 = curl;
                run = ((3f + (2.5f * _e1339)) + (8f * _e1342));
                let _e1345 = swellPhase;
                let _e1346 = run;
                let _e1347 = windPhase;
                let _e1353 = unnamed.uSwell0_[3u];
                let _e1356 = unnamed.uSwell1_[3u];
                let _e1359 = unnamed.uSwell2_[3u];
                source = dot(sin((_e1345 - (_e1347 * _e1346))), vec3<f32>(_e1353, _e1356, _e1359));
                let _e1362 = source;
                let _e1364 = unnamed.uSea;
                crestLift = smoothstep(-0.04f, 0.34f, (_e1362 / max(0.5f, _e1364)));
                let _e1368 = source;
                let _e1370 = run;
                let _e1372 = gustCell[3u];
                plumeHeight = ((_e1368 + 0.7f) + (_e1370 * (0.09f + (0.19f * _e1372))));
                let _e1378 = local_7[1u];
                let _e1379 = plumeHeight;
                let _e1384 = gustCell[1u];
                plume = exp((-(abs((_e1378 - _e1379))) / (0.85f + (2.4f * _e1384))));
                let _e1389 = folded;
                let _e1391 = curl;
                let _e1395 = cells[2u];
                fibres = smoothstep(0.31f, 0.69f, (((0.48f * _e1389) + (0.32f * _e1391)) + (0.2f * _e1395)));
                let _e1399 = density;
                let _e1400 = density;
                let _e1401 = pocket;
                let _e1403 = pocket;
                let _e1405 = pocket;
                let _e1409 = t;
                let _e1412 = pocket;
                let _e1414 = crestLift;
                let _e1416 = plume;
                let _e1418 = fibres;
                let _e1420 = t;
                let _e1424 = blownSpray;
                density = mix(_e1399, (((_e1400 * (0.027f + (((0.29f * _e1401) * _e1403) * _e1405))) * smoothstep(5f, 32f, _e1409)) + (((((0.02f * _e1412) * _e1414) * _e1416) * _e1418) * smoothstep(9f, 36f, _e1420))), _e1424);
            }
            let _e1426 = t;
            let _e1431 = unnamed.uCoastalFog[1u];
            let _e1433 = z;
            let _e1435 = unnamed.uSea;
            let _e1440 = density;
            density = (_e1440 * (mix(1f, mix(0.085f, 0.48f, smoothstep(18f, 115f, _e1426)), _e1431) * smoothstep(-4f, 1f, (_e1433 + (_e1435 * 0.42f)))));
            let _e1442 = settledFog;
            if (_e1442 > 0.001f) {
                let _e1446 = unnamed.uMist[1u];
                let _e1449 = ridge;
                top = ((2.2f + (9f * _e1446)) * (0.45f + (1.25f * _e1449)));
                let _e1453 = top;
                let _e1455 = top;
                let _e1457 = z;
                let _e1458 = curl;
                inversion = (1f - smoothstep((_e1453 * 0.35f), (_e1455 + 1.5f), (_e1457 + (1.9f * (_e1458 - 0.5f)))));
                let _e1464 = billow;
                let _e1465 = curl;
                patchCover = smoothstep(0.31f, 0.63f, (_e1464 + (0.17f * (_e1465 - 0.5f))));
                let _e1470 = settledFog;
                let _e1471 = inversion;
                let _e1473 = patchCover;
                let _e1475 = fetch;
                let _e1479 = unnamed.uPineMist[2u];
                shelf = ((((_e1470 * _e1471) * _e1473) * _e1475) * (1f - _e1479));
                let _e1482 = shelf;
                let _e1484 = z;
                let _e1487 = density;
                density = (_e1487 + ((0.0024f * _e1482) * smoothstep(-2f, 1f, _e1484)));
            }
            let _e1489 = local_7;
            let _e1492 = unnamed.uFogBank;
            coast = (_e1489.xz - _e1492.xy);
            let _e1495 = t;
            foreground = smoothstep(25f, 135f, _e1495);
            let _e1497 = vapour;
            let _e1499 = z;
            spume = (smoothstep(0.3f, 0.77f, _e1497) * (1f - smoothstep(1.4f, 5.8f, _e1499)));
            let _e1505 = unnamed.uFogBank[2u];
            let _e1506 = coast;
            let _e1511 = foreground;
            let _e1512 = foreground;
            let _e1515 = spume;
            let _e1518 = innerReef;
            bank = ((_e1505 * (1f - smoothstep(620f, 1100f, length(_e1506)))) * mix(_e1511, (1f - ((0.48f * (1f - _e1512)) * _e1515)), _e1518));
            seam = 0f;
            wisp = 0f;
            coastLight = 0f;
            innerGlint = 0f;
            let _e1521 = bank;
            if (_e1521 > 0.001f) {
                let _e1523 = coast;
                crosswind = dot(_e1523, vec2<f32>(0.727f, -0.687f));
                let _e1525 = coast;
                downwind = dot(_e1525, vec2<f32>(0.687f, 0.727f));
                let _e1527 = curl;
                let _e1530 = crosswind;
                let _e1532 = downwind;
                curlHeight = ((14f * (_e1527 - 0.48f)) + (8f * sin(((_e1530 * 0.017f) + (_e1532 * 0.013f)))));
                let _e1538 = z;
                let _e1539 = crosswind;
                let _e1542 = downwind;
                let _e1545 = curlHeight;
                alt = (_e1538 - (((22f + (0.22f * _e1539)) - (0.073f * _e1542)) + _e1545));
                let _e1548 = downwind;
                let _e1552 = downwind;
                flank = exp((-(((_e1548 - 110f) / 167f)) * ((_e1552 - 110f) / 167f)));
                let _e1557 = alt;
                let _e1558 = roll;
                let _e1563 = alt;
                let _e1564 = roll;
                let _e1570 = flank;
                shelf_1 = (exp((-((_e1557 / (12f + (12f * _e1558)))) * (_e1563 / (12f + (12f * _e1564))))) * _e1570);
                let _e1572 = alt;
                let _e1574 = curl;
                let _e1579 = alt;
                let _e1581 = curl;
                let _e1586 = downwind;
                let _e1589 = downwind;
                second = exp(((-((((_e1572 - 33f) - (12f * _e1574)) / 15f)) * (((_e1579 - 33f) - (12f * _e1581)) / 15f)) - (((_e1586 + 53f) / 96f) * ((_e1589 + 53f) / 96f))));
                let _e1595 = crosswind;
                let _e1597 = alt;
                let _e1599 = downwind;
                let _e1602 = bend;
                scoured = (vec3<f32>((_e1595 * 0.051f), (_e1597 * 0.119f), (_e1599 * 0.059f)) + (_e1602 * 0.9f));
                let _e1605 = scoured;
                let _e1606 = curl;
                let _e1608 = roll;
                param_26 = (_e1605 + vec3<f32>((_e1606 * 2.1f), (_e1608 * 1.42f), 0f));
                let _e1612 = noise3_u0028_vf3_u003b((&param_26));
                fibre = _e1612;
                let _e1613 = crosswind;
                let _e1614 = downwind;
                let _e1618 = z;
                let _e1619 = crosswind;
                let _e1622 = downwind;
                let _e1626 = downwind;
                tuft = vec3<f32>(((_e1613 + (0.11f * _e1614)) / 11.8f), (((_e1618 - (0.32f * _e1619)) + (0.055f * _e1622)) / 4.85f), (_e1626 / 61f));
                let _e1629 = tuft;
                let _e1630 = roll;
                let _e1632 = curl;
                let _e1634 = fibre;
                param_27 = (_e1629 + vec3<f32>((0.71f * _e1630), (1.8f * _e1632), (0.33f * _e1634)));
                let _e1638 = noise3_u0028_vf3_u003b((&param_27));
                helix = _e1638;
                let _e1639 = tuft;
                let _e1641 = helix;
                let _e1642 = roll;
                let _e1644 = fibre;
                param_28 = ((_e1639 * 1.89f) + vec3<f32>(_e1641, (-1.16f * _e1642), _e1644));
                let _e1647 = noise3_u0028_vf3_u003b((&param_28));
                splinter = _e1647;
                let _e1648 = helix;
                let _e1650 = splinter;
                lint = ((0.63f * _e1648) + (0.37f * _e1650));
                let _e1653 = curl;
                let _e1655 = fibre;
                let _e1658 = lint;
                shred = (((0.33f * _e1653) + (0.4f * _e1655)) + (0.27f * _e1658));
                let _e1661 = shelf_1;
                let _e1662 = shred;
                seam = (_e1661 * smoothstep(0.32f, 0.69f, _e1662));
                let _e1665 = second;
                let _e1666 = shred;
                let _e1668 = ridge;
                wisp = (_e1665 * smoothstep(0.43f, 0.73f, ((0.65f * _e1666) + (0.35f * _e1668))));
                let _e1673 = ribbons;
                let _e1675 = scud;
                let _e1678 = vapour;
                crestAir = (((0.00082f * _e1673) + (0.0018f * _e1675)) + (0.0042f * _e1678));
                let _e1681 = downwind;
                let _e1685 = downwind;
                let _e1689 = z;
                let _e1691 = curl;
                let _e1695 = z;
                let _e1697 = curl;
                brine = exp(((-(((_e1681 - 312f) / 94f)) * ((_e1685 - 312f) / 94f)) - ((((_e1689 - 6f) - (6f * _e1691)) / 11f) * (((_e1695 - 6f) - (6f * _e1697)) / 11f))));
                let _e1704 = ridge;
                let _e1706 = fibre;
                let _e1710 = brine;
                brine = (_e1710 * smoothstep(0.26f, 0.61f, ((0.51f * _e1704) + (0.49f * _e1706))));
                let _e1712 = downwind;
                let _e1716 = downwind;
                let _e1721 = lint;
                let _e1724 = z;
                let _e1727 = z;
                apron = (((exp((-(((_e1712 - 282f) / 122f)) * ((_e1716 - 282f) / 122f))) * smoothstep(0.36f, 0.66f, _e1721)) * smoothstep(-3f, 3.5f, _e1724)) * (1f - smoothstep(14f, 74f, _e1727)));
                let _e1731 = fetch;
                let _e1732 = seam;
                let _e1734 = wisp;
                let _e1737 = brine;
                let _e1740 = apron;
                lifted = (_e1731 * ((((0.017f * _e1732) + (0.021f * _e1734)) + (0.022f * _e1737)) + (0.013f * _e1740)));
                let _e1744 = innerReef;
                if (_e1744 > 0.001f) {
                    let _e1746 = crosswind;
                    let _e1748 = z;
                    let _e1749 = crosswind;
                    let _e1752 = downwind;
                    let _e1756 = downwind;
                    let _e1761 = unnamed.uTravel[0u];
                    let _e1764 = curl;
                    let _e1768 = unnamed.uTravel[1u];
                    lipUVW = (vec3<f32>((_e1746 / 43f), (((_e1748 - (0.34f * _e1749)) + (0.035f * _e1752)) / 14f), (_e1756 / 79f)) + vec3<f32>((-(_e1761) * 0.033f), (1.33f * _e1764), (_e1768 * 0.02f)));
                    let _e1772 = lipUVW;
                    let _e1773 = bend;
                    param_29 = (_e1772 + (_e1773 * 1.9f));
                    let _e1776 = noise3_u0028_vf3_u003b((&param_29));
                    sprayRoll = _e1776;
                    let _e1777 = lipUVW;
                    let _e1779 = sprayRoll;
                    let _e1781 = lint;
                    let _e1782 = fibre;
                    param_30 = ((_e1777 * 2.83f) + vec3<f32>((2.1f * _e1779), _e1781, -(_e1782)));
                    let _e1786 = noise3_u0028_vf3_u003b((&param_30));
                    fillet = _e1786;
                    let _e1787 = lipUVW;
                    let _e1789 = fillet;
                    let _e1791 = fibre;
                    let _e1793 = lint;
                    param_31 = ((_e1787 * 6.8f) + vec3<f32>((1.4f * _e1789), (1.9f * _e1791), _e1793));
                    let _e1796 = noise3_u0028_vf3_u003b((&param_31));
                    breaking = smoothstep(0.36f, 0.8f, _e1796);
                    let _e1798 = sprayRoll;
                    let _e1800 = lint;
                    let _e1803 = fillet;
                    airPocket = smoothstep(0.34f, 0.73f, (((0.56f * _e1798) + (0.29f * _e1800)) + (0.15f * _e1803)));
                    let _e1807 = z;
                    let _e1809 = t;
                    surf = (smoothstep(2f, 13f, _e1807) * smoothstep(43f, 145f, _e1809));
                    let _e1812 = airPocket;
                    let _e1815 = innerReef;
                    let _e1816 = surf;
                    let _e1819 = lifted;
                    lifted = (_e1819 * mix(1f, (0.1f + (1.57f * _e1812)), (_e1815 * _e1816)));
                    let _e1821 = innerReef;
                    let _e1822 = surf;
                    let _e1824 = airPocket;
                    let _e1826 = fillet;
                    let _e1829 = breaking;
                    let _e1833 = z;
                    let _e1837 = crosswind;
                    innerGlint = ((_e1821 * _e1822) * (((_e1824 - 0.51f) * ((0.53f + (0.53f * _e1826)) + (0.37f * _e1829))) - ((0.29f * (1f - smoothstep(12f, 52f, _e1833))) * (1f - (0.84f * exp(-(pow(abs(((_e1837 + 120f) / 62f)), 2f))))))));
                }
                let _e1849 = crestAir;
                let _e1850 = lifted;
                let _e1852 = z;
                let _e1854 = unnamed.uSea;
                seaAir = ((_e1849 + _e1850) * smoothstep(-4f, 1f, (_e1852 + (_e1854 * 0.42f))));
                let _e1859 = density;
                let _e1860 = seaAir;
                let _e1861 = bank;
                density = mix(_e1859, _e1860, _e1861);
                let _e1863 = lint;
                let _e1864 = fibre;
                let _e1867 = ridge;
                exposed = smoothstep(0.35f, 0.71f, ((_e1863 + (0.13f * _e1864)) - (0.09f * _e1867)));
                let _e1871 = curl;
                let _e1874 = fibre;
                let _e1877 = exposed;
                let _e1880 = fibre;
                let _e1883 = shelf_1;
                let _e1886 = brine;
                let _e1889 = apron;
                let _e1891 = exposed;
                coastLight = ((((((0.07f + (0.18f * _e1871)) + (0.12f * _e1874)) + (0.28f * _e1877)) + ((0.49f * smoothstep(0.32f, 0.7f, _e1880)) * _e1883)) + (0.17f * _e1886)) + ((0.2f * _e1889) * _e1891));
            }
            let _e1896 = unnamed.uFogBank[3u];
            let _e1897 = coast;
            clearWaterline = (_e1896 * (1f - smoothstep(950f, 1520f, length(_e1897))));
            let _e1902 = z;
            let _e1905 = clearWaterline;
            let _e1907 = density;
            density = (_e1907 * mix(1f, mix(0.21f, 0.84f, smoothstep(8f, 52f, _e1902)), _e1905));
            let _e1911 = unnamed.uPineMist[2u];
            let _e1912 = local_7;
            let _e1915 = unnamed.uPineMist;
            pineAir = (_e1911 * (1f - smoothstep(105f, 225f, length((_e1912.xz - _e1915.xy)))));
            let _e1922 = pineAir;
            if (_e1922 > 0.001f) {
                let _e1924 = z;
                let _e1925 = curl;
                shelf_2 = exp((-(abs((_e1924 - (7f + (7f * _e1925))))) * 0.09f));
                let _e1933 = pineAir;
                let _e1935 = shelf_2;
                let _e1937 = cloud;
                let _e1941 = fetch;
                let _e1943 = density;
                density = (_e1943 + ((((_e1933 * 0.0031f) * _e1935) * (0.38f + (1.2f * _e1937))) * _e1941));
            }
            rainExt = 0f;
            let _e1947 = unnamed.uMist[2u];
            if (_e1947 > 0.001f) {
                let _e1949 = world;
                let _e1951 = unnamed.uTravel;
                let _e1955 = unnamed.uWind;
                let _e1957 = local_7[1u];
                let _e1962 = unnamed.uMist[3u];
                fallFoot = ((_e1949 - (_e1951 * 4f)) + ((_e1955 * max(_e1957, 0f)) * _e1962));
                let _e1965 = fallFoot;
                let _e1966 = (_e1965 / vec2<f32>(384f, 512f));
                let _e1968 = local_7[1u];
                let _e1974 = textureSample(uNoise_image, uNoise_sampler, vec3<f32>(_e1966.x, _e1966.y, (0.43f + (_e1968 / 320f))));
                rainCell = _e1974;
                let _e1976 = rainCell[1u];
                let _e1979 = rainCell[2u];
                let _e1982 = curl;
                wet = smoothstep(0.3f, 0.73f, (((0.66f * _e1976) + (0.34f * _e1979)) + (0.13f * (_e1982 - 0.5f))));
                let _e1989 = unnamed.uMist[2u];
                let _e1993 = unnamed.uMist[2u];
                let _e1996 = local_7[1u];
                aloft = (1f - smoothstep((18f * _e1989), (94f * _e1993), _e1996));
                let _e2001 = unnamed.uMist[2u];
                let _e2003 = wet;
                let _e2005 = wet;
                let _e2007 = aloft;
                let _e2009 = fetch;
                let _e2011 = bank;
                let _e2014 = z;
                let _e2016 = unnamed.uSea;
                rainExt = (((((((0.0023f * _e2001) * _e2003) * _e2005) * _e2007) * _e2009) * (1f - _e2011)) * smoothstep(-4f, 1f, (_e2014 + (_e2016 * 0.42f))));
                let _e2021 = rainExt;
                let _e2022 = density;
                density = (_e2022 + _e2021);
            }
            breakingShelf = 0f;
            let _e2026 = unnamed.uTabletSpray[2u];
            let _e2028 = z;
            if ((_e2026 > 0.001f) && (_e2028 < 11f)) {
                let _e2031 = local_7;
                let _e2034 = unnamed.uTabletSpray;
                reef = (_e2031.xz - _e2034.xy);
                let _e2037 = reef;
                let _e2039 = unnamed.uWind;
                let _e2040 = z;
                plume_1 = (_e2037 - ((_e2039 * max(0f, _e2040)) * 1.32f));
                let _e2045 = plume_1;
                right = ((_e2045 - vec2<f32>(18f, 21f)) / vec2<f32>(22f, 16f));
                let _e2048 = plume_1;
                left = ((_e2048 - vec2<f32>(-17f, 25f)) / vec2<f32>(19f, 13f));
                let _e2051 = right;
                let _e2052 = right;
                let _e2056 = left;
                let _e2057 = left;
                source_1 = max(exp(-(dot(_e2051, _e2052))), (0.77f * exp(-(dot(_e2056, _e2057)))));
                let _e2063 = swell;
                let _e2065 = unnamed.uSea;
                kick = (0.45f + (0.55f * smoothstep(-0.45f, 0.48f, (_e2063 / max(0.25f, (_e2065 * 0.5f))))));
                let _e2072 = curl;
                let _e2074 = kick;
                let _e2077 = folded;
                height = ((1.55f + ((4.9f * _e2072) * _e2074)) + (1.8f * _e2077));
                let _e2082 = unnamed.uTabletSpray[2u];
                let _e2083 = source_1;
                let _e2085 = height;
                let _e2086 = z;
                let _e2091 = folded;
                let _e2093 = curl;
                let _e2098 = kick;
                breakingShelf = ((((_e2082 * _e2083) * (1f - smoothstep(0.7f, _e2085, max(_e2086, 0f)))) * smoothstep(0.23f, 0.76f, ((0.66f * _e2091) + (0.34f * _e2093)))) * (0.42f + (0.58f * _e2098)));
                let _e2102 = breakingShelf;
                let _e2104 = density;
                density = (_e2104 + (0.094f * _e2102));
            }
            let _e2106 = density;
            let _e2108 = ds;
            attenuation = exp((-(_e2106) * _e2108));
            let _e2111 = cloud;
            let _e2114 = curl;
            let _e2117 = heightBand;
            let _e2119 = roll;
            let _e2122 = backlight;
            rim = clamp(((((0.56f - (0.74f * _e2111)) + (0.38f * _e2114)) + ((0.3f * _e2117) * _e2119)) + (_e2122 * 0.42f)), 0f, 1f);
            let _e2127 = unnamed.uShade;
            let _e2129 = unnamed.uLit;
            let _e2130 = rim;
            radiance = mix(_e2127, _e2129, vec3(_e2130));
            let _e2133 = radiance;
            let _e2135 = unnamed.uLit;
            let _e2136 = edge;
            let _e2140 = vapour;
            radiance = mix(_e2133, (_e2135 * (1f + (_e2136 * 0.6f))), vec3((smoothstep(0.045f, 0.46f, _e2140) * 0.84f)));
            let _e2145 = scud;
            if (_e2145 > 0.01f) {
                let _e2147 = cellUV;
                let _e2149 = scatterDir[0u];
                let _e2152 = scatterDir[2u];
                let _e2155 = scatterDir[1u];
                let _e2161 = textureSample(uNoise_image, uNoise_sampler, (_e2147 + (vec3<f32>((_e2149 / 128f), (_e2152 / 192f), (max(0.35f, _e2155) / 50f)) * 6f)));
                upwind = _e2161;
                let _e2163 = cells[2u];
                let _e2165 = upwind[2u];
                let _e2169 = curl;
                let _e2173 = backlight;
                exposed_1 = clamp((((0.56f + ((_e2163 - _e2165) * 1.6f)) + (0.4f * (_e2169 - 0.45f))) + (_e2173 * 0.25f)), 0f, 1f);
                let _e2177 = radiance;
                let _e2179 = unnamed.uShade;
                let _e2182 = unnamed.uLit;
                let _e2184 = exposed_1;
                let _e2187 = scud;
                radiance = mix(_e2177, mix((_e2179 * 0.85f), (_e2182 * 1.23f), vec3(_e2184)), vec3(smoothstep(0.02f, 0.65f, _e2187)));
            }
            let _e2191 = t;
            let _e2192 = begin;
            let _e2194 = end;
            let _e2195 = begin;
            lane = ((_e2191 - _e2192) / max(1f, (_e2194 - _e2195)));
            let _e2200 = cloudLight[0u];
            let _e2202 = cloudLight[1u];
            let _e2203 = lane;
            let _e2208 = cloudLight[2u];
            let _e2209 = lane;
            opening = mix(mix(_e2200, _e2202, min((2f * _e2203), 1f)), _e2208, max(((2f * _e2209) - 1f), 0f));
            let _e2214 = edge;
            let _e2217 = backlight;
            let _e2220 = cloud;
            skySide = clamp((((0.23f + (0.44f * _e2214)) + (0.25f * _e2217)) - (0.18f * _e2220)), 0f, 0.86f);
            let _e2224 = radiance;
            let _e2225 = opening;
            let _e2229 = skyRim;
            let _e2230 = skySide;
            let _e2231 = opening;
            radiance = mix((_e2224 * (0.73f + (0.27f * _e2225))), _e2229, vec3((_e2230 * (0.44f + (0.42f * _e2231)))));
            let _e2239 = unnamed.uCoastalFog[1u];
            if (_e2239 > 0.001f) {
                let _e2241 = cloud;
                let _e2244 = edge;
                skin = ((1f - smoothstep(0.06f, 0.8f, _e2241)) * (0.57f + (0.43f * _e2244)));
                let _e2248 = radiance;
                let _e2249 = skin;
                let _e2252 = opening;
                let _e2256 = skyRim;
                let _e2257 = skin;
                let _e2259 = backlight;
                let _e2263 = opening;
                marine = ((_e2248 * ((0.69f + (0.2f * _e2249)) + (0.11f * _e2252))) + (((_e2256 * _e2257) * (0.13f + (0.61f * _e2259))) * (0.67f + (0.33f * _e2263))));
                let _e2268 = radiance;
                let _e2269 = marine;
                let _e2272 = unnamed.uCoastalFog[1u];
                radiance = mix(_e2268, _e2269, vec3(_e2272));
            }
            let _e2275 = cloud;
            let _e2278 = curl;
            exposed_2 = ((1f - (0.78f * _e2275)) * (0.42f + (0.58f * _e2278)));
            let _e2282 = beam;
            let _e2283 = opening;
            let _e2285 = exposed_2;
            let _e2287 = radiance;
            radiance = (_e2287 + ((_e2282 * _e2283) * _e2285));
            let _e2289 = bank;
            if (_e2289 > 0.001f) {
                let _e2292 = unnamed.uShade;
                shade = (_e2292 * vec3<f32>(0.49f, 0.51f, 0.49f));
                let _e2295 = unnamed.uLit;
                gleam = (_e2295 * vec3<f32>(0.65f, 0.66f, 0.63f));
                let _e2297 = innerGlint;
                let _e2301 = gleam;
                gleam = (_e2301 * (1f + (0.54f * max(0f, _e2297))));
                let _e2303 = radiance;
                let _e2304 = shade;
                let _e2305 = gleam;
                let _e2306 = coastLight;
                let _e2307 = wisp;
                let _e2310 = innerGlint;
                let _e2315 = bank;
                radiance = mix(_e2303, mix(_e2304, _e2305, vec3(clamp(((_e2306 + (0.12f * _e2307)) + _e2310), 0f, 1f))), vec3(_e2315));
            }
            let _e2318 = pineAir;
            if (_e2318 > 0.001f) {
                let _e2320 = local_7;
                let _e2323 = unnamed.uPineMist;
                let _e2330 = textureSample(uPineShadow_image, uPineShadow_sampler, (((_e2320.xz - _e2323.xy) / vec2(480f)) + vec2(0.5f)));
                skyline = (_e2330.xy * 63.75f);
                let _e2334 = local_7[1u];
                let _e2338 = local_7[1u];
                let _e2341 = skyline;
                let _e2343 = skyline;
                block = (smoothstep(vec2((_e2334 - 1.1f)), vec2((_e2338 + 1.1f)), _e2341) * smoothstep(vec2<f32>(0f, 0f), vec2<f32>(0.7f, 0.7f), _e2343));
                let _e2347 = block[0u];
                let _e2349 = block[1u];
                sun = (1f - max(_e2347, (0.74f * _e2349)));
                let _e2354 = unnamed.uShade;
                let _e2356 = curl;
                shade_1 = ((_e2354 * vec3<f32>(0.72f, 0.85f, 1f)) * (0.72f + (0.32f * _e2356)));
                let _e2360 = shade_1;
                let _e2362 = unnamed.uSunCol;
                let _e2364 = pinePhase;
                let _e2366 = sun;
                let _e2367 = pinePhase;
                let _e2373 = curl;
                illuminated = (_e2360 + (((_e2362 * vec3<f32>(1.24f, 0.84f, 0.58f)) * ((0.24f * _e2364) + (_e2366 * (0.13f + (3f * _e2367))))) * (0.63f + (0.59f * _e2373))));
                let _e2378 = radiance;
                let _e2379 = illuminated;
                let _e2380 = pineAir;
                radiance = mix(_e2378, _e2379, vec3(_e2380));
            }
            let _e2383 = rainExt;
            if (_e2383 > 0f) {
                let _e2386 = unnamed.uShade;
                let _e2387 = skyRim;
                let _e2388 = backlight;
                let _e2391 = opening;
                scattered = mix(_e2386, _e2387, vec3(((0.36f + (0.34f * _e2388)) + (0.19f * _e2391))));
                let _e2396 = radiance;
                let _e2397 = scattered;
                let _e2398 = rainExt;
                let _e2399 = density;
                radiance = mix(_e2396, _e2397, vec3((_e2398 / max(_e2399, 0.0000001f))));
            }
            let _e2404 = radiance;
            let _e2406 = unnamed.uLit;
            let _e2408 = curl;
            let _e2412 = breakingShelf;
            radiance = mix(_e2404, ((_e2406 * vec3<f32>(0.94f, 1.02f, 1.04f)) * (1.04f + (0.36f * _e2408))), vec3(min(1f, (_e2412 * 2.1f))));
            let _e2419 = unnamed.uStrike[3u];
            if (_e2419 > 0.001f) {
                let _e2421 = local_7;
                param_32 = _e2421;
                param_33 = 0f;
                let _e2422 = lightningSource_u0028_vf3_u003b_f1_u003b((&param_32), (&param_33));
                let _e2424 = radiance;
                radiance = (_e2424 + (_e2422 * 0.7f));
            }
            let _e2426 = trans;
            let _e2427 = attenuation;
            let _e2430 = radiance;
            let _e2432 = light;
            light = (_e2432 + (_e2430 * (_e2426 * (1f - _e2427))));
            let _e2434 = attenuation;
            let _e2435 = trans;
            trans = (_e2435 * _e2434);
            let _e2437 = trans;
            let _e2439 = next;
            let _e2440 = end;
            if ((_e2437 < 0.025f) || (_e2439 >= _e2440)) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e2443 = i_1;
            i_1 = (_e2443 + 1i);
        }
    }
    let _e2445 = light;
    let _e2446 = trans;
    o = vec4<f32>(_e2445.x, _e2445.y, _e2445.z, (1f - _e2446));
    return;
}

@fragment 
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    vUv_1 = vUv;
    main_1();
    let _e3 = o;
    return _e3;
}
