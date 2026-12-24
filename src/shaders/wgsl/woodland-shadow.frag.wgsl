// The crown cards have transparent corners. Discard these in the sun view too.
// A plant that stands as a near tree casts that tree's shadow.
@fragment
fn main(@location(3) @interpolate(flat) surface: f32, @location(4) wash: vec2<f32>, @location(5) uv: vec2<f32>) {
    let q = 2f*uv-vec2(1f);
    let sprig = surface==7.453125f;
    if (surface>=7.375f && surface<7.5f && dot(q,q)>select(.6f,.42f,sprig)) { discard; }
    if (abs(wash.x)<.5f) { discard; }
}
