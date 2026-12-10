// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "released crest droplets" (frag, GLSL sha256 6acd3df1a527).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: gl_PointCoord read from the corner varying; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uTint: vec3<f32>,
}

var<private> vSpray_1: vec4<f32>;
var<private> vPointCoord_1: vec2<f32>;
var<private> vJet_1: vec4<f32>;
var<private> o: vec4<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) 
var uCloudNoise_sampler: sampler;
@group(1) @binding(0) 
var uCloudNoise_image: texture_3d<f32>;

fn salt2_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> vec2<f32> {
    var v: vec3<f32>;

    let _e4 = (*p);
    v = fract((_e4.xyx * vec3<f32>(0.1031f, 0.0973f, 0.1099f)));
    let _e8 = v;
    let _e9 = v;
    let _e14 = v;
    v = (_e14 + vec3(dot(_e8, (_e9.yzx + vec3(33.33f)))));
    let _e17 = v;
    let _e19 = v;
    let _e22 = v;
    return fract(((_e17.xx + _e19.yz) * _e22.zy));
}

fn droplets_u0028_vf2_u003b(p_1: ptr<function, vec2<f32>>) -> f32 {
    var cell: vec2<f32>;
    var uv: vec2<f32>;
    var s: vec2<f32>;
    var param: vec2<f32>;
    var delta: vec2<f32>;
    var r: f32;
    var a: f32;
    var grain: f32;

    let _e26 = (*p_1);
    cell = floor(_e26);
    let _e28 = (*p_1);
    uv = fract(_e28);
    let _e30 = cell;
    param = _e30;
    let _e31 = salt2_u0028_vf2_u003b((&param));
    s = _e31;
    let _e32 = uv;
    let _e33 = s;
    delta = ((_e32 - (vec2(0.21f) + (_e33 * 0.58f))) * vec2<f32>(1.18f, 0.78f));
    let _e40 = s[1u];
    r = (0.105f + (0.16f * _e40));
    let _e44 = (*p_1)[0u];
    let _e45 = fwidth(_e44);
    let _e47 = (*p_1)[1u];
    let _e48 = fwidth(_e47);
    a = clamp((max(_e45, _e48) * 0.51f), 0.035f, 0.48f);
    let _e52 = r;
    let _e53 = a;
    let _e55 = r;
    let _e56 = a;
    let _e58 = delta;
    let _e63 = s[0u];
    grain = ((1f - smoothstep((_e52 - _e53), (_e55 + _e56), length(_e58))) * (0.46f + (0.54f * _e63)));
    let _e67 = grain;
    let _e68 = a;
    return mix(_e67, 0.088f, smoothstep(0.31f, 0.88f, (_e68 * 2f)));
}

fn main_1() {
    var alpha: f32;
    var point: vec2<f32>;
    var q: vec2<f32>;
    var r_1: f32;
    var t: f32;
    var seed: f32;
    var uv_1: vec3<f32>;
    var roll: f32;
    var width: f32;
    var r_2: f32;
    var edge: f32;
    var filaments: f32;
    var strands: f32;
    var grainUV: vec2<f32>;
    var grain_1: f32;
    var param_1: vec2<f32>;
    var param_2: vec2<f32>;

    let _e68 = vSpray_1[0u];
    alpha = _e68;
    let _e70 = vPointCoord_1[0u];
    let _e72 = vPointCoord_1[1u];
    point = ((vec2<f32>(_e70, (1f - _e72)) * 2f) - vec2(1f));
    let _e78 = point;
    let _e80 = vJet_1[1u];
    let _e83 = vJet_1[0u];
    let _e86 = point;
    let _e87 = vJet_1;
    q = vec2<f32>(dot(_e78, vec2<f32>(-(_e80), _e83)), dot(_e86, _e87.xy));
    let _e92 = vSpray_1[3u];
    if (_e92 > 0.5f) {
        let _e94 = q;
        let _e96 = q;
        r_1 = dot((_e94 * vec2<f32>(1.23f, 1f)), (_e96 * vec2<f32>(1.23f, 1f)));
        let _e99 = r_1;
        if (_e99 >= 1f) {
            discard;
        }
        let _e101 = r_1;
        let _e105 = alpha;
        alpha = (_e105 * (0.85f * smoothstep(0f, 0.72f, (1f - _e101))));
        let _e108 = unnamed.uTint;
        let _e109 = r_1;
        let _e114 = alpha;
        let _e115 = ((_e108 * (1.15f + (0.4f * (1f - _e109)))) * _e114);
        let _e116 = alpha;
        o = vec4<f32>(_e115.x, _e115.y, _e115.z, _e116);
        return;
    }
    let _e122 = vSpray_1[1u];
    t = _e122;
    let _e124 = vJet_1[2u];
    seed = _e124;
    let _e125 = q;
    let _e126 = (_e125 * vec2<f32>(2.7f, 1.7f));
    let _e127 = t;
    let _e132 = seed;
    let _e134 = seed;
    let _e135 = seed;
    uv_1 = (vec3<f32>(_e126.x, _e126.y, (_e127 * 0.62f)) + vec3<f32>((_e132 * 1.7f), _e134, (_e135 * 0.71f)));
    let _e139 = uv_1;
    let _e142 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (_e139 / vec3(32f)));
    roll = _e142.x;
    let _e144 = roll;
    let _e148 = q[0u];
    q[0u] = (_e148 + ((_e144 - 0.5f) * 0.39f));
    let _e152 = vJet_1[3u];
    let _e155 = q[1u];
    width = (mix(0.35f, 0.74f, _e152) * (0.89f - (0.22f * _e155)));
    let _e159 = q;
    let _e160 = width;
    r_2 = length((_e159 / vec2<f32>(_e160, 1f)));
    let _e164 = roll;
    let _e167 = roll;
    let _e170 = r_2;
    edge = (1f - smoothstep((0.25f + (0.2f * _e164)), (0.78f + (0.21f * _e167)), _e170));
    let _e173 = edge;
    if (_e173 < 0.015f) {
        discard;
    }
    let _e175 = uv_1;
    let _e181 = textureSample(uCloudNoise_image, uCloudNoise_sampler, (((_e175 * vec3<f32>(5.6f, 2.7f, 2.3f)) + vec3(4f)) / vec3(32f)));
    filaments = _e181.x;
    let _e183 = filaments;
    let _e185 = roll;
    strands = smoothstep(0.3f, 0.76f, ((0.62f * _e183) + (0.38f * _e185)));
    let _e189 = q;
    let _e191 = seed;
    grainUV = ((_e189 * vec2<f32>(17f, 22f)) + vec2((_e191 * 17f)));
    let _e195 = grainUV;
    param_1 = _e195;
    let _e196 = droplets_u0028_vf2_u003b((&param_1));
    let _e197 = grainUV;
    param_2 = ((_e197 * 1.68f) + vec2(6f));
    let _e201 = droplets_u0028_vf2_u003b((&param_2));
    grain_1 = (_e196 + (0.55f * _e201));
    let _e204 = edge;
    let _e205 = strands;
    let _e208 = grain_1;
    let _e212 = t;
    let _e214 = t;
    let _e218 = alpha;
    alpha = (_e218 * ((_e204 * ((0.073f + (0.25f * _e205)) + (0.52f * _e208))) / (1f + ((0.59f * _e212) * _e214))));
    let _e221 = unnamed.uTint;
    let _e222 = strands;
    let _e225 = grain_1;
    let _e230 = alpha;
    let _e231 = ((_e221 * ((0.9f + (0.4f * _e222)) + (0.32f * min(_e225, 1f)))) * _e230);
    let _e232 = alpha;
    o = vec4<f32>(_e231.x, _e231.y, _e231.z, _e232);
    return;
}

@fragment 
fn main(@location(1) @interpolate(flat) vSpray: vec4<f32>, @location(0) vPointCoord: vec2<f32>, @location(2) @interpolate(flat) vJet: vec4<f32>) -> @location(0) vec4<f32> {
    vSpray_1 = vSpray;
    vPointCoord_1 = vPointCoord;
    vJet_1 = vJet;
    main_1();
    let _e7 = o;
    return _e7;
}
