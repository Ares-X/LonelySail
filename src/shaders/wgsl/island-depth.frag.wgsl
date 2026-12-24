// Hand-maintained island depth prepass. The vertex is shared with the surface and MSAA resolve stages.
// Frozen GLSL: 5d56a38, island-depth.frag. Keep the height at its linked input location.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uReflectionPass: f32,
    uTide: vec2<f32>,
    uCamPos: vec3<f32>,
    uStrand: array<vec4<f32>, 3>,
}

@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1)
var uStrandMap_image: texture_2d_array<f32>;
@group(1) @binding(2)
var uStrandMap_sampler: sampler;

@fragment
fn main(@location(3) vH: f32, @location(0) vW: vec3<f32>) -> @location(0) vec4<f32> {
    // The main view needs the shallow sea floor; the reflection clips the terrain at water level.
    let minimumHeight = unnamed.uTide.x + select(-2.5f, 0f, unnamed.uReflectionPass > 0.5f);
    if (vH < minimumHeight || (unnamed.uReflectionPass < 0.5f && underStrand(vW.xz, unnamed.uTide.x))) {
        discard;
    }
    return vec4<f32>(0f);
}

//!include strand-bed.wgsl
