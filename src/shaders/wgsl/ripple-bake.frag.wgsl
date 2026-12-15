// Hand-maintained: the sea's metre and decimetre ripples (detail waves 17–28, render/passes/ripples.js), summed over one
// repeating tile of water each frame. Their wave vectors sit on the tile's lattice (world/waves.js), so the tile repeats
// without a seam. Each sum leaves out what ocean.frag multiplies in per pixel: the wind on the water, the wake, the
// harmonic's strength and the crest light. Mip levels filter what a pixel cannot resolve, as ocean.frag's per-wave
// fade did; |slope|² is kept so the filtered-away variance can be recovered.
struct gl_DefaultUniformBlock {
    uW: array<vec4<f32>, 33>,
    uW2_: array<vec4<f32>, 33>,
    // Metres per texel.
    uRippleTexel: f32,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

// slope: the slope sum, then its harmonic part. crest: the slope of the three longest alone (ocean.frag's carrierSlope,
// without its harmonic), the crest light, and |slope|².
struct Ripples {
    @location(0) slope: vec4<f32>,
    @location(1) crest: vec4<f32>,
}

@fragment
fn main(@builtin(position) at: vec4<f32>) -> Ripples {
    let xz = at.xy * unnamed.uRippleTexel;
    var slope = vec4(0f);
    var carrier = vec2(0f);
    var ridge = 0f;
    for (var i = 17i; i < 29i; i++) {
        let w = unnamed.uW[i];
        let band = f32(i - 17i);
        let amplitude = w[2u] * w[3u] * mix(0.76f, 0.22f, smoothstep(3f, 11f, band));
        let th = w[2u] * dot(w.xy, xz) + unnamed.uW2_[i][2u];
        let c = cos(th);
        let s = sin(th);
        // ocean.frag: slope = direction · amplitude · (cos + harmonic strength · this).
        let lean = w.xy * amplitude * vec2(smoothstep(0.03f, 0.58f, s + 0.19f) * 2f * s * c);
        let term = vec4<f32>(w.xy * (amplitude * c), select(vec2(0f), lean, i < 22i));
        slope += term;
        if (i < 20i) { carrier += term.xy; }
        if (i < 22i) { ridge += amplitude * max(0f, s); }
    }
    return Ripples(slope, vec4<f32>(carrier, ridge, dot(slope.xy, slope.xy)));
}
