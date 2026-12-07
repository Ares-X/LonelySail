import {AnimationMixer,DirectionalLight,Group,HemisphereLight,Vector3} from 'three';
import {disposeVoyageObject,loadVoyageGLTF} from './asset-gltf.js';
import {shadeVoyageObject} from './scene-material.js';

const turtleURL='assets/wildlife/green-sea-turtle.glb';

function turtleMaterial(material,uniforms) {
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 turtlePosition;')
      .replace('#include <skinning_vertex>',`#include <skinning_vertex>
        turtlePosition=(modelMatrix*vec4(transformed,1.)).xyz;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform vec3 turtleSurface,turtleWater;
        varying vec3 turtlePosition;`)
      .replace('#include <colorspace_fragment>',`
        float waterHeight=turtleSurface.y+dot(turtleWater.xz,turtlePosition.xz-turtleSurface.xz);
        float depth=max(0.,waterHeight-turtlePosition.y);
        gl_FragColor.rgb*=exp(-depth*vec3(3.,1.4,.7));
        #include <colorspace_fragment>`);
    shadeVoyageObject(shader,uniforms);
  };
  material.customProgramCacheKey=()=> 'green-sea-turtle';
  material.needsUpdate=true;
}

export function seaTurtleScene(scene,renderer) {
  const group=new Group(), skyFill=new HemisphereLight(0,0,Math.PI);
  const sun=new DirectionalLight(0,Math.PI), moon=new DirectionalLight(0,Math.PI);
  group.name='绿海龟';group.renderOrder=10000;group.visible=false;
  group.add(skyFill,sun,moon);scene.add(group);
  const uniforms={
    sceneFog:{value:0},sceneWet:{value:.16},sceneStorage:{value:1},sceneFogColor:{value:new Vector3()},
    turtleSurface:{value:new Vector3()},turtleWater:{value:new Vector3()}
  };
  let controller,asset,mixer,swim,glide,poseTime,draws=0,state='idle';

  function start() {
    const request=new AbortController();
    controller=request;state='loading';
    loadVoyageGLTF(turtleURL,request.signal).then(gltf=>{
      if (request.signal.aborted) { disposeVoyageObject(gltf.scene);return; }
      const swimClip=gltf.animations.find(clip=>clip.name==='swim');
      const glideClip=gltf.animations.find(clip=>clip.name==='glide');
      if (!swimClip || !glideClip) {disposeVoyageObject(gltf.scene);throw Error('绿海龟模型缺少游动和滑行动作');}
      asset=gltf.scene;
      asset.rotation.order='YXZ';
      asset.traverse(node=>{
        if(node.isGroup || node.isMesh) node.renderOrder=10000;
        if(!node.isMesh) return;
        // A skinned bound taken in one pose may cut off a flipper in another.
        // The voyage already culls a box enclosing the whole animal.
        node.frustumCulled=false;
        for(const m of Array.isArray(node.material)?node.material:[node.material]) turtleMaterial(m,uniforms);
        node.onAfterRender=()=>draws++;
      });
      mixer=new AnimationMixer(asset);
      swim=mixer.clipAction(swimClip).play();glide=mixer.clipAction(glideClip).play();
      poseTime=NaN;group.add(asset);state='ready';
    }).catch(error=>{
      if (request.signal.aborted) return;
      state='fallback';console.warn('绿海龟素材暂不可用',error);
    });
  }
  function release() {
    controller?.abort();controller=null;
    group.visible=false;state='idle';
    if(!asset) return;
    mixer.stopAllAction();mixer.uncacheRoot(asset);
    asset.removeFromParent();disposeVoyageObject(asset);
    asset=mixer=swim=glide=null;
    renderer.renderLists.dispose();
  }
  return {
    get assetState(){return state;},get drawCount(){return draws;},release,
    prepare(frame,mirrored) {
      group.visible=false;
      if(mirrored) return false;
      if(!frame) {release();return false;}
      if(state==='idle') start();
      if(!frame.visible || state!=='ready') return false;
      const {p,sea,yaw,pitch,roll,time,surface,slopeX,slopeZ,sky,weather,flash,storageScale}=frame;
      if (poseTime!==time) {
        poseTime=time;
        swim.setEffectiveWeight(1-.88*surface);
        glide.setEffectiveWeight(.88*surface);
        mixer.setTime(time);
        asset.position.fromArray(p);
        asset.rotation.set(-pitch,yaw,roll);
      }
      skyFill.color.fromArray(sky.ambTop).addScalar(flash*.44);
      skyFill.groundColor.fromArray(sky.ambBot);
      sun.color.fromArray(sky.sunCol);sun.position.fromArray(sky.sunDir);
      moon.color.fromArray(sky.moonCol);moon.position.fromArray(sky.moonDir);
      uniforms.sceneStorage.value=storageScale;
      uniforms.sceneFog.value=weather.fog;uniforms.sceneFogColor.value.fromArray(sky.fogCol);
      uniforms.turtleSurface.value.set(p[0],sea,p[2]);
      uniforms.turtleWater.value.set(slopeX,0,slopeZ);
      group.visible=true;return true;
    }
  };
}
