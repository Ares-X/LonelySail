// The hull section that cuts the sea. ocean.frag.wgsl shades the contact with it and cuts the sea it draws at full size;
// ocean-resolve.frag.wgsl cuts the sea at full size when the sea image is smaller. Each includes this text
// (tools/wgsl-sources.cjs), and declares uBoatInv, uHullSize, uWaistRise, uAftTaper and uCoaming in its uniform block.

fn waistRiseAt(z: f32) -> f32 {
    return unnamed.uWaistRise * smoothstep(-6.55f, -3.8f, z) * (1f - smoothstep(7.4f, 10f, z));
}

fn hullHB(z: f32) -> f32 {
    var sectionHalfBeam: f32;
    let t: f32 = z / 3.5f;
    if (z > 0f) {
        sectionHalfBeam = 1.12f * pow(max(1f - t * t, 0f), 0.62f);
    } else {
        sectionHalfBeam = 1.12f * sqrt(max(1f - unnamed.uAftTaper * t * t, 0f));
    }
    return sectionHalfBeam;
}

fn hullSection(p: vec3<f32>) -> vec3<f32> {
    return vec3<f32>(abs(p.x) - unnamed.uHullSize.w, p.yz) / unnamed.uHullSize.xyz;
}

// The section through `bl` (hullSection of the boat-space `localPos`): whether it lies between keel and coaming, its
// keel and deck heights, the half beam at that height and whether the point is inside the hull.
struct HullFrame {
    within: bool,
    inside: bool,
    keel: f32,
    deck: f32,
    beam: f32,
}

fn hullFrame(localPos: vec3<f32>, bl: vec3<f32>) -> HullFrame {
    let outside = HullFrame(false, false, 0f, 0f, 0f);
    if (abs(bl.z) >= 3.497f || bl.y >= 1.2f || abs(bl.x) >= 1.13f + 2.7f * unnamed.uHullSize.y / unnamed.uHullSize.x) {
        return outside;
    }
    let t = bl.z / 3.5f;
    let keel = -0.62f * (1f - pow(abs(bl.z) / 3.62f, 3f)) - 0.02f;
    let deck = 0.62f + max(t, 0f) * max(t, 0f) * 0.36f + min(t, 0f) * min(t, 0f) * 0.08f + waistRiseAt(localPos.z) / unnamed.uHullSize.y;
    if (bl.y <= keel || bl.y >= deck + unnamed.uCoaming) {
        return outside;
    }
    let hullT = pow(clamp((bl.y - keel) / (deck - keel), 0f, 1f), 1.1764706f);
    let beam = hullHB(bl.z) * pow(max(hullT * (2f - hullT), 0f), 0.3f);
    return HullFrame(true, abs(bl.x) < beam * 0.977f, keel, deck, beam);
}

fn insideHull(world: vec3<f32>) -> bool {
    let localPos = (unnamed.uBoatInv * vec4<f32>(world, 1f)).xyz;
    return hullFrame(localPos, hullSection(localPos)).inside;
}
