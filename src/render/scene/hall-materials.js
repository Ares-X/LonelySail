import {beginCommands,generateMips,makeTexture,repeat,submitCommands,trilinear,uploadImage} from '../gpu.js';
import {loadVoyageGLTF} from './asset-gltf.js';

// One array for the building batch. Original glTF UVs tile outside [0,1],
// so each finish needs its own wrap and mip chain rather than an atlas.
export async function loadHall() {
  const {scene}=await loadVoyageGLTF('assets/harbour/timber-hall.glb');
  const maps=new Set();
  scene.traverse(o=>{if(o.isMesh && o.material.map)maps.add(o.material);});
  const texture=makeTexture({label:'Timber hall',size:[256,256,maps.size*3],
    format:'rgba8unorm',view:'2d-array',mips:true,target:true,filter:{...trilinear,...repeat,maxAnisotropy:4}});
  let layer=0;
  for(const mat of maps) {
    mat.userData.layer=layer;
    for(const map of [mat.map,mat.normalMap,mat.roughnessMap]) {
      uploadImage(texture,map.image,layer++);
      map.image.close?.();
    }
  }
  beginCommands();
  generateMips(texture,'timber hall mips');
  submitCommands();
  return {scene,texture};
}
