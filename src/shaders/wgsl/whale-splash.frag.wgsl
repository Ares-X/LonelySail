struct gl_DefaultUniformBlock {
    uTint: vec3<f32>,
    uFogCol: vec3<f32>,
    uFogDen: f32,
}
@group(1) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

fn cell(p: vec2<f32>) -> f32 {
    return fract(sin(dot(p, vec2(127.1f, 311.7f)))*4371.53f);
}
fn grain(p: vec2<f32>) -> f32 {
    let i = floor(p); let f = p-i; let u = f*f*(3f-2f*f);
    return mix(mix(cell(i), cell(i+vec2(1f, 0f)), u.x), mix(cell(i+vec2(0f, 1f)), cell(i+vec2(1f, 1f)), u.x), u.y);
}

@fragment
fn main(@location(0) at: vec2<f32>, @location(1) @interpolate(flat) piece: vec4<f32>, @location(2) range: f32) -> @location(0) vec4<f32> {
    let r = dot(at, at);
    if r > 1f { discard; }
    // Torn along its flight: long ragged threads in the sheets, soft lumps in the hanging spray.
    let p = vec2(at.x*3.1f, at.y*1.35f)+piece.w;
    let body = .48f*grain(p)+.32f*grain(p*2.7f+5.3f)+.20f*grain(p*7.1f+1.7f);
    let ragged = smoothstep(.30f+.34f*r, .62f+.34f*r, body);
    let soft = exp(-2.3f*r)*(1f-smoothstep(.55f, 1f, r));
    let alpha = piece.x*mix(soft*smoothstep(.18f, .78f, body)*1.3f, ragged*(1f-smoothstep(.45f, 1f, r)), piece.y);
    let light = piece.z*(.74f+.36f*body-.12f*at.y);
    let colour = mix(unnamed.uTint*light, unnamed.uFogCol, 1f-exp(-range*unnamed.uFogDen));
    return vec4(colour*alpha, alpha);
}
