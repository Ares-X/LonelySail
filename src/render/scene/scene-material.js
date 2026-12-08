import {DirectionalLight,HemisphereLight} from 'three';

export const TEXTURED_PROP_RENDER_ORDER=10000;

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
export function shadeVoyageObject(shader,uniforms) {
  Object.assign(shader.uniforms,uniforms);
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>',`#include <common>
      uniform float sceneStorage, sceneWet, sceneFog;
      uniform vec3 sceneFogColor;`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,max(.18,roughnessFactor*.58),sceneWet);
      diffuseColor.rgb*=1.-.25*sceneWet;`)
    .replace('#include <colorspace_fragment>',`
      gl_FragColor.rgb=mix(gl_FragColor.rgb,sceneFogColor,1.-exp(-sceneFog*length(vViewPosition)))*sceneStorage;`);
}
