// The hull's shell below the rail, as vessels/hull-data.js builds it, in the hull's own metres.
fn waistRiseAt(z: f32) -> f32 {
    return unnamed.uWaistRise * smoothstep(-6.55f, -3.8f, z) * (1f - smoothstep(7.4f, 10f, z));
}

fn deckHeight(t: f32, z: f32) -> f32 {
    return (0.62f + 0.36f * max(t, 0f) * max(t, 0f) + 0.08f * max(-t, 0f) * max(-t, 0f)) * unnamed.uHullSize.y + waistRiseAt(z);
}

fn wettedBeam(z: f32, y: f32, L: f32, halfBeam: f32) -> vec2<f32> {
    var local: f32;
    let t: f32 = clamp(2f * z / L, -1f, 1f);
    let depth: f32 = unnamed.uHullSize.y;
    if (t > 0f) {
        local = pow(max(0f, 1f - t * t), 0.62f);
    } else {
        local = sqrt(max(0f, 1f - unnamed.uAftTaper * t * t));
    }
    let beam: f32 = halfBeam * local;
    let deck: f32 = deckHeight(t, z);
    let keel: f32 = (-0.62f * (1f - pow(abs(t) * 3.5f / 3.62f, 3f)) - 0.02f) * depth;
    let section: f32 = pow(clamp((y - keel) / (deck - keel), 0f, 1f), 1.1764706f);
    return vec2<f32>(beam * pow(section * (2f - section), 0.3f), smoothstep(-0.07f * depth, 0.12f * depth, y - keel));
}
