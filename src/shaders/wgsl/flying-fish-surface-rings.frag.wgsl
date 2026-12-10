// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "flying fish surface rings" (frag, GLSL sha256 e34bbee055d3).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLight: vec3<f32>,
}

var<private> vShape_1: vec4<f32>;
var<private> vXZ_1: vec2<f32>;
var<private> o: vec4<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;

fn main_1() {
    var t: f32;
    var end: f32;
    var entry: f32;
    var foam: f32;
    var seed: f32;
    var q: vec2<f32>;
    var r: f32;
    var a: f32;
    var radius: f32;
    var aa: f32;
    var d: f32;
    var outer: f32;
    var inner: f32;
    var flank: f32;
    var facet: f32;
    var fan: f32;
    var crest: f32;
    var stitch: f32;
    var alpha: f32;
    var dark: f32;

    let _e74 = vShape_1[0u];
    t = _e74;
    let _e76 = vShape_1[3u];
    end = _e76;
    let _e78 = vShape_1[1u];
    entry = min(1f, _e78);
    let _e81 = vShape_1[1u];
    foam = max(0f, (_e81 - 1f));
    let _e85 = vShape_1[2u];
    seed = _e85;
    let _e86 = vXZ_1;
    q = (_e86 / vec2<f32>(0.8f, 1.13f));
    let _e88 = q;
    r = length(_e88);
    let _e91 = q[1u];
    let _e93 = q[0u];
    a = atan2(_e91, _e93);
    let _e95 = t;
    radius = (0.055f + (0.66f * _e95));
    let _e98 = r;
    let _e99 = fwidth(_e98);
    aa = max(0.012f, (_e99 * 0.5f));
    let _e102 = r;
    let _e103 = radius;
    let _e105 = a;
    let _e107 = seed;
    let _e109 = t;
    let _e115 = a;
    let _e117 = seed;
    d = (((_e102 - _e103) - (0.025f * sin((((3f * _e105) + _e107) + (0.6f * _e109))))) - (0.014f * sin(((7f * _e115) - _e117))));
    let _e122 = aa;
    let _e123 = aa;
    let _e125 = t;
    let _e128 = foam;
    let _e131 = d;
    outer = (1f - smoothstep(_e122, (((_e123 + 0.021f) + (0.008f * _e125)) + (0.035f * _e128)), abs(_e131)));
    let _e135 = aa;
    let _e137 = d;
    let _e142 = t;
    inner = ((1f - smoothstep(0.013f, (0.04f + _e135), abs((_e137 + 0.13f)))) * smoothstep(0.12f, 0.38f, _e142));
    let _e146 = q[0u];
    let _e148 = r;
    flank = (abs(_e146) / max(0.025f, _e148));
    let _e151 = a;
    let _e153 = seed;
    let _e156 = a;
    let _e158 = seed;
    let _e160 = t;
    facet = (0.32f + (0.68f * smoothstep(-0.72f, 0.44f, (sin(((3f * _e151) + _e153)) + (0.6f * sin((((7f * _e156) - _e158) - (0.6f * _e160))))))));
    let _e169 = flank;
    let _e171 = q[1u];
    let _e173 = r;
    fan = smoothstep(0.22f, 0.82f, (_e169 + (0.2f * (-(_e171) / max(0.025f, _e173)))));
    let _e179 = outer;
    let _e180 = inner;
    let _e183 = facet;
    let _e185 = fan;
    crest = (((_e179 + (0.3f * _e180)) * _e183) * _e185);
    let _e188 = q[0u];
    let _e192 = q[1u];
    let _e199 = q[1u];
    let _e205 = t;
    stitch = ((exp(((-14f * abs(_e188)) - (4.8f * abs((_e192 + 0.16f))))) * (0.6f + (0.4f * cos((28f * _e199))))) * (1f - smoothstep(0.1f, 0.53f, _e205)));
    let _e209 = crest;
    let _e210 = foam;
    let _e214 = stitch;
    let _e217 = end;
    let _e218 = t;
    let _e222 = entry;
    alpha = clamp(((((_e209 * (0.41f + (0.28f * _e210))) + (_e214 * 0.54f)) * (1f - smoothstep(0.09f, _e217, _e218))) * (0.64f + (0.36f * _e222))), 0f, 1f);
    let _e227 = aa;
    let _e228 = aa;
    let _e230 = d;
    let _e235 = fan;
    let _e237 = facet;
    let _e239 = end;
    let _e240 = t;
    dark = (((((1f - smoothstep(_e227, (0.052f + _e228), abs((_e230 + 0.053f)))) * _e235) * _e237) * (1f - smoothstep(0.18f, _e239, _e240))) * 0.28f);
    let _e246 = unnamed.uLight;
    let _e247 = alpha;
    let _e249 = dark;
    let _e252 = (_e246 * ((0.46f * _e247) + (0.035f * _e249)));
    let _e253 = alpha;
    let _e254 = dark;
    let _e255 = alpha;
    o = vec4<f32>(_e252.x, _e252.y, _e252.z, (_e253 + (_e254 * (1f - _e255))));
    return;
}

@fragment 
fn main(@location(1) @interpolate(flat) vShape: vec4<f32>, @location(0) vXZ: vec2<f32>) -> @location(0) vec4<f32> {
    vShape_1 = vShape;
    vXZ_1 = vXZ;
    main_1();
    let _e5 = o;
    return _e5;
}
