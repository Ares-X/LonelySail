import { smooth } from '../core/math.js';
import { Globe } from '../world/geography.js';
import { Tide } from '../world/tide.js';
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
import { Anchorage, CampCooking, CampShore, Freight, Ledger, Provisions, Snd } from '../voyage/aboard.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { campText } from './text.js';
import { poseHandLamp } from './controls.js';
import { towerSite } from './tower-site.js';
import { towerHearth } from './tower-hearth.js';
import { clockText, forecastLine, forecastRefusal, tideHeight } from '../navigation/forecast.js';

const climbTime=1.7, doorTime=1.0, jobTime=2.6;
const DAYLIGHT=[.86,.93,1], LAMPLIGHT=[1,.62,.28];
const dusk=()=>1-smooth(-.16,.075,Sky.sunDir[1]);
// Come out opposite the middle of one of the lights, clear of the lantern's posts.
const stairhead=form=>[form.ring[1]*Math.cos(1.178),form.ring[1]*Math.sin(1.178)];
// Work that needs nothing from the shop, and stays done when the captain rows away for the rest.
const byHand=['nests','vines','salt'];
// How near the work a captain has to stand.
const siteReach=4.5, roomReach=2.3;
// Hours ahead that a watch at the window reads out. The chart's own forecast looks no further than three.
const WATCH=[3,6,12];
// The shingles off the old roof, split. They are the first firewood in the room.
const KINDLING=6;
const towerText=(tower,key,values)=>t('towers',tower.sea+'-'+key,values);

// One of the northern towers: walk up from the beach, climb to the lamp, mend and light it, sleep under it.
const towerLife=keeper=>{ const {tower,form}=keeper, {bench,door}=form, site=towerSite(keeper), seat=[(bench.x0+bench.x1)*.5+.03,(bench.z0+bench.z1)*.5], {room}=form, hearth=room && towerHearth(keeper,site); return {
  keeper, site, name:'tower', get title() { return t('lighthouses',tower.sea); }, get area() { return this.title; }, reach:50, holds:true,
  seat:{id:'bench',u:seat[0],v:seat[1],rise:1.05,look:site.world(...form.faces),pitch:-.03}, rest:'towerRest',
  mark:lighthouseBerth(tower),
  nightSight:1,
  // The approach card opens in reach of the chart mark, which may lie well away from the berth.
  hail:450+Math.hypot(Globe.dx(tower.water[0]-keeper.berth[0]),tower.water[1]-keeper.berth[1]),
  fireside:hearth,
  // Where the captain is: up on the gallery, indoors in the keeper's room, or neither, out on the ground.
  up:false, indoors:false, climb:null, job:null, work:0, lantern:null, lighting:false,
  get moorings() { return keeper.moorings; },
  get pace() { return this.up || this.indoors ? 1.2 : 2.6; },

  // The finest ground takes a few seconds to survey. Have it ready before the boat reaches the beach.
  approach(distance) { if (distance<700) { prepareLandingSurvey(keeper.shore); this.stockWood(); } },
  // Once somebody has a hearth to carry it to, the driftwood under the landing is worth seeing.
  stockWood() {
    if (!keeper.has('hearth')) return;
    hearth.arrive(); keeper.flotsam=()=>hearth.wood.lying;
  },
  enter() {
    this.up=this.indoors=false; this.climb=null; this.job=null; this.work=keeper.done.length; this.lantern=[0,0,0,0];
    this.stockWood();
  },
  leave() {
    // Until the lamp burns nothing has been spent: what was carried up goes back down to the boat.
    const kept=keeper.done.filter(step=>byHand.includes(step));
    if (kept.length<this.work && !keeper.lit) toast(campText('towerCarriedBack'));
    if (Object.keys(keeper.begun).length) toast(campText('towerStoresBack'));
    keeper.done=kept; keeper.begun={}; keeper.night=0;
    this.lantern=this.climb=this.job=keeper.room=null; this.up=this.indoors=false;
    if (hearth?.wood) hearth.depart();
    this.shade(0); CampAudio.leave();
  },
  update(dt,viewDt) {
    if (this.climb) this.advanceClimb(viewDt);
    if (this.job) this.advanceJob(viewDt);
    const {player}=CampShore, lamp=this.lantern, uv=this.site.local(player.x,player.z);
    poseHandLamp(lamp,Globe.dx(player.x-Waves.originX),this.floor(uv),player.z-Waves.originZ,CampShore);
    // By the burning lamp the captain needs no lantern.
    lamp[3]=this.up && keeper.lit ? 0 : .8*dusk();
    if (hearth?.wood) hearth.update(dt);
    if (this.indoors) this.light(1);
  },
  // The room by its own lights: the lamp on the sill once there is one, else the lantern in the hand, and whatever burns in the hearth.
  light(awake) {
    const {current}=hearth, fire=current && keeper.has('hearth') ? hearth.glow : 0, l=current?.light, sill=keeper.has('watch');
    const p=current ? [current.firePoint[0]+l.localX,current.firePoint[1]+.22+l.localY*.3,current.firePoint[2]+l.localZ-.12] : [0,0,0];
    const hand=this.lantern, night=dusk(), day=(1-night)*(.35+.65*smooth(0,.45,Sky.sunDir[1])*(1-.45*Weather.cur.cloud));
    // By day the light comes in at the window, or through the roof while it has holes. It gives way to the lamp as the sky darkens.
    const daylight=night<.5, from=sill ? room.window : room.leak;
    keeper.room=daylight ? {lamp:keeper.point([from[0],sill ? 1.95 : 3.3,from[1]-(sill ? .12 : 0)]),colour:DAYLIGHT,intensity:(sill ? .85 : .5)*day*(1-2*night),secondLamp:[...p,fire]} :
      {lamp:sill ? keeper.point(room.lamp) : hand.slice(0,3),colour:LAMPLIGHT,intensity:awake*(2*night-1)*(sill ? .34*(1+.03*Math.sin(S.t*7.3)) : .55),secondLamp:[...p,fire]};
    if (sill || fire>.3) hand[3]=0;
  },

  floor({u,v}) { return this.up ? this.site.ground(0,0)-.35+form.gallery : this.indoors ? keeper.floor() : this.site.ground(u,v); },
  eye(uv,rise,bob) { return this.floor(uv)+(rise ?? 1.62)+bob; },
  step(from,to) {
    if (this.climb || this.job) return null;
    return this.up ? this.site.gallery(to) : this.indoors ? this.site.room(from,to) : this.site.step(from,to);
  },
  footfall(right,pace) {
    if (this.up || this.indoors) { this.tread(right); return; }
    const {u,v}=this.site.local(CampShore.player.x,CampShore.player.z);
    CampAudio.step(right,pace,Weather.cur.rain,1-smooth(1.6,4.2,this.site.ground(u,v)));
  },
  tread(right) {
    if (!Snd.ready || Snd.ctx.state!=='running') return;
    const out=Snd.fxPan(right ? .15 : -.15,.10);
    const step=Snd.playFoley(right ? 'deckStepDryB' : 'deckStepDryA',Snd.ctx.currentTime,.93,.34,out);
    if (step) step.onended=()=>out.disconnect(); else out.disconnect();
  },

  atDoor() { return !this.up && !this.indoors && !this.climb && CampShore.distanceTo(...door)<=1.8; },
  canRest() { return this.indoors ? CampShore.stance?.id==='bunk' : keeper.lit && !this.up && CampShore.seated; },
  // Cooking is done standing at the hearth.
  attend() {},
  // Stone walls and shingles keep the weather's noise out as well. A roof with holes lets a good part of it in.
  get cover() { return this.indoors ? keeper.has('hearth') ? 1 : .55 : 0; },
  // Keeps the rain out of the eyes: the drops stop at this roof (rain.vert.wgsl).
  get shelter() {
    if (!this.indoors) return null;
    const {under}=room, [c,s]=keeper.axes, top=keeper.floor()-room.floor+under.height, [x,,z]=keeper.point([0,0,0]);
    return {origin:[x,z],axes:[c,s,-s,c],heights:[top,top],bounds:[under.uMin,under.uMax,under.vMin,under.vMax]};
  },
  things() {
    if (this.climb || this.job || CampShore.seated) return [];
    if (this.indoors) return this.roomThings();
    if (this.up) return [{id:'lamp',u:0,v:0,floor:this.floor({u:0,v:0}),h:1.35,r:.6,reach:4,act:this.mending(),also:this.wayDown}];
    return [{id:'door',u:door[0],v:door[1],h:1.25,r:.8,reach:1.9,act:[campText('towerClimb'),()=>this.go('gallery')],
      also:room && keeper.lit ? [campText('towerEnter'),()=>this.go('room')] : null},
      {id:'bench',u:seat[0],v:seat[1],h:.45,r:.5,reach:1.9,act:[campText('sit'),()=>CampShore.settle(this.seat)]},...this.fittings(),...keeper.flotsam ? hearth.driftwood() : [],...this.hull()];
  },
  roomThings() {
    const floor=keeper.floor(), at=([u,v])=>({u,v,floor}), made=keeper.has('hearth');
    return [{id:'door',...at(room.door),h:1.05,r:.5,reach:1.6,act:[campText('towerLeave'),()=>this.go('yard')]},
      {id:'stair',...at(room.stair),h:1.0,r:.45,reach:1.4,act:[campText('towerClimb'),()=>this.go('gallery')]},
      ...made ? [{id:'bunk',...at(room.bunk),h:.5,r:.5,reach:1.7,act:CampCooking.round ? null : [campText('lieDown'),()=>CampShore.settle(this.bed)]},
        ...hearth.things().map(thing=>({floor,...thing}))].filter(({act})=>act) : [],
      ...this.fittings()];
  },
  get bed() { const {u,v,rise}=room.bed; return {id:'bunk',u,v,rise,look:this.site.world(...room.bedLook),pitch:.02}; },
  // With a fire to warm the pitch on, a boat between the posts can be patched from the steps.
  atBoat() { return !!(keeper.has('hearth') && Anchorage.point?.moorings && Anchorage.point.moorings===keeper.moorings) && !this.up && !this.indoors && CampShore.distanceTo(...form.stairs)<=6; },
  hull() {
    if (!this.atBoat() || !Provisions.kits) return [];
    const [u,v]=form.stairs;
    return [{id:'hull',u,v,h:.7,r:.8,reach:6,act:[campText(Provisions.repair ? 'patching' : 'patchHull'),Provisions.repair ? null : ()=>Provisions.startRepair()]}];
  },

  // A burning tower can be made fit to live in. Each fitting is a lot of stores off the boat and a few hours' work on the spot.
  fittings() {
    const lots=keeper.lit ? Freight.storesFor(tower) : [];
    return lots.filter(({id})=>this.here(id)).map(({id})=>{ const {at:[u,v],h,indoors}=form.sites[id];
      return {id,u,v,h,r:indoors ? .5 : .9,reach:indoors ? roomReach : siteReach,...indoors && {floor:keeper.floor()},act:[campText('towerFit-'+this.nextWork(id)),()=>this.startJob(id)]}; });
  },
  here(id) { return !!form.sites[id].indoors===this.indoors; },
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
    }).then(()=>{
      delete keeper.begun[id]; Freight.restow();
      if (id==='hearth') { this.stockWood(); hearth.enter(); hearth.wood.stacked+=KINDLING; }
    })
      .catch(error=>toast(error.message))
      .finally(()=>{ job.done=true; });
  },
  // What a place that can be mended looks like to someone standing by it.
  fittingWords() {
    const near=({id})=>this.here(id) && CampShore.distanceTo(...form.sites[id].at)<=(this.indoors ? roomReach : siteReach);
    // In the room everything is close by. What is still to be done there comes before what is finished.
    const by=(tower.fittings || []).filter(near), at=by.find(({id})=>Freight.storesFor(tower).some(lot=>lot.id===id)) || by.find(({id})=>!fitted(tower,id)) || by[0];
    if (!at) return '';
    if (fitted(tower,at.id)) {
      // A finished corner of the room speaks only to someone standing right by it, and the ash only while nothing burns on it.
      const quiet=this.indoors && CampShore.distanceTo(...form.sites[at.id].at)>1.2 || at.id==='hearth' && hearth.current?.fire.state!=='out';
      return quiet ? '' : towerText(tower,at.id+'-done');
    }
    if (Freight.storesFor(tower).includes(at)) return towerText(tower,at.id+'-'+this.nextWork(at.id));
    return towerText(tower,at.id);
  },
  // From the window: when the water turns, what the glass does and what the sky of this sea is going to do.
  reading() {
    const {level}=Tide, tide=Tide.turns(2).map(({hours,level,high})=>campText(high ? 'watchHigh' : 'watchLow',{time:clockText(Weather.hour+hours),height:tideHeight(level)}));
    const lines=[campText('watchTide',{state:campText(Tide.turns(1)[0].high ? 'watchRising' : 'watchFalling',{height:tideHeight(level)})}),tide.join(campText('watchJoin'))+campText('watchStop')];
    const refusal=forecastRefusal();
    if (refusal) return [...lines,refusal].join('\n');
    const {x,z}=this.site.world(0,0), ahead=WATCH.map(hours=>Weather.forecastAt(x,z,S.wt+60*hours,(Weather.hour+hours)%24)), now=Weather.cur.pressure, change=ahead[0].pressure-now;
    lines.push(campText('watchGlass',{pressure:Math.round(now),trend:campText(change<-1 ? 'watchDropping' : change>1 ? 'watchClimbing' : 'watchSteady')}));
    WATCH.forEach((hours,i)=>lines.push(campText('watchAhead',{hours,weather:forecastLine(ahead[i])})));
    return lines.join('\n');
  },
  // The stair is always a step away on the gallery. Down on the bench, a burning lamp overhead is reason enough to stay the night.
  otherwise() {
    if (this.climb) return null;
    if (this.up) return {also:this.wayDown};
    if (this.indoors) {
      if (!this.canRest()) return null;
      const up=[campText('getUp'),()=>CampShore.stand()];
      return Weather.hour>5 && Weather.hour<10 ? {act:up} : {act:[campText('sleep'),()=>Anchorage.rest()],also:up};
    }
    return this.canRest() ? {act:[campText('towerRest'),()=>Anchorage.rest()]} : null;
  },
  get wayDown() { return [campText('towerDescend'),()=>this.go('yard')]; },

  shade(amount) { byId('tower-stair').style.opacity=amount; },
  get at() { return this.up ? 'gallery' : this.indoors ? 'room' : 'yard'; },
  // Through the door or by the stair, to the gallery, the room or the yard.
  go(to) {
    if (this.climb || to===this.at || this.at==='yard' && !this.atDoor() || CampCooking.round) return;
    CampShore.resetMovement();
    if (CampShore.seated) CampShore.stand();
    if (calmInterface()) { this.arrive(to); return; }
    this.climb={to,seconds:to==='gallery' || this.up ? climbTime : doorTime,t:0,steps:0};
  },
  advanceClimb(dt) {
    const c=this.climb, before=c.t;
    c.t+=dt/c.seconds;
    if (c.t*c.seconds>=c.steps*.29) this.tread(c.steps++%2===1);
    if (before<.5 && c.t>=.5) this.arrive(c.to);
    if (c.t>=1) this.climb=null;
    this.shade(smooth(0,.42,c.t)*(1-smooth(.58,1,c.t)));
  },
  arrive(to) {
    const {world}=this.site;
    this.up=to==='gallery'; this.setIndoors(to==='room');
    CampShore.player=world(...this.up ? stairhead(form) : this.indoors ? room.enter : door);
    if (this.up) CampShore.face(world(0,0),-.10); else if (this.indoors) CampShore.face(world(...room.facing),-.08); else CampShore.face(this.seat.look,-.05);
  },
  setIndoors(indoors) {
    if (indoors===this.indoors) return;
    this.indoors=indoors;
    if (indoors) { hearth.arrive(); if (keeper.has('hearth')) hearth.enter(); this.light(1); }
    else { hearth.leave(); keeper.room=null; }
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
    if (step==='flame') this.kindle();
    else {
      this.work++; keeper.done=tower.steps.slice(0,this.work);
      if (step==='glass') Snd.glassTap(); else if (step!=='oil') this.tread(false);
    }
  },
  mending() {
    return this.ready() ? [campText('towerMend-'+tower.steps[this.work]),this.lighting ? null : ()=>this.mend()] : null;
  },
  kindle() {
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
    if (this.indoors) return this.roomWords();
    if (!this.up) return !this.atDoor() ? keeper.lit ? this.fittingWords() : '' : keeper.lit ? campText('towerBookLit') : towerText(tower,'book');
    if (keeper.lit) return campText('towerLit',{period:tower.period});
    const step=tower.steps[this.work];
    if (byHand.includes(step)) return towerText(tower,step);
    const missing=tower.supplies.filter(id=>!this.aboard(id));
    if (missing.length===tower.supplies.length) return towerText(tower,'dark');
    if (missing.length) return campText('towerMissing',{item:t('provisions','supply-'+missing[0])});
    return step==='flame' ? campText('towerWork-flame') : towerText(tower,step);
  },
  roomWords() {
    if (CampShore.seated) return '';
    const wanted=this.fittingWords(), read=keeper.has('watch') && CampShore.distanceTo(...room.watch)<=.95;
    return read ? this.reading() : wanted;
  },
  // Out on the grass, looking back: the lamp goes on flashing while the stars turn, a little hurried like them.
  night(hours) {
    if (this.indoors) {
      const watch=hearth.watchNight(hours);
      return {pitch:.10,frame:(t,seconds)=>{ keeper.night=2.2*seconds; watch(t,seconds); this.light(1-.8*smooth(0,.31,t)); }};
    }
    CampShore.player=this.site.world(...form.watch);
    CampShore.face(this.site.firstLook,0);
    this.lantern[3]=0;
    return {pitch:.47,frame(t,seconds) { keeper.night=2.2*seconds; }};
  },
  // Wake on the bench under the porch, or in the bunk.
  wake() {
    keeper.night=0;
    CampShore.resetMovement();
    CampShore.bob=CampShore.gaitAmount=0;
    if (this.indoors) { this.light(1); Cam.update(0); return; }
    CampShore.player=this.site.world(...form.wake); CampShore.standing=CampShore.stance=null;
    CampShore.settle(this.seat);
    CampShore.crossing=null; Cam.update(0);
  }
}; };

export const TowerLives=keepersTowers.map(towerLife);
