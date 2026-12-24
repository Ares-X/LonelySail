// Fishing tackle: light wet catches, the reel and net from the same sky and local lamps.
// Hand-maintained WGSL. Preserve the ABI, numeric grouping, and device-portability patches.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uSun: vec3<f32>,
    uMoon: vec3<f32>,
    uDirect: vec3<f32>,
    uMoonlight: vec3<f32>,
    uAmbient: vec3<f32>,
    uLower: vec3<f32>,
    uFog: vec3<f32>,
    uLamp: vec4<f32>,
    uSkinWater: vec4<f32>,
    uMarking: vec4<f32>,
    uSeaTint: vec3<f32>,
    uMirror: f32,
    uTide: f32,
    uDensity: f32,
    uPattern: f32,
    uKind: f32,
}

@group(1) @binding(2)
var uSkyReflection_sampler: sampler;
@group(1) @binding(1)
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

fn skyRadianceAt(uv: vec2<f32>, lod: f32) -> vec3<f32> {
    let reflectedRadiance = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, lod);
    return reflectedRadiance.xyz;
}

// The unbent chart carries handedness. Both the paper plate and the
// moving fish scatter spots in these cells, never across the blind side.
fn flatfishCoat(chart: vec3<f32>, plaice: bool) -> vec3<f32> {
    let eyeSide = chart.y < 1.5f;
    let p = chart.x;
    let u = chart.y - select(2f, 0f, eyeSide);
    let pixel = max(fwidth(p), fwidth(u));
    let m = 0.31f*sin(36f*p + 8f*sin(11f*u)) + 0.35f*sin(27f*u + 13f*p) + 0.24f*sin(85f*p + 67f*u);
    let fine = sin(540f*p + 50f*u) * sin(359f*u + 10.5f*sin(280f*p));
    let fleck = sin(128f*p + 14f*sin(22f*u)) * sin(94f*u + 25f*p);
    let tint = 0.57f + 0.32f*m
        + 0.07f*fine*(1f - smoothstep(0.001f, 0.005f, pixel))
        + 0.10f*fleck*(1f - smoothstep(0.005f, 0.016f, pixel));
    let blind = vec3(0.86f, 0.81f, 0.71f) + vec3(0.064f, 0.073f, 0.09f)*tint;
    var colour = blind;
    if eyeSide {
        let olive = vec3(0.386f, 0.366f, 0.25f) + vec3(0.22f, 0.21f, 0.222f)*tint;
        let brown = vec3(0.358f, 0.347f, 0.28f) + vec3(0.19f, 0.19f, 0.173f)*tint;
        colour = select(brown, olive, plaice);
        let grid = vec2(p, u) * vec2(15f, 14f);
        let cell = floor(grid);
        let hash = fract((7f * cell.x + 11f * cell.y + 3f * cell.x * cell.y) * 0.173f);
        let phase = fract(hash * 17f + 0.37f);
        let centre = vec2(0.5f) + 0.43f * (vec2(hash, phase) - vec2(0.5f));
        let radius = 0.10f + 0.11f * phase;
        let distance = length((fract(grid) - centre) * vec2(1f, 0.87f));
        let softness = 0.04f + min(0.18f, 7f * pixel);
        let face = smoothstep(0.1f, 0.20f, u) * (1f - smoothstep(0.75f, 0.86f, u));
        let spot = (1f - smoothstep(radius - softness, radius + softness, distance))
            * smoothstep(0.16f, 0.44f, hash) * face * (1f - smoothstep(0.024f, 0.063f, pixel));
        let gold = vec3(0.67f, 0.256f, 0.11f) + vec3(0.202f, 0.14f, 0.069f)*phase;
        let clay = vec3(0.23f, 0.212f, 0.16f) + vec3(0.16f, 0.14f, 0.12f)*phase;
        colour = mix(colour, select(clay, gold, plaice), vec3(0.95f, 0.91f, 0.89f)*spot);
    }
    // The artist chart is sRGB before it is multiplied by the linen skin tint.
    let linear = pow((max(colour, vec3(0f)) + vec3(0.055f)) / 1.055f, vec3(2.4f));
    return linear*vec3(.838799f, .775822f, .617207f)*chart.z;
}

@fragment
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(2) vC: vec3<f32>, @location(4) @interpolate(flat) vM: f32, @location(3) vLocal: vec3<f32>, @location(5) @interpolate(flat) schoolWater: vec2<f32>) -> @location(0) vec4<f32> {

    var bodyZ: f32;

    var spotTint: vec3<f32>;
    var darkSpotTint: vec3<f32>;

    var markedCoordinate: f32;

    let mirrorPass = (unnamed.uMirror > 0.5f);
    let belowMirror = mirrorPass && (vP.y < unnamed.uTide);
    // Do not draw the part of the fish under the mirrored waterplane.
    if belowMirror {
        discard;
    }
    let V = normalize((unnamed.uEye - vP));
    var surfaceNormal = normalize(vN);
    if (dot(surfaceNormal, V) < 0f) {
        surfaceNormal = -(surfaceNormal);
    }
    var albedo = vC;
    let patrolFlounder = unnamed.uPattern == 17f;
    if vM == 11f || vM == 12f {
        albedo = flatfishCoat(vC, vM == 11f);
    }
    var shine = 27f;
    var metal = 0.11f;
    let edge = (1f - max(0f, dot(surfaceNormal, V))) * (1f - max(0f, dot(surfaceNormal, V)));
    if (vM == 1f) {
        let fishZ = vLocal.z;
        if (unnamed.uKind == 1f) {
            bodyZ = unnamed.uMarking.x;
        } else {
            bodyZ = 0f;
        }
        let tailCoordinate = fishZ + bodyZ;
        let verticalFin = vLocal.y;
        let flank = (1f - smoothstep(0.23f, 0.31f, tailCoordinate)) * smoothstep(-0.27f, -0.18f, tailCoordinate);
        let bars = sin((((tailCoordinate * 112f) + (2.2f * sin(((47f * verticalFin) + (tailCoordinate * 19f))))) + (1.3f * sin(((tailCoordinate * 61f) + (verticalFin * 25f))))));
        if (unnamed.uPattern == 1f) {
            albedo = (albedo * (1f - (((0.51f * flank) * smoothstep(0.003f, 0.065f, verticalFin)) * smoothstep(0.34f, 0.88f, bars))));
        }
        if (unnamed.uPattern == 2f) {
            albedo = (albedo * (1f - (((0.36f * flank) * smoothstep(0.12f, 0.85f, sin(((46f * tailCoordinate) + sin((verticalFin * 19f)))))) * smoothstep(-0.1f, 0.01f, verticalFin))));
        }
        if (unnamed.uPattern == 7f) {
            albedo = mix(albedo, (albedo * vec3<f32>(0.46f, 0.57f, 0.66f)), vec3(((flank * 0.52f) * smoothstep(0.12f, 0.87f, sin(((63f * tailCoordinate) + (14f * verticalFin)))))));
        }
        if (unnamed.uPattern == 8f) {
            albedo = (albedo * (1f - (((0.42f * flank) * smoothstep(0.19f, 0.85f, cos(((78f * tailCoordinate) - (25f * verticalFin))))) * smoothstep(-0.066f, 0.058f, verticalFin))));
        }
        if (unnamed.uPattern == 9f || patrolFlounder) {
            let patches = sin((((57f * vLocal.x) + (15f * tailCoordinate)) + sin((39f * tailCoordinate)))) * sin(((78f * tailCoordinate) - (22f * vLocal.x)));
            albedo = (albedo * (0.78f + ((0.4f * smoothstep(-0.4f, 0.85f, patches)) * smoothstep(-0.01f, 0.045f, verticalFin))));
            if patrolFlounder {
                // Use the author's flounder chart on the unbent ocular face only.
                let eyeFace = smoothstep(0.004f, 0.030f, vLocal.y);
                albedo = mix(albedo, flatfishCoat(vec3(vLocal.x, 0.5f - vLocal.z, 1f), false), eyeFace);
            }
        }
        if (unnamed.uPattern == 13f) {
            let band = smoothstep(-0.36f, 0.18f, cos((((49f * tailCoordinate) + (2.4f * sin((12f * verticalFin)))) + 1f)));
            albedo = (albedo * (1f - ((0.86f * band) * (1f - smoothstep(0.28f, 0.47f, abs((tailCoordinate - 0.04f)))))));
        }
        let rareCoat = (unnamed.uPattern == 11f);
        let bandedSpecies = rareCoat || (unnamed.uPattern == 12f);
        if bandedSpecies {
            let lateral = 1f - smoothstep(0.001f, 0.005f, abs(((verticalFin - 0.012f) - (0.018f * smoothstep(-0.2f, 0.16f, tailCoordinate)))));
            let side = 1f - smoothstep(0.31f, 0.44f, abs(tailCoordinate));
            if (unnamed.uPattern == 11f) {
                let shoulder = 1f - smoothstep(0.6f, 1f, length(vec2<f32>(((tailCoordinate - 0.17f) / 0.041f), ((verticalFin - 0.042f) / 0.027f))));
                albedo = (albedo * (1f - ((0.72f * max(shoulder, (lateral * 0.7f))) * side)));
            } else {
                albedo = mix(albedo, vec3<f32>(0.49f, 0.48f, 0.39f), vec3(((0.65f * lateral) * side)));
            }
        }
        if (unnamed.uPattern == 10f) {
            albedo = (albedo * (vec3<f32>(0.84f, 0.94f, 1.06f) * (0.93f + (0.07f * sin(((tailCoordinate * 172f) + (28f * verticalFin)))))));
        }
        if (unnamed.uPattern == 5f) {
            albedo = (albedo * (1f - (((0.36f * flank) * (1f - smoothstep(-0.07f, 0f, verticalFin))) * smoothstep(0.36f, 0.89f, cos(((126f * verticalFin) + (tailCoordinate * 5f)))))));
        }
        let firstBarPattern = (unnamed.uPattern == 3f);
        let commonBars = firstBarPattern || (unnamed.uPattern == 4f);
        let commonBarPattern = commonBars;
        let stripedSpecies = commonBarPattern || (unnamed.uPattern == 6f);
        if stripedSpecies {
            var grid = vec2<f32>((tailCoordinate * 39f), (verticalFin * 44f));
            grid.x = (grid.x + (0.48f * floor(grid.y)));
            let cell = floor(grid);
            let jitter = fract((sin(vec2<f32>(dot(cell, vec2<f32>(37.2f, 19.7f)), dot(cell, vec2<f32>(23.4f, 61.2f)))) * 4375f));
            let speckleOffset = ((fract(grid) - vec2(0.5f)) - ((jitter - vec2(0.5f)) * 0.52f)) * vec2<f32>(1f, 1.18f);
            let size = 0.055f + (0.13f * jitter[1u]);
            let spot = (1f - smoothstep(size, (size + 0.09f), length(speckleOffset))) * smoothstep(0.1f, 0.63f, jitter[0u]);
            let baseCoat = albedo;
            if (unnamed.uPattern == 3f) {
                spotTint = vec3<f32>(0.016f, 0.077f, 0.11f);
            } else {
                if (unnamed.uPattern == 6f) {
                    darkSpotTint = vec3<f32>(0.27f, 0.36f, 0.3f);
                } else {
                    darkSpotTint = (albedo * 0.43f);
                }
                spotTint = darkSpotTint;
            }
            albedo = mix(baseCoat, spotTint, vec3((spot * flank)));
        }
        var scaleGrid = vec2<f32>((tailCoordinate * 90f), (verticalFin * 88f));
        let scaleRow = floor(scaleGrid.y);
        scaleGrid.x = (scaleGrid.x + ((scaleRow - (floor((scaleRow / 2f)) * 2f)) * 0.5f));
        let tile = fract(scaleGrid) - vec2(0.5f);
        let pixel = fwidth(scaleGrid);
        let ridge = (1f - smoothstep(0.035f, 0.19f, abs((length((vec2<f32>(tile[0u], (tile[1u] * 0.83f)) + vec2<f32>(0f, 0.18f))) - 0.48f)))) * (1f - smoothstep(0.2f, 0.85f, max(pixel.x, pixel.y)));
        albedo = (albedo * (1f + ((0.16f * ridge) * flank)));
        shine = 74f;
        metal = 0.13f;
        albedo = mix(albedo, (albedo * vec3<f32>(0.76f, 0.98f, 1.14f)), vec3((edge * 0.64f)));
    } else {
        if (vM == 8f) {
            metal = 0.08f;
            shine = 103f;
        } else {
            if (vM == 2f) {
                // Fine ribs fan from the peduncle and run aft on fin webs.
                // Fade them before a pair of rays is smaller than a pixel.
                let aft = smoothstep(0.32f, 0.41f, -vLocal.z);
                let fin = mix(vLocal.z - 0.22f*abs(vLocal.y), vLocal.y, aft);
                let ray = 128f * fin;
                let relief = pow(max(cos(6.283185f*ray), 0f), 4f);
                let visible = 1f - smoothstep(0.24f, 0.60f, fwidth(ray));
                if unnamed.uKind == 1f {
                    albedo *= 1f + visible*(0.56f*relief - 0.12f);
                }
                metal = 0.18f;
                shine = 21f;
            } else {
                if (vM == 3f) {
                    metal = 0.44f;
                    shine = 80f;
                } else {
                    if (vM == 4f) {
                        albedo = (albedo * (0.91f + (0.09f * sin(((vLocal.z * 214f) + (1.4f * sin((vLocal.x * 370f))))))));
                        metal = 0.035f;
                    } else {
                        if (vM == 7f) {
                            let facetUV = vLocal.xz * 280f;
                            let facetCell = floor(facetUV);
                            let facetOffset = (fract(facetUV) - vec2(0.5f)) + vec2((0.13f * sin(dot(facetCell, vec2<f32>(2.7f, 6.1f)))));
                            let dent = 1f - smoothstep(0.06f, 0.46f, length(facetOffset));
                            albedo = (albedo * (1f - (0.19f * dent)));
                            shine = 38f;
                            metal = 0.53f;
                        } else {
                            if (vM == 5f) {
                                // A two-direction thread pattern cuts holes in the net without more geometry.
                                let netUV = vec2<f32>((vLocal.z + (0.82f * vLocal.x)), (vLocal.z - (0.82f * vLocal.x))) * 17f;
                                let netCell = fract(netUV);
                                let netEdge = min(netCell, (vec2(1f) - netCell));
                                if (min(netEdge[0u], netEdge[1u]) > 0.04f) {
                                    discard;
                                }
                                albedo = (vec3<f32>(0.034f, 0.058f, 0.044f) * (0.78f + (0.22f * cos((netUV.x * 3.14f)))));
                                metal = 0.023f;
                            }
                        }
                    }
                }
            }
        }
    }
    let isCatch = (unnamed.uKind == 1f);
    var paintedCatchMaterial = isCatch;
    if isCatch {
        let isScaledSkin = (vM == 1f);
        let canMarkSkin = isScaledSkin || (vM == 8f);
        paintedCatchMaterial = canMarkSkin;
    }
    let caughtFishMaterial = paintedCatchMaterial;
    let paintMarkings = caughtFishMaterial && (unnamed.uMarking.w > 0f);
    if paintMarkings {
        if (unnamed.uPattern == 9f || patrolFlounder) {
            markedCoordinate = vLocal.x;
        } else {
            markedCoordinate = vLocal.y;
        }
        let y_1 = markedCoordinate;
        var fleckUV = vec2<f32>(((vLocal.z - unnamed.uMarking.y) / unnamed.uMarking.w), ((y_1 - unnamed.uMarking.z) / (0.22f * unnamed.uMarking.w)));
        fleckUV.y = (fleckUV.y + (fleckUV.x * (0.35f + (unnamed.uMarking.x * 21f))));
        var flecks = max((1f - smoothstep(0.4f, 1f, dot(fleckUV, fleckUV))), (0.76f * (1f - smoothstep(0.08f, 0.64f, dot((fleckUV - vec2<f32>(1.36f, 0.75f)), (fleckUV - vec2<f32>(1.36f, 0.75f)))))));
        if (unnamed.uPattern == 9f || patrolFlounder) {
            flecks = (flecks * smoothstep(0f, 0.02f, vLocal.y));
        }
        albedo = (albedo * (1f - (0.43f * flecks)));
    }
    var lambert = mix(unnamed.uLower, unnamed.uAmbient, vec3((0.3f + (0.7f * max(surfaceNormal[1u], 0f))))) * 0.86f;
    lambert = (lambert + ((unnamed.uDirect * (0.055f + (0.55f * max(dot(surfaceNormal, unnamed.uSun), 0f)))) + (unnamed.uMoonlight * (0.13f + (0.53f * max(dot(surfaceNormal, unnamed.uMoon), 0f))))));
    let lamp = unnamed.uLamp.xyz - vP;
    let lampLight = unnamed.uLamp.w / (1f + (dot(lamp, lamp) * 0.44f));
    var shadedColor = albedo * (lambert + ((vec3<f32>(0.62f, 0.41f, 0.22f) * lampLight) * (0.4f + (0.6f * max(dot(surfaceNormal, normalize(lamp)), 0f)))));
    shadedColor = (shadedColor + (((unnamed.uDirect * pow(max(dot(surfaceNormal, normalize((V + unnamed.uSun))), 0f), shine)) + (unnamed.uMoonlight * pow(max(dot(surfaceNormal, normalize((V + unnamed.uMoon))), 0f), (shine * 0.7f)))) * metal));
    shadedColor = (shadedColor + ((unnamed.uAmbient * (metal * edge)) * 0.64f));
    if (unnamed.uKind == 3f) {
        // Thin filaments catch the sky and the deck light even at grazing
        // angles. vC already includes the finer leader's coverage.
        let dusk = 1f - smoothstep(-0.14f, 0.22f, unnamed.uSun.y);
        let thread = vec3(0.155f, 0.18f, 0.19f)*dusk + vec3(0.35f, 0.24f, 0.13f)*lampLight;
        shadedColor += vC * thread;
    }
    if (vM == 1f) {
        let refl = reflect(-(V), surfaceNormal);
        let silver = smoothstep(-0.05f, 0.09f, -(vLocal.y)) * (0.5f + (0.5f * edge));
        let reflectedUV = vec2<f32>(((atan2(refl[0u], refl[2u]) / 6.2831855f) + 0.5f), (asin(clamp(refl[1u], 0f, 1f)) / 1.5707963f));
        let sky = skyRadianceAt(reflectedUV, 2.8f);
        shadedColor = (shadedColor + (mix((unnamed.uLower * 0.28f), sky, vec3(smoothstep(-0.08f, 0.4f, refl[1u]))) * ((0.037f + (0.095f * silver)) + (0.045f * edge))));
    }
    if (vM == 6f) {
        shadedColor = (shadedColor + (vC * (0.3f + (0.45f * (1f - smoothstep(-0.08f, 0.08f, unnamed.uSun.y))))));
    }
    let skinWater = select(unnamed.uSkinWater, vec4<f32>(0f, 0f, schoolWater), schoolWater.y > 0f);
    let canWet = (unnamed.uKind == 1f);
    let applyWaterline = canWet && (skinWater.w > 0f);
    if applyWaterline {
        let immersion = (dot(skinWater.xy, vP.xz) + skinWater.z) - vP.y;
        let wet = smoothstep(-0.009f, 0.02f, immersion);
        let submerged = smoothstep(0f, 1f, (immersion * skinWater.w));
        shadedColor = mix(shadedColor, ((shadedColor * vec3<f32>(0.36f, 0.64f, 0.68f)) + (unnamed.uSeaTint * (0.36f + (submerged * 0.57f)))), vec3((wet * (0.81f + (0.19f * submerged)))));
        let skinPixel = fwidth(immersion);
        shadedColor = (shadedColor + ((unnamed.uAmbient * (1f - smoothstep(0f, (0.011f + skinPixel), abs(immersion)))) * 0.16f));
    }
    let fog = 1f - exp((-(length((vP - unnamed.uEye))) * unnamed.uDensity));
    let foggedColor = mix(shadedColor, unnamed.uFog, vec3(fog));
    return vec4<f32>(foggedColor.x, foggedColor.y, foggedColor.z, 1f);
}
