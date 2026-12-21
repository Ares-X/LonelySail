// The low overcast of rain and storms, shared by the view sky (sky.frag), its probe in the water (sky-reflection.frag) and
// the lightning channel it hides (lightning-channel.frag).

// Integer wind axes keep the volume periodic when the floating origin wraps.
fn cloudStreet(cell: vec3f, axis: vec2f) -> f32 {
    let q = vec2f(dot(cell.xy, axis), dot(cell.xy, vec2f(-axis.y, axis.x)));
    return textureSample(uCloudNoise_image, uCloudNoise_sampler, vec3f(q * vec2f(1, 5), cell.z) + vec3f(0.31, 0.23, 0.64)).x;
}

fn windStreet(cell: vec3f) -> f32 {
    return mix(cloudStreet(cell, unnamed.uCloudAxes.xy), cloudStreet(cell, unnamed.uCloudAxes.zw), unnamed.uCloudWeather.z);
}

fn lightningSource(p: vec3f, optical: f32) -> vec3f {
    let delta = unnamed.uStrike.xyz - p;
    return vec3f(0.67, 0.79, 1) * (2.65 * unnamed.uStrike.w / (1 + dot(delta, delta) * 0.00000625) * exp(-3 * max(0, optical)));
}

// The noise volume is coarse (32 cells); eased between them, broad cloud forms stay round instead of showing its facets.
fn softNoise(p: vec3f) -> vec4f {
    let q = p * 32 - 0.5;
    let f = fract(q);
    return textureSample(uCloudNoise_image, uCloudNoise_sampler, (floor(q) + f * f * (3 - 2 * f) + 0.5) / 32);
}

// Distance along a ray of elevation y to a level cloud layer. The sea curves away under it (60 km radius, tighter than the
// earth's), so the layer comes down to the horizon some 7 km out.
fn layerRange(y: f32, height: f32) -> f32 {
    let drop = 60000 * y;
    return 120000 * height / (drop + sqrt(drop * drop + 120000 * height));
}

// A level, dark cloud base with soft folds and a few bright rifts, and ragged scud torn along under it by the wind.
// Returns its light and how much of the sun comes through; short of the sky (stopAt), only what the clouds nearer than that
// let through.
fn rainDeck(d: vec3f, stopAt: f32) -> vec4f {
    let y = max(d.y, 0);
    let light = normalize(vec3f(mix(unnamed.uSunDir.xz, unnamed.uMoonDir.xz, unnamed.uNight), 0.66));
    let facing = clamp(dot(d.xz, light.xy) * 0.5 + 0.5, 0, 1);
    let key = unnamed.uSunCol + unnamed.uMoonCol;
    let keyTint = key / max(0.001, dot(key, vec3f(0.2126, 0.7152, 0.0722)));
    let silver = mix(vec3f(0.75, 0.82, 0.88), clamp(keyTint, vec3f(0.28), vec3f(1.64)), 0.38 + 0.34 * facing) * unnamed.uSquall.y;
    let core = (vec3f(0.009, 0.015, 0.021) + unnamed.uHorizon * 0.037) * unnamed.uSquall.y;
    let gale = unnamed.uCloudWeather.x;
    let charge = unnamed.uCloudWeather.y;

    let deckRange = layerRange(y, unnamed.uCloudBase);
    let deck = vec3f((d.xz * deckRange + unnamed.uCloudOrigin) / 2048 - unnamed.uCloudOff * 0.5, 0.37);
    // Two broad fields at unrelated scales, one turned, keep the forms from repeating with the volume.
    let wide = softNoise(deck * vec3f(0.3125, 0.3125, 1)).y;
    let broad = softNoise(deck.yxz * vec3f(0.6875, 0.6875, 1));
    let bend = (broad.wzy - 0.5) * 0.1;
    let folds = softNoise(deck * vec3f(3, 3, 1) + bend);
    let lit = softNoise(deck * vec3f(3, 3, 1) + bend + vec3f(light.xy * 0.05, 0));
    let fine = softNoise(deck * vec3f(8, 8, 1) + (folds.wzy - 0.5) * 0.12);
    let mass = 0.2 * wide + 0.24 * broad.y + 0.28 * folds.y + 0.14 * fine.y + 0.14 * mix(broad.z, windStreet(deck * vec3f(0.25, 0.25, 1)), gale);
    // Light seeps down through the thinner folds; a rift opens only where the whole deck is thin.
    let thin = 1 - smoothstep(0.3, 0.62, mass);
    let rift = 1 - smoothstep(0.27, 0.38, 0.42 * wide + 0.36 * broad.y + 0.22 * folds.y);
    let relief = clamp(0.5 + 1.6 * (folds.y - lit.y), 0, 1);
    var col = core * (1.1 - 0.35 * charge) + silver * ((0.018 + 0.09 * thin * thin + 0.03 * relief) * (1 - 0.3 * charge)
        + rift * (0.12 + 0.22 * facing));
    var opening = 0.75 * rift;

    let scudRange = layerRange(y, unnamed.uCloudBase * 0.45);
    let low = vec3f((d.xz * scudRange + unnamed.uCloudOrigin) / 2048 - unnamed.uCloudOff * 1.1, 0.62);
    let lump = softNoise(low * vec3f(2, 2, 1));
    let curls = softNoise(low * vec3f(6, 6, 1) + (lump.wzy - 0.5) * 0.12);
    let tufts = softNoise(low * vec3f(17, 17, 1) + (curls.wzy - 0.5) * 0.15);
    let scudMass = 0.36 * lump.y + 0.18 * lump.z + 0.28 * curls.y + 0.18 * tufts.y + gale * 0.22 * (windStreet(low * vec3f(0.125, 0.125, 1)) - 0.48);
    let scud = smoothstep(0.46, 0.54, scudMass) * (0.6 + 0.3 * gale);
    let lower = core * 0.55 + silver * (0.002 + 0.022 * (1 - smoothstep(0.48, 0.58, scudMass)));
    // Persistent rain saturates the lower air and fills the gaps under the cloud base. Thunderheads keep their separate shafts.
    let sheet = smoothstep(0.45, 0.94, unnamed.uCloudWeather.w) * (1 - charge) * (0.48 + 0.43 * smoothstep(0.26, 0.73, lump.y));
    if (stopAt <= 30000) {
        return vec4f(0, 0, 0, select(1, 0.06 + opening, stopAt > deckRange) * select(1, (1 - scud) * (1 - sheet), stopAt > scudRange));
    }
    if (unnamed.uStrike.w > 0.001) {
        col += lightningSource(unnamed.uSkyEye + d * deckRange, 0.6 * mass);
        col += scud * lightningSource(unnamed.uSkyEye + d * scudRange, 0.28 * scudMass);
    }
    col = mix(mix(col, lower, scud), core * 1.6 + silver * (0.06 + 0.06 * facing), sheet);
    opening *= (1 - scud) * (1 - sheet);
    col = mix(col, unnamed.uFogCol * 0.82, 0.62 * (1 - smoothstep(-0.035, 0.18, y)));

    // The two nearby rain curtains move independently. Their lit streaks read
    // through breaks in the distant layer rather than as flat foreground noise.
    if (y < 0.23) {
        let horizontal = normalize(d.xz + vec2f(0.00001));
        for (var j = 0; j < 2; j++) {
            let layer = f32(j);
            let range = mix(4370.0, 2170.0, layer);
            let fallY = y * range;
            let place = (horizontal * range + unnamed.uCloudOrigin - unnamed.uCloudWind * (fallY - 230) * 0.64) / 2048;
            let rain = vec3f(place - unnamed.uCloudOff * (0.40 + 0.17 * layer), 0.23 + 0.14 * layer + fallY / 9700);
            let bulky = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain);
            let threads = textureSample(uCloudNoise_image, uCloudNoise_sampler, rain * 5 + bulky.ywz * 0.21).y;
            let base = mix(180.0, 620.0, bulky.w);
            let veil = (1 - smoothstep(base * 0.5, base + 130, fallY)) * smoothstep(0.31, 0.73, 0.73 * bulky.y + 0.27 * threads)
                * (0.28 + 0.16 * layer);
            let exposed = rift * (0.18 + 0.82 * opening) * (0.23 + 0.77 * facing * facing);
            col = mix(col, unnamed.uFogCol * (0.44 + 0.28 * threads + 0.19 * (1 - layer))
                + silver * exposed * (0.08 + 0.52 * threads) * (1 - 0.51 * layer), veil);
        }
    }
    return vec4f(col, opening);
}
