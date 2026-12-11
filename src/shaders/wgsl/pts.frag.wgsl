// Hand-maintained spray points: stage-local names and notes only.
// Frozen GLSL: 5d56a38, pts.frag. Retain the translated diagnostic and
// original f32 arithmetic order, especially across alpha and glint terms.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uBowCol: vec3<f32>,
}

var<private> vPointCoord_1: vec2<f32>;
var<private> vEllipse_1: vec3<f32>;
var<private> vBig_1: f32;
var<private> vL_1: f32;
var<private> vSeed_1: f32;
var<private> o: vec4<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vPhosphor_1: f32;

fn shadeSprayPoint() {
    var quadCoordinates: vec2<f32>;
    var alignedCoordinates: vec2<f32>;
    var flightProgress: f32;
    var fadeDuringFlight: f32;
    var distAerosolSquared: f32;
    var rippleVariation: f32;
    var alphaAerosol: f32;
    var distLigamentSquared: f32;
    var bodyProfile: f32;
    var glintEdge: f32;
    var alphaLigament: f32;
    var radiusSquared: f32;
    var alphaRound: f32;

    // Convert native point coordinates into the frame of the projected drop.
    let _e61 = vPointCoord_1;
    quadCoordinates = ((_e61 * 2f) - vec2(1f));
    let _e66 = quadCoordinates[1u];
    quadCoordinates[1u] = -(_e66);
    let _e69 = quadCoordinates;
    let _e70 = vEllipse_1;
    let _e73 = quadCoordinates;
    let _e75 = vEllipse_1[1u];
    let _e78 = vEllipse_1[0u];
    let _e82 = vEllipse_1[2u];
    alignedCoordinates = vec2<f32>(dot(_e69, _e70.xy), (dot(_e73, vec2<f32>(-(_e75), _e78)) * _e82));
    let _e85 = vBig_1;
    if (_e85 < 0f) {
        // Bow droplets fade in early, then dissipate later in their flight.
        let _e87 = vL_1;
        flightProgress = (1f - _e87);
        let _e89 = flightProgress;
        let _e91 = flightProgress;
        fadeDuringFlight = (smoothstep(0f, 0.12f, _e89) * (1f - smoothstep(0.44f, 0.95f, _e91)));
        let _e95 = vBig_1;
        if (_e95 < -1.5f) {
            // A soft, wind-stretched cluster represents drops too fine to resolve separately.
            let _e98 = alignedCoordinates[0u];
            let _e100 = vSeed_1;
            let _e106 = alignedCoordinates[0u];
            let _e111 = alignedCoordinates[1u];
            alignedCoordinates[1u] = (_e111 + ((0.22f * sin(((_e98 * 4f) + (9f * _e100)))) * (0.8f - (0.3f * _e106))));
            let _e114 = alignedCoordinates;
            let _e115 = alignedCoordinates;
            distAerosolSquared = dot(_e114, _e115);
            let _e118 = alignedCoordinates[0u];
            let _e121 = alignedCoordinates[1u];
            let _e124 = vSeed_1;
            let _e130 = alignedCoordinates[1u];
            let _e132 = vSeed_1;
            rippleVariation = (0.69f + ((0.31f * sin((((6f * _e118) - (2f * _e121)) + (13f * _e124)))) * sin(((4.8f * _e130) + _e132))));
            let _e137 = fadeDuringFlight;
            let _e138 = vSeed_1;
            let _e142 = distAerosolSquared;
            let _e146 = rippleVariation;
            let _e148 = distAerosolSquared;
            alphaAerosol = ((((_e137 * (0.084f + (0.055f * _e138))) * exp((-3.8f * _e142))) * _e146) * (1f - smoothstep(0.56f, 1f, _e148)));
            let _e153 = unnamed.uBowCol;
            let _e155 = alphaAerosol;
            let _e156 = ((_e153 * vec3<f32>(0.73f, 0.82f, 0.85f)) * _e155);
            let _e157 = alphaAerosol;
            o = vec4<f32>(_e156.x, _e156.y, _e156.z, _e157);
            return;
        }
        // The flying ligament tapers toward its tail; only the short edge glints.
        let _e163 = alignedCoordinates[1u];
        let _e165 = alignedCoordinates[0u];
        let _e170 = alignedCoordinates[0u];
        let _e172 = vSeed_1;
        alignedCoordinates[1u] = ((_e163 * mix(1.6f, 0.83f, smoothstep(-0.8f, 0.8f, _e165))) + (0.11f * sin(((2.6f * _e170) + (_e172 * 6f)))));
        let _e179 = alignedCoordinates;
        let _e180 = alignedCoordinates;
        distLigamentSquared = dot(_e179, _e180);
        let _e182 = distLigamentSquared;
        let _e185 = distLigamentSquared;
        bodyProfile = (exp((-2.9f * _e182)) * (1f - smoothstep(0.56f, 1f, _e185)));
        let _e189 = alignedCoordinates;
        let _e191 = alignedCoordinates;
        glintEdge = exp((-13f * dot((_e189 - vec2<f32>(0.26f, 0.16f)), (_e191 - vec2<f32>(0.26f, 0.16f)))));
        let _e196 = fadeDuringFlight;
        let _e197 = bodyProfile;
        let _e199 = vSeed_1;
        alphaLigament = ((_e196 * _e197) * (0.28f + (0.12f * _e199)));
        let _e204 = unnamed.uBowCol;
        let _e205 = glintEdge;
        let _e209 = alphaLigament;
        let _e210 = ((_e204 * mix(vec3<f32>(0.39f, 0.54f, 0.6f), vec3<f32>(0.94f, 0.94f, 0.94f), vec3(_e205))) * _e209);
        let _e211 = alphaLigament;
        o = vec4<f32>(_e210.x, _e210.y, _e210.z, _e211);
        return;
    }
    // Ordinary spray discards outside the circular outline and keeps both size profiles.
    let _e216 = alignedCoordinates;
    let _e217 = alignedCoordinates;
    radiusSquared = dot(_e216, _e217);
    let _e219 = radiusSquared;
    if (_e219 > 1f) {
        discard;
    }
    let _e221 = radiusSquared;
    let _e223 = vL_1;
    let _e226 = radiusSquared;
    let _e228 = radiusSquared;
    let _e231 = radiusSquared;
    let _e234 = vL_1;
    let _e237 = vBig_1;
    alphaRound = mix((((1f - _e221) * _e223) * 0.55f), (((((1f - _e226) * (1f - _e228)) * (1f - _e231)) * _e234) * 0.22f), _e237);
    // All branches return premultiplied color; whale impact tints this final ordinary branch.
    let _e240 = unnamed.uCol;
    let _e241 = vPhosphor_1;
    let _e243 = vSeed_1;
    let _e248 = alphaRound;
    let _e249 = ((_e240 + ((vec3<f32>(0.012f, 0.61f, 0.82f) * _e241) * (0.16f + (0.58f * _e243)))) * _e248);
    let _e250 = alphaRound;
    o = vec4<f32>(_e249.x, _e249.y, _e249.z, _e250);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(4) vEllipse: vec3<f32>, @location(3) vBig: f32, @location(2) vL: f32, @location(5) @interpolate(flat) vSeed: f32, @location(1) @interpolate(flat) vPhosphor: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vEllipse_1 = vEllipse;
    vBig_1 = vBig;
    vL_1 = vL;
    vSeed_1 = vSeed;
    vPhosphor_1 = vPhosphor;
    shadeSprayPoint();
    let _e13 = o;
    return _e13;
}
