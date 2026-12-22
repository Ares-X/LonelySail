// White water beside the hull, on a tile twice as wide as the solved waves with the same texels. It is made only where
// the surface breaks, moves with the water's own velocity and ages where it lies.
// R = heaped froth in metres, G = the lace it leaves on the surface, B = bubbles under the surface, A = turbulence.
// The second target carries how far each parcel has drifted, so the pattern of the foam travels and stretches with it.
struct gl_DefaultUniformBlock {
    uStep: vec4<f32>,
    uEdge: vec4<f32>,
    uAir: vec4<f32>,
    uBands: array<vec4<f32>, 17>,
    uSteep: array<vec4<f32>, 5>,
    uFront: vec2<f32>,
    uLanded: f32,
    uWay: vec2<f32>,
}
@group(1) @binding(0) var<uniform> field: gl_DefaultUniformBlock;
@group(1) @binding(1) var uFroth_image: texture_2d<f32>;
@group(1) @binding(2) var uFroth_sampler: sampler;
@group(1) @binding(3) var uDrift_image: texture_2d<f32>;
@group(1) @binding(4) var uDrift_sampler: sampler;
@group(1) @binding(5) var uWave_image: texture_2d<f32>;
@group(1) @binding(6) var uLanding_image: texture_2d<f32>;
@group(1) @binding(7) var uHeld_image: texture_2d<f32>;
@group(1) @binding(8) var uClimb_image: texture_2d<f32>;

struct White {
    @location(0) froth: vec4<f32>,
    @location(1) drift: vec2<f32>,
}

fn wave(at: vec2<i32>) -> vec2<f32> {
    return textureLoad(uWave_image, at & vec2(511i), 0i).xy;
}
//!include value-noise.wgsl
// Value noise with its gradient, for eddies that neither gather nor spread the foam.
fn eddy(p: vec2<f32>) -> vec3<f32> {
    let i = floor(p);
    let f = p - i;
    let u = f*f*f*(f*(f*6f - vec2(15f)) + vec2(10f));
    let du = 30f*f*f*(f*(f - vec2(2f)) + vec2(1f));
    let a = lattice(i);
    let b = lattice(i + vec2(1f, 0f));
    let c = lattice(i + vec2(0f, 1f));
    let d = lattice(i + vec2(1f));
    let k = a - b - c + d;
    return vec3(a + (b - a)*u.x + (c - a)*u.y + k*u.x*u.y, du*(vec2(b - a, c - a) + k*u.yx));
}

@fragment
fn main(@builtin(position) pixel: vec4<f32>) -> White {
    // uStep: seconds, metres per texel, 1 when the tile starts clean, time. uEdge: the window's centre in the tile,
    // half the froth window and half the wave window, in texels.
    let dt = field.uStep.x;
    let texel = field.uStep.y;
    let off = (fract((pixel.xy - field.uEdge.xy)/1024f + vec2(.5f)) - vec2(.5f))*1024f;
    let reach = max(abs(off.x), abs(off.y));
    if (field.uStep.z > 0f || reach > field.uEdge.z) { return White(vec4(0f), vec2(0f)); }
    let at = vec2<i32>(pixel.xy);
    let here = wave(at);
    let l = wave(at + vec2(-1i, 0i));
    let r = wave(at + vec2(1i, 0i));
    let d = wave(at + vec2(0i, -1i));
    let u = wave(at + vec2(0i, 1i));
    let solved = 1f - smoothstep(.8f, .96f, reach/field.uEdge.w);
    let climb = textureLoad(uClimb_image, at & vec2(511i), 0i)*solved;
    let flow = vec2(r.y - l.y, u.y - d.y)*(.5f*solved/texel);
    let old = textureLoad(uFroth_image, at, 0i);
    // Eddies left in the hull's path, a step of them every few tenths of a second.
    let p = off*texel + field.uAir.zw;
    let e1 = eddy(p*1.9f + vec2(3.7f, field.uStep.w*.31f));
    let e2 = eddy(p*5.3f - vec2(field.uStep.w*.53f, 1.9f));
    let stir = (vec2(e1.z, -e1.y)*.34f + vec2(e2.z, -e2.y)*.16f)*sqrt(old.w);
    // The pattern rides only the slow body of the water: wound up by the eddies, or dragged along the plate, it would
    // be drawn out into brush strokes.
    let carried = flow/(1f + 1.6f*length(flow)) + field.uAir.xy;
    let current = flow + stir + field.uAir.xy + climb.zw*smoothstep(0f, .04f, climb.x);
    let from = (pixel.xy - current*(dt/texel))/1024f;
    let froth = textureSampleLevel(uFroth_image, uFroth_sampler, from, 0f);
    var drift = textureSampleLevel(uDrift_image, uDrift_sampler, from, 0f).xy + carried*dt;

    // A face too steep to stand spills. The threshold wavers with the water itself, so it goes here and there at first.
    let slope = length(vec2(r.x - l.x, u.x - d.x))/(2f*texel);
    let crest = clamp((4f*here.x - l.x - r.x - d.x - u.x)/texel, -1f, 1f);
    let uneven = eddy(p*2.7f + vec2(field.uStep.w*.9f)).x*.6f + e2.x*.4f;
    var spill = solved*smoothstep(.52f, .98f, slope + .4f*crest + .42f*(uneven - .5f));
    // Under the hull and along its very edge the height is the hull's, not the water's.
    var held = 0f;
    for (var i = 0i; i < 5i; i++) {
        held = max(held, textureLoad(uHeld_image, (at + vec2((i%2i)*(2i - i), ((i + 1i)%2i)*(3i - i)*i32(i != 4i))) & vec2(511i), 0i).x);
    }
    spill *= 1f - smoothstep(.004f, .05f, held);
    var open = 0f;
    if (field.uFront.x > 0f) {
        // The open sea's own crests, where its bands pile up.
        var height = 0f;
        var pressure = 0f;
        for (var j = 0i; j < 17i; j++) {
            let band = field.uBands[j];
            let lift = band.w*sin(dot(band.xy, off*texel) + band.z);
            height += lift;
            pressure += lift*field.uSteep[j/4i][j%4i];
        }
        open = field.uFront.x*smoothstep(.26f, .84f, height/field.uFront.y)*smoothstep(.25f, .52f, pressure + .16f*(uneven - .5f));
    }
    // Thrown water is clear on its face. It whitens where the sheet thins out at its top, where it has no speed left to
    // hold it up, and where it falls back.
    var around = 0f;
    for (var i = 0i; i < 8i; i++) {
        let turn = f32(i)*.7853982f;
        around += .125f*textureLoad(uClimb_image, (at + vec2<i32>(round(3.2f*vec2(cos(turn), sin(turn))))) & vec2(511i), 0i).x;
    }
    let brow = climb.x - solved*around;
    let torn = 1.6f*smoothstep(.015f, .06f, climb.x)*smoothstep(.16f, .7f, 9f*brow + .1f*max(0f, -climb.y) + .4f*smoothstep(.1f, .32f, climb.x)*(1f - smoothstep(.2f, 1.1f, climb.y)) + 1.8f*(e2.x - .54f) + .7f*(e1.x - .5f));
    // What the plate has just thrown up comes from below: its face is clear and leaves the old froth behind.
    let fresh = smoothstep(.03f, .13f, climb.x)*smoothstep(-.9f, .2f, climb.y)*(1f - min(1f, torn));
    spill *= 1f - fresh;
    // The water that closes in behind the hull has been dragged along its whole side and comes out churned, at any speed
    // she keeps way on: this is what whitens the first lengths astern where no wave breaks. uWay: how hard she and the
    // short waves churn it, and how much of the air that comes up again lasts as foam.
    let dead = max(0f, -textureLoad(uHeld_image, at & vec2(511i), 0i).x)*solved;
    let churn = field.uWay.x*smoothstep(.02f, .2f, dead)*smoothstep(.3f, .75f, .55f*e1.x + .45f*e2.x);
    let heap = froth.x*exp(-dt*(2.3f + 12f*fresh)) - dt*.006f + dt*(.36f*spill + .06f*torn + .07f*open + .27f*churn)*(.25f + 1.5f*e2.x);
    let settled = froth.x*(1f - exp(-dt*2.3f));
    // The heap collapses into lace; the lace drains and tears, fastest where the water is stirred.
    var lace = froth.y*exp(-dt*(.26f + .34f*e1.x + 12f*fresh)) - dt*.02f + settled*3.2f + dt*(.5f*spill + .42f*torn + .34f*open + .35f*churn);
    // In quiet water most bubbles dissolve on their way up or burst as they surface. Where short waves keep working the
    // water, it stays full of them and what comes up lies on it as foam.
    let risen = froth.z*(1f - exp(-dt*.21f));
    lace += field.uWay.y*risen;
    var bubbles = froth.z - risen - dt*.006f + dt*(2.4f*spill + 2f*torn + .2f*open + 2f*churn);
    let turbulence = froth.w*exp(-dt*.6f) + dt*(2.6f*spill + 2.6f*torn + .4f*open + 1.5f*churn);
    // The landing tile repeats twice over this one; beyond the waves' window it belongs to the other half.
    let landed = field.uLanded*solved*textureLoad(uLanding_image, at & vec2(511i), 0i);
    lace += .45f*landed.z*(.3f + 1.4f*e2.x);
    bubbles += .5f*landed.z;
    let state = vec4(clamp(heap, 0f, .13f), clamp(lace, 0f, 1.15f), clamp(bubbles, 0f, 1f), clamp(turbulence, 0f, 1f));
    // The pattern's offset is kept for empty water too, so new foam joins what lies beside it. It is slowly
    // forgotten, or the pattern would be drawn out for ever.
    let reachOut = 2f/1024f;
    let dl = textureSampleLevel(uDrift_image, uDrift_sampler, from - vec2(reachOut, 0f), 0f).xy;
    let dr = textureSampleLevel(uDrift_image, uDrift_sampler, from + vec2(reachOut, 0f), 0f).xy;
    let dd = textureSampleLevel(uDrift_image, uDrift_sampler, from - vec2(0f, reachOut), 0f).xy;
    let du = textureSampleLevel(uDrift_image, uDrift_sampler, from + vec2(0f, reachOut), 0f).xy;
    drift = mix(drift, .25f*(dl + dr + dd + du) + carried*dt, 1f - exp(-dt*16f));
    drift *= exp(-dt*.6f);
    return White(state, drift);
}
