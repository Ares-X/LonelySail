import { serviceWord as w, serviceRecord as record } from '../i18n/harbour-services.js';
import { baitName } from '../i18n/fishing-journal.js';
import { harbourAt } from './port.js';
import { Activity } from '../voyage/activity.js';
import { fogVoyageBook } from './contract-books.js';
import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, officeIcon, toast } from '../ui/dom.js';
import { Globe, HARBOURS, chartLeg } from '../world/geography.js';
import { angWrap, smooth, radiansPerDegree } from '../core/math.js';
import { FLEET } from '../vessels/fleet.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { Cam } from '../voyage/camera.js';
import { Chart, bearingText, courseTo, distanceText } from '../navigation/chart.js';
import { FogWater } from './fog-water.js';

import { PassagePilot } from '../navigation/pilotage.js';

import { Fishing } from '../fishing/angling.js';
import { toggleFishing } from '../fishing/station-and-sound.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S, underway } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from './freight.js';
import { PortOffice } from './port-office.js';
import { voyagePosition } from '../voyage/position.js';
import { setSail, UI } from '../voyage/aboard.js';

const FogVoyage = {
  ...fogVoyageBook,
  trip:null, busy:false, saveAt:0, writing:false,
  get book() { return Ledger.state?.fogVoyage; },
  get live() {
    const saved=this.book?.active;
    return saved && saved.id===this.trip?.id && saved.owner===Freight.owner ? this.trip : null;
  },
  get chartLog() { return this.live?.log || this.book?.active?.log || this.book?.last?.log; },
  get companion() {
    const t=this.live;
    if (t) return t.crew;
    if (this.book?.active) return null;
    const last=this.book?.last;
    if (!last) return null;
    const visit=this.book?.fishingNotes?.[last.route];
    if (visit && this.range(visit.crew)<110) return visit.crew;
    return this.range(this.berth)<230 ? last.tie || {...this.berth,heading:0,speed:0} : last.mooring;
  },
  range(point) { return courseTo(point).range; },
  get holding() { const t=this.live; return t && !t.rest && (t.waiting || t.sighting); },
  get berth() { return HARBOURS.find(p=>p.id==='cape'); },
  get departureLabel() {return Weather.hour<5.5 || Weather.hour>=20 ? w('fog.waitDay') : w('fog.follow');},
  localWind() {
    const stage=this.live?.stage;
    if (stage==='lead') return 1.55; // A beam reach along either side of the headland.
    return stage==='escort' ? 2.95 : 2.12;
  },
  fairWater() {
    if (!this.live || this.live.rest || Weather.ovr!==-1) return 0;
    const radius=Math.min(this.range(FogWater.meet),this.range(this.berth));
    return 1-smooth(790,1250,radius);
  },
  mist() {
    const t=this.live;
    if (!t || t.stage!=='escort' || t.rest) return 0;
    const radius=Math.min(this.range(FogWater.meet),this.range(this.berth));
    return .97*(1-smooth(530,830,radius))*smooth(0,12,t.atSea);
  },
  validateWatch(t) {
    const point=p=>Number.isFinite(p?.x) && Number.isFinite(p.z);
    const route=Object.hasOwn(FogWater.routes,t.route) && FogWater.routes[t.route];
    const track=a=>Array.isArray(a) && a.every(point);
    const hour=h=>Number.isFinite(h) && h>=0 && h<24;
    const b=t.boat, crew=t.crew;
    const stageOK=t.stage==='lead' ? route && Number.isInteger(crew?.leg) && crew.leg>=0 &&
      crew.leg<=FogWater.fishingRuns[t.route].course.length :
      ['out','meet','escort'].includes(t.stage) && Number.isFinite(t.atSea) && t.atSea>=0 &&
      (t.stage!=='escort' || (route && Number.isInteger(t.leg) && t.leg>=0 && t.leg<route.length));
    if (!stageOK || typeof t.id!=='string' || !t.id || typeof t.owner!=='string' || !t.owner ||
        !Number.isSafeInteger(t.seq) || t.seq<0 || !point(crew) || !Number.isFinite(crew.heading) ||
        !Number.isFinite(crew.speed) || !track(t.log?.player) || !track(t.log?.follower) ||
        (t.log.mark && (!point(t.log.mark) || !Number.isFinite(t.log.mark.heading))) ||
        !point(b) || ![b.heading,b.u,b.v,b.area,b.sheet].every(Number.isFinite) || typeof b.autoTrim!=='boolean' ||
        b.area<0 || b.area>1 || b.sheet<.14 || b.sheet>1.45 || !FLEET.some(ship=>ship.id===b.ship) || !hour(b.hour) || (b.hourTgt!=null && !hour(b.hourTgt)))
      throw Error(w('fog.badLog'));
  },
  recordBoat(t) {
    t.boat={...voyagePosition(),flood:VoyageSurvival.flood};
  },
  async save(t=this.live) {
    if (!t) return;
    this.recordBoat(t);
    t.seq++; const snapshot=structuredClone(t);
    await Ledger.change(d=>{
      const active=d.fogVoyage.active;
      if (active?.id!==snapshot.id || active.owner!==Freight.owner) throw Error(w('fog.otherTab'));
      if (active.seq<snapshot.seq) d.fogVoyage.active=snapshot;
    });
  },
  async changeTrip(edit) {
    const next=structuredClone(this.live);
    edit(next);
    await this.save(next);
    this.trip=next; return next;
  },
  checkpoint() {
    if (!this.live || this.live.rest || this.busy || this.writing) return;
    this.writing=true;
    this.save().catch(e=>toast(w('fog.saveFailed',{reason:e.message}))).finally(()=>{this.writing=false;});
  },
  init() {
    Weather.escort=this;
    this.card=byId('fog-watch');
    byId('fog-glance').onclick=()=>{Cam.glanceAtCompanion(); this.hud();};
    this.card.addEventListener('click',e=>{
      const id=e.target.closest('[data-fog-action]')?.dataset.fogAction;
      if (id) this.run(id);
    });
    addEventListener('ledgerchange',()=>this.hud());
  },
  goal(t) {
    if (t.stage==='out') return FogWater.look;
    if (t.stage==='meet') return FogWater.meet;
    return FogWater.routes[t.route][t.leg];
  },
  mark(t,pilot=false) {
    if (!t || t.rest || t.stage==='lead') return;
    const goal=this.goal(t);
    if (!goal) return;
    if (!pilot && PassagePilot.target) PassagePilot.stop();
    const point={...goal,kind:'sounding',id:'fog-sounding',R:8,radius:t.stage==='out'?4:t.stage==='escort'?22:23,
      name:record(goal.name) || (t.stage==='out'?w('fog.lookPoint'):t.stage==='meet'?w('fog.meetPoint'):w('fog.returnPoint')),
      description:t.stage==='out'?w('fog.lookNote'):t.stage==='meet'?w('fog.meetNote'):w('fog.returnNote')};
    if (t.stage==='out') {
      point.stopAtMark=true;
      point.inView=()=>this.sightLine();
    }
    Chart.select(point); const fix=Chart.pilotage(); Chart.updateRoute(fix);
    if (pilot) PassagePilot.start(fix);
    else PassagePilot.sync(fix);
  },
  clearMark() {
    if (!['fog-sounding','crew-regroup'].includes(Chart.target?.id)) return;
    if (PassagePilot.target) PassagePilot.stop();
    if (Freight.current()) Freight.markDestination();
    else {Chart.select(null); Chart.updateRoute();}
  },
  addTrack(points,x,z) {
    const prev=points[points.length-1];
    if (prev && Math.hypot(Globe.dx(x-prev.x),z-prev.z)<12) return;
    if (points.length>=400) points.splice(0,points.length,...points.filter((_,i)=>i%2===0));
    points.push({x,z});
  },
  update(dt) {
    const t=this.live;
    if (!t || this.busy || !underway || t.rest) return;
    this.addTrack(t.log.player,Weather.absX(),Weather.absZ());
    if (t.stage==='lead') {
      FogWater.lead(dt,t,this.range(t.crew));
      this.addTrack(t.log.follower,t.crew.x,t.crew.z);
      if (Chart.target?.id==='crew-regroup' && this.range(t.crew)<39) this.clearMark();
    }
    if (t.stage==='escort') {
      t.atSea+=dt;
      FogWater.escort(dt,t.crew,{x:Weather.absX(),z:Weather.absZ()},t.route);
      this.addTrack(t.log.follower,t.crew.x,t.crew.z);
      const route=FogWater.routes[t.route];
      if (t.leg===route.length-1 && PassagePilot.target?.kind==='sounding' && this.range(this.berth)<=this.berth.radius-2) {
        t.waiting=true; PassagePilot.stop(); toast(w('fog.waitingPilot'));
      }
      if (t.leg<route.length-1 && this.range(route[t.leg])<=32) {
        t.leg++;
        if (Chart.target?.kind==='sounding') this.mark(t,!!PassagePilot.target);
      }
    }
    const now=performance.now();
    if (now>=this.saveAt) {this.saveAt=now+5000; this.checkpoint();}
  },
  sightLine() {
    const a=FogWater.look, b=FogWater.landmark, dx=Globe.dx(b.x-a.x), dz=b.z-a.z;
    const cross=(Globe.dx(Weather.absX()-a.x)*dz-(Weather.absZ()-a.z)*dx)/Math.hypot(dx,dz);
    return this.range(a)<=28 && Math.abs(cross)<=5;
  },
  holdingRockView() {
    const view=this.rockView;
    return !!view && Cam.mode===2 && Cam.yawOff===view.aim && Cam.pitch===view.pitch;
  },
  releaseRockView() {
    if(this.holdingRockView()){
      const {mode,yawOff,idle}=this.rockView;
      Object.assign(Cam,{mode,yawOff,idle,first:true}); Cam.update(0);
    }
    this.rockView=null;
  },
  canLog() {
    if (!this.live || !this.sightLine()) return false;
    const angle=Math.atan2(Globe.dx(FogWater.landmark.x-Weather.absX()),FogWater.landmark.z-Weather.absZ());
    return Math.abs(angWrap(Math.atan2(Cam.dir[0],Cam.dir[2])-angle))<.22;
  },
  canDock(t) {
    const p=this.berth;
    return t.leg===FogWater.routes[t.route].length-1 && this.range(p)<=p.radius &&
      chartLeg(p.x,p.z,t.crew.x,t.crew.z).range<=p.radius;
  },
  async run(action) {
    if (this.busy) return;
    this.busy=true;
    try { await this.act(action); }
    catch (e) {toast(e.message); if (PortOffice.panel.open) PortOffice.status.textContent=e.message;}
    finally {this.busy=false; this.hud(); PortOffice.refresh();}
  },
  async act(action) {
    let t=this.live;
    if (action==='follow') {
      const last=this.book?.last, port=harbourAt();
      if (!last || port?.id!=='cape') throw Error(w('fog.waitAtCape'));
      const run=FogWater.fishingRuns[last.route], tie=last.tie || this.berth;
      const first=run.course[0];
      const crew={x:tie.x,z:tie.z,heading:Math.atan2(first.x-tie.x,first.z-tie.z),speed:0,leg:0,hoveTo:false};
      t={id:randomId(),owner:Freight.owner,seq:0,stage:'lead',
        route:last.route,rest:false,crew,log:{player:[],follower:[]}};
      this.recordBoat(t);
      await Ledger.change(d=>{
        const book=d.fogVoyage;
        if (d.offshoreMail.active && !d.offshoreMail.active.rest) throw Error(w('fog.postFirst'));
        if (book.active || book.last?.route!==t.route || book.fishingNotes[t.route] || harbourAt()?.id!=='cape')
          throw Error(w('fog.arrangementChanged'));
        book.active=structuredClone(t);
      });
      this.trip=t; PortOffice.panel.close();
      if (PassagePilot.target) PassagePilot.stop();
      Boat.castOff(courseTo(first).bearing); this.saveAt=0;
      if (Weather.hour<5.5 || Weather.hour>=20) Weather.jumpHour(7);
      setSail(); toast(w('fog.watchMySail')); return;
    }
    if (action==='findfriend') {
      UI.locateOnChart(this.berth); return;
    }
    if (action.startsWith('fishnote-')) {
      const route=action.slice(9), run=FogWater.fishingRuns[route];
      if (!run || !this.book?.fishingNotes?.[route]) return;
      UI.locateOnChart({...run.mark,name:record(run.name),description:record(run.mark.description)}); return;
    }
    if (action==='start') {
      const port=harbourAt();
      if (!port) throw Error(w('fog.returnForChart'));
      const crew={x:FogWater.meet.x,z:FogWater.meet.z,heading:.4,speed:0};
      t={id:randomId(),owner:Freight.owner,seq:0,stage:'out',route:null,leg:0,rest:false,
        crew,atSea:0,log:{mark:null,player:[],follower:[]}};
      this.recordBoat(t);
      await Ledger.change(d=>{
        if (d.offshoreMail.active && !d.offshoreMail.active.rest) throw Error(w('fog.mailWaiting'));
        if (d.fogVoyage.active || harbourAt()?.id!==port.id) throw Error(w('fog.logOpen'));
        d.fogVoyage.active=structuredClone(t);
      });
      this.trip=t; PortOffice.panel.close(); setSail();
      if (!Freight.current()) this.mark(t);
      if (Weather.hour<6 || Weather.hour>16) Weather.jumpHour(8.6);
      toast(w('fog.givenSketch')); return;
    }
    if (action==='resume') {
      const saved=this.book?.active;
      if (!saved) throw Error(w('fog.logClosed'));
      if (!t || t.rest) {
        t=this.trip=await Ledger.change(d=>{
          const trip=d.fogVoyage.active;
          if (trip) this.validateWatch(trip);
          return Shipyard.resumeContract(d,trip,saved,d.offshoreMail.active);
        });
        if (t.boat.hourTgt==null && t.stage==='escort' && t.atSea===0) Weather.jumpHour(17.65);
      } else {
        t=await this.changeTrip(next=>{next.rest=false;}); PortOffice.panel.close(); setSail();
      }
      this.mark(t); toast(w('fog.resumed')); return;
    }
    if (action==='map') {
      UI.togglePanel('chart',PortOffice.panel.open); Chart.setScale(false,this.goalForMap()); return;
    }
    if (action==='greet' && !t) {
      const last=this.book?.last, visit=this.book?.fishingNotes?.[last?.route];
      if (visit && this.range(visit.crew)<=55) {toast(w('fog.greetFishing')); return;}
      if (last && this.range(last.mooring)<=60) toast(w('fog.greetReturn',{route:this.routeName(last.route)}));
      return;
    }
    if (!t) throw Error(w('fog.resumeFirst'));
    if (action==='regroup' && t.stage==='lead' && (t.crew.hoveTo || t.crew.leg===FogWater.fishingRuns[t.route].course.length)) {
      UI.locateOnChart({...t.crew,kind:'sounding',id:'crew-regroup',R:8,radius:28,name:w('fog.regroupMark'),description:w('fog.regroupNote')}); return;
    }
    if (['takebait','fishhere'].includes(action) && t.stage==='lead') {
      const run=FogWater.fishingRuns[t.route];
      if (t.crew.leg!==run.course.length || this.range(t.crew)>38) throw Error(w('fog.approachBait'));
      await Ledger.change(d=>{
        const b=d.fogVoyage;
        if (b.active?.id!==t.id || b.active.owner!==Freight.owner || b.fishingNotes[t.route]) throw Error(w('fog.alreadyNoted'));
        b.fishingNotes[t.route]={crew:{...t.crew}};
        d.fishMarket.bait[run.bait]+=3; b.active=null;
      });
      this.trip=null; this.clearMark();
      if (action==='fishhere') {toggleFishing(); Fishing.setMethod('float'); Fishing.baitId=run.bait; FishingHUD.update(0);}
      toast(w('fog.notedBait',{ground:record(run.name),bait:baitName(Fishing.baits.find(b=>b.id===run.bait))})); return;
    }
    if (action==='guide') {this.mark(t); return;}
    if (action==='pilot' && !t.rest && Chart.target?.kind==='sounding') {PassagePilot.start(); return;}
    if (action==='rest') {
      await this.changeTrip(next=>{next.rest=true; next.waiting=false; next.sighting=false;}); this.releaseRockView(); this.clearMark(); toast(w('fog.putAway')); return;
    }
    if (action==='look' && t.stage==='out' && this.sightLine()) {
      const heading=Math.atan2(Globe.dx(FogWater.landmark.x-Weather.absX()),FogWater.landmark.z-Weather.absZ());
      if (PassagePilot.target) PassagePilot.stop();
      const aim=angWrap(heading-Boat.heading);
      if(!this.holdingRockView()) this.rockView={mode:Cam.mode,yawOff:Cam.yawOff,pitch:Cam.pitch,idle:Cam.idle};
      this.rockView.aim=aim; t.sighting=true;
      Object.assign(Cam,{mode:2,yawOff:aim,idle:0,first:true}); Cam.update(0);
      toast(w('fog.whiteTip')); return;
    }
    if (action==='note' && t.stage==='out' && this.canLog()) {
      t=await this.changeTrip(next=>{
        next.log.mark={x:Weather.absX(),z:Weather.absZ(),heading:Math.atan2(Cam.dir[0],Cam.dir[2])}; next.stage='meet'; next.sighting=false;
      }); this.releaseRockView(); this.mark(t);
      toast(w('fog.noted')); return;
    }
    if (t.stage==='meet' && ['inner','outer','later'].includes(action) && this.range(t.crew)<=55) {
      if (action==='later') {
        await this.changeTrip(next=>{next.rest=true;}); this.clearMark(); toast(w('fog.comeLater')); return;
      }
      t=await this.changeTrip(next=>{
        next.stage='escort'; next.leg=0; next.route=action; this.addTrack(next.log.follower,next.crew.x,next.crew.z);
      }); Weather.jumpHour(17.65); this.mark(t);
      toast(w('fog.sailingBack',{route:this.routeName(action)})); return;
    }
    if (action==='wait' && t.stage==='escort' && this.range(this.berth)<=this.berth.radius) {
      if (PassagePilot.target) PassagePilot.stop();
      await this.changeTrip(next=>{next.waiting=!next.waiting;}); return;
    }
    if (action==='dock' && t.stage==='escort' && this.canDock(t)) {
      const remembered=FogWater.routes[t.route][0], mooring={x:remembered.x,z:remembered.z,heading:t.crew.heading,speed:0};
      const route=t.route,log=t.log;
      await Ledger.change(d=>{
        const b=d.fogVoyage;
        if (b.active?.id!==t.id || b.active.owner!==Freight.owner) throw Error(w('fog.alreadyHome'));
        b.last={route,log,mooring,tie:{...t.crew,speed:0}}; b.returns++; b.active=null;
      });
      this.trip=null; this.clearMark(); this.arrivedUntil=S.simT+18;
      toast(w('fog.homeAgain',{route:this.routeName(route)})); return;
    }
    throw Error(w('fog.goNear'));
  },
  routeName(route) {return route==='inner'?w('fog.inner'):w('fog.outer');},
  goalForMap() {return this.live?.stage==='lead' ? this.live.crew : this.chartLog?.mark || FogWater.look;},
  display(t) {
    if (t.stage==='lead') {
      const crew=t.crew, run=FogWater.fishingRuns[t.route], gap=this.range(crew);
      if (crew.leg===run.course.length && gap<=38)
        return {title:w('fog.rememberGround',{ground:record(run.name)}),words:w('fog.sheGivesBait',{bait:baitName(Fishing.baits.find(b=>b.id===run.bait))})+
          (t.route==='inner'?w('fog.tipInner'):w('fog.tipOuter')),
          actions:[['fishhere',w('fog.tryCast')],['takebait',w('fog.markForLater')]]};
      const bearing=courseTo(crew).bearing, toward=bearingText(bearing);
      if (crew.hoveTo || crew.leg===run.course.length)
        return {title:w('fog.hoveTo',{distance:distanceText(gap)}),words:w('fog.waitingBearing',{bearing:toward}),
          actions:[['regroup',w('fog.findSail')]]};
      return {title:w('fog.followSail',{distance:distanceText(gap)}),words:crew.leg===0?w('fog.castOffHint'):
        w('fog.sailBearing',{bearing:toward})+(t.route==='inner'?w('fog.watchInner'):w('fog.watchOuter')),actions:[]};
    }
    if (t.stage==='out') {
      const near=this.sightLine();
      if (!near && this.range(FogWater.look)<70) {
        const fix=courseTo(FogWater.look), offset=angWrap(fix.bearing*radiansPerDegree+Boat.heading);
        const side=Math.abs(offset)<.24?w('fog.keepHeading'):Math.abs(offset)>2.7?w('fog.turnBack'):offset>0?w('fog.easeStarboard'):w('fog.easePort');
        return {title:w('fog.findTip'),words:w('fog.lineToLook',{steer:side,bearing:bearingText(fix.bearing),distance:distanceText(fix.range)}),actions:[]};
      }
      return near?{title:w('fog.rockView'),words:w('fog.lookSouth'),
        actions:[this.canLog()?['note',w('fog.drawRock')]:['look',w('fog.lookRock')]]}:
        {title:w('fog.findView'),words:w('fog.findSketch'),actions:[]};
    }
    if (t.stage==='meet') {
      if (this.range(t.crew)>55) return {title:w('fog.boatAhead'),words:w('fog.comeAlongside'),actions:[]};
      return {title:w('fog.whichWay'),words:w('fog.routeChoice'),
        actions:[['inner',w('fog.leadInner')],['outer',w('fog.leadOuter')],['later',w('fog.later')]]};
    }
    if (this.canDock(t)) return {title:w('fog.together'),words:w('fog.throwLine'),actions:[['dock',w('fog.dockTogether')]]};
    const gap=this.range(t.crew), atPort=this.range(this.berth)<=this.berth.radius;
    const route=FogWater.routes[t.route], goal=route[t.leg];
    if (atPort && t.leg===route.length-1) return {title:t.waiting?w('fog.waitPier'):w('fog.stillBehind'),words:w('fog.closing',{distance:distanceText(gap)}),actions:[['wait',t.waiting?w('fog.untie'):w('fog.tieWait')]]};
    if (atPort && t.leg<route.length-1) return {title:w('fog.stillChannel'),words:w('fog.goToMeet',{point:record(goal.name) || w('fog.previousChannel')}),actions:[]};
    return {title:w('fog.togetherDistance',{route:this.routeName(t.route),distance:distanceText(gap)}),
      words:gap>55 || atPort?w('fog.waitHer'):w('fog.pointAhead',{point:record(goal.name) || w('point.capePier')}),actions:[]};
  },
  button(id,label) {
    const b=document.createElement('button'); b.type='button'; b.dataset.fogAction=id; b.dataset.officeKey='fog-'+id; b.textContent=label; return b;
  },
  hud() {
    const card=this.card;
    if (!card) return;
    const t=this.live, last=this.book?.last;
    const free=Activity.fishing==='off' && !Activity.naturalist && !Activity.temple && Activity.trial!=='sailing';
    const atCape=last && this.range(this.berth)<=this.berth.radius;
    const invited=atCape && !this.book?.fishingNotes?.[last.route];
    const note=this.book?.fishingNotes?.[last?.route];
    const atGround=note && this.range(note.crew)<=55;
    const nearFriend=!this.book?.active && last && (this.range(last.mooring)<=55 || invited || atGround);
    card.hidden=!free || (t ? t.rest : !nearFriend && !(S.simT<this.arrivedUntil));
    if (card.hidden) return;
    const glance=byId('fog-glance'), label=w('fog.glance');
    if (glance.getAttribute('aria-label')!==label) {
      glance.setAttribute('aria-label',label); glance.title=w('fog.glanceHelp');
      glance.lastChild.textContent=w('fog.watchBoat'); card.setAttribute('aria-label',w('fog.title'));
    }
    glance.hidden=t ? !['meet','escort','lead'].includes(t.stage) : !nearFriend;
    const pressed=String(Cam.glanceUntil>0 && Cam.glanceSubject==='fog');
    if (glance.getAttribute('aria-pressed')!==pressed) glance.setAttribute('aria-pressed',pressed);
    let info;
    if (t) info=this.display(t);
    else if (invited) info={title:w('fog.skipperTackle'),words:w('fog.quotedInvitation',{words:record(FogWater.fishingRuns[last.route].invitation)}),
      actions:[['follow',this.departureLabel],['map',w('fog.lastTrack')]]};
    else if (atGround) info={title:w('fog.friendFishing'),words:w('fog.shareRoom'),actions:[['greet',w('fog.sayHello')]]};
    else if (nearFriend) info={title:w('fog.oldFriend'),
      words:note?w('fog.netsAgain'):w('fog.meetAtPier'),
      actions:note?[['greet',w('fog.sayHello')]]:[['findfriend',w('fog.findCape')]]};
    else info={title:w('fog.safeHome'),words:w('fog.twoTracks'),actions:[['map',w('fog.seeTrack')]]};
    if (t && !t.rest && t.stage!=='lead' && !info.actions.length) {
      if (Chart.target?.kind!=='sounding') info.actions.push(['guide',w('fog.markVoyage')]);
      else if (!PassagePilot.target && !this.holding) info.actions.push(['pilot',w('fog.followWaypoint')]);
    }
    const [title,words,buttons]=[byId('fog-watch-title'),byId('fog-watch-words'),byId('fog-watch-actions')];
    if (title.textContent!==info.title) title.textContent=info.title;
    if (words.textContent!==info.words) words.textContent=info.words;
    const key=JSON.stringify(info.actions);
    if (buttons.dataset.actions!==key) {
      const focused=document.activeElement;
      for (const button of [...buttons.children]) {
        if (!info.actions.some(([id])=>id===button.dataset.fogAction)) {
          if (focused===button) title.focus({preventScroll:true});
          button.remove();
        }
      }
      for (const [index,[id,label]] of info.actions.entries()) {
        const button=buttons.querySelector('[data-fog-action="'+id+'"]') || this.button(id,label);
        if (button.textContent!==label) button.textContent=label;
        const slot=buttons.children[index];
        if (slot!==button) {
          buttons.insertBefore(button,slot || null);
          if (focused===button) button.focus({preventScroll:true});
        }
      }
      buttons.dataset.actions=key;
    }
  },
  office(root,port) {
    if (PortOffice.readLetter) return;
    const t=this.book?.active, last=this.book?.last;
    if (!t && !port && !last) return;
    const section=document.createElement('article');
    section.className='fog-office';
    const title=document.createElement('strong'), words=document.createElement('p');
    title.textContent=t?.stage==='lead'?w('fog.sailGuide'):last && !t && !this.book.fishingNotes?.[last.route]?w('fog.sailGift'):w('fog.title');
    words.textContent=t?(t.stage==='lead'?w('fog.guidesYou',{ground:record(FogWater.fishingRuns[t.route]?.name) || w('fog.agreedGround')}):t.stage==='out'?w('fog.sketchInLog'):t.stage==='meet'?w('fog.stillNets'):w('fog.bothBerth',{route:this.routeName(t.route)})):
      last && !this.book.fishingNotes?.[last.route]?w('fog.invitationAtPier',{words:record(FogWater.fishingRuns[last.route].invitation)}):last?w('fog.lastReturn',{route:this.routeName(last.route)}):w('fog.initialLetter');
    if (t && !this.live) words.textContent+=w('fog.resumeRule');
    const choices=document.createElement('div');
    if (!t && last && !this.book.fishingNotes?.[last.route])
      choices.append(port?.id==='cape'?this.button('follow',this.departureLabel):this.button('findfriend',w('fog.findCape')));
    for (const key of Object.keys(this.book?.fishingNotes || {})) {
      const run=FogWater.fishingRuns[key]; if (run) choices.append(this.button('fishnote-'+key,w('fog.markGround',{ground:record(run.name)})));
    }
    if (t || port) choices.append(t?this.button('resume',this.live?t.rest?w('fog.visitAgain'):w('fog.returnVoyage'):w('fog.returnSaved')):this.button('start',last?w('fog.anotherVoyage'):w('fog.takeSketch')));
    if (this.live && !this.live.rest) choices.append(this.button('rest',w('fog.closeLog')));
    if (this.chartLog?.mark) choices.append(this.button('map',w('fog.returnChart')));
    choices.onclick=e=>{const b=e.target.closest('button'); if (b) this.run(b.dataset.fogAction);};
    section.append(officeIcon('compass'),title,words,choices); root.append(section);
  }
};

export { FogVoyage };
