import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { DEPARTURE, Globe } from './geography.js';
import { M4, mulberry32, smooth, bearingDeg, compassPoint } from '../core/math.js';
import { Waves } from './waves.js';
import { Sky } from './sky.js';
import { ihash } from '../core/noise.js';
import { Weather } from './weather.js';
import { Islands } from './coastlines.js';
import { Whales } from '../wildlife/whales.js';
import { DriftLantern } from './drift-lantern.js';
import { S, underway } from '../voyage/state.js';
import { FreeSeaEncounters, UI, Snd } from '../voyage/aboard.js';

/* Encounters use the voyage clock, independently of renderer cadence. */
const VoyageEncounters = {
  seed:72029,
  interval:6,
  // Short outings can find an encounter after leaving port. Long voyages
  // have wider intervals between encounters to keep stretches of quiet sea.
  short:{chance:.16, quiet:220},
  long:{chance:.075, quiet:430},
  get active() { return Activity.encounter; }, set active(value) { Activity.encounter=value; },
  lastWindow:-1, eligibleAt:75,
  get names() { return UI.seaEncounterNames(); },
  pace() { return S.dist<1800 ? this.short : this.long; },
  update(W,travelDt) {
    if (FreeSeaEncounters.enabled) { this.active=FreeSeaEncounters.update(W,travelDt); return; }
    if (!underway || document.hidden || Activity.temple || Activity.trial==='sailing') return;
    const time=S.simT, event=this.active;
    if (event?.id===DriftLantern.id) {
      if (DriftLantern.leaves(event)) this.end();
      return;
    }
    if (event) {
      const range=this.range(event);
      if (range>630 || (!event.whale && W.storm>.75) || time>=event.expiresAt ||
          (event.whale && !Whales.list.includes(event.whale))) {
        this.end();
      } else if (!event.whale && time>=event.appearAt) {
        const x=Globe.dx(event.x-Waves.originX), z=event.z-Waves.originZ;
        if (Whales.list.length || Islands.heightAt(x,z)>-28) { this.end(); return; }
        const whale=Whales.newWhale(x,z,[x+event.vx*260,z+event.vz*260],false,3);
        whale.crossing=true;
        whale.model=M4.trs([x,whale.y,z],whale.heading,0,0);
        event.whale=whale;
        Whales.list.push(whale);
      }
      return;
    }
    if (time<this.eligibleAt) return;
    const window=Math.floor(time/this.interval);
    if (window===this.lastWindow) return;
    this.lastWindow=window;
    if (S.dist<110 || Boat.area<.14 || Boat.u<.75) return;

    const x=Weather.absX(), z=Weather.absZ();
    const cellX=Math.floor(Globe.dx(x-DEPARTURE.x)/256);
    const cellZ=Math.floor((z-DEPARTURE.z)/256);
    this.active=DriftLantern.start(W,cellX,cellZ,this.seed+window);
    if (this.active || Whales.list.length || W.storm>.56 || W.fogA>.68 || Sky.sunDir[1]<-.18) return;

    const habitat=.30+.70*Weather.F.whale;
    const twilight=1-.35*smooth(.10,.65,Math.abs(Sky.sunDir[1]));
    const chance=this.pace().chance*habitat*twilight;
    if (ihash(cellX,cellZ,this.seed+window)>=chance) return;
    const random=mulberry32(Math.floor(ihash(cellZ,cellX,this.seed+window+173)*4294967296));
    const fore=175+random()*55, side=(random()<.5 ? -1 : 1)*(47+random()*57);
    const [fx,fz]=Boat.fwd();
    const localX=Boat.x+fx*fore+fz*side, localZ=Boat.z+fz*fore-fx*side;
    const vx=.52*fx-Math.sign(side)*.85*fz, vz=.52*fz+Math.sign(side)*.85*fx;
    // Check both the incoming leg and the first surfacings before cueing.
    for (const range of [0,65,130,195,260]) {
      if (Islands.heightAt(localX+vx*range,localZ+vz*range)>-28) return;
    }
    this.active={id:'passing-whale',x:Globe.xNear(Waves.originX+localX,DEPARTURE.x),
      z:Waves.originZ+localZ,vx,vz,
      appearAt:time+8,expiresAt:time+130,cued:false,whale:null};
  },
  range(event) {
    const whale=event.whale;
    if (whale) return Math.hypot(whale.x-Boat.x,whale.z-Boat.z);
    return Math.hypot(Globe.dx(event.x-Weather.absX()),event.z-Weather.absZ());
  },
  bearing(event) {
    if (event.id===DriftLantern.id) {
      const [x,z]=DriftLantern.position(event);
      return compassPoint(bearingDeg(Math.atan2(Boat.x-x,z-Boat.z)));
    }
    const whale=event.whale;
    const dx=whale ? whale.x-Boat.x : Globe.dx(event.x-Weather.absX());
    const dz=whale ? whale.z-Boat.z : event.z-Weather.absZ();
    return compassPoint(bearingDeg(Math.atan2(-dx,dz)));
  },
  cue() {
    const event=this.active;
    if (FreeSeaEncounters.enabled) { FreeSeaEncounters.cue(event); return; }
    if (!event || event.cued) return;
    event.cued=true;
    if (event.id===DriftLantern.id) {
      if (!Activity.naturalist && !UI.hidden) UI.toast(UI.seaBearingCue('oldLantern',this.bearing(event)),'encounter');
      return;
    }
    if (Snd.ready) {
      const x=Globe.dx(event.x-Waves.originX), z=event.z-Waves.originZ;
      Snd.song(...Snd.location(x,-8,z));
    }
    if (!Activity.naturalist && !UI.hidden) UI.toast(UI.seaBearingCue('oldWhale',this.bearing(event)),'encounter');
  },
  cameraClue() {
    const event=this.active;
    if (FreeSeaEncounters.enabled) return FreeSeaEncounters.clue(event);
    if (!event) return '';
    const from=this.bearing(event);
    if (event.id===DriftLantern.id) return UI.seaBearingCue('oldLanternNear',from);
    return UI.seaBearingCue(event.whale?'oldWhaleNear':'oldWhaleCall',from);
  },
  sighting(whale) {
    const event=this.active;
    return (event?.whale===whale || event?.companion===whale) && this.range(event)<175 ? event.id : null;
  },
  sightingObject(subject) {
    return FreeSeaEncounters.enabled?FreeSeaEncounters.encounterFor(this.active,subject):null;
  },
  end() {
    if (FreeSeaEncounters.enabled) { FreeSeaEncounters.end(); this.active=null; return; }
    const whale=this.active?.whale;
    if (whale) {
      const at=Whales.list.indexOf(whale);
      if (at!==-1) Whales.list.splice(at,1);
    }
    this.active=null;
    this.eligibleAt=S.simT+this.pace().quiet;
  }
};

export { VoyageEncounters };
