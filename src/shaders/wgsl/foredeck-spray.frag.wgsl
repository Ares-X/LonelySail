// Shade green water, its ragged rim, and the spray leaving the foredeck.
// Hand-maintained WGSL. Preserve the ABI, numeric grouping, and device-portability patches.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uFoam: vec3<f32>,
    uWater: vec3<f32>,
    uDirect: vec3<f32>,
    uKeyDir: vec3<f32>,
    uEye: vec3<f32>,
    uOrigin: vec4<f32>,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

fn hash(cell: vec2<f32>) -> f32 {
    var a = fract((cell.xyx * vec3<f32>(0.1031f, 0.103f, 0.0973f)));
    a = (a + vec3(dot(a, (a.yzx + vec3(33.33f)))));
    return fract(((a[0u] + a[1u]) * a[2u]));
}

fn noise(position: vec2<f32>) -> f32 {
    let i = floor(position);
    var f = fract(position);
    f = ((f * f) * (vec2(3f) - (f * 2f)));
    let corner00 = hash(i);
    let corner10 = hash((i + vec2<f32>(1f, 0f)));
    let corner01 = hash((i + vec2<f32>(0f, 1f)));
    let corner11 = hash((i + vec2(1f)));
    return mix(mix(corner00, corner10, f[0u]), mix(corner01, corner11, f[0u]), f[1u]);
}

@fragment
fn main(@location(2) vOpacity: f32, @location(1) vWorld: vec3<f32>, @location(6) @interpolate(flat) vKeyPass: f32, @location(4) @interpolate(flat) vKind: i32, @location(0) vUV: vec2<f32>, @location(3) vFlight: f32, @location(5) @interpolate(flat) vDropLight: vec2<f32>) -> @location(0) vec4<f32> {

    var litColor: vec3<f32>;

    var opacity = vOpacity;
    let rel = vWorld - unnamed.uEye;
    let ray = normalize(rel);
    let forward = max(0f, dot(ray, unnamed.uKeyDir));
    var scatter = forward * forward;
    scatter = (scatter * scatter);
    let direct = unnamed.uDirect * vKeyPass;
    // The leading sheet uses a surface normal from its derivatives; airborne droplets use backscatter.
    if (vKind == 0i) {
        let uv = vUV;
        let patternPosition = (uv * vec2<f32>(16f, 5f)) + vec2<f32>(unnamed.uOrigin.w, (-(vFlight) * 2f));
        let broadPattern = noise((patternPosition * 0.42f));
        let coarseTearNoise = noise((patternPosition + vec2((1.25f * broadPattern))));
        let fineTearNoise = noise((patternPosition * 2.8f));
        let tearNoise = (coarseTearNoise * 0.66f) + (fineTearNoise * 0.34f);
        let fringe = smoothstep(0.05f, 0.2f, uv[0u]) * smoothstep(0f, 0.16f, (1f - uv[0u]));
        let cord = noise((vec2<f32>((((uv[0u] * 21f) + (uv[1u] * 2f)) + unnamed.uOrigin.w), ((uv[1u] * 2f) - vFlight))));
        let lip = (0.68f + (0.25f * cord)) + (0.05f * tearNoise);
        let d = ((lip - uv[1u]) - 0.09f) / 0.16f;
        let lace = smoothstep(0.3f, 0.69f, ((tearNoise + (0.12f * (1f - uv[1u]))) - (0.19f * vFlight)));
        let rim = exp((-(d) * d)) * smoothstep(0.3f, 0.73f, cord);
        opacity = (opacity * (((fringe * ((0.24f * lace) + (0.32f * rim))) * smoothstep(0f, 0.2f, uv[1u])) * (1f - smoothstep((lip - 0.12f), (lip + 0.036f), uv[1u]))));
        litColor = mix(unnamed.uWater, unnamed.uFoam, vec3(clamp(((0.16f + (0.39f * tearNoise)) + (0.22f * rim)), 0f, 1f)));
        let worldDx = dpdx(vWorld);
        let worldDy = dpdy(vWorld);
        let area = cross(worldDx, worldDy);
        let normal = area * inverseSqrt(max(0.0000000000000001f, dot(area, area)));
        let glint = max(0f, dot(reflect(-(unnamed.uKeyDir), normal), -(ray)));
        litColor = (litColor + (direct * ((0.035f + ((0.13f * abs(dot(normal, unnamed.uKeyDir))) * lace)) + (((0.08f + (0.65f * scatter)) + (1.14f * pow(glint, 15f))) * ((0.22f * lace) + (0.85f * rim))))));
    } else {
        let r = dot(vUV, vUV);
        if (r >= 1f) {
            discard;
        }
        if (vKind == 2i) {
            let vapor = noise((((vUV * 2.5f) + vec2(unnamed.uOrigin.w)) + vec2((vFlight * 0.6f))));
            opacity = (opacity * ((exp((-3.6f * r)) * (0.012f + (0.12f * smoothstep(.38f, .82f, vapor)))) * (1f - smoothstep(0.64f, 1f, r))));
            litColor = (mix(unnamed.uWater, unnamed.uFoam, vec3(0.79f)) + (direct * (0.038f + (0.98f * scatter))));
        } else {
            let glint_1 = 1f - smoothstep(0.04f, 0.7f, length(((vUV - vDropLight) * vec2<f32>(1f, 1.4f))));
            opacity = (opacity * ((exp((-2.4f * r)) * (1f - smoothstep(0.57f, 1f, r))) * (0.42f + (0.32f * glint_1))));
            litColor = (mix(unnamed.uWater, unnamed.uFoam, vec3((0.46f + (0.38f * glint_1)))) + (direct * ((0.035f + (0.24f * scatter)) + (glint_1 * (0.14f + (0.94f * scatter))))));
        }
    }
    let premultipliedWater = (litColor * opacity);
    return vec4<f32>(premultipliedWater.x, premultipliedWater.y, premultipliedWater.z, opacity);
}
