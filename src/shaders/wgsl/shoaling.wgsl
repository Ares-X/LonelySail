// How far the seabed lowers the waves over it, shared by the sea mesh (ocean.vert.wgsl) and whatever stands on that sea:
// rain rings, breaking lips and their drops. Each includes this text and declares the uShoal uniforms and maps, and uTide.
// Islands.bindShoals sets them with the waves (Waves.bind).

// The seabed the waves feel near the nearest coasts, as Islands.shoalDepth
// reads it for the sea height (radialDepth and surveyBed in shoaling.js).
fn radialDepth(d: vec2<f32>, R: f32, a: vec4<f32>, p: vec4<f32>) -> f32 {
    let th = atan2(d.y, d.x);
    let shape = 1f + a.x * sin(2f * th + p.x) + a.y * sin(3f * th + p.y) + a.z * sin(5f * th + p.z) + a.w * sin(7f * th + p.w);
    return (length(d) / (R * shape) - 1f) * R * .18f + .3f;
}

fn surveyBed(height: f32, floor: f32, bed: f32) -> f32 {
    return height + min(0f, bed - floor) * (1f - smoothstep(0f, 1f, height - floor));
}

fn coastDepth(xz: vec2<f32>) -> f32 {
    var depth = 999f;
    for (var i = 0; i < i32(unnamed.uShoalN); i++) {
        let I = unnamed.uShoalA[i];
        let d = xz - I.xy;
        if (length(d) > 1.6f * I.z + 900f) { continue; }
        let radial = radialDepth(d, I.z, unnamed.uShoalB[i], unnamed.uShoalC[i]);
        var below = radial;
        if (I.w > 0f) {
            // A rock coast's survey tile: (texel scale, floor, range); its slot is I.w - 1.
            let tile = unnamed.uShoalTile[i32(I.w) - 1];
            let uv = vec2(.5f) + d * tile.x;
            if (all(abs(uv - vec2(.5f)) < vec2(.495f))) {
                var encoded = textureSampleLevel(uShoalMap0_image, uShoalMap0_sampler, uv, 0f).xy;
                if (I.w > 1.5f) { encoded = textureSampleLevel(uShoalMap1_image, uShoalMap1_sampler, uv, 0f).xy; }
                let height = tile.y + tile.z * dot(encoded, vec2<f32>(0.99610895f, 0.0038910506f));
                below = -surveyBed(height, tile.y + tile.z / 65535f, -radial);
            }
        }
        depth = min(depth, below);
    }
    return depth + unnamed.uTide;
}

// A wave stands no higher than about 0.4 of the depth beneath it; nearer the
// beach it has broken and runs up the sand as swash (island.frag). Same as
// shoalKeep in shoaling.js (tools/shoaling.test.mjs).
fn shoalKeep(y: f32, depth: f32) -> f32 {
    let over = y / (.4f * max(depth, 0f) + .015f);
    return inverseSqrt(sqrt(1f + over * over * over * over));
}
