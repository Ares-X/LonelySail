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

struct FlatfishMark {
    center: vec2<f32>,
    radius: f32,
    intensity: f32,
    phase: f32,
}
// Fixed seed placements from the two authored sectional profiles. This stores
// the position and shape parameters, not pixels or a sampled texture.
const flatfishMarks = array<FlatfishMark, 66>(
    FlatfishMark(vec2(.021187f, .848592f), .012192f, .856332f, .521953f), FlatfishMark(vec2(.009773f, .572924f), .017091f, .682757f, 2.61521f),
    FlatfishMark(vec2(-.029197f, .742371f), .007517f, .880279f, .385082f), FlatfishMark(vec2(-.081369f, .253721f), .007875f, .475813f, 4.436393f),
    FlatfishMark(vec2(-.02312f, .848036f), .007002f, .679547f, 2.942649f), FlatfishMark(vec2(.140953f, .268915f), .013254f, .612437f, 4.24378f),
    FlatfishMark(vec2(.014833f, .471881f), .008517f, .976708f, 2.27187f), FlatfishMark(vec2(.002207f, .277298f), .014672f, .635628f, 2.487027f),
    FlatfishMark(vec2(.003128f, .79428f), .009541f, .64477f, 5.123792f), FlatfishMark(vec2(.142877f, .590494f), .017315f, .591782f, .270786f),
    FlatfishMark(vec2(.080352f, .342095f), .018099f, .929555f, 4.246461f), FlatfishMark(vec2(-.080377f, .612819f), .007051f, .46203f, 4.837552f),
    FlatfishMark(vec2(.023133f, .513102f), .010533f, .688068f, 5.747985f), FlatfishMark(vec2(-.165575f, .459451f), .016855f, .710608f, 5.2163f),
    FlatfishMark(vec2(-.004183f, .707085f), .012068f, .962003f, 4.657319f), FlatfishMark(vec2(-.17989f, .367072f), .007768f, .778308f, 3.265851f),
    FlatfishMark(vec2(.067183f, .740437f), .008421f, .902384f, 2.978608f), FlatfishMark(vec2(.133645f, .486641f), .007439f, .468202f, 5.10075f),
    FlatfishMark(vec2(.097453f, .207701f), .008992f, .390973f, 3.771415f), FlatfishMark(vec2(-.054201f, .57258f), .009813f, .638189f, 5.863823f),
    FlatfishMark(vec2(.08945f, .709277f), .007138f, .510423f, 1.435633f), FlatfishMark(vec2(-.04532f, .239636f), .008498f, .611857f, 1.113174f),
    FlatfishMark(vec2(-.134529f, .382987f), .007353f, .453303f, 4.248068f), FlatfishMark(vec2(-.115441f, .318682f), .008773f, .645788f, 4.41653f),
    FlatfishMark(vec2(-.065572f, .197341f), .007078f, .939175f, .609637f), FlatfishMark(vec2(-.053146f, .525388f), .007001f, .517888f, 2.649741f),
    FlatfishMark(vec2(.140677f, .452068f), .007485f, .553906f, 3.497708f), FlatfishMark(vec2(-.138105f, .24069f), .008444f, .507825f, .973817f),
    FlatfishMark(vec2(.030299f, .40842f), .009395f, .985237f, .046829f), FlatfishMark(vec2(-.016383f, .197447f), .008017f, .644563f, 1.110751f),
    FlatfishMark(vec2(-.005651f, .439569f), .00901f, .743222f, 5.104334f), FlatfishMark(vec2(.161809f, .531849f), .007145f, .729801f, 1.682654f),
    FlatfishMark(vec2(.11696f, .523936f), .008418f, .543826f, 6.156711f), FlatfishMark(vec2(.019681f, .848592f), .012192f, .856332f, .521953f),
    FlatfishMark(vec2(.009876f, .572924f), .0195f, .135f, 2.61521f), FlatfishMark(vec2(-.024359f, .742371f), .007517f, .880279f, .385082f),
    FlatfishMark(vec2(-.056079f, .253721f), .007875f, .475813f, 4.436393f), FlatfishMark(vec2(-.012605f, .507773f), .007198f, .965684f, 4.358042f),
    FlatfishMark(vec2(.046378f, .432963f), .009314f, .723053f, 2.146087f), FlatfishMark(vec2(.069928f, .529185f), .009108f, .631452f, 5.00287f),
    FlatfishMark(vec2(-.0327f, .433118f), .017437f, .740055f, 2.777712f), FlatfishMark(vec2(-.058518f, .612819f), .007051f, .46203f, 4.837552f),
    FlatfishMark(vec2(.111115f, .517272f), .009118f, .432949f, 5.470624f), FlatfishMark(vec2(.075438f, .68904f), .010453f, .419076f, 1.682339f),
    FlatfishMark(vec2(-.037834f, .195458f), .012268f, .707064f, 5.132225f), FlatfishMark(vec2(-.046076f, .507361f), .007187f, .617161f, 2.787154f),
    FlatfishMark(vec2(-.039543f, .770902f), .007214f, .885204f, 3.978194f), FlatfishMark(vec2(.098502f, .450864f), .009297f, .860307f, 5.938417f),
    FlatfishMark(vec2(-.12208f, .44225f), .009409f, .439012f, 2.102248f), FlatfishMark(vec2(-.103025f, .382987f), .007353f, .453303f, 4.248068f),
    FlatfishMark(vec2(-.083551f, .333f), .016f, .145f, 4.41653f), FlatfishMark(vec2(-.020654f, .682802f), .010415f, .622116f, 1.312497f),
    FlatfishMark(vec2(-.140973f, .409359f), .007527f, .437328f, 5.656669f), FlatfishMark(vec2(.019237f, .250978f), .011998f, .89782f, 3.145174f),
    FlatfishMark(vec2(.042852f, .471769f), .008772f, .946277f, 3.431124f), FlatfishMark(vec2(.121808f, .563541f), .008271f, .685326f, .514571f),
    FlatfishMark(vec2(.132218f, .476901f), .007001f, .401165f, 2.559557f), FlatfishMark(vec2(-.025134f, .375209f), .007406f, .618364f, 3.077749f),
    FlatfishMark(vec2(-.028266f, .832442f), .007334f, .701144f, 6.011111f), FlatfishMark(vec2(.130587f, .356478f), .007058f, .663737f, 1.668973f),
    FlatfishMark(vec2(-.060178f, .671351f), .007108f, .649157f, 4.012413f), FlatfishMark(vec2(-.029053f, .30779f), .007f, .72836f, 3.969423f),
    FlatfishMark(vec2(.031381f, .390472f), .007856f, .607993f, 6.227363f), FlatfishMark(vec2(.087649f, .345f), .0175f, .205f, 5.492228f),
    FlatfishMark(vec2(.103652f, .269437f), .015026f, .650985f, 5.408343f), FlatfishMark(vec2(-.097732f, .486199f), .01239f, .649904f, 4.011521f),
);
// Ten longitudinal bins per profile bound each fragment to the overlapping
// spots only. Indices in each bin retain the author's placement order.
const flatfishMarkRanges = array<vec2<u32>, 20>(
    vec2(0u, 0u), vec2(0u, 3u), vec2(3u, 11u), vec2(11u, 17u), vec2(17u, 24u),
    vec2(24u, 33u), vec2(33u, 38u), vec2(38u, 43u), vec2(43u, 46u), vec2(46u, 46u),
    vec2(46u, 46u), vec2(46u, 47u), vec2(47u, 52u), vec2(52u, 62u), vec2(62u, 74u),
    vec2(74u, 82u), vec2(82u, 87u), vec2(87u, 91u), vec2(91u, 93u), vec2(93u, 93u),
);
const flatfishMarkIndices = array<u32, 93>(
    18u, 24u, 29u, 3u, 5u, 7u, 18u, 21u, 24u, 27u, 29u, 7u, 10u, 15u, 22u,
    23u, 28u, 6u, 12u, 13u, 17u, 26u, 28u, 30u, 1u, 9u, 11u, 12u, 17u, 19u,
    25u, 31u, 32u, 1u, 9u, 11u, 14u, 20u, 2u, 8u, 14u, 16u, 20u, 0u, 4u,
    8u, 44u, 36u, 44u, 53u, 61u, 64u, 40u, 49u, 50u, 52u, 57u, 59u, 61u, 62u,
    63u, 64u, 37u, 38u, 40u, 42u, 45u, 47u, 48u, 52u, 54u, 56u, 62u, 65u, 34u,
    37u, 39u, 41u, 42u, 45u, 55u, 65u, 34u, 41u, 43u, 51u, 60u, 35u, 43u, 46u,
    51u, 33u, 58u,
);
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
        let range = flatfishMarkRanges[u32(clamp(floor(10f*u), 0f, 9f)) + select(10u, 0u, plaice)];
        for (var i = range.x; i < range.y; i += 1u) {
            let mark = flatfishMarks[flatfishMarkIndices[i]];
            let q = (vec2(p, u) - mark.center) / mark.radius;
            let delta = vec2(0.97f*q.x + 0.15f*q.y, 0.84f*q.y);
            let distance2 = dot(delta, delta);
            if distance2 >= 2.94f {
                continue;
            }
            let a = atan2(q.y, q.x + select(0f, 0.000001f, distance2 == 0f));
            let rim = 1f + 0.13f*sin(3f*a + mark.phase) + 0.10f*sin(5f*a - 2f*mark.phase);
            let softness = min(0.27f, 0.5f*pixel/mark.radius);
            let d = sqrt(distance2);
            let core = 1f - smoothstep(0.72f*rim - softness, 0.99f*rim + softness, d);
            let halo = smoothstep(0.69f*rim, 0.88f*rim, d) * (1f - smoothstep(rim, 1.39f*rim, d));
            let gold = vec3(0.67f, 0.256f, 0.11f) + vec3(0.202f, 0.14f, 0.069f)*mark.intensity;
            let clay = vec3(0.312f, 0.283f, 0.235f) + vec3(0.23f, 0.20f, 0.15f)*mark.intensity;
            colour = mix(colour*(vec3(1f) - vec3(0.19f, 0.16f, 0.15f)*halo),
                         select(clay, gold, plaice), vec3(0.95f, 0.91f, 0.89f)*core);
        }
    }
    // The artist chart is sRGB before it is multiplied by the linen skin tint.
    let linear = pow((max(colour, vec3(0f)) + vec3(0.055f)) / 1.055f, vec3(2.4f));
    return linear*vec3(.838799f, .775822f, .617207f)*chart.z;
}

// Coordinates are the undeformed mesh: both eyes are on local +Y even during a roll.
fn flatfishEyeCoat(colour: vec3<f32>, local: vec3<f32>, orange: bool) -> vec3<f32> {
    let ocular = smoothstep(0.004f, 0.030f, local.y);
    let grain = sin(57f * local.x + 15f * local.z + sin(39f * local.z)) * sin(78f * local.z - 22f * local.x);
    let base = colour * mix(1f, 0.83f + 0.29f * smoothstep(-0.5f, 0.8f, grain), ocular);
    // Stagger varied markings rather than stamping a regular grid on the fish.
    let grid = local.xz * vec2<f32>(23f, 21f);
    let cell = floor(grid);
    let hash = fract((7f * cell.x + 11f * cell.y + 3f * cell.x * cell.y) * 0.173f);
    let phase = fract(hash * 17f + 0.37f);
    let center = vec2<f32>(0.5f) + 0.43f * (vec2<f32>(hash, phase) - vec2<f32>(0.5f));
    let radius = 0.12f + 0.10f * phase;
    let markDistance = length((fract(grid) - center) * vec2<f32>(1f, 0.87f));
    let footprint = max(fwidth(grid.x), fwidth(grid.y));
    let fade = 1f - smoothstep(0.37f, 0.95f, footprint);
    let face = smoothstep(-0.33f, -0.20f, local.z) * (1f - smoothstep(0.21f, 0.32f, local.z));
    let mark = (1f - smoothstep(radius, radius + 0.08f, markDistance)) * smoothstep(0.19f, 0.48f, hash);
    let tint = select(base * 0.64f, vec3<f32>(0.37f, 0.104f, 0.026f), orange);
    return mix(base, tint, 0.72f * mark * ocular * face * fade);
}

@fragment
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(2) vC: vec3<f32>, @location(4) @interpolate(flat) vM: f32, @location(3) vLocal: vec3<f32>, @location(5) @interpolate(flat) schoolWater: vec2<f32>) -> @location(0) vec4<f32> {

    var bodyZ: f32;

    var spotTint: vec3<f32>;
    var darkSpotTint: vec3<f32>;

    var markedCoordinate: f32;

    let mirrorPass = (unnamed.uMirror > 0.5f);
    let belowMirror = mirrorPass && (vP.y < 0f);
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
    let splitFlatfish = unnamed.uPattern == 16f || unnamed.uPattern == 17f;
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
        if (unnamed.uPattern == 9f) {
            let patches = sin((((57f * vLocal.x) + (15f * tailCoordinate)) + sin((39f * tailCoordinate)))) * sin(((78f * tailCoordinate) - (22f * vLocal.x)));
            albedo = (albedo * (0.78f + ((0.4f * smoothstep(-0.4f, 0.85f, patches)) * smoothstep(-0.01f, 0.045f, verticalFin))));
        } else if splitFlatfish {
            albedo = flatfishEyeCoat(albedo, vLocal, unnamed.uPattern == 16f);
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
        // Both derivatives stay in the original material path to retain its antialiasing.
        let scalePixelX = fwidth(scaleGrid);
        let scalePixelY = fwidth(scaleGrid);
        let ridge = (1f - smoothstep(0.035f, 0.19f, abs((length((vec2<f32>(tile[0u], (tile[1u] * 0.83f)) + vec2<f32>(0f, 0.18f))) - 0.48f)))) * (1f - smoothstep(0.2f, 0.85f, max(scalePixelX.x, scalePixelY.y)));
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
        if (unnamed.uPattern == 9f || splitFlatfish) {
            markedCoordinate = vLocal.x;
        } else {
            markedCoordinate = vLocal.y;
        }
        let y_1 = markedCoordinate;
        var fleckUV = vec2<f32>(((vLocal.z - unnamed.uMarking.y) / unnamed.uMarking.w), ((y_1 - unnamed.uMarking.z) / (0.22f * unnamed.uMarking.w)));
        fleckUV.y = (fleckUV.y + (fleckUV.x * (0.35f + (unnamed.uMarking.x * 21f))));
        var flecks = max((1f - smoothstep(0.4f, 1f, dot(fleckUV, fleckUV))), (0.76f * (1f - smoothstep(0.08f, 0.64f, dot((fleckUV - vec2<f32>(1.36f, 0.75f)), (fleckUV - vec2<f32>(1.36f, 0.75f)))))));
        if (unnamed.uPattern == 9f) {
            flecks = (flecks * smoothstep(0f, 0.02f, vLocal.y));
        } else if splitFlatfish {
            flecks *= smoothstep(0.004f, 0.030f, vLocal.y);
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
