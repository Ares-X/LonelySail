// Hand-maintained whale exhalation frag stage. Frozen GLSL 210d7b0f0d21 (5d56a38).
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uTint: vec3<f32>,
}

var<private> vPointCoord_1: vec2<f32>;
var<private> vPhase_1: f32;
var<private> vAlpha_1: f32;
var<private> o: vec4<f32>;
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;

// Premultiply the plume tint by the soft, curling edge opacity.
fn shadeWhaleSpray() {
    var pointOffset: vec2<f32>;
    var radial: f32;
    var curl: f32;
    var eddy: f32;
    var plumeAlpha: f32;
    pointOffset = ((vPointCoord_1 * 2f) - vec2(1f));
    radial = dot(pointOffset, pointOffset);
    curl = sin((((5.2f * pointOffset[1u]) + vPhase_1) + (1.1f * sin(((5f * pointOffset[0u]) - vPhase_1)))));
    eddy = (0.76f + ((0.24f * curl) * sin(((6.5f * pointOffset[0u]) + (0.7f * vPhase_1)))));
    plumeAlpha = (((vAlpha_1 * exp(( - 2.1f * radial))) * eddy) * (1f - smoothstep(0.5f, 1f, radial)));
    let premultipliedTint = (unnamed.uTint * plumeAlpha);
    o = vec4<f32>(premultipliedTint.x, premultipliedTint.y, premultipliedTint.z, plumeAlpha);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(2) vPhase: f32, @location(1) vAlpha: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vPhase_1 = vPhase;
    vAlpha_1 = vAlpha;
    shadeWhaleSpray();
    return o;
}
