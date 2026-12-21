// One exact step of linear deep-water waves, w² = gk, for every wavelength in the tile at once, so the bow wave, the
// transverse waves and the V behind the hull come out of its motion, as long as its speed makes them.
// In: the transforms of (height + i·potential) and (shallow + i·deep push). Out: the next height + i·potential, and
// the horizontal pull of the same waves toward their crests as x + i·z.
struct gl_DefaultUniformBlock {
    uStep: vec4<f32>,
    uChop: f32,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uSource_image: texture_2d<f32>;

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // uStep: seconds, radians per metre per texel, depth of the shallow and of the deep push.
    let at = vec2<i32>(pixel.xy);
    let a = textureLoad(uSource_image, at, 0i);
    let b = textureLoad(uSource_image, (vec2(512i) - at) & vec2(511i), 0i);
    // Two real fields packed in one complex transform separate by its symmetry.
    let height = .5f*vec2(a.x + b.x, a.y - b.y);
    let potential = .5f*vec2(a.y + b.y, b.x - a.x);
    let shallow = .5f*vec2(a.z + b.z, a.w - b.w);
    let deep = .5f*vec2(a.w + b.w, b.z - a.z);
    let wave = vec2<f32>(((at + vec2(256i)) & vec2(511i)) - vec2(256i))*field.uStep.y;
    let k = length(wave);
    let h = height + shallow*exp(-k*field.uStep.z) + deep*exp(-k*field.uStep.w);
    if (k < .0001f) { return vec4(0f); }
    let omega = sqrt(9.81f*k);
    let c = cos(omega*field.uStep.x);
    let s = sin(omega*field.uStep.x);
    // Wind chop and eddies break up waves shorter than about two metres within a few lengths of the hull.
    let loss = exp(-field.uStep.x*(.0011f*k*k + .55f*smoothstep(2f, 7f, k)))/262144f;
    let nextHeight = (h*c + potential*(s*k/omega))*loss;
    let nextPotential = (potential*c - h*(s*9.81f/omega))*loss;
    let toCrest = wave/k*field.uChop*step(vec2(-255.5f*field.uStep.y), wave);
    let turned = vec2(-nextHeight.y, nextHeight.x);
    return vec4(nextHeight.x - nextPotential.y, nextHeight.y + nextPotential.x,
        turned.x*toCrest.x - turned.y*toCrest.y, turned.x*toCrest.y + turned.y*toCrest.x);
}
