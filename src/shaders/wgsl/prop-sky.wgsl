//!include diffuse-sky.wgsl

fn propSkyIrradiance(viewNormal: vec3<f32>) -> vec3<f32> {
    // Rotate back to the world horizon, including in the reflected view.
    let n = (vec4(viewNormal, 0f) * unnamed.viewMatrix).xyz;
    let fill = unnamed.hemisphereLights[0];
    return diffuseSky(n, unnamed.uSceneSunDir, fill.groundColor, fill.skyColor, fill.horizonBias);
}
