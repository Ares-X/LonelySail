import { randomId } from '../core/voyage-random.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, officeIcon } from '../ui/dom.js';
import { Globe, HARBOURS } from '../world/geography.js';
import { angWrap, smooth, radiansPerDegree } from '../core/math.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { Weather } from '../world/weather.js';
import { underway } from '../voyage/routes.js';
import { Cam } from '../voyage/camera.js';
import { Chart, bearingText, chartLeg, courseTo, distanceText } from '../navigation/chart.js';
import { FogWater } from './fog-water.js';
import { TempleView } from '../voyage/temple-view.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { toggleFishing } from '../fishing/station-and-sound.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from './freight.js';
import { PortOffice } from './port-office.js';
import { voyagePosition } from '../voyage/position.js';
import { setSail } from '../startup/voyage.js';

const FogVoyage = {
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
  get departureLabel() {return Weather.hour<5.5 || Weather.hour>=20 ? '等天亮，跟她出港' : '跟她去认钓位';},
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
        !Number.isSafeInteger(t.seq) || t.seq<0 || t.seq>=Number.MAX_SAFE_INTEGER || !point(crew) || !Number.isFinite(crew.heading) ||
        !Number.isFinite(crew.speed) || !track(t.log?.player) || !track(t.log?.follower) ||
        (t.log.mark && (!point(t.log.mark) || !Number.isFinite(t.log.mark.heading))) ||
        !point(b) || ![b.heading,b.u,b.v,b.area,b.sheet].every(Number.isFinite) || typeof b.autoTrim!=='boolean' ||
        b.area<0 || b.area>1 || b.sheet<.14 || b.sheet>1.45 || !FLEET.some(ship=>ship.id===b.ship) || !hour(b.hour) || (b.hourTgt!=null && !hour(b.hourTgt)))
      throw Error('航簿缺少完整的船位或航迹，无法续航。');
  },
  recordBoat(t) {
    t.boat={...voyagePosition(),flood:VoyageSurvival.flood};
  },
  async save(t=this.live) {
    if (!t) return;
    this.recordBoat(t);
    t.seq++; const snapshot=structuredClone(t);
    await Ledger.change(d=>{
      const active=d.fogVoyage?.active;
      if (active?.id!==snapshot.id || active.owner!==Freight.owner) throw Error('这本航簿已经在别的标签页接上了。');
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
    this.save().catch(e=>UI.toast('航簿未能保存 · '+e.message)).finally(()=>{this.writing=false;});
  },
  init() {
    this.card=byId('fog-watch');
    byId('fog-glance').onclick=()=>{Cam.glanceAtCompanion(); this.hud();};
    this.card.addEventListener('click',e=>{
      const id=e.target.closest('[data-fog-action]')?.dataset.fogAction;
      if (id) this.run(id);
    });
    addEventListener('ledgerchange',()=>this.hud());
    addEventListener('pagehide',()=>this.checkpoint());
    document.addEventListener('visibilitychange',()=>{if (document.hidden) this.checkpoint();});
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
      name:goal.name || (t.stage==='out'?'看岩处':t.stage==='meet'?'收网的小舟':'回港水道'),
      description:t.stage==='out'?'沿水面看月门岩的岸影。':t.stage==='meet'?'船主在这里收网。':'将同行船带过这一段水道。'};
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
        t.waiting=true; PassagePilot.stop(); UI.toast('引水员收住了船，等后船进港');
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
    catch (e) {UI.toast(e.message); if (PortOffice.panel.open) PortOffice.status.textContent=e.message;}
    finally {this.busy=false; this.hud(); PortOffice.refresh();}
  },
  async act(action) {
    let t=this.live;
    if (action==='follow') {
      const last=this.book?.last, port=PortOffice.atPort();
      if (!last || port?.id!=='cape') throw Error('她在灯岬栈桥等你。');
      const run=FogWater.fishingRuns[last.route], tie=last.tie || this.berth;
      const first=run.course[0];
      const crew={x:tie.x,z:tie.z,heading:Math.atan2(first.x-tie.x,first.z-tie.z),speed:0,leg:0,hoveTo:false};
      t={id:randomId(),owner:Freight.owner,seq:0,stage:'lead',
        route:last.route,rest:false,crew,log:{player:[],follower:[]}};
      this.recordBoat(t);
      await Ledger.change(d=>{
        const book=d.fogVoyage;
        if (d.offshoreMail.active && !d.offshoreMail.active.rest) throw Error('先在邮栈记下船位，再来赴约。');
        if (book?.active || book?.last?.route!==t.route || book.fishingNotes?.[t.route] || PortOffice.atPort()?.id!=='cape')
          throw Error('这趟约定刚改过，翻开航簿再看。');
        book.active=structuredClone(t);
      });
      this.trip=t; PortOffice.panel.close();
      if (PassagePilot.target) PassagePilot.stop();
      Boat.castOff(courseTo(first).bearing); this.saveAt=0;
      if (Weather.hour<5.5 || Weather.hour>=20) Weather.jumpHour(7);
      setSail(); UI.toast('她松开缆绳。「看我的帆，落远了我会等你。」'); return;
    }
    if (action==='findfriend') {
      UI.locateOnChart(this.berth); return;
    }
    if (action.startsWith('fishnote-')) {
      const route=action.slice(9), run=FogWater.fishingRuns[route];
      if (!run || !this.book?.fishingNotes?.[route]) return;
      UI.locateOnChart(run.mark); return;
    }
    if (action==='start') {
      const port=PortOffice.atPort();
      if (!port) throw Error('先回到港口，向阿岚借岸图。');
      const crew={x:FogWater.meet.x,z:FogWater.meet.z,heading:.4,speed:0};
      t={id:randomId(),owner:Freight.owner,seq:0,stage:'out',route:null,leg:0,rest:false,
        crew,atSea:0,log:{mark:null,player:[],follower:[]}};
      this.recordBoat(t);
      await Ledger.change(d=>{
        if (d.offshoreMail.active && !d.offshoreMail.active.rest) throw Error('邮艇还有一封信等你。先记下船位、收起邮报，再来借岸图。');
        d.fogVoyage ??= {active:null,last:null,returns:0};
        if (d.fogVoyage.active || PortOffice.atPort()?.id!==port.id) throw Error('这本航簿已经翻开了，接上去就行。');
        d.fogVoyage.active=structuredClone(t);
      });
      this.trip=t; PortOffice.panel.close(); setSail();
      if (!Freight.current()) this.mark(t);
      if (Weather.hour<6 || Weather.hour>16) Weather.jumpHour(8.6);
      UI.toast('阿岚把月门岩的草图塞进你的航簿'); return;
    }
    if (action==='resume') {
      const saved=this.book?.active;
      if (!saved) throw Error('航簿已经收好。');
      if (!t || t.rest) {
        t=this.trip=await Ledger.change(d=>{
          const trip=d.fogVoyage?.active;
          if (trip) this.validateWatch(trip);
          return Shipyard.resumeContract(d,trip,saved,d.offshoreMail.active);
        });
        if (t.boat.hourTgt==null && t.stage==='escort' && t.atSea===0) Weather.jumpHour(17.65);
      } else {
        t=await this.changeTrip(next=>{next.rest=false;}); PortOffice.panel.close(); setSail();
      }
      this.mark(t); UI.toast('回到上次的航程'); return;
    }
    if (action==='map') {
      UI.togglePanel('chart',PortOffice.panel.open); Chart.setScale(false,this.goalForMap()); return;
    }
    if (action==='greet' && !t) {
      const last=this.book?.last, visit=this.book?.fishingNotes?.[last?.route];
      if (visit && this.range(visit.crew)<=55) {UI.toast('她掀开鱼篓。「果然还认得路！一起守会儿鱼？」'); return;}
      if (last && this.range(last.mooring)<=60) UI.toast('「又见面啦！上回你带我走的'+this.routeName(last.route)+'，我还认得。」');
      return;
    }
    if (!t) throw Error('先接上这趟航程再说。');
    if (action==='regroup' && t.stage==='lead' && (t.crew.hoveTo || t.crew.leg===FogWater.fishingRuns[t.route].course.length)) {
      UI.locateOnChart({...t.crew,kind:'sounding',id:'crew-regroup',R:8,radius:28,name:'等你的赭帆',description:'她收了帆，在这里等你。'}); return;
    }
    if (['takebait','fishhere'].includes(action) && t.stage==='lead') {
      const run=FogWater.fishingRuns[t.route];
      if (t.crew.leg!==run.course.length || this.range(t.crew)>38) throw Error('靠近她收帆的地方再接饵。');
      await Ledger.change(d=>{
        const b=d.fogVoyage;
        if (b?.active?.id!==t.id || b.active.owner!==Freight.owner || b.fishingNotes?.[t.route]) throw Error('这处钓位已经记下。');
        b.fishingNotes ??={}; b.fishingNotes[t.route]={crew:{...t.crew}};
        d.fishMarket.bait[run.bait]+=3; b.active=null;
      });
      this.trip=null; this.clearMark();
      if (action==='fishhere') {toggleFishing(); Fishing.setMethod('float'); Fishing.baitId=run.bait; FishingHUD.update(0);}
      UI.toast(run.name+'已记上近海图 · 收到'+run.baitName+'三份'); return;
    }
    if (action==='guide') {this.mark(t); return;}
    if (action==='pilot' && !t.rest && Chart.target?.kind==='sounding') {PassagePilot.start(); return;}
    if (action==='rest') {
      await this.changeTrip(next=>{next.rest=true; next.waiting=false; next.sighting=false;}); this.releaseRockView(); this.clearMark(); UI.toast('航簿夹好了，想回来时到港务再翻开。'); return;
    }
    if (action==='look' && t.stage==='out' && this.sightLine()) {
      const heading=Math.atan2(Globe.dx(FogWater.landmark.x-Weather.absX()),FogWater.landmark.z-Weather.absZ());
      if (PassagePilot.target) PassagePilot.stop();
      const aim=angWrap(heading-Boat.heading);
      if(!this.holdingRockView()) this.rockView={mode:Cam.mode,yawOff:Cam.yawOff,pitch:Cam.pitch,idle:Cam.idle};
      this.rockView.aim=aim; t.sighting=true;
      Object.assign(Cam,{mode:2,yawOff:aim,idle:0,first:true}); Cam.update(0);
      UI.toast('南边拱圈里露出一截白岩尖。记住它的方向。'); return;
    }
    if (action==='note' && t.stage==='out' && this.canLog()) {
      t=await this.changeTrip(next=>{
        next.log.mark={x:Weather.absX(),z:Weather.absZ(),heading:Math.atan2(Cam.dir[0],Cam.dir[2])}; next.stage='meet'; next.sighting=false;
      }); this.releaseRockView(); this.mark(t);
      UI.toast('在近海图上画下了船位和视线'); return;
    }
    if (t.stage==='meet' && ['inner','outer','later'].includes(action) && this.range(t.crew)<=55) {
      if (action==='later') {
        await this.changeTrip(next=>{next.rest=true;}); this.clearMark(); UI.toast('「你先去忙，我就在岩外收网。」港务里可再赴约。'); return;
      }
      t=await this.changeTrip(next=>{
        next.stage='escort'; next.leg=0; next.route=action; this.addTrack(next.log.follower,next.crew.x,next.crew.z);
      }); Weather.jumpHour(17.65); this.mark(t);
      UI.toast('渔船升起了帆 · '+this.routeName(action)+'返港'); return;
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
        if (b?.active?.id!==t.id || b.active.owner!==Freight.owner) throw Error('这趟返航已经记入航簿。');
        b.last={route,log,mooring,tie:{...t.crew,speed:0}}; b.returns++; b.active=null;
      });
      this.trip=null; this.clearMark(); this.arrivedUntil=S.simT+18;
      UI.toast('「到家了。下回在'+this.routeName(route)+'见！」'); return;
    }
    throw Error('靠近航簿上记下的地方再试。');
  },
  routeName(route) {return route==='inner'?'内湾':'外水道';},
  goalForMap() {return this.live?.stage==='lead' ? this.live.crew : this.chartLog?.mark || FogWater.look;},
  display(t) {
    if (t.stage==='lead') {
      const crew=t.crew, run=FogWater.fishingRuns[t.route], gap=this.range(crew);
      if (crew.leg===run.course.length && gap<=38)
        return {title:'「记住这里，'+run.name+'。」',words:'她从饵盒里分出三份'+run.baitName+'。'+
          (t.route==='inner'?'「贴着礁脚抛，牙鲆爱趴在沙底。」':'「瞧水面的小鱼，挂鱼片能等到青花鲭。」'),
          actions:[['fishhere','接饵试一竿'],['takebait','记下钓位，改天再钓']]};
      const bearing=courseTo(crew).bearing, toward=bearingText(bearing);
      if (crew.hoveTo || crew.leg===run.course.length)
        return {title:'赭帆收住了 · '+distanceText(gap),words:'她在 '+toward+' 等你。靠近点，两条船就能重新碰头。',
          actions:[['regroup','在海图找她']]};
      return {title:'跟上赭帆 · '+distanceText(gap),words:crew.leg===0?'她把缆绳一收，带头离开灯岬。点「望船」认她的帆。':
        '赭帆在 '+toward+'。'+(t.route==='inner'?'看她怎样绕过塔脚的浅礁。':'她把灯塔留在身后，帆正转向外水。'),actions:[]};
    }
    if (t.stage==='out') {
      const near=this.sightLine();
      if (!near && this.range(FogWater.look)<70) {
        const fix=courseTo(FogWater.look), offset=angWrap(fix.bearing*radiansPerDegree+Boat.heading);
        const side=Math.abs(offset)<.24?'保持船头方向':Math.abs(offset)>2.7?'回舵':offset>0?'往右舷修向':'往左舷修向';
        return {title:'找出石拱里的白尖',words:side+'，向 '+bearingText(fix.bearing)+' 再走 '+distanceText(fix.range)+'。',actions:[]};
      }
      return near?{title:'月门岩的岸影',words:'转身朝南看，拱圈里露出一截白岩尖。',
        actions:[this.canLog()?['note','画下岸影']:['look','望向月门岩']]}:
        {title:'寻找看岩处',words:'阿岚画的石拱在前方。靠近后，从甲板看看两侧岸影。',actions:[]};
    }
    if (t.stage==='meet') {
      if (this.range(t.crew)>55) return {title:'岩外有一条渔船',words:'她正在收最后一网。靠近一点，听听她在说什么。',actions:[]};
      return {title:'「回灯岬，咱们走哪边？」',words:'「我满舱都是鱼。往东贴岸是内湾，慢些过礁。往西水深，就是外侧横浪大。」',
        actions:[['inner','带她走内湾'],['outer','走外水道'],['later','下次见']]};
    }
    if (this.canDock(t)) return {title:'两条船都到了',words:'她把收好的缆绳抛向栈桥。',actions:[['dock','一起系缆']]};
    const gap=this.range(t.crew), atPort=this.range(this.berth)<=this.berth.radius;
    const route=FogWater.routes[t.route], goal=route[t.leg];
    if (atPort && t.leg===route.length-1) return {title:t.waiting?'泊在栈桥边等她':'渔船还在后面',words:'那面赭色船帆离你还有 '+distanceText(gap)+'。',actions:[['wait',t.waiting?'解缆':'系缆等她']]};
    if (atPort && t.leg<route.length-1) return {title:'渔船还在水道里',words:'转回'+(goal.name || '上一段水道')+'迎她，带她绕过岸角。',actions:[]};
    return {title:this.routeName(t.route)+' · 同行 '+distanceText(gap),
      words:gap>55 || atPort?'她落在后面了。收一点帆等她，或回舵去迎。':(goal.name || '灯岬栈桥')+'在前方。回头还能看见她的帆。',actions:[]};
  },
  button(id,label) {
    const b=document.createElement('button'); b.type='button'; b.dataset.fogAction=id; b.dataset.officeKey='fog-'+id; b.textContent=label; return b;
  },
  hud() {
    const card=this.card;
    if (!card) return;
    const t=this.live, last=this.book?.last;
    const free=Fishing.phase==='off' && !Naturalist.active && !TempleView.active && SailTrial.phase!=='sailing';
    const atCape=last && this.range(this.berth)<=this.berth.radius;
    const invited=atCape && !this.book?.fishingNotes?.[last.route];
    const note=this.book?.fishingNotes?.[last?.route];
    const atGround=note && this.range(note.crew)<=55;
    const nearFriend=!this.book?.active && last && (this.range(last.mooring)<=55 || invited || atGround);
    card.hidden=!free || (t ? t.rest : !nearFriend && !(S.simT<this.arrivedUntil));
    if (card.hidden) return;
    const glance=byId('fog-glance');
    glance.hidden=t ? !['meet','escort','lead'].includes(t.stage) : !nearFriend;
    const pressed=String(Cam.glanceUntil>0 && Cam.glanceSubject==='fog');
    if (glance.getAttribute('aria-pressed')!==pressed) glance.setAttribute('aria-pressed',pressed);
    let info;
    if (t) info=this.display(t);
    else if (invited) info={title:'赭帆船主在理钓线',words:'「'+FogWater.fishingRuns[last.route].invitation+'」',
      actions:[['follow',this.departureLabel],['map','看上趟航迹']]};
    else if (atGround) info={title:'赭帆也在守鱼',words:'她把鱼篓挪到船舷，给你留出抛竿的位置。',actions:[['greet','打个招呼']]};
    else if (nearFriend) info={title:'老朋友朝你招手',
      words:note?'她又来这段水道收网了。':'「我收完网就回灯岬。来栈桥找我，带你认个钓位。」',
      actions:note?[['greet','打个招呼']]:[['findfriend','海图上找灯岬']]};
    else info={title:'平安回灯岬',words:'航簿已记下两条船回家的航迹。',actions:[['map','看这趟航迹']]};
    if (t && !t.rest && t.stage!=='lead' && !info.actions.length) {
      if (Chart.target?.kind!=='sounding') info.actions.push(['guide','标往航程']);
      else if (!PassagePilot.target && !this.holding) info.actions.push(['pilot','循标航行']);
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
    title.textContent=t?.stage==='lead'?'赭帆带路':last && !t && !this.book.fishingNotes?.[last.route]?'赭帆船主的回礼':'雾里回灯岬';
    words.textContent=t?(t.stage==='lead'?'船主正带你去'+(FogWater.fishingRuns[t.route]?.name || '约定的钓位')+'。落远了她会收帆等你。':t.stage==='out'?'阿岚借你的岸图，夹在航簿里。':t.stage==='meet'?'岩外的船主还在收网。':'她跟你走了'+this.routeName(t.route)+'，两条帆船要一起靠港。'):
      last && !this.book.fishingNotes?.[last.route]?'「'+FogWater.fishingRuns[last.route].invitation+'」她在灯岬栈桥等你。':last?'上次走'+this.routeName(last.route)+'回家。她还会在那里收网。':'「月门岩外有条渔船。替我去看看她，傍晚认得回来的路吗？」——阿岚';
    if (t && !this.live) words.textContent+=' 接续会回到记录的船位与时辰，携货时无法接续。';
    const choices=document.createElement('div');
    if (!t && last && !this.book.fishingNotes?.[last.route])
      choices.append(port?.id==='cape'?this.button('follow',this.departureLabel):this.button('findfriend','海图上找灯岬'));
    for (const key of Object.keys(this.book?.fishingNotes || {})) {
      const run=FogWater.fishingRuns[key]; if (run) choices.append(this.button('fishnote-'+key,'标往'+run.name));
    }
    if (t || port) choices.append(t?this.button('resume',this.live?t.rest?'再去赴约':'回到航程':'回到记录的船位'):this.button('start',last?'再走一趟':'带上岸图'));
    if (this.live && !this.live.rest) choices.append(this.button('rest','暂收航簿'));
    if (this.chartLog?.mark) choices.append(this.button('map','翻看返航图'));
    choices.onclick=e=>{const b=e.target.closest('button'); if (b) this.run(b.dataset.fogAction);};
    section.append(officeIcon('compass'),title,words,choices); root.append(section);
  }
};

export { FogVoyage };
