// Only the diagnostic bundle imports this file. Both engines observe one live voyage.
import { M4, bearingDeg, smooth } from '../../src/core/math.js';
import { harbourAt } from '../../src/harbour/port.js';
import { resetInput } from '../../src/input/helm.js';
import { Chart } from '../../src/navigation/chart.js';
import { PassagePilot } from '../../src/navigation/pilotage.js';
import { HarbourScene, worldPropCollectors } from '../../src/render/harbour-scene.js';
import { StoryCutscene } from '../../src/story/cutscene.js';
import { UI } from '../../src/ui/hud.js';
import { Boat } from '../../src/vessels/boat-state.js';
import { MeshBuilder } from '../../src/vessels/geometry.js';
import { Anchorage } from '../../src/voyage/anchorage.js';
import { Cam } from '../../src/voyage/camera.js';
import { DeckWalk } from '../../src/voyage/deck-walk.js';
import { HomeBay } from '../../src/voyage/home-bay.js';
import { readGraphicsVoyage, returnToVoyage, voyageCheckpoint } from '../../src/voyage/position.js';
import { S } from '../../src/voyage/state.js';
import { VoyageSurvival } from '../../src/voyage/survival.js';
import { HARBOURS, chartLeg } from '../../src/world/geography.js';
import { OVR, Weather } from '../../src/world/weather.js';

const cape=HARBOURS.find(p=>p.id==='cape'), home=HARBOURS.find(p=>p.id==='home');
const leg=port=>chartLeg(Weather.absX(),Weather.absZ(),port.x,port.z);
const camera=()=>({mode:Cam.mode,dist:Cam.dist,pitch:Cam.pitch,yawOff:Cam.yawOff,yawRest:Cam.yawRest});

// A slack line in the existing harbour colour and reflection passes. Its ends
// follow the hull and bollard, including across shifts of the wave origin.
let rope;
function mooringLine({model,work,light},objects) {
  if (!rope) {
    const mesh=new MeshBuilder();
    mesh.cord(Array.from({length:13},(_,i)=>[0,-.75*Math.sin(Math.PI*i/12),i/12]),.046,.6,7);
    rope=mesh.build();
  }
  const bow=M4.xform(Boat.model,[0,Boat.ship.depth,.39*Boat.ship.length]);
  const post=M4.xform(model,[work.halfWidth-.39,work.deck+.1,-8.4]);
  const line=M4.trs(bow,Math.atan2(post[0]-bow[0],post[2]-bow[2]),0,0);
  for (let i=0;i<3;i++) line[8+i]=post[i]-bow[i];
  objects.push({mesh:rope,model:line,light});
}

export function createWorld(saved,act) {
  let held=saved ? saved.held : act>=4, released=saved?.released ?? false;
  let morning=saved?.morning ?? false, view=saved?.view ?? null, wait=null;
  let flashStart=saved?.flashStart ?? null, flash=0;
  const lantern=DeckWalk.lantern;
  if (saved) {
    const position=readGraphicsVoyage(saved.position);
    if (!position) throw Error('Invalid story lab voyage');
    returnToVoyage(position);
    Object.assign(S,{simT:position.waveTime,dist:position.distance,wt:position.airTime});
    VoyageSurvival.flood=position.flood;
    Weather.init(OVR[position.weather]);
    Object.assign(Cam,saved.camera);
    if (released) Chart.select(home);
  } else if (act>=3) {
    // Only a fresh preview may start beside the pier. No story event moves the boat.
    returnToVoyage({...voyageCheckpoint(),x:cape.x-10,z:cape.z+8,u:0,v:0,area:0});
  }
  // Bind this experimental berth to the hull solver's existing moored state.
  // The home berth, its ownership and saved location remain intact.
  const homeHold=Object.getOwnPropertyDescriptor(HomeBay,'held');
  Object.defineProperty(HomeBay,'held',{get:()=>held || homeHold.get.call(HomeBay)});

  function pier(port,objects) {
    if (port.port!==cape) return;
    if (!morning) {
      port.light.colour=[1,.58,.2];
      port.light.intensity=1;
    }
    if (held) mooringLine(port,objects);
  }
  // The original tower and ship share one light switch. Keep both off and
  // pulse an independent glow at the actual lens, depth-tested by the game.
  function signal({mirrored},objects,lights) {
    if (!flash || mirrored) return;
    const tower=objects.find(object=>object.name==='灯塔');
    if (tower) lights.push({harbour:true,p:tower.light.lamp,colour:[1,.83,.51],intensity:flash});
  }
  HarbourScene.addPortProps(pier);
  worldPropCollectors.add(signal);

  function status() {
    const {range}=leg(cape), speed=Math.hypot(Boat.u,Boat.v), area=Boat.area;
    const arrived=harbourAt()===cape, heading=bearingDeg(-Boat.heading);
    const {bearing}=leg(released ? home : cape), turn=(bearing-heading+540)%360-180;
    const canTie=arrived && !held && !released && speed<1.1 && area<=.30 &&
      !Anchorage.point && VoyageSurvival.phase==='aboard';
    return {range,speed,area,arrived,heading,bearing,turn,canTie,held,moored:held,
      canRelease:held && wait==='released',released,departed:released && area>.30 && range>=85};
  }
  function action() {
    const {canTie,canRelease}=status();
    if (!(canTie && wait==='moored') && !canRelease) return false;
    PassagePilot.stop();
    PassagePilot.departureHeading=null;
    resetInput();
    held=!canRelease;
    Boat.area=0;
    if (held) {
      Boat.u=Boat.v=Boat.yawRate=0;
    } else {
      released=true;
      Chart.select(home);
      Boat.castOff(leg(home).bearing);
    }
    return true;
  }
  function update(nextAct,event,progress,line) {
    wait=event;
    const state=status();
    const taking=line!=='end' && (!event || held);
    if (taking!==StoryCutscene.helm) {
      resetInput();
      if (taking) PassagePilot.stop();
      StoryCutscene.helm=taking;
    }
    if (nextAct>=6 && !morning) {
      morning=true;
      Weather.hour=7.25;
      Weather.hourTgt=null;
      for (const key of Object.keys(Weather.preview)) Weather.preview[key]=0;
      Weather.init(OVR.find(p=>p.name==='晴朗'));
      VoyageSurvival.flood=0;
    }
    UI.rainEased=morning || state.range<=85;
    Weather.setOverride(OVR.findIndex(p=>p.name===(morning ? '晴朗' : UI.rainEased ? '小雨' : '大雨')));
    Weather.paused=true;
    DeckWalk.lantern=0; S.lanternOn=0;
    flash=0;
    if (nextAct===2 && state.range>85) {
      flashStart ??= S.simT;
      const t=S.simT-flashStart;
      if (t>=5 || (t<3 && t%1<.56)) flash=3.2;
    }
    if (progress!=null && line!=='end') {
      view ??= camera();
      const pull=smooth(0,.68,progress);
      Object.assign(Cam,{mode:0,dist:14+87*pull,pitch:.12+.14*pull,yawOff:.56*pull,idle:0});
    } else if (view) {
      Object.assign(Cam,view,{first:true});
      view=null;
    }
    return state;
  }
  function destroy() {
    HarbourScene.propCollectors.delete(pier);
    worldPropCollectors.delete(signal);
    Object.defineProperty(HomeBay,'held',homeHold);
    if (view) Object.assign(Cam,view,{first:true});
    DeckWalk.lantern=lantern;
    StoryCutscene.helm=false;
    Weather.paused=false;
    Weather.setOverride(-1);
    UI.rainEased=true;
    document.getElementById('weather-mode').value='-1';
  }
  function snapshot() {
    return {position:voyageCheckpoint(),held,released,morning,flashStart,view,camera:camera()};
  }
  return {snapshot,update,action,destroy};
}
