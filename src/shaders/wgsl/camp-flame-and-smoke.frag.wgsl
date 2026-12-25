// Hand-maintained WGSL.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uRect: vec4<f32>,
    // Height, strength of the flames, smoke, warmth of the light.
    uFire: vec4<f32>,
    // The wind's pull, and the sway of the whole column.
    uLean: vec4<f32>,
    // The wood on the fire in plan: both ends of each piece, in metres from the hearth along the world's axes.
    uWood: array<vec4<f32>, 5>,
    uBoxMin: vec3<f32>,
    uBoxMax: vec3<f32>,
    uTint: vec3<f32>,
    uOrigin: vec3<f32>,
    uForward: vec3<f32>,
    uSmokeColor: vec3<f32>,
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


fn stir(at: vec3f) -> vec4f { return textureSampleLevel(uNoise_image, uNoise_sampler, at, 0.0); }
fn leanAt(y: f32) -> vec2f { return unnamed.uLean.xy * y * y / (1.0 + y) + unnamed.uLean.zw * y; }

// The gas leaves the wood at START metres a second and gains LIFT more with every metre it climbs. Every eddy is fixed in the
// gas that carries it, so what this returns, how long ago the gas at a height left the wood, sets the speed and the stretch of all of them.
const START = 0.9;
const LIFT = 3.1;
// No flame reaches further than this many times the fire's height.
const TALLEST = 1.3;
fn climbed(y: f32) -> f32 { return log(1.0 + y * LIFT / START) / LIFT; }

// Light given off per metre, and how much of what is behind is lost.
fn flames(p: vec3f, q0: vec2f) -> vec4f {
    let y = p.y + 0.06;
    let h = y / max(0.05, unnamed.uFire.x);
    if (unnamed.uFire.y < 0.001 || y <= 0.0 || h > TALLEST || dot(q0, q0) > 0.32) { return vec4f(0.0); }
    let born = unnamed.uTime - climbed(y);
    // Slow eddies throw the whole sheet about, quicker ones curl it, both more the higher it gets.
    let roll = stir(vec3f(q0.x * 0.85 + 0.13, born * 0.70, q0.y * 0.85 + 0.61));
    let turn = stir(vec3f(q0.x * 2.1 + 0.57, born * 1.9 + 0.2, q0.y * 2.1 + 0.09));
    let q = q0 + (roll.ga - vec2f(0.5)) * (0.06 + 0.60 * min(y, 0.8)) + (turn.ag - vec2f(0.5)) * (0.05 + 0.26 * min(y, 0.7));
    // The fire draws in air from all round: what burns up here left the wood further out.
    let root = q * (1.0 + 1.25 * y);
    var near = 1.0;
    for (var i = 0; i < 5; i++) {
        let log = unnamed.uWood[i];
        let run = log.zw - log.xy;
        let along = clamp(dot(root - log.xy, run) / max(0.0001, dot(run, run)), 0.0, 1.0);
        near = min(near, distance(root, log.xy + run * along));
    }
    // Gas comes out of the wood in patches, here for a second or two and then there.
    let patchy = stir(vec3f(root.x * 1.5 + 0.7, unnamed.uTime * 0.11, root.y * 1.5 + 0.2)).g;
    let bed = max(1.0 - smoothstep(0.0, 0.13, near), 0.7 * (1.0 - smoothstep(0.02, 0.22, length(root)))) * (0.48 + 1.0 * smoothstep(0.30, 0.66, patchy));
    if (bed <= 0.02) { return vec4f(0.0); }
    let curl = stir(vec3f(q.x * 1.9 + 0.41, born * 2.0, q.y * 1.9)).b;
    let fray = stir(vec3f(q.x * 0.78 + 0.27, born * 0.95 + 0.3, q.y * 0.78)).r;
    // Small tongues along every edge, so that no fold ends in a smooth bulge.
    let tongue = stir(vec3f(q.x * 4.7 + 0.19, born * 3.1 + 0.6, q.y * 4.7 + 0.83)).b;
    let gas = bed * (1.0 - 0.80 * h) - 0.40 - 0.5 * max(0.0, h - 0.95) + (curl - 0.62) * (0.75 + 0.85 * h) + (fray - 0.5) * (0.36 + 0.36 * h) + (tongue - 0.6) * (0.16 + 0.42 * h);
    // A flame is a skin round gas that has no air yet, so its folds shine and its inside is thinner.
    let skin = smoothstep(0.0, 0.075, gas);
    let light = skin * (1.0 - 0.62 * smoothstep(0.12, 0.50, gas)) * min(1.0, unnamed.uFire.y * 1.4);
    let heat = smoothstep(0.0, 0.50, gas) * (1.0 - 0.45 * h);
    let colour = mix(mix(vec3f(1.0, 0.105, 0.004), vec3f(1.0, 0.25, 0.022), smoothstep(0.0, 0.40, heat)), vec3f(1.0, 0.50, 0.15), smoothstep(0.38, 0.90, heat));
    return vec4f(colour * light * mix(3.4, 13.5, heat * heat) * (0.84 + 0.14 * unnamed.uFire.w), light * 3.4);
}

// Newly fed logs give a dense warm billow, then the wind takes cooler wisps away.
fn smoke(p: vec3f, q: vec2f, away: f32) -> vec4f {
    let y = p.y;
    if (unnamed.uFire.z < 0.001 || y < 0.08) { return vec4f(0.0); }
    let noise = stir(vec3f(q.x * 0.24 + 0.21, y * 0.18 - unnamed.uTime * 0.143, q.y * 0.24 + 0.67));
    let air = q + (noise.gb - vec2f(0.50, 0.57)) * (0.08 + 0.24 * min(y, 1.6))
        + vec2f(sin(y * 8.1 - unnamed.uTime * 6.0), cos(y * 6.0 - unnamed.uTime * 4.1)) * min(0.12, y * 0.065);
    let plume = (1.0 - smoothstep(0.055 + 0.055 * y, 0.25 + 0.18 * y, length(air)))
        * smoothstep(0.08, 0.47 + 0.12 * unnamed.uFire.x, y) * (1.0 - smoothstep(1.35, 2.43, y));
    // Smoke that drifts between the eye and the fire thins out instead of hanging like a pane of glass.
    let thick = unnamed.uFire.z * 1.44 * smoothstep(0.7, 2.1, away) * plume * smoothstep(0.2, 0.77, noise.b + 0.24 * (noise.r - 0.5));
    return vec4f(thick * (unnamed.uSmokeColor * 1.38 + unnamed.uTint * unnamed.uFire.y * 0.055 / (1.0 + 3.5 * y * y)), thick);
}

fn forwardDepth(uv: vec2f) -> f32 {
    let depth = textureSample(uDepth_image, uDepth_sampler, uv).x;
    return unnamed.uProjZ.y / min(-0.000001, (2.0 * depth - 1.0) + unnamed.uProjZ.x);
}

// Where the ray is inside a box, no further than what stands in the scene.
fn within(ray: vec3f, low: vec3f, high: vec3f, wall: f32) -> vec2f {
    let inv = sign(ray + vec3f(1e-14)) / max(abs(ray), vec3f(0.00001));
    let lo = (low - unnamed.uOrigin) * inv;
    let hi = (high - unnamed.uOrigin) * inv;
    let enter = min(lo, hi);
    let exit = max(lo, hi);
    return vec2f(max(0.0, max(enter.x, max(enter.y, enter.z))), min(wall, min(exit.x, min(exit.y, exit.z))));
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>, @location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    let uv = unnamed.uRect.xy + vUv * unnamed.uRect.zw;
    let ray = normalize((unnamed.uInvRotationVP * vec4f(uv * 2.0 - vec2f(1), 1, 1)).xyz);
    let wall = forwardDepth(uv) / max(0.01, dot(ray, unnamed.uForward));
    // Nine neighbouring pixels start their samples at nine different points, so the steps between them do not show as
    // terraces once camp-fire-composite has averaged them.
    let cell = vec2i(pixel.xy) % 3;
    let shift = (f32(((cell.x + 3 * cell.y) * 4) % 9) + 0.5) / 9.0;
    var light = vec3f(0);
    var clear = 1.0;
    // The flames stand in the middle of the smoke and outshine it: they get most of the samples, and come first.
    let top = min(unnamed.uBoxMax.y, TALLEST * unnamed.uFire.x);
    let tip = leanAt(top);
    let hot = within(ray, vec3f(min(0.0, tip.x) - 0.56, -0.06, min(0.0, tip.y) - 0.56), vec3f(max(0.0, tip.x) + 0.56, top, max(0.0, tip.y) + 0.56), wall);
    if (hot.y > hot.x && unnamed.uFire.y > 0.001) {
        let stride = (hot.y - hot.x) / f32(unnamed.uSteps);
        for (var i = 0; i < 40; i++) {
            if (i >= unnamed.uSteps || clear < 0.01) { break; }
            let p = unnamed.uOrigin + ray * (hot.x + (f32(i) + shift) * stride);
            let lit = flames(p, p.xz - leanAt(max(0.0, p.y)));
            // Exact over the step for what shines and dims at once.
            let kept = exp(-lit.a * stride);
            light += clear * lit.rgb * select(stride, (1.0 - kept) / lit.a, lit.a > 0.001);
            clear *= kept;
        }
    }
    let wide = within(ray, unnamed.uBoxMin, unnamed.uBoxMax, wall);
    if (wide.y > wide.x && unnamed.uFire.z > 0.001) {
        let stride = (wide.y - wide.x) / 10.0;
        for (var i = 0; i < 10; i++) {
            let p = unnamed.uOrigin + ray * (wide.x + (f32(i) + shift) * stride);
            let lit = smoke(p, p.xz - leanAt(max(0.0, p.y)), distance(p, unnamed.uOrigin));
            let kept = exp(-lit.a * stride);
            light += clear * lit.rgb * select(stride, (1.0 - kept) / lit.a, lit.a > 0.001);
            clear *= kept;
        }
    }
    return vec4f(light, 1.0 - clear);
}
