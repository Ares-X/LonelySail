// One radix-8 Stockham pass over the rows or columns of a 512² tile; three passes make a transform, in natural
// order, without a reordering step. RG and BA are two independent complex numbers.
struct gl_DefaultUniformBlock {
    uPass: vec4<i32>,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uSource_image: texture_2d<f32>;

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // uPass: points already combined, 1 for columns, the sign of the exponent.
    let at = vec2<i32>(pixel.xy);
    let done = field.uPass.x;
    let vertical = field.uPass.y == 1i;
    let x = select(at.x, at.y, vertical);
    let block = done*8i;
    let first = (x/block)*done + x%done;
    let angle = 6.28318530718f*f32(x%block)/f32(block)*f32(field.uPass.z);
    let turn = vec2(cos(angle), sin(angle));
    var w = vec2(1f, 0f);
    var sum = vec4(0f);
    for (var q = 0i; q < 8i; q++) {
        let i = first + q*64i;
        let v = textureLoad(uSource_image, select(vec2(i, at.y), vec2(at.x, i), vertical), 0i);
        sum += vec4(v.x*w.x - v.y*w.y, v.x*w.y + v.y*w.x, v.z*w.x - v.w*w.y, v.z*w.y + v.w*w.x);
        w = vec2(w.x*turn.x - w.y*turn.y, w.x*turn.y + w.y*turn.x);
    }
    return sum;
}
