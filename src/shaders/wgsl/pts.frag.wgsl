// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "pts" (frag, GLSL sha256 e28fcbfde897).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: gl_PointCoord read from the corner varying; 5 input location(s) moved to match the vertex stage by name; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uBowCol: vec3<f32>,
}

var<private> vPointCoord_1: vec2<f32>;
var<private> vEllipse_1: vec3<f32>;
var<private> vBig_1: f32;
var<private> vL_1: f32;
var<private> vSeed_1: f32;
var<private> o: vec4<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vPhosphor_1: f32;

fn main_1() {
    var q: vec2<f32>;
    var aligned: vec2<f32>;
    var flight: f32;
    var fade: f32;
    var dist: f32;
    var ripple: f32;
    var a: f32;
    var dist_1: f32;
    var body: f32;
    var glint: f32;
    var a_1: f32;
    var r: f32;
    var a_2: f32;

    let _e61 = vPointCoord_1;
    q = ((_e61 * 2f) - vec2(1f));
    let _e66 = q[1u];
    q[1u] = -(_e66);
    let _e69 = q;
    let _e70 = vEllipse_1;
    let _e73 = q;
    let _e75 = vEllipse_1[1u];
    let _e78 = vEllipse_1[0u];
    let _e82 = vEllipse_1[2u];
    aligned = vec2<f32>(dot(_e69, _e70.xy), (dot(_e73, vec2<f32>(-(_e75), _e78)) * _e82));
    let _e85 = vBig_1;
    if (_e85 < 0f) {
        let _e87 = vL_1;
        flight = (1f - _e87);
        let _e89 = flight;
        let _e91 = flight;
        fade = (smoothstep(0f, 0.12f, _e89) * (1f - smoothstep(0.44f, 0.95f, _e91)));
        let _e95 = vBig_1;
        if (_e95 < -1.5f) {
            let _e98 = aligned[0u];
            let _e100 = vSeed_1;
            let _e106 = aligned[0u];
            let _e111 = aligned[1u];
            aligned[1u] = (_e111 + ((0.22f * sin(((_e98 * 4f) + (9f * _e100)))) * (0.8f - (0.3f * _e106))));
            let _e114 = aligned;
            let _e115 = aligned;
            dist = dot(_e114, _e115);
            let _e118 = aligned[0u];
            let _e121 = aligned[1u];
            let _e124 = vSeed_1;
            let _e130 = aligned[1u];
            let _e132 = vSeed_1;
            ripple = (0.69f + ((0.31f * sin((((6f * _e118) - (2f * _e121)) + (13f * _e124)))) * sin(((4.8f * _e130) + _e132))));
            let _e137 = fade;
            let _e138 = vSeed_1;
            let _e142 = dist;
            let _e146 = ripple;
            let _e148 = dist;
            a = ((((_e137 * (0.084f + (0.055f * _e138))) * exp((-3.8f * _e142))) * _e146) * (1f - smoothstep(0.56f, 1f, _e148)));
            let _e153 = unnamed.uBowCol;
            let _e155 = a;
            let _e156 = ((_e153 * vec3<f32>(0.73f, 0.82f, 0.85f)) * _e155);
            let _e157 = a;
            o = vec4<f32>(_e156.x, _e156.y, _e156.z, _e157);
            return;
        }
        let _e163 = aligned[1u];
        let _e165 = aligned[0u];
        let _e170 = aligned[0u];
        let _e172 = vSeed_1;
        aligned[1u] = ((_e163 * mix(1.6f, 0.83f, smoothstep(-0.8f, 0.8f, _e165))) + (0.11f * sin(((2.6f * _e170) + (_e172 * 6f)))));
        let _e179 = aligned;
        let _e180 = aligned;
        dist_1 = dot(_e179, _e180);
        let _e182 = dist_1;
        let _e185 = dist_1;
        body = (exp((-2.9f * _e182)) * (1f - smoothstep(0.56f, 1f, _e185)));
        let _e189 = aligned;
        let _e191 = aligned;
        glint = exp((-13f * dot((_e189 - vec2<f32>(0.26f, 0.16f)), (_e191 - vec2<f32>(0.26f, 0.16f)))));
        let _e196 = fade;
        let _e197 = body;
        let _e199 = vSeed_1;
        a_1 = ((_e196 * _e197) * (0.28f + (0.12f * _e199)));
        let _e204 = unnamed.uBowCol;
        let _e205 = glint;
        let _e209 = a_1;
        let _e210 = ((_e204 * mix(vec3<f32>(0.39f, 0.54f, 0.6f), vec3<f32>(0.94f, 0.94f, 0.94f), vec3(_e205))) * _e209);
        let _e211 = a_1;
        o = vec4<f32>(_e210.x, _e210.y, _e210.z, _e211);
        return;
    }
    let _e216 = aligned;
    let _e217 = aligned;
    r = dot(_e216, _e217);
    let _e219 = r;
    if (_e219 > 1f) {
        discard;
    }
    let _e221 = r;
    let _e223 = vL_1;
    let _e226 = r;
    let _e228 = r;
    let _e231 = r;
    let _e234 = vL_1;
    let _e237 = vBig_1;
    a_2 = mix((((1f - _e221) * _e223) * 0.55f), (((((1f - _e226) * (1f - _e228)) * (1f - _e231)) * _e234) * 0.22f), _e237);
    let _e240 = unnamed.uCol;
    let _e241 = vPhosphor_1;
    let _e243 = vSeed_1;
    let _e248 = a_2;
    let _e249 = ((_e240 + ((vec3<f32>(0.012f, 0.61f, 0.82f) * _e241) * (0.16f + (0.58f * _e243)))) * _e248);
    let _e250 = a_2;
    o = vec4<f32>(_e249.x, _e249.y, _e249.z, _e250);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(4) vEllipse: vec3<f32>, @location(3) vBig: f32, @location(2) vL: f32, @location(5) @interpolate(flat) vSeed: f32, @location(1) @interpolate(flat) vPhosphor: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vEllipse_1 = vEllipse;
    vBig_1 = vBig;
    vL_1 = vL;
    vSeed_1 = vSeed;
    vPhosphor_1 = vPhosphor;
    main_1();
    let _e13 = o;
    return _e13;
}
