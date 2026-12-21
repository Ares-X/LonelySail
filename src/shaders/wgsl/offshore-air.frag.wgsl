// Bake offshore showers into azimuth/elevation atlases. The two targets hold light and rain depth.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uShower: array<vec4<f32>, 6>,
    // Per shower cell: how strongly it is charged (a thunder front builds its cloud into a thunderhead), and in yz the
    // world direction the front advances.
    uShowerStorm: array<vec4<f32>, 6>,
    uWeatherEye: vec3<f32>,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uFogCol: vec3<f32>,
    uCloudOff: vec2<f32>,
    uCloudWind: vec2<f32>,
    uNight: f32,
    uSkyFog: f32,
    uMarchSteps: i32,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @location(1) member_1: vec4<f32>,
}

var<private> clearSun: f32;
var<private> rainBounds: vec2<f32>;
var<private> rainMoment: f32;
@group(1) @binding(1)
var uCloudNoise_sampler: sampler;
@group(1) @binding(0)
var uCloudNoise_image: texture_3d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vUv_1: vec2<f32>;
var<private> light_1: vec4<f32>;
var<private> depths: vec4<f32>;

// Height of a thunderhead's top in cell-local units (one unit is the cell radius, 1.0–1.4 km): about 7 km when fully
// charged. Storms enter the sky within 14.5 km, so the anvil stands 30–40 degrees up from 8 km and is seen side-on.
fn thunderTop(charge: f32) -> f32 {
    return 0.9f + 4.2f * charge;
}

// A thunderhead in cell-local units (x points downwind). A broad column rises to the tropopause, leaning downwind and
// swelling into cauliflower turrets; there the air spreads into a thin, flat anvil that runs far downwind with a
// straight underside; under the leading edge of the outflow a low shelf cloud curves round the side the storm advances on.
// Returns how far the point lies inside the cloud, and the cloud base.
fn thunderhead(p: vec3<f32>, charge: f32, heading: vec2<f32>, bulk: vec4<f32>, lobes: vec4<f32>, base: ptr<function, f32>) -> f32 {
    let top = thunderTop(charge);
    let rise = clamp((p.y - 0.6f) / (top - 0.6f), 0f, 1f);
    let q = (p.xz - vec2<f32>(0.6f * rise * rise, 0f)) * vec2<f32>(1f, 1.12f);
    // Rising bubbles swell the sides of the column into lobes.
    let swell = 1.3f * (bulk.y - 0.5f) + 0.9f * (bulk.z - 0.4f) + 0.35f * (lobes.y - 0.5f);
    // The main column narrows as it climbs; two younger ones stand against its foot and stop short, so the outline
    // steps in from a broad base instead of rising as a straight-sided block.
    let column = min(1.55f - 0.6f * rise + 0.45f * rise * rise + swell - length(q), (top - 0.35f - p.y) * 1.4f + 0.5f * (lobes.x - 0.5f));
    let left = p - vec3<f32>(-0.95f, 0f, 0.85f);
    let right = p - vec3<f32>(0.75f, 0f, -1.05f);
    let shoulder = 1.05f + swell - length(vec3<f32>(left.x, max(0f, p.y - 0.42f * top), left.z));
    let foot = 0.95f + swell - length(vec3<f32>(right.x, max(0f, p.y - 0.22f * top), right.z));
    let tower = max(column, max(shoulder, foot));
    // Below the tropopause the column flares; at it the outflow spreads into a slab with a level underside.
    let sheet = smoothstep(top - 1.8f, top - 0.5f, p.y);
    let reach = vec2<f32>(1.6f + 3f * sheet, 1.3f + 1.2f * sheet);
    let a = (p.xz - vec2<f32>(0.6f + 3f * sheet, 0f)) / reach;
    let spread = length(a);
    let anvilEdge = (1f - spread) * reach.y + 0.7f * (lobes.x - 0.5f) + 0.5f * (bulk.z - 0.5f);
    let underside = top - 0.5f + 0.05f * (lobes.y - 0.5f);
    let anvilTop = top + 0.1f - 0.3f * min(spread, 1f);
    let anvil = min(anvilEdge, min((p.y - underside) * 4f, (anvilTop - p.y) * 4f));
    let r = length(p.xz);
    // The shelf is a low wedge: its smooth face slopes up from the leading edge to the base of the storm.
    let ahead = smoothstep(-0.45f, 0.35f, dot(p.xz, heading) / max(r, 0.001f));
    let wedge = 0.5f - abs(r - 2.2f - 0.9f * (0.62f - p.y)) + 0.25f * (lobes.w - 0.5f);
    let shelf = min(wedge, min((p.y - 0.28f) * 3f, (0.66f - p.y) * 3f)) - 0.8f * (1f - ahead);
    *base = 0.6f + 0.08f * (bulk.w - 0.5f);
    return max(min(tower, (p.y - *base) * 3f), max(anvil, shelf));
}

// Sample the same weather cell at two distances: the near sample resolves wisps; the light probe uses only bulk density.
fn sampleShowerCloud(position: ptr<function, vec3<f32>>, cellSeed: ptr<function, vec3<f32>>, withWisps: ptr<function, bool>, baseHeight: ptr<function, f32>, opticalDepth: ptr<function, f32>, charge: f32, heading: vec2<f32>) -> f32 {
    var noiseUV: vec3<f32>;
    var bulk: vec4<f32>;
    var lobes: vec4<f32>;
    var erosion: f32;
    var fray: vec4<f32>;
    var wisps: f32;
    var cellPlane: vec2<f32>;
    var bank: f32;
    var towerOffset: vec2<f32>;
    var shelfOffset: vec2<f32>;
    var lift: f32;
    var crown: f32;
    var depth: f32;

    // The volume repeats every unit of these coordinates. A thunderhead is several repeats tall: its billows are as high
    // as they are wide, and the path up through the volume leans, so that no row of them stands above its own copy.
    noiseUV = (*position) * vec3<f32>(0.53f, 0f, 0.58f) + (*position).y * mix(vec3<f32>(0f, 0.78f, 0f), vec3<f32>(0.21f, 0.52f, 0.17f), charge) + (*cellSeed);
    bulk = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, noiseUV, 0f);
    lobes = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((noiseUV * 2.9f) + (bulk.wzy * 0.22f)), 0f);
    erosion = (1.04f * (lobes.z - 0.5f));
    if (*withWisps) {
        fray = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((noiseUV * 8.7f) + (lobes.zwy * 0.19f)), 0f);
        wisps = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((noiseUV * 19.1f) + (fray.wyz * 0.15f)), 0f).y;
        erosion = (erosion + ((0.55f * (fray.z - 0.5f)) + (0.18f * (wisps - 0.5f))));
    }
    cellPlane = (((*position).xz - vec2<f32>((0.39f * ((*position).y - 0.68f)), 0f)) * vec2<f32>(0.64f, 0.84f));
    cellPlane = (cellPlane + ((bulk.wy - vec2(0.5f)) * 0.48f));
    bank = (1f - dot(cellPlane, cellPlane));
    towerOffset = (cellPlane - vec2<f32>(-0.4f, 0.28f));
    shelfOffset = (cellPlane - vec2<f32>(0.26f, -0.47f));
    lift = ((0.73f * exp((-3.5f * dot(towerOffset, towerOffset)))) + (0.39f * exp((-5.8f * dot(shelfOffset, shelfOffset)))));
    (*baseHeight) = ((((0.68f + (0.15f * (*position).x)) + (0.42f * (bulk.w - 0.5f))) + (0.23f * (lobes.y - 0.5f))) - (0.14f * lift));
    crown = ((((0.87f + (0.31f * bank)) + lift) + (0.78f * (bulk.y - 0.5f))) + (0.4f * (lobes.z - 0.5f)));
    (*opticalDepth) = max(0f, min(((crown - (*position).y) + (0.24f * erosion)), bank));
    depth = min(bank, min((((*position).y - (*baseHeight)) * 3f), ((crown - (*position).y) * 2.7f)));
    let shower = max(0f, min(1.25f, (((1.65f * depth) + 0.15f) + erosion)));
    if (charge < 0.01f) {
        return shower;
    }
    var stormBase: f32;
    // High wind combs the ice of the anvil into fibres along x; only the column below it boils up into turrets.
    let top = thunderTop(charge);
    let ice = smoothstep(top - 1f, top - 0.5f, (*position).y) * smoothstep(0.9f, 1.9f, length((*position).xz - vec2<f32>(0.6f, 0f)));
    let combed = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, *position * vec3<f32>(0.05f, 0.3f, 0.42f) + *cellSeed, 0f).y;
    let strands = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, *position * vec3<f32>(0.14f, 0.5f, 1.5f) + (*cellSeed).zxy, 0f).y;
    let fibre = 0.55f * combed + 0.45f * strands;
    lobes = mix(lobes, vec4<f32>(0.5f + 1.7f * (fibre - 0.5f)), ice);
    let body = thunderhead(*position, charge, heading, bulk, lobes, &stormBase);
    (*baseHeight) = mix(*baseHeight, stormBase, charge);
    (*opticalDepth) = mix(*opticalDepth, clamp(body, 0f, 1.2f), charge);
    // Turrets come from the broad billows; the lobes on them and the fine fray only roughen their rims.
    let rim = 0.8f * (bulk.z - 0.4f) * (1f - ice) + 0.4f * (lobes.z - 0.5f) + 0.12f * (erosion - 1.04f * (lobes.z - 0.5f));
    // The anvil thins out to a veil of strands toward its edge.
    let veil = mix(1f, clamp(0.16f + 1.1f * body + 1.1f * (fibre - 0.45f), 0.04f, 0.8f), ice);
    return max(shower * (1f - charge), max(0f, min(1.25f, 6f * body + 0.15f + 1.6f * rim)) * veil * smoothstep(0f, 0.3f, charge));
}

// Skip rays that miss the ellipsoid, then march inside its chord in cell-local coordinates.
fn integrateRainCell(rayDirection: ptr<function, vec3<f32>>, showerCell: ptr<function, vec4<f32>>, skyRadiance: ptr<function, vec3<f32>>, waterScatter: ptr<function, f32>, storm: vec4<f32>) {
    var radius: f32;
    var eye: vec3<f32>;
    var invAxes: vec3<f32>;
    var origin: vec3<f32>;
    var ray: vec3<f32>;
    var rayLength2: f32;
    var projection: f32;
    var discriminant: f32;
    var chord: f32;
    var nearT: f32;
    var farT: f32;
    var cellDepth: f32;
    var wind: vec2<f32>;
    var crosswind: vec2<f32>;
    var basis: mat2x2<f32>;
    var lightDir: vec3<f32>;
    var key: vec3<f32>;
    var cellSeed: vec3<f32>;
    var direct: vec3<f32>;
    var fill: vec3<f32>;
    var rainLight: vec3<f32>;
    var surfaceWind: f32;
    var stepLength: f32;
    var samplePoint: vec3<f32>;
    var transmittance: f32;
    var wet: f32;
    var moment: f32;
    var firstRain: f32;
    var lastRain: f32;
    var light: vec3<f32>;
    var sampleIndex: i32;
    var cloudBase: f32;
    var cloud: f32;
    var cloudDepth: f32;
    var samplePosition: vec3<f32>;
    var sampleSeed: vec3<f32>;
    var sampleDetail: bool;
    var sampleBase: f32;
    var sampleDepth: f32;
    var rain: f32;
    var source: vec3<f32>;
    var fall: f32;
    var foot: vec2<f32>;
    var rainNoiseUV: vec3<f32>;
    var gust: vec4<f32>;
    var core: vec2<f32>;
    var supply: f32;
    var trailUV: vec3<f32>;
    var streak: f32;
    var bands: f32;
    var evaporation: f32;
    var survives: f32;
    var seaMist: f32;
    var extinction: f32;
    var nearbyMass: f32;
    var probeBase: f32;
    var probeDepth: f32;
    var probePosition: vec3<f32>;
    var probeSeed: vec3<f32>;
    var probeDetail: bool;
    var probeBaseOut: f32;
    var probeDepthOut: f32;
    var exposure: f32;
    var skylight: f32;
    var topLight: f32;
    var slope: f32;
    var cloudLight: vec3<f32>;
    var absorbed: f32;
    var t: f32;
    var air: f32;
    var cover: f32;

    let charge = storm.x;
    radius = (*showerCell).z;
    eye = ((unnamed.uWeatherEye - vec3<f32>((*showerCell).x, 0f, (*showerCell).y)) / vec3(radius));
    // A thunderhead needs a taller and wider bound for its tower and anvil.
    invAxes = vec3<f32>(1f / (2.3f + 6.7f * charge), 1f / (1.52f + 5.5f * charge), 1f / (2.3f + 6.7f * charge));
    origin = ((eye - vec3<f32>(0f, 0.78f + 2.2f * charge, 0f)) * invAxes);
    ray = ((*rayDirection) * invAxes);
    rayLength2 = dot(ray, ray);
    projection = dot(ray, origin);
    discriminant = ((projection * projection) - (rayLength2 * (dot(origin, origin) - 1f)));
    if (discriminant <= 0f) {
        return;
    }
    chord = sqrt(discriminant);
    nearT = max(0f, ((-(projection) - chord) / rayLength2));
    farT = ((-(projection) + chord) / rayLength2);
    if (farT <= nearT) {
        return;
    }
    cellDepth = (((nearT + farT) * 0.5f) * radius);
    wind = normalize((unnamed.uCloudWind + vec2<f32>(0.0001f, 0f)));
    crosswind = vec2<f32>(wind.y, -(wind.x));
    basis = mat2x2<f32>(vec2<f32>(wind.x, crosswind.x), vec2<f32>(wind.y, crosswind.y));
    // The march runs in wind-aligned coordinates, so the front's heading turns with it.
    let heading = normalize(basis * storm.yz + vec2<f32>(0.0001f, 0f));
    lightDir = mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight));
    key = lightDir;
    let lightPlane = (basis * key.xz);
    key.x = lightPlane.x;
    key.z = lightPlane.y;
    cellSeed = fract((vec3<f32>(0.0171f, 0.0563f, 0.0379f) * radius));
    let seedPlane = (cellSeed.xz - ((basis * unnamed.uCloudOff) * 0.16f));
    cellSeed.x = seedPlane.x;
    cellSeed.z = seedPlane.y;
    direct = (unnamed.uSunCol + unnamed.uMoonCol);
    fill = mix(unnamed.uAmbTop, vec3(dot(unnamed.uAmbTop, vec3<f32>(0.24f, 0.62f, 0.14f))), vec3(0.53f));
    rainLight = (((fill * vec3<f32>(0.072f, 0.086f, 0.105f)) + (unnamed.uFogCol * 0.13f)) + (direct * (0.01f + (0.17f * pow(max(0f, dot((*rayDirection), lightDir)), 5f)))));
    // Under a thunderhead the rain is heavy and dark enough to hide the horizon behind it.
    rainLight = rainLight * (1f - 0.65f * charge);
    surfaceWind = min(length(unnamed.uCloudWind), 1.4f);
    // Steps are in cell-local units, so optical thickness does not depend on the cell radius.
    let evenStep = (farT - nearT) / f32(unnamed.uMarchSteps);
    let entryPlane = basis * eye.xz;
    let entry = vec3<f32>(entryPlane.x, eye.y, entryPlane.y);
    let headingPlane = basis * (*rayDirection).xz;
    let along = vec3<f32>(headingPlane.x, (*rayDirection).y, headingPlane.y);
    // Neighbouring rays start a little apart, or the short strides draw contour lines on the shaded side.
    var marched = nearT + 0.11f * charge * fract(52.98f * fract(dot(floor(vUv_1 * 2048f), vec2<f32>(0.0671f, 0.00584f))));
    transmittance = 1f;
    wet = 0f;
    moment = 0f;
    firstRain = farT;
    lastRain = nearT;
    light = vec3<f32>(0f, 0f, 0f);
    sampleIndex = 0i;
    loop {
        if (sampleIndex < i32(f32(unnamed.uMarchSteps) * (1f + 4f * charge)) && marched < farT) {
            stepLength = evenStep;
            if (charge > 0.01f) {
                // A thunderhead's turrets are narrower than an even step, which would catch or miss them at random and
                // scatter specks along the rim: cross the clear air in long strides and the cloud in short ones.
                var nearBase: f32;
                let outside = -thunderhead(entry + along * marched, charge, heading, vec4(0.5f), vec4(0.5f), &nearBase);
                stepLength = mix(evenStep, clamp(0.4f * (outside - 0.5f), 0.11f, 0.6f), charge);
            }
            stepLength = min(stepLength, farT - marched);
            samplePoint = entry + along * (marched + 0.5f * stepLength);
            cloudBase = (0.66f + (0.1f * samplePoint.x));
            cloud = 0f;
            cloudDepth = 0f;
            // Keep the sample and probe arguments separate: these f32 store/load boundaries are part of the translated shader.
            if (samplePoint.y > 0.24f) {
                samplePosition = samplePoint;
                sampleSeed = cellSeed;
                sampleDetail = true;
                let sampledMass = sampleShowerCloud((&samplePosition), (&sampleSeed), (&sampleDetail), (&sampleBase), (&sampleDepth), charge, heading);
                cloudBase = sampleBase;
                cloudDepth = sampleDepth;
                cloud = sampledMass;
            }
            rain = 0f;
            source = rainLight;
            if (samplePoint.y < (cloudBase + 0.18f)) {
                fall = max((0.75f - samplePoint.y), 0f);
                foot = (samplePoint.xz - vec2<f32>(((0.27f + (0.76f * surfaceWind)) * fall), (((0.39f * sin((radius * 0.0563f))) + (0.18f * fall)) * fall)));
                let rainNoisePlane = (foot * vec2<f32>(0.62f, 0.94f));
                rainNoiseUV = (vec3<f32>(rainNoisePlane.x, rainNoisePlane.y, (samplePoint.y * 0.27f)) + cellSeed.zxy);
                gust = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, rainNoiseUV, 0f);
                core = ((foot * vec2<f32>(0.83f, 1.07f) * (1f - 0.35f * charge)) + ((gust.yw - vec2(0.5f)) * 0.5f));
                supply = (1f - smoothstep(0.28f, 1.2f, (length(core) + (0.15f * (gust.z - 0.5f)))));
                trailUV = vec3<f32>(((foot.x * 0.65f) + (foot.y * 0.19f)), ((foot.y * 2.65f) + (fall * 0.32f)), (samplePoint.y * 0.4f));
                streak = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((trailUV + cellSeed) + (gust.wzy * 0.24f)), 0f).y;
                bands = smoothstep(0.23f, 0.76f, ((streak * 0.62f) + (gust.y * 0.38f)));
                evaporation = (mix(0.16f, 0.53f, (1f - supply)) + (0.24f * (gust.w - 0.5f)));
                survives = mix(smoothstep((evaporation - 0.22f), (evaporation + 0.2f), samplePoint.y), 1f, max(supply, 0.7f * charge));
                seaMist = (1f - smoothstep(0.015f, 0.32f, samplePoint.y));
                rain = ((((supply * survives) * (0.41f + (1.31f * bands))) * (1f - (0.27f * seaMist))) * (1f - smoothstep((cloudBase - 0.18f), (cloudBase + 0.18f), samplePoint.y))) * (1f + 1.6f * charge);
                source = mix((rainLight * (1.13f - (0.46f * bands))), (unnamed.uFogCol * 0.48f), vec3((seaMist * 0.37f)));
            }
            extinction = ((cloud * 3.8f) + (rain * 1.24f));
            // Empty samples still advance the ray in the continuing block.
            if (extinction < 0.003f) {
                continue;
            }
            if (cloud > 0.003f) {
                probePosition = (samplePoint + (key * 0.26f));
                probeSeed = cellSeed;
                probeDetail = false;
                let probedMass = sampleShowerCloud((&probePosition), (&probeSeed), (&probeDetail), (&probeBaseOut), (&probeDepthOut), charge, heading);
                probeBase = probeBaseOut;
                probeDepth = probeDepthOut;
                nearbyMass = probedMass;
                exposure = exp((((-2.35f * nearbyMass) - (1.31f * probeDepth)) - (0.4f * cloud)));
                skylight = exp((-3.18f * cloudDepth));
                topLight = smoothstep((cloudBase - 0.06f), (cloudBase + 0.69f), samplePoint.y);
                slope = clamp((0.5f + (0.88f * (cloud - nearbyMass))), 0f, 1f);
                cloudLight = (((fill * vec3<f32>(0.73f, 0.89f, 1.05f)) * ((0.11f + (0.29f * skylight)) + (0.105f * topLight))) + ((direct * (0.006f + ((0.2f + (0.59f * slope)) * exposure))) * (0.39f + (0.61f * topLight))));
                // A thunderhead is lit hard from one side: sunlit turrets stand out against shaded flanks, and the
                // base under kilometres of cloud stays dark.
                if (charge > 0.01f) {
                    // March four probes toward the light through the tower and anvil: the turrets facing the sun stay
                    // bright, the far flank and the column under the anvil fall into the storm's own shadow.
                    var shadowBase: f32;
                    var occlusion = 0f;
                    var reached = 0f;
                    for (var probe = 0; probe < 4; probe++) {
                        let stride = 0.4f * f32(1 << u32(probe));
                        reached = reached + stride;
                        let inside = thunderhead(samplePoint + key * reached, charge, heading, vec4(0.5f), vec4(0.5f), &shadowBase);
                        occlusion = occlusion + smoothstep(-0.05f, 0.25f, inside) * stride;
                    }
                    // The anvil is thinner than the last strides: count its shade where the light crosses it.
                    let roof = thunderTop(charge) - 0.2f;
                    if (samplePoint.y < roof - 0.3f && key.y > 0.05f) {
                        let crossing = samplePoint + key * ((roof - samplePoint.y) / key.y);
                        occlusion = occlusion + 0.9f * smoothstep(-0.05f, 0.25f, thunderhead(crossing, charge, heading, vec4(0.5f), vec4(0.5f), &shadowBase));
                    }
                    // Skylight reaches the base only from below the sides, so it darkens to a deep blue-grey; bulges catch more of it
                    // than the crevices between them. By night the eye adapts to the moonlit side.
                    let underside = smoothstep(roof - 0.7f, roof - 0.3f, samplePoint.y) * (1f - smoothstep(roof - 0.3f, roof + 0.3f, samplePoint.y));
                    let height = (1f - 0.5f * underside) * smoothstep(cloudBase, cloudBase + 0.75f * (thunderTop(charge) - cloudBase), samplePoint.y);
                    let ambient = (0.02f + 0.14f * exp(-9f * cloudDepth)) * (0.22f + 0.78f * height) * (1f + 1.5f * unnamed.uNight);
                    // The near probe through the turret noise shades the crevices between turrets; light from behind rims
                    // the thin edges.
                    let rimmed = 1.2f * pow(max(dot(*rayDirection, lightDir), 0f), 6f) * exp(-5f * cloudDepth);
                    let stormLight = (fill * vec3<f32>(0.73f, 0.89f, 1.05f)) * ambient + (unnamed.uSunCol + 2.6f * unnamed.uMoonCol)
                        * (0.008f + (0.92f * (0.4f + 0.6f * height) * exp(-1.6f * occlusion) + rimmed) * (0.2f + 0.8f * exp(-2.4f * nearbyMass)));
                    cloudLight = mix(cloudLight, stormLight * mix(vec3<f32>(1f), vec3<f32>(0.72f, 0.9f, 1.3f), unnamed.uNight), charge);
                }
                source = mix(source, cloudLight, vec3(((cloud * 3.8f) / extinction)));
            }
            absorbed = (transmittance * (1f - exp(((-(extinction) * stepLength) * (*showerCell).w))));
            light = (light + (source * absorbed));
            wet = (wet + (((absorbed * rain) * 1.24f) / extinction));
            t = marched + 0.5f * stepLength;
            firstRain = min(firstRain, (t - (0.5f * stepLength)));
            lastRain = (t + (0.5f * stepLength));
            moment = (moment + ((absorbed * t) * radius));
            transmittance = (transmittance - absorbed);
            if (transmittance < 0.012f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            sampleIndex = (sampleIndex + 1i);
            marched = marched + stepLength;
        }
    }
    // Fade distant cells into aerial perspective before accumulating them front to back. Air ahead of a thunderstorm
    // is clearer than the haze of a fair day; with more haze a backlit thunderhead at dusk washes out to the colour of
    // the glow behind it instead of standing dark against it.
    air = exp((-(cellDepth) * (0.000042f + (0.000072f * unnamed.uSkyFog)) * (1f - 0.7f * charge)));
    cover = (1f - transmittance);
    light = mix((unnamed.uFogCol * cover), light, vec3(air));
    if (cover > 0.001f) {
        (*skyRadiance) = (light + ((*skyRadiance) * transmittance));
        clearSun = (clearSun * transmittance);
        (*waterScatter) = ((wet * air) + ((*waterScatter) * transmittance));
        rainBounds = vec2<f32>(min(rainBounds.x, (firstRain * radius)), max(rainBounds.y, (lastRain * radius)));
        rainMoment = (moment + (transmittance * rainMoment));
    }
    return;
}

// Horizontal atlas coordinates wrap in azimuth; squared elevation allocates more texels to the horizon.
fn buildShowerAtlas() {
    var azimuth: f32;
    var elevation: f32;
    var worldRay: vec3<f32>;
    var radiance: vec3<f32>;
    var wetness: f32;
    var cellIndex: i32;
    var rayDirection: vec3<f32>;
    var showerCell: vec4<f32>;
    var accumulatedLight: vec3<f32>;
    var accumulatedWater: f32;
    var coverage: f32;

    clearSun = 1f;
    rainBounds = vec2<f32>(16000f, 0f);
    rainMoment = 0f;
    azimuth = ((vUv_1.x - 0.5f) * 6.2831855f);
    elevation = mix(-0.23f, 1.5707963f, (vUv_1.y * vUv_1.y));
    worldRay = vec3<f32>((sin(azimuth) * cos(elevation)), sin(elevation), (cos(azimuth) * cos(elevation)));
    radiance = vec3<f32>(0f, 0f, 0f);
    wetness = 0f;
    cellIndex = 0i;
    loop {
        if (cellIndex < 6i) {
            if (unnamed.uShower[cellIndex][3u] > 0.01f) {
                let activeIndex = cellIndex;
                rayDirection = worldRay;
                showerCell = unnamed.uShower[activeIndex];
                accumulatedLight = radiance;
                accumulatedWater = wetness;
                integrateRainCell((&rayDirection), (&showerCell), (&accumulatedLight), (&accumulatedWater), unnamed.uShowerStorm[activeIndex]);
                radiance = accumulatedLight;
                wetness = accumulatedWater;
            }
            continue;
        } else {
            break;
        }
        continuing {
            cellIndex = (cellIndex + 1i);
        }
    }
    coverage = (1f - clearSun);
    let atlasLight = radiance;
    light_1 = vec4<f32>(atlasLight.x, atlasLight.y, atlasLight.z, coverage);
    depths = vec4<f32>(wetness, ((coverage * rainBounds.x) / 16000f), (rainMoment / 16000f), ((coverage * rainBounds.y) / 16000f));
    return;
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> FragmentOutput {
    vUv_1 = vUv;
    buildShowerAtlas();
    return FragmentOutput(light_1, depths);
}
