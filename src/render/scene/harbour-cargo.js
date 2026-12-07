import {
  Box3,BufferGeometry,DirectionalLight,DoubleSide,ExternalTexture,Float32BufferAttribute,Group,HemisphereLight,
  Mesh,PointLight,ShaderMaterial,Vector3
} from 'three';
import {disposeVoyageObject,loadVoyageGLTF} from './asset-gltf.js';
import {shadeVoyageObject} from './scene-material.js';

const supplies=[
  {name:'交接木箱',url:'assets/harbour/delivery-crate.glb',x:-1.43,z:3.25,yaw:.16},
  {name:'缆绳',url:'assets/harbour/coiled-rope.glb',x:-1.24,z:5.86,yaw:-.22},
  {name:'抄网',url:'assets/harbour/landing-net.glb',x:-1.88,z:2.22,yaw:-.17},
  {name:'果箱',url:'assets/harbour/produce-crate.glb',x:1.49,z:4.45,yaw:-.21},
  {name:'橡木桶',url:'assets/harbour/oak-barrel.glb',x:-1.48,z:-1.31,yaw:.44},
  {name:'铁箍橡木桶',url:'assets/harbour/old-oak-bucket.glb',x:-2.02,z:4.02,yaw:.36,footprint:[.166,.151,1]},
  {name:'绳柄船箱',url:'assets/harbour/rope-handled-chest.glb',x:-1.53,z:4.83,yaw:.14,footprint:[.255,.557,.48]}
];

// Soft contact occlusion grounds small cargo without a second shadow map.
function cargoContactMesh(specs,deck,uniforms) {
  const positions=[], opacity=[], indices=[], sides=20;
  const rounded=(value,power)=>Math.sign(value)*Math.pow(Math.abs(value),power);
  for(const {x,z,yaw,footprint:[width,depth,rounding]} of specs) {
    const start=opacity.length, cos=Math.cos(yaw), sin=Math.sin(yaw);
    for(const [ring,[scale,alpha]] of [[0,.30],[.76,.30],[1,.15],[1.33,0]].entries()) {
      for(let i=0;i<sides;i++) {
        const angle=i*Math.PI*2/sides;
        const u=scale*width*rounded(Math.cos(angle),rounding);
        const v=scale*depth*rounded(Math.sin(angle),rounding);
        positions.push(x+u*cos+v*sin,deck+.004,z-u*sin+v*cos);
        opacity.push(alpha);
        if(ring) {
          const a=start+ring*sides+i, b=start+ring*sides+(i+1)%sides;
          indices.push(a-sides,a,b,b,b-sides,a-sides);
        }
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('contactOpacity',new Float32BufferAttribute(opacity,1));
  geometry.setIndex(indices);
  const material=new ShaderMaterial({
    uniforms,side:DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute float contactOpacity;
      varying vec2 contact;
      void main() {
        vec4 viewPoint=modelViewMatrix*vec4(position,1.);
        contact=vec2(contactOpacity,length(viewPoint.xyz));
        gl_Position=projectionMatrix*viewPoint;
      }`,
    fragmentShader:`
      uniform float sceneStorage, sceneFog;
      varying vec2 contact;
      void main() {
        gl_FragColor=vec4(vec3(.0001*sceneStorage),contact.x*exp(-sceneFog*contact.y));
      }`
  });
  const mesh=new Mesh(geometry,material);
  mesh.matrixAutoUpdate=false;
  return mesh;
}

function buildCargo(scene,deck,shadows) {
  const controller=new AbortController(), {signal}=controller;
  const group=new Group(), models=new Group();
  group.name='起航港货具';
  group.renderOrder=models.renderOrder=10000;
  models.matrixAutoUpdate=false;
  const fill=new HemisphereLight(0,0,Math.PI), sun=new DirectionalLight(0,Math.PI), moon=new DirectionalLight(0,Math.PI);
  const lantern=new PointLight(0,0,11,2);
  const uniforms={sceneStorage:{value:1},sceneWet:{value:0},sceneFog:{value:0},sceneFogColor:{value:new Vector3()}};
  // The sun and moon beams come from the voyage's own two shadow layers.
  if (shadows) Object.assign(uniforms,{uBoatShadow:{value:null},uLightVP:{value:null},uWorksLightVP:{value:null},
    uWorksReady:{value:0},uWorksTexel:{value:0},uWorksDepth:{value:0},uSceneSunDir:{value:new Vector3()},uSceneMoonDir:{value:new Vector3()}});
  group.add(models,fill,sun,moon,lantern);
  scene.add(group);
  const contactSpecs=[];
  let state='loading', contact;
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
        material.onBeforeCompile=shader=>shadeVoyageObject(shader,uniforms,!!shadows);
        material.customProgramCacheKey=()=> 'harbour-cargo'+(shadows?'-shadow':'');
      }
    });
    slot.name=spec.name;
    slot.renderOrder=10000;
    slot.position.set(spec.x,deck+(spec.footprint ? .002 : .012),spec.z);slot.rotation.y=spec.yaw;
    slot.add(object);models.add(slot);
    if(spec.footprint) contactSpecs.push(spec);
  })).then(results=>{
    if(signal.aborted) return;
    const failed=results.filter(result=>result.status==='rejected');
    state=failed.length===0?'ready':models.children.length?'partial':'fallback';
    if(contactSpecs.length) {
      contact=cargoContactMesh(contactSpecs,deck,uniforms);
      group.add(contact);
    }
    if(failed.length) console.warn('起航港货具部分未载入',failed.map(result=>result.reason));
  });
  return {
    group,models,get assetState(){return state;},
    update({berth,sky,weather,flash,storageScale}) {
      models.matrix.fromArray(berth.model);models.matrixWorldNeedsUpdate=true;
      if(contact) {contact.matrix.copy(models.matrix);contact.matrixWorldNeedsUpdate=true;}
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
      if (shadows) {
        const fit=shadows();
        if (fit.shadow) {
          // The voyage owns the depth array; Three only binds it to its own sampler.
          uniforms.uBoatShadow.value ??= new ExternalTexture(fit.shadow);
          uniforms.uLightVP.value=fit.vessel; uniforms.uWorksLightVP.value=fit.works;
          uniforms.uWorksReady.value=fit.ready; uniforms.uWorksTexel.value=fit.texel; uniforms.uWorksDepth.value=fit.depth;
          uniforms.uSceneSunDir.value.fromArray(sky.sunDir); uniforms.uSceneMoonDir.value.fromArray(sky.moonDir);
        }
      }
    },
    // The models on the berth cast in the works' shadow layer. The contact patch
    // stays out while they do: it is a decal on the deck they stand on.
    get casting() {return group.visible && models.children.length>0;},
    setCast(on) {if (contact) contact.visible=!on;},
    dispose() {
      controller.abort();group.removeFromParent();disposeVoyageObject(group);group.clear();
    }
  };
}

export function harbourCargoScene(scene,renderer,shadows) {
  let cargo=null;
  function release() {
    if(!cargo) return;
    cargo.dispose();renderer.renderLists.dispose();cargo=null;
  }
  return {
    get assetState(){return cargo?.assetState??'idle';},
    get models(){return cargo?.models??null;},
    get casting() {return !!cargo?.casting;},
    setCast(on) {cargo?.setCast(on);},
    release,
    prepare(frame) {
      if(!frame) {release();return false;}
      if(!frame.visible) {
        if(cargo) cargo.group.visible=false;
        return false;
      }
      cargo??=buildCargo(scene,frame.berth.work.deck,shadows);
      cargo.group.visible=cargo.models.children.length>0;
      if(cargo.group.visible) cargo.update(frame);
      return cargo.group.visible;
    }
  };
}
