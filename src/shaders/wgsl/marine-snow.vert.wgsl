// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "marine snow" (vert, GLSL sha256 5c8c6f7aa77f).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: point sprite: six corners of an instanced quad (gl_PointSize, gl_VertexID rewritten, main wrapped); clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uVP: mat4x4<f32>,
    uSite: vec2<f32>,
    uT: f32,
    uPixels: f32,
    uLight: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(1) member: f32,
    @location(0) member_1: vec2<f32>,
}

var<private> gl_InstanceIndex_1: i32;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> pointSize: f32;
var<private> vLight: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPointCoord: vec2<f32>;

fn rand_u0028_f1_u003b(id: ptr<function, f32>) -> f32 {
    let _e2 = (*id);
    return fract((sin(_e2) * 43758.547f));
}

fn pointMain_u0028_() {
    var i: f32;
    var p: vec3<f32>;
    var param: f32;
    var param_1: f32;
    var param_2: f32;
    var param_3: f32;
    var across: f32;
    var shaft: f32;
    var param_4: f32;

    let _e50 = gl_InstanceIndex_1;
    i = (f32(_e50) + 1f);
    let _e53 = i;
    param = (_e53 * 7.3f);
    let _e55 = rand_u0028_f1_u003b((&param));
    let _e58 = i;
    param_1 = (_e58 * 5.7f);
    let _e60 = rand_u0028_f1_u003b((&param_1));
    let _e63 = i;
    param_2 = (_e63 * 8.1f);
    let _e65 = rand_u0028_f1_u003b((&param_2));
    p = vec3<f32>(((_e55 - 0.48f) * 39f), (-0.8f - (_e60 * 15.8f)), ((_e65 - 0.49f) * 54f));
    let _e69 = i;
    let _e71 = unnamed.uT;
    let _e75 = i;
    let _e78 = unnamed.uT;
    let _e84 = p;
    let _e86 = (_e84.xz + (vec2<f32>(sin((_e69 + (_e71 * 0.14f))), cos(((_e75 * 0.7f) + (_e78 * 0.12f)))) * 0.42f));
    p[0u] = _e86.x;
    p[2u] = _e86.y;
    let _e91 = i;
    let _e94 = unnamed.uT;
    let _e100 = p[1u];
    p[1u] = (_e100 + (0.13f * sin(((_e91 * 0.2f) + (_e94 * 0.31f)))));
    let _e104 = unnamed.uVP;
    let _e105 = p;
    let _e108 = unnamed.uSite[0u];
    let _e111 = unnamed.uSite[1u];
    let _e113 = (_e105 + vec3<f32>(_e108, 0f, _e111));
    unnamed_1.gl_Position = (_e104 * vec4<f32>(_e113.x, _e113.y, _e113.z, 1f));
    let _e121 = unnamed.uPixels;
    let _e122 = i;
    param_3 = (_e122 * 3.11f);
    let _e124 = rand_u0028_f1_u003b((&param_3));
    let _e130 = unnamed_1.gl_Position[3u];
    pointSize = clamp(((_e121 * (0.01f + (0.032f * _e124))) / max(_e130, 0.3f)), 1f, 3.4f);
    let _e135 = p[0u];
    let _e137 = p[1u];
    let _e141 = p[2u];
    across = (((_e135 + (0.54f * _e137)) - (0.13f * _e141)) + 10f);
    let _e145 = across;
    let _e147 = across;
    shaft = exp(((-0.067f * _e145) * _e147));
    let _e150 = i;
    param_4 = (_e150 * 9.31f);
    let _e152 = rand_u0028_f1_u003b((&param_4));
    let _e155 = shaft;
    let _e160 = unnamed.uLight;
    let _e164 = unnamed_1.gl_Position[3u];
    vLight = ((((0.25f + (0.75f * _e152)) * (0.26f + (1.12f * _e155))) * _e160) * exp((-(max(_e164, 0f)) * 0.028f)));
    return;
}

fn main_1() {
    var corner: i32;
    var local: i32;
    var offset: vec2<f32>;

    pointMain_u0028_();
    let _e18 = gl_VertexIndex_1;
    corner = (_e18 - (i32(floor((f32(_e18) / f32(6i)))) * 6i));
    let _e26 = corner;
    if (_e26 < 3i) {
        let _e28 = corner;
        local = _e28;
    } else {
        let _e29 = corner;
        local = (6i - _e29);
    }
    let _e31 = local;
    corner = _e31;
    let _e32 = corner;
    let _e35 = corner;
    offset = ((vec2<f32>(f32((_e32 & 1i)), f32((_e35 >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    let _e43 = offset;
    let _e44 = pointSize;
    let _e48 = unnamed.uPointPixel;
    let _e52 = unnamed_1.gl_Position[3u];
    let _e55 = unnamed_1.gl_Position;
    let _e57 = (_e55.xy + (((_e43 * clamp(_e44, 1f, 511f)) * _e48) * _e52));
    unnamed_1.gl_Position[0u] = _e57.x;
    unnamed_1.gl_Position[1u] = _e57.y;
    let _e65 = offset[0u];
    let _e67 = offset[1u];
    vPointCoord = ((vec2<f32>(_e65, -(_e67)) * 0.5f) + vec2(0.5f));
    return;
}

@vertex 
fn main(@builtin(instance_index) gl_InstanceIndex: u32, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    main_1();
    let _e11 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e11);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e13 = unnamed_1.gl_Position;
    let _e14 = vLight;
    let _e15 = vPointCoord;
    return VertexOutput(_e13, _e14, _e15);
}
