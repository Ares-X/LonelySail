// Hand-maintained spray points: stage-local names and notes only.
// Frozen GLSL: 5d56a38, pts.vert. Keep the staged reads and branching order;
// the original minifier recognizes _eN loads and must ship the identical WGSL.
// Group 0 is reflected by the renderer; do not change its member names or sizes.
struct gl_DefaultUniformBlock {
    uPointPixel: vec2<f32>,
    uVP: mat4x4<f32>,
    uCamPos: vec3<f32>,
    uViewport: vec2<f32>,
    uPixH: f32,
    uWhaleImpact: vec4<f32>,
}

struct gl_PerVertex {
    @builtin(position) gl_Position: vec4<f32>,
    gl_PointSize: f32,
}

struct VertexOutput {
    @location(2) member: f32,
    @location(3) member_1: f32,
    @location(1) @interpolate(flat) member_2: f32,
    @location(5) @interpolate(flat) member_3: f32,
    @builtin(position) gl_Position: vec4<f32>,
    @location(4) member_4: vec3<f32>,
    @location(0) member_5: vec2<f32>,
}

var<private> vL: f32;
var<private> aP_1: vec4<f32>;
var<private> vBig: f32;
var<private> aS_1: f32;
var<private> vPhosphor: f32;
@group(0) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vSeed: f32;
var<private> gl_InstanceIndex_1: i32;
var<private> unnamed_1: gl_PerVertex = gl_PerVertex(vec4<f32>(0f, 0f, 0f, 1f), 1f);
var<private> vEllipse: vec3<f32>;
var<private> aVelocity_1: vec3<f32>;
var<private> pointSize: f32;
var<private> gl_VertexIndex_1: i32;
var<private> vPointCoord: vec2<f32>;

fn preparePoint() {
    var localParticleMode: f32;
    var localPhosphor: f32;
    var clipPosition: vec4<f32>;
    var d_eye: f32;
    var spriteDiameter: f32;
    var deltaClip: vec4<f32>;
    var velocity: vec2<f32>;
    var pixelMotion: f32;
    var localStretch: f32;
    var passesAffectsShape: bool;
    var passesLifeCheck: bool;
    var passesNearClip: bool;

    // Life and signed size choose round spray, the bow ligament, or a softer cluster.
    let _e53 = aP_1[3u];
    vL = _e53;
    let _e54 = aS_1;
    if (_e54 < 0f) {
        let _e56 = aS_1;
        localParticleMode = select(-1f, -2f, (_e56 < -0.17f));
    } else {
        let _e59 = aS_1;
        localParticleMode = step(0.3f, _e59);
    }
    let _e61 = localParticleMode;
    vBig = _e61;
    // Whale-impact phosphor decays with horizontal distance, impact age and height.
    let _e64 = unnamed.uWhaleImpact[3u];
    if (_e64 > 0f) {
        let _e68 = unnamed.uWhaleImpact[3u];
        let _e69 = aP_1;
        let _e72 = unnamed.uWhaleImpact;
        let _e81 = unnamed.uWhaleImpact[2u];
        let _e86 = aP_1[1u];
        localPhosphor = (((_e68 * (1f - smoothstep(4f, 10f, length((_e69.xz - _e72.xy))))) * (1f - smoothstep(1.3f, 3.3f, _e81))) * exp((-0.18f * max(_e86, 0f))));
    } else {
        localPhosphor = 0f;
    }
    let _e91 = localPhosphor;
    vPhosphor = _e91;
    // Keep the original ring slot as the random seed, even across a wrapped draw.
    let _e92 = gl_InstanceIndex_1;
    vSeed = fract((sin((f32(_e92) * 0.7231f)) * 3672.418f));
    let _e99 = unnamed.uVP;
    let _e100 = aP_1;
    let _e101 = _e100.xyz;
    clipPosition = (_e99 * vec4<f32>(_e101.x, _e101.y, _e101.z, 1f));
    let _e107 = clipPosition;
    unnamed_1.gl_Position = _e107;
    let _e109 = aP_1;
    let _e112 = unnamed.uCamPos;
    d_eye = length((_e109.xyz - _e112));
    let _e115 = aS_1;
    let _e118 = aP_1[3u];
    spriteDiameter = (abs(_e115) * (0.6f + (0.9f * (1f - _e118))));
    vEllipse = vec3<f32>(1f, 0f, 1f);
    // Only live bow or phosphorescent droplets in front of the near clip stretch.
    let _e123 = aS_1;
    let _e124 = (_e123 < 0f);
    passesAffectsShape = _e124;
    if !(_e124) {
        let _e126 = vPhosphor;
        passesAffectsShape = (_e126 > 0.002f);
    }
    let _e129 = passesAffectsShape;
    passesLifeCheck = _e129;
    if _e129 {
        let _e131 = aP_1[3u];
        passesLifeCheck = (_e131 > 0.001f);
    }
    let _e134 = passesLifeCheck;
    passesNearClip = _e134;
    if _e134 {
        let _e136 = clipPosition[3u];
        passesNearClip = (_e136 > 0.1f);
    }
    let _e139 = passesNearClip;
    if _e139 {
        // Change in projected pixel velocity includes the motion-induced change in clip w.
        let _e141 = unnamed.uVP;
        let _e142 = aVelocity_1;
        deltaClip = (_e141 * vec4<f32>(_e142.x, _e142.y, _e142.z, 0f));
        let _e148 = deltaClip;
        let _e151 = deltaClip[3u];
        let _e152 = clipPosition;
        let _e156 = clipPosition[3u];
        let _e161 = unnamed.uViewport;
        let _e164 = clipPosition[3u];
        velocity = (((_e148.xy - ((_e152.xy * _e151) / vec2(_e156))) * _e161) / vec2((2f * _e164)));
        let _e168 = velocity;
        pixelMotion = length(_e168);
        let _e170 = pixelMotion;
        if (_e170 > 0.01f) {
            let _e172 = velocity;
            let _e173 = pixelMotion;
            let _e175 = (_e172 / vec2(_e173));
            vEllipse[0u] = _e175.x;
            vEllipse[1u] = _e175.y;
        }
        let _e180 = vBig;
        if (_e180 < -1.5f) {
            localStretch = 1.36f;
        } else {
            let _e182 = pixelMotion;
            let _e185 = unnamed.uPixH;
            let _e186 = spriteDiameter;
            let _e188 = d_eye;
            localStretch = (1.35f + min(2f, ((_e182 * 0.012f) / max(1f, ((_e185 * _e186) / _e188)))));
        }
        let _e194 = localStretch;
        vEllipse[2u] = _e194;
        let _e196 = aS_1;
        if (_e196 < 0f) {
            let _e199 = vEllipse[2u];
            let _e200 = spriteDiameter;
            spriteDiameter = (_e200 * _e199);
        }
    }
    // Legacy point diameter in pixels. The quad wrapper applies the separate 1..511 clamp.
    let _e203 = unnamed.uPixH;
    let _e204 = spriteDiameter;
    let _e206 = d_eye;
    let _e211 = aP_1[3u];
    pointSize = (clamp(((_e203 * _e204) / max(_e206, 0.5f)), 1f, 90f) * step(0.001f, _e211));
    return;
}

fn expandPointQuad() {
    var corner: i32;
    var localCorner: i32;
    var cornerOffset: vec2<f32>;

    preparePoint();
    // Each point still draws six vertices: corners 0, 1, 2, 3, 2, 1.
    let _e18 = gl_VertexIndex_1;
    corner = (_e18 - (i32(floor((f32(_e18) / f32(6i)))) * 6i));
    let _e26 = corner;
    if (_e26 < 3i) {
        let _e28 = corner;
        localCorner = _e28;
    } else {
        let _e29 = corner;
        localCorner = (6i - _e29);
    }
    let _e31 = localCorner;
    corner = _e31;
    let _e32 = corner;
    let _e35 = corner;
    cornerOffset = ((vec2<f32>(f32((_e32 & 1i)), f32((_e35 >> bitcast<u32>(1i)))) * 2f) - vec2(1f));
    // Expand before testing clip coverage; a point centered outside x/y can still be visible.
    let _e43 = cornerOffset;
    let _e44 = pointSize;
    let _e48 = unnamed.uPointPixel;
    let _e52 = unnamed_1.gl_Position[3u];
    let _e55 = unnamed_1.gl_Position;
    let _e57 = (_e55.xy + (((_e43 * clamp(_e44, 1f, 511f)) * _e48) * _e52));
    unnamed_1.gl_Position[0u] = _e57.x;
    unnamed_1.gl_Position[1u] = _e57.y;
    // Point coordinates are y-down; the fragment stage retains its original local flip.
    let _e65 = cornerOffset[0u];
    let _e67 = cornerOffset[1u];
    vPointCoord = ((vec2<f32>(_e65, -(_e67)) * 0.5f) + vec2(0.5f));
    return;
}

@vertex 
fn main(@location(0) aP: vec4<f32>, @location(1) aS: f32, @builtin(instance_index) gl_InstanceIndex: u32, @location(2) aVelocity: vec3<f32>, @builtin(vertex_index) gl_VertexIndex: u32) -> VertexOutput {
    aP_1 = aP;
    aS_1 = aS;
    gl_InstanceIndex_1 = i32(gl_InstanceIndex);
    aVelocity_1 = aVelocity;
    gl_VertexIndex_1 = i32(gl_VertexIndex);
    expandPointQuad();
    // Translated offscreen Y and GL -w..w to WebGPU 0..w depth convention.
    let _e21 = unnamed_1.gl_Position.y;
    unnamed_1.gl_Position.y = -(_e21);
    unnamed_1.gl_Position.z = (unnamed_1.gl_Position.z + unnamed_1.gl_Position.w) * 0.5;
    let _e23 = vL;
    let _e24 = vBig;
    let _e25 = vPhosphor;
    let _e26 = vSeed;
    let _e27 = unnamed_1.gl_Position;
    let _e28 = vEllipse;
    let _e29 = vPointCoord;
    return VertexOutput(_e23, _e24, _e25, _e26, _e27, _e28, _e29);
}
