// Hand-maintained drifting-sea-ice.frag (frozen WebGL2 source 5d56a38).
// Keep the same ice material across the frosted crown, exposed rim and submerged skirt.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uAmbient: vec3<f32>,
    uDirect: vec3<f32>,
    uSun: vec3<f32>,
    uMoonlight: vec3<f32>,
    uMoon: vec3<f32>,
    uFog: vec3<f32>,
    uPass: f32,
    uFogDensity: f32,
}

var<private> vWorld_1: vec3<f32>;
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vIce_1: vec3<f32>;
var<private> vSeed_1: f32;
@group(1) @binding(2)
var uGrain_sampler: sampler;
@group(1) @binding(1)
var uGrain_image: texture_2d<f32>;
var<private> vLevel_1: f32;
var<private> o: vec4<f32>;

fn shadeIceSlab() {
    var face: vec3<f32>;
    var view: vec3<f32>;
    var uv: vec2<f32>;
    var grain: f32;
    var fleck: f32;
    var drift: f32;
    var baseN: vec3<f32>;
    var bump: f32;
    var dx: vec3<f32>;
    var dy: vec3<f32>;
    var tx: vec3<f32>;
    var ty: vec3<f32>;
    var det: f32;
    var grad: vec3<f32>;
    var N: vec3<f32>;
    var wetRim: f32;
    var frost: f32;
    var glass: vec3<f32>;
    var snow: vec3<f32>;
    var surface: vec3<f32>;
    var ndl: f32;
    var ndm: f32;
    var light: vec3<f32>;
    var back: f32;
    var rimThin: f32;
    var sss: vec3<f32>;
    var ndv: f32;
    var fr: f32;
    var reflDir: vec3<f32>;
    var skyEnv: vec3<f32>;
    var Hs: vec3<f32>;
    var Hm: vec3<f32>;
    var spec: f32;
    var mSpec: f32;
    var col: vec3<f32>;
    var alpha: f32;
    var submergedPass: bool;
    var cutSubmergedFace: bool;
    // Face the flat normal toward the viewer before calculating the bump basis.
    face = normalize(cross(dpdx(vWorld_1), dpdy(vWorld_1)));
    view = normalize(unnamed.uEye - vWorld_1);
    face = faceForward(face, -view, face);
    uv = (vIce_1.xz + vec2(0.44f * vIce_1[1u])) * 0.27f + vec2(vSeed_1 * 17f);
    grain = textureSample(uGrain_image, uGrain_sampler, uv * 1.8f).w;
    fleck = textureSample(uGrain_image, uGrain_sampler, uv * 3.7f).y;
    drift = textureSample(uGrain_image, uGrain_sampler, uv * 0.75f + vec2<f32>(vSeed_1 * 4.1f, grain * 0.15f)).x;
    baseN = normalize(mix(face, vec3<f32>(0f, 1f, 0f), vec3(smoothstep(0.06f, 0.22f, vLevel_1) * smoothstep(0.52f, 0.92f, face[1u]) * 0.58f)));
    bump = 0.042f * drift + 0.028f * grain + 0.016f * fleck;
    dx = dpdx(vWorld_1);
    dy = dpdy(vWorld_1);
    tx = cross(dy, baseN);
    ty = cross(baseN, dx);
    det = dot(dx, tx);
    grad = (tx * dpdx(bump) + ty * dpdy(bump)) * sign(det) / vec3(max(0.0005f, abs(det)));
    N = normalize(baseN - grad / vec3(1f + 1.8f * length(grad)));
    // Snow stays bright on top; wet ice remains translucent along the fractured rim.
    wetRim = 1f - smoothstep(-0.01f, 0.12f, vLevel_1);
    frost = smoothstep(0.05f, 0.25f, vLevel_1) * smoothstep(0.34f, 0.84f, N[1u]) * (0.32f + 0.62f * grain) * (1f - 0.92f * wetRim);
    glass = mix(vec3<f32>(0.018f, 0.098f, 0.138f), vec3<f32>(0.095f, 0.255f, 0.295f), vec3(0.42f * vSeed_1 + 0.58f * grain));
    glass = glass * mix(1f, 0.64f, wetRim);
    snow = mix(vec3<f32>(0.24f, 0.39f, 0.48f), vec3<f32>(0.68f, 0.76f, 0.8f), vec3(smoothstep(0.16f, 0.84f, 0.48f * drift + 0.32f * grain + 0.2f * fleck)));
    surface = mix(glass, snow, vec3(frost));
    ndl = max(0f, dot(N, unnamed.uSun));
    ndm = max(0f, dot(N, unnamed.uMoon));
    light = unnamed.uAmbient * (0.42f + 0.52f * max(N[1u], 0f)) + unnamed.uDirect * (0.08f + 0.84f * ndl) + unnamed.uMoonlight * (0.09f + 0.7f * ndm);
    back = pow(clamp(dot(-view, unnamed.uSun), 0f, 1f), 3f);
    rimThin = 1f - smoothstep(0.03f, 0.42f, abs(vLevel_1 - 0.06f));
    sss = vec3<f32>(0.028f, 0.24f, 0.3f) * (unnamed.uDirect * (0.24f + 0.58f * back) + unnamed.uAmbient * 0.3f) * (1f - frost * 0.84f) * (0.42f + 0.58f * rimThin);
    ndv = clamp(dot(N, view), 0f, 1f);
    fr = (0.028f + 0.6f * pow(1f - ndv, 3.6f)) * mix(0.98f, 0.12f, frost);
    reflDir = reflect(-view, N);
    skyEnv = mix(unnamed.uAmbient * vec3<f32>(0.48f, 0.76f, 0.92f), unnamed.uFog * 1.15f, vec3(smoothstep(-0.12f, 0.55f, reflDir[1u])));
    Hs = normalize(unnamed.uSun + view);
    Hm = normalize(unnamed.uMoon + view);
    spec = pow(max(dot(N, Hs), 0f), mix(84f, 22f, frost)) * mix(0.65f, 0.07f, frost) * ndl;
    mSpec = pow(max(dot(N, Hm), 0f), mix(62f, 18f, frost)) * mix(0.42f, 0.05f, frost) * ndm;
    col = surface * light + sss + skyEnv * fr + unnamed.uDirect * spec + unnamed.uMoonlight * mSpec;
    alpha = 1f;
    let depthPassEnabled = unnamed.uPass > 0.5f;
    submergedPass = depthPassEnabled;
    if depthPassEnabled {
        submergedPass = unnamed.uPass < 1.5f;
    }
    if submergedPass {
        if vLevel_1 > 0.04f {
            discard;
        }
        alpha = 0.76f * exp(-max(0f, -vLevel_1) * 1.35f) * (0.44f + 0.56f * max(view[1u], 0f));
        col = mix(col, (unnamed.uAmbient * 0.82f + unnamed.uDirect * 0.3f) * vec3<f32>(0.036f, 0.27f, 0.31f), vec3(0.74f));
    } else {
        let reflectionPassEnabled = unnamed.uPass > 1.5f;
        cutSubmergedFace = reflectionPassEnabled;
        if reflectionPassEnabled {
            cutSubmergedFace = vLevel_1 < 0f;
        }
        if cutSubmergedFace {
            discard;
        }
    }
    let fogSample = mix(col, unnamed.uFog, vec3(1f - exp(-distance(unnamed.uEye, vWorld_1) * unnamed.uFogDensity)));
    o = vec4<f32>(fogSample.x, fogSample.y, fogSample.z, alpha);
    return;
}

@fragment
fn main(@location(0) vWorld: vec3<f32>, @location(1) vIce: vec3<f32>, @location(3) @interpolate(flat) vSeed: f32, @location(2) vLevel: f32) -> @location(0) vec4<f32> {
    vWorld_1 = vWorld;
    vIce_1 = vIce;
    vSeed_1 = vSeed;
    vLevel_1 = vLevel;
    shadeIceSlab();
    return o;
}
