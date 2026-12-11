// Hand-maintained flying fish surface rings frag stage. Frozen GLSL e34bbee055d3 (5d56a38).
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLight: vec3<f32>,
}

var<private> vShape_1: vec4<f32>;
var<private> vXZ_1: vec2<f32>;
var<private> o: vec4<f32>;
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

// Separate the inner and outer foam strips so launch and landing contacts decay differently.
fn shadeContactRing() {
    var contactAge: f32;
    var lifetime: f32;
    var entry: f32;
    var foam: f32;
    var seed: f32;
    var localWater: vec2<f32>;
    var range: f32;
    var azimuth: f32;
    var radius: f32;
    var edgeWidth: f32;
    var ringDistance: f32;
    var outer: f32;
    var inner: f32;
    var flank: f32;
    var facet: f32;
    var fan: f32;
    var crest: f32;
    var stitch: f32;
    var alpha: f32;
    var dark: f32;
    contactAge = vShape_1[0u];
    lifetime = vShape_1[3u];
    entry = min(1f, vShape_1[1u]);
    foam = max(0f, (vShape_1[1u] - 1f));
    seed = vShape_1[2u];
    localWater = (vXZ_1 / vec2<f32>(0.8f, 1.13f));
    range = length(localWater);
    azimuth = atan2(localWater[1u], localWater[0u]);
    radius = (0.055f + (0.66f * contactAge));
    edgeWidth = max(0.012f, (fwidth(range) * 0.5f));
    ringDistance = (((range - radius) - (0.025f * sin((((3f * azimuth) + seed) + (0.6f * contactAge))))) - (0.014f * sin(((7f * azimuth) - seed))));
    outer = (1f - smoothstep(edgeWidth, (((edgeWidth + 0.021f) + (0.008f * contactAge)) + (0.035f * foam)), abs(ringDistance)));
    inner = ((1f - smoothstep(0.013f, (0.04f + edgeWidth), abs((ringDistance + 0.13f)))) * smoothstep(0.12f, 0.38f, contactAge));
    flank = (abs(localWater[0u]) / max(0.025f, range));
    facet = (0.32f + (0.68f * smoothstep( - 0.72f, 0.44f, (sin(((3f * azimuth) + seed)) + (0.6f * sin((((7f * azimuth) - seed) - (0.6f * contactAge))))))));
    fan = smoothstep(0.22f, 0.82f, (flank + (0.2f * ( - (localWater[1u]) / max(0.025f, range)))));
    crest = (((outer + (0.3f * inner)) * facet) * fan);
    stitch = ((exp((( - 14f * abs(localWater[0u])) - (4.8f * abs((localWater[1u] + 0.16f))))) * (0.6f + (0.4f * cos((28f * localWater[1u]))))) * (1f - smoothstep(0.1f, 0.53f, contactAge)));
    alpha = clamp(((((crest * (0.41f + (0.28f * foam))) + (stitch * 0.54f)) * (1f - smoothstep(0.09f, lifetime, contactAge))) * (0.64f + (0.36f * entry))), 0f, 1f);
    dark = (((((1f - smoothstep(edgeWidth, (0.052f + edgeWidth), abs((ringDistance + 0.053f)))) * fan) * facet) * (1f - smoothstep(0.18f, lifetime, contactAge))) * 0.28f);
    let foamLight = (unnamed.uLight * ((0.46f * alpha) + (0.035f * dark)));
    o = vec4<f32>(foamLight.x, foamLight.y, foamLight.z, (alpha + (dark * (1f - alpha))));
    return;
}

@fragment 
fn main(@location(1) @interpolate(flat) vShape: vec4<f32>, @location(0) vXZ: vec2<f32>) -> @location(0) vec4<f32> {
    vShape_1 = vShape;
    vXZ_1 = vXZ;
    shadeContactRing();
    return o;
}
