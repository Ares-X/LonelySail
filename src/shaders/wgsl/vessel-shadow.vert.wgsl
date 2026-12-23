// Hand-maintained shared vessel vertex stage for the shaded hull and its shadow.
// Frozen GLSL: 5d56a38, vessel-shadow.vert. Keep reflected names and layouts unchanged.
struct gl_DefaultUniformBlock {
    uRigMastFrame: array<vec4<f32>, 3>,
    uRigMastBend: array<vec4<f32>, 3>,
    uRigFlexTransform: vec4<f32>,
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uBillow: f32,
    uLuff: f32,
    uT: f32,
    uRigKind: f32,
    uBend: f32,
    uFluke: f32,
    uReef: vec2<f32>,
    uApparent: vec2<f32>,
    uCamXZ: vec2<f32>,
    uCanvasMetres: vec2<f32>,
    uGaskets: vec2<f32>,
    uSailSize: vec2<f32>,
    uJib: vec3<f32>,
    uSailFlow: vec3<f32>,
    uGaffFoot: vec4<f32>,
    uGaffHead: vec4<f32>,
    uGaffShift: vec4<f32>,
    uHullWash: array<vec4<f32>, 5>,
    uWashStation: f32,
    uDeckWash: array<vec4<f32>, 3>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(5) member: vec2<f32>,
    @location(4) member_1: vec2<f32>,
    @location(0) member_2: vec3<f32>,
    @location(1) member_3: vec3<f32>,
    @location(2) member_4: vec3<f32>,
    @location(3) @interpolate(flat) member_5: f32,
    @builtin(position) gl_Position: vec4<f32>,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> aPos_1: vec3<f32>;
var<private> aNor_1: vec3<f32>;
var<private> vUV: vec2<f32>;
var<private> aMat_1: f32;
var<private> aCol_1: vec3<f32>;
var<private> vWash: vec2<f32>;
var<private> aSleeveUV_1: vec2<f32>;
var<private> aBatten_1: vec2<f32>;
var<private> vW: vec3<f32>;
var<private> vN: vec3<f32>;
var<private> vC: vec3<f32>;
var<private> vM: f32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> gl_VertexIndex_1: i32;
var<private> gl_InstanceIndex_1: i32;

// The foot stays fixed; the mast approaches full bend only above its reference height.
fn rigMastBend(mast: i32, height: f32) -> vec2<f32> {
    let frame = unnamed.uRigMastFrame[mast];
    let h = clamp((height - frame.y) * frame.z, 0f, 1f);
    return unnamed.uRigMastBend[mast].xy * ((h * h) * (2f - h));
}

fn rigFlexOffset(z: f32, height: f32) -> vec2<f32> {
    let mastCount = unnamed.uRigFlexTransform.w;
    if (mastCount < 0.5f) { return vec2<f32>(0f); }
    if (mastCount < 1.5f) { return rigMastBend(0i, height); }

    // Blend between adjacent mast stations in the rig's longitudinal frame.
    let midStation = unnamed.uRigMastFrame[1].x;
    if (mastCount < 2.5f || z < midStation) {
        let t = smoothstep(unnamed.uRigMastFrame[0].x, midStation, z);
        return mix(rigMastBend(0i, height), rigMastBend(1i, height), vec2(t));
    }
    let t = smoothstep(midStation, unnamed.uRigMastFrame[2].x, z);
    return mix(rigMastBend(1i, height), rigMastBend(2i, height), vec2(t));
}

// Bend the spars, sails and lines in the same rig frame for the colour and shadow passes.
fn flexRigPoint(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    let frame = unnamed.uRigFlexTransform;
    if (frame.w < 0.5f) { return *p; }
    let rigZ = frame.x * (*p).z - frame.y * (*p).x + frame.z;
    let bend = rigFlexOffset(rigZ, (*p).y);
    let flexed = (*p).xz + vec2<f32>(frame.x * bend.x - frame.y * bend.y,
        frame.y * bend.x + frame.x * bend.y);
    (*p).x = flexed.x;
    (*p).z = flexed.y;
    return *p;
}

fn leechWave(path: ptr<function, f32>) -> f32 {
    let phase = unnamed.uSailFlow.y - 6.6f * (*path);
    return 0.74f * sin(phase) + 0.26f * sin(2.17f * phase + 0.8f);
}

// Offsets from the cut of a square sail. Use this same continuous surface
// for the silhouette and for the tangents passed to the lighting shader.
fn squareDrape(uv: ptr<function, vec2<f32>>, span: ptr<function, f32>, x: ptr<function, f32>, slope: ptr<function, vec2<f32>>) -> vec2<f32> {
    var u: f32;
    var v: f32;
    var area: f32;
    var arc: f32;
    var loose: f32;
    var mid: f32;
    var across: f32;
    var belly: f32;
    var shear: f32;
    var draft: f32;
    var looseEdge: f32;
    var load: f32;
    var twist: f32;
    var depth: f32;
    var leechWavePath: f32;
    var slack: f32;
    var phase_1: f32;
    var fluteRate: f32;
    var flute: f32;
    var ribs: f32;
    var cutDepth: f32;
    var amplitude: f32;
    var hem: f32;
    var arcU: f32;
    var midV: f32;
    var ribsD: f32;
    u = (*uv).x;
    v = (*uv).y;
    area = unnamed.uReef.y;
    arc = 4f * u * (1f - u);
    loose = 1f - v;
    mid = sin(3.14159f * v);
    across = (u - 0.5f) * unnamed.uSailFlow.z;
    belly = (0.26f + 0.74f * arc) * mid + 0.32f * arc * loose;
    shear = 1f - 0.53f * across;
    draft = 0.37f * *span * unnamed.uBillow / (0.34f + abs(unnamed.uBillow));
    looseEdge = mid * (0.24f + 0.76f * abs(2f * u - 1f)) * (1f + 1.1f * across) + 0.32f * loose * arc;
    load = draft * sqrt(area);
    twist = sin(unnamed.uSailFlow.x) * area;
    depth = load * belly * shear - twist * *x * mid;
    let spanValue = *span;
    let uLuffValue = unnamed.uLuff;
    let looseEdgeValue = looseEdge;
    leechWavePath = across + 0.48f * loose;
    let leechWaveSample = leechWave(&leechWavePath);
    depth = depth + min(0.32f, 0.072f * spanValue) * uLuffValue * looseEdgeValue * leechWaveSample;
    depth = depth + (1f - area) * 0.105f * arc * loose * sin(v * 28f + u * 2f);
    // Fullness between the head lashings runs out before the sheeted clews.
    slack = 1f - smoothstep(0.08f, 0.9f, abs(unnamed.uBillow));
    phase_1 = fract(unnamed.uReef.x * 0.325f);
    fluteRate = 3.65f + 0.85f * phase_1 - 0.79f * v;
    flute = u * fluteRate + 0.24f * sin(3.8f * v + 4f * phase_1) + 0.4108f * v + phase_1;
    ribs = sin(6.28318f * flute) + 0.21f * sin(12.56636f * flute - 0.7f);
    cutDepth = min(unnamed.uSailSize.x, unnamed.uSailSize.y) * select(0.064f, 0.081f, (unnamed.uCanvasMetres.x > 0f));
    amplitude = cutDepth * (0.6f + 0.4f * slack) * sqrt(area);
    hem = mid + 0.32f * loose;
    depth = depth + amplitude * arc * hem * ribs;
    // Differentiate the pressure belly and the large hanging folds directly.
    // The fine edge flutter stays in the silhouette and the torn lips in aNor.
    arcU = 4f - 8f * u;
    midV = 3.14159f * cos(3.14159f * v);
    (*slope) = (vec2<f32>(arcU * (0.74f * mid + 0.32f * loose), (0.26f + 0.74f * arc) * midV - 0.32f * arc) * shear - vec2<f32>(0.53f
        * unnamed.uSailFlow.z * belly, 0f)) * load;
    (*slope) = *slope - vec2<f32>(unnamed.uSailSize.x * mid, *x * midV) * twist;
    ribsD = 6.28318f * (cos(6.28318f * flute) + 0.42f * cos(12.56636f * flute - 0.7f));
    (*slope) = *slope + (vec2<f32>(arcU * hem, arc * (midV - 0.32f)) * ribs + vec2<f32>(fluteRate, 0.912f * cos(3.8f * v + 4f
        * phase_1) + (0.52f - u) * 0.79f) * (arc * hem * ribsD)) * amplitude;
    return vec2<f32>(0.1f * abs(draft) * arc * loose * area, depth);
}

fn gaffSurface(uv_1: ptr<function, vec2<f32>>) -> vec3<f32> {
    var u_1: f32;
    var v_1: f32;
    var area_1: f32;
    var gathered: f32;
    var foot: vec2<f32>;
    var head: vec2<f32>;
    var stack: f32;
    var cuff: f32;
    var height_1: f32;
    var middle: f32;
    var chord: f32;
    var freePart: f32;
    var draft_1: f32;
    var clew: vec2<f32>;
    var throat: vec2<f32>;
    var ray: f32;
    var fan: f32;
    var tension: f32;
    var flutter: f32;
    var leechWavePath: f32;
    var spill: f32;
    var belly_1: f32;
    var slack_1: f32;
    var flute_1: f32;
    var folds: f32;
    u_1 = (*uv_1).x;
    v_1 = (*uv_1).y;
    area_1 = unnamed.uReef.y;
    gathered = 1f - area_1;
    foot = mix(unnamed.uGaffFoot.xy, unnamed.uGaffFoot.zw, vec2(u_1));
    head = mix(unnamed.uGaffHead.xy + unnamed.uGaffShift.xy, unnamed.uGaffHead.zw + unnamed.uGaffShift.zw, vec2(u_1));
    stack = 0.115f / max(0.115f, head.x - foot.x);
    cuff = gathered * mix(1f, stack, smoothstep(0f, 0.12f, area_1));
    height_1 = cuff * min(v_1 / max(gathered, 0.0001f), 1f) + (1f - cuff) * clamp((v_1 - gathered) / max(area_1, 0.0001f), 0f, 1f);
    if (v_1 > 0.9999f) {
        height_1 = 1f;
    }
    middle = sin(3.14159f * height_1);
    chord = sin(3.14159f * u_1);
    freePart = smoothstep(-0.012f, 0.07f, v_1 - gathered);
    draft_1 = (pow(max(chord, 0f), 0.88f) * (1.21f - 0.49f * u_1) + 0.23f * u_1 * u_1 * u_1) * middle;
    // Fan-shaped folds spread from the reinforced corners. The eyelet holds
    // a finite area flat; the folds broaden as they travel into the canvas.
    clew = vec2<f32>(1f - u_1 + 0.12f, v_1 + 0.035f);
    throat = vec2<f32>(u_1 + 0.14f, 1f - v_1 + 0.035f);
    ray = sin(13f * atan2(clew.y, clew.x) + 2.6f * length(clew) + 0.35f * sin(6f * v_1));
    fan = ray * exp(-2.85f * length(clew)) + 0.7f * sin(11f * atan2(throat.y, throat.x) + 2.7f * length(throat)) * exp(-2.75f
        * length(throat));
    tension = 0.089f * fan * smoothstep(0.01f, 0.17f, v_1) * smoothstep(0.01f, 0.15f, 1f - v_1);
    let uLuffValue = unnamed.uLuff;
    let u1Value = u_1;
    let u1Value2 = u_1;
    let middleValue = middle;
    leechWavePath = u_1 * unnamed.uSailFlow.z + 0.32f * v_1;
    let leechWaveSample = leechWave(&leechWavePath);
    flutter = uLuffValue * u1Value * u1Value2 * middleValue * 0.095f * leechWaveSample;
    // The spar holds each horizontal edge. Only the free leech can twist open.
    spill = sin(unnamed.uSailFlow.x) * (mix(foot.y, head.y, height_1) - mix(unnamed.uGaffFoot.y, unnamed.uGaffHead.y,
        height_1)) * u_1 * middle;
    belly_1 = freePart * (unnamed.uBillow * 0.82f * draft_1 + tension * (1f + 0.4f * abs(unnamed.uBillow)) + flutter + spill);
    slack_1 = (1f - smoothstep(0.06f, 0.57f, abs(unnamed.uBillow))) * freePart * chord * middle;
    flute_1 = sin(29f * u_1 + 4.5f * height_1 + 0.72f * sin(height_1 * 5f + u_1 * 3f));
    belly_1 = belly_1 + 0.094f * slack_1 * flute_1;
    folds = sin(35f * v_1 + 0.72f * sin(5f * u_1)) + 0.21f * sin(64f * v_1 - 9f * u_1);
    belly_1 = belly_1 + 0.135f * gathered * (1f - freePart) * folds * (0.15f + 0.85f * chord);
    let belly1Value = belly_1;
    let footValue = mix(foot, head, vec2(height_1)) - vec2<f32>(0.125f * slack_1, 0f);
    return vec3<f32>(belly1Value, footValue.x, footValue.y);
}

fn positionVessel() {
    var p_1: vec3<f32>;
    var n: vec3<f32>;
    var local: vec2<f32>;
    var washDeck: bool;
    var station: f32;
    var wet: vec4<f32>;
    var local_1: vec4<f32>;
    var lamp: vec3<f32>;
    var toLamp: vec3<f32>;
    var r2_: f32;
    var local_2: vec2<f32>;
    var tarredSide: bool;
    var tarredEnd: bool;
    var along: f32;
    var local_3: vec2<f32>;
    var local_4: f32;
    var station_1: f32;
    var i_1: i32;
    var levels: vec4<f32>;
    var local_5: vec2<f32>;
    var local_6: f32;
    var canvas: bool;
    var a: f32;
    var local_7: vec2<f32>;
    var local_8: vec2<f32>;
    var local_9: vec2<f32>;
    var local_10: vec2<f32>;
    var local_11: vec2<f32>;
    var uv_2: vec2<f32>;
    var local_12: vec2<f32>;
    var i_2: i32;
    var foot_1: vec2<f32>;
    var head_1: vec2<f32>;
    var left: vec2<f32>;
    var right: vec2<f32>;
    var u_2: f32;
    var v_2: f32;
    var foot_2: vec2<f32>;
    var head_2: vec2<f32>;
    var surface: vec3<f32>;
    var gaffSurfaceUv: vec2<f32>;
    var du: f32;
    var dv: f32;
    var tu: vec3<f32>;
    var gaffSurfaceUv2: vec2<f32>;
    var tv: vec3<f32>;
    var gaffSurfaceUv3: vec2<f32>;
    var gaffSurfaceUv4: vec2<f32>;
    var across_1: f32;
    var local_13: f32;
    var turn: f32;
    var fold: mat2x2<f32>;
    var throat_1: vec2<f32>;
    var freedom: f32;
    var edgeWave: f32;
    var leechWavePath: f32;
    var u_3: f32;
    var v_3: f32;
    var area_2: f32;
    var gather: f32;
    var hoist: f32;
    var arc_1: f32;
    var loose_1: f32;
    var depthSlope: vec2<f32>;
    var squareDrapeUv: vec2<f32>;
    var squareDrapeSpan: f32;
    var squareDrapeX: f32;
    var squareDrapeSlope: vec2<f32>;
    var size: vec2<f32>;
    var phase_2: f32;
    var free: f32;
    var bunchedV: f32;
    var exposed: f32;
    var span_1: f32;
    var bay: f32;
    var offset: f32;
    var pocket: f32;
    var fullness: f32;
    var depth_1: f32;
    var loop_: f32;
    var fold_1: f32;
    var luffZ: f32;
    var chord_1: f32;
    var alongStay: f32;
    var freedom_1: f32;
    var leech: f32;
    var twist_1: f32;
    var mid_1: f32;
    var draft_2: f32;
    var flutter_1: f32;
    var leechWavePath2: f32;
    var pocket_1: f32;
    var flex: f32;
    var bay_1: f32;
    var round_: f32;
    var ray_1: f32;
    var ridge: f32;
    var clothDepth: f32;
    var localX: f32;
    var spar: vec2<f32>;
    var t: f32;
    var len: f32;
    var hem_1: f32;
    var breeze: f32;
    var extension: f32;
    var flow: vec2<f32>;
    var phase_3: f32;
    var slack_2: f32;
    var wave: f32;
    var zt: f32;
    var w: vec4<f32>;
    var flexRigPointP: vec3<f32>;
    var rel: vec2<f32>;
    var conditionValue29: bool;
    p_1 = aPos_1;
    n = aNor_1;
    if (((aMat_1 == 7.375f) || (aMat_1 == 7.4375f)) || (aMat_1 == 7.46875f)) || (aMat_1 == 7.484375f) {
        local = aCol_1.xy;
    } else {
        local = aPos_1.xz;
    }
    vUV = local;
    vWash = vec2<f32>(-1f, -1f);
    washDeck = (aMat_1 == 39f);
    if washDeck || (aMat_1 == 48f) {
        station = clamp(aPos_1.z / 3.2f, -1f, 1f);
        let uDeckWashValue = unnamed.uDeckWash[1i];
        if (station < 0f) {
            local_1 = unnamed.uDeckWash[0i];
        } else {
            local_1 = unnamed.uDeckWash[2i];
        }
        wet = mix(uDeckWashValue, local_1, vec4(smoothstep(0f, 1f, abs(station))));
        vWash = mix(wet.zw, wet.xy, vec2(smoothstep(-0.7f, 0.7f, aPos_1.x)));
        vUV = aPos_1.zx;
    }
    if (aMat_1 == 26f) {
        vUV = vec2<f32>(aPos_1.z + aPos_1.x * 0.68f, aPos_1.y - aPos_1.x * 0.54f);
    }
    if ((aMat_1 == 30f) || (aMat_1 == 32f)) || (aMat_1 == 33f) {
        vUV = vec2<f32>(aPos_1.x + 0.43f * aPos_1.z, aPos_1.y + 0.31f * aPos_1.z - 0.19f * aPos_1.x);
        // The main point light is the centre lantern. Bake the adjacent side
        // lantern's falloff into its fixed carvings; the flame intensity stays live.
        lamp = vec3<f32>(2.27f, 6.44f, -14.06f);
        lamp.x = lamp.x * select(1f, -1f, (aPos_1.x < 0f));
        toLamp = lamp - aPos_1;
        r2_ = dot(toLamp, toLamp);
        vWash.x = (0.24f + 0.76f * abs(dot(aNor_1, toLamp) * inverseSqrt(max(0.001f, r2_)))) / (1f + 2.5f * r2_);
    }
    if ((aMat_1 == 19f) || (aMat_1 == 21f)) || (aMat_1 == 19.25f) {
        if (aSleeveUV_1.y > 0f) {
            local_2 = aSleeveUV_1;
        } else {
            local_2 = vec2<f32>(aPos_1.x * 0.87f + aPos_1.z * 0.52f, aPos_1.y + aPos_1.z * 0.38f);
        }
        vUV = local_2;
    }
    tarredSide = (aMat_1 == 24f);
    tarredEnd = (aMat_1 == 25f);
    let sampleValue = (tarredSide || tarredEnd);
    let conditionValue8 = sampleValue || (aMat_1 == 5f);
    if (((conditionValue8 || (aMat_1 == 15f)) || (aMat_1 == 17f)) || (aMat_1 == 18f)) || (aMat_1 == 45f) || (aMat_1 == 47f) {
        if tarredSide || (aMat_1 == 17f) {
            along = aPos_1.z * unnamed.uWashStation;
            vUV = vec2<f32>(aPos_1.z, aPos_1.y - 0.18f * max(0f, along) * max(0f, along) - 0.045f * min(0f, along) * min(0f, along));
        } else {
            if (tarredEnd || (aMat_1 == 18f)) || (abs(aNor_1.z) > 0.88f) {
                local_3 = aPos_1.xy;
            } else {
                let aPos12uValue = aPos_1.z;
                if (abs(aNor_1.y) > 0.72f) {
                    local_4 = aPos_1.x;
                } else {
                    local_4 = aPos_1.y;
                }
                local_3 = vec2<f32>(aPos12uValue, local_4);
            }
            vUV = local_3;
        }
        let sampleValue2 = (tarredSide || tarredEnd);
        let conditionValue16 = (sampleValue2 || (aMat_1 == 17f)) || (aMat_1 == 47f);
        if conditionValue16 || (aMat_1 == 18f) {
            station_1 = clamp(2f + 2f * aPos_1.z * unnamed.uWashStation, 0f, 4f);
            i_1 = min(i32(station_1), 3i);
            levels = mix(unnamed.uHullWash[i_1], unnamed.uHullWash[i_1 + 1i], vec4(station_1 - f32(i_1)));
            vWash = mix(levels.zw, levels.xy, vec2(smoothstep(-0.39f, 0.39f, aPos_1.x))) - vec2(aPos_1.y);
        }
    }
    if (aMat_1 == 40f) {
        if (abs(aNor_1.y) > 0.72f) {
            local_5 = aPos_1.zx;
        } else {
            if (abs(aNor_1.x) > 0.72f) {
                local_6 = aPos_1.z;
            } else {
                local_6 = aPos_1.x;
            }
            local_5 = vec2<f32>(local_6, aPos_1.y);
        }
        vUV = local_5;
    }
    if (aMat_1 == 41f) || (aMat_1 == 42f) {
        vUV = vec2<f32>(aPos_1.x + 0.38f * aPos_1.z, aPos_1.y + 0.32f * aPos_1.z);
    }
    // Aged timber and rope carry their own cut (src/vessels/parts/aged-timber.js).
    canvas = (aMat_1 > 0.5f) && (aMat_1 < 1.5f);
    if (aMat_1 == 22f) {
        vUV = aCol_1.xy;
    }
    if (aMat_1 == 36f) {
        vUV = vec2<f32>(aPos_1.x + 0.63f * aPos_1.y, length(aPos_1.xy) + 0.58f * aPos_1.z);
    }
    if (aMat_1 == 37f) {
        a = floor(atan2(aPos_1.x, aPos_1.y) / 0.7853982f + 0.5f) * 0.7853982f;
        vUV = vec2<f32>(dot(aPos_1.xy, vec2<f32>(sin(a), cos(a))), dot(aPos_1.xy, vec2<f32>(cos(a), -sin(a))) + 0.65f * aPos_1.z);
    }
    if (aMat_1 == 23f) {
        vUV = aPos_1.xy;
    }
    if (aMat_1 == 46f) {
        if (abs(aNor_1.y) > 0.72f) {
            local_7 = aPos_1.xz;
        } else {
            if (abs(aNor_1.x) > 0.72f) {
                local_8 = aPos_1.yz;
            } else {
                local_8 = aPos_1.yx;
            }
            local_7 = local_8;
        }
        vUV = local_7;
    }
    if (aMat_1 == 44f) {
        // Only the round shaft has radial normals. Use the same projection
        // on both edges of a course, including its foot at y=0 and the
        // adjoining flat wall that passes inside the shaft's radius.
        if distance(aPos_1.xz, aNor_1.xz * length(aPos_1.xz)) < .001f {
            local_9 = vec2<f32>(atan2(aPos_1.z, aPos_1.x) * 2.3f, aPos_1.y);
        } else {
            if (abs(aNor_1.y) > 0.6f) {
                local_10 = vec2<f32>(aPos_1.x, aPos_1.z + 100f);
            } else {
                if (abs(aNor_1.x) > 0.6f) {
                    local_11 = vec2<f32>(aPos_1.z, aPos_1.y + 100f);
                } else {
                    local_11 = vec2<f32>(aPos_1.x, aPos_1.y + 100f);
                }
                local_10 = local_11;
            }
            local_9 = local_10;
        }
        vUV = local_9;
    }
    if (unnamed.uRigKind == 5f) {
        if canvas {
            local_12 = aCol_1.xy;
        } else {
            local_12 = vec2<f32>(0f, 0f);
        }
        uv_2 = local_12;
        if !(canvas) {
            uv_2.x = clamp((p_1.z - unnamed.uGaffFoot.y) / (unnamed.uGaffFoot.w - unnamed.uGaffFoot.y), 0f, 1f);
            for (i_2 = 0i; i_2 < 2i; i_2 = i_2 + 1i) {
                foot_1 = mix(unnamed.uGaffFoot.xy, unnamed.uGaffFoot.zw, vec2(uv_2.x));
                head_1 = mix(unnamed.uGaffHead.xy, unnamed.uGaffHead.zw, vec2(uv_2.x));
                uv_2.y = clamp((p_1.y - foot_1.x) / (head_1.x - foot_1.x), 0f, 1f);
                left = mix(unnamed.uGaffFoot.xy, unnamed.uGaffHead.xy, vec2(uv_2.y));
                right = mix(unnamed.uGaffFoot.zw, unnamed.uGaffHead.zw, vec2(uv_2.y));
                uv_2.x = clamp((p_1.z - left.y) / (right.y - left.y), 0f, 1f);
            }
        }
        u_2 = uv_2.x;
        v_2 = uv_2.y;
        foot_2 = mix(unnamed.uGaffFoot.xy, unnamed.uGaffFoot.zw, vec2(u_2));
        head_2 = mix(unnamed.uGaffHead.xy, unnamed.uGaffHead.zw, vec2(u_2));
        let canvasValue = canvas;
        let conditionValue21 = canvasValue || (aMat_1 == 20f);
        if conditionValue21 {
            gaffSurfaceUv = uv_2;
            let gaffSurfaceSample = gaffSurface(&gaffSurfaceUv);
            surface = gaffSurfaceSample;
            let surfaceValue = surface;
            let foot2Value = mix(foot_2, head_2, vec2(v_2));
            p_1 = p_1 + (surfaceValue - vec3<f32>(0f, foot2Value.x, foot2Value.y));
            if canvas {
                vUV = uv_2;
                du = select(0.003f, -0.003f, (u_2 > 0.996f));
                dv = select(0.003f, -0.003f, (v_2 > 0.996f));
                gaffSurfaceUv2 = uv_2 + vec2<f32>(du, 0f);
                let gaffSurfaceSample2 = gaffSurface(&gaffSurfaceUv2);
                tu = (gaffSurfaceSample2 - surface) / vec3(du);
                gaffSurfaceUv3 = uv_2 + vec2<f32>(0f, dv);
                let gaffSurfaceSample3 = gaffSurface(&gaffSurfaceUv3);
                tv = (gaffSurfaceSample3 - surface) / vec3(dv);
                n = normalize(cross(tu, tv) + vec3<f32>(0.000001f, 0f, 0f));
            }
        } else if (v_2 > 0.955f) {
            let pComponents = p_1.yz + mix(unnamed.uGaffShift.xy, unnamed.uGaffShift.zw, vec2(u_2));
            p_1.y = pComponents.x;
            p_1.z = pComponents.y;
        } else if (v_2 > 0.045f) {
            gaffSurfaceUv4 = uv_2;
            let gaffSurfaceSample4 = gaffSurface(&gaffSurfaceUv4);
            let pComponents2 = p_1.yz + (gaffSurfaceSample4.yz - mix(foot_2, head_2, vec2(v_2)));
            p_1.y = pComponents2.x;
            p_1.z = pComponents2.y;
        }
    } else if (unnamed.uRigKind == 4f) {
        if canvas {
            local_13 = aCol_1.x;
        } else {
            local_13 = select(0f, 1f, (aMat_1 == 16f));
        }
        across_1 = local_13;
        turn = -1.53f * (1f - unnamed.uReef.y) * across_1;
        fold = mat2x2<f32>(vec2<f32>(cos(turn), sin(turn)), vec2<f32>(-sin(turn), cos(turn)));
        throat_1 = vec2<f32>(unnamed.uReef.x, unnamed.uJib.x);
        let pComponents3 = throat_1 + fold * (p_1.yz - throat_1);
        p_1.y = pComponents3.x;
        p_1.z = pComponents3.y;
        let nComponents = fold * n.yz;
        n.y = nComponents.x;
        n.z = nComponents.y;
        if canvas {
            vUV = vec2<f32>(aPos_1.z - throat_1.y, aPos_1.y - throat_1.x);
            freedom = sin(3.14159f * across_1) * smoothstep(0.015f, 0.5f, aCol_1.y);
            leechWavePath = across_1 * unnamed.uSailFlow.z + 0.54f * aCol_1.y;
            let leechWaveSample = leechWave(&leechWavePath);
            edgeWave = leechWaveSample;
            p_1.x = p_1.x + freedom * (unnamed.uBillow * 0.57f * (0.3f + 0.7f * sin(2.36f * aCol_1.y)) + 0.088f
                * unnamed.uLuff * aCol_1.y * edgeWave + sin(unnamed.uSailFlow.x) * (p_1.z - throat_1.y) * aCol_1.y);
            p_1.x = p_1.x + freedom * 0.055f * (1f - unnamed.uReef.y) * sin(across_1 * 35f);
        } else {
            vUV = vec2<f32>(aPos_1.z, aPos_1.x * 0.46f + aPos_1.y);
        }
    } else {
        let canvasValue2 = canvas;
        let conditionValue22 = canvasValue2 || (unnamed.uRigKind == 3f);
        if conditionValue22 {
            u_3 = aCol_1.x;
            v_3 = aCol_1.y;
            area_2 = unnamed.uReef.y;
            gather = 1f - area_2;
            hoist = mix(0.035f, 1f, area_2);
            if (unnamed.uRigKind == 3f) {
                p_1.y = unnamed.uReef.x + (aBatten_1.x - unnamed.uReef.x) * hoist + (p_1.y - aBatten_1.x);
                p_1.z = p_1.z * sqrt(1f + aBatten_1.y * aBatten_1.y * (1f - hoist * hoist));
            } else if (unnamed.uRigKind != 1f) {
                p_1.y = unnamed.uReef.x + (p_1.y - unnamed.uReef.x) * hoist;
            }
            if canvas {
                vUV = aCol_1.xy;
                arc_1 = 4f * u_3 * (1f - u_3);
                if (unnamed.uRigKind == 2f) {
                    loose_1 = 1f - v_3;
                    squareDrapeUv = vec2<f32>(u_3, v_3);
                    squareDrapeSpan = aCol_1.z;
                    squareDrapeX = aPos_1.x;
                    let squareDrapeSample = squareDrape(&squareDrapeUv, &squareDrapeSpan, &squareDrapeX, &squareDrapeSlope);
                    depthSlope = squareDrapeSlope;
                    let pComponents4 = p_1.yz + squareDrapeSample;
                    p_1.y = pComponents4.x;
                    p_1.z = pComponents4.y;
                    let area2Value = (area_2 > 0.88f);
                    let conditionValue23 = area2Value && (abs(aNor_1.z) > 0.04f);
                    if conditionValue23 {
                        size = max(vec2<f32>(0.01f, 0.01f), unnamed.uSailSize * vec2<f32>(1f, hoist));
                        let aNor1Value = aNor_1.xy / vec2(aNor_1.z) - depthSlope / size;
                        n = normalize(vec3<f32>(aNor1Value.x, aNor1Value.y, 1f));
                    }
                    if (unnamed.uCanvasMetres.x > 0f) {
                        phase_2 = fract(unnamed.uReef.x * 0.325f);
                        if (gather > 0.0001f) {
                            // Bring part of the original cloth up to the head. It pleats
                            // under the yard in scallops between the tied rope gaskets.
                            free = max(0.08f, 1f - 0.92f * gather);
                            bunchedV = clamp((v_3 - free) / (1f - free + 0.00001f), 0f, 1f);
                            exposed = clamp(1f - v_3 / free, 0f, 1f);
                            p_1.y = unnamed.uReef.x + (p_1.y - unnamed.uReef.x) * exposed / max(0.0001f, 1f - v_3);
                            span_1 = u_3 * unnamed.uGaskets.x;
                            // Each batten takes the load along its full span. Only the canvas
                            // between spars can pocket; pressure reverses when the sail gybes.
                            bay = fract(span_1);
                            offset = 0.2f * sin(floor(span_1) * 2.33f + phase_2 * 5.3f);
                            // A batten stays straight while the short cloth panels form deeper pockets.
                            pocket = pow(max(sin(3.14159f * (bay + offset * bay * (1f - bay))), 0f), 0.7f);
                            fullness = pocket * (0.81f + 0.26f * sin(floor(span_1) * 1.97f + phase_2 * 4f));
                            depth_1 = unnamed.uGaskets.y * (0.16f + 0.84f * fullness) * gather;
                            loop_ = sin(3.14159f * bunchedV);
                            fold_1 = sin(9.42478f * bunchedV + 1.9f * pocket + 0.45f * sin(span_1 * 2f));
                            p_1.x = mix(p_1.x, (u_3 - 0.5f) * unnamed.uCanvasMetres.x, gather * (1f - exposed));
                            p_1.y = p_1.y - depth_1 * loop_ * (1f + 0.085f * fold_1);
                            p_1.z = mix(p_1.z, aPos_1.z, smoothstep(free - 0.045f * gather, free, v_3));
                            p_1.z = p_1.z + depth_1 * (0.52f * sin(6.28318f * bunchedV) + 0.23f * loop_ * fold_1);
                        }
                    }
                } else {
                    luffZ = unnamed.uJib.y * v_3;
                    chord_1 = p_1.z - luffZ;
                    if (unnamed.uRigKind == 1f) {
                        // Furl along the forestay. The tack and head stay attached at all areas.
                        alongStay = mix(unnamed.uReef.x, unnamed.uJib.z, v_3);
                        p_1.y = mix(alongStay, p_1.y, area_2);
                        chord_1 = chord_1 * area_2;
                        p_1.x = p_1.x * area_2 + 0.04f * gather * (1f - v_3) * sin(6.28318f * u_3);
                        chord_1 = chord_1 + 0.04f * gather * (1f - v_3) * (cos(6.28318f * u_3) - 1f);
                    }
                    freedom_1 = 1f - aCol_1.z;
                    leech = smoothstep(0f, 0.28f, u_3) * smoothstep(0.07f, 0.25f, abs(chord_1)) * v_3 * v_3;
                    twist_1 = unnamed.uJib.x + unnamed.uSailFlow.x * leech * freedom_1;
                    mid_1 = sin(3.14159f * v_3);
                    draft_2 = arc_1 * (1.32f - 0.7f * u_3) * (0.18f * (1f - v_3) + 0.82f * mid_1);
                    let u3Value = u_3;
                    let u3Value2 = u_3;
                    let mid1Value = mid_1;
                    let uLuffValue = unnamed.uLuff;
                    leechWavePath2 = u_3 * unnamed.uSailFlow.z + 0.39f * v_3;
                    let leechWaveSample2 = leechWave(&leechWavePath2);
                    flutter_1 = 0.112f * u3Value * u3Value2 * mid1Value * uLuffValue * leechWaveSample2;
                    pocket_1 = select(0.76f, 1.55f, (unnamed.uRigKind == 3f));
                    flex = freedom_1 * (unnamed.uBillow * pocket_1 * draft_2 + flutter_1);
                    if (unnamed.uRigKind == 3f) {
                        bay_1 = fract(v_3 * 6f);
                        round_ = sin(3.14159f * bay_1) * (1.18f - 0.36f * bay_1);
                        flex = flex + 0.047f * unnamed.uSailSize.y * unnamed.uBillow * arc_1 * round_;
                    }
                    let uRigKindValue = (unnamed.uRigKind == 1f);
                    let conditionValue24 = uRigKindValue && (unnamed.uCanvasMetres.x > 0f);
                    if conditionValue24 {
                        ray_1 = atan2(v_3, 1.14f - u_3);
                        ridge = sin(16f * ray_1 + 2f * v_3) + 0.22f * sin(27f * ray_1 - 0.75f);
                        clothDepth = min(unnamed.uCanvasMetres.x, unnamed.uCanvasMetres.y) * 0.089f;
                        flex = flex + clothDepth * arc_1 * (1f - v_3) * (0.18f + 0.82f * mid_1) * ridge * area_2;
                    }
                    if (unnamed.uRigKind == 0f) {
                        flex = flex + gather * 0.09f * arc_1 * sin(v_3 * 32f);
                    }
                    localX = p_1.x + flex;
                    p_1.x = cos(twist_1) * localX + sin(twist_1) * chord_1;
                    p_1.z = luffZ - sin(twist_1) * localX + cos(twist_1) * chord_1;
                }
            }
        }
    }
    if ((aMat_1 == 20f) && (unnamed.uRigKind == 2f)) && (unnamed.uCanvasMetres.x > 0f) {
        spar = vec2<f32>(unnamed.uReef.x + 0.035f, 0.34f);
        let pComponents5 = mix(spar, p_1.yz, vec2(1f - unnamed.uReef.y));
        p_1.y = pComponents5.x;
        p_1.z = pComponents5.y;
    }
    if (aMat_1 == 14f) {
        // aNor stores distance along the pennant, cloth length, and hem fraction.
        t = aNor_1.x;
        len = aNor_1.y;
        hem_1 = aNor_1.z;
        breeze = length(unnamed.uApparent);
        extension = breeze / sqrt(breeze * breeze + 3f);
        flow = unnamed.uApparent / vec2(max(breeze, 0.01f));
        phase_3 = unnamed.uT * 8.1f - t * (6f + min(breeze, 12f) * 0.32f) + 0.7f * hem_1;
        slack_2 = sqrt(max(0f, 1f - extension * extension));
        wave = (sin(phase_3) + 0.26f * sin(2.3f * phase_3)) * 0.075f * t * t * len * extension;
        p_1.z = p_1.z + t * len;
        let pComponents6 = p_1.xz + (flow * t * len * extension + vec2<f32>(flow.y, -flow.x) * wave);
        p_1.x = pComponents6.x;
        p_1.z = pComponents6.y;
        p_1.z = p_1.z - 0.09f * len * t * slack_2;
        p_1.y = p_1.y - len * t * slack_2 * (0.65f + 0.32f * t);
        n = vec3<f32>(1f, 0f, 0f);
    }
    if (aMat_1 > 5.5f) && (aMat_1 < 6.5f) {
        zt = max(-p_1.z - 1f, 0f);
        p_1.y = p_1.y + (unnamed.uBend * zt * zt * 0.035f + unnamed.uFluke * smoothstep(4f, 7.6f, -p_1.z) * (-p_1.z - 4f) * 0.35f);
    }
    let uModelValue = unnamed.uModel;
    flexRigPointP = p_1;
    let flexRigPointSample = flexRigPoint(&flexRigPointP);
    w = uModelValue * vec4<f32>(flexRigPointSample.x, flexRigPointSample.y, flexRigPointSample.z, 1f);
    vW = w.xyz;
    let uModelValue2 = unnamed.uModel;
    vN = mat3x3<f32>(uModelValue2[0].xyz, uModelValue2[1].xyz, uModelValue2[2].xyz) * n;
    vC = aCol_1;
    let washDeckValue = washDeck;
    conditionValue29 = washDeckValue;
    if !(washDeckValue) {
        let uRigKindValue2 = (unnamed.uRigKind == 4f);
        let conditionValue28 = uRigKindValue2 && (aMat_1 == 16f);
        conditionValue29 = conditionValue28;
    }
    vM = select(aMat_1, 15f, conditionValue29);
    // Aged timber and rope carry their own cut (src/vessels/parts/aged-timber.js).
    if ((aMat_1 > 46.5f) && (aMat_1 < 53.5f)) || ((aMat_1 == 20f) && (unnamed.uRigKind == 5f)) {
        vUV = aSleeveUV_1;
    }
    if (aMat_1 == 20f) {
        vM = select(2f, 52f, unnamed.uRigKind == 5f);
    }
    rel = w.xz - unnamed.uCamXZ;
    w.y = w.y - dot(rel, rel) * 0.00000007848f;
    unnamed_1.gl_Position = unnamed.uVP * w;
    return;
}

@vertex
fn main(@location(0) aPos: vec3<f32>, @location(1) aNor: vec3<f32>, @location(3) aMat: f32, @location(2) aCol: vec3<f32>, @location(4) aSleeveUV: vec2<f32>, @location(5) aBatten: vec2<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    aPos_1 = aPos;
    aNor_1 = aNor;
    aMat_1 = aMat;
    aCol_1 = aCol;
    aSleeveUV_1 = aSleeveUV;
    aBatten_1 = aBatten;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    positionVessel();
    // Keep both colour and shadow clip coordinates identical to the migrated pipeline.
    unnamed_1.gl_Position.y = -unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    return VertexOutput(vUV, vWash, vW, vN, vC, vM, unnamed_1.gl_Position);
}
