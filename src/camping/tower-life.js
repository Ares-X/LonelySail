import { smooth } from '../core/math.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Sky } from '../world/sky.js';
import { prepareLandingSurvey } from '../world/coastlines.js';
import { keepersPlan, keepersShore, keepersTower } from '../world/keepers-tower.js';
import { keepersMark } from '../navigation/northern-lighthouse-marks.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { storyRecord } from '../story/facts.js';
import { Shipyard } from '../vessels/shipyard.js';
import { byId, calmInterface, setReadout, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { Anchorage, CampShore, Ledger, Snd } from '../voyage/aboard.js';
import { Cam } from '../voyage/camera.js';
import { applyCampText, campText } from './text.js';
import { poseHandLamp } from './controls.js';
import { TowerSite } from './tower-site.js';

const {along,gallery,door,bench}=keepersPlan, {tower}=keepersTower;
const supplies=['lampGlass','lampOil'];
const seatU=(bench.x0+bench.x1)*.5+.03, seatV=(bench.z0+bench.z1)*.5;
const climbTime=1.7;
// Come out opposite the middle of a broken light, clear of the lantern's posts.
const stairhead=[1.8*Math.cos(1.178),1.8*Math.sin(1.178)];

// The Turnsail Basin tower: walk up from the beach, climb to the lantern, mend and light it, sleep under it.
export const TowerLife={
  site:TowerSite, name:'tower', title:'towerTitle', area:'towerArea', reach:50, holds:true,
  seat:{u:seatU,v:seatV,look:TowerSite.world(...along(400)),pitch:-.03},
  rest:{ask:'towerRest',confirm:'towerRestConfirm'},
  mark:keepersMark,
  nightSight:1,
  up:false, climb:null, work:null, controls:null, lantern:null, lighting:false,
  get pace() { return this.up ? 1.2 : 2.6; },

  // The finest ground takes a few seconds to survey. Have it ready before the boat reaches the beach.
  approach(distance) { if (distance<700) prepareLandingSurvey(keepersShore()); },
  enter() {
    this.up=false; this.climb=null; this.work='glass'; this.lantern=[0,0,0,0];
    this.mount(byId('camp-actions'));
  },
  leave() {
    // Until the lamp burns nothing has been spent: what was carried up goes back down to the boat.
    if (this.work!=='glass' && !keepersTower.lit) toast(campText('towerCarriedBack'));
    keepersTower.glazed=false; keepersTower.night=0;
    this.controls.group.remove();
    this.controls=this.lantern=this.work=this.climb=null; this.up=false;
    this.shade(0); CampAudio.leave();
  },
  update(dt,viewDt) {
    if (this.climb) this.advanceClimb(viewDt);
    const {player}=CampShore, lamp=this.lantern, uv=this.site.local(player.x,player.z);
    poseHandLamp(lamp,Globe.dx(player.x-Waves.originX),this.floor(uv),player.z-Waves.originZ,CampShore);
    // By the burning lamp the captain needs no lantern.
    lamp[3]=this.up && keepersTower.lit ? 0 : .8*(1-smooth(-.16,.075,Sky.sunDir[1]));
    this.syncControls();
  },

  floor({u,v}) { return this.up ? this.site.ground(0,0)-.35+gallery : this.site.ground(u,v); },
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
  canSit(from) { return !this.up && !this.climb && from.u>5.5 && Math.hypot(from.u-seatU,from.v-seatV)<=1.7; },
  canRest() { return keepersTower.lit && this.atDoor(); },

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
    CampShore.player=world(...up ? stairhead : door);
    if (up) CampShore.face(world(0,0),-.10); else CampShore.face(this.seat.look,-.05);
    CampShore.syncSeat();
  },

  aboard:id=>(Ledger.state?.provisions?.[id] || 0)>0,
  // Glass, oil, flame. The first two are only the hands at work; the last one settles the account.
  mend() {
    if (!this.up || this.climb || keepersTower.lit || !supplies.every(this.aboard)) return;
    if (this.work==='glass') { this.work='oil'; keepersTower.glazed=true; Snd.glassTap(); }
    else if (this.work==='oil') this.work='flame';
    else this.light();
    this.syncControls();
  },
  light() {
    if (this.lighting) return;
    this.lighting=true;
    return Ledger.change(draft=>{
      Shipyard.requireVoyage(draft);
      if (draft.story.facts[tower.relight]) return;
      if (!supplies.every(id=>draft.provisions[id]>0)) throw Error(campText('towerSpent'));
      for (const id of supplies) delete draft.provisions[id];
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
      mend:button('tower-mend','towerMend-glass',()=>this.mend()),
      climb:button('tower-climb','towerClimb',()=>this.takeStairs(true)),
      descend:button('tower-descend','towerDescend',()=>this.takeStairs(false)),status};
    group.append(status);
    applyCampText(group);
    parent.append(group); this.syncControls();
  },
  words() {
    if (this.climb) return '';
    if (!this.up) return this.atDoor() ? campText(keepersTower.lit ? 'towerBookLit' : 'towerBook') : '';
    if (keepersTower.lit) return campText('towerLit');
    const missing=supplies.filter(id=>!this.aboard(id));
    if (missing.length===2) return campText('towerDark');
    if (missing.length) return campText('towerMissing',{item:t('provisions','supply-'+missing[0])});
    return campText('towerWork-'+this.work);
  },
  syncControls() {
    const c=this.controls, show=(node,on)=>{ if (node.hidden===on) node.hidden=!on; };
    const mending=this.up && !this.climb && !keepersTower.lit && supplies.every(this.aboard);
    show(c.climb,this.atDoor()); show(c.descend,this.up && !this.climb); show(c.rest,this.canRest()); show(c.mend,mending);
    if (mending) {
      c.mend.dataset.campText='towerMend-'+this.work;
      setReadout(c.mend,campText(c.mend.dataset.campText));
      if (c.mend.disabled!==this.lighting) c.mend.disabled=this.lighting;
    }
    const words=this.words();
    setReadout(c.status,words); show(c.status,!!words); show(c.group,!!words || this.up);
  },

  // Out on the grass, looking back: the lamp goes on flashing while the stars turn, a little hurried like them.
  night() {
    CampShore.player=this.site.world(...along(27,7));
    CampShore.face(this.site.firstLook,0);
    this.lantern[3]=0;
    return {pitch:.47,frame(t,seconds) { keepersTower.night=2.2*seconds; }};
  },
  // Wake on the bench under the porch.
  wake() {
    keepersTower.night=0;
    CampShore.resetMovement();
    CampShore.bob=CampShore.gaitAmount=0;
    CampShore.standing=this.site.world(door[0]+.1,.9);
    CampShore.takeSeat(); CampShore.syncSeat(); Cam.update(0);
  }
};
