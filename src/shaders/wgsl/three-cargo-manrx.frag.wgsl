// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-cargo-manrx" (frag, GLSL sha256 d76f24ed5f53).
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
@group(1) @binding(14) 
var roughnessMap_sampler: sampler;
@group(1) @binding(13) 
var roughnessMap_image: texture_2d<f32>;
var<private> vRoughnessMapUv_1: vec2<f32>;
@group(1) @binding(16) 
var metalnessMap_sampler: sampler;
@group(1) @binding(15) 
var metalnessMap_image: texture_2d<f32>;
var<private> vMetalnessMapUv_1: vec2<f32>;
var<private> gl_FrontFacing_1: bool;
var<private> vNormal_1: vec3<f32>;
var<private> vViewPosition_1: vec3<f32>;
var<private> vNormalMapUv_1: vec2<f32>;
@group(1) @binding(12) 
var normalMap_sampler: sampler;
@group(1) @binding(11) 
var normalMap_image: texture_2d<f32>;
var<private> vSceneWorld_1: vec3<f32>;
var<private> vSceneNormal_1: vec3<f32>;
@group(1) @binding(10) 
var dfgLUT_sampler: sampler;
@group(1) @binding(9) 
var dfgLUT_image: texture_2d<f32>;
@group(1) @binding(8) 
var aoMap_sampler: sampler;
@group(1) @binding(7) 
var aoMap_image: texture_2d<f32>;
var<private> vAoMapUv_1: vec2<f32>;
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
    var phi_246_: bool;

    let _e24 = (*p);
    let _e26 = any((_e24 <= vec3<f32>(0f, 0f, 0f)));
    phi_246_ = _e26;
    if !(_e26) {
        let _e28 = (*p);
        phi_246_ = any((_e28 >= vec3<f32>(1f, 1f, 1f)));
    }
    let _e32 = phi_246_;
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
    var phi_422_: bool;

    let _e26 = (*sun)[1u];
    let _e28 = (*moon)[1u];
    contrast = smoothstep(0f, 0.046f, max(_e26, _e28));
    let _e31 = contrast;
    let _e32 = (_e31 == 0f);
    phi_422_ = _e32;
    if !(_e32) {
        let _e35 = unnamed.uWorksReady;
        phi_422_ = (_e35 < 0.5f);
    }
    let _e38 = phi_422_;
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

fn getTangentFrame_u0028_vf3_u003b_vf3_u003b_vf2_u003b(eye_pos: ptr<function, vec3<f32>>, surf_norm: ptr<function, vec3<f32>>, uv_1: ptr<function, vec2<f32>>) -> mat3x3<f32> {
    var q0_: vec3<f32>;
    var q1_: vec3<f32>;
    var st0_: vec2<f32>;
    var st1_: vec2<f32>;
    var N: vec3<f32>;
    var q1perp: vec3<f32>;
    var q0perp: vec3<f32>;
    var T: vec3<f32>;
    var B: vec3<f32>;
    var det: f32;
    var scale: f32;
    var local_3: f32;

    let _e18 = (*eye_pos);
    let _e19 = dpdx(_e18);
    q0_ = _e19;
    let _e20 = (*eye_pos);
    let _e21 = dpdy(_e20);
    q1_ = _e21;
    let _e22 = (*uv_1);
    let _e23 = dpdx(_e22);
    st0_ = _e23;
    let _e24 = (*uv_1);
    let _e25 = dpdy(_e24);
    st1_ = _e25;
    let _e26 = (*surf_norm);
    N = _e26;
    let _e27 = q1_;
    let _e28 = N;
    q1perp = cross(_e27, _e28);
    let _e30 = N;
    let _e31 = q0_;
    q0perp = cross(_e30, _e31);
    let _e33 = q1perp;
    let _e35 = st0_[0u];
    let _e37 = q0perp;
    let _e39 = st1_[0u];
    T = ((_e33 * _e35) + (_e37 * _e39));
    let _e42 = q1perp;
    let _e44 = st0_[1u];
    let _e46 = q0perp;
    let _e48 = st1_[1u];
    B = ((_e42 * _e44) + (_e46 * _e48));
    let _e51 = T;
    let _e52 = T;
    let _e54 = B;
    let _e55 = B;
    det = max(dot(_e51, _e52), dot(_e54, _e55));
    let _e58 = det;
    if (_e58 == 0f) {
        local_3 = 0f;
    } else {
        let _e60 = det;
        local_3 = inverseSqrt(_e60);
    }
    let _e62 = local_3;
    scale = _e62;
    let _e63 = T;
    let _e64 = scale;
    let _e65 = (_e63 * _e64);
    let _e66 = B;
    let _e67 = scale;
    let _e68 = (_e66 * _e67);
    let _e69 = N;
    return mat3x3<f32>(vec3<f32>(_e65.x, _e65.y, _e65.z), vec3<f32>(_e68.x, _e68.y, _e68.z), vec3<f32>(_e69.x, _e69.y, _e69.z));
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
    var normal_4: vec3<f32>;
    var tbn: mat3x3<f32>;
    var param_29: vec3<f32>;
    var param_30: vec3<f32>;
    var param_31: vec2<f32>;
    var nonPerturbedNormal: vec3<f32>;
    var mapN: vec3<f32>;
    var material_4: PhysicalMaterial;
    var dxy: vec3<f32>;
    var geometryRoughness: f32;
    var sceneBeam: vec2<f32>;
    var local_4: vec2<f32>;
    var param_32: vec3<f32>;
    var param_33: vec3<f32>;
    var param_34: vec3<f32>;
    var param_35: vec2<f32>;
    var param_36: vec3<f32>;
    var param_37: vec3<f32>;
    var param_38: vec3<f32>;
    var param_39: vec3<f32>;
    var geometryPosition_4: vec3<f32>;
    var geometryNormal_3: vec3<f32>;
    var geometryViewDir_3: vec3<f32>;
    var local_5: vec3<f32>;
    var geometryClearcoatNormal_3: vec3<f32>;
    var dotNVms: f32;
    var EssMs: f32;
    var pointLight_1: PointLight;
    var directLight_1: IncidentLight;
    var param_40: IncidentLight;
    var param_41: ReflectedLight;
    var directionalLight_1: DirectionalLight;
    var param_42: IncidentLight;
    var local_6: f32;
    var param_43: ReflectedLight;
    var param_44: IncidentLight;
    var local_7: f32;
    var param_45: ReflectedLight;
    var iblIrradiance: vec3<f32>;
    var irradiance_5: vec3<f32>;
    var arg: HemisphereLight;
    var radiance_2: vec3<f32>;
    var clearcoatRadiance_1: vec3<f32>;
    var skyRay: vec3<f32>;
    var param_46: vec3<f32>;
    var param_47: mat4x4<f32>;
    var param_48: vec3<f32>;
    var param_49: vec2<f32>;
    var param_50: f32;
    var param_51: ReflectedLight;
    var param_52: ReflectedLight;
    var ambientOcclusion: f32;
    var totalDiffuse: vec3<f32>;
    var totalSpecular: vec3<f32>;
    var outgoingLight: vec3<f32>;

    clearcoatSpecularDirect = vec3<f32>(0f, 0f, 0f);
    clearcoatSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularDirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    let _e120 = unnamed.diffuse;
    let _e122 = unnamed.opacity;
    diffuseColor_1 = vec4<f32>(_e120.x, _e120.y, _e120.z, _e122);
    reflectedLight_3 = ReflectedLight(vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f));
    let _e128 = unnamed.emissive;
    totalEmissiveRadiance = _e128;
    let _e129 = vMapUv_1;
    let _e130 = textureSample(map_image, map_sampler, _e129);
    sampledDiffuseColor = _e130;
    let _e131 = sampledDiffuseColor;
    let _e132 = diffuseColor_1;
    diffuseColor_1 = (_e132 * _e131);
    let _e135 = unnamed.roughness;
    roughnessFactor = _e135;
    let _e136 = vRoughnessMapUv_1;
    let _e137 = textureSample(roughnessMap_image, roughnessMap_sampler, _e136);
    texelRoughness = _e137;
    let _e139 = texelRoughness[1u];
    let _e140 = roughnessFactor;
    roughnessFactor = (_e140 * _e139);
    let _e142 = roughnessFactor;
    let _e143 = roughnessFactor;
    let _e147 = unnamed.sceneWet;
    roughnessFactor = mix(_e142, max(0.18f, (_e143 * 0.58f)), _e147);
    let _e150 = unnamed.sceneWet;
    let _e153 = diffuseColor_1;
    let _e155 = (_e153.xyz * (1f - (0.25f * _e150)));
    diffuseColor_1[0u] = _e155.x;
    diffuseColor_1[1u] = _e155.y;
    diffuseColor_1[2u] = _e155.z;
    let _e163 = unnamed.metalness;
    metalnessFactor = _e163;
    let _e164 = vMetalnessMapUv_1;
    let _e165 = textureSample(metalnessMap_image, metalnessMap_sampler, _e164);
    texelMetalness = _e165;
    let _e167 = texelMetalness[2u];
    let _e168 = metalnessFactor;
    metalnessFactor = (_e168 * _e167);
    let _e170 = gl_FrontFacing_1;
    faceDirection = select(-1f, 1f, _e170);
    let _e172 = vNormal_1;
    normal_4 = normalize(_e172);
    let _e174 = faceDirection;
    let _e175 = normal_4;
    normal_4 = (_e175 * _e174);
    let _e177 = vViewPosition_1;
    param_29 = -(_e177);
    let _e179 = normal_4;
    param_30 = _e179;
    let _e180 = vNormalMapUv_1;
    param_31 = _e180;
    let _e181 = getTangentFrame_u0028_vf3_u003b_vf3_u003b_vf2_u003b((&param_29), (&param_30), (&param_31));
    tbn = _e181;
    let _e182 = faceDirection;
    let _e184 = tbn[0];
    tbn[0] = (_e184 * _e182);
    let _e187 = faceDirection;
    let _e189 = tbn[1];
    tbn[1] = (_e189 * _e187);
    let _e192 = normal_4;
    nonPerturbedNormal = _e192;
    let _e193 = vNormalMapUv_1;
    let _e194 = textureSample(normalMap_image, normalMap_sampler, _e193);
    mapN = ((_e194.xyz * 2f) - vec3(1f));
    let _e200 = unnamed.normalScale;
    let _e201 = mapN;
    let _e203 = (_e201.xy * _e200);
    mapN[0u] = _e203.x;
    mapN[1u] = _e203.y;
    let _e208 = tbn;
    let _e209 = mapN;
    normal_4 = normalize((_e208 * _e209));
    let _e212 = diffuseColor_1;
    material_4.diffuseColor = _e212.xyz;
    let _e215 = diffuseColor_1;
    let _e217 = metalnessFactor;
    material_4.diffuseContribution = (_e215.xyz * (1f - _e217));
    let _e221 = metalnessFactor;
    material_4.metalness = _e221;
    let _e223 = nonPerturbedNormal;
    let _e224 = dpdx(_e223);
    let _e226 = nonPerturbedNormal;
    let _e227 = dpdy(_e226);
    dxy = max(abs(_e224), abs(_e227));
    let _e231 = dxy[0u];
    let _e233 = dxy[1u];
    let _e236 = dxy[2u];
    geometryRoughness = max(max(_e231, _e233), _e236);
    let _e238 = roughnessFactor;
    material_4.roughness = max(_e238, 0.045f);
    let _e241 = geometryRoughness;
    let _e243 = material_4.roughness;
    material_4.roughness = (_e243 + _e241);
    let _e247 = material_4.roughness;
    material_4.roughness = min(_e247, 1f);
    material_4.specularColor = vec3<f32>(0.04f, 0.04f, 0.04f);
    let _e252 = material_4.specularColor;
    let _e253 = diffuseColor_1;
    let _e255 = metalnessFactor;
    material_4.specularColorBlended = mix(_e252, _e253.xyz, vec3(_e255));
    material_4.specularF90_ = 1f;
    let _e261 = unnamed.sceneSkyReady;
    if (_e261 > 0.5f) {
        let _e263 = vSceneWorld_1;
        let _e265 = unnamed.cameraPosition;
        param_32 = (_e263 - _e265);
        let _e268 = unnamed.uSceneSunDir;
        param_33 = _e268;
        let _e270 = unnamed.uSceneMoonDir;
        param_34 = _e270;
        param_35 = vec2<f32>(1f, 1f);
        let _e271 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_32), (&param_33), (&param_34), (&param_35));
        local_4 = _e271;
    } else {
        local_4 = vec2<f32>(1f, 1f);
    }
    let _e272 = local_4;
    sceneBeam = _e272;
    let _e273 = vSceneNormal_1;
    let _e275 = vSceneWorld_1;
    param_36 = _e275;
    param_37 = normalize(_e273);
    let _e277 = unnamed.uSceneSunDir;
    param_38 = _e277;
    let _e279 = unnamed.uSceneMoonDir;
    param_39 = _e279;
    let _e280 = solidLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b((&param_36), (&param_37), (&param_38), (&param_39));
    let _e281 = sceneBeam;
    sceneBeam = (_e281 * _e280);
    let _e283 = vViewPosition_1;
    geometryPosition_4 = -(_e283);
    let _e285 = normal_4;
    geometryNormal_3 = _e285;
    let _e287 = unnamed.isOrthographic;
    if (_e287 != 0u) {
        local_5 = vec3<f32>(0f, 0f, 1f);
    } else {
        let _e289 = vViewPosition_1;
        local_5 = normalize(_e289);
    }
    let _e291 = local_5;
    geometryViewDir_3 = _e291;
    geometryClearcoatNormal_3 = vec3<f32>(0f, 0f, 0f);
    let _e292 = geometryNormal_3;
    let _e293 = geometryViewDir_3;
    dotNVms = clamp(dot(_e292, _e293), 0f, 1f);
    let _e297 = material_4.roughness;
    let _e298 = dotNVms;
    let _e300 = textureSample(dfgLUT_image, dfgLUT_sampler, vec2<f32>(_e297, _e298));
    material_4.dfg = _e300.xy;
    let _e305 = material_4.dfg[0u];
    let _e308 = material_4.dfg[1u];
    EssMs = (_e305 + _e308);
    let _e311 = material_4.specularColorBlended;
    let _e312 = EssMs;
    material_4.multiScatteringCompensation = (vec3(1f) + (_e311 * ((1f / _e312) - 1f)));
    let _e321 = unnamed.pointLights[0i];
    pointLight_1.position = _e321.position;
    pointLight_1.color = _e321.color;
    pointLight_1.distance = _e321.distance;
    pointLight_1.decay = _e321.decay;
    let _e330 = pointLight_1;
    let _e331 = geometryPosition_4;
    getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e330, _e331, (&param_40));
    let _e332 = param_40;
    directLight_1 = _e332;
    let _e333 = directLight_1;
    let _e334 = geometryPosition_4;
    let _e335 = geometryNormal_3;
    let _e336 = geometryViewDir_3;
    let _e337 = geometryClearcoatNormal_3;
    let _e338 = material_4;
    let _e339 = reflectedLight_3;
    param_41 = _e339;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e333, _e334, _e335, _e336, _e337, _e338, (&param_41));
    let _e340 = param_41;
    reflectedLight_3 = _e340;
    let _e343 = unnamed.directionalLights[0i];
    directionalLight_1.direction = _e343.direction;
    directionalLight_1.color = _e343.color;
    let _e348 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e348, (&param_42));
    let _e349 = param_42;
    directLight_1 = _e349;
    if true {
        let _e351 = sceneBeam[0u];
        local_6 = _e351;
    } else {
        let _e353 = sceneBeam[1u];
        local_6 = _e353;
    }
    let _e354 = local_6;
    let _e356 = directLight_1.color;
    directLight_1.color = (_e356 * _e354);
    let _e359 = directLight_1;
    let _e360 = geometryPosition_4;
    let _e361 = geometryNormal_3;
    let _e362 = geometryViewDir_3;
    let _e363 = geometryClearcoatNormal_3;
    let _e364 = material_4;
    let _e365 = reflectedLight_3;
    param_43 = _e365;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e359, _e360, _e361, _e362, _e363, _e364, (&param_43));
    let _e366 = param_43;
    reflectedLight_3 = _e366;
    let _e369 = unnamed.directionalLights[1i];
    directionalLight_1.direction = _e369.direction;
    directionalLight_1.color = _e369.color;
    let _e374 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e374, (&param_44));
    let _e375 = param_44;
    directLight_1 = _e375;
    if false {
        let _e377 = sceneBeam[0u];
        local_7 = _e377;
    } else {
        let _e379 = sceneBeam[1u];
        local_7 = _e379;
    }
    let _e380 = local_7;
    let _e382 = directLight_1.color;
    directLight_1.color = (_e382 * _e380);
    let _e385 = directLight_1;
    let _e386 = geometryPosition_4;
    let _e387 = geometryNormal_3;
    let _e388 = geometryViewDir_3;
    let _e389 = geometryClearcoatNormal_3;
    let _e390 = material_4;
    let _e391 = reflectedLight_3;
    param_45 = _e391;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e385, _e386, _e387, _e388, _e389, _e390, (&param_45));
    let _e392 = param_45;
    reflectedLight_3 = _e392;
    iblIrradiance = vec3<f32>(0f, 0f, 0f);
    let _e394 = unnamed.ambientLightColor;
    let _e395 = getAmbientLightIrradiance_u0028_vf3_u003b(_e394);
    irradiance_5 = _e395;
    let _e398 = unnamed.hemisphereLights[0i];
    let _e399 = geometryNormal_3;
    arg.direction = _e398.direction;
    arg.skyColor = _e398.skyColor;
    arg.groundColor = _e398.groundColor;
    let _e406 = arg;
    let _e407 = getHemisphereLightIrradiance_u0028_struct_u002d_HemisphereLight_u002d_vf3_u002d_vf3_u002d_vf31_u003b_vf3_u003b(_e406, _e399);
    let _e408 = irradiance_5;
    irradiance_5 = (_e408 + _e407);
    radiance_2 = vec3<f32>(0f, 0f, 0f);
    clearcoatRadiance_1 = vec3<f32>(0f, 0f, 0f);
    let _e410 = geometryViewDir_3;
    let _e412 = geometryNormal_3;
    param_46 = reflect(-(_e410), _e412);
    let _e415 = unnamed.viewMatrix;
    param_47 = _e415;
    let _e416 = transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b((&param_46), (&param_47));
    skyRay = _e416;
    let _e418 = unnamed.sceneSkyReady;
    let _e419 = skyRay;
    param_48 = _e419;
    let _e420 = skyProbeUV_u0028_vf3_u003b((&param_48));
    let _e422 = material_4.roughness;
    param_49 = _e420;
    param_50 = mix(1.4f, 5f, sqrt(_e422));
    let _e425 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_49), (&param_50));
    let _e428 = skyRay[1u];
    let _e432 = radiance_2;
    radiance_2 = (_e432 + ((_e425 * _e418) * mix(0.3f, 1f, smoothstep(-0.3f, 0.16f, _e428))));
    let _e434 = irradiance_5;
    let _e435 = geometryPosition_4;
    let _e436 = geometryNormal_3;
    let _e437 = geometryViewDir_3;
    let _e438 = geometryClearcoatNormal_3;
    let _e439 = material_4;
    let _e440 = reflectedLight_3;
    param_51 = _e440;
    RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e434, _e435, _e436, _e437, _e438, _e439, (&param_51));
    let _e441 = param_51;
    reflectedLight_3 = _e441;
    let _e442 = radiance_2;
    let _e443 = iblIrradiance;
    let _e444 = clearcoatRadiance_1;
    let _e445 = geometryPosition_4;
    let _e446 = geometryNormal_3;
    let _e447 = geometryViewDir_3;
    let _e448 = geometryClearcoatNormal_3;
    let _e449 = material_4;
    let _e450 = reflectedLight_3;
    param_52 = _e450;
    RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf31_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e442, _e443, _e444, _e445, _e446, _e447, _e448, _e449, (&param_52));
    let _e451 = param_52;
    reflectedLight_3 = _e451;
    let _e452 = vAoMapUv_1;
    let _e453 = textureSample(aoMap_image, aoMap_sampler, _e452);
    let _e457 = unnamed.aoMapIntensity;
    ambientOcclusion = (((_e453.x - 1f) * _e457) + 1f);
    let _e460 = ambientOcclusion;
    let _e462 = reflectedLight_3.indirectDiffuse;
    reflectedLight_3.indirectDiffuse = (_e462 * _e460);
    let _e466 = reflectedLight_3.directDiffuse;
    let _e468 = reflectedLight_3.indirectDiffuse;
    totalDiffuse = (_e466 + _e468);
    let _e471 = reflectedLight_3.directSpecular;
    let _e473 = reflectedLight_3.indirectSpecular;
    totalSpecular = (_e471 + _e473);
    let _e475 = totalDiffuse;
    let _e476 = totalSpecular;
    let _e478 = totalEmissiveRadiance;
    outgoingLight = ((_e475 + _e476) + _e478);
    diffuseColor_1[3u] = 1f;
    let _e481 = outgoingLight;
    let _e483 = diffuseColor_1[3u];
    pc_fragColor = vec4<f32>(_e481.x, _e481.y, _e481.z, _e483);
    let _e488 = pc_fragColor;
    let _e491 = unnamed.sceneFogColor;
    let _e493 = unnamed.sceneFog;
    let _e495 = vViewPosition_1;
    let _e503 = unnamed.sceneStorage;
    let _e504 = (mix(_e488.xyz, _e491, vec3((1f - exp((-(_e493) * length(_e495)))))) * _e503);
    pc_fragColor[0u] = _e504.x;
    pc_fragColor[1u] = _e504.y;
    pc_fragColor[2u] = _e504.z;
    return;
}

@fragment 
fn main(@location(3) vMapUv: vec2<f32>, @location(7) vRoughnessMapUv: vec2<f32>, @location(6) vMetalnessMapUv: vec2<f32>, @builtin(front_facing) gl_FrontFacing: bool, @location(8) vNormal: vec3<f32>, @location(0) vViewPosition: vec3<f32>, @location(5) vNormalMapUv: vec2<f32>, @location(1) vSceneWorld: vec3<f32>, @location(2) vSceneNormal: vec3<f32>, @location(4) vAoMapUv: vec2<f32>) -> @location(0) vec4<f32> {
    vMapUv_1 = vMapUv;
    vRoughnessMapUv_1 = vRoughnessMapUv;
    vMetalnessMapUv_1 = vMetalnessMapUv;
    gl_FrontFacing_1 = gl_FrontFacing;
    vNormal_1 = vNormal;
    vViewPosition_1 = vViewPosition;
    vNormalMapUv_1 = vNormalMapUv;
    vSceneWorld_1 = vSceneWorld;
    vSceneNormal_1 = vSceneNormal;
    vAoMapUv_1 = vAoMapUv;
    main_1();
    let _e21 = pc_fragColor;
    return _e21;
}
