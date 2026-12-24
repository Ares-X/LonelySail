import { windAt } from '../voyage/sea-state.js';
import { Globe } from '../world/geography.js';
import { lerp, smooth } from '../core/math.js';
import { BILLET, CampfireSimulation, createFireIllumination } from './campfire.js';
import { ARMFUL, Firewood, dawns } from './firewood.js';
import { stranded } from './strandings.js';
import { campRoof, openSky } from '../world/camp-canopy-layout.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Storm } from '../world/storm.js';
import { CampCooking } from './cooking.js';
import { CampSite, campBeaches } from './beaches.js';
import { campText } from './text.js';
import { poseHandLamp } from './controls.js';
import { Ledger } from '../storage/ledger.js';
import { campRecord } from '../storage/camp-record.js';
import { slept } from './rested.js';
import { toast } from '../ui/dom.js';
import { S } from '../voyage/state.js';
import { CampFirePass } from '../render/passes/camp-fire.js';
import { CampShore } from './shore.js';
import { harbourRenderer } from '../render/coordinator.js';

// The simulation owns time. Rendering, sound and cooking all borrow this step's sample.
const CampLife = {
  visit:0, beach:null, site:null, current:null, wood:null, washed:null,
  // There is one canvas aboard. pitched says on which beach it stands, and where, until it is taken down.
  pitched:null, rigged:0,
  get up() { return !!this.pitched && this.pitched.id===this.beach?.id; },
  get roof() { return this.up ? campRoof : openSky; },
  // The stones of the last fire on this beach.
  get hearth() { return this.up ? this.pitched : Ledger.state?.camp?.hearths[this.beach?.id] ?? null; },
  coverage(u,v) {
    const r=this.roof;
    return smooth(-.10,.12,Math.min(u-r.uMin,r.uMax-u,v-r.vMin,r.vMax-v));
  },
  sample() { return this.current; },
  inReach() { return this.up && CampShore.distanceTo(0,0)<=2.9; },
  // There is a single fire. Off shore, catch up only when it is visited, saved or rested beside.
  // No graphics stay allocated.
  advanceFire() {
    if (!this.fire) return;
    // A navigation restore can move the voyage clock back, as for ground moisture.
    this.fire.advance(Math.max(0,S.simT-this.fireTime),S.simT);
    this.fireTime=S.simT;
  },
  checkpoint() {
    this.advanceFire();
    return {fire:this.fire?.checkpoint(),wood:this.wood?.checkpoint() ?? this.stowed?.wood,beach:this.wood?.beach.id ?? this.stowed?.id,pitched:this.pitched};
  },
  restore(saved,time) {
    this.fire=CampfireSimulation.restore(saved?.fire,time);
    this.fireTime=time;
    this.wood=null; this.stowed=saved?.wood && {id:saved.beach,wood:saved.wood};
    const at=saved?.pitched, beach=at && campBeaches.find(({id})=>id===at.id);
    this.pitched=beach && Number.isFinite(at.u) && Number.isFinite(at.v) && !beach.refuses(at.u,at.v) ? {id:at.id,u:at.u,v:at.v} : null;
  },
  rest(hours) {
    // A night in the bunk is any other night. One ashore, by a camp or in a tower, is a good one.
    if (CampShore.active && hours>4) Ledger.change(slept).catch(error=>toast(error.message));
    if (!this.fire) return;
    this.advanceFire();
    // The night burns the fire by the ship's clock, a minute of sailing to the hour, as sitting up would have.
    this.fire.rest(hours*60,S.simT);
    this.wood?.refresh();
    if (this.current) { this.comb(); this.refresh(0); CampCooking.update(0); }
  },
  enter(beach) {
    if (this.beach===beach) return;
    if (this.beach) this.leave();
    this.beach=beach;
    // Away from the beach it was left on, the canvas is back aboard and that fire is out.
    if (this.pitched && !this.up) this.strike();
    this.fire??=new CampfireSimulation();
    this.fireTime??=S.simT;
    this.advanceFire();
    if (this.wood?.beach!==beach) {
      this.wood=new Firewood(beach);
      if (this.stowed?.id===beach.id) this.wood.restore(this.stowed.wood);
      this.stowed=null;
    }
    this.wood.refresh(); this.comb();
    this.illumination=createFireIllumination(beach.id);
    this.current={beach:beach.name,visit:++this.visit,elapsed:S.simT,fire:null,light:this.illumination.state,rise:+this.up,
      steps:new Float32Array(8*4),lantern:[0,0,0,0],firePoint:[0,0,0],weather:{wetOpen:0,wetCovered:0},listener:{},roofAxes:beach.axes,
      canvasPoint:[0,0,0],brushPoint:[0,beach.ground(1.5,8.5)+2.6,0],roofHeights:[0,0]};
    this.brushOrigin=beach.world(1.5,8.5);
    const ground=this.lastGround, same=ground?.beach===beach;
    if (same) {
      this.current.weather.wetOpen=ground.open;
      this.current.weather.wetCovered=ground.covered;
    }
    this.settle();
    this.refresh(same ? Math.max(0,S.simT-ground.time) : 0);
    CampCooking.enter();
  },
  // Everything about the camp is measured from its fire. Take those measures again when the fire has moved.
  settle() {
    const site=this.site=new CampSite(this.beach,this.hearth ?? undefined), sample=this.current;
    this.rigged++;
    this.origin=site.fire;
    this.floorY=site.ground(0,0);
    const {roof}=this, u=(roof.uMin+roof.uMax)*.5, v=(roof.vMin+roof.vMax)*.5;
    this.canvasOrigin=site.world(u,v);
    if (!this.up) return;
    sample.canvasPoint[1]=site.ground(u,v)+(roof.frontHeight+roof.backHeight)*.5;
    sample.roofHeights[0]=site.ground(u,roof.vMin)+roof.frontHeight;
    sample.roofHeights[1]=site.ground(u,roof.vMax)+roof.backHeight;
  },
  // The canvas goes up with its fire at u, v on the beach. The ring of stones is what stays when it comes down.
  pitch({u,v}) {
    if (this.up || this.beach.refuses(u,v)) return false;
    const {beach}=this;
    this.pitched={id:beach.id,u,v};
    this.fire=new CampfireSimulation(); this.fireTime=S.simT;
    this.current.rise=0;
    this.current.weather.wetCovered=this.current.weather.wetOpen;
    this.settle(); this.refresh(0);
    CampAudio.gather();
    const old=Ledger.state?.camp?.hearths[beach.id];
    if (Ledger.state && (old?.u!==u || old.v!==v)) Ledger.change(draft=>{
      campRecord.open(draft).hearths[beach.id]={u,v};
    }).catch(error=>toast(error.message));
    return true;
  },
  // Rolled up and carried back. What was burning is put out, and wood left over stays by the stones.
  strike() {
    this.wood?.stack();
    this.pitched=null;
    this.fire=new CampfireSimulation(); this.fireTime=S.simT;
    if (!this.current) return;
    this.settle(); this.refresh(0);
    CampAudio.gather();
  },
  advanceWetness(value,target,dt) {
    return lerp(value,target,-Math.expm1(-dt/(target>value?25:180)));
  },
  refresh(dt) {
    const sample=this.current, listener=sample.listener, local=sample.weather;
    const w=Weather.cur, pos=CampShore.player, uv=this.site.local(pos.x,pos.z);
    sample.elapsed=S.simT;
    if (this.up) sample.rise=Math.min(1,sample.rise+dt/1.6);
    sample.fire=this.fire.snapshot(S.simT);
    sample.firePoint[0]=Globe.dx(this.origin.x-Waves.originX);
    sample.firePoint[1]=this.floorY+.11;
    sample.firePoint[2]=this.origin.z-Waves.originZ;
    sample.canvasPoint[0]=Globe.dx(this.canvasOrigin.x-Waves.originX);
    sample.canvasPoint[2]=this.canvasOrigin.z-Waves.originZ;
    sample.brushPoint[0]=Globe.dx(this.brushOrigin.x-Waves.originX);
    sample.brushPoint[2]=this.brushOrigin.z-Waves.originZ;
    local.rain=w.rain; local.wind=w.wind; local.fog=w.fog;
    local.sunElevation=Sky.sunDir[1]; local.sun=Math.max(0,local.sunElevation);
    [local.windX,local.windZ]=windAt(this.origin.x,this.origin.z,w);
    [local.roofX,local.roofZ]=windAt(this.canvasOrigin.x,this.canvasOrigin.z,w);
    const trail=sample.steps;
    const u=uv.u+this.site.u, v=uv.v+this.site.v;
    if(!trail[3] || Math.hypot(u-trail[0],v-trail[1])>.25) {
      trail.copyWithin(4,0,-4);
      trail[0]=u;trail[1]=v;trail[3]=1;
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
    const things=this.up ? [{id:'hearth',u:0,v:0,h:.2,r:.62,reach:2.9,act:this.hearthOrder()}] : [];
    if (!CampShore.seated && this.wood.carried<ARMFUL) for (const piece of this.wood.lying) {
      things.push({id:piece.id,...this.site.from(piece),h:.1,r:.35,reach:2,
        act:[campText(piece.kind==='drift' ? 'takeDriftwood' : 'takeBough'),()=>this.gather(piece)]});
    }
    if (!CampShore.seated && this.washed) things.push({...this.washed,...this.site.from(this.washed),h:.06,r:.2,reach:2,
      act:[campText('take-'+this.washed.kind),()=>this.pocket()]});
    return this.up ? things.concat(CampCooking.things()) : things;
  },
  // What last night's tide left on this beach, unless it has been picked up already.
  comb() {
    const camp=Ledger.state?.camp, dawn=dawns();
    this.washed=!Ledger.loaded || camp?.combed?.[this.beach.id]===dawn ? null : stranded(this.beach,dawn,camp?.kept ?? [],this.wood.pieces);
  },
  // The morning is spent and the find is aboard in the same entry.
  pocket() {
    const find=this.washed, {id}=this.beach, dawn=dawns();
    this.washed=null;
    CampAudio.gather();
    return Ledger.change(draft=>{
      const camp=campRecord.open(draft), combed=camp.combed??={};
      if (combed[id]===dawn) throw Error(campText('findGone'));
      combed[id]=dawn;
      if (find.kind==='clams') draft.fishMarket.bait.clam+=4;
      else if (!camp.kept?.includes(find.kind)) (camp.kept??=[]).push(find.kind);
    }).then(()=>toast(campText('found-'+find.kind)),error=>toast(error.message));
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
    this.lastGround={beach:this.beach,time:S.simT,open:this.current.weather.wetOpen,covered:this.current.weather.wetCovered};
    CampFirePass.release();
    harbourRenderer?.camp.release();
    this.beach=this.site=this.current=this.illumination=this.washed=null;
  }
};

export { CampLife };
