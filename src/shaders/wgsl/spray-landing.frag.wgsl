// RG = the height and the downward impulse the drop gives the water, B = the foam it leaves.
@fragment
fn main(@location(0) corner: vec2<f32>, @location(1) @interpolate(flat) load: vec3<f32>) -> @location(0) vec4<f32> {
    let near = max(0f, 1f - dot(corner, corner));
    return vec4(load*vec3(2f*near*near, 2f*near*near, near), 0f);
}
