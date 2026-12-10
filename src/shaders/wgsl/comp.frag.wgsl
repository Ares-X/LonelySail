// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "comp" (frag, GLSL sha256 13beb9f4ecb9).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: gl_FragCoord.y counted from the bottom row, height taken from uScene_image; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uCloudBase: f32,
    uExpo: f32,
    uBloomK: f32,
    uSat: f32,
    uAir: f32,
    uWatch: f32,
    uGaze: vec4<f32>,
    uFixation: vec2<f32>,
    uRetinalField: vec4<f32>,
    uLift: vec3<f32>,
    uGain: vec3<f32>,
    uSunDir: vec3<f32>,
    uShaftLight: vec3<f32>,
    uForward: vec3<f32>,
    uInvRotationVP: mat4x4<f32>,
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
var<private> gl_FragCoord_1: vec4<f32>;
var<private> vUv_1: vec2<f32>;
@group(1) @binding(6) 
var uScene_sampler: sampler;
@group(1) @binding(5) 
var uScene_image: texture_2d<f32>;
@group(1) @binding(8) 
var uBloom_sampler: sampler;
@group(1) @binding(7) 
var uBloom_image: texture_2d<f32>;
@group(1) @binding(10) 
var uRetina_sampler: sampler;
@group(1) @binding(9) 
var uRetina_image: texture_2d<f32>;
var<private> o: vec4<f32>;

fn filmResponse_u0028_vf3_u003b(x: ptr<function, vec3<f32>>) -> vec3<f32> {
    var base: vec3<f32>;
    var toe: vec3<f32>;
    var above: vec3<f32>;

    let _e14 = (*x);
    (*x) = max(_e14, vec3<f32>(0f, 0f, 0f));
    let _e16 = (*x);
    base = min(_e16, vec3<f32>(1f, 1f, 1f));
    let _e18 = base;
    let _e19 = base;
    let _e24 = base;
    let _e25 = base;
    toe = ((_e18 * ((_e19 * 2.51f) + vec3(0.03f))) / ((_e24 * ((_e25 * 2.43f) + vec3(0.59f))) + vec3(0.14f)));
    let _e33 = (*x);
    above = max((_e33 - vec3(1f)), vec3<f32>(0f, 0f, 0f));
    let _e37 = toe;
    let _e38 = above;
    let _e40 = above;
    return (_e37 + ((_e38 * 0.196203f) / (vec3(0.9248f) + _e40)));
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

fn forwardDepth_u0028_vf2_u003b(uv: ptr<function, vec2<f32>>) -> f32 {
    var d_1: f32;

    let _e10 = (*uv);
    let _e11 = textureSample(uDepth_image, uDepth_sampler, _e10);
    d_1 = _e11.x;
    let _e15 = unnamed.uProjZ[1u];
    let _e16 = d_1;
    let _e21 = unnamed.uProjZ[0u];
    return (_e15 / min(-0.000001f, (((2f * _e16) - 1f) + _e21)));
}

fn h12_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> f32 {
    var p3_: vec3<f32>;

    let _e7 = (*p);
    p3_ = fract((_e7.xyx * 0.1031f));
    let _e11 = p3_;
    let _e12 = p3_;
    let _e17 = p3_;
    p3_ = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(33.33f)))));
    let _e21 = p3_[0u];
    let _e23 = p3_[1u];
    let _e26 = p3_[2u];
    return fract(((_e21 + _e23) * _e26));
}

fn main_1() {
    var dither: f32;
    var param_1: vec2<f32>;
    var uv_1: vec2<f32>;
    var rim: f32;
    var strain: f32;
    var d_2: vec2<f32>;
    var pull: f32;
    var c: vec3<f32>;
    var slip: vec2<f32>;
    var echo: vec3<f32>;
    var b: vec3<f32>;
    var clip: vec4<f32>;
    var ray: vec3<f32>;
    var mu: f32;
    var reach_1: f32;
    var param_2: vec2<f32>;
    var scattered: f32;
    var sunlit: f32;
    var i: i32;
    var tau: f32;
    var t: f32;
    var param_3: vec3<f32>;
    var param_4: vec3<f32>;
    var param_5: f32;
    var phase: f32;
    var film: vec2<f32>;
    var peak: f32;
    var mapped: vec3<f32>;
    var param_6: vec3<f32>;
    var chroma: vec3<f32>;
    var l: f32;
    var luma: f32;
    var tunnel: f32;
    var p_1: vec2<f32>;
    var field: f32;
    var radius: f32;
    var here: f32;
    var surround: f32;
    var signal: f32;
    var print: f32;
    var local_1: f32;

    let _e111 = gl_FragCoord_1;
    param_1 = _e111.xy;
    let _e113 = h12_u0028_vf2_u003b((&param_1));
    dither = _e113;
    let _e114 = vUv_1;
    uv_1 = _e114;
    rim = 0f;
    strain = 0f;
    let _e117 = unnamed.uGaze[0u];
    if (_e117 > 0f) {
        let _e119 = vUv_1;
        let _e121 = unnamed.uFixation;
        d_2 = (_e119 - _e121);
        let _e123 = d_2;
        rim = smoothstep(0.08f, 0.7f, length((_e123 * vec2<f32>(1.22f, 0.95f))));
        let _e129 = unnamed.uGaze[0u];
        let _e130 = rim;
        strain = (_e129 * _e130);
        let _e132 = strain;
        let _e135 = unnamed.uGaze[2u];
        pull = (_e132 * _e135);
        let _e138 = d_2[0u];
        let _e139 = pull;
        let _e143 = unnamed.uGaze[1u];
        let _e148 = uv_1[0u];
        uv_1[0u] = (_e148 - ((_e138 * _e139) * (0.012f + (0.023f * _e143))));
        let _e151 = pull;
        let _e153 = d_2[0u];
        let _e156 = d_2[0u];
        let _e160 = unnamed.uGaze[1u];
        let _e164 = d_2[1u];
        let _e169 = uv_1[1u];
        uv_1[1u] = (_e169 + (_e151 * ((((0.039f * _e153) * _e156) * (1f + _e160)) - (0.015f * _e164))));
    }
    let _e172 = uv_1;
    let _e173 = textureSample(uScene_image, uScene_sampler, _e172);
    c = _e173.xyz;
    let _e177 = unnamed.uGaze[2u];
    let _e179 = strain;
    if ((_e177 > 0f) && (_e179 > 0.001f)) {
        let _e182 = uv_1;
        let _e184 = unnamed.uFixation;
        let _e188 = unnamed.uGaze[1u];
        let _e192 = strain;
        let _e196 = unnamed.uGaze[2u];
        slip = ((((_e182 - _e184) * (0.007f + (0.013f * _e188))) * _e192) * _e196);
        let _e198 = uv_1;
        let _e199 = slip;
        let _e201 = textureSample(uScene_image, uScene_sampler, (_e198 - _e199));
        echo = _e201.xyz;
        let _e203 = c;
        let _e204 = echo;
        let _e205 = strain;
        let _e209 = unnamed.uGaze[2u];
        c = mix(_e203, _e204, ((vec3<f32>(0.33f, 0.18f, 0.41f) * _e205) * _e209));
    }
    let _e212 = uv_1;
    let _e213 = textureSample(uBloom_image, uBloom_sampler, _e212);
    b = _e213.xyz;
    let _e215 = b;
    let _e217 = unnamed.uBloomK;
    let _e219 = c;
    c = (_e219 + (_e215 * _e217));
    let _e222 = unnamed.uAir;
    if (_e222 > 0f) {
        let _e225 = unnamed.uInvRotationVP;
        let _e226 = uv_1;
        let _e229 = ((_e226 * 2f) - vec2(1f));
        clip = (_e225 * vec4<f32>(_e229.x, _e229.y, 1f, 1f));
        let _e234 = clip;
        let _e237 = clip[3u];
        ray = normalize((_e234.xyz / vec3(_e237)));
        let _e241 = ray;
        let _e243 = unnamed.uSunDir;
        mu = dot(_e241, _e243);
        let _e245 = mu;
        if (_e245 > 0.25f) {
            let _e247 = uv_1;
            param_2 = _e247;
            let _e248 = forwardDepth_u0028_vf2_u003b((&param_2));
            let _e249 = ray;
            let _e251 = unnamed.uForward;
            reach_1 = (_e248 / max(0.17f, dot(_e249, _e251)));
            let _e255 = reach_1;
            let _e257 = unnamed.uCloudBase;
            let _e259 = ray[1u];
            reach_1 = min(_e255, min(6500f, (_e257 / max(0.04f, _e259))));
            let _e265 = unnamed.uAir;
            let _e267 = reach_1;
            scattered = (1f - exp((-(_e265) * _e267)));
            sunlit = 0f;
            i = 0i;
            loop {
                let _e271 = i;
                if (_e271 < 6i) {
                    let _e273 = i;
                    let _e276 = scattered;
                    tau = ((f32(_e273) + 0.5f) * (_e276 / 6f));
                    let _e279 = tau;
                    let _e285 = unnamed.uAir;
                    t = (-(log(max(0.002f, (1f - _e279)))) / _e285);
                    let _e287 = ray;
                    let _e288 = t;
                    param_3 = (_e287 * _e288);
                    let _e291 = unnamed.uSunDir;
                    param_4 = _e291;
                    param_5 = 2.1f;
                    let _e292 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_3), (&param_4), (&param_5));
                    let _e293 = sunlit;
                    sunlit = (_e293 + _e292);
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e295 = i;
                    i = (_e295 + 1i);
                }
            }
            let _e297 = mu;
            let _e299 = mu;
            phase = (smoothstep(0.25f, 0.9f, _e297) * (0.2f + (0.8f * pow(max(0f, _e299), 7f))));
            let _e306 = unnamed.uShaftLight;
            let _e307 = scattered;
            let _e308 = sunlit;
            let _e312 = phase;
            let _e314 = c;
            c = (_e314 + ((_e306 * ((_e307 * _e308) / 6f)) * _e312));
        }
    }
    let _e316 = vUv_1;
    film = (_e316 - vec2(0.5f));
    let _e320 = unnamed.uExpo;
    let _e321 = film;
    let _e322 = film;
    let _e327 = c;
    c = (_e327 * (_e320 / (1f + (0.52f * dot(_e321, _e322)))));
    let _e330 = c[0u];
    let _e332 = c[1u];
    let _e335 = c[2u];
    peak = max(max(_e330, _e332), _e335);
    let _e337 = c;
    param_6 = _e337;
    let _e338 = filmResponse_u0028_vf3_u003b((&param_6));
    mapped = _e338;
    let _e339 = c;
    let _e341 = mapped[0u];
    let _e343 = mapped[1u];
    let _e346 = mapped[2u];
    let _e348 = peak;
    chroma = (_e339 * (max(max(_e341, _e343), _e346) / max(_e348, 0.00001f)));
    let _e352 = mapped;
    let _e353 = chroma;
    let _e354 = peak;
    c = mix(_e352, _e353, vec3((0.18f * smoothstep(0.55f, 3f, _e354))));
    let _e359 = c;
    l = dot(_e359, vec3<f32>(0.2126f, 0.7152f, 0.0722f));
    let _e361 = l;
    let _e363 = c;
    let _e365 = unnamed.uSat;
    c = mix(vec3(_e361), _e363, vec3(_e365));
    let _e368 = c;
    c = pow(max(_e368, vec3<f32>(0f, 0f, 0f)), vec3<f32>(0.45454547f, 0.45454547f, 0.45454547f));
    let _e371 = c;
    let _e373 = unnamed.uGain;
    let _e376 = unnamed.uLift;
    let _e377 = c;
    c = ((_e371 * _e373) + (_e376 * (vec3(1f) - _e377)));
    let _e384 = unnamed.uGaze[0u];
    if (_e384 > 0f) {
        let _e386 = c;
        luma = dot(_e386, vec3<f32>(0.2126f, 0.7152f, 0.0722f));
        let _e388 = c;
        let _e389 = luma;
        let _e393 = unnamed.uGaze[0u];
        let _e394 = rim;
        c = mix(_e388, vec3(_e389), vec3((_e393 * (0.25f + (0.53f * _e394)))));
        let _e402 = unnamed.uGaze[0u];
        let _e406 = strain;
        let _e409 = unnamed.uGaze[1u];
        let _e415 = c;
        c = (_e415 * ((vec3(1f) - (vec3<f32>(0.095f, 0.027f, 0.042f) * _e402)) - vec3((_e406 * (0.32f + (0.18f * _e409))))));
        let _e417 = vUv_1;
        let _e419 = unnamed.uFixation;
        tunnel = smoothstep(0.075f, 0.63f, length(((_e417 - _e419) * vec2<f32>(1.14f, 0.92f))));
        let _e425 = unnamed.uWatch;
        let _e426 = tunnel;
        let _e430 = unnamed.uGaze[1u];
        let _e435 = c;
        c = (_e435 * (1f - ((_e425 * _e426) * (0.15f + (0.085f * _e430)))));
        let _e439 = unnamed.uGaze[3u];
        if (_e439 > 0.001f) {
            let _e441 = vUv_1;
            let _e443 = unnamed.uRetinalField;
            let _e447 = unnamed.uRetinalField;
            p_1 = ((_e441 - _e443.xy) / _e447.zw);
            let _e450 = p_1;
            let _e451 = p_1;
            field = (1f - smoothstep(0.38f, 1f, dot(_e450, _e451)));
            let _e455 = field;
            if (_e455 > 0f) {
                let _e459 = unnamed.uRetinalField[2u];
                let _e463 = unnamed.uRetinalField[3u];
                radius = min((_e459 * 192f), (_e463 * 128f));
                let _e466 = vUv_1;
                let _e467 = textureSampleLevel(uRetina_image, uRetina_sampler, _e466, 0.75f);
                here = _e467.x;
                let _e469 = vUv_1;
                let _e470 = radius;
                let _e474 = textureSampleLevel(uRetina_image, uRetina_sampler, _e469, clamp(log2((0.42f * _e470)), 2f, 4.1f));
                surround = _e474.x;
                let _e476 = surround;
                let _e477 = here;
                signal = (12f * (_e476 - _e477));
                let _e480 = signal;
                let _e481 = signal;
                print = (_e480 / (1f + abs(_e481)));
                let _e485 = print;
                let _e489 = unnamed.uGaze[3u];
                let _e491 = field;
                let _e493 = print;
                if (_e493 < 0f) {
                    let _e495 = luma;
                    local_1 = min(0.48f, (1.8f * _e495));
                } else {
                    local_1 = 1f;
                }
                let _e498 = local_1;
                let _e500 = c;
                c = (_e500 + ((((vec3<f32>(0.102f, 0.139f, 0.116f) * _e485) * _e489) * _e491) * _e498));
            }
        }
    }
    let _e502 = dither;
    let _e505 = c;
    c = (_e505 + vec3(((_e502 - 0.5f) / 255f)));
    let _e508 = c;
    o = vec4<f32>(_e508.x, _e508.y, _e508.z, 1f);
    return;
}

@fragment 
fn main(@builtin(position) gl_FragCoord: vec4<f32>, @location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    gl_FragCoord_1 = vec4<f32>(gl_FragCoord.x, f32(textureDimensions(uScene_image).y) - gl_FragCoord.y, gl_FragCoord.z, gl_FragCoord.w);
    vUv_1 = vUv;
    main_1();
    let _e5 = o;
    return _e5;
}
