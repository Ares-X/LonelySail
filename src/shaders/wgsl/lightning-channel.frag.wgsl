// Hand-maintained WGSL. Frozen reference: WebGL2 5d56a38.
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uCloudBase: f32,
    uStrike: vec4<f32>,
    uSunDir: vec3<f32>,
    uMoonDir: vec3<f32>,
    uSunCol: vec3<f32>,
    uMoonCol: vec3<f32>,
    uHorizon: vec3<f32>,
    uFogCol: vec3<f32>,
    uSkyFog: f32,
    uNight: f32,
    uCloudOff: vec2<f32>,
    uCloudWind: vec2<f32>,
    uSkyEye: vec3<f32>,
    uCloudOrigin: vec2<f32>,
    uSquall: vec2<f32>,
    uCloudWeather: vec4<f32>,
    uCloudAxes: vec4<f32>,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(2)
var uCloudNoise_sampler: sampler;
@group(1) @binding(1)
var uCloudNoise_image: texture_3d<f32>;

//!include rain-deck.wgsl

@fragment
fn main(@location(0) vPosition: vec3<f32>, @location(1) vAcross: f32, @location(2) @interpolate(flat) vWeight: f32) -> @location(0) vec4<f32> {
    let fromEye = vPosition - unnamed.uSkyEye;
    let travel = length(fromEye);
    let ray = fromEye / max(travel, 0.01);
    var trans = 1.0;
    if (unnamed.uSquall.x > 0.001) {
        trans = mix(1.0, rainDeck(ray, travel).a, unnamed.uSquall.x);
    }
    let air = exp(-travel * (0.00012 + 0.00060 * unnamed.uSkyFog));
    let core = exp(-8.0 * vAcross * vAcross);
    let bloom = 1.0 - smoothstep(0.23, 1.0, abs(vAcross));
    let field = vWeight * trans * air;
    let emission = unnamed.uStrike.w * field * (9.5 * core + 1.1 * bloom);
    return vec4f(vec3f(0.77, 0.86, 1) * emission, clamp(field * (core + 0.18 * bloom), 0.0, 1.0));
}
