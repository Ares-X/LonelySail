// The crown cards have transparent corners. Discard these in the sun view too.
@fragment
fn main(@location(3) @interpolate(flat) surface: f32, @location(5) uv: vec2<f32>) {
    let q = 2f*uv-vec2(1f);
    if (surface>=7.375f && surface<7.5f && dot(q,q)>.6f) { discard; }
}
