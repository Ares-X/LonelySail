// V6 finish.js, separable 15 tap glow. Extract highlights on the first pass only.
struct gl_DefaultUniformBlock {
    uAxis: vec2<f32>,
    uBright: f32,
    uExposure: f32,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(1) var uTex_image: texture_2d<f32>;
@group(1) @binding(2) var uTex_sampler: sampler;

@fragment
fn main(@location(0) v:vec2f)->@location(0) vec4f {
    var c=vec3f(0);
    var total=0.0;
    for(var i=-7;i<=7;i++) {
        let t=f32(i);
        let w=exp(-t*t*.072);
        let s=textureSample(uTex_image,uTex_sampler,v+t*unnamed.uAxis).rgb;
        c+=w*max(vec3f(0),s*unnamed.uExposure-.39*unnamed.uBright);
        total+=w;
    }
    return vec4f(c/total,1);
}
