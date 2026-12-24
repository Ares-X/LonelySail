import { windAt } from '../voyage/sea-state.js';
import { Globe } from '../world/geography.js';
import { lerp, smooth } from '../core/math.js';
import { BILLET, CampfireSimulation, createFireIllumination } from './campfire.js';
import { ARMFUL, Firewood } from './firewood.js';
import { campRoof } from '../world/camp-canopy-layout.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Storm } from '../world/storm.js';
import { CampCooking } from './cooking.js';
import { campText } from './text.js';
import { poseHandLamp } from './controls.js';
import { Ledger } from '../storage/ledger.js';
import { toast } from '../ui/dom.js';
import { S } from '../voyage/state.js';
import { CampFirePass } from '../render/passes/camp-fire.js';
import { CampShore } from './shore.js';
import { harbourRenderer } from '../render/coordinator.js';

// The simulation owns time. Rendering, sound and cooking all borrow this step's sample.
const CampLife = {
  roof:campRoof, visit:0, site:null, current:null, wood:null,
  coverage(u,v) {
    const r=this.roof;
    return smooth(-.10,.12,Math.min(u-r.uMin,r.uMax-u,v-r.vMin,r.vMax-v));
  },
  sample() { return this.current; },
  inReach() { return !!this.site && CampShore.distanceTo(0,0)<=2.9; },
  // This is the single hearth on Wind-Pine Isle. Off shore, catch up only
  // when it is visited, saved or rested beside. No graphics stay allocated.
  advanceFire() {
    if (!this.fire) return;
    // A navigation restore can move the voyage clock back, as for ground moisture.
    this.fire.advance(Math.max(0,S.simT-this.fireTime),S.simT);
    this.fireTime=S.simT;
  },
  checkpoint() {
    this.advanceFire();
    return {fire:this.fire?.checkpoint(),wood:this.wood?.checkpoint()};
  },
  restore(saved,time) {
    this.fire=CampfireSimulation.restore(saved?.fire,time);
    this.fireTime=time;
    this.wood=null; this.stowed=saved?.wood;
  },
  rest(hours) {
    if (!this.fire) return;
    this.advanceFire();
    // The night burns the fire by the ship's clock, a minute of sailing to the hour, as sitting up would have.
    this.fire.rest(hours*60,S.simT);
    this.wood?.refresh();
    if (this.current) { this.refresh(0); CampCooking.update(0); }
  },
  enter(site) {
    if (this.site===site) return;
    if (this.site) this.leave();
    this.site=site;
    if (!this.fire) {
      this.fire=new CampfireSimulation();
      this.fireTime=S.simT;
    }
    this.advanceFire();
    if (!this.wood) { this.wood=new Firewood(site); this.wood.restore(this.stowed); }
    this.wood.refresh();
    this.illumination=createFireIllumination(site.id);
    const r=this.roof;
    this.origin=site.fire;
    this.floorY=site.ground(0,0);
    const canvasU=(r.uMin+r.uMax)*.5, canvasV=(r.vMin+r.vMax)*.5;
    this.canvasOrigin=site.world(canvasU,canvasV);
    this.pinesOrigin=site.world(1.5,8.5);
    this.current={visit:++this.visit,elapsed:S.simT,fire:null,light:this.illumination.state,
      steps:new Float32Array(8*4),lantern:[0,0,0,0],firePoint:[0,0,0],weather:{wetOpen:0,wetCovered:0},listener:{},roofAxes:site.axes,
      canvasPoint:[0,site.ground(canvasU,canvasV)+(r.frontHeight+r.backHeight)*.5,0],
      pinesPoint:[0,site.ground(1.5,8.5)+2.6,0],
      roofHeights:[site.ground((r.uMin+r.uMax)*.5,r.vMin)+r.frontHeight,
                   site.ground((r.uMin+r.uMax)*.5,r.vMax)+r.backHeight]};
    const ground=this.lastGround;
    if (ground?.site===site) {
      this.current.weather.wetOpen=ground.open;
      this.current.weather.wetCovered=ground.covered;
    }
    this.refresh(ground?.site===site ? Math.max(0,S.simT-ground.time) : 0);
    CampCooking.enter();
  },
  advanceWetness(value,target,dt) {
    return lerp(value,target,-Math.expm1(-dt/(target>value?25:180)));
  },
  refresh(dt) {
    const sample=this.current, listener=sample.listener, local=sample.weather;
    const w=Weather.cur, pos=CampShore.player, uv=this.site.local(pos.x,pos.z);
    sample.elapsed=S.simT;
    sample.fire=this.fire.snapshot(S.simT);
    sample.firePoint[0]=Globe.dx(this.origin.x-Waves.originX);
    sample.firePoint[1]=this.floorY+.11;
    sample.firePoint[2]=this.origin.z-Waves.originZ;
    sample.canvasPoint[0]=Globe.dx(this.canvasOrigin.x-Waves.originX);
    sample.canvasPoint[2]=this.canvasOrigin.z-Waves.originZ;
    sample.pinesPoint[0]=Globe.dx(this.pinesOrigin.x-Waves.originX);
    sample.pinesPoint[2]=this.pinesOrigin.z-Waves.originZ;
    local.rain=w.rain; local.wind=w.wind; local.fog=w.fog;
    local.sunElevation=Sky.sunDir[1]; local.sun=Math.max(0,local.sunElevation);
    [local.windX,local.windZ]=windAt(this.origin.x,this.origin.z,w);
    [local.roofX,local.roofZ]=windAt(this.canvasOrigin.x,this.canvasOrigin.z,w);
    const trail=sample.steps;
    if(!trail[3] || Math.hypot(uv.u-trail[0],uv.v-trail[1])>.25) {
      trail.copyWithin(4,0,-4);
      trail[0]=uv.u;trail[1]=uv.v;trail[3]=1;
    }
    trail[2]=S.simT;
    // One swinging pool of light for the sand, the undergrowth and the pit.
    const lamp=sample.lantern;
    poseHandLamp(lamp,Globe.dx(pos.x-Waves.originX),this.site.ground(uv.u,uv.v),pos.z-Waves.originZ,CampShore);
    listener.distance=Math.hypot(uv.u,uv.v);
    const nearFire=smooth(.2,.6,sample.fire.flame)*(1-smooth(1.5,3,listener.distance));
    // Settled by a good fire, the captain has set the lantern down and turned it low.
    lamp[3]=(1-smooth(-.16,.075,local.sunElevation))*(1-(CampShore.seated ? .94 : .74)*nearFire);
    local.hour=Weather.hour; local.flash=Storm.flash;
    local.wetOpen=this.advanceWetness(local.wetOpen,local.rain,dt);
    // Wind-blown spray still dampens the floor under canvas.
    local.wetCovered=this.advanceWetness(local.wetCovered,local.rain*.055,dt);
    listener.roof=this.coverage(uv.u,uv.v);
    listener.rain=local.rain*(1-listener.roof);
    listener.wetness=lerp(local.wetOpen,local.wetCovered,listener.roof);
    listener.sand=this.site.sand(uv.u,uv.v);
    // Under a grate the wood is spread and the flames are kept low. The coals give the same heat.
    this.illumination.update(S.simT,local.windX,local.windZ,CampCooking.round ? {...sample.fire,flame:sample.fire.flame*.34} : sample.fire);
  },
  update(dt) {
    if (!this.current) return;
    this.advanceFire();
    this.refresh(dt);
    CampCooking.update(dt);
  },
  // The hearth, the wood lying about and whatever is over the fire, for the hand that reaches for them (reach.js).
  things() {
    const things=[{id:'hearth',u:0,v:0,h:.2,r:.62,reach:2.9,act:this.hearthOrder()}];
    if (!CampShore.seated && this.wood.carried<ARMFUL) for (const piece of this.wood.lying) {
      things.push({id:piece.id,u:piece.u,v:piece.v,h:.1,r:.35,reach:2,
        act:[campText(piece.kind==='drift' ? 'takeDriftwood' : 'takeBough'),()=>this.gather(piece)]});
    }
    return things.concat(CampCooking.things());
  },
  hearthOrder() {
    const {fire,weather}=this.current, laid=Math.round(fire.fuel/BILLET);
    if (fire.state!=='out') return this.wood.held && !fire.full ? [campText('addWood'),()=>this.feed()] : null;
    // One stick does not make a fire.
    if (laid+this.wood.held<2) return [campText('noWood')];
    if (weather.rain>.05 && !(Ledger.state?.provisions?.firestarter>0)) return [campText('woodWet')];
    return [campText('ignite'),()=>this.ignite()];
  },
  gather(piece) {
    if (!this.wood.gather(piece)) return;
    CampAudio.gather();
  },
  feed() {
    if (this.current.fire.full || !this.wood.spend()) return;
    this.fire.addWood(S.simT);
    this.refresh(0); CampCooking.update(0);
  },
  // Lay the first three billets and put a flame to them. In the rain it takes dry kindling from the boat.
  async ignite() {
    if (this.igniting || !this.inReach() || this.current.fire.state!=='out') return;
    const {visit}=this.current, wet=this.current.weather.rain>.05;
    this.igniting=true;
    try {
      if (wet) {
        const {archiveId}=Ledger.state;
        await Ledger.change(draft=>{
          if (this.current?.visit!==visit || !this.inReach() || this.current.fire.state!=='out' || draft.archiveId!==archiveId) throw Error(campText('rainLeft'));
          if ((draft.provisions?.firestarter || 0)<1) throw Error(campText('rainSpent'));
          draft.provisions.firestarter--;
        });
        if (this.current?.visit!==visit) return;
        toast(campText('rainLit'));
      }
      while (this.fire.snapshot(S.simT).fuel<2.5*BILLET && this.wood.spend()) this.fire.addWood(S.simT);
      this.fire.ignite();
      CampAudio.ignite(this.current);
      this.refresh(0); CampCooking.update(0);
    } catch (error) {
      if (this.current?.visit===visit) toast(error.message);
    } finally { this.igniting=false; }
  },
  leave() {
    if (!this.current) return;
    CampCooking.leave();
    this.wood.stack();
    this.lastGround={site:this.site,time:S.simT,open:this.current.weather.wetOpen,covered:this.current.weather.wetCovered};
    CampFirePass.release();
    harbourRenderer?.camp.release();
    this.site=this.current=this.illumination=null;
  }
};

export { CampLife };
