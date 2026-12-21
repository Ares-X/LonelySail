import sceneLabels from '../../core/scene-identifiers.js';
import {Matrix4,Source,Sphere,Vector3} from 'three';
import {prepareProps,setPropMinMip} from '../props.js';

const files=['assets/harbour/chest-detail-normal.jpg','assets/harbour/chest-detail-surface.jpg'];
const downloaded=new Map();
const names=['normalMap','aoMap','roughnessMap','metalnessMap'];
const turnTime=180;

async function readImage(url,signal) {
  let blob=downloaded.get(url);
  if(!blob) {
    const response=await fetch(url,{signal});
    if(!response.ok) throw Error("Sea-chest texture download failed ("+response.status+')');
    blob=await response.blob();
    downloaded.set(url,blob);
  }
  signal.throwIfAborted();
  return createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
}

export function chestDetail(root,slot,bounds) {
  const materials=new Set();
  root.traverse(node=>{if(node.isMesh) materials.add(node.material);});
  const base=[...materials].map(material=>[material,Object.fromEntries(names.map(name=>[name,material[name]]))]);
  const center=new Vector3(0,(bounds.max.y-bounds.min.y)*.5,0), radius=bounds.getBoundingSphere(new Sphere()).radius;
  const world=new Vector3(), offset=new Vector3(), clip=new Vector3(), view=new Matrix4();
  let request=null, high=null, wanted=false, minMip=2, lastMip=2, previous=0;

  function drop() {
    if(!high) return;
    for(const [material,maps] of base) Object.assign(material,maps);
    for(const texture of high.textures) texture.dispose();
    for(const image of high.images) image.close();
    high=null;
  }

  async function improve(controller) {
    const {signal}=controller;
    const results=await Promise.allSettled(files.map(url=>readImage(url,signal)));
    const images=results.filter(result=>result.status==='fulfilled').map(result=>result.value);
    if(signal.aborted || images.length!==files.length) {
      for(const image of images) image.close();
      if(!signal.aborted) console.warn("Keeping the original sea-chest material",results.find(result=>result.status==='rejected').reason);
      return;
    }
    const copies=new Map();
    for(const [material,maps] of base) for(const [name,source] of Object.entries(maps)) {
      if(!copies.has(source)) {
        const texture=source.clone();
        texture.source=new Source(images[name==='normalMap' ? 0 : 1]);
        texture.name=name==='normalMap' ? sceneLabels["high-resolution-sea-chest-normals"] : sceneLabels["high-resolution-sea-chest-material"];
        copies.set(source,texture);
      }
      material[name]=copies.get(source);
    }
    high={images,textures:[...copies.values()]};
    prepareProps(root);
    for(const texture of high.textures) setPropMinMip(texture,2);
    minMip=lastMip=2;
    previous=performance.now();
  }

  return {
    update(camera,height,budget) {
      world.copy(center).applyMatrix4(slot.matrixWorld);
      offset.set(world.x-camera.pos[0],world.y-camera.pos[1],world.z-camera.pos[2]);
      const distance=offset.length(), pixels=radius*height/(Math.tan(camera.fov*.5)*distance);
      let near=budget && pixels>(wanted ? 90 : 112);
      if(near && !wanted) {
        clip.copy(world).applyMatrix4(view.fromArray(camera.vp));
        const facing=offset.x*camera.dir[0]+offset.y*camera.dir[1]+offset.z*camera.dir[2]>0;
        near=facing && Math.abs(clip.x)<1.1 && Math.abs(clip.y)<1.1;
      }
      if(near!==wanted) {
        wanted=near;
        if(!near) {
          request?.abort();
          request=null;
        } else if(!high) {
          request=new AbortController();
          void improve(request);
        }
      }
      if(!high) return;
      const now=performance.now(), step=(now-previous)*2/turnTime;
      previous=now;
      minMip=wanted ? Math.max(0,minMip-step) : Math.min(2,minMip+step);
      if(!wanted && minMip===2) {
        drop();
        return;
      }
      const mip=Math.round(minMip*4)/4;
      if(mip===lastMip) return;
      lastMip=mip;
      for(const texture of high.textures) setPropMinMip(texture,mip);
    },
    dispose() {request?.abort();drop();}
  };
}
