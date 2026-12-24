// The smooth bed and the sand along the shore (world/strand.js), read by the land and the sea. Each reader declares
// uStrandMap, uStrand and uCamPos.
// x: height of the bed. y: how much of a sandy strand it is. zw: the red and blue of the dry sand. cover: 0 beyond the maps.
struct StrandBed {
    at: vec4<f32>,
    cover: f32,
}

fn strandAt(xz: vec2<f32>) -> StrandBed {
    let off = abs(xz - unnamed.uCamPos.xz);
    let far = max(off.x, off.y);
    let near = unnamed.uStrand[0];
    let wide = unnamed.uStrand[1];
    let close = near.w * (1f - smoothstep(80f, 104f, far * near.z * 256f));
    let cover = max(close, wide.w * (1f - smoothstep(80f, 104f, far * wide.z * 256f)));
    var at = vec4<f32>(-40f, 0f, 0f, 0f);
    if (cover > 0f && close < 1f) { at = textureSampleLevel(uStrandMap_image, uStrandMap_sampler, (xz + wide.xy) * wide.z, 1i, 0f); }
    if (close > 0f) { at = mix(at, textureSampleLevel(uStrandMap_image, uStrandMap_sampler, (xz + near.xy) * near.z, 0i, 0f), close); }
    return StrandBed(at, cover);
}

// The land's mesh gives way to the water where the smooth bed lies under it: on a flat beach a corner of the coarse
// terrain would stand out of the sea there.
fn underStrand(xz: vec2<f32>, tide: f32) -> bool {
    let bed = strandAt(xz);
    return bed.at.y * bed.cover > 0.5f && bed.at.x < tide - 0.04f;
}

// And the sea gives way to the land where the smooth bed is dry, though the mesh of the land lies a little under water there.
fn overStrand(xz: vec2<f32>, tide: f32) -> bool {
    let bed = strandAt(xz);
    return bed.at.y * bed.cover > 0.5f && bed.at.x > tide + 0.04f;
}
