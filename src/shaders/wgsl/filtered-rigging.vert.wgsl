// Hand-maintained: perspective-correct screen-space quad for each rigging strand.
// Frozen GLSL: 5d56a38, filtered-rigging.vert.
struct gl_DefaultUniformBlock {
    uRigMastFrame: array<vec4<f32>, 3>,
    uRigMastBend: array<vec4<f32>, 3>,
    uRigFlexTransform: vec4<f32>,
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uViewport: vec2<f32>,
    uFocalPixels: f32,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @builtin(position) gl_Position: vec4<f32>,
    @location(0) @interpolate(flat) member: vec4<f32>,
    @location(1) @interpolate(flat) member_1: vec2<f32>,
    @location(2) @interpolate(flat) member_2: vec3<f32>,
    @location(3) @interpolate(flat) member_3: vec3<f32>,
    @location(4) member_4: vec3<f32>,
    @location(5) member_5: f32,
}

@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;

fn mastBend(index: i32, height: f32) -> vec2<f32> {
    let frame = unnamed.uRigMastFrame[index];
    let t = clamp((height - frame.y) * frame.z, 0f, 1f);
    return unnamed.uRigMastBend[index].xy * ((t * t) * (2f - t));
}

fn rigFlexOffset(z: f32, height: f32) -> vec2<f32> {
    let count = unnamed.uRigFlexTransform.w;
    if (count < 0.5f) { return vec2(0f); }
    if (count < 1.5f) { return mastBend(0i, height); }
    let frames = unnamed.uRigMastFrame;
    if (count < 2.5f || z < frames[1].x) {
        return mix(mastBend(0i, height), mastBend(1i, height), vec2(smoothstep(frames[0].x, frames[1].x, z)));
    }
    return mix(mastBend(1i, height), mastBend(2i, height), vec2(smoothstep(frames[1].x, frames[2].x, z)));
}

fn flexRigPoint(point: vec3<f32>) -> vec3<f32> {
    let transform = unnamed.uRigFlexTransform;
    if (transform.w < 0.5f) { return point; }
    let bend = rigFlexOffset(transform.x * point.z - transform.y * point.x + transform.z, point.y);
    let moved = point.xz + vec2(transform.x * bend.x - transform.y * bend.y, transform.y * bend.x + transform.x * bend.y);
    return vec3(moved.x, point.y, moved.y);
}

fn targetClip(p: vec4<f32>) -> vec4<f32> {
    // Target rows follow the GL screen-space line coordinates; device depth is zero-to-one.
    return vec4(p.x, -p.y, (p.z + p.w) * 0.5f, p.w);
}

@vertex
fn main(@location(0) aStart: vec4<f32>, @location(1) aEnd: vec4<f32>, @location(2) aFiberRun: vec4<f32>, @builtin(vertex_index) gl_VertexIndex: u32, @builtin(instance_index) gl_InstanceIndex: u32) -> VertexOutput {
    let start = (unnamed.uModel * vec4(flexRigPoint(aStart.xyz), 1f)).xyz;
    let finish = (unnamed.uModel * vec4(flexRigPoint(aEnd.xyz), 1f)).xyz;
    let startClip = unnamed.uVP * vec4(start, 1f);
    let endClip = unnamed.uVP * vec4(finish, 1f);
    var output: VertexOutput;
    // An end can pass behind the eye on deck. Trim the centreline before dividing by w.
    if (max(startClip.w, endClip.w) < 0.301f) {
        output.gl_Position = targetClip(vec4(2f, 2f, 2f, 1f));
        return output;
    }
    var tStart = 0f;
    var tEnd = 1f;
    if (startClip.w < 0.301f) { tStart = (0.301f - startClip.w) / (endClip.w - startClip.w); }
    if (endClip.w < 0.301f) { tEnd = (0.301f - startClip.w) / (endClip.w - startClip.w); }
    let c0 = mix(startClip, endClip, vec4(tStart));
    let c1 = mix(startClip, endClip, vec4(tEnd));
    let p0 = (c0.xy / vec2(c0.w) * 0.5f + vec2(0.5f)) * unnamed.uViewport;
    let p1 = (c1.xy / vec2(c1.w) * 0.5f + vec2(0.5f)) * unnamed.uViewport;
    let radii = (mix(vec2(aStart.w), vec2(aEnd.w), vec2(tStart, tEnd)) * unnamed.uFocalPixels) / vec2(c0.w, c1.w);

    // Match the original floating floor for the six-corner sequence, including large indices.
    let index = i32(gl_VertexIndex);
    let corner = index - i32(floor(f32(index) / 6f)) * 6i;
    let atEnd = corner == 2i || corner == 4i || corner == 5i;
    let side = select(1f, -1f, corner == 0i || corner == 3i || corner == 5i);
    let tangent = (p1 - p0) / vec2(max(length(p1 - p0), 0.001f));
    let normal = vec2(-tangent.y, tangent.x);
    // Room past the end for the round cap that closes the bend to the next span.
    let radius = select(radii.x, radii.y, atEnd);
    let reach = radius + 0.6f;
    let pad = (normal * side) * (radius + 1f) + tangent * select(-reach, reach, atEnd);
    let clip = select(c0, c1, vec4(atEnd));
    let position = targetClip(clip + vec4((pad * 2f / unnamed.uViewport) * clip.w, 0f, 0f));
    let t = select(tStart, tEnd, atEnd);
    let past = select(-reach, reach, atEnd) * (tEnd - tStart) / max(length(p1 - p0), 0.001f);
    let turns = (aFiberRun.w + (t + past) * length(finish - start)) / (10f * mix(aStart.w, aEnd.w, t));
    return VertexOutput(position, vec4(p0, p1), radii, normalize(finish - start), aFiberRun.xyz, mix(start, finish, vec3(t)), turns);
}
