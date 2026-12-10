// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "sleeper in fog" (vert, GLSL sha256 bd67bd13e31b).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: clip Z mapped from -w..w to 0..w.
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uAnchor: vec3<f32>,
    uLocalEye: vec3<f32>,
    uTurn: vec2<f32>,
    uScale: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(0) member: vec3<f32>,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> gl_VertexIndex_1: i32;
var<private> vBound: vec3<f32>;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_InstanceIndex_1: i32;

fn veilWorld_u0028_vf3_u003b(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    let _e6 = unnamed.uAnchor;
    let _e8 = unnamed.uScale;
    let _e11 = unnamed.uTurn[0u];
    let _e13 = (*p)[0u];
    let _e17 = unnamed.uTurn[1u];
    let _e19 = (*p)[2u];
    let _e23 = (*p)[1u];
    let _e26 = unnamed.uTurn[0u];
    let _e28 = (*p)[2u];
    let _e32 = unnamed.uTurn[1u];
    let _e34 = (*p)[0u];
    return (_e6 + (vec3<f32>(((_e11 * _e13) + (_e17 * _e19)), _e23, ((_e26 * _e28) - (_e32 * _e34))) * _e8));
}

fn main_1() {
    var a: vec2<f32>;
    var indexable: array<vec2<f32>, 6>;
    var f: i32;
    var p_1: vec3<f32>;
    var param: vec3<f32>;

    let _e23 = gl_VertexIndex_1;
    indexable = array<vec2<f32>, 6>(vec2<f32>(-1f, -1f), vec2<f32>(1f, -1f), vec2<f32>(1f, 1f), vec2<f32>(-1f, -1f), vec2<f32>(1f, 1f), vec2<f32>(-1f, 1f));
    let _e32 = indexable[(_e23 - (i32(floor((f32(_e23) / f32(6i)))) * 6i))];
    a = _e32;
    let _e33 = gl_VertexIndex_1;
    f = (_e33 / 6i);
    let _e35 = f;
    if (_e35 == 0i) {
        let _e37 = a;
        p_1 = vec3<f32>(1f, _e37.x, _e37.y);
    } else {
        let _e41 = f;
        if (_e41 == 1i) {
            let _e44 = a[0u];
            let _e47 = a[1u];
            p_1 = vec3<f32>(-1f, -(_e44), _e47);
        } else {
            let _e49 = f;
            if (_e49 == 2i) {
                let _e52 = a[1u];
                let _e54 = a[0u];
                p_1 = vec3<f32>(_e52, 1f, _e54);
            } else {
                let _e56 = f;
                if (_e56 == 3i) {
                    let _e59 = a[1u];
                    let _e61 = a[0u];
                    p_1 = vec3<f32>(_e59, -1f, -(_e61));
                } else {
                    let _e64 = f;
                    if (_e64 == 4i) {
                        let _e66 = a;
                        p_1 = vec3<f32>(_e66.x, _e66.y, 1f);
                    } else {
                        let _e71 = a[0u];
                        let _e74 = a[1u];
                        p_1 = vec3<f32>(-(_e71), _e74, -1f);
                    }
                }
            }
        }
    }
    let _e76 = p_1;
    vBound = mix(vec3<f32>(-1.75f, -0.22f, -1.3f), vec3<f32>(1.75f, 1.48f, 1.3f), (vec3(0.5f) + (_e76 * 0.5f)));
    let _e82 = unnamed.uVP;
    let _e83 = vBound;
    param = _e83;
    let _e84 = veilWorld_u0028_vf3_u003b((&param));
    unnamed_1.gl_Position = (_e82 * vec4<f32>(_e84.x, _e84.y, _e84.z, 1f));
    return;
}

@vertex 
fn main(@builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    main_1();
    let _e10 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e10);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e12 = vBound;
    let _e13 = unnamed_1.gl_Position;
    return VertexOutput(_e12, _e13);
}
