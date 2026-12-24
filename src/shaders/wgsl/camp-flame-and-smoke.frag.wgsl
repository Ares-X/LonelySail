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
// Each root draws air towards the same rising core. Hot pockets advect up
// through the tip, so a broken tip drifts away rather than oscillating in place.
fn tongue(p: vec2f, h: f32, root: vec2f, span: f32, phase: f32) -> f32 {
    let wave = unnamed.uTime*6.2-phase;
    let t=h/(span*(.91+.12*sin(wave)+.08*cos(wave*1.72)));
    let bend=t*8.3-wave;
    let axis=root*(1.0-.78*t)+vec2f(sin(bend),cos(bend*1.27+phase))*(.008+.042*t);
    let local=p-axis;
    let width=.030+.092*(1.0-smoothstep(.02,1.02,t));
    let fork=smoothstep(.27,.91,t)*(.02+.024*sin(bend*1.4));
    let crossSection=vec2f(abs(local.x)-fork,local.y*1.24);
    let taper=length(crossSection)/width + .22*sin(bend+phase)*t;
    return (1.0-smoothstep(.30,1.0,taper))*(1.0-smoothstep(.62,1.0,t));
}

fn density(p: vec3f, away: f32) -> vec4f {
    let y = max(0.0, p.y);
    let centre = unnamed.uWind * y * y / (1.0 + y) + unnamed.uGlow.zw * y;
    let q = vec3f(p.x - centre.x, p.y, p.z - centre.y);
    let time = unnamed.uTime;
    let height = max(0.001, unnamed.uFire.x);
    let h = y / height;
    if (dot(q.xz, q.xz) > pow(0.49 + y * 0.23, 2.0)) { return vec4f(0.0); }
    let noise = textureSampleLevel(uNoise_image, uNoise_sampler,
        q * vec3f(0.24, 0.18, 0.24) + vec3f(0.21, -time * 0.143, 0.67), 0.0);
    let curl = (noise.gb - vec2f(0.50, 0.57)) * (0.08 + 0.24 * min(y, 1.6));
    let swirl = vec2f(sin(y * 8.1 - time * 6.0), cos(y * 6.0 - time * 4.1)) * min(0.12, y * 0.065);
    let air = q.xz + curl + swirl;
    var body = 0.0;
    if (unnamed.uFire.y > 0.001 && h < 1.22) {
        // The split billets stay put at the base. Only the tips travel with the gust.
        let flow = mix(q.xz, air + (noise.ra-vec2f(.5))*.059, smoothstep(.0,.46,y));
        // Small quick eddies fray the edges and run up faster than the body of the flame.
        let fine = textureSampleLevel(uNoise_image, uNoise_sampler,
            vec3f(flow.x * 1.9, y * .92 - time * .83, flow.y * 1.9 + .31), 0.0).rgb;
        let licks = tongue(flow, h, vec2f(-0.12, -0.16), 1.12, 0.5)
            + tongue(flow, h, vec2f(0.17, -0.063), 0.84, 3.6)
            + tongue(flow, h, vec2f(0.015, 0.17), 0.81, 1.8)
            + tongue(flow, h, vec2f(-0.15, 0.07), 0.74, 4.1)
            + .8 * tongue(flow, h, vec2f(0.03, -.02), .58, 5.7);
        let pockets = smoothstep(.03,.63,noise.r+.53-h*.58);
        let frayed = smoothstep(.02, .44, min(1.0, licks) - (.62 * fine.r + .38 * fine.g) * (.20 + .62 * h) + .08);
        body = frayed * min(1.0, .35 + licks) * pockets * smoothstep(-0.035, 0.075, y);
    }
    let flame = body * 6.6 * min(1.0, unnamed.uFire.y);

    // Newly fed logs produce a dense warm billow, then the wind takes
    // cooler wisps away. A cold hearth emits no light, even during tail smoke.
    let plume = (1.0 - smoothstep(0.055 + 0.055 * y, 0.25 + 0.18 * y, length(air)))
        * smoothstep(0.08, 0.47 + 0.12 * height, y) * (1.0 - smoothstep(1.35, 2.43, y));
    // Smoke that drifts between the eye and the fire thins out instead of hanging like a pane of glass.
    let smoke = unnamed.uFire.z * 1.44 * smoothstep(.7, 2.1, away) * plume * smoothstep(0.2, 0.77, noise.b + 0.24 * (noise.r - 0.5));
    let scattering = unnamed.uSmokeColor * 1.38 + unnamed.uTint * unnamed.uFire.y * 0.012 / (1.0 + 3.5 * y * y);
    // Red where it is thin or nearly spent, orange through the body, straw yellow in the thick of it.
    let heat = body * (1.0 - smoothstep(0.10, 0.95, h));
    let fireColor = mix(mix(vec3f(1.15,.085,.006), vec3f(2.1,.50,.032), smoothstep(.10, .48, heat)), vec3f(2.55,1.20,.20),
        smoothstep(0.46, 0.92, heat)) * (.45 + .55 * smoothstep(-.02, .10, y)) * (0.83 + 0.14 * unnamed.uGlow.x);
    return vec4f(flame * fireColor + smoke * scattering,
        flame + smoke);
}

// Front-to-back integration: already opaque samples hide the smoke behind them.
fn accumulate(total: vec4f, p: vec3f, stride: f32) -> vec4f {
    let d = density(p, distance(p, unnamed.uOrigin));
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
    // Spend more of the same samples near the narrow hot core. The outer
    // smoke tolerates longer intervals. Integrate each interval at its midpoint.
    let focus = clamp(dot(vec3f(0, unnamed.uFire.x * .45, 0) - unnamed.uOrigin, ray), first, last);
    let pivot = (focus - first) / (last - first);
    var start = first;
    for (var i = 0; i < 32; i++) {
        if (i >= unnamed.uSteps || total.a > 0.992) { break; }
        let u = f32(i + 1) / f32(unnamed.uSteps);
        let edge = select(-pivot, 1.0 - pivot, u > pivot);
        let offset = u - pivot;
        let end = focus + (last - first) * offset * (.36 + .64 * abs(offset) / max(.0001, abs(edge)));
        total = accumulate(total, unnamed.uOrigin + ray * ((start + end) * .5), end - start);
        start = end;
    }
    return total;
}
