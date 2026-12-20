// Hand-maintained visible atmosphere and night sky.
// Preserve the 16-byte uShowerBlend elements and the order of cloud and lighting samples.
// Frozen GLSL: 5d56a38, sky.frag; the numeric comparison is against the previous native WebGPU shader.
diagnostic(off, derivative_uniformity);
struct Padded_f32 {
    value: vec4<f32>,
}

struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uSeaRegion: vec4<f32>,
    uTime: f32,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uSunDisk: vec3<f32>,
    uMoonCol: vec3<f32>,
    uMoonDisk: vec3<f32>,
    uZenith: vec3<f32>,
    uHorizon: vec3<f32>,
    uHorAnti: vec3<f32>,
    uGlowCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uCirrus: f32,
    uStars: f32,
    uFogDen: f32,
    uSkyFog: f32,
    uRainbow: f32,
    uFlash: f32,
    uPixAngle: f32,
    uNight: f32,
    uStarFrame: vec4<f32>,
    uCloudOff: vec2<f32>,
    uCloudWind: vec2<f32>,
    uSkyEye: vec3<f32>,
    uCamMap: vec2<f32>,
    uCloudOrigin: vec2<f32>,
    uMapSize: f32,
    uSquall: vec2<f32>,
    uCloudWeather: vec4<f32>,
    uCloudAxes: vec4<f32>,
    uStratus: f32,
    uMirrorSkyCenter: vec2<f32>,
    uAurora: vec4<f32>,
    uWeatherMix: vec4<f32>,
    uMythBearing: vec2<f32>,
    uMythBank: vec4<f32>,
    uCoastalBank: vec4<f32>,
    uPineDawn: f32,
    uPassageRain: f32,
    uNearestShower: f32,
    uWeatherEye: vec3<f32>,
    uShowerBlend: array<Padded_f32, 16>,
    uShowerReady: f32,
    uMeteorHead: vec4<f32>,
    uMeteorTail: vec4<f32>,
    uInvVP: mat4x4<f32>,
    uCamPos: vec3<f32>,
    uSkyLayer: f32,
    uLeanShare: f32,
}

// False in the lean sky drawn while this one compiles without a program cache (src/render/startup.js, #611): sun,
// moon and stars, but no clouds and no cloud bank over the shoals.
override richSky: bool = true;
var<private> clearSun: f32;
// How much of the colour under the clouds and air still shows: the weight of sharpSky's terms in the view sky.
var<private> skyT: f32;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2) 
var uWMap_sampler: sampler;
@group(1) @binding(1) 
var uWMap_image: texture_2d<f32>;
@group(1) @binding(4) 
var uCloudNoise_sampler: sampler;
@group(1) @binding(3) 
var uCloudNoise_image: texture_3d<f32>;
@group(1) @binding(6) 
var uShowerLight_sampler: sampler;
@group(1) @binding(5) 
var uShowerLight_image: texture_2d_array<f32>;
@group(1) @binding(8) 
var uShowerDepth_sampler: sampler;
@group(1) @binding(7) 
var uShowerDepth_image: texture_2d_array<f32>;

//!include sky-layers.wgsl

fn meteorLight(ray_4: ptr<function, vec3<f32>>) -> vec3<f32> {
    var path_1: vec3<f32>;
    var phase_2: f32;
    var nearest: vec3<f32>;
    var separation: f32;
    var fire: f32;
    var pixel: f32;
    var intrinsic: f32;
    var width: f32;
    var core_2: f32;
    var wake: f32;
    var head_1: vec3<f32>;
    var tail: vec3<f32>;
    var outsideMeteorGlow: bool;
    let uMeteorHeadValue = (unnamed.uMeteorHead.w < 0.001f);
    outsideMeteorGlow = uMeteorHeadValue;
    if !(uMeteorHeadValue) {
        outsideMeteorGlow = (dot(*ray_4, unnamed.uMeteorHead.xyz) < 0.98f);
    }
    if outsideMeteorGlow {
        return vec3<f32>(0f, 0f, 0f);
    }
    path_1 = unnamed.uMeteorHead.xyz - unnamed.uMeteorTail.xyz;
    phase_2 = clamp(dot(*ray_4 - unnamed.uMeteorTail.xyz, path_1) / max(0.000001f, dot(path_1, path_1)), 0f, 1f);
    nearest = mix(unnamed.uMeteorTail.xyz, unnamed.uMeteorHead.xyz, vec3(phase_2));
    separation = length(*ray_4 - normalize(nearest));
    fire = unnamed.uMeteorTail.w;
    pixel = max(unnamed.uPixAngle, 0.00008f);
    intrinsic = mix(0.00042f, 0.00096f, fire);
    width = sqrt(intrinsic * intrinsic + pixel * pixel * 0.35f);
    core_2 = exp(-pow(separation / width, 2f)) * intrinsic / width;
    wake = exp(-pow(separation / (width * 3.2f), 2f));
    head_1 = mix(vec3<f32>(0.52f, 0.77f, 1f), vec3<f32>(0.96f, 0.91f, 0.64f), vec3(fire));
    tail = mix(vec3<f32>(0.2f, 0.37f, 0.61f), vec3<f32>(0.95f, 0.36f, 0.091f), vec3(fire));
    return ((((head_1*(core_2*pow(phase_2, 1.05f)))+(tail*(((0.13f*wake)*phase_2)*phase_2)))*unnamed.uMeteorHead.w)*mix(0.68f, 2.1f,
        fire));
}

fn skyCol(d_11: ptr<function, vec3<f32>>, withClouds: ptr<function, bool>) -> vec3<f32> {
    var y_5: f32;
    var yc: f32;
    var sd_1: f32;
    var sdp: f32;
    var hz2_: vec2<f32>;
    var sz2_: vec2<f32>;
    var side_3: f32;
    var hor: vec3<f32>;
    var col_3: vec3<f32>;
    var hb: f32;
    var regionalWeather: f32;
    var shadowPhase: f32;
    var antisolar: f32;
    var shadowEdge: f32;
    var shadow: f32;
    var shadedAir: vec3<f32>;
    var belt: f32;
    var beltLight: f32;
    var region: vec3<f32>;
    var solarDay: f32;
    var sunset: f32;
    var md: f32;
    var facing_4: f32;
    var celestial: vec3<f32>;
    var celestialRayD: vec3<f32>;
    var pole: vec3<f32>;
    var east_1: vec3<f32>;
    var gal: vec3<f32>;
    var close: f32;
    var visible_1: f32;
    var band_2: f32;
    var galacticLightP: vec3<f32>;
    var auroralArcRay: vec3<f32>;
    var cp: vec2<f32>;
    var cn: f32;
    var fbmP: vec2<f32>;
    var ci: f32;
    var cc: vec3<f32>;
    var regionalDay: f32;
    var upper_4: f32;
    var high_2: vec4<f32>;
    var anvilCirrusRay: vec3<f32>;
    var anvilCirrusDusk: f32;
    var anvilCirrusSide: f32;
    var weight_1: f32;
    var towers: vec4<f32>;
    var mirrorCumulusRay: vec3<f32>;
    var weight_2: f32;
    var fairCover_1: f32;
    var rainWater_1: f32;
    var twilightRolls: f32;
    var fair: vec4<f32>;
    var rolls_2: vec4<f32>;
    var cloudLayerD: vec3<f32>;
    var rollCloudsD: vec3<f32>;
    var rollCloudsOvercast: f32;
    var value: f32;
    var lit_4: f32;
    var underside_2: vec3<f32>;
    var rim_6: vec3<f32>;
    var offshoreViewD: vec3<f32>;
    var offshoreViewRange: f32;
    var offshoreViewFairCover: f32;
    var offshoreViewCol: vec3<f32>;
    var offshoreViewWater: f32;
    var broken: f32;
    var c_1: vec4<f32>;
    var stratusDeckD: vec3<f32>;
    var rollCloudsD2: vec3<f32>;
    var rollCloudsOvercast2: f32;
    var cover_1: f32;
    var c_2: vec4<f32>;
    var rainDeckD: vec3<f32>;
    var rainDeckStopAt: f32;
    var k_2: f32;
    var showerBowSd: f32;
    var showerBowY: f32;
    var showerBowRainWater: f32;
    var fh: f32;
    var fogPhase: f32;
    var fogLight: vec3<f32>;
    var phase_3: f32;
    var origin: vec3<f32>;
    var q_5: vec3<f32>;
    var curl_1: f32;
    var bankCloudShapeP: vec3<f32>;
    var cloud_4: f32;
    var bankCloudShapeP2: vec3<f32>;
    var nearQ: vec3<f32>;
    var near: f32;
    var bankCloudShapeP3: vec3<f32>;
    var fold_1: f32;
    var bankCloudShapeP4: vec3<f32>;
    var grit: f32;
    var bankNoiseP: vec3<f32>;
    var farCloud: f32;
    var bankCloudShapeP5: vec3<f32>;
    var clump: f32;
    var inner: f32;
    var west_1: vec3<f32>;
    var reach_1: f32;
    var east_2: vec3<f32>;
    var wr: vec3<f32>;
    var er: vec3<f32>;
    var w: vec2<f32>;
    var e: vec2<f32>;
    var western: f32;
    var eastern: f32;
    var rift_1: f32;
    var ragged_1: f32;
    var depth_1: f32;
    var density_4: f32;
    var aperture: f32;
    var rim_7: f32;
    var bankCloudShapeP6: vec3<f32>;
    var turbulent: f32;
    var scallop: f32;
    var underside_3: vec3<f32>;
    var filtered: vec3<f32>;
    var bed: vec3<f32>;
    var silver_3: vec3<f32>;
    var farDepth: f32;
    var skylight: f32;
    var turrets: f32;
    var lee_1: f32;
    var roof: f32;
    var westMouth: f32;
    var scudZone: f32;
    var layer_1: vec3<f32>;
    var p_18: vec3<f32>;
    var core_4: f32;
    var bankCloudShapeP7: vec3<f32>;
    var elevation: f32;
    var skyward: f32;
    var inland: f32;
    var edgeRay: vec2<f32>;
    var lighting_1: f32;
    var march: vec3<f32>;
    var trans_2: f32;
    var scatter_5: f32;
    var layerIndex: i32;
    var cell_4: vec3<f32>;
    var dome: f32;
    var bankNoiseP2: vec3<f32>;
    var erosion: vec3<f32>;
    var ripple_1: f32;
    var bankNoiseP3: vec3<f32>;
    var fray_5: f32;
    var bankNoiseP4: vec3<f32>;
    var crest_1: vec3<f32>;
    var outer_1: vec3<f32>;
    var innerRoll: vec3<f32>;
    var da: f32;
    var db: f32;
    var normal_2: vec3<f32>;
    var billow_1: f32;
    var density_5: f32;
    var thickness_2: f32;
    var lightPath: f32;
    var bankNoiseP5: vec3<f32>;
    var erosionLight: f32;
    var bankNoiseP6: vec3<f32>;
    var downlight: f32;
    var slope_3: f32;
    var diffuse_2: f32;
    var veil_3: f32;
    var ash: vec3<f32>;
    var unlit: vec3<f32>;
    var thin_2: f32;
    var split: f32;
    var leak: f32;
    var windCut: vec2<f32>;
    var eye_1: f32;
    var filaments: f32;
    var facing_5: vec3<f32>;
    var scud_3: vec3<f32>;
    var curlFront: f32;
    var bankCloudShapeP8: vec3<f32>;
    var front_2: f32;
    var bankCloudShapeP9: vec3<f32>;
    var spall: f32;
    var bankNoiseP7: vec3<f32>;
    var tuft_3: f32;
    var mass_6: f32;
    var lip_1: f32;
    var flicker: f32;
    var lining_1: vec3<f32>;
    var curtain: f32;
    var swirled: vec3<f32>;
    var fleece: f32;
    var bankCloudShapeP10: vec3<f32>;
    var tooth: f32;
    var bankNoiseP8: vec3<f32>;
    var leeLobe: f32;
    var rag: f32;
    var westAxis: f32;
    var westDepth: f32;
    var westLight: f32;
    var rivulet: f32;
    var eastLight: f32;
    var cap: f32;
    var ruffle: f32;
    var westLip: f32;
    var silverEdge: f32;
    var leeFork: f32;
    var westScatter: f32;
    var wa: vec2<f32>;
    var throat: f32;
    var ea: vec2<f32>;
    var ridgeA: vec2<f32>;
    var ridgeB: vec2<f32>;
    var breaks: f32;
    var upwind: f32;
    var lit_5: vec3<f32>;
    var slip: f32;
    var bend_1: f32;
    var run: f32;
    var span_2: f32;
    var lipDepth: f32;
    var filament_1: f32;
    var branch: f32;
    var hole: f32;
    var shade_5: f32;
    var leeCloud: vec2<f32>;
    var shadeLobe: f32;
    var shadowed: vec3<f32>;
    var seaward: vec2<f32>;
    var seaGate: f32;
    var mantle: vec3<f32>;
    var field: f32;
    var bankCloudShapeP11: vec3<f32>;
    var torn: f32;
    var bankNoiseP9: vec3<f32>;
    var lip_2: f32;
    var openAir: f32;
    var nearOpening: f32;
    var softDeck: vec3<f32>;
    var deck_3: f32;
    var coast_1: f32;
    var bankHorizonD: vec3<f32>;
    var conditionAStarsEnabled: bool;
    var conditionCAuroraEnabled: bool;
    var conditionCirrusEnabled: bool;
    var conditionERegionalCirrusByDay: bool;
    var conditionFRegionalTowersByDay: bool;
    var conditionGSquallLeavesFairSky: bool;
    var conditionHStratusLeavesFairSky: bool;
    var conditionStratusEnabled: bool;
    var conditionBCoastalBankVisible: bool;
    y_5 = (*d_11).y;
    yc = max(y_5, 0f);
    sd_1 = dot(*d_11, unnamed.uSunDir);
    sdp = max(sd_1, 0f);
    hz2_ = normalize((*d_11).xz + vec2(0.00001f));
    sz2_ = normalize(unnamed.uSunDir.xz + vec2(0.00001f));
    side_3 = clamp(dot(hz2_, sz2_) * 0.5f + 0.5f, 0f, 1f);
    hor = mix(unnamed.uHorAnti, unnamed.uHorizon, vec3(pow(side_3, 1.6f)));
    col_3 = mix(unnamed.uZenith, hor, vec3(exp(-yc * mix(6.2f, 8f, 1f - side_3))));
    col_3 = col_3 + hor * 0.12f * exp(-yc * 25f);
    hb = 0.55f + 0.45f * exp(-yc * 3f);
    col_3 = col_3 + unnamed.uGlowCol * (0.024f * sdp * sdp + 0.18f * pow(sdp, 9f) + 1.1f * pow(sdp, 95f)) * hb;
    regionalWeather = (1f - unnamed.uSquall.x) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
    // As the sun sets, the Earth's shadow climbs the opposite horizon. The
    // narrow rose belt above it is still lit while the lower air is in shade.
    shadowPhase = smoothstep(-0.17f, -0.083f, unnamed.uSunDir.y) * (1f - smoothstep(0.005f, 0.071f, unnamed.uSunDir.y));
    antisolar = shadowPhase * smoothstep(0.28f, 0.94f, 1f - side_3) * regionalWeather * (1f - unnamed.uCoastalBank.z);
    shadowEdge = 0.021f + 0.98f * max(0f, -unnamed.uSunDir.y);
    shadow = 1f - smoothstep(shadowEdge - 0.032f, shadowEdge + 0.052f, yc);
    shadedAir = unnamed.uZenith * vec3<f32>(0.64f, 0.82f, 1.06f) + unnamed.uHorAnti * 0.13f;
    col_3 = mix(col_3, shadedAir, vec3(0.69f * antisolar * shadow));
    belt = (yc - shadowEdge - 0.067f) / 0.079f;
    beltLight = min(0.24f, dot(unnamed.uHorizon, vec3<f32>(0.24f, 0.62f, 0.14f)));
    col_3 = col_3 + vec3<f32>(0.28f, 0.092f, 0.128f) * beltLight * antisolar * exp(-belt * belt);
    region = unnamed.uSeaRegion.xyz * regionalWeather;
    solarDay = smoothstep(-0.15f, -0.025f, unnamed.uSunDir.y);
    sunset = solarDay * (1f - smoothstep(0.12f, 0.36f, unnamed.uSunDir.y)) * smoothstep(-0.34f, 0.37f, unnamed.uSunDir.x);
    md = dot(*d_11, unnamed.uMoonDir);
    if (unnamed.uMoonDisk.x > 0f) {
        facing_4 = clamp(dot(hz2_, normalize(unnamed.uMoonDir.xz)), 0f, 1f);
        col_3 = col_3 * mix(vec3<f32>(1f, 1f, 1f), mix(vec3<f32>(0.19f, 0.29f, 0.24f), vec3<f32>(1.32f, 1.32f, 1.32f), vec3(facing_4
            * facing_4)), vec3(unnamed.uNight * smoothstep(0f, 0.18f, unnamed.uMoonDisk.x)));
        col_3 = col_3 + unnamed.uMoonCol * (0.65f * pow(max(md, 0f), 1650f) + 0.16f * pow(max(md, 0f), 126f));
    }
    let withCloudsValue = *withClouds;
    conditionAStarsEnabled = withCloudsValue;
    if withCloudsValue {
        conditionAStarsEnabled = (unnamed.uStars > 0.001f);
    }
    let phaseATestStarsEnabled = conditionAStarsEnabled;
    let y5Value = y_5;
    let mdValue2 = md;
    if ((phaseATestStarsEnabled && (y5Value > 0f)) && (mdValue2 < 0.99984f)) {
        celestialRayD = *d_11;
        let celestialRaySample = celestialRay(&celestialRayD);
        celestial = celestialRaySample;
        pole = vec3<f32>(0.8216759f, 0.55112404f, 0.14529635f);
        east_1 = normalize(cross(pole, vec3<f32>(0f, 1f, 0f)));
        gal = vec3<f32>(dot(celestial, east_1), dot(celestial, cross(east_1, pole)), dot(celestial, pole));
        close = pow(max(0f, md), 14f) * smoothstep(0.001f, 0.04f, unnamed.uMoonCol.x);
        visible_1 = unnamed.uStars * (1f - 0.91f * close) * smoothstep(0.005f, 0.22f, y_5);
        band_2 = exp(-gal.z * gal.z / 0.023f);
        galacticLightP = gal;
        let galacticLightSample = galacticLight(&galacticLightP);
        col_3 = col_3 + galacticLightSample * visible_1 * (0.71f + 1.34f * region.z);
    }
    let withCloudsValue2 = *withClouds;
    conditionCAuroraEnabled = withCloudsValue2;
    if withCloudsValue2 {
        conditionCAuroraEnabled = (abs(unnamed.uAurora.x) > 0.0001f);
    }
    let phaseBTestAuroraEnabled = conditionCAuroraEnabled;
    let y5Value2 = y_5;
    if (phaseBTestAuroraEnabled && (y5Value2 > 0.008f)) {
        auroralArcRay = *d_11;
        let auroralArcSample = auroralArc(&auroralArcRay);
        col_3 = col_3 + auroralArcSample;
    }
    let withCloudsValue3 = *withClouds;
    let y5Value3 = y_5;
    let sampleCloudsAboveHorizon = (withCloudsValue3 && (y5Value3 > 0f));
    conditionCirrusEnabled = sampleCloudsAboveHorizon;
    if sampleCloudsAboveHorizon {
        conditionCirrusEnabled = (unnamed.uCirrus > 0.001f);
    }
    if richSky {
        if conditionCirrusEnabled {
            cp = (*d_11).xz / vec2(y_5 + 0.12f);
            cp = mat2x2<f32>(vec2<f32>(0.8f, 0.6f), vec2<f32>(-0.6f, 0.8f)) * cp;
            cp = cp * vec2<f32>(0.25f, 1.8f);
            fbmP = cp * 0.5f - unnamed.uCloudOff * 0.35f + vec2<f32>(7f, 7f);
            let fbmSample = fbm(&fbmP);
            cn = fbmSample;
            ci = smoothstep(0.48f, 0.85f, cn) * unnamed.uCirrus * smoothstep(0f, 0.15f, y_5);
            cc = unnamed.uGlowCol * (0.5f + 1.2f * pow(sdp, 3f)) + unnamed.uZenith * 0.6f + unnamed.uSunCol * 0.15f;
            col_3 = mix(col_3, cc, vec3(ci * 0.7f));
            skyT = skyT * (1f - ci * 0.7f);
            clearSun = clearSun * (1f - ci * 0.45f);
        }
    }
    regionalDay = solarDay * (1f - unnamed.uNight);
    let withCloudsValue4 = *withClouds;
    conditionERegionalCirrusByDay = withCloudsValue4;
    if withCloudsValue4 {
        conditionERegionalCirrusByDay = ((region.y * regionalDay) > 0.001f);
    }
    let phaseCTestRegionalCirrusByDay = conditionERegionalCirrusByDay;
    let y5Value4 = y_5;
    if richSky {
        if (phaseCTestRegionalCirrusByDay && (y5Value4 > 0f)) {
            upper_4 = smoothstep(0.026f, 0.4f, y_5) * (0.75f - 0.35f * pow(sdp, 12f));
            col_3 = mix(col_3, vec3<f32>(0.168f, 0.147f, 0.292f), vec3(region.y * sunset * upper_4));
            skyT = skyT * (1f - region.y * sunset * upper_4);
            anvilCirrusRay = *d_11;
            anvilCirrusDusk = sunset;
            anvilCirrusSide = side_3;
            let anvilCirrusSample = anvilCirrus(&anvilCirrusRay, &anvilCirrusDusk, &anvilCirrusSide);
            high_2 = anvilCirrusSample;
            weight_1 = region.y * regionalDay * high_2.w;
            col_3 = mix(col_3, high_2.xyz, vec3(weight_1));
            skyT = skyT * (1f - weight_1);
            clearSun = clearSun * (1f - weight_1 * 0.71f);
        }
    }
    let withCloudsValue5 = *withClouds;
    conditionFRegionalTowersByDay = withCloudsValue5;
    if withCloudsValue5 {
        conditionFRegionalTowersByDay = ((region.x * regionalDay) > 0.001f);
    }
    let phaseDTestRegionalTowersByDay = conditionFRegionalTowersByDay;
    let y5Value5 = y_5;
    let y5Value6 = y_5;
    if richSky {
        if ((phaseDTestRegionalTowersByDay && (y5Value5 > 0f)) && (y5Value6 < 0.88f)) {
            mirrorCumulusRay = *d_11;
            let mirrorCumulusSample = mirrorCumulus(&mirrorCumulusRay);
            towers = mirrorCumulusSample;
            weight_2 = region.x * regionalDay * towers.w * smoothstep(0.002f, 0.046f, y_5);
            col_3 = mix(col_3, towers.xyz, vec3(weight_2));
            skyT = skyT * (1f - weight_2);
            clearSun = clearSun * (1f - weight_2 * 0.88f);
        }
    }
    fairCover_1 = 0f;
    rainWater_1 = 0f;
    twilightRolls = smoothstep(-0.11f, -0.035f, unnamed.uSunDir.y) * (1f - smoothstep(0.12f, 0.31f, unnamed.uSunDir.y)) * (1f
        - smoothstep(0.32f, 0.65f, unnamed.uSkyFog)) * (1f - smoothstep(0.04f, 0.28f, unnamed.uCoastalBank.z)) * (1f
        - unnamed.uStratus) * (1f - unnamed.uSquall.x);
    let withCloudsValue6 = *withClouds;
    conditionGSquallLeavesFairSky = withCloudsValue6;
    if withCloudsValue6 {
        conditionGSquallLeavesFairSky = (unnamed.uSquall.x < 0.999f);
    }
    let phase_testSquallLeavesFairSky = conditionGSquallLeavesFairSky;
    conditionHStratusLeavesFairSky = phase_testSquallLeavesFairSky;
    if phase_testSquallLeavesFairSky {
        conditionHStratusLeavesFairSky = (unnamed.uStratus < 0.999f);
    }
    let phaseETestStratusLeavesFairSky = conditionHStratusLeavesFairSky;
    let y5Value7 = y_5;
    if richSky {
        if (phaseETestStratusLeavesFairSky && (y5Value7 > 0f)) {
            twilightRolls = twilightRolls * (1f - region.y * sunset);
            fair = vec4<f32>(0f, 0f, 0f, 0f);
            rolls_2 = vec4<f32>(0f, 0f, 0f, 0f);
            if (twilightRolls < 0.999f) {
                cloudLayerD = *d_11;
                let cloudLayerSample = cloudLayer(&cloudLayerD);
                fair = cloudLayerSample;
            }
            if (twilightRolls > 0.001f) {
                rollCloudsD = *d_11;
                rollCloudsOvercast = 0f;
                let rollCloudsSample = rollClouds(&rollCloudsD, &rollCloudsOvercast);
                rolls_2 = rollCloudsSample;
            }
            fair.w = fair.w * (1f - region.x * regionalDay * (0.7f - 0.28f * smoothstep(0.34f, 0.74f, y_5)));
            fair.w = fair.w * (1f - region.z * unnamed.uNight * (0.81f - 0.61f * smoothstep(0.49f, 0.95f, fair.w)));
            if ((region.y * sunset) > 0.001f) {
                value = clamp(dot(fair.xyz, vec3<f32>(0.25f, 0.57f, 0.18f)), 0f, 1f);
                lit_4 = clamp(value * (0.72f + 0.51f * side_3) + 0.1f * side_3, 0f, 1f);
                underside_2 = mix(vec3<f32>(0.19f, 0.16f, 0.28f), vec3<f32>(0.63f, 0.3f, 0.41f), vec3(smoothstep(0.16f, 0.65f, lit_4)));
                rim_6 = mix(underside_2, vec3<f32>(1.39f, 0.69f, 0.34f), vec3(smoothstep(0.51f, 0.91f, lit_4)));
                let fairComponents = mix(fair.xyz, rim_6, vec3(region.y * sunset * 0.84f));
                fair.x = fairComponents.x;
                fair.y = fairComponents.y;
                fair.z = fairComponents.z;
            }
            fairCover_1 = mix(fair.w, rolls_2.w, twilightRolls);
            col_3 = col_3 * (1f - fairCover_1) + mix(fair.xyz * fair.w, rolls_2.xyz * rolls_2.w, vec3(twilightRolls));
            skyT = skyT * (1f - fairCover_1);
            clearSun = clearSun * (1f - fairCover_1);
        }
    }
    if richSky {
        if *withClouds {
            offshoreViewD = *d_11;
            offshoreViewRange = 32000f;
            offshoreViewFairCover = fairCover_1;
            offshoreViewCol = col_3;
            offshoreViewWater = rainWater_1;
            offshoreView((&offshoreViewD), (&offshoreViewRange), (&offshoreViewFairCover), (&offshoreViewCol), (&offshoreViewWater));
            col_3 = offshoreViewCol;
            rainWater_1 = offshoreViewWater;
        }
    }
    let withCloudsValue7 = *withClouds;
    conditionStratusEnabled = withCloudsValue7;
    if withCloudsValue7 {
        conditionStratusEnabled = (unnamed.uStratus > 0.001f);
    }
    let phaseFTestStratusEnabled = conditionStratusEnabled;
    let y5Value8 = y_5;
    if richSky {
        if (phaseFTestStratusEnabled && (y5Value8 > -0.015f)) {
            broken = smoothstep(-0.11f, -0.03f, unnamed.uSunDir.y) * (1f - smoothstep(0.36f, 0.64f, unnamed.uSunDir.y));
            c_1 = vec4<f32>(0f, 0f, 0f, 0f);
            if (broken < 0.999f) {
                stratusDeckD = *d_11;
                let stratusDeckSample = stratusDeck(&stratusDeckD);
                c_1 = stratusDeckSample;
            }
            if (broken > 0.001f) {
                let c1Value = c_1;
                rollCloudsD2 = *d_11;
                rollCloudsOvercast2 = 1f;
                let rollCloudsSample2 = rollClouds(&rollCloudsD2, &rollCloudsOvercast2);
                c_1 = mix(c1Value, rollCloudsSample2, vec4(broken));
            }
            cover_1 = c_1.w * unnamed.uStratus;
            col_3 = mix(col_3, c_1.xyz, vec3(cover_1));
            skyT = skyT * (1f - cover_1);
            clearSun = clearSun * (1f - cover_1);
            rainWater_1 = rainWater_1 * (1f - cover_1);
        }
    }
    if richSky {
        if (*withClouds && unnamed.uSquall.x > 0.001f && y_5 > -0.025f) {
            rainDeckD = *d_11;
            rainDeckStopAt = 32000f;
            let rainDeckSample = rainDeck(&rainDeckD, &rainDeckStopAt);
            c_2 = rainDeckSample;
            k_2 = unnamed.uSquall.x * smoothstep(-0.025f, 0.012f, y_5);
            col_3 = mix(col_3, c_2.xyz, vec3(k_2));
            skyT = skyT * (1f - k_2);
            clearSun = mix(clearSun, c_2.w, k_2);
            rainWater_1 = rainWater_1 * (1f - k_2);
        }
    }
    if richSky {
        if *withClouds {
            showerBowSd = sd_1;
            showerBowY = y_5;
            showerBowRainWater = rainWater_1;
            let showerBowSample = showerBow(&showerBowSd, &showerBowY, &showerBowRainWater);
            col_3 = col_3 + showerBowSample;
        }
    }
    // fog toward horizon
    fh = unnamed.uSkyFog * exp(-yc * mix(10f, 2.5f, unnamed.uSkyFog)) * (1f - 0.79f * unnamed.uSquall.x);
    // Broad forward scattering makes the seaward veil lighter toward its source
    // while dense low fog still erases the horizon in either direction.
    fogPhase = mix(pow(sdp, 4f), pow(max(md, 0f), 4f), unnamed.uNight);
    fogLight = unnamed.uFogCol + (unnamed.uSunCol + unnamed.uMoonCol) * fogPhase * 0.29f;
    col_3 = mix(col_3, fogLight, vec3(clamp(fh, 0f, 1f)));
    skyT *= 1f - clamp(fh, 0f, 1f);
    if (unnamed.uPineDawn > 0.001f && sdp > 0.6f) {
        phase_3 = 0.34f * pow(sdp, 9f) + 1.12f * pow(sdp, 49f);
        col_3 = col_3 + unnamed.uSunCol * unnamed.uPineDawn * vec3<f32>(1.43f, 0.47f, 0.085f) * phase_3 * exp(-max(0f, yc - 0.055f)
            * 5f) * mix(0.52f, 1f, clearSun);
    }
    let withCloudsValue9 = *withClouds;
    conditionBCoastalBankVisible = withCloudsValue9;
    if withCloudsValue9 {
        conditionBCoastalBankVisible = ((unnamed.uCoastalBank.z * (1f - unnamed.uSquall.x)) > 0.002f);
    }
    let phase_testCoastalBankVisible = conditionBCoastalBankVisible;
    let y5Value10 = y_5;
    if richSky {
        if (phase_testCoastalBankVisible && (y5Value10 > -0.014f)) {
            // Two weak seams in the coastal front admit light from above. Both are
            // fixed to the weather cell; their whorled edges advect independently.
            origin = vec3<f32>(-unnamed.uCoastalBank.x, 0f, -unnamed.uCoastalBank.y);
            q_5 = (origin + *d_11 * 1430f) * 0.0048f - vec3<f32>(unnamed.uCloudOff.x, 0f, unnamed.uCloudOff.y) * 0.57f;
            bankCloudShapeP = q_5 * 0.67f + vec3<f32>(6f, 2f, -0.6f);
            let bankCloudShapeSample = bankCloudShape(&bankCloudShapeP);
            curl_1 = bankCloudShapeSample;
            q_5 = q_5 + vec3<f32>(1.02f, -0.79f, 0.71f) * curl_1;
            bankCloudShapeP2 = q_5;
            let bankCloudShapeSample2 = bankCloudShape(&bankCloudShapeP2);
            cloud_4 = bankCloudShapeSample2;
            nearQ = (origin + *d_11 * 1030f) * 0.0097f + vec3<f32>(3.7f, 1f, -0.8f) + vec3<f32>(0.63f, -0.91f, 0.52f) * curl_1;
            bankCloudShapeP3 = nearQ;
            let bankCloudShapeSample3 = bankCloudShape(&bankCloudShapeP3);
            near = bankCloudShapeSample3;
            bankCloudShapeP4 = q_5 * 4.9f + vec3<f32>(near * 2.7f, -cloud_4 * 2.1f, curl_1 * 1.84f);
            let bankCloudShapeSample4 = bankCloudShape(&bankCloudShapeP4);
            fold_1 = bankCloudShapeSample4;
            bankNoiseP = q_5 * 36f + vec3<f32>(near, -curl_1, fold_1) * 4.3f;
            let bankNoiseSample = bankNoise(&bankNoiseP);
            grit = bankNoiseSample;
            bankCloudShapeP5 = q_5 * 1.43f + vec3<f32>(-6.1f, 8.3f, 2.4f) + vec3<f32>(fold_1, -curl_1, near) * 0.86f;
            let bankCloudShapeSample5 = bankCloudShape(&bankCloudShapeP5);
            farCloud = bankCloudShapeSample5;
            clump = 0.61f * cloud_4 + 0.27f * near + 0.12f * fold_1;
            // The inner shelf catches light along two eroded breaks in the offshore front.
            inner = 1f - smoothstep(735f, 846f, length(unnamed.uCoastalBank.xy));
            west_1 = normalize(vec3<f32>(unnamed.uCoastalBank.x + mix(-248f, -172f, inner), 170f, unnamed.uCoastalBank.y + mix(90f,
                186f, inner)));
            reach_1 = unnamed.uCoastalBank.w;
            east_2 = normalize(vec3<f32>(unnamed.uCoastalBank.x - mix(7f, 230f, reach_1), mix(275f, 258f, reach_1),
                unnamed.uCoastalBank.y + mix(-97f, 135f, reach_1)));
            wr = normalize(vec3<f32>(-west_1.z, 0f, west_1.x));
            er = normalize(vec3<f32>(-east_2.z, 0f, east_2.x));
            w = vec2<f32>(dot(*d_11, wr), dot(*d_11, normalize(cross(wr, west_1))));
            e = vec2<f32>(dot(*d_11, er), dot(*d_11, normalize(cross(er, east_2))));
            w = vec2<f32>(w.x / mix(0.103f, 0.089f, inner), (w.y - mix(0.55f, -0.41f, inner) * w.x) / mix(0.037f, 0.043f, inner));
            e = vec2<f32>(e.x / mix(0.111f, 0.141f, reach_1), (e.y - mix(0.63f, 0.31f, reach_1) * e.x) / mix(0.046f, 0.08f, reach_1));
            western = exp(-dot(w, w));
            eastern = exp(-dot(e, e));
            rift_1 = max(0.81f * western, eastern);
            ragged_1 = (0.6f - near) * 0.12f + (fold_1 - 0.5f) * 0.17f + (grit - 0.5f) * 0.029f;
            depth_1 = clump - 0.47f - 0.087f * rift_1 - 0.119f * eastern + ragged_1;
            density_4 = smoothstep(-0.035f, 0.085f, depth_1);
            aperture = 1f - smoothstep(-0.085f, 0.035f, depth_1);
            bankCloudShapeP6 = q_5 + vec3<f32>(-0.19f, 0.2f, 0.07f);
            let bankCloudShapeSample6 = bankCloudShape(&bankCloudShapeP6);
            rim_7 = clamp(6.6f * (bankCloudShapeSample6 - cloud_4), -0.66f, 0.82f);
            turbulent = abs(fold_1 - 0.52f) * 2.2f + abs(grit - 0.53f) * 0.22f;
            scallop = smoothstep(-0.125f, -0.017f, depth_1) * (1f - smoothstep(-0.017f, 0.095f, depth_1));
            underside_3 = mix(unnamed.uFogCol * 0.5f, mix(unnamed.uFogCol * 0.27f, unnamed.uZenith * 0.28f, vec3(0.55f)), vec3(density_4))
                * (0.62f + 0.62f * (near + 0.28f * fold_1) + 0.85f * rim_7);
            filtered = unnamed.uFogCol * (0.75f + 0.4f * turbulent + 0.7f * rim_7 + 1.14f * (farCloud - 0.36f));
            bed = mix(underside_3, filtered, vec3(aperture * 0.72f));
            silver_3 = unnamed.uFogCol * mix(vec3<f32>(0.96f, 1f, 1.01f), vec3<f32>(1.72f, 1.16f, 0.64f), vec3(reach_1)) + unnamed.uSunCol
                * 0.024f;
            farDepth = 0.65f * farCloud + 0.35f * fold_1 + 0.12f * (grit - 0.5f);
            skylight = 1f - smoothstep(0.255f, 0.536f, farDepth);
            turrets = smoothstep(0.05f, 0.51f, 1.77f * (near - farCloud) + 0.3f * rim_7 + turbulent * 0.67f);
            lee_1 = smoothstep(0.1f, 0.39f, (*d_11).y) * (1f - smoothstep(0.1f, 0.32f, dot(*d_11, wr)));
            bed = bed * mix(0.78f, 0.52f, lee_1);
            // The opaque roof slopes down from the inland side. Its seams are finer
            // where the offshore opening catches their recessed, wind-frayed edges.
            roof = (1f - smoothstep(-0.76f, 0.46f, w.x + 0.32f * (fold_1 - 0.5f))) * smoothstep(-1.2f, 0.6f, w.y);
            bed = bed * (1f - inner * roof * 0.33f);
            // Thin, wind-torn skin on the dark western shelf. Through gaps in its
            // near surface, skylight reaches the more distant rolls from above.
            westMouth = western * smoothstep(-1.12f, -0.42f, w.x);
            scudZone = inner * (1f - smoothstep(1.25f, 2.4f, w.x)) * (1f - smoothstep(0.13f, 0.59f, westMouth)) * smoothstep(0.035f,
                0.19f, (*d_11).y) * smoothstep(0.79f, 0.94f, dot(*d_11, west_1)) * (1f - smoothstep(0.007f, 0.05f, eastern));
            if (scudZone > 0.002f) {
                layer_1 = origin + *d_11 * 1090f;
                p_18 = vec3<f32>(dot(layer_1.xz, vec2<f32>(0.77f, -0.638f)) * 0.014f, layer_1.y * 0.017f - 0.0039f * dot(layer_1.xz,
                    vec2<f32>(0.77f, -0.638f)), dot(layer_1.xz, vec2<f32>(0.638f, 0.77f)) * 0.014f) - vec3<f32>(unnamed.uCloudOff.x, 0f,
                    unnamed.uCloudOff.y) * 1.24f;
                bankCloudShapeP7 = p_18 * 0.61f + vec3<f32>(3.8f, 1.6f, -1.1f);
                let bankCloudShapeSample7 = bankCloudShape(&bankCloudShapeP7);
                core_4 = bankCloudShapeSample7;
                p_18 = p_18 + (vec3<f32>(core_4, farCloud, near) - vec3(0.5f)) * 0.84f;
                elevation = w.y - 0.85f * w.x;
                skyward = smoothstep(0.17f, 2.11f, elevation + 0.95f * (core_4 - 0.5f));
                inland = 1f - smoothstep(-2.2f, -1.02f, w.x + 0.61f * (fold_1 - 0.5f));
                edgeRay = vec2<f32>(w.x - 1.08f, elevation - 1.55f) + vec2<f32>(near - 0.48f, core_4 - 0.54f) * 1.83f;
                lighting_1 = 0.72f * skyward * inland + 1.2f * exp(-dot(edgeRay, edgeRay * vec2<f32>(3.3f, 0.66f)));
                march = vec3<f32>(dot((*d_11).xz, vec2<f32>(0.77f, -0.638f)), 1.13f * (*d_11).y - 0.26f * dot((*d_11).xz,
                    vec2<f32>(0.77f, -0.638f)), 0.93f * dot((*d_11).xz, vec2<f32>(0.638f, 0.77f))) * 0.3f;
                trans_2 = 1f;
                scatter_5 = 0f;
                layerIndex = 0i;
                loop {
                    if (layerIndex < 5i) {
                        cell_4 = p_18 * 2.18f + vec3<f32>(2.1f, -1.8f, 3.7f);
                        bankNoiseP2 = cell_4;
                        let bankNoiseSample2 = bankNoise(&bankNoiseP2);
                        dome = bankNoiseSample2;
                        erosion = cell_4 * 2.67f + vec3<f32>(dome, fold_1, core_4) * 1.43f;
                        bankNoiseP3 = erosion;
                        let bankNoiseSample3 = bankNoise(&bankNoiseP3);
                        ripple_1 = bankNoiseSample3;
                        bankNoiseP4 = erosion * 3.46f + vec3<f32>(ripple_1, near, dome) * 1.86f;
                        let bankNoiseSample4 = bankNoise(&bankNoiseP4);
                        fray_5 = bankNoiseSample4;
                        crest_1 = cell_4 * 0.91f + vec3<f32>(0.65f * core_4, 0.87f * ripple_1, 0.79f * dome);
                        outer_1 = fract(crest_1 + vec3(0.5f)) - vec3(0.5f);
                        innerRoll = fract(crest_1) - vec3(0.5f);
                        da = dot(outer_1, outer_1);
                        db = dot(innerRoll, innerRoll);
                        normal_2 = mix(innerRoll, outer_1, vec3(smoothstep(-0.06f, 0.06f, db - da)));
                        billow_1 = 1f - smoothstep(0.23f, 0.58f, sqrt(min(da, db)) + 0.11f * (fray_5 - 0.5f));
                        density_5 = 0.44f * dome + 0.2f * ripple_1 + 0.14f * fray_5 + 0.22f * billow_1 + 0.43f * (core_4 - 0.5f);
                        thickness_2 = 0.67f * smoothstep(0.41f, 0.58f, density_5);
                        bankNoiseP5 = cell_4 + vec3<f32>(0.18f, 0.41f, -0.19f);
                        let bankNoiseSample5 = bankNoise(&bankNoiseP5);
                        lightPath = bankNoiseSample5;
                        bankNoiseP6 = erosion + vec3<f32>(0.32f, 0.46f, -0.12f);
                        let bankNoiseSample6 = bankNoise(&bankNoiseP6);
                        erosionLight = bankNoiseSample6;
                        normal_2 = normal_2 * (vec3(1f) - smoothstep(vec3<f32>(0.32f, 0.32f, 0.32f), vec3<f32>(0.49f, 0.49f, 0.49f),
                            abs(normal_2)));
                        downlight = dot(normal_2, vec3<f32>(-0.34f, 0.8f, -0.47f));
                        slope_3 = clamp(0.3f + 1.84f * (dome - lightPath) + 0.81f * (ripple_1 - erosionLight) + 0.51f * (fray_5 - 0.5f)
                            + 0.68f * downlight, 0f, 1.32f);
                        diffuse_2 = 0.191f + lighting_1 * (0.085f + 1.41f * slope_3 * slope_3);
                        scatter_5 = scatter_5 + trans_2 * thickness_2 * diffuse_2;
                        trans_2 = trans_2 * (1f - thickness_2);
                        p_18 = p_18 + march;
                        continue;
                    } else {
                        break;
                    }
                    continuing {
                        layerIndex = layerIndex + 1i;
                    }
                }
                veil_3 = 0.063f * (1f - smoothstep(-0.95f, -0.25f, w.x)) * (0.18f + 0.82f * skyward);
                ash = unnamed.uFogCol * (veil_3 + scatter_5 + trans_2 * (0.183f + lighting_1 * 1.76f));
                bed = mix(bed, ash, vec3(scudZone * 0.88f));
            }
            unlit = bed;
            bed = bed + silver_3 * rift_1 * (0.055f + aperture * (0.19f + 4.1f * skylight * skylight) + 1.89f * scallop * turrets);
            thin_2 = smoothstep(0.2f, 0.76f, 0.48f - farDepth + aperture * 0.67f + rim_7 * 0.24f);
            split = smoothstep(0.19f, 0.72f, aperture + 0.72f * turbulent + 0.18f * rim_7);
            leak = smoothstep(0.2f, 0.74f, 1f - 0.74f * farCloud - 0.34f * fold_1 + 0.24f * rim_7);
            windCut = e + vec2<f32>((farCloud - 0.47f) * 0.59f, (fold_1 - 0.49f) * 1.03f);
            eye_1 = exp(-dot(windCut, windCut) * 2.35f);
            filaments = clamp(0.54f + 2.1f * (near - farCloud) + 0.84f * (turbulent - 0.22f) + 0.4f * rim_7, 0.13f, 1f);
            bed = bed + silver_3 * (eastern * (0.1f + split * split * (0.36f + 10.7f * thin_2 * thin_2) * (0.25f + 0.75f * leak)) + eye_1
                * (1.16f + 6.2f * filaments));
            if (rift_1 > 0.007f) {
                facing_5 = origin + *d_11 * 1025f;
                scud_3 = vec3<f32>(dot(facing_5.xz, vec2<f32>(0.73f, -0.68f)) * 0.016f, (facing_5.y - 0.34f * dot(facing_5.xz,
                    vec2<f32>(0.73f, -0.68f))) * 0.026f, dot(facing_5.xz, vec2<f32>(0.68f, 0.73f)) * 0.014f)
                    - vec3<f32>(unnamed.uCloudOff.x * 0.89f, 0f, unnamed.uCloudOff.y * 0.78f);
                bankCloudShapeP8 = scud_3 * 0.53f + vec3<f32>(2.4f, 4.6f, -6f);
                let bankCloudShapeSample8 = bankCloudShape(&bankCloudShapeP8);
                curlFront = bankCloudShapeSample8;
                scud_3 = scud_3 + vec3<f32>(1.31f, -1.56f, 0.86f) * curlFront;
                bankCloudShapeP9 = scud_3;
                let bankCloudShapeSample9 = bankCloudShape(&bankCloudShapeP9);
                front_2 = bankCloudShapeSample9;
                bankNoiseP7 = scud_3 * 7.3f + vec3<f32>(curlFront * 2.3f, front_2 * 2.5f, fold_1);
                let bankNoiseSample7 = bankNoise(&bankNoiseP7);
                spall = bankNoiseSample7;
                tuft_3 = 0.77f * front_2 + 0.17f * spall + 0.06f * grit;
                mass_6 = smoothstep(0.455f, 0.579f, tuft_3);
                lip_1 = exp(-((tuft_3 - 0.472f) / 0.032f) * ((tuft_3 - 0.472f) / 0.032f));
                flicker = smoothstep(0.23f, 0.69f, spall * 0.57f + fold_1 * 0.26f + 0.4f * max(rim_7, 0f));
                lining_1 = silver_3 * (0.39f + 0.62f * spall + 0.4f * farCloud + 1.14f * lip_1 * flicker);
                curtain = smoothstep(0.014f, 0.3f, rift_1) * (0.79f * mass_6);
                bed = mix(bed, lining_1, vec3(curtain)) + silver_3 * rift_1 * lip_1 * flicker * 0.81f;
                bed = bed + silver_3 * eastern * (0.94f * (1f - mass_6) + lip_1 * (0.87f + 5.24f * flicker));
                if (inner > 0f) {
                    // Two drifting cloud banks overlap in front of the light. The narrow
                    // gaps show silver when their thinner lips face the open water.
                    swirled = scud_3 * 2.71f + vec3<f32>(fold_1, front_2, curlFront) * 2.7f;
                    bankCloudShapeP10 = swirled + vec3<f32>(3.1f, -6f, 1.2f);
                    let bankCloudShapeSample10 = bankCloudShape(&bankCloudShapeP10);
                    fleece = bankCloudShapeSample10;
                    bankNoiseP8 = swirled * 7.3f + vec3<f32>(2.2f * spall, 1.2f * fleece, fold_1);
                    let bankNoiseSample8 = bankNoise(&bankNoiseP8);
                    tooth = bankNoiseSample8;
                    leeLobe = 3.8f * (near - 0.5f) + 2.5f * (farCloud - 0.5f) + 1.08f * (fold_1 - 0.5f);
                    rag = 1.6f * (fleece - 0.5f) + 0.42f * (tooth - 0.5f);
                    // Gaps between two uneven cloud walls taper independently. Extra
                    // optical depth on either side shadows the light behind each opening.
                    westAxis = w.y + 0.75f * leeLobe + rag;
                    westDepth = abs(westAxis) - 0.12f;
                    westLight = exp(-1.9f * w.x * w.x - 3.1f * max(westDepth, 0f));
                    rivulet = e.y + 1.1f * (front_2 - 0.49f) + 0.57f * leeLobe + 1.17f * (fleece - 0.5f) + 0.36f * (tooth - 0.5f);
                    eastLight = exp(-0.95f * e.x * e.x - 2.7f * abs(rivulet));
                    cap = smoothstep(0.34f, 0.64f, 0.55f * farCloud + 0.27f * fold_1 + 0.18f * spall);
                    ruffle = smoothstep(0.29f, 0.7f, 0.43f * front_2 + 0.32f * fleece + 0.25f * spall);
                    westLip = exp(-5.3f * w.x * w.x - 12f * abs(westAxis - 0.1f));
                    silverEdge = exp(-2.3f * e.x * e.x - 14f * abs(rivulet + 0.09f));
                    leeFork = exp(-3.1f * (e.x + 0.28f) * (e.x + 0.28f) - 13f * abs(rivulet - 0.48f + 0.37f * e.x + 1.35f * (spall
                        - 0.5f)));
                    westScatter = exp(-1.51f * (w.x - 0.43f) * (w.x - 0.43f) - 0.91f * (westAxis + 0.18f) * (westAxis + 0.18f));
                    wa = w + vec2<f32>(0.56f * (farCloud - 0.51f) + 0.29f * (spall - 0.49f), 0.75f * (fleece - 0.49f)) - vec2<f32>(-0.03f,
                        0.07f);
                    throat = exp(-12f * dot(wa, wa));
                    ea = e + vec2<f32>(0.42f * (front_2 - 0.49f), 1.2f * (fleece - 0.5f) + 0.4f * (tooth - 0.5f));
                    ridgeA = ea - vec2<f32>(-0.09f, 0.26f);
                    ridgeB = ea - vec2<f32>(0.3f, -0.32f);
                    breaks = exp(-dot(ridgeA, ridgeA * vec2<f32>(13f, 5f))) + 0.81f * exp(-dot(ridgeB, ridgeB * vec2<f32>(27f, 12f)));
                    upwind = smoothstep(0.01f, 0.62f, -w.x + 0.49f * w.y + 0.83f * (farCloud - 0.49f) + 0.42f * (fold_1 - 0.5f));
                    lit_5 = unlit + silver_3 * ((1f - 0.79f * upwind) * (western * (0.02f + 0.17f * ruffle) + westScatter * (0.18f + 1.85f
                        * cap * cap) + westLight * (0.22f + 5.6f * cap) * (0.24f + 0.79f * ruffle) + westLip * (0.6f + 5.5f * cap) * (0.41f
                        + 0.57f * ruffle) + throat * (0.79f + 5f * ruffle)) + eastern * (0.52f + 0.85f * (1f - cap) + 1.04f * ruffle)
                        + eastLight * (0.62f + 15f * cap * cap) + breaks * (1.2f + 6.7f * ruffle) * (0.27f + cap) + (silverEdge + 0.72f
                        * leeFork) * (0.89f + 33f * ruffle * ruffle));
                    // The leading edge of the lower cloud catches the light through
                    // the rift. Its two fine margins shift with the intervening scud.
                    slip = e.x + 0.037f * (front_2 - 0.5f);
                    bend_1 = 0.062f * (1f - smoothstep(0f, 0.085f, abs(slip - 0.207f))) - 0.075f * (1f - smoothstep(0f, 0.048f, abs(slip
                        - 0.296f)));
                    run = e.y - 1.22f * slip + 0.89f + bend_1 + 0.13f * (fleece - 0.5f) + 0.059f * (tooth - 0.5f);
                    span_2 = 1f - smoothstep(0.123f, 0.273f, abs(slip - 0.231f));
                    lipDepth = abs(run);
                    filament_1 = exp(-lipDepth * 41f) + 0.039f * exp(-lipDepth * 8f);
                    branch = exp(-37f * abs(run - 0.19f + 0.82f * (slip - 0.25f) + 0.23f * (fold_1 - 0.5f))) * exp(-pow(abs((slip
                        - 0.126f) / 0.133f), 2f));
                    hole = exp(-pow(abs((e.x - 0.025f) / 0.175f), 2f) - pow(abs((e.y + 0.01f + 0.54f * (fleece - 0.5f)) / 0.32f), 2f));
                    shade_5 = smoothstep(0.048f, 0.22f, lipDepth) * exp(-1.6f * (e.x - 0.34f) * (e.x - 0.34f) - 1.35f * (e.y + 0.39f)
                        * (e.y + 0.39f));
                    lit_5 = mix(lit_5, unlit + silver_3 * 0.35f, vec3(0.68f * shade_5 * (0.57f + 0.57f * ruffle)));
                    lit_5 = lit_5 + silver_3 * (span_2 * (118f * filament_1 + 15f * branch) * (0.53f + 1.5f * cap) * (1f + 1.3f
                        * unnamed.uFlash) + hole * (13f + 18f * ruffle) * (0.46f + 0.77f * (1f - mass_6)));
                    // At the western end of this gap, unlit scud passes in front of
                    // the light. Broken edges show through as the cloud turns in the wind.
                    leeCloud = vec2<f32>((e.x + 0.59f) / 0.35f, (e.y - 0.75f) / 0.98f);
                    shadeLobe = exp(-dot(leeCloud, leeCloud)) * (0.5f + 0.48f * mass_6);
                    shadowed = unlit + silver_3 * (0.14f + 0.58f * fleece + 0.54f * ruffle * (1f - mass_6));
                    lit_5 = mix(lit_5, shadowed, vec3(shadeLobe));
                    bed = mix(bed, lit_5, vec3(inner * smoothstep(0.007f, 0.09f, rift_1)));
                }
            }
            // Skylight diffuses through the thinner, seaward wall beyond the
            // right-hand break. The moving low rolls remain dark in its foreground.
            seaward = vec2<f32>((e.x - 1.52f) / 1.48f, (e.y + 1.42f * e.x - 0.4f) / 2.29f);
            seaGate = inner * smoothstep(0.74f, 1.55f, e.x) * exp(-dot(seaward, seaward));
            if (seaGate > 0.001f) {
                mantle = nearQ * 2.73f + vec3<f32>(fold_1 * 1.83f, near * 1.61f, cloud_4 * 1.15f);
                bankCloudShapeP11 = mantle;
                let bankCloudShapeSample11 = bankCloudShape(&bankCloudShapeP11);
                field = bankCloudShapeSample11;
                bankNoiseP9 = mantle * 7.2f + vec3<f32>(2.6f * field, fold_1, grit);
                let bankNoiseSample9 = bankNoise(&bankNoiseP9);
                torn = bankNoiseSample9;
                lip_2 = smoothstep(0.28f, 0.72f, 0.54f * field + 0.28f * torn + 0.18f * farCloud);
                openAir = 0.42f + 0.51f * (1f - density_4) + 0.65f * lip_2;
                nearOpening = (e.x - 1.38f) / 0.43f;
                bed = bed + silver_3 * seaGate * (0.25f + 0.72f * openAir) * (0.54f + 0.48f * lip_2) * (1f + 1.17f * exp(-nearOpening
                    * nearOpening));
            }
            softDeck = unnamed.uFogCol * mix(0.7f, 0.29f, smoothstep(0.36f, 0.67f, clump)) + silver_3 * eastern * (0.29f + 1.58f * (1f
                - smoothstep(0.34f, 0.6f, farCloud)));
            bed = mix(bed, softDeck, vec3(0.84f * reach_1));
            deck_3 = unnamed.uCoastalBank.z * (1f - unnamed.uSquall.x) * smoothstep(-0.014f, 0.13f, y_5);
            col_3 = mix(col_3, bed, vec3(deck_3 * 0.97f));
            skyT = skyT * (1f - deck_3 * 0.97f);
            clearSun = clearSun * (1f - deck_3 * (0.55f + 0.41f * density_4));
        }
    }
    if (y_5 < 0f) {
        col_3 = mix(col_3, unnamed.uFogCol, vec3(1f - smoothstep(-0.05f, 0f, y_5)));
        skyT = skyT * (1f - 1f - smoothstep(-0.05f, 0f, y_5));
    }
    let uCoastalBank2uValue = unnamed.uCoastalBank.z;
    let y5Value11 = y_5;
    if ((uCoastalBank2uValue > 0.002f) && (y5Value11 < 0.29f)) {
        coast_1 = unnamed.uCoastalBank.z * (1f - smoothstep(0.018f, 0.28f, max(y_5, 0f)));
        let col3Value = col_3;
        bankHorizonD = *d_11;
        let bankHorizonSample = bankHorizon(&bankHorizonD);
        col_3 = mix(col3Value, bankHorizonSample, vec3(coast_1 * 0.91f));
        skyT = skyT * (1f - coast_1 * 0.91f);
    }
    // Parallel curtains under the strait's low cloud deck. Wind shears
    // each shaft away from its base; the fringe dissolves into the cloud.
    if (unnamed.uPassageRain>0.001f && y_5<0.28f) {
        let slope = (*d_11).xz - unnamed.uCloudWind * y_5 * 0.66f;
        let shear = dot(slope,vec2<f32>(0.79f,-0.61f)) + unnamed.uTime * 0.002f;
        var edge = vec3<f32>(shear*5.1f+0.73f,1.3f+y_5*1.7f,0.51f);
        var thread = vec3<f32>(shear*236f+4f*y_5*y_5,3.1f+y_5*4f,0.6f);
        var curl = vec3<f32>(shear*22f,0.6f+y_5*4f,1f);
        let density = bankNoise(&edge) + 0.073f*bankNoise(&thread) + 0.18f*bankNoise(&curl);
        let veil = unnamed.uPassageRain * smoothstep(0.42f,0.84f,density)
            * smoothstep(-0.07f,0.05f,y_5) * (1f-smoothstep(0.07f,0.28f,y_5));
        col_3 = mix(col_3,unnamed.uFogCol*vec3<f32>(0.14f,0.18f,0.31f),0.8f*veil);
        skyT *= 1f - 0.8f*veil;
    }
    // Snow surrounds the camera, in front of even the low coastal clouds.
    let whiteout = smoothstep(.01, .05, unnamed.uFogDen);
    skyT *= 1f - whiteout;
    return mix(col_3, unnamed.uFogCol, whiteout);
}

// Apply the myth-shoal sky last; cloud transmission fades with its coverage.
// The terms that change from one pixel to the next: the moon's and the sun's disks, the stars and the meteors. skyCol
// leaves them out; the view sky draws everything else at half resolution and adds these at full resolution, weighted by
// skyT, which is exact because every layer skyCol puts over them is a mix or a sum.
fn sharpSky(d: vec3<f32>) -> vec3<f32> {
    var col = vec3(0f);
    let y = d.y;
    let md = dot(d, unnamed.uMoonDir);
    if (unnamed.uMoonDisk.x > 0f && md > 0.99978f) {
        let mt = normalize(cross(unnamed.uMoonDir, vec3<f32>(0f, 1f, 0f)));
        let mb = cross(mt, unnamed.uMoonDir);
        let mp = vec2<f32>(dot(d, mt), dot(d, mb)) / vec2(0.0134f);
        let r = length(mp);
        let aa = clamp(unnamed.uPixAngle / 0.0134f, 0.015f, 0.32f);
        let disc = 1f - smoothstep(1f - aa, 1f + aa, r);
        let face = sqrt(max(0f, 1f - r * r));
        var p = mp * 7f + vec2(2.3f);
        let terrain = mp + vec2<f32>(0.07f * fbm3(&p), 0.035f * (1f - face));
        let west = (terrain + vec2<f32>(0.36f, -0.2f)) * vec2<f32>(2.7f, 2.4f);
        let east = (terrain - vec2<f32>(0.25f, 0.04f)) * vec2<f32>(3.6f, 3f);
        let seas = clamp(exp(-dot(west, west)) + 0.85f * exp(-dot(east, east)), 0f, 1f);
        p = mp * 12f + vec2(face * 1.7f);
        let rocks = fbm3(&p);
        let surface = (0.86f - 0.49f * seas + 0.17f * (rocks - 0.45f)) * (0.54f + 0.46f * face);
        col = col + unnamed.uMoonDisk * surface * disc;
    }
    col = col + unnamed.uSunDisk * smoothstep(0.99985f, 0.99993f, dot(d, unnamed.uSunDir));
    if (unnamed.uStars > 0.001f && y > 0f && md < 0.99984f) {
        var ray = d;
        var celestial = celestialRay(&ray);
        let pole = vec3<f32>(0.8216759f, 0.55112404f, 0.14529635f);
        let east = normalize(cross(pole, vec3<f32>(0f, 1f, 0f)));
        let gal = vec3<f32>(dot(celestial, east), dot(celestial, cross(east, pole)), dot(celestial, pole));
        let close = pow(max(0f, md), 14f) * smoothstep(0.001f, 0.04f, unnamed.uMoonCol.x);
        let visible = unnamed.uStars * (1f - 0.91f * close) * smoothstep(0.005f, 0.22f, y);
        var band = exp(-gal.z * gal.z / 0.023f);
        var pixelAngle = unnamed.uPixAngle;
        var altitude = y;
        let regionalWeather = (1f - unnamed.uSquall.x) * (1f - unnamed.uStratus) * (1f - smoothstep(0.18f, 0.69f, unnamed.uSkyFog));
        col = col + starField(&celestial, &pixelAngle, &band, &altitude) * visible * (1f + 0.23f * unnamed.uSeaRegion.z * regionalWeather);
    }
    if (y > 0.02f) {
        var ray = d;
        col = col + meteorLight(&ray) * smoothstep(0.02f, 0.15f, y);
    }
    return col;
}

// The shoal sky over the plain one. skyCol has this single call site: a GPU compiler inlines every call, and skyCol is
// most of this shader, so a second call doubled its compile time (#611).
fn skyOverShoals(d: ptr<function, vec3<f32>>) -> vec3<f32> {
    var strength = 0f;
    if richSky {
        strength = unnamed.uMythBank.x;
    }
    var front = vec3(0f);
    if (strength > 0.0001f) {
        var shoalD = *d;
        front = mythShoalSky(&shoalD);
        if (strength >= 0.9999f) {
            clearSun = 0f;
            skyT = 0f;
            return front;
        }
    }
    var skyD = *d;
    var withClouds = true;
    let base = skyCol(&skyD, &withClouds);
    if (strength <= 0.0001f) {
        return base;
    }
    clearSun = clearSun * (1f - strength);
    skyT = skyT * (1f - strength);
    return mix(base, front, vec3(strength));
}

// The camera ray. uSkyLayer 0: the whole sky. 1: all but sharpSky's terms, with their weight in alpha (the half-resolution
// pass). 2: sharpSky's terms alone, which the draw blends by the destination's alpha.
@fragment
fn main(@location(0) vUv: vec2<f32>, @builtin(position) leanPixel: vec4<f32>) -> @location(0) vec4<f32> {
    if richSky {
    } else {
        if leanDissolveCell(leanPixel.xy) >= unnamed.uLeanShare {
            discard;
        }
    }
    let p = unnamed.uInvVP * vec4<f32>(vUv * 2f - vec2(1f), 1f, 1f);
    var d = normalize(p.xyz / vec3(p.w) - unnamed.uCamPos);
    var base = vec3(0f);
    if (unnamed.uSkyLayer <= 1.5f) {
        clearSun = 1f;
        skyT = 1f;
        base = skyOverShoals(&d);
        if (unnamed.uSkyLayer > 0.5f) {
            return vec4<f32>(base, skyT);
        }
    }
    // One call site, as for skyCol: layer 2 returns sharpSky alone, layer 0 adds it over the rest.
    let sharp = sharpSky(d);
    if (unnamed.uSkyLayer > 1.5f) {
        return vec4<f32>(sharp, 1f);
    }
    return vec4<f32>(base + skyT * sharp, 1f);
}
//!include lean-dissolve.wgsl
