// Hand-maintained ocean spectral detail: signed medium slopes in RG; fine capillary slopes in BA.
// Frozen GLSL: 5d56a38. Keep this periodic bake in lockstep with the surface shading inputs.
diagnostic(off, derivative_uniformity);

fn waveSeed(point: vec2<f32>) -> vec2<f32> {
    var hash = fract(point.xyx * vec3(0.1031f, 0.103f, 0.0973f));
    hash += vec3(dot(hash, hash.yzx + vec3(33.33f)));
    return fract((hash.xx + hash.yz) * hash.zy);
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    var displacement = vec2(0f);
    var mediumSlope = vec2(0f);
    var capillarySlope = vec2(0f);
    // Only the long band supplies displacement to advect the two shorter bands.
    for (var i = 0i; i < 24i; i++) {
        let band = f32(i);
        let radial = fract(band * 0.618034f + 0.071f);
        let turn = fract(band * 0.7548777f + 0.193f);
        let variation = waveSeed(vec2(band + 11.3f, band * 0.47f + 3.7f));
        let radius = exp(mix(0.6931472f, 2.3025851f, radial));
        let heading = (turn - 0.5f) * 6.2831855f;
        let angle = heading + 0.56f * sin(heading) + (variation.x - 0.5f) * 0.22f;
        var wave = floor(vec2(cos(angle), sin(angle)) * radius + vec2(0.5f));
        var magnitude = length(wave);
        if (magnitude < 1.8f) {
            wave = vec2(2f, 1f);
            magnitude = length(wave);
        }
        let direction = wave / vec2(magnitude);
        let spread = 0.28f + 0.72f * pow(abs(direction.x), 1.45f);
        let amplitude = pow(magnitude / 4f, -0.26f) * (0.65f + 0.7f * variation.y) * spread;
        let phase = 6.2831855f * (dot(wave, vUv) + variation.x);
        let cs = cos(phase);
        let sn = sin(phase);
        mediumSlope += direction * (amplitude * (cs + 0.28f * (cs * cs - sn * sn)));
        displacement += direction * ((amplitude / magnitude) * sn);
    }

    let mediumUV = vUv - displacement * 0.02f;
    // The shorter gravity band uses the long waves’ displaced sampling coordinates.
    for (var i = 0i; i < 48i; i++) {
        let band = f32(i);
        let radial = fract(band * 0.618034f + 0.317f);
        let turn = fract(band * 0.7548777f + 0.611f);
        let variation = waveSeed(vec2(band + 91.7f, band * 0.61f + 27.1f));
        let radius = exp(mix(2.1400661f, 3.583519f, radial));
        let heading = (turn - 0.5f) * 6.2831855f;
        let angle = heading + 0.54f * sin(heading) + (variation.x - 0.5f) * 0.26f;
        var wave = floor(vec2(cos(angle), sin(angle)) * radius + vec2(0.5f));
        var magnitude = length(wave);
        if (magnitude < 4f) {
            wave = vec2(5f, 3f);
            magnitude = length(wave);
        }
        let direction = wave / vec2(magnitude);
        let spread = 0.32f + 0.68f * pow(abs(direction.x), 1.35f);
        let amplitude = pow(magnitude / 8f, -0.27f) * (0.62f + 0.76f * variation.y) * spread;
        let phase = 6.2831855f * (dot(wave, mediumUV) + variation.x);
        mediumSlope += direction * (amplitude * cos(phase));
    }

    let capillaryUV = vUv - displacement * 0.015f;
    // Keep the capillary slopes in a separate pair of signed channels.
    for (var i = 0i; i < 72i; i++) {
        let band = f32(i);
        let radial = fract(band * 0.618034f + 0.529f);
        let turn = fract(band * 0.7548777f + 0.837f);
        let variation = waveSeed(vec2(band + 317.3f, band * 0.73f + 89.5f));
        let radius = exp(mix(3.2580965f, 5.3471074f, radial));
        let heading = (turn - 0.5f) * 6.2831855f;
        let angle = heading + 0.46f * sin(heading) + (variation.x - 0.5f) * 0.3f;
        var wave = floor(vec2(cos(angle), sin(angle)) * radius + vec2(0.5f));
        var magnitude = length(wave);
        if (magnitude < 20f) {
            wave = vec2(23f, 11f);
            magnitude = length(wave);
        }
        let direction = wave / vec2(magnitude);
        let spread = 0.38f + 0.62f * pow(abs(direction.x), 1.2f);
        let amplitude = pow(magnitude / 40f, -0.22f) * (0.6f + 0.8f * variation.y) * spread;
        let phase = 6.2831855f * (dot(wave, capillaryUV) + variation.x);
        capillarySlope += direction * (amplitude * cos(phase));
    }
    return vec4(mediumSlope * 0.078f, capillarySlope * 0.068f);
}
