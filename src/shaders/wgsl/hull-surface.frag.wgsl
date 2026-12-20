// What the sea reads of the water beside the hull: RG = its slope where the crests have drawn together,
// A = how high it stands over the sea.
struct gl_DefaultUniformBlock {
    uStep: vec4<f32>,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uWave_image: texture_2d<f32>;

fn wave(at: vec2<i32>) -> vec4<f32> {
    return textureLoad(uWave_image, at & vec2(511i), 0i);
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    let at = vec2<i32>(pixel.xy);
    let scale = .5f/field.uStep.y;
    let x = (wave(at + vec2(1i, 0i)) - wave(at - vec2(1i, 0i)))*scale;
    let z = (wave(at + vec2(0i, 1i)) - wave(at - vec2(0i, 1i)))*scale;
    let a = 1f + x.z;
    let d = 1f + z.w;
    let area = max(.4f, a*d - x.w*z.z);
    let slope = vec2(d*x.x - x.w*z.x, a*z.x - z.z*x.x)/area;
    return vec4(slope*min(1f, 1.6f/max(.01f, length(slope))), area, wave(at).x);
}
