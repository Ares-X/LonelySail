import { FreeSeaEncounters, ShoreSalvage, VoyageSurvival } from './aboard.js';
import { Activity } from './activity.js';
import { Cam } from './camera.js';
import { Boat } from '../vessels/boat-state.js';
import { SeaTurtle } from '../wildlife/sea-turtle.js';
import { DriftIce, ReefSwimmers } from '../wildlife/ice-and-reef.js';
import { nearestBeacon } from '../render/lighthouse-beacons.js';
import { Globe, SeaRegions } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { NightMeteors } from '../world/night-meteors.js';
import { Sky } from '../world/sky.js';
import { localizedToast, toastClock } from '../ui/dom.js';
import { seaEncounterClue, watchCue } from '../world/sea-encounter-text.js';

// Only slow down for a subject in the current picture. The watch does not
// spawn a second resident, own the salvage or award a journal discovery.
function framed(x,y,z) {
  const v=Cam.vp,w=v[3]*x+v[7]*y+v[11]*z+v[15];
  return w>1 && Math.abs(v[0]*x+v[4]*y+v[8]*z+v[12])<.86*w &&
    Math.abs(v[1]*x+v[5]*y+v[9]*z+v[13])<.94*w;
}

function inReach(x,z,distance){
  const dx=x-Boat.x,dz=z-Boat.z;
  return Math.hypot(dx,dz)<distance && dx*Math.sin(Boat.heading)+dz*Math.cos(Boat.heading)>3;
}
function localSight(W,watch) {
  const p=ShoreSalvage.capeFloat();
  if(p){
    const x=Globe.dx(p.x-Waves.originX),z=p.z-Waves.originZ;
    if(inReach(x,z,56))return 'float';
  }
  const a=SeaTurtle.animal;
  if(a && inReach(a.p[0],a.p[2],42) && SeaTurtle.sighting())return 'turtle';
  if(Sky.sunDir[1]<-.08){
    const [a,b]=ReefSwimmers.bodies.filter(b=>b.wake>.12 && Math.hypot(b.x-Boat.x,b.z-Boat.z)<90 && framed(b.x,b.sea,b.z));
    if(b){
      watch.reef={x:Waves.originX+.5*(a.x+b.x),z:Waves.originZ+.5*(a.z+b.z)};
      return 'backs';
    }
    const lens=nearestBeacon(Cam.pos);
    if(Math.max(W.fogA,.7*W.rain)>.02 && lens?.[3]>.25 && inReach(lens[0],lens[2],650))return 'beam';
  }
  if(DriftIce.area && SeaRegions.weights[DriftIce.area.index]>.55 && DriftIce.opening(framed))return 'ice';
}

export const SeaWatch={
  remaining:0, scan:0, seen:new Map(),
  focus(event){
    if(!this.remaining || Cam.idle<.12 || Activity.naturalist || Activity.fishing!=='off')this.subject=null;
    const id=this.subject;
    let point;
    if(id && event?.id===id) {
      const [x,z]=FreeSeaEncounters.position(event);
      if(event.pod || inReach(x,z,180))point=[x,event.packet?2:1,z];
    }
    if(id==='float'){
      const p=ShoreSalvage.capeFloat();
      if(p)point=[Globe.dx(p.x-Waves.originX),.55,p.z-Waves.originZ];
    }
    if(id==='turtle')point=SeaTurtle.animal?.p;
    if(id==='beam')point=nearestBeacon(Cam.pos);
    if(id==='meteor')point=this.radiant.map((v,i)=>Cam.pos[i]+100*v);
    if(id==='hunt' && event?.school)point=[event.school.x,1,event.school.z];
    if(id==='pair' && event?.companion)point=[.5*(event.whale.x+event.companion.x),1,.5*(event.whale.z+event.companion.z)];
    if(id==='backs' && this.reef)point=[Globe.dx(this.reef.x-Waves.originX),0,this.reef.z-Waves.originZ];
    Cam.passingSight=point ? {point,close:id==='float'||id==='turtle'||id==='bow-dolphins'} : null;
  },
  passing(event) {
    // The drifting chest already has its own rail prompt and pace control.
    if(!event || event.noticed || event.crate || event.watch || toastClock.left>0)return false;
    const [x,z]=FreeSeaEncounters.position(event);
    const reach=event.packet?98:event.shower?125:event.whale?105:70;
    if(!event.pod && !inReach(x,z,reach))return false;
    event.noticed=true;
    const zh=document.documentElement.dataset.gameLanguage==='zh';
    localizedToast(seaEncounterClue({...event,phase:'near'}),zh?'zh-Hans':'en');
    this.subject=event.id;
    this.remaining=event.packet||event.whale?14:9;
    return true;
  },
  update(dt,W,event){
    this.remaining=Math.max(0,this.remaining-dt);
    if(this.subject)this.focus(event);
    const elapsed=FreeSeaEncounters.sailingSeconds;
    if(!FreeSeaEncounters.enabled || Boat.u<.55 || Activity.fishing!=='off' || Activity.naturalist ||
        VoyageSurvival.forcedPace || this.remaining || (this.scan-=dt)>0)return;
    this.scan=.15;
    if(this.passing(event) || elapsed<1800)return;
    const meteor=NightMeteors.approaching(W,framed);

    const id=event?.watch && !event.noticed ? event.watch : meteor ? 'meteor' : localSight(W,this);
    if(!id || elapsed-(this.seen.get(id)??-Infinity)<600)return;
    if(id==='meteor'){
      NightMeteors.next.trail=true;
      this.radiant=NightMeteors.next.to;
    }
    if(event?.watch===id)event.noticed=true;
    this.seen.set(id,elapsed);
    this.subject=id;
    this.remaining=id==='pair'?17:13;
    if(id!=='meteor' && toastClock.left<=0){
      const zh=document.documentElement.dataset.gameLanguage==='zh';
      localizedToast(watchCue(id,zh?'zh':'en'),zh?'zh-Hans':'en');
    }
  }
};
