import { readAssetFile } from '../../startup/cover-state.js';
import {Matrix3,Vector3} from 'three';
import {parseGLTF, disposeVoyageObject} from './gltf-resource.js';
export {disposeVoyageObject} from './gltf-resource.js';

const preparedModels=new Map();
async function parseModel(url,signal) {
  let bytes;
  const downloaded=readAssetFile(url);
  if (downloaded) {
    const file=await downloaded;
    if (signal?.aborted) throw signal.reason;
    bytes=await file.arrayBuffer();
  } else {
    const response=await fetch(url,{signal});
    if (!response.ok) throw Error("Model download failed ("+response.status+')');
    bytes=await response.arrayBuffer();
  }
  return parseGLTF(bytes);
}

// Models fetched and parsed ahead of their first user (the diagnostic panel shows how many are still waiting).
export const preparedModelCount = () => preparedModels.size;

export function prepareVoyageModels(urls) {
  for (const url of urls) preparedModels.set(url,parseModel(url));
  return Promise.all(preparedModels.values()).then(()=>{});
}

export async function loadVoyageGLTF(url,signal) {
  if (signal?.aborted) throw signal.reason;
  // Each caller owns and disposes its own scene, including embedded bitmaps.
  // Transfer the first copy and parse subsequent instances from the retained bytes.
  const prepared=preparedModels.get(url);
  preparedModels.delete(url);
  const asset=await (prepared || parseModel(url,signal));
  if (signal?.aborted) {
    disposeVoyageObject(asset.scene);
    throw signal.reason;
  }
  return asset;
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
