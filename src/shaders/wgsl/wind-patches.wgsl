// The gusts on the sea (bindWindPatches), for whatever draws it: the sea mesh and the seas that stand up from it. Each includes
// this text, binds the block as unnamed_1 and declares uGustWater.
struct WindPatches {
    uPatchGrid: array<vec4<u32>, 1024>,
}

// The field repeats every 64 cells. Four packed wind vectors share each uniform slot.
fn windCell(cell: vec2<i32>) -> vec2<f32> {
    let site: vec2<i32> = (cell & vec2<i32>(63i, 63i));
    let i = 64i * site.y + site.x;
    return unpack2x16snorm(unnamed_1.uPatchGrid[i / 4i][i - i32(floor(f32(i) / f32(4i))) * 4i]);
}

// Interpolate adjacent packed cells before projecting the two wind bands onto the current gust.
fn windPuffAt(xz: vec2<f32>) -> f32 {
    let grid: vec2<f32> = (xz + unnamed.uGustWater.xy) * 0.125f;
    let uv: vec2<f32> = fract(grid);
    let cell: vec2<i32> = vec2<i32>(floor(grid));
    let southWest = windCell(cell);
    let southEast = windCell(cell + vec2<i32>(1i, 0i));
    let northWest = windCell(cell + vec2<i32>(0i, 1i));
    let northEast = windCell(cell + vec2<i32>(1i, 1i));
    let field = mix(mix(southWest, southEast, vec2(uv.x)), mix(northWest, northEast, vec2(uv.x)), vec2(uv.y));
    return dot(field, vec2<f32>(1f, unnamed.uGustWater.z));
}
