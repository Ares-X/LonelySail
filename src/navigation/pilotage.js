import { harbourAt } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { Boat, noGoAngle } from '../vessels/boat-state.js';
import { Globe, chartLeg, homeBayBerth } from '../world/geography.js';
import { byId, setReadout, setReadoutAttribute, toast } from '../ui/dom.js';
import { TAU, angWrap, clamp, smooth, radiansPerDegree, bearingDeg } from '../core/math.js';
import { SeaRisk, Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { Cam } from '../voyage/camera.js';
import { HomeBay } from '../voyage/home-bay.js';
import { Chart, helmRoom, passageRoom } from './chart.js';
import { navigationText, passageRateText } from './text.js';
import { chartedPlaceName } from '../i18n/world-places.js';
import { t } from '../i18n/language.js';
import { FogWater } from '../harbour/fog-water.js';
import { TempleView } from '../voyage/temple-view.js';
import { input, keyHelm, keyHalyard } from '../input/helm.js';
import { readLocalJSON, writeLocal } from '../storage/keys.js';
import { Fishing } from '../fishing/angling.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S } from '../voyage/state.js';
import { voyageChartPanel } from '../ui/voyage-pause.js';
import { trialBuoys } from '../render/passes/surface-objects.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';

import { Anchorage } from '../voyage/anchorage.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { Archaeology, setSail, ShoreSalvage, UI, resetVoyageClock } from '../voyage/aboard.js';

const broadReach=119*radiansPerDegree;

// The square courses need the wind abaft the beam. On the other rigs keep the
// original outbound reach, just to windward of the beam.
function departureReach(wind,squareRig=false) {
  return squareRig ? wind-Math.PI+broadReach : wind-Math.PI/2-.07;
}

function departureCourses(wind,heading) {
  const reach=departureReach(wind,Boat.ship.squareRig);
  return [reach,2*wind-reach].sort((a,b)=>Math.abs(angWrap(a-heading))-Math.abs(angWrap(b-heading)));
}

// Aiming at the centre can leave the bow pointed straight at the pier
// when the pilot hands back. Sound the whole run through the arrival circle,
// allowing for the hull and a little drift on either side of the track.
function berthRun(x,z,port,range,heading,wind,reach) {
  const room=Boat.ship.beam+2*Boat.ship.hullOffset;
  const run=range+port.radius+Boat.ship.length;
  for (const offset of [0,.5,-.5,.75,-.75]) {
    const course=heading+Math.asin(offset*port.radius/range);
    const end={x:x+run*Math.sin(course),z:z+run*Math.cos(course)};
    if (Math.abs(angWrap(course-wind))>=reach && Globe.clearLeg(x,z,end.x,end.z,room)) return end;
  }
  return null;
}

// The trial is laid in surveyed water around the boat; its marks stay put as wind shifts.
const SailTrial = {
  get phase() { return Activity.trial; }, set phase(value) { Activity.trial=value; },
  gates:[], index:0, splits:[], elapsed:0, previous:null, missed:false, range:0, bearing:0, vmg:0,
  get currentGate() { return this.phase==='sailing' ? this.gates[this.index] : null; },
  lay(x,z,ship,wx,wz) {
    const upX=-wx, upZ=-wz, crossX=wz, crossZ=-wx;
    const firstSide=Math.sin(Boat.heading)*crossX+Math.cos(Boat.heading)*crossZ>=0 ? 1 : -1;
    const reach=34+.55*ship.length, beat=43+.70*ship.length, run=1.26*beat;
    // Leave the square-riggers room for leeway on the windward leg.
    const close=(ship.squareRig?66:55)*radiansPerDegree;
    const half=6.5+.56*ship.length;
    for (const side of [firstSide,-firstSide]) {
      const cx=crossX*side, cz=crossZ*side;
      const point=(across,up)=>({x:x+cx*across+upX*up,z:z+cz*across+upZ*up});
      const windward=reach+beat*Math.sin(close), high=beat*Math.cos(close);
      const finish=point(windward+run*Math.sin(broadReach),high+run*Math.cos(broadReach));
      const legs=[point(reach,0),point(windward,high),finish], gates=[];
      let from={x,z};
      for (const to of legs) {
        const vx=to.x-from.x, vz=to.z-from.z, length=Math.hypot(vx,vz), dx=vx/length, dz=vz/length;
        // Sound the swept corridor with rounded ends. The finishing boat
        // needs room to run out beyond the line, as well as room on both tacks.
        const room=Math.max(half+5,2*ship.length), strips=Math.ceil(2*room/passageRoom);
        let clear=true;
        for (let i=0;i<=strips;i++) {
          const across=-room+2*room*i/strips, end=Math.sqrt(Math.max(0,room*room-across*across));
          const ox=dz*across, oz=-dx*across;
          if (!Globe.clearLeg(from.x+ox-dx*end,from.z+oz-dz*end,to.x+ox+dx*end,to.z+oz+dz*end)) {
            clear=false; break;
          }
        }
        if (!clear) break;
        gates.push({...to,dx,dz,half}); from=to;
      }
      if (gates.length===legs.length) return gates;
    }
    return null;
  },
  start() {
    if (this.phase==='sailing') return navigationText('trialAlreadyUnderway');
    if (HomeBay.held) return navigationText('trialCastOffFirst');
    if (Anchorage.point) return navigationText('trialWeighAnchor');
    if (Fishing.phase!=='off') return navigationText('trialStowRod');
    if (TempleView.active) return navigationText('trialSurfaceRequired');
    const x=Weather.absX(), z=Weather.absZ(), ship=Boat.ship;
    const wind=Math.hypot(...Boat.tw);
    if (wind<2) return navigationText('trialLightWind');
    const wx=Boat.tw[0]/wind, wz=Boat.tw[1]/wind;
    // The previous run is a reference only when hull, leg geometry and
    // starting breeze match. Returning to the old start also reuses its marks.
    const comparable=this.phase==='finished' && this.ship===ship &&
      this.windX*wx+this.windZ*wz>Math.cos(15*radiansPerDegree) && Math.abs(wind-this.wind)<.20*this.wind;
    const reuse=comparable && Math.hypot(Globe.dx(x-this.startX),z-this.startZ)<this.gates[0].half;
    const gates=reuse?this.gates:this.lay(x,z,ship,wx,wz);
    if (!gates) return navigationText('trialOpenWater');
    trialBuoys.prepare();
    if (!reuse) {this.startX=x; this.startZ=z;}
    this.windX=wx; this.windZ=wz; this.wind=wind;
    this.previous=comparable ? {elapsed:this.elapsed,splits:this.splits.slice()} : null;
    this.phase='sailing'; this.ship=ship; this.gates=gates; this.index=0;
    this.elapsed=0; this.splits=[]; this.lastCross=0; this.missed=false;
    this.track=[[x,z]]; this.trackSpacing=Math.max(1.5,.12*ship.length);
    this.lastX=x; this.lastZ=z; this.readMark(x,z);
    return '';
  },
  stop() {
    this.phase='idle'; this.gates=[]; this.index=0; this.splits=[]; this.elapsed=0; this.previous=null;
    this.range=0; this.bearing=0; this.vmg=0; this.missed=false;
  },
  plotFix(x,z) {
    const last=this.track.at(-1);
    if (Math.hypot(Globe.dx(x-last[0]),z-last[1])<this.trackSpacing) return;
    this.track.push([x,z]);
    // Keep long detours on the same chart without growing the log indefinitely.
    if (this.track.length>=129) {
      this.track=this.track.filter((_,i)=>i%2===0);
      this.trackSpacing*=2;
    }
  },
  readMark(x,z) {
    const gate=this.currentGate, dx=Globe.dx(gate.x-x), dz=gate.z-z;
    this.range=Math.hypot(dx,dz); this.bearing=bearingDeg(Math.atan2(-dx,dz));
    const s=Math.sin(Boat.heading), c=Math.cos(Boat.heading);
    this.vmg=this.range>0 ? ((s*Boat.u+c*Boat.v)*dx+(c*Boat.u-s*Boat.v)*dz)/this.range : 0;
  },
  update(dt) {
    if (this.phase!=='sailing') return;
    const x=Weather.absX(), z=Weather.absZ();
    const mx=Globe.dx(x-this.lastX), mz=z-this.lastZ;
    let cursor=0;
    while (this.currentGate) {
      const g=this.currentGate;
      const ax=Globe.dx(this.lastX-g.x), az=this.lastZ-g.z;
      const side=ax*g.dx+az*g.dz, travel=mx*g.dx+mz*g.dz;
      // Sweep the actual sailed segment through the finite line between the
      // two marks. Approaching from its back or passing outside is a miss.
      if (side+cursor*travel>=0 || side+travel<0 || travel<=0) {
        this.missed=side+travel>=0; break;
      }
      const t=-side/travel, across=(ax+t*mx)*g.dz-(az+t*mz)*g.dx;
      if (Math.abs(across)>g.half) {this.missed=true;break;}
      const time=this.elapsed+dt*t;
      this.splits.push(time-this.lastCross); this.lastCross=time; this.index++;
      this.missed=false; cursor=t;
      if (this.index===this.gates.length) {
        this.phase='finished'; this.elapsed=time; this.range=0; this.vmg=0;
        this.lastX+=t*mx; this.lastZ+=t*mz; this.finishHeading=Boat.heading;
        return;
      }
    }
    this.elapsed+=dt; this.lastX=x; this.lastZ=z; this.plotFix(x,z); this.readMark(x,z);
  }
};

// The pilot commands the same rudder, sheet and halyards as the helmsman.
const PassagePilot = {
  target:null, rate:8, routeRate:1, nextFix:0, nextTack:0, heading:0, steadyCourse:null, turningOut:false,
  get effectiveRate() { return VoyageSurvival.stormWatch ? 1 : this.routeRate; },
  // A scripted departure and an optional tiller hold share one steered course.
  // Both yield to hand steering, but preferences only govern the player's hold.
  get departureHeading() { return this.steadyCourse?.heading ?? null; },
  set departureHeading(heading) {
    this.steadyCourse = heading === null ? null : { heading, source: 'departure' };
  },
  init() {
    this.button=byId('passage-start'); this.picker=byId('passage-rate');
    this.helm=byId('passage-helm');
    this.helm.onclick=()=>this.stop(navigationText('pilotRetookHelm'));
    for(const rate of [1,8,24]) this.picker.add(new Option(passageRateText(rate),String(rate)));
    this.picker.value=String(this.rate);
    this.picker.onchange=()=>{this.rate=Number(this.picker.value); this.nextFix=0;};
    this.button.onclick=()=>this.target ? this.stop(navigationText('pilotEnded')) : this.start();
    byId('chart').addEventListener('click',()=>this.sync());
  },
  rateSeconds:0, rateAdvance:0, measuredRate:null,
  measureRate(elapsed, advanced) {
    this.rateSeconds+=elapsed;
    this.rateAdvance+=advanced;
    if (this.rateSeconds>=.5) {
      this.measuredRate=this.rateAdvance/this.rateSeconds;
      this.rateSeconds=this.rateAdvance=0;
    }
  },
  pushOut() {
    input.spill=true; input.sail=-1; input.offing=this.heading;
  },
  sync(p=Chart.pilotage()) {
    if(this.target && Chart.target!==this.target) {this.stop(navigationText('pilotMarkChanged'));return;}
    this.picker.toggleAttribute('hidden',!Chart.target); this.button.toggleAttribute('hidden',!Chart.target);
    const available=p.mode==='direct' || p.mode==='tack';
    // Manual sailing pauses while the chart is open. Show why the helm
    // is needed here, where the skipper can see it before closing the chart.
    const hold=Anchorage.point?'pilotWeighAnchor':HomeBay.held?'pilotUnmoor':
      VoyageSurvival.danger>0?'pilotAfterCrest':VoyageSurvival.forcedPace?'pilotByHand':null;
    const label=this.target?'pilotStop':hold || 'pilotFollow';
    this.button.toggleAttribute('disabled', !this.target && (!available || !!hold));
    setReadoutAttribute(this.button,'data-navigation-text',label);
    setReadout(this.button,navigationText(label));
    this.helm.toggleAttribute('hidden',!this.target);
    if(this.target) {
      const maximum=this.measuredRate==null;
      const rate=maximum ? this.effectiveRate : this.measuredRate.toFixed(1).replace(/\.0$/,'');
      const pace=navigationText(maximum?'pilotPaceMaximum':'pilotPaceMeasured',{rate});
      setReadoutAttribute(this.helm,'lang',document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en');
      setReadout(this.helm,navigationText('pilotHelmSailing',{pace}));
    }
    return available;
  },
  start(p=Chart.pilotage()) {
    if (HomeBay.held) {toast(navigationText('pilotUnmoorFirst'));return;}
    if (Anchorage.point) { toast(navigationText('pilotWeighFirst')); return; }
    if (VoyageSurvival.forcedPace) {
      toast(VoyageSurvival.danger>0 ? t('voyage-warning','takeHelm') : navigationText('pilotByHand'));
      return;
    }
    if (this.target) {
      if (this.target===Chart.target) return;
      // The escort advances its chart mark while this same watch is at the helm.
      // Keep the original camera and trim until the player actually takes over.
      if (!Chart.target || Boat.ship!==this.ship) {this.stop();return;}
      this.target=Chart.target;
      this.nextFix=this.nextTack=0; this.stall=this.approachWatch=this.towWatch=this.tackWatch=null;
      this.departureTack=p.tack;
      this.entered=p.nav.inside; 
      if (!this.sync(p)) this.stop(navigationText('pilotPathGone'));
      return;
    }
    if(!Chart.target || !this.sync(p)){
      toast(p.mode==='arrived'?navigationText('pilotAlreadyNear'):navigationText('pilotNoSafeCourse'));
      return;
    }
    if(Fishing.phase!=='off' || TempleView.active) {toast(navigationText('pilotSurfaceFirst'));return;}
    SailTrial.stop();
    // Warp the bow around before letting the last line go. Keep the hull
    // at the departure point while it turns to face the surveyed fairway.
    const berth=harbourAt();
    const castOffFromNet=Chart.target.kind==='sounding' && FogVoyage.live?.stage==='escort' &&
      FogVoyage.live.leg===0 && FogVoyage.range(FogWater.meet)<59 && !FogVoyage.live.castOff;
    if (!p.offing && ((berth && berth!==Chart.target && p.aim!=null) || castOffFromNet)) {
      if (castOffFromNet) FogVoyage.live.castOff=true;
      const turn=angWrap(-p.aim*radiansPerDegree-Boat.heading);
      if (!castOffFromNet && Math.abs(turn)>.08) {
        this.warp={bearing:p.aim,start:Boat.heading,turn,elapsed:0,duration:.55+1.45*Math.abs(turn)};
      } else Boat.castOff(p.aim);
    }
    // The chart was pausing the voyage until this handover to the pilot.
    if (voyageChartPanel().open) resetVoyageClock();
    this.cruiseSpeed=Math.max(1,Boat.u);
    this.target=Chart.target; this.ship=Boat.ship; this.savedTrim=Boat.autoTrim;
    const mail=OffshoreMail.live, relay=MailRelay.live;
    const returningCrew=mail && mail.stage!=='search' && Chart.target===OffshoreMail.mark;
    const returningBag=relay?.phase==='back' && Chart.target.id===MailRelay.letter(relay)[0];
    this.helmBias=0;this.headway=Boat.u-Boat.streamAhead(); this.slip=Boat.v-Boat.streamAcross();
    this.stall=this.approachWatch=this.towWatch=this.tackWatch=null;
    this.departureTack=p.tack;
    this.nextFix=this.nextTack=0; this.routeRate=this.warp?1:this.rate; this.entered=p.nav.inside; 
    Boat.autoTrim=true; Cam.enterPassage(this.warp);
    UI.leaveChart(); setSail();
    // Honour a hand reef while it gives steerage. A low hoist inherited
    // from boarding or a previous squall must not strand a new passage.
    this.sail=this.departureCanvas ?? (Boat.area>.12 ? Boat.area : 1);
    this.noWaySince=null;
    this.departureCanvas=null;
    // Shake out the boarding reef when setting course for the receiving quay.
    if (mail?.stage==='tow' && Chart.target.kind==='harbour') this.sail=.82;
    else if (Chart.target.kind==='harbour' && (returningCrew || returningBag)) this.sail=.95;
    this.sync();
    toast(navigationText('pilotStartedSailing',{destination:chartedPlaceName(this.target)}));
  },
  stop(reason) {
    if(!this.target) return;
    this.rateSeconds=this.rateAdvance=0; this.measuredRate=null;
    this.offing=false; this.turningOut=false; this.galeAhead=false; this.warp=null;
    this.berthRun=null; this.target=null; this.routeRate=1; Boat.autoTrim=this.savedTrim; Cam.leavePassage();
    this.sync(); if (reason) toast(reason);
  },
  steer(dt) {
    input.warpRate=null;
    // The helmsman trims the tiller on the departure reach. Manual helm input
    // releases it for the rest of the voyage, including taps between frames.
    if(this.departureHeading!==null){
      // A tiller key already down when the voyage opens, or held without its key event,
      // hands the boat over as well.
      if(this.target || SailTrial.phase==='sailing' || keyHelm.pressedSide() ||
         Fishing.phase!=='off' || TempleView.active || Boat.ground>0) this.departureHeading=null;
      else {
        const error=angWrap(this.departureHeading-Boat.heading);
        if (this.turningOut) this.turningOut=Math.abs(error)>.12;
        // A held tiller must cancel weather helm on either tack. Use the same
        // rudder limit, but respond to smaller course errors than on departure.
        const correction=2.8*error-2.4*Boat.yawRate;
        input.steer=clamp(this.steadyCourse.source==='helm-hold'?2*correction:correction,-.55,.55);
      }
    }
    if(!this.target) return;
    if(input.steer || input.sheet || input.sail || Fishing.phase!=='off' || TempleView.active ||
       Chart.target!==this.target || Boat.ship!==this.ship) {this.stop(navigationText('pilotManualControl'));return;}
    if (this.warp) {
      const w=this.warp;
      if(w.elapsed<w.duration && dt>0) {
        w.elapsed=Math.min(w.duration,w.elapsed+dt);
        const fraction=smooth(0,w.duration,w.elapsed);
        input.warpRate=angWrap(w.start+w.turn*fraction-Boat.heading)/dt;
        Cam.yawOff=w.view*(1-fraction);
        return;
      }
      if (dt<=0)return;
      Boat.castOff(w.bearing);
      this.warp=null;
    }
    this.cruiseSpeed+=(Math.hypot(Boat.u,Boat.v)-this.cruiseSpeed)*-Math.expm1(-dt/30);
    const towing=OffshoreMail.towing;
    const stallWatch=12;
    const squarePassage=Boat.ship.squareRig && !towing;
    const catamaranPassage=Boat.ship.id==='catamaran' && !towing;
    this.nextFix-=dt;
    if(this.nextFix<=0) {
      this.finalRun=null; this.bayTurn=false;
      this.nextFix=.65;
      let p=Chart.pilotage();
      const clearOfBank=this.offing && !p.offing;
      this.offing=p.offing;
      if (p.offing) {
        this.heading=-p.aim*radiansPerDegree;
        this.routeRate=1;
        this.pushOut(); return;
      }
      if(p.mode==='arrived') {
        // Lower through the ordinary halyard so W can override.
        if (this.target.kind==='harbour' || Chart.stopAtMark ||
           this.target===Archaeology.sites[0]) keyHalyard.target=0;
        this.stop(Freight.current()?.destination===this.target.id ? '' : navigationText('pilotArrivedAt',{destination:chartedPlaceName(this.target)}));
        return;
      }
      if(!this.entered && p.nav?.inside) {
        this.entered=true; toast(navigationText('pilotEnteringArea',{destination:chartedPlaceName(this.target)}));
      }
      if(p.aim==null) {this.stop(navigationText('pilotPathGone'));return;}
      const x=Weather.absX(), z=Weather.absZ(), speed=Math.hypot(Boat.u,Boat.v);
      if (towing && this.target.kind==='harbour') {
        // A beat can take us away from the quay. Compare both fixes to the
        // same current turn so a new layline alone never buys another three minutes.
        const watch=this.towWatch, leg=p.turn || chartLeg(x,z,p.end.x,p.end.z);
        if (!watch || leg.range<chartLeg(watch.x,watch.z,leg.x,leg.z).range-Boat.ship.length) {
          this.towWatch={x,z,since:S.simT};
        } else if (S.simT-watch.since>=180) {
          const port=angWrap((p.heading-p.windFrom)*radiansPerDegree)>=0;
          const side=navigationText(port?'pilotSidePort':'pilotSideStarboard');
          const helm=navigationText(port?'pilotHelmPort':'pilotHelmStarboard');
          this.stop(navigationText('pilotTowNoAdvance',{side,helm}));
          return;
        }
      }
      if (Chart.approachFromSea && this.target.kind==='harbour') {
        // A fairway can lead past the quay to its gate; measure what remains of the route.
        const range=p.nav.range, watch=this.approachWatch;
        if ((!watch && range<1100) || (watch && range<watch.range-90)) {
          this.approachWatch={range,distance:S.dist};
        } else if (watch && S.dist-watch.distance>2400 && !document.querySelector('dialog[open]:not(#chart)')) {
          this.stop(); // Keep the selected quay and hand its chart back to the skipper.
          if (!byId('chart').open) UI.togglePanel('chart');
          byId('chart-marginalia').open=true;
          byId('chart-note').textContent=navigationText('pilotHarbourSouthNote');
          byId('southern-approach').focus({preventScroll:true}); return;
        }
      }
      const alternate=p.tack==='port'?'starboard':'port';
      const canTack=p.mode==='tack' && S.simT>=this.nextTack;
      // Compare VMG toward the next safe mark at equal close-hauled speed.
      // A tack in light air can cost 90 s of headway. At a gain of 0.6 boat
      // speeds it takes 150 s to pay back. Leave the short harbour legs alone
      // even in a lull (allow for 3 m/s when the breeze returns).
      const vmg=side=>Math.cos((p[side]-p.nav.bearing)*radiansPerDegree);
      // A planned opening leg may already take us away from the mark.
      // Only a new disadvantage is a header worth reversing that plan for.
      const losing=p.mode==='tack' && !p.options.crossing && vmg(alternate)-vmg(p.tack)>=.6;
      if (!losing || this.departureTack!==p.tack) this.departureTack=null;
      // A loaded tow can creep away for many minutes on its opening leg.
      // When a safe tack makes headway, compare the cost with actual tow speed.
      const receding=losing && vmg(p.tack)<0 && vmg(alternate)>0;
      const towHeader=towing && receding;
      // Reject a losing opening tack or abandon one stalled astern.
      // Once underway, the mark normally slips abaft the beam on a
      // long beat. Wearing there would cut short a good layline.
      const wear=squarePassage && receding && (this.departureTack || this.stall?.side);
      const shortLeg=towHeader ? Math.max(Boat.ship.length*2,this.cruiseSpeed*180) : Math.max(450,speed*150);
      if (!canTack || !losing || (!wear && !towHeader && (this.departureTack || towing || squarePassage)) ||
          !p.options[alternate] || p.turn.range<shortLeg) {
        this.tackWatch=null;
      } else if (this.tackWatch?.mark!==p.options.next || this.tackWatch.side!==alternate) {
        this.tackWatch={mark:p.options.next,side:alternate,since:S.simT};
      }
      // Hold the advantage through the same 12 s look-ahead used for a planned turn.
      // Do not start turning outside a small anchorage's entire arrival
      // circle. A short final beat needs enough way to cross the wind.
      const docking=Chart.offBeach(this.target);
      // In the home roadstead lay the near edge, not the centre. Project
      // the upwind radius onto the tack before committing to the turn.
      this.bayTurn=this.target===homeBayBerth && !towing && !squarePassage &&
        p.mode==='tack' && p.points.length===1 && p.directRange<450;
      const edge=this.bayTurn ? this.target.radius/Math.cos(p.helmReach) : 0;
      // A square-rigger boxes through the wind in harbour. Starting that
      // short turn a full wear early can leave her circling outside the berth.
      this.harbourTack=squarePassage && this.target.kind==='harbour' && p.directRange<Boat.ship.length*30;
      const turnLead=docking || this.harbourTack ? Math.max(9,Boat.ship.length,speed*5) : Math.max(22,Boat.ship.length*2,speed*12)+edge;
      // Once abeam of the turning station, cross-track leeway should not
      // send the helm back in pursuit of a patch of water now astern.
      const course=canTack && p.options[p.tack].course;
      const rounded=canTack && p.turn.range*Math.cos(p.turn.bearing*radiansPerDegree-course)<turnLead;
      if(canTack && (rounded ||
          (this.tackWatch && S.simT-this.tackWatch.since>=12))) {
        // A short beat clears a bank in two legs. Keep its surveyed endpoint
        // after rounding the turn instead of laying a new beat to the distant quay.
        if (p.options.crossing) {
          p.options.rounded=true;
          p.options.inbound=p.options[p.tack].approach;
        }
        if (rounded && p.options[p.tack].short) Chart.passage.points.unshift(p.end);
        Chart.firstTack=alternate; this.nextTack=S.simT+25; p=Chart.pilotage();
      }
      this.crossing=p.crossing;this.heading=-p.aim*radiansPerDegree; this.helmReach=p.helmReach;
      if (this.target.kind==='harbour' && !towing && p.mode==='direct' && p.points.length===1 &&
          p.directRange<3*this.target.radius && p.aim===p.nav.bearing) {
        // Keep the same exit point as the bow swings onto the chosen line.
        this.berthRun??=berthRun(x,z,this.target,p.directRange,this.heading,Math.atan2(-Boat.tw[0],-Boat.tw[1]),this.helmReach);
        if (this.berthRun) this.heading=-chartLeg(x,z,this.berthRun.x,this.berthRun.z).bearing*radiansPerDegree;
      } else this.berthRun=null;
      if(clearOfBank) this.turningOut=true;
      // Check the actual drift direction as well as the drawn route: a hull takes
      // time to answer the helm, and can make sternway during a change of tack.
      const track=Boat.heading+Math.atan2(Boat.v,Boat.u), dx=Math.sin(track), dz=Math.cos(track);
      const clearance=helmRoom(speed);
      const clear=distance=>Globe.clearLeg(x,z,x+dx*distance,z+dz*distance);
      if(Boat.ground>0 || !clear(clearance)) {
        if (!Boat.ground && Chart.clearBank(x,z)) {
          this.offing=true;
          this.heading=-chartLeg(x,z,Chart.offing.x,Chart.offing.z).bearing*radiansPerDegree;
          this.routeRate=1;
          this.pushOut();
        } else {
          keyHalyard.target=0;
          input.spill=true;
          this.stop(navigationText('pilotShallowHelm'));
        }
        return;
      }
      // A shoal beyond the layline is not on this leg. Looking through a
      // scheduled turn makes the pilot reverse every time the watch expires.
      const horizon=Math.max(200,speed*65);
      const lookAhead=p.turn && (docking || this.harbourTack || (squarePassage && Chart.approachFromSea))
        ? Math.min(p.turn.range,horizon) : horizon;
      if(p.mode==='tack' && !p.options.crossing && S.simT>=this.nextTack && !clear(lookAhead)){
        // During the cast-off turn the instantaneous drift can still point
        // through the pier. Never trade a clear reach for a shorter dead end.
        const course=a=>Globe.clearLeg(x,z,x-horizon*Math.sin(a*radiansPerDegree),z+horizon*Math.cos(a*radiansPerDegree));
        // Sternway can point at the bank the plotted tack leads away from.
        // Only try to recover with room for the turn and a helm margin at
        // each end. Keep checking the drift through the recovery watch.
        const backingClear=catamaranPassage && (Boat.backing || this.headway<-.1) &&
          clear(this.stall ? clearance+speed*stallWatch : 2*clearance+turnLead) && course(p.aim);
        if(!backingClear && p.options[alternate] && (this.target.kind!=='harbour' || !harbourAt() || !course(p.aim) || course(p[alternate]))){
          Chart.firstTack=alternate; p=Chart.pilotage(); this.heading=-p.aim*radiansPerDegree;
          this.nextTack=S.simT+65;
        }
      }
      // Read the same moving fronts as the sea chart. At 24x a squall
      // building two minutes down the track would be only five seconds away.
      this.galeAhead=SeaRisk.stormAhead(x,z,dx,dz,speed,p.nav.range);
      // Returning to real time alone leaves all the way on the hull. Ease
      // before the hook is in range. A bottle off an unrelated route is
      // only a sighting, and a tow must keep its line under control.
      const crate=ShoreSalvage.approachingCrate(), bottle=Archaeology.approachingBottle();
      this.pickup=!towing && (!!crate || (bottle && this.target===Archaeology.sites[0]));
      // Keep way on a beat until the last two hull lengths before the mark.
      this.finalRun=Chart.stopAtMark && !towing && p.points.length<=1 && (p.mode==='direct' || p.directRange<this.target.radius+2*Boat.ship.length)
        ? Math.max(0,p.directRange-this.target.radius) : null;
      this.routeRate=crate || bottle || p.nav.range<clearance*4 || !clear(clearance*4) ? 1 :
        this.galeAhead ? Math.min(8,this.rate) : this.rate;
    }
    if(this.offing) { this.pushOut(); return; }
    if (towing) {
      // Ease the working sail before a snatch parts the tow. The real sheet
      // takes time to unload; keep it eased until the strain has fallen.
      if (OffshoreMail.strain>.55 || (Boat.spill>.1 && OffshoreMail.strain>.35)) input.spill=true;
      if (OffshoreMail.strain>.72) this.routeRate=1;
    }
    const sternFlow=Boat.u-Boat.waterFlow[5], settle=-Math.expm1(-dt/3);
    this.headway+=(sternFlow-this.headway)*settle;
    this.slip+=(Boat.v-Boat.streamAcross()-this.slip)*settle;
    const wind=Math.atan2(-Boat.tw[0],-Boat.tw[1]);
    const current=angWrap(Boat.heading-wind);
    // Point up into a cross-current by the angle that keeps the track over the ground on the laid course.
    const across=Boat.stream[0]*Math.cos(this.heading)-Boat.stream[1]*Math.sin(this.heading);
    const crab=Math.asin(clamp(across/Math.max(1,Math.hypot(this.headway,this.slip)),-.7,.7));
    let target=angWrap(this.heading-crab-wind);
    // Bear away a few degrees to regain steerage before pinching into the wind.
    if(Math.abs(target)<this.helmReach) target=Math.sign(target || current || 1)*this.helmReach;
    if (this.bayTurn && Boat.aws<4 &&
        Math.abs(current)<this.helmReach && current*target<0) this.turningOut=true;
    if (this.turningOut) this.turningOut=Math.abs(angWrap(target-current))>.12;
    const drift=clamp(Math.atan2(this.slip,Math.max(.7,this.headway)),-.16,.16);
    let error=angWrap(target-current-drift);
    // In open water a square rig changes tack by wearing through the lee; a fore-and-aft rig tacks
    // through the wind, as the hand helm does. Wearing carries the hull a turning circle
    // to leeward, lost ground off a lee shore or when beating up to a harbour gate (#787).
    // With a tow the long turn can stall broadside as the sail and rudder balance.
    // Pick the side of the turn before applying leeway. Around a half-turn
    // the wrapped error changes sign and would reverse the rudder mid-wear.
    if(squarePassage) {
      // When both courses are close to the wind, box the bow through
      // it as on departure. Keep the blade answering through sternway.
      const throughWind=this.harbourTack && Math.abs(current)<Math.PI/2 && Math.abs(target)<Math.PI/2;
      if (throughWind && (current*target<0 || Math.abs(current)<noGoAngle(Boat.ship))) input.boxOff=true;
      else if (current*target<0) error=target-current+Math.sign(current)*TAU-drift;
      // A backed square sail can keep the ship going astern even on the
      // plotted layline. Pick a side once, box off as at anchor and fill
      // on a reach before trying to point up again. A gust crossing the
      // bow must not reverse the helm halfway through this turn.
      // Once the braced yards fill, ease the hard-over rudder. Waiting
      // for a beam reach can brake a heavy hull through an entire lull.
      if (input.boxOff || this.headway>.6 || Math.abs(current)>noGoAngle(Boat.ship)+.2) this.stall=null;
      else if (Boat.backing && this.headway<-.1) {
        this.stall??={since:S.simT};
        if (Math.abs(current)<.2 || S.simT-this.stall.since>=60) {
          this.stall.side??=Math.sign(Math.abs(current)>.2 ? current : target);
        }
      }
      if (this.stall?.side) {
        input.boxOff=true;
        error=this.stall.side*Math.PI/2-current;
      }
    }
    // A crab-claw sail that draws too early heads the catamaran up again. Wait
    // through an ordinary tack. If sternway persists, lower the sail and
    // keep it down until the bow falls off on the intended side.
    else if(!catamaranPassage || this.headway>=1) this.stall=null;
    else if(Boat.backing && this.headway<-.1 && Math.abs(current)<noGoAngle(Boat.ship)+.2) {
      this.stall??={since:S.simT};
      if(S.simT-this.stall.since>=stallWatch) this.stall.furl=true;
    }
    if(this.stall?.furl) {
      if(Math.sign(target)*current>=Math.PI/3) this.stall.furl=false;
      error=Math.sign(target)*Math.PI/2-current;
    }
    // Integrate the standing weather helm only on a settled course.
    if(!this.crossing || Math.abs(error)>.28 || sternFlow<.35) this.helmBias=0;
    else this.helmBias=clamp(this.helmBias+error*dt*.15,-.4,.4);
    input.steer=clamp(error*3.3+this.helmBias-Boat.yawRate*3.6,-1,1);
    // In heavy seas the apparent wind can drop in a trough. Keep a reef
    // in until the swell subsides instead of hoisting through a roll.
    const safeCanvas=Math.min(reefedArea(Boat.aws),1-.82*smooth(2.3,4.5,Waves.Hs));
    if (towing || this.stall?.furl || this.headway>.55 || safeCanvas<=this.sail+.1) this.noWaySince=null;
    else {
      this.noWaySince??=S.simT;
      if (S.simT-this.noWaySince>=stallWatch) this.sail=1;
    }
    // Keep steerage at a walking pace and hoist again as the crate passes.
    let keep=this.stall?.furl ? 0 : Math.min(this.sail,safeCanvas);
    // Short legs between the banks want room to turn, not way.
    if (this.target.kind==='harbour' && !towing &&
        chartLeg(Weather.absX(),Weather.absZ(),this.target.x,this.target.z).range<250) keep*=1-.7*smooth(2,3,Math.hypot(Boat.u,Boat.v));
    const trip=FogVoyage.live;
    if (this.target.id==='fog-sounding' && trip?.stage==='escort' && !trip.rest) {
      // Leave room to coast before the crew calls out at 55 metres.
      const lead=FogWater.escortLead(trip);
      keep*=1-smooth(20,45,lead);
      if (lead>=45) input.spill=true;
    }
    if (this.finalRun!==null) {
      // Allow time to lower the sail, then coast under drag. A longer hull
      // carries way farther. Ease back on if a lull stops us short.
      const speed=Math.hypot(Boat.u,Boat.v);
      const lead=speed*(keep/keyHalyard.rate+2*Math.sqrt(Boat.ship.length));
      const brake=smooth(lead+Boat.ship.length,lead,this.finalRun)*smooth(.12,.38,speed);
      keep*=1-brake;
      if (brake>.5 && (!this.turningOut || this.finalRun<Boat.ship.length)) input.spill=true;
    }
    if (this.pickup) {
      const speed=Math.hypot(Boat.u,Boat.v);
      if (speed>1.5) {
        input.spill=true;
        if (Boat.area>.015) input.sail=-1;
        return;
      }
      // Ease the halyard back in gradually, not a full hoist in every trough.
      if (keep>Boat.area+.015) {
        input.sail=.25*smooth(1,.4,speed);
        return;
      }
    }
    if(Math.abs(Boat.area-keep)>.015) input.sail=Math.sign(keep-Boat.area);
  },
};

// Canvas to carry at this apparent wind, for the passage pilot and the player's auto-reef.
const reefedArea = aws => 1 - .6 * smooth(7, 17, aws);

// The presets decide who works the sheet, the halyard and the tiller between orders.
// crew also puts hands on the sweeps, so the boat makes way in any wind. Pro sails on canvas alone.
const ASSIST_PRESETS = {
  casual: { trim: true, reef: true, hold: true, crew: true },
  standard: { trim: true, reef: false, hold: true, crew: true },
  pro: { trim: false, reef: false, hold: false, crew: false },
};
const storageKey = 'lone-sail.sail-assist';
// A profile from before the presets has none saved and keeps the standard behaviour.
const saved = readLocalJSON(storageKey);
const stored = Object.fromEntries(Object.keys(ASSIST_PRESETS.standard).filter(key => typeof saved?.[key] === 'boolean').map(key => [key, saved[key]]));

const HelmAssist = {
  ...ASSIST_PRESETS.standard, ...stored,
  canvas: 1, expect: null, goal: null, wind: 0, steered: false,
  set(key, on) {
    this[key] = on;
    if (key === 'hold' && !on && PassagePilot.steadyCourse?.source === 'helm-hold') PassagePilot.departureHeading = null;
    // The passage pilot works the sheet until it hands back the player's choice.
    if (key === 'trim') { if (PassagePilot.target) PassagePilot.savedTrim = on; else Boat.autoTrim = on; }
    writeLocal(storageKey, JSON.stringify({ trim: this.trim, reef: this.reef, hold: this.hold, crew: this.crew }));
  },
  preset() {
    return Object.keys(ASSIST_PRESETS).find(id => Object.keys(ASSIST_PRESETS.standard).every(key => ASSIST_PRESETS[id][key] === this[key])) || 'custom';
  },
  // Runs after the player's orders are sampled and before the pilot steers.
  apply(dt) {
    const anchor=Anchorage.motion;
    input.boxOff=false;
    // At a berth the crew can push the bow clear as the first sail goes up.
    // Keep a hand-set course, a tow and a grounded hull under manual control.
    if (input.sail>0 && Boat.area<=.08 && Boat.u<.5 && Boat.awa<1.15 &&
        Boat.autoTrim && !input.steer && !input.sheet && !input.spill && !Boat.ground &&
        !PassagePilot.target && !Anchorage.point && !HomeBay.held && !OffshoreMail.live &&
        ['standard','casual'].includes(this.preset()) && harbourAt()) {
      const x=Weather.absX(), z=Weather.absZ(), wind=Math.atan2(Boat.tw[0],Boat.tw[1]);
      const courses=departureCourses(wind,Boat.heading);
      const heading=courses.find(h=>Globe.clearLeg(x,z,x+100*Math.sin(h),z+100*Math.cos(h)));
      if (heading!==undefined) {
        Boat.castOff(bearingDeg(-heading));
        PassagePilot.departureHeading=heading;
        toast(navigationText('pilotPushedOffPier'));
      }
    }
    if (anchor?.boxing) {
      if (!Boat.autoTrim || input.sheet || input.spill || input.sail<0 || PassagePilot.target ||
          Boat.ground || Boat.u>.5 || Boat.awa>1.15 || S.simT-anchor.started>24) anchor.boxing=false;
      else if(input.steer){
        input.boxOff=true;
        if (!input.sail && Boat.area<(this.reef ? reefedArea(this.wind) : 1)) input.sail=1;
      }
    }
    // Gusts pass in seconds; the reef answers the settled apparent wind.
    this.wind += (Boat.aws - this.wind) * -Math.expm1(-dt / 3);
    // Canvas set or furled by anything but the reef (orders, fishing, anchoring, a new voyage)
    // becomes the level it may later shake back out to. It never makes sail on its own.
    if (this.expect === null || Math.abs(Boat.area - this.expect) > .005) this.canvas = Boat.area;
    if (input.sail || !this.reef || PassagePilot.target || input.spill) {
      this.goal = null;
      if (input.sail) {
        PassagePilot.departureCanvas=null;
        this.canvas = keyHalyard.target ?? Boat.area;
      }
    } else {
      // Reef past the line in a freshening wind; shake out only once it has eased well below.
      const keep = Math.min(this.canvas, reefedArea(this.wind));
      // A shake-out follows the easing wind up to the set canvas; a reef stops at the line.
      const travel = dt * keyHalyard.rate;
      if (Boat.area > keep + .02) this.goal = 'reef';
      else if (Boat.area < keep - .1) this.goal = 'shake';
      if (this.goal) input.sail = Math.max(-1, Math.min(1, (keep - Boat.area) / travel));
      if (Math.abs(keep - Boat.area) <= travel && (this.goal === 'reef' || keep >= this.canvas)) this.goal = null;
    }
    this.expect = Math.min(1, Math.max(0, Boat.area + input.sail * dt * keyHalyard.rate));
    // Hold the heading at release, and from the first sail set before anyone touches the helm.
    // The steering controller already accounts for the remaining swing.
    if (this.hold && !input.steer && (this.steered || Boat.area > .08) && !Boat.ground && !Anchorage.point && !HomeBay.held &&
        Fishing.phase === 'off' && PassagePilot.departureHeading === null && !PassagePilot.target) {
      PassagePilot.steadyCourse = { heading: Boat.heading, source: 'helm-hold' };
      PassagePilot.turningOut = false;
    }
    this.steered = !!input.steer;
  },
};

export { departureReach, departureCourses, PassagePilot, SailTrial, ASSIST_PRESETS, HelmAssist };
