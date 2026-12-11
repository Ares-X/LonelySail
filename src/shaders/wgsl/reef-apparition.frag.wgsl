// Hand-maintained reef-apparition.frag (frozen WebGL2 source 5d56a38).
// The back and detached fin can occlude the sea; the wind-lifted mist still draws when the solid ray misses.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uAnchor: vec3<f32>,
    uLocalEye: vec3<f32>,
    uTurn: vec2<f32>,
    uScale: f32,
    uT: f32,
    uWeather: f32,
    uRain: f32,
    uFlash: f32,
    uFogDen: f32,
    uPassFade: f32,
    uFogReach: f32,
    uDrift: vec2<f32>,
    uMist: vec3<f32>,
}

struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @builtin(frag_depth) member_1: f32,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vBound_1: vec3<f32>;
var<private> o: vec4<f32>;
var<private> gl_FragDepth: f32 = 0f;

// Return a local ray hit to world space before projecting the fragment depth.
fn veilWorld(p: ptr<function, vec3<f32>>) -> vec3<f32> {
    return unnamed.uAnchor + vec3<f32>(unnamed.uTurn[0u] * (*p)[0u] + unnamed.uTurn[1u] * (*p)[2u], (*p)[1u], unnamed.uTurn[0u] * (*p)[2u] - unnamed.uTurn[1u] * (*p)[0u]) * unnamed.uScale;
}

// Hash the lattice coordinates so nearby rays see the same mist.
fn veilHash(p: ptr<function, vec3<f32>>) -> f32 {
    (*p) = fract(*p * vec3<f32>(0.1031f, 0.103f, 0.0973f));
    (*p) = *p + vec3(dot(*p, (*p).yzx + vec3(33.33f)));
    return fract(((*p)[0u] + (*p)[1u]) * (*p)[2u]);
}

// Interpolate the eight corners of the mist lattice.
fn veilNoise(p: ptr<function, vec3<f32>>) -> f32 {
    var i: vec3<f32>;
    var f: vec3<f32>;
    var v: vec4<f32>;
    var veilHashP: vec3<f32>;
    var veilHashP2: vec3<f32>;
    var veilHashP3: vec3<f32>;
    var veilHashP4: vec3<f32>;
    var veilHashP5: vec3<f32>;
    var veilHashP6: vec3<f32>;
    var veilHashP7: vec3<f32>;
    var veilHashP8: vec3<f32>;

    i = floor(*p);
    f = fract(*p);
    f = f * f * (vec3(3f) - f * 2f);
    veilHashP = i;
    let veilHashValue = veilHash(&veilHashP);
    veilHashP2 = i + vec3<f32>(0f, 1f, 0f);
    let veilHashValue2 = veilHash(&veilHashP2);
    veilHashP3 = i + vec3<f32>(0f, 0f, 1f);
    let veilHashValue3 = veilHash(&veilHashP3);
    veilHashP4 = i + vec3<f32>(0f, 1f, 1f);
    let veilHashValue4 = veilHash(&veilHashP4);
    veilHashP5 = i + vec3<f32>(1f, 0f, 0f);
    let veilHashValue5 = veilHash(&veilHashP5);
    veilHashP6 = i + vec3<f32>(1f, 1f, 0f);
    let veilHashValue6 = veilHash(&veilHashP6);
    veilHashP7 = i + vec3<f32>(1f, 0f, 1f);
    let veilHashValue7 = veilHash(&veilHashP7);
    veilHashP8 = i + vec3(1f);
    let veilHashValue8 = veilHash(&veilHashP8);
    v = mix(vec4<f32>(veilHashValue, veilHashValue2, veilHashValue3, veilHashValue4), vec4<f32>(veilHashValue5, veilHashValue6, veilHashValue7, veilHashValue8), vec4(f[0u]));
    return mix(mix(v[0u], v[1u], f[1u]), mix(v[2u], v[3u], f[1u]), f[2u]);
}

// Tie the salt curtain to the apparition, not to the camera.
fn curtain(p: ptr<function, vec3<f32>>) -> f32 {
    var q: vec3<f32>;
    var veilNoiseP: vec3<f32>;
    var veilNoiseP2: vec3<f32>;

    q = *p * mix(vec3<f32>(1.8f, 4.7f, 1.7f), vec3<f32>(3.8f, 1.6f, 2.8f), vec3(unnamed.uRain));
    let driftSample = q.xz - unnamed.uDrift * unnamed.uT * 0.047f;
    q[0u] = driftSample.x;
    q[2u] = driftSample.y;
    q[0u] = q[0u] + (*p)[1u] * unnamed.uRain * 0.87f;
    veilNoiseP = q;
    let veilNoiseValue = veilNoise(&veilNoiseP);
    veilNoiseP2 = q * 2.19f + vec3<f32>(5f, unnamed.uT * 0.019f, 1f);
    let veilNoiseValue2 = veilNoise(&veilNoiseP2);
    return 0.7f * veilNoiseValue + 0.3f * veilNoiseValue2;
}

// Keep the bounded mist segment separate from the opaque ray hit.
fn napeMist(ro: ptr<function, vec3<f32>>, rd: ptr<function, vec3<f32>>, start: ptr<function, f32>, end: ptr<function, f32>) -> vec2<f32> {
    var stride: f32;
    var transmittance: f32;
    var litDrops: f32;
    var j: i32;
    var samplePoint: vec3<f32>;
    var rim: f32;
    var uv: vec2<f32>;
    var bank: f32;
    var veilNoiseP: vec3<f32>;
    var sprayTop: f32;
    var height: f32;
    var spray: f32;
    var lane: f32;
    var rain: f32;
    var veilNoiseP2: vec3<f32>;
    var ceiling: f32;
    var back: vec3<f32>;
    var window: f32;
    var extinction: f32;
    var drop: f32;

    stride = (*end - *start) / 8f;
    transmittance = 1f;
    litDrops = 0f;
    j = 0i;
    loop {
        if j < 8i {
            samplePoint = *ro + *rd * (*start + (f32(j) + 0.5f) * stride);
            rim = 1f - smoothstep(0.72f, 1f, length(vec2<f32>(samplePoint[0u] / 1.74f, (samplePoint[2u] + 0.16f) / 0.93f)));
            uv = samplePoint.xz * vec2<f32>(3.4f, 2.6f) - unnamed.uDrift * unnamed.uT * 0.062f;
            veilNoiseP = vec3<f32>(uv[0u] + 0.53f * samplePoint[1u], 1.34f * samplePoint[1u] + unnamed.uT * 0.018f, uv[1u]);
            let veilNoiseValue = veilNoise(&veilNoiseP);
            bank = veilNoiseValue;
            sprayTop = 0.074f + 0.109f * bank + 0.03f * sin(3.2f * samplePoint[0u] - 2.4f * samplePoint[2u] + unnamed.uT * 0.18f);
            height = (samplePoint[1u] - sprayTop) / (0.073f + 0.048f * bank);
            spray = exp(-height * height);
            lane = samplePoint[0u] - 0.41f * samplePoint[2u] + 0.29f * samplePoint[1u] + 0.29f * sin(2.7f * samplePoint[2u] + unnamed.uT * 0.11f);
            veilNoiseP2 = vec3<f32>(4.9f * lane - unnamed.uT * 0.074f, 1.49f * samplePoint[1u], 2.6f * samplePoint[2u] + 2.4f * bank);
            let veilNoiseValue2 = veilNoise(&veilNoiseP2);
            rain = veilNoiseValue2;
            ceiling = 1f - smoothstep(0.3f, 1.06f, samplePoint[1u]);
            back = (samplePoint - vec3<f32>(0.32f, 0.138f, -0.83f)) / vec3<f32>(0.74f, 0.235f, 0.39f);
            window = exp(-dot(back, back)) * smoothstep(-0.024f, 0.085f, samplePoint[1u]);
            extinction = rim * (spray * (0.2f + 1.36f * bank) + ceiling * (0.053f + 1.17f * smoothstep(0.28f, 0.74f, rain)));
            drop = 1f - exp(-stride * (0.48f * extinction + 2.18f * window) * unnamed.uRain * unnamed.uWeather * unnamed.uPassFade);
            litDrops = litDrops + transmittance * drop * window;
            transmittance = transmittance * (1f - drop);
            continue;
        } else {
            break;
        }
        continuing {
            j = j + 1i;
        }
    }
    return vec2<f32>(1f - transmittance, litDrops);
}

// Cut the notch from the detached fin as it flexes, not from an alpha mask.
fn dgFin(p: ptr<function, vec3<f32>>, time: ptr<function, f32>) -> f32 {
    var flex: f32;
    var tip: f32;
    var t: f32;
    var lead: f32;
    var trail: f32;
    var cut: f32;

    flex = smoothstep(0.018f, 0.26f, (*p)[1u]);
    (*p)[0u] = (*p)[0u] - 0.03f * flex * sin(0.37f * *time + 0.9f * (*p)[1u]);
    (*p)[2u] = (*p)[2u] + (0.67f + 0.13f * (*p)[0u] + 0.014f * flex * sin(0.43f * *time));
    tip = 0.256f;
    t = clamp(((*p)[1u] + 0.03f) / tip, 0f, 1f);
    lead = -0.11f + 0.48f * t + 0.08f * t * t;
    trail = 0.54f - 0.12f * t;
    cut = length(((*p).xy - vec2<f32>(0.56f, 0.194f)) * vec2<f32>(0.85f, 1f)) - 0.116f;
    return max(max(max(lead - (*p)[0u], (*p)[0u] - trail), max(-0.12f - (*p)[1u], (*p)[1u] - tip)), max(abs((*p)[2u]) - mix(0.059f, 0.014f, t), -cut));
}

// Use the ellipsoid distance in the local anisotropic scale.
fn dgOval(p: ptr<function, vec3<f32>>, r: ptr<function, vec3<f32>>) -> f32 {
    var v_1: vec3<f32>;
    var k: f32;

    v_1 = *p / (*r);
    k = length(v_1);
    return (k - 1f) * max(k, 0.001f) / max(length(v_1 / (*r)), 0.003f);
}

// Subtract the vault beneath the back before unioning the detached fin.
fn contactDistance(p: ptr<function, vec3<f32>>, t: ptr<function, f32>) -> f32 {
    var breath: f32;
    var q_1: vec3<f32>;
    var shoulder: f32;
    var shell: f32;
    var dgOvalP: vec3<f32>;
    var param_13: vec3<f32>;
    var crest: f32;
    var crestLine: f32;
    var a: vec2<f32>;
    var vault: f32;
    var dgFinP: vec3<f32>;
    var param_15: f32;

    breath = sin(0.106f * *t);
    (*p)[1u] = (*p)[1u] - 0.011f * breath;
    q_1 = *p;
    q_1[2u] = q_1[2u] + (0.072f * (*p)[0u] + 0.048f * (*p)[0u] * (*p)[0u]);
    shoulder = exp(-2.9f * ((*p)[0u] + 0.42f) * ((*p)[0u] + 0.42f));
    q_1[1u] = q_1[1u] + (0.252f + 0.15f * (*p)[0u] + 0.15f * (*p)[0u] * (*p)[0u] - 0.088f * shoulder + 0.032f * sin(3.1f * (*p)[0u] + 0.8f));
    q_1[2u] = q_1[2u] + (0.083f * shoulder - 0.043f * sin(2.2f * (*p)[0u]));
    dgOvalP = q_1;
    param_13 = vec3<f32>(1.69f, 1.075f, 0.46f);
    let dgOvalValue = dgOval(&dgOvalP, &param_13);
    shell = dgOvalValue;
    crest = (*p)[1u] + 0.093f * (*p)[0u] * (*p)[0u] + 0.06f * (*p)[0u] + 0.145f * (*p)[2u];
    crestLine = exp(-abs(crest - 0.922f) * 37f) + 0.57f * exp(-abs(crest - 0.862f - 0.024f * (*p)[0u]) * 53f);
    shell = shell - 0.014f * crestLine * (1f - smoothstep(0.95f, 1.58f, abs((*p)[0u])));
    a = vec2<f32>((*p)[0u] - 0.31f + 0.13f * q_1[2u], (*p)[1u] + 0.054f + 0.026f * (*p)[0u] + 0.04f * q_1[2u]);
    a[1u] = a[1u] + (0.102f * a[0u] + 0.069f * a[0u] * a[0u] + 0.019f * sin(4.2f * a[0u] - 2.7f * q_1[2u]));
    vault = (length(a / vec2<f32>(0.637f, 0.304f)) - 1f) * 0.304f;
    shell = max(shell, -vault);
    let shellInput = shell;
    dgFinP = *p;
    param_15 = *t;
    let dgFinValue = dgFin(&dgFinP, &param_15);
    return min(shellInput, dgFinValue);
}

// Limit the ray march to the local volume.
fn veilInterval(ro: ptr<function, vec3<f32>>, dir: ptr<function, vec3<f32>>, lo: ptr<function, vec3<f32>>, hi: ptr<function, vec3<f32>>) -> vec2<f32> {
    var safeDir: vec3<f32>;
    var planeA: vec3<f32>;
    var b: vec3<f32>;
    var near: vec3<f32>;
    var far: vec3<f32>;

    safeDir = select(vec3<f32>(0.00001f, 0.00001f, 0.00001f), *dir, abs(*dir) > vec3<f32>(0.00001f, 0.00001f, 0.00001f));
    planeA = (*lo - *ro) / safeDir;
    b = (*hi - *ro) / safeDir;
    near = min(planeA, b);
    far = max(planeA, b);
    return vec2<f32>(max(0f, max(near[0u], max(near[1u], near[2u]))), min(far[0u], min(far[1u], far[2u])));
}

fn shadeReefApparition() {
    var ro: vec3<f32>;
    var rayDirection: vec3<f32>;
    var span: vec2<f32>;
    var veilIntervalRo: vec3<f32>;
    var param_17: vec3<f32>;
    var param_18: vec3<f32>;
    var param_19: vec3<f32>;
    var rayDistance: f32;
    var d: f32;
    var marchStep: i32;
    var contactDistanceP: vec3<f32>;
    var param_21: f32;
    var hit: bool;
    var spray: vec2<f32>;
    var sprayEndDistance: f32;
    var napeMistRo: vec3<f32>;
    var param_23: vec3<f32>;
    var param_24: f32;
    var param_25: f32;
    var at: vec3<f32>;
    var shadingDistance: f32;
    var fog: f32;
    var curtainP: vec3<f32>;
    var low: f32;
    var dist: f32;
    var aerial: f32;
    var weight: f32;
    var form: f32;
    var lit: vec3<f32>;
    var h: vec2<f32>;
    var n: vec3<f32>;
    var contactDistanceP2: vec3<f32>;
    var param_28: f32;
    var contactDistanceP3: vec3<f32>;
    var param_30: f32;
    var contactDistanceP4: vec3<f32>;
    var param_32: f32;
    var contactDistanceP5: vec3<f32>;
    var param_34: f32;
    var g: f32;
    var veilNoiseP: vec3<f32>;
    var h2_: f32;
    var veilNoiseP2: vec3<f32>;
    var diffuse: f32;
    var litRim: f32;
    var folds: f32;
    var wetFace: f32;
    var run: f32;
    var veilNoiseP3: vec3<f32>;
    var fin: f32;
    var airlight: vec3<f32>;
    var scattered: vec3<f32>;
    var clip: vec4<f32>;
    var veilWorldP: vec3<f32>;
    var solidDepth: f32;
    var fragmentDepth: f32;
    var missedMistAndBody: bool;

    ro = unnamed.uLocalEye;
    rayDirection = normalize(vBound_1 - ro);
    veilIntervalRo = ro;
    param_17 = rayDirection;
    param_18 = vec3<f32>(-1.73f, -0.18f, -1.02f);
    param_19 = vec3<f32>(1.73f, 1.18f, 0.67f);
    let veilIntervalValue = veilInterval(&veilIntervalRo, &param_17, &param_18, &param_19);
    span = veilIntervalValue;
    if span[1u] <= span[0u] {
        discard;
    }
    rayDistance = span[0u];
    d = 0.1f;
    marchStep = 0i;
    loop {
        if marchStep < 62i {
            if rayDistance > span[1u] {
                break;
            }
            contactDistanceP = ro + rayDirection * rayDistance;
            param_21 = unnamed.uT;
            let contactDistanceValue = contactDistance(&contactDistanceP, &param_21);
            d = contactDistanceValue;
            if d < 0.0018f {
                break;
            }
            rayDistance = rayDistance + clamp(d * 0.77f, 0.0017f, 0.24f);
            continue;
        } else {
            break;
        }
        continuing {
            marchStep = marchStep + 1i;
        }
    }
    let rayDistanceInput = rayDistance;
    let sampleValue = span[1u];
    let dInput = d;
    // Keep a hit against the solid separate from a hit against the mist.
    hit = rayDistanceInput <= sampleValue && dInput < 0.0018f;
    if hit {
        sprayEndDistance = rayDistance;
    } else {
        sprayEndDistance = span[1u];
    }
    napeMistRo = ro;
    param_23 = rayDirection;
    param_24 = span[0u];
    param_25 = sprayEndDistance;
    let napeMistValue = napeMist(&napeMistRo, &param_23, &param_24, &param_25);
    spray = napeMistValue;
    let missedSolid = !hit;
    missedMistAndBody = missedSolid;
    if missedSolid {
        missedMistAndBody = spray[0u] < 0.003f;
    }
    if missedMistAndBody {
        discard;
    }
    let roInput = ro;
    let rayDirectionInput = rayDirection;
    if hit {
        shadingDistance = rayDistance;
    } else {
        shadingDistance = span[1u];
    }
    at = roInput + rayDirectionInput * shadingDistance;
    curtainP = at;
    let curtainValue = curtain(&curtainP);
    fog = curtainValue;
    low = 1f - smoothstep(0.015f, 0.265f, at[1u]);
    dist = length(at - ro) * unnamed.uScale;
    aerial = exp(-max(0f, dist - 65f) * unnamed.uFogDen * 0.44f);
    weight = (0.998f - 0.024f * fog) * (0.996f - 0.22f * low) * mix(0.89f, 1f, aerial) * unnamed.uWeather * unnamed.uPassFade;
    weight = weight * (0.986f + 0.014f * sin(unnamed.uT * 0.16f + 0.42f * at[0u]));
    form = select(0f, weight, hit);
    lit = unnamed.uMist;
    if hit {
        h = vec2<f32>(0.003f, -0.003f);
        let hInput = h;
        contactDistanceP2 = at + h.xyy;
        param_28 = unnamed.uT;
        let contactDistanceValue2 = contactDistance(&contactDistanceP2, &param_28);
        let hInput2 = h;
        contactDistanceP3 = at + h.yyx;
        param_30 = unnamed.uT;
        let contactDistanceValue3 = contactDistance(&contactDistanceP3, &param_30);
        let hInput3 = h;
        contactDistanceP4 = at + h.yxy;
        param_32 = unnamed.uT;
        let contactDistanceValue4 = contactDistance(&contactDistanceP4, &param_32);
        let hInput4 = h;
        contactDistanceP5 = at + h.xxx;
        param_34 = unnamed.uT;
        let contactDistanceValue5 = contactDistance(&contactDistanceP5, &param_34);
        n = normalize(hInput.xyy * contactDistanceValue2 + hInput2.yyx * contactDistanceValue3 + hInput3.yxy * contactDistanceValue4 + hInput4.xxx * contactDistanceValue5);
        veilNoiseP = at * 8.5f;
        let veilNoiseValue = veilNoise(&veilNoiseP);
        g = veilNoiseValue;
        veilNoiseP2 = at * 25f + vec3<f32>(0f, 0f, 4f);
        let veilNoiseValue2 = veilNoise(&veilNoiseP2);
        h2_ = veilNoiseValue2;
        diffuse = max(dot(n, vec3<f32>(-0.36758703f, 0.8296965f, -0.42009947f)), 0f);
        litRim = pow(1f - abs(dot(n, -rayDirection)), 2.35f) * smoothstep(0.1f, 0.82f, n[1u]);
        folds = 0.055f * max(0f, sin((at[1u] + 0.112f * at[0u] * at[0u] + 0.11f * at[2u]) * 71f + g * 4f)) * diffuse;
        lit = (unnamed.uMist + vec3<f32>(0.035f, 0.044f, 0.048f)) * (0.059f + 0.115f * diffuse + folds + 0.026f * h2_) + vec3((0.055f + 0.17f * unnamed.uFlash) * litRim);
        wetFace = 0.5f + 0.5f * dot(n, vec3<f32>(-0.4180605f, 0.51759875f, 0.7465366f));
        veilNoiseP3 = vec3<f32>(18f * at[0u] + 2.7f * g, 4f * at[1u], 12f * at[2u]);
        let veilNoiseValue3 = veilNoise(&veilNoiseP3);
        run = veilNoiseValue3;
        lit = lit + (unnamed.uMist + vec3(0.075f)) * (0.035f + 0.089f * wetFace) * smoothstep(0.34f, 0.71f, run) * (0.28f + 0.72f * diffuse);
        fin = smoothstep(0.47f, 0.61f, -at[2u] - 0.13f * at[0u]);
        lit = mix(lit, unnamed.uMist, vec3(0.075f + 0.09f * fog + 0.13f * low)) * mix(1f, 0.74f, fin);
    }
    airlight = unnamed.uMist * vec3<f32>(0.96f, 1.01f, 1.025f) + vec3<f32>(0.16f, 0.18f, 0.21f) * unnamed.uFlash;
    scattered = airlight * spray[0u] + (unnamed.uMist * 0.77f + vec3<f32>(0.171f, 0.182f, 0.168f)) * spray[1u];
    let sharedValue = lit * form * (1f - spray[0u]) + scattered;
    o = vec4<f32>(sharedValue.x, sharedValue.y, sharedValue.z, form + (1f - form) * spray[0u]);
    let vPSample = unnamed.uVP;
    veilWorldP = at;
    let veilWorldValue = veilWorld(&veilWorldP);
    clip = vPSample * vec4<f32>(veilWorldValue.x, veilWorldValue.y, veilWorldValue.z, 1f);
    // Shallow sightings blend without pushing the scene depth forward.
    solidDepth = smoothstep(0.72f, 0.98f, unnamed.uWeather * unnamed.uPassFade);
    if hit {
        fragmentDepth = mix(1f, clamp(0.5f + 0.5f * clip[2u] / clip[3u], 0f, 1f), solidDepth);
    } else {
        fragmentDepth = 1f;
    }
    gl_FragDepth = fragmentDepth;
    return;
}

@fragment
fn main(@location(0) vBound: vec3<f32>) -> FragmentOutput {
    vBound_1 = vBound;
    shadeReefApparition();
    return FragmentOutput(o, gl_FragDepth);
}
