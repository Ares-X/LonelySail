// Hand-maintained flying fish frag stage. Frozen GLSL ae4e5e3e5ea6 (5d56a38).
diagnostic(off, derivative_uniformity);
struct gl_DefaultUniformBlock {
    uEye: vec3<f32>,
    uSun: vec3<f32>,
    uDirect: vec3<f32>,
    uAmbient: vec3<f32>,
    uMoon: vec3<f32>,
    uMoonlight: vec3<f32>,
    uFog: vec3<f32>,
    uDensity: f32,
    uMirrorPass: f32,
    uTide: f32,
}

@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vP_1: vec3<f32>;
var<private> vN_1: vec3<f32>;
var<private> vFin_1: f32;
var<private> vC_1: vec3<f32>;
var<private> o: vec4<f32>;

// Shade from the actual viewing side, including mirrored views; fog is blended after the fin and body tones.
fn shadeFlyingFish() {
    var viewDirection: vec3<f32>;
    var normal: vec3<f32>;
    var edge: f32;
    var sun: f32;
    var glint: f32;
    var glintMoon: f32;
    var col: vec3<f32>;
    var haze: f32;
    var useBackside: bool;
    let isMirror = (unnamed.uMirrorPass>0.5f);
    useBackside = isMirror;
    if isMirror {
        useBackside = (vP_1.y<unnamed.uTide);
    }
    if useBackside {
        discard;
    }
    viewDirection = normalize((unnamed.uEye - vP_1));
    normal = normalize(vN_1);
    if (dot(normal, viewDirection)<0f) {
        normal = - (normal);
    }
    edge = ((1f - max(0f, dot(normal, viewDirection))) * (1f - max(0f, dot(normal, viewDirection))));
    sun = (max(0f, dot(normal, unnamed.uSun)) + ((0.25f * vFin_1) * max(0f, - (dot(normal, unnamed.uSun)))));
    glint = pow(max(0f, dot(normal, normalize((viewDirection + unnamed.uSun)))), mix(18f, 42f, vFin_1));
    glintMoon = pow(max(0f, dot(normal, normalize((viewDirection + unnamed.uMoon)))), 22f);
    col = (vC_1 * (((unnamed.uAmbient * (0.68f + (0.47f * edge))) + (unnamed.uDirect * (0.054f + (0.43f * sun)))) + (unnamed.uMoonlight * (0.14f + (0.6f * abs(dot(normal, unnamed.uMoon)))))));
    col = (col + ((unnamed.uDirect * ((0.08f + (0.37f * vFin_1)) * glint)) + ((unnamed.uMoonlight * 0.63f) * glintMoon)));
    haze = (1f - exp(( - (unnamed.uDensity) * length((vP_1 - unnamed.uEye)))));
    let foggedColor = mix(col, unnamed.uFog, vec3(haze));
    o = vec4<f32>(foggedColor.x, foggedColor.y, foggedColor.z, 1f);
    return;
}

@fragment 
fn main(@location(0) vP: vec3<f32>, @location(1) vN: vec3<f32>, @location(3) vFin: f32, @location(2) vC: vec3<f32>) -> @location(0) vec4<f32> {
    vP_1 = vP;
    vN_1 = vN;
    vFin_1 = vFin;
    vC_1 = vC;
    shadeFlyingFish();
    return o;
}
