// Machine-translated, unedited. Source: WebGL2 baseline 5d56a38, program "three-turtle" (frag, GLSL sha256 6cbda1695918).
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
    ior: f32,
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
    ior: f32,
    specularIntensity: f32,
    specularColor: vec3<f32>,
    sceneStorage: f32,
    sceneWet: f32,
    sceneFog: f32,
    sceneFogColor: vec3<f32>,
    sceneSkyScale: f32,
    sceneSkyReady: f32,
    uSceneSunDir: vec3<f32>,
    uSceneMoonDir: vec3<f32>,
    uCloudBase: f32,
    turtleSurface: vec3<f32>,
    turtleWater: vec3<f32>,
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
@group(1) @binding(10) 
var roughnessMap_sampler: sampler;
@group(1) @binding(9) 
var roughnessMap_image: texture_2d<f32>;
var<private> vRoughnessMapUv_1: vec2<f32>;
@group(1) @binding(12) 
var metalnessMap_sampler: sampler;
@group(1) @binding(11) 
var metalnessMap_image: texture_2d<f32>;
var<private> vMetalnessMapUv_1: vec2<f32>;
var<private> gl_FrontFacing_1: bool;
var<private> vNormal_1: vec3<f32>;
var<private> vViewPosition_1: vec3<f32>;
var<private> vNormalMapUv_1: vec2<f32>;
@group(1) @binding(8) 
var normalMap_sampler: sampler;
@group(1) @binding(7) 
var normalMap_image: texture_2d<f32>;
var<private> vSceneWorld_1: vec3<f32>;
@group(1) @binding(6) 
var dfgLUT_sampler: sampler;
@group(1) @binding(5) 
var dfgLUT_image: texture_2d<f32>;
var<private> pc_fragColor: vec4<f32>;
var<private> turtlePosition_1: vec3<f32>;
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

fn RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(radiance: vec3<f32>, irradiance: vec3<f32>, clearcoatRadiance: vec3<f32>, geometryPosition: vec3<f32>, geometryNormal: vec3<f32>, geometryViewDir: vec3<f32>, geometryClearcoatNormal: vec3<f32>, material: PhysicalMaterial, reflectedLight: ptr<function, ReflectedLight>) {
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

fn RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(irradiance_1: vec3<f32>, geometryPosition_1: vec3<f32>, geometryNormal_1: vec3<f32>, geometryViewDir_1: vec3<f32>, geometryClearcoatNormal_1: vec3<f32>, material_1: PhysicalMaterial, reflectedLight_1: ptr<function, ReflectedLight>) {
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

fn BRDF_GGX_u0028_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b(lightDir: vec3<f32>, viewDir: vec3<f32>, normal_1: vec3<f32>, material_2: PhysicalMaterial) -> vec3<f32> {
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

fn RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(directLight: IncidentLight, geometryPosition_2: vec3<f32>, geometryNormal_2: vec3<f32>, geometryViewDir_2: vec3<f32>, geometryClearcoatNormal_2: vec3<f32>, material_3: PhysicalMaterial, reflectedLight_2: ptr<function, ReflectedLight>) {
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
    let _e21 = BRDF_GGX_u0028_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b(directLight.direction, geometryViewDir_2, geometryNormal_2, material_3);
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
    var local_1: f32;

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
        local_1 = 0f;
    } else {
        let _e60 = det;
        local_1 = inverseSqrt(_e60);
    }
    let _e62 = local_1;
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
    var normal_2: vec3<f32>;
    var tbn: mat3x3<f32>;
    var param_13: vec3<f32>;
    var param_14: vec3<f32>;
    var param_15: vec2<f32>;
    var nonPerturbedNormal: vec3<f32>;
    var mapN: vec3<f32>;
    var material_4: PhysicalMaterial;
    var dxy: vec3<f32>;
    var geometryRoughness: f32;
    var specularIntensityFactor: f32;
    var specularColorFactor: vec3<f32>;
    var sceneBeam: vec2<f32>;
    var local_2: vec2<f32>;
    var param_16: vec3<f32>;
    var param_17: vec3<f32>;
    var param_18: vec3<f32>;
    var param_19: vec2<f32>;
    var geometryPosition_4: vec3<f32>;
    var geometryNormal_3: vec3<f32>;
    var geometryViewDir_3: vec3<f32>;
    var local_3: vec3<f32>;
    var geometryClearcoatNormal_3: vec3<f32>;
    var dotNVms: f32;
    var EssMs: f32;
    var pointLight_1: PointLight;
    var directLight_1: IncidentLight;
    var param_20: IncidentLight;
    var param_21: ReflectedLight;
    var directionalLight_1: DirectionalLight;
    var param_22: IncidentLight;
    var local_4: f32;
    var param_23: ReflectedLight;
    var param_24: IncidentLight;
    var local_5: f32;
    var param_25: ReflectedLight;
    var iblIrradiance: vec3<f32>;
    var irradiance_5: vec3<f32>;
    var arg: HemisphereLight;
    var radiance_2: vec3<f32>;
    var clearcoatRadiance_1: vec3<f32>;
    var skyRay: vec3<f32>;
    var param_26: vec3<f32>;
    var param_27: mat4x4<f32>;
    var param_28: vec3<f32>;
    var param_29: vec2<f32>;
    var param_30: f32;
    var param_31: ReflectedLight;
    var param_32: ReflectedLight;
    var totalDiffuse: vec3<f32>;
    var totalSpecular: vec3<f32>;
    var outgoingLight: vec3<f32>;
    var waterHeight: f32;
    var depth: f32;

    clearcoatSpecularDirect = vec3<f32>(0f, 0f, 0f);
    clearcoatSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularDirect = vec3<f32>(0f, 0f, 0f);
    sheenSpecularIndirect = vec3<f32>(0f, 0f, 0f);
    let _e117 = unnamed.diffuse;
    let _e119 = unnamed.opacity;
    diffuseColor_1 = vec4<f32>(_e117.x, _e117.y, _e117.z, _e119);
    reflectedLight_3 = ReflectedLight(vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f), vec3<f32>(0f, 0f, 0f));
    let _e125 = unnamed.emissive;
    totalEmissiveRadiance = _e125;
    let _e126 = vMapUv_1;
    let _e127 = textureSample(map_image, map_sampler, _e126);
    sampledDiffuseColor = _e127;
    let _e128 = sampledDiffuseColor;
    let _e129 = diffuseColor_1;
    diffuseColor_1 = (_e129 * _e128);
    let _e132 = unnamed.roughness;
    roughnessFactor = _e132;
    let _e133 = vRoughnessMapUv_1;
    let _e134 = textureSample(roughnessMap_image, roughnessMap_sampler, _e133);
    texelRoughness = _e134;
    let _e136 = texelRoughness[1u];
    let _e137 = roughnessFactor;
    roughnessFactor = (_e137 * _e136);
    let _e139 = roughnessFactor;
    let _e140 = roughnessFactor;
    let _e144 = unnamed.sceneWet;
    roughnessFactor = mix(_e139, max(0.18f, (_e140 * 0.58f)), _e144);
    let _e147 = unnamed.sceneWet;
    let _e150 = diffuseColor_1;
    let _e152 = (_e150.xyz * (1f - (0.25f * _e147)));
    diffuseColor_1[0u] = _e152.x;
    diffuseColor_1[1u] = _e152.y;
    diffuseColor_1[2u] = _e152.z;
    let _e160 = unnamed.metalness;
    metalnessFactor = _e160;
    let _e161 = vMetalnessMapUv_1;
    let _e162 = textureSample(metalnessMap_image, metalnessMap_sampler, _e161);
    texelMetalness = _e162;
    let _e164 = texelMetalness[2u];
    let _e165 = metalnessFactor;
    metalnessFactor = (_e165 * _e164);
    let _e167 = gl_FrontFacing_1;
    faceDirection = select(-1f, 1f, _e167);
    let _e169 = vNormal_1;
    normal_2 = normalize(_e169);
    let _e171 = vViewPosition_1;
    param_13 = -(_e171);
    let _e173 = normal_2;
    param_14 = _e173;
    let _e174 = vNormalMapUv_1;
    param_15 = _e174;
    let _e175 = getTangentFrame_u0028_vf3_u003b_vf3_u003b_vf2_u003b((&param_13), (&param_14), (&param_15));
    tbn = _e175;
    let _e176 = normal_2;
    nonPerturbedNormal = _e176;
    let _e177 = vNormalMapUv_1;
    let _e178 = textureSample(normalMap_image, normalMap_sampler, _e177);
    mapN = ((_e178.xyz * 2f) - vec3(1f));
    let _e184 = unnamed.normalScale;
    let _e185 = mapN;
    let _e187 = (_e185.xy * _e184);
    mapN[0u] = _e187.x;
    mapN[1u] = _e187.y;
    let _e192 = tbn;
    let _e193 = mapN;
    normal_2 = normalize((_e192 * _e193));
    let _e196 = diffuseColor_1;
    material_4.diffuseColor = _e196.xyz;
    let _e199 = diffuseColor_1;
    let _e201 = metalnessFactor;
    material_4.diffuseContribution = (_e199.xyz * (1f - _e201));
    let _e205 = metalnessFactor;
    material_4.metalness = _e205;
    let _e207 = nonPerturbedNormal;
    let _e208 = dpdx(_e207);
    let _e210 = nonPerturbedNormal;
    let _e211 = dpdy(_e210);
    dxy = max(abs(_e208), abs(_e211));
    let _e215 = dxy[0u];
    let _e217 = dxy[1u];
    let _e220 = dxy[2u];
    geometryRoughness = max(max(_e215, _e217), _e220);
    let _e222 = roughnessFactor;
    material_4.roughness = max(_e222, 0.045f);
    let _e225 = geometryRoughness;
    let _e227 = material_4.roughness;
    material_4.roughness = (_e227 + _e225);
    let _e231 = material_4.roughness;
    material_4.roughness = min(_e231, 1f);
    let _e235 = unnamed.ior;
    material_4.ior = _e235;
    let _e238 = unnamed.specularIntensity;
    specularIntensityFactor = _e238;
    let _e240 = unnamed.specularColor;
    specularColorFactor = _e240;
    let _e241 = specularIntensityFactor;
    let _e242 = metalnessFactor;
    material_4.specularF90_ = mix(_e241, 1f, _e242);
    let _e246 = material_4.ior;
    let _e249 = material_4.ior;
    let _e252 = pow2_u0028_f1_u003b(((_e246 - 1f) / (_e249 + 1f)));
    let _e253 = specularColorFactor;
    let _e256 = specularIntensityFactor;
    material_4.specularColor = (min((_e253 * _e252), vec3<f32>(1f, 1f, 1f)) * _e256);
    let _e260 = material_4.specularColor;
    let _e261 = diffuseColor_1;
    let _e263 = metalnessFactor;
    material_4.specularColorBlended = mix(_e260, _e261.xyz, vec3(_e263));
    let _e268 = unnamed.sceneSkyReady;
    if (_e268 > 0.5f) {
        let _e270 = vSceneWorld_1;
        let _e272 = unnamed.cameraPosition;
        param_16 = (_e270 - _e272);
        let _e275 = unnamed.uSceneSunDir;
        param_17 = _e275;
        let _e277 = unnamed.uSceneMoonDir;
        param_18 = _e277;
        param_19 = vec2<f32>(1f, 1f);
        let _e278 = cloudLightAt_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf2_u003b((&param_16), (&param_17), (&param_18), (&param_19));
        local_2 = _e278;
    } else {
        local_2 = vec2<f32>(1f, 1f);
    }
    let _e279 = local_2;
    sceneBeam = _e279;
    let _e280 = vViewPosition_1;
    geometryPosition_4 = -(_e280);
    let _e282 = normal_2;
    geometryNormal_3 = _e282;
    let _e284 = unnamed.isOrthographic;
    if (_e284 != 0u) {
        local_3 = vec3<f32>(0f, 0f, 1f);
    } else {
        let _e286 = vViewPosition_1;
        local_3 = normalize(_e286);
    }
    let _e288 = local_3;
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
    getPointLightInfo_u0028_struct_u002d_PointLight_u002d_vf3_u002d_vf3_u002d_f1_u002d_f11_u003b_vf3_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e327, _e328, (&param_20));
    let _e329 = param_20;
    directLight_1 = _e329;
    let _e330 = directLight_1;
    let _e331 = geometryPosition_4;
    let _e332 = geometryNormal_3;
    let _e333 = geometryViewDir_3;
    let _e334 = geometryClearcoatNormal_3;
    let _e335 = material_4;
    let _e336 = reflectedLight_3;
    param_21 = _e336;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e330, _e331, _e332, _e333, _e334, _e335, (&param_21));
    let _e337 = param_21;
    reflectedLight_3 = _e337;
    let _e340 = unnamed.directionalLights[0i];
    directionalLight_1.direction = _e340.direction;
    directionalLight_1.color = _e340.color;
    let _e345 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e345, (&param_22));
    let _e346 = param_22;
    directLight_1 = _e346;
    if true {
        let _e348 = sceneBeam[0u];
        local_4 = _e348;
    } else {
        let _e350 = sceneBeam[1u];
        local_4 = _e350;
    }
    let _e351 = local_4;
    let _e353 = directLight_1.color;
    directLight_1.color = (_e353 * _e351);
    let _e356 = directLight_1;
    let _e357 = geometryPosition_4;
    let _e358 = geometryNormal_3;
    let _e359 = geometryViewDir_3;
    let _e360 = geometryClearcoatNormal_3;
    let _e361 = material_4;
    let _e362 = reflectedLight_3;
    param_23 = _e362;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e356, _e357, _e358, _e359, _e360, _e361, (&param_23));
    let _e363 = param_23;
    reflectedLight_3 = _e363;
    let _e366 = unnamed.directionalLights[1i];
    directionalLight_1.direction = _e366.direction;
    directionalLight_1.color = _e366.color;
    let _e371 = directionalLight_1;
    getDirectionalLightInfo_u0028_struct_u002d_DirectionalLight_u002d_vf3_u002d_vf31_u003b_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b(_e371, (&param_24));
    let _e372 = param_24;
    directLight_1 = _e372;
    if false {
        let _e374 = sceneBeam[0u];
        local_5 = _e374;
    } else {
        let _e376 = sceneBeam[1u];
        local_5 = _e376;
    }
    let _e377 = local_5;
    let _e379 = directLight_1.color;
    directLight_1.color = (_e379 * _e377);
    let _e382 = directLight_1;
    let _e383 = geometryPosition_4;
    let _e384 = geometryNormal_3;
    let _e385 = geometryViewDir_3;
    let _e386 = geometryClearcoatNormal_3;
    let _e387 = material_4;
    let _e388 = reflectedLight_3;
    param_25 = _e388;
    RE_Direct_Physical_u0028_struct_u002d_IncidentLight_u002d_vf3_u002d_vf3_u002d_b11_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e382, _e383, _e384, _e385, _e386, _e387, (&param_25));
    let _e389 = param_25;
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
    param_26 = reflect(-(_e407), _e409);
    let _e412 = unnamed.viewMatrix;
    param_27 = _e412;
    let _e413 = transformDirectionByInverseViewMatrix_u0028_vf3_u003b_mf44_u003b((&param_26), (&param_27));
    skyRay = _e413;
    let _e415 = unnamed.sceneSkyReady;
    let _e416 = skyRay;
    param_28 = _e416;
    let _e417 = skyProbeUV_u0028_vf3_u003b((&param_28));
    let _e419 = material_4.roughness;
    param_29 = _e417;
    param_30 = mix(1.4f, 5f, sqrt(_e419));
    let _e422 = skyRadianceAt_u0028_vf2_u003b_f1_u003b((&param_29), (&param_30));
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
    param_31 = _e437;
    RE_IndirectDiffuse_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e431, _e432, _e433, _e434, _e435, _e436, (&param_31));
    let _e438 = param_31;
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
    param_32 = _e447;
    RE_IndirectSpecular_Physical_u0028_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_vf3_u003b_struct_u002d_PhysicalMaterial_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf3_u002d_f1_u002d_f1_u002d_f1_u002d_f1_u002d_vf2_u002d_vf3_u002d_f11_u003b_struct_u002d_ReflectedLight_u002d_vf3_u002d_vf3_u002d_vf3_u002d_vf31_u003b(_e439, _e440, _e441, _e442, _e443, _e444, _e445, _e446, (&param_32));
    let _e448 = param_32;
    reflectedLight_3 = _e448;
    let _e450 = reflectedLight_3.directDiffuse;
    let _e452 = reflectedLight_3.indirectDiffuse;
    totalDiffuse = (_e450 + _e452);
    let _e455 = reflectedLight_3.directSpecular;
    let _e457 = reflectedLight_3.indirectSpecular;
    totalSpecular = (_e455 + _e457);
    let _e459 = totalDiffuse;
    let _e460 = totalSpecular;
    let _e462 = totalEmissiveRadiance;
    outgoingLight = ((_e459 + _e460) + _e462);
    diffuseColor_1[3u] = 1f;
    let _e465 = outgoingLight;
    let _e467 = diffuseColor_1[3u];
    pc_fragColor = vec4<f32>(_e465.x, _e465.y, _e465.z, _e467);
    let _e474 = unnamed.turtleSurface[1u];
    let _e476 = unnamed.turtleWater;
    let _e478 = turtlePosition_1;
    let _e481 = unnamed.turtleSurface;
    waterHeight = (_e474 + dot(_e476.xz, (_e478.xz - _e481.xz)));
    let _e486 = waterHeight;
    let _e488 = turtlePosition_1[1u];
    depth = max(0f, (_e486 - _e488));
    let _e491 = depth;
    let _e495 = pc_fragColor;
    let _e497 = (_e495.xyz * exp((vec3<f32>(3f, 1.4f, 0.7f) * -(_e491))));
    pc_fragColor[0u] = _e497.x;
    pc_fragColor[1u] = _e497.y;
    pc_fragColor[2u] = _e497.z;
    let _e504 = pc_fragColor;
    let _e507 = unnamed.sceneFogColor;
    let _e509 = unnamed.sceneFog;
    let _e511 = vViewPosition_1;
    let _e519 = unnamed.sceneStorage;
    let _e520 = (mix(_e504.xyz, _e507, vec3((1f - exp((-(_e509) * length(_e511)))))) * _e519);
    pc_fragColor[0u] = _e520.x;
    pc_fragColor[1u] = _e520.y;
    pc_fragColor[2u] = _e520.z;
    return;
}

@fragment 
fn main(@location(4) vMapUv: vec2<f32>, @location(7) vRoughnessMapUv: vec2<f32>, @location(6) vMetalnessMapUv: vec2<f32>, @builtin(front_facing) gl_FrontFacing: bool, @location(8) vNormal: vec3<f32>, @location(0) vViewPosition: vec3<f32>, @location(5) vNormalMapUv: vec2<f32>, @location(1) vSceneWorld: vec3<f32>, @location(3) turtlePosition: vec3<f32>, @location(2) vSceneNormal: vec3<f32>) -> @location(0) vec4<f32> {
    vMapUv_1 = vMapUv;
    vRoughnessMapUv_1 = vRoughnessMapUv;
    vMetalnessMapUv_1 = vMetalnessMapUv;
    gl_FrontFacing_1 = gl_FrontFacing;
    vNormal_1 = vNormal;
    vViewPosition_1 = vViewPosition;
    vNormalMapUv_1 = vNormalMapUv;
    vSceneWorld_1 = vSceneWorld;
    turtlePosition_1 = turtlePosition;
    vSceneNormal_1 = vSceneNormal;
    main_1();
    let _e21 = pc_fragColor;
    return _e21;
}
