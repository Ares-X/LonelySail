// Hand-maintained sea film lookup: RG encodes signed slope around 0.5; BA stores warped turbulence and aeration.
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
            - 0.5f)) + (variation.x - 0.5f) * 0.28f;
        var wave: vec2<f32> = floor(vec2<f32>(cos(angle), sin(angle)) * radius + vec2(0.5f));
        var magnitude: f32 = length(wave);
        if (magnitude < 1.5f) {
            wave = vec2<f32>(2f, 1f);
            magnitude = length(wave);
        }
        var direction: vec2<f32> = wave / vec2(magnitude);
        var spread: f32 = 0.4f + 0.6f * pow(abs(direction.x), 1.25f);
        var amplitude: f32 = pow(magnitude * 0.25f, -0.22f) * (0.66f + 0.68f * variation.y) * spread;
        var phase: f32 = 6.2831855f * (dot(wave, *uv) + variation.x);
        var cs: f32 = cos(phase);
        var sn: f32 = sin(phase);
        slope = slope + direction * amplitude * (cs + 0.2f * (cs * cs - sn * sn));
    }
    return slope * 0.092f;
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
    let lowerBlendX = blend.x;
    let northWest = cell + vec2<f32>(0f, 1f);
    let nwPeriod = vec2(*cells);
    var nwWrapped: vec2<f32> = northWest - floor(northWest / nwPeriod) * nwPeriod;
    let nwSeed = waveSeed(&nwWrapped);
    let northEast = cell + vec2(1f);
    let nePeriod = vec2(*cells);
    var neWrapped: vec2<f32> = northEast - floor(northEast / nePeriod) * nePeriod;
    let neSeed = waveSeed(&neWrapped);
    return mix(mix(swSeed.x, seSeed.x, lowerBlendX), mix(nwSeed.x, neSeed.x, blend.x), blend.y);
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
    let aeration = smoothstep(.3f,.72f,islands);
    let streaks = smoothstep(.15f,.85f,.39f*strands+.32f*finePatches+.29f*crossWarp);
    var slopeUV: vec2<f32> = uv;
    let sampledSlope = surfaceSlopes(&slopeUV);
    var slope: vec2<f32> = sampledSlope;
    let encodedSlope = clamp(vec2(0.5f) + slope, vec2(0f), vec2(1f));
    filmSample = vec4<f32>(encodedSlope.x, encodedSlope.y, streaks, aeration);
    return;
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    tileUV = vUv;
    bakeSeaFilm();
    return filmSample;
}
