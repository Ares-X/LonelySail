// Hand-maintained: Final display pass: aerial light, film response, gaze and static dither.
// Frozen GLSL: 5d56a38, comp.frag.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uProjZ: vec2<f32>,
    uCloudBase: f32,
    uExpo: f32,
    uBloomK: f32,
    uSat: f32,
    uAir: f32,
    uWatch: f32,
    uGaze: vec4<f32>,
    uFixation: vec2<f32>,
    uRetinalField: vec4<f32>,
    uLift: vec3<f32>,
    uGain: vec3<f32>,
    uSunDir: vec3<f32>,
    uShaftLight: vec3<f32>,
    uForward: vec3<f32>,
    uInvRotationVP: mat4x4<f32>,
    // Strength of the beams through gaps in the clouds: zero without them, fading as the sun leaves the frame.
    uBeams: f32,
    // The sun's place on screen, in the composite's texture coordinates (it may lie outside them).
    uSunUV: vec2<f32>,
}

@group(1) @binding(1) 
var uDepth_sampler: sampler;
@group(1) @binding(0) 
var uDepth_image: texture_2d<f32>;
@group(1) @binding(2) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(3) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6) 
var uScene_sampler: sampler;
@group(1) @binding(5) 
var uScene_image: texture_2d<f32>;
@group(1) @binding(8) 
var uBloom_sampler: sampler;
@group(1) @binding(7) 
var uBloom_image: texture_2d<f32>;
@group(1) @binding(10) 
var uRetina_sampler: sampler;
@group(1) @binding(9) 
var uRetina_image: texture_2d<f32>;
@group(1) @binding(12) 
var uSunBeams_sampler: sampler;
@group(1) @binding(11) 
var uSunBeams_image: texture_2d<f32>;

// Continue the fitted film curve beyond scene white without merging hot glints and lanterns.
fn filmResponse(input: vec3<f32>) -> vec3<f32> {
    let positive = max(input, vec3(0f));
    let base = min(positive, vec3(1f));
    let toe = (base * (base * 2.51f + vec3(0.03f))) / (base * (base * 2.43f + vec3(0.59f)) + vec3(0.14f));
    let above = max(positive - vec3(1f), vec3(0f));
    return toe + (above * 0.196203f) / (vec3(0.9248f) + above);
}

fn skyProbeUV(direction: vec3<f32>) -> vec2<f32> {
    var azimuth = 0f;
    if (dot(direction.xz, direction.xz) > 0.00000001f) {
        azimuth = atan2(direction.x, direction.z);
    }
    return vec2<f32>(azimuth / 6.2831855f + 0.5f, asin(clamp(direction.y, 0f, 1f)) / 1.5707963f);
}

// The sky probe stores cloud transmission in alpha. Look up the ray's intersection with the cloud deck.
fn deckTransmission(relative: vec3<f32>, key: vec3<f32>, lod: f32) -> f32 {
    let reach = max(0f, unnamed.uCloudBase - relative.y) / max(key.y, 0.032f);
    let hit = relative + key * reach;
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUV(normalize(hit)), lod).a;
}

fn forwardDepth(uv: vec2<f32>) -> f32 {
    let depth = textureSample(uDepth_image, uDepth_sampler, uv).r;
    return unnamed.uProjZ.y / min(-0.000001f, (2f * depth - 1f) + unnamed.uProjZ.x);
}

fn pixelDither(pixel: vec2<f32>) -> f32 {
    var p = fract(pixel.xyx * 0.1031f);
    p += vec3(dot(p, p.yzx + vec3(33.33f)));
    return fract((p.x + p.y) * p.z);
}

// Equal optical intervals concentrate the six samples near the viewer on long rays.
fn aerialLight(uv: vec2<f32>, colour: vec3<f32>, water: f32) -> vec3<f32> {
    let clip = unnamed.uInvRotationVP * vec4<f32>(uv * 2f - vec2(1f), 1f, 1f);
    let ray = normalize(clip.xyz / vec3(clip.w));
    let mu = dot(ray, unnamed.uSunDir);
    var result = colour;
    let toScene = forwardDepth(uv) / max(0.17f, dot(ray, unnamed.uForward));
    if (mu > 0.25f) {
        let reach = min(toScene, min(6500f, unnamed.uCloudBase / max(0.04f, ray.y)));
        let scattered = 1f - exp(-unnamed.uAir * reach);
        var sunlit = 0f;
        for (var i = 0i; i < 6i; i++) {
            let tau = (f32(i) + 0.5f) * (scattered / 6f);
            let distance = -log(max(0.002f, 1f - tau)) / unnamed.uAir;
            sunlit += deckTransmission(ray * distance, unnamed.uSunDir, 2.1f);
        }
        let phase = smoothstep(0.25f, 0.9f, mu) * (0.2f + 0.8f * pow(max(0f, mu), 7f));
        result += (unnamed.uShaftLight * ((scattered * sunlit) / 6f)) * phase;
    }
    if (unnamed.uBeams > 0f && mu > 0f) {
        // A sunlit beam adds light to the haze; a cloud's shadow dims what is behind it without changing its hue.
        // Beams gather about the sun: full within some twenty-five degrees of it, half at forty, gone by fifty: none toward the zenith.
        // They hang in the far air: hardly any of it lies before the sails or a quay, all of it before the sky.
        let farAir = 1f - exp(-toScene / 1500f);
        // Below the horizon, follow the line to the sun back to where the shaft meets the sea.
        // Weight by forward depth because the two directions are projected onto the screen.
        var pathUV = uv;
        if (water > 0f && ray.y < 0f) {
            let below = -ray.y * dot(unnamed.uSunDir, unnamed.uForward);
            let above = unnamed.uSunDir.y * dot(ray, unnamed.uForward);
            pathUV = mix(uv, unnamed.uSunUV, below / (below + above));
        }
        let strength = unnamed.uBeams * smoothstep(0.64f, 0.9f, mu);
        let gap = cloudGapBeam(pathUV);
        let beam = strength * farAir * farAir * (gap * smoothstep(-0.04f, 0.03f, ray.y));
        result = result * max(0.6f, 1f + 0.5f * min(beam, 0f)) + unnamed.uShaftLight * max(beam, 0f);
        // Follow the same shaft down to exposed water. The ray from that wave to the sun must also
        // pass through the cloud deck. Scene alpha covers the water with hulls, land, spray and mist.
        if (water > 0f && gap > 0f) {
            let open = deckTransmission(ray * toScene, unnamed.uSunDir, 1.6f);
            // The pool grows as the shaft reaches the sea, then disappears into the haze.
            let pool = strength * gap * water * open * smoothstep(0f, 0.25f, farAir) * (1f - farAir);
            result += unnamed.uShaftLight * (pool * 16f * unnamed.uSunDir.y) * (0.16f + 2f * colour);
        }
    }
    return result;
}

fn beamPath(uv: vec2<f32>) -> vec3<f32> {
    return textureSampleLevel(uSunBeams_image, uSunBeams_sampler, uv, 0f).rgb;
}

// How much more open a path toward the sun is than the one beside it. With the sun outside the frame the two are compared
// only as far as both are seen, so beams fade as the sun leaves, without a mark at the frame's edge.
fn beamAgainst(path: vec3<f32>, beside: vec2<f32>) -> f32 {
    let other = beamPath(beside);
    return min(path.b, other.b) * (path.r - other.r);
}

// Beams through gaps in the clouds (sun-beams.frag), only where the cloud about the sun is broken: none under a clear
// sky or a closed overcast. The march's openness toward the sun is compared with the same at either side, across the
// direction to the sun: above them the pixel looks along a sunlit beam, below them along a cloud's shadow. An even sky
// and the broad glow about the sun cancel out. The beams are in the air in front of the clouds and change little of a
// cloud's own colour; looking down at the sea there is little air between the eye and the water.
fn cloudGapBeam(uv: vec2<f32>) -> f32 {
    // The mean sun transmission over a cone some twenty degrees across about the sun, from the probe's coarse mip.
    let around = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, skyProbeUV(unnamed.uSunDir), 4.5f).a;
    let broken = clamp(4f * around * (1f - around), 0f, 1f);
    if (broken < 0.01f) {
        return 0f;
    }
    let path = beamPath(uv);
    let toSun = unnamed.uSunUV - uv;
    let across = normalize(vec2<f32>(-toSun.y, toSun.x) + vec2<f32>(0.00001f, 0f)) * clamp(0.12f * length(toSun), 0.006f, 0.05f);
    let contrast = 0.25f * (beamAgainst(path, uv + across) + beamAgainst(path, uv - across)
        + beamAgainst(path, uv + 2f * across) + beamAgainst(path, uv - 2f * across));
    // A sunlit beam is seen through the gaps rather than drawn across the cloud, so it comes and goes along its length.
    // A cloud's shadow dims the haze below the deck as well and keeps its full length.
    let lit = 0.67f * max(contrast, 0f) * mix(0.2f, 1f, smoothstep(0.1f, 0.8f, path.g));
    let shade = min(contrast, 0f) * mix(0.25f, 1f, path.g);
    return broken * (lit + shade);
}

fn applyGaze(colour: vec3<f32>, screenUV: vec2<f32>, rim: f32, strain: f32) -> vec3<f32> {
    // Cold peripheral vision closes first; the fixed detail at the centre remains legible.
    let luma = dot(colour, vec3(0.2126f, 0.7152f, 0.0722f));
    var result = mix(colour, vec3(luma), vec3(unnamed.uGaze.x * (0.25f + 0.53f * rim)));
    result *= vec3(1f) - vec3(0.095f, 0.027f, 0.042f) * unnamed.uGaze.x - vec3(strain * (0.32f + 0.18f * unnamed.uGaze.y));
    let tunnel = smoothstep(0.075f, 0.63f, length((screenUV - unnamed.uFixation) * vec2(1.14f, 0.92f)));
    result *= 1f - (unnamed.uWatch * tunnel) * (0.15f + 0.085f * unnamed.uGaze.y);
    if (unnamed.uGaze.w > 0.001f) {
        let point = (screenUV - unnamed.uRetinalField.xy) / unnamed.uRetinalField.zw;
        let field = 1f - smoothstep(0.38f, 1f, dot(point, point));
        if (field > 0f) {
            // Subtract the coarse surround: this leaves contrast, not a rectangular copy of the scene.
            let radius = min(unnamed.uRetinalField.z * 192f, unnamed.uRetinalField.w * 128f);
            let here = textureSampleLevel(uRetina_image, uRetina_sampler, screenUV, 0.75f).r;
            let surround = textureSampleLevel(uRetina_image, uRetina_sampler, screenUV, clamp(log2(0.42f * radius), 2f, 4.1f)).r;
            let signal = 12f * (surround - here);
            let afterimage = signal / (1f + abs(signal));
            let intensity = select(1f, min(0.48f, 1.8f * luma), afterimage < 0f);
            result += (((vec3(0.102f, 0.139f, 0.116f) * afterimage) * unnamed.uGaze.w) * field) * intensity;
        }
    }
    return result;
}

@fragment
fn main(@builtin(position) gl_FragCoord: vec4<f32>, @location(0) vUv: vec2<f32>) -> @location(0) vec4<f32> {
    // The canvas pass counts dither rows from the bottom of the scene texture, not the output canvas.
    let dither = pixelDither(vec2<f32>(gl_FragCoord.x, f32(textureDimensions(uScene_image).y) - gl_FragCoord.y));
    var uv = vUv;
    var rim = 0f;
    var strain = 0f;
    if (unnamed.uGaze.x > 0f) {
        let delta = vUv - unnamed.uFixation;
        rim = smoothstep(0.08f, 0.7f, length(delta * vec2(1.22f, 0.95f)));
        strain = unnamed.uGaze.x * rim;
        // Preserve detail at fixation while the horizon bends around it.
        let pull = strain * unnamed.uGaze.z;
        uv.x -= (delta.x * pull) * (0.012f + 0.023f * unnamed.uGaze.y);
        uv.y += pull * (((0.039f * delta.x) * delta.x) * (1f + unnamed.uGaze.y) - 0.015f * delta.y);
    }
    let scene = textureSample(uScene_image, uScene_sampler, uv);
    var colour = scene.rgb;
    if (unnamed.uGaze.z > 0f && strain > 0.001f) {
        let slip = (((uv - unnamed.uFixation) * (0.007f + 0.013f * unnamed.uGaze.y)) * strain) * unnamed.uGaze.z;
        let echo = textureSample(uScene_image, uScene_sampler, uv - slip).rgb;
        colour = mix(colour, echo, (vec3(0.33f, 0.18f, 0.41f) * strain) * unnamed.uGaze.z);
    }
    colour += textureSample(uBloom_image, uBloom_sampler, uv).rgb * unnamed.uBloomK;
    if (unnamed.uAir > 0f) {
        colour = aerialLight(uv, colour, max(0f, 1f - scene.a));
    }

    let film = vUv - vec2(0.5f);
    colour *= unnamed.uExpo / (1f + 0.52f * dot(film, film));
    let peak = max(max(colour.r, colour.g), colour.b);
    let mapped = filmResponse(colour);
    // Bring a little of the incident hue back through the highlight shoulder.
    let chroma = colour * (max(max(mapped.r, mapped.g), mapped.b) / max(peak, 0.00001f));
    colour = mix(mapped, chroma, vec3(0.18f * smoothstep(0.55f, 3f, peak)));
    let luma = dot(colour, vec3(0.2126f, 0.7152f, 0.0722f));
    colour = mix(vec3(luma), colour, vec3(unnamed.uSat));
    colour = pow(max(colour, vec3(0f)), vec3(0.45454547f));
    colour = colour * unnamed.uGain + unnamed.uLift * (vec3(1f) - colour);
    if (unnamed.uGaze.x > 0f) {
        colour = applyGaze(colour, vUv, rim, strain);
    }
    return vec4<f32>(colour + vec3((dither - 0.5f) / 255f), 1f);
}
