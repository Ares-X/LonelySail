import { windAt } from '../voyage/sea-state.js';
import { Globe } from '../world/geography.js';
import { lerp, smooth } from '../core/math.js';
import { CAMPFIRE_LOG_SLOTS, CampfireSimulation, createFireIllumination } from './campfire.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Storm } from '../world/trail-and-storm.js';
import { CampCooking } from './cooking.js';
import { applyCampText, campText } from './text.js';
import { Ledger } from '../storage/ledger.js';
import { toast } from '../ui/dom.js';
import { S } from '../voyage/state.js';
import { CampFirePass } from '../render/passes/camp-fire.js';
import { CampShore } from './shore.js';
import { Anchorage } from '../voyage/anchorage.js';
import { harbourRenderer } from '../render/coordinator.js';

// The simulation owns time. Rendering, sound and cooking all borrow this step's sample.
const CampLife = {
  roof:Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65,frontHeight:2.05,backHeight:1.22}),
  visit:0, site:null, current:null, controls:null,
  coverage(u,v) {
    const r=this.roof;
    return smooth(-.10,.12,Math.min(u-r.uMin,r.uMax-u,v-r.vMin,r.vMax-v));
  },
  sample() { return this.current; },
  inReach() { return !!this.site && CampShore.distanceTo(0,0)<=2.75; },
  // This is the single hearth on Wind-Pine Isle. Off shore, catch up only
  // when it is visited, saved or rested beside. No graphics stay allocated.
  advanceFire() {
    if (!this.fire) return;
    // A navigation restore can move the voyage clock back, as for ground moisture.
    this.fire.advance(Math.max(0,S.simT-this.fireTime),S.simT);
    this.fireTime=S.simT;
  },
  saveFire() {
    this.advanceFire();
    return this.fire?.checkpoint();
  },
  restoreFire(saved,time) {
    this.fire=CampfireSimulation.restore(saved,time);
    this.fireTime=time;
  },
  rest(hours) {
    if (!this.fire) return;
    this.advanceFire();
    this.fire.rest(hours*3600,S.simT);
    if (this.current) {
      this.current.dawn=S.simT;
      this.refresh(0);
      CampCooking.update(0);
    }
  },
  enter(site) {
    if (this.site===site) return;
    if (this.site) this.leave();
    this.site=site;
    if (!this.fire) {
      this.fire=new CampfireSimulation('out');
      this.fireTime=S.simT;
    }
    this.advanceFire();
    this.illumination=createFireIllumination(site.id);
    const origin=site.world(0,0), u=site.world(1,0), v=site.world(0,1), r=this.roof;
    this.origin=origin;
    this.axes=[Globe.dx(u.x-origin.x),u.z-origin.z,Globe.dx(v.x-origin.x),v.z-origin.z];
    this.floorY=site.ground(0,0);
    const canvasU=(r.uMin+r.uMax)*.5, canvasV=(r.vMin+r.vMax)*.5;
    this.canvasOrigin=site.world(canvasU,canvasV);
    this.pinesOrigin=site.world(1.5,8.5);
    this.current={visit:++this.visit,elapsed:S.simT,fire:null,light:this.illumination.state,
      steps:new Float32Array(8*4),lantern:[0,0,0,0],firePoint:[0,0,0],weather:{wetOpen:0,wetCovered:0},listener:{},roofAxes:this.axes,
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
    const actions=document.getElementById('camp-actions');
    this.mount(actions);
    CampCooking.mount(actions);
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
    const {yaw,stride,gaitAmount,bob,seated,motion}=CampShore;
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const swing=motion.matches ? 0 : gaitAmount*Math.sin(stride*.5);
    const reach=.39+.26*swing, hand=.31+.075*swing;
    const lamp=sample.lantern;
    lamp[0]=Globe.dx(pos.x-Waves.originX)+sn*reach-cs*hand;
    lamp[1]=this.site.ground(uv.u,uv.v)+(seated ? .61:1.04)+2*bob;
    lamp[2]=pos.z-Waves.originZ+cs*reach+sn*hand;
    listener.distance=Math.hypot(uv.u,uv.v);
    const nearFire=smooth(.2,.6,sample.fire.flame)*(1-smooth(1.5,3,listener.distance));
    lamp[3]=(1-smooth(-.16,.075,local.sunElevation))*(1-.74*nearFire);
    local.flash=Storm.flash;
    local.wetOpen=this.advanceWetness(local.wetOpen,local.rain,dt);
    // Wind-blown spray still dampens the floor under canvas.
    local.wetCovered=this.advanceWetness(local.wetCovered,local.rain*.055,dt);
    listener.roof=this.coverage(uv.u,uv.v);
    listener.rain=local.rain*(1-listener.roof);
    listener.wetness=lerp(local.wetOpen,local.wetCovered,listener.roof);
    listener.sand=this.site.sand(uv.u,uv.v);
    // Cooling coals glimmer for a few seconds after waking. Spent wood
    // supplies no fuel or cooking heat and stays spent in the saved voyage.
    if (sample.fire.state!=='out') sample.dawn=undefined;
    const afterglow=sample.dawn===undefined ? 0 : 1-smooth(0,42,S.simT-sample.dawn);
    const visibleFire=afterglow>0 ? {...sample.fire,embers:.47*afterglow,smoke:.14*afterglow} : sample.fire;
    this.illumination.update(S.simT,local.windX,local.windZ,visibleFire);
    this.syncControls();
  },
  update(dt) {
    if (!this.current) return;
    this.advanceFire();
    this.refresh(dt);
    CampCooking.update(dt);
  },
  act(action) {
    if (!this.inReach() || this.igniting) return false;
    const fire=this.current.fire;
    let changed=false;
    if (action==='add') {
      changed=this.fire.addWood(S.simT);
      if (changed && fire.state==='small') this.fire.setState('steady',S.simT);
      if (changed && fire.state==='steady') this.fire.setState('roaring',S.simT);
    }
    if (action==='ignite' && fire.state==='out') {
      if (this.current.weather.rain>.05) {
        if (!Ledger.loaded || (Ledger.state?.provisions?.firestarter || 0)<=0) {
          toast(campText('rainMissing'));
          this.syncControls();
          return false;
        }
        const visit=this.current.visit, archiveId=Ledger.state.archiveId;
        this.igniting=true;
        Ledger.change(draft=>{
          if (this.current?.visit!==visit || !this.inReach() || this.current.fire.state!=='out' || draft.archiveId!==archiveId) throw Error(campText('rainLeft'));
          if ((draft.provisions?.firestarter || 0)<1) throw Error(campText('rainSpent'));
          draft.provisions.firestarter--;
        }).then(()=>{
          if (!this.current || this.current.visit!==visit) return;
          this.fire.setState('small',S.simT);
          toast(campText('rainLit'));
          CampAudio.ignite(this.current);
          this.refresh(0); CampCooking.update(0);
        }).catch(error=>{
          if (this.current?.visit!==visit) return;
          toast(error.message);
          this.syncControls();
        }).finally(()=>{ this.igniting=false; });
        return false;
      }
      changed=this.fire.setState('small',S.simT);
    }
    if (action==='bank' && fire.flame>0) changed=this.fire.setState('embers',S.simT);
    if (action==='extinguish' && fire.state!=='out') changed=this.fire.setState('out',S.simT);
    if (changed) { this.refresh(0); CampCooking.update(0); }
    return changed;
  },
  mount(parent) {
    const group=document.createElement('div');
    const button=(id,key,action)=>{
      const b=document.createElement('button'); b.type='button'; b.id=id; b.dataset.campText=key;
      b.onclick=action==='rest' ? ()=>Anchorage.rest() : ()=>{
        if(this.act(action) && action==='ignite')CampAudio.ignite(this.current);
      };
      group.appendChild(b); return b;
    };
    this.controls={group,rest:button('camp-rest','rest','rest'),
      add:button('camp-add-wood','addWood','add'),
      ignite:button('camp-ignite','ignite','ignite'),bank:button('camp-bank','bank','bank'),
      out:button('camp-extinguish','extinguish','extinguish'),status:document.createElement('span')};
    this.controls.status.id='camp-fire-status';
    this.controls.status.setAttribute('role','status');
    group.appendChild(this.controls.status);
    applyCampText(group);
    parent.appendChild(group); this.syncControls();
  },
  syncControls() {
    if (!this.controls) return;
    const c=this.controls, f=this.current.fire, cold=f.state==='out', near=this.current.listener.distance<=2.75;
    if(c.group.hidden===near) c.group.hidden=!near;
    if(c.ignite.hidden===cold) c.ignite.hidden=!cold;
    if(c.rest.disabled!==cold) c.rest.disabled=cold;
    const banked=cold || f.state==='embers';
    if(c.bank.hidden!==banked) c.bank.hidden=banked;
    if(c.out.hidden!==cold) c.out.hidden=cold;
    const full=f.fuel>=.98 && f.addedLogs>=CAMPFIRE_LOG_SLOTS;
    if(c.add.disabled!==full) c.add.disabled=full;
    let note=cold ? campText('fireFirst') : '';
    if (cold && this.current.weather.rain>.05) {
      note=campText('fireCompound',{
        first:note,rain:campText(Ledger.state?.provisions.firestarter ? 'rainUse' : 'rainWet')
      });
    }
    if (c.status.textContent!==note) c.status.textContent=note;
    if (c.status.hidden===!!note) c.status.hidden=!note;
  },
  leave() {
    if (!this.current) return;
    CampCooking.leave();
    this.controls?.group.remove();
    this.controls=null;
    this.lastGround={site:this.site,time:S.simT,open:this.current.weather.wetOpen,covered:this.current.weather.wetCovered};
    CampFirePass.release();
    harbourRenderer?.camp.release();
    this.site=this.current=this.illumination=null;
  }
};

export { CampLife };
