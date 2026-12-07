// Close-range contents of the windward-pines clearing. The voyage provides
// terrain, trees, climate and a site-local fire sample for both colour passes.
import {DirectionalLight,Group,HemisphereLight,PointLight,Vector3} from 'three';
import {disposeCampProps,loadCampProps} from './camp-assets.js';
import {makeCampFurniture,makeHearthFallback} from './camp-furniture.js';

function campMaterial(material,uniforms,furniture) {
  // The shared FBO stores scene-linear light. The voyage composite applies
  // the display transform and exposure after the ocean and the camp meet.
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform float campStorage, campWet, campFog;
        uniform vec3 campFogColor;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,max(.18,roughnessFactor*.58),campWet);
        diffuseColor.rgb*=1.-.25*campWet;`)
      .replace('#include <colorspace_fragment>',`
        gl_FragColor.rgb=mix(gl_FragColor.rgb,campFogColor,1.-exp(-campFog*length(vViewPosition)))*campStorage;`);
    if(furniture) {
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 campMetres;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\ncampMetres=uv;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 campMetres;')
        .replace('#include <color_fragment>',`#include <color_fragment>
          float footprint=max(length(dFdx(campMetres)),length(dFdy(campMetres)));
          vec2 grain=sin(campMetres*vec2(748.,691.));
          diffuseColor.rgb*=1.-.045*grain.x*grain.y*(1.-smoothstep(.001,.007,footprint));`);
    }
  };
  material.customProgramCacheKey=()=>furniture?'pine-camp-furniture':'pine-camp-stone';
  material.needsUpdate=true;
}

function buildCamp(frame,countDraw) {
  const {site,roof,sample}=frame, base=site.ground(0,0);
  const ground=(x,z)=>site.ground(x,z)-base;
  const group=new Group(), props=new Group();
  group.name='风剪松岛营地';group.renderOrder=10000;
  const [ux,uz,vx,vz]=sample.roofAxes;
  props.matrix.makeBasis(new Vector3(ux,0,uz),new Vector3(0,1,0),new Vector3(vx,0,vz));
  props.matrixAutoUpdate=false;props.renderOrder=10000;group.add(props);
  const skyFill=new HemisphereLight(0,0,Math.PI), sun=new DirectionalLight(0,Math.PI), moon=new DirectionalLight(0,Math.PI);
  const fire=new PointLight(0,0,9,2);
  group.add(skyFill,sun,moon,fire);sun.target=moon.target=group;
  const uniforms={campStorage:{value:1},campWet:{value:0},campFog:{value:0},campFogColor:{value:new Vector3()}};
  const controller=new AbortController(), camp=makeCampFurniture(ground,roof), fallback=makeHearthFallback(ground);
  let pit=fallback,assetState='loading';
  function prepare(object,isFurniture=false) {
    object.traverse(node=>{
      if(node.isGroup) node.renderOrder=10000;
      if(!node.isMesh) return;
      node.renderOrder=10000;
      node.onAfterRender=countDraw;
      for(const material of Array.isArray(node.material)?node.material:[node.material]) campMaterial(material,uniforms,isFurniture);
    });
  }
  prepare(camp.furniture,true);prepare(fallback);props.add(camp.furniture,fallback);
  loadCampProps(controller.signal).then(asset=>{
    if(controller.signal.aborted) {disposeCampProps(asset);return;}
    asset.name='石圈火塘';prepare(asset);props.remove(fallback);disposeCampProps(fallback);
    pit=asset;props.add(pit);assetState='ready';
  }).catch(error=>{
    if(controller.signal.aborted) return;
    assetState='fallback';console.warn('营地石圈暂用岸石',error);
  });
  return {
    group, get assetState(){return assetState;},
    update({sample,sky,storageScale}) {
      const {firePoint,light,weather}=sample;
      group.position.set(firePoint[0],base,firePoint[2]);
      skyFill.color.fromArray(sky.ambTop).addScalar(weather.flash*.44);
      skyFill.groundColor.fromArray(sky.ambBot);
      sun.color.fromArray(sky.sunCol);sun.position.fromArray(sky.sunDir);
      moon.color.fromArray(sky.moonCol);moon.position.fromArray(sky.moonDir);
      fire.color.setRGB(light.red,light.green,light.blue);
      fire.position.set(light.localX,firePoint[1]-base+light.localY,light.localZ);
      fire.intensity=(light.intensity+.14*light.coalHeat)*.8;
      uniforms.campStorage.value=storageScale;
      uniforms.campWet.value=weather.wetOpen;
      uniforms.campFog.value=weather.fog;uniforms.campFogColor.value.fromArray(sky.fogCol);
      camp.setLogCount(sample.fire.addedLogs);
    },
    dispose() {
      controller.abort(); group.removeFromParent();
      disposeCampProps(pit); disposeCampProps(camp.furniture);group.clear();
    }
  };
}

export function campScene(scene) {
  let camp=null,visit=null,pass='main';
  const drawCounts={main:0,mirror:0},passCounts={main:0,mirror:0};
  function release() {if(camp) camp.dispose();camp=null;visit=null;}
  return {
    get active(){return !!camp;}, get assetState(){return camp?.assetState??'idle';}, get group(){return camp?.group??null;},
    drawCounts,passCounts,release,
    prepare(frame,mirrored) {
      if(!frame) {release(); return false;}
      if(visit!==frame.sample.visit) {
        release();
        camp=buildCamp(frame,()=>{drawCounts[pass]++;});
        scene.add(camp.group);visit=frame.sample.visit;
      }
      pass=mirrored?'mirror':'main';camp.update(frame);return true;
    },
    submitted() {passCounts[pass]++;}
  };
}
