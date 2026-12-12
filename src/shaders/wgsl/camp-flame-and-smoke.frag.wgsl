// Hand-maintained WGSL. Frozen reference: WebGL2 5d56a38.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRect: vec4<f32>,
    uGlow: vec4<f32>,
    uFire: vec3<f32>,
    uTint: vec3<f32>,
    uOrigin: vec3<f32>,
    uForward: vec3<f32>,
    uSmokeColor: vec3<f32>,
    uWind: vec2<f32>,
    uTime: f32,
    uSteps: i32,
    uInvRotationVP: mat4x4<f32>,
}

@group(1) @binding(1)
var uDepth_sampler: sampler;
@group(1) @binding(0)
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4)
var uNoise_sampler: sampler;
@group(1) @binding(3)
var uNoise_image: texture_3d<f32>;

// Metres in the moving air above the hearth; all variation follows simulation time.
fn tongue(p: vec2f, y: f32, root: vec2f, lean: vec2f, span: f32, phase: f32, eddy: vec2f) -> f32 {
    let wave = sin(unnamed.uTime * 3.7 + phase);
    let tip = span * (0.88 + 0.12 * wave);
    let h = y / max(0.001, tip);
    let curl = vec2f(sin(phase + h * 7.0 - unnamed.uTime * 3.1), sin(h * 9.0 + phase + unnamed.uTime * 2.6));
    let axis = root + lean * h + (curl * 0.035 + eddy * 0.06) * h;
    let width = (0.096 + 0.035 * smoothstep(0.0, 0.28, h)) * (1.0 - smoothstep(0.20, 1.08, h));
    let d = (p - axis) / max(0.009, width);
    return (1.0 - smoothstep(0.25, 1.13, length(d * vec2f(0.86, 1.12))))
        * (1.0 - smoothstep(0.65, 1.0, h)) * smoothstep(-0.035, 0.09, y);
}

fn density(p: vec3f) -> vec4f {
    let y = max(0.0, p.y);
    let centre = unnamed.uWind * y * y / (1.0 + y) + unnamed.uGlow.zw * y;
    let q = vec3f(p.x - centre.x, p.y, p.z - centre.y);
    let noise = textureSampleLevel(uNoise_image, uNoise_sampler,
        q * 0.24 + vec3f(0.21, -unnamed.uTime * 0.195, 0.67), 0.0);
    let curl = (noise.rg - vec2f(0.5)) * (0.07 + 0.15 * min(y, 1.0));
    let radius = length(q.xz + curl);
    let height = max(0.001, unnamed.uFire.x);
    let h = y / height;
    let curled = q.xz + curl;
    var licks = 0.0;
    if (unnamed.uFire.y > 0.001 && y < height * 1.17) {
        licks = tongue(curled, y, vec2f(-0.16, -0.21), vec2f(0.085, 0.048), height * 1.16, 0.5, curl)
            + tongue(curled, y, vec2f(0.20, 0.008), vec2f(-0.065, 0.043), height * 0.77, 3.6, curl)
            + tongue(curled, y, vec2f(0.015, 0.225), vec2f(0.048, -0.070), height * 0.96, 1.8, curl);
    }
    let pulse = sin(q.x * 21.0 + q.z * 18.0 + y * 22.0 - unnamed.uTime * 7.0 + 3.0 * noise.g);
    let body = min(1.0, licks) * (0.76 + 0.24 * pulse);
    let flame = body * (4.0 + 2.0 * noise.r) * min(1.0, unnamed.uFire.y);

    // The coal bed stays low: scattered embers appear in cracks between the logs.
    var coal = 0.0;
    if (abs(p.y + 0.043) < 0.11 && unnamed.uGlow.y > 0.001) {
        let bed = mat2x2f(vec2f(17, -8), vec2f(6, 18)) * p.xz;
        let seed = fract(sin(dot(floor(bed), vec2f(37, 51))) * 139.75);
        let grain = fract(bed) - vec2f(0.5) - (vec2f(seed, fract(seed * 17.0)) - vec2f(0.5)) * 0.23;
        let broken = (1.0 - smoothstep(0.19, 0.44, length(grain))) * (0.38 + 0.62 * noise.r);
        coal = unnamed.uGlow.y * (1.0 - smoothstep(0.23, 0.43, length(p.xz)))
            * exp(-abs(p.y + 0.043) * 40.0) * broken * 7.0;
    }
    let plume = (1.0 - smoothstep(0.10 + 0.09 * y, 0.29 + 0.18 * y, radius))
        * smoothstep(0.15, 0.62, y) * (1.0 - smoothstep(1.3, 2.45, y));
    let smoke = unnamed.uFire.z * 0.31 * plume * smoothstep(0.23, 0.76, noise.g + 0.16 * pulse);
    let fireColor = mix(vec3f(1.45, 0.115, 0.010), vec3f(3.8, 3.8, 1.32) * unnamed.uTint,
        body * (1.0 - smoothstep(0.15, 0.80, h))) * (0.86 + 0.17 * unnamed.uGlow.x);
    return vec4f(flame * fireColor + coal * vec3f(1.65, 0.145, 0.014) + smoke * unnamed.uSmokeColor,
        flame + coal + smoke);
}

// Front-to-back integration: already opaque samples hide the smoke behind them.
fn accumulate(total: vec4f, p: vec3f, stride: f32) -> vec4f {
    let d = density(p);
    let alpha = 1.0 - exp(-d.a * stride);
    return total + vec4f(d.rgb / max(d.a, 0.001), 1) * (1.0 - total.a) * alpha;
}

fn forwardDepth(uv: vec2f) -> f32 {
    let depth = textureSample(uDepth_image, uDepth_sampler, uv).x;
    return unnamed.uProjZ.y / min(-0.000001, (2.0 * depth - 1.0) + unnamed.uProjZ.x);
}

@fragment
fn main(@location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let uv = unnamed.uRect.xy + vUv * unnamed.uRect.zw;
    let ray = normalize((unnamed.uInvRotationVP * vec4f(uv * 2.0 - vec2f(1), 1, 1)).xyz);
    let inv = sign(ray + vec3f(1e-14)) / max(abs(ray), vec3f(0.00001));
    let lo = (vec3f(-1.4, -0.12, -1.4) - unnamed.uOrigin) * inv;
    let hi = (vec3f(1.4, 2.45, 1.4) - unnamed.uOrigin) * inv;
    let enter = min(lo, hi);
    let exit = max(lo, hi);
    let first = max(0.0, max(enter.x, max(enter.y, enter.z)));
    let last = min(min(exit.x, min(exit.y, exit.z)), forwardDepth(uv) / max(0.01, dot(ray, unnamed.uForward)));
    var total = vec4f(0);
    if (last <= first) { return total; }
    if (unnamed.uSteps == 0) {
        // On the lowest tier two upright sheets clip against opaque geometry separately.
        let t = vec2f(-unnamed.uOrigin.x * inv.x, -unnamed.uOrigin.z * inv.z);
        let front = min(t.x, t.y);
        let back = max(t.x, t.y);
        if (front > first && front < last) { total = accumulate(total, unnamed.uOrigin + ray * front, 0.29); }
        if (back > first && back < last) { total = accumulate(total, unnamed.uOrigin + ray * back, 0.29); }
        return total;
    }
    let stride = (last - first) / f32(unnamed.uSteps);
    for (var i = 0; i < 32; i++) {
        if (i >= unnamed.uSteps || total.a > 0.992) { break; }
        total = accumulate(total, unnamed.uOrigin + ray * (first + (f32(i) + 0.5) * stride), stride);
    }
    return total;
}
