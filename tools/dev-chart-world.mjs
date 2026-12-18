// This module lives in tools. The authorised local player alone copies it beside src/.
// A chart selection is not a waypoint and never calls the pilot, save loader or shipyard.
import {clearSuggestedHull,loadedDraft} from './dev-chart-water-safety.mjs';
import {keelDraft,seaDensity,waterplanes} from './src/vessels/hull-dynamics.js';
import {createChartPlacement,projectChart} from './dev-chart-placement.mjs';
import {Chart} from './src/navigation/chart.js';
import {Globe,DEPARTURE} from './src/world/geography.js';
import {fogChartless} from './src/world/layout.js';
import {Islands,coastWork} from './src/world/coastlines.js';
import {graphics} from './src/render/context.js';
import {dagonFootContact} from './src/world/dagon-foot.js';
import {harbourContact} from './src/world/landmarks.js';
import {Weather} from './src/world/weather.js';
import {Waves} from './src/world/waves.js';
import {Boat} from './src/vessels/boat-state.js';
import {S,underway} from './src/voyage/state.js';
import {Activity} from './src/voyage/activity.js';
import {Anchorage,Cabin,CampShore,DeckWalk,FogVoyage,Freight,HarbourContracts,MailRelay,OffshoreMail,PassagePilot,StoryCutscene,VoyageLog,VoyageSurvival} from './src/voyage/aboard.js';
import {harbourAt} from './src/harbour/port.js';
import {advanceSeaState} from './src/voyage/sea-state.js';
import {Cam} from './src/voyage/camera.js';
import {Trail} from './src/world/trail-and-storm.js';
import {Spray} from './src/vessels/sailing.js';
import {Fish} from './src/wildlife/flying-fish.js';
import {Schools} from './src/wildlife/schools.js';
import {Whales} from './src/wildlife/whales.js';
import {Birds} from './src/wildlife/seabirds.js';
import {StoryPlaces} from './src/story/places.js';
import {render,rendererReady} from './src/render/coordinator.js';
import {runtimeHalted} from './src/startup/runtime-status.js';
import {resetVoyageClock} from './src/startup/frame-loop.js';
import {M4} from './src/core/math.js';
import {beginPlacement,holdingPlacement,releasePlacement} from './dev-chart-sight.mjs';

const canMove=()=>!holdingPlacement() && underway && rendererReady && !document.hidden && !runtimeHalted &&
  Activity.survival==='aboard' && Activity.fishing==='off' && Activity.trial==='idle' &&
  !Activity.naturalist && !Activity.temple && !Anchorage.point && !Anchorage.motion &&
  !CampShore.active && !Cabin.active && DeckWalk.previousView===null && !StoryCutscene.helm &&
  !PassagePilot.target && !HarbourContracts.towing && !FogVoyage.busy && !MailRelay.busy && !OffshoreMail.busy;
const position=()=>({x:Weather.absX(),z:Weather.absZ()});
function inspect(point,h=Islands.chartDepth(point.x,point.z)){
  const {x,z}=point, dx=Math.sin(Boat.heading),dz=Math.cos(Boat.heading);
  const l=Boat.ship.length/2,b=Boat.ship.beam/2;
  const grounded=dagonFootContact(x,z,dx,dz,Boat.ship) || harbourContact(x,z,dx,dz,l,b) || !Globe.clearLeg(x-dx*l,z-dz*l,x+dx*l,z+dz*l,b);
  return {point,depthMetres:Number.isFinite(h)&&h<0&&h!==-999?-h:null,chartless:fogChartless(z),
    blockedBy:h>=0?'land':!Number.isFinite(h)||grounded||!Globe.clearLeg(x,z,x,z)?'clearance':null};
}
function inspectNearby(point){
  const h=Islands.chartDepth(point.x,point.z);
  // The shared sailing corridor tests 4 m, but -999 is unknown, not measured deep water.
  if (h>-4 || h===-999) return null;
  const spot=inspect(point,h);
  if (spot.blockedBy!==null) return null;
  const {ship,heading}=Boat, sections=waterplanes.get(ship);
  if (!sections) return null;
  const draft=loadedDraft(keelDraft(ship),sections.hydro,Freight.cargoKg,VoyageSurvival.flood,seaDensity);
  return clearSuggestedHull({point,heading,ship,sections,draft,depth:(x,z)=>Islands.chartDepth(x,z),harbourContact}) ? spot : null;
}
const wrapX=x=>Globe.xNear(x,DEPARTURE.x);
async function place(point,active){
  // Commit in one turn; the stock RAF cannot count the gap as a frame of travel.
  if(!active()||!canMove()||inspect(point).blockedBy!==null)return false;
  const ship=Boat.ship, distance=S.dist, time=S.simT, solarOffset=Globe.dx(Weather.lastSolarX-Weather.absX());
  const {x,z}=point; beginPlacement(x,z,Globe);
  Waves.originX=Math.round(x/256)*256; Waves.originZ=Math.round(z/256)*256;
  Boat.x=x-Waves.originX;Boat.z=z-Waves.originZ;Weather.lastSolarX=x+solarOffset;
  advanceSeaState(0,Weather.cur,Waves.windAng,x,z);Waves.update(S.simT);
  const sin=Math.sin(Boat.heading),cos=Math.cos(Boat.heading),span=.33*ship.length,beam=.4*ship.beam;
  const height=(f,s)=>Waves.height(Boat.x+sin*f+cos*s,Boat.z+cos*f-sin*s);
  const bow=height(span,0),stern=height(-span,0),port=height(0,beam),starboard=height(0,-beam);
  Boat.y=(bow+stern+port+starboard)/4-ship.loadDraft-.02;
  Boat.pitch=Math.atan2(stern-bow,2*span);Boat.roll=Math.atan2(port-starboard,2*beam);
  Object.assign(Boat,{vy:0,pv:0,rv:0,waterShip:null,entryImpact:0,reentryAge:-1,bowArmed:false});
  Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,Boat.pitch,Boat.roll);Boat.inv=M4.inv(Boat.model);
  Trail.reset();Spray.p.fill(0);Spray.pointSpan=Spray.sheetCount=0;Spray.deckBursts.length=0;S.pendingHullSound=null;
  Fish.count=0;Fish.list.length=Fish.rings.length=0;Schools.list.length=Birds.list.length=Whales.list.length=0;
  Birds.flocked.clear();Whales.impactStrength=0;
  // Like a reload, the new harbour is a starting location, not an arrive/moor event.
  StoryPlaces.inside=null;StoryPlaces.port=undefined;StoryPlaces.update(x,z);
  VoyageLog.port=VoyageLog.portCandidate=harbourAt();VoyageLog.portSince=S.simT;
  Islands.timer=0;Islands.update(0);
  Cam.first=true;Cam.update(0,0);resetVoyageClock();
  // Neither a submitted frame nor CPU coordinates alone prove the coast has appeared.
  // Let stock idle jobs fill the real main/mirror view, then fence submitted work.
  // The ship clock stays frozen while this runs. On a failure after the pose changed,
  // quarantine this disposable voyage; do not advertise success or resume its simulation.
  const until=performance.now()+15000;
  const valid=()=>active() && !document.hidden && !runtimeHalted && performance.now()<until;
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  let quiet=0;
  while(valid() && quiet<2){
    if(render()!==true)return;
    const {tiles,scenery,groves,shoreJobs}=coastWork();
    quiet=tiles||scenery||groves||shoreJobs?0:quiet+1;
    await pause(32);
  }
  if(!valid()||quiet<2)return;
  if(graphics.api==='webgpu'){
    let done=false,failed=false;
    graphics.device.queue.onSubmittedWorkDone().then(()=>{done=true;},()=>{failed=true;});
    while(valid()&&!done&&!failed)await pause(16);
    if(!done||failed)return;
  }else{
    const gl=graphics.gl,sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if(!sync)return;
    try{
      gl.flush();
      let ok=false;
      while(valid()&&!gl.isContextLost()){
        const r=gl.clientWaitSync(sync,0,0);
        if(r===gl.ALREADY_SIGNALED||r===gl.CONDITION_SATISFIED){ok=true;break;}
        if(r===gl.WAIT_FAILED)break;
        await pause(16);
      }
      if(!ok)return;
    }finally{gl.deleteSync(sync);}
  }
  if(!valid()||Boat.ship!==ship||S.simT!==time||S.dist!==distance)return;
  resetVoyageClock();releasePlacement();return true;
}
export function connectChartPlacement(lease){
  const dialog=document.getElementById('chart'),open=document.getElementById('chart-open');
  return createChartPlacement({lease,inspect,inspectNearby,wrap:wrapX,canMove,position,move:place,
    openChart(){open.click();return dialog.open;},closeChart(){dialog.close();},
    listenPick(callback,cancel){
      const pick=(event,view,{x,y})=>event.isTrusted && callback(projectChart(view,x,y,wrapX));
      Chart.privateChartPick=pick;dialog.addEventListener('close',cancel);
      return ()=>{if(Chart.privateChartPick===pick)delete Chart.privateChartPick;dialog.removeEventListener('close',cancel);};
    }});
}
