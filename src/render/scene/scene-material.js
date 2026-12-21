import {DirectionalLight,HemisphereLight} from 'three';

export const TEXTURED_PROP_RENDER_ORDER=10000;

// Every textured prop reads the voyage's own prefiltered sky: it reflects it,
// and its sun and moon pass under the same clouds as the native solids. Until
// the voyage hands over its probe, the props keep plain hemisphere and sun light.
export const voyageSky={texture:null,scale:1,ready:0,cloudBase:0,sunDir:[0,0,0],moonDir:[0,0,0]};
export function updateVoyageSky(texture,scale,sky) {
  voyageSky.texture=texture;
  if (!texture) { voyageSky.ready=0; return; }
  voyageSky.scale=scale; voyageSky.ready=1; voyageSky.cloudBase=sky.cloudBase;
  voyageSky.sunDir=sky.sunDir; voyageSky.moonDir=sky.moonDir;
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
      fill.userData.horizonBias=sky.horizonBias;
      sun.color.fromArray(sky.sunCol); sun.position.fromArray(sky.sunDir);
      moon.color.fromArray(sky.moonCol); moon.position.fromArray(sky.moonDir);
      fill.visible=sun.visible=moon.visible=true;
    },
    hide() {
      fill.visible=sun.visible=moon.visible=false;
    }
  };
}
