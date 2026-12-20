// Smooth noise between 0 and 1, one cell to a unit.
fn lattice(p: vec2<f32>) -> f32 {
    var h = fract(p.xyx*.1031f);
    h += vec3(dot(h, h.yzx + vec3(33.33f)));
    return fract((h.x + h.y)*h.z);
}
fn wavering(p: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = smoothstep(vec2(0f), vec2(1f), p - i);
    return mix(mix(lattice(i), lattice(i + vec2(1f, 0f)), f.x), mix(lattice(i + vec2(0f, 1f)), lattice(i + vec2(1f)), f.x), f.y);
}
