import {Matrix3,Vector3} from 'three';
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

// Pack static glTF geometry for props that use the voyage hull shader.
export async function loadVoyageSolid(url,pickMaterial) {
  const {scene}=await loadVoyageGLTF(url);
  try {
    const positions=[],normals=[],colors=[],materials=[],indices=[];
    const point=new Vector3(),normal=new Vector3(),normalMatrix=new Matrix3();
    scene.updateMatrixWorld(true);
    scene.traverse(node=>{
      if(!node.isMesh) return;
      const {geometry,material,matrixWorld}=node, offset=materials.length;
      const {position,normal:sourceNormal,color}=geometry.attributes;
      normalMatrix.getNormalMatrix(matrixWorld);
      const finish=pickMaterial(material.name), tint=material.color;
      for(let i=0;i<position.count;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(matrixWorld);
        normal.fromBufferAttribute(sourceNormal,i).applyNormalMatrix(normalMatrix);
        positions.push(point.x,point.y,point.z);
        normals.push(normal.x,normal.y,normal.z);
        colors.push(tint.r*(color ? color.getX(i) : 1),tint.g*(color ? color.getY(i) : 1),
          tint.b*(color ? color.getZ(i) : 1));
        materials.push(finish);
      }
      const index=geometry.index, reverse=matrixWorld.determinant()<0, count=index?.count ?? position.count;
      const vertex=i=>offset+(index ? index.getX(i) : i);
      for(let i=0;i<count;i+=3)
        indices.push(vertex(i),vertex(i+(reverse?2:1)),vertex(i+(reverse?1:2)));
    });
    if(!indices.length) throw Error('No drawable triangles');
    return {positions,normals,colors,materials,indices:new Uint32Array(indices)};
  } finally {
    disposeVoyageObject(scene);
  }
}
