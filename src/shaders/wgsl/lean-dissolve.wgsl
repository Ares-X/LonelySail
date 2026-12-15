
// When the full program of an uncached WebGL2 visit has compiled (src/render/startup.js, #611), it draws and its lean
// variant draws over it on the pixels whose interleaved gradient noise is below the lean share. The share falls from 1
// to 0, and the full program shows through as a fine grain.
fn leanDissolveCell(pixel: vec2<f32>) -> f32 {
    return fract(52.982918f * fract(dot(floor(pixel), vec2<f32>(0.06711056f, 0.00583715f))));
}
