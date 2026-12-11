// Hand-maintained lantern jellyfish frag stage. Frozen GLSL 06c435ec9ea6 (5d56a38).
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uAmbient: vec3<f32>,
    uSunlight: vec3<f32>,
    uVis: vec2<f32>,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vWater_1: vec3<f32>;
var<private> vLife_1: vec4<f32>;
var<private> vWaterN_1: vec3<f32>;
var<private> vCenter_1: vec3<f32>;
var<private> vRadius_1: f32;
var<private> o: vec4<f32>;

// Closest approach to the arm segment in ray space, shared by the oral arms and thin filaments.
fn armDistance2(ro: ptr<function, vec3<f32 >>, rd: ptr<function, vec3<f32 >>, a: ptr<function, vec3<f32 >>, b: ptr<function, vec3<f32 >>) -> f32 {
    var axis: vec3<f32>;
    var fromRay: vec3<f32>;
    var across: vec3<f32>;
    var off: vec3<f32>;
    var alongSegment: f32;
    var delta: vec3<f32>;
    axis = (( * b) - ( * a));
    fromRay = (( * a) - ( * ro));
    across = (axis - (( * rd) * dot(( * rd), axis)));
    off = (fromRay - (( * rd) * dot(( * rd), fromRay)));
    alongSegment = clamp(( - (dot(off, across)) / max(0.0001f, dot(across, across))), 0f, 1f);
    delta = (off + (across * alongSegment));
    return dot(delta, delta);
}

// Trace the bell and arms after refraction at the surface; attenuate both by the water path.
fn shadeLanternJellyfish() {
    var eye: vec3<f32>;
    var range: f32;
    var trans: f32;
    var waterN: vec3<f32>;
    var rayDirection: vec3<f32>;
    var rayOrigin: vec3<f32>;
    var phase: f32;
    var seed: f32;
    var pulse: f32;
    var width: f32;
    var height: f32;
    var lean: f32;
    var yaw: f32;
    var turn: mat2x2<f32>;
    var scaled: vec3<f32>;
    var scaledDirection: vec3<f32>;
    var scaledOrigin: vec3<f32>;
    var quadA: f32;
    var quadB: f32;
    var disc: f32;
    var pixel: f32;
    var veil: f32;
    var lip: f32;
    var canals: f32;
    var stomach: f32;
    var root: f32;
    var bellStep: i32;
    var sampleDistance: f32;
    var firstSample: f32;
    var bellSample: vec3<f32>;
    var angle: f32;
    var radial: f32;
    var lobes: f32;
    var margin: f32;
    var lower: f32;
    var normal: vec3<f32>;
    var facing: f32;
    var wall: f32;
    var optical: f32;
    var radialFlow: f32;
    var canalAngle: f32;
    var stem: f32;
    var fork: f32;
    var channel: f32;
    var flare: f32;
    var visible: f32;
    var core: vec2<f32>;
    var quarter: f32;
    var angle_1: f32;
    var coreOffset: vec2<f32>;
    var ring: f32;
    var foot: vec2<f32>;
    var arms: f32;
    var filaments: f32;
    var armIndex: i32;
    var oral: bool;
    var index: f32;
    var angle_2: f32;
    var axis_1: vec2<f32>;
    var across_1: vec2<f32>;
    var len: f32;
    var radius: f32;
    var prev: vec3<f32>;
    var tail: vec3<f32>;
    var armRayOrigin: vec3<f32>;
    var armRayDirection: vec3<f32>;
    var armStart: vec3<f32>;
    var armEnd: vec3<f32>;
    var filamentIndex: i32;
    var d: f32;
    var lag: f32;
    var opening: f32;
    var sweep: f32;
    var endXZ: vec2<f32>;
    var end: vec3<f32>;
    var widthAt: f32;
    var radiusLimit: f32;
    var radius2_: f32;
    var signal: f32;
    var filamentRayOrigin: vec3<f32>;
    var filamentRayDirection: vec3<f32>;
    var filamentStart: vec3<f32>;
    var filamentEnd: vec3<f32>;
    var tissue: f32;
    var glow: f32;
    var pigment: vec3<f32>;
    var interior: vec3<f32>;
    var reflected: vec3<f32>;
    var alpha: f32;
    var light: vec3<f32>;
    eye = (unnamed.uEye - vWater_1);
    range = length(eye);
    eye = (eye / vec3(range));
    trans = ((((1f - smoothstep(19f, 42f, range)) * vLife_1[3u]) * unnamed.uVis[1u]) * (0.4f + (0.6f * max(eye[1u], 0f))));
    if (trans<0.002f) {
        discard;
    }
    waterN = normalize(vWaterN_1);
    rayDirection = refract( - (eye), normalize(mix(vec3<f32>(0f, 1f, 0f), waterN, vec3(0.73f))), 0.75f);
    rayOrigin = ((vWater_1 - vCenter_1) / vec3(vRadius_1));
    phase = vLife_1[0u];
    seed = vLife_1[1u];
    pulse = vLife_1[2u];
    width = (1f - (0.25f * pulse));
    height = (0.47f + (0.27f * pulse));
    lean = (0.46f + (0.35f * sin(((1.8f * seed) + (0.16f * vLife_1[0u])))));
    yaw = (seed * 2.4f);
    turn = mat2x2<f32>(vec2<f32>(cos(yaw), sin(yaw)), vec2<f32>( - (sin(yaw)), cos(yaw)));
    let turnedOrigin = (turn * rayOrigin.xz);
    rayOrigin[0u] = turnedOrigin.x;
    rayOrigin[2u] = turnedOrigin.y;
    let turnedDirection = (turn * rayDirection.xz);
    rayDirection[0u] = turnedDirection.x;
    rayDirection[2u] = turnedDirection.y;
    rayOrigin[0u] = (rayOrigin[0u] + (lean * rayOrigin[1u]));
    rayDirection[0u] = (rayDirection[0u] + (lean * rayDirection[1u]));
    rayDirection = normalize(rayDirection);
    scaled = vec3<f32>((1f / width), (1f / height), (1f / width));
    scaledDirection = (rayDirection * scaled);
    scaledOrigin = (rayOrigin * scaled);
    quadA = dot(scaledDirection, scaledDirection);
    quadB = dot(scaledDirection, scaledOrigin);
    disc = ((quadB * quadB) - (quadA * (dot(scaledOrigin, scaledOrigin) - 1f)));
    pixel = min(0.14f, (0.4f * max(length(dpdx(rayOrigin)), length(dpdy(rayOrigin)))));
    veil = 0f;
    lip = 0f;
    canals = 0f;
    stomach = 0f;
    if (disc>0f) {
        root = sqrt(disc);
        bellStep = 0i;
        loop {
            if (bellStep<2i) {
                let entryB = quadB;
                if (bellStep == 0i) {
                    firstSample = - (root);
                } else {
                    firstSample = root;
                }
                sampleDistance = (( - (entryB) + firstSample) / quadA);
                bellSample = (rayOrigin + (rayDirection * sampleDistance));
                angle = atan2(bellSample[2u], bellSample[0u]);
                radial = clamp((length(bellSample.xz) / width), 0f, 1f);
                lobes = cos((((8f * angle) + seed) + (0.27f * sin((3f * angle)))));
                margin = (( - 0.023f + (0.057f * lobes)) + (0.026f * sin(((2f * angle) - phase))));
                lower = smoothstep((margin - 0.018f), (margin + 0.022f), bellSample[1u]);
                let bellTravel = sampleDistance;
                let bellBottom = lower;
                if ((bellTravel<0f) || (bellBottom <= 0f)) {
                    continue;
                }
                normal = normalize(((bellSample * scaled) * scaled));
                facing = abs(dot(normal, rayDirection));
                wall = (0.12f / max(0.24f, facing));
                optical = ((1f - exp( - (wall))) * (0.82f + ((0.18f * lobes) * radial)));
                radialFlow = ((phase - (0.9f * radial)) - (0.26f * lobes));
                canalAngle = ((((8f * angle) + seed) + (0.24f * sin(((2f * angle) + seed)))) + (0.24f * sin(((4f * radial) - angle))));
                stem = (0.5f + (0.5f * cos(canalAngle)));
                fork = (0.5f + (0.5f * cos(((2f * canalAngle) - (0.45f * lobes)))));
                channel = mix(pow(stem, 18f), pow(fork, 12f), smoothstep(0.48f, 0.91f, radial));
                flare = (exp(( - 6f * (bellSample[1u] - margin))) * (0.48f + ((0.52f * lobes) * lobes)));
                visible = (lower * select(0.56f, 1f, (bellStep == 0i)));
                veil = (veil + (visible * optical));
                lip = (lip + ((visible * flare) * (0.45f + (0.55f * facing))));
                canals = (canals + ((((visible * channel) * smoothstep(0.16f, 0.43f, radial)) * (0.47f + (0.26f * sin(radialFlow)))) * (0.68f + (0.32f * flare))));
                continue;
            } else {
                break;
            }
            continuing {
                bellStep = (bellStep + 1i);
            }
        }
        core = ((rayOrigin + (rayDirection * (((height * 0.43f) - rayOrigin[1u]) / rayDirection[1u]))).xz / vec2(width));
        quarter = 1.5707963f;
        let internalAngle = ((atan2(core[1u], core[0u]) + seed) + (0.5f * quarter));
        let quarterTurn = quarter;
        angle_1 = ((internalAngle - (floor((internalAngle / quarterTurn)) * quarterTurn)) - (0.5f * quarter));
        coreOffset = ((vec2<f32>(cos(angle_1), sin(angle_1)) * length(core)) - vec2<f32>(0.26f, 0f));
        ring = length((coreOffset / vec2<f32>(0.14f, 0.115f)));
        stomach = (exp((( - 6.5f * (ring - 1f)) * (ring - 1f))) * smoothstep( - 0.14f, - 0.03f, coreOffset[0u]));
        stomach = (stomach + (0.19f * exp(( - 7f * dot(core, core)))));
    }
    foot = (rayOrigin + (rayDirection * (( - 0.8f - rayOrigin[1u]) / rayDirection[1u]))).xz;
    arms = 0f;
    filaments = 0f;
    if (dot(foot, foot)<5.2f) {
        armIndex = 0i;
        loop {
            if (armIndex<8i) {
                oral = (armIndex >= 4i);
                let armNumber = armIndex;
                index = f32((armNumber - (i32(floor((f32(armNumber) / f32(4i)))) * 4i)));
                angle_2 = ((seed + (1.5707963f * index)) + select(0f, 0.44f, oral));
                axis_1 = vec2<f32>(cos(angle_2), sin(angle_2));
                across_1 = vec2<f32>( - (axis_1[1u]), axis_1[0u]);
                len = (select(1.88f, 1.4f, oral) * (0.87f + (0.23f * sin((seed + (2.43f * index))))));
                radius = select(0.9f, 0.21f, oral);
                prev = vec3<f32>(((axis_1[0u] * radius) * width), - 0.035f, ((axis_1[1u] * radius) * width));
                tail = (prev + vec3<f32>(0.66f, - (len), 0f));
                armRayOrigin = rayOrigin;
                armRayDirection = rayDirection;
                armStart = prev;
                armEnd = tail;
                let oralDistance = armDistance2(( & armRayOrigin), ( & armRayDirection), ( & armStart), ( & armEnd));
                if (oralDistance>0.9f) {
                    continue;
                }
                filamentIndex = 1i;
                loop {
                    if (filamentIndex <= 6i) {
                        d = (f32(filamentIndex) / 6f);
                        lag = (phase - (select(4.6f, 3.8f, oral) * d));
                        opening = (1f - (0.25f * pow((0.5f + (0.5f * cos(lag))), 3f)));
                        sweep = (((0.66f * d) * d) + ((0.21f * d) * sin(((4f * d) + seed))));
                        endXZ = (axis_1 * ((radius * opening) + ((d * select(0.23f, 0.15f, oral)) * sin((lag + angle_2)))));
                        endXZ = (endXZ + vec2<f32>(sweep, (((0.18f * d) * d) * cos(((lag * 0.6f) + seed)))));
                        endXZ = (endXZ + (((across_1 * d) * select(0.34f, 0.22f, oral)) * sin(((lag + index) + (0.95f * d)))));
                        end = vec3<f32>(endXZ[0u], (( - (d) * len) * (1f + (0.065f * cos(lag)))), endXZ[1u]);
                        if oral {
                            radiusLimit = ((0.1f + (0.061f * sin(((lag + (8f * d)) + angle_2)))) * (1f - (0.6f * d)));
                        } else {
                            radiusLimit = (0.027f * (1f - (0.52f * d)));
                        }
                        widthAt = radiusLimit;
                        radius2_ = ((widthAt * widthAt) + (pixel * pixel));
                        filamentRayOrigin = rayOrigin;
                        filamentRayDirection = rayDirection;
                        filamentStart = prev;
                        filamentEnd = end;
                        let filamentDistance = armDistance2(( & filamentRayOrigin), ( & filamentRayDirection), ( & filamentStart), ( & filamentEnd));
                        signal = (((exp(( - (filamentDistance) / radius2_)) * widthAt) * inverseSqrt(radius2_)) * (1f - (0.55f * d)));
                        if oral {
                            arms = max(arms, (signal * (0.59f + (0.29f * cos((lag + (7f * d)))))));
                        } else {
                            filaments = max(filaments, signal);
                        }
                        prev = end;
                        continue;
                    } else {
                        break;
                    }
                    continuing {
                        filamentIndex = (filamentIndex + 1i);
                    }
                }
                continue;
            } else {
                break;
            }
            continuing {
                armIndex = (armIndex + 1i);
            }
        }
    }
    tissue = (((((veil + (0.22f * lip)) + (0.19f * canals)) + (0.45f * stomach)) + (0.57f * arms)) + (0.22f * filaments));
    if ((tissue * trans)<0.002f) {
        discard;
    }
    glow = ((0.66f + (0.34f * pulse)) * ((((((0.8f * veil) + (0.18f * lip)) + (0.33f * canals)) + (0.41f * stomach)) + (0.46f * arms)) + (0.26f * filaments)));
    pigment = mix(vec3<f32>(0.064f, 0.57f, 0.52f), vec3<f32>(0.27f, 0.39f, 0.65f), vec3((0.5f + (0.5f * sin((seed * 5f))))));
    interior = mix(pigment, vec3<f32>(0.45f, 0.67f, 0.6f), vec3(0.5f));
    reflected = ((((unnamed.uAmbient * 0.64f) + (unnamed.uSunlight * 0.22f)) * vec3<f32>(0.48f, 0.69f, 0.66f)) * tissue);
    alpha = (min(0.58f, (tissue * 0.63f)) * trans);
    light = (reflected + (((pigment * ((1.43f * glow) + (0.08f * tissue))) + ((interior * 0.2f) * stomach)) * unnamed.uVis[0u]));
    let attenuatedLight = (light * trans);
    o = vec4<f32>(attenuatedLight.x, attenuatedLight.y, attenuatedLight.z, alpha);
    return;
}

@fragment 
fn main(@location(0) vWater: vec3<f32>, @location(3) @interpolate(flat) vLife: vec4<f32>, @location(1) vWaterN: vec3<f32>, @location(2) @interpolate(flat) vCenter: vec3<f32>, @location(4) @interpolate(flat) vRadius: f32) -> @location(0) vec4<f32> {
    vWater_1 = vWater;
    vLife_1 = vLife;
    vWaterN_1 = vWaterN;
    vCenter_1 = vCenter;
    vRadius_1 = vRadius;
    shadeLanternJellyfish();
    return o;
}
