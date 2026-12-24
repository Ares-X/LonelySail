// Old boards from the scan shared by the ships and the camp (assets/harbour/wood-*).
struct BoardScan {
    colour: vec3f,
    rough: f32,
    bump: vec3f,
}

// Thirteen boards lie across the scan, the first groove 40 px down. Stay clear of the grooves: the mesh has its own.
fn scanBoard(band: f32, f: f32, along: f32, dx: vec2f, dy: vec2f) -> BoardScan {
    let row = band - 13f * floor(band / 13f);
    let at = vec2f(along / 1.9f, (40f + 78.769f * (row + .08f + .84f * f)) / 1024f);
    let rgb = textureSampleGrad(uWood_image, uWood_sampler, at, 0, dx, dy).rgb;
    let bump = textureSampleGrad(uWood_image, uWood_sampler, at, 1, dx, dy).rgb * 2f - 1f;
    let rough = textureSampleGrad(uWood_image, uWood_sampler, at, 2, dx, dy).g;
    return BoardScan(pow((rgb + .055f) / 1.055f, vec3f(2.4f)), rough, bump);
}
