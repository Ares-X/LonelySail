import sceneLabels from '../../core/scene-identifiers.js';
// Close-range contents of a camping beach. The voyage provides terrain,
// trees, climate and a site-local fire sample for both colour passes.
import {Group,PointLight,Vector3} from 'three';
import {beachGround} from './beach-ground.js';
import {stormPetrels} from './storm-petrels.js';
import {measureRim} from '../fire-shade.js';
import {prepareProps} from '../props.js';
import {disposeCampProps,loadCampProps} from './camp-assets.js';
import {makeCampGrill} from './camp-grill.js';
import {makeArmful,makeCampFurniture,makeFallenWood,makeKeepsake,makeHearth,makeHearthFallback,makePlot} from './camp-furniture.js';
import {TEXTURED_PROP_RENDER_ORDER} from './scene-material.js';
import {CampCooking,CampLife,CampShore} from '../../voyage/aboard.js';
import {Cam} from '../../voyage/camera.js';
import {campRoof} from '../../world/camp-canopy-layout.js';
import {Globe} from '../../world/geography.js';
import {Waves} from '../../world/waves.js';

// What the props' shaders read of the weather here (src/render/props.js), in the open and under the canvas.
// sand is the colour of the ground, which throws the light of sun and sky back at whatever stands on it, and how much of it lies open.
function weatherLook(sand) { return {storage:1,wet:0,fog:0,fogColor:[0,0,0],sand}; }
const sands={pine:[.17,.12,.075],palm:[.47,.405,.305],basalt:[.05,.052,.055],mangrove:[.235,.196,.138],ice:[.56,.6,.65]};
function dress(object,look) {
  object.traverse(node=>{
    if(node.isGroup) node.renderOrder=TEXTURED_PROP_RENDER_ORDER;
    if(!node.isMesh) return;
    node.renderOrder=TEXTURED_PROP_RENDER_ORDER;
    node.material.userData.scene=look;
  });
  return object;
}
// A group in the metres of the beach or of the camp. Only its objects are site-local; the shared sky rig stays world-aligned.
function siteGroup([ux,uz,vx,vz]) {
  const group=new Group();
  group.matrix.makeBasis(new Vector3(ux,0,uz),new Vector3(0,1,0),new Vector3(vx,0,vz));
  group.matrixAutoUpdate=false;group.renderOrder=TEXTURED_PROP_RENDER_ORDER;
  return group;
}

// What a visit finds on the beach before any camp: the undergrowth, the wood lying about, and what the captain carries.
function buildShore(beach,look) {
  const base=beach.ground(0,0), ground=(x,z)=>beach.ground(x,z)-base;
  const props=siteGroup(beach.axes), hands=new Group();
  const growth=beachGround(beach);
  props.add(growth.group);
  const fallen=new Group(), armful=dress(makeArmful(),look), plot=dress(makePlot(),look);
  props.add(fallen,plot);hands.add(armful);
  armful.matrixAutoUpdate=plot.matrixAutoUpdate=false;armful.frustumCulled=false;
  let littered=null, trodden, washed=null, find=null;
  function litter({pieces,lying}) {
    if(pieces!==littered) {
      for(const mesh of fallen.children)disposeCampProps(mesh);
      fallen.clear();littered=pieces;
      for(const piece of pieces){const mesh=makeFallenWood(ground,piece);mesh.userData.id=piece.id;fallen.add(mesh);}
      dress(fallen,look);
    }
    for(const mesh of fallen.children)mesh.visible=lying.some(({id})=>id===mesh.userData.id);
  }
  // The one thing a tide has left besides, until it is picked up.
  function strand(thing) {
    if(thing===washed)return;
    if(find) {props.remove(find);disposeCampProps(find);}
    washed=thing;find=thing && dress(makeKeepsake(ground,thing),look);
    if(find)props.add(find);
  }
  const ahead=new Vector3(), right=new Vector3(), over=new Vector3(), away=new Vector3();
  // The arms follow the eyes only part of the way down and up, and swing a little with each step.
  function carry(wood) {
    armful.show(CampShore.seated ? 0 : wood.carried);
    if(!armful.visible)return;
    ahead.fromArray(Cam.dir);right.set(-ahead.z,0,ahead.x).normalize();
    const low=Math.min(0,Math.asin(ahead.y))*.72, sway=.012*CampShore.gaitAmount*Math.sin(CampShore.stride*.5);
    ahead.set(right.z*Math.cos(low),Math.sin(low),-right.x*Math.cos(low));over.crossVectors(right,ahead);
    armful.matrix.makeBasis(right,over,ahead).setPosition(Cam.pos[0]+right.x*sway,Cam.pos[1]-Math.abs(sway)*.5-CampShore.bob*.4,Cam.pos[2]+right.z*sway);
    armful.matrixWorldNeedsUpdate=true;
  }
  // The cord lies on the slope of the ground it would take.
  function layOut(at) {
    plot.visible=!!at && !at.refusal;
    if(!plot.visible)return;
    const {u,v}=at, {uMin,uMax,vMin,vMax}=campRoof, half=(vMin+vMax)*.5, y=(du,dv)=>ground(u+du,v+dv);
    right.set(uMax-uMin,y(uMax,half)-y(uMin,half),0).normalize();
    away.set(0,y(-1.6,vMax)-y(-1.6,0),vMax).normalize();
    over.crossVectors(away,right).normalize();right.crossVectors(over,away);
    plot.matrix.makeBasis(right,over,away).setPosition(u,y(0,0),v);
    plot.matrixWorldNeedsUpdate=true;
  }
  return {
    props,hands,
    update(at) {
      const {hearth}=CampLife;
      if(trodden!==hearth) { for(const mesh of growth.clear(hearth))dress(mesh,look); trodden=hearth; }
      litter(CampLife.wood);strand(CampLife.washed);carry(CampLife.wood);layOut(CampLife.up ? null : at);
    },
    dispose() { strand(null);disposeCampProps(fallen);disposeCampProps(armful);disposeCampProps(plot);disposeCampProps(growth.group); }
  };
}

// The scanned ring of stones. One visit reads it once and moves it with the camp.
function stoneRing(look) {
  const controller=new AbortController();
  let scan=null, stones=null, state='loading', camp=null;
  function place() {
    if(!camp || state==='loading')return;
    const {ground,props}=camp;
    stones=scan ?? dress(makeHearthFallback(ground),look);
    if(scan) {
      // The scan is a bowl: its stones begin a hand above its floor. Sink it until the sand closes round them all,
      // on the slope of the beach, and draw them up by what the sand takes.
      const normal=new Vector3(ground(-.7,0)-ground(.7,0),1.4,ground(0,-.7)-ground(0,.7)).normalize();
      scan.quaternion.setFromUnitVectors(new Vector3(0,1,0),normal);
      scan.scale.y=1.45;scan.position.y=-.30;
    }
    props.add(stones);measureRim(stones);
  }
  function lift() {
    measureRim(null);
    if(!stones)return;
    stones.removeFromParent();if(stones!==scan)disposeCampProps(stones);
    stones=null;
  }
  loadCampProps(controller.signal).then(asset=>{
    if(controller.signal.aborted) {disposeCampProps(asset);return;}
    asset.name=sceneLabels["stone-ring-hearth"];
    try {
      dress(asset,look);
      // The scan is of wet, dark rock down in its pit. Out on the sand the stones are dry and stand clear of one another.
      asset.traverse(node=>{ if(node.isMesh) { node.material.color.setScalar(1.6);node.material.aoMapIntensity=.45; } });
      prepareProps(asset);
    } catch(error) {
      // The decoded asset is not yet owned by the scene; its prepared buffers belong to it.
      try { disposeCampProps(asset); }
      catch (cleanupError) { throw new AggregateError([error,cleanupError],"Could not clean up the failed campfire-ring installation"); }
      throw error;
    }
    scan=asset;state='ready';place();
  }).catch(error=>{
    if(controller.signal.aborted) return;
    state='fallback';place();
    console.warn("Using shore stones for the campfire ring",error);
  });
  return {
    get state(){return state;},
    lay(next) { lift();camp=next;place(); },
    dispose() { controller.abort();lift();if(scan)disposeCampProps(scan); }
  };
}

// One fire and, while it is up, the canvas over it.
function buildCamp(site,look,covered) {
  const base=site.ground(0,0), ground=(x,z)=>site.ground(x,z)-base;
  const props=siteGroup(site.axes);
  const {ashes,billets}=makeHearth(ground);
  let shelter=null;
  props.add(dress(ashes,look));
  const grill=makeCampGrill(ground,object=>dress(object,look));props.add(grill.group);
  function rig() {
    const camp=makeCampFurniture(ground), dry=new Group(), group=new Group();
    dry.add(camp.sheltered,camp.stack,camp.creel);group.add(dress(camp.shelter,look),dress(dry,covered));props.add(group);
    camp.shelter.matrixAutoUpdate=dry.matrixAutoUpdate=false;
    return {...camp,dry,group};
  }
  // The lie of the ground under the canvas. What is only partly up is flattened towards it.
  const {uMin,uMax,vMin,vMax}=campRoof, u=(uMin+uMax)*.5, v=(vMin+vMax)*.5;
  const alongU=(ground(uMax,v)-ground(uMin,v))/(uMax-uMin), alongV=(ground(u,vMax)-ground(u,vMin))/(vMax-vMin), level=ground(u,v)-alongU*u-alongV*v;
  function raise(object,share) {
    const low=1-share;
    object.matrix.set(1,0,0,0, low*alongU,Math.max(.03,share),low*alongV,low*(level+.05), 0,0,1,0, 0,0,0,1);
    object.matrixWorldNeedsUpdate=true;
  }
  return {
    props,ground,
    update({sample}) {
      const {up}=CampLife;
      if(up)shelter??=rig();
      if(shelter) {
        // The poles are lifted with the canvas on them. Bench and blankets lie under it from the first and are uncovered as it
        // goes up: they stand to their full height just below it, half way.
        const {rise}=sample, lift=rise*rise*(3-2*rise);
        shelter.shelter.visible=shelter.sheltered.visible=up;
        raise(shelter.shelter,lift);raise(shelter.dry,Math.min(1,1.9*lift));
        shelter.creel.visible=up && CampCooking.creel.length>0;
        shelter.stack.show(CampLife.wood.stacked);
      }
      billets.show(sample.fire.billets);
      grill.update(CampCooking.round,sample.elapsed);
    },
    dispose() { disposeCampProps(ashes);if(shelter)disposeCampProps(shelter.group);grill.dispose(); }
  };
}

function buildScene({site,sample}) {
  const group=new Group(), fire=new PointLight(0,0,9,2), look=weatherLook([...sands[site.beach.name],1]), covered=weatherLook();
  group.name=sceneLabels["camping-beach"];group.renderOrder=TEXTURED_PROP_RENDER_ORDER;
  const {beach}=site, shore=buildShore(beach,look), ring=stoneRing(look), beachY=beach.ground(0,0), [ux,uz,vx,vz]=sample.axes;
  group.add(fire,shore.props,shore.hands);
  let camp=null, laid=null;
  const petrels=beach.name==='basalt' ? stormPetrels() : null;
  if(petrels)dress(petrels.group,look);
  const place=(props,{x,z},y)=>{ props.matrix.setPosition(Globe.dx(x-Waves.originX),y,z-Waves.originZ);props.matrixWorldNeedsUpdate=true; };
  return {
    group, get assetState(){return camp ? ring.state : 'idle';},
    update(frame) {
      const {sample,site,sky,storageScale}=frame, {hearth}=CampLife, {firePoint,light,weather}=sample;
      const at=hearth && hearth.u+','+hearth.v;
      if(at!==laid) {
        if(camp) { group.remove(camp.props);camp.dispose(); }
        laid=at;camp=hearth ? buildCamp(site,look,covered) : null;
        if(camp)group.add(camp.props);
        ring.lay(camp);
      }
      place(shore.props,beach.fire,beachY);
      if(camp)place(camp.props,site.fire,site.ground(0,0));
      if(petrels && camp) { if(petrels.group.parent!==camp.props)camp.props.add(petrels.group);petrels.update(sample); }
      fire.color.setRGB(light.red,light.green,light.blue);
      fire.position.set(firePoint[0]+light.localX,firePoint[1]+light.localY,firePoint[2]+light.localZ);
      fire.intensity=(light.intensity+.14*light.coalHeat)*.19;
      look.coals=[...firePoint,light.coalHeat];
      look.lantern=sample.lantern;look.steps=sample.steps;
      look.air=[weather.roofX*ux+weather.roofZ*uz,weather.roofX*vx+weather.roofZ*vz,sample.elapsed];
      look.storage=storageScale;look.wet=weather.wetOpen;
      look.fog=weather.fog;look.fogColor=sky.fogCol;
      Object.assign(covered,look);covered.wet=weather.wetCovered;covered.sand=[...look.sand.slice(0,3),.45];
      shore.update(CampLife.up ? null : CampShore.place.plot);
      camp?.update(frame);
    },
    dispose() { group.removeFromParent();shore.dispose();petrels?.dispose();camp?.dispose();ring.dispose();group.clear(); }
  };
}

// In a keeper's room the hearth is part of the building. Only the grate and the fish on it are the camp's.
function buildHearth({sample}) {
  const group=new Group(), fire=new PointLight(0,0,9,2), look=weatherLook(null), props=siteGroup(sample.axes);
  group.name=sceneLabels["camping-beach"];group.renderOrder=TEXTURED_PROP_RENDER_ORDER;
  const grill=makeCampGrill(()=>0,object=>dress(object,look));
  props.add(grill.group);group.add(fire,props);
  return {
    group, assetState:'ready',
    update({sample,sky,storageScale}) {
      const {firePoint:[x,y,z],light}=sample;
      props.matrix.setPosition(x,y-.055,z);props.matrixWorldNeedsUpdate=true;
      fire.color.setRGB(light.red,light.green,light.blue);
      fire.position.set(x+light.localX,y+light.localY,z+light.localZ);fire.intensity=(light.intensity+.14*light.coalHeat)*.19;
      Object.assign(look,{coals:[x,y,z,light.coalHeat],lantern:sample.lantern,steps:sample.steps,air:[0,0,sample.elapsed],storage:storageScale,wet:0,fog:sample.weather.fog,fogColor:sky.fogCol});
      grill.update(CampCooking.round,sample.elapsed);
    },
    dispose() { group.removeFromParent();grill.dispose();group.clear(); }
  };
}

export function campScene(scene) {
  let camp=null,visit=null;
  function release() {
    if (!camp) return;
    camp.dispose();camp=null;visit=null;
  }
  return {
    get active(){return !!camp;}, get assetState(){return camp?.assetState??'idle';}, get group(){return camp?.group??null;},
    release,
    prepare(frame) {
      if(!frame) {release(); return false;}
      if(visit!==frame.sample.visit) {
        release();
        camp=frame.sample.hearth ? buildHearth(frame) : buildScene(frame);
        scene.add(camp.group);visit=frame.sample.visit;
      }
      camp.update(frame);return true;
    }
  };
}
