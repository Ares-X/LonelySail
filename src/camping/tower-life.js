import { smooth } from '../core/math.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Sky } from '../world/sky.js';
import { prepareLandingSurvey } from '../world/coastlines.js';
import { keepersTowers } from '../world/keepers-tower.js';
import { fitted, fittingFact } from '../world/northern-lighthouse-sites.js';
import { lighthouseBerth } from '../navigation/northern-lighthouse-marks.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { storyRecord } from '../story/facts.js';
import { Shipyard } from '../vessels/shipyard.js';
import { byId, calmInterface, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { Anchorage, CampShore, Freight, Ledger, Snd } from '../voyage/aboard.js';
import { Cam } from '../voyage/camera.js';
import { campText } from './text.js';
import { poseHandLamp } from './controls.js';
import { towerSite } from './tower-site.js';

const climbTime=1.7, jobTime=2.6;
// Come out opposite the middle of one of the lights, clear of the lantern's posts.
const stairhead=form=>[form.ring[1]*Math.cos(1.178),form.ring[1]*Math.sin(1.178)];
// Work that needs nothing from the shop, and stays done when the captain rows away for the rest.
const byHand=['nests','vines','salt'];
// How near the work a captain has to stand.
const siteReach=4.5;
const towerText=(tower,key,values)=>t('towers',tower.sea+'-'+key,values);

// One of the northern towers: walk up from the beach, climb to the lamp, mend and light it, sleep under it.
const towerLife=keeper=>{ const {tower,form}=keeper, {bench,door}=form, site=towerSite(keeper), seat=[(bench.x0+bench.x1)*.5+.03,(bench.z0+bench.z1)*.5]; return {
  keeper, site, name:'tower', get title() { return t('lighthouses',tower.sea); }, get area() { return this.title; }, reach:50, holds:true,
  seat:{id:'bench',u:seat[0],v:seat[1],rise:1.05,look:site.world(...form.faces),pitch:-.03}, rest:'towerRest',
  mark:lighthouseBerth(tower),
  nightSight:1,
  // The approach card opens in reach of the chart mark, which may lie well away from the berth.
  hail:450+Math.hypot(Globe.dx(tower.water[0]-keeper.berth[0]),tower.water[1]-keeper.berth[1]),
  up:false, climb:null, job:null, work:0, lantern:null, lighting:false,
  get moorings() { return keeper.moorings; },
  get pace() { return this.up ? 1.2 : 2.6; },

  // The finest ground takes a few seconds to survey. Have it ready before the boat reaches the beach.
  approach(distance) { if (distance<700) prepareLandingSurvey(keeper.shore); },
  enter() {
    this.up=false; this.climb=null; this.job=null; this.work=keeper.done.length; this.lantern=[0,0,0,0];
  },
  leave() {
    // Until the lamp burns nothing has been spent: what was carried up goes back down to the boat.
    const kept=keeper.done.filter(step=>byHand.includes(step));
    if (kept.length<this.work && !keeper.lit) toast(campText('towerCarriedBack'));
    if (Object.keys(keeper.begun).length) toast(campText('towerStoresBack'));
    keeper.done=kept; keeper.begun={}; keeper.night=0;
    this.lantern=this.climb=this.job=null; this.up=false;
    this.shade(0); CampAudio.leave();
  },
  update(dt,viewDt) {
    if (this.climb) this.advanceClimb(viewDt);
    if (this.job) this.advanceJob(viewDt);
    const {player}=CampShore, lamp=this.lantern, uv=this.site.local(player.x,player.z);
    poseHandLamp(lamp,Globe.dx(player.x-Waves.originX),this.floor(uv),player.z-Waves.originZ,CampShore);
    // By the burning lamp the captain needs no lantern.
    lamp[3]=this.up && keeper.lit ? 0 : .8*(1-smooth(-.16,.075,Sky.sunDir[1]));
  },

  floor({u,v}) { return this.up ? this.site.ground(0,0)-.35+form.gallery : this.site.ground(u,v); },
  eye(uv,rise,bob) { return this.floor(uv)+(rise ?? 1.62)+bob; },
  step(from,to) {
    if (this.climb || this.job) return null;
    return this.up ? this.site.gallery(to) : this.site.step(from,to);
  },
  footfall(right,pace) {
    if (this.up) { this.tread(right); return; }
    const {u,v}=this.site.local(CampShore.player.x,CampShore.player.z);
    CampAudio.step(right,pace,Weather.cur.rain,1-smooth(1.6,4.2,this.site.ground(u,v)));
  },
  tread(right) {
    if (!Snd.ready || Snd.ctx.state!=='running') return;
    const out=Snd.fxPan(right ? .15 : -.15,.10);
    const step=Snd.playFoley(right ? 'deckStepDryB' : 'deckStepDryA',Snd.ctx.currentTime,.93,.34,out);
    if (step) step.onended=()=>out.disconnect(); else out.disconnect();
  },

  atDoor() { return !this.up && !this.climb && CampShore.distanceTo(...door)<=1.8; },
  canRest() { return keeper.lit && !this.up && CampShore.seated; },
  things() {
    if (this.climb || this.job || CampShore.seated) return [];
    if (this.up) return [{id:'lamp',u:0,v:0,floor:this.floor({u:0,v:0}),h:1.35,r:.6,reach:4,act:this.mending(),also:this.wayDown}];
    return [{id:'door',u:door[0],v:door[1],h:1.25,r:.8,reach:1.9,act:[campText('towerClimb'),()=>this.takeStairs(true)]},
      {id:'bench',u:seat[0],v:seat[1],h:.45,r:.5,reach:1.9,act:[campText('sit'),()=>CampShore.settle(this.seat)]},...this.fittings()];
  },

  // A burning tower can be made fit to live in. Each fitting is a lot of stores off the boat and a few hours' work on the spot.
  fittings() {
    const lots=keeper.lit ? Freight.storesFor(tower) : [];
    return lots.map(({id})=>{ const {at:[u,v],h}=form.sites[id];
      return {id,u,v,h,r:.9,reach:siteReach,act:[campText('towerFit-'+this.nextWork(id)),()=>this.startJob(id)]}; });
  },
  nextWork:id=>tower.fittings.find(fitting=>fitting.id===id).work[keeper.begun[id] || 0],
  startJob(id) {
    if (this.job) return;
    CampShore.resetMovement();
    this.job={id,t:0,knocks:0,done:false};
  },
  advanceJob(dt) {
    const j=this.job, before=j.t;
    // The light goes, the hammer is heard, and the work is there when it comes back.
    j.t+=dt/jobTime;
    if (j.t*jobTime>=.45+j.knocks*.31 && j.t<.8) { j.knocks++; this.tread(j.knocks%3===0); }
    if (before<.5 && j.t>=.5) this.finishStep();
    if (j.t>=.5 && !j.done) j.t=.5;
    if (j.t>=1) this.job=null;
    this.shade(calmInterface() ? 0 : smooth(0,.3,j.t)*(1-smooth(.7,1,j.t)));
  },
  // The last step spends the lot: out of the hold and into the tower in one transaction.
  finishStep() {
    const {job}=this, {id}=job, steps=(keeper.begun[id] || 0)+1;
    if (steps<tower.fittings.find(fitting=>fitting.id===id).work.length) { keeper.begun[id]=steps; job.done=true; return; }
    Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      if (fitted(tower,id,draft.story)) return;
      Freight.useStores(draft,tower,id);
      storyRecord.learn(draft.story,fittingFact(tower,id),'tower:'+tower.sea);
    }).then(()=>{ delete keeper.begun[id]; Freight.restow(); })
      .catch(error=>toast(error.message))
      .finally(()=>{ job.done=true; });
  },
  // What a place that can be mended looks like to someone standing by it.
  fittingWords() {
    const at=tower.fittings?.find(({id})=>CampShore.distanceTo(...form.sites[id].at)<=siteReach);
    if (!at) return '';
    if (fitted(tower,at.id)) return towerText(tower,at.id+'-done');
    if (Freight.storesFor(tower).includes(at)) return towerText(tower,at.id+'-'+this.nextWork(at.id));
    return towerText(tower,at.id);
  },
  // The stair is always a step away on the gallery. Down on the bench, a burning lamp overhead is reason enough to stay the night.
  otherwise() {
    if (this.climb) return null;
    if (this.up) return {also:this.wayDown};
    return this.canRest() ? {act:[campText('towerRest'),()=>Anchorage.rest()]} : null;
  },
  get wayDown() { return [campText('towerDescend'),()=>this.takeStairs(false)]; },

  shade(amount) { byId('tower-stair').style.opacity=amount; },
  takeStairs(up) {
    if (this.climb || up===this.up || up && !this.atDoor()) return;
    CampShore.resetMovement();
    if (CampShore.seated) CampShore.stand();
    if (calmInterface()) { this.arrive(up); return; }
    this.climb={up,t:0,steps:0};
  },
  advanceClimb(dt) {
    const c=this.climb, before=c.t;
    c.t+=dt/climbTime;
    if (c.t*climbTime>=c.steps*.29) this.tread(c.steps++%2===1);
    if (before<.5 && c.t>=.5) this.arrive(c.up);
    if (c.t>=1) this.climb=null;
    this.shade(smooth(0,.42,c.t)*(1-smooth(.58,1,c.t)));
  },
  arrive(up) {
    this.up=up;
    const {world}=this.site;
    CampShore.player=world(...up ? stairhead(form) : door);
    if (up) CampShore.face(world(0,0),-.10); else CampShore.face(this.seat.look,-.05);
  },

  aboard:id=>(Ledger.state?.provisions?.[id] || 0)>0,
  ready() {
    return this.up && !this.climb && !keeper.lit &&
      (byHand.includes(tower.steps[this.work]) || tower.supplies.every(this.aboard));
  },
  // The steps before the flame are only the hands at work. The flame settles the account.
  mend() {
    if (!this.ready()) return;
    const step=tower.steps[this.work];
    if (step==='flame') this.light();
    else {
      this.work++; keeper.done=tower.steps.slice(0,this.work);
      if (step==='glass') Snd.glassTap(); else if (step!=='oil') this.tread(false);
    }
  },
  mending() {
    return this.ready() ? [campText('towerMend-'+tower.steps[this.work]),this.lighting ? null : ()=>this.mend()] : null;
  },
  light() {
    if (this.lighting) return;
    this.lighting=true;
    return Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      if (draft.story.facts[tower.relight]) return;
      const {provisions}=draft;
      if (!tower.supplies.every(id=>provisions[id]>0)) throw Error(campText('towerSpent'));
      for (const id of tower.supplies) provisions[id]--;
      storyRecord.learn(draft.story,tower.relight,'tower:'+tower.sea);
    }).then(()=>{ if (this.lantern) CampAudio.transient('ignite',.45,0); })
      .catch(error=>toast(error.message))
      .finally(()=>{ this.lighting=false; });
  },

  // What there is to see and to read here, in a line at the foot of the view.
  words() {
    if (this.climb || this.job) return '';
    if (!this.up) return !this.atDoor() ? keeper.lit ? this.fittingWords() : '' : keeper.lit ? campText('towerBookLit') : towerText(tower,'book');
    if (keeper.lit) return campText('towerLit',{period:tower.period});
    const step=tower.steps[this.work];
    if (byHand.includes(step)) return towerText(tower,step);
    const missing=tower.supplies.filter(id=>!this.aboard(id));
    if (missing.length===tower.supplies.length) return towerText(tower,'dark');
    if (missing.length) return campText('towerMissing',{item:t('provisions','supply-'+missing[0])});
    return step==='flame' ? campText('towerWork-flame') : towerText(tower,step);
  },
  // Out on the grass, looking back: the lamp goes on flashing while the stars turn, a little hurried like them.
  night() {
    CampShore.player=this.site.world(...form.watch);
    CampShore.face(this.site.firstLook,0);
    this.lantern[3]=0;
    return {pitch:.47,frame(t,seconds) { keeper.night=2.2*seconds; }};
  },
  // Wake on the bench under the porch.
  wake() {
    keeper.night=0;
    CampShore.resetMovement();
    CampShore.bob=CampShore.gaitAmount=0;
    CampShore.player=this.site.world(...form.wake); CampShore.standing=CampShore.stance=null;
    CampShore.settle(this.seat);
    CampShore.crossing=null; Cam.update(0);
  }
}; };

export const TowerLives=keepersTowers.map(towerLife);
