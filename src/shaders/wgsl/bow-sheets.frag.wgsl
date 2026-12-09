// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "bow sheets" (frag, GLSL sha256 b4bd13b235f9).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uWater: vec3<f32>,
}

var<private> vUV_1: vec2<f32>;
var<private> vState_1: vec3<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> o: vec4<f32>;

fn hash_u0028_vf2_u003b(p: ptr<function, vec2<f32>>) -> f32 {
    var a: vec3<f32>;

    let _e7 = (*p);
    a = fract((_e7.xyx * vec3<f32>(0.1031f, 0.1137f, 0.0927f)));
    let _e11 = a;
    let _e12 = a;
    let _e17 = a;
    a = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(31.71f)))));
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
    var s: f32;
    var v: f32;
    var age: f32;
    var seed: f32;
    var p_2: vec2<f32>;
    var bend: f32;
    var param_4: vec2<f32>;
    var veins: f32;
    var param_5: vec2<f32>;
    var pore: f32;
    var param_6: vec2<f32>;
    var crest: f32;
    var dist: f32;
    var fringe: f32;
    var body: f32;
    var roll: f32;
    var threads: f32;
    var holes: f32;
    var alpha: f32;
    var light: vec3<f32>;

    let _e66 = vUV_1[0u];
    s = _e66;
    let _e68 = vUV_1[1u];
    v = _e68;
    let _e70 = vState_1[0u];
    age = _e70;
    let _e72 = vState_1[1u];
    seed = _e72;
    let _e73 = s;
    let _e75 = seed;
    let _e78 = v;
    let _e80 = age;
    p_2 = vec2<f32>(((_e73 * 8f) + (_e75 * 5f)), ((_e78 * 3f) - (_e80 * 0.91f)));
    let _e84 = p_2;
    let _e86 = seed;
    param_4 = ((_e84 * 0.64f) + vec2(_e86));
    let _e89 = noise_u0028_vf2_u003b((&param_4));
    bend = _e89;
    let _e91 = p_2[0u];
    let _e93 = bend;
    let _e96 = v;
    let _e100 = p_2[1u];
    let _e102 = seed;
    param_5 = vec2<f32>((((_e91 * 2.1f) + (_e93 * 2f)) + (_e96 * 0.55f)), ((_e100 * 0.89f) + _e102));
    let _e105 = noise_u0028_vf2_u003b((&param_5));
    veins = _e105;
    let _e106 = p_2;
    let _e108 = bend;
    let _e110 = veins;
    param_6 = ((_e106 * vec2<f32>(2.4f, 2.1f)) + vec2<f32>((_e108 * 3f), _e110));
    let _e113 = noise_u0028_vf2_u003b((&param_6));
    pore = _e113;
    let _e114 = veins;
    let _e117 = s;
    let _e119 = seed;
    crest = ((0.66f + (0.26f * _e114)) + (0.05f * sin(((_e117 * 10f) + _e119))));
    let _e124 = crest;
    let _e125 = v;
    dist = (_e124 - _e125);
    let _e127 = s;
    let _e129 = s;
    fringe = (smoothstep(0f, 0.14f, _e127) * smoothstep(0f, 0.17f, (1f - _e129)));
    let _e133 = dist;
    let _e135 = v;
    body = (smoothstep(-0.055f, 0.106f, _e133) * smoothstep(0f, 0.16f, _e135));
    let _e138 = dist;
    roll = ((_e138 - 0.085f) / 0.15f);
    let _e141 = veins;
    let _e142 = pore;
    let _e146 = roll;
    let _e148 = roll;
    threads = (smoothstep(0.37f, 0.72f, (_e141 + (0.12f * _e142))) * exp((-(_e146) * _e148)));
    let _e152 = pore;
    let _e153 = v;
    let _e157 = age;
    holes = smoothstep(0.3f, 0.67f, ((_e152 + (0.24f * (1f - _e153))) - (0.19f * _e157)));
    let _e161 = body;
    let _e163 = holes;
    let _e165 = threads;
    let _e168 = fringe;
    let _e171 = vState_1[2u];
    let _e175 = age;
    let _e178 = age;
    alpha = (((((((0.13f * _e161) * _e163) + (0.32f * _e165)) * _e168) * (0.39f + (0.61f * _e171))) * smoothstep(0f, 0.14f, _e175)) * (1f - smoothstep(0.43f, 0.91f, _e178)));
    let _e183 = unnamed.uWater;
    let _e185 = unnamed.uCol;
    let _e187 = veins;
    let _e190 = threads;
    light = mix(_e183, (_e185 * 0.86f), vec3(((0.27f + (0.47f * _e187)) + (0.19f * _e190))));
    let _e195 = light;
    let _e196 = alpha;
    let _e197 = (_e195 * _e196);
    let _e198 = alpha;
    o = vec4<f32>(_e197.x, _e197.y, _e197.z, _e198);
    return;
}

@fragment 
fn main(@location(0) vUV: vec2<f32>, @location(1) vState: vec3<f32>) -> @location(0) vec4<f32> {
    vUV_1 = vUV;
    vState_1 = vState;
    main_1();
    let _e5 = o;
    return _e5;
}
