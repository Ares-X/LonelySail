// Hand-maintained night swimmers frag stage. Frozen GLSL 7728b7d4d3aa (5d56a38).
diagnostic(off, derivative_uniformity);
var<private> uv_1: vec2<f32>;
var<private> tag_1: vec4<f32>;
var<private> o: vec4<f32>;

// Kind is flat across an instance: draw a wake thread, fish or ray with a distinct phosphor shape.
fn shadeSwimmerTrail() {
    var x: f32;
    var y: f32;
    var energy: f32;
    var age: f32;
    var wave: f32;
    var thread: f32;
    var thin: f32;
    var core: f32;
    var grains: f32;
    var breath: f32;
    var fade: f32;
    var sparks: f32;
    var flick: f32;
    var bellyX: f32;
    var body: f32;
    var tail: f32;
    var flank: f32;
    var caudal: f32;
    var edge: f32;
    var trim: f32;
    var swept: f32;
    var wing: f32;
    var whip: f32;
    var rayBellyX: f32;
    var belly: f32;
    var horn: f32;
    var fill: f32;
    var rim: f32;
    var shoulder: f32;
    var sheen: f32;
    var spine: f32;
    var ribs: f32;
    var anatomy: f32;
    x = uv_1[0u];
    y = uv_1[1u];
    energy = abs(y);
    if (tag_1[2u]<0.5f) {
        age = (tag_1[1u] + ((1f - x) * 0.1f));
        wave = sin(((21f * age) + (tag_1[3u] * 19f)));
        thread = abs((y - (0.36f * wave)));
        thin = exp((( - 18f * thread) * thread));
        core = exp((( - 5f * energy) * energy));
        grains = (0.5f + (0.5f * cos((((63f * age) + (tag_1[3u] * 23f)) + (y * 5f)))));
        breath = smoothstep(0.02f, 0.74f, (grains + (0.25f * wave)));
        fade = pow(max(0f, (1f - age)), 1.62f);
        sparks = (pow(max(0f, cos((((128f * age) + (tag_1[3u] * 11f)) - (y * 7f)))), 5f) * breath);
        o = vec4<f32>((fade * ((core * 0.095f) + ((thin * 0.84f) * breath))), 0f, ((fade * thin) * ((0.11f * breath) + (0.24f * sparks))), 1f);
        return;
    }
    flick = (sin(tag_1[3u]) * 0.07f);
    if (tag_1[2u]<1.5f) {
        bellyX = ((x - 0.65f) / 0.35f);
        body = (sqrt(max(0f, (1f - (bellyX * bellyX)))) * (0.28f + (0.21f * x)));
        tail = (smoothstep(0f, 0.1f, x) * (1f - smoothstep(0.1f, 0.32f, x)));
        flank = abs((y - (flick * (1f - x))));
        caudal = ((tail * 0.73f) * (0.5f + (0.5f * smoothstep(0.03f, 0.21f, flank))));
        edge = max((body - flank), (caudal - flank));
        trim = (1f - smoothstep(0f, 0.19f, abs(edge)));
    } else {
        swept = ((x - ((0.095f * energy) * energy)) + ((0.036f * sin((tag_1[3u] + (4f * energy)))) * energy));
        wing = pow(max(0f, (1f - abs(((swept - 0.62f) / 0.29f)))), 0.73f);
        whip = (0.042f * (1f - smoothstep(0.29f, 0.47f, x)));
        rayBellyX = ((x - 0.72f) / 0.28f);
        belly = (0.22f * sqrt(max(0f, (1f - (rayBellyX * rayBellyX)))));
        edge = (max(max(wing, belly), whip) - abs((y - (flick * (1f - x)))));
        horn = min((0.031f - abs((energy - 0.115f))), min((x - 0.81f), (0.98f - x)));
        edge = max(edge, horn);
        trim = ((1f - smoothstep(0f, 0.13f, abs(edge))) * smoothstep(0.35f, 0.62f, x));
    }
    fill = smoothstep( - 0.07f, 0.055f, edge);
    rim = (trim * fill);
    shoulder = smoothstep(0.45f, 0.91f, x);
    sheen = (0.27f + (0.73f * smoothstep( - 0.53f, 0.86f, sin((((11f * x) - (4f * y)) + (tag_1[3u] * 0.24f))))));
    spine = ((exp(( - (abs(y)) * 26f)) * smoothstep(0.24f, 0.58f, x)) * (1f - smoothstep(0.88f, 0.99f, x)));
    ribs = (pow(max(0f, cos((((29f * x) + (8f * energy)) + (tag_1[3u] * 0.17f)))), 9f) * smoothstep(0.12f, 0.48f, energy));
    anatomy = (fill * ((spine * 0.077f) + (ribs * 0.055f)));
    o = (vec4<f32>((fill * (0.025f + (0.055f * shoulder))), (((fill * (0.009f + (0.027f * shoulder))) + anatomy) + ((rim * 0.16f) * sheen)), ((anatomy * 0.35f) + ((rim * (0.16f + (0.33f * shoulder))) * sheen)), 1f) * tag_1[1u]);
    return;
}

@fragment 
fn main(@location(0) uv: vec2<f32>, @location(1) @interpolate(flat) tag: vec4<f32>) -> @location(0) vec4<f32> {
    uv_1 = uv;
    tag_1 = tag;
    shadeSwimmerTrail();
    return o;
}
