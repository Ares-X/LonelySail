// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "foredeck spray" (frag, GLSL sha256 8d135d661ce5).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uFoam: vec3<f32>,
    uWater: vec3<f32>,
    uDirect: vec3<f32>,
    uKeyDir: vec3<f32>,
    uEye: vec3<f32>,
    uOrigin: vec4<f32>,
}

var<private> vOpacity_1: f32;
var<private> vWorld_1: vec3<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vKeyPass_1: f32;
var<private> vKind_1: i32;
var<private> vUV_1: vec2<f32>;
var<private> vFlight_1: f32;
var<private> vDropLight_1: vec2<f32>;
var<private> o: vec4<f32>;

fn hash_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> f32 {
    var a: vec3<f32>;

    let _e7 = (*p);
    a = fract((_e7.xyx * vec3<f32>(0.1031f, 0.103f, 0.0973f)));
    let _e11 = a;
    let _e12 = a;
    let _e17 = a;
    a = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(33.33f)))));
    let _e21 = a[0u];
    let _e23 = a[1u];
    let _e26 = a[2u];
    return fract(((_e21 + _e23) * _e26));
}

fn noise_u0028_vf2_u003b(p_1: ptr<function, vec2<f32>>) -> f32 {
    var i: vec2<f32>;
    var f: vec2<f32>;
    var param: vec2<f32>;
    var param_1: vec2<f32>;
    var param_2: vec2<f32>;
    var param_3: vec2<f32>;

    let _e14 = (*p_1);
    i = floor(_e14);
    let _e16 = (*p_1);
    f = fract(_e16);
    let _e18 = f;
    let _e19 = f;
    let _e21 = f;
    f = ((_e18 * _e19) * (vec2(3f) - (_e21 * 2f)));
    let _e26 = i;
    param = _e26;
    let _e27 = hash_u0028_vf2_u003b((&param));
    let _e28 = i;
    param_1 = (_e28 + vec2<f32>(1f, 0f));
    let _e30 = hash_u0028_vf2_u003b((&param_1));
    let _e32 = f[0u];
    let _e34 = i;
    param_2 = (_e34 + vec2<f32>(0f, 1f));
    let _e36 = hash_u0028_vf2_u003b((&param_2));
    let _e37 = i;
    param_3 = (_e37 + vec2(1f));
    let _e40 = hash_u0028_vf2_u003b((&param_3));
    let _e42 = f[0u];
    let _e45 = f[1u];
    return mix(mix(_e27, _e30, _e32), mix(_e36, _e40, _e42), _e45);
}

fn main_1() {
    var a_1: f32;
    var rel: vec3<f32>;
    var ray: vec3<f32>;
    var forward: f32;
    var scatter: f32;
    var direct: vec3<f32>;
    var uv: vec2<f32>;
    var p_2: vec2<f32>;
    var n: f32;
    var param_4: vec2<f32>;
    var param_5: vec2<f32>;
    var param_6: vec2<f32>;
    var fringe: f32;
    var cord: f32;
    var param_7: vec2<f32>;
    var lip: f32;
    var d: f32;
    var lace: f32;
    var rim: f32;
    var col: vec3<f32>;
    var area: vec3<f32>;
    var normal: vec3<f32>;
    var glint: f32;
    var r: f32;
    var vapor: f32;
    var param_8: vec2<f32>;
    var glint_1: f32;

    let _e94 = vOpacity_1;
    a_1 = _e94;
    let _e95 = vWorld_1;
    let _e97 = unnamed.uEye;
    rel = (_e95 - _e97);
    let _e99 = rel;
    ray = normalize(_e99);
    let _e101 = ray;
    let _e103 = unnamed.uKeyDir;
    forward = max(0f, dot(_e101, _e103));
    let _e106 = forward;
    let _e107 = forward;
    scatter = (_e106 * _e107);
    let _e109 = scatter;
    let _e110 = scatter;
    scatter = (_e110 * _e109);
    let _e113 = unnamed.uDirect;
    let _e114 = vKeyPass_1;
    direct = (_e113 * _e114);
    let _e116 = vKind_1;
    if (_e116 == 0i) {
        let _e118 = vUV_1;
        uv = _e118;
        let _e119 = uv;
        let _e123 = unnamed.uOrigin[3u];
        let _e124 = vFlight_1;
        p_2 = ((_e119 * vec2<f32>(16f, 5f)) + vec2<f32>(_e123, (-(_e124) * 2f)));
        let _e129 = p_2;
        let _e130 = p_2;
        param_4 = (_e130 * 0.42f);
        let _e132 = noise_u0028_vf2_u003b((&param_4));
        param_5 = (_e129 + vec2((1.25f * _e132)));
        let _e136 = noise_u0028_vf2_u003b((&param_5));
        let _e138 = p_2;
        param_6 = (_e138 * 2.8f);
        let _e140 = noise_u0028_vf2_u003b((&param_6));
        n = ((_e136 * 0.66f) + (_e140 * 0.34f));
        let _e144 = uv[0u];
        let _e147 = uv[0u];
        fringe = (smoothstep(0.05f, 0.2f, _e144) * smoothstep(0f, 0.16f, (1f - _e147)));
        let _e152 = uv[0u];
        let _e155 = uv[1u];
        let _e160 = unnamed.uOrigin[3u];
        let _e163 = uv[1u];
        let _e165 = vFlight_1;
        param_7 = vec2<f32>((((_e152 * 21f) + (_e155 * 2f)) + _e160), ((_e163 * 2f) - _e165));
        let _e168 = noise_u0028_vf2_u003b((&param_7));
        cord = _e168;
        let _e169 = cord;
        let _e172 = n;
        lip = ((0.68f + (0.25f * _e169)) + (0.05f * _e172));
        let _e175 = lip;
        let _e177 = uv[1u];
        d = (((_e175 - _e177) - 0.09f) / 0.16f);
        let _e181 = n;
        let _e183 = uv[1u];
        let _e187 = vFlight_1;
        lace = smoothstep(0.3f, 0.69f, ((_e181 + (0.12f * (1f - _e183))) - (0.19f * _e187)));
        let _e191 = d;
        let _e193 = d;
        let _e196 = cord;
        rim = (exp((-(_e191) * _e193)) * smoothstep(0.3f, 0.73f, _e196));
        let _e199 = fringe;
        let _e200 = lace;
        let _e202 = rim;
        let _e207 = uv[1u];
        let _e210 = lip;
        let _e212 = lip;
        let _e215 = uv[1u];
        let _e219 = a_1;
        a_1 = (_e219 * (((_e199 * ((0.24f * _e200) + (0.32f * _e202))) * smoothstep(0f, 0.2f, _e207)) * (1f - smoothstep((_e210 - 0.12f), (_e212 + 0.036f), _e215))));
        let _e222 = unnamed.uWater;
        let _e224 = unnamed.uFoam;
        let _e225 = n;
        let _e228 = rim;
        col = mix(_e222, _e224, vec3(clamp(((0.16f + (0.39f * _e225)) + (0.22f * _e228)), 0f, 1f)));
        let _e234 = vWorld_1;
        let _e235 = dpdx(_e234);
        let _e236 = vWorld_1;
        let _e237 = dpdy(_e236);
        area = cross(_e235, _e237);
        let _e239 = area;
        let _e240 = area;
        let _e241 = area;
        normal = (_e239 * inverseSqrt(max(0.0000000000000001f, dot(_e240, _e241))));
        let _e247 = unnamed.uKeyDir;
        let _e249 = normal;
        let _e251 = ray;
        glint = max(0f, dot(reflect(-(_e247), _e249), -(_e251)));
        let _e255 = direct;
        let _e256 = normal;
        let _e258 = unnamed.uKeyDir;
        let _e262 = lace;
        let _e265 = scatter;
        let _e268 = glint;
        let _e272 = lace;
        let _e274 = rim;
        let _e280 = col;
        col = (_e280 + (_e255 * ((0.035f + ((0.13f * abs(dot(_e256, _e258))) * _e262)) + (((0.08f + (0.65f * _e265)) + (1.14f * pow(_e268, 15f))) * ((0.22f * _e272) + (0.85f * _e274))))));
    } else {
        let _e282 = vUV_1;
        let _e283 = vUV_1;
        r = dot(_e282, _e283);
        let _e285 = r;
        if (_e285 >= 1f) {
            discard;
        }
        let _e287 = vKind_1;
        if (_e287 == 2i) {
            let _e289 = vUV_1;
            let _e293 = unnamed.uOrigin[3u];
            let _e296 = vFlight_1;
            param_8 = (((_e289 * 2.5f) + vec2(_e293)) + vec2((_e296 * 0.6f)));
            let _e300 = noise_u0028_vf2_u003b((&param_8));
            vapor = _e300;
            let _e301 = r;
            let _e304 = vapor;
            let _e308 = r;
            let _e312 = a_1;
            a_1 = (_e312 * ((exp((-3.6f * _e301)) * (0.071f + (0.074f * _e304))) * (1f - smoothstep(0.64f, 1f, _e308))));
            let _e315 = unnamed.uWater;
            let _e317 = unnamed.uFoam;
            let _e320 = direct;
            let _e321 = scatter;
            col = (mix(_e315, _e317, vec3(0.79f)) + (_e320 * (0.038f + (0.98f * _e321))));
        } else {
            let _e326 = vUV_1;
            let _e327 = vDropLight_1;
            glint_1 = (1f - smoothstep(0.04f, 0.7f, length(((_e326 - _e327) * vec2<f32>(1f, 1.4f)))));
            let _e333 = r;
            let _e336 = r;
            let _e340 = glint_1;
            let _e344 = a_1;
            a_1 = (_e344 * ((exp((-2.4f * _e333)) * (1f - smoothstep(0.57f, 1f, _e336))) * (0.26f + (0.22f * _e340))));
            let _e347 = unnamed.uWater;
            let _e349 = unnamed.uFoam;
            let _e350 = glint_1;
            let _e355 = direct;
            let _e356 = scatter;
            let _e359 = glint_1;
            let _e360 = scatter;
            col = (mix(_e347, _e349, vec3((0.46f + (0.38f * _e350)))) + (_e355 * ((0.035f + (0.24f * _e356)) + (_e359 * (0.14f + (0.94f * _e360))))));
        }
    }
    let _e367 = col;
    let _e368 = a_1;
    let _e369 = (_e367 * _e368);
    let _e370 = a_1;
    o = vec4<f32>(_e369.x, _e369.y, _e369.z, _e370);
    return;
}

@fragment 
fn main(@location(2) vOpacity: f32, @location(1) vWorld: vec3<f32>, @location(6) @interpolate(flat) vKeyPass: f32, @location(4) @interpolate(flat) vKind: i32, @location(0) vUV: vec2<f32>, @location(3) vFlight: f32, @location(5) @interpolate(flat) vDropLight: vec2<f32>) -> @location(0) vec4<f32> {
    vOpacity_1 = vOpacity;
    vWorld_1 = vWorld;
    vKeyPass_1 = vKeyPass;
    vKind_1 = vKind;
    vUV_1 = vUV;
    vFlight_1 = vFlight;
    vDropLight_1 = vDropLight;
    main_1();
    let _e15 = o;
    return _e15;
}
