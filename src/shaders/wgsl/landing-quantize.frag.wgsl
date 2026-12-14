// Hand-maintained: Harbour landing pixels. Ashore the finished frame is read in blocks of whole art pixels, dithered with
// a 4×4 Bayer matrix, snapped to the shared pixel palette (LonelySail-Assets asset-production §8: seven ink-teal and six
// ochre steps, which the caller blends between their night and day values) and outlined in deep ink where a shape meets
// something much brighter. The three accents keep their meanings and never come out of a live frame.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    // .x art pixel size in canvas pixels, .y share snapped to the palette, .z how far the first landing's ink has
    // soaked (beyond the stain the frame shows whole), .w dither spread.
    uLanding: vec4<f32>,
    // .x share of the bright light (lamps, their halos, glare on wet planks) laid back over the pixels at full resolution.
    uLight: vec4<f32>,
    uPalette: array<vec4<f32>, 13>,
}

@group(1) @binding(1)
var uFrame_sampler: sampler;
@group(1) @binding(0)
var uFrame_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;

const bayer = array<f32, 16>(0f, 8f, 2f, 10f, 12f, 4f, 14f, 6f, 3f, 11f, 1f, 9f, 15f, 7f, 13f, 5f);
const weight = vec3(0.55f, 0.77f, 0.33f);

fn luma(c: vec3<f32>) -> f32 { return dot(c, vec3(0.3f, 0.59f, 0.11f)); }

// The art pixel's colour: four taps inside it stand in for its average, so a thin rail does not flicker in and out.
fn cellColour(cell: vec2<f32>, block: f32, size: vec2<f32>) -> vec3<f32> {
    let corner = cell * block;
    let quarter = vec2(block * 0.25f);
    var colour = vec3(0f);
    for (var i = 0i; i < 4i; i++) {
        let offset = vec2(f32(i & 1i), f32(i >> 1u)) * 2f + vec2(1f);
        let at = clamp(corner + quarter * offset, vec2(0f), size - vec2(1f));
        colour += textureSampleLevel(uFrame_image, uFrame_sampler, at / size, 0f).rgb;
    }
    return colour * 0.25f;
}

fn nearest(colour: vec3<f32>) -> vec3<f32> {
    var best = unnamed.uPalette[0].rgb;
    var distance = 1e9f;
    for (var i = 0i; i < 13i; i++) {
        let p = unnamed.uPalette[i].rgb;
        let d = (colour - p) * weight;
        let e = dot(d, d);
        if (e < distance) {
            distance = e;
            best = p;
        }
    }
    return best;
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let size = vec2<f32>(textureDimensions(uFrame_image, 0i));
    // The canvas pass keeps the rows the composite wrote: the top row of the frame is texture row 0.
    let pixel = vec2(vUv.x, 1f - vUv.y) * size;
    let whole = textureSampleLevel(uFrame_image, uFrame_sampler, pixel / size, 0f).rgb;
    let block = max(unnamed.uLanding.x, 1f);
    let cell = floor(pixel / block);
    let colour = cellColour(cell, block, size);
    let index = (i32(cell.y) & 3i) * 4i + (i32(cell.x) & 3i);
    let threshold = (bayer[index] + 0.5f) / 16f - 0.5f;
    var snapped = nearest(colour + vec3(threshold * unnamed.uLanding.w));
    // Deep ink along the dark side of an edge, once the frame is in whole art pixels.
    if (block > 1.5f) {
        let around = max(max(luma(cellColour(cell + vec2(1f, 0f), block, size)), luma(cellColour(cell - vec2(1f, 0f), block, size))),
            max(luma(cellColour(cell + vec2(0f, 1f), block, size)), luma(cellColour(cell - vec2(0f, 1f), block, size))));
        if (around - luma(colour) > 0.36f) { snapped = unnamed.uPalette[0].rgb; }
    }
    var shown = mix(colour, snapped, unnamed.uLanding.y);
    // Light kept whole: where the frame is near white the lamp and its halo show through at full resolution.
    let glow = smoothstep(0.58f, 0.92f, max(whole.r, max(whole.g, whole.b))) * step(luma(shown) + 0.04f, luma(whole));
    shown = mix(shown, whole, glow * unnamed.uLight.x);
    // The first landing's ink soaks out from under your feet; its edge is a line of deep ink, and beyond it the frame
    // is still whole.
    let art = cell * block / size;
    let wave = (sin(art.x * 9.1f + art.y * 3.2f) * sin(art.x * 3.7f - art.y * 6.8f) + 1f) * 0.5f;
    let reach = length(vec2(art.x - 0.47f, (art.y - 1.04f) * 1.35f)) * 0.8f + wave * 0.17f + bayer[index] / 16f * 0.05f;
    let soak = unnamed.uLanding.z;
    if (reach > soak + 0.03f) { shown = whole; } else if (reach > soak) { shown = unnamed.uPalette[0].rgb; }
    return vec4<f32>(shown, 1f);
}
