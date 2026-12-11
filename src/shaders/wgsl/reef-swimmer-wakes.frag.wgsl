// Hand-maintained reef-swimmer-wakes.frag (frozen WebGL2 source 5d56a38).
// Project the trail and palm eddy in swimmer-local coordinates, not screen space.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLight: vec3<f32>,
    uStroke: vec2<f32>,
    uPalm: vec4<f32>,
}

var<private> vWake_1: vec2<f32>;
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> o: vec4<f32>;

// Interpolate adjacent foam cells across the trail.
fn salt(p: ptr<function, vec2<f32>>) -> f32 {
    var cell: vec2<f32>;
    var f: vec2<f32>;
    var a: vec4<f32>;

    cell = floor(*p);
    f = fract(*p);
    f = f * f * (vec2(3f) - f * 2f);
    a = fract(sin(vec4(dot(cell, vec2<f32>(23.31f, 75.11f))) + vec4<f32>(0f, 23.31f, 75.11f, 98.42f)) * 13218.7f);
    return mix(mix(a[0u], a[1u], f[0u]), mix(a[2u], a[3u], f[0u]), f[1u]);
}

// Return the ellipse edge distance in local metres.
fn edgeAt(p: ptr<function, vec2<f32>>, r: ptr<function, vec2<f32>>) -> f32 {
    return (length(*p / (*r)) - 1f) * min((*r)[0u], (*r)[1u]);
}

fn shadeSwimmerWake() {
    var aft: f32;
    var x: f32;
    var side: f32;
    var width: f32;
    var arm: f32;
    var bend: f32;
    var crestOffset: f32;
    var troughOffset: f32;
    var crest: f32;
    var trough: f32;
    var broken: f32;
    var linger: f32;
    var eddy: vec2<f32>;
    var eddyRadius: f32;
    var seam: f32;
    var curl: f32;
    var head: vec2<f32>;
    var skull: f32;
    var edgeAtP: vec2<f32>;
    var param_1: vec2<f32>;
    var shoulder: f32;
    var edgeAtP2: vec2<f32>;
    var param_3: vec2<f32>;
    var hand: vec2<f32>;
    var palm: f32;
    var edgeAtP3: vec2<f32>;
    var param_5: vec2<f32>;
    var edge: f32;
    var drift: f32;
    var large: f32;
    var saltP: vec2<f32>;
    var grit: f32;
    var saltP2: vec2<f32>;
    var air: f32;
    var saltP3: vec2<f32>;
    var displace: f32;
    var filmOffset: f32;
    var film: f32;
    var lace: f32;
    var line: f32;
    var debris: f32;
    var contact: f32;
    var saltP4: vec2<f32>;
    var froth: f32;
    var rippleAlpha: f32;
    var c: vec3<f32>;
    // The two wave arms trail the stroke. An independent eddy follows the lifted palm.
    aft = 0.56f - vWake_1[1u];
    x = abs(vWake_1[0u]);
    side = sign(vWake_1[0u]);
    width = 0.03f + 0.04f * max(0f, aft) + 0.65f * fwidth(x);
    arm = 0.1f + 0.41f * sqrt(max(0f, aft)) + 0.115f * aft;
    bend = 0.054f * sin(2.3f * aft + unnamed.uStroke[0u] + 0.75f * side);
    crestOffset = (x - arm - bend) / width;
    troughOffset = crestOffset + 1.65f;
    crest = exp(-crestOffset * crestOffset);
    trough = exp(-troughOffset * troughOffset);
    broken = 0.49f + 0.51f * smoothstep(-0.49f, 0.62f, sin(3.2f * aft - unnamed.uStroke[0u] + 0.8f * side) + 0.55f * sin(8.7f * aft + 1.5f * side));
    linger = exp(-0.34f * aft) * smoothstep(0f, 0.29f, aft) * broken * unnamed.uStroke[1u];
    eddy = (vWake_1 - vec2<f32>(1.43f * unnamed.uPalm[0u], -1.1f)) * vec2<f32>(1.09f, 0.85f);
    eddyRadius = length(eddy);
    seam = (eddyRadius - 0.26f - 0.3f * unnamed.uPalm[1u]) / max(0.035f, fwidth(eddyRadius));
    curl = exp(-seam * seam) * unnamed.uPalm[1u] * (0.2f + 0.8f * smoothstep(-0.22f, 0.27f, -eddy[1u])) * unnamed.uStroke[1u];
    // Approximate body contact with ellipses to keep the foam from painting over the face.
    head = vWake_1 - vec2<f32>(0.065f * unnamed.uPalm[0u], 0.115f);
    edgeAtP = head;
    param_1 = vec2<f32>(0.46f, 0.73f);
    let edgeAtValue = edgeAt(&edgeAtP, &param_1);
    skull = edgeAtValue;
    edgeAtP2 = vWake_1 - vec2<f32>(0f, -1.23f);
    param_3 = vec2<f32>(0.43f, 0.61f);
    let edgeAtValue2 = edgeAt(&edgeAtP2, &param_3);
    shoulder = edgeAtValue2;
    hand = vec2<f32>(vWake_1[0u] * unnamed.uPalm[0u] - 1.3f, vWake_1[1u] + 0.99f);
    hand[1u] = hand[1u] + 0.61f * hand[0u];
    edgeAtP3 = hand;
    param_5 = vec2<f32>(0.52f, 0.47f);
    let edgeAtValue3 = edgeAt(&edgeAtP3, &param_5);
    palm = edgeAtValue3 + 0.31f * (1f - unnamed.uPalm[2u]);
    edge = min(skull, min(shoulder, palm));
    drift = 0.045f * unnamed.uStroke[0u];
    saltP = vWake_1 * 9f + vec2<f32>(0.2f * drift, drift);
    let saltValue = salt(&saltP);
    large = saltValue;
    saltP2 = vWake_1 * 31f - vec2<f32>(drift, 0.1f * drift);
    let saltValue2 = salt(&saltP2);
    grit = saltValue2;
    saltP3 = vWake_1 * 73f + vec2(2.4f * large);
    let saltValue3 = salt(&saltP3);
    air = saltValue3;
    displace = 0.07f * (large - 0.5f) + 0.042f * (grit - 0.5f);
    filmOffset = (edge - 0.025f - displace) / (0.05f + 0.065f * large);
    film = exp(-filmOffset * filmOffset);
    lace = film * smoothstep(0.49f, 0.72f, 0.56f * grit + 0.24f * air + 0.42f * large);
    line = exp(-38f * abs(edge - 0.074f - displace)) * (0.23f + 0.56f * grit);
    debris = exp(-5.8f * max(0f, edge)) * (1f - smoothstep(0.42f, 0.95f, edge)) * smoothstep(0.7f, 0.87f, 0.56f * grit + 0.44f * air) * smoothstep(0.02f, 0.14f, edge);
    saltP4 = vWake_1 * 3.9f + vec2<f32>(0.08f * drift, 1.7f);
    let saltValue4 = salt(&saltP4);
    contact = 0.32f + 0.68f * smoothstep(0.23f, 0.75f, saltValue4 + 0.11f * side);
    froth = min(0.81f, (0.62f * lace + 0.23f * line) * contact + 0.46f * debris) * unnamed.uStroke[1u] * unnamed.uPalm[3u];
    rippleAlpha = linger * (0.53f * crest + 0.42f * trough) + 0.24f * curl;
    c = unnamed.uLight * (linger * (0.43f * crest + 0.013f * trough) + 0.17f * curl);
    let lightSample = c * (1f - froth) + unnamed.uLight * (1.13f + 0.76f * air) * froth;
    o = vec4<f32>(lightSample.x, lightSample.y, lightSample.z, min(0.96f, froth + rippleAlpha * (1f - froth)));
    return;
}

@fragment
fn main(@location(0) vWake: vec2<f32>) -> @location(0) vec4<f32> {
    vWake_1 = vWake;
    shadeSwimmerWake();
    return o;
}
