// Hand-maintained breaking crest shading (frozen GLSL 5d56a38).
// Keep translated expression order, the diagnostic, and derivative placement before the early discard.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCamPos: vec3<f32>,
    uWaterCol: vec3<f32>,
    uSSSCol: vec3<f32>,
    uSkyCol: vec3<f32>,
    uFogCol: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uFogDen: f32,
    uNight: f32,
}

var<private> vPatch_1: vec2<f32>;
var<private> vEvent_1: vec4<f32>;
var<private> vWorld_1: vec3<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> o: vec4<f32>;

// Deterministic flake hash; preserve the original operation order to keep the small fibers in place.
fn hashFoamCell(foamSample: ptr<function, vec2<f32>>) -> f32 {
    var mixedHash: vec3<f32>;

    let _e7 = (*foamSample);
    mixedHash = fract((_e7.xyx * vec3<f32>(0.1031f, 0.1137f, 0.0927f)));
    let _e11 = mixedHash;
    let _e12 = mixedHash;
    let _e17 = mixedHash;
    mixedHash = (_e17 + vec3(dot(_e11, (_e12.yzx + vec3(19.19f)))));
    let _e21 = mixedHash.x;
    let _e23 = mixedHash.y;
    let _e26 = mixedHash.z;
    return fract(((_e21 + _e23) * _e26));
}

// Blend four neighbouring cells to drive both the coarse tears and the finer threads.
fn fractureNoise(fracturePoint: ptr<function, vec2<f32>>) -> f32 {
    var noiseCorner: vec2<f32>;
    var noiseFraction: vec2<f32>;
    var param0corner00: vec2<f32>;
    var param_1_corner10: vec2<f32>;
    var param_2_corner01: vec2<f32>;
    var param_3_corner11: vec2<f32>;

    let _e14 = (*fracturePoint);
    noiseCorner = floor(_e14);
    let _e16 = (*fracturePoint);
    noiseFraction = fract(_e16);
    let _e18 = noiseFraction;
    let _e19 = noiseFraction;
    let _e21 = noiseFraction;
    noiseFraction = ((_e18 * _e19) * (vec2(3f) - (_e21 * 2f)));
    let _e26 = noiseCorner;
    param0corner00 = _e26;
    let _e27 = hashFoamCell((&param0corner00));
    let _e28 = noiseCorner;
    param_1_corner10 = (_e28 + vec2<f32>(1f, 0f));
    let _e30 = hashFoamCell((&param_1_corner10));
    let _e32 = noiseFraction.x;
    let _e34 = noiseCorner;
    param_2_corner01 = (_e34 + vec2<f32>(0f, 1f));
    let _e36 = hashFoamCell((&param_2_corner01));
    let _e37 = noiseCorner;
    param_3_corner11 = (_e37 + vec2(1f));
    let _e40 = hashFoamCell((&param_3_corner11));
    let _e42 = noiseFraction.x;
    let _e45 = noiseFraction.y;
    return mix(mix(_e27, _e30, _e32), mix(_e36, _e40, _e42), _e45);
}

// The thicker lower body transmits sea colour; only the thin rim fractures into visible fibers.
fn shadeLipPatch() {
    var s_spanCoordinate: f32;
    var sheetCoordinate: f32;
    var age_sectionAge: f32;
    var sectionSeed: f32;
    var fibres: vec2<f32>;
    var coarse: f32;
    var param_4_coarseNoiseAt: vec2<f32>;
    var threads: f32;
    var param_5_threadNoiseAt: vec2<f32>;
    var edge_rimDistance: f32;
    var shatterAge: f32;
    var gaps_tornGaps: f32;
    var sheetSkin: f32;
    var frothWeight: f32;
    var whitewaterWash: f32;
    var bodyOpacity: f32;
    var alpha_coverage: f32;
    var surfaceNormal: vec3<f32>;
    var view_eyeDirection: vec3<f32>;
    var grazing: f32;
    var transmittedLight: f32;
    var transmittedWater: vec3<f32>;
    var wetTint: vec3<f32>;
    var frothTint: vec3<f32>;
    var foggedColor: vec3<f32>;

    let _e82 = vPatch_1.x;
    s_spanCoordinate = _e82;
    let _e84 = vPatch_1.y;
    sheetCoordinate = _e84;
    let _e86 = vEvent_1.y;
    age_sectionAge = _e86;
    let _e88 = vEvent_1.z;
    sectionSeed = _e88;
    let _e89 = s_spanCoordinate;
    let _e91 = sectionSeed;
    let _e94 = sheetCoordinate;
    let _e96 = age_sectionAge;
    fibres = vec2<f32>(((_e89 * 49f) + (_e91 * 91f)), ((_e94 * 4f) - (_e96 * 0.82f)));
    let _e100 = fibres;
    param_4_coarseNoiseAt = (_e100 * vec2<f32>(0.27f, 1.5f));
    let _e102 = fractureNoise((&param_4_coarseNoiseAt));
    coarse = _e102;
    let _e103 = fibres;
    let _e104 = coarse;
    param_5_threadNoiseAt = (_e103 + vec2<f32>((_e104 * 5f), 0f));
    let _e108 = fractureNoise((&param_5_threadNoiseAt));
    threads = _e108;
    let _e109 = sheetCoordinate;
    let _e110 = coarse;
    edge_rimDistance = (_e109 - (0.88f + (0.13f * _e110)));
    let _e114 = age_sectionAge;
    shatterAge = smoothstep(0.52f, 1.31f, _e114);
    let _e116 = threads;
    let _e117 = sheetCoordinate;
    let _e121 = shatterAge;
    gaps_tornGaps = smoothstep(0.22f, 0.56f, ((_e116 + ((0.44f - _e117) * 0.95f)) - (0.15f * _e121)));
    let _e125 = edge_rimDistance;
    let _e128 = gaps_tornGaps;
    let _e129 = sheetCoordinate;
    sheetSkin = ((1f - smoothstep(-0.09f, 0.045f, _e125)) * mix(1f, _e128, smoothstep(0.42f, 0.88f, _e129)));
    let _e133 = sheetCoordinate;
    let _e134 = threads;
    let _e138 = age_sectionAge;
    frothWeight = (smoothstep(0.45f, 0.88f, (_e133 + (0.19f * _e134))) * smoothstep(0.13f, 0.64f, _e138));
    let _e142 = vEvent_1.w;
    let _e143 = threads;
    let _e146 = sheetCoordinate;
    let _e149 = sheetCoordinate;
    whitewaterWash = (((_e142 * smoothstep(0.3f, 0.74f, _e143)) * smoothstep(0f, 0.24f, _e146)) * smoothstep(0f, 0.36f, (1f - _e149)));
    let _e154 = vEvent_1.x;
    bodyOpacity = smoothstep(0.025f, 0.42f, _e154);
    let _e156 = bodyOpacity;
    let _e157 = sheetSkin;
    let _e159 = sheetCoordinate;
    let _e163 = whitewaterWash;
    alpha_coverage = (((_e156 * _e157) * mix(0.95f, 0.65f, smoothstep(0.35f, 0.85f, _e159))) + (0.49f * _e163));
    let _e166 = frothWeight;
    let _e167 = whitewaterWash;
    frothWeight = max(_e166, smoothstep(0f, 0.21f, _e167));
    let _e170 = vWorld_1;
    let _e171 = dpdx(_e170);
    let _e172 = vWorld_1;
    let _e173 = dpdy(_e172);
    surfaceNormal = normalize((cross(_e171, _e173) + vec3<f32>(0f, 0.000000001f, 0f)));
    let _e177 = alpha_coverage;
    if (_e177 < 0.007f) {
        discard;
    }
    let _e180 = unnamed.uCamPos;
    let _e181 = vWorld_1;
    view_eyeDirection = normalize((_e180 - _e181));
    let _e184 = surfaceNormal;
    let _e185 = view_eyeDirection;
    let _e188 = surfaceNormal;
    surfaceNormal = (_e188 * sign(dot(_e184, _e185)));
    let _e190 = surfaceNormal;
    let _e191 = view_eyeDirection;
    grazing = (1f - clamp(dot(_e190, _e191), 0f, 1f));
    let _e195 = surfaceNormal;
    let _e198 = unnamed.uSunDir;
    transmittedLight = pow(((max(0f, dot(-(_e195), _e198)) * 0.78f) + 0.15f), 2f);
    let _e205 = unnamed.uWaterCol;
    let _e208 = unnamed.uSSSCol;
    let _e209 = transmittedLight;
    let _e213 = sheetCoordinate;
    transmittedWater = mix((_e205 * 0.86f), (_e208 * (0.51f + (_e209 * 0.84f))), vec3((0.36f + (0.31f * _e213))));
    // Water and scatter tints are reflectances, not emitted light. After
    // sunset the sky lights the sheet. The rim already uses that light.
    transmittedWater *= mix(vec3(1f), unnamed.uSkyCol, unnamed.uNight);
    let _e218 = transmittedWater;
    let _e220 = unnamed.uSkyCol;
    let _e222 = grazing;
    let _e224 = grazing;
    wetTint = mix(_e218, (_e220 * 0.68f), vec3((0.15f + ((0.23f * _e222) * _e224))));
    let _e230 = unnamed.uSkyCol;
    let _e233 = unnamed.uFogCol;
    let _e237 = unnamed.uSunCol;
    let _e238 = surfaceNormal;
    let _e240 = unnamed.uSunDir;
    frothTint = (((_e230 * 1.5f) + (_e233 * 0.5f)) + (_e237 * (0.12f + (0.24f * max(0f, dot(_e238, _e240))))));
    let _e247 = wetTint;
    let _e248 = frothTint;
    let _e249 = frothWeight;
    let _e250 = threads;
    foggedColor = mix(_e247, _e248, vec3((_e249 * (0.35f + (0.62f * _e250)))));
    let _e256 = foggedColor;
    let _e258 = unnamed.uFogCol;
    let _e260 = unnamed.uCamPos;
    let _e261 = vWorld_1;
    let _e266 = unnamed.uFogDen;
    foggedColor = mix(_e256, _e258, vec3((1f - exp((-(length((_e260 - _e261))) * _e266)))));
    let _e272 = foggedColor;
    let _e273 = alpha_coverage;
    let _e274 = (_e272 * _e273);
    let _e275 = alpha_coverage;
    o = vec4<f32>(_e274.x, _e274.y, _e274.z, _e275);
    return;
}

@fragment 
fn main(@location(1) vPatch: vec2<f32>, @location(2) vEvent: vec4<f32>, @location(0) vWorld: vec3<f32>) -> @location(0) vec4<f32> {
    vPatch_1 = vPatch;
    vEvent_1 = vEvent;
    vWorld_1 = vWorld;
    shadeLipPatch();
    let _e7 = o;
    return _e7;
}
