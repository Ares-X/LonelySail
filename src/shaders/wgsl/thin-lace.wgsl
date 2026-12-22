// Lace: only the thickest walls of the bubble cells are left of a thin film.
// It never thins evenly: holes open in it, and its rim runs out in fingers.
fn thinLace(raft: vec4<f32>, second: vec4<f32>, web: f32, film: f32, footprint: f32) -> vec2<f32> {
    let level = min(1f, film*(.4f + 1.1f*second.w));
    let edge = mix(.74f, .17f, pow(level, .8f));
    let torn = web + .16f*(raft.z - .5f);
    let lace = smoothstep(edge, edge + .5f - .23f*level + min(.5f, 1.5f*footprint), torn)*smoothstep(.01f, .09f, level);
    // It ends in loose bubbles that the water shows through, not at a line.
    let loose = smoothstep(edge - .3f, edge + .16f, torn)*smoothstep(.01f, .3f, level)*(.16f + .6f*raft.z*raft.z + .3f*second.y);
    // What is left of it is a skin of single bubbles that the water shows through.
    return vec2(lace, max(lace*(.15f + .7f*level + .25f*web), .7f*loose));
}
