// Hand-maintained sea film lookup: RG encodes signed slope around 0.5; BA stores membranes and aeration.
// Frozen GLSL: 5d56a38, sea-surface-film.frag.
diagnostic(off, derivative_uniformity);
var<private> tileUV: vec2<f32>;
var<private> filmSample: vec4<f32>;

fn waveSeed(point: ptr<function, vec2<f32>>) -> vec2<f32> {
    var hash: vec3<f32> = fract( (*point).xyx * vec3<f32>(0.1031f, 0.103f, 0.0973f));
    hash = hash + vec3(dot(hash, hash.yzx + vec3(33.33f)));
    return fract( (hash.xx + hash.yz) * hash.zy);
}

// Integer wave vectors make the directional slope tile repeat across its boundary.
fn surfaceSlopes(uv: ptr<function, vec2<f32>>) -> vec2<f32> {
    var i: i32;
    var slope: vec2<f32> = vec2<f32>(0f, 0f);
    for (i = 0i; i < 48i; i++) {
        var band: f32 = f32(i);
        var bandSeed: vec2<f32> = vec2<f32>(band + 17f, band * 0.31f + 28.9f);
        let bandVariation = waveSeed(&bandSeed);
        var variation: vec2<f32> = bandVariation;
        var radius: f32 = exp2(mix(1.5f, 6.2f, fract(band * 0.618034f + 0.329f)));
        var angle: f32 = 6.2831855f * fract(band * 0.754878f + 0.173f) + 0.45f * sin(6.2831855f * (fract(band * 0.754878f + 0.173f)
            - 0.5f)) + (variation[0u] - 0.5f) * 0.28f;
        var wave: vec2<f32> = floor(vec2<f32>(cos(angle), sin(angle)) * radius + vec2(0.5f));
        var magnitude: f32 = length(wave);
        if (magnitude < 1.5f) {
            wave = vec2<f32>(2f, 1f);
            magnitude = length(wave);
        }
        var direction: vec2<f32> = wave / vec2(magnitude);
        var spread: f32 = 0.4f + 0.6f * pow(abs(direction[0u]), 1.25f);
        var amplitude: f32 = pow(magnitude * 0.25f, -0.22f) * (0.66f + 0.68f * variation[1u]) * spread;
        var phase: f32 = 6.2831855f * (dot(wave, *uv) + variation[0u]);
        var cs: f32 = cos(phase);
        var sn: f32 = sin(phase);
        slope = slope + direction * amplitude * (cs + 0.2f * (cs * cs - sn * sn));
    }
    return slope * 0.092f;
}

// Keep the closest and second-closest cell distance: their gap becomes the foam membrane.
fn foamCells(uv: ptr<function, vec2<f32>>, cells: ptr<function, f32>) -> vec2<f32> {
    var y: i32;
    var x: i32;
    var point: vec2<f32> = *uv * *cells;
    var cell: vec2<f32> = floor(point);
    var local: vec2<f32> = fract(point);
    var first: f32 = 5f;
    var second: f32 = 5f;
    for (y = -1i; y <= 1i; y++) {
        for (x = -1i; x <= 1i; x++) {
            var step: vec2<f32> = vec2<f32>(f32(x), f32(y));
            let gridStep = step;
            let neighbour = cell + step;
            let period = vec2(*cells);
            var wrappedCell: vec2<f32> = neighbour - floor(neighbour / period) * period;
            let jitter = waveSeed(&wrappedCell);
            var offset: vec2<f32> = gridStep + vec2(0.06f) + jitter * 0.88f - local;
            var squared: f32 = dot(offset, offset);
            second = min(second, max(squared, first));
            first = min(first, squared);
        }
    }
    return vec2<f32>(sqrt(first), sqrt(second) - sqrt(first));
}

// Wrap negative cell coordinates with floor before hashing; the four corners interpolate across tile edges.
fn noiseAt(uv: ptr<function, vec2<f32>>, cells: ptr<function, f32>) -> f32 {
    var point: vec2<f32> = *uv * *cells;
    var cell: vec2<f32> = floor(point);
    var blend: vec2<f32> = fract(point);
    blend = blend * blend * (vec2(3f) - blend * 2f);
    let southWest = cell;
    let swPeriod = vec2(*cells);
    var swWrapped: vec2<f32> = southWest - floor(southWest / swPeriod) * swPeriod;
    let swSeed = waveSeed(&swWrapped);
    let southEast = cell + vec2<f32>(1f, 0f);
    let sePeriod = vec2(*cells);
    var seWrapped: vec2<f32> = southEast - floor(southEast / sePeriod) * sePeriod;
    let seSeed = waveSeed(&seWrapped);
    let lowerBlendX = blend[0u];
    let northWest = cell + vec2<f32>(0f, 1f);
    let nwPeriod = vec2(*cells);
    var nwWrapped: vec2<f32> = northWest - floor(northWest / nwPeriod) * nwPeriod;
    let nwSeed = waveSeed(&nwWrapped);
    let northEast = cell + vec2(1f);
    let nePeriod = vec2(*cells);
    var neWrapped: vec2<f32> = northEast - floor(northEast / nePeriod) * nePeriod;
    let neSeed = waveSeed(&neWrapped);
    return mix(mix(swSeed.x, seSeed.x, lowerBlendX), mix(nwSeed.x, neSeed.x, blend[0u]), blend[1u]);
}

// Pass the named UV/count snapshots to each noise sample; their ordering preserves the rounded foam lookup.
fn bakeSeaFilm() {
    var uv: vec2<f32> = tileUV;
    var broadXUV: vec2<f32> = uv;
    var broadXCells: f32 = 5f;
    let broadX = noiseAt(&broadXUV, &broadXCells);
    var broadYUV: vec2<f32> = uv + vec2(0.41f);
    var broadYCells: f32 = 7f;
    let broadY = noiseAt(&broadYUV, &broadYCells);
    var broad: vec2<f32> = vec2<f32>(broadX, broadY) - vec2(0.5f);
    var strandUV: vec2<f32> = uv + broad * 0.027f;
    var strandCells: f32 = 23f;
    let strandSample = noiseAt(&strandUV, &strandCells);
    var strands: f32 = strandSample;
    let filmBase = uv;
    let filmBent = broad;
    let filmStrands = strands;
    var crossUV: vec2<f32> = uv.yx + vec2(0.27f);
    var crossCells: f32 = 27f;
    let crossWarp = noiseAt(&crossUV, &crossCells);
    var fineXUV: vec2<f32> = uv;
    var fineXCells: f32 = 54f;
    let fineWarpX = noiseAt(&fineXUV, &fineXCells);
    var fineYUV: vec2<f32> = uv + vec2(0.37f);
    var fineYCells: f32 = 62f;
    let fineWarpY = noiseAt(&fineYUV, &fineYCells);
    var filmUV: vec2<f32> = filmBase + filmBent * 0.061f + vec2<f32>(filmStrands, crossWarp) * 0.017f + vec2<f32>(fineWarpX, fineWarpY)
        * 0.006f;
    var largeUV: vec2<f32> = filmUV;
    var largeCount: f32 = 13f;
    let largeCell = foamCells(&largeUV, &largeCount);
    var large: vec2<f32> = largeCell;
    var smallUV: vec2<f32> = filmUV + vec2<f32>(0.13f, -0.23f);
    var smallCount: f32 = 41f;
    let smallCell = foamCells(&smallUV, &smallCount);
    var small: vec2<f32> = smallCell;
    var beadUV: vec2<f32> = uv + broad * 0.006f;
    var beadCount: f32 = 89f;
    let beadCell = foamCells(&beadUV, &beadCount);
    var beads: vec2<f32> = beadCell;
    var web: f32 = 1f - smoothstep(0.012f, 0.108f, large[1u]);
    var beadsRim: f32 = 1f - smoothstep(0.035f, 0.17f, abs(beads[0u] - 0.28f));
    var fineWeb: f32 = 1f - smoothstep(0.015f, 0.133f, small[1u]);
    var membranes: f32 = clamp(web * (0.49f + 0.48f * strands) + fineWeb * (0.18f + 0.54f * strands) + 0.27f * beadsRim, 0f, 1f);
    var lowPatchUV: vec2<f32> = filmUV;
    var lowPatchCells: f32 = 5f;
    let lowPatches = noiseAt(&lowPatchUV, &lowPatchCells);
    var mediumPatchUV: vec2<f32> = filmUV;
    var mediumPatchCells: f32 = 13f;
    let mediumPatches = noiseAt(&mediumPatchUV, &mediumPatchCells);
    let strandPatches = strands;
    var finePatchUV: vec2<f32> = filmUV;
    var finePatchCells: f32 = 49f;
    let finePatches = noiseAt(&finePatchUV, &finePatchCells);
    var islands: f32 = 0.43f * lowPatches + 0.27f * mediumPatches + 0.17f * strandPatches + 0.13f * finePatches;
    var aeration: f32 = clamp(smoothstep(0.37f, 0.63f, islands) + 0.38f * fineWeb - 0.32f * smoothstep(0.21f, 0.61f, small[1u]), 0f, 1f);
    var slopeUV: vec2<f32> = uv;
    let sampledSlope = surfaceSlopes(&slopeUV);
    var slope: vec2<f32> = sampledSlope;
    let encodedSlope = clamp(vec2(0.5f) + slope, vec2(0f), vec2(1f));
    filmSample = vec4<f32>(encodedSlope.x, encodedSlope.y, membranes, aeration);
    return;
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    tileUV = vUv;
    bakeSeaFilm();
    return filmSample;
}
