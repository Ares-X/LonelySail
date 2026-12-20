// The surface the sea is drawn with beside the hull: the solved waves with the climbing water on them, leaning the way
// it is thrown. RG = height and potential, BA = horizontal displacement.
struct gl_DefaultUniformBlock {
    uTile: vec3<f32>,
}
@group(1) @binding(2) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(0) var uWave_image: texture_2d<f32>;
@group(1) @binding(1) var uClimb_image: texture_2d<f32>;

//!include value-noise.wgsl

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    let at = vec2<i32>(pixel.xy);
    // The columns stand a few centimetres apart; water between them does not.
    var climb = vec4(0f);
    for (var i = 0i; i < 25i; i++) {
        let o = vec2(i%5i, i/5i) - vec2(2i);
        let w = exp(-.5f*f32(dot(o, o)));
        climb += textureLoad(uClimb_image, (at + o) & vec2(511i), 0i)*(w/6.1686f);
    }
    // uTile: metres per texel, time, how high the water still holds together; above that it is drops.
    climb.x = field.uTile.z*(1f - exp(-climb.x/field.uTile.z));
    // It goes up in ropes and comes down in lumps.
    let p = pixel.xy*field.uTile.x;
    let lump = .62f*wavering(p*4.3f + vec2(0f, field.uTile.y*1.3f)) + .38f*wavering(p.yx*8.9f + vec2(field.uTile.y*2.1f, 0f));
    climb.x *= .72f + .56f*lump;
    let lean = climb.zw*(.22f*climb.x/max(1f, length(climb.zw)));
    return textureLoad(uWave_image, at, 0i) + vec4(climb.x, 0f, lean);
}
