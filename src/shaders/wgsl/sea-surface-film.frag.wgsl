// Hand-maintained sea film lookup: RG encodes signed slope around 0.5; BA holds foam membranes and aeration.
// Frozen GLSL: 5d56a38. Keep this periodic bake in lockstep with the surface shading inputs.
diagnostic(off, derivative_uniformity);

fn waveSeed(point: vec2<f32>) -> vec2<f32> {
    var hash = fract(point.xyx * vec3(0.1031f, 0.103f, 0.0973f));
    hash += vec3(dot(hash, hash.yzx + vec3(33.33f)));
    return fract((hash.xx + hash.yz) * hash.zy);
}

// GLSL mod, not truncating remainder: neighbours at negative UV wrap back into the tile.
fn wrapCell(cell: vec2<f32>, count: f32) -> vec2<f32> {
    let period = vec2(count);
    return cell - floor(cell / period) * period;
}

fn noiseAt(uv: vec2<f32>, cells: f32) -> f32 {
    let point = uv * cells;
    let cell = floor(point);
    let f = fract(point);
    let blend = f * f * (vec2(3f) - f * 2f);
    let lower = mix(waveSeed(wrapCell(cell, cells)).x, waveSeed(wrapCell(cell + vec2(1f, 0f), cells)).x, blend.x);
    let upper = mix(waveSeed(wrapCell(cell + vec2(0f, 1f), cells)).x, waveSeed(wrapCell(cell + vec2(1f), cells)).x, blend.x);
    return mix(lower, upper, blend.y);
}

// Integer wave vectors make the slopes periodic across the edges of the baked texture.
fn surfaceSlopes(uv: vec2<f32>) -> vec2<f32> {
    var slope = vec2(0f);
    for (var i = 0i; i < 48i; i++) {
        let band = f32(i);
        let variation = waveSeed(vec2(band + 17f, band * 0.31f + 28.9f));
        let radius = exp2(mix(1.5f, 6.2f, fract(band * 0.618034f + 0.329f)));
        let turn = fract(band * 0.754878f + 0.173f);
        let angle = 6.2831855f * turn + 0.45f * sin(6.2831855f * (turn - 0.5f)) + (variation.x - 0.5f) * 0.28f;
        var wave = floor(vec2(cos(angle), sin(angle)) * radius + vec2(0.5f));
        var magnitude = length(wave);
        if (magnitude < 1.5f) {
            wave = vec2(2f, 1f);
            magnitude = length(wave);
        }
        let direction = wave / vec2(magnitude);
        let spread = 0.4f + 0.6f * pow(abs(direction.x), 1.25f);
        let amplitude = pow(magnitude * 0.25f, -0.22f) * (0.66f + 0.68f * variation.y) * spread;
        let phase = 6.2831855f * (dot(wave, uv) + variation.x);
        let cs = cos(phase);
        let sn = sin(phase);
        slope += (direction * amplitude) * (cs + 0.2f * (cs * cs - sn * sn));
    }
    return slope * 0.092f;
}

// The nearest distance forms beads; the gap to the second nearest forms cell walls.
fn foamCells(uv: vec2<f32>, count: f32) -> vec2<f32> {
    let point = uv * count;
    let cell = floor(point);
    let local = fract(point);
    var first = 5f;
    var second = 5f;
    for (var y = -1i; y <= 1i; y++) {
        for (var x = -1i; x <= 1i; x++) {
            let step = vec2(f32(x), f32(y));
            let offset = step + vec2(0.06f) + waveSeed(wrapCell(cell + step, count)) * 0.88f - local;
            let squared = dot(offset, offset);
            second = min(second, max(squared, first));
            first = min(first, squared);
        }
    }
    return vec2(sqrt(first), sqrt(second) - sqrt(first));
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let broad = vec2(noiseAt(vUv, 5f), noiseAt(vUv + vec2(0.41f), 7f)) - vec2(0.5f);
    let strands = noiseAt(vUv + broad * 0.027f, 23f);
    let filmUV = vUv + broad * 0.061f + vec2(strands, noiseAt(vUv.yx + vec2(0.27f), 27f)) * 0.017f
        + vec2(noiseAt(vUv, 54f), noiseAt(vUv + vec2(0.37f), 62f)) * 0.006f;
    let large = foamCells(filmUV, 13f);
    let small = foamCells(filmUV + vec2(0.13f, -0.23f), 41f);
    let beads = foamCells(vUv + broad * 0.006f, 89f);
    let web = 1f - smoothstep(0.012f, 0.108f, large.y);
    let beadRim = 1f - smoothstep(0.035f, 0.17f, abs(beads.x - 0.28f));
    let fineWeb = 1f - smoothstep(0.015f, 0.133f, small.y);
    let membranes = clamp(web * (0.49f + 0.48f * strands) + fineWeb * (0.18f + 0.54f * strands) + 0.27f * beadRim, 0f, 1f);
    let islands = 0.43f * noiseAt(filmUV, 5f) + 0.27f * noiseAt(filmUV, 13f) + 0.17f * strands + 0.13f * noiseAt(filmUV, 49f);
    let aeration = clamp(smoothstep(0.37f, 0.63f, islands) + 0.38f * fineWeb - 0.32f * smoothstep(0.21f, 0.61f, small.y), 0f, 1f);
    return vec4(clamp(vec2(0.5f) + surfaceSlopes(vUv), vec2(0f), vec2(1f)), membranes, aeration);
}
