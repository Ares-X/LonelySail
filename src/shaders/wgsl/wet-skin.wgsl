// Skin just out of the sea: the sky it gives back, and the glint of sun and moon on the water over it.
fn skyAlong(ray: vec3<f32>, blur: f32) -> vec3<f32> {
    let uv = vec2(atan2(ray.x, ray.z+1e-6f)/6.2831855f+.5f, asin(clamp(ray.y, 0f, 1f))/1.5707963f);
    return textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, uv, blur).xyz;
}

// The bright lobe of a film of water over skin, and the broad one of the skin beneath it.
fn sheen(n: vec3<f32>, v: vec3<f32>, l: vec3<f32>, film: f32) -> f32 {
    let h = normalize(l+v);
    let nh = max(dot(n, h), 0f);
    let f = .025f+.975f*pow(1f-max(dot(h, v), 0f), 5f);
    let nl = max(dot(n, l), 0f);
    return nl*f*(mix(3f, 26f, film)*pow(nh, mix(48f, 420f, film))+2.4f*pow(nh, 26f));
}
