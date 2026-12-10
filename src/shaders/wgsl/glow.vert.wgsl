// Hand-maintained since the lighthouse beam (Issue #322). Translated from WebGL2 baseline 5d56a38, program "glow" (vert);
// tools/webgpu/translate.cjs no longer writes it. Point sprite: six corners of an instanced quad; clip Z mapped from -w..w to 0..w.
// A beam (|uBeam| > 1) is drawn as BEAM_PUFFS instances spread along uBeam, denser near the lamp; each puff carries the share
// of scattered light of its span (b*b - a*a), so the total does not depend on the count. Keep BEAM_PUFFS in step with
// drawNavigationLights in src/render/passes/surface-objects.js.
const BEAM_PUFFS: f32 = 160f;

struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uVP: mat4x4<f32>,
    uP: vec3<f32>,
    uEye: vec3<f32>,
    uBeam: vec3<f32>,
    uSize: f32,
    uFocal: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(1) member: f32,
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) member_1: vec2<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vScatter: f32;
var<private> gl_InstanceIndex_1: i32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> pointSize: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPointCoord: vec2<f32>;

fn pointMain_u0028_() {
    var p: vec3<f32>;
    var width: f32;
    var a: f32;
    var b: f32;
    var t: f32;
    var extent: f32;
    var radius: f32;
    var facing: f32;
    var phase: f32;
    var r: vec2<f32>;
    var local: f32;

    let _e37 = unnamed.uP;
    p = _e37;
    width = 0f;
    vScatter = -1f;
    let _e39 = unnamed.uBeam;
    let _e41 = unnamed.uBeam;
    if (dot(_e39, _e41) > 1f) {
        let _e44 = gl_InstanceIndex_1;
        a = (f32(_e44) / BEAM_PUFFS);
        let _e47 = a;
        b = (_e47 + (1f / BEAM_PUFFS));
        let _e49 = a;
        let _e50 = a;
        let _e52 = b;
        let _e53 = b;
        t = (0.5f * ((_e49 * _e50) + (_e52 * _e53)));
        let _e58 = unnamed.uBeam;
        let _e59 = t;
        let _e61 = p;
        p = (_e61 + (_e58 * _e59));
        let _e64 = unnamed.uBeam;
        extent = length(_e64);
        let _e66 = extent;
        let _e68 = t;
        radius = (1.4f + ((0.052f * _e66) * _e68));
        let _e72 = unnamed.uBeam;
        let _e73 = extent;
        let _e77 = unnamed.uEye;
        let _e78 = p;
        facing = dot((_e72 / vec3(_e73)), normalize((_e77 - _e78)));
        let _e82 = facing;
        phase = (0.28f + (0.9f * pow(max(_e82, 0f), 3f)));
        let _e87 = phase;
        let _e88 = extent;
        let _e90 = b;
        let _e91 = b;
        let _e93 = a;
        let _e94 = a;
        let _e98 = radius;
        let _e100 = extent;
        let _e101 = t;
        let _e106 = t;
        vScatter = (((((_e87 * _e88) * ((_e90 * _e91) - (_e93 * _e94))) / _e98) / (1f + ((_e100 * _e101) * 0.026f))) * (1f - smoothstep(0.64f, 1f, _e106)));
        let _e110 = radius;
        width = (2f * _e110);
    }
    let _e112 = p;
    let _e115 = unnamed.uEye;
    r = (_e112.xz - _e115.xz);
    let _e118 = r;
    let _e119 = r;
    let _e123 = p[1u];
    p[1u] = (_e123 - (dot(_e118, _e119) * 0.00000007848f));
    let _e127 = unnamed.uVP;
    let _e128 = p;
    unnamed_1.gl_Position = (_e127 * vec4<f32>(_e128.x, _e128.y, _e128.z, 1f));
    let _e135 = width;
    if (_e135 > 0f) {
        let _e137 = width;
        let _e139 = unnamed.uFocal;
        let _e143 = unnamed_1.gl_Position[3u];
        local = clamp(((_e137 * _e139) / max(_e143, 0.1f)), 1f, 160f);
    } else {
        let _e148 = unnamed.uSize;
        local = _e148;
    }
    let _e149 = local;
    pointSize = _e149;
    let _e150 = width;
    if (_e150 > 0f) {
        let _e154 = unnamed_1.gl_Position[3u];
        let _e156 = vScatter;
        vScatter = (_e156 * smoothstep(2f, 12f, _e154));
    }
    return;
}

fn main_1() {
    var corner: i32;
    var local_1: i32;
    var offset: vec2<f32>;

    pointMain_u0028_();
    let _e18 = gl_VertexIndex_1;
    corner = (_e18 - (i32(floor((f32(_e18) / f32(6i)))) * 6i));
    let _e26 = corner;
    if (_e26 < 3i) {
        let _e28 = corner;
        local_1 = _e28;
    } else {
        let _e29 = corner;
        local_1 = (6i - _e29);
    }
    let _e31 = local_1;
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
    let _e13 = vScatter;
    let _e14 = unnamed_1.gl_Position;
    let _e15 = vPointCoord;
    return VertexOutput(_e13, _e14, _e15);
}
