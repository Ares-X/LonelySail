// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "fishing tackle" (vert, GLSL sha256 09a97d86439a).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uPose: vec4<f32>,
    uLineA: vec3<f32>,
    uLineB: vec3<f32>,
    uPixels: vec2<f32>,
    uKind: f32,
    uBlank: array<vec3<f32>, 17>,
    uTurns: vec3<f32>,
    uWheelParts: vec4<f32>,
    uPalm: vec2<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(2) member: vec3<f32>,
    @location(3) member_1: vec3<f32>,
    @location(4) @interpolate(flat) member_2: f32,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_3: vec3<f32>,
    @location(1) member_4: vec3<f32>,
}

var<private> aP_1: vec3<f32>;
var<private> aN_1: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> aC_1: vec3<f32>;
var<private> vLocal: vec3<f32>;
var<private> vM: f32;
var<private> aM_1: f32;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> gl_VertexIndex_1: i32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vP: vec3<f32>;
var<private> vN: vec3<f32>;
var<private> gl_InstanceIndex_1: i32;

fn eelWave_u0028_f1_u003b_f1_u003b_f1_u003b(z: ptr<function, f32>, time: ptr<function, f32>, vigor: ptr<function, f32>) -> vec2<f32> {
    var tail: f32;
    var phase: f32;
    var amplitude: f32;

    let _e12 = (*z);
    tail = max(0f, (0.4f - _e12));
    let _e15 = tail;
    let _e17 = (*time);
    phase = ((12f * _e15) - (4.5f * _e17));
    let _e20 = (*vigor);
    amplitude = (0.06f + (0.22f * _e20));
    let _e23 = amplitude;
    let _e24 = tail;
    let _e26 = phase;
    let _e29 = amplitude;
    let _e31 = phase;
    let _e33 = tail;
    let _e35 = phase;
    let _e40 = (*z);
    return vec2<f32>(((_e23 * _e24) * sin(_e26)), ((-(_e29) * (sin(_e31) + ((12f * _e33) * cos(_e35)))) * step(_e40, 0.4f)));
}

fn main_1() {
    var p: vec3<f32>;
    var n: vec3<f32>;
    var wave: vec2<f32>;
    var param: f32;
    var param_1: f32;
    var param_2: f32;
    var q: f32;
    var a: f32;
    var flex: f32;
    var id: f32;
    var crank: bool;
    var a_1: f32;
    var local: f32;
    var local_1: f32;
    var r: mat2x2<f32>;
    var pivot: vec2<f32>;
    var pivot_1: vec2<f32>;
    var distal: f32;
    var pin: vec2<f32>;
    var local_2: f32;
    var band: f32;
    var t: f32;
    var i: i32;
    var forward: vec3<f32>;
    var right: vec3<f32>;
    var up: vec3<f32>;
    var t_1: f32;
    var chord: vec3<f32>;
    var side: vec2<f32>;
    var bow: vec3<f32>;
    var tangent: vec3<f32>;
    var clip: vec4<f32>;
    var direction: vec4<f32>;
    var screen: vec2<f32>;
    var perp: vec2<f32>;
    var phi_102_: bool;
    var phi_216_: bool;
    var phi_449_: bool;
    var phi_455_: bool;
    var phi_463_: bool;

    let _e84 = aP_1;
    p = _e84;
    let _e85 = aN_1;
    n = _e85;
    let _e86 = aC_1;
    vC = _e86;
    let _e87 = p;
    vLocal = _e87;
    let _e88 = aM_1;
    vM = _e88;
    let _e90 = unnamed.uKind;
    let _e91 = (_e90 == 1f);
    phi_102_ = _e91;
    if _e91 {
        let _e94 = unnamed.uPose[2u];
        phi_102_ = (_e94 > 0.5f);
    }
    let _e97 = phi_102_;
    if _e97 {
        let _e99 = p[2u];
        param = _e99;
        let _e102 = unnamed.uPose[1u];
        param_1 = _e102;
        let _e105 = unnamed.uPose[0u];
        param_2 = _e105;
        let _e106 = eelWave_u0028_f1_u003b_f1_u003b_f1_u003b((&param), (&param_1), (&param_2));
        wave = _e106;
        let _e108 = wave[0u];
        let _e110 = p[0u];
        p[0u] = (_e110 + _e108);
        let _e114 = n[0u];
        let _e116 = wave[1u];
        let _e119 = n[2u];
        n[2u] = (_e119 - (_e114 * _e116));
    } else {
        let _e123 = unnamed.uKind;
        if (_e123 == 1f) {
            let _e126 = p[2u];
            q = max((0.26f - _e126), 0f);
            let _e131 = unnamed.uPose[1u];
            let _e133 = p[2u];
            a = (_e131 - (8f * _e133));
            let _e138 = unnamed.uPose[0u];
            let _e139 = q;
            let _e141 = q;
            let _e143 = a;
            flex = (((_e138 * _e139) * _e141) * sin(_e143));
            let _e147 = n[0u];
            let _e150 = unnamed.uPose[0u];
            let _e152 = q;
            let _e154 = a;
            let _e157 = q;
            let _e159 = q;
            let _e161 = a;
            let _e167 = n[2u];
            n[2u] = (_e167 + ((_e147 * _e150) * (((2f * _e152) * sin(_e154)) + (((8f * _e157) * _e159) * cos(_e161)))));
            let _e170 = flex;
            let _e172 = p[0u];
            p[0u] = (_e172 + _e170);
        } else {
            let _e176 = unnamed.uKind;
            if (_e176 == 2f) {
                let _e178 = gl_VertexIndex_1;
                id = f32(_e178);
                let _e180 = id;
                let _e183 = unnamed.uWheelParts[0u];
                let _e184 = (_e180 >= _e183);
                phi_216_ = _e184;
                if _e184 {
                    let _e185 = id;
                    let _e188 = unnamed.uWheelParts[3u];
                    phi_216_ = (_e185 < _e188);
                }
                let _e191 = phi_216_;
                if _e191 {
                    let _e192 = id;
                    let _e195 = unnamed.uWheelParts[2u];
                    crank = (_e192 >= _e195);
                    let _e197 = crank;
                    if _e197 {
                        let _e200 = unnamed.uTurns[2u];
                        local = _e200;
                    } else {
                        let _e201 = id;
                        let _e204 = unnamed.uWheelParts[1u];
                        if (_e201 < _e204) {
                            let _e208 = unnamed.uTurns[0u];
                            local_1 = _e208;
                        } else {
                            let _e211 = unnamed.uTurns[1u];
                            local_1 = _e211;
                        }
                        let _e212 = local_1;
                        local = _e212;
                    }
                    let _e213 = local;
                    a_1 = _e213;
                    let _e214 = a_1;
                    let _e216 = a_1;
                    let _e218 = a_1;
                    let _e221 = a_1;
                    r = mat2x2<f32>(vec2<f32>(cos(_e214), sin(_e216)), vec2<f32>(-(sin(_e218)), cos(_e221)));
                    let _e226 = crank;
                    if _e226 {
                        pivot = vec2<f32>(-0.09f, 0.09f);
                        let _e227 = pivot;
                        let _e228 = r;
                        let _e229 = p;
                        let _e231 = pivot;
                        let _e234 = (_e227 + (_e228 * (_e229.yz - _e231)));
                        p[1u] = _e234.x;
                        p[2u] = _e234.y;
                        let _e239 = r;
                        let _e240 = n;
                        let _e242 = (_e239 * _e240.yz);
                        n[1u] = _e242.x;
                        n[2u] = _e242.y;
                    } else {
                        let _e248 = p[2u];
                        if (_e248 <= 0.27f) {
                            pivot_1 = vec2<f32>(0f, -0.106f);
                            let _e250 = pivot_1;
                            let _e251 = r;
                            let _e252 = p;
                            let _e254 = pivot_1;
                            let _e257 = (_e250 + (_e251 * (_e252.xy - _e254)));
                            p[0u] = _e257.x;
                            p[1u] = _e257.y;
                            let _e262 = r;
                            let _e263 = n;
                            let _e265 = (_e262 * _e263.xy);
                            n[0u] = _e265.x;
                            n[1u] = _e265.y;
                            let _e270 = id;
                            let _e273 = unnamed.uWheelParts[1u];
                            if (_e270 < _e273) {
                                let _e277 = unnamed.uTurns[2u];
                                let _e281 = p[2u];
                                p[2u] = (_e281 + (0.008f * sin(_e277)));
                            }
                        }
                    }
                }
                let _e284 = id;
                let _e287 = unnamed.uPalm[0u];
                if (_e284 >= _e287) {
                    let _e290 = p[2u];
                    distal = (1f - smoothstep(0.09f, 0.55f, -(_e290)));
                    let _e296 = unnamed.uTurns[2u];
                    let _e300 = unnamed.uTurns[2u];
                    let _e304 = unnamed.uTurns[2u];
                    let _e309 = unnamed.uTurns[2u];
                    pin = (mat2x2<f32>(vec2<f32>(cos(_e296), sin(_e300)), vec2<f32>(-(sin(_e304)), cos(_e309))) * vec2<f32>(-0.045f, -0.041f));
                    let _e316 = n[2u];
                    let _e319 = p[2u];
                    if (_e319 < -0.05f) {
                        let _e322 = n[0u];
                        local_2 = (2f * _e322);
                    } else {
                        local_2 = 0f;
                    }
                    let _e324 = local_2;
                    let _e327 = n[1u];
                    let _e329 = n[0u];
                    n = vec3<f32>((-(_e316) - _e324), _e327, -(_e329));
                    let _e333 = p[2u];
                    let _e336 = p[1u];
                    let _e338 = p[0u];
                    let _e341 = p[2u];
                    p = (vec3<f32>(-(_e333), _e336, (-(_e338) + (2f * min(0f, (_e341 + 0.05f))))) * 0.85f);
                    let _e348 = distal;
                    let _e349 = pin;
                    let _e355 = p;
                    p = (_e355 + (vec3<f32>(0.081f, -0.09f, 0.09f) + (vec3<f32>(0f, _e349.x, _e349.y) * _e348)));
                    let _e359 = unnamed.uPalm[1u];
                    let _e362 = p;
                    p = (_e362 + (vec3<f32>(0.58f, -0.52f, -0.32f) * (1f - _e359)));
                } else {
                    let _e365 = p[2u];
                    if (_e365 > 0.27f) {
                        let _e369 = unnamed.uPose[3u];
                        let _e370 = (_e369 > 0.5f);
                        phi_449_ = _e370;
                        if _e370 {
                            let _e372 = p[2u];
                            let _e375 = unnamed.uPose[2u];
                            phi_449_ = (_e372 > (0.82f * _e375));
                        }
                        let _e379 = phi_449_;
                        phi_455_ = _e379;
                        if _e379 {
                            let _e380 = vM;
                            phi_455_ = (_e380 != 3f);
                        }
                        let _e383 = phi_455_;
                        phi_463_ = _e383;
                        if _e383 {
                            let _e385 = p[1u];
                            phi_463_ = (abs(_e385) < 0.012f);
                        }
                        let _e389 = phi_463_;
                        if _e389 {
                            let _e392 = unnamed.uPose[2u];
                            let _e394 = p[2u];
                            band = fract(((_e392 - _e394) / 0.095f));
                            let _e398 = band;
                            vC = select(vec3<f32>(0.92f, 0.105f, 0.026f), vec3<f32>(0.92f, 0.74f, 0.46f), vec3((_e398 < 0.5f)));
                            vM = 6f;
                        }
                        let _e403 = p[2u];
                        let _e407 = unnamed.uPose[2u];
                        t = (clamp(((_e403 - 0.27f) / (_e407 - 0.27f)), 0f, 1f) * 16f);
                        let _e412 = t;
                        i = min(15i, i32(_e412));
                        let _e415 = i;
                        let _e419 = unnamed.uBlank[(_e415 + 1i)];
                        let _e420 = i;
                        let _e423 = unnamed.uBlank[_e420];
                        forward = normalize((_e419 - _e423));
                        let _e427 = forward[2u];
                        let _e429 = forward[0u];
                        right = normalize(vec3<f32>(_e427, 0f, -(_e429)));
                        let _e433 = forward;
                        let _e434 = right;
                        up = cross(_e433, _e434);
                        let _e436 = i;
                        let _e439 = unnamed.uBlank[_e436];
                        let _e440 = i;
                        let _e444 = unnamed.uBlank[(_e440 + 1i)];
                        let _e445 = t;
                        let _e446 = i;
                        let _e451 = right;
                        let _e453 = p[0u];
                        let _e456 = up;
                        let _e458 = p[1u];
                        p = ((mix(_e439, _e444, vec3((_e445 - f32(_e446)))) + (_e451 * _e453)) + (_e456 * _e458));
                        let _e461 = right;
                        let _e463 = n[0u];
                        let _e465 = up;
                        let _e467 = n[1u];
                        let _e470 = forward;
                        let _e472 = n[2u];
                        n = (((_e461 * _e463) + (_e465 * _e467)) + (_e470 * _e472));
                    }
                }
            } else {
                let _e476 = unnamed.uKind;
                if (_e476 == 3f) {
                    let _e479 = aP_1[2u];
                    t_1 = _e479;
                    let _e481 = unnamed.uLineB;
                    let _e483 = unnamed.uLineA;
                    chord = (_e481 - _e483);
                    let _e486 = chord[2u];
                    let _e488 = chord[0u];
                    let _e491 = chord;
                    side = (vec2<f32>(_e486, -(_e488)) / vec2(max(0.001f, length(_e491.xz))));
                    let _e498 = side[0u];
                    let _e501 = unnamed.uPose[1u];
                    let _e505 = unnamed.uPose[0u];
                    let _e508 = side[1u];
                    let _e511 = unnamed.uPose[1u];
                    bow = vec3<f32>((_e498 * _e501), -(_e505), (_e508 * _e511));
                    let _e515 = unnamed.uLineA;
                    let _e517 = unnamed.uLineB;
                    let _e518 = t_1;
                    let _e521 = t_1;
                    let _e523 = t_1;
                    let _e526 = bow;
                    p = (mix(_e515, _e517, vec3(_e518)) + (_e526 * ((4f * _e521) * (1f - _e523))));
                    let _e529 = chord;
                    let _e530 = t_1;
                    let _e534 = bow;
                    tangent = (_e529 + (_e534 * (4f * (1f - (2f * _e530)))));
                    let _e538 = unnamed.uVP;
                    let _e539 = p;
                    clip = (_e538 * vec4<f32>(_e539.x, _e539.y, _e539.z, 1f));
                    let _e546 = unnamed.uVP;
                    let _e547 = tangent;
                    direction = (_e546 * vec4<f32>(_e547.x, _e547.y, _e547.z, 0f));
                    let _e553 = direction;
                    let _e556 = clip[3u];
                    let _e558 = clip;
                    let _e561 = direction[3u];
                    let _e565 = unnamed.uPixels;
                    screen = (((_e553.xy * _e556) - (_e558.xy * _e561)) * _e565);
                    let _e568 = screen[1u];
                    let _e571 = screen[0u];
                    let _e573 = screen;
                    perp = (vec2<f32>(-(_e568), _e571) / vec2(max(length(_e573), 0.0001f)));
                    let _e578 = clip;
                    unnamed_1.gl_Position = _e578;
                    let _e581 = aP_1[0u];
                    let _e582 = perp;
                    let _e585 = unnamed.uPixels;
                    let _e588 = clip[3u];
                    let _e593 = unnamed.uPose[2u];
                    let _e596 = unnamed_1.gl_Position;
                    let _e598 = (_e596.xy + (((((_e582 * _e581) / _e585) * _e588) * 1.15f) * _e593));
                    unnamed_1.gl_Position[0u] = _e598.x;
                    unnamed_1.gl_Position[1u] = _e598.y;
                    let _e607 = unnamed.uPose[2u];
                    let _e610 = unnamed.uPose[2u];
                    let _e612 = vC;
                    vC = (_e612 * (_e607 * _e610));
                    let _e614 = p;
                    vP = _e614;
                    vN = vec3<f32>(0f, 1f, 0f);
                    return;
                }
            }
        }
    }
    let _e616 = unnamed.uModel;
    let _e617 = p;
    vP = (_e616 * vec4<f32>(_e617.x, _e617.y, _e617.z, 1f)).xyz;
    let _e625 = unnamed.uModel;
    let _e633 = n;
    vN = normalize((mat3x3<f32>(_e625[0].xyz, _e625[1].xyz, _e625[2].xyz) * _e633));
    let _e637 = unnamed.uVP;
    let _e638 = vP;
    unnamed_1.gl_Position = (_e637 * vec4<f32>(_e638.x, _e638.y, _e638.z, 1f));
    return;
}

@vertex 
fn main(@location(0) aP: vec3<f32>, @location(1) aN: vec3<f32>, @location(2) aC: vec3<f32>, @location(3) aM: f32, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aP_1 = aP;
    aN_1 = aN;
    aC_1 = aC;
    aM_1 = aM;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e22 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e22);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e24 = vC;
    let _e25 = vLocal;
    let _e26 = vM;
    let _e27 = unnamed_1.gl_Position;
    let _e28 = vP;
    let _e29 = vN;
    return VertexOutput(_e24, _e25, _e26, _e27, _e28, _e29);
}
