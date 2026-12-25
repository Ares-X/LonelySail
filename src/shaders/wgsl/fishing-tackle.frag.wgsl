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
    uAxis: vec3<f32>,
    uMirror: f32,
    uTide: f32,
    uDensity: f32,
    uPattern: f32,
    uKind: f32,
    uLightVP: mat4x4<f32>,
}

@group(1) @binding(2)
var uSkyReflection_sampler: sampler;
@group(1) @binding(1)
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(4)
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(3)
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

fn skyRadianceAt(uv: vec2<f32>, lod: f32) -> vec3<f32> {
    let reflectedRadiance = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, lod);
    return reflectedRadiance.xyz;
}

// What the ship's own sails, spars and deckhouse leave of the light.
fn underSail(world: vec3<f32>) -> f32 {
    let p = (unnamed.uLightVP * vec4<f32>(world, 1f)).xyz * 0.5f + vec3(0.5f);
    if (any(p <= vec3(0f)) || any(p >= vec3(1f))) { return 1f; }
    let texel = 1.3f / vec2<f32>(textureDimensions(uBoatShadow_image, 0i));
    var visibility = 0f;
    for (var x = -1f; x <= 1f; x += 2f) {
        for (var y = -1f; y <= 1f; y += 2f) {
            visibility += textureSampleCompareLevel(uBoatShadow_image, uBoatShadow_sampler, p.xy + vec2<f32>(x, y) * texel, 0i, p.z - 0.00035f);
        }
    }
    return mix(1f, 0.25f * visibility, smoothstep(0f, 0.046f, max(unnamed.uSun.y, unnamed.uMoon.y)));
}

fn grain(at: vec3<f32>) -> f32 {
    let cell = floor(at);
    let f = at - cell;
    let w = f * f * (3f - 2f * f);
    let base = dot(cell, vec3(127.1f, 311.7f, 74.7f));
    let low = fract(sin(vec4(base, base + 127.1f, base + 311.7f, base + 438.8f)) * 4375.85f);
    let high = fract(sin(vec4(base, base + 127.1f, base + 311.7f, base + 438.8f) + vec4(74.7f)) * 4375.85f);
    let plane = mix(low, high, w.z);
    return mix(mix(plane.x, plane.y, w.x), mix(plane.z, plane.w, w.x), w.y);
}

// Tilt a normal by the slope of a relief given in metres at each pixel.
fn relieved(normal: vec3<f32>, at: vec3<f32>, relief: f32) -> vec3<f32> {
    let px = dpdx(at);
    let py = dpdy(at);
    let r1 = cross(py, normal);
    let r2 = cross(normal, px);
    let area = dot(px, r1);
    let slope = sign(area) * (dpdx(relief) * r1 + dpdy(relief) * r2);
    return normalize(max(abs(area), 1e-12f) * normal - slope);
}

// The sky in a direction, closed off by the dark sea below the horizon.
fn mirrored(direction: vec3<f32>, lod: f32) -> vec3<f32> {
    let uv = vec2<f32>(atan2(direction.x, direction.z) / 6.2831855f + 0.5f, asin(clamp(direction.y, 0f, 1f)) / 1.5707963f);
    return mix(unnamed.uLower * 0.34f, skyRadianceAt(uv, lod), smoothstep(-0.10f, 0.16f, direction.y));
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
    // gloss: share of clear sky in a wet or polished face. polish: how blurred it is.
    var gloss = 0f;
    var polish = 3f;
    var tintedMirror = 0f;
    let detail = 1f - smoothstep(0.0004f, 0.0022f, length(fwidth(vLocal)));
    if vM == 3f {
        // Brass and bronze that has lived in salt air: bright on the edges, dull where nobody rubs it.
        let bloom = grain(vLocal * 210f) * 0.6f + grain(vLocal * 640f) * 0.4f;
        albedo *= mix(1f, 0.72f + 0.42f * bloom, detail);
        // A little green sits where the metal stays wet.
        let salt = smoothstep(0.56f, 0.80f, grain(vLocal * 74f + vec3(3f)));
        albedo = mix(albedo, vec3(0.085f, 0.135f, 0.100f), 0.42f * salt * f32(unnamed.uKind != 1f));
        gloss = 0.46f - 0.26f * salt;
        tintedMirror = 1f;
        polish = 2.2f + 1.6f * bloom;
    } else if vM == 14f {
        // Varnished cane and hardwood: long fibres under a clear coat.
        let fibre = grain(vec3(vLocal.xy * 900f, vLocal.z * 26f)) - 0.5f;
        let pore = grain(vec3(vLocal.xy * 1700f, vLocal.z * 90f));
        albedo *= mix(1f, 1f + 0.34f * fibre - 0.30f * smoothstep(0.72f, 0.95f, pore), detail);
        gloss = 0.05f;
        polish = 1.4f;
        shine = 190f;
        metal = 0.42f;
    } else if vM == 15f {
        // Cork: pale crumbs, darker seams between rings, pits worn smooth by the palm.
        let crumb = grain(vLocal * 520f) * 0.6f + grain(vLocal * 1300f) * 0.4f;
        let pit = smoothstep(0.70f, 0.84f, grain(vLocal * vec3(430f, 430f, 260f) + vec3(7f)));
        let seam = 1f - smoothstep(0f, 0.0007f, abs(fract(vLocal.z / 0.0127f) - 0.5f) * 0.0127f);
        albedo *= mix(1f, 0.80f + 0.42f * crumb - 0.52f * pit - 0.26f * seam, detail);
        surfaceNormal = relieved(surfaceNormal, vP, -0.00035f * pit * detail);
        shine = 12f;
        metal = 0.02f;
    } else if vM == 16f {
        // Glove leather: fine creases, rubbed paler on the high places, still damp.
        let crease = grain(vLocal * vec3(260f, 260f, 420f)) * 0.55f + grain(vLocal * 780f) * 0.45f;
        albedo *= mix(1f, 0.74f + 0.50f * crease, detail);
        surfaceNormal = relieved(surfaceNormal, vP, 0.00016f * crease * detail);
        gloss = 0.018f;
        polish = 4f;
        shine = 16f;
        metal = 0.045f;
    } else if vM == 17f {
        let pore = grain(vLocal * 900f);
        albedo *= mix(1f, 0.93f + 0.13f * pore, detail);
        surfaceNormal = relieved(surfaceNormal, vP, 0.00010f * pore * detail);
        gloss = 0.02f;
        polish = 3.6f;
        shine = 34f;
        metal = 0.05f;
    } else if vM == 18f {
        // Waxed canvas: a plain weave with a little nap.
        let around = atan2(vLocal.y, vLocal.x) * 0.06f;
        let weave = sin(vLocal.z * 5200f * 0.42f) * sin(around * 5200f);
        let nap = grain(vec3(around * 90f, vLocal.z * 34f, 3f));
        albedo *= 1f + 0.16f * weave * (1f - smoothstep(0.0002f, 0.0011f, length(fwidth(vLocal)))) + 0.24f * (nap - 0.5f);
        shine = 9f;
        metal = 0.018f;
    } else if vM == 19f {
        // Silk under varnish, or line lying in turns.
        let turns = cos(vLocal.z * 6.2831853f / 0.00062f);
        let fine = 1f - smoothstep(0.00012f, 0.0004f, fwidth(vLocal.z));
        albedo *= 1f + 0.22f * turns * fine;
        gloss = 0.03f;
        polish = 2.4f;
        shine = 70f;
        metal = 0.16f;
    }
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
        if (unnamed.uPattern == 14f) {
            // Stripes along the back, following its curve a little towards the tail.
            let stripe = smoothstep(0.10f, 0.86f, cos(((158f * verticalFin) - (4f * tailCoordinate)) + 0.4f));
            albedo = (albedo * (1f - (((0.44f * flank) * smoothstep(-0.034f, 0.004f, verticalFin)) * stripe)));
        }
        if (unnamed.uPattern == 15f) {
            // One row of dark spots behind the gill, fading out before the tail.
            let along = tailCoordinate * 21f;
            let row = length(vec2<f32>(((fract(along) - 0.5f) / 21f), ((verticalFin - 0.022f) * 0.9f)));
            albedo = (albedo * (1f - (((0.62f * flank) * (1f - smoothstep(0.006f, 0.011f, row))) * smoothstep(-0.10f, 0.02f, tailCoordinate))));
        }
        if (unnamed.uPattern == 16f) {
            let band = smoothstep(-0.05f, 0.35f, cos((46f * tailCoordinate) + 0.8f));
            albedo = mix(albedo, vec3<f32>(0.035f, 0.055f, 0.085f), vec3((0.80f * band) * (1f - smoothstep(0.26f, 0.36f, abs(tailCoordinate + 0.02f)))));
        }
        if (unnamed.uPattern == 18f) {
            // Armour plates with dark seams.
            let a = abs(sin((46f * tailCoordinate) + (46f * verticalFin)));
            let b = abs(sin((46f * tailCoordinate) - (46f * verticalFin)));
            albedo = (albedo * (0.34f + (0.66f * smoothstep(0.05f, 0.30f, min(a, b)))));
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
        // Overlapping scales lie towards the tail. Their free edges catch the light one by one.
        var scaleGrid = vec2<f32>(tailCoordinate * 74f, verticalFin * 82f);
        let scaleRow = floor(scaleGrid.y);
        scaleGrid.x += (scaleRow - 2f * floor(scaleRow * 0.5f)) * 0.5f;
        let tile = fract(scaleGrid) - vec2(0.5f);
        let pixel = max(fwidth(scaleGrid.x), fwidth(verticalFin) * 82f);
        let scaleDetail = (1f - smoothstep(0.16f, 0.62f, pixel)) * (1f - smoothstep(0.24f, 0.33f, fishZ)) * smoothstep(-0.40f, -0.30f, fishZ);
        let rim = length(vec2<f32>(tile.x - 0.16f, tile.y * 0.92f));
        let lip = 1f - smoothstep(0.035f, 0.13f, abs(rim - 0.50f));
        let plate = 1f - smoothstep(0f, 0.52f, rim);
        let shade = fract(sin(dot(floor(scaleGrid), vec2(12.99f, 78.23f))) * 437.58f) - 0.5f;
        albedo *= 1f + scaleDetail * (0.20f * plate - 0.17f * lip + 0.16f * shade);
        surfaceNormal = normalize(surfaceNormal + scaleDetail * (0.13f * shade * unnamed.uAxis - 0.16f * tile.y * lip * vec3(0f, 1f, 0f)));
        shine = 150f;
        metal = 0.20f;
        gloss = 0.045f;
        polish = 1.6f;
    } else {
        if (vM == 8f) {
            metal = 0.20f;
            shine = 170f;
            gloss = 0.05f;
            polish = 1.5f;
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
                    gloss = 0.03f;
                    polish = 2.4f;
                }
                metal = 0.18f;
                shine = 46f;
            } else {
                if (vM == 3f) {
                    metal = 0.62f;
                    shine = 120f;
                    if unnamed.uKind == 1f {
                        // An eye is a wet lens, not a brass button.
                        gloss = 0.06f;
                        tintedMirror = 0f;
                        polish = 0.6f;
                        shine = 420f;
                        metal = 0.9f;
                    }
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
                                let netUV = vec2(vC.x + vC.y, vC.x - vC.y) * 0.5f;
                                let netCell = fract(netUV);
                                let netEdge = min(netCell, (vec2(1f) - netCell));
                                // Knots sit where the diagonals cross. Far off, a cord never gets thinner than its pixel.
                                let knot = 0.035f * (1f - smoothstep(0.05f, 0.16f, max(netEdge.x, netEdge.y)));
                                if min(netEdge.x, netEdge.y) > max(0.045f + knot, 0.42f * fwidth(netUV.x)) {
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
    let beam = underSail(vP);
    let sunlight = unnamed.uDirect * select(1f, beam, unnamed.uSun.y >= unnamed.uMoon.y);
    let moonlight = unnamed.uMoonlight * select(beam, 1f, unnamed.uSun.y >= unnamed.uMoon.y);
    lambert = (lambert + ((sunlight * (0.055f + (0.55f * max(dot(surfaceNormal, unnamed.uSun), 0f)))) + (moonlight * (0.13f + (0.53f * max(dot(surfaceNormal, unnamed.uMoon), 0f))))));
    // Metal gives most of its light back as a reflection, not as paint.
    lambert *= 1f - 0.42f * tintedMirror;
    let lamp = unnamed.uLamp.xyz - vP;
    let lampLight = unnamed.uLamp.w / (1f + (dot(lamp, lamp) * 0.44f));
    var shadedColor = albedo * (lambert + ((vec3<f32>(0.62f, 0.41f, 0.22f) * lampLight) * (0.4f + (0.6f * max(dot(surfaceNormal, normalize(lamp)), 0f)))));
    shadedColor = (shadedColor + (((sunlight * pow(max(dot(surfaceNormal, normalize((V + unnamed.uSun))), 0f), shine)) + (moonlight * pow(max(dot(surfaceNormal, normalize((V + unnamed.uMoon))), 0f), (shine * 0.7f)))) * metal));
    shadedColor = (shadedColor + ((unnamed.uAmbient * (metal * edge)) * 0.64f));
    if (unnamed.uKind == 3f) {
        // Thin filaments catch the sky and the deck light even at grazing
        // angles. vC already includes the finer leader's coverage.
        let dusk = 1f - smoothstep(-0.14f, 0.22f, unnamed.uSun.y);
        let thread = vec3(0.155f, 0.18f, 0.19f)*dusk + vec3(0.35f, 0.24f, 0.13f)*lampLight;
        shadedColor += vC * thread;
    }
    let facing = max(dot(surfaceNormal, V), 0f);
    let bounce = reflect(-V, surfaceNormal);
    let isFin = unnamed.uKind == 1f && vM == 2f;
    if unnamed.uKind == 1f && (vM == 1f || vM == 8f) {
        // Guanine in the flank is a stack of tiny mirrors: it borrows the colour of the sky and shifts with the angle.
        let light = clamp(1.9f * dot(vC, vec3(0.30f, 0.52f, 0.18f)), 0f, 1f);
        let silver = light * (0.35f + 0.65f * smoothstep(0.060f, -0.030f, vLocal.y));
        let shift = 0.5f + 0.5f * cos(6.2831853f * (vec3(0.02f, 0.36f, 0.66f) + 1.15f * facing + 3.4f * vLocal.y + 0.35f * vLocal.z));
        let sky = mirrored(bounce, 3.1f);
        let sheen = mix(vec3(dot(sky, vec3(0.3f, 0.5f, 0.2f))), sky, 0.45f);
        shadedColor += sheen * mix(vec3(1f), 0.72f + 0.62f * shift, 0.62f) * (0.05f + 0.30f * silver) * (0.55f + 0.45f * edge);
        shadedColor *= mix(vec3(1f), 0.86f + 0.28f * shift, 0.34f * (1f - facing) + 0.12f);
    }
    if isFin {
        // Thin webs glow when the light is behind them.
        let through = max(dot(-surfaceNormal, unnamed.uSun), 0f);
        shadedColor += vC * sunlight * 0.42f * through;
    }
    if gloss > 0f {
        let fresnel = gloss + (1f - gloss) * pow(1f - facing, 5f) * select(0.62f, 1f, tintedMirror > 0f);
        let tint = mix(vec3(1f), albedo * 1.9f, tintedMirror * (1f - pow(1f - facing, 5f)));
        shadedColor += mirrored(bounce, polish) * fresnel * tint;
        // Lamp and hearth pick out the same wet faces at night.
        shadedColor += vec3<f32>(0.62f, 0.41f, 0.22f) * lampLight * tint * (gloss + 0.12f) * pow(max(dot(bounce, normalize(lamp)), 0f), 0.4f * shine);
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
