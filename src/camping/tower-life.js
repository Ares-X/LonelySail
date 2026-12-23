import { smooth } from '../core/math.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Sky } from '../world/sky.js';
import { prepareLandingSurvey } from '../world/coastlines.js';
import { keepersTowers } from '../world/keepers-tower.js';
import { lighthouseBerth } from '../navigation/northern-lighthouse-marks.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { storyRecord } from '../story/facts.js';
import { Shipyard } from '../vessels/shipyard.js';
import { byId, calmInterface, setReadout, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { Anchorage, CampShore, Ledger, Snd } from '../voyage/aboard.js';
import { Cam } from '../voyage/camera.js';
import { applyCampText, campText } from './text.js';
import { poseHandLamp } from './controls.js';
import { towerSite } from './tower-site.js';

const climbTime=1.7;
// Come out opposite the middle of one of the lights, clear of the lantern's posts.
const stairhead=form=>[form.ring[1]*Math.cos(1.178),form.ring[1]*Math.sin(1.178)];
// Work that needs nothing from the shop, and stays done when the captain rows away for the rest.
const byHand=['nests','vines','salt'];
const towerText=(tower,key,values)=>t('towers',tower.sea+'-'+key,values);

// One of the northern towers: walk up from the beach, climb to the lamp, mend and light it, sleep under it.
const towerLife=keeper=>{ const {tower,form}=keeper, {bench,door}=form, site=towerSite(keeper), seat=[(bench.x0+bench.x1)*.5+.03,(bench.z0+bench.z1)*.5]; return {
  keeper, site, name:'tower', get title() { return t('lighthouses',tower.sea); }, get area() { return this.title; }, reach:50, holds:true,
  seat:{u:seat[0],v:seat[1],look:site.world(...form.faces),pitch:-.03},
  rest:{ask:'towerRest',confirm:'towerRestConfirm'},
  mark:lighthouseBerth(tower),
  nightSight:1,
  // The approach card opens in reach of the chart mark, which may lie well away from the berth.
  hail:450+Math.hypot(Globe.dx(tower.water[0]-keeper.berth[0]),tower.water[1]-keeper.berth[1]),
  up:false, climb:null, work:0, controls:null, lantern:null, lighting:false,
  get pace() { return this.up ? 1.2 : 2.6; },

  // The finest ground takes a few seconds to survey. Have it ready before the boat reaches the beach.
  approach(distance) { if (distance<700) prepareLandingSurvey(keeper.shore); },
  enter() {
    this.up=false; this.climb=null; this.work=keeper.done.length; this.lantern=[0,0,0,0];
    this.mount(byId('camp-actions'));
  },
  leave() {
    // Until the lamp burns nothing has been spent: what was carried up goes back down to the boat.
    const kept=keeper.done.filter(step=>byHand.includes(step));
    if (kept.length<this.work && !keeper.lit) toast(campText('towerCarriedBack'));
    keeper.done=kept; keeper.night=0;
    this.controls.group.remove();
    this.controls=this.lantern=this.climb=null; this.up=false;
    this.shade(0); CampAudio.leave();
  },
  update(dt,viewDt) {
    if (this.climb) this.advanceClimb(viewDt);
    const {player}=CampShore, lamp=this.lantern, uv=this.site.local(player.x,player.z);
    poseHandLamp(lamp,Globe.dx(player.x-Waves.originX),this.floor(uv),player.z-Waves.originZ,CampShore);
    // By the burning lamp the captain needs no lantern.
    lamp[3]=this.up && keeper.lit ? 0 : .8*(1-smooth(-.16,.075,Sky.sunDir[1]));
    this.syncControls();
  },

  floor({u,v}) { return this.up ? this.site.ground(0,0)-.35+form.gallery : this.site.ground(u,v); },
  eye(uv,seated,bob) { return this.floor(uv)+(seated ? 1.05 : 1.62)+bob; },
  step(from,to) {
    if (this.climb) return null;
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
  canSit(from) { return !this.up && !this.climb && from.u>bench.x0-.1 && Math.hypot(from.u-seat[0],from.v-seat[1])<=1.7; },
  canRest() { return keeper.lit && this.atDoor(); },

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
    CampShore.syncSeat();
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
    this.syncControls();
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
    }).then(()=>{ if (this.controls) CampAudio.transient('ignite',.45,0); })
      .catch(error=>toast(error.message))
      .finally(()=>{ this.lighting=false; if (this.controls) this.syncControls(); });
  },

  mount(parent) {
    const group=document.createElement('div');
    const button=(id,key,run)=>{
      const b=document.createElement('button'); b.type='button'; b.id=id; b.dataset.campText=key; b.onclick=run;
      group.append(b); return b;
    };
    const status=document.createElement('span');
    status.id='tower-status'; status.setAttribute('role','status');
    this.controls={group,rest:button('tower-rest','towerRest',()=>Anchorage.rest()),
      mend:button('tower-mend','towerMend-flame',()=>this.mend()),
      climb:button('tower-climb','towerClimb',()=>this.takeStairs(true)),
      descend:button('tower-descend','towerDescend',()=>this.takeStairs(false)),status};
    group.append(status);
    applyCampText(group);
    parent.append(group); this.syncControls();
  },
  words() {
    if (this.climb) return '';
    if (!this.up) return !this.atDoor() ? '' : keeper.lit ? campText('towerBookLit') : towerText(tower,'book');
    if (keeper.lit) return campText('towerLit',{period:tower.period});
    const step=tower.steps[this.work];
    if (byHand.includes(step)) return towerText(tower,step);
    const missing=tower.supplies.filter(id=>!this.aboard(id));
    if (missing.length===tower.supplies.length) return towerText(tower,'dark');
    if (missing.length) return campText('towerMissing',{item:t('provisions','supply-'+missing[0])});
    return step==='flame' ? campText('towerWork-flame') : towerText(tower,step);
  },
  syncControls() {
    const c=this.controls, show=(node,on)=>{ if (node.hidden===on) node.hidden=!on; };
    const mending=this.ready();
    show(c.climb,this.atDoor()); show(c.descend,this.up && !this.climb); show(c.rest,this.canRest()); show(c.mend,mending);
    if (mending) {
      c.mend.dataset.campText='towerMend-'+tower.steps[this.work];
      setReadout(c.mend,campText(c.mend.dataset.campText));
      if (c.mend.disabled!==this.lighting) c.mend.disabled=this.lighting;
    }
    const words=this.words();
    setReadout(c.status,words); show(c.status,!!words); show(c.group,!!words || this.up);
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
    CampShore.standing=this.site.world(...form.wake);
    CampShore.takeSeat(); CampShore.syncSeat(); Cam.update(0);
  }
}; };

export const TowerLives=keepersTowers.map(towerLife);
