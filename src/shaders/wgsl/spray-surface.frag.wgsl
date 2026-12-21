// The film the fresh clumps add up to: whole where they crowd, torn where they part, lit as round wet water. Over it
// the clumps that have come apart, and the single drops.
struct gl_DefaultUniformBlock {
    uAmbient: vec3<f32>,
    uDirect: vec3<f32>,
    uKeyView: vec3<f32>,
    uWater: vec3<f32>,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uBody_image: texture_2d<f32>;
@group(1) @binding(2) var uFine_image: texture_2d<f32>;

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    let at = vec2<i32>(pixel.xy);
    let body = textureLoad(uBody_image, at, 0i);
    let fine = textureLoad(uFine_image, at, 0i);
    let loose = 1f - exp(-fine.x);
    let mist = 1f - exp(-fine.y);
    if (body.w + loose + mist < .004f) { discard; }
    let whole = smoothstep(1f, 3f, body.w);
    var n = vec3(body.xy/max(.05f, body.w), 0f);
    let crowd = smoothstep(.7f, 2.2f, body.w);
    n = vec3(n.xy*(1f - .8f*crowd), 0f);
    n = normalize(vec3(n.xy, sqrt(max(.08f, 1f - dot(n.xy, n.xy)))));
    // Thick water full of air is white; a lone drop or a thin film is clear, dark in the middle and bright at its rim.
    let thick = smoothstep(2f, 7f, body.w);
    let rim = 1f - n.z;
    let white = mix(.34f + .5f*rim, .95f, thick);
    let key = field.uKeyView;
    let face = dot(n, key);
    let sky = field.uAmbient*(.5f + .3f*n.y);
    var col = mix(field.uWater, sky + field.uDirect*(.08f + .42f*max(0f, .35f + .65f*face)), white);
    let gleam = max(0f, dot(n, normalize(key + vec3(0f, 0f, 1f))));
    // With the light behind it a sheet glows with the colour of the water.
    col += field.uWater*(2.2f*max(0f, -key.z)*(1f - thick));
    col += field.uDirect*(1.1f*pow(gleam, 60f)) + sky*.25f*pow(rim, 2f);
    let solid = whole*mix(.25f, .8f, max(thick, .6f*rim));
    var out = vec4(col*solid, solid);
    // A small drop shows the sky bent through it, and flares when the light stands behind it.
    let bright = field.uAmbient*.62f + field.uDirect*(.1f + .6f*max(0f, -key.z));
    out += vec4(bright, 1f)*(loose*(1f - out.w));
    // A swarm of drops sends the light on many times over, which leaves it nearly white: brightest toward the sky.
    let lit = field.uAmbient*.85f + field.uDirect*(.25f + .6f*max(0f, -key.z));
    let puff = mix(lit, vec3(dot(lit, vec3(.21f, .72f, .07f))), .5f)*(.86f + .3f*clamp(fine.z/max(.02f, fine.y), -1f, 1f));
    out += vec4(puff, 1f)*(mist*(1f - out.w));
    return out;
}
