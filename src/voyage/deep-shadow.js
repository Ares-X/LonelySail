import { TAU, angWrap, clamp, mulberry32, smooth } from '../core/math.js';
import { Boat } from '../vessels/boat-state.js';
import { Islands, SleeperPassage } from '../world/coastlines.js';
import { DEPARTURE, Globe, HARBOURS } from '../world/geography.js';
import { Sky } from '../world/sky.js';
import { strangeTurn } from '../world/strange-turns.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Activity } from './activity.js';
import { Anchorage, CampShore, HomeBay, VoyageLog } from './aboard.js';
import { S, underway } from './state.js';

const turn={salt:8117,chance:.15};
// Minutes on the ship's clock before another may be met: four days after a sighting, half a day after one nobody saw.
const seenRest=5760, unseenRest=720;
// Metres down to its back at the start and at the pass, and the seconds of the rise, of the pass under the keel and of the whole.
const deep=64, near=16, risen=36, pass=46, gone=112;
const fields=['x','z','heading','speed','depth','swim','age','seen'];

export const DeepShadow={
  active:null, restUntil:0,
  local(e=this.active) { return [Globe.dx(e.x-Waves.originX),e.z-Waves.originZ]; },
  // Water takes the light on the way down and again on the way back.
  strength(e=this.active) { return e ? Math.max(0,Math.exp(-(e.depth-near)/12)-.04)/.96 : 0; },
  // A fast passage drops to a sailing pace while it goes by.
  get holdsPace() { return !!this.active; },

  begin(W) {
    if (Weather.ovr>=0 || W.wind>5 || W.fogA>.35 || W.rain>.05 || W.storm>.15 || Waves.Hs>1.7 || Sky.sunDir[1]<.05 ||
        S.wt<this.restUntil || Activity.fishing!=='off' || Activity.encounter || Activity.fogShip) return;
    const x=Weather.absX(), z=Weather.absZ(), seed=strangeTurn(turn,S.wt,x,z);
    if (!seed || SleeperPassage.strength>.001 || HARBOURS.some(port=>Math.hypot(Globe.dx(port.x-x),port.z-z)<1500)) return;
    const random=mulberry32(seed), side=random()<.5?-1:1;
    // It overhauls the boat from one quarter and goes out ahead on the other side.
    const heading=Boat.heading+side*(.55+.4*random()), speed=clamp(1.15*Boat.u,2.4,5.2);
    const [fx,fz]=Boat.fwd(), run=pass*speed;
    const lx=Boat.x+fx*Boat.u*pass-run*Math.sin(heading), lz=Boat.z+fz*Boat.u*pass-run*Math.cos(heading);
    for (let d=0;d<=gone*speed;d+=40)
      if (Islands.heightAt(lx+d*Math.sin(heading),lz+d*Math.cos(heading))>-45) return;
    this.active={x:Globe.xNear(Waves.originX+lx,DEPARTURE.x),z:Waves.originZ+lz,heading,speed,depth:deep,swim:TAU*random(),age:0,seen:0};
    this.restUntil=S.wt+unseenRest;
  },

  update(W,dt) {
    const e=this.active;
    if (!e) {
      if (underway && !document.hidden && Activity.survival==='aboard' && Activity.trial!=='sailing' && !Activity.temple &&
          !Anchorage.point && !HomeBay.held && !CampShore.active) this.begin(W);
      return;
    }
    e.age+=dt;
    if (e.age>=gone) { this.end(e); return; }
    e.depth=deep-(deep-near)*(smooth(0,risen,e.age)-smooth(pass+10,gone,e.age));
    // A long body beats slowly.
    e.swim+=dt*(.32+.05*e.speed);
    const [x,z]=this.local(e);
    // Still out of sight it trims its way for the boat's real speed. Once it shows, it holds its course whatever she does.
    if (this.strength(e)<.02 && e.age<risen) {
      const [fx,fz]=Boat.fwd(), left=pass-e.age;
      const dx=Boat.x+fx*Boat.u*left-x, dz=Boat.z+fz*Boat.u*left-z;
      e.heading+=clamp(angWrap(Math.atan2(dx,dz)-e.heading),-.03*dt,.03*dt);
      e.speed+=clamp(clamp(Math.hypot(dx,dz)/left,2,5.8)-e.speed,-.12*dt,.12*dt);
    }
    e.x+=e.speed*dt*Math.sin(e.heading); e.z+=e.speed*dt*Math.cos(e.heading);
    if (this.strength(e)>.25 && Math.hypot(x-Boat.x,z-Boat.z)<38) e.seen+=dt;
  },
  end(e) {
    this.active=null;
    if (e.seen<4) return;
    this.restUntil=S.wt+seenRest;
    VoyageLog.atSea('deepShadow');
  },
  checkpoint() { return {restUntil:this.restUntil,active:this.active && {...this.active}}; },
  restore(saved) {
    const e=saved?.active;
    this.restUntil=Number.isFinite(saved?.restUntil) ? saved.restUntil : 0;
    this.active=e && fields.every(key=>Number.isFinite(e[key])) ? {...e} : null;
  }
};
