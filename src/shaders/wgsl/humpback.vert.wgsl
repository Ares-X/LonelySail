// A whale or a dolphin bent along the spine (src/wildlife/whale-body.js): 16 stations a metre apart, each a point of the
// midline and the pitch, bearing and roll of the body there.
struct gl_DefaultUniformBlock {
    uVP: mat4x4<f32>,
    uModel: mat4x4<f32>,
    uSpine: array<vec4<f32>, 32>,
    uFins: vec4<f32>, // port and starboard fin raised, both swept back, their length against the sculpt's
    uWhaleShape: vec2<f32>, // blue, gray. Both zero on the original humpback and the dolphin.
    uShoulder: vec3<f32>, // where the starboard fin leaves the flank
}
@group(0) @binding(0) var<uniform> unnamed: gl_DefaultUniformBlock;

struct Output {
    @location(0) world: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,
    @location(3) rest: vec3<f32>,
    @builtin(position) clip: vec4<f32>,
}

fn frame(pitch: f32, yaw: f32, roll: f32) -> mat3x3<f32> {
    let sp = sin(pitch); let cp = cos(pitch); let sh = sin(yaw); let ch = cos(yaw);
    let side = vec3(ch, 0f, -sh);
    let up = vec3(-sp*sh, cp, -sp*ch);
    return mat3x3<f32>(side*cos(roll)+up*sin(roll), up*cos(roll)-side*sin(roll), vec3(cp*sh, sp, cp*ch));
}

@vertex
fn main(@location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(2) uv: vec2<f32>, @location(3) fin: f32) -> Output {
    var at = p;
    var normal = n;
    let blue = unnamed.uWhaleShape.x;
    let gray = unnamed.uWhaleShape.y;
    if blue+gray > 0f {
        // Leave the blowhole at z=4.15. Ahead of it the blue has a broad, low rostrum, the gray a narrow arch.
        let face = smoothstep(3.1f, 6.5f, p.z);
        let snout = smoothstep(4.4f, 6.6f, p.z);
        let breadth = 1f+face*(.37f*blue-.38f*gray);
        let depth = 1f-.49f*blue*smoothstep(4.4f, 6.05f, p.z);
        at.x *= breadth;
        at.y = .13f+(at.y-.13f)*depth+snout*(.13f*blue+.25f*gray);
        at.z += .94f*snout*blue;
        // Smooth the humpback's tubercles into the low dome of the blue's upper jaw.
        let dome = normalize(vec3(p.x, (p.y-.13f)*1.55f, .22f+smoothstep(6.3f, 7f, p.z)));
        normal = normalize(mix(n, dome, .88f*blue*snout)/vec3(breadth, depth, 1f));

        // Set the sail into the line of the back. A blue keeps a little of it; a gray carries knuckles to the tail.
        let ridge = smoothstep(.42f, .14f, abs(p.x))*smoothstep(.3f, .65f, p.y)*smoothstep(-1.4f, -2.6f, p.z);
        let spine = 1.04f+.16f*(p.z+3f);
        let excess = max(p.y-spine, 0f);
        let knobs = .5f+.5f*cos((p.z+3.52f)*15f);
        let row = smoothstep(-6.15f, -4.8f, p.z)*smoothstep(-3.17f, -3.52f, p.z);
        at.y += ridge*(gray*(.02f+.115f*knobs)*row-(.65f*blue+.86f*gray)*excess);
    }
    if fin > 0f {
        // Each fin turns at the shoulder, more the farther out it is, so its root stays in the flank.
        let side = sign(p.x);
        let raised = side*select(unnamed.uFins.x, unnamed.uFins.y, p.x > 0f)*fin;
        let swept = side*unnamed.uFins.z*fin;
        let shoulder = unnamed.uShoulder*vec3(side, 1f, 1f);
        var q = (p-shoulder)*mix(1f, unnamed.uFins.w, fin);
        let turn = mat3x3<f32>(vec3(cos(swept), 0f, -sin(swept)), vec3(0f, 1f, 0f), vec3(sin(swept), 0f, cos(swept)))
                 * mat3x3<f32>(vec3(cos(raised), sin(raised), 0f), vec3(-sin(raised), cos(raised), 0f), vec3(0f, 0f, 1f));
        at = shoulder+turn*q;
        normal = turn*n;
    }
    let t = clamp(at.z+8f, 0f, 14.999f);
    let i = i32(t);
    let f = t-f32(i);
    let a = unnamed.uSpine[2*i]; let b = unnamed.uSpine[2*i+2];
    let turnA = unnamed.uSpine[2*i+1]; let turnB = unnamed.uSpine[2*i+3];
    let here = frame(mix(turnA.x, turnB.x, f), mix(turnA.y, turnB.y, f), mix(a.w, b.w, f));
    // The midline runs smoothly through the stations, along the body's direction at each.
    let ff = f*f; let fff = ff*f;
    let midline = a.xyz*(2f*fff-3f*ff+1f)+b.xyz*(3f*ff-2f*fff)
        + frame(turnA.x, turnA.y, 0f)[2]*(fff-2f*ff+f)+frame(turnB.x, turnB.y, 0f)[2]*(fff-ff);
    let bent = midline+here*vec3(at.xy, at.z+8f-t);
    let world = (unnamed.uModel*vec4(bent, 1f)).xyz;
    let clip = unnamed.uVP*vec4(world, 1f);
    return Output(world, (unnamed.uModel*vec4(here*normal, 0f)).xyz, uv, p,
                  vec4(clip.x, -clip.y, (clip.z+clip.w)*.5f, clip.w));
}
