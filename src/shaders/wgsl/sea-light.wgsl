// The skin, the inside and the white of the open sea, shared by the sea itself (ocean.frag.wgsl) and by the seas that stand
// up from it by the shore (shore-breaker.frag.wgsl), so that both are one water. Each includes this text and thin-lace.wgsl
// and declares the uniforms and textures it reads.

fn hash12(p: vec2<f32>) -> f32 {
    var p3: vec3<f32> = fract(p.xyx * 0.1031f);
    p3 = p3 + vec3(dot(p3, p3.yzx + vec3(33.33f)));
    return fract((p3.x + p3.y) * p3.z);
}

fn pnoise(p: vec2<f32>, P: vec2<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (vec2(3f) - f * 2f);
    let period = P;
    let a = i - floor(i / period) * period;
    let next = i + vec2(1f);
    let b = next - floor(next / period) * period;
    // The corners in one loop, x fastest: one hash call site instead of four or eight, since a GPU compiler inlines
    // every call and this noise is inlined dozens of times (#611).
    var h = vec4(0f);
    for (var k = 0u; k < 4u; k++) {
        let corner = select(a, b, vec2((k & 1u) != 0u, k > 1u));
        h = vec4(h.yzw, hash12(corner));
    }
    return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y);
}

fn skyProbeUV(d: vec3<f32>) -> vec2<f32> {
    var azimuthForProbe: f32;
    if (dot(d.xz, d.xz) > 0.00000001f) {
        azimuthForProbe = atan2(d.x, d.z);
    } else {
        azimuthForProbe = 0f;
    }
    let az: f32 = azimuthForProbe;
    return vec2<f32>(az / 6.2831855f + 0.5f, asin(clamp(d.y, 0f, 1f)) / 1.5707963f);
}

// The sun's light on the bed, refracted by the ripples above it (render/passes/sun-net.js): 1 is its mean. The deeper the
// bed, the longer the ripples that focus on it and the wider and softer the net.
fn sunNet(foot: vec2<f32>, depth: f32, dx: vec2<f32>, dy: vec2<f32>) -> f32 {
    let level = clamp(log2(max(depth, .01f)/.8f)/1.3f, 0f, 2f);
    var light = 0f;
    if (level < 1f) { light = (1f - level)*textureSampleGrad(uRipples_image, uRipples_sampler, foot/4.6f, 2i, dx/4.6f, dy/4.6f).x; }
    light += (1f - abs(level - 1f))*textureSampleGrad(uRipples_image, uRipples_sampler, foot/9.7f, 2i, dx/9.7f, dy/9.7f).y;
    if (level > 1f) { light += (level - 1f)*textureSampleGrad(uRipples_image, uRipples_sampler, foot/21f, 2i, dx/21f, dy/21f).z; }
    return light;
}

// Project the surface ray onto the cloud deck before sampling transmission.
fn deckTransmission(rel: vec3<f32>, key: vec3<f32>, lod: f32) -> f32 {
    let reach: f32 = max(0f, unnamed.uCloudBase - rel.y) / max(key.y, 0.032f);
    let hit: vec3<f32> = rel + key * reach;
    let skyProbeUVSample = skyProbeUV(normalize(hit));
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUVSample, lod).w;
}

fn cloudLightAt(rel: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>, radiance: vec2<f32>) -> vec2<f32> {
    var vis: vec2<f32> = vec2<f32>(1f, 1f);
    if (radiance.x > 0f) {
        vis.x = mix(0.14f, 1f, deckTransmission(rel, sun, 1.6f));
    }
    if (radiance.y > 0f) {
        vis.y = mix(0.14f, 1f, deckTransmission(rel, moon, 1.6f));
    }
    return vis;
}

fn skyRadianceAt(uv: vec2<f32>, lod: f32) -> vec3<f32> {
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, lod).xyz;
}

// Use the implicit footprint for this packed detail texture; the BA channels also supply the finer ripple bands.
fn sampleWaveDetail(uv: vec2<f32>) -> vec4<f32> {
    let s: vec4<f32> = textureSample(uWaveDetail_image, uWaveDetail_sampler, uv);
    return s;
}

// Foam drawn out into streaks along one of four fixed bearings, an eighth of a turn apart.
fn combed(eighth: f32, at: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>) -> f32 {
    let turn = 0.7853982f * eighth;
    let along = vec2<f32>(cos(turn), sin(turn));
    let comb = mat2x2<f32>(vec2<f32>(0.085f * along.x, -0.33f * along.y), vec2<f32>(0.085f * along.y, 0.33f * along.x));
    let film = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, comb * at, comb * dx, comb * dy);
    return 0.55f * film.z + 0.45f * film.w;
}

// A slow grain for foam, 0 to 1.
fn foamTex(p: vec2<f32>, footprint: f32) -> f32 {
    let a_13: f32 = pnoise(p * 0.5f + vec2<f32>(unnamed.uWorldT * 0.05f, 0f), vec2<f32>(128f, 128f));
    let pnoiseP = mat2x2<f32>(vec2<f32>(2f, 1f), vec2<f32>(-1f, 2f)) * p + vec2<f32>(0f, unnamed.uWorldT * 0.11f);
    var b: f32 = pnoise(pnoiseP, vec2<f32>(256f, 256f));
    let pnoiseP2 = mat2x2<f32>(vec2<f32>(7f, -4f), vec2<f32>(4f, 7f)) * p;
    var c: f32 = pnoise(pnoiseP2, vec2<f32>(256f, 256f));
    b = mix(b, 0.5f, smoothstep(0.2f, 0.55f, footprint));
    c = mix(c, 0.5f, smoothstep(0.045f, 0.16f, footprint));
    return a_13 * 0.5f + b * 0.33f + c * 0.17f;
}

// ---- the seas that have water of their own ----

fn basinWeight(xz: vec2<f32>, area: vec4<f32>, shape: vec4<f32>) -> f32 {
    var basinHeading: f32;
    let d: vec2<f32> = xz - area.xy;
    if (dot(d, d) > (area.w * 1.46f)) {
        return 0f;
    }
    let p: vec2<f32> = vec2<f32>(dot(d, shape.xy), dot(d, vec2<f32>(-shape.y, shape.x)) * shape.z);
    if (dot(p, p) < 0.0001f) {
        basinHeading = 0f;
    } else {
        basinHeading = atan2(p.y, p.x);
    }
    let heading: f32 = basinHeading;
    let edge: f32 = 1f + 0.12f * sin(2f * heading + shape.w) + 0.07f * sin(3f * heading - shape.w);
    return 1f - smoothstep(area.z, area.w, dot(p, p) / (edge * edge));
}

// How far this place lies in each of the four seas near the ship.
fn seaRegionAt(xz: vec2<f32>) -> vec4<f32> {
    var w: vec4<f32>;
    for (var i = 0i; i < 4i; i++) { w[i] = basinWeight(xz, unnamed.uSeaArea[i], unnamed.uSeaShape[i]); }
    return w;
}

// Glassy, evening and clear water, 0 to 1 each. Wind roughness and rain progressively restore the open-ocean surface.
fn fairSeas(region: vec4<f32>) -> vec3<f32> {
    let fair = (1f - smoothstep(0.18f, 0.88f, max(unnamed.uGaleSea.x, unnamed.uGaleSea.y))) * (1f - smoothstep(0.32f, 0.86f, unnamed.uSkyFog));
    let L = unnamed.uSunDir;
    return fair * vec3<f32>(region.x * (0.43f + 0.57f * smoothstep(-0.12f, 0.095f, L.y)) * (1f - 0.5f * unnamed.uDaySea.y),
        region.y * smoothstep(-0.18f, -0.025f, L.y) * (1f - smoothstep(0.14f, 0.46f, L.y)) * smoothstep(-0.34f, 0.37f, L.x) * (1f - 0.82f * unnamed.uDaySea.z),
        region.w * unnamed.uDaySea.x);
}

// ---- the wind on the water ----

// Two displacements of the ripples, the second turned an eighth: they keep crossing trains from making a lattice.
fn seaWarp(xz: vec2<f32>) -> vec4<f32> {
    let at = xz * 0.25f - unnamed.uWindTravel * 0.0625f;
    let turned = mat2x2<f32>(vec2<f32>(1f, 1f), vec2<f32>(-1f, 1f)) * at;
    let period = vec2<f32>(64f, 64f);
    return vec4<f32>(pnoise(at, period), pnoise(at + vec2(22.7f), period), pnoise(turned + vec2<f32>(7.3f, 13.1f), period),
        pnoise(turned + vec2<f32>(31.7f, 5.9f), period)) - vec4(0.5f);
}

// How the wind lies on one piece of water. fold: the Jacobian of the waves there, less than 1 where a crest gathers.
struct WindWater {
    gust: f32,
    // Strength of the short ripples, and of the longer ones in light air.
    capillary: f32,
    skin: f32,
    // How far rain has flattened them.
    beaten: f32,
    // How far the sea is moving by daylight or in a gale; the side the wind strikes; how far a crest gathers.
    moving: f32,
    face: f32,
    load: f32,
    // Where the ripples run in packets.
    packets: f32,
}

fn windOnWater(puff: f32, warp: vec4<f32>, swell: vec3<f32>, fold: f32, glass: f32, evening: f32) -> WindWater {
    // The advected puff ruffles short waves ahead of the boat. Swell and
    // emitted wake keep their energy as the front passes through them.
    let gust = 0.5f + 0.5f * clamp(puff, -1f, 1f);
    // In light air the first short ripples appear in separate wind patches.
    // A passing swell and the disturbed water behind the boat stay mobile.
    let lightAir = unnamed.uDaySea.x * (1f - smoothstep(0.33f, 0.87f, unnamed.uDaySea.y)) * (1f - max(glass, evening));
    let breath = smoothstep(0.006f, 0.24f, unnamed.uDaySea.y) * smoothstep(0.38f, 0.62f, gust + 0.36f * warp.x + 0.13f * warp.y);
    let skin = mix(1f, 0.07f + 1.76f * breath, lightAir);
    // Falling rain dissipates the short wind waves fastest in the absence of
    // a strong wind. The longer waves and the separate impact rings survive.
    let beaten = unnamed.uRain * (1f - 0.88f * unnamed.uStreak);
    let capillary = unnamed.uDetail * mix(0.55f, 1.73f, smoothstep(0.19f, 0.83f, gust)) * (skin * (1f - 0.5f * beaten));
    let moving = max(unnamed.uDaySea.x * unnamed.uDaySea.y, unnamed.uGaleSea.x) * (1f - smoothstep(0.36f, 0.88f, glass))
        * (1f - 0.83f * evening);
    let face = smoothstep(-0.15f, 0.26f, dot(swell.xz, unnamed.uWindDir));
    let load = smoothstep(0.018f, 0.24f, 1f - fold);
    return WindWater(gust, capillary, skin, beaten, moving, face, load, smoothstep(0.26f, 0.75f, gust + 0.15f * (face - 0.5f) + 0.12f * load));
}

// Slopes to take from the water's normal. carrier: those of the metre waves alone. ridge: how sharp their crests are.
// variance: of the slopes too fine for this pixel.
struct Ripples {
    slope: vec2<f32>,
    carrier: vec2<f32>,
    ridge: f32,
    variance: f32,
}

// The metre and decimetre ripples: the first twelve waves as ripple-bake.frag summed them, filtered over this pixel, and
// the four finest. What the wind does to each wave is applied to the sum. drive: the strength of wind and wake together.
fn windRipples(xz: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>, fp: f32, warp: vec4<f32>, drive: f32, wind: WindWater) -> Ripples {
    let uv = (xz + 0.17f * warp.xy + 0.08f * warp.zw) / unnamed.uRippleTile;
    let slopes = textureSampleGrad(uRipples_image, uRipples_sampler, uv, 0i, dx / unnamed.uRippleTile, dy / unnamed.uRippleTile);
    let crests = textureSampleGrad(uRipples_image, uRipples_sampler, uv, 1i, dx / unnamed.uRippleTile, dy / unnamed.uRippleTile);
    let amplitude = drive * (0.78f + 0.32f * (warp.x + 0.45f * warp.w));
    let lean = 0.28f * wind.moving * (0.2f + 0.8f * wind.packets);
    var out = Ripples((slopes.xy + lean * slopes.zw) * amplitude, crests.xy * amplitude, crests.z * amplitude * (0.2f + 0.8f * wind.face),
        amplitude * amplitude * max(0f, crests.w - dot(slopes.xy, slopes.xy)));
    for (var i = 29i; i < 33i; i++) {
        let wave = unnamed.uW[i];
        let form = unnamed.uW2_[i];
        let transverse = vec2<f32>(-wave.y, wave.x);
        // Centimetre packets end across their crests as well as along their
        // bearing. Filter them over the full pixel before their intersections
        // resolve into rows of dots; longer trains retain a directional response.
        let cycles = vec2<f32>(dot(wave.xy, dx), dot(wave.xy, dy)) / form.w;
        let breadth = vec2<f32>(dot(transverse, dx), dot(transverse, dy)) * 0.18f / form.w;
        let footprint = max(abs(cycles), abs(breadth));
        let directional = exp2(-2.37f * (dot(cycles, cycles) + dot(breadth, breadth))) * (1f - smoothstep(0.29f, 0.59f, max(footprint.x, footprint.y)));
        let kept = mix(smoothstep(2.5f * fp, 9f * fp, form.w), directional, smoothstep(0.22f, 0.58f, form.w));
        let band = f32(i - 17i);
        let bend = dot(transverse, warp.xy) + 0.45f * dot(wave.xy, warp.zw);
        let steepness = wave.z * wave.w * mix(0.76f, 0.22f, smoothstep(3f, 11f, band)) * drive * (0.78f + 0.32f * bend);
        out.variance += 0.5f * steepness * steepness * (1f - kept * kept);
        let phase = wave.z * dot(wave.xy, xz) + form.z + mix(0.72f, 1.28f, smoothstep(0f, 15f, band)) * bend;
        out.slope += wave.xy * (steepness * kept * cos(phase));
    }
    return out;
}

// The slope the wind's finest waves add. facet: those of a hand's breadth alone, for the glints. fleck: one train of them, as
// the lantern picks it out. variance as above. lane: how far a gust fills this water. bristle: how far ripples cover it.
struct Facets {
    slope: vec2<f32>,
    facet: vec2<f32>,
    fleck: vec2<f32>,
    variance: f32,
    lane: f32,
    bristle: f32,
}

// Five non-orthogonal, incommensurate-ratio spectral cascades (31.0m, 16.5m, 14.9m, 8.16m, 5.24m)
// sampled from the 144-mode Fourier spectrum with anisotropic mipmapping.
// Integer sixteenths keep phases continuous across 256 m origin shifts and 4096 m wind wrap.
fn windFacets(xz: vec2<f32>, fp: f32, warp: vec4<f32>, swell: vec3<f32>, wind: WindWater, still: f32) -> Facets {
    let base = xz * 0.0625f;
    let blown = unnamed.uWindTravel * 0.0625f;
    let turn0 = mat2x2<f32>(vec2<f32>(0.5f, 0.125f), vec2<f32>(-0.125f, 0.5f));
    let turn1 = mat2x2<f32>(vec2<f32>(0.9375f, -0.25f), vec2<f32>(0.25f, 0.9375f));
    let turn2 = mat2x2<f32>(vec2<f32>(0.875f, 0.625f), vec2<f32>(-0.625f, 0.875f));
    let turn3 = mat2x2<f32>(vec2<f32>(1.8125f, -0.75f), vec2<f32>(0.75f, 1.8125f));
    let turn4 = mat2x2<f32>(vec2<f32>(2.8125f, 1.1875f), vec2<f32>(-1.1875f, 2.8125f));
    let d0 = sampleWaveDetail(turn0 * (base - blown * 0.1875f + warp.xy * 0.055f - swell.xz * 0.035f) + vec2<f32>(0.13f, 0.41f));
    let d1 = sampleWaveDetail(turn1 * (base - blown * 0.25f + warp.xy * 0.048f - swell.xz * 0.04f) + vec2<f32>(0.37f, 0.19f));
    let d2 = sampleWaveDetail(turn2 * (base - blown * 0.1875f + warp.zw * 0.052f) + vec2<f32>(0.61f, 0.29f));
    var micro = vec2<f32>(0f);
    let microFade = 1f - smoothstep(0.045f, 0.42f, fp);
    if (microFade > 0.001f) {
        micro = transpose(turn3) * sampleWaveDetail(turn3 * (base - blown * 0.375f + warp.xy * 0.03f) + vec2<f32>(0.23f, 0.71f)).zw * 0.51f * microFade;
    }
    var ultra = vec2<f32>(0f);
    let ultraFade = 1f - smoothstep(0.015f, 0.14f, fp);
    if (ultraFade > 0.001f) {
        ultra = transpose(turn4) * sampleWaveDetail(turn4 * (base - blown * 0.4375f + warp.zw * 0.02f) + vec2<f32>(0.47f, 0.83f)).zw * 0.328f * ultraFade;
    }
    let medium = transpose(turn0) * d0.xy * 1.943f * 0.46f + transpose(turn1) * d1.xy * 1.031f * 0.48f + transpose(turn2) * d2.xy * 0.93f * 0.34f;
    var facet = transpose(turn1) * d1.zw * 1.031f * 0.52f + transpose(turn2) * d2.zw * 0.93f * 0.4f + micro * 0.5f + ultra * 0.44f;
    let strength = max(unnamed.uDaySea.y, unnamed.uGaleSea.x);
    let energy = wind.capillary * (1f - 0.42f * wind.beaten) * (1f - 0.85f * unnamed.uMirror);
    let lane = smoothstep(0.18f, 0.78f, wind.gust);
    let exposure = mix(0.44f, 1.18f, wind.packets) * (0.7f + 0.3f * wind.load);
    // Centimetre ripples need a breeze. They cover the water by about 3 m/s (strength .33) and are full above 4 m/s; below
    // 2 m/s the water between the wavelets is smooth and holds a whole piece of sky.
    let bristle = smoothstep(0.1f, 0.45f, strength);
    facet *= bristle;
    let fair = medium * (0.46f + 0.52f * exposure) + facet * (0.46f + 0.56f * wind.face) * (0.68f + 0.32f * lane);
    var gale = medium * 0.84f + facet * 0.8f;
    if (unnamed.uGaleSea.x > 0.001f) {
        // Wind-sheared capillary striations racing across steep storm wave faces.
        let across = vec2<f32>(-unnamed.uWindDir.y, unnamed.uWindDir.x);
        let sheared = unnamed.uWindDir * dot(facet, unnamed.uWindDir) * 1.38f + across * dot(facet, across) * 0.72f;
        gale = mix(gale, medium * 0.82f + sheared * 0.88f, vec2(unnamed.uGaleSea.x * 0.65f));
    }
    var slope = mix(fair, gale, vec2(unnamed.uGaleSea.x));
    slope = slope * inverseSqrt(1f + 0.65f * dot(slope, slope));
    // Weather and light vary continuously. The same moving facets survive
    // dawn and dusk; wind, shelter and the mirror sea control their strength.
    let nightAmp = energy * (0.16f + 0.64f * unnamed.uDaySea.y) * (1f - 0.85f * still);
    let dayAmp = wind.skin * (1f - 0.42f * wind.beaten) * mix(0.4f, 1.06f, unnamed.uDaySea.y) * (0.55f + 0.45f * wind.moving);
    let galeAmp = (1f - 0.46f * wind.beaten) * (0.68f + 0.32f * smoothstep(-0.16f, 0.26f, dot(swell.xz, unnamed.uWindDir)));
    slope *= mix(mix(nightAmp, dayAmp, unnamed.uDaySea.x), galeAmp, unnamed.uGaleSea.x);
    return Facets(slope, facet, d1.zw, 0.016f * smoothstep(0.035f, 0.38f, fp) * energy * strength, lane, bristle);
}

// ---- the sky on the water ----

// One point of the surface as the eye meets it.
struct Skin {
    // Toward the eye, how far it is, and the width of a pixel here in metres.
    eye: vec3<f32>,
    range: f32,
    pixel: f32,
    // Above the still sea.
    height: f32,
    // Normals: of the waves, with every ripple, of the face that mirrors, and of the metre waves.
    swell: vec3<f32>,
    face: vec3<f32>,
    mirror: vec3<f32>,
    broad: vec3<f32>,
    // Of the slopes too fine for this pixel.
    variance: f32,
    // Where the wind's ripples are drawn one by one.
    resolved: f32,
    bristle: f32,
    slick: f32,
    evening: f32,
}

struct Mirrored {
    ray: vec3<f32>,
    // The turn of the ray from a pixel to the next.
    dx: vec3<f32>,
    dy: vec3<f32>,
    // The sky or the next wave as seen in this one, and that next wave alone.
    light: vec3<f32>,
    trough: vec3<f32>,
    // The share of the sky; that of the water inside the next wave, still to be added.
    sky: f32,
    water: f32,
    trail: f32,
    // Where the ray clears the waves in between, and how near those are drawn one by one.
    horizon: f32,
    crests: f32,
    // The warm band about a low sun.
    lowSun: f32,
    nearSun: f32,
    warm: f32,
    toSun: f32,
}

fn sunBearing() -> vec2<f32> {
    return unnamed.uSunDir.xz / vec2(max(0.001f, length(unnamed.uSunDir.xz)));
}

fn mirrorSky(p: Skin, wind: WindWater) -> Mirrored {
    let R = reflect(-p.eye, p.mirror);
    let dx = dpdx(R);
    let dy = dpdy(R);
    let skySpread = sqrt(0.030625f + 1.7f * p.variance);
    var openSky = smoothstep(0.015f - skySpread, 0.015f + skySpread, R.y);
    // In a trough the water ahead occludes the lower sky and also the lower
    // part of the distant coast. A sloping facet can see above the next crest.
    let crestAngle = clamp(-dot(p.swell.xz, R.xz) * 0.32f + (0.29f - p.height / (unnamed.uWaveH + 0.06f)) * 0.027f, 0.003f, 0.13f);
    // At the horizon, a distribution of short slopes reflects a mixture of
    // adjacent waves and sky. A hard sky/water cut produces silver flat spots.
    let windCover = unnamed.uDaySea.x * unnamed.uDaySea.y;
    let unresolved = smoothstep(0.1f, 0.6f, p.pixel);
    let slopeSpread = 0.025f + (0.144f + 0.026f * unresolved) * windCover;
    let horizonSpread = sqrt(slopeSpread * slopeSpread + 1.7f * p.variance + 0.25f * unresolved * (dx.y * dx.y + dy.y * dy.y));
    // Metre-scale wind waves can hide distant sky behind a local shoulder.
    // Their analytic slopes are visible well past the finest capillary glints.
    let crestRay = mix(R.y, reflect(-p.eye, p.broad).y, 0.5f * windCover * unresolved);
    let horizon = smoothstep(crestAngle - horizonSpread, crestAngle + 0.038f + horizonSpread, crestRay);
    let crests = 1f - smoothstep(130f, 650f, p.range);
    openSky = mix(openSky, horizon, unnamed.uDaySea.x * 0.78f * crests);
    let uv = vec2<f32>(atan2(R.x, R.z) / 6.2831855f + 0.5f, asin(clamp(R.y, 0f, 1f)) / 1.5707963f);
    // When fine spectral facets are resolved up close, keep the sky probe crisp so
    // water reflects sharp clouds and sky gradients like wet liquid instead of frosted plastic.
    let blurred = smoothstep(0.035f, 0.48f, p.pixel);
    var lobe = mix(mix(0.25f, 2.6f, p.bristle * (1f - unnamed.uMirror)) + unnamed.uRough * 4.5f, 0.55f + min(p.pixel * 0.75f, 1.25f), unnamed.uGaleSea.y);
    lobe = mix(lobe, mix(0.42f, 1.35f, blurred) + unnamed.uDaySea.y * mix(0.85f, 1.85f, blurred) + min(p.pixel * 0.45f, 1.6f), unnamed.uDaySea.x);
    lobe = mix(lobe, mix(0.28f, 0.85f, blurred) + 0.95f * wind.packets + min(p.pixel * 0.78f, 2.4f), p.resolved);
    lobe = mix(lobe, 0.2f + min(p.pixel * 0.58f, 1.75f), p.slick);
    // Filter the solid angle subtended by this water pixel. Differentiate
    // the ray rather than the wrapped longitude at the probe's meridian.
    let level = max(0.035f, length(R.xz));
    let azimuth = vec2<f32>(R.z, -R.x) / vec2(level * level);
    let texels = vec2<f32>(vec2<i32>(textureDimensions(uSkyReflection_image, 0i))) * vec2<f32>(0.15915494f, 0.63661975f);
    let across = texels * vec2<f32>(dot(azimuth, dx.xz), dx.y / level);
    let along = texels * vec2<f32>(dot(azimuth, dy.xz), dy.y / level);
    lobe = max(lobe, log2(max(1f, max(length(across), length(along)))));
    var sky = skyRadianceAt(uv, lobe);
    // Around sunrise and sunset only facets returning the lit part of the
    // horizon acquire its warm radiance. Swell faces below that band stay cool.
    let bearing = sunBearing();
    let lowSun = (1f - smoothstep(0.13f, 0.37f, unnamed.uSunDir.y)) * unnamed.uDaySea.x * (1f - unnamed.uDaySea.z);
    let warmBand = smoothstep(0.1f, 0.9f, dot(R.xz, bearing)) * exp2(-5.5f * abs(R.y - unnamed.uSunDir.y));
    // Only a small angular neighbourhood of the solar horizon can feed a
    // golden facet. Preserve gaps in the reflected clouds and islands.
    let toSun = clamp(0.5f + 0.5f * dot(R.xz, bearing), 0f, 1f);
    let horizonLight = mix(unnamed.uHorAnti, unnamed.uHorizon, vec3(pow(toSun, 1.6f)));
    let nearSun = pow(toSun, 8f) * exp2(-11f * abs(R.y - unnamed.uSunDir.y));
    sky = mix(sky, max(sky, horizonLight * 0.85f), vec3(lowSun * nearSun * 0.4f));
    // A facet turned below the horizon looks at another wave. That wave shows what this one does: the sky it mirrors,
    // more of it the flatter the ray comes in, and for the rest the water inside it, which is added once it is known.
    let secondGlance = sqrt(R.y*R.y + .012f + .03f*windCover + p.variance);
    let secondShare = .02f + .98f*pow(1f - min(1f, secondGlance), 5f);
    let trough = secondShare*skyRadianceAt(vec2(uv.x, asin(min(1f, secondGlance))/1.5707963f), max(3.6f, lobe));
    if (p.evening > 0.001f) {
        let warm = pow(toSun, 2.8f) * exp2(-3.9f * abs(R.y - unnamed.uSunDir.y));
        let twilight = mix(vec3<f32>(0.87f, 0.78f, 1.2f), vec3<f32>(1.27f, 1.01f, 0.7f), vec3(warm));
        sky = sky * mix(vec3<f32>(1f, 1f, 1f), twilight, vec3(p.evening));
    }
    let catspaw = smoothstep(0.08f, 0.68f, 2f * wind.gust - 1f);
    openSky = openSky * (1f - 0.28f * catspaw * (1f - smoothstep(0.08f, 0.43f, p.eye.y)) * (1f - 0.7f * unnamed.uRain));
    return Mirrored(R, dx, dy, mix(trough, sky, vec3(openSky)), trough, openSky, (1f - secondShare)*(1f - openSky), 1f - secondShare,
        horizon, crests, lowSun, nearSun, warmBand, toSun);
}

// The mirrored coast in this face, premultiplied, and the depth of that ray in the mirror's view. toShip: metres from the hull.
struct Coast {
    light: vec4<f32>,
    depth: f32,
}

fn mirrorCoast(p: Skin, sky: Mirrored, toShip: f32) -> Coast {
    // Project the outgoing ray into the mirrored scene. Near the hull its
    // finite distance limits parallax. Distant silhouettes follow the wave slope.
    let flatRay = reflect(-p.eye, vec3<f32>(0f, 1f, 0f));
    // Windless long swell changes the reflected direction twice per cycle;
    // calm water can still split a headland's reflection into moving strips.
    let far = smoothstep(7f, 65f, toShip);
    let nightRay = mix(flatRay, sky.ray, vec3(mix(0.28f, 0.78f, smoothstep(5f, 85f, toShip))));
    // R already includes the long swell. Counting it again would stretch
    // the shoreline into dark parallel bands beneath the island.
    let dayRay = mix(flatRay, sky.ray, vec3(mix(0.5f, 0.92f, far)));
    let clip = unnamed.uReflectionVP * vec4<f32>(mix(nightRay, dayRay, vec3(unnamed.uDaySea.x)), 0f);
    let uv = vec2(0.5f) + clip.xy * 0.5f / vec2(max(clip.w, 0.001f));
    let border = min(uv, vec2(1f) - uv);
    var inView = smoothstep(0f, 0.045f, min(border.x, border.y)) * step(0.001f, clip.w);
    // A pixel covers both lit water and land at a broken shoreline. Include
    // the optical width of unresolved wind facets when filtering its coverage.
    let size = mirrorSize();
    // Centimetre ripples too fine for the maps above turn the ray too, each way by twice their slope.
    let radius = sqrt(0.0576f * p.variance + unnamed.uFineTurn) * size.y / max(0.27f, clip.w);
    let turned = max(length(dpdx(uv) * size), length(dpdy(uv) * size));
    let lod = log2(max(1f, sqrt(radius * radius + turned * turned))) + unnamed.uMirrorBlur.x;
    // In calm water the coast stays crisp on the upward-facing part of
    // a swell; its leeward shoulder reflects the sky above the shoreline.
    let window = smoothstep(-0.048f, 0.039f, dot(p.swell.xz, sky.ray.xz) + 0.024f) + 0.19f;
    inView = inView * mix(1f, sky.horizon * mix(1f, min(1f, window), (1f - unnamed.uDaySea.y) * far), unnamed.uDaySea.x * far * 0.94f * sky.crests);
    return Coast(textureSampleLevel(uSceneReflection_image, uSceneReflection_sampler, uv, max(0f, lod - unnamed.uMirrorBlur.y)) * inView, clip.w);
}

// Blur is measured in texels of the full-size mirror, whichever target was drawn.
fn mirrorSize() -> vec2<f32> {
    return vec2<f32>(vec2<i32>(textureDimensions(uSceneReflection_image, 0i))) * exp2(unnamed.uMirrorBlur.y);
}

// share: how much of the light comes off the surface. facing: the cosine it was found for. seen: the part no wave in between
// hides. bounced: the part of it that comes from the next wave instead of the sky.
struct Fresnel {
    share: f32,
    facing: f32,
    seen: f32,
    bounced: f32,
}

// cover: how much of the mirrored light is a coast or a ship.
fn surfaceShare(p: Skin, sky: Mirrored, cover: f32) -> Fresnel {
    let turned = dot(p.mirror, p.eye);
    let facing = mix(clamp(turned * 0.78f + max(p.eye.y, 0f) * 0.22f, 0f, 1f), clamp(turned, 0f, 1f), p.resolved * 0.92f);
    let share = 0.022f + 0.94f * pow(1f - facing, 5f);
    var broad = dot(p.broad, p.eye);
    let variance = 0.012f + 0.022f * unnamed.uDaySea.y;
    let change = clamp(vec2<f32>(dpdx(broad), dpdy(broad)), vec2<f32>(-0.5f, -0.5f), vec2<f32>(0.5f, 0.5f));
    let angular = dot(change, change) / 12f + (1f - p.eye.y * p.eye.y) * (p.variance + 0.24f * variance);
    let positive = 0.5f * (broad + sqrt(broad * broad + 0.637f * angular));
    // Only a broad sky source illuminates the next face from many directions.
    // A reflected coast or the solar disc keeps its single-bounce shadow.
    let broadSky = (1f - smoothstep(0.015f, 0.45f, cover)) * (1f - sky.lowSun * sky.toSun * sky.toSun);
    broad = clamp(mix(max(broad, 0f), positive, broadSky), 0.002f, 1f);
    let masking = 2f * broad / (broad + sqrt(broad * broad + variance * (1f - broad * broad)));
    let blocked = (1f - masking) * unnamed.uDaySea.x * unnamed.uDaySea.y * sky.crests;
    let bounced = 0.72f * broadSky * blocked;
    let seen = 1f - blocked + bounced;
    return Fresnel(mix(share, 0.75f * share, clamp(unnamed.uRough * 2f, 0f, 1f)), facing, seen, bounced / max(seen, 0.001f));
}

// ---- the light inside the water ----

// Light reaches the inside of the water from the sky overhead and from the sun, as far as it stands above the horizon.
// The bright band round the horizon comes in too flat: it glances off. So at sunset the sky still shines on the
// surface and the water beneath it has gone dark. At noon this equals uAmbTop.
fn lightInside() -> vec3<f32> {
    return mix((.88f*unnamed.uZenith + .12f*unnamed.uHorizon + unnamed.uSunCol*(.35f*max(0f, unnamed.uSunDir.y)))*vec3(.38f, .55f, .67f),
        unnamed.uAmbTop, unnamed.uNight);
}

struct Depths {
    colour: vec3<f32>,
    // 0 in a trough, 1 on a high thin shoulder.
    crest: f32,
    // How far the sun shines into this slope.
    sun: f32,
    // The light of the cloud ceiling that comes back out of the slopes.
    diffuse: vec3<f32>,
}

// inside: lightInside, less what a hull hides.
fn deepWater(p: Skin, wind: WindWater, inside: vec3<f32>, sunlight: vec3<f32>, moonlight: vec3<f32>) -> Depths {
    // A thin breaking shoulder transmits the diffuse horizon through green
    // water; deeper troughs see less of it. This remains lit under rain clouds.
    let crest = smoothstep(-0.48f, 0.72f, p.height / (unnamed.uWaveH + 0.08f) - 0.35f * dot(p.swell.xz, unnamed.uWindDir));
    let litSlope = smoothstep(-0.32f, 0.43f, dot(p.face.xz, sunBearing()));
    var diffuse = inside * vec3<f32>(0.62f, 1.0f, 0.72f) * (0.14f + 0.4f * crest) * (0.76f + 0.57f * litSlope);
    // A sloping wave receives light from a different part of the cloud ceiling
    // than its neighbour. The wide probe lobe represents diffuse transmission;
    // direct specular reflection keeps its own, much narrower lobe.
    let deckLight = max(unnamed.uGaleSea.x, unnamed.uDaySea.z * unnamed.uDaySea.y) * (1f - smoothstep(0.63f, 0.92f, unnamed.uSkyFog));
    var deck = vec3<f32>(0f);
    if (deckLight > 0.001f) {
        let toward = normalize(vec3<f32>(p.swell.x * 0.94f + unnamed.uWindDir.x * 0.13f, 0.34f, p.swell.z * 0.94f + unnamed.uWindDir.y * 0.13f));
        deck = skyRadianceAt(vec2<f32>(atan2(toward.x, toward.z) / 6.2831855f + 0.5f, asin(clamp(toward.y, 0f, 1f)) / 1.5707963f), 5.2f);
        diffuse = mix(diffuse, (unnamed.uAmbTop * 0.36f + deck * 0.78f) * vec3<f32>(0.34f, 0.64f, 0.61f) * (0.21f + 0.58f * crest), vec3(deckLight * 0.72f));
    }
    diffuse *= .31f+.24f*litSlope;
    // What comes back out has wandered through metres of water: it knows the slope of the swell, not of a ripple.
    let sun = max(0f, mix(unnamed.uSunDir.y, dot(p.swell, unnamed.uSunDir), .35f));
    let still = unnamed.uWaterCol * (inside * 0.74f + sunlight * sun * 0.29f + moonlight * 0.15f) * (1f - 0.6f * unnamed.uMirror);
    // The sun penetrates a few metres below these slopes. Warm turquoise
    // survives at shoals; in deep water absorption leaves a cooler blue-green.
    // Subtle micro-slope hemisphere relief and trough-to-crest optical absorption depth.
    var deep = unnamed.uWaterCol * (inside * 0.65f * (0.82f + 0.18f * p.face.y) * mix(0.84f, 1.1f, crest) + sunlight * (0.085f + 0.065f * wind.moving) * sun);
    deep = mix(deep, vec3(dot(deep, vec3<f32>(0.21f, 0.72f, 0.07f))), vec3(0.12f + 0.22f * unnamed.uDaySea.z));
    deep = deep * vec3<f32>(0.88f, 0.82f, 0.64f);
    deep = deep + inside * mix(vec3<f32>(0.024f, 0.02f, 0.012f), vec3<f32>(0.082f, 0.148f, 0.118f), vec3(unnamed.uDaySea.z));
    if (deckLight > 0.001f) {
        var filtered = deck * mix(vec3<f32>(0.145f, 0.255f, 0.235f), vec3<f32>(0.012f, 0.048f, 0.06f), vec3(1f - crest));
        filtered = filtered + unnamed.uAmbTop * vec3<f32>(0.042f, 0.118f, 0.105f) * smoothstep(0.5f, 0.94f, crest);
        deep = mix(deep, unnamed.uWaterCol * inside * 0.42f + filtered, vec3(0.66f * unnamed.uDaySea.x * unnamed.uDaySea.z * deckLight));
    }
    return Depths(mix(still, deep, vec3(unnamed.uDaySea.x)) + diffuse * unnamed.uGaleSea.x, crest, sun, diffuse);
}

// Clear water shows more blue, and green in its sunlit crests.
fn clearWater(body: vec3<f32>, clear: f32, p: Skin, depths: Depths, inside: vec3<f32>, sunlight: vec3<f32>) -> vec3<f32> {
    let crest = clamp(p.height / (unnamed.uWaveH + 0.05f) * 0.6f + 0.35f, 0f, 1f);
    let path = mix(8.8f, 2.5f, crest) * mix(1.15f, 0.76f, clamp(dot(p.face, unnamed.uSunDir), 0f, 1f));
    let blue = inside * vec3<f32>(0.011f, 0.122f, 0.238f)
        + sunlight * exp(vec3<f32>(0.53f, 0.17f, 0.084f) * -path) * vec3<f32>(0.012f, 0.25f, 0.16f) * (0.64f * depths.sun);
    return mix(body, blue, vec3(0.88f * clear));
}

fn clearGlow(glow: vec3<f32>, clear: f32) -> vec3<f32> {
    return mix(glow, glow * vec3<f32>(0.29f, 1.16f, 1.15f), vec3(clear));
}

// How far a crest is the thin, steep lip that transmits the sun: its face has to stand up towards the eye.
// A broad back, however high, has too much water under it.
fn crestThin(crest: f32, fold: f32, swell: vec3<f32>, eye: vec3<f32>) -> f32 {
    return smoothstep(.58f,.94f,crest)*smoothstep(.08f,.32f,1f-fold)
        *smoothstep(.16f,.5f,dot(swell.xz,eye.xz)/max(.05f,length(eye.xz)));
}

// What comes through thin water: lip as above, wall the share of the light that a sheet standing up lets by.
// The diffuse blue of the water below it comes from sky and depth.
fn thinGlow(eye: vec3<f32>, sunlight: vec3<f32>, inside: vec3<f32>, lip: f32, wall: f32) -> vec3<f32> {
    let against = smoothstep(.25f,.93f,-dot(eye,unnamed.uSunDir));
    return unnamed.uSSSCol*(sunlight*(against*lip + wall*(.12f*max(0f, unnamed.uSunDir.y) + .22f*against)) + inside*(.5f*wall));
}

// The bed as this pixel looks down on it through the water: how much of it shows, how clear the water above it is, metres
// the look and the light go through it, and the place it meets.
struct BedView {
    shown: f32,
    window: f32,
    path: f32,
    depth: f32,
    offset: vec2<f32>,
    place: vec2<f32>,
}

// place: metres from the centre of the coast, R its radius. bed: its height there. height: that of the water.
fn surveyedBed(survey: i32, place: vec2<f32>, R: f32, bed: f32, height: f32, eye: vec3<f32>, normal: vec3<f32>) -> BedView {
    let depth = max(0f, height - bed);
    let ray = refract(-eye, normal, 0.75f);
    // Longer paths absorb red and green light. The blue of deep water
    // is visible between the green sunlit shoulders, including in shade.
    var path = depth / max(0.36f, -ray.y);
    let hit = textureSampleLevel(uShoreSurvey_image, uShoreSurvey_sampler, (place + ray.xz * path) / vec2(3.4f * R) + vec2(0.5f), survey, 0f).x * 20f + -9f;
    path = path * clamp(depth / max(0.04f, depth + hit - bed), 0.52f, 1.75f);
    let window = 1f - smoothstep(6f, 8.95f, -bed);
    return BedView(exp(-path * 0.18f) * window, window, path, path * -ray.y, ray.xz * path, place + ray.xz * path);
}

// The stone or sand down there in the light that reaches it. share: how much of it comes back out, by colour.
// shine: what an unshaded bed sends up. rock: 1 on a surveyed coast. ground: the dry colour of a sandy shore's bed, and how
// far it is one. beam: what a hull leaves of the sun and the moon.
struct BedLight {
    colour: vec3<f32>,
    share: vec3<f32>,
    shine: f32,
}

// The sun's net where it falls on the bed, 1 in the mean. Cloud light comes from all over and casts none, nor does an inch
// of water, and silt and depth blur it away. The swell above gathers it here and spreads it there, so it comes in patches,
// and its meshes run from small to wide where two of them lie across each other.
fn netOnBed(foot: vec2<f32>, depth: f32, dx: vec2<f32>, dy: vec2<f32>, range: f32, fromDisc: f32) -> f32 {
    let strength = fromDisc*fromDisc*smoothstep(.05f, .6f, depth)*exp(-.24f*depth)*(1f - .7f*unnamed.uRain)
        *smoothstep(.08f, .5f, unnamed.uSunDir.y)*(1f - smoothstep(60f, 130f, range));
    if (strength < .004f) { return 1f; }
    let period = vec2<f32>(128f, 128f);
    let gathered = pnoise(0.11f*foot + 0.0625f*unnamed.uWindTravel, period);
    let wide = smoothstep(0.3f, 0.7f, pnoise(foot*0.17f + vec2(2.3f*gathered), period));
    let bent = foot + 1.3f*vec2<f32>(gathered, wide);
    let turned = mat2x2<f32>(vec2<f32>(0.6f, 0.8f), vec2<f32>(-0.8f, 0.6f));
    let net = mix(sunNet(bent, depth, dx, dy), sunNet(turned*bent, 1.7f*depth, turned*dx, turned*dy), wide);
    return mix(1f, net, strength*(0.18f + 0.82f*smoothstep(.28f, .72f, gathered)));
}

fn bedLight(bed: BedView, dx: vec2<f32>, dy: vec2<f32>, fp: f32, range: f32, rock: f32, ground: vec4<f32>, blockedSky: f32, open: vec2<f32>, beam: vec2<f32>, fromDisc: f32) -> BedLight {
    let period = vec2<f32>(128f, 128f);
    let L = unnamed.uSunDir;
    let bank = pnoise(bed.place * 0.063f, period);
    let sand = smoothstep(0.22f, 0.76f, 0.6f * bank + 0.4f * pnoise(bed.place * 0.14f + vec2(1.38f * bank), period));
    let light = dot(unnamed.uShallow, vec3<f32>(0.21f, 0.72f, 0.07f));
    let sandCol = vec3<f32>(1.65f, 1.32f, 0.86f) * light;
    let stoneCol = mix(vec3<f32>(0.44f, 0.55f, 0.48f) * light, vec3<f32>(0.94f, 0.91f, 0.72f) * light, vec3(bank));
    var substrate = mix(stoneCol, sandCol, vec3(sand * mix(0.94f, 0.4f, rock)));
    // Off the beach the swell has winnowed the sand paler and cleaner.
    let washed = mix(ground.xyz, max(ground.xyz, vec3<f32>(0.42f, 0.38f, 0.29f)), vec3(0.75f * smoothstep(0.25f, 1.6f, bed.depth)));
    substrate = mix(substrate, washed * vec3<f32>(0.53f, 0.485f, 0.41f) * (0.88f + 0.2f * bank), vec3(ground.w));
    let resolved = 1f - smoothstep(0.06f, 0.42f, fp);
    let gravel = pnoise((mat2x2<f32>(vec2<f32>(0.76f, 0.65f), vec2<f32>(-0.65f, 0.76f)) * bed.place + vec2(bank * 2.5f)) * 2.6f, period);
    substrate = substrate * (1f - 0.34f * resolved * (1f - 0.72f * sand) * (1f - ground.w) * smoothstep(0.46f, 0.8f, gravel));
    // Eelgrass grows in torn beds where the sand is never bared.
    let blades = pnoise(bed.place * 0.31f + vec2(1.7f * bank), period);
    let meadow = smoothstep(0.55f, 0.78f, 0.62f * pnoise(bed.place * 0.047f + vec2(3.7f), period) + 0.24f * blades + 0.14f * mix(0.5f, gravel, resolved) + 0.05f);
    substrate = mix(substrate, vec3<f32>(0.035f, 0.055f, 0.026f), vec3(0.8f * meadow * ground.w * smoothstep(1.3f, 2.8f, bed.depth)));
    var lit = unnamed.uAmbTop * (1f - blockedSky * 0.88f / (1f + bed.depth * bed.depth)) * 0.78f + unnamed.uMoonCol * open.y * beam.y * 0.14f;
    var openBed = lit;
    if (L.y > 0f) {
        let sunRay = refract(-L, vec3<f32>(0f, 1f, 0f), 0.75f);
        let sunPath = bed.depth / -sunRay.y;
        let sunLeft = exp(vec3<f32>(-0.42f, -0.146f, -0.105f) * sunPath);
        openBed += unnamed.uSunCol * open.x * L.y * sunLeft;
        let net = netOnBed(bed.place - sunRay.xz*sunPath, bed.depth, dx, dy, range, fromDisc);
        // Short sand ripples follow the shoreline. Only their lit slope shows;
        // unresolved ridges average out as the view looks along the surface.
        let ripple = sin(13f * length(bed.place) + 5.8f * bank + 2.7f * gravel);
        let slopeLight = 1f + 0.24f * sand * (1f - rock) * resolved * ripple * dot(bed.place / vec2(max(1f, length(bed.place))), -sunRay.xz);
        lit = lit + unnamed.uSunCol * open.x * beam.x * L.y * slopeLight * net * sunLeft;
    }
    // A gale stirs sand and bubbles through the shallows and hides most of the bed.
    let share = exp(vec3<f32>(-0.42f, -0.146f, -0.105f) * bed.path) * (0.9f * bed.window) * (1f - 0.8f * unnamed.uGaleSea.y);
    return BedLight(substrate * lit, share, dot(substrate * openBed * share, vec3<f32>(0.21f, 0.72f, 0.07f)));
}

// A still sea is painted with more of the sky than it mirrors, for deep water has little light of its own to show.
// A sunlit bed has: the more it sends up beside that sky, the nearer the water keeps to what its angle to the eye
// gives it. Once the sun is low the bed is dark, and the sky lies on the shallows as it does on the deep.
fn bedless(shine: f32) -> f32 {
    let painted = 0.3f * dot(0.5f * (unnamed.uZenith + unnamed.uHorizon), vec3<f32>(0.21f, 0.72f, 0.07f));
    return painted / max(0.0001f, painted + shine);
}

// The stirred shallows turn a milky grey-green.
fn stirred(body: vec3<f32>, amb: vec3<f32>, sunlight: vec3<f32>, shallow: f32) -> vec3<f32> {
    return mix(body, vec3<f32>(0.1f, 0.125f, 0.108f) * (amb * 0.8f + sunlight * 0.2f), vec3(0.55f * unnamed.uGaleSea.y * shallow));
}

// ---- the two together ----

// The water with the sky on it takes on the light of the hour. open: what clouds leave of the sun. foam and cover as elsewhere.
fn litSurface(colour: vec3<f32>, p: Skin, sky: Mirrored, wind: WindWater, crest: f32, share: f32, open: f32, foam: f32, cover: f32) -> vec3<f32> {
    let exposure = smoothstep(-0.24f, 0.26f, 0.36f * dot(p.swell.xz, sunBearing()) + 0.16f * p.height / (unnamed.uWaveH + 0.12f));
    let brokenSky = (0.65f + 0.42f * exposure) * mix(0.95f, 1f, sky.sky);
    let day = unnamed.uDaySea.x * (0.45f + 0.55f * unnamed.uDaySea.y) * (1f - smoothstep(160f, 600f, p.range));
    var col = colour * mix(vec3<f32>(1f, 1f, 1f), vec3<f32>(1f, 0.93f, 0.89f) * brokenSky, vec3(day * (1f - sky.lowSun)));
    col *= mix(1f, 0.82f + 0.24f * crest, wind.moving * (1f - foam) * sky.crests);
    let warm = sky.warm * (0.16f + 0.84f * sky.sky) * (0.32f + 0.68f * exposure);
    return col + unnamed.uGlowCol * sky.lowSun * warm * (0.06f + 0.37f * share) * (0.3f + 0.7f * sky.nearSun) * open * (1f - cover);
}

// The sun's own glitter (GGX), as a share of its light. still: glassy water. churned: froth beside a hull.
fn sunGlitter(p: Skin, wind: WindWater, still: f32, churned: f32) -> f32 {
    let L = unnamed.uSunDir;
    let N = p.face;
    var rough = clamp(.26f * churned + 0.035f + unnamed.uRough + p.pixel * 0.016f + min(p.range * 0.00004f, 0.065f), 0.02f, 0.5f);
    rough = mix(rough, max(0.047f, rough * 0.61f) + min(p.pixel * 0.02f, 0.036f), unnamed.uGaleSea.y * 0.86f);
    let dayRough = mix(0.046f, 0.111f, unnamed.uDaySea.y) * mix(0.78f, 1.25f, wind.gust) + 0.045f * unnamed.uDaySea.z + min(p.pixel * 0.026f, 0.07f);
    rough = mix(mix(rough, dayRough, unnamed.uDaySea.x), 0.032f + min(p.pixel * 0.027f, 0.055f), still);
    // Average unresolved normal slopes over the actual pixel instead of clipping
    // individual bright points as a band of swell recedes into the horizon.
    let material = rough * rough;
    let filtered = pixelVariance(waterSlope(N)) + 0.31f * p.variance;
    let a2_ = material + filtered;
    var H = L + p.eye;
    H = H * inverseSqrt(max(0.0000001f, dot(H, H)));
    let NH = clamp(dot(N, H), 0f, 1f);
    var denom = 1f - NH * NH + a2_ * NH * NH;
    let sunlitWind = p.resolved * smoothstep(0f, 0.035f, L.y);
    if (sunlitWind > 0.001f) {
        let wind3 = vec3<f32>(unnamed.uWindDir.x, 0f, unnamed.uWindDir.y);
        let along = wind3 - N * dot(wind3, N);
        let hx = dot(H, along) * inverseSqrt(max(0.001f, dot(along, along)));
        let stretch = 1f + sunlitWind * (0.32f + 0.64f * wind.packets) * (0.65f + 0.35f * wind.face);
        let s2_ = stretch * stretch;
        denom = hx * hx / s2_ + max(0f, 1f - NH * NH - hx * hx) * s2_ + a2_ * NH * NH;
    }
    let D = a2_ / (3.14159f * max(denom * denom, 0.00000001f));
    // The brightest facets are smoother, but occupy the same pixel footprint.
    let a2Glint = max(material * 0.14f, 0.00022f) + filtered;
    let glintDenom = 1f - NH * NH + a2Glint * NH * NH;
    let glint = a2Glint / (3.14159f * max(glintDenom * glintDenom, 0.00000001f));
    let total = mix(D, D * 0.68f + glint * 0.38f, (1f - smoothstep(0.08f, 0.78f, p.pixel)) * (1f - 0.55f * unnamed.uDaySea.z));
    let fresnel = 0.02f + 0.98f * pow(1f - max(dot(H, p.eye), 0f), 5f);
    return total * fresnel * 0.14f * smoothstep(-0.02f, 0.06f, L.y) * smoothstep(-0.04f, 0.09f, dot(N, L));
}

// A slick mirrors more of the sky than ruffled water.
fn slickShare(share: f32, fresnel: Fresnel, glass: f32, evening: f32, unlit: f32) -> f32 {
    return mix(share, max(share, 0.1f + 0.82f * pow(1f - fresnel.facing, 1.55f)), max(glass * 0.97f, evening * 0.87f) * unlit);
}

// Diffuse sky return on the slopes visible beside the hull, even in
// the moon's shadow. Sea water returns a few per cent of it. Most comes off
// the rippled faces: an even glow over a crest reads as a bank of snow.
fn nightReturn(face: vec3<f32>, crest: f32, fromShip: f32) -> vec3<f32> {
    return unnamed.uAmbTop * unnamed.uNight * (0.012f + 0.05f * crest * crest + 0.2f * max(0f, dot(face.xz, unnamed.uWindDir)))
        * (1f - smoothstep(28f, 125f, fromShip));
}

// A facet sends the moon toward the eye when its slope matches the
// half-vector. Group unresolved slopes by pixel footprint at the horizon.
fn moonGlitter(p: Skin, facets: Facets) -> f32 {
    let halfway = p.eye + unnamed.uMoonDir;
    let middle = halfway * inverseSqrt(max(0.0000001f, dot(halfway, halfway)));
    let rippled = smoothstep(0.001f, 0.018f, unnamed.uRough) * (1f - unnamed.uGaleSea.x);
    let off = waterSlope(p.face) - facets.facet * (0.58f * 0.48f * rippled) - middle.xz / vec2(max(middle.y, 0.06f));
    let width = 0.028f + 0.27f * unnamed.uRough + min(p.pixel * 0.021f, 0.047f);
    // Partial derivatives supply the projected pixel ellipse. A row of distant
    // waves can cover many more metres in depth than across its crest.
    let ddx = clamp(dpdx(off), vec2<f32>(-0.45f, -0.45f), vec2<f32>(0.45f, 0.45f));
    let ddy = clamp(dpdy(off), vec2<f32>(-0.45f, -0.45f), vec2<f32>(0.45f, 0.45f));
    let spread = vec2(width * width) + (ddx * ddx + ddy * ddy) * 0.083333f;
    let mixed = (ddx.x * ddx.y + ddy.x * ddy.y) * 0.083333f;
    let det = max(spread.x * spread.y - mixed * mixed, 0.00000001f);
    let ellipse = vec2<f32>(spread.y * off.x - mixed * off.y, spread.x * off.y - mixed * off.x);
    let facet = exp(-0.5f * dot(off, ellipse) / det) * inverseSqrt(det);
    let scatter = 4f * width * width + pixelVariance(waterSlope(p.face)) + 0.0024f;
    let glints = 0.82f * facet + 0.18f * exp(-0.5f * dot(off, off) / scatter) / scatter;
    let share = 0.021f + 0.979f * pow(1f - clamp(dot(p.eye, middle), 0f, 1f), 5f);
    return 0.046f * glints * share * smoothstep(-0.012f, 0.085f, dot(p.face, unnamed.uMoonDir));
}

fn waterSlope(N: vec3<f32>) -> vec2<f32> {
    return N.xz / vec2(max(N.y, 0.25f));
}

fn pixelVariance(slope: vec2<f32>) -> f32 {
    let x = clamp(dpdx(slope), vec2<f32>(-0.35f, -0.35f), vec2<f32>(0.35f, 0.35f));
    let y = clamp(dpdy(slope), vec2<f32>(-0.35f, -0.35f), vec2<f32>(0.35f, 0.35f));
    return (dot(x, x) + dot(y, y)) * 0.041667f;
}

// ---- white water ----

// Wet bubbles scatter the broad patch of sky above the crest, even when
// the direct beam is blocked. They lose that fill as cloud light fades at dusk.
fn crestSky(amb: vec3<f32>) -> vec3<f32> {
    return max(amb, unnamed.uHorizon * 0.56f + unnamed.uZenith * 0.3f);
}

// White water on the sea, lit as it lies: base is what falls on any of it, film the share left by the rock and shore that on a
// beach. Only crests breaking on rock or beach catch the extra low-angle light of the night.
fn filmLight(base: vec3<f32>, film: f32, shore: f32, shade: f32, crestLight: vec3<f32>, moonlight: vec3<f32>) -> vec3<f32> {
    return (base + crestLight * (1.1f * film + 0.9f * sqrt(shore))) * mix(1f, shade, sqrt(film))
        + (unnamed.uNight * sqrt(max(film, shore))) * (moonlight*2.8f + crestLight*3.2f);
}

// In a gale the foam of a crest stands brighter than the rest, the more of it spills. rim: what of the sky it sees.
fn galeFoam(light: vec3<f32>, rim: f32, spilling: f32) -> vec3<f32> {
    return light * mix(1f, rim * (1.05f + 0.58f * spilling), unnamed.uGaleSea.x);
}

// Diffuse light in a squall comes from a low ceiling, and no foam is brighter than that. broken: the share of it that the
// foam returns.
fn underCeiling(light: vec3<f32>, broken: f32) -> vec3<f32> {
    return mix(light, min(light, max(unnamed.uFogCol, unnamed.uHorizon) * broken), unnamed.uCombSea.x);
}

// Foam laid over the water: thick crests catch the sun, thin draining lace lets the water through. grain: foamTex. lit: the
// cosine to the sun.
fn laced(water: vec3<f32>, body: vec3<f32>, light: vec3<f32>, foam: f32, grain: f32, lit: f32) -> vec3<f32> {
    let thin = mix(body, light * 0.74f, vec3(0.58f));
    let thick = light * (0.86f + 0.26f * grain + 0.1f * clamp(lit, 0f, 1f));
    return mix(water, mix(thin, thick, vec3(smoothstep(0.08f, 0.78f, foam))) * 0.94f, vec3(foam));
}

// Froth is lit as the rough solid it is: by the sky above each lump and by the sun where no lump stands before it.
// hollow: how open it lies, from the depth between the lumps. shade: what they leave of the sun. heap: how thick it is.
fn brokenLight(face: vec3<f32>, hollow: f32, shade: f32, heap: f32, crestLight: vec3<f32>, sunlight: vec3<f32>, moonlight: vec3<f32>) -> vec3<f32> {
    let L = unnamed.uSunDir;
    let storm = unnamed.uCombSea.x;
    // Light wanders through froth and comes out from the whole sky at once, nearly without colour. Under a storm's
    // low ceiling it keeps about half of that ceiling's.
    let pale = mix(crestLight, vec3(dot(crestLight, vec3(.21f, .72f, .07f))), .65f - .23f*storm)*(1f + .7f*storm);
    // Some of the sun's own light wanders into the hollows too.
    var froth = (pale*(.3f + .3f*face.y) + sunlight*.04f)*hollow + sunlight*(.34f*shade*(.35f + .65f*hollow)*clamp(.1f + .9f*dot(face, L), 0f, 1f))
        + moonlight*(.1f + .3f*shade*max(0f, dot(face, L)));
    let ceiling = max(unnamed.uFogCol,unnamed.uHorizon);
    let roof = mix(ceiling, vec3(.95f, 1f, 1.06f)*dot(ceiling, vec3(.21f, .72f, .07f)), .38f);
    froth = mix(froth, min(froth, roof*(.36f + .64f*face.y*face.y*hollow)*(.9f + .2f*heap)), storm);
    let dusk = duskShare();
    return duskless(froth, dusk)*(1f - .32f*dusk);
}

fn duskShare() -> f32 {
    return 1f - smoothstep(-0.15f, 0.01f, unnamed.uSunDir.y);
}

// At night diffuse sky fill is nearly neutral.
fn duskless(colour: vec3<f32>, dusk: f32) -> vec3<f32> {
    return mix(colour, vec3(dot(colour, vec3(0.21f, 0.72f, 0.07f))), dusk * 0.76f);
}

// ---- the air in front ----

// The air between the eye and the water is the air in front of a far island (island.frag's aerial perspective), and
// it shines with the sky that stands just above the horizon there, cloud, fog and snow included. The last stretch
// closes fully, where the drawn sea ends.
fn horizonAir(eye: vec3<f32>) -> vec3<f32> {
    return skyRadianceAt(vec2(atan2(-eye.x, -eye.z)/6.2831855f + .5f, .012f/1.5707963f), 1f);
}
fn airLeft(range: f32) -> f32 {
    return exp(-range*(.00012f + unnamed.uFogDen))*(1f - smoothstep(1500f, 14000f, range));
}

// ---- the film a sea leaves by the rock ----

struct RockFilm {
    foam: f32,
    // The slope a shoaling crest adds as it leans toward its bank.
    lean: vec2<f32>,
}

// survey: the coast's survey at this place (height of the bed, metres from the rock, bearing). place: metres from the
// coast's centre. crossing: the place itself, for the second swell. parcel, swell: vXZ and vShoreSwell of the sea there.
fn rockFilm(survey: vec4<f32>, place: vec2<f32>, crossing: vec2<f32>, height: f32, parcel: vec2<f32>, swell: vec4<f32>, warp: vec2<f32>,
    dx: vec2<f32>, dy: vec2<f32>, fp: f32) -> RockFilm {
    // Each incoming swell breaks once, where the bed rises to meet it, and runs in with the phase the shoals
    // have given it. The bore on the ledge takes over from it at the waterline (rockSwash in island.frag).
    let bed = survey.x * 20f + -9f;
    // The survey measures from the rock at mean level: the tide carries the water's edge up or down its slope.
    let d = (survey.y - 0.5f) * 80f + 2.2f * unnamed.uTide;
    let run = clamp(unnamed.uWaveH, 0.08f, 4f);
    let width = 5.6f + 3.4f * run;
    if (abs(d) >= 3f * width) { return RockFilm(0f, vec2(0f)); }
    let bearing = survey.zw * 2f - vec2(1f);
    let seaward = bearing / vec2(max(length(bearing), 0.01f));
    // The share of the sea that still runs here: none is left behind the rock, and the lee hardly stirs.
    let facing = swell.w;
    let phase = unnamed.uW[0i].z * dot(unnamed.uW[0i].xy, parcel) + unnamed.uW2_[0i].z + swell.x;
    let second = unnamed.uW[1i].z * dot(unnamed.uW[1i].xy, crossing) + unnamed.uW2_[1i].z;
    let fissures = pnoise((place + warp * 0.91f) * 0.1875f, vec2<f32>(64f, 64f));
    let cove = pnoise(place * 0.0625f, vec2<f32>(64f, 64f));
    // Seconds since the crest came by (it stands where the phase is a quarter turn), and how far it has run on:
    // over a shoal it goes no faster than the depth lets it, so the foam it sheds lies close behind.
    let omega = sqrt(9.81f * unnamed.uW[0i].z);
    let ragged = 0.012f * sin(second) + 0.03f * (cove - 0.5f) + 0.012f * (fissures - 0.5f);
    let turns = 0.27f - phase * 0.15915494f - ragged;
    let since = fract(turns) * 6.2831853f / omega;
    let behind = since * min(omega / unnamed.uW[0i].z, sqrt(9.81f * max(0.55f, unnamed.uTide - bed)));
    // Slow bends draw the film aside, and its finer cells lie askew to the coarser ones: seen from above neither makes rows.
    let bent = place + 1.3f * sin(place.yx * vec2<f32>(0.29f, 0.23f) + 1.7f * sin(place * vec2<f32>(0.11f, 0.17f)));
    let uv = (bent + seaward * (0.35f * since) + warp * 0.75f) * 0.25f;
    let askew = mat2x2<f32>(0.8f, 0.6f, -0.6f, 0.8f);
    let broad = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, uv, dx * 0.25f, dy * 0.25f);
    let pockets = smoothstep(0.25f, 0.74f, 0.45f * cove + 0.33f * fissures + 0.22f * broad.w);
    let web = clamp(0.94f * broad.z + 0.43f * broad.w, 0f, 1f);
    let sea = smoothstep(0.35f, 1.5f, 2f * unnamed.uWaveH);
    let arrival = clamp(1f + swell.y, 0.2f, 1.35f);
    let seen = smoothstep(0.045f, 0.43f, run) * (1f - smoothstep(16f, 54f, fp));
    // The wave itself stands on this sea as a shape of its own (shore-breaker.vert.wgsl) and goes over where
    // ShoreBreakers finds the water too shallow for it; here is what it leaves. In the last few metres the
    // backwash keeps the froth against the rock, so the foot of it is seldom quite clear before the next one.
    let foot = 1f - smoothstep(0.05f, 0.25f + 0.5f * cove, max(d, 0f) / width);
    let over = 0.79f * pow(6.2831853f / omega * 2.56f * run * run, 0.4f);
    let breaking = max(foot, 1f - smoothstep(0.6f * over, (0.85f + 0.3f * cove) * over, max(0f, height - bed)));
    // Broken water lays down a sheet that opens into streaks and then into a thin lace, which the next wave
    // takes up. No two waves leave it alike.
    let tumble = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, place * 0.071f + vec2<f32>(0.37f, 0.61f) * floor(turns) + warp * 0.03f,
        dx * 0.071f, dy * 0.071f);
    // Streaks lie along the way the wave went. Turning one pattern with the coast would swirl it, so blend the two
    // nearest of four fixed ones.
    let quarter = fract(atan2(seaward.y, seaward.x) / 3.1415927f + 1f) * 4f;
    let comb = mix(combed(floor(quarter), bent + 0.8f * warp, dx, dy), combed((floor(quarter) + 1f) % 4f, bent + 0.8f * warp, dx, dy), fract(quarter));
    let bubbles = textureSampleGrad(uSeaFilm_image, uSeaFilm_sampler, askew * uv * 3.3f + vec2<f32>(0.31f, 0.17f), askew * dx * 0.825f, askew * dy * 0.825f);
    // A heavy sea goes over along nearly its whole length and leaves far more white behind it.
    let gale = smoothstep(0.5f, 1.8f, run);
    let heavy = smoothstep(0.16f - 0.14f * gale, 0.62f - 0.2f * gale, 0.5f * tumble.w + 0.32f * fissures + 0.18f * cove);
    // The torn edge only ever lags the crest. Were it to lead, the turn of the phase would cut it off along a line.
    let past = behind - 1.3f * tumble.z - 0.9f * broad.w - 0.5f * bubbles.w;
    let laid = breaking * min(1f, (0.8f + 0.34f * heavy + 0.2f * gale) * exp(-0.17f * since) + 0.18f * foot)
        * (1f - smoothstep(0.92f, 1f, fract(turns)));
    let pattern = 0.40f * comb + 0.18f * web + 0.18f * broad.w + 0.24f * bubbles.w;
    let hole = mix(0.78f, 0.08f, laid);
    // Between the strands a thin milk of bubbles still clouds the water.
    let strands = smoothstep(hole - 0.06f, hole + 0.5f, pattern);
    let sheet = smoothstep(0f, 0.9f, past) * mix(0.46f * laid * (0.25f + pattern), 0.24f + 0.62f * laid, strands);
    let veil = facing * mix(0.22f, 1f, sea) * sheet;
    // Where the film meets the stone the water never quite stops working. It leaves a torn collar a hand or two
    // deep, closed at the rock and opening into lace, thickest while a sea is running up.
    let film = height - bed;
    let surge = facing * sea * smoothstep(0f, 0.3f, since) * exp(-0.55f * since);
    let spent = clamp(film / (0.16f + 0.17f * run), 0f, 1f);
    let torn = 0.42f + 0.5f * spent - 0.3f * surge + 0.22f * (0.5f - pockets);
    let contact = smoothstep(torn, torn + 0.3f, web + 0.55f * (bubbles.w - 0.5f)) * (0.62f + 0.5f * bubbles.z) * (1f - spent)
        * smoothstep(-0.22f, -0.04f, film) * (0.1f + 0.3f * facing + 0.6f * surge) * arrival;
    // A shoaling crest leans toward its bank; the longer rear shoulder
    // reflects the sky again as the film drains away.
    let reach = exp(-max(d, 0f) / (width * (0.6f + 0.61f * facing)));
    return RockFilm(clamp(max(veil, contact) * seen, 0f, 1f) * mix(1f, 0.6f, smoothstep(1.4f, 7.5f, fp)),
        seaward * (sin(phase) + 0.4f * sin(2f * phase)) * 0.19f * reach * (0.28f + 0.72f * facing) * breaking * arrival * seen);
}

// Near the eye the white water by the rock is a net of bubbles, solid only where it is thick: its cover, and the light left
// between its lumps. laid: where it lies on the water.
fn nettedFilm(film: f32, laid: vec2<f32>, dx: vec2<f32>, dy: vec2<f32>, fp: f32) -> vec2<f32> {
    let share = 1f - smoothstep(0.05f, 0.22f, fp);
    if (film * share <= 0.004f) { return vec2<f32>(film, 1f); }
    let raft = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, laid * 0.48828125f, dx * 0.48828125f, dy * 0.48828125f);
    let tufts = textureSampleGrad(uBubbleRaft_image, uBubbleRaft_sampler, laid.yx * 0.25f + vec2<f32>(0.37f, 0.11f), dx.yx * 0.25f, dy.yx * 0.25f);
    let lace = thinLace(raft, tufts, 0.40f * raft.x + 0.34f * raft.y + 0.26f * tufts.x, film, fp).y;
    let heap = smoothstep(0.4f, 0.95f, film * (0.32f + 1.1f * tufts.w + 0.4f * raft.w));
    return mix(vec2<f32>(film, 1f), vec2<f32>(max(mix(lace, 0.8f * film, 0.3f), 0.96f * heap), 0.5f + 0.32f * raft.w + 0.38f * tufts.w), share);
}
