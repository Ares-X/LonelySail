// First target: the blob's facing in its own frame turned upright, its brightness and its weight. Second: drops too
// small for a shape of their own, and mist.
@group(1) @binding(0) var uDepth_image: texture_2d<f32>;

struct Light {
    @location(0) body: vec4<f32>,
    @location(1) fine: vec4<f32>,
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>, @location(0) corner: vec2<f32>, @location(1) @interpolate(flat) shape: vec4<f32>,
    @location(2) @interpolate(flat) axis: vec2<f32>) -> Light {
    if (pixel.z > textureLoad(uDepth_image, vec2<i32>(pixel.xy), 0i).x) { discard; }
    let x = corner.x*(1f + shape.x);
    let q = vec2(sign(x)*max(0f, abs(x) - shape.x), corner.y);
    let r2 = dot(q, q);
    if (r2 >= 1f) { discard; }
    let weight = (1f - r2)*(1f - r2);
    // How far the surface faces up, and across the flight.
    let up = dot(q, axis);
    let right = dot(q, vec2(axis.y, -axis.x));
    let body = weight*shape.y;
    let fine = (1f - r2)*(1f - shape.y)*shape.z;
    return Light(vec4(right*body, up*body, weight*body, body), vec4(fine*(1f - shape.w), fine*shape.w, 0f, 0f));
}
