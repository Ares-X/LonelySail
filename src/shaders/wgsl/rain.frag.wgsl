// Rain streaks take their local lamp, lighthouse and flash illumination from the vertex stage.
// Hand-maintained WGSL. Resource names, varying locations and arithmetic order are part of the renderer contract.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCol: vec3<f32>,
    uSnow: f32,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

@fragment
fn main(@location(1) vDrop: vec2<f32>, @location(4) vFlash: f32, @location(2) vA: f32, @location(0) @interpolate(flat) vRainLight: vec3<f32>, @location(3) vBead: f32) -> @location(0) vec4<f32> {
    if (unnamed.uSnow > 0.5f) {
        let radius = length(vec2<f32>(vDrop.x, 2f * vDrop.y - 1f));
        let opacity = min(0.58f, 1.9f * vA) * (1f - smoothstep(0.25f, 1f, radius));
        let light = unnamed.uCol * vec3<f32>(1.76f, 1.87f, 2.03f) + vRainLight;
        return vec4<f32>(light * opacity, opacity);
    }
    let across = abs(vDrop.x);
    let along = vDrop.y;
    let core = 1f - smoothstep(0.03f, 1f, across);
    let head = smoothstep(0f, 0.095f, along);
    let streak = head * (1f - smoothstep(0.22f, 1f, along));
    let highlight = (0.64f + 0.44f * (1f - smoothstep(0.12f, 0.46f, along))) + 0.26f * vFlash;
    let opacity = (vA * core) * streak;
    // vRainLight includes both the nearby boat lantern and the rotating lighthouse beam.
    // The streak is already premultiplied before the bead highlight is applied.
    let color = ((unnamed.uCol + vRainLight) * opacity) * (highlight + 0.3f * vBead);
    return vec4<f32>(color, opacity);
}
