// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three" (frag, GLSL sha256 0db3c2b66f9d).
// glslang 16.6.0 → spirv-opt v2026.4 --split-combined-image-sampler → naga 30.0.2 --compact, by tools/webgpu/translate.cjs.
// Patches made by the script: function average renamed average_ (clashes with a GLSL ES 3.10 built-in); diagnostic(off, derivative_uniformity).
// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.
diagnostic(off, derivative_uniformity);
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
    direction: vec3<f32>,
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
    sceneSkyScale: f32,
    sceneSkyReady: f32,
    uSceneSunDir: vec3<f32>,
    uSceneMoonDir: vec3<f32>,
    uCloudBase: f32,
    receiveShadow: u32,
    ambientLightColor: vec3<f32>,
    directionalLights: array<DirectionalLight, 2>,
    pointLights: array<PointLight, 1>,
    hemisphereLights: array<HemisphereLight, 1>,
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
var<private> gl_FrontFacing_1: bool;
var<private> vNormal_1: vec3<f32>;
var<private> vSceneWorld_1: vec3<f32>;
var<private> vViewPosition_1: vec3<f32>;
@group(1) @binding(4) 
var dfgLUT_sampler: sampler;
@group(1) @binding(3) 
var dfgLUT_image: texture_2d<f32>;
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
        let _e19 = (*d)[0u];
        let _e21 = (*d)[2u];
        local = atan2(_e19, _e21);
    } else {
        local = 0f;
    }
    let _e23 = local;
    az = _e23;
    let _e24 = az;
    let _e28 = (*d)[1u];
    return vec2<f32>(((_e24 / 6.2831855f) + 0.5f), (asin(clamp(_e28, 0f, 1f)) / 1.5707963f));
}

fn transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b(dir: ptr<function, vec3<f32>>, viewMatrix: ptr<function, mat4x4<f32>>) -> vec3<f32> {
    let _e3 = (*dir);
    let _e8 = (*viewMatrix);
    return normalize((vec4<f32>(_e3.x, _e3.y, _e3.z, 0f) * _e8).xyz);
}

fn getHemisphereLightIrradiance_u0028_struct_u002d_HemisphereLight_u002d_vf3_u002d_vf3_u002d_vf31_u003b_vf3_u003b(hemiLight: HemisphereLight, normal: vec3<f32>) -> vec3<f32> {
    var dotNL: f32;
    var hemiDiffuseWeight: f32;
    var irradiance_2: vec3<f32>;

    dotNL = dot(normal, hemiLight.direction);
    let _e8 = dotNL;
    hemiDiffuseWeight = ((0.5f * _e8) + 0.5f);
    let _e13 = hemiDiffuseWeight;
    irradiance_2 = mix(hemiLight.groundColor, hemiLight.skyColor, vec3(_e13));
    let _e16 = irradiance_2;
    return _e16;
}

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
    let _e15 = (*rel)[1u];
    let _e19 = (*key)[1u];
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
    let _e19 = (*radiance_1)[0u];
    if (_e19 > 0f) {
        let _e21 = (*rel_1);
        param_7 = _e21;
        let _e22 = (*sun);
        param_8 = _e22;
        param_9 = 1.6f;
        let _e23 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_7), (&param_8), (&param_9));
        vis[0u] = mix(0.14f, 1f, _e23);
    }
    let _e27 = (*radiance_1)[1u];
    if (_e27 > 0f) {
        let _e29 = (*rel_1);
        param_10 = _e29;
        let _e30 = (*moon);
        param_11 = _e30;
        param_12 = 1.6f;
        let _e31 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_10), (&param_11), (&param_12));
        vis[1u] = mix(0.14f, 1f, _e31);
    }
    let _e34 = vis;
    return _e34;
}

fn main_1() {
    var diffuseColor_1: vec4<f32>;
    var reflectedLight_3: ReflectedLight;
    var totalEmissiveRadiance: vec3<f32>;
    var roughnessFactor: f32;
    var metalnessFactor: f32;
    var faceDirection: f32;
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
    var arg: HemisphereLight;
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
    let _e91 = unnamed.diffuse;
    let _e93 = unnamed.opacity;
    diffuseColor_1 = vec4<f32>(_e91.x, _e91.y, _e91.z, _e93);
    reflectedLight_3 = ReflectedLight(vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f));
    let _e99 = unnamed.emissive;
    totalEmissiveRadiance = _e99;
    let _e100 = vColor_1;
    let _e101 = diffuseColor_1;
    diffuseColor_1 = (_e101 * _e100);
    let _e104 = unnamed.roughness;
    roughnessFactor = _e104;
    let _e105 = roughnessFactor;
    let _e106 = roughnessFactor;
    let _e110 = unnamed.sceneWet;
    roughnessFactor = mix(_e105, max(0.18f, (_e106 * 0.58f)), _e110);
    let _e113 = unnamed.sceneWet;
    let _e116 = diffuseColor_1;
    let _e118 = (_e116.xyz * (1f - (0.25f * _e113)));
    diffuseColor_1[0u] = _e118.x;
    diffuseColor_1[1u] = _e118.y;
    diffuseColor_1[2u] = _e118.z;
    let _e126 = unnamed.metalness;
    metalnessFactor = _e126;
    let _e127 = gl_FrontFacing_1;
    faceDirection = select(-1f, 1f, _e127);
    let _e129 = vNormal_1;
    normal_2 = normalize(_e129);
    let _e131 = normal_2;
    nonPerturbedNormal = _e131;
    let _e132 = diffuseColor_1;
    material_4.diffuseColor = _e132.xyz;
    let _e135 = diffuseColor_1;
    let _e137 = metalnessFactor;
    material_4.diffuseContribution = (_e135.xyz * (1f - _e137));
    let _e141 = metalnessFactor;
    material_4.metalness = _e141;
    let _e143 = nonPerturbedNormal;
    let _e144 = dpdx(_e143);
    let _e146 = nonPerturbedNormal;
    let _e147 = dpdy(_e146);
    dxy = max(abs(_e144), abs(_e147));
    let _e151 = dxy[0u];
    let _e153 = dxy[1u];
    let _e156 = dxy[2u];
    geometryRoughness = max(max(_e151, _e153), _e156);
    let _e158 = roughnessFactor;
    material_4.roughness = max(_e158, 0.045f);
    let _e161 = geometryRoughness;
    let _e163 = material_4.roughness;
    material_4.roughness = (_e163 + _e161);
    let _e167 = material_4.roughness;
    material_4.roughness = min(_e167, 1f);
    material_4.specularColor = vec3<f32>(0.04f, 0.04f, 0.04f);
    let _e172 = material_4.specularColor;
    let _e173 = diffuseColor_1;
    let _e175 = metalnessFactor;
    material_4.specularColorBlended = mix(_e172, _e173.xyz, vec3(_e175));
    material_4.specularF90_ = 1f;
    let _e181 = unnamed.sceneSkyReady;
    if (_e181 > 0.5f) {
        let _e183 = vSceneWorld_1;
        let _e185 = unnamed.cameraPosition;
        param_13 = (_e183 - _e185);
        let _e188 = unnamed.uSceneSunDir;
        param_14 = _e188;
        let _e190 = unnamed.uSceneMoonDir;
        param_15 = _e190;
        param_16 = vec2<f32>(1f, 1f);
        let _e191 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_13), (&param_14), (&param_15), (&param_16));
        local_1 = _e191;
    } else {
        local_1 = vec2<f32>(1f, 1f);
    }
    let _e192 = local_1;
    sceneBeam = _e192;
    let _e193 = vViewPosition_1;
    geometryPosition_4 = -(_e193);
    let _e195 = normal_2;
    geometryNormal_3 = _e195;
    let _e197 = unnamed.isOrthographic;
    if (_e197 != 0u) {
        local_2 = vec3<f32>(0f, 0f, 1f);
    } else {
        let _e199 = vViewPosition_1;
        local_2 = normalize(_e199);
    }
    let _e201 = local_2;
    geometryViewDir_3 = _e201;
    geometryClearcoatNormal_3 = vec3<f32>(0f, 0f, 0f);
    let _e202 = geometryNormal_3;
    let _e203 = geometryViewDir_3;
    dotNVms = clamp(dot(_e202, _e203), 0f, 1f);
    let _e207 = material_4.roughness;
    let _e208 = dotNVms;
    let _e210 = textureSample(dfgLUT_image, dfgLUT_sampler, vec2<f32>(_e207, _e208));
    material_4.dfg = _e210.xy;
    let _e215 = material_4.dfg[0u];
    let _e218 = material_4.dfg[1u];
    EssMs = (_e215 + _e218);
    let _e221 = material_4.specularColorBlended;
    let _e222 = EssMs;
    material_4.multiScatteringCompensation = (vec3(1f) + (_e221 * ((1f / _e222) - 1f)));
    let _e231 = unnamed.pointLights[0i];
    pointLight_1.position = _e231.position;
    pointLight_1.color = _e231.color;
    pointLight_1.distance = _e231.distance;
    pointLight_1.decay = _e231.decay;
    let _e240 = pointLight_1;
    let _e241 = geometryPosition_4;
    getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e240, _e241, (&param_17));
    let _e242 = param_17;
    directLight_1 = _e242;
    let _e243 = directLight_1;
    let _e244 = geometryPosition_4;
    let _e245 = geometryNormal_3;
    let _e246 = geometryViewDir_3;
    let _e247 = geometryClearcoatNormal_3;
    let _e248 = material_4;
    let _e249 = reflectedLight_3;
    param_18 = _e249;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e243, _e244, _e245, _e246, _e247, _e248, (&param_18));
    let _e250 = param_18;
    reflectedLight_3 = _e250;
    let _e253 = unnamed.directionalLights[0i];
    directionalLight_1.direction = _e253.direction;
    directionalLight_1.color = _e253.color;
    let _e258 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e258, (&param_19));
    let _e259 = param_19;
    directLight_1 = _e259;
    if true {
        let _e261 = sceneBeam[0u];
        local_3 = _e261;
    } else {
        let _e263 = sceneBeam[1u];
        local_3 = _e263;
    }
    let _e264 = local_3;
    let _e266 = directLight_1.color;
    directLight_1.color = (_e266 * _e264);
    let _e269 = directLight_1;
    let _e270 = geometryPosition_4;
    let _e271 = geometryNormal_3;
    let _e272 = geometryViewDir_3;
    let _e273 = geometryClearcoatNormal_3;
    let _e274 = material_4;
    let _e275 = reflectedLight_3;
    param_20 = _e275;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e269, _e270, _e271, _e272, _e273, _e274, (&param_20));
    let _e276 = param_20;
    reflectedLight_3 = _e276;
    let _e279 = unnamed.directionalLights[1i];
    directionalLight_1.direction = _e279.direction;
    directionalLight_1.color = _e279.color;
    let _e284 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e284, (&param_21));
    let _e285 = param_21;
    directLight_1 = _e285;
    if false {
        let _e287 = sceneBeam[0u];
        local_4 = _e287;
    } else {
        let _e289 = sceneBeam[1u];
        local_4 = _e289;
    }
    let _e290 = local_4;
    let _e292 = directLight_1.color;
    directLight_1.color = (_e292 * _e290);
    let _e295 = directLight_1;
    let _e296 = geometryPosition_4;
    let _e297 = geometryNormal_3;
    let _e298 = geometryViewDir_3;
    let _e299 = geometryClearcoatNormal_3;
    let _e300 = material_4;
    let _e301 = reflectedLight_3;
    param_22 = _e301;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e295, _e296, _e297, _e298, _e299, _e300, (&param_22));
    let _e302 = param_22;
    reflectedLight_3 = _e302;
    iblIrradiance = vec3<f32>(0f, 0f, 0f);
    let _e304 = unnamed.ambientLightColor;
    let _e305 = getAmbientLightIrradiance_u0028_vf3_u003b(_e304);
    irradiance_5 = _e305;
    let _e308 = unnamed.hemisphereLights[0i];
    let _e309 = geometryNormal_3;
    arg.direction = _e308.direction;
    arg.skyColor = _e308.skyColor;
    arg.groundColor = _e308.groundColor;
    let _e316 = arg;
    let _e317 = getHemisphereLightIrradiance_u0028_struct_u002d_HemisphereLight_u002d_vf3_u002d_vf3_u002d_vf31_u003b_vf3_u003b(_e316, _e309);
    let _e318 = irradiance_5;
    irradiance_5 = (_e318 + _e317);
    radiance_2 = vec3<f32>(0f, 0f, 0f);
    clearcoatRadiance_1 = vec3<f32>(0f, 0f, 0f);
    let _e320 = geometryViewDir_3;
    let _e322 = geometryNormal_3;
    param_23 = reflect(-(_e320), _e322);
    let _e325 = unnamed.viewMatrix;
    param_24 = _e325;
    let _e326 = transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b((&param_23), (&param_24));
    skyRay = _e326;
    let _e328 = unnamed.sceneSkyReady;
    let _e329 = skyRay;
    param_25 = _e329;
    let _e330 = skyProbeUV_u0028_vf3_u003b((&param_25));
    let _e332 = material_4.roughness;
    param_26 = _e330;
    param_27 = mix(1.4f, 5f, sqrt(_e332));
    let _e335 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_26), (&param_27));
    let _e338 = skyRay[1u];
    let _e342 = radiance_2;
    radiance_2 = (_e342 + ((_e335 * _e328) * mix(0.3f, 1f, smoothstep(-0.3f, 0.16f, _e338))));
    let _e344 = irradiance_5;
    let _e345 = geometryPosition_4;
    let _e346 = geometryNormal_3;
    let _e347 = geometryViewDir_3;
    let _e348 = geometryClearcoatNormal_3;
    let _e349 = material_4;
    let _e350 = reflectedLight_3;
    param_28 = _e350;
    RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e344, _e345, _e346, _e347, _e348, _e349, (&param_28));
    let _e351 = param_28;
    reflectedLight_3 = _e351;
    let _e352 = radiance_2;
    let _e353 = iblIrradiance;
    let _e354 = clearcoatRadiance_1;
    let _e355 = geometryPosition_4;
    let _e356 = geometryNormal_3;
    let _e357 = geometryViewDir_3;
    let _e358 = geometryClearcoatNormal_3;
    let _e359 = material_4;
    let _e360 = reflectedLight_3;
    param_29 = _e360;
    RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e352, _e353, _e354, _e355, _e356, _e357, _e358, _e359, (&param_29));
    let _e361 = param_29;
    reflectedLight_3 = _e361;
    let _e363 = reflectedLight_3.directDiffuse;
    let _e365 = reflectedLight_3.indirectDiffuse;
    totalDiffuse = (_e363 + _e365);
    let _e368 = reflectedLight_3.directSpecular;
    let _e370 = reflectedLight_3.indirectSpecular;
    totalSpecular = (_e368 + _e370);
    let _e372 = totalDiffuse;
    let _e373 = totalSpecular;
    let _e375 = totalEmissiveRadiance;
    outgoingLight = ((_e372 + _e373) + _e375);
    diffuseColor_1[3u] = 1f;
    let _e378 = outgoingLight;
    let _e380 = diffuseColor_1[3u];
    pc_fragColor = vec4<f32>(_e378.x, _e378.y, _e378.z, _e380);
    let _e385 = pc_fragColor;
    let _e388 = unnamed.sceneFogColor;
    let _e390 = unnamed.sceneFog;
    let _e392 = vViewPosition_1;
    let _e400 = unnamed.sceneStorage;
    let _e401 = (mix(_e385.xyz, _e388, vec3((1f - exp((-(_e390) * length(_e392)))))) * _e400);
    pc_fragColor[0u] = _e401.x;
    pc_fragColor[1u] = _e401.y;
    pc_fragColor[2u] = _e401.z;
    return;
}

@fragment 
fn main(@location(3) vColor: vec4<f32>, @builtin(front_facing) gl_FrontFacing: bool, @location(4) vNormal: vec3<f32>, @location(1) vSceneWorld: vec3<f32>, @location(0) vViewPosition: vec3<f32>, @location(2) vSceneNormal: vec3<f32>) -> @location(0) vec4<f32> {
    vColor_1 = vColor;
    gl_FrontFacing_1 = gl_FrontFacing;
    vNormal_1 = vNormal;
    vSceneWorld_1 = vSceneWorld;
    vViewPosition_1 = vViewPosition;
    vSceneNormal_1 = vSceneNormal;
    main_1();
    let _e13 = pc_fragColor;
    return _e13;
}
