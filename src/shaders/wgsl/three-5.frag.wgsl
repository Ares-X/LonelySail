// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-5" (frag, GLSL sha256 ff375303cdc8).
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
    aoMapIntensity: f32,
    receiveShadow: u32,
    ambientLightColor: vec3<f32>,
    directionalLights: array<DirectionalLight, 2>,
    pointLights: array<PointLight, 1>,
    hemisphereLights: array<HemisphereLight, 1>,
    normalScale: vec2<f32>,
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
@group(1) @binding(4) 
var map_sampler: sampler;
@group(1) @binding(3) 
var map_image: texture_2d<f32>;
var<private> vMapUv_1: vec2<f32>;
@group(1) @binding(12) 
var roughnessMap_sampler: sampler;
@group(1) @binding(11) 
var roughnessMap_image: texture_2d<f32>;
var<private> vRoughnessMapUv_1: vec2<f32>;
@group(1) @binding(14) 
var metalnessMap_sampler: sampler;
@group(1) @binding(13) 
var metalnessMap_image: texture_2d<f32>;
var<private> vMetalnessMapUv_1: vec2<f32>;
var<private> gl_FrontFacing_1: bool;
var<private> vNormal_1: vec3<f32>;
var<private> vTangent_1: vec3<f32>;
var<private> vBitangent_1: vec3<f32>;
@group(1) @binding(10) 
var normalMap_sampler: sampler;
@group(1) @binding(9) 
var normalMap_image: texture_2d<f32>;
var<private> vNormalMapUv_1: vec2<f32>;
var<private> vSceneWorld_1: vec3<f32>;
var<private> vViewPosition_1: vec3<f32>;
@group(1) @binding(8) 
var dfgLUT_sampler: sampler;
@group(1) @binding(7) 
var dfgLUT_image: texture_2d<f32>;
@group(1) @binding(6) 
var aoMap_sampler: sampler;
@group(1) @binding(5) 
var aoMap_image: texture_2d<f32>;
var<private> vAoMapUv_1: vec2<f32>;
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
    var sampledDiffuseColor: vec4<f32>;
    var roughnessFactor: f32;
    var texelRoughness: vec4<f32>;
    var metalnessFactor: f32;
    var texelMetalness: vec4<f32>;
    var faceDirection: f32;
    var normal_2: vec3<f32>;
    var tbn: mat3x3<f32>;
    var nonPerturbedNormal: vec3<f32>;
    var mapN: vec3<f32>;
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
    var ambientOcclusion: f32;
    var totalDiffuse: vec3<f32>;
    var totalSpecular: vec3<f32>;
    var outgoingLight: vec3<f32>;

    clearcoatSpecularDirect = vec3<f32>(0f, 0f, 0f);
    clearcoatSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularDirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    let _e114 = unnamed.diffuse;
    let _e116 = unnamed.opacity;
    diffuseColor_1 = vec4<f32>(_e114.x, _e114.y, _e114.z, _e116);
    reflectedLight_3 = ReflectedLight(vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f));
    let _e122 = unnamed.emissive;
    totalEmissiveRadiance = _e122;
    let _e123 = vMapUv_1;
    let _e124 = textureSample(map_image, map_sampler, _e123);
    sampledDiffuseColor = _e124;
    let _e125 = sampledDiffuseColor;
    let _e126 = diffuseColor_1;
    diffuseColor_1 = (_e126 * _e125);
    let _e129 = unnamed.roughness;
    roughnessFactor = _e129;
    let _e130 = vRoughnessMapUv_1;
    let _e131 = textureSample(roughnessMap_image, roughnessMap_sampler, _e130);
    texelRoughness = _e131;
    let _e133 = texelRoughness[1u];
    let _e134 = roughnessFactor;
    roughnessFactor = (_e134 * _e133);
    let _e136 = roughnessFactor;
    let _e137 = roughnessFactor;
    let _e141 = unnamed.sceneWet;
    roughnessFactor = mix(_e136, max(0.18f, (_e137 * 0.58f)), _e141);
    let _e144 = unnamed.sceneWet;
    let _e147 = diffuseColor_1;
    let _e149 = (_e147.xyz * (1f - (0.25f * _e144)));
    diffuseColor_1[0u] = _e149.x;
    diffuseColor_1[1u] = _e149.y;
    diffuseColor_1[2u] = _e149.z;
    let _e157 = unnamed.metalness;
    metalnessFactor = _e157;
    let _e158 = vMetalnessMapUv_1;
    let _e159 = textureSample(metalnessMap_image, metalnessMap_sampler, _e158);
    texelMetalness = _e159;
    let _e161 = texelMetalness[2u];
    let _e162 = metalnessFactor;
    metalnessFactor = (_e162 * _e161);
    let _e164 = gl_FrontFacing_1;
    faceDirection = select(-1f, 1f, _e164);
    let _e166 = vNormal_1;
    normal_2 = normalize(_e166);
    let _e168 = faceDirection;
    let _e169 = normal_2;
    normal_2 = (_e169 * _e168);
    let _e171 = vTangent_1;
    let _e172 = normalize(_e171);
    let _e173 = vBitangent_1;
    let _e174 = normalize(_e173);
    let _e175 = normal_2;
    tbn = mat3x3<f32>(vec3<f32>(_e172.x, _e172.y, _e172.z), vec3<f32>(_e174.x, _e174.y, _e174.z), vec3<f32>(_e175.x, _e175.y, _e175.z));
    let _e189 = faceDirection;
    let _e191 = tbn[0];
    tbn[0] = (_e191 * _e189);
    let _e194 = faceDirection;
    let _e196 = tbn[1];
    tbn[1] = (_e196 * _e194);
    let _e199 = normal_2;
    nonPerturbedNormal = _e199;
    let _e200 = vNormalMapUv_1;
    let _e201 = textureSample(normalMap_image, normalMap_sampler, _e200);
    mapN = ((_e201.xyz * 2f) - vec3(1f));
    let _e207 = unnamed.normalScale;
    let _e208 = mapN;
    let _e210 = (_e208.xy * _e207);
    mapN[0u] = _e210.x;
    mapN[1u] = _e210.y;
    let _e215 = tbn;
    let _e216 = mapN;
    normal_2 = normalize((_e215 * _e216));
    let _e219 = diffuseColor_1;
    material_4.diffuseColor = _e219.xyz;
    let _e222 = diffuseColor_1;
    let _e224 = metalnessFactor;
    material_4.diffuseContribution = (_e222.xyz * (1f - _e224));
    let _e228 = metalnessFactor;
    material_4.metalness = _e228;
    let _e230 = nonPerturbedNormal;
    let _e231 = dpdx(_e230);
    let _e233 = nonPerturbedNormal;
    let _e234 = dpdy(_e233);
    dxy = max(abs(_e231), abs(_e234));
    let _e238 = dxy[0u];
    let _e240 = dxy[1u];
    let _e243 = dxy[2u];
    geometryRoughness = max(max(_e238, _e240), _e243);
    let _e245 = roughnessFactor;
    material_4.roughness = max(_e245, 0.045f);
    let _e248 = geometryRoughness;
    let _e250 = material_4.roughness;
    material_4.roughness = (_e250 + _e248);
    let _e254 = material_4.roughness;
    material_4.roughness = min(_e254, 1f);
    material_4.specularColor = vec3<f32>(0.04f, 0.04f, 0.04f);
    let _e259 = material_4.specularColor;
    let _e260 = diffuseColor_1;
    let _e262 = metalnessFactor;
    material_4.specularColorBlended = mix(_e259, _e260.xyz, vec3(_e262));
    material_4.specularF90_ = 1f;
    let _e268 = unnamed.sceneSkyReady;
    if (_e268 > 0.5f) {
        let _e270 = vSceneWorld_1;
        let _e272 = unnamed.cameraPosition;
        param_13 = (_e270 - _e272);
        let _e275 = unnamed.uSceneSunDir;
        param_14 = _e275;
        let _e277 = unnamed.uSceneMoonDir;
        param_15 = _e277;
        param_16 = vec2<f32>(1f, 1f);
        let _e278 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_13), (&param_14), (&param_15), (&param_16));
        local_1 = _e278;
    } else {
        local_1 = vec2<f32>(1f, 1f);
    }
    let _e279 = local_1;
    sceneBeam = _e279;
    let _e280 = vViewPosition_1;
    geometryPosition_4 = -(_e280);
    let _e282 = normal_2;
    geometryNormal_3 = _e282;
    let _e284 = unnamed.isOrthographic;
    if (_e284 != 0u) {
        local_2 = vec3<f32>(0f, 0f, 1f);
    } else {
        let _e286 = vViewPosition_1;
        local_2 = normalize(_e286);
    }
    let _e288 = local_2;
    geometryViewDir_3 = _e288;
    geometryClearcoatNormal_3 = vec3<f32>(0f, 0f, 0f);
    let _e289 = geometryNormal_3;
    let _e290 = geometryViewDir_3;
    dotNVms = clamp(dot(_e289, _e290), 0f, 1f);
    let _e294 = material_4.roughness;
    let _e295 = dotNVms;
    let _e297 = textureSample(dfgLUT_image, dfgLUT_sampler, vec2<f32>(_e294, _e295));
    material_4.dfg = _e297.xy;
    let _e302 = material_4.dfg[0u];
    let _e305 = material_4.dfg[1u];
    EssMs = (_e302 + _e305);
    let _e308 = material_4.specularColorBlended;
    let _e309 = EssMs;
    material_4.multiScatteringCompensation = (vec3(1f) + (_e308 * ((1f / _e309) - 1f)));
    let _e318 = unnamed.pointLights[0i];
    pointLight_1.position = _e318.position;
    pointLight_1.color = _e318.color;
    pointLight_1.distance = _e318.distance;
    pointLight_1.decay = _e318.decay;
    let _e327 = pointLight_1;
    let _e328 = geometryPosition_4;
    getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e327, _e328, (&param_17));
    let _e329 = param_17;
    directLight_1 = _e329;
    let _e330 = directLight_1;
    let _e331 = geometryPosition_4;
    let _e332 = geometryNormal_3;
    let _e333 = geometryViewDir_3;
    let _e334 = geometryClearcoatNormal_3;
    let _e335 = material_4;
    let _e336 = reflectedLight_3;
    param_18 = _e336;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e330, _e331, _e332, _e333, _e334, _e335, (&param_18));
    let _e337 = param_18;
    reflectedLight_3 = _e337;
    let _e340 = unnamed.directionalLights[0i];
    directionalLight_1.direction = _e340.direction;
    directionalLight_1.color = _e340.color;
    let _e345 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e345, (&param_19));
    let _e346 = param_19;
    directLight_1 = _e346;
    if true {
        let _e348 = sceneBeam[0u];
        local_3 = _e348;
    } else {
        let _e350 = sceneBeam[1u];
        local_3 = _e350;
    }
    let _e351 = local_3;
    let _e353 = directLight_1.color;
    directLight_1.color = (_e353 * _e351);
    let _e356 = directLight_1;
    let _e357 = geometryPosition_4;
    let _e358 = geometryNormal_3;
    let _e359 = geometryViewDir_3;
    let _e360 = geometryClearcoatNormal_3;
    let _e361 = material_4;
    let _e362 = reflectedLight_3;
    param_20 = _e362;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e356, _e357, _e358, _e359, _e360, _e361, (&param_20));
    let _e363 = param_20;
    reflectedLight_3 = _e363;
    let _e366 = unnamed.directionalLights[1i];
    directionalLight_1.direction = _e366.direction;
    directionalLight_1.color = _e366.color;
    let _e371 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e371, (&param_21));
    let _e372 = param_21;
    directLight_1 = _e372;
    if false {
        let _e374 = sceneBeam[0u];
        local_4 = _e374;
    } else {
        let _e376 = sceneBeam[1u];
        local_4 = _e376;
    }
    let _e377 = local_4;
    let _e379 = directLight_1.color;
    directLight_1.color = (_e379 * _e377);
    let _e382 = directLight_1;
    let _e383 = geometryPosition_4;
    let _e384 = geometryNormal_3;
    let _e385 = geometryViewDir_3;
    let _e386 = geometryClearcoatNormal_3;
    let _e387 = material_4;
    let _e388 = reflectedLight_3;
    param_22 = _e388;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e382, _e383, _e384, _e385, _e386, _e387, (&param_22));
    let _e389 = param_22;
    reflectedLight_3 = _e389;
    iblIrradiance = vec3<f32>(0f, 0f, 0f);
    let _e391 = unnamed.ambientLightColor;
    let _e392 = getAmbientLightIrradiance_u0028_vf3_u003b(_e391);
    irradiance_5 = _e392;
    let _e395 = unnamed.hemisphereLights[0i];
    let _e396 = geometryNormal_3;
    arg.direction = _e395.direction;
    arg.skyColor = _e395.skyColor;
    arg.groundColor = _e395.groundColor;
    let _e403 = arg;
    let _e404 = getHemisphereLightIrradiance_u0028_struct_u002d_HemisphereLight_u002d_vf3_u002d_vf3_u002d_vf31_u003b_vf3_u003b(_e403, _e396);
    let _e405 = irradiance_5;
    irradiance_5 = (_e405 + _e404);
    radiance_2 = vec3<f32>(0f, 0f, 0f);
    clearcoatRadiance_1 = vec3<f32>(0f, 0f, 0f);
    let _e407 = geometryViewDir_3;
    let _e409 = geometryNormal_3;
    param_23 = reflect(-(_e407), _e409);
    let _e412 = unnamed.viewMatrix;
    param_24 = _e412;
    let _e413 = transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b((&param_23), (&param_24));
    skyRay = _e413;
    let _e415 = unnamed.sceneSkyReady;
    let _e416 = skyRay;
    param_25 = _e416;
    let _e417 = skyProbeUV_u0028_vf3_u003b((&param_25));
    let _e419 = material_4.roughness;
    param_26 = _e417;
    param_27 = mix(1.4f, 5f, sqrt(_e419));
    let _e422 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_26), (&param_27));
    let _e425 = skyRay[1u];
    let _e429 = radiance_2;
    radiance_2 = (_e429 + ((_e422 * _e415) * mix(0.3f, 1f, smoothstep(-0.3f, 0.16f, _e425))));
    let _e431 = irradiance_5;
    let _e432 = geometryPosition_4;
    let _e433 = geometryNormal_3;
    let _e434 = geometryViewDir_3;
    let _e435 = geometryClearcoatNormal_3;
    let _e436 = material_4;
    let _e437 = reflectedLight_3;
    param_28 = _e437;
    RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e431, _e432, _e433, _e434, _e435, _e436, (&param_28));
    let _e438 = param_28;
    reflectedLight_3 = _e438;
    let _e439 = radiance_2;
    let _e440 = iblIrradiance;
    let _e441 = clearcoatRadiance_1;
    let _e442 = geometryPosition_4;
    let _e443 = geometryNormal_3;
    let _e444 = geometryViewDir_3;
    let _e445 = geometryClearcoatNormal_3;
    let _e446 = material_4;
    let _e447 = reflectedLight_3;
    param_29 = _e447;
    RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e439, _e440, _e441, _e442, _e443, _e444, _e445, _e446, (&param_29));
    let _e448 = param_29;
    reflectedLight_3 = _e448;
    let _e449 = vAoMapUv_1;
    let _e450 = textureSample(aoMap_image, aoMap_sampler, _e449);
    let _e454 = unnamed.aoMapIntensity;
    ambientOcclusion = (((_e450.x - 1f) * _e454) + 1f);
    let _e457 = ambientOcclusion;
    let _e459 = reflectedLight_3.indirectDiffuse;
    reflectedLight_3.indirectDiffuse = (_e459 * _e457);
    let _e463 = reflectedLight_3.directDiffuse;
    let _e465 = reflectedLight_3.indirectDiffuse;
    totalDiffuse = (_e463 + _e465);
    let _e468 = reflectedLight_3.directSpecular;
    let _e470 = reflectedLight_3.indirectSpecular;
    totalSpecular = (_e468 + _e470);
    let _e472 = totalDiffuse;
    let _e473 = totalSpecular;
    let _e475 = totalEmissiveRadiance;
    outgoingLight = ((_e472 + _e473) + _e475);
    diffuseColor_1[3u] = 1f;
    let _e478 = outgoingLight;
    let _e480 = diffuseColor_1[3u];
    pc_fragColor = vec4<f32>(_e478.x, _e478.y, _e478.z, _e480);
    let _e485 = pc_fragColor;
    let _e488 = unnamed.sceneFogColor;
    let _e490 = unnamed.sceneFog;
    let _e492 = vViewPosition_1;
    let _e500 = unnamed.sceneStorage;
    let _e501 = (mix(_e485.xyz, _e488, vec3((1f - exp((-(_e490) * length(_e492)))))) * _e500);
    pc_fragColor[0u] = _e501.x;
    pc_fragColor[1u] = _e501.y;
    pc_fragColor[2u] = _e501.z;
    return;
}

@fragment 
fn main(@location(3) vMapUv: vec2<f32>, @location(7) vRoughnessMapUv: vec2<f32>, @location(6) vMetalnessMapUv: vec2<f32>, @builtin(front_facing) gl_FrontFacing: bool, @location(8) vNormal: vec3<f32>, @location(9) vTangent: vec3<f32>, @location(10) vBitangent: vec3<f32>, @location(5) vNormalMapUv: vec2<f32>, @location(1) vSceneWorld: vec3<f32>, @location(0) vViewPosition: vec3<f32>, @location(4) vAoMapUv: vec2<f32>, @location(2) vSceneNormal: vec3<f32>) -> @location(0) vec4<f32> {
    vMapUv_1 = vMapUv;
    vRoughnessMapUv_1 = vRoughnessMapUv;
    vMetalnessMapUv_1 = vMetalnessMapUv;
    gl_FrontFacing_1 = gl_FrontFacing;
    vNormal_1 = vNormal;
    vTangent_1 = vTangent;
    vBitangent_1 = vBitangent;
    vNormalMapUv_1 = vNormalMapUv;
    vSceneWorld_1 = vSceneWorld;
    vViewPosition_1 = vViewPosition;
    vAoMapUv_1 = vAoMapUv;
    vSceneNormal_1 = vSceneNormal;
    main_1();
    let _e25 = pc_fragColor;
    return _e25;
}
