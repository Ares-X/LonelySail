import sceneLabels from '../../core/scene-identifiers.js';
import {AnimationMixer,Group} from 'three';
import {prepareProps} from '../props.js';
import {disposeVoyageObject,loadVoyageGLTF} from './asset-gltf.js';
import {TEXTURED_PROP_RENDER_ORDER} from './scene-material.js';

const turtleURL='assets/wildlife/green-sea-turtle.glb';

export function seaTurtleScene(scene) {
  const group=new Group();
  group.name=sceneLabels["green-sea-turtle"];group.renderOrder=TEXTURED_PROP_RENDER_ORDER;group.visible=false;
  scene.add(group);
  // What the props' shaders read of the weather here (src/render/props.js), and where the water stands against the turtle.
  const look={storage:1,wet:.16,fog:0,fogColor:[0,0,0],uniforms:{turtleSurface:[0,0,0],turtleWater:[0,0,0]}};
  let controller,asset,mixer,swim,glide,poseTime,state='idle';

  function start() {
    const request=new AbortController();
    controller=request;state='loading';
    loadVoyageGLTF(turtleURL,request.signal).then(gltf=>{
      if (request.signal.aborted) { disposeVoyageObject(gltf.scene);return; }
      const swimClip=gltf.animations.find(clip=>clip.name==='swim');
      const glideClip=gltf.animations.find(clip=>clip.name==='glide');
      if (!swimClip || !glideClip) {disposeVoyageObject(gltf.scene);throw Error("The green sea turtle model has no swim or glide animation");}
      asset=gltf.scene;
      asset.rotation.order='YXZ';
      asset.traverse(node=>{
        if(node.isGroup || node.isMesh) node.renderOrder=TEXTURED_PROP_RENDER_ORDER;
        if(!node.isMesh) return;
        // A skinned bound taken in one pose may cut off a flipper in another.
        // The voyage already culls a box enclosing the whole animal.
        node.frustumCulled=false;
        node.material.userData.scene=look;
      });
      prepareProps(asset);
      mixer=new AnimationMixer(asset);
      swim=mixer.clipAction(swimClip).play();glide=mixer.clipAction(glideClip).play();
      poseTime=NaN;group.add(asset);state='ready';
    }).catch(error=>{
      if (request.signal.aborted) return;
      state='fallback';console.warn("The green sea turtle asset is unavailable",error);
    });
  }
  function release() {
    controller?.abort();controller=null;
    group.visible=false;state='idle';
    if(!asset) return;
    mixer.stopAllAction();mixer.uncacheRoot(asset);
    asset.removeFromParent();disposeVoyageObject(asset);
    asset=mixer=swim=glide=null;
  }
  return {
    get assetState(){return state;},release,
    prepare(frame,mirrored) {
      group.visible=false;
      if(mirrored) return false;
      if(!frame) {release();return false;}
      if(state==='idle') start();
      if(!frame.visible || state!=='ready') return false;
      const {p,sea,yaw,pitch,roll,time,surface,slopeX,slopeZ,sky,weather,storageScale}=frame;
      if (poseTime!==time) {
        poseTime=time;
        swim.setEffectiveWeight(1-.88*surface);
        glide.setEffectiveWeight(.88*surface);
        mixer.setTime(time);
        asset.position.fromArray(p);
        asset.rotation.set(-pitch,yaw,roll);
      }
      look.storage=storageScale;
      look.fog=weather.fog;look.fogColor=sky.fogCol;
      look.uniforms.turtleSurface=[p[0],sea,p[2]];
      look.uniforms.turtleWater=[slopeX,0,slopeZ];
      group.visible=true;return true;
    }
  };
}
