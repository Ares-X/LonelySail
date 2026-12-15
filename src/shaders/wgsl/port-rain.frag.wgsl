@fragment
fn main(@location(0) colour:vec3f,@location(1) across:f32)->@location(0) vec4f {
    return vec4f(colour*(1.0-abs(across)),0.0);
}
