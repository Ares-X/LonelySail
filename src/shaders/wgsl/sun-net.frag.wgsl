// A texel of seabed holds as much light as the patch of water its rays came through: the area each triangle had before it
// was squeezed or folded, summed over the sheets that cross here. The mean over the tile is one.
@fragment
fn main(@location(0) surface: vec2<f32>, @location(1) @interpolate(flat) net: vec3<f32>, @location(2) @interpolate(flat) sheet: vec2<f32>) -> @location(0) vec4<f32> {
    let x = dpdx(surface);
    let y = dpdy(surface);
    // A sliver between two texels gives no more than the light of its whole triangle.
    return vec4(net*min(abs(x.x*y.y - x.y*y.x)*sheet.x, sheet.y), 1f);
}
