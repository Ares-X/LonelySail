// Bake offshore showers into azimuth/elevation atlases. The two targets hold light and rain depth.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uShower: array<vec4<f32>, 6>,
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

// Sample the same weather cell at two distances: the near sample resolves wisps; the light probe uses only bulk density.
fn sampleShowerCloud(position: ptr<function, vec3<f32>>, cellSeed: ptr<function, vec3<f32>>, withWisps: ptr<function, bool>, baseHeight: ptr<function, f32>, opticalDepth: ptr<function, f32>) -> f32 {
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

    noiseUV = (((*position) * vec3<f32>(0.53f, 0.78f, 0.58f)) + (*cellSeed));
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
    return max(0f, min(1.25f, (((1.65f * depth) + 0.15f) + erosion)));
}

// Skip rays that miss the ellipsoid, then march inside its chord in cell-local coordinates.
fn integrateRainCell(rayDirection: ptr<function, vec3<f32>>, showerCell: ptr<function, vec4<f32>>, skyRadiance: ptr<function, vec3<f32>>, waterScatter: ptr<function, f32>) {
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
    var stride: vec3<f32>;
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

    radius = (*showerCell).z;
    eye = ((unnamed.uWeatherEye - vec3<f32>((*showerCell).x, 0f, (*showerCell).y)) / vec3(radius));
    invAxes = vec3<f32>(0.435f, 0.66f, 0.435f);
    origin = ((eye - vec3<f32>(0f, 0.78f, 0f)) * invAxes);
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
    surfaceWind = min(length(unnamed.uCloudWind), 1.4f);
    // Fixed cell-local steps keep optical thickness independent of the cell radius.
    stepLength = ((farT - nearT) / f32(unnamed.uMarchSteps));
    samplePoint = (eye + ((*rayDirection) * (nearT + (0.5f * stepLength))));
    stride = ((*rayDirection) * stepLength);
    let entryPlane = (basis * samplePoint.xz);
    samplePoint.x = entryPlane.x;
    samplePoint.z = entryPlane.y;
    let stridePlane = (basis * stride.xz);
    stride.x = stridePlane.x;
    stride.z = stridePlane.y;
    transmittance = 1f;
    wet = 0f;
    moment = 0f;
    firstRain = farT;
    lastRain = nearT;
    light = vec3<f32>(0f, 0f, 0f);
    sampleIndex = 0i;
    loop {
        if (sampleIndex < unnamed.uMarchSteps) {
            cloudBase = (0.66f + (0.1f * samplePoint.x));
            cloud = 0f;
            cloudDepth = 0f;
            // Keep the sample and probe arguments separate: these f32 store/load boundaries are part of the translated shader.
            if (samplePoint.y > 0.24f) {
                samplePosition = samplePoint;
                sampleSeed = cellSeed;
                sampleDetail = true;
                let sampledMass = sampleShowerCloud((&samplePosition), (&sampleSeed), (&sampleDetail), (&sampleBase), (&sampleDepth));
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
                core = ((foot * vec2<f32>(0.83f, 1.07f)) + ((gust.yw - vec2(0.5f)) * 0.5f));
                supply = (1f - smoothstep(0.28f, 1.2f, (length(core) + (0.15f * (gust.z - 0.5f)))));
                trailUV = vec3<f32>(((foot.x * 0.65f) + (foot.y * 0.19f)), ((foot.y * 2.65f) + (fall * 0.32f)), (samplePoint.y * 0.4f));
                streak = textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((trailUV + cellSeed) + (gust.wzy * 0.24f)), 0f).y;
                bands = smoothstep(0.23f, 0.76f, ((streak * 0.62f) + (gust.y * 0.38f)));
                evaporation = (mix(0.16f, 0.53f, (1f - supply)) + (0.24f * (gust.w - 0.5f)));
                survives = mix(smoothstep((evaporation - 0.22f), (evaporation + 0.2f), samplePoint.y), 1f, supply);
                seaMist = (1f - smoothstep(0.015f, 0.32f, samplePoint.y));
                rain = ((((supply * survives) * (0.41f + (1.31f * bands))) * (1f - (0.27f * seaMist))) * (1f - smoothstep((cloudBase - 0.18f), (cloudBase + 0.18f), samplePoint.y)));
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
                let probedMass = sampleShowerCloud((&probePosition), (&probeSeed), (&probeDetail), (&probeBaseOut), (&probeDepthOut));
                probeBase = probeBaseOut;
                probeDepth = probeDepthOut;
                nearbyMass = probedMass;
                exposure = exp((((-2.35f * nearbyMass) - (1.31f * probeDepth)) - (0.4f * cloud)));
                skylight = exp((-3.18f * cloudDepth));
                topLight = smoothstep((cloudBase - 0.06f), (cloudBase + 0.69f), samplePoint.y);
                slope = clamp((0.5f + (0.88f * (cloud - nearbyMass))), 0f, 1f);
                cloudLight = (((fill * vec3<f32>(0.73f, 0.89f, 1.05f)) * ((0.11f + (0.29f * skylight)) + (0.105f * topLight))) + ((direct * (0.006f + ((0.2f + (0.59f * slope)) * exposure))) * (0.39f + (0.61f * topLight))));
                source = mix(source, cloudLight, vec3(((cloud * 3.8f) / extinction)));
            }
            absorbed = (transmittance * (1f - exp(((-(extinction) * stepLength) * (*showerCell).w))));
            light = (light + (source * absorbed));
            wet = (wet + (((absorbed * rain) * 1.24f) / extinction));
            t = (nearT + ((f32(sampleIndex) + 0.5f) * stepLength));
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
            samplePoint = (samplePoint + stride);
        }
    }
    // Fade distant cells into aerial perspective before accumulating them front to back.
    air = exp((-(cellDepth) * (0.000042f + (0.000072f * unnamed.uSkyFog))));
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
                integrateRainCell((&rayDirection), (&showerCell), (&accumulatedLight), (&accumulatedWater));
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
