// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "sea surface film" (vert, GLSL sha256 e0ec00ed98db).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(0) member: vec2<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

var<private> gl_VertexIndex_1: i32;
var<private> vUv: vec2<f32>;
var<private> unnamed: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_InstanceIndex_1: i32;

fn main_1() {
    var p: vec2<f32>;

    let _e8 = gl_VertexIndex_1;
    let _e13 = gl_VertexIndex_1;
    p = vec2<f32>(f32(((_e8 << bitcast<u32>(1i)) & 2i)), f32((_e13 & 2i)));
    let _e17 = p;
    vUv = _e17;
    let _e18 = p;
    let _e21 = ((_e18 * 2f) - vec2(1f));
    unnamed.gl_Position = vec4<f32>(_e21.x, _e21.y, 1f, 1f);
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e10 = unnamed.gl_Position.y;
    unnamed.gl_Position.y = -(_e10);
    unnamed.gl_Position.z = (unnamed.gl_Position.z + unnamed.gl_Position.w) * 0.5;
    let _e12 = vUv;
    let _e13 = unnamed.gl_Position;
    return VertexOutput(_e12, _e13);
}
