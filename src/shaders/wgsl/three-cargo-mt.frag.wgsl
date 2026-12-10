// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-mt" (frag, GLSL sha256 cdd099fb3873).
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
    uLightVP: mat4x4<f32>,
    uWorksLightVP: mat4x4<f32>,
    uWorksReady: f32,
    uWorksTexel: f32,
    uWorksDepth: f32,
    sceneStorage: f32,
    sceneWet: f32,
    sceneFog: f32,
    sceneFogColor: vec3<f32>,
    sceneSkyScale: f32,
    sceneSkyReady: f32,
    uSceneSunDir: vec3<f32>,
    uSceneMoonDir: vec3<f32>,
    uCloudBase: f32,
    alphaTest: f32,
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
var uBoatShadow_sampler: sampler_comparison;
@group(1) @binding(1) 
var uBoatShadow_image: texture_depth_2d_array;
@group(1) @binding(0) 
var<uniform> unnamed: gl_DefaultUniformBlock;
@group(1) @binding(4) 
var uSkyReflection_sampler: sampler;
@group(1) @binding(3) 
var uSkyReflection_image: texture_2d<f32>;
@group(1) @binding(6) 
var map_sampler: sampler;
@group(1) @binding(5) 
var map_image: texture_2d<f32>;
var<private> vMapUv_1: vec2<f32>;
var<private> gl_FrontFacing_1: bool;
var<private> vNormal_1: vec3<f32>;
var<private> vSceneWorld_1: vec3<f32>;
var<private> vSceneNormal_1: vec3<f32>;
var<private> vViewPosition_1: vec3<f32>;
@group(1) @binding(8) 
var dfgLUT_sampler: sampler;
@group(1) @binding(7) 
var dfgLUT_image: texture_2d<f32>;
var<private> pc_fragColor: vec4<f32>;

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

fn shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b(p: ptr<function, vec3<f32>>, layer: ptr<function, i32>, radius: ptr<function, f32>, slope: ptr<function, f32>) -> f32 {
    var texel: vec2<f32>;
    var vis: f32;
    var x_2: i32;
    var y: i32;
    var phi_239_: bool;

    let _e24 = (*p);
    let _e26 = any((_e24 <= vec3<f32>(0f, 0f, 0f)));
    phi_239_ = _e26;
    if !(_e26) {
        let _e28 = (*p);
        phi_239_ = any((_e28 >= vec3<f32>(1f, 1f, 1f)));
    }
    let _e32 = phi_239_;
    if _e32 {
        return 1f;
    }
    let _e33 = textureDimensions(uBoatShadow_image, 0i);
    texel = (vec2(1f) / vec2<f32>(vec2<i32>(_e33).xy));
    vis = 0f;
    x_2 = -1i;
    loop {
        let _e39 = x_2;
        if (_e39 <= 1i) {
            y = -1i;
            loop {
                let _e41 = y;
                if (_e41 <= 1i) {
                    let _e43 = (*p);
                    let _e45 = x_2;
                    let _e47 = y;
                    let _e50 = texel;
                    let _e52 = (*radius);
                    let _e54 = (_e43.xy + ((vec2<f32>(f32(_e45), f32(_e47)) * _e50) * _e52));
                    let _e55 = (*layer);
                    let _e58 = (*p)[2u];
                    let _e60 = (*slope);
                    let _e64 = vec4<f32>(_e54.x, _e54.y, f32(_e55), ((_e58 - 0.00035f) - _e60));
                    let _e71 = textureSampleCompare(uBoatShadow_image, uBoatShadow_sampler, vec2<f32>(_e64.x, _e64.y), i32(_e64.z), _e64.w);
                    let _e72 = vis;
                    vis = (_e72 + _e71);
                    continue;
                } else {
                    break;
                }
                continuing {
                    let _e74 = y;
                    y = (_e74 + 2i);
                }
            }
            continue;
        } else {
            break;
        }
        continuing {
            let _e76 = x_2;
            x_2 = (_e76 + 2i);
        }
    }
    let _e78 = vis;
    let _e81 = (*p)[0u];
    let _e83 = (*p)[0u];
    let _e87 = (*p)[1u];
    let _e89 = (*p)[1u];
    return mix(1f, (_e78 * 0.25f), smoothstep(0f, 0.07f, min(min(_e81, (1f - _e83)), min(_e87, (1f - _e89)))));
}

fn worksLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(world: ptr<function, vec3<f32>>, normal_2: ptr<function, vec3<f32>>, sun: ptr<function, vec3<f32>>, moon: ptr<function, vec3<f32>>) -> vec2<f32> {
    var contrast: f32;
    var ndl: f32;
    var slope_1: f32;
    var p_1: vec3<f32>;
    var beam: f32;
    var param_6: vec3<f32>;
    var param_7: i32;
    var param_8: f32;
    var param_9: f32;
    var local_1: vec2<f32>;
    var phi_415_: bool;

    let _e26 = (*sun)[1u];
    let _e28 = (*moon)[1u];
    contrast = smoothstep(0f, 0.046f, max(_e26, _e28));
    let _e31 = contrast;
    let _e32 = (_e31 == 0f);
    phi_415_ = _e32;
    if !(_e32) {
        let _e35 = unnamed.uWorksReady;
        phi_415_ = (_e35 < 0.5f);
    }
    let _e38 = phi_415_;
    if _e38 {
        return vec2<f32>(1f, 1f);
    }
    let _e39 = (*normal_2);
    let _e41 = (*sun)[1u];
    let _e43 = (*moon)[1u];
    let _e45 = (*sun);
    let _e46 = (*moon);
    ndl = max(dot(_e39, select(_e46, _e45, vec3((_e41 >= _e43)))), 0f);
    let _e52 = unnamed.uWorksTexel;
    let _e54 = unnamed.uWorksDepth;
    let _e56 = ndl;
    let _e57 = ndl;
    let _e62 = ndl;
    slope_1 = ((_e52 * _e54) * min(3f, (sqrt(max(0f, (1f - (_e56 * _e57)))) / max(0.25f, _e62))));
    let _e68 = unnamed.uWorksLightVP;
    let _e69 = (*world);
    let _e70 = (*normal_2);
    let _e72 = unnamed.uWorksTexel;
    let _e74 = (_e69 + (_e70 * _e72));
    p_1 = (((_e68 * vec4<f32>(_e74.x, _e74.y, _e74.z, 1f)).xyz * 0.5f) + vec3(0.5f));
    let _e84 = p_1;
    param_6 = _e84;
    param_7 = 1i;
    param_8 = 0.9f;
    let _e85 = slope_1;
    param_9 = _e85;
    let _e86 = shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b((&param_6), (&param_7), (&param_8), (&param_9));
    let _e87 = contrast;
    beam = mix(1f, _e86, _e87);
    let _e90 = (*sun)[1u];
    let _e92 = (*moon)[1u];
    if (_e90 >= _e92) {
        let _e94 = beam;
        local_1 = vec2<f32>(_e94, 1f);
    } else {
        let _e96 = beam;
        local_1 = vec2<f32>(1f, _e96);
    }
    let _e98 = local_1;
    return _e98;
}

fn vesselLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b(world_1: ptr<function, vec3<f32>>, sun_1: ptr<function, vec3<f32>>, moon_1: ptr<function, vec3<f32>>, radius_1: ptr<function, f32>) -> vec2<f32> {
    var contrast_1: f32;
    var beam_1: f32;
    var param_10: vec3<f32>;
    var param_11: i32;
    var param_12: f32;
    var param_13: f32;
    var local_2: vec2<f32>;

    let _e20 = (*sun_1)[1u];
    let _e22 = (*moon_1)[1u];
    contrast_1 = smoothstep(0f, 0.046f, max(_e20, _e22));
    let _e25 = contrast_1;
    if (_e25 == 0f) {
        return vec2<f32>(1f, 1f);
    }
    let _e28 = unnamed.uLightVP;
    let _e29 = (*world_1);
    param_10 = (((_e28 * vec4<f32>(_e29.x, _e29.y, _e29.z, 1f)).xyz * 0.5f) + vec3(0.5f));
    param_11 = 0i;
    let _e39 = (*radius_1);
    param_12 = _e39;
    param_13 = 0f;
    let _e40 = shadowLayer_u0028_vf3_u003b_i1_u003b_f1_u003b_f1_u003b((&param_10), (&param_11), (&param_12), (&param_13));
    let _e41 = contrast_1;
    beam_1 = mix(1f, _e40, _e41);
    let _e44 = (*sun_1)[1u];
    let _e46 = (*moon_1)[1u];
    if (_e44 >= _e46) {
        let _e48 = beam_1;
        local_2 = vec2<f32>(_e48, 1f);
    } else {
        let _e50 = beam_1;
        local_2 = vec2<f32>(1f, _e50);
    }
    let _e52 = local_2;
    return _e52;
}

fn solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b(world_2: ptr<function, vec3<f32>>, normal_3: ptr<function, vec3<f32>>, sun_2: ptr<function, vec3<f32>>, moon_2: ptr<function, vec3<f32>>) -> vec2<f32> {
    var param_14: vec3<f32>;
    var param_15: vec3<f32>;
    var param_16: vec3<f32>;
    var param_17: f32;
    var param_18: vec3<f32>;
    var param_19: vec3<f32>;
    var param_20: vec3<f32>;
    var param_21: vec3<f32>;

    let _e13 = (*world_2);
    param_14 = _e13;
    let _e14 = (*sun_2);
    param_15 = _e14;
    let _e15 = (*moon_2);
    param_16 = _e15;
    param_17 = 0.73f;
    let _e16 = vesselLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_f1_u003b((&param_14), (&param_15), (&param_16), (&param_17));
    let _e17 = (*world_2);
    param_18 = _e17;
    let _e18 = (*normal_3);
    param_19 = _e18;
    let _e19 = (*sun_2);
    param_20 = _e19;
    let _e20 = (*moon_2);
    param_21 = _e20;
    let _e21 = worksLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_18), (&param_19), (&param_20), (&param_21));
    return (_e16 * _e21);
}

fn deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b(rel: ptr<function, vec3<f32>>, key: ptr<function, vec3<f32>>, lod_1: ptr<function, f32>) -> f32 {
    var reach: f32;
    var hit: vec3<f32>;
    var param_22: vec3<f32>;

    let _e13 = unnamed.uCloudBase;
    let _e15 = (*rel)[1u];
    let _e19 = (*key)[1u];
    reach = (max(0f, (_e13 - _e15)) / max(_e19, 0.032f));
    let _e22 = (*rel);
    let _e23 = (*key);
    let _e24 = reach;
    hit = (_e22 + (_e23 * _e24));
    let _e27 = hit;
    param_22 = normalize(_e27);
    let _e29 = skyProbeUV_u0028_vf3_u003b((&param_22));
    let _e30 = (*lod_1);
    let _e31 = textureSampleLevel(uSkyReflection_image, uSkyReflection_sampler, _e29, _e30);
    return _e31.w;
}

fn cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b(rel_1: ptr<function, vec3<f32>>, sun_3: ptr<function, vec3<f32>>, moon_3: ptr<function, vec3<f32>>, radiance_1: ptr<function, vec2<f32>>) -> vec2<f32> {
    var vis_1: vec2<f32>;
    var param_23: vec3<f32>;
    var param_24: vec3<f32>;
    var param_25: f32;
    var param_26: vec3<f32>;
    var param_27: vec3<f32>;
    var param_28: f32;

    vis_1 = vec2<f32>(1f, 1f);
    let _e19 = (*radiance_1)[0u];
    if (_e19 > 0f) {
        let _e21 = (*rel_1);
        param_23 = _e21;
        let _e22 = (*sun_3);
        param_24 = _e22;
        param_25 = 1.6f;
        let _e23 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_23), (&param_24), (&param_25));
        vis_1[0u] = mix(0.14f, 1f, _e23);
    }
    let _e27 = (*radiance_1)[1u];
    if (_e27 > 0f) {
        let _e29 = (*rel_1);
        param_26 = _e29;
        let _e30 = (*moon_3);
        param_27 = _e30;
        param_28 = 1.6f;
        let _e31 = deckTransmission_u0028_vf3_u003b_vf3_u003b_f1_u003b((&param_26), (&param_27), (&param_28));
        vis_1[1u] = mix(0.14f, 1f, _e31);
    }
    let _e34 = vis_1;
    return _e34;
}

fn main_1() {
    var diffuseColor_1: vec4<f32>;
    var reflectedLight_3: ReflectedLight;
    var totalEmissiveRadiance: vec3<f32>;
    var sampledDiffuseColor: vec4<f32>;
    var roughnessFactor: f32;
    var metalnessFactor: f32;
    var faceDirection: f32;
    var normal_4: vec3<f32>;
    var nonPerturbedNormal: vec3<f32>;
    var material_4: PhysicalMaterial;
    var dxy: vec3<f32>;
    var geometryRoughness: f32;
    var sceneBeam: vec2<f32>;
    var local_3: vec2<f32>;
    var param_29: vec3<f32>;
    var param_30: vec3<f32>;
    var param_31: vec3<f32>;
    var param_32: vec2<f32>;
    var param_33: vec3<f32>;
    var param_34: vec3<f32>;
    var param_35: vec3<f32>;
    var param_36: vec3<f32>;
    var geometryPosition_4: vec3<f32>;
    var geometryNormal_3: vec3<f32>;
    var geometryViewDir_3: vec3<f32>;
    var local_4: vec3<f32>;
    var geometryClearcoatNormal_3: vec3<f32>;
    var dotNVms: f32;
    var EssMs: f32;
    var pointLight_1: PointLight;
    var directLight_1: IncidentLight;
    var param_37: IncidentLight;
    var param_38: ReflectedLight;
    var directionalLight_1: DirectionalLight;
    var param_39: IncidentLight;
    var local_5: f32;
    var param_40: ReflectedLight;
    var param_41: IncidentLight;
    var local_6: f32;
    var param_42: ReflectedLight;
    var iblIrradiance: vec3<f32>;
    var irradiance_5: vec3<f32>;
    var arg: HemisphereLight;
    var radiance_2: vec3<f32>;
    var clearcoatRadiance_1: vec3<f32>;
    var skyRay: vec3<f32>;
    var param_43: vec3<f32>;
    var param_44: mat4x4<f32>;
    var param_45: vec3<f32>;
    var param_46: vec2<f32>;
    var param_47: f32;
    var param_48: ReflectedLight;
    var param_49: ReflectedLight;
    var totalDiffuse: vec3<f32>;
    var totalSpecular: vec3<f32>;
    var outgoingLight: vec3<f32>;

    clearcoatSpecularDirect = vec3<f32>(0f, 0f, 0f);
    clearcoatSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularDirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    let _e99 = unnamed.diffuse;
    let _e101 = unnamed.opacity;
    diffuseColor_1 = vec4<f32>(_e99.x, _e99.y, _e99.z, _e101);
    reflectedLight_3 = ReflectedLight(vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f));
    let _e107 = unnamed.emissive;
    totalEmissiveRadiance = _e107;
    let _e108 = vMapUv_1;
    let _e109 = textureSample(map_image, map_sampler, _e108);
    sampledDiffuseColor = _e109;
    let _e110 = sampledDiffuseColor;
    let _e111 = diffuseColor_1;
    diffuseColor_1 = (_e111 * _e110);
    let _e114 = diffuseColor_1[3u];
    let _e116 = unnamed.alphaTest;
    if (_e114 < _e116) {
        discard;
    }
    let _e119 = unnamed.roughness;
    roughnessFactor = _e119;
    let _e120 = roughnessFactor;
    let _e121 = roughnessFactor;
    let _e125 = unnamed.sceneWet;
    roughnessFactor = mix(_e120, max(0.18f, (_e121 * 0.58f)), _e125);
    let _e128 = unnamed.sceneWet;
    let _e131 = diffuseColor_1;
    let _e133 = (_e131.xyz * (1f - (0.25f * _e128)));
    diffuseColor_1[0u] = _e133.x;
    diffuseColor_1[1u] = _e133.y;
    diffuseColor_1[2u] = _e133.z;
    let _e141 = unnamed.metalness;
    metalnessFactor = _e141;
    let _e142 = gl_FrontFacing_1;
    faceDirection = select(-1f, 1f, _e142);
    let _e144 = vNormal_1;
    normal_4 = normalize(_e144);
    let _e146 = faceDirection;
    let _e147 = normal_4;
    normal_4 = (_e147 * _e146);
    let _e149 = normal_4;
    nonPerturbedNormal = _e149;
    let _e150 = diffuseColor_1;
    material_4.diffuseColor = _e150.xyz;
    let _e153 = diffuseColor_1;
    let _e155 = metalnessFactor;
    material_4.diffuseContribution = (_e153.xyz * (1f - _e155));
    let _e159 = metalnessFactor;
    material_4.metalness = _e159;
    let _e161 = nonPerturbedNormal;
    let _e162 = dpdx(_e161);
    let _e164 = nonPerturbedNormal;
    let _e165 = dpdy(_e164);
    dxy = max(abs(_e162), abs(_e165));
    let _e169 = dxy[0u];
    let _e171 = dxy[1u];
    let _e174 = dxy[2u];
    geometryRoughness = max(max(_e169, _e171), _e174);
    let _e176 = roughnessFactor;
    material_4.roughness = max(_e176, 0.045f);
    let _e179 = geometryRoughness;
    let _e181 = material_4.roughness;
    material_4.roughness = (_e181 + _e179);
    let _e185 = material_4.roughness;
    material_4.roughness = min(_e185, 1f);
    material_4.specularColor = vec3<f32>(0.04f, 0.04f, 0.04f);
    let _e190 = material_4.specularColor;
    let _e191 = diffuseColor_1;
    let _e193 = metalnessFactor;
    material_4.specularColorBlended = mix(_e190, _e191.xyz, vec3(_e193));
    material_4.specularF90_ = 1f;
    let _e199 = unnamed.sceneSkyReady;
    if (_e199 > 0.5f) {
        let _e201 = vSceneWorld_1;
        let _e203 = unnamed.cameraPosition;
        param_29 = (_e201 - _e203);
        let _e206 = unnamed.uSceneSunDir;
        param_30 = _e206;
        let _e208 = unnamed.uSceneMoonDir;
        param_31 = _e208;
        param_32 = vec2<f32>(1f, 1f);
        let _e209 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_29), (&param_30), (&param_31), (&param_32));
        local_3 = _e209;
    } else {
        local_3 = vec2<f32>(1f, 1f);
    }
    let _e210 = local_3;
    sceneBeam = _e210;
    let _e211 = vSceneNormal_1;
    let _e213 = vSceneWorld_1;
    param_33 = _e213;
    param_34 = normalize(_e211);
    let _e215 = unnamed.uSceneSunDir;
    param_35 = _e215;
    let _e217 = unnamed.uSceneMoonDir;
    param_36 = _e217;
    let _e218 = solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_33), (&param_34), (&param_35), (&param_36));
    let _e219 = sceneBeam;
    sceneBeam = (_e219 * _e218);
    let _e221 = vViewPosition_1;
    geometryPosition_4 = -(_e221);
    let _e223 = normal_4;
    geometryNormal_3 = _e223;
    let _e225 = unnamed.isOrthographic;
    if (_e225 != 0u) {
        local_4 = vec3<f32>(0f, 0f, 1f);
    } else {
        let _e227 = vViewPosition_1;
        local_4 = normalize(_e227);
    }
    let _e229 = local_4;
    geometryViewDir_3 = _e229;
    geometryClearcoatNormal_3 = vec3<f32>(0f, 0f, 0f);
    let _e230 = geometryNormal_3;
    let _e231 = geometryViewDir_3;
    dotNVms = clamp(dot(_e230, _e231), 0f, 1f);
    let _e235 = material_4.roughness;
    let _e236 = dotNVms;
    let _e238 = textureSample(dfgLUT_image, dfgLUT_sampler, vec2<f32>(_e235, _e236));
    material_4.dfg = _e238.xy;
    let _e243 = material_4.dfg[0u];
    let _e246 = material_4.dfg[1u];
    EssMs = (_e243 + _e246);
    let _e249 = material_4.specularColorBlended;
    let _e250 = EssMs;
    material_4.multiScatteringCompensation = (vec3(1f) + (_e249 * ((1f / _e250) - 1f)));
    let _e259 = unnamed.pointLights[0i];
    pointLight_1.position = _e259.position;
    pointLight_1.color = _e259.color;
    pointLight_1.distance = _e259.distance;
    pointLight_1.decay = _e259.decay;
    let _e268 = pointLight_1;
    let _e269 = geometryPosition_4;
    getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e268, _e269, (&param_37));
    let _e270 = param_37;
    directLight_1 = _e270;
    let _e271 = directLight_1;
    let _e272 = geometryPosition_4;
    let _e273 = geometryNormal_3;
    let _e274 = geometryViewDir_3;
    let _e275 = geometryClearcoatNormal_3;
    let _e276 = material_4;
    let _e277 = reflectedLight_3;
    param_38 = _e277;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e271, _e272, _e273, _e274, _e275, _e276, (&param_38));
    let _e278 = param_38;
    reflectedLight_3 = _e278;
    let _e281 = unnamed.directionalLights[0i];
    directionalLight_1.direction = _e281.direction;
    directionalLight_1.color = _e281.color;
    let _e286 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e286, (&param_39));
    let _e287 = param_39;
    directLight_1 = _e287;
    if true {
        let _e289 = sceneBeam[0u];
        local_5 = _e289;
    } else {
        let _e291 = sceneBeam[1u];
        local_5 = _e291;
    }
    let _e292 = local_5;
    let _e294 = directLight_1.color;
    directLight_1.color = (_e294 * _e292);
    let _e297 = directLight_1;
    let _e298 = geometryPosition_4;
    let _e299 = geometryNormal_3;
    let _e300 = geometryViewDir_3;
    let _e301 = geometryClearcoatNormal_3;
    let _e302 = material_4;
    let _e303 = reflectedLight_3;
    param_40 = _e303;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e297, _e298, _e299, _e300, _e301, _e302, (&param_40));
    let _e304 = param_40;
    reflectedLight_3 = _e304;
    let _e307 = unnamed.directionalLights[1i];
    directionalLight_1.direction = _e307.direction;
    directionalLight_1.color = _e307.color;
    let _e312 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e312, (&param_41));
    let _e313 = param_41;
    directLight_1 = _e313;
    if false {
        let _e315 = sceneBeam[0u];
        local_6 = _e315;
    } else {
        let _e317 = sceneBeam[1u];
        local_6 = _e317;
    }
    let _e318 = local_6;
    let _e320 = directLight_1.color;
    directLight_1.color = (_e320 * _e318);
    let _e323 = directLight_1;
    let _e324 = geometryPosition_4;
    let _e325 = geometryNormal_3;
    let _e326 = geometryViewDir_3;
    let _e327 = geometryClearcoatNormal_3;
    let _e328 = material_4;
    let _e329 = reflectedLight_3;
    param_42 = _e329;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e323, _e324, _e325, _e326, _e327, _e328, (&param_42));
    let _e330 = param_42;
    reflectedLight_3 = _e330;
    iblIrradiance = vec3<f32>(0f, 0f, 0f);
    let _e332 = unnamed.ambientLightColor;
    let _e333 = getAmbientLightIrradiance_u0028_vf3_u003b(_e332);
    irradiance_5 = _e333;
    let _e336 = unnamed.hemisphereLights[0i];
    let _e337 = geometryNormal_3;
    arg.direction = _e336.direction;
    arg.skyColor = _e336.skyColor;
    arg.groundColor = _e336.groundColor;
    let _e344 = arg;
    let _e345 = getHemisphereLightIrradiance_u0028_struct_u002d_HemisphereLight_u002d_vf3_u002d_vf3_u002d_vf31_u003b_vf3_u003b(_e344, _e337);
    let _e346 = irradiance_5;
    irradiance_5 = (_e346 + _e345);
    radiance_2 = vec3<f32>(0f, 0f, 0f);
    clearcoatRadiance_1 = vec3<f32>(0f, 0f, 0f);
    let _e348 = geometryViewDir_3;
    let _e350 = geometryNormal_3;
    param_43 = reflect(-(_e348), _e350);
    let _e353 = unnamed.viewMatrix;
    param_44 = _e353;
    let _e354 = transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b((&param_43), (&param_44));
    skyRay = _e354;
    let _e356 = unnamed.sceneSkyReady;
    let _e357 = skyRay;
    param_45 = _e357;
    let _e358 = skyProbeUV_u0028_vf3_u003b((&param_45));
    let _e360 = material_4.roughness;
    param_46 = _e358;
    param_47 = mix(1.4f, 5f, sqrt(_e360));
    let _e363 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_46), (&param_47));
    let _e366 = skyRay[1u];
    let _e370 = radiance_2;
    radiance_2 = (_e370 + ((_e363 * _e356) * mix(0.3f, 1f, smoothstep(-0.3f, 0.16f, _e366))));
    let _e372 = irradiance_5;
    let _e373 = geometryPosition_4;
    let _e374 = geometryNormal_3;
    let _e375 = geometryViewDir_3;
    let _e376 = geometryClearcoatNormal_3;
    let _e377 = material_4;
    let _e378 = reflectedLight_3;
    param_48 = _e378;
    RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e372, _e373, _e374, _e375, _e376, _e377, (&param_48));
    let _e379 = param_48;
    reflectedLight_3 = _e379;
    let _e380 = radiance_2;
    let _e381 = iblIrradiance;
    let _e382 = clearcoatRadiance_1;
    let _e383 = geometryPosition_4;
    let _e384 = geometryNormal_3;
    let _e385 = geometryViewDir_3;
    let _e386 = geometryClearcoatNormal_3;
    let _e387 = material_4;
    let _e388 = reflectedLight_3;
    param_49 = _e388;
    RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e380, _e381, _e382, _e383, _e384, _e385, _e386, _e387, (&param_49));
    let _e389 = param_49;
    reflectedLight_3 = _e389;
    let _e391 = reflectedLight_3.directDiffuse;
    let _e393 = reflectedLight_3.indirectDiffuse;
    totalDiffuse = (_e391 + _e393);
    let _e396 = reflectedLight_3.directSpecular;
    let _e398 = reflectedLight_3.indirectSpecular;
    totalSpecular = (_e396 + _e398);
    let _e400 = totalDiffuse;
    let _e401 = totalSpecular;
    let _e403 = totalEmissiveRadiance;
    outgoingLight = ((_e400 + _e401) + _e403);
    diffuseColor_1[3u] = 1f;
    let _e406 = outgoingLight;
    let _e408 = diffuseColor_1[3u];
    pc_fragColor = vec4<f32>(_e406.x, _e406.y, _e406.z, _e408);
    let _e413 = pc_fragColor;
    let _e416 = unnamed.sceneFogColor;
    let _e418 = unnamed.sceneFog;
    let _e420 = vViewPosition_1;
    let _e428 = unnamed.sceneStorage;
    let _e429 = (mix(_e413.xyz, _e416, vec3((1f - exp((-(_e418) * length(_e420)))))) * _e428);
    pc_fragColor[0u] = _e429.x;
    pc_fragColor[1u] = _e429.y;
    pc_fragColor[2u] = _e429.z;
    return;
}

@fragment 
fn main(@location(3) vMapUv: vec2<f32>, @builtin(front_facing) gl_FrontFacing: bool, @location(4) vNormal: vec3<f32>, @location(1) vSceneWorld: vec3<f32>, @location(2) vSceneNormal: vec3<f32>, @location(0) vViewPosition: vec3<f32>) -> @location(0) vec4<f32> {
    vMapUv_1 = vMapUv;
    gl_FrontFacing_1 = gl_FrontFacing;
    vNormal_1 = vNormal;
    vSceneWorld_1 = vSceneWorld;
    vSceneNormal_1 = vSceneNormal;
    vViewPosition_1 = vViewPosition;
    main_1();
    let _e13 = pc_fragColor;
    return _e13;
}
