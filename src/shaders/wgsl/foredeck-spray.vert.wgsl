// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "foredeck spray" (vert, GLSL sha256 858ef009c24c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uWaistRise: f32,
    uVP: mat4x4<f32>,
    uInvBoat: mat4x4<f32>,
    uKeyDir: vec3<f32>,
    uEye: vec3<f32>,
    uOrigin: vec4<f32>,
    uSide: vec4<f32>,
    uFore: vec4<f32>,
    uShape: vec4<f32>,
    uHit: vec4<f32>,
    uVelocity: vec3<f32>,
    uAir: vec3<f32>,
    uRight: vec3<f32>,
    uUp: vec3<f32>,
    uSlip: vec2<f32>,
    uWaterY: vec2<f32>,
    uPlatform: vec4<f32>,
    uAftTaper: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(6) @interpolate(flat) member: f32,
    @location(5) @interpolate(flat) member_1: vec2<f32>,
    @location(0) member_2: vec2<f32>,
    @location(4) @interpolate(flat) member_3: i32,
    @location(3) member_4: f32,
    @location(2) member_5: f32,
    @builtin(position) gl_Position: vec4<f32>,
    @location(1) member_6: vec3<f32>,
}

@group(0) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(0) @binding(1) 
var uSkyReflection_sampler: sampler;
@group(0) @binding(0) 
var uSkyReflection_image: texture_2d<f32>;
var<private> vKeyPass: f32;
var<private> vDropLight: vec2<f32>;
var<private> gl_VertexIndex_1: i32;
var<private> vUV: vec2<f32>;
var<private> vKind: i32;
var<private> vFlight: f32;
var<private> vOpacity: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vWorld: vec3<f32>;
var<private> gl_InstanceIndex_1: i32;

fn waistRiseAt_u0028_f1_u003b(z: ptr<function, f32>) -> f32 {
    let _e8 = unnamed.uWaistRise;
    let _e9 = (*z);
    let _e12 = (*z);
    return ((_e8 * smoothstep(-6.55f, -3.8f, _e9)) * (1f - smoothstep(7.4f, 10f, _e12)));
}

fn rand_u0028_f1_u003b(k: ptr<function, f32>) -> f32 {
    let _e6 = (*k);
    let _e9 = unnamed.uOrigin[3u];
    let _e10 = (_e6 + _e9);
    return fract((sin(((_e10 - (floor((_e10 / 1371.89f)) * 1371.89f)) * 28.31f)) * 4712.53f));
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

fn deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b(rel: ptr<function, vec3<f32>>, key: ptr<function, vec3<f32>>, lod: ptr<function, f32>) -> f32 {
    var reach: f32;
    var hit: vec3<f32>;
    var param: vec3<f32>;

    let _e13 = unnamed.uCloudBase;
    let _e15 = (*rel)[1u];
    let _e19 = (*key)[1u];
    reach = (max(0f, (_e13 - _e15)) / max(_e19, 0.032f));
    let _e22 = (*rel);
    let _e23 = (*key);
    let _e24 = reach;
    hit = (_e22 + (_e23 * _e24));
    let _e27 = hit;
    param = normalize(_e27);
    let _e29 = skyProbeUV_u0028_vf3_u003b((&param));
    let _e30 = (*lod);
    let _e31 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e29, _e30);
    return _e31.w;
}

fn main_1() {
    var param_1: vec3<f32>;
    var param_2: vec3<f32>;
    var param_3: f32;
    var id: i32;
    var corner: i32;
    var uv: vec2<f32>;
    var sheet: bool;
    var k_1: f32;
    var cell: i32;
    var side: f32;
    var along: f32;
    var layer: f32;
    var variation: f32;
    var family: f32;
    var param_4: f32;
    var param_5: f32;
    var param_6: f32;
    var param_7: f32;
    var param_8: f32;
    var param_9: f32;
    var age: f32;
    var bias: f32;
    var power: f32;
    var delay: f32;
    var t: f32;
    var z_1: f32;
    var halfBeam: f32;
    var x: f32;
    var p: vec3<f32>;
    var local_1: f32;
    var corrugation: f32;
    var jet: f32;
    var local_2: f32;
    var horizontal: vec3<f32>;
    var local_3: f32;
    var param_10: f32;
    var local_4: f32;
    var drag: f32;
    var carry: f32;
    var entryV: vec3<f32>;
    var stationZ: f32;
    var entrySlope: f32;
    var normal: vec2<f32>;
    var fold: vec3<f32>;
    var local_5: f32;
    var vy: f32;
    var local_6: vec3<f32>;
    var station: f32;
    var deck: f32;
    var param_11: f32;
    var rail: f32;
    var local_7: f32;
    var overDeck: bool;
    var radius: f32;
    var penetration: f32;
    var velocity: vec3<f32>;
    var axis: vec2<f32>;
    var stretch: f32;
    var local_8: f32;
    var quad: vec2<f32>;
    var key_1: vec2<f32>;
    var phi_838_: bool;
    var phi_853_: bool;
    var phi_861_: bool;

    let _e174 = unnamed.uOrigin;
    let _e177 = unnamed.uEye;
    param_1 = (_e174.xyz - _e177);
    let _e180 = unnamed.uKeyDir;
    param_2 = _e180;
    param_3 = 1.6f;
    let _e181 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_1), (&param_2), (&param_3));
    vKeyPass = mix(0.14f, 1f, _e181);
    vDropLight = vec2<f32>(0f, 0f);
    let _e183 = gl_VertexIndex_1;
    id = (_e183 / 6i);
    let _e185 = gl_VertexIndex_1;
    corner = (_e185 - (i32(floor((f32(_e185) / f32(6i)))) * 6i));
    let _e193 = corner;
    let _e195 = corner;
    let _e198 = corner;
    let _e202 = corner;
    let _e204 = corner;
    let _e207 = corner;
    uv = vec2<f32>(select(0f, 1f, (((_e193 == 1i) || (_e195 == 2i)) || (_e198 == 4i))), select(0f, 1f, (((_e202 == 2i) || (_e204 == 4i)) || (_e207 == 5i))));
    let _e212 = id;
    sheet = (_e212 < 308i);
    let _e214 = id;
    k_1 = f32(_e214);
    let _e216 = sheet;
    if _e216 {
        let _e217 = id;
        cell = (_e217 - (i32(floor((f32(_e217) / f32(154i)))) * 154i));
        let _e225 = id;
        side = select(1f, -1f, (_e225 < 154i));
        let _e228 = cell;
        let _e238 = uv[0u];
        along = ((f32((_e228 - (i32(floor((f32(_e228) / f32(22i)))) * 22i))) + _e238) / 22f);
        let _e241 = cell;
        let _e245 = uv[1u];
        layer = ((f32((_e241 / 22i)) + _e245) / 7f);
        variation = 0.5f;
        let _e248 = along;
        let _e249 = layer;
        vUV = vec2<f32>(_e248, _e249);
        vKind = 0i;
    } else {
        let _e251 = id;
        family = floor((f32((_e251 - 308i)) / 5f));
        let _e256 = family;
        param_4 = (_e256 * 2.7f);
        let _e258 = rand_u0028_f1_u003b((&param_4));
        side = select(1f, -1f, (_e258 < 0.5f));
        let _e261 = family;
        param_5 = (_e261 * 3.3f);
        let _e263 = rand_u0028_f1_u003b((&param_5));
        let _e264 = k_1;
        param_6 = (_e264 * 1.17f);
        let _e266 = rand_u0028_f1_u003b((&param_6));
        along = clamp((_e263 + (0.085f * (_e266 - 0.5f))), 0f, 1f);
        let _e271 = family;
        param_7 = (_e271 * 0.91f);
        let _e273 = rand_u0028_f1_u003b((&param_7));
        let _e274 = k_1;
        param_8 = (_e274 * 0.87f);
        let _e276 = rand_u0028_f1_u003b((&param_8));
        layer = clamp((_e273 + (0.22f * (_e276 - 0.5f))), 0f, 1f);
        let _e281 = k_1;
        param_9 = (_e281 * 1.7f);
        let _e283 = rand_u0028_f1_u003b((&param_9));
        variation = _e283;
        let _e284 = uv;
        vUV = ((_e284 * 2f) - vec2(1f));
        let _e288 = id;
        let _e289 = (_e288 - 308i);
        vKind = select(1i, 2i, ((_e289 - (i32(floor((f32(_e289) / f32(5i)))) * 5i)) == 0i));
    }
    let _e301 = unnamed.uHit[0u];
    age = _e301;
    let _e302 = side;
    let _e305 = unnamed.uHit[2u];
    bias = (_e302 * _e305);
    let _e309 = unnamed.uHit[1u];
    let _e310 = bias;
    power = (_e309 * (1f - (0.72f * max(-(_e310), 0f))));
    let _e316 = along;
    let _e318 = bias;
    let _e323 = power;
    let _e326 = layer;
    delay = (((0.085f * _e316) + (0.085f * max(-(_e318), 0f))) + ((0.17f + (0.065f * _e323)) * (1f - _e326)));
    let _e330 = age;
    let _e331 = delay;
    t = max(0f, (_e330 - _e331));
    let _e336 = unnamed.uFore[3u];
    let _e339 = unnamed.uShape[0u];
    let _e344 = unnamed.uShape[0u];
    let _e347 = along;
    let _e350 = unnamed.uShape[0u];
    z_1 = (min((_e336 + (0.018f * _e339)), (0.475f * _e344)) - ((_e347 * _e350) * 0.17f));
    let _e356 = unnamed.uShape[1u];
    let _e358 = z_1;
    let _e362 = unnamed.uShape[0u];
    let _e364 = z_1;
    let _e368 = unnamed.uShape[0u];
    halfBeam = ((0.5f * _e356) * pow(max(0.001f, (1f - (((2f * _e358) / _e362) * ((2f * _e364) / _e368)))), 0.62f));
    let _e375 = side;
    let _e378 = unnamed.uShape[3u];
    let _e379 = halfBeam;
    let _e380 = layer;
    x = (_e375 * (_e378 + (_e379 * (0.93f + (0.07f * _e380)))));
    let _e387 = unnamed.uOrigin;
    let _e390 = unnamed.uSide;
    let _e392 = x;
    let _e395 = unnamed.uSide[3u];
    let _e400 = unnamed.uFore;
    let _e402 = z_1;
    let _e405 = unnamed.uFore[3u];
    p = ((_e387.xyz + (_e390.xyz * (_e392 - _e395))) + (_e400.xyz * (_e402 - _e405)));
    let _e410 = p[1u];
    let _e411 = side;
    if (_e411 > 0f) {
        let _e415 = unnamed.uWaterY[1u];
        local_1 = _e415;
    } else {
        let _e418 = unnamed.uWaterY[0u];
        local_1 = _e418;
    }
    let _e419 = local_1;
    p[1u] = mix(_e410, _e419, 0.85f);
    let _e423 = unnamed.uVelocity;
    let _e424 = delay;
    let _e426 = p;
    p = (_e426 + (_e423 * _e424));
    let _e428 = along;
    let _e430 = side;
    let _e435 = unnamed.uOrigin[3u];
    let _e437 = along;
    let _e439 = side;
    let _e446 = along;
    let _e450 = unnamed.uOrigin[3u];
    corrugation = ((sin(((((13f * _e428) + (_e430 * 2f)) + _e435) + (1.4f * sin(((_e437 * 7f) + _e439))))) * 0.075f) + (sin(((26f * _e446) - _e450)) * 0.028f));
    let _e455 = power;
    let _e461 = unnamed.uHit[3u];
    let _e465 = along;
    let _e470 = corrugation;
    jet = (((2.25f + (2.3f * sqrt(_e455))) + (0.22f * min(_e461, 6f))) * ((0.83f + (0.19f * sin((_e465 * 3.14f)))) + _e470));
    let _e473 = layer;
    let _e475 = sheet;
    if _e475 {
        local_2 = 1f;
    } else {
        let _e476 = variation;
        local_2 = (0.92f + (0.22f * _e476));
    }
    let _e479 = local_2;
    let _e481 = jet;
    jet = (_e481 * (mix(0.63f, 1f, _e473) * _e479));
    let _e484 = unnamed.uSide;
    let _e487 = side;
    let _e489 = power;
    let _e494 = sheet;
    if _e494 {
        local_3 = 1f;
    } else {
        let _e495 = k_1;
        param_10 = (_e495 * 0.35f);
        let _e497 = rand_u0028_f1_u003b((&param_10));
        local_3 = (0.45f + (1.3f * _e497));
    }
    let _e500 = local_3;
    let _e503 = unnamed.uFore;
    let _e505 = power;
    let _e508 = along;
    let _e512 = sheet;
    if _e512 {
        local_4 = 1f;
    } else {
        let _e513 = variation;
        local_4 = (0.6f + (0.9f * _e513));
    }
    let _e516 = local_4;
    horizontal = ((((-(_e484.xyz) * _e487) * (0.23f + (0.42f * sqrt(_e489)))) * _e500) - ((_e503.xyz * ((0.4f + (0.92f * _e505)) + (0.56f * _e508))) * _e516));
    let _e519 = vKind;
    drag = select(0.68f, 1.45f, (_e519 == 2i));
    let _e522 = drag;
    let _e524 = t;
    let _e528 = drag;
    carry = ((1f - exp((-(_e522) * _e524))) / _e528);
    let _e531 = unnamed.uVelocity;
    let _e532 = horizontal;
    let _e534 = jet;
    entryV = ((_e531 + _e532) + vec3<f32>(0f, _e534, 0f));
    let _e537 = z_1;
    let _e541 = unnamed.uShape[0u];
    stationZ = ((2f * _e537) / _e541);
    let _e545 = unnamed.uShape[1u];
    let _e549 = unnamed.uShape[0u];
    let _e551 = stationZ;
    let _e553 = stationZ;
    let _e554 = stationZ;
    entrySlope = ((((1.24f * _e545) / _e549) * _e551) * pow(max(0.001f, (1f - (_e553 * _e554))), -0.38f));
    let _e560 = side;
    let _e562 = unnamed.uSide;
    let _e565 = entrySlope;
    let _e567 = unnamed.uFore;
    normal = normalize(((_e562.xz * _e560) + (_e567.xz * _e565)));
    let _e573 = unnamed.uSlip;
    let _e574 = normal;
    let _e576 = unnamed.uSlip;
    let _e577 = normal;
    let _e583 = entryV;
    let _e585 = (_e583.xz + ((_e573 - (_e574 * min(0f, dot(_e576, _e577)))) * 0.68f));
    entryV[0u] = _e585.x;
    entryV[2u] = _e585.y;
    let _e590 = side;
    let _e593 = unnamed.uSide;
    let _e596 = power;
    let _e600 = sheet;
    if _e600 {
        local_5 = 1f;
    } else {
        let _e601 = variation;
        local_5 = (0.3f + (1.3f * _e601));
    }
    let _e604 = local_5;
    fold = (((_e593.xyz * -(_e590)) * (0.92f + (0.95f * _e596))) * _e604);
    let _e606 = entryV;
    let _e608 = unnamed.uAir;
    let _e610 = carry;
    let _e613 = unnamed.uAir;
    let _e614 = t;
    let _e617 = fold;
    let _e619 = t;
    let _e621 = t;
    let _e624 = p;
    p = (_e624 + ((((_e606 - _e608) * _e610) + (_e613 * _e614)) + (((_e617 + vec3<f32>(0f, -4.3f, 0f)) * _e619) * _e621)));
    let _e627 = entryV[1u];
    let _e630 = unnamed.uAir[1u];
    let _e632 = drag;
    let _e634 = t;
    let _e640 = unnamed.uAir[1u];
    let _e642 = t;
    vy = ((((_e627 - _e630) * exp((-(_e632) * _e634))) + _e640) - (8.6f * _e642));
    let _e645 = t;
    vFlight = _e645;
    let _e646 = age;
    let _e647 = delay;
    let _e650 = power;
    let _e653 = power;
    let _e656 = t;
    vOpacity = (smoothstep(0f, 0.055f, (_e646 - _e647)) * (1f - smoothstep((0.42f + (0.08f * _e650)), (1.03f + (0.13f * _e653)), _e656)));
    let _e660 = power;
    let _e663 = bias;
    let _e669 = vOpacity;
    vOpacity = (_e669 * (mix(0.46f, 1f, smoothstep(0.05f, 1f, _e660)) * (1f - (0.57f * max(-(_e663), 0f)))));
    let _e672 = unnamed.uInvBoat;
    let _e673 = p;
    local_6 = (_e672 * vec4<f32>(_e673.x, _e673.y, _e673.z, 1f)).xyz;
    let _e681 = local_6[2u];
    let _e685 = unnamed.uShape[0u];
    station = ((2f * _e681) / _e685);
    let _e687 = station;
    let _e690 = station;
    let _e694 = station;
    let _e698 = station;
    let _e705 = unnamed.uShape[2u];
    deck = (((0.62f + ((0.36f * max(_e687, 0f)) * max(_e690, 0f))) + ((0.08f * max(-(_e694), 0f)) * max(-(_e698), 0f))) * _e705);
    let _e708 = local_6[2u];
    param_11 = _e708;
    let _e709 = waistRiseAt_u0028_f1_u003b((&param_11));
    let _e710 = deck;
    deck = (_e710 + _e709);
    let _e714 = unnamed.uShape[1u];
    let _e716 = station;
    if (_e716 > 0f) {
        let _e718 = station;
        let _e719 = station;
        local_7 = pow(max(0f, (1f - (_e718 * _e719))), 0.62f);
    } else {
        let _e725 = unnamed.uAftTaper;
        let _e726 = station;
        let _e728 = station;
        local_7 = sqrt(max(0f, (1f - ((_e725 * _e726) * _e728))));
    }
    let _e733 = local_7;
    rail = ((0.5f * _e714) * _e733);
    let _e735 = station;
    let _e737 = (abs(_e735) < 1f);
    phi_838_ = _e737;
    if _e737 {
        let _e739 = local_6[0u];
        let _e743 = unnamed.uShape[3u];
        let _e746 = rail;
        phi_838_ = (abs((abs(_e739) - _e743)) < _e746);
    }
    let _e749 = phi_838_;
    overDeck = _e749;
    let _e751 = local_6[0u];
    let _e755 = unnamed.uPlatform[0u];
    let _e756 = (abs(_e751) < _e755);
    phi_853_ = _e756;
    if _e756 {
        let _e758 = local_6[2u];
        let _e761 = unnamed.uPlatform[2u];
        phi_853_ = (_e758 > _e761);
    }
    let _e764 = phi_853_;
    phi_861_ = _e764;
    if _e764 {
        let _e766 = local_6[2u];
        let _e769 = unnamed.uPlatform[3u];
        phi_861_ = (_e766 < _e769);
    }
    let _e772 = phi_861_;
    if _e772 {
        let _e775 = unnamed.uPlatform[1u];
        deck = _e775;
        overDeck = true;
    }
    let _e776 = variation;
    let _e778 = variation;
    let _e781 = power;
    radius = ((0.005f + ((0.013f * _e776) * _e778)) * (0.82f + (0.2f * _e781)));
    let _e785 = vKind;
    if (_e785 == 2i) {
        let _e787 = variation;
        let _e790 = power;
        radius = ((0.095f + (0.15f * _e787)) * (0.8f + (0.32f * _e790)));
    }
    let _e794 = deck;
    let _e797 = local_6[1u];
    penetration = ((_e794 + 0.035f) - _e797);
    let _e799 = overDeck;
    let _e800 = penetration;
    let _e803 = vy;
    if ((_e799 && (_e800 > 0f)) && (_e803 < 0f)) {
        let _e806 = deck;
        local_6[1u] = (_e806 + 0.018f);
        let _e809 = penetration;
        let _e813 = local_6[2u];
        local_6[2u] = (_e813 - min(0.2f, (_e809 * 0.47f)));
        let _e816 = sheet;
        if !(_e816) {
            let _e818 = vUV;
            let _e819 = radius;
            let _e822 = penetration;
            let _e827 = local_6;
            let _e829 = (_e827.xz + (((_e818 * _e819) * vec2<f32>(1.35f, 2.3f)) * (1f + min(0.9f, (_e822 * 3f)))));
            local_6[0u] = _e829.x;
            local_6[2u] = _e829.y;
        }
        let _e835 = unnamed.uInvBoat;
        let _e844 = local_6;
        let _e847 = unnamed.uInvBoat[3];
        p = (transpose(mat3x3<f32>(_e835[0].xyz, _e835[1].xyz, _e835[2].xyz)) * (_e844 - _e847.xyz));
        let _e851 = penetration;
        let _e855 = vOpacity;
        vOpacity = (_e855 * (0.77f * (1f - smoothstep(0.01f, 0.22f, _e851))));
    } else {
        let _e857 = overDeck;
        if _e857 {
            let _e858 = vKind;
            let _e860 = radius;
            let _e863 = local_6[1u];
            let _e864 = deck;
            let _e867 = vOpacity;
            vOpacity = (_e867 * smoothstep(-0.03f, select(0.08f, _e860, (_e858 == 2i)), (_e863 - _e864)));
        }
        let _e869 = sheet;
        if !(_e869) {
            let _e871 = entryV;
            let _e873 = unnamed.uAir;
            let _e875 = drag;
            let _e877 = t;
            let _e882 = unnamed.uAir;
            let _e884 = t;
            let _e886 = fold;
            velocity = ((((_e871 - _e873) * exp((-(_e875) * _e877))) + _e882) + ((_e886 + vec3<f32>(0f, -4.3f, 0f)) * (2f * _e884)));
            let _e890 = velocity;
            let _e892 = unnamed.uRight;
            let _e894 = velocity;
            let _e896 = unnamed.uUp;
            axis = normalize((vec2<f32>(dot(_e890, _e892), dot(_e894, _e896)) + vec2<f32>(0.001f, 0.002f)));
            let _e901 = vKind;
            if (_e901 == 2i) {
                local_8 = 1.45f;
            } else {
                let _e903 = velocity;
                local_8 = (1.55f + min((length(_e903) * 0.22f), 1.75f));
            }
            let _e908 = local_8;
            stretch = _e908;
            let _e910 = axis[1u];
            let _e913 = axis[0u];
            let _e916 = vUV[0u];
            let _e918 = axis;
            let _e920 = vUV[1u];
            let _e922 = stretch;
            quad = ((vec2<f32>(-(_e910), _e913) * _e916) + ((_e918 * _e920) * _e922));
            let _e926 = unnamed.uKeyDir;
            let _e928 = unnamed.uRight;
            let _e931 = unnamed.uKeyDir;
            let _e933 = unnamed.uUp;
            key_1 = vec2<f32>(dot(_e926, _e928), dot(_e931, _e933));
            let _e936 = key_1;
            let _e938 = axis[1u];
            let _e941 = axis[0u];
            let _e944 = key_1;
            let _e945 = axis;
            let _e947 = stretch;
            vDropLight = (vec2<f32>(dot(_e936, vec2<f32>(-(_e938), _e941)), (dot(_e944, _e945) / _e947)) * 0.41f);
            let _e952 = unnamed.uRight;
            let _e954 = quad[0u];
            let _e957 = unnamed.uUp;
            let _e959 = quad[1u];
            let _e962 = radius;
            let _e964 = p;
            p = (_e964 + (((_e952 * _e954) + (_e957 * _e959)) * _e962));
        }
    }
    let _e967 = unnamed.uVP;
    let _e968 = p;
    unnamed_1.gl_Position = (_e967 * vec4<f32>(_e968.x, _e968.y, _e968.z, 1f));
    let _e975 = p;
    vWorld = _e975;
    let _e976 = sheet;
    if !(_e976) {
        let _e980 = unnamed_1.gl_Position[3u];
        let _e982 = vOpacity;
        vOpacity = (_e982 * smoothstep(0.38f, 1.5f, _e980));
    }
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e16 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e16);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e18 = vKeyPass;
    let _e19 = vDropLight;
    let _e20 = vUV;
    let _e21 = vKind;
    let _e22 = vFlight;
    let _e23 = vOpacity;
    let _e24 = unnamed_1.gl_Position;
    let _e25 = vWorld;
    return VertexOutput(_e18, _e19, _e20, _e21, _e22, _e23, _e24, _e25);
}
