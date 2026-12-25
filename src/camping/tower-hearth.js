import { smooth } from '../core/math.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Sky } from '../world/sky.js';
import { Storm } from '../world/storm.js';
import { highestTide } from '../world/tide.js';
import { S } from '../voyage/state.js';
import { CampCooking, CampLife, CampShore } from '../voyage/aboard.js';
import { CampfireSimulation, createFireIllumination } from './campfire.js';
import { Firewood } from './firewood.js';
import { fireTending } from './fire-tending.js';

// How much of an open fire's light the hood and the cheeks let out into the room.
const OUT=.10;

// The fire in a keeper's hearth, and the wood for it. It is the camp's fire (campfire.js) under another roof: it burns, cooks and
// is saved the same way. The visitor's place (tower-life.js) says when somebody is in the room with it.
export function towerHearth(keeper,site) {
  const {room,strand}=keeper.form;
  // The tide line below the landing in the terms of a camping beach: u along the water, v up from it.
  const shore={id:keeper.tower.sea+'-tower',strand:{...strand,level:highestTide},trees:[],ground:(u,v)=>keeper.footing(...strand.at(u,v))};
  return {
    ...fireTending,
    fire:null, fireTime:0, wood:null, current:null,
    grate:{u:room.fire[0],v:room.fire[2]}, creel:{u:room.creel[0],v:room.creel[1]},
    sample() { return this.current; },
    inReach() { return !!this.current && CampShore.distanceTo(room.fire[0],room.fire[2])<=1.9; },
    // Ashore: see to what the tide has brought and how far the fire has burnt down.
    arrive() {
      this.fire??=new CampfireSimulation(); this.wood??=new Firewood(shore);
      this.fireTime=Math.min(this.fireTime || S.simT,S.simT);
      this.advanceFire(); this.wood.refresh();
    },
    depart() { this.leave(); this.wood.stack(); },
    // In the room with it.
    enter() {
      const floor=keeper.floor(), [u,,v]=room.fire, [c,s]=keeper.axes;
      this.illumination=createFireIllumination(shore.id);
      this.origin=site.world(u,v); this.height=floor-room.floor+room.fire[1];
      this.current={hearth:true,visit:++CampLife.visit,elapsed:S.simT,fire:null,light:this.illumination.state,lantern:[0,0,0,0],firePoint:[0,0,0],steps:new Float32Array(8*4),
        weather:{wetOpen:0,wetCovered:0,rain:0,windX:0,windZ:0,roofX:0,roofZ:0},listener:{roof:1,rain:0,wetness:0,sand:0},axes:[c,s,-s,c],wood:room.billets};
      this.wood.stack();
      this.refresh(0);
      CampCooking.enter();
    },
    leave() {
      if (!this.current) return;
      CampCooking.leave();
      this.current=this.illumination=null;
    },
    refresh() {
      const {current:sample}=this, {weather,firePoint:p}=sample;
      sample.elapsed=S.simT;
      sample.fire=this.fire.snapshot(S.simT);
      p[0]=Globe.dx(this.origin.x-Waves.originX); p[1]=this.height; p[2]=this.origin.z-Waves.originZ;
      weather.fog=Weather.cur.fog; weather.flash=Storm.flash; weather.hour=Weather.hour; weather.sunElevation=Sky.sunDir[1];
      this.look(sample.fire,S.simT);
    },
    // The flames stay under the hood and the smoke goes up it. Under a grate the wood is spread and they are lower still.
    look(fire,elapsed) {
      this.illumination.update(elapsed,0,0,{...fire,flame:fire.flame*(CampCooking.round ? .30 : .52),smoke:0});
    },
    get glow() { const l=this.current.light; return OUT*(l.intensity+.9*l.coalHeat); },
    update(dt) {
      this.advanceFire();
      if (!this.current) return;
      this.refresh(); CampCooking.update(dt);
    },
    rest(hours) {
      if (!this.fire) return;
      this.advanceFire();
      this.fire.rest(hours*60,S.simT); this.wood?.refresh();
      if (this.current) { this.refresh(); CampCooking.update(0); }
    },
    // A night beside it, hurried like the sky: the frames only look on, and rest settles the account.
    watchNight(hours) {
      const asleep=CampfireSimulation.restore(this.fire.checkpoint(),S.simT), {elapsed}=this.current;
      let slept=0;
      return (t,seconds)=>{
        const passed=hours*60*smooth(.08,.91,t);
        asleep.rest(Math.max(0,passed-slept),S.simT); slept=Math.max(slept,passed);
        this.current.elapsed=elapsed+seconds; this.current.fire=asleep.snapshot(S.simT);
        this.look(this.current.fire,elapsed+seconds);
      };
    },
    things() {
      return [{id:'hearth',...this.grate,floor:keeper.floor()-room.floor+room.fire[1],h:.12,r:.34,reach:1.9,act:this.hearthOrder()},...CampCooking.things()];
    },
    driftwood() { return this.lyingWood(({u,v})=>{ const [a,b]=strand.at(u,v); return {u:a,v:b}; }); },
    checkpoint() { this.advanceFire(); return {fire:this.fire?.checkpoint(),wood:this.wood?.checkpoint()}; },
    restore(saved,time) {
      this.fire=CampfireSimulation.restore(saved?.fire,time); this.fireTime=time;
      this.wood=saved?.wood ? new Firewood(shore) : null; this.wood?.restore(saved.wood);
    }
  };
}
