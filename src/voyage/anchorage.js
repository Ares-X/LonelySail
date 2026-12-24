import { advanceNight, restAshore } from '../camping/night.js';
import { applyCampText, campText } from '../camping/text.js';
import { CampLife, VoyageLog, HelmAssist } from './aboard.js';
import { navigationText } from '../navigation/text.js';
import { toggleFishing } from '../fishing/station-and-sound.js';
import { Activity } from './activity.js';
import { Boat, noGoAngle } from '../vessels/boat-state.js';
import { byId, confirmAction, localizedToast, setReadout, toast } from '../ui/dom.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { M4, TAU, clamp, lerp, mix3, smooth } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { Waves } from '../world/waves.js';
import { Tide, highestTide } from '../world/tide.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { addAnchorRollerCheek } from '../vessels/parts/anchor-roller-cheek.js';
import { addAnchorRollerAxles } from '../vessels/parts/anchor-roller-axles.js';
import { vesselMaterial } from '../vessels/materials.js';
import { hullData } from '../vessels/hull-data.js';
import { holdAnchorRode } from '../vessels/anchor-rode.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { WMap, Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { harbourContact } from '../world/landmarks.js';
import { oldMole } from '../world/old-mole.js';
import { keepersTowers } from '../world/keepers-tower.js';
import { seaDensity, waterplanes } from '../vessels/hull-dynamics.js';
import { Snd } from '../audio/soundscape.js';
import { showerCapture } from '../render/static-targets.js';
import { Storm } from '../world/storm.js';
import { HomeBay } from './home-bay.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';


import { fishingBedAt } from '../fishing/grounds-and-gear.js';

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

// A night at anchor and the forenoon after it, in ship's hours: both low waters of a day.
const layover=25;
const splice=.8, linkPitch=.046, maxLinks=144, windlassTime=1.3;
// Hauling in on a line by hand, and how long the crew bears a boat off its posts, in metres a second and seconds.
const haulPace=.55, bearOffTime=7;
const {forgedIron}=vesselMaterial;
function link(mesh,point) {
  for(let i=0;i<10;i++)mesh.cyl(point(i*TAU/10),point((i+1)*TAU/10),.006,.006,5,[.083,.062,.049],forgedIron);
}

function chainSpan(P,mesh,a,b,linked=false) {
  const dx=b[0]-a[0], dz=b[2]-a[2], rise=b[1]-a[1], span=Math.hypot(dx,dz);
  const model=M4.trs(a,Math.atan2(dx,dz),-Math.atan2(rise,span),0);
  const length=Math.hypot(rise,span);
  // Fit whole links to the exposed run. Below the keel a tube is sufficient.
  const count=linked ? clamp(Math.round(length/linkPitch),1,maxLinks) : 1;
  const scale=linked ? length/(count*linkPitch) : length;
  for(let i=8;i<=10;i++) model[i]*=scale;
  setU(P,'uModel',model); draw(P,mesh,State.opaque,0,linked ? mesh.count/maxLinks*count : mesh.count);
}

function anchorTackle() {
  const metal=[.049,.036,.026], edge=[.122,.085,.054];
  const links=new MeshBuilder(), chain=new MeshBuilder(), tail=new MeshBuilder(), roller=new MeshBuilder(), iron=new MeshBuilder();
  for(let i=0;i<maxLinks;i++)link(links,a=>{
    const u=.016*Math.cos(a), z=(i+.5)*linkPitch+.029*Math.sin(a);
    return i%2 ? [u,0,z] : [0,u,z];
  });
  chain.cyl([0,0,0],[0,0,1],.018,.018,7,metal,forgedIron);
  tail.cyl([0,0,splice],[0,0,1],.018,.018,7,metal,forgedIron);
  for(const side of [-1,1]){
    const z=side*.055;
    addAnchorRollerCheek(roller,z,metal);
    roller.cyl([-.067,0,z],[0,0,z],.013,.013,6,edge,forgedIron,true);
    iron.cyl([0,-.56,0],[side*.18,-.49,.02],.040,.035,6,metal,forgedIron);
    iron.cyl([side*.18,-.49,.02],[side*.26,-.33,.06],.035,.012,6,metal,forgedIron,true);
  }
  addAnchorRollerAxles(roller,edge);
  for(let i=0;i<9;i++)link(roller,a=>{
    const u=.016*Math.cos(a), x=-.44+i*linkPitch+.029*Math.sin(a);
    return i%2 ? [x,.057+u,0] : [x,.057,u];
  });
  iron.cyl([0,-.56,0],[0,-.074,0],.038,.025,8,metal,forgedIron,true);
  iron.cyl([-.21,-.12,0],[.21,-.12,0],.025,.025,6,metal,forgedIron,true);
  const eye=i=>[.04*Math.sin(i*TAU/12),.04*(Math.cos(i*TAU/12)-1),0];
  for(let i=0;i<12;i++)iron.cyl(eye(i),eye(i+1),.012,.012,6,edge,forgedIron);
  const line=new MeshBuilder();
  line.cyl([0,0,0],[0,0,1],.021,.021,6,[.40,.31,.19],vesselMaterial.boltRope);
  return {line:line.build(), links:links.build(), chain:chain.build(),tail:tail.build(),roller:roller.build(),iron:iron.build()};
}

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
    byId('fish-anchor').onclick=()=>{
      if (typeof this.dropSurvey(true)!=='object') return;
      toggleFishing();
      this.drop();
    };
    byId('anchor-drop').onclick=()=>this.drop();
    byId('anchor-raise').onclick=()=>this.raise();
    byId('anchor-rest').onclick=()=>this.rest();
    const card=byId('anchor-watch');
    const localize=()=>{
      card.lang=document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
      byId('anchor-retry').lang=card.lang;
      applyCampText(card);
      this.syncHolding();
    };
    localize();
    byId('game-language').addEventListener('change',()=>queueMicrotask(localize));
    addEventListener('pagehide',()=>this.save());
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) this.save();
    });
  },
  driftWarning() {
    if (Activity.fishing==='off' || this.point) {
      this.warnUntil=this.nextSounding=0;
      return false;
    }
    if (S.simT<this.nextSounding && this.nextSounding-S.simT<1) return S.simT<this.warnUntil;
    this.nextSounding=S.simT+1;
    // Sound ahead along the ground track, including leeway and sternway.
    // A twelve second margin covers a missed sampling interval and wave surge.
    const [fx,fz]=Boat.fwd(), vx=fx*Boat.u+fz*Boat.v, vz=fz*Boat.u-fx*Boat.v;
    const x=Weather.absX(), z=Weather.absZ(), speed=Math.hypot(vx,vz);
    const reach=.6*Boat.ship.length;
    if (speed>.02) {
      for(let t=0;t<=32+reach/speed;t+=Math.min(2,3/speed)) {
        const depth=Tide.level-Islands.chartDepth(x+vx*t,z+vz*t);
        if (depth<Boat.ship.depth*1.3+Boat.ship.loadDraft+.8) {
          this.warnUntil=S.simT+6;
          break;
        }
      }
    }
    return S.simT<this.warnUntil;
  },
  shoalWatch() {
    const card=byId('shoal-watch'), pole=Boat.shoal, fishing=Activity.fishing!=='off';
    card.hidden=!underway || Activity.survival!=='aboard' || !!this.point || (!pole && !this.driftWarning());
    if (card.hidden) return;
    const hold=byId('push-off'), anchor=byId('fish-anchor');
    hold.hidden=fishing;
    anchor.hidden=!!pole || !fishing || typeof this.dropSurvey(true)!=='object';
    const message=pole ? (fishing?'poleStow':pole.clear>0?'poleClear':'aground') :
      anchor.hidden?'driftStow':'driftShoal';
    setReadout(card.firstElementChild,navigationText(message));
    setReadout(hold,navigationText(pole?.working?'poleWorking':'poleHold'));
    setReadout(anchor,navigationText('fishAnchor'));
  },
  sync() {
    this.shoalWatch();
    byId('anchor-drop').hidden=!underway || !!this.point || Activity.temple;
    byId('anchor-watch').hidden=!this.point;
    CampShore.syncLanding();
    const card=byId('anchor-retry');
    const reason=!this.point && S.simT<this.adviceUntil && byId('shore-approach').hidden && this.dropSurvey();
    card.hidden=!reason;
    if (reason) setReadout(card,typeof reason==='string' ? reason : campText('anchorReady'));
    this.syncHolding();
  },
  syncHolding() {
    if (!this.point) return;
    const {depth,kind,moorings}=this.point, over=tide=>(depth+tide).toFixed(1);
    setReadout(byId('anchor-raise'),campText(moorings ? 'mooringLetGo' : 'anchorRaise'));
    setReadout(byId('anchor-holding'),campText(moorings ? 'mooringHolding' : 'anchorHolding',{depth:over(Tide.level),low:over(Tide.lowest(layover)),bed:moorings ? '' : campText('anchorBed-'+kind)}));
  },
  // water: how high the sea is counted on to stand over the mean level the bed is charted from.
  survey(point,ship,cargoKg,position,water=Tide.lowest(layover)) {
    // Between the posts there is no circle to swing through. The berth was sounded for the deepest hull when it was laid out.
    if (point.moorings) return point;
    // Sound from mean sea level so a passing crest cannot change a berth.
    const bed=fishingBedAt(point,0);
    if (bed.kind==='deep' || bed.depth>18) return 'anchorTooDeep';
    if (bed.kind==='rock') return 'anchorRock';
    const sections=waterplanes.get(ship);
    const draft=1.3*ship.depth+ship.loadDraft+cargoKg/(seaDensity*sections.hydro.waterplaneM2);
    const safeDepth=draft+.55-water, afloatNow=safeDepth+Math.min(0,water-Tide.level);
    if (bed.depth<safeDepth) return bed.depth<afloatNow ? 'anchorTooShallow' : 'anchorLowWater';
    const bow=.38*ship.length, scope=clamp(.38*bed.depth,1.2,5);
    // The entire swept berth has to clear the bed, including the loaded keel
    // and stern as the boat swings around its bow. Test the same quay fenders
    // used by steering and let normal collision resolution handle motion.
    const radius=bow+scope;
    const clear=(x,z,fx,fz)=>{
      if (harbourContact(x,z,fx,fz,ship.length*.53,sections[1].edge+.7))
        return 'anchorPier';
      for (const section of sections) for (let side=-1;side<=1;side+=2) {
        const edge=side*(section.edge+.7);
        const ground=Islands.chartDepth(x+section.z*fx+edge*fz,z+section.z*fz-edge*fx);
        if (ground>-safeDepth) return ground>-afloatNow ? 'anchorReef' : 'anchorLowWater';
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
  // Bow line to one post, stern line to the other. The crew hauls both in until the boat lies between them.
  tieTo(moorings,lines,hauled=0) {
    const {x,z}=moorings;
    return {x,z,moorings,lines,hauled,depth:-Islands.chartDepth(x,z),radius:8.5};
  },
  mooringWithin() {
    const x=Weather.absX(), z=Weather.absZ(), moorings=keepersTowers.find(keeper=>keeper.moorings?.within(x,z))?.posts;
    if (!moorings) return null;
    const lines=moorings.lines(Boat.heading,this.bow), fx=Math.sin(Boat.heading), fz=Math.cos(Boat.heading);
    for (const line of lines) line.paid=Math.hypot(Globe.dx(x-line.end.x)+line.bow*fx,z-line.end.z+line.bow*fz);
    return this.tieTo(moorings,lines);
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
      let slope=oldMole.skyline(point,-dx,-dz);
      for (let d=20;d<=245 && slope<.12;d+=15) {
        slope=Math.max(slope,(Islands.chartDepth(point.x-d*dx,point.z-d*dz)-Tide.level-1)/d);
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
  // An open berth takes the whole sea, so it needs calmer weather than one behind a ridge.
  // At the surveyed landing a crew can stay aboard on anchor watch in a moderate swell.
  // Off the keeper's tower and the camping beaches the ground holds and was sounded for a long scope: an open sea there
  // is judged like a sheltered one.
  roughness(point,waiting=false) {
    const W=Weather.cur;
    if (W.storm>.50) return {kind:'Storm'};
    const transmission=this.transmission(point);
    const open=transmission===1 && !(CampShore.place.holds && CampShore.nearLanding(point));
    // The renderer and hull already see the attenuation at the current berth.
    const height=Waves.Hs*transmission/Waves.transmission;
    // Two lines to posts in the bed neither drag nor snatch like a rode, so a tied boat rides out a little more.
    const swell=Waves.surge ? Math.max(height,Waves.Hs) : height, calm=point.moorings ? 2.8 : open && !waiting ? 1.45 : 2.3;
    if (swell>=calm) return {kind:'Swell',height:swell.toFixed(1),limit:calm};
    const breeze=point.moorings || oldMole.shelters(point) ? 18 : open ? 10 : 15;
    return W.wind>=breeze ? {kind:'Wind',wind:W.wind.toFixed(1),limit:breeze} : null;
  },
  exposureWarning(point,waiting=false) {
    const rough=this.roughness(point,waiting);
    return rough ? campText('anchor'+rough.kind,rough) : '';
  },
  landingWarning(point) {
    const rough=this.roughness(point);
    return rough ? campText('shore'+rough.kind,rough) : '';
  },
  exposed(point) {
    return !!this.roughness(point);
  },
  // Shared by the approach card and the click. Re-sound at the bow on
  // every attempt: the hull can drift between HUD updates.
  dropSurvey(stowing=false,waiting=false) {
    if (HomeBay.held) return campText('anchorUntieHome');
    if (!VoyageSurvival.canAct || VoyageSurvival.forcedPace) return;
    if (!underway || this.point || modalPaused(PassagePilot.target) || (!stowing && Activity.fishing!=='off') || Activity.naturalist || Activity.temple) return;
    if (Activity.trial==='sailing' || FogVoyage.live || OffshoreMail.live || MailRelay.live) {
      return campText('anchorMission');
    }
    if (Boat.area>.08) return campText('anchorFurlSail');
    const fx=Math.sin(Boat.heading), fz=Math.cos(Boat.heading);
    const point=this.mooringWithin() || {x:Globe.xNear(Weather.absX()+fx*this.bow,DEPARTURE.x),z:Weather.absZ()+fz*this.bow};
    // Weather first: while the sea is too rough, losing the last of the way changes nothing,
    // and a hull surging about the speed limit would swap the two reasons back and forth.
    const exposure=this.exposureWarning(point,waiting && CampShore.nearLanding(point));
    if (exposure) return exposure;
    const speed=Math.hypot(Boat.u,Boat.v);
    if (speed>.72) return campText('anchorSlow',{speed:speed.toFixed(1)});
    const survey=this.survey(point,Boat.ship,Freight.cargoKg,voyagePosition());
    return typeof survey==='string' ? campText(survey) : survey;
  },
  drop(waiting=false) {
    const survey=this.dropSurvey(false,waiting);
    if (!survey) return;
    if (typeof survey==='string') {
      this.adviceUntil=S.simT+20;
      // The standing card follows the halyard all the way down.
      if (survey!==campText('anchorFurlSail')) toast(survey);
      return;
    }
    this.adviceUntil=0;
    PassagePilot.stop(); PassagePilot.departureHeading=null;
    resetInput();
    VoyageLog.update(true);
    this.point=survey;
    this.motion=survey.moorings ? null : {point:survey, started:S.simT, raising:false};
    Boat.area=0;
    if (!survey.moorings) this.play(false);
    this.sync();
    this.save();
    localizedToast(campText(survey.moorings ? 'mooringTied' : 'anchorDown'),byId('anchor-watch').lang);
  },
  raise(quiet=false) {
    if (quiet) this.motion=null;
    if (!this.point) return;
    if (CampShore.active) CampShore.returnToBoat();
    if (!quiet) {
      const dx=Globe.dx(Weather.absX()-this.point.x)+this.bow*Math.sin(Boat.heading);
      const dz=Weather.absZ()-this.point.z+this.bow*Math.cos(Boat.heading);
      this.motion={point:this.point, started:S.simT, raising:true, reach:Math.hypot(dx,dz)};
    }
    VoyageLog.update(true);
    // The canvas never stays behind: it comes back aboard with the captain.
    if (CampLife.pitched) CampLife.strike();
    this.point=null;
    if (!quiet) {
      resetInput();
      if (!this.motion.point.moorings) this.play(true);
      const assisted=Boat.autoTrim && Boat.awa<noGoAngle(Boat.ship) && ['standard','casual'].includes(HelmAssist.preset());
      this.motion.boxing=assisted;
      localizedToast(campText(this.motion.point.moorings ? 'mooringCast' : assisted?'anchorRaisedHeadwind':'anchorRaised'),byId('anchor-watch').lang);
    }
    this.sync();
    this.save();
  },
  advanceNight,
  async rest() {
    const point=this.point;
    if (!point || !VoyageSurvival.canAct || modalPaused(PassagePilot.target)) return;
    if (this.exposed(point)) { localizedToast(campText('anchorRestExposed'),byId('anchor-watch').lang); return; }
    const ashore=CampShore.active;
    if (ashore && !CampShore.place.canRest()) return;
    // Ashore the captain has already lain down to it.
    if (!ashore) {
      const dialog=byId('decision');
      dialog.lang=byId('anchor-watch').lang;
      const confirmed=await confirmAction(campText('anchorRest'),campText('anchorRestConfirm'),campText('restButton'));
      dialog.removeAttribute('lang');
      if (!confirmed) return;
    }
    if (ashore!==CampShore.active) return;
    if (point!==this.point || !VoyageSurvival.canAct || this.exposed(point)) return;
    VoyageLog.update(true);
    const dawn=6.1;
    const hours=(dawn-Weather.hour+24)%24;
    const finish=()=>this.wake(dawn,hours);
    if (ashore) restAshore(hours,finish);
    else finish();
  },
  wake(dawn,hours) {
    const before=Tide.level;
    S.wt+=60*hours;
    Boat.y+=Tide.level-before;
    Weather.hour=dawn; Weather.hourTgt=null; Weather.lastSolarX=Weather.absX();
    Weather.sampleNatural(); Weather.advancePreview(0);
    Object.assign(Weather.cur,Weather.compute(Weather.F));
    this.refreshDawnSky();
    CampLife.rest(hours);
    if (CampShore.place.keeper) CampShore.place.fireside?.rest(hours);
    if (CampShore.active) CampShore.place.wake?.();
    VoyageLog.update(true);
    this.save();
    localizedToast(campText('anchorDawn'),byId('anchor-watch').lang);
  },
  get weighing() {
    return this.motion?.raising && S.simT-this.motion.started<(this.motion.point.moorings ? bearOffTime : windlassTime);
  },
  restrain(boat,dt,fx,fz) {
    const bow=this.bow, point=this.point || this.motion.point;
    if (point.moorings) { this.holdBetween(boat,point,dt,fx,fz); return; }
    // While weighing, take in slack at the roller until the stock lifts.
    // Only a taut rode can draw the bow, and only towards the real anchor.
    const reach=this.point ? point.radius-bow : Math.max(0,this.motion.reach-(S.simT-this.motion.started)*.6);
    // Survey radius is measured to the hull centre; the line takes hold at the bow.
    holdAnchorRode(boat,bow,reach,Globe.dx(Weather.absX()-point.x),Weather.absZ()-point.z,fx,fz,dt);
  },
  holdBetween(boat,point,dt,fx,fz) {
    const x=Weather.absX(), z=Weather.absZ(), {moorings}=point;
    if (!this.point) {
      // Let go: the crew poles the boat off to seaward, bow first, until the posts are well clear of her side.
      const [ox,oz]=moorings.seaward, out=Globe.dx(x-moorings.x)*ox+(z-moorings.z)*oz;
      const push=(1-smooth(4,8,out))*-Math.expm1(-dt*1.2), ahead=fx*ox+fz*oz, abeam=fz*ox-fx*oz;
      boat.u+=(.75*ahead-boat.u)*push*Math.abs(ahead); boat.v+=(.75*abeam-boat.v)*push;
      boat.yawRate+=(.10*Math.sign(abeam)*(1-smooth(.4,.7,ahead))-boat.yawRate)*push;
      return;
    }
    point.hauled+=haulPace*dt;
    for (const {end,bow,length,paid} of point.lines)
      holdAnchorRode(boat,bow,Math.max(length,paid-point.hauled),Globe.dx(x-end.x),z-end.z,fx,fz,dt);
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
  checkpoint() {
    const {x,z,moorings}=this.point, {keeper,fireside}=CampShore.place;
    return {x,z,...moorings && {moorings:true},cargoKg:Freight.cargoKg,camp:CampLife.checkpoint(),
      ...keeper && fireside?.fire && {hearth:{tower:keeper.tower.sea,...fireside.checkpoint()}}};
  },
  save() {
    if (Ledger.restarting || (this.point && Activity.survival!=='aboard')) return;
    try {
      const state={...history.state}, point=this.point;
      if (point && Boat.area<=.08 && this.contains(point,Weather.absX(),Weather.absZ())) {
        state.loneSailAnchorage={...this.checkpoint(),position:voyageCheckpoint()};
      } else {
        // An excursion beyond the swing circle cannot be restored. Retain the
        // last usable position for this berth until the crew weighs anchor.
        const previous=state.loneSailAnchorage;
        if (point && previous?.x===point.x && previous.z===point.z && previous.position?.ship===Boat.ship.id) return true;
        // Weighing a resumed anchor must also clear a ledger-only berth.
        if (!state.loneSailAnchorage && !Ledger.state.navigation.position?.anchorage) return;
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
  // A continuation has no browser history entry. Recheck the same berth
  // against the hull, loaded draft and swing circle on both restore paths. The tide has moved on since
  // the anchor went down and cannot take the berth away.
  recover(saved,position,ship) {
    if (!position || position.area>.08 || ![saved.x,saved.z,saved.cargoKg].every(Number.isFinite) || saved.cargoKg<0) return null;
    const point={x:Globe.xNear(saved.x,DEPARTURE.x),z:saved.z};
    const relight=()=>{ if (saved.hearth) CampShore.hearthOf(saved.hearth.tower)?.restore(saved.hearth,position.waveTime); };
    if (saved.moorings) {
      const posts=keepersTowers.find(({posts})=>posts?.range(point.x,point.z)<1)?.posts;
      const tied=posts && this.tieTo(posts,posts.lines(position.heading,.38*ship.length).map(line=>({...line,paid:0})));
      if (!tied || !this.contains(tied,position.x,position.z)) return null;
      relight();
      return tied;
    }
    const survey=this.survey(point,ship,Math.max(saved.cargoKg,Freight.cargoKg),position,highestTide);
    if (typeof survey==='string' || !this.contains(survey,position.x,position.z)) return null;
    CampLife.restore(saved.camp,position.waveTime); relight();
    return survey;
  },
  read() {
    try {
      const saved=history.state?.loneSailAnchorage;
      if (!saved) return null;
      const position=saved.position && readGraphicsVoyage(saved.position);
      const ship=position && FLEET.find(s=>s.id===position.ship);
      const point=this.recover(saved,position,ship);
      if (point) return {position,point,ship};
      this.save();
      return null;
    } catch { return null; }
  },
  // Each line sags by what is slack in it, from the rail to the ring on its post.
  drawLines(P,point) {
    const tackle=this.tackle ??= anchorTackle(), hull=hullData(Boat.ship), parts=7;
    for (const {end,bow,length,paid} of point.lines) {
      const ring=[Globe.dx(end.x-Waves.originX),1.55,end.z-Waves.originZ], side=Math.sign(M4.xform(Boat.inv,ring)[0]) || 1;
      const rail=M4.xform(Boat.model,[side*(Boat.ship.hullOffset+hull.halfBeam(bow)-.06),hull.deck(bow)+.12,bow]);
      const span=Math.hypot(...ring.map((v,i)=>v-rail[i])), slack=Math.max(0,Math.max(length,paid-point.hauled)-span);
      const sag=.12+Math.min(1.1,.5*Math.sqrt(span*slack)), at=t=>mix3(rail,ring,t).map((v,i)=>i===1 ? v-4*sag*t*(1-t) : v);
      for (let i=0;i<parts;i++) chainSpan(P,tackle.line,at(i/parts),at((i+1)/parts));
    }
  },
  draw(P) {
    const active=this.motion;
    const elapsed=active ? S.simT-active.started : Infinity;
    if (!this.point && elapsed>windlassTime) return;
    const point=this.point || active.point;
    if (point.moorings) { if (this.point) this.drawLines(P,point); return; }
    const amount=elapsed>windlassTime?1: active.raising ? 1-smooth(0,windlassTime,elapsed) : smooth(0,windlassTime,elapsed);
    const bow=this.bow, ship=Boat.ship, hull=hullData(ship);
    const start=M4.xform(Boat.model,[0,hull.deck(bow)+.03,bow]);
    const bed=[start[0]+Globe.dx(point.x-Waves.originX-start[0]),-point.depth,point.z-Waves.originZ];
    // A portable roller straddles the rail on the outer hull. The survey
    // and holding circle still start at the original centreline station.
    const rim=ship.hullOffset ? hull.canoeRim(bow) : hull.deck(bow)+(ship.coaming ?? .25*ship.depth);
    const out=ship.hullOffset+hull.halfBeam(bow)+.36;
    const roller=M4.mul(Boat.model,M4.trs([out,rim+.07,bow],0,0,0));
    const lead=M4.xform(roller,[0,0,0]);
    const tackle=this.tackle ??= anchorTackle();
    setU(P,'uModel',roller); draw(P,tackle.roller,State.opaque);

    // Pay out vertically until the stock clears the keel. On the bottom
    // the shank tips over, pivoting about the eye rather than sinking.
    const eyeY=lerp(lead[1]-.14,bed[1],amount);
    const swing=smooth(-.3*ship.depth,-point.depth,eyeY);
    const eye=mix3(lead,bed,swing);
    eye[1]=eyeY;
    const axis=mix3(lead,start,swing);
    const join=mix3(axis,eye,splice);
    const elbow=[lead[0],Math.max(lerp(join[1],lead[1],.1),Tide.level-.72*ship.depth),lead[2]];
    chainSpan(P,tackle.links,lead,elbow,true);
    chainSpan(P,tackle.chain,elbow,join);
    // Retain the resting model matrix on the submerged portion of the rode.
    chainSpan(P,tackle.tail,axis,eye);
    if (elapsed<windlassTime) {
      const pitch=-Math.acos(clamp((eyeY-bed[1])/.61,0,1));
      setU(P,'uModel',M4.trs(eye,Boat.heading,pitch,0));
      draw(P,tackle.iron,State.opaque);
    }
  }
};

export { Anchorage };
