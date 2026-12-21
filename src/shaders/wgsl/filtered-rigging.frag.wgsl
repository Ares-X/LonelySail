// Hand-maintained: integrate projected rope coverage before flank, lay and wet-fibre lighting.
// Frozen GLSL: 5d56a38, filtered-rigging.frag.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uLightVP: mat4x4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uWorksReady: f32,
    uWorksTexel: f32,
    uWorksDepth: f32,
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uHorizonBias: vec3<f32>,
    uCamPos: vec3<f32>,
    uSunDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonDir: vec3<f32>,
    uMoonCol: vec3<f32>,
    uAmbTop: vec3<f32>,
    uAmbBot: vec3<f32>,
    uFogCol: vec3<f32>,
    uLanternPos: vec3<f32>,
    uFogDen: f32,
    uWet: f32,
    uLanternOn: f32,
}

@group(1) @binding(2) 
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(1) 
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(3) 
var uSkyReflection_image: texture_2d<f32>;

fn shadowLayer(p: vec3<f32>, layer: i32, radius: f32, slope: f32) -> f32 {
    if (any(p <= vec3(0f)) || any(p >= vec3(1f))) { return 1f; }
    let texel = vec2(1f) / vec2<f32>(vec2<i32>(textureDimensions(uBoatShadow_image, 0i)));
    var visibility = 0f;
    // Visit x then y; light fades before switching to a different shadow volume.
    for (var x = -1i; x <= 1i; x += 2i) {
        for (var y = -1i; y <= 1i; y += 2i) {
            let uv = p.xy + (vec2(f32(x), f32(y)) * texel) * radius;
            visibility += textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler, uv, layer, p.z - 0.00035f - slope);
        }
    }
    let edge = min(min(p.x, 1f - p.x), min(p.y, 1f - p.y));
    return mix(1f, visibility * 0.25f, smoothstep(0f, 0.07f, edge));
}

fn vesselLightAt(world: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>, radius: f32) -> vec2<f32> {
    let contrast = smoothstep(0f, 0.046f, max(sun.y, moon.y));
    if (contrast == 0f) { return vec2(1f); }
    let p = (unnamed.uLightVP * vec4(world, 1f)).xyz * 0.5f + vec3(0.5f);
    let beam = mix(1f, shadowLayer(p, 0i, radius, 0f), contrast);
    return select(vec2(1f, beam), vec2(beam, 1f), vec2(sun.y >= moon.y));
}

fn worksLightAt(world: vec3<f32>, normal: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>) -> vec2<f32> {
    let contrast = smoothstep(0f, 0.046f, max(sun.y, moon.y));
    if (contrast == 0f || unnamed.uWorksReady < 0.5f) { return vec2(1f); }
    let ndl = max(dot(normal, select(moon, sun, vec3(sun.y >= moon.y))), 0f);
    // The coarser harbour shadow map needs a normal offset and a slope-dependent bias.
    let bias = (unnamed.uWorksTexel * unnamed.uWorksDepth) * min(3f, sqrt(max(0f, 1f - ndl * ndl)) / max(0.25f, ndl));
    let p = (unnamed.uWorksLightVP * vec4(world + normal * unnamed.uWorksTexel, 1f)).xyz * 0.5f + vec3(0.5f);
    let beam = mix(1f, shadowLayer(p, 1i, 0.9f, bias), contrast);
    return select(vec2(1f, beam), vec2(beam, 1f), vec2(sun.y >= moon.y));
}

fn solidLightAt(world: vec3<f32>, normal: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>) -> vec2<f32> {
    return vesselLightAt(world, sun, moon, 0.73f) * worksLightAt(world, normal, sun, moon);
}

fn skyProbeUV(direction: vec3<f32>) -> vec2<f32> {
    var azimuth = 0f;
    if (dot(direction.xz, direction.xz) > 0.00000001f) { azimuth = atan2(direction.x, direction.z); }
    return vec2(azimuth / 6.2831855f + 0.5f, asin(clamp(direction.y, 0f, 1f)) / 1.5707963f);
}

fn deckTransmission(relative: vec3<f32>, key: vec3<f32>, lod: f32) -> f32 {
    let reach = max(0f, unnamed.uCloudBase - relative.y) / max(key.y, 0.032f);
    let hit = relative + key * reach;
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUV(normalize(hit)), lod).a;
}

fn cloudLightAt(relative: vec3<f32>, sun: vec3<f32>, moon: vec3<f32>, radiance: vec2<f32>) -> vec2<f32> {
    var visibility = vec2(1f);
    if (radiance.x > 0f) { visibility.x = mix(0.14f, 1f, deckTransmission(relative, sun, 1.6f)); }
    if (radiance.y > 0f) { visibility.y = mix(0.14f, 1f, deckTransmission(relative, moon, 1.6f)); }
    return visibility;
}

fn diffuseSky(normal: vec3<f32>, sun: vec3<f32>, lower: vec3<f32>, upper: vec3<f32>) -> vec3<f32> {
    let base = mix(lower, upper, vec3(0.5f + 0.5f * normal.y));
    return max(base * 0.53f, base + unnamed.uHorizonBias * dot(normal.xz, sun.xz));
}

fn strikeSurfaceLight(normal: vec3<f32>, world: vec3<f32>) -> vec3<f32> {
    let delta = unnamed.uStrike.xyz - world;
    let strike = delta / vec3(max(length(delta), 1f));
    let irradiance = unnamed.uStrike.w / (1f + dot(delta, delta) * 0.00000625f);
    return (vec3(0.54f, 0.66f, 0.86f) * (2.5f * irradiance)) * (0.1f + 0.68f * max(dot(normal, strike), 0f) + 0.1f * max(normal.y, 0f));
}

// The pixel projects as a trapezoid. Its first moment lights both flanks of sub-pixel rope.
fn ropePixel(distance: f32, halfWidth: vec2<f32>) -> vec2<f32> {
    let a = max(halfWidth.x, halfWidth.y);
    let b = min(halfWidth.x, halfWidth.y);
    let p = abs(distance);
    var tail: f32;
    var moment: f32;
    if (p <= a - b) {
        tail = 0.5f - p / (2f * a);
        moment = (p * p - a * a - b * b / 3f) / (4f * a);
    } else {
        let tip = max(a + b - p, 0f);
        tail = tip * tip / ((8f * a) * max(b, 0.00001f));
        moment = -tail * (a + b - 2f * tip / 3f);
    }
    return vec2(select(1f - tail, tail, distance < 0f), moment);
}

@fragment
fn main(@location(0) @interpolate(flat) vLine: vec4<f32>, @builtin(position) gl_FragCoord: vec4<f32>, @location(1) @interpolate(flat) vRadii: vec2<f32>, @location(4) vWorld: vec3<f32>, @location(2) @interpolate(flat) vAxis: vec3<f32>, @location(5) vTurns: f32, @location(3) @interpolate(flat) vFiber: vec3<f32>) -> @location(0) vec4<f32> {
    let line = vLine.zw - vLine.xy;
    let fromStart = gl_FragCoord.xy - vLine.xy;
    let len = max(length(line), 0.001f);
    let direction = line / vec2(len);
    let along = dot(fromStart, direction);
    let offset = dot(fromStart, vec2(-direction.y, direction.x));
    let radius = mix(vRadii.x, vRadii.y, clamp(along / len, 0f, 1f));
    let halfWidth = max(abs(direction) * 0.5f, vec2(0.00001f));
    let slice = ropePixel(offset + radius, halfWidth) - ropePixel(offset - radius, halfWidth);
    let square = slice.x * (clamp(along + 0.5f, 0f, 1f) - clamp(along - len + 0.5f, 0f, 1f));
    // Spans of a thick rope overlap in round caps. Cut square, they left a bright slit at every bend.
    let beyond = max(max(-along, along - len), 0f);
    let cap = sqrt(max(0f, radius * radius - beyond * beyond));
    let round = ropePixel(offset + cap, halfWidth) - ropePixel(offset - cap, halfWidth);
    let coverage = mix(square, round.x, smoothstep(1f, 2.5f, radius));
    if (coverage < 0.001f) { discard; }

    let view = normalize(unnamed.uCamPos - vWorld);
    var side = cross(view, vAxis);
    side = side / vec3(max(length(side), 0.001f));
    let arc = clamp((offset - slice.y / max(slice.x, 0.00001f)) / max(radius, 0.001f), -0.999f, 0.999f);
    let normal = cross(vAxis, side) * sqrt(max(0f, 1f - arc * arc)) + side * arc;
    var light = diffuseSky(normal, unnamed.uSunDir, unnamed.uAmbBot, unnamed.uAmbTop);
    let direct = cloudLightAt(vWorld - unnamed.uCamPos, unnamed.uSunDir, unnamed.uMoonDir, vec2(unnamed.uSunCol.r, unnamed.uMoonCol.r))
        * solidLightAt(vWorld, normal, unnamed.uSunDir, unnamed.uMoonDir);
    light += (unnamed.uSunCol * direct.x) * max(dot(normal, unnamed.uSunDir), 0f) + (unnamed.uMoonCol * direct.y) * max(dot(normal, unnamed.uMoonDir), 0f);
    let lamp = unnamed.uLanternPos - vWorld;
    light += (((vec3(1f, 0.6f, 0.26f) * unnamed.uLanternOn) * 0.5f) * max(dot(normal, normalize(lamp)), 0f)) / vec3(1f + 1.5f * dot(lamp, lamp));

    // Suppress the three-strand lay once either its width or turn spacing is unresolved.
    let lay = 3f * vTurns + 0.47746f * asin(arc);
    let relief = (cos(6.28318f * lay) * smoothstep(1.3f, 3.3f, radius)) * (1f - smoothstep(0.16f, 0.52f, fwidth(lay)));
    if (unnamed.uStrike.w > 0.001f) { light += strikeSurfaceLight(normal, vWorld); }
    let colour = ((vFiber * (1f + 0.26f * relief)) * (1f - 0.28f * unnamed.uWet)) * light;
    let fogged = mix(unnamed.uFogCol, colour, vec3(exp(-length(unnamed.uCamPos - vWorld) * unnamed.uFogDen)));
    return vec4(fogged * coverage, coverage);
}
