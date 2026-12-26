// The props the harbour scene still takes from three: the camp's furniture and stone fire pit, the berth's cargo and the sea turtle.
// three keeps the scene graph, the glTF loader, the animation and the matrices; src/render/props.js draws them. The game owns the
// textures, uniform values and passes.
import {norm3,mix3,smooth} from '../../core/math.js';
import {weather} from './port/grade.js';
import {shores} from '../../world/port-shores.js';
import {Globe,chartedLandmarks,chartedWorldLand} from '../../world/geography.js';
import {prepareLandingSurvey} from '../../world/coastlines.js';
import {Waves} from '../../world/waves.js';
import {Weather} from '../../world/weather.js';
import {S} from '../../voyage/state.js';
import {storageScale} from '../context.js';
import {disposeVoyageObject} from './gltf-resource.js';
import {quayContact} from './port/contact.js';
import {haltVoyage, voyageStopSignal} from '../../startup/runtime-status.js';
import {startupText} from '../../startup/cover-state.js';
import {loadHall} from './hall-materials.js';
import {buildTown} from './shore-town.js';
import {Matrix4,PerspectiveCamera,Scene} from 'three';
import {drawProps,drawPropShadows} from '../props.js';
import {campScene} from '../../voyage/aboard.js';
import {harbourCargoScene} from './harbour-cargo.js';
import {createVoyageSkyRig,updateVoyageSky,voyageSky} from './scene-material.js';
import {seaTurtleScene} from './sea-turtle.js';
export {disposeVoyageObject,loadVoyageGLTF,loadVoyageSolid} from './asset-gltf.js';

const rainDirection=norm3(weather.rain.dir);
export function createHarbourProps() {
  const scene=new Scene(), camera=new PerspectiveCamera();
  const waterReflection=new Matrix4().makeScale(1,-1,1), mirrorLens=new Matrix4();
  camera.matrixAutoUpdate=false;
  camera.matrixWorldAutoUpdate=false;
  scene.name='Harbour';
  const skyRig=createVoyageSkyRig(scene), cargo=harbourCargoScene(scene), turtle=seaTurtleScene(scene);
  // Port positions use the same rebased coordinates in both views. Retain
  // only the current detail level, with a dead band for a boat in swell.
  const towns=Object.values(shores).map(plan=>({plan}));
  let visited=null, camp=null, hall;
  function townIsland(town) {
    return town.island??=town.plan.tower?chartedLandmarks.find(i=>i.kind==='lighthouse'):chartedWorldLand.find(i=>i.kind==='setsail');
  }
  function refine(town) {
    const look={}, job=town.pending=buildTown(town.plan,look,true);
    function advance(deadline) {
      if(town.pending!==job)return;
      // Leave time for input, but don't make a cold landing wait one idle
      // callback per house once the player has already left the boat.
      // Ask for a turn each frame even on a busy coast. Otherwise the extra
      // quay slices wait 40 ms each and the finished town appears later.
      const landing=town.landing, budget=landing?6:4;
      const until=performance.now()+(deadline && !deadline.didTimeout?Math.min(budget,deadline.timeRemaining()):budget);
      let step;
      do {step=job.next();} while(!step.done && performance.now()<until);
      if(!step.done) {
        if(landing)setTimeout(advance,0);
        else if(window.requestIdleCallback)window.requestIdleCallback(advance,{timeout:16});
        else setTimeout(advance,8);
        return;
      }
      town.pending=null;
      town.landing=false;
      town.ready=step.value;
      const look=town.ready.userData.look;
      const contact=quayContact();
      look.contactAt=town.plan.tower?[-86,19.43,65]:[24,2.10,-59];
      contact.bake(town.ready,...look.contactAt);
      look.contact=contact.texture;
      town.ready.children[0].material.aoMap=look.contact;
    }
    if(town.plan.tower)setTimeout(advance,0);
    else (hall??=loadHall()).then(asset=>{
      if(town.pending!==job || voyageStopSignal.aborted)return;
      look.hall=asset;
      setTimeout(advance,0);
    }).catch(error=>haltVoyage(startupText('voyageResourcesFault'),error));
  }
  function prepareTowns({pos:eye,dir,shoreTime},sky,mirrored) {
    visited=null;
    let visible=false;
    for (const town of towns) {
      const {plan}=town;
      const x=Globe.dx(plan.origin.x-Waves.originX),z=plan.origin.z-Waves.originZ;
      const distance=Math.hypot(x-eye[0],z-eye[2]);
      const near=distance<(town.detail || town.pending || town.ready ? 390:335);
      if(!near) {
        town.pending=null;
        town.landing=false;
        if(town.ready)disposeVoyageObject(town.ready);
        town.ready=null;
      }
      if(town.group && (distance>2600 || town.ready || (!near && town.detail))) {
        town.group.removeFromParent();
        disposeVoyageObject(town.group);
        town.group=null;
        town.detail=false;
      }
      if(distance>2600)continue;
      if(!town.group) {
        town.detail=!!town.ready;
        town.group=town.ready || buildTown(plan,{},false).next().value;
        town.ready=null;
        scene.add(town.group);
      }
      if(near && !town.detail && !town.pending)refine(town);
      town.group.position.set(x,0,z);
      const look=town.group.userData.look;
      if(shoreTime!==null && distance<250) {
        visited=look;
        look.island=townIsland(town);
        look.eye=[eye[0]-x,eye[1],eye[2]-z];
      }
      if(look.lightPool)look.lights=visited===look?look.lightPool(look.eye,dir,shoreTime):look.seaLights;
      look.time=shoreTime??S.simT;
      look.walkTime=shoreTime??0;
      look.offset=[x,z];
      if(mirrored)look.reflection=null;
      if(look.time!==look.lastPose) {
        look.crew?.update(look.time);
        look.dory?.update(look.time);
        look.lastPose=look.time;
      }
      look.night=sky.night;
      look.storage=storageScale[0];
      look.wet=Math.min(1,Weather.cur.rain*1.24);
      // The shore clock runs while the voyage is paused. Count each interval
      // only once even when the wet quay submits a second, reflected view.
      const now=S.simT+look.walkTime, dt=Math.max(0,now-(town.lastAir??now));
      town.lastAir=now;
      town.damp=Math.max(look.wet,(town.damp??0)*Math.exp(-dt/180));
      const calm=1-smooth(5,12,Weather.cur.wind);
      const dawn=Weather.hour<12?smooth(.01,.07,sky.sunDir[1])*(1-smooth(.16,.42,sky.sunDir[1])):0;
      look.upland=[plan.tower?19.38:26,dawn*calm*(1-look.wet),town.damp*calm];
      // Quayside lamps also burn under a dark rain deck before sunset.
      // This only affects shore emitters, never the navigation lights or clock.
      const dusk=1-smooth(-.13,.14,sky.sunDir[1]);
      const flame=Math.max(look.night,dusk*.86);
      look.lamp=flame+(1-flame)*look.wet*.74;
      look.moonDir=norm3(mix3(sky.moonDir,rainDirection,look.night*look.wet));
      look.keyDir=sky.sunDir[1]>0?sky.sunDir:look.moonDir;
      look.fog=Weather.cur.fog;
      look.fogColor=sky.fogCol;
      visible=true;
    }
    return visible;
  }
  return {
    // Only the played voyage boards the camp builder. The website observer
    // can see the pine coast from the sea but never visits the clearing.
    get camp() {return camp ??= campScene(scene);},
    cargo, turtle,
    get shore() {return visited;},
    // Build both parts before submitting the first frame. In particular,
    // don't spend a slow device's frame budget rendering hidden silhouettes.
    prepareLanding(plan) {
      const town=towns.find(t=>t.plan===plan);
      const survey=prepareLandingSurvey(townIsland(town));
      if(town.detail || town.ready)return survey;
      town.landing=true;
      if(!town.pending)refine(town);
      return null;
    },
    drawDeck(source) {
      const flip=new Matrix4().makeScale(1,-1,1).setPosition(0,2*visited.deckY,0);
      camera.matrixWorldInverse.fromArray(source.view).multiply(flip);
      camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
      camera.projectionMatrix.fromArray(source.proj);
      visited.reflecting=true;
      drawProps(scene,camera,voyageSky,visited);
      visited.reflecting=false;
    },
    // How many models stand in the works' shadow layer; a change asks for a fresh cast.
    get cargoCasters() {return cargo.casting;},
    // The cargo on the berth casts into the works' shadow layer: depth only, through the fitted light.
    drawShadow(lightVP) {
      if (!cargo.casting) return;
      scene.updateMatrixWorld();
      drawPropShadows(cargo.models,lightVP);
    },
    // Draws the camp, the cargo and the turtle into the open pass: their meshes are drawn from this camera, which follows the
    // voyage's view, including the wider, reflected view and off-centre framing of the water mirror.
    // skyProbe: the prefiltered sky the voyage draws each frame, [texture, storage scale, Sky].
    draw({campFrame, cargoFrame, turtleFrame, camera:source, mirrored, projectionScale, skyProbe}) {
      const hasCamp=(campFrame || camp) && this.camp.prepare(campFrame), hasTurtle=turtle.prepare(turtleFrame,mirrored);
      const probe=skyProbe();
      const hasTowns=prepareTowns(source,probe[2],mirrored);
      const hasCargo=cargo.prepare(cargoFrame,visited?.quayLights ? visited : null);
      if (!hasTowns && !hasCamp && !hasCargo && !hasTurtle) return false;
      updateVoyageSky(...probe);
      if (hasCamp) skyRig.update(campFrame.sky,campFrame.sample.weather.flash);
      else if (hasCargo) skyRig.update(cargoFrame.sky,cargoFrame.flash);
      else if (hasTurtle) skyRig.update(turtleFrame.sky,turtleFrame.flash);
      else skyRig.update(probe[2],Weather.cur.flash);
      camera.matrixWorldInverse.fromArray(source.view);
      camera.projectionMatrix.fromArray(source.proj);
      if (mirrored) {
        camera.matrixWorldInverse.multiply(waterReflection);
        camera.projectionMatrix.premultiply(mirrorLens.makeScale(projectionScale,projectionScale,1));
      }
      camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
      drawProps(scene,camera,voyageSky);
      return true;
    }
  };
}
