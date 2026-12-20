// The pattern of sea foam over a repeating 2 m tile, baked once: rafts of bubbles around open holes.
// R = broad lace, G = fine lace, B = grain of single bubbles, A = lumps of a heap of fresh froth.
fn seed(p: vec2<f32>) -> vec3<f32> {
    var h = fract(p.xyx*vec3(.1031f, .1030f, .0973f));
    h += vec3(dot(h, h.yxz + vec3(33.33f)));
    return fract((h.xxy + h.yzz)*h.zyx);
}
// Distances to the nearest wall between two cells and to the nearest centre.
fn cells(uv: vec2<f32>, n: f32, salt: f32) -> vec2<f32> {
    let p = uv*n;
    let base = floor(p);
    let f = p - base;
    var near = vec2(0f);
    var best = 9f;
    for (var y = -1i; y <= 1i; y++) { for (var x = -1i; x <= 1i; x++) {
        let o = vec2(f32(x), f32(y));
        let c = base + o;
        let r = o + .08f + .84f*seed(c - n*floor(c/n) + vec2(salt)).xy - f;
        if (dot(r, r) < best) { best = dot(r, r); near = r; }
    } }
    var wall = 9f;
    for (var y = -2i; y <= 2i; y++) { for (var x = -2i; x <= 2i; x++) {
        let o = vec2(f32(x), f32(y));
        let c = base + o;
        let r = o + .08f + .84f*seed(c - n*floor(c/n) + vec2(salt)).xy - f;
        let apart = r - near;
        if (dot(apart, apart) > .0001f) { wall = min(wall, dot(.5f*(r + near), normalize(apart))); }
    } }
    return vec2(wall, sqrt(best));
}
fn soft(uv: vec2<f32>, n: f32, salt: f32) -> f32 {
    let p = uv*n;
    let i = floor(p);
    let f = smoothstep(vec2(0f), vec2(1f), p - i);
    let a = seed(i - n*floor(i/n) + vec2(salt)).z;
    let b = seed(i + vec2(1f, 0f) - n*floor((i + vec2(1f, 0f))/n) + vec2(salt)).z;
    let c = seed(i + vec2(0f, 1f) - n*floor((i + vec2(0f, 1f))/n) + vec2(salt)).z;
    let d = seed(i + vec2(1f) - n*floor((i + vec2(1f))/n) + vec2(salt)).z;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

@fragment
fn main(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let bend = vec2(soft(uv, 6f, 3f), soft(uv, 6f, 11f)) - vec2(.5f);
    let curl = vec2(soft(uv, 19f, 5f), soft(uv, 19f, 23f)) - vec2(.5f);
    let p = uv + .07f*bend + .022f*curl;
    let wide = cells(p, 5f, 1f);
    let middle = cells(p + .006f*curl, 13f, 7f);
    let small = cells(uv + .012f*curl, 34f, 19f);
    let bubble = cells(uv, 92f, 31f);
    let fine = cells(uv + vec2(.31f), 160f, 43f);
    let patchy = soft(uv, 7f, 17f)*.6f + soft(uv, 15f, 29f)*.4f;
    // Thick where several walls meet, worn through in the middle of the cells.
    let broad = (1f - smoothstep(.02f, .36f, wide.x - .1f*patchy))*.62f + (1f - smoothstep(.02f, .4f, middle.x))*.38f;
    let lace = (1f - smoothstep(.02f, .42f, middle.x - .12f*patchy))*.42f + (1f - smoothstep(.03f, .45f, small.x))*.58f;
    let grain = .6f*(1f - smoothstep(.1f, .62f, bubble.y)) + .4f*(1f - smoothstep(.1f, .62f, fine.y));
    let heap = .46f*(1f - smoothstep(0f, .85f, cells(p, 9f, 57f).y)) + .34f*(1f - smoothstep(0f, .8f, cells(p + .01f*curl, 21f, 71f).y))
        + .2f*(1f - smoothstep(0f, .75f, small.y));
    return vec4(broad, lace, grain, heap);
}
