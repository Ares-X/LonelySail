// The water beside the hull between two transforms. RG = surface height and velocity potential; BA = the volume
// per square metre pushed away in this step, by the depth it leaves from.
struct gl_DefaultUniformBlock {
    uStep: vec4<f32>,
    uEdge: vec2<f32>,
    uFrothEdge: vec4<f32>,
    uLayer: f32,
    uStand: f32,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uWave_image: texture_2d<f32>;
@group(1) @binding(2) var uNow_image: texture_2d<f32>;
@group(1) @binding(3) var uBefore_image: texture_2d<f32>;
@group(1) @binding(4) var uLanding_image: texture_2d<f32>;
@group(1) @binding(5) var uFroth_image: texture_2d<f32>;

fn lattice(p: vec3<f32>) -> f32 {
    var h = fract(p*.1031f);
    h += vec3(dot(h, h.zyx + vec3(31.32f)));
    return fract((h.x + h.y)*h.z);
}
fn boil(p: vec2<f32>, beat: f32) -> f32 {
    let i = floor(p);
    let f = smoothstep(vec2(0f), vec2(1f), p - i);
    return mix(mix(lattice(vec3(i, beat)), lattice(vec3(i + vec2(1f, 0f), beat)), f.x),
        mix(lattice(vec3(i + vec2(0f, 1f), beat)), lattice(vec3(i + vec2(1f), beat)), f.x), f.y) - .5f;
}

fn wave(at: vec2<i32>) -> vec2<f32> {
    return textureLoad(uWave_image, at & vec2(511i), 0i).xy;
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> @location(0) vec4<f32> {
    // uStep: seconds, metres per texel, 1 when the tile starts flat, 1 in the step that takes in the landed drops. uEdge: the window's centre in the tile;
    // uFrothEdge: the same in the white water's tile, and in texels of the world. uLayer: time. uStand: the height
    // in metres water can be held at beside this hull.
    let at = vec2<i32>(pixel.xy);
    let dt = field.uStep.x;
    let now = abs(textureLoad(uNow_image, at, 0i).x);
    if (field.uStep.z > 0f) { return vec4(0f); }
    let before = abs(textureLoad(uBefore_image, at, 0i).x);
    let here = wave(at);
    let l = wave(at + vec2(-1i, 0i));
    let r = wave(at + vec2(1i, 0i));
    let d = wave(at + vec2(0i, -1i));
    let u = wave(at + vec2(0i, 1i));
    // Too steep a face spills: turbulence takes the short waves' energy and leaves their volume.
    let slope = length(vec2(r.x - l.x, u.x - d.x))/(2f*field.uStep.y);
    let spill = 1f - exp(-dt*24f*smoothstep(.55f, 1.15f, slope));
    var state = here + (.25f*(l + r + d + u) - here)*spill;
    // A steep heap falls down on itself as a whole, and one higher than the hull can hold up at all collapses.
    let wide = .25f*(wave(at + vec2(-4i, 0i)) + wave(at + vec2(4i, 0i)) + wave(at + vec2(0i, -4i)) + wave(at + vec2(0i, 4i)));
    state = mix(state, wide, 1f - exp(-dt*9f*smoothstep(.12f, .4f, abs(here.x - wide.x))));
    // Only its height goes. The potential counts by its differences alone, and behind a large ship it runs to tens: damped
    // toward zero in one place it would kick the water there metres deep.
    state.x -= sign(state.x)*max(0f, abs(state.x) - field.uStand)*(1f - exp(-dt*14f));
    // Waves leaving the window fade out before its far side brings them back.
    let off = fract((pixel.xy - field.uEdge.xy)/512f + vec2(.5f)) - vec2(.5f);
    let rim = max(vec2(0f), 2f*abs(off) - vec2(.78f))/.22f;
    state *= exp(-dt*7f*dot(rim, rim));
    // Returning drops bring their water and their fall with them.
    let landing = textureLoad(uLanding_image, at, 0i);
    state += field.uStep.w*vec2(landing.x, -landing.y);
    // Where it has broken, eddies press on the surface from below, each for a third of a second.
    let white = textureLoad(uFroth_image, vec2<i32>(floor(field.uFrothEdge.xy + off*512f)) & vec2(1023i), 0i);
    if (white.w > .01f) {
        // Stirred water is thick: waves a metre or two long die in it, the eddies' own ruffles among them, or these would
        // break in their turn and keep the lane astern white for ever.
        state = mix(state, wide, 1f - exp(-dt*2f*white.w));
        // As large as the hull makes them: a third and an eighth of a metre behind a sloop, and so in texels.
        let p = field.uFrothEdge.zw + off*512f;
        let beat = field.uLayer*3.1f;
        let turn = fract(beat);
        let eddies = mix(boil(p*.25f, floor(beat)) + .8f*boil(p*.58f, floor(beat) + 40f),
            boil(p*.25f, floor(beat) + 1f) + .8f*boil(p*.58f, floor(beat) + 41f), turn);
        state.y += dt*9.81f*.04f*eddies*white.w;
    }
    // The hull's side pushes from the surface down to its foot: the top hand's breadth raises short steep waves at the
    // plate, what lies deeper only long ones.
    let push = now - before;
    let deep = clamp((max(now, before) - .16f)/max(.001f, abs(push)), 0f, 1f);
    return vec4(state, push*(1f - deep), push*deep);
}
