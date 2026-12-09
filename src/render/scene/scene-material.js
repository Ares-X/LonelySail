import {DirectionalLight,ExternalTexture,HemisphereLight,ShaderChunk,Vector3} from 'three';
import {HAS_FLOAT} from '../context.js';
import {BOAT_SHADOW,CLOUD_LIGHT} from '../../shaders/sky.js';

const directionalLightInfo='getDirectionalLightInfo( directionalLight, directLight );';
if (ShaderChunk.lights_fragment_begin.split(directionalLightInfo).length!==2)
  throw Error('Three changed its directional light loop');

export const TEXTURED_PROP_RENDER_ORDER=10000;

// Every textured prop reads the voyage's own prefiltered sky: it reflects it,
// and its sun and moon pass under the same clouds as the native solids. Until
// the voyage hands over its probe, the props keep plain hemisphere and sun light.
const voyageSky={uSkyReflection:{value:null},sceneSkyScale:{value:1},sceneSkyReady:{value:0},
  uCloudBase:{value:0},uSceneSunDir:{value:new Vector3()},uSceneMoonDir:{value:new Vector3()}};
export function updateVoyageSky(texture,scale,sky) {
  if (!texture) { voyageSky.sceneSkyReady.value=0; return; }
  if (voyageSky.uSkyReflection.value?.sourceTexture!==texture) voyageSky.uSkyReflection.value=new ExternalTexture(texture);
  voyageSky.sceneSkyScale.value=scale; voyageSky.sceneSkyReady.value=1; voyageSky.uCloudBase.value=sky.cloudBase;
  voyageSky.uSceneSunDir.value.fromArray(sky.sunDir); voyageSky.uSceneMoonDir.value.fromArray(sky.moonDir);
}

// One shared sky-light rig illuminates all textured Three sub-scenes in the
// harbour Scene without doubling sunlight when multiple groups are visible.
export function createVoyageSkyRig(scene) {
  const fill=new HemisphereLight(0,0,Math.PI);
  const sun=new DirectionalLight(0,Math.PI);
  const moon=new DirectionalLight(0,Math.PI);
  fill.visible=sun.visible=moon.visible=false;
  scene.add(fill,sun,moon);
  return {
    update(sky,flash=0) {
      fill.color.fromArray(sky.ambTop).addScalar(flash*.44);
      fill.groundColor.fromArray(sky.ambBot);
      sun.color.fromArray(sky.sunCol); sun.position.fromArray(sky.sunDir);
      moon.color.fromArray(sky.moonCol); moon.position.fromArray(sky.moonDir);
      fill.visible=sun.visible=moon.visible=true;
    },
    hide() {
      fill.visible=sun.visible=moon.visible=false;
    }
  };
}

// The voyage composites scene-linear colour and applies exposure after the
// ocean. Match its storage encoding, distance fog and rain-darkened surfaces.
// A shaded prop also reads the voyage's two shadow layers: the first directional
// light is the sun and the second the moon, each taking its own beam.
export function shadeVoyageObject(shader,uniforms,shadows=false) {
  Object.assign(shader.uniforms,uniforms,voyageSky);
  const insert=(source,anchor,code)=>{
    if (source.split(anchor).length!==2) throw Error('Three changed its '+anchor.trim()+' chunk');
    return source.replace(anchor,()=>anchor+code);
  };
  shader.vertexShader=insert(shader.vertexShader,'#include <common>','\nvarying vec3 vSceneWorld, vSceneNormal;');
  shader.vertexShader=insert(shader.vertexShader,'#include <beginnormal_vertex>',
    '\nvSceneNormal=normalize(mat3(modelMatrix)*objectNormal);');
  shader.vertexShader=insert(shader.vertexShader,'#include <begin_vertex>',
    '\nvSceneWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=insert(shader.fragmentShader,'#include <common>',`
      uniform float sceneStorage, sceneWet, sceneFog;
      uniform vec3 sceneFogColor;
      uniform float sceneSkyScale, sceneSkyReady;
      uniform vec3 uSceneSunDir, uSceneMoonDir;
      ${HAS_FLOAT?'':'#define storageScale vec3(sceneSkyScale)'}
      ${CLOUD_LIGHT}
      varying vec3 vSceneWorld, vSceneNormal;`);
  if (shadows) shader.fragmentShader=insert(shader.fragmentShader,'#include <common>',
    '\n'+BOAT_SHADOW);
  shader.fragmentShader=insert(shader.fragmentShader,'#include <roughnessmap_fragment>',`
      roughnessFactor=mix(roughnessFactor,max(.18,roughnessFactor*.58),sceneWet);
      diffuseColor.rgb*=1.-.25*sceneWet;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',()=>`
      vec2 sceneBeam=sceneSkyReady>.5?cloudLightAt(vSceneWorld-cameraPosition,uSceneSunDir,uSceneMoonDir,vec2(1.)):vec2(1.);
      ${shadows?'sceneBeam*=solidLightAt(vSceneWorld,normalize(vSceneNormal),uSceneSunDir,uSceneMoonDir);':''}
      ${ShaderChunk.lights_fragment_begin.replace(directionalLightInfo,
        `${directionalLightInfo}
		directLight.color*=UNROLLED_LOOP_INDEX==0?sceneBeam.x:sceneBeam.y;`)}`);
  // Three weighs the sky by its own Fresnel and roughness, as an environment map.
  // Below the horizon the ray meets the darker sea beside the prop.
  shader.fragmentShader=insert(shader.fragmentShader,'#include <lights_fragment_maps>',`
      #if defined( RE_IndirectSpecular )
        vec3 skyRay=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
        radiance+=sceneSkyReady*skyRadianceAt(skyProbeUV(skyRay),mix(1.4,5.,sqrt(material.roughness)))
          *mix(.3,1.,smoothstep(-.3,.16,skyRay.y));
      #endif`);
  // The voyage encodes the scene itself: Three's output conversion gives way to the fog.
  const colorspace='#include <colorspace_fragment>';
  if (shader.fragmentShader.split(colorspace).length!==2) throw Error('Three changed its colorspace chunk');
  shader.fragmentShader=shader.fragmentShader.replace(colorspace,()=>`
      gl_FragColor.rgb=mix(gl_FragColor.rgb,sceneFogColor,1.-exp(-sceneFog*length(vViewPosition)))*sceneStorage;`);
}
