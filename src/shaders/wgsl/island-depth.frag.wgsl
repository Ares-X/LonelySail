// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "island depth" (frag, GLSL sha256 be59835b79b2).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: 1 input location(s) moved to match the vertex stage by name; diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uReflectionPass: f32,
}

var<private> vH_1: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> o: vec4<f32>;

fn clipIslandBed_u0028_() {
    let _e5 = vH_1;
    let _e7 = unnamed.uReflectionPass;
    if (_e5 < select(-2.5f, 0f, (_e7 > 0.5f))) {
        discard;
    }
    return;
}

fn main_1() {
    clipIslandBed_u0028_();
    o = vec4<f32>(0f, 0f, 0f, 0f);
    return;
}

@fragment 
fn main(@location(3) vH: f32) -> @location(0) vec4<f32> {
    vH_1 = vH;
    main_1();
    let _e3 = o;
    return _e3;
}
