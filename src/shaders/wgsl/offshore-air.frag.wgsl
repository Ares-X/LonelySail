// Bake offshore showers into angular radiance and depth moments for the sky and ocean.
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
var<private> atlasUV: vec2<f32>;
var<private> showerLight: vec4<f32>;
var<private> showerDepths: vec4<f32>;

fn showerCloud(p: vec3<f32>, seed: vec3<f32>, detail: bool, base: ptr<function, f32>, overburden: ptr<function, f32>) -> f32 {
    let uv = ((p * vec3<f32>(0.53f, 0.78f, 0.58f)) + seed);
    let bulk = (textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, uv, 0f));
    let lobes = (textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((uv * 2.9f) + (bulk.wzy * 0.22f)), 0f));
    var erosion: f32 = (1.04f * (lobes[2u] - 0.5f));
    if detail {
        let fray = (textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((uv * 8.7f) + (lobes.zwy * 0.19f)), 0f));
        let wisps = (textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((uv * 19.1f) + (fray.wyz * 0.15f)), 0f)).y;
        erosion = (erosion + ((0.55f * (fray[2u] - 0.5f)) + (0.18f * (wisps - 0.5f))));
    }
    var q: vec2<f32> = ((p.xz - vec2<f32>((0.39f * (p[1u] - 0.68f)), 0f)) * vec2<f32>(0.64f, 0.84f));
    q = (q + ((bulk.wy - vec2(0.5f)) * 0.48f));
    let bank = (1f - dot(q, q));
    let tower = (q - vec2<f32>(-0.4f, 0.28f));
    let shelf = (q - vec2<f32>(0.26f, -0.47f));
    let lift = ((0.73f * exp((-3.5f * dot(tower, tower)))) + (0.39f * exp((-5.8f * dot(shelf, shelf)))));
    (*base) = ((((0.68f + (0.15f * p[0u])) + (0.42f * (bulk[3u] - 0.5f))) + (0.23f * (lobes[1u] - 0.5f))) - (0.14f * lift));
    let crown = ((((0.87f + (0.31f * bank)) + lift) + (0.78f * (bulk[1u] - 0.5f))) + (0.4f * (lobes[2u] - 0.5f)));
    (*overburden) = max(0f, min(((crown - p[1u]) + (0.24f * erosion)), bank));
    let depth = min(bank, min(((p[1u] - (*base)) * 3f), ((crown - p[1u]) * 2.7f)));
    return max(0f, min(1.25f, (((1.65f * depth) + 0.15f) + erosion)));
}

fn offshoreShower(direction: vec3<f32>, shower: vec4<f32>, sky: ptr<function, vec3<f32>>, water: ptr<function, f32>) {
    var probeCloudBase: f32;
    var probeCloudDepth: f32;
    let radius = shower.z;
    let eye = ((unnamed.uWeatherEye - vec3<f32>(shower.x, 0f, shower.y)) / vec3(radius));
    let invAxes = vec3<f32>(0.435f, 0.66f, 0.435f);
    let origin = ((eye - vec3<f32>(0f, 0.78f, 0f)) * invAxes);
    let ray = (direction * invAxes);
    let a = dot(ray, ray);
    let b = dot(ray, origin);
    // Intersect the cell ellipsoid before sampling its procedural density.
    let discriminant = ((b * b) - (a * (dot(origin, origin) - 1f)));
    if (discriminant <= 0f) {
        return;
    }
    let root = sqrt(discriminant);
    let nearT = max(0f, ((-(b) - root) / a));
    let farT = ((-(b) + root) / a);
    if (farT <= nearT) {
        return;
    }
    let depth_1 = (((nearT + farT) * 0.5f) * radius);
    let wind = normalize((unnamed.uCloudWind + vec2<f32>(0.0001f, 0f)));
    let crosswind = vec2<f32>(wind[1u], -(wind[0u]));
    let basis = mat2x2<f32>(vec2<f32>(wind[0u], crosswind[0u]), vec2<f32>(wind[1u], crosswind[1u]));
    let lightDir = mix(unnamed.uSunDir, unnamed.uMoonDir, vec3(unnamed.uNight));
    var key: vec3<f32> = lightDir;
    let keyXZ = (basis * key.xz);
    key.x = keyXZ.x;
    key.z = keyXZ.y;
    var cellSeed: vec3<f32> = fract((vec3<f32>(0.0171f, 0.0563f, 0.0379f) * radius));
    let seedXZ = (cellSeed.xz - ((basis * unnamed.uCloudOff) * 0.16f));
    cellSeed.x = seedXZ.x;
    cellSeed.z = seedXZ.y;
    let direct = (unnamed.uSunCol + unnamed.uMoonCol);
    let fill = mix(unnamed.uAmbTop, vec3(dot(unnamed.uAmbTop, vec3<f32>(0.24f, 0.62f, 0.14f))), vec3(0.53f));
    let rainLight = (((fill * vec3<f32>(0.072f, 0.086f, 0.105f)) + (unnamed.uFogCol * 0.13f)) + (direct * (0.01f + (0.17f * pow(max(0f, dot(direction, lightDir)), 5f)))));
    let surfaceWind = min(length(unnamed.uCloudWind), 1.4f);
    let stepLen = ((farT - nearT) / 56f);
    var samplePoint: vec3<f32> = (eye + (direction * (nearT + (0.5f * stepLen))));
    var stride: vec3<f32> = (direction * stepLen);
    let sampleXZ = (basis * samplePoint.xz);
    samplePoint.x = sampleXZ.x;
    samplePoint.z = sampleXZ.y;
    let strideXZ = (basis * stride.xz);
    stride.x = strideXZ.x;
    stride.z = strideXZ.y;
    // The march records both absorption and the first/last rainy distance.
    var trans: f32 = 1f;
    var wet: f32 = 0f;
    var moment: f32 = 0f;
    var first: f32 = farT;
    var last: f32 = nearT;
    var light: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    var j: i32 = 0i;
    loop {
        if (j < 56i) {
            var cloudBase: f32 = (0.66f + (0.1f * samplePoint.x));
            var cloud: f32 = 0f;
            var overburden: f32 = 0f;
            if (samplePoint.y > 0.24f) {
                cloud = showerCloud(samplePoint, cellSeed, true, &cloudBase, &overburden);
            }
            var rain: f32 = 0f;
            var source: vec3<f32> = rainLight;
            // Rain that evaporates beneath the cloud can still light the ray.
            if (samplePoint.y < (cloudBase + 0.18f)) {
                let fall = max((0.75f - samplePoint.y), 0f);
                let foot = (samplePoint.xz - vec2<f32>(((0.27f + (0.76f * surfaceWind)) * fall), (((0.39f * sin((radius * 0.0563f))) + (0.18f * fall)) * fall)));
                let rainNoiseXY = (foot * vec2<f32>(0.62f, 0.94f));
                let ruv = (vec3<f32>(rainNoiseXY.x, rainNoiseXY.y, (samplePoint.y * 0.27f)) + cellSeed.zxy);
                let gust = (textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ruv, 0f));
                let core = ((foot * vec2<f32>(0.83f, 1.07f)) + ((gust.yw - vec2(0.5f)) * 0.5f));
                let supply = (1f - smoothstep(0.28f, 1.2f, (length(core) + (0.15f * (gust.z - 0.5f)))));
                let trailUV = vec3<f32>(((foot[0u] * 0.65f) + (foot[1u] * 0.19f)), ((foot[1u] * 2.65f) + (fall * 0.32f)), (samplePoint.y * 0.4f));
                let streak = (textureSampleLevel(uCloudNoise_image, uCloudNoise_sampler, ((trailUV + cellSeed) + (gust.wzy * 0.24f)), 0f)).y;
                let bands = smoothstep(0.23f, 0.76f, ((streak * 0.62f) + (gust.y * 0.38f)));
                let evaporation = (mix(0.16f, 0.53f, (1f - supply)) + (0.24f * (gust.w - 0.5f)));
                let survives = mix(smoothstep((evaporation - 0.22f), (evaporation + 0.2f), samplePoint.y), 1f, supply);
                let seaMist = (1f - smoothstep(0.015f, 0.32f, samplePoint.y));
                rain = ((((supply * survives) * (0.41f + (1.31f * bands))) * (1f - (0.27f * seaMist))) * (1f - smoothstep((cloudBase - 0.18f), (cloudBase + 0.18f), samplePoint.y)));
                source = mix((rainLight * (1.13f - (0.46f * bands))), (unnamed.uFogCol * 0.48f), vec3((seaMist * 0.37f)));
            }
            let extinction = ((cloud * 3.8f) + (rain * 1.24f));
            if (extinction < 0.003f) {
                continue;
            }
            if (cloud > 0.003f) {
                let probeMass = showerCloud((samplePoint + (key * 0.26f)), cellSeed, false, (&probeCloudBase), (&probeCloudDepth));
                let probeBase = probeCloudBase;
                let probeDepth = probeCloudDepth;
                let nearMass = probeMass;
                let exposure = exp((((-2.35f * nearMass) - (1.31f * probeDepth)) - (0.4f * cloud)));
                let skylight = exp((-3.18f * overburden));
                let topLight = smoothstep((cloudBase - 0.06f), (cloudBase + 0.69f), samplePoint.y);
                let slope = clamp((0.5f + (0.88f * (cloud - nearMass))), 0f, 1f);
                let cloudLight = (((fill * vec3<f32>(0.73f, 0.89f, 1.05f)) * ((0.11f + (0.29f * skylight)) + (0.105f * topLight))) + ((direct * (0.006f + ((0.2f + (0.59f * slope)) * exposure))) * (0.39f + (0.61f * topLight))));
                source = mix(source, cloudLight, vec3(((cloud * 3.8f) / extinction)));
            }
            let absorbed = (trans * (1f - exp(((-(extinction) * stepLen) * shower.w))));
            light = (light + (source * absorbed));
            wet = (wet + (((absorbed * rain) * 1.24f) / extinction));
            let t = (nearT + ((f32(j) + 0.5f) * stepLen));
            first = min(first, (t - (0.5f * stepLen)));
            last = (t + (0.5f * stepLen));
            moment = (moment + ((absorbed * t) * radius));
            trans = (trans - absorbed);
            if (trans < 0.012f) {
                break;
            }
            continue;
        } else {
            break;
        }
        continuing {
            j = (j + 1i);
            samplePoint = (samplePoint + stride);
        }
    }
    let air = exp((-(depth_1) * (0.000042f + (0.000072f * unnamed.uSkyFog))));
    let cover = (1f - trans);
    light = mix((unnamed.uFogCol * cover), light, vec3(air));
    if (cover > 0.001f) {
        (*sky) = (light + ((*sky) * trans));
        clearSun = (clearSun * trans);
        (*water) = ((wet * air) + ((*water) * trans));
        rainBounds = vec2<f32>(min(rainBounds.x, (first * radius)), max(rainBounds.y, (last * radius)));
        rainMoment = (moment + (trans * rainMoment));
    }
}

fn shadeOffshoreAir() {
    clearSun = 1f;
    rainBounds = vec2<f32>(16000f, 0f);
    rainMoment = 0f;
    // The persistent atlas uses azimuth and a squared elevation coordinate.
    let az = ((atlasUV.x - 0.5f) * 6.2831855f);
    let el = mix(-0.23f, 1.5707963f, (atlasUV.y * atlasUV.y));
    let worldRay = vec3<f32>((sin(az) * cos(el)), sin(el), (cos(az) * cos(el)));
    var col: vec3<f32> = vec3<f32>(0f, 0f, 0f);
    var waterLight: f32 = 0f;
    for (var i = 0i; i < 6i; i++) {
        if (unnamed.uShower[i][3u] > 0.01f) {
            let showerIndex = i;
            let atlasDirection = worldRay;
            let showerCell = unnamed.uShower[showerIndex];
            var cellLight: vec3<f32> = col;
            var cellWaterLight: f32 = waterLight;
            offshoreShower(atlasDirection, showerCell, (&cellLight), (&cellWaterLight));
            col = cellLight;
            waterLight = cellWaterLight;
        }
    }
    let cover_1 = (1f - clearSun);
    showerLight = vec4<f32>(col.x, col.y, col.z, cover_1);
    showerDepths = vec4<f32>(waterLight, ((cover_1 * rainBounds.x) / 16000f), (rainMoment / 16000f), ((cover_1 * rainBounds.y) / 16000f));
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> FragmentOutput {
    atlasUV = vUv;
    shadeOffshoreAir();
    return FragmentOutput(showerLight, showerDepths);
}
