import { TAU, inView } from '../core/math.js';
import { sideRandom } from '../core/voyage-seed.js';
import { Boat } from '../vessels/boat-state.js';
import { VoyageLog } from '../voyage/aboard.js';
import { Cam } from '../voyage/camera.js';
import { Islands } from '../world/coastlines.js';
import { Sky } from '../world/sky.js';
import { Waves } from '../world/waves.js';
import { Whales } from './whales.js';
import { S } from '../voyage/state.js';
import { voyage, fromRlyeh, isVoyagePreview } from '../voyage/catalog.js';
import { seaClimateAt } from '../world/climate.js';
import { whaleHabitat, whalePod } from './whale-migration.js';
import { Birds } from './seabirds.js';

const migrationRandom=sideRandom(0x94beef);
const nextPassage=()=>-Math.log1p(-migrationRandom())*360;

// Only a played voyage schedules and records encounters. The website
// observer can still draw the whales in its own scenes.
export const WhalePassages = {
  migrationIn:null,
  migrate(dt,W) {
    this.migrationIn ??= voyage || fromRlyeh || isVoyagePreview() ? Infinity : nextPassage();
    if ((this.migrationIn-=dt)>0) return;
    this.migrationIn=nextPassage();
    if (Whales.list.length || W.storm>.6) return;
    // A random patch of sea, independent of the helm and camera bearings.
    const bearing=migrationRandom()*TAU, range=110+470*migrationRandom();
    const x=Boat.x+Math.sin(bearing)*range, z=Boat.z+Math.cos(bearing)*range;
    const climate=seaClimateAt(x+Waves.originX,z+Waves.originZ,S.wt);
    const habitat=whaleHabitat({latitude:90*climate.latitude,time:S.wt,shore:Islands.nearestShore(x,z).d,
      depth:-Islands.heightAt(x,z),current:climate.current,waterC:climate.waterC});
    if (!habitat || migrationRandom()>=habitat.density) return;
    const pod=whalePod(habitat,migrationRandom);
    const fx=Math.sin(pod.heading), fz=Math.cos(pod.heading), group=[];
    const length=pod.speed*(38+pod.blows*pod.interval);
    for(let i=0;i<pod.size;i++){
      const calf=pod.pair && i===1;
      const offset=calf ? 5 : Math.ceil(i/2)*(i%2?1:-1)*(pod.species==='blue'?64:17);
      const behind=calf ? 3 : i*9;
      const px=x+fz*offset-fx*behind, pz=z-fx*offset-fz*behind;
      // Reject the whole passage if a member would surface on the beach.
      for(let s=0;s<=length+20;s+=20)
        if(Islands.heightAt(px+fx*s,pz+fz*s)>-13) return;
      const w=Whales.newWhale(px,pz,[px+fx*length,pz+fz*length],i===0 && pod.breach,calf?pod.blows*2:pod.blows);
      const scale=calf?.48:pod.species==='blue'?1.38:pod.species==='gray'?.85:1;
      Object.assign(w,{pod,scale,calf,spd:pod.speed,crossing:true,t:-i*.85,interval:calf?pod.interval/2:pod.interval,
        slaps:i===0?pod.slaps:0});
      group.push(w);
    }
    Whales.list.push(...group);
    // One local passage per dive. A submerged pod doesn't occupy an encounter slot.
    this.migrationIn+=pod.diveMinutes*60;
    if (pod.feeding && Sky.sunDir[1]>.02) {
      const whale=group[0];
      const patch={whale,get x(){return whale.x;},get z(){return whale.z;},R:25,life:70,seed:migrationRandom()*1e6};
      pod.birds=Birds.spawnHunters(patch,{random:migrationRandom,approach:45}).length;
    }
  },
  observe() {
    for (const w of Whales.list) {
      const {pod,breath}=w;
      if (!pod || pod.noted || !breath) continue;
      let key;
      if (breath.heard && Sky.sunDir[1]<-.08 && breath.age>=breath.delay) key='whaleNight';
      else if (Sky.sunDir[1]>.02 && breath.age>.45 && breath.age<2.4 && breath.visibility>.3 &&
               inView(Cam.vp,breath.p[0],breath.p[2],2,3,breath.p[1]+2)) {
        if (pod.pair && w.calf) key='whaleCalf';
        else if (pod.birds && pod.size>1 && pod.breathed>1) key='whaleFeeding';
        else if (!pod.pair && pod.species==='gray' && !pod.feeding && pod.phase!=='breeding') key='whaleCoast';
      }
      if (key) { VoyageLog.atSea(key,'whale'); pod.noted=true; }
    }
  }
};
