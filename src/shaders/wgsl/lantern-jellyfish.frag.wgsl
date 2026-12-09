// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "lantern jellyfish" (frag, GLSL sha256 06c435ec9ea6).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uAmbient: vec3<f32>,
    uSunlight: vec3<f32>,
    uVis: vec2<f32>,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vWater_1: vec3<f32>;
var<private> vLife_1: vec4<f32>;
var<private> vWaterN_1: vec3<f32>;
var<private> vCenter_1: vec3<f32>;
var<private> vRadius_1: f32;
var<private> o: vec4<f32>;

fn armDistance2_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(ro: ptr<function, vec3<f32>>, rd: ptr<function, vec3<f32>>, a: ptr<function, vec3<f32>>, b: ptr<function, vec3<f32>>) -> f32 {
    var axis: vec3<f32>;
    var w: vec3<f32>;
    var across: vec3<f32>;
    var off: vec3<f32>;
    var t: f32;
    var delta: vec3<f32>;

    let _e13 = (*b);
    let _e14 = (*a);
    axis = (_e13 - _e14);
    let _e16 = (*a);
    let _e17 = (*ro);
    w = (_e16 - _e17);
    let _e19 = axis;
    let _e20 = (*rd);
    let _e21 = (*rd);
    let _e22 = axis;
    across = (_e19 - (_e20 * dot(_e21, _e22)));
    let _e26 = w;
    let _e27 = (*rd);
    let _e28 = (*rd);
    let _e29 = w;
    off = (_e26 - (_e27 * dot(_e28, _e29)));
    let _e33 = off;
    let _e34 = across;
    let _e37 = across;
    let _e38 = across;
    t = clamp((-(dot(_e33, _e34)) / max(0.0001f, dot(_e37, _e38))), 0f, 1f);
    let _e43 = off;
    let _e44 = across;
    let _e45 = t;
    delta = (_e43 + (_e44 * _e45));
    let _e48 = delta;
    let _e49 = delta;
    return dot(_e48, _e49);
}

fn main_1() {
    var eye: vec3<f32>;
    var range: f32;
    var trans: f32;
    var waterN: vec3<f32>;
    var rd_1: vec3<f32>;
    var ro_1: vec3<f32>;
    var phase: f32;
    var seed: f32;
    var pulse: f32;
    var width: f32;
    var height: f32;
    var lean: f32;
    var yaw: f32;
    var turn: mat2x2<f32>;
    var scaled: vec3<f32>;
    var a_1: vec3<f32>;
    var b_1: vec3<f32>;
    var A: f32;
    var B: f32;
    var disc: f32;
    var pixel: f32;
    var veil: f32;
    var lip: f32;
    var canals: f32;
    var stomach: f32;
    var root: f32;
    var i: i32;
    var t_1: f32;
    var local: f32;
    var p: vec3<f32>;
    var angle: f32;
    var radial: f32;
    var lobes: f32;
    var margin: f32;
    var lower: f32;
    var normal: vec3<f32>;
    var facing: f32;
    var wall: f32;
    var optical: f32;
    var radialFlow: f32;
    var canalAngle: f32;
    var stem: f32;
    var fork: f32;
    var channel: f32;
    var flare: f32;
    var visible: f32;
    var core: vec2<f32>;
    var quarter: f32;
    var angle_1: f32;
    var q: vec2<f32>;
    var ring: f32;
    var foot: vec2<f32>;
    var arms: f32;
    var filaments: f32;
    var i_1: i32;
    var oral: bool;
    var index: f32;
    var angle_2: f32;
    var axis_1: vec2<f32>;
    var across_1: vec2<f32>;
    var len: f32;
    var radius: f32;
    var prev: vec3<f32>;
    var tail: vec3<f32>;
    var param: vec3<f32>;
    var param_1: vec3<f32>;
    var param_2: vec3<f32>;
    var param_3: vec3<f32>;
    var j: i32;
    var d: f32;
    var lag: f32;
    var opening: f32;
    var sweep: f32;
    var endXZ: vec2<f32>;
    var end: vec3<f32>;
    var widthAt: f32;
    var local_1: f32;
    var radius2_: f32;
    var signal: f32;
    var param_4: vec3<f32>;
    var param_5: vec3<f32>;
    var param_6: vec3<f32>;
    var param_7: vec3<f32>;
    var tissue: f32;
    var glow: f32;
    var pigment: vec3<f32>;
    var interior: vec3<f32>;
    var reflected: vec3<f32>;
    var alpha: f32;
    var light: vec3<f32>;

    let _e203 = unnamed.uEye;
    let _e204 = vWater_1;
    eye = (_e203 - _e204);
    let _e206 = eye;
    range = length(_e206);
    let _e208 = range;
    let _e209 = eye;
    eye = (_e209 / vec3(_e208));
    let _e212 = range;
    let _e216 = vLife_1[3u];
    let _e220 = unnamed.uVis[1u];
    let _e223 = eye[1u];
    trans = ((((1f - smoothstep(19f, 42f, _e212)) * _e216) * _e220) * (0.4f + (0.6f * max(_e223, 0f))));
    let _e228 = trans;
    if (_e228 < 0.002f) {
        discard;
    }
    let _e230 = vWaterN_1;
    waterN = normalize(_e230);
    let _e232 = eye;
    let _e234 = waterN;
    rd_1 = refract(-(_e232), normalize(mix(vec3<f32>(0f, 1f, 0f), _e234, vec3(0.73f))), 0.75f);
    let _e239 = vWater_1;
    let _e240 = vCenter_1;
    let _e242 = vRadius_1;
    ro_1 = ((_e239 - _e240) / vec3(_e242));
    let _e246 = vLife_1[0u];
    phase = _e246;
    let _e248 = vLife_1[1u];
    seed = _e248;
    let _e250 = vLife_1[2u];
    pulse = _e250;
    let _e251 = pulse;
    width = (1f - (0.25f * _e251));
    let _e254 = pulse;
    height = (0.47f + (0.27f * _e254));
    let _e257 = seed;
    let _e260 = vLife_1[0u];
    lean = (0.46f + (0.35f * sin(((1.8f * _e257) + (0.16f * _e260)))));
    let _e266 = seed;
    yaw = (_e266 * 2.4f);
    let _e268 = yaw;
    let _e270 = yaw;
    let _e272 = yaw;
    let _e275 = yaw;
    turn = mat2x2<f32>(vec2<f32>(cos(_e268), sin(_e270)), vec2<f32>(-(sin(_e272)), cos(_e275)));
    let _e280 = turn;
    let _e281 = ro_1;
    let _e283 = (_e280 * _e281.xz);
    ro_1[0u] = _e283.x;
    ro_1[2u] = _e283.y;
    let _e288 = turn;
    let _e289 = rd_1;
    let _e291 = (_e288 * _e289.xz);
    rd_1[0u] = _e291.x;
    rd_1[2u] = _e291.y;
    let _e296 = lean;
    let _e298 = ro_1[1u];
    let _e301 = ro_1[0u];
    ro_1[0u] = (_e301 + (_e296 * _e298));
    let _e304 = lean;
    let _e306 = rd_1[1u];
    let _e309 = rd_1[0u];
    rd_1[0u] = (_e309 + (_e304 * _e306));
    let _e312 = rd_1;
    rd_1 = normalize(_e312);
    let _e314 = width;
    let _e316 = height;
    let _e318 = width;
    scaled = vec3<f32>((1f / _e314), (1f / _e316), (1f / _e318));
    let _e321 = rd_1;
    let _e322 = scaled;
    a_1 = (_e321 * _e322);
    let _e324 = ro_1;
    let _e325 = scaled;
    b_1 = (_e324 * _e325);
    let _e327 = a_1;
    let _e328 = a_1;
    A = dot(_e327, _e328);
    let _e330 = a_1;
    let _e331 = b_1;
    B = dot(_e330, _e331);
    let _e333 = B;
    let _e334 = B;
    let _e336 = A;
    let _e337 = b_1;
    let _e338 = b_1;
    disc = ((_e333 * _e334) - (_e336 * (dot(_e337, _e338) - 1f)));
    let _e343 = ro_1;
    let _e344 = dpdx(_e343);
    let _e346 = ro_1;
    let _e347 = dpdy(_e346);
    pixel = min(0.14f, (0.4f * max(length(_e344), length(_e347))));
    veil = 0f;
    lip = 0f;
    canals = 0f;
    stomach = 0f;
    let _e352 = disc;
    if (_e352 > 0f) {
        let _e354 = disc;
        root = sqrt(_e354);
        i = 0i;
        loop {
            let _e356 = i;
            if (_e356 < 2i) {
                let _e358 = B;
                let _e360 = i;
                if (_e360 == 0i) {
                    let _e362 = root;
                    local = -(_e362);
                } else {
                    let _e364 = root;
                    local = _e364;
                }
                let _e365 = local;
                let _e367 = A;
                t_1 = ((-(_e358) + _e365) / _e367);
                let _e369 = ro_1;
                let _e370 = t_1;
                let _e371 = rd_1;
                p = (_e369 + (_e371 * _e370));
                let _e375 = p[2u];
                let _e377 = p[0u];
                angle = atan2(_e375, _e377);
                let _e379 = p;
                let _e382 = width;
                radial = clamp((length(_e379.xz) / _e382), 0f, 1f);
                let _e385 = angle;
                let _e387 = seed;
                let _e389 = angle;
                lobes = cos((((8f * _e385) + _e387) + (0.27f * sin((3f * _e389)))));
                let _e395 = lobes;
                let _e398 = angle;
                let _e400 = phase;
                margin = ((-0.023f + (0.057f * _e395)) + (0.026f * sin(((2f * _e398) - _e400))));
                let _e405 = margin;
                let _e407 = margin;
                let _e410 = p[1u];
                lower = smoothstep((_e405 - 0.018f), (_e407 + 0.022f), _e410);
                let _e412 = t_1;
                let _e414 = lower;
                if ((_e412 < 0f) || (_e414 <= 0f)) {
                    continue;
                }
                let _e417 = p;
                let _e418 = scaled;
                let _e420 = scaled;
                normal = normalize(((_e417 * _e418) * _e420));
                let _e423 = normal;
                let _e424 = rd_1;
                facing = abs(dot(_e423, _e424));
                let _e427 = facing;
                wall = (0.12f / max(0.24f, _e427));
                let _e430 = wall;
                let _e434 = lobes;
                let _e436 = radial;
                optical = ((1f - exp(-(_e430))) * (0.82f + ((0.18f * _e434) * _e436)));
                let _e440 = phase;
                let _e441 = radial;
                let _e444 = lobes;
                radialFlow = ((_e440 - (0.9f * _e441)) - (0.26f * _e444));
                let _e447 = angle;
                let _e449 = seed;
                let _e451 = angle;
                let _e453 = seed;
                let _e458 = radial;
                let _e460 = angle;
                canalAngle = ((((8f * _e447) + _e449) + (0.24f * sin(((2f * _e451) + _e453)))) + (0.24f * sin(((4f * _e458) - _e460))));
                let _e465 = canalAngle;
                stem = (0.5f + (0.5f * cos(_e465)));
                let _e469 = canalAngle;
                let _e471 = lobes;
                fork = (0.5f + (0.5f * cos(((2f * _e469) - (0.45f * _e471)))));
                let _e477 = stem;
                let _e479 = fork;
                let _e481 = radial;
                channel = mix(pow(_e477, 18f), pow(_e479, 12f), smoothstep(0.48f, 0.91f, _e481));
                let _e485 = p[1u];
                let _e486 = margin;
                let _e490 = lobes;
                let _e492 = lobes;
                flare = (exp((-6f * (_e485 - _e486))) * (0.48f + ((0.52f * _e490) * _e492)));
                let _e496 = lower;
                let _e497 = i;
                visible = (_e496 * select(0.56f, 1f, (_e497 == 0i)));
                let _e501 = visible;
                let _e502 = optical;
                let _e504 = veil;
                veil = (_e504 + (_e501 * _e502));
                let _e506 = visible;
                let _e507 = flare;
                let _e509 = facing;
                let _e513 = lip;
                lip = (_e513 + ((_e506 * _e507) * (0.45f + (0.55f * _e509))));
                let _e515 = visible;
                let _e516 = channel;
                let _e518 = radial;
                let _e521 = radialFlow;
                let _e526 = flare;
                let _e530 = canals;
                canals = (_e530 + ((((_e515 * _e516) * smoothstep(0.16f, 0.43f, _e518)) * (0.47f + (0.26f * sin(_e521)))) * (0.68f + (0.32f * _e526))));
                continue;
            } else {
                break;
            }
            continuing {
                let _e532 = i;
                i = (_e532 + 1i);
            }
        }
        let _e534 = ro_1;
        let _e535 = rd_1;
        let _e536 = height;
        let _e539 = ro_1[1u];
        let _e542 = rd_1[1u];
        let _e547 = width;
        core = ((_e534 + (_e535 * (((_e536 * 0.43f) - _e539) / _e542))).xz / vec2(_e547));
        quarter = 1.5707963f;
        let _e551 = core[1u];
        let _e553 = core[0u];
        let _e555 = seed;
        let _e557 = quarter;
        let _e559 = ((atan2(_e551, _e553) + _e555) + (0.5f * _e557));
        let _e560 = quarter;
        let _e565 = quarter;
        angle_1 = ((_e559 - (floor((_e559 / _e560)) * _e560)) - (0.5f * _e565));
        let _e568 = core;
        let _e570 = angle_1;
        let _e572 = angle_1;
        q = ((vec2<f32>(cos(_e570), sin(_e572)) * length(_e568)) - vec2<f32>(0.26f, 0f));
        let _e577 = q;
        ring = length((_e577 / vec2<f32>(0.14f, 0.115f)));
        let _e580 = ring;
        let _e583 = ring;
        let _e588 = q[0u];
        stomach = (exp(((-6.5f * (_e580 - 1f)) * (_e583 - 1f))) * smoothstep(-0.14f, -0.03f, _e588));
        let _e591 = core;
        let _e592 = core;
        let _e597 = stomach;
        stomach = (_e597 + (0.19f * exp((-7f * dot(_e591, _e592)))));
    }
    let _e599 = ro_1;
    let _e600 = rd_1;
    let _e602 = ro_1[1u];
    let _e605 = rd_1[1u];
    foot = (_e599 + (_e600 * ((-0.8f - _e602) / _e605))).xz;
    arms = 0f;
    filaments = 0f;
    let _e610 = foot;
    let _e611 = foot;
    if (dot(_e610, _e611) < 5.2f) {
        i_1 = 0i;
        loop {
            let _e614 = i_1;
            if (_e614 < 8i) {
                let _e616 = i_1;
                oral = (_e616 >= 4i);
                let _e618 = i_1;
                index = f32((_e618 - (i32(floor((f32(_e618) / f32(4i)))) * 4i)));
                let _e627 = seed;
                let _e628 = index;
                let _e631 = oral;
                angle_2 = ((_e627 + (1.5707963f * _e628)) + select(0f, 0.44f, _e631));
                let _e634 = angle_2;
                let _e636 = angle_2;
                axis_1 = vec2<f32>(cos(_e634), sin(_e636));
                let _e640 = axis_1[1u];
                let _e643 = axis_1[0u];
                across_1 = vec2<f32>(-(_e640), _e643);
                let _e645 = oral;
                let _e647 = seed;
                let _e648 = index;
                len = (select(1.88f, 1.4f, _e645) * (0.87f + (0.23f * sin((_e647 + (2.43f * _e648))))));
                let _e655 = oral;
                radius = select(0.9f, 0.21f, _e655);
                let _e658 = axis_1[0u];
                let _e659 = radius;
                let _e661 = width;
                let _e664 = axis_1[1u];
                let _e665 = radius;
                let _e667 = width;
                prev = vec3<f32>(((_e658 * _e659) * _e661), -0.035f, ((_e664 * _e665) * _e667));
                let _e670 = prev;
                let _e671 = len;
                tail = (_e670 + vec3<f32>(0.66f, -(_e671), 0f));
                let _e675 = ro_1;
                param = _e675;
                let _e676 = rd_1;
                param_1 = _e676;
                let _e677 = prev;
                param_2 = _e677;
                let _e678 = tail;
                param_3 = _e678;
                let _e679 = armDistance2_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param), (&param_1), (&param_2), (&param_3));
                if (_e679 > 0.9f) {
                    continue;
                }
                j = 1i;
                loop {
                    let _e681 = j;
                    if (_e681 <= 6i) {
                        let _e683 = j;
                        d = (f32(_e683) / 6f);
                        let _e686 = phase;
                        let _e687 = oral;
                        let _e689 = d;
                        lag = (_e686 - (select(4.6f, 3.8f, _e687) * _e689));
                        let _e692 = lag;
                        opening = (1f - (0.25f * pow((0.5f + (0.5f * cos(_e692))), 3f)));
                        let _e699 = d;
                        let _e701 = d;
                        let _e703 = d;
                        let _e705 = d;
                        let _e707 = seed;
                        sweep = (((0.66f * _e699) * _e701) + ((0.21f * _e703) * sin(((4f * _e705) + _e707))));
                        let _e712 = axis_1;
                        let _e713 = radius;
                        let _e714 = opening;
                        let _e716 = d;
                        let _e717 = oral;
                        let _e720 = lag;
                        let _e721 = angle_2;
                        endXZ = (_e712 * ((_e713 * _e714) + ((_e716 * select(0.23f, 0.15f, _e717)) * sin((_e720 + _e721)))));
                        let _e727 = sweep;
                        let _e728 = d;
                        let _e730 = d;
                        let _e732 = lag;
                        let _e734 = seed;
                        let _e739 = endXZ;
                        endXZ = (_e739 + vec2<f32>(_e727, (((0.18f * _e728) * _e730) * cos(((_e732 * 0.6f) + _e734)))));
                        let _e741 = across_1;
                        let _e742 = d;
                        let _e744 = oral;
                        let _e747 = lag;
                        let _e748 = index;
                        let _e750 = d;
                        let _e755 = endXZ;
                        endXZ = (_e755 + (((_e741 * _e742) * select(0.34f, 0.22f, _e744)) * sin(((_e747 + _e748) + (0.95f * _e750)))));
                        let _e758 = endXZ[0u];
                        let _e759 = d;
                        let _e761 = len;
                        let _e763 = lag;
                        let _e769 = endXZ[1u];
                        end = vec3<f32>(_e758, ((-(_e759) * _e761) * (1f + (0.065f * cos(_e763)))), _e769);
                        let _e771 = oral;
                        if _e771 {
                            let _e772 = lag;
                            let _e773 = d;
                            let _e776 = angle_2;
                            let _e781 = d;
                            local_1 = ((0.1f + (0.061f * sin(((_e772 + (8f * _e773)) + _e776)))) * (1f - (0.6f * _e781)));
                        } else {
                            let _e785 = d;
                            local_1 = (0.027f * (1f - (0.52f * _e785)));
                        }
                        let _e789 = local_1;
                        widthAt = _e789;
                        let _e790 = widthAt;
                        let _e791 = widthAt;
                        let _e793 = pixel;
                        let _e794 = pixel;
                        radius2_ = ((_e790 * _e791) + (_e793 * _e794));
                        let _e797 = ro_1;
                        param_4 = _e797;
                        let _e798 = rd_1;
                        param_5 = _e798;
                        let _e799 = prev;
                        param_6 = _e799;
                        let _e800 = end;
                        param_7 = _e800;
                        let _e801 = armDistance2_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_4), (&param_5), (&param_6), (&param_7));
                        let _e803 = radius2_;
                        let _e806 = widthAt;
                        let _e808 = radius2_;
                        let _e811 = d;
                        signal = (((exp((-(_e801) / _e803)) * _e806) * inverseSqrt(_e808)) * (1f - (0.55f * _e811)));
                        let _e815 = oral;
                        if _e815 {
                            let _e816 = arms;
                            let _e817 = signal;
                            let _e818 = lag;
                            let _e819 = d;
                            arms = max(_e816, (_e817 * (0.59f + (0.29f * cos((_e818 + (7f * _e819)))))));
                        } else {
                            let _e827 = filaments;
                            let _e828 = signal;
                            filaments = max(_e827, _e828);
                        }
                        let _e830 = end;
                        prev = _e830;
                        continue;
                    } else {
                        break;
                    }
                    continuing {
                        let _e831 = j;
                        j = (_e831 + 1i);
                    }
                }
                continue;
            } else {
                break;
            }
            continuing {
                let _e833 = i_1;
                i_1 = (_e833 + 1i);
            }
        }
    }
    let _e835 = veil;
    let _e836 = lip;
    let _e839 = canals;
    let _e842 = stomach;
    let _e845 = arms;
    let _e848 = filaments;
    tissue = (((((_e835 + (0.22f * _e836)) + (0.19f * _e839)) + (0.45f * _e842)) + (0.57f * _e845)) + (0.22f * _e848));
    let _e851 = tissue;
    let _e852 = trans;
    if ((_e851 * _e852) < 0.002f) {
        discard;
    }
    let _e855 = pulse;
    let _e858 = veil;
    let _e860 = lip;
    let _e863 = canals;
    let _e866 = stomach;
    let _e869 = arms;
    let _e872 = filaments;
    glow = ((0.66f + (0.34f * _e855)) * ((((((0.8f * _e858) + (0.18f * _e860)) + (0.33f * _e863)) + (0.41f * _e866)) + (0.46f * _e869)) + (0.26f * _e872)));
    let _e876 = seed;
    pigment = mix(vec3<f32>(0.064f, 0.57f, 0.52f), vec3<f32>(0.27f, 0.39f, 0.65f), vec3((0.5f + (0.5f * sin((_e876 * 5f))))));
    let _e883 = pigment;
    interior = mix(_e883, vec3<f32>(0.45f, 0.67f, 0.6f), vec3(0.5f));
    let _e887 = unnamed.uAmbient;
    let _e890 = unnamed.uSunlight;
    let _e894 = tissue;
    reflected = ((((_e887 * 0.64f) + (_e890 * 0.22f)) * vec3<f32>(0.48f, 0.69f, 0.66f)) * _e894);
    let _e896 = tissue;
    let _e899 = trans;
    alpha = (min(0.58f, (_e896 * 0.63f)) * _e899);
    let _e901 = reflected;
    let _e904 = unnamed.uVis[0u];
    let _e905 = pigment;
    let _e906 = glow;
    let _e908 = tissue;
    let _e912 = interior;
    let _e914 = stomach;
    light = (_e901 + (((_e905 * ((1.43f * _e906) + (0.08f * _e908))) + ((_e912 * 0.2f) * _e914)) * _e904));
    let _e919 = light;
    let _e920 = trans;
    let _e921 = (_e919 * _e920);
    let _e922 = alpha;
    o = vec4<f32>(_e921.x, _e921.y, _e921.z, _e922);
    return;
}

@fragment 
fn main(@location(0) vWater: vec3<f32>, @location(3) @interpolate(flat) vLife: vec4<f32>, @location(1) vWaterN: vec3<f32>, @location(2) @interpolate(flat) vCenter: vec3<f32>, @location(4) @interpolate(flat) vRadius: f32) -> @location(0) vec4<f32> {
    vWater_1 = vWater;
    vLife_1 = vLife;
    vWaterN_1 = vWaterN;
    vCenter_1 = vCenter;
    vRadius_1 = vRadius;
    main_1();
    let _e11 = o;
    return _e11;
}
