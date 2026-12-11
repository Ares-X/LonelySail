// Hand-maintained reef-swimmers.frag (frozen WebGL2 source 5d56a38).
// Limit the footprint of the skin pores and glints to avoid sparkle in the far field.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uEye: vec3<f32>,
    uAmb: vec3<f32>,
    uMoon: vec3<f32>,
    uMoonCol: vec3<f32>,
    uSun: vec3<f32>,
    uSunCol: vec3<f32>,
    uFog: vec3<f32>,
    uHorizon: vec3<f32>,
    uSea: vec2<f32>,
    uMythBearing: vec2<f32>,
    uMythBank: vec4<f32>,
    uFogDensity: f32,
}

@group(1) @binding(1)
var uSkyReflection_sampler: sampler;
@group(1) @binding(0)
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vP_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vLocal_1: vec3<f32>;
var<private> vMat_1: f32;
var<private> vC_1: vec3<f32>;
var<private> o: vec4<f32>;

// Choose the probe mip by the surface being lit: a wet eye and the rough hide use different detail.
fn skyRadianceAt(uv: ptr<function, vec2<f32>>, lod: ptr<function, f32>) -> vec3<f32> {
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, *uv, *lod).xyz;
}

// Use the common azimuth and elevation convention, including the fallback at the pole.
fn skyProbeUV(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var probeAzimuth: f32;

    if dot((*d).xz, (*d).xz) > 0.00000001f {
        probeAzimuth = atan2((*d)[0u], (*d)[2u]);
    } else {
        probeAzimuth = 0f;
    }
    az = probeAzimuth;
    return vec2<f32>(az / 6.2831855f + 0.5f, asin(clamp((*d)[1u], 0f, 1f)) / 1.5707963f);
}

// Keep the two-dimensional sample stable within each patch of hide.
fn hideSeed(cell: ptr<function, vec2<f32>>) -> vec2<f32> {
    var seed: vec3<f32>;

    seed = fract((*cell).xyx * vec3<f32>(0.1031f, 0.103f, 0.0973f));
    seed = seed + vec3(dot(seed, seed.yzx + vec3(33.33f)));
    return fract((seed.xx + seed.yz) * seed.zy);
}

// Sample neighbouring pores so fine ridges do not end at cell boundaries.
fn skinGrain(uv: ptr<function, vec2<f32>>) -> vec2<f32> {
    var cell: vec2<f32>;
    var f: vec2<f32>;
    var lump: f32;
    var pore: f32;
    var j: i32;
    var i: i32;
    var nb: vec2<f32>;
    var seed: vec2<f32>;
    var hideSeedCell: vec2<f32>;
    var poreOffset: vec2<f32>;
    var r: f32;
    var width: f32;
    var cap: f32;

    cell = floor(*uv);
    f = fract(*uv);
    lump = 0f;
    pore = 0f;
    j = -1i;
    loop {
        if j <= 1i {
            i = -1i;
            loop {
                if i <= 1i {
                    nb = vec2<f32>(f32(i), f32(j));
                    hideSeedCell = cell + nb;
                    let hideSeedValue = hideSeed(&hideSeedCell);
                    seed = hideSeedValue;
                    poreOffset = f - nb - (vec2(0.16f) + seed * 0.68f);
                    r = length(poreOffset * vec2<f32>(1f, 1.2f));
                    width = 0.24f + 0.22f * seed[1u];
                    cap = max(0f, 1f - r * r / (width * width));
                    lump = lump + cap * cap * (0.3f + 0.7f * seed[0u]);
                    pore = max(pore, (1f - smoothstep(0f, 0.2f, abs(r / width - 0.99f))) * (0.36f + 0.64f * seed[0u]));
                    continue;
                } else {
                    break;
                }
                continuing {
                    i = i + 1i;
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            j = j + 1i;
        }
    }
    return vec2<f32>(lump, pore);
}

fn shadeSwimmer() {
    var n: vec3<f32>;
    var v: vec3<f32>;
    var p: vec3<f32>;
    var uv: vec2<f32>;
    var surfaceUV: vec2<f32>;
    var hide: vec2<f32>;
    var skinGrainUv: vec2<f32>;
    var fine: vec2<f32>;
    var skinGrainUv2: vec2<f32>;
    var pixel: f32;
    var resolve: f32;
    var eye: f32;
    var h: f32;
    var ax: vec3<f32>;
    var tangentZ: vec3<f32>;
    var det: f32;
    var R: vec3<f32>;
    var facing: f32;
    var rim: f32;
    var sky: vec3<f32>;
    var radiance: vec3<f32>;
    var skyProbeUVD: vec3<f32>;
    var skyRadianceAtUv: vec2<f32>;
    var param_5: f32;
    var top: f32;
    var mottle: f32;
    var albedo: vec3<f32>;
    var lens: vec2<f32>;
    var cornea: f32;
    var iris: f32;
    var pupil: f32;
    var fibre: f32;
    var pigment: vec3<f32>;
    var c: vec3<f32>;
    var wet: f32;
    var opening: vec3<f32>;
    var windowLight: vec3<f32>;
    var skyProbeUVD2: vec3<f32>;
    var skyRadianceAtUv2: vec2<f32>;
    var param_8: f32;
    var halfKey: vec3<f32>;
    var film: f32;
    var skylight: vec3<f32>;
    var sheen: f32;
    var glints: f32;
    var pin: f32;
    var gloss: f32;
    var belowSeaClip: bool;
    var isArmMaterial: bool;

    let seaClipEnabled = unnamed.uSea[1u] > 0.5f;
    belowSeaClip = seaClipEnabled;
    if seaClipEnabled {
        belowSeaClip = vP_1[1u] < unnamed.uSea[0u];
    }
    if belowSeaClip {
        discard;
    }
    n = normalize(vN_1);
    v = normalize(unnamed.uEye - vP_1);
    if dot(v, n) < 0f {
        n = -n;
    }
    p = vLocal_1;
    let isPaddlingArm = vMat_1 == 2f;
    isArmMaterial = isPaddlingArm;
    if !isPaddlingArm {
        isArmMaterial = vMat_1 >= 4f;
    }
    if isArmMaterial {
        surfaceUV = vec2<f32>(p[0u] + 0.36f * p[1u], p[2u] - 0.45f * p[1u]);
    } else {
        surfaceUV = vec2<f32>(p[2u], atan2(abs(p[0u]), p[1u] - 0.075f) * 0.43f + 0.2f * p[0u]);
    }
    uv = surfaceUV;
    uv = uv + vec2<f32>(sin(9.3f * uv[1u] + 3.1f * uv[0u]), sin(8.3f * uv[0u] - 5.2f * uv[1u])) * 0.024f;
    skinGrainUv = uv * 15.9f;
    let skinGrainValue = skinGrain(&skinGrainUv);
    hide = skinGrainValue;
    skinGrainUv2 = uv * 46f + vec2<f32>(12.3f, 4.7f);
    let skinGrainValue2 = skinGrain(&skinGrainUv2);
    fine = skinGrainValue2;
    // Filter the fine pores and specular flecks against the screen footprint.
    pixel = max(length(dpdx(uv)), length(dpdy(uv)));
    resolve = 1f - smoothstep(0.007f, 0.028f, pixel);
    eye = select(0f, 1f, vMat_1 == 1f);
    h = (0.0123f * hide[0u] - 0.002f * hide[1u] + (0.0022f * fine[0u] - 0.0009f * fine[1u]) * resolve) * (1f - eye);
    ax = cross(dpdy(vP_1), n);
    tangentZ = cross(n, dpdx(vP_1));
    det = dot(dpdx(vP_1), ax);
    n = normalize(n * max(abs(det), 0.000001f) - (ax * dpdx(h) + tangentZ * dpdy(h)) * sign(det));
    R = reflect(-v, n);
    facing = max(0f, dot(n, v));
    rim = pow(1f - facing, 3f);
    sky = mix(unnamed.uHorizon, unnamed.uAmb, vec3(0.44f + 0.46f * n[1u]));
    skyProbeUVD = normalize(vec3<f32>(R[0u], max(0.025f, R[1u]), R[2u]));
    let skyProbeUVValue = skyProbeUV(&skyProbeUVD);
    let eyeInput = eye;
    skyRadianceAtUv = skyProbeUVValue;
    param_5 = mix(2.65f, 0.95f, eyeInput);
    let skyRadianceAtValue = skyRadianceAt(&skyRadianceAtUv, &param_5);
    radiance = skyRadianceAtValue;
    top = smoothstep(-0.36f, 0.89f, n[1u] + 0.18f * n[2u]);
    mottle = 0.51f + 0.29f * sin(13f * uv[0u] + 3.5f * sin(17f * uv[1u])) + 0.2f * sin(10.5f * uv[1u] + 2.4f * cos(8f * uv[0u]));
    albedo = vC_1 * mix(0.59f, 1.15f, mottle) * (1f - 0.25f * hide[1u] + 0.17f * hide[0u]);
    // Shade the cornea separately from the skin so the glint sits inside the eye.
    lens = vec2<f32>(p[2u] - 0.344f, p[1u] - 0.231f + 0.15f * (p[2u] - 0.344f));
    cornea = 0f;
    if eye > 0.5f {
        iris = length(lens / vec2<f32>(0.066f, 0.05f));
        pupil = length((lens - vec2<f32>(0.002f, 0.002f)) / vec2<f32>(0.03f, 0.03f));
        fibre = 0.71f + 0.29f * sin(atan2(lens[1u], lens[0u]) * 27f + 4.8f * iris);
        pigment = mix(vec3<f32>(0.009f, 0.01f, 0.009f), vec3<f32>(0.235f, 0.155f, 0.071f) * fibre, vec3(smoothstep(0.89f, 1.09f, pupil) * (1f - smoothstep(0.78f, 1f, iris))));
        cornea = 1f - smoothstep(0.76f, 0.95f, length(lens / vec2<f32>(0.12f, 0.066f)));
        albedo = mix(albedo, pigment, vec3(cornea));
    }
    c = albedo * ((vec3(0.014f) + sky * 1.61f) * (0.24f + 0.76f * top) + unnamed.uMoonCol * 1.72f * max(0f, dot(n, unnamed.uMoon)) + unnamed.uSunCol * 0.94f * max(0f, dot(n, unnamed.uSun)));
    wet = 0.034f + 0.24f * rim + 0.055f * hide[0u] + 0.026f * eye;
    c = c + radiance * wet * smoothstep(-0.38f, 0.28f, R[1u]);
    opening = normalize(vec3<f32>(unnamed.uMythBearing[0u], 0.14f, unnamed.uMythBearing[1u]));
    skyProbeUVD2 = normalize(vec3<f32>(unnamed.uMythBearing[0u], 0.042f, unnamed.uMythBearing[1u]));
    let skyProbeUVValue2 = skyProbeUV(&skyProbeUVD2);
    skyRadianceAtUv2 = skyProbeUVValue2;
    param_8 = 2f;
    let skyRadianceAtValue2 = skyRadianceAt(&skyRadianceAtUv2, &param_8);
    windowLight = min(skyRadianceAtValue2, vec3<f32>(0.92f, 0.92f, 0.92f)) * unnamed.uMythBank[0u];
    halfKey = normalize(opening + v);
    film = pow(max(0f, dot(n, halfKey)), mix(13f, 56f, eye));
    c = c + windowLight * (albedo * (0.13f + 0.82f * max(0f, dot(n, opening))) + vec3(film * (0.095f + 0.23f * rim + 0.24f * eye)));
    skylight = max(radiance, sky * 0.57f);
    sheen = pow(max(0f, dot(n, normalize(v + vec3<f32>(0.08f, 0.91f, 0.39f)))), 12f);
    glints = sheen * (0.2f + 0.42f * hide[0u] + 0.15f * fine[0u]) * (0.4f + 0.6f * resolve);
    c = c + skylight * glints * (1f - eye);
    if cornea > 0f {
        pin = length((lens - vec2<f32>(0.014f, 0.019f)) / vec2<f32>(0.012f, 0.008f));
        c = c + skylight * (1f - smoothstep(0.34f, 1f, pin)) * cornea * 0.92f;
    }
    gloss = mix(37f, 85f, eye);
    c = c + (unnamed.uMoonCol * pow(max(0f, dot(n, normalize(v + unnamed.uMoon))), gloss) + unnamed.uSunCol * pow(max(0f, dot(n, normalize(v + unnamed.uSun))), gloss)) * (0.13f + 0.32f * rim);
    c = mix(unnamed.uFog, c, vec3(exp(-unnamed.uFogDensity * length(vP_1 - unnamed.uEye))));
    let cInput = c;
    o = vec4<f32>(cInput.x, cInput.y, cInput.z, 1f);
    return;
}

@fragment
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(3) vLocal: vec3<f32>, @location(4) @interpolate(flat) vMat: f32, @location(2) vC: vec3<f32>) -> @location(0) vec4<f32> {
    vP_1 = vP;
    vN_1 = vN;
    vLocal_1 = vLocal;
    vMat_1 = vMat;
    vC_1 = vC;
    shadeSwimmer();
    return o;
}
