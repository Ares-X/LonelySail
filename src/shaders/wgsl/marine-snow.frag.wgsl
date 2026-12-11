// Hand-maintained marine snow frag stage. Frozen GLSL e067a411376a (5d56a38).
diagnostic(off, derivative_uniformity);
var<private> vPointCoord_1: vec2<f32>;
var<private> o: vec4<f32>;
var<private> vLight_1: f32;

// Add a light disc without increasing water-column opacity.
fn shadeMarineSnow() {
    var pointOffset: vec2<f32>;
    pointOffset = ((vPointCoord_1 * 2f) - vec2(1f));
    let particleLight = ((vec3<f32>(0.32f, 0.43f, 0.25f) * vLight_1) * max(0f, (1f - dot(pointOffset, pointOffset))));
    o = vec4<f32>(particleLight.x, particleLight.y, particleLight.z, 0f);
    return;
}

@fragment 
fn main(@location(0) vPointCoord: vec2<f32>, @location(1) vLight: f32) -> @location(0) vec4<f32> {
    vPointCoord_1 = vPointCoord;
    vLight_1 = vLight;
    shadeMarineSnow();
    return o;
}
