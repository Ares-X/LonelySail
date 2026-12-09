// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "drifting sea ice" (frag, GLSL sha256 120da562a7af).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uAmbient: vec3<f32>,
    uDirect: vec3<f32>,
    uSun: vec3<f32>,
    uMoonlight: vec3<f32>,
    uMoon: vec3<f32>,
    uFog: vec3<f32>,
    uPass: f32,
    uFogDensity: f32,
}

var<private> vWorld_1: vec3<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vIce_1: vec3<f32>;
var<private> vSeed_1: f32;
@group(1) @binding(2) 
var uGrain_sampler: sampler;
@group(1) @binding(1) 
var uGrain_image: texture_2d<f32>;
var<private> vLevel_1: f32;
var<private> o: vec4<f32>;

fn main_1() {
    var face: vec3<f32>;
    var view: vec3<f32>;
    var uv: vec2<f32>;
    var grain: f32;
    var fleck: f32;
    var drift: f32;
    var baseN: vec3<f32>;
    var bump: f32;
    var dx: vec3<f32>;
    var dy: vec3<f32>;
    var tx: vec3<f32>;
    var ty: vec3<f32>;
    var det: f32;
    var grad: vec3<f32>;
    var N: vec3<f32>;
    var wetRim: f32;
    var frost: f32;
    var glass: vec3<f32>;
    var snow: vec3<f32>;
    var surface: vec3<f32>;
    var ndl: f32;
    var ndm: f32;
    var light: vec3<f32>;
    var back: f32;
    var rimThin: f32;
    var sss: vec3<f32>;
    var ndv: f32;
    var fr: f32;
    var reflDir: vec3<f32>;
    var skyEnv: vec3<f32>;
    var Hs: vec3<f32>;
    var Hm: vec3<f32>;
    var spec: f32;
    var mSpec: f32;
    var col: vec3<f32>;
    var alpha: f32;
    var phi_451_: bool;
    var phi_499_: bool;

    let _e112 = vWorld_1;
    let _e113 = dpdx(_e112);
    let _e114 = vWorld_1;
    let _e115 = dpdy(_e114);
    face = normalize(cross(_e113, _e115));
    let _e119 = unnamed.uEye;
    let _e120 = vWorld_1;
    view = normalize((_e119 - _e120));
    let _e123 = face;
    let _e124 = view;
    let _e126 = face;
    face = faceForward(_e123, -(_e124), _e126);
    let _e128 = vIce_1;
    let _e131 = vIce_1[1u];
    let _e136 = vSeed_1;
    uv = (((_e128.xz + vec2((0.44f * _e131))) * 0.27f) + vec2((_e136 * 17f)));
    let _e140 = uv;
    let _e142 = textureSample(uGrain_image, uGrain_sampler, (_e140 * 1.8f));
    grain = _e142.w;
    let _e144 = uv;
    let _e146 = textureSample(uGrain_image, uGrain_sampler, (_e144 * 3.7f));
    fleck = _e146.y;
    let _e148 = uv;
    let _e150 = vSeed_1;
    let _e152 = grain;
    let _e156 = textureSample(uGrain_image, uGrain_sampler, ((_e148 * 0.75f) + vec2<f32>((_e150 * 4.1f), (_e152 * 0.15f))));
    drift = _e156.x;
    let _e158 = face;
    let _e159 = vLevel_1;
    let _e162 = face[1u];
    baseN = normalize(mix(_e158, vec3<f32>(0f, 1f, 0f), vec3(((smoothstep(0.06f, 0.22f, _e159) * smoothstep(0.52f, 0.92f, _e162)) * 0.58f))));
    let _e169 = drift;
    let _e171 = grain;
    let _e174 = fleck;
    bump = (((0.042f * _e169) + (0.028f * _e171)) + (0.016f * _e174));
    let _e177 = vWorld_1;
    let _e178 = dpdx(_e177);
    dx = _e178;
    let _e179 = vWorld_1;
    let _e180 = dpdy(_e179);
    dy = _e180;
    let _e181 = dy;
    let _e182 = baseN;
    tx = cross(_e181, _e182);
    let _e184 = baseN;
    let _e185 = dx;
    ty = cross(_e184, _e185);
    let _e187 = dx;
    let _e188 = tx;
    det = dot(_e187, _e188);
    let _e190 = det;
    let _e192 = bump;
    let _e193 = dpdx(_e192);
    let _e194 = tx;
    let _e196 = bump;
    let _e197 = dpdy(_e196);
    let _e198 = ty;
    let _e202 = det;
    grad = ((((_e194 * _e193) + (_e198 * _e197)) * sign(_e190)) / vec3(max(0.0005f, abs(_e202))));
    let _e207 = baseN;
    let _e208 = grad;
    let _e209 = grad;
    N = normalize((_e207 - (_e208 / vec3((1f + (1.8f * length(_e209)))))));
    let _e217 = vLevel_1;
    wetRim = (1f - smoothstep(-0.01f, 0.12f, _e217));
    let _e220 = vLevel_1;
    let _e223 = N[1u];
    let _e226 = grain;
    let _e230 = wetRim;
    frost = (((smoothstep(0.05f, 0.25f, _e220) * smoothstep(0.34f, 0.84f, _e223)) * (0.32f + (0.62f * _e226))) * (1f - (0.92f * _e230)));
    let _e234 = vSeed_1;
    let _e236 = grain;
    glass = mix(vec3<f32>(0.018f, 0.098f, 0.138f), vec3<f32>(0.095f, 0.255f, 0.295f), vec3(((0.42f * _e234) + (0.58f * _e236))));
    let _e241 = wetRim;
    let _e243 = glass;
    glass = (_e243 * mix(1f, 0.64f, _e241));
    let _e245 = drift;
    let _e247 = grain;
    let _e250 = fleck;
    snow = mix(vec3<f32>(0.24f, 0.39f, 0.48f), vec3<f32>(0.68f, 0.76f, 0.8f), vec3(smoothstep(0.16f, 0.84f, (((0.48f * _e245) + (0.32f * _e247)) + (0.2f * _e250)))));
    let _e256 = glass;
    let _e257 = snow;
    let _e258 = frost;
    surface = mix(_e256, _e257, vec3(_e258));
    let _e261 = N;
    let _e263 = unnamed.uSun;
    ndl = max(0f, dot(_e261, _e263));
    let _e266 = N;
    let _e268 = unnamed.uMoon;
    ndm = max(0f, dot(_e266, _e268));
    let _e272 = unnamed.uAmbient;
    let _e274 = N[1u];
    let _e280 = unnamed.uDirect;
    let _e281 = ndl;
    let _e287 = unnamed.uMoonlight;
    let _e288 = ndm;
    light = (((_e272 * (0.42f + (0.52f * max(_e274, 0f)))) + (_e280 * (0.08f + (0.84f * _e281)))) + (_e287 * (0.09f + (0.7f * _e288))));
    let _e293 = view;
    let _e296 = unnamed.uSun;
    back = pow(clamp(dot(-(_e293), _e296), 0f, 1f), 3f);
    let _e300 = vLevel_1;
    rimThin = (1f - smoothstep(0.03f, 0.42f, abs((_e300 - 0.06f))));
    let _e306 = unnamed.uDirect;
    let _e307 = back;
    let _e312 = unnamed.uAmbient;
    let _e316 = frost;
    let _e320 = rimThin;
    sss = (((vec3<f32>(0.028f, 0.24f, 0.3f) * ((_e306 * (0.24f + (0.58f * _e307))) + (_e312 * 0.3f))) * (1f - (_e316 * 0.84f))) * (0.42f + (0.58f * _e320)));
    let _e324 = N;
    let _e325 = view;
    ndv = clamp(dot(_e324, _e325), 0f, 1f);
    let _e328 = ndv;
    let _e333 = frost;
    fr = ((0.028f + (0.6f * pow((1f - _e328), 3.6f))) * mix(0.98f, 0.12f, _e333));
    let _e336 = view;
    let _e338 = N;
    reflDir = reflect(-(_e336), _e338);
    let _e341 = unnamed.uAmbient;
    let _e344 = unnamed.uFog;
    let _e347 = reflDir[1u];
    skyEnv = mix((_e341 * vec3<f32>(0.48f, 0.76f, 0.92f)), (_e344 * 1.15f), vec3(smoothstep(-0.12f, 0.55f, _e347)));
    let _e352 = unnamed.uSun;
    let _e353 = view;
    Hs = normalize((_e352 + _e353));
    let _e357 = unnamed.uMoon;
    let _e358 = view;
    Hm = normalize((_e357 + _e358));
    let _e361 = N;
    let _e362 = Hs;
    let _e365 = frost;
    let _e368 = frost;
    let _e371 = ndl;
    spec = ((pow(max(dot(_e361, _e362), 0f), mix(84f, 22f, _e365)) * mix(0.65f, 0.07f, _e368)) * _e371);
    let _e373 = N;
    let _e374 = Hm;
    let _e377 = frost;
    let _e380 = frost;
    let _e383 = ndm;
    mSpec = ((pow(max(dot(_e373, _e374), 0f), mix(62f, 18f, _e377)) * mix(0.42f, 0.05f, _e380)) * _e383);
    let _e385 = surface;
    let _e386 = light;
    let _e388 = sss;
    let _e390 = skyEnv;
    let _e391 = fr;
    let _e395 = unnamed.uDirect;
    let _e396 = spec;
    let _e400 = unnamed.uMoonlight;
    let _e401 = mSpec;
    col = (((((_e385 * _e386) + _e388) + (_e390 * _e391)) + (_e395 * _e396)) + (_e400 * _e401));
    alpha = 1f;
    let _e405 = unnamed.uPass;
    let _e406 = (_e405 > 0.5f);
    phi_451_ = _e406;
    if _e406 {
        let _e408 = unnamed.uPass;
        phi_451_ = (_e408 < 1.5f);
    }
    let _e411 = phi_451_;
    if _e411 {
        let _e412 = vLevel_1;
        if (_e412 > 0.04f) {
            discard;
        }
        let _e414 = vLevel_1;
        let _e422 = view[1u];
        alpha = ((0.76f * exp((-(max(0f, -(_e414))) * 1.35f))) * (0.44f + (0.56f * max(_e422, 0f))));
        let _e427 = col;
        let _e429 = unnamed.uAmbient;
        let _e432 = unnamed.uDirect;
        col = mix(_e427, (((_e429 * 0.82f) + (_e432 * 0.3f)) * vec3<f32>(0.036f, 0.27f, 0.31f)), vec3(0.74f));
    } else {
        let _e439 = unnamed.uPass;
        let _e440 = (_e439 > 1.5f);
        phi_499_ = _e440;
        if _e440 {
            let _e441 = vLevel_1;
            phi_499_ = (_e441 < 0f);
        }
        let _e444 = phi_499_;
        if _e444 {
            discard;
        }
    }
    let _e445 = col;
    let _e447 = unnamed.uFog;
    let _e449 = unnamed.uEye;
    let _e450 = vWorld_1;
    let _e454 = unnamed.uFogDensity;
    let _e459 = mix(_e445, _e447, vec3((1f - exp((-(distance(_e449, _e450)) * _e454)))));
    let _e460 = alpha;
    o = vec4<f32>(_e459.x, _e459.y, _e459.z, _e460);
    return;
}

@fragment 
fn main(@location(0) vWorld: vec3<f32>, @location(1) vIce: vec3<f32>, @location(3) @interpolate(flat) vSeed: f32, @location(2) vLevel: f32) -> @location(0) vec4<f32> {
    vWorld_1 = vWorld;
    vIce_1 = vIce;
    vSeed_1 = vSeed;
    vLevel_1 = vLevel;
    main_1();
    let _e9 = o;
    return _e9;
}
