@fragment
fn main(@location(0) uv: vec2f, @location(1) tint: vec4f) -> @location(0) vec4f {
    let density = max(0f,1f-dot(uv,uv));
    let alpha = density*density*tint.w;
    return vec4f(tint.rgb*alpha,alpha);
}
