// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-contact" (frag, GLSL sha256 61aef9184185).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    viewMatrix: mat4x4<f32>,
    cameraPosition: vec3<f32>,
    isOrthographic: u32,
    sceneStorage: f32,
    sceneFog: f32,
}

var<private> pc_fragColor: vec4<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> contact_1: vec2<f32>;

fn main_1() {
    let _e7 = unnamed.sceneStorage;
    let _e9 = vec3((0.0001f * _e7));
    let _e11 = contact_1[0u];
    let _e13 = unnamed.sceneFog;
    let _e16 = contact_1[1u];
    pc_fragColor = vec4<f32>(_e9.x, _e9.y, _e9.z, (_e11 * exp((-(_e13) * _e16))));
    return;
}

@fragment 
fn main(@location(0) contact: vec2<f32>) -> @location(0) vec4<f32> {
    contact_1 = contact;
    main_1();
    let _e3 = pc_fragColor;
    return _e3;
}
