diagnostic(off, derivative_uniformity);
// Camp furniture, ground cover and pine roots share this two-sided lighting.
//!include pine-bark.wgsl
// The vertex UV says what a surface is: end grain above 5, log bark above 1.5, charcoal below this, and between them the old
// timber and cloth of camp-wear.wgsl. The living trees carry their plan metres in it instead.
const COAL_UV = -40f;
// A fish over the embers, from silver skin through gold to char, at the same steps as Galley.skin. `at` runs across
// the flanks (+1 went to the fire first) and along the body, tail to snout. Three cuts score each flank.
fn roasted(skin: vec3<f32>, at: vec2<f32>, roast: vec4<f32>) -> vec3<f32> {
    let flank = smoothstep(.5f,.85f,abs(at.x));
    let blister = barkGrain(vec2(at.x*5f+9f,at.y*37f));
    let done = mix(roast.y,roast.x,smoothstep(-.3f,.3f,at.x))*(.82f+.36f*blister);
    let scale = .5f+.5f*sin(at.y*330f+3.1f*sin(at.x*21f));
    let wet = skin*mix(.62f,.4f,flank)*(.8f+.28f*scale*blister);
    var colour = mix(wet,skin*vec3(.2f,.14f,.07f)+vec3(.185f,.092f,.026f),smoothstep(.22f,.95f,done)*.94f);
    colour = mix(colour,vec3(.06f,.024f,.009f),smoothstep(.95f,1.5f,done));
    colour = mix(colour,vec3(.011f,.009f,.008f),smoothstep(1.42f,1.8f,done));
    let wire = abs(fract(at.y/roast.z)-.5f);
    colour *= 1f-.7f*(1f-smoothstep(.09f,.2f,wire))*flank*smoothstep(.3f,.8f,done);
    // The cover of the gill, and the cuts opening on paler flesh as the skin draws back.
    colour *= 1f-.6f*(1f-smoothstep(.002f,.009f,abs(at.y-.3f+.05f*at.x*at.x)));
    let cut = abs(fract((at.y+.055f*abs(at.x)+.235f)/.13f)-.5f)*.13f;
    let scored = flank*step(-.19f,at.y)*step(at.y,.2f);
    let open = .0035f+.0085f*smoothstep(.15f,.9f,done);
    let flesh = mix(vec3(.2f,.1f,.085f),vec3(.4f,.29f,.17f),smoothstep(.2f,.8f,done))*(1f-.85f*smoothstep(1.2f,1.7f,done));
    colour = mix(colour,colour*.34f,scored*(1f-smoothstep(open,open+.007f,cut)));
    return mix(colour,flesh,scored*(1f-smoothstep(open*.55f,open,cut)));
}
// Charcoal, by metres from the hearth: its fine crust, the unevenness of its skin, and how far a place is from a crack.
fn charGrit(at: vec3<f32>) -> f32 { return barkGrain(at.xz*190f+at.y*vec2(83f,131f)); }
fn charWarp(at: vec3<f32>) -> f32 { return barkGrain(at.xz*47f+at.y*vec2(29f,-41f)); }
fn charSeam(at: vec3<f32>, warp: f32) -> f32 { return abs(barkGrain(at.xz*vec2(43f,31f)+at.y*vec2(37f,-23f)+.9f*warp+17f)-.5f); }
struct DirectionalLight {
    direction: vec3<f32>,
    color: vec3<f32>,
}

struct IncidentLight {
    color: vec3<f32>,
    direction: vec3<f32>,
    visible: bool,
}

struct PointLight {
    position: vec3<f32>,
    color: vec3<f32>,
    distance: f32,
    decay: f32,
}

struct HemisphereLight {
    horizonBias: vec3<f32>,
    skyColor: vec3<f32>,
    groundColor: vec3<f32>,
}

struct PhysicalMaterial {
    diffuseColor: vec3<f32>,
    diffuseContribution: vec3<f32>,
    specularColor: vec3<f32>,
    specularColorBlended: vec3<f32>,
    roughness: f32,
    metalness: f32,
    specularF90_: f32,
    dispersion: f32,
    dfg: vec2<f32>,
    multiScatteringCompensation: vec3<f32>,
}

struct ReflectedLight {
    directDiffuse: vec3<f32>,
    directSpecular: vec3<f32>,
    indirectDiffuse: vec3<f32>,
    indirectSpecular: vec3<f32>,
}

struct gl_DefaultUniformBlock {
    viewMatrix: mat4x4<f32>,
    cameraPosition: vec3<f32>,
    isOrthographic: u32,
    diffuse: vec3<f32>,
    emissive: vec3<f32>,
    roughness: f32,
    metalness: f32,
    opacity: f32,
    sceneStorage: f32,
    sceneWet: f32,
    sceneFog: f32,
    sceneFogColor: vec3<f32>,
    uHandLamp: vec4<f32>,
    uCoals: vec4<f32>,
    uRoast: vec4<f32>,
    sceneSkyScale: f32,
    sceneSkyReady: f32,
    uSceneSunDir: vec3<f32>,
    uSceneMoonDir: vec3<f32>,
    uCloudBase: f32,
    receiveShadow: u32,
    ambientLightColor: vec3<f32>,
    directionalLights: array<DirectionalLight, 2>,
    pointLights: array<PointLight, 1>,
    uHearth: vec4<f32>,
    uHearthAxes: vec4<f32>,
    uRim: array<vec4<f32>, 16>,
    uScreens: array<vec4<f32>, 6>,
    hemisphereLights: array<HemisphereLight, 1>,
    uCanvasAir: vec3<f32>,
}

var<private> clearcoatSpecularDirect: vec3<f32>;
var<private> clearcoatSpecularIndirect: vec3<f32>;
var<private> sheenSpecularDirect: vec3<f32>;
var<private> sheenSpecularIndirect: vec3<f32>;
@group(1) @binding(2) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(1) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
var<private> vColor_1: vec4<f32>;
var<private> campMetres_1: vec2<f32>;
var<private> vNormal_1: vec3<f32>;
var<private> vSceneWorld_1: vec3<f32>;
var<private> vViewPosition_1: vec3<f32>;
@group(1) @binding(4) 
var dfgLUT_sampler: sampler;
@group(1) @binding(3) 
var dfgLUT_image: texture_2d<f32>;
@group(1) @binding(6) 
var uWood_sampler: sampler;
@group(1) @binding(5) 
var uWood_image: texture_2d_array<f32>;
var<private> pc_fragColor: vec4<f32>;
var<private> vSceneNormal_1: vec3<f32>;

fn computeMultiscattering_u0028_vf2_u003b_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b(fab: vec2<f32>, specularColor: vec3<f32>, specularF90_: f32, singleScatter: ptr<function, vec3<f32>>, multiScatter: ptr<function, vec3<f32>>) {
    var Fr: vec3<f32>;
    var FssEss: vec3<f32>;
    var Ess: f32;
    var Ems: f32;
    var Favg: vec3<f32>;
    var Fms: vec3<f32>;

    Fr = specularColor;
    let _e13 = Fr;
    FssEss = ((_e13 * fab.x) + vec3((specularF90_ * fab.y)));
    Ess = (fab.x + fab.y);
    let _e23 = Ess;
    Ems = (1f - _e23);
    let _e25 = Fr;
    let _e26 = Fr;
    Favg = (_e25 + ((vec3(1f) - _e26) * 0.047619f));
    let _e31 = FssEss;
    let _e32 = Favg;
    let _e34 = Ems;
    let _e35 = Favg;
    Fms = ((_e31 * _e32) / (vec3(1f) - (_e35 * _e34)));
    let _e40 = FssEss;
    let _e41 = (*singleScatter);
    (*singleScatter) = (_e41 + _e40);
    let _e43 = Fms;
    let _e44 = Ems;
    let _e46 = (*multiScatter);
    (*multiScatter) = (_e46 + (_e43 * _e44));
    return;
}

fn RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(radiance: vec3<f32>, irradiance: vec3<f32>, clearcoatRadiance: vec3<f32>, geometryPosition: vec3<f32>, geometryNormal: vec3<f32>, geometryViewDir: vec3<f32>, geometryClearcoatNormal: vec3<f32>, material: PhysicalMaterial, reflectedLight: ptr<function, ReflectedLight>) {
    var singleScatteringDielectric: vec3<f32>;
    var multiScatteringDielectric: vec3<f32>;
    var singleScatteringMetallic: vec3<f32>;
    var multiScatteringMetallic: vec3<f32>;
    var param: vec3<f32>;
    var param_1: vec3<f32>;
    var param_2: vec3<f32>;
    var param_3: vec3<f32>;
    var singleScattering: vec3<f32>;
    var multiScattering: vec3<f32>;
    var totalScatteringDielectric: vec3<f32>;
    var diffuse: vec3<f32>;
    var cosineWeightedIrradiance: vec3<f32>;
    var indirectSpecular: vec3<f32>;
    var indirectDiffuse: vec3<f32>;

    singleScatteringDielectric = vec3<f32>(0f, 0f, 0f);
    multiScatteringDielectric = vec3<f32>(0f, 0f, 0f);
    singleScatteringMetallic = vec3<f32>(0f, 0f, 0f);
    multiScatteringMetallic = vec3<f32>(0f, 0f, 0f);
    let _e25 = singleScatteringDielectric;
    param = _e25;
    let _e26 = multiScatteringDielectric;
    param_1 = _e26;
    computeMultiscattering_u0028_vf2_u003b_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b(material.dfg, material.specularColor, material.specularF90_, (&param), (&param_1));
    let _e27 = param;
    singleScatteringDielectric = _e27;
    let _e28 = param_1;
    multiScatteringDielectric = _e28;
    let _e32 = singleScatteringMetallic;
    param_2 = _e32;
    let _e33 = multiScatteringMetallic;
    param_3 = _e33;
    computeMultiscattering_u0028_vf2_u003b_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b(material.dfg, material.diffuseColor, material.specularF90_, (&param_2), (&param_3));
    let _e34 = param_2;
    singleScatteringMetallic = _e34;
    let _e35 = param_3;
    multiScatteringMetallic = _e35;
    let _e36 = singleScatteringDielectric;
    let _e37 = singleScatteringMetallic;
    singleScattering = mix(_e36, _e37, vec3(material.metalness));
    let _e41 = multiScatteringDielectric;
    let _e42 = multiScatteringMetallic;
    multiScattering = mix(_e41, _e42, vec3(material.metalness));
    let _e46 = singleScatteringDielectric;
    let _e47 = multiScatteringDielectric;
    totalScatteringDielectric = (_e46 + _e47);
    let _e50 = totalScatteringDielectric;
    diffuse = (material.diffuseContribution * (vec3(1f) - _e50));
    cosineWeightedIrradiance = (irradiance * 0.31830987f);
    let _e55 = singleScattering;
    indirectSpecular = (radiance * _e55);
    let _e57 = multiScattering;
    let _e58 = cosineWeightedIrradiance;
    let _e60 = indirectSpecular;
    indirectSpecular = (_e60 + (_e57 * _e58));
    let _e62 = diffuse;
    let _e63 = cosineWeightedIrradiance;
    indirectDiffuse = (_e62 * _e63);
    let _e65 = indirectSpecular;
    let _e67 = (*reflectedLight).indirectSpecular;
    (*reflectedLight).indirectSpecular = (_e67 + _e65);
    let _e70 = indirectDiffuse;
    let _e72 = (*reflectedLight).indirectDiffuse;
    (*reflectedLight).indirectDiffuse = (_e72 + _e70);
    return;
}

fn BRDF_Lambert_u0028_vf3_u003b(diffuseColor: vec3<f32>) -> vec3<f32> {
    return (diffuseColor * 0.31830987f);
}

fn RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(irradiance_1: vec3<f32>, geometryPosition_1: vec3<f32>, geometryNormal_1: vec3<f32>, geometryViewDir_1: vec3<f32>, geometryClearcoatNormal_1: vec3<f32>, material_1: PhysicalMaterial, reflectedLight_1: ptr<function, ReflectedLight>) {
    var singleScattering_1: vec3<f32>;
    var multiScattering_1: vec3<f32>;
    var param_4: vec3<f32>;
    var param_5: vec3<f32>;
    var diffuse_1: vec3<f32>;

    singleScattering_1 = vec3<f32>(0f, 0f, 0f);
    multiScattering_1 = vec3<f32>(0f, 0f, 0f);
    let _e13 = singleScattering_1;
    param_4 = _e13;
    let _e14 = multiScattering_1;
    param_5 = _e14;
    computeMultiscattering_u0028_vf2_u003b_vf3_u003b_f1_u003b_vf3_u003b_vf3_u003b(material_1.dfg, material_1.specularColor, material_1.specularF90_, (&param_4), (&param_5));
    let _e15 = param_4;
    singleScattering_1 = _e15;
    let _e16 = param_5;
    multiScattering_1 = _e16;
    let _e18 = BRDF_Lambert_u0028_vf3_u003b(material_1.diffuseContribution);
    let _e20 = singleScattering_1;
    let _e23 = multiScattering_1;
    diffuse_1 = ((irradiance_1 * _e18) * ((vec3(1f) - _e20) - _e23));
    let _e26 = diffuse_1;
    let _e28 = (*reflectedLight_1).indirectDiffuse;
    (*reflectedLight_1).indirectDiffuse = (_e28 + _e26);
    return;
}

fn skyRadianceAt_u0028_vf2_u003b_f1_u003b(uv: ptr<function, vec2<f32>>, lod: ptr<function, f32>) -> vec3<f32> {
    let _e4 = (*uv);
    let _e5 = (*lod);
    let _e6 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e4, _e5);
    return _e6.xyz;
}

fn skyProbeUV_u0028_vf3_u003b(d: ptr<function, vec3<f32>>) -> vec2<f32> {
    var az: f32;
    var local: f32;

    let _e12 = (*d);
    let _e14 = (*d);
    if (dot(_e12.xz, _e14.xz) > 0.00000001f) {
        let _e19 = (*d).x;
        let _e21 = (*d).z;
        local = atan2(_e19, _e21);
    } else {
        local = 0f;
    }
    let _e23 = local;
    az = _e23;
    let _e24 = az;
    let _e28 = (*d).y;
    return vec2<f32>(((_e24 / 6.2831855f) + 0.5f), (asin(clamp(_e28, 0f, 1f)) / 1.5707963f));
}

fn transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b(dir: ptr<function, vec3<f32>>, viewMatrix: ptr<function, mat4x4<f32>>) -> vec3<f32> {
    let _e3 = (*dir);
    let _e8 = (*viewMatrix);
    return normalize((vec4<f32>(_e3.x, _e3.y, _e3.z, 0f) * _e8).xyz);
}

//!include prop-sky.wgsl

fn getAmbientLightIrradiance_u0028_vf3_u003b(ambientLightColor: vec3<f32>) -> vec3<f32> {
    var irradiance_3: vec3<f32>;

    irradiance_3 = ambientLightColor;
    let _e2 = irradiance_3;
    return _e2;
}

fn getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(directionalLight: DirectionalLight, light: ptr<function, IncidentLight>) {
    (*light).color = directionalLight.color;
    (*light).direction = directionalLight.direction;
    (*light).visible = true;
    return;
}

fn F_Schlick_u0028_vf3_u003b_f1_u003b_f1_u003b(f0_: vec3<f32>, f90_: f32, dotVH: f32) -> vec3<f32> {
    var fresnel: f32;

    fresnel = exp2((((-5.55473f * dotVH) - 6.98316f) * dotVH));
    let _e11 = fresnel;
    let _e14 = fresnel;
    return ((f0_ * (1f - _e11)) + vec3((f90_ * _e14)));
}

fn pow2_u0028_f1_u003b(x: f32) -> f32 {
    return (x * x);
}

fn D_GGX_u0028_f1_u003b_f1_u003b(alpha: f32, dotNH: f32) -> f32 {
    var a2_: f32;
    var denom: f32;

    let _e6 = pow2_u0028_f1_u003b(alpha);
    a2_ = _e6;
    let _e7 = pow2_u0028_f1_u003b(dotNH);
    let _e8 = a2_;
    denom = ((_e7 * (_e8 - 1f)) + 1f);
    let _e12 = a2_;
    let _e14 = denom;
    let _e15 = pow2_u0028_f1_u003b(_e14);
    return ((0.31830987f * _e12) / _e15);
}

fn V_GGX_SmithCorrelated_u0028_f1_u003b_f1_u003b_f1_u003b(alpha_1: f32, dotNL_1: f32, dotNV: f32) -> f32 {
    var a2_1: f32;
    var gv: f32;
    var gl: f32;

    let _e9 = pow2_u0028_f1_u003b(alpha_1);
    a2_1 = _e9;
    let _e10 = a2_1;
    let _e11 = a2_1;
    let _e13 = pow2_u0028_f1_u003b(dotNV);
    gv = (dotNL_1 * sqrt((_e10 + ((1f - _e11) * _e13))));
    let _e18 = a2_1;
    let _e19 = a2_1;
    let _e21 = pow2_u0028_f1_u003b(dotNL_1);
    gl = (dotNV * sqrt((_e18 + ((1f - _e19) * _e21))));
    let _e26 = gv;
    let _e27 = gl;
    return (0.5f / max((_e26 + _e27), 0.000001f));
}

fn BRDF_GGX_u0028_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b(lightDir: vec3<f32>, viewDir: vec3<f32>, normal_1: vec3<f32>, material_2: PhysicalMaterial) -> vec3<f32> {
    var f0_1: vec3<f32>;
    var f90_1: f32;
    var roughness: f32;
    var alpha_2: f32;
    var halfDir: vec3<f32>;
    var dotNL_2: f32;
    var dotNV_1: f32;
    var dotNH_1: f32;
    var dotVH_1: f32;
    var F: vec3<f32>;
    var V: f32;
    var D: f32;

    f0_1 = material_2.specularColorBlended;
    f90_1 = material_2.specularF90_;
    roughness = max(material_2.roughness, 0.045f);
    let _e23 = roughness;
    let _e24 = pow2_u0028_f1_u003b(_e23);
    alpha_2 = _e24;
    halfDir = normalize((lightDir + viewDir));
    dotNL_2 = clamp(dot(normal_1, lightDir), 0f, 1f);
    dotNV_1 = clamp(dot(normal_1, viewDir), 0f, 1f);
    let _e31 = halfDir;
    dotNH_1 = clamp(dot(normal_1, _e31), 0f, 1f);
    let _e34 = halfDir;
    dotVH_1 = clamp(dot(viewDir, _e34), 0f, 1f);
    let _e37 = f0_1;
    let _e38 = f90_1;
    let _e39 = dotVH_1;
    let _e40 = F_Schlick_u0028_vf3_u003b_f1_u003b_f1_u003b(_e37, _e38, _e39);
    F = _e40;
    let _e41 = alpha_2;
    let _e42 = dotNL_2;
    let _e43 = dotNV_1;
    let _e44 = V_GGX_SmithCorrelated_u0028_f1_u003b_f1_u003b_f1_u003b(_e41, _e42, _e43);
    V = _e44;
    let _e45 = alpha_2;
    let _e46 = dotNH_1;
    let _e47 = D_GGX_u0028_f1_u003b_f1_u003b(_e45, _e46);
    D = _e47;
    let _e48 = F;
    let _e49 = V;
    let _e50 = D;
    return (_e48 * (_e49 * _e50));
}

fn RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(directLight: IncidentLight, geometryPosition_2: vec3<f32>, geometryNormal_2: vec3<f32>, geometryViewDir_2: vec3<f32>, geometryClearcoatNormal_2: vec3<f32>, material_3: PhysicalMaterial, reflectedLight_2: ptr<function, ReflectedLight>) {
    var dotNL_3: f32;
    var irradiance_4: vec3<f32>;
    var specularBRDF: vec3<f32>;
    var halfDir_1: vec3<f32>;
    var dotVH_2: f32;
    var F_1: vec3<f32>;
    var diffuseBRDF: vec3<f32>;

    dotNL_3 = clamp(dot(geometryNormal_2, directLight.direction), 0f, 1f);
    let _e17 = dotNL_3;
    irradiance_4 = (directLight.color * _e17);
    let _e21 = BRDF_GGX_u0028_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b(directLight.direction, geometryViewDir_2, geometryNormal_2, material_3);
    specularBRDF = _e21;
    let _e22 = irradiance_4;
    let _e23 = specularBRDF;
    let _e28 = (*reflectedLight_2).directSpecular;
    (*reflectedLight_2).directSpecular = (_e28 + ((_e22 * _e23) * material_3.multiScatteringCompensation));
    halfDir_1 = normalize((directLight.direction + geometryViewDir_2));
    let _e34 = halfDir_1;
    dotVH_2 = clamp(dot(geometryViewDir_2, _e34), 0f, 1f);
    let _e39 = dotVH_2;
    let _e40 = F_Schlick_u0028_vf3_u003b_f1_u003b_f1_u003b(material_3.specularColor, material_3.specularF90_, _e39);
    F_1 = _e40;
    let _e42 = BRDF_Lambert_u0028_vf3_u003b(material_3.diffuseContribution);
    diffuseBRDF = _e42;
    let _e43 = irradiance_4;
    let _e44 = diffuseBRDF;
    let _e46 = F_1;
    let _e51 = (*reflectedLight_2).directDiffuse;
    (*reflectedLight_2).directDiffuse = (_e51 + ((_e43 * _e44) * (vec3(1f) - _e46)));
    return;
}

fn pow4_u0028_f1_u003b(x_1: f32) -> f32 {
    var x2_: f32;

    x2_ = (x_1 * x_1);
    let _e3 = x2_;
    let _e4 = x2_;
    return (_e3 * _e4);
}

fn getDistanceAttenuation_u0028_f1_u003b_f1_u003b_f1_u003b(lightDistance: f32, cutoffDistance: f32, decayExponent: f32) -> f32 {
    var distanceFalloff: f32;

    distanceFalloff = (1f / max(pow(lightDistance, decayExponent), 0.01f));
    if (cutoffDistance > 0f) {
        let _e12 = pow4_u0028_f1_u003b((lightDistance / cutoffDistance));
        let _e15 = pow2_u0028_f1_u003b(clamp((1f - _e12), 0f, 1f));
        let _e16 = distanceFalloff;
        distanceFalloff = (_e16 * _e15);
    }
    let _e18 = distanceFalloff;
    return _e18;
}

fn getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(pointLight: PointLight, geometryPosition_3: vec3<f32>, light_1: ptr<function, IncidentLight>) {
    var lVector: vec3<f32>;
    var lightDistance_1: f32;

    lVector = (pointLight.position - geometryPosition_3);
    let _e8 = lVector;
    (*light_1).direction = normalize(_e8);
    let _e11 = lVector;
    lightDistance_1 = length(_e11);
    (*light_1).color = pointLight.color;
    let _e15 = lightDistance_1;
    let _e18 = getDistanceAttenuation_u0028_f1_u003b_f1_u003b_f1_u003b(_e15, pointLight.distance, pointLight.decay);
    let _e20 = (*light_1).color;
    (*light_1).color = (_e20 * _e18);
    let _e24 = (*light_1).color;
    (*light_1).visible = any((_e24 != vec3<f32>(0f, 0f, 0f)));
    return;
}

fn deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b(rel: ptr<function, vec3<f32>>, key: ptr<function, vec3<f32>>, lod_1: ptr<function, f32>) -> f32 {
    var reach: f32;
    var hit: vec3<f32>;
    var param_6: vec3<f32>;

    let _e13 = unnamed.uCloudBase;
    let _e15 = (*rel).y;
    let _e19 = (*key).y;
    reach = (max(0f, (_e13 - _e15)) / max(_e19, 0.032f));
    let _e22 = (*rel);
    let _e23 = (*key);
    let _e24 = reach;
    hit = (_e22 + (_e23 * _e24));
    let _e27 = hit;
    param_6 = normalize(_e27);
    let _e29 = skyProbeUV_u0028_vf3_u003b((&param_6));
    let _e30 = (*lod_1);
    let _e31 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e29, _e30);
    return _e31.w;
}

fn cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b(rel_1: ptr<function, vec3<f32>>, sun: ptr<function, vec3<f32>>, moon: ptr<function, vec3<f32>>, radiance_1: ptr<function, vec2<f32>>) -> vec2<f32> {
    var vis: vec2<f32>;
    var param_7: vec3<f32>;
    var param_8: vec3<f32>;
    var param_9: f32;
    var param_10: vec3<f32>;
    var param_11: vec3<f32>;
    var param_12: f32;

    vis = vec2<f32>(1f, 1f);
    let _e19 = (*radiance_1).x;
    if (_e19 > 0f) {
        let _e21 = (*rel_1);
        param_7 = _e21;
        let _e22 = (*sun);
        param_8 = _e22;
        param_9 = 1.6f;
        let _e23 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_7), (&param_8), (&param_9));
        vis.x = mix(0.14f, 1f, _e23);
    }
    let _e27 = (*radiance_1).y;
    if (_e27 > 0f) {
        let _e29 = (*rel_1);
        param_10 = _e29;
        let _e30 = (*moon);
        param_11 = _e30;
        param_12 = 1.6f;
        let _e31 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_10), (&param_11), (&param_12));
        vis.y = mix(0.14f, 1f, _e31);
    }
    let _e34 = vis;
    return _e34;
}

//!include fire-shade.wgsl
//!include hearth-bounce.wgsl
//!include camp-wear.wgsl
fn main_1() {
    var diffuseColor_1: vec4<f32>;
    var reflectedLight_3: ReflectedLight;
    var totalEmissiveRadiance: vec3<f32>;
    var footprint: f32;
    var q: vec2<f32>;
    var radius: f32;
    var ring: f32;
    var split: f32;
    var along: f32;
    var across: f32;
    var ridge: f32;
    var fine: f32;
    var strength: f32;
    var thread: vec2<f32>;
    var roughnessFactor: f32;
    var metalnessFactor: f32;
    var normal_2: vec3<f32>;
    var nonPerturbedNormal: vec3<f32>;
    var material_4: PhysicalMaterial;
    var dxy: vec3<f32>;
    var geometryRoughness: f32;
    var sceneBeam: vec2<f32>;
    var local_1: vec2<f32>;
    var param_13: vec3<f32>;
    var param_14: vec3<f32>;
    var param_15: vec3<f32>;
    var param_16: vec2<f32>;
    var geometryPosition_4: vec3<f32>;
    var geometryNormal_3: vec3<f32>;
    var geometryViewDir_3: vec3<f32>;
    var local_2: vec3<f32>;
    var geometryClearcoatNormal_3: vec3<f32>;
    var dotNVms: f32;
    var EssMs: f32;
    var pointLight_1: PointLight;
    var directLight_1: IncidentLight;
    var param_17: IncidentLight;
    var param_18: ReflectedLight;
    var directionalLight_1: DirectionalLight;
    var param_19: IncidentLight;
    var local_3: f32;
    var param_20: ReflectedLight;
    var param_21: IncidentLight;
    var local_4: f32;
    var param_22: ReflectedLight;
    var iblIrradiance: vec3<f32>;
    var irradiance_5: vec3<f32>;
    var radiance_2: vec3<f32>;
    var clearcoatRadiance_1: vec3<f32>;
    var skyRay: vec3<f32>;
    var param_23: vec3<f32>;
    var param_24: mat4x4<f32>;
    var param_25: vec3<f32>;
    var param_26: vec2<f32>;
    var param_27: f32;
    var param_28: ReflectedLight;
    var param_29: ReflectedLight;
    var totalDiffuse: vec3<f32>;
    var totalSpecular: vec3<f32>;
    var outgoingLight: vec3<f32>;

    clearcoatSpecularDirect = vec3<f32>(0f, 0f, 0f);
    clearcoatSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularDirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    let _e133 = unnamed.diffuse;
    let _e135 = unnamed.opacity;
    diffuseColor_1 = vec4<f32>(_e133.x, _e133.y, _e133.z, _e135);
    reflectedLight_3 = ReflectedLight(vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f));
    let _e141 = unnamed.emissive;
    totalEmissiveRadiance = _e141;
    let _e142 = vColor_1;
    let _e143 = diffuseColor_1;
    diffuseColor_1 = (_e143 * _e142);
    let _e145 = campMetres_1;
    let _e146 = dpdx(_e145);
    let _e148 = campMetres_1;
    let _e149 = dpdy(_e148);
    footprint = max(length(_e146), length(_e149));
    let _e153 = campMetres_1.x;
    let grown = vColor_1.a > 1.5f || vColor_1.a < .9f;
    let facing = normalize(vNormal_1) * select(-1f,1f,dot(vNormal_1,vViewPosition_1)>=0f);
    var worn = Worn(vec3f(-1f),0f,0f,facing);
    if (!grown && unnamed.uRoast.w <= 0f) {
        if (_e153 >= TIMBER) { worn = wornTimber(campMetres_1,facing,vColor_1.rgb); }
        else if (_e153 < -28.5f && _e153 > -31f) { worn = wornFly(campMetres_1,facing,vColor_1.rgb); }
        else if (_e153 < -31f && _e153 > COAL_UV) { worn = wornWeave(campMetres_1,facing,vColor_1.rgb); }
    }
    if (worn.albedo.x >= 0f) {
        diffuseColor_1 = vec4(worn.albedo,1f);
    } else if (unnamed.uRoast.w > 0f) {
        diffuseColor_1 = vec4(roasted(diffuseColor_1.rgb,campMetres_1,unnamed.uRoast),1f);
    } else if (vColor_1.a > 2.5f) {
        diffuseColor_1 *= pineBark(vec3(campMetres_1.x,vSceneWorld_1.y,campMetres_1.y));
    } else if (_e153 > 5f) {
        let _e156 = campMetres_1.x;
        let _e159 = campMetres_1.y;
        q = vec2<f32>((_e156 - 6f), _e159);
        let _e161 = q;
        radius = length((_e161 * vec2<f32>(1.06f, 0.91f)));
        let _e164 = radius;
        let _e167 = q.x;
        let _e170 = q.y;
        ring = (0.5f + (0.5f * sin(((_e164 * 151f) + (1.8f * sin(((_e167 * 24f) + (_e170 * 8f))))))));
        let _e180 = q.y;
        let _e182 = q.x;
        let _e185 = radius;
        split = abs(sin(((atan2(_e180, _e182) * 2.5f) + (3f * _e185))));
        let _e190 = ring;
        let _e193 = split;
        let _e197 = radius;
        let _e201 = diffuseColor_1;
        let _e203 = (_e201.xyz * ((0.82f + (0.26f * _e190)) - ((0.26f * (1f - smoothstep(0.015f, 0.09f, _e193))) * smoothstep(0.11f, 0.35f, _e197))));
        diffuseColor_1.x = _e203.x;
        diffuseColor_1.y = _e203.y;
        diffuseColor_1.z = _e203.z;
    } else {
        let _e211 = campMetres_1.x;
        if (_e211 > 1.5f && _e211 < 3.5f) {
            // Loose bark on dead wood: long fissures, and scales that have weathered grey.
            let at = campMetres_1*vec2(9f,13f);
            let scales = barkGrain(at*vec2(4.1f,2.2f)+7f);
            let fissure = barkGrain(at*vec2(2.3f,.62f)+.8f*scales);
            let plate = smoothstep(.02f,.20f,abs(fissure-.47f));
            let grey = barkGrain(at*vec2(.7f,.5f)+3f);
            diffuseColor_1 = vec4(mix(diffuseColor_1.rgb,vec3(.105f,.098f,.086f),.55f*grey*plate)*(.26f+.52f*plate+.36f*scales),1f);
        } else if (_e211 > 1.5f) {
            let _e214 = campMetres_1.y;
            along = _e214;
            let _e216 = campMetres_1.x;
            across = _e216;
            let _e217 = across;
            let _e219 = along;
            let _e221 = across;
            let _e227 = along;
            let _e229 = across;
            ridge = sin((((310f * _e217) + (1.4f * sin(((7.7f * _e219) + (32f * _e221))))) + (0.8f * sin(((21f * _e227) + (57f * _e229))))));
            let _e236 = across;
            let _e238 = along;
            let _e241 = ridge;
            fine = sin((((881f * _e236) + (5f * _e238)) + (2f * _e241)));
            let _e246 = campMetres_1.x;
            strength = select(0.35f, 0.17f, (_e246 > 3.5f));
            let _e249 = strength;
            let _e250 = ridge;
            let _e254 = fine;
            let _e256 = footprint;
            let _e261 = diffuseColor_1;
            let _e263 = (_e261.xyz * ((1f - (_e249 * smoothstep(0.16f, 1f, _e250))) + ((0.065f * _e254) * (1f - smoothstep(0.001f, 0.01f, _e256)))));
            diffuseColor_1.x = _e263.x;
            diffuseColor_1.y = _e263.y;
            diffuseColor_1.z = _e263.z;
        } else if (_e153 > COAL_UV) {
            let _e270 = campMetres_1;
            thread = sin((_e270 * vec2<f32>(748f, 691f)));
            let _e274 = thread.x;
            let _e277 = thread.y;
            let _e279 = footprint;
            let _e284 = diffuseColor_1;
            let _e286 = (_e284.xyz * (1f - (((0.045f * _e274) * _e277) * (1f - smoothstep(0.001f, 0.007f, _e279)))));
            diffuseColor_1.x = _e286.x;
            diffuseColor_1.y = _e286.y;
            diffuseColor_1.z = _e286.z;
        }
    }
    if (campMetres_1.x < COAL_UV && !grown) {
        let at = vSceneWorld_1-unnamed.uCoals.xyz;
        let warp = charWarp(at);
        diffuseColor_1 = vec4(diffuseColor_1.rgb*(.35f+.75f*warp+.6f*charGrit(at))*(.2f+.8f*smoothstep(.01f,.07f,charSeam(at,warp))),1f);
    }
    let _e294 = select(unnamed.roughness,worn.rough,worn.albedo.x >= 0f);
    roughnessFactor = _e294;
    let _e295 = roughnessFactor;
    let _e296 = roughnessFactor;
    let _e300 = unnamed.sceneWet;
    roughnessFactor = mix(_e295, max(0.18f, (_e296 * 0.58f)), _e300);
    let _e303 = unnamed.sceneWet;
    let _e306 = diffuseColor_1;
    let _e308 = (_e306.xyz * (1f - (0.25f * _e303)));
    diffuseColor_1.x = _e308.x;
    diffuseColor_1.y = _e308.y;
    diffuseColor_1.z = _e308.z;
    let _e316 = unnamed.metalness;
    metalnessFactor = _e316;
    // Two-sided leaves and cloth share this shader. Select the side facing
    // the eye in view space, independent of the backend's clip-space flip.
    normal_2 = worn.normal;
    let _e324 = normal_2;
    nonPerturbedNormal = _e324;
    let _e325 = diffuseColor_1;
    material_4.diffuseColor = _e325.xyz;
    let _e328 = diffuseColor_1;
    let _e330 = metalnessFactor;
    material_4.diffuseContribution = (_e328.xyz * (1f - _e330));
    let _e334 = metalnessFactor;
    material_4.metalness = _e334;
    let _e336 = nonPerturbedNormal;
    let _e337 = dpdx(_e336);
    let _e339 = nonPerturbedNormal;
    let _e340 = dpdy(_e339);
    dxy = max(abs(_e337), abs(_e340));
    let _e344 = dxy.x;
    let _e346 = dxy.y;
    let _e349 = dxy.z;
    geometryRoughness = max(max(_e344, _e346), _e349);
    let _e351 = roughnessFactor;
    material_4.roughness = max(_e351, 0.045f);
    let _e354 = geometryRoughness;
    let _e356 = material_4.roughness;
    material_4.roughness = (_e356 + _e354);
    let _e360 = material_4.roughness;
    material_4.roughness = min(_e360, 1f);
    material_4.specularColor = vec3<f32>(0.04f, 0.04f, 0.04f);
    let _e365 = material_4.specularColor;
    let _e366 = diffuseColor_1;
    let _e368 = metalnessFactor;
    material_4.specularColorBlended = mix(_e365, _e366.xyz, vec3(_e368));
    material_4.specularF90_ = 1f;
    let _e374 = unnamed.sceneSkyReady;
    if (_e374 > 0.5f) {
        let _e376 = vSceneWorld_1;
        let _e378 = unnamed.cameraPosition;
        param_13 = (_e376 - _e378);
        let _e381 = unnamed.uSceneSunDir;
        param_14 = _e381;
        let _e383 = unnamed.uSceneMoonDir;
        param_15 = _e383;
        param_16 = vec2<f32>(1f, 1f);
        let _e384 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_13), (&param_14), (&param_15), (&param_16));
        local_1 = _e384;
    } else {
        local_1 = vec2<f32>(1f, 1f);
    }
    let _e385 = local_1;
    sceneBeam = _e385;
    let _e386 = vViewPosition_1;
    geometryPosition_4 = -(_e386);
    let _e388 = normal_2;
    geometryNormal_3 = _e388;
    let _e390 = unnamed.isOrthographic;
    if (_e390 != 0u) {
        local_2 = vec3<f32>(0f, 0f, 1f);
    } else {
        let _e392 = vViewPosition_1;
        local_2 = normalize(_e392);
    }
    let _e394 = local_2;
    geometryViewDir_3 = _e394;
    geometryClearcoatNormal_3 = vec3<f32>(0f, 0f, 0f);
    let _e395 = geometryNormal_3;
    let _e396 = geometryViewDir_3;
    dotNVms = clamp(dot(_e395, _e396), 0f, 1f);
    let _e400 = material_4.roughness;
    let _e401 = dotNVms;
    let _e403 = textureSample(dfgLUT_image, dfgLUT_sampler, vec2<f32>(_e400, _e401));
    material_4.dfg = _e403.xy;
    let _e408 = material_4.dfg.x;
    let _e411 = material_4.dfg.y;
    EssMs = (_e408 + _e411);
    let _e414 = material_4.specularColorBlended;
    let _e415 = EssMs;
    material_4.multiScatteringCompensation = (vec3(1f) + (_e414 * ((1f / _e415) - 1f)));
    let _e424 = unnamed.pointLights[0i];
    pointLight_1.position = _e424.position;
    // The flames are a foot and more across. A point would burn out whatever lies right over them.
    let flameWay = _e424.position-geometryPosition_4;
    let flameWay2 = dot(flameWay,flameWay);
    pointLight_1.color = _e424.color * fireSeen(vSceneWorld_1) * flameWay2/(flameWay2+.09f);
    pointLight_1.distance = _e424.distance;
    pointLight_1.decay = _e424.decay;
    let _e433 = pointLight_1;
    let _e434 = geometryPosition_4;
    getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e433, _e434, (&param_17));
    let _e435 = param_17;
    directLight_1 = _e435;
    let _e436 = directLight_1;
    let _e437 = geometryPosition_4;
    let _e438 = geometryNormal_3;
    let _e439 = geometryViewDir_3;
    let _e440 = geometryClearcoatNormal_3;
    let _e441 = material_4;
    let _e442 = reflectedLight_3;
    param_18 = _e442;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e436, _e437, _e438, _e439, _e440, _e441, (&param_18));
    let _e443 = param_18;
    reflectedLight_3 = _e443;
    let _e446 = unnamed.directionalLights[0i];
    directionalLight_1.direction = _e446.direction;
    directionalLight_1.color = _e446.color;
    let _e451 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e451, (&param_19));
    let _e452 = param_19;
    directLight_1 = _e452;
    if true {
        let _e454 = sceneBeam.x;
        local_3 = _e454;
    } else {
        let _e456 = sceneBeam.y;
        local_3 = _e456;
    }
    let _e457 = local_3;
    let _e459 = directLight_1.color;
    directLight_1.color = (_e459 * _e457);
    let _e462 = directLight_1;
    let _e463 = geometryPosition_4;
    let _e464 = geometryNormal_3;
    let _e465 = geometryViewDir_3;
    let _e466 = geometryClearcoatNormal_3;
    let _e467 = material_4;
    let _e468 = reflectedLight_3;
    param_20 = _e468;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e462, _e463, _e464, _e465, _e466, _e467, (&param_20));
    let _e469 = param_20;
    reflectedLight_3 = _e469;
    let _e472 = unnamed.directionalLights[1i];
    directionalLight_1.direction = _e472.direction;
    directionalLight_1.color = _e472.color;
    let _e477 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e477, (&param_21));
    let _e478 = param_21;
    directLight_1 = _e478;
    if false {
        let _e480 = sceneBeam.x;
        local_4 = _e480;
    } else {
        let _e482 = sceneBeam.y;
        local_4 = _e482;
    }
    let _e483 = local_4;
    let _e485 = directLight_1.color;
    directLight_1.color = (_e485 * _e483);
    let _e488 = directLight_1;
    let _e489 = geometryPosition_4;
    let _e490 = geometryNormal_3;
    let _e491 = geometryViewDir_3;
    let _e492 = geometryClearcoatNormal_3;
    let _e493 = material_4;
    let _e494 = reflectedLight_3;
    param_22 = _e494;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e488, _e489, _e490, _e491, _e492, _e493, (&param_22));
    let _e495 = param_22;
    reflectedLight_3 = _e495;
    iblIrradiance = vec3<f32>(0f, 0f, 0f);
    let _e497 = unnamed.ambientLightColor;
    let _e498 = getAmbientLightIrradiance_u0028_vf3_u003b(_e497);
    irradiance_5 = _e498;
    let _e510 = propSkyIrradiance(geometryNormal_3);
    let _e511 = irradiance_5;
    irradiance_5 = (_e511 + _e510);
    radiance_2 = vec3<f32>(0f, 0f, 0f);
    clearcoatRadiance_1 = vec3<f32>(0f, 0f, 0f);
    let _e513 = geometryViewDir_3;
    let _e515 = geometryNormal_3;
    param_23 = reflect(-(_e513), _e515);
    let _e518 = unnamed.viewMatrix;
    param_24 = _e518;
    let _e519 = transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b((&param_23), (&param_24));
    skyRay = _e519;
    let _e521 = unnamed.sceneSkyReady;
    let _e522 = skyRay;
    param_25 = _e522;
    let _e523 = skyProbeUV_u0028_vf3_u003b((&param_25));
    let _e525 = material_4.roughness;
    param_26 = _e523;
    param_27 = mix(1.4f, 5f, sqrt(_e525));
    let _e528 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_26), (&param_27));
    let _e531 = skyRay.y;
    let _e535 = radiance_2;
    radiance_2 = (_e535 + ((_e528 * _e521) * mix(0.3f, 1f, smoothstep(-0.3f, 0.16f, _e531))));
    let _e537 = irradiance_5;
    let _e538 = geometryPosition_4;
    let _e539 = geometryNormal_3;
    let _e540 = geometryViewDir_3;
    let _e541 = geometryClearcoatNormal_3;
    let _e542 = material_4;
    let _e543 = reflectedLight_3;
    param_28 = _e543;
    RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e537, _e538, _e539, _e540, _e541, _e542, (&param_28));
    let _e544 = param_28;
    reflectedLight_3 = _e544;
    let _e545 = radiance_2;
    let _e546 = iblIrradiance;
    let _e547 = clearcoatRadiance_1;
    let _e548 = geometryPosition_4;
    let _e549 = geometryNormal_3;
    let _e550 = geometryViewDir_3;
    let _e551 = geometryClearcoatNormal_3;
    let _e552 = material_4;
    let _e553 = reflectedLight_3;
    param_29 = _e553;
    RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e545, _e546, _e547, _e548, _e549, _e550, _e551, _e552, (&param_29));
    let _e554 = param_29;
    reflectedLight_3 = _e554;
    let _e556 = reflectedLight_3.directDiffuse;
    let _e558 = reflectedLight_3.indirectDiffuse;
    totalDiffuse = (_e556 + _e558);
    let _e561 = reflectedLight_3.directSpecular;
    let _e563 = reflectedLight_3.indirectSpecular;
    totalSpecular = (_e561 + _e563);
    let _e565 = totalDiffuse;
    let _e566 = totalSpecular;
    let _e568 = totalEmissiveRadiance;
    outgoingLight = ((_e565 + _e566) + _e568);
    outgoingLight *= mix(.61f,1f,smoothstep(.5f,1f,vColor_1.a));
    // The fish on the grate has flames about it on every side and is lit evenly by them, most from below.
    if (unnamed.uRoast.w > 0f) {
        let down = -(vec4(normal_2,0f)*unnamed.viewMatrix).y;
        outgoingLight += diffuseColor_1.rgb*unnamed.pointLights[0].color*(1.7f+.7f*down);
    }
    // Sun, sky and firelight coming through old canvas from its other side.
    if (worn.trans > 0f) {
        let lamp=unnamed.pointLights[0];
        let d=lamp.position-geometryPosition_4;
        let r2=dot(d,d);
        let key=unnamed.directionalLights[0];
        let moon=unnamed.directionalLights[1];
        let through=key.color*sceneBeam.x*max(0f,-dot(key.direction,normal_2))+moon.color*sceneBeam.y*max(0f,-dot(moon.direction,normal_2))
            +lamp.color*max(0f,-dot(d,normal_2)*inverseSqrt(r2))/(.58f+r2)+unnamed.hemisphereLights[0].skyColor*.2f;
        outgoingLight+=diffuseColor_1.rgb*through*worn.trans*(1f-.5f*unnamed.sceneWet);
    }
    if (campMetres_1.x < COAL_UV && vColor_1.a < 2.5f && unnamed.uCoals.w > 0f) {
        let coal=unnamed.uCoals.w*(COAL_UV-campMetres_1.x);
        let at=vSceneWorld_1-unnamed.uCoals.xyz;
        // The skin of ash is thickest on top. Below and between the lumps they glow openly, under a crust that keeps breaking,
        // and on top the heat shows only where the charcoal has cracked across.
        let grit=charGrit(at);
        let warp=charWarp(at);
        let patch1=barkGrain(at.xz*93f+at.y*vec2(67f,-79f)+1.7f*warp);
        let seam=charSeam(at,warp);
        let crack=(1f-smoothstep(.006f,.055f,seam+.03f*grit))*smoothstep(.95f,.35f,campMetres_1.y);
        let bare=1f-smoothstep(.06f,.60f,campMetres_1.y+.34f*warp+.12f*grit);
        // The air that draws through the bed brightens it a patch at a time and lets it dim again.
        let t=unnamed.uCanvasAir.z;
        let draw=barkGrain(at.xz*5.5f+vec2(.31f*t,-.17f*t))+.45f*barkGrain(at.xz*17f+vec2(-.5f*t,.83f*t));
        let heat=coal*(.68f+.62f*draw)*max(bare*(.52f+.55f*patch1),.72f*crack);
        outgoingLight=outgoingLight*(1f-.5f*bare)+mix(vec3(.9f,.07f,.004f),vec3(1.9f,.42f,.05f),smoothstep(.35f,.95f,heat))*heat*heat;
    }
    // Only the billets inside the ring. Heat shows through splits running
    // with the grain; the same UVs also cover the unlit pile under the tarp.
    if (unnamed.uCoals.w > 0f && campMetres_1.x > 1.5f && vColor_1.a < 2.5f) {
        let p = vSceneWorld_1-unnamed.uCoals.xyz;
        let hot = unnamed.uCoals.w*(1f-smoothstep(.24f,.44f,length(p)));
        let chip = barkGrain(campMetres_1*vec2(33f,11f)+p.xy*6f);
        let grain = barkGrain(campMetres_1*vec2(17f,3f)+vec2(chip*.58f,p.z*5f));
        let crack = smoothstep(.46f,.81f,chip)*(1f-smoothstep(.02f,.1f,abs(grain-.47f)));
        let ember = hot*(.006f+.53f*crack);
        let char = min(1f,1.45f*hot)*(.89f+.09f*grain);
        outgoingLight = outgoingLight*(1f-char)+vec3(1f,.087f,.004f)*ember;
    }
    outgoingLight += hearthBounce(geometryPosition_4,normal_2,diffuseColor_1.rgb,fireSeen(vSceneWorld_1));
    diffuseColor_1.w = 1f;
    let _e571 = outgoingLight;
    let _e573 = diffuseColor_1.w;
    pc_fragColor = vec4<f32>(_e571.x, _e571.y, _e571.z, _e573);
    let _e578 = pc_fragColor;
    let _e581 = unnamed.sceneFogColor;
    let _e583 = unnamed.sceneFog;
    let _e585 = vViewPosition_1;
    let _e593 = unnamed.sceneStorage;
    let _e594 = (mix(_e578.xyz, _e581, vec3((1f - exp((-(_e583) * length(_e585)))))) * _e593);
    pc_fragColor.x = _e594.x;
    pc_fragColor.y = _e594.y;
    pc_fragColor.z = _e594.z;
    return;
}

@fragment 
fn main(@location(4) vColor: vec4<f32>, @location(1) campMetres: vec2<f32>, @location(5) vNormal: vec3<f32>, @location(2) vSceneWorld: vec3<f32>, @location(0) vViewPosition: vec3<f32>, @location(3) vSceneNormal: vec3<f32>) -> @location(0) vec4<f32> {
    vColor_1 = vColor;
    campMetres_1 = campMetres;
    vNormal_1 = vNormal;
    vSceneWorld_1 = vSceneWorld;
    vViewPosition_1 = vViewPosition;
    vSceneNormal_1 = vSceneNormal;
    main_1();
    let _e15 = pc_fragColor;
    return _e15;
}
