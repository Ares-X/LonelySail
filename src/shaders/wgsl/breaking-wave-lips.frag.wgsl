// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "breaking wave lips" (frag, GLSL sha256 43742050ae8c).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCamPos: vec3<f32>,
    uWaterCol: vec3<f32>,
    uSSSCol: vec3<f32>,
    uSkyCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uFogDen: f32,
}

var<private> vPatch_1: vec2<f32>;
var<private> vEvent_1: vec4<f32>;
var<private> vWorld_1: vec3<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> o: vec4<f32>;

fn flake_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> f32 {
    var a: vec3<f32>;

    let _e7 = (*p);
    a = fract((_e7.xyx * vec3<f32>(0.1031f, 0.1137f, 0.0927f)));
    let _e11 = a;
    let _e12 = a;
    let _e17 = a;
    a = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(19.19f)))));
    let _e21 = a[0u];
    let _e23 = a[1u];
    let _e26 = a[2u];
    return fract(((_e21 + _e23) * _e26));
}

fn fracture_u0028_vf2_u003b(p_1: ptr<function, vec2<f32>>) -> f32 {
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
    let _e27 = flake_u0028_vf2_u003b((&param));
    let _e28 = i;
    param_1 = (_e28 + vec2<f32>(1f, 0f));
    let _e30 = flake_u0028_vf2_u003b((&param_1));
    let _e32 = f[0u];
    let _e34 = i;
    param_2 = (_e34 + vec2<f32>(0f, 1f));
    let _e36 = flake_u0028_vf2_u003b((&param_2));
    let _e37 = i;
    param_3 = (_e37 + vec2(1f));
    let _e40 = flake_u0028_vf2_u003b((&param_3));
    let _e42 = f[0u];
    let _e45 = f[1u];
    return mix(mix(_e27, _e30, _e32), mix(_e36, _e40, _e42), _e45);
}

fn main_1() {
    var s: f32;
    var v: f32;
    var age: f32;
    var seed: f32;
    var fibres: vec2<f32>;
    var coarse: f32;
    var param_4: vec2<f32>;
    var threads: f32;
    var param_5: vec2<f32>;
    var edge: f32;
    var shatter: f32;
    var gaps: f32;
    var skin: f32;
    var white: f32;
    var wash: f32;
    var body: f32;
    var alpha: f32;
    var normal: vec3<f32>;
    var view: vec3<f32>;
    var glancing: f32;
    var transmitted: f32;
    var water: vec3<f32>;
    var wet: vec3<f32>;
    var froth: vec3<f32>;
    var color: vec3<f32>;

    let _e82 = vPatch_1[0u];
    s = _e82;
    let _e84 = vPatch_1[1u];
    v = _e84;
    let _e86 = vEvent_1[1u];
    age = _e86;
    let _e88 = vEvent_1[2u];
    seed = _e88;
    let _e89 = s;
    let _e91 = seed;
    let _e94 = v;
    let _e96 = age;
    fibres = vec2<f32>(((_e89 * 49f) + (_e91 * 91f)), ((_e94 * 4f) - (_e96 * 0.82f)));
    let _e100 = fibres;
    param_4 = (_e100 * vec2<f32>(0.27f, 1.5f));
    let _e102 = fracture_u0028_vf2_u003b((&param_4));
    coarse = _e102;
    let _e103 = fibres;
    let _e104 = coarse;
    param_5 = (_e103 + vec2<f32>((_e104 * 5f), 0f));
    let _e108 = fracture_u0028_vf2_u003b((&param_5));
    threads = _e108;
    let _e109 = v;
    let _e110 = coarse;
    edge = (_e109 - (0.88f + (0.13f * _e110)));
    let _e114 = age;
    shatter = smoothstep(0.52f, 1.31f, _e114);
    let _e116 = threads;
    let _e117 = v;
    let _e121 = shatter;
    gaps = smoothstep(0.22f, 0.56f, ((_e116 + ((0.44f - _e117) * 0.95f)) - (0.15f * _e121)));
    let _e125 = edge;
    let _e128 = gaps;
    let _e129 = v;
    skin = ((1f - smoothstep(-0.09f, 0.045f, _e125)) * mix(1f, _e128, smoothstep(0.42f, 0.88f, _e129)));
    let _e133 = v;
    let _e134 = threads;
    let _e138 = age;
    white = (smoothstep(0.45f, 0.88f, (_e133 + (0.19f * _e134))) * smoothstep(0.13f, 0.64f, _e138));
    let _e142 = vEvent_1[3u];
    let _e143 = threads;
    let _e146 = v;
    let _e149 = v;
    wash = (((_e142 * smoothstep(0.3f, 0.74f, _e143)) * smoothstep(0f, 0.24f, _e146)) * smoothstep(0f, 0.36f, (1f - _e149)));
    let _e154 = vEvent_1[0u];
    body = smoothstep(0.025f, 0.42f, _e154);
    let _e156 = body;
    let _e157 = skin;
    let _e159 = v;
    let _e163 = wash;
    alpha = (((_e156 * _e157) * mix(0.95f, 0.65f, smoothstep(0.35f, 0.85f, _e159))) + (0.49f * _e163));
    let _e166 = white;
    let _e167 = wash;
    white = max(_e166, smoothstep(0f, 0.21f, _e167));
    let _e170 = vWorld_1;
    let _e171 = dpdx(_e170);
    let _e172 = vWorld_1;
    let _e173 = dpdy(_e172);
    normal = normalize((cross(_e171, _e173) + vec3<f32>(0f, 0.000000001f, 0f)));
    let _e177 = alpha;
    if (_e177 < 0.007f) {
        discard;
    }
    let _e180 = unnamed.uCamPos;
    let _e181 = vWorld_1;
    view = normalize((_e180 - _e181));
    let _e184 = normal;
    let _e185 = view;
    let _e188 = normal;
    normal = (_e188 * sign(dot(_e184, _e185)));
    let _e190 = normal;
    let _e191 = view;
    glancing = (1f - clamp(dot(_e190, _e191), 0f, 1f));
    let _e195 = normal;
    let _e198 = unnamed.uSunDir;
    transmitted = pow(((max(0f, dot(-(_e195), _e198)) * 0.78f) + 0.15f), 2f);
    let _e205 = unnamed.uWaterCol;
    let _e208 = unnamed.uSSSCol;
    let _e209 = transmitted;
    let _e213 = v;
    water = mix((_e205 * 0.86f), (_e208 * (0.51f + (_e209 * 0.84f))), vec3((0.36f + (0.31f * _e213))));
    let _e218 = water;
    let _e220 = unnamed.uSkyCol;
    let _e222 = glancing;
    let _e224 = glancing;
    wet = mix(_e218, (_e220 * 0.68f), vec3((0.15f + ((0.23f * _e222) * _e224))));
    let _e230 = unnamed.uSkyCol;
    let _e233 = unnamed.uFogCol;
    let _e237 = unnamed.uSunCol;
    let _e238 = normal;
    let _e240 = unnamed.uSunDir;
    froth = (((_e230 * 1.5f) + (_e233 * 0.5f)) + (_e237 * (0.12f + (0.24f * max(0f, dot(_e238, _e240))))));
    let _e247 = wet;
    let _e248 = froth;
    let _e249 = white;
    let _e250 = threads;
    color = mix(_e247, _e248, vec3((_e249 * (0.35f + (0.62f * _e250)))));
    let _e256 = color;
    let _e258 = unnamed.uFogCol;
    let _e260 = unnamed.uCamPos;
    let _e261 = vWorld_1;
    let _e266 = unnamed.uFogDen;
    color = mix(_e256, _e258, vec3((1f - exp((-(length((_e260 - _e261))) * _e266)))));
    let _e272 = color;
    let _e273 = alpha;
    let _e274 = (_e272 * _e273);
    let _e275 = alpha;
    o = vec4<f32>(_e274.x, _e274.y, _e274.z, _e275);
    return;
}

@fragment 
fn main(@location(1) vPatch: vec2<f32>, @location(2) vEvent: vec4<f32>, @location(0) vWorld: vec3<f32>) -> @location(0) vec4<f32> {
    vPatch_1 = vPatch;
    vEvent_1 = vEvent;
    vWorld_1 = vWorld;
    main_1();
    let _e7 = o;
    return _e7;
}
