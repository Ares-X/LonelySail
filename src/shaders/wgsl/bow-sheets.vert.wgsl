// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "bow sheets" (vert, GLSL sha256 452efc95d98b).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member: vec2<f32>,
    @location(1) member_1: vec3<f32>,
}

var<private> gl_VertexIndex_1: i32;
var<private> aTime_1: vec4<f32>;
var<private> aDrift_1: vec4<f32>;
var<private> aOrigin_1: vec4<f32>;
var<private> aLaunch_1: vec4<f32>;
var<private> unnamed: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
@group(0) @binding(0) 
var<uniform> unnamed_1: gl_DefaultUniformBlock;
var<private> vUV: vec2<f32>;
var<private> vState: vec3<f32>;
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var cell: i32;
    var q: vec2<i32>;
    var indexable: array<vec2<i32>, 6>;
    var s: f32;
    var v: f32;
    var seed: f32;
    var t: f32;
    var crown: f32;
    var ripple: f32;
    var f: vec2<f32>;
    var side: vec2<f32>;
    var lip: f32;
    var curl: f32;
    var xz: vec2<f32>;
    var y: f32;

    let _e56 = gl_VertexIndex_1;
    cell = (_e56 / 6i);
    let _e58 = cell;
    let _e66 = cell;
    let _e69 = gl_VertexIndex_1;
    indexable = array<vec2<i32>, 6>(vec2<i32>(0i, 0i), vec2<i32>(1i, 0i), vec2<i32>(1i, 1i), vec2<i32>(0i, 0i), vec2<i32>(1i, 1i), vec2<i32>(0i, 1i));
    let _e78 = indexable[(_e69 - (i32(floor((f32(_e69) / f32(6i)))) * 6i))];
    q = (vec2<i32>((_e58 - (i32(floor((f32(_e58) / f32(20i)))) * 20i)), (_e66 / 20i)) + _e78);
    let _e81 = q[0u];
    s = (f32(_e81) / 20f);
    let _e85 = q[1u];
    v = (f32(_e85) / 7f);
    let _e89 = aTime_1[2u];
    seed = _e89;
    let _e91 = aTime_1[0u];
    let _e92 = s;
    let _e95 = v;
    t = max(0f, ((_e91 - (0.048f * _e92)) - (0.036f * (1f - _e95))));
    let _e100 = s;
    crown = sin((3.14159f * _e100));
    let _e103 = s;
    let _e105 = seed;
    let _e107 = s;
    let _e109 = seed;
    ripple = sin((((12f * _e103) + _e105) + (1.25f * sin(((7f * _e107) - _e109)))));
    let _e115 = aDrift_1;
    f = _e115.xy;
    let _e118 = f[1u];
    let _e120 = f[0u];
    let _e124 = aOrigin_1[3u];
    side = (vec2<f32>(_e118, -(_e120)) * _e124);
    let _e126 = v;
    let _e129 = crown;
    let _e133 = ripple;
    lip = (((0.19f + (0.81f * _e126)) * (0.71f + (0.29f * _e129))) * (0.91f + (0.09f * _e133)));
    let _e137 = v;
    curl = smoothstep(0.55f, 1f, _e137);
    let _e139 = aOrigin_1;
    let _e141 = f;
    let _e143 = aDrift_1[2u];
    let _e144 = t;
    let _e146 = s;
    let _e148 = aLaunch_1[2u];
    let _e151 = s;
    let _e154 = v;
    let _e157 = aLaunch_1[2u];
    let _e162 = side;
    let _e164 = aLaunch_1[3u];
    let _e165 = s;
    let _e168 = aLaunch_1[0u];
    let _e169 = t;
    let _e171 = v;
    let _e173 = v;
    let _e176 = curl;
    let _e180 = crown;
    let _e186 = aDrift_1[3u];
    let _e188 = aOrigin_1[3u];
    let _e190 = t;
    xz = ((_e139.xz + (_e141 * (((_e143 * _e144) - (_e146 * _e148)) - (((0.12f + (0.2f * _e151)) * _e154) * _e157)))) + (_e162 * (((_e164 * _e165) + (((_e168 * _e169) * ((0.17f + ((0.77f * _e171) * _e173)) + (0.24f * _e176))) * (0.78f + (0.22f * _e180)))) + ((_e186 * _e188) * _e190))));
    let _e196 = aOrigin_1[1u];
    let _e198 = aLaunch_1[1u];
    let _e199 = t;
    let _e201 = lip;
    let _e202 = v;
    let _e207 = curl;
    let _e212 = t;
    let _e214 = t;
    y = ((_e196 + ((_e198 * _e199) * ((_e201 + (0.19f * sin((3.14159f * _e202)))) - (0.16f * _e207)))) - ((4.905f * _e212) * _e214));
    let _e218 = unnamed_1.uVP;
    let _e220 = xz[0u];
    let _e221 = y;
    let _e223 = xz[1u];
    unnamed.gl_Position = (_e218 * vec4<f32>(_e220, _e221, _e223, 1f));
    let _e227 = s;
    let _e228 = v;
    vUV = vec2<f32>(_e227, _e228);
    let _e230 = t;
    let _e232 = aTime_1[1u];
    let _e235 = aTime_1[2u];
    let _e237 = aTime_1[3u];
    vState = vec3<f32>((_e230 / _e232), _e235, _e237);
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @location(3) aTime: vec4<f32>, @location(1) aDrift: vec4<f32>, @location(0) aOrigin: vec4<f32>, @location(2) aLaunch: vec4<f32>, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    aTime_1 = aTime;
    aDrift_1 = aDrift;
    aOrigin_1 = aOrigin;
    aLaunch_1 = aLaunch;
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e19 = unnamed.gl_Position.y;
    unnamed.gl_Position.y = -(_e19);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    let _e21 = unnamed.gl_Position;
    let _e22 = vUV;
    let _e23 = vState;
    return VertexOutput(_e21, _e22, _e23);
}
