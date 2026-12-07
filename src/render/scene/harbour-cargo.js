import {Box3,DirectionalLight,Group,HemisphereLight,PointLight,Vector3} from 'three';
import {disposeVoyageObject,loadVoyageGLTF} from './asset-gltf.js';
import {shadeVoyageObject} from './scene-material.js';

const supplies=[
  {name:'交接木箱',url:'assets/harbour/delivery-crate.glb',x:-1.43,z:3.25,yaw:.16},
  {name:'缆绳',url:'assets/harbour/coiled-rope.glb',x:-1.24,z:5.86,yaw:-.22},
  {name:'抄网',url:'assets/harbour/landing-net.glb',x:-1.88,z:2.22,yaw:-.17},
  {name:'果箱',url:'assets/harbour/produce-crate.glb',x:1.49,z:4.45,yaw:-.21},
  {name:'橡木桶',url:'assets/harbour/oak-barrel.glb',x:-1.48,z:-1.31,yaw:.44},
  {name:'铁箍橡木桶',url:'assets/harbour/old-oak-bucket.glb',x:-2.02,z:4.02,yaw:.36},
  {name:'绳柄船箱',url:'assets/harbour/rope-handled-chest.glb',x:-1.53,z:4.83,yaw:.14}
];

function buildCargo(scene,deck) {
  const controller=new AbortController(), {signal}=controller;
  const group=new Group(), models=new Group();
  group.name='起航港货具';
  group.renderOrder=models.renderOrder=10000;
  models.matrixAutoUpdate=false;
  const fill=new HemisphereLight(0,0,Math.PI), sun=new DirectionalLight(0,Math.PI), moon=new DirectionalLight(0,Math.PI);
  const lantern=new PointLight(0,0,11,2);
  const uniforms={sceneStorage:{value:1},sceneWet:{value:0},sceneFog:{value:0},sceneFogColor:{value:new Vector3()}};
  group.add(models,fill,sun,moon,lantern);
  scene.add(group);
  let state='loading';
  Promise.allSettled(supplies.map(async spec=>{
    const {scene:object}=await loadVoyageGLTF(spec.url,signal);
    if(signal.aborted) {disposeVoyageObject(object);return;}
    const bounds=new Box3().setFromObject(object);
    if(bounds.isEmpty()) {disposeVoyageObject(object);throw Error(spec.name+'缺少可绘制网格');}
    const center=bounds.getCenter(new Vector3()), slot=new Group();
    object.position.sub(new Vector3(center.x,bounds.min.y,center.z));
    object.traverse(node=>{
      // The borrowed berth geometry binds its uniforms before Three changes
      // programs. Complete those draws before entering textured materials.
      if(node.isGroup||node.isMesh) node.renderOrder=10000;
      if(!node.isMesh) return;
      for(const material of Array.isArray(node.material)?node.material:[node.material]) {
        material.onBeforeCompile=shader=>shadeVoyageObject(shader,uniforms);
        material.customProgramCacheKey=()=> 'harbour-cargo';
      }
    });
    slot.name=spec.name;
    slot.renderOrder=10000;
    slot.position.set(spec.x,deck+.012,spec.z);slot.rotation.y=spec.yaw;
    slot.add(object);models.add(slot);
  })).then(results=>{
    if(signal.aborted) return;
    const failed=results.filter(result=>result.status==='rejected');
    state=failed.length===0?'ready':models.children.length?'partial':'fallback';
    if(failed.length) console.warn('起航港货具部分未载入',failed.map(result=>result.reason));
  });
  return {
    group,models,get assetState(){return state;},
    update({berth,sky,weather,flash,storageScale}) {
      models.matrix.fromArray(berth.model);models.matrixWorldNeedsUpdate=true;
      fill.color.fromArray(sky.ambTop).addScalar(flash*.44);
      fill.groundColor.fromArray(sky.ambBot);
      sun.color.fromArray(sky.sunCol);sun.position.fromArray(sky.sunDir);
      moon.color.fromArray(sky.moonCol);moon.position.fromArray(sky.moonDir);
      lantern.color.fromArray(berth.light.colour);lantern.position.fromArray(berth.light.lamp);
      lantern.intensity=berth.light.intensity*4.2;
      uniforms.sceneStorage.value=storageScale;
      uniforms.sceneWet.value=weather.rain*.65;
      uniforms.sceneFog.value=weather.fog;
      uniforms.sceneFogColor.value.fromArray(sky.fogCol);
    },
    dispose() {
      controller.abort();group.removeFromParent();disposeVoyageObject(models);group.clear();
    }
  };
}

export function harbourCargoScene(scene,renderer) {
  let cargo=null;
  function release() {
    if(!cargo) return;
    cargo.dispose();renderer.renderLists.dispose();cargo=null;
  }
  return {
    get assetState(){return cargo?.assetState??'idle';},
    get models(){return cargo?.models??null;},
    release,
    prepare(frame) {
      if(!frame) {release();return false;}
      if(!frame.visible) {
        if(cargo) cargo.group.visible=false;
        return false;
      }
      cargo??=buildCargo(scene,frame.berth.work.deck);
      cargo.group.visible=cargo.models.children.length>0;
      if(cargo.group.visible) cargo.update(frame);
      return cargo.group.visible;
    }
  };
}
