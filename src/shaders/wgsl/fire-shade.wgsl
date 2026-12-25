// How much of the flames a place can see. A fire is as tall as it is bright, so what stands before it hides it from the
// bottom up: behind the stones lies a soft dark ring, and behind a post a streak that widens and fades.
// uHearth: the middle of the fire on its ground, and how tall it burns. uHearthAxes: the site's two axes in plan. uRim: how high
// the crest of the stones stands on 32 bearings, and how far out it runs. uScreens: what else stands about, by its plan place, half width and height.
fn rimOn(turn: i32) -> vec2<f32> { let k = turn & 31; let pair = unnamed.uRim[k >> 1u]; return select(pair.xy, pair.zw, (k & 1) == 1); }
fn hiddenBelow(height: f32, top: f32, times: f32) -> f32 {
    // The sight line over an obstacle meets the flames here; all beneath it is out of sight.
    return clamp((height + (top - height) * times) / unnamed.uHearth.w, 0f, 1f);
}
fn fireSeen(world: vec3<f32>) -> f32 {
    if (unnamed.uHearth.w <= 0f) { return 1f; }
    let d = world - unnamed.uHearth.xyz;
    let plan = vec2(dot(d.xz, unnamed.uHearthAxes.xy), dot(d.xz, unnamed.uHearthAxes.zw));
    let far = length(plan);
    var seen = 1f;
    let bearing = (atan2(plan.y, plan.x) / 6.2831853f + 1f) * 32f;
    let rim = mix(rimOn(i32(floor(bearing))), rimOn(i32(floor(bearing)) + 1), fract(bearing));
    // The inner faces of the stones look at the fire. The sand comes up to them from outside, under their bulge.
    let crest = rim.y - .14f * (1f - smoothstep(0f, .07f, d.y));
    if (far > crest) {
        seen = 1f - hiddenBelow(d.y, rim.x - .02f, far / (far - crest + .01f)) * smoothstep(0f, .03f, far - crest);
    }
    for (var i = 0; i < 6; i++) {
        let screen = unnamed.uScreens[i];
        let times = dot(plan, screen.xy) / max(.01f, dot(screen.xy, screen.xy));
        if (screen.w <= 0f || times < 1.04f) { continue; }
        // The flames are about a foot across; seen past the post from here they span this much at its distance.
        let across = .17f * (times - 1f) / times + .004f;
        let off = length(plan / times - screen.xy);
        let covered = clamp((min(off + screen.z, across) - max(off - screen.z, -across)) / (2f * across), 0f, 1f);
        seen *= 1f - covered * hiddenBelow(d.y, screen.w, times / (times - 1f)) * smoothstep(1.04f, 1.16f, times);
    }
    return seen;
}
