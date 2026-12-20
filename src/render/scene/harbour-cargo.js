import sceneLabels from '../../core/scene-identifiers.js';
import {
  Box3,BufferGeometry,DoubleSide,Float32BufferAttribute,Group,
  Mesh,MeshBasicMaterial,PointLight,Vector3
} from 'three';
import {prepareProps} from '../props.js';
import {disposeVoyageObject,loadVoyageGLTF} from './asset-gltf.js';
import {chestDetail} from './harbour-chest-detail.js';
import {TEXTURED_PROP_RENDER_ORDER} from './scene-material.js';

// The walk and the shop apron share the berth's decoded glTFs, UVs and
// PBR maps. Each load stands on its own deck, in town coordinates.
// Entries are [x, z, yaw, scale]. The footprint holds half-extents and roundness.
const quayLoads={
  'assets/harbour/delivery-crate.glb':{apron:[[15.58,-62.93,.22,1.04]],footprint:[.40,.20,.34]},
  'assets/harbour/oak-barrel.glb':{pier:[[22.94,-48.85,.34,1.05]],apron:[[14.92,-63.17,-.17,.97],[20.85,-63.92,.25,1.13]],footprint:[.31,.31,1]},
  'assets/harbour/old-oak-bucket.glb':{pier:[[25.04,-49.33,-.45,1.03]],apron:[[16.32,-63.44,.41,1.12]],footprint:[.166,.151,1]},
  'assets/harbour/coiled-rope.glb':{pier:[[24.90,-48.54,-.68,1.32],[23.29,-46.06,.35,1.21]],footprint:[.225,.225,1]},
  'assets/harbour/rope-handled-chest.glb':{apron:[[20.83,-63.08,1.32,.88]],footprint:[.255,.557,.48]}
};

const supplies=[
  {name:sceneLabels["delivery-crate"],url:'assets/harbour/delivery-crate.glb',x:-1.43,z:3.25,yaw:.16},
  {name:sceneLabels["mooring-rope"],url:'assets/harbour/coiled-rope.glb',x:-1.24,z:5.86,yaw:-.22},
  {name:sceneLabels["landing-net"],url:'assets/harbour/landing-net.glb',x:-1.88,z:2.22,yaw:-.17},
  {name:sceneLabels["fruit-crate"],url:'assets/harbour/produce-crate.glb',x:1.49,z:4.45,yaw:-.21},
  {name:sceneLabels["oak-barrel"],url:'assets/harbour/oak-barrel.glb',x:-1.48,z:-1.31,yaw:.44},
  {name:sceneLabels["iron-hooped-oak-barrel"],url:'assets/harbour/old-oak-bucket.glb',x:-2.02,z:4.02,yaw:.36,footprint:[.166,.151,1]},
  {name:sceneLabels["rope-handled-sea-chest"],detail:true,url:'assets/harbour/rope-handled-chest.glb',x:-1.53,z:4.83,yaw:.14,footprint:[.255,.557,.48]}
];

// Soft contact occlusion grounds small cargo without a second shadow map.
function cargoContactMesh(specs,deck,look) {
  const positions=[], opacity=[], indices=[], sides=20;
  const rounded=(value,power)=>Math.sign(value)*Math.pow(Math.abs(value),power);
  for(const {x,z,yaw,lift=0,footprint:[width,depth,rounding]} of specs) {
    const start=opacity.length, cos=Math.cos(yaw), sin=Math.sin(yaw);
    for(const [ring,[scale,alpha]] of [[0,.30],[.76,.30],[1,.15],[1.33,0]].entries()) {
      for(let i=0;i<sides;i++) {
        const angle=i*Math.PI*2/sides;
        const u=scale*width*rounded(Math.cos(angle),rounding);
        const v=scale*depth*rounded(Math.sin(angle),rounding);
        positions.push(x+u*cos+v*sin,deck+.004+lift,z-u*sin+v*cos);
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
  // Its shader is src/render/props.js's contact variant (alpha by contactOpacity and the fog along the view).
  const material=new MeshBasicMaterial({side:DoubleSide,transparent:true,depthWrite:false});
  material.userData.scene=look;
  const mesh=new Mesh(geometry,material);
  mesh.matrixAutoUpdate=false;
  return mesh;
}

function buildCargo(scene,deck) {
  const controller=new AbortController(), {signal}=controller;
  const group=new Group(), models=new Group(), quay=new Group();
  group.name=sceneLabels["setsail-harbor-cargo-equipment"];
  quay.renderOrder=group.renderOrder=models.renderOrder=TEXTURED_PROP_RENDER_ORDER;
  models.matrixAutoUpdate=false;
  const lantern=new PointLight(0,0,11,2);
  // What the props' shaders read of the weather here (src/render/props.js). The sun and moon beams come from the voyage's own two
  // shadow layers: shadow() gives them.
  const look={storage:1,wet:0,fog:0,fogColor:[0,0,0],shadow:null};
  group.add(models,lantern,quay);
  scene.add(group);
  const contactSpecs=[],marketFeet=[];
  let state='loading', contact, detail;
  Promise.allSettled(supplies.map(async spec=>{
    const {scene:object}=await loadVoyageGLTF(spec.url,signal);
    if(signal.aborted) {disposeVoyageObject(object);return;}
    const bounds=new Box3().setFromObject(object);
    if(bounds.isEmpty()) {disposeVoyageObject(object);throw Error(spec.name+" has no drawable mesh");}
    const center=bounds.getCenter(new Vector3()), slot=new Group();
    object.position.sub(new Vector3(center.x,bounds.min.y,center.z));
    object.traverse(node=>{
      if(node.isGroup||node.isMesh) node.renderOrder=TEXTURED_PROP_RENDER_ORDER;
      if(node.isMesh) node.material.userData.scene=look;
    });
    prepareProps(object);
    slot.name=spec.name;
    slot.renderOrder=TEXTURED_PROP_RENDER_ORDER;
    slot.position.set(spec.x,deck+(spec.footprint ? .002 : .012),spec.z);slot.rotation.y=spec.yaw;
    slot.add(object);models.add(slot);
    const load=quayLoads[spec.url];
    if(load) {
      const [w,d,round]=load.footprint;
      for(const [placements,lift] of [[load.pier,0],[load.apron,.075]]) {
        for(const [x,z,yaw,scale] of placements??[]) {
          const copy=slot.clone();
          copy.position.set(x,lift+.012,z);
          copy.rotation.y=yaw;
          copy.scale.setScalar(scale);
          copy.traverse(node=>{if(node.isMesh)node.userData.quay=true;});
          quay.add(copy);
          marketFeet.push({x,z,yaw,lift,footprint:[w*scale,d*scale,round]});
        }
      }
    }
    if(spec.detail) detail=chestDetail(object,slot,bounds);
    if(spec.footprint) contactSpecs.push(spec);
  })).then(results=>{
    if(signal.aborted) return;
    const failed=results.filter(result=>result.status==='rejected');
    state=failed.length===0?'ready':models.children.length?'partial':'fallback';
    if(marketFeet.length) {
      const shade=cargoContactMesh(marketFeet,.01,look);
      prepareProps(shade);
      shade.userData.quay=true;
      quay.add(shade);
    }
    if(contactSpecs.length) {
      contact=cargoContactMesh(contactSpecs,deck,look);
      prepareProps(contact);
      group.add(contact);
    }
    if(failed.length) console.warn("Some Setsail Harbor cargo equipment did not load",failed.map(result=>result.reason));
  });
  return {
    group,models,quay,get detail(){return detail;},get assetState(){return state;},
    update({berth,sky,weather,storageScale,shadows,visible},shore) {
      models.visible=visible;
      if(contact)contact.visible=visible;
      quay.visible=!!shore;
      look.shore=shore;
      models.matrix.fromArray(berth.model);models.matrixWorldNeedsUpdate=true;
      if(contact) {contact.matrix.copy(models.matrix);contact.matrixWorldNeedsUpdate=true;}
      lantern.color.fromArray(berth.light.colour);lantern.position.fromArray(berth.light.lamp);
      lantern.intensity=berth.light.intensity*4.2;
      if(shore)quay.position.set(shore.offset[0],shore.deckY,shore.offset[1]);
      look.storage=storageScale;
      look.wet=weather.rain*.65;
      look.fog=weather.fog;
      look.fogColor=sky.fogCol;
      look.shadow=shadows;
    },
    // The models on the berth cast in the works' shadow layer (the contact patch is a decal on the deck they stand on, and does not).
    // How many models stand in the works' shadow layer; a change asks for a fresh cast.
    get casting() {return group.visible && models.visible ? models.children.length : 0;},
    dispose() {
      controller.abort();detail?.dispose();group.removeFromParent();disposeVoyageObject(group);group.clear();
    }
  };
}

export function harbourCargoScene(scene) {
  let cargo=null;
  function release() {
    if(!cargo) return;
    cargo.dispose();cargo=null;
  }
  return {
    get assetState(){return cargo?.assetState??'idle';},
    get models(){return cargo?.models??null;},
    get quay(){return cargo?.quay??null;},
    get casting() {return cargo?.casting ?? 0;},
    release,
    updateDetail(camera,height,budget) {cargo?.detail?.update(camera,height,budget);},
    prepare(frame,shore) {
      if(!frame) {release();return false;}
      if(!frame.visible && !shore) {
        if(cargo) cargo.group.visible=false;
        return false;
      }
      cargo??=buildCargo(scene,frame.berth.work.deck);
      cargo.group.visible=cargo.models.children.length>0;
      if(cargo.group.visible) cargo.update(frame,shore);
      return cargo.group.visible;
    }
  };
}
