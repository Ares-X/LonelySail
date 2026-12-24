// What a boat carries ashore and what the tide leaves: a fly cut from an old sail, blankets, wicker and silvered timber.
// The vertex UV says which it is. Timber brings TIMBER plus the scan's board and the way across it, and metres along the grain;
// its colour is a history, as aboard: x what is left of the paint, y how far it is rubbed, z how new. Above ROUND the piece is a
// pole whose turn covers four boards.
const FLY = -30f;
const TIMBER = 100f;
const ROUND = 500f;
struct Worn {
    albedo: vec3f,
    rough: f32,
    // Light let through from behind.
    trans: f32,
    // Facing the eye, in view space.
    normal: vec3f,
}

fn agedHash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1f, 311.7f))) * 43758.547f); }
fn agedNoise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let s = f * f * (3f - 2f * f);
    return mix(mix(agedHash(i), agedHash(i + vec2f(1f, 0f)), s.x), mix(agedHash(i + vec2f(0f, 1f)), agedHash(i + vec2f(1f, 1f)), s.x), s.y);
}

//!include board-scan.wgsl
//!include aged-canvas.wgsl

// Tilt a view-space normal by the slope of a height in metres.
fn raised(n: vec3f, height: f32) -> vec3f {
    let px = dpdx(-vViewPosition_1);
    let py = dpdy(-vViewPosition_1);
    let a = cross(py, n);
    let b = cross(n, px);
    let det = dot(px, a);
    let slope = (a * dpdx(height) + b * dpdy(height)) * sign(det) / max(abs(det), 1e-8f);
    return normalize(n - slope / (1f + .8f * length(slope)));
}

fn wornTimber(uv: vec2f, n: vec3f, history: vec3f) -> Worn {
    let pole = uv.x >= ROUND;
    let across = uv.x - select(TIMBER, ROUND, pole);
    let wide = vec2f(1f / 1.9f, .84f * 78.769f / 1024f);
    let dx = dpdx(uv.yx) * wide;
    let dy = dpdy(uv.yx) * wide;
    let pixel = max(length(vec2f(dpdx(uv.y), dpdy(uv.y))), .1f * length(vec2f(dpdx(uv.x), dpdy(uv.x))));
    var band = floor(across);
    let f = fract(across);
    var scan = scanBoard(band, f, uv.y, dx, dy);
    if pole {
        // Four boards round the pole, each fading into the next, so no joint runs up it.
        let group = 4f * floor(across / 4f);
        let next = floor(across - group + .5f);
        let other = scanBoard(group + next - 4f * floor(next / 4f) + 57f, fract(across - group + .5f), uv.y + .83f, dx, dy);
        let share = smoothstep(.2f, .45f, abs(f - .5f));
        scan = BoardScan(mix(scan.colour, other.colour, share), mix(scan.rough, other.rough, share), mix(scan.bump, other.bump, share));
        band = group;
    }
    let kin = agedHash(vec2f(band, 3.7f));
    let light = dot(scan.colour, vec3f(.3f, .59f, .11f)) / .083f;
    let near = 1f - smoothstep(.0012f, .006f, pixel);
    let broad = agedNoise(vec2f(uv.y * 1.9f + 9f * kin, across * .9f + 5f * kin));
    let fibre = mix(.5f, agedNoise(vec2f(uv.y * 6f, across * 31f)), near);
    let silver = vec3f(.200f, .184f, .158f) * light;
    var wood = mix(scan.colour * 1.45f, silver, clamp(.86f - .8f * history.z + .5f * (broad - .5f), 0f, 1f));
    wood *= (.72f + .5f * kin) * (.80f + .4f * fibre);
    wood = mix(wood, vec3f(.33f, .262f, .178f) * (.5f + .5f * light), .7f * history.y * smoothstep(.2f, .7f, .5f * broad + .5f * history.y));
    // Flakes of boat paint keep to the low grain.
    let hold = .5f * agedNoise(vec2f(uv.y * 5f + 31f * kin, across * 2.7f)) + .5f * agedNoise(vec2f(uv.y * 23f, across * 13f + 17f * kin));
    let coat = smoothstep(-.04f, .04f, history.x - hold) * (1f - history.y);
    var albedo = mix(wood, vec3f(.066f, .102f, .098f) * (.6f + .5f * light), .86f * coat);
    // Drying checks open along the grain, widest in the middle.
    let reach = uv.y / .34f + 5f * kin;
    let place = agedHash(vec2f(floor(reach), floor(across) + .7f));
    let tip = max(0f, 1f - pow(abs(2f * fract(reach) - 1f) / (.5f + .5f * place), 2f));
    let line = .2f + .6f * agedHash(vec2f(floor(across) + .3f, floor(reach))) + .12f * (agedNoise(vec2f(uv.y * 9f, band)) - .5f);
    let gape = .024f * tip * step(.35f, place);
    let split = (1f - smoothstep(.4f * gape, gape + .012f, abs(f - line))) * smoothstep(.1f, .5f, tip) * step(.35f, place) * near;
    albedo *= 1f - .78f * split;
    // The scan's own relief along and across this board; the flakes and checks lie over it.
    let px = dpdx(-vViewPosition_1);
    let a = cross(dpdy(-vViewPosition_1), n);
    let b = cross(n, px);
    let turn = sign(dot(px, a));
    let gu = (a * dx.x + b * dy.x) * turn;
    let gv = (a * dx.y + b * dy.y) * turn;
    let grain = normalize(n * max(scan.bump.z, .2f) + .9f * near * (gu * scan.bump.x * inverseSqrt(max(dot(gu, gu), 1e-16f)) - gv * scan.bump.y * inverseSqrt(max(dot(gv, gv), 1e-16f))));
    return Worn(albedo, mix(.82f, .62f, history.y), 0f, raised(grain, (.0009f * coat - .0016f * split) * near));
}

fn wornFly(uv: vec2f, n: vec3f, soil: vec3f) -> Worn {
    let sheet = agedCanvas(vec2f(uv.x - FLY, uv.y), vec2f(3.9f, 3.3f), vec3f(.52f, .468f, .388f));
    return Worn(sheet.albedo * soil, .97f, sheet.trans, raised(n, sheet.relief));
}

// Blanket wool, and the split willow of a creel: over two, under two.
fn wornWeave(uv: vec2f, n: vec3f, colour: vec3f) -> Worn {
    let m = vec2f(uv.x + 35f, uv.y);
    let pixel = max(length(dpdx(m)), length(dpdy(m)));
    if (uv.x < -36.5f) {
        let cell = vec2f((m.x + 3f) / .034f, m.y / .013f);
        let row = floor(cell.y);
        let over = .5f + .5f * sin(3.1416f * (cell.x + row));
        let strand = 1f - pow(abs(2f * fract(cell.y) - 1f), 3f);
        let kin = agedHash(vec2f(row, floor(.5f * (cell.x + row))));
        let shade = strand * (.35f + .65f * over);
        return Worn(colour * (.55f + .5f * kin) * (.22f + .95f * shade), .8f, 0f, raised(n, .0035f * shade * (1f - smoothstep(.002f, .012f, pixel))));
    }
    let near = 1f - smoothstep(.0012f, .006f, pixel);
    let nap = agedNoise(m * vec2f(210f, 90f)) * .6f + agedNoise(m * vec2f(61f, 47f)) * .4f;
    let yarn = .5f + .25f * (sin(m.x * 1450f) + sin(m.y * 1180f + 2f * sin(m.x * 725f)));
    let worn = agedNoise(m * 3.1f + 5f) * .6f + agedNoise(m * 9.7f) * .4f;
    let albedo = colour * (.72f + .36f * worn) * (1f + near * (.5f * (nap - .5f) + .22f * (yarn - .5f)));
    return Worn(albedo, 1f, 0f, raised(n, near * (.0009f * nap + .0005f * yarn) + .004f * worn));
}
