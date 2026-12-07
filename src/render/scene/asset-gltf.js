import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export async function loadVoyageGLTF(url,signal) {
  const response=await fetch(url,{signal});
  if(!response.ok) throw Error('模型读取失败 ('+response.status+')');
  const asset=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'');
  if(signal?.aborted) {
    disposeVoyageObject(asset.scene);
    throw signal.reason;
  }
  return asset;
}

export function disposeVoyageObject(group) {
  const geometries=new Set(), materials=new Set(), textures=new Set(), images=new Set(), skeletons=new Set();
  group.traverse(node=>{
    if(node.geometry) geometries.add(node.geometry);
    if(node.skeleton) skeletons.add(node.skeleton);
    if(node.material) for(const material of Array.isArray(node.material)?node.material:[node.material])
      materials.add(material);
  });
  for(const skeleton of skeletons) skeleton.dispose();
  for(const geometry of geometries) geometry.dispose();
  for(const material of materials) {
    for(const value of Object.values(material)) if(value?.isTexture) textures.add(value);
    material.dispose();
  }
  for(const texture of textures) {
    if(texture.image?.close) images.add(texture.image);
    texture.dispose();
  }
  for(const image of images) image.close();
}
