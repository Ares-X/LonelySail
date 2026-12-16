import { advanceNight, restByFire } from '../camping/night.js';
import { CampLife, CampCooking, VoyageLog, HelmAssist } from './aboard.js';
import { Activity } from './activity.js';
import { Boat, noGoAngle } from '../vessels/boat-state.js';
import { byId, confirmAction, setReadout, toast } from '../ui/dom.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { M4, TAU, clamp, lerp, smooth } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { hullData } from '../vessels/hull-data.js';
import { holdAnchorRode } from '../vessels/anchor-rode.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { WMap, Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { harbourContact } from '../world/landmarks.js';
import { seaDensity, waterplanes } from '../vessels/hull-dynamics.js';
import { Snd } from '../audio/soundscape.js';
import { showerCapture } from '../render/static-targets.js';
import { Storm } from '../world/trail-and-storm.js';
import { HomeBay } from './home-bay.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';


import { fishingBedAt, fishingBedNames } from '../fishing/grounds-and-gear.js';

import { VoyageSurvival } from './survival.js';
import { S, underway } from './state.js';
import { modalPaused } from '../ui/voyage-pause.js';
import { skyCapture } from '../render/passes/atmosphere.js';
import { Ledger } from '../storage/ledger.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { readGraphicsVoyage, voyageCheckpoint, voyagePosition } from './position.js';
import { CampShore } from '../camping/shore.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';

const Anchorage = {
  // Both resting at anchor and waking ashore change the sky while the
  // simulation is paused. Retire the previous night's rain and reflection too.
  refreshDawnSky() {
    Sky.update(Weather.cur,Weather.hour);
    WMap.build();
    Storm.pending=null; Storm.strike=null; Storm.flash=0; Storm.light[3]=0;
    showerCapture.ready=false; skyCapture.time=-Infinity;
  },
  point:null, motion:null, adviceUntil:0,
  get bow() { return .38*Boat.ship.length; },
  init() {
    byId('anchor-drop').onclick=()=>this.drop();
    byId('anchor-raise').onclick=()=>this.raise();
    byId('anchor-rest').onclick=()=>this.rest();
    addEventListener('pagehide',()=>this.save());
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) this.save();
    });
  },
  sync() {
    byId('anchor-drop').hidden=!underway || !!this.point || Activity.temple;
    byId('anchor-watch').hidden=!this.point;
    CampShore.syncLanding();
    const card=byId('anchor-retry');
    const reason=!this.point && S.simT<this.adviceUntil && byId('shore-approach').hidden && this.dropSurvey();
    card.hidden=!reason;
    if (reason) setReadout(card,typeof reason==='string' ? reason : '现在可以抛锚');
    if (!this.point) return;
    setReadout(byId('anchor-holding'),`锚泊中 · ${this.point.depth.toFixed(1)} 米 · ${fishingBedNames[this.point.kind]}`);
  },
  survey(point,ship,cargoKg,position) {
    // Sound from mean sea level so a passing crest cannot change a berth.
    const bed=fishingBedAt(point,0);
    if (bed.kind==='deep' || bed.depth>18) return '水太深，找一处浅湾再抛锚';
    if (bed.kind==='rock') return '岩礁底容易挂锚，找砂砾或软泥底';
    const sections=waterplanes.get(ship);
    const draft=1.3*ship.depth+ship.loadDraft+cargoKg/(seaDensity*sections.hydro.waterplaneM2);
    const safeDepth=draft+.55;
    if (bed.depth<safeDepth) return '水太浅，船底留不出安全余量';
    const bow=.38*ship.length, scope=clamp(.38*bed.depth,1.2,5);
    // The entire swept berth has to clear the bed, including the loaded keel
    // and stern as the boat swings around its bow. Test the same quay fenders
    // used by steering and let normal collision resolution handle motion.
    const radius=bow+scope;
    const clear=(x,z,fx,fz)=>{
      if (harbourContact(x,z,fx,fz,ship.length*.53,sections[1].edge+.7))
        return '附近有码头或栈桥，留出回转余地再抛锚';
      for (const section of sections) for (let side=-1;side<=1;side+=2) {
        const edge=side*(section.edge+.7);
        if (Islands.chartDepth(x+section.z*fx+edge*fz,z+section.z*fz-edge*fx)>-safeDepth)
          return '附近有浅礁，留出回转余地再抛锚';
      }
      return '';
    };
    if (position) {
      const danger=clear(position.x,position.z,Math.sin(position.heading),Math.cos(position.heading));
      if (danger) return danger;
    }
    for (let i=0;i<16;i++) {
      const angle=TAU*i/16, dx=Math.sin(angle), dz=Math.cos(angle);
      const danger=clear(point.x+radius*dx,point.z+radius*dz,-dx,-dz);
      if (danger) return danger;
    }
    return {...point,...bed,radius};
  },
  // The island screens the approaching hull before the anchor bites. Reuse
  // the moving sample over a few metres. A drop still surveys the exact bow.
  seaTransmission(x,z) {
    if (this.point) return this.transmission(this.point);
    const sample=this.approach;
    if (!sample || Math.hypot(x-sample.x,z-sample.z)>4) this.approach={x,z};
    return this.transmission(this.approach);
  },
  // Sample the angular height of the upwind skyline across a sector. A distant
  // rock in one ray cannot screen the wind sea like a ridge across the bay.
  transmission(point) {
    const angle=Waves.windAng, cached=this.skyline;
    if (cached?.point===point && Math.abs(cached.angle-angle)<.01) return cached.transmission;
    let shade=0, ridge=0;
    for (const i of [0,-1,1,-2,2]) {
      const a=angle+i*.24, dx=Math.sin(a), dz=Math.cos(a);
      let slope=0;
      for (let d=20;d<=245 && slope<.12;d+=15) {
        slope=Math.max(slope,(Islands.chartDepth(point.x-d*dx,point.z-d*dz)-1)/d);
      }
      if (i===0) {
        if (!slope) break;
        ridge=smooth(0,.03,slope);
      }
      shade+=(3-Math.abs(i))*smooth(0,.12,slope);
    }
    // A headland to one side cannot shelter a windward berth. Even a
    // continuous ridge straight upwind transmits a third of the swell.
    const transmission=1-2/3*ridge*shade/9;
    this.skyline={point,angle,transmission};
    return transmission;
  },
  exposureWarning(point) {
    const W=Weather.cur;
    if (W.storm>.50 || W.wind>15) return '风浪太大，等风势减弱、浪小些再试';
    const transmission=this.transmission(point);
    // The renderer and hull already see the attenuation at the current berth.
    const height=Waves.Hs*transmission/Waves.transmission;
    if (height>2.3 || (Waves.surge && Waves.Hs>2.3)) return '风浪太大，等浪小些再试';
    if (transmission===1 && !(W.wind<10 && height<1.45)) return '这里风浪太大，等风浪减弱或换到背风锚位';
    return '';
  },
  exposed(point) {
    return !!this.exposureWarning(point);
  },
  // Shared by the approach card and the click. Re-sound at the bow on
  // every attempt: the hull can drift between HUD updates.
  dropSurvey() {
    if (HomeBay.held) return '先解开归帆湾的缆绳';
    if (!VoyageSurvival.canAct || VoyageSurvival.forcedPace) return;
    if (!underway || this.point || modalPaused(PassagePilot.target) || Activity.fishing!=='off' || Activity.naturalist || Activity.temple) return;
    if (Activity.trial==='sailing' || FogVoyage.live || OffshoreMail.live || MailRelay.live) {
      return '先结束正在进行的试航或外海任务';
    }
    if (Boat.area>.08) return '先收帆，等船慢下来再抛锚';
    const speed=Math.hypot(Boat.u,Boat.v);
    if (speed>.72) return `船速还有 ${speed.toFixed(1)} 米/秒，等船慢下来再抛锚`;
    const fx=Math.sin(Boat.heading), fz=Math.cos(Boat.heading);
    const point={x:Globe.xNear(Weather.absX()+fx*this.bow,DEPARTURE.x),z:Weather.absZ()+fz*this.bow};
    const survey=this.survey(point,Boat.ship,Freight.cargoKg,voyagePosition());
    if (typeof survey==='string') return survey;
    return this.exposureWarning(survey) || survey;
  },
  drop() {
    const survey=this.dropSurvey();
    if (!survey) return;
    if (typeof survey==='string') { this.adviceUntil=S.simT+20; toast(survey); return; }
    this.adviceUntil=0;
    PassagePilot.stop(); PassagePilot.departureHeading=null;
    resetInput();
    VoyageLog.update(true);
    this.point=survey;
    this.motion={point:survey, started:S.simT, raising:false};
    Boat.area=0;
    this.play(false);
    this.sync();
    this.save();
    toast('锚已下水，可以留在湾里休息或钓鱼');
  },
  raise(quiet=false) {
    if (!this.point) return;
    if (CampShore.active) CampShore.returnToBoat();
    this.motion=quiet?null:{point:this.point, started:S.simT, raising:true};
    VoyageLog.update(true);
    this.point=null;
    if (!quiet) {
      resetInput();
      this.play(true);
      const assisted=Boat.autoTrim && Boat.awa<noGoAngle(Boat.ship) && ['standard','casual'].includes(HelmAssist.preset());
      this.motion.boxing=assisted;
      toast(assisted ? '船头正顶风。想往左转就按住左舵，往右转就按住右舵，船员会帮你升帆。' : '已起锚，可以升帆');
    }
    this.sync();
    this.save();
  },
  advanceNight,
  async rest() {
    const point=this.point;
    if (!point || !VoyageSurvival.canAct || modalPaused(PassagePilot.target)) return;
    if (this.exposed(point)) { toast('风浪太大，眼下不宜休息'); return; }
    const ashore=CampShore.active;
    if (ashore && (!CampLife.inReach() || CampLife.sample().fire.state==='out')) return;
    if (ashore && CampCooking.round) { toast('先收起烤架再休息'); return; }
    const place=ashore ? '你会在岸边的营地醒来，船仍停在锚位。' : '你会在船上醒来，船仍停在锚位。';
    if (!await confirmAction(ashore?'在火边休息至清晨':'休息至清晨',
      place+'船钟和海况转至清晨。货运只计实际航行与停泊时间。','休息')) return;
    if (ashore!==CampShore.active) return;
    if (point!==this.point || !VoyageSurvival.canAct || this.exposed(point)) return;
    VoyageLog.update(true);
    const dawn=6.1;
    const hours=(dawn-Weather.hour+24)%24;
    const finish=()=>this.wake(dawn,hours);
    if (ashore) restByFire(hours,finish);
    else finish();
  },
  wake(dawn,hours) {
    S.wt+=60*hours;
    Weather.hour=dawn; Weather.hourTgt=null; Weather.lastSolarX=Weather.absX();
    Weather.sampleNatural(); Weather.advancePreview(0);
    Object.assign(Weather.cur,Weather.compute(Weather.F));
    this.refreshDawnSky();
    CampLife.rest(hours);
    VoyageLog.update(true);
    this.save();
    toast('清晨已到 · 船仍在锚位');
  },
  restrain(boat,dt,fx,fz) {
    const point=this.point,bow=this.bow;
    // Survey radius is measured to the hull centre; the line takes hold at the bow.
    holdAnchorRode(boat,bow,point.radius-bow,Globe.dx(Weather.absX()-point.x),Weather.absZ()-point.z,fx,fz,dt);
  },
  play(raising) {
    if (!Snd.ready || Snd.ctx.state!=='running') return;
    const bow=this.bow;
    const [distance,pan]=Snd.location(...M4.xform(Boat.model,[0,hullData(Boat.ship).deck(bow),bow]));
    const reach=1/(1+(distance/20)**1.3);
    const t=Snd.ctx.currentTime, out=Snd.fxPan(pan,.06);
    const recording=Snd.playFoley(raising?'anchorRaise':'anchorDrop',t,1,.59*reach,out);
    if (recording) {
      recording.onended=()=>out.disconnect();
      return;
    }
    let tail;
    for (let i=0;i<5;i++) {
      const at=t+i*(raising?.13:.066);
      Snd.burst(Snd.pink,at,.057,1250+210*i,2.2,.11*reach,'bandpass',out,.004,550);
      tail=Snd.tone(at,.062,780+32*i,598,.024*reach,out,'triangle',.002);
    }
    if (!raising) tail=Snd.burst(Snd.brown,t+.43,.20,410,.65,.25*reach,'lowpass',out,.016,190).s;
    tail.addEventListener('ended',()=>out.disconnect(),{once:true});
  },
  contains(point,x,z) {
    return Math.hypot(Globe.dx(x-point.x),z-point.z)<=point.radius+1;
  },
  save() {
    if (Ledger.restarting || (this.point && Activity.survival!=='aboard')) return;
    try {
      const state={...history.state}, point=this.point;
      if (point && Boat.area<=.08 && this.contains(point,Weather.absX(),Weather.absZ())) {
        state.loneSailAnchorage={x:point.x,z:point.z,cargoKg:Freight.cargoKg,position:voyageCheckpoint(),fire:CampLife.saveFire()};
      } else {
        // An excursion beyond the swing circle cannot be restored. Retain the
        // last usable position for this berth until the crew weighs anchor.
        const previous=state.loneSailAnchorage;
        if (point && previous?.x===point.x && previous.z===point.z && previous.position?.ship===Boat.ship.id) return true;
        if (!state.loneSailAnchorage) return;
        // A previous graphics checkpoint of this same anchored position
        // must not become a second source of truth after weighing anchor.
        delete state.loneSailAnchorage;
        delete state.loneSailPosition;
      }
      history.replaceState(state,'');
      VoyageSurvival.checkpoint(true);
      return true;
    } catch { return false; }
  },
  read() {
    try {
      const saved=history.state?.loneSailAnchorage;
      if (!saved) return null;
      const position=saved.position && readGraphicsVoyage(saved.position);
      if (position && [saved.x,saved.z,saved.cargoKg].every(Number.isFinite) &&
          saved.cargoKg>=0 && position.area<=.08) {
        const ship=FLEET.find(s=>s.id===position.ship);
        const point={x:Globe.xNear(saved.x,DEPARTURE.x),z:saved.z};
        const survey=this.survey(point,ship,Math.max(saved.cargoKg,Freight.cargoKg),position);
        if (typeof survey!=='string' && this.contains(survey,position.x,position.z)) {
          CampLife.restoreFire(saved.fire,position.waveTime);
          return {position,point:survey,ship};
        }
      }
      this.save();
      return null;
    } catch { return null; }
  },
  draw(P) {
    const active=this.motion;
    const elapsed=active ? S.simT-active.started : Infinity;
    if (!this.point && elapsed>1.3) return;
    const point=this.point || active.point;
    const amount=elapsed>1.3?1: active.raising ? 1-smooth(0,1.3,elapsed) : smooth(0,1.3,elapsed);
    const bow=this.bow, ship=Boat.ship;
    const start=M4.xform(Boat.model,[0,hullData(ship).deck(bow)+.03,bow]);
    const dx=Globe.dx(point.x-Waves.originX-start[0]), dz=point.z-Waves.originZ-start[2];
    const end=[start[0]+dx*amount,lerp(start[1]-.24,-point.depth,amount),start[2]+dz*amount];
    if (!this.chain) {
      const chain=new MeshBuilder(), iron=[.23,.205,.167];
      chain.cyl([0,0,0],[0,0,1],.021,.021,6,iron,0);
      this.chain=chain.build();
      const anchor=new MeshBuilder();
      anchor.cyl([0,-.16,0],[0,.37,0],.038,.025,6,iron,0,true);
      anchor.cyl([-.21,.28,0],[.21,.28,0],.025,.025,6,iron,0,true);
      for (const side of [-1,1]) {
        anchor.cyl([0,-.16,0],[side*.18,-.09,.02],.040,.035,6,iron,0);
        anchor.cyl([side*.18,-.09,.02],[side*.26,.07,.06],.035,.012,6,iron,0,true);
      }
      this.iron=anchor.build();
    }
    const rise=end[1]-start[1], span=Math.hypot(end[0]-start[0],end[2]-start[2]);
    const model=M4.trs(start,Math.atan2(dx,dz),-Math.atan2(rise,span),0);
    const length=Math.hypot(rise,span);
    for (let i=8;i<=10;i++) model[i]*=length;
    setU(P,'uModel',model); draw(P,this.chain,State.opaque);
    if (elapsed<1.3) {
      setU(P,'uModel',M4.trs(end,Boat.heading,0,0));
      draw(P,this.iron,State.opaque);
    }
  }
};

export { Anchorage };
