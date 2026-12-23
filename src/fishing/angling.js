import cues from '../i18n/angling.zh.js';
import { anglingText } from '../i18n/angling.js';
import journalZh from '../i18n/fishing-journal.zh.js';
import { toast } from '../ui/dom.js';
import { fishName } from '../i18n/fishing-journal.js';
import { t } from '../i18n/language.js';
import { Activity } from '../voyage/activity.js';
import { randomId } from '../core/voyage-random.js';
import { Boat, bearAwaySide, noGoAngle } from '../vessels/boat-state.js';
import { Globe } from '../world/geography.js';
import { M4, TAU, angWrap, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { hullData } from '../vessels/hull-data.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { VoyageLog } from '../journal/voyage-log.js';

import { fishingBaits, fishingSpecies, specimenVisualSeed } from './species.js';
import {
  FLOAT_HOOK_DROP, FLOAT_TRIM, WIDE_HOOK_OPENING, feedingCell, feedingWeight, fishBehaviour, fishBehaviourNotes,
  fishingBedAt, fishingBottomWeight, fishingConditions, fishingGroundAt, fishingGrounds,
  fishingLayerWeight, fishingPeriods, fishingWeathers, lurePresentations,
  pickFeedingFish, schoolProfile
} from './grounds-and-gear.js';
import { FishingEcology } from './school-ecology.js';
import { FishMarket } from '../harbour/fish-market.js';
import { calmForRodLift, lowerRodLift, startRodLift, stepRodLift } from './rod-lift.js';
import { vessel } from '../render/scene-resources.js';
import { FishingRodMotion, FishingVisual } from './tackle-renderer.js';
import { FishingSound, FishingStation, fishingSplash, lineSpray } from './station-and-sound.js';
import { FishGuide, FishingHUD, FishingLead } from './catch-journal.js';
import { DEEP_LINE, DeepLine, STRING_HOOKS } from './deep-line.js';
import { S, underway } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { voyageSlot } from '../storage/keys.js';
import { sideRandom, voyageRandom } from '../core/voyage-seed.js';
import { StoryEvents } from '../story/events.js';
import { FirstBiteLesson } from './first-bite-lesson.js';
import { rainLighthouseTrial } from '../voyage/catalog.js';
import { harbourAt } from '../harbour/port.js';
import { Anchorage, FogVoyage, HomeBay } from '../voyage/aboard.js';
import { trollMotion } from './trolling-minnow.js';

// Fish pigmentation has its own stream so drawing a new animal never changes its bite or fight.
const fishingSkinRandom=sideRandom(0x749e3a2b);
const bedLimitedDepth=(depth,column)=>Math.min(Math.max(0,column-.10),depth);
const SCOOP_TAIL_RATE=2;
const NET_ENTRY=.20;
// Seconds the reason for a missed scoop stays on screen, counted from the judge.
const NET_MISS_READ=2;

// Predict the same bank that drives the visible flank during the net sweep.
function railRoll(r,age) {
  const cycle=age*r.rollRate;
  return r.sign*(.14+(r.strong?.96:.56)*(.5-.5*Math.cos(cycle)))*smooth(0,.45,age);
}
function flankOpen(r,roll) {
  return Math.abs(roll)>(r.strong?.51:.19);
}

const LURE_PICKUP_REACH=1.4;

function newerFishSample(candidate,previous) {
  return candidate && (!Number.isSafeInteger(previous?.at) || candidate.at>previous.at ||
    (candidate.at===previous.at && specimenVisualSeed(candidate)>specimenVisualSeed(previous)));
}

// The load a fresh line parts at.
const SOUND_LINE=.91;
const Fishing = {
  floatWatch:0, floatSetting:1.5, heavyFloat:false, wideHook:false, floatDepth:0, floatScope:null, sinkerGrams:45, sinkerY:0, bottomState:'sinking', bottomExposed:false, waterGearHint:'',
  get phase() { return Activity.fishing; }, set phase(value) { Activity.fishing=value; },
  method:'float', rodId:'shore', baitId:'shrimp', rigBait:'none', readyBaitChoices:{}, held:false, biteWindow:2.25, take:null, spookedUntil:0,
  castRangeSetting:null, castPressAge:0, throwRange:0, flightTime:0, age:0, distance:0, tension:0, stamina:1, burst:0, flight:0, fishDepth:0, strikeDepth:0, leap:0,
  target:null, school:null, shoals:[], ground:null, catchFish:null, records:{}, angle:0, message:'', recoveredLure:false, lineBroken:false,
  // Every open voyage owns one log entry. Simultaneous catches in two tabs cannot overwrite one another.
  voyageLog:{}, pendingNotes:new Map(), logId:randomId(4),
  rods:[
    {id:'shore',name:journalZh['rod.shore'],note:journalZh['rodNote.shore'],length:2.7,color:'#9b7549',range:15,flex:1.18,reel:1.65},
    {id:'spinning',name:journalZh['rod.spinning'],note:journalZh['rodNote.spinning'],length:2.35,color:'#416d72',range:18,flex:.98,reel:2.15},
    {id:'boat',name:journalZh['rod.boat'],note:journalZh['rodNote.boat'],length:1.85,color:'#754a37',range:12,flex:1.34,reel:1.32,smallBiteGain:.68},
    {id:'surf',name:journalZh['rod.surf'],note:journalZh['rodNote.surf'],price:68,length:3.1,color:'#496862',range:22,flex:1.13,reel:2.42},
    {id:'deep',name:journalZh['rod.deep'],note:journalZh['rodNote.deep'],price:94,length:2.05,color:'#805340',range:15,flex:1.52,reel:1.85,smallBiteGain:.46}
  ],
  baits:fishingBaits,
  species:fishingSpecies,
  reelGear:1, lureDrive:0, jerkAge:1, pursuit:null, hookAttitude:null, lureHaul:false,
  trollSelected:false, troll:null,
  // Deep dropping fishes the bottom rig straight down from the winch rod.
  deepDrop:false, floated:0, lightRig:null,
  get offersDeepDrop() { return !!Ledger.state?.fishMarket.rods.includes('deep'); },
  get deepWaiting() { return this.deepDrop && this.phase==='wait'; },
  get offersTroll() { return voyageSlot!=='story' && !rainLighthouseTrial; },
  get trollingWaterOpen() {
    return underway && Activity.survival==='aboard' && !Boat.ground && !Anchorage.point && !HomeBay.held && !FogVoyage.holding && !harbourAt();
  },
  get towingHelm() { return !!this.troll || this.fightHelm; },
  // A big fish is fought with the boat as well as the rod. The halyard stays
  // live. Hauling it is the order to give chase, and from then on the tiller
  // keeps the fish off the working bow. Until then the fish tows the hull as it will.
  get fightHelm() { return this.phase==='fight' && this.fightClass!=='small' && !this.rail; },
  chaseHelm(sail) {
    this.chasing ||= sail>0;
    if (!this.chasing) return 0;
    const x=this.target.x-Waves.originX-Boat.x, z=this.target.z-Waves.originZ-Boat.z;
    return clamp(2.8*angWrap(Math.atan2(x,z)-.55-Boat.heading)-2.4*Boat.yawRate,-1,1);
  },
  get retrievePace() { return [.62,1,1.48][this.reelGear]; },
  get winding() { return this.held ? this.lureDrive : 0; },
  get jerkStroke() {
    return smooth(0,.13,this.jerkAge)*(1-smooth(.13,.50,this.jerkAge));
  },
  get canTwitch() { return !this.troll && (this.phase==='retrieve' || (this.phase==='bite' && this.method==='lure')); },
  twitch() {
    if (!this.canTwitch) return;
    if (this.phase==='bite') { this.setHook(); return; }
    if (this.jerkAge<.50) return;
    this.jerkAge=0; this.flash=1;
    if (!this.take) return;
    const take=this.take;
    if (take.kind==='leap' || take.kind==='run') {
      // A chasing fish turns on the escaping lure; the angler still has to set the hook.
      take.elapsed=Math.max(take.elapsed,take.duration-.24);
    } else {
      this.spookTake();
      this.spookedUntil=this.age+1.2;
    }
  },
  dragIndex:1, appliedDrag:0, lineAssist:false, assistSlipping:false,
  lineOut:0, towLoad:0, towedMetres:0, runHeading:0, rodLift:0, liftTarget:0,
  lineWarning:null, warningAge:0, headShake:0,
  linePull:0, lineSlope:0, looseLine:0, windRate:0, payoutRate:0,
  sideTarget:0, sidePressure:0, reefHold:0, hookWear:0, lineWear:0, hookTear:0, keelRub:0, chasing:false, rail:null,
  // A frayed line, or a hook hole torn wide, gives way under a load a fresh one would carry.
  get breakingLoad() { return SOUND_LINE-.40*Math.max(this.lineWear,this.hookTear); },
  get rodLiftAngle() { return .54*this.rodLift; },
  get fightClass() {
    const weight=this.catchFish?.weight || 0;
    return weight>=65 ? 'giant' : weight>=12 ? 'large' : 'small';
  },
  get rod() { return this.rods.find(r=>r.id===this.rodId); },
  get castRange() { return this.deepDrop ? 5 : clamp(Math.round(this.castRangeSetting ?? this.rod.range), 5, this.rod.range); },
  setRange(metres) { this.castRangeSetting=clamp(metres, 5, this.rod.range); },
  // A tap throws to the set distance. After the short tap window the sailor
  // can feather the cast anywhere between the rail and that mark.
  get measuringCast() { return this.phase==='ready' && this.held && !this.deepDrop && this.castPressAge>=.22; },
  get chargeProgress() { return smooth(.22,1.20,this.castPressAge); },
  get plannedRange() { return this.pendingCast?.range ?? (this.measuringCast ? lerp(5,this.castRange,this.chargeProgress) : this.castRange); },
  get castLoad() {
    if (this.phase==='cast') return lerp(this.castStartLoad,this.throwLoad,smooth(0,Math.max(.001,this.backTime),this.age));
    if (this.phase!=='ready') return 0;
    if (this.pendingCast) return this.pendingCast.startLoad;
    return this.held ? smooth(0,.25,this.castPressAge)*(.28+.72*this.chargeProgress)*Math.sqrt(this.castRange/this.rod.range) : 0;
  },
  get castSwing() { return this.phase==='cast' ? smooth(this.backTime,this.backTime+this.strokeTime,this.age) : 0; },
  get bait() { return this.baits.find(b=>b.id===this.baitId); },
  baitFits(bait,method) { return bait.method===(method==='bottom'?'float':method); },
  baitInStock(bait) { return bait.method==='lure' || Ledger.state?.fishMarket.bait[bait.id]>0; },
  get outOfBait() { return ['off','ready','lost'].includes(this.phase) && this.bait.method==='float' && Ledger.state?.fishMarket.bait[this.baitId]===0; },
  // What the same rig can still be baited with. A live fish is never put on unasked.
  get spareBait() { return this.baits.find(b=>this.baitFits(b,this.method) && !b.entryImpact && this.baitInStock(b)); },
  replaceEmptyBait(lure=false) {
    if (this.phase!=='ready' || this.pendingCast || !this.outOfBait) return;
    const spare=!lure && this.spareBait;
    this.castError='';
    if (spare) this.chooseBait(spare.id);
    else this.setMethod('lure');
  },
  get lineCapacity() { return this.deepDrop ? DEEP_LINE : this.phase==='fight' && this.fightClass!=='small' ? 135 : this.rod.range+50; },
  bottomReach(point) {
    const [x,y,z]=FishingStation.grip, dx=point.x-Waves.originX, dz=point.z-Waves.originZ;
    const range=Math.hypot(dx-x,dz-z), aboveWater=y-Waves.height(dx,dz);
    return Math.max(0,Math.sqrt(Math.max(0,this.lineCapacity**2-range**2))-aboveWater);
  },
  canReachBed(point,bed,reach=this.bottomReach(point)) {
    return bed.kind!=='dry' && bed.kind!=='deep' && bed.depth<=reach;
  },
  alongside(fish) { return !!fish && (fish.length > 1.10 || fish.weight >= 14); },
  castPoint(from=FishingStation.origin,angle=FishingStation.bearing,range=this.plannedRange) {
    const windage=this.bait.windage ?? .83;
    const crosswind=Math.sin(Waves.windAng-angle)*Weather.cur.wind;
    const course=angle+clamp(crosswind*.007*windage*Math.sqrt(range/12),-.18,.18);
    return {x:from.x+Math.sin(course)*range,z:from.z+Math.cos(course)*range};
  },
  location() {
    if (this.phase==='ready') return fishingGroundAt(this.castPoint());
    if (this.phase==='cast') return fishingGroundAt(this.castTo);
    if (this.phase==='sound') return fishingGroundAt(FishingLead.mark);
    if (this.waterGround && ['wait','retrieve','bite','fight','landed'].includes(this.phase)) return this.waterGround;
    return this.ground || fishingGroundAt({x:Weather.absX(),z:Weather.absZ()});
  },
  transition(phase,message) {
    if(phase!=='fight' && phase!=='landed')this.rodLanding=null;
    if (phase==='off' || (this.troll && !['cast','retrieve','bite'].includes(phase))) {
      this.troll=null; this.trollSelected=false;
    }
    this.recoveredLure=this.lureHaul=this.lineBroken=false;
    if (phase!=='wait' && phase!=='bite') this.floatScope=null;
    if (phase!=='wait' && phase!=='bite') this.rigBait='none';
    if (phase!=='fight' && phase!=='landed') this.rail=null;
    this.missedTake=phase==='lost' && this.phase==='bite' ? this.take?.kind : null;
    if (phase!=='bite') this.take=null;
    if (phase!=='retrieve' && phase!=='bite') this.pursuit=null;
    this.spookedUntil=0;
    if (phase==='retrieve') { this.lureDrive=0; this.jerkAge=1; }
    if (this.phase==='retrieve' || this.phase==='fight' || this.phase==='sound') FishingSound.stopSpool();
    if (this.phase!==phase) {
      if(this.phase==='landed') FishingVisual.landedFrame=FishingVisual.secured=null;
      if(this.phase==='lost' && FishingVisual.departing?.phase==='lost') FishingVisual.departing=null;
      this.windRate=this.payoutRate=0;
      this.assistSlipping=false;
      if (this.phase==='fight') {
        FishingVisual.fightFrame=null;
        this.lineSlope=this.linePull=this.looseLine=this.towLoad=0;
        this.lineWarning=null; this.warningAge=this.headShake=0;
        this.fightRandom=null;
      }
    }
    if (phase==='wait' && this.method==='bottom') {
      this.bottomState='sinking'; this.bottomExposed=false;
      this.sinkerY=Waves.height(this.target.x-Waves.originX,this.target.z-Waves.originZ);
    }
    if (phase==='wait' && this.deepDrop) DeepLine.begin(this,FishingStation,FishingSound,this.baitedHooks);
    if (phase==='wait' && this.method==='float') this.floatDepth=Math.min(FLOAT_HOOK_DROP-FLOAT_TRIM,this.floatSetting,Math.max(0,this.waterColumn-.10));
    this.phase=phase; this.age=0; this.message=message;
  },
  enter() {
    if (this.phase !== 'off') return;
    this.readLog();
    this.findSchool();
    this.reset();
  },
  readLog() {
    const totals={};
    const validNote=note=>Number.isSafeInteger(note?.at) && note.at>0 &&
      Number.isFinite(note.hour) && note.hour>=0 && note.hour<24 &&
      Object.hasOwn(fishingGrounds,note.ground) && Object.hasOwn(fishingPeriods,note.period) && Object.hasOwn(fishingWeathers,note.weather) &&
      this.baits.some(b=>b.id===note.bait && this.baitFits(b,note.method)) && this.rods.some(r=>r.id===note.rod) &&
      Number.isFinite(note.length) && note.length>0 && Number.isFinite(note.weight) && note.weight>0;
    const include = log => {
      for (const species of this.species) {
        const r=log?.[species.id];
        if (!Number.isSafeInteger(r?.count) || r.count<1 || !Number.isFinite(r.bestLength) || r.bestLength<=0 ||
            !Number.isFinite(r.bestWeight) || r.bestWeight<=0) continue;
        const first=validNote(r.first)?r.first:null;
        const heaviest=validNote(r.heaviest) && r.heaviest.weight===r.bestWeight?r.heaviest:null;
        const latest=validNote(r.latest)?r.latest:null;
        const total=totals[species.id] ||= {count:0,bestLength:0,bestWeight:0,first,heaviest:null,localBest:{},known:{bait:[],period:[],weather:[]}};
        if (newerFishSample(latest,total.latest)) total.latest=latest;
        for (const note of [first,heaviest,latest]) if (note) this.learn(total.known,note);
        this.learnAll(total.known,r.known);
        // Older voyages can place only their surviving specimen notes in a specific sea.
        for (const [ground,weight] of [...Object.entries(r.localBest || {}),
             ...[first,heaviest].filter(Boolean).map(n=>[n.ground,n.weight])]) {
          if (Object.hasOwn(fishingGrounds,ground) && Number.isFinite(weight) && weight>0 && weight<=r.bestWeight)
            total.localBest[ground]=Math.max(total.localBest[ground] || 0,weight);
        }
        // A voyage recorded without field notes may predate every dated specimen.
        if (total.first && (!first || first.at<total.first.at)) total.first=first;
        if (r.bestWeight>total.bestWeight || (r.bestWeight===total.bestWeight && heaviest &&
            (!total.heaviest || heaviest.at<total.heaviest.at))) total.heaviest=heaviest;
        total.count+=r.count; total.bestLength=Math.max(total.bestLength,r.bestLength); total.bestWeight=Math.max(total.bestWeight,r.bestWeight);
      }
    };
    const market=Ledger.state?.fishMarket;
    include(market?.log);
    for (const [key,{id,note}] of this.pendingNotes) {
      if (!market?.receipts?.includes(key)) this.addSpecimen(totals,id,note);
    }
    this.records=totals;
  },
  get discovery() { return this.phase==='landed' ? this.catchFish?.discovery : null; },
  // What this player's own catches have shown about a species.
  learn(known,{bait,period,weather,waterC,deep,depth}) {
    this.learnAll(known,{bait:[bait],period:[period],weather:[weather],waterC:[waterC,waterC],depth:deep ? [depth,depth] : null});
  },
  learnAll(known,seen) {
    for (const [key,valid] of [['bait',id=>this.baits.some(b=>b.id===id)],['period',id=>Object.hasOwn(fishingPeriods,id)],
         ['weather',id=>Object.hasOwn(fishingWeathers,id)]])
      if (Array.isArray(seen?.[key])) for (const id of seen[key]) if (valid(id) && !known[key].includes(id)) known[key].push(id);
    for (const key of ['waterC','depth']) {
      const [low,high]=Array.isArray(seen?.[key]) ? seen[key] : [];
      if (Number.isFinite(low) && Number.isFinite(high))
        known[key]=[Math.min(low,known[key]?.[0] ?? low),Math.max(high,known[key]?.[1] ?? high)];
    }
  },
  addSpecimen(log,id,note) {
    const r=log[id] ||= {count:0,bestLength:0,bestWeight:0,first:note,heaviest:null};
    if (r.first && note.at<r.first.at) r.first=note;
    if (newerFishSample(note,r.latest)) r.latest=note;
    const local=r.localBest ||= {};
    local[note.ground]=Math.max(local[note.ground] || 0,note.weight);
    if (note.weight>r.bestWeight || (note.weight===r.bestWeight && (!r.heaviest || note.at<r.heaviest.at))) {
      r.bestWeight=note.weight; r.heaviest=note;
    }
    this.learn(r.known ||= {bait:[],period:[],weather:[]},note);
    r.count++; r.bestLength=Math.max(r.bestLength,note.length);
  },
  logCatch(fish) {
    this.readLog();
    const id=fish.species.id, previous=this.records[id];
    fish.discovery={isNew:!previous,previousWeight:previous?.bestWeight,previousLength:previous?.bestLength,
      lengthRecord:!!previous && fish.length>previous.bestLength,
      weightRecord:!!previous && fish.weight>previous.bestWeight, pursuit:FishGuide.meetsGoal(fish)};
    const note={...fish.bite,at:Date.now(),length:fish.length,weight:fish.weight,visualSeed:specimenVisualSeed(fish)};
    if (this.fightResponse) note.response=this.fightResponse;
    if (this.towedMetres>=1) note.tow=Math.round(this.towedMetres);
    this.addSpecimen(this.voyageLog,id,note);
    this.addSpecimen(this.records,id,note);
    const key=FishMarket.receiptPrefix+this.logId+'.'+id+'.'+this.voyageLog[id].count;
    this.pendingNotes.set(key,{id,note});
    return {key,note};
  },
  passingSchool(origin,bearing,conditions) {
    return Schools.list.find(s=>{
      const dx=Globe.dx(s.x+Waves.originX-origin.x),dz=s.z+Waves.originZ-origin.z,range=Math.hypot(dx,dz);
      if (!s.species || s.k<=.15 || range<=6 || range>=16 || Math.abs(angWrap(Math.atan2(dx,dz)-bearing))>=.94 ||
          Islands.heightAt(s.x,s.z)>=-.38) return false;
      const water=fishingGroundAt({x:s.x+Waves.originX,z:s.z+Waves.originZ}).id;
      return feedingWeight(s.species,water,conditions)>0;
    });
  },
  // The same feeding grounds are visible under sail and at the rail. Occupancy
  // depends on the chart cell, never the rod's aim, range or time of entry.
  residentSchools(origin) {
    const cx=Math.floor(origin.x/4), cz=Math.floor(origin.z/4), nearby=[];
    for (let x=cx-5;x<=cx+5;x++) for (let z=cz-5;z<=cz+5;z++) {
      // About one patch per 540 m² offshore, four times as many on the shelf.
      const seed=feedingCell(x,z,4), density=Math.abs(seed)%67;
      if (density>=8) continue;
      const s=FishingEcology.localCell(x,z,seed);
      const distance=Math.hypot(s.x-origin.x,s.z-origin.z);
      if (distance<6 || distance>20) continue;
      const bed=Islands.heightAt(s.x-Waves.originX,s.z-Waves.originZ);
      if (bed>=-.38 || (bed < -12 && density>=2)) continue;
      const clearance=s.radius*1.5+1;
      if (![[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dz])=>
        this.overWater({x:s.x+dx*clearance,z:s.z+dz*clearance}))) continue;
      nearby.push({s,distance});
    }
    const schools=[];
    for (const {s} of nearby.sort((a,b)=>a.distance-b.distance)) {
      if (schools.some(t=>Math.hypot(s.x-t.anchorX,s.z-t.anchorZ)<6)) continue;
      const old=this.shoals.find(t=>t.anchorX===s.x && t.anchorZ===s.z);
      if (old) schools.push(old);
      else {
        const ground=fishingGroundAt(s).id, seed=s.seed;
        // These two habitats share the same chart cell; one holds ice-edge fish and one does not.
        if (ground==='south-polar-drift' || ground==='south-polar-open-water')
          s.iceEdge={ground,seed,next:S.simT+2};
        Object.assign(s,schoolProfile(ground,seed,Boolean(seed&2),Boolean(seed&1)));
        FishingEcology.attach(s);
        schools.push(s);
      }
      if (schools.length===3) break;
    }
    return schools;
  },
  leftSurvey(distance) {
    const p=this.surveyOrigin;
    return !p || Math.hypot(Weather.absX()-p.x,Weather.absZ()-p.z)>distance;
  },
  findSchool(sailing=false) {
    if (this.leftSurvey(4)) this.surveyOrigin={x:Weather.absX(),z:Weather.absZ()};
    this.surveyConditions=fishingConditions();
    const shoals=this.residentSchools(this.surveyOrigin);
    this.shoals=shoals;
    if (sailing) return;
    const origin=FishingStation.origin;
    this.ground=fishingGroundAt(origin);
    this.nextPassingSchool=S.simT+2;
    const source=this.passingSchool(origin,FishingStation.bearing,this.surveyConditions);
    if (source) {
      const x=Globe.xNear(source.x+Waves.originX,origin.x),z=source.z+Waves.originZ;
      const s={...source,source,x,z,anchorX:x,anchorZ:z,radius:clamp(source.R*.40,2.6,4.5)};
      FishingEcology.attach(s);
      shoals.unshift(s);
      if (shoals.length>3) shoals.pop();
    }
    this.school=this.aimedSchool();
  },
  closestSchool(x,z,accept) {
    let closest=null, best=Infinity;
    for (const s of this.shoals) {
      if (s.source && (!Schools.list.includes(s.source) || s.source.k<=.06)) continue;
      const distance=Math.hypot(Globe.dx(s.x-x),s.z-z);
      if (distance<best && (!accept || accept(s))) { best=distance; closest=s; }
    }
    return closest;
  },
  feedingSchool(pool) {
    const school=this.school, eats=s=>pool.includes(s.species) || pool.includes(s.predator);
    if (!school || (eats(school) && this.nearness(school)>0)) return school;
    const {x,z}=this.target;
    // An adjacent school can feed without moving the physical target or its disturbance.
    return this.closestSchool(x,z,s=>eats(s) && this.nearness(s)>0);
  },
  lateFeedingSchool(pool) {
    // A visible roaming group may pass a waiting hook after the casting survey.
    // Use it for this picker only: the physical school and water effects keep their owners.
    if (this.take || this.pursuit || this.closestSchool(this.target.x,this.target.z,s=>this.nearness(s)>0)) return null;
    let feeding=null, nearest=Infinity;
    for (const s of Schools.list) {
      if (!s.species || s.k<=.15 || this.shoals.some(known=>known.source===s) ||
          (!pool.includes(s.species) && !pool.includes(s.predator))) continue;
      const x=Globe.xNear(s.x+Waves.originX,this.target.x), z=s.z+Waves.originZ;
      const radius=clamp(s.R*.40,2.6,4.5);
      const distance=Math.hypot(x-this.target.x,z-this.target.z);
      if (distance>=nearest || distance>=radius*2.5) continue;
      feeding={x,z,radius,species:s.species,predator:s.predator};
      nearest=distance;
    }
    return feeding;
  },
  aimedSchool() {
    const p=this.castPoint();
    return this.closestSchool(p.x,p.z);
  },
  splashSchool(impact) {
    const p=this.target, school=this.closestSchool(p.x,p.z);
    if (!school) return;
    const dx=Globe.dx(school.x-p.x), dz=school.z-p.z, range=Math.hypot(dx,dz);
    const startle=impact*(1-smooth(.18,.90,range/school.radius));
    if (startle<.12) return;
    // Splash pressure needs current habitat even before the next resident survey.
    if (school.iceEdge && fishingGroundAt({x:school.anchorX,z:school.anchorZ}).id==='south-polar-open-water') return;
    const heading=range>.12?Math.atan2(dx,dz):school.heading;
    const flight=school.radius*1.7*startle;
    const scatter=school.scatter ? null : {age:0,dx:Math.sin(heading)*flight,dz:Math.cos(heading)*flight,
      splashX:-dx,splashZ:-dz,strength:startle};
    FishingEcology.disturb(school,.32*startle,scatter);
    if (scatter && school.source) school.source.visibleScatter={...scatter,at:S.simT};
  },
  scatterOffset(age) { return smooth(0,1.4,age)*(1-smooth(4,13,age)); },
  surveyOutdated(conditions=fishingConditions()) {
    const surveyed=this.surveyConditions;
    return conditions.period!==surveyed.period || conditions.weather!==surveyed.weather ||
      conditions.waterC!==surveyed.waterC || this.leftSurvey(9);
  },
  updateShoals(dt) {
    if (this.phase==='off') {
      if (this.leftSurvey(4)) this.findSchool(true);
    } else if (this.phase==='ready') {
      const c=fishingConditions();
      if (this.surveyOutdated(c)) this.findSchool();
      else if (S.simT>=this.nextPassingSchool) {
        this.nextPassingSchool=S.simT+2;
        const source=this.passingSchool(FishingStation.origin,FishingStation.bearing,c);
        if (source && !this.shoals.some(s=>s.source===source)) this.findSchool();
      }
    }
    const conditions=fishingConditions();
    for (let i=this.shoals.length-1;i>=0;i--) {
      const s=this.shoals[i];
      // Only a resident South Crown cell changes with the ice. Finish any present take or fight first.
      const ice=s.iceEdge;
      if (ice && S.simT>=ice.next && !this.take && !this.pursuit && this.phase!=='fight' && this.phase!=='bite') {
        ice.next=S.simT+2;
        const ground=fishingGroundAt({x:s.anchorX,z:s.anchorZ}).id;
        if (ground!==ice.ground) {
          ice.ground=ground;
          const seed=ice.seed, pressure=s.pressure;
          Object.assign(s,schoolProfile(ground,seed,Boolean(seed&2),Boolean(seed&1)),{pressure});
        }
      }
      const previousX=s.x, previousZ=s.z, hasVelocity=s.vx!==undefined;
      if (s.source) {
        if (!Schools.list.includes(s.source)) {
          this.shoals.splice(i,1);
          if (this.school===s) this.school=null;
          continue;
        }
        const x=Globe.xNear(s.source.x+Waves.originX,s.anchorX),z=s.source.z+Waves.originZ;
        if (this.overWater({x,z})) { s.anchorX=x; s.anchorZ=z; }
        s.heading=s.source.heading;
        s.x=s.anchorX; s.z=s.anchorZ;
      } else {
        const a=S.t*.095+s.seed, along=.92*Math.sin(a),cross=.47*Math.cos(1.3*a);
        s.x=s.anchorX+along*Math.sin(s.heading)+cross*Math.cos(s.heading);
        s.z=s.anchorZ+along*Math.cos(s.heading)-cross*Math.sin(s.heading);
      }
      if (s.scatter) {
        const flurry=s.scatter;
        flurry.age+=dt;
        const drift=this.scatterOffset(flurry.age);
        const x=s.x+flurry.dx*drift, z=s.z+flurry.dz*drift;
        if (this.overWater({x,z})) { s.x=x; s.z=z; }
        s.alarm=drift*flurry.strength;
        if (flurry.age>=13) s.scatter=null;
      }
      s.pressure=Math.max(0,s.pressure-dt*FishingEcology.decay);
      if (!s.source && s.species) {
        // Local bait balls feed in bouts. Keep the phase on the sea clock
        // across casts. Disturbance and poor feeding light keep them down.
        const active=s.species.periods.includes(conditions.period);
        const suited=s.species.weather.includes(conditions.weather);
        const pulse=Math.sin(S.t*(.10+.035*Math.sin(s.seed))+s.seed);
        const sound=smooth(.28,.94,pulse+(active?0:.36)+(suited?0:.22)+s.pressure*.85);
        const clearance=-Islands.heightAt(s.x-Waves.originX,s.z-Waves.originZ)-.55;
        const depth=Math.min(Math.max(0,clearance),1.28*sound+.72*s.pressure);
        s.dip=lerp(s.dip??depth,depth,-Math.expm1(-dt*1.4));
      }
      if (dt>0) {
        s.vx=hasVelocity?(s.x-previousX)/dt:0;
        s.vz=hasVelocity?(s.z-previousZ)/dt:0;
      }
      if (this.phase==='off') Schools.waterContacts(s,dt,true,s,true);
      else if (['ready','wait','retrieve'].includes(this.phase)) {
        const prior=s.rise;
        Schools.waterContacts(s,dt,true);
        if (s.rise!==prior && this.phase==='ready') FishingStation.hearRise(s);
      }
    }
    if (this.phase==='ready') this.school=this.aimedSchool();
    else if (['wait','retrieve'].includes(this.phase) && this.target) this.school=this.closestSchool(this.target.x,this.target.z);
  },
  overWater(point) { return Islands.heightAt(Globe.dx(point.x-Waves.originX),point.z-Waves.originZ) < -.38; },
  exit() {
    if (this.keepPlan) this.keepCatch();
    this.readyBaitChoices={};
    this.pendingCast=null;
    FishingLead.stage=null;
    FishingVisual.departing=null;
    FishingSound.play('stow');
    // Stowing releases the fish's pull, not the hull's existing momentum.
    FishingEcology.checkpoint();
    this.held=false; this.school=null; this.ground=null; this.target=null; this.catchFish=null;
    this.transition('off','');
    this.findSchool(true);
  },
  reset() {
    if (this.phase==='off' && !this.ground) return;
    const afterResult=this.phase==='lost' || this.phase==='landed';
    this.held=false; this.catchFish=null; this.target=null;
    this.distance=0; this.tension=0; this.stamina=1; this.burst=0; this.leap=0; this.fishDepth=0; this.flight=0;
    this.lineOut=0; this.towLoad=0; this.towedMetres=0;
    this.castBaitFailure=null;
    this.castError='';
    this.transition('ready',cues.castRipples);
    // Ready input and its HUD can run before the next fixed step.
    if (afterResult && this.surveyOutdated()) this.findSchool();
  },
  chooseBait(id) {
    if (this.phase!=='ready' || this.pendingCast || this.held) return;
    const bait=this.baits.find(b=>b.id===id);
    if (!bait || !this.baitFits(bait,this.method)) return;
    if (id!=='minnow') this.trollSelected=false;
    this.baitId=id;
    if (this.baitInStock(bait)) this.readyBaitChoices[bait.method]=bait;
  },
  setMethod(method) {
    if (!['ready','off'].includes(this.phase) || this.pendingCast || !['float','lure','bottom','troll','deep'].includes(method) ||
        (method==='deep' && !this.offersDeepDrop) ||
        (method==='troll' && (!this.offersTroll || this.held || this.phase!=='ready'))) return;
    this.trollSelected=method==='troll';
    if (method==='deep') {
      if (this.deepDrop) return;
      this.lightRig={rod:this.rodId,sinker:this.sinkerGrams};
      this.setMethod('bottom');
      this.deepDrop=true; this.rodId='deep'; this.sinkerGrams=500;
      return;
    }
    if (this.deepDrop) {
      this.deepDrop=false; this.rodId=this.lightRig.rod; this.sinkerGrams=this.lightRig.sinker;
    }
    if (this.trollSelected) {
      this.method='lure';
      this.chooseBait('minnow');
      return;
    }
    if (method===this.method) return;
    this.method=method;
    if (!this.baitFits(this.bait,method)) {
      const compatible=this.baits.filter(b=>this.baitFits(b,method));
      const remembered=compatible.find(b=>b===this.readyBaitChoices[b.method] && this.baitInStock(b));
      this.baitId=(remembered ?? compatible.find(b=>this.baitInStock(b)) ?? compatible[0]).id;
    }
  },
  beginCast(attempt, rigBait='none') {
    const {angle,range,startLoad,point,quick}=attempt;
    this.angle=angle; this.castFrom=FishingStation.origin; this.castTo=point;
    this.throwRange=Math.hypot(point.x-this.castFrom.x,point.z-this.castFrom.z);
    this.castStartLoad=startLoad;
    this.throwLoad=quick ? .38+.62*Math.sqrt(range/this.rod.range) : startLoad;
    this.backTime=quick ? .16 : 0;
    this.strokeTime=.14+.08*this.throwLoad;
    const grip=FishingStation.grip, height=Math.max(.5,grip[1]-Waves.height(grip[0],grip[2])+.28*this.rod.length);
    // Time for a throw at a shallow launch angle to fall from rail height to water.
    this.flightTime=Math.sqrt(2*(height+.32*this.throwRange)/9.81);
    this.floatWatch=0; this.lastRetrieveRange=this.throwRange;
    this.target={...this.castFrom}; this.interest=0; this.unanswered=false; this.threshold=2.8+voyageRandom()*2.2;
    this.reelAge=0; this.pauseAge=0; this.flash=0; this.lureDepth=0; this.waterGearHint=this.lureMotionHint='';
    this.transition('cast',cues.castAway);
    this.rigBait=rigBait;
    FishingHUD.update(0);
  },
  requestCast() {
    if (this.pendingCast) return;
    this.castBaitFailure=null;
    this.castError='';
    const bait=this.bait, origin=FishingStation.origin, angle=FishingStation.bearing, range=this.plannedRange;
    const neutral=angle+FishingStation.aim;
    const attempt={angle,range,startLoad:this.castLoad,quick:!this.measuringCast,point:this.castPoint(origin,angle,range)};
    if (this.trollSelected) {
      if (!this.trollingWaterOpen || !this.overWater(attempt.point)) {
        this.castError=cues.trollOpenWater;
        return;
      }
      this.troll={scope:0,waterSpeed:0};
    }
    if (bait.method==='lure') { this.beginCast(attempt); return; }
    this.pendingCast=attempt;
    Ledger.change(draft=>{
      if (this.pendingCast!==attempt || this.phase!=='ready' || this.bait!==bait) throw new Error(cues.castCancelled);
      if (!draft.fishMarket.bait[bait.id]) {
        attempt.emptyBait={revision:draft.revision,archiveId:draft.archiveId,epoch:draft.navigation.epoch};
        throw new Error(anglingText('outOfBait',{bait:bait.name},'zh'));
      }
      const from=FishingStation.origin, heading=FishingStation.bearing+FishingStation.aim;
      if (from.x!==origin.x || from.z!==origin.z || angWrap(heading-neutral)!==0) {
        const dx=attempt.point.x-from.x, dz=attempt.point.z-from.z;
        const metres=Math.round(Math.hypot(dx,dz));
        const initialCourse=Math.atan2(attempt.point.x-origin.x,attempt.point.z-origin.z);
        // Keep the accepted wind offset, and turn only as much as the fixed point moved off the working bearing.
        const direction=angle+angWrap(Math.atan2(dx,dz)-initialCourse);
        const aim=angWrap(heading-direction), limit=FishingStation.aimLimit;
        // The hull transform is Float32; do not reject the edge for round-off.
        if (metres<5 || metres>this.rod.range || Math.abs(aim)>limit+2**-20)
          throw new Error(cues.castOutOfReach);
        attempt.angle=heading-clamp(aim,-limit,limit);
      }
      // The accepted throw and its debit start together. While the store commits,
      // the line may fly but the hook cannot start fishing.
      const portions=this.deepDrop ? Math.min(STRING_HOOKS,draft.fishMarket.bait[bait.id]) : 1;
      draft.fishMarket.bait[bait.id]-=portions;
      this.baitedHooks=portions; this.currentFeed=null;
      this.beginCast(attempt,'baited');
    }).catch(error=>{
      if (this.pendingCast===attempt) {
        if (this.phase==='cast') this.reset();
        this.castError=error.message;
        if (attempt.emptyBait) this.castBaitFailure={...attempt.emptyBait,bait,message:this.castError};
      }
    }).finally(()=>{
      if (this.pendingCast===attempt) this.pendingCast=null;
      FishingHUD.update(0);
    });
  },
  actionDown() {
    if (this.phase==='sound') { FishingLead.retrieve(); return; }
    if (this.phase==='off' || this.phase==='cast' || this.held || this.pendingCast ||
        (this.phase==='retrieve' && this.troll)) return;
    if (this.phase==='ready' && this.outOfBait) { this.replaceEmptyBait(); return; }
    if (this.deepWaiting && DeepLine.running) { DeepLine.brake(); return; }
    this.held=true;
    if (this.phase==='ready') {
      this.castPressAge=0;
    } else if (this.deepWaiting) {
      this.message=cues.deepWind;
    } else if (this.phase==='wait') {
      if (this.take?.elapsed<0) { this.held=false; return; }
      if (this.take && this.retryBait(true)) return;
      if (!this.take) {
        const early=!FirstBiteLesson.needsReminder ? '' : this.method==='float' ? cues.liftedFloat : cues.liftedLead;
        this.reset(); this.castError=early; FishingSound.play('lift');
        return;
      }
      this.spookTake();
      this.lose(this.method==='bottom'?cues.bottomEarly:cues.floatEarly,'lift');
    } else if (this.phase==='retrieve') {
      this.flash=this.pauseAge>.24 ? 1 : this.flash; this.reelAge=0; this.pauseAge=0;
    } else if (this.phase==='bite') {
      this.setHook();
    } else if (this.phase==='landed' || this.phase==='lost') {
      if (this.keepPlan) this.keepCatch();
      else if (this.phase==='landed' && this.alongside(this.catchFish)) { this.releaseCatch(); return; }
      this.reset();
    }
  },
  // How a big fish comes home: swung aboard, lashed along the far side of a
  // boat too small to lift it, or not at all when that side is taken.
  get keepPlan() {
    const fish=this.catchFish;
    if (this.phase!=='landed' || !this.alongside(fish) || !fish.voyageReceipt) return null;
    return fish.weight<=Boat.ship.hoistKg ? 'hoist' : FishMarket.lashedFish() ? null : 'lash';
  },
  keepCatch() {
    const fish=this.catchFish, plan=this.keepPlan;
    FishMarket.recordCatch(fish.voyageReceipt+'.kept',fish,null,true,plan==='lash').then(receipt=>{
      const load=receipt?.crossedRating ? ' '+anglingText('catchOverload',{load:Number(receipt.afterKg.toFixed(2)),limit:receipt.capacityKg}) : '';
      toast(receipt?.kept ? anglingText(plan==='lash'?'catchLashed':'catchHoisted',{fish:fishName(fish.species)})+load : anglingText('catchStoreUnconfirmed'));
    }).catch(error=>toast(anglingText('catchNotSaved',{error:error.message})));
  },
  releaseCatch() {
    const fish=this.catchFish;
    if (this.phase!=='landed' || !this.alongside(fish)) return;
    FishingVisual.release(fish);
    if (fish.voyageReceipt) {
      const release=VoyageLog.fishEvent(fish.voyageReceipt,anglingText('releasedFish',{fish:fish.species.name},'zh'));
      Ledger.change(draft=>VoyageLog.merge(draft.logbook,release)).catch(error=>toast(anglingText('releaseNotSaved',{error:error.message})));
    }
    this.reset();
  },
  get waterColumn() {
    if (this.deepDrop) return fishingBedAt(this.target).depth;
    const x=this.target.x-Waves.originX, z=this.target.z-Waves.originZ;
    return Math.max(0,Waves.height(x,z)-Islands.heightAt(x,z));
  },
  get bottomDepth() {
    if (!this.target) return 0;
    const surface=Waves.height(this.target.x-Waves.originX,this.target.z-Waves.originZ);
    return Math.max(0,surface-this.sinkerY-.12);
  },
  get hookDepth() {
    if (this.method==='bottom') return this.bottomDepth;
    return this.method==='float' ? this.floatDepth : this.lureDepth;
  },
  sampleLureWater() {
    const point=FishingRodMotion.waterPoint(false);
    return {tick:S.t,point,column:point[1]-Islands.heightAt(point[0],point[2])};
  },
  get scopedLureWater() {
    return this.method==='lure' && (this.phase==='retrieve' || this.phase==='bite') && this.lureWater?.tick===S.t ? this.lureWater : null;
  },
  get biteDepth() { return this.biteDepthAt(); },
  biteDepthAt(point) {
    const travel=smooth(0,.38,this.age)*(this.method==='bottom'?-.18:this.method==='float'?.27:.18);
    const depth=this.hookDepth+travel;
    // After a float slides sideways, the drawn hook and the strike share its real seabed.
    const column=this.method==='float' && point ? point[1]-Islands.heightAt(point[0],point[2]) :
      this.scopedLureWater?.column ?? this.waterColumn;
    return bedLimitedDepth(this.method==='bottom'?Math.max(0,depth):depth,column);
  },
  get strikeBlend() { return 1-smooth(0,1.2+.65*clamp(this.strikeDepth-1,0,8),this.age); },
  setHook() {
    const fish=this.catchFish, school=this.school, near=this.nearness();
    const point=FishingRodMotion.waterPoint(), [x,water,z]=point;
    const strike={x:x+Waves.originX,z:z+Waves.originZ};
    const displaced=strike.x!==this.target.x || strike.z!==this.target.z;
    const startled=displaced ? this.closestSchool(strike.x,strike.z,s=>this.nearness(s,strike)>0) : school;
    FishingEcology.disturb(startled,.4*(displaced ? this.nearness(startled,strike) : near));
    // Keep landing pressure with a matching school from the original take.
    fish.school=near>0 && (fish.species===school.species || fish.species===school.predator) ? school : null;
    const feeding=this.take?.feedingSchool;
    if (!fish.school && feeding && this.nearness(feeding)>0)
      fish.school=this.closestSchool(this.target.x,this.target.z,s=>s===feeding);
    fish.bite.strikeDelay=Math.round(this.age*100)/100;
    this.tension=.45; this.stamina=1; this.strain=0; this.slack=0; this.tailPhase=this.pursuit?.beat ?? 0;
    this.rodLift=0; this.liftTarget=0; this.rodLiftRetry=false;
    this.dragIndex=1; this.appliedDrag=0; this.towLoad=0; this.towedMetres=0;
    const grip=FishingStation.grip;
    this.hookAttitude=this.pursuit?{yaw:this.pursuit.yaw,pitch:this.pursuit.pitch,roll:this.pursuit.roll}:null;
    this.strikeDepth=this.biteDepthAt(point);
    this.fishDepth=this.strikeDepth;
    // The fish starts from where it carried the tackle, including a sideways take.
    this.target=strike;
    FishingRodMotion.rigSide=0;
    const origin=FishingStation.origin;
    this.angle=Math.atan2(this.target.x-origin.x,this.target.z-origin.z);
    this.distance=Math.hypot(this.target.x-origin.x,this.target.z-origin.z);
    FishingStation.fightBearing=this.angle;
    this.lineOut=Math.max(.2,Math.hypot(x-grip[0],z-grip[2],water-this.strikeDepth-grip[1])-.25);
    this.fightRandom=null;
    // newRun reverses the previous shoulder. Carry a visible sliding take
    // into the first run, while keeping the voyage draw for undirected bites.
    const shoulder=voyageRandom()<.5?-1:1;
    this.runSide=this.method!=='bottom' && Math.abs(this.take?.lastSide)>.5 ? Math.sign(this.take.lastSide) : shoulder;
    const species=this.catchFish.species;
    // A trevally still chases the bait like a pelagic fish. Only once hooked
    // does it break for the reef, so its take window and diet stay intact.
    this.fightStyle=this.fightClass!=='small' && species.id==='giant-trevally'?'reef':fishBehaviour(species);
    this.chasing=false;
    this.sideTarget=this.sidePressure=this.reefHold=this.hookWear=this.lineWear=this.hookTear=this.keelRub=this.runNumber=0;
    this.fightResponse=''; this.recoveringSlack=false;
    this.liftTravel=this.leadSpeed=0; this.floated=0;
    this.newRun();
    // Bind the visible line once at the strike. A fish turning across the
    // leader must not move a hook from one lip to the other.
    const {yaw=this.runHeading,pitch=0,roll=0}=this.hookAttitude||{};
    const [rightX,rightY,rightZ]=M4.trs([0,0,0],yaw,pitch,roll);
    this.catchFish.visualMouthSlot=(grip[0]-x)*rightX+(grip[1]-water+this.strikeDepth)*rightY+
      (grip[2]-z)*rightZ>0?1:0;
    this.transition('fight',this.deepDrop?cues.deepHooked:this.lineAssist?cues.hookedAssist:cues.hookedManual);
    if (school?.predator===species) Schools.breakParty(school.source,240);
    // A submerged take still pulls the float through the surface on the strike.
    if (this.method==='float' || this.strikeDepth<.22)
      fishingSplash(this.target.x,this.target.z,this.strikeDepth<.22?.8:.38,'hook');
    FishingSound.play('hook');
  },
  actionUp(playerRelease=false) {
    if (this.held && playerRelease) {
      if (this.phase==='ready') this.requestCast();
      else if (this.phase==='bite') this.setHook();
    }
    if (this.held && this.deepWaiting) FishingSound.stopSpool();
    if (this.held && this.phase==='retrieve') {
      if (this.reelAge>.32) this.flash=1;
      FishingSound.stopSpool();
      this.pauseAge=0;
    }
    this.held=false; this.assistSlipping=false;
  },
  lose(message,feedback='lost',recoveredLure=false) {
    this.held=false; this.burst=0; this.leap=0; this.tension=0;
    this.transition('lost',message); this.recoveredLure=recoveredLure; this.lineBroken=feedback==='snap';
    FishingSound.play(feedback);
  },
  biteWeight(species,ground,conditions,school,near,edge,motion='',depth,column,bedKind) {
    if (!species.food.includes(this.baitId)) return 0;
    if (this.deepDrop) return feedingWeight(species,ground,conditions,true)*
      (species.substrate ? fishingBottomWeight(species,bedKind) : column-depth<3 ? .3 : 1)*
      (depth===undefined ? 1 : fishingLayerWeight(species,depth,column,conditions.period));
    const feedingNear=near*(1-.85*(school?.alarm || 0));
    const contact=school ? this.schoolContact(school,species,depth) : 1;
    const shoal=school?.species===species ? 1+12*feedingNear*contact : school?.predator===species ?
      // A whole party works the bait together, and shoulders the small tunas off it.
      1+feedingNear*(7+12*edge)*contact*(school.party ? 7 : 1) : 1;
    const liveBait=species.trophy && this.baitId==='live-scad' ? 2.5 : 1;
    const response=motion && lurePresentations[this.baitId]?.[species.fight]===motion ? 2.75 : 1;
    const substrate=this.method==='bottom' ? fishingBottomWeight(species,bedKind) : 1;
    const layer=depth===undefined ? 1 : fishingLayerWeight(species,depth,column,conditions.period);
    return feedingWeight(species,ground,conditions)*shoal*liveBait*response*substrate*layer;
  },
  feedingWindow(bed=this.method==='bottom' ? fishingBedAt(this.target) : null, point=this.target) {
    // In a long drift or retrieve the hook can cross a boundary. Only rescan the
    // roster when the ground, tackle or feeding conditions actually change.
    const water=fishingGroundAt(point), deep=this.deepDrop, c=fishingConditions(), prev=this.currentFeed;
    this.waterGround=water;
    // Fish on the polar slope stay put when the ice above them draws back.
    const ground=deep && water.id==='south-polar-open-water' ? 'south-polar-drift' : water.id;
    this.nextFeedCheck=this.age+1;
    const bedKind=bed?.kind ?? null;
    if (prev && prev.ground===ground && prev.bait===this.baitId && prev.method===this.method && prev.deep===deep && prev.bedKind===bedKind &&
        prev.conditions.period===c.period && prev.conditions.weather===c.weather && prev.conditions.waterC===c.waterC) return prev;
    const pool=this.species.filter(f=>this.biteWeight(f,ground,c,null,0,0,'',undefined,undefined,bedKind)>0);
    return this.currentFeed={ground,bait:this.baitId,method:this.method,deep,bedKind,conditions:c,pool};
  },
  schoolContact(school,species,depth) {
    if (depth===undefined || this.method==='bottom') return 1;
    const layer=(school.dip||0)+.32;
    if (species===school.species) return 1-smooth(.32,1.65,Math.abs(depth-layer));
    // A hunter works below the shoal. Skimming lures still draw a chase.
    if (species===school.predator && this.method==='float') return .35+smooth(0,1.1,depth-layer);
    return 1;
  },
  surfaceFeed(school) {
    const rise=school?.rise;
    if (!rise || this.method==='bottom' || school.scatter || school.dip>.35) return 0;
    const offset=Math.hypot(Globe.dx(this.target.x-rise.x),this.target.z-rise.z);
    return (1-smooth(1,6,S.simT-rise.at))*(1-smooth(.5,2,this.hookDepth))*
      (1-smooth(school.radius,school.radius*2.5,offset))*(1-(school.source?.boatAlarm || 0));
  },
  beginBite() {
    // At the hook, use one seabed sample for both substrate and water column.
    const hookBed=this.method==='bottom' ? fishingBedAt(this.target) : null;
    const {ground,conditions,pool,bedKind}=this.feedingWindow(hookBed), school=this.school;
    const near=this.nearness(), surveyed=this.feedingSchool(pool) ?? school;
    const passing=this.lateFeedingSchool(pool), feeding=passing ?? surveyed;
    const feedingNear=feeding===school ? near : this.nearness(feeding);
    const radius=feeding ? Math.hypot(feeding.x-this.target.x,feeding.z-this.target.z)/feeding.radius : 0;
    const edge=smooth(.12,.75,radius)*(1-smooth(1.1,2.15,radius));
    const motion=this.retrieveMotion;
    const depth=this.hookDepth, column=hookBed?.depth ?? this.waterColumn;
    // A surface take favours the fish actually breaking water. A hunter
    // working below the ball still follows the deeper edge of the school.
    const surface=this.surfaceFeed(feeding)*feedingNear;
    const species=pickFeedingFish(s=>this.biteWeight(s,ground,conditions,feeding,feedingNear,edge,motion,depth,column,bedKind)*
      (s===feeding?.species ? 1+surface*2 : 1),voyageRandom,pool,2);
    // Nothing that eats this bait came by at the hook's depth.
    this.unanswered=!species;
    if (!species) { this.interest=0; return; }
    // A recent rise tells us what size of forage is actually within reach.
    // Large hunters patrol the outside, retreating when the school scatters.
    const sample=voyageRandom();
    let length=lerp(...species.length,sample**1.32);
    if (surface>0 && species===feeding.species)
      length=lerp(length,feeding.rise.length,surface*.80);
    if (species===feeding?.predator && !feeding.scatter && this.method!=='bottom') {
      const lane=edge*feedingNear*this.schoolContact(feeding,species,depth)*(1-(feeding.pressure||0));
      length=lerp(length,lerp(...species.length,Math.sqrt(sample)),lane*.70);
    }
    const weight=species.mass*length**3*(.92+voyageRandom()*.16);
    const kind=fishBehaviour(species), profile=fishBehaviourNotes[kind];
    const maturity=(length-species.length[0])/(species.length[1]-species.length[0]);
    const caution=near*Math.max(school?.alarm || 0,school?.pressure || 0);
    // A fuller mouthful takes a smaller fish longer. A recently scattered
    // school samples cautiously and will spit an unattended bait sooner.
    const duration=profile.takeTime*(1.06-.14*maturity+.20*caution);
    const window=profile.strikeWindow*(.96+.08*maturity-.16*caution);
    // Project the approach onto screen-right (the cast faces down its own bearing).
    const cross=school ? Math.cos(this.angle)*(this.target.x-school.x)-Math.sin(this.angle)*(this.target.z-school.z) : 0;
    const side=Math.abs(cross)>.12 ? -Math.sign(cross) : voyageRandom()<.5?-1:1;
    const take={species,length,weight,visualSeed:Math.floor(fishingSkinRandom()*4294967296),kind,side,elapsed:0,duration,window};
    if (!passing && feeding!==school && (feeding.species===species || feeding.predator===species)) take.feedingSchool=feeding;
    if (this.method!=='lure') { this.take=take; return; }
    // Pursuit starts outside the lure's wake. Ambush feeders rise from below;
    // fast pelagics cut across it. Keep the same eligible individual through the strike.
    const low=kind==='reef' || kind==='bottom', flank=kind==='leap' || kind==='glide';
    const lateral=side*(flank?1.7:.52)*(.85+.25*length);
    const astern=(low?.8:species.trophy?3.4:1.65)+.32*length;
    const sin=Math.sin(this.angle), cos=Math.cos(this.angle);
    let x=this.target.x+sin*astern+cos*lateral, z=this.target.z+cos*astern-sin*lateral;
    if (!this.overWater({x,z})) { x=this.target.x; z=this.target.z; }
    const lx=x-Waves.originX,lz=z-Waves.originZ;
    const water=Waves.height(lx,lz), approachColumn=water-Islands.heightAt(lx,lz);
    if (approachColumn<=0) { this.interest=0; return; }
    const approachDepth=Math.min(Math.max(.04,approachColumn-.08),Math.max(.08,this.hookDepth)+(low?1.65:.76)+.45*length);
    // Submerged ledges can leave less room than the usual approach clearance.
    this.pursuit={take,x,z,y:water-(approachDepth<approachColumn?approachDepth:.6*approachColumn),yaw:Math.atan2(this.target.x-x,this.target.z-z),
      pitch:-.18,beat:0,roll:0,age:0,away:0,steady:0};
  },
  dismissPursuit() {
    const p=this.pursuit;
    if (!p || p.away) return;
    // If the lure was in its mouth, detach from that exact place before it wheels away.
    if (this.take) {
      const pose=FishingVisual.pursuitPose();
      p.x=pose.mouth[0]+Waves.originX; p.y=pose.mouth[1]; p.z=pose.mouth[2]+Waves.originZ;
    }
    p.away=.001;
  },
  swimPursuit(dt, [lx,surface,lz]=FishingRodMotion.waterPoint(), waterEffect=true) {
    const p=this.pursuit, fish=p.take, length=fish.length;
    let dx=lx-(p.x-Waves.originX), dz=lz-(p.z-Waves.originZ);
    const committed=this.interest>=this.threshold*.82;
    // A big hunter shadows the lure from below and behind, then rises to take it.
    const shadowing=fish.species.trophy && !committed && !this.take && !p.away;
    const hookY=surface-this.hookDepth-(shadowing ? .20*length : 0);
    let dy=hookY-p.y;
    const fast=fish.kind==='run' || fish.kind==='leap', low=fish.kind==='bottom' || fish.kind==='reef';
    const oldBeat=p.beat; p.age+=dt;
    if (p.away) {
      p.away+=dt;
      if (p.away>2.2) { this.pursuit=null; return; }
      p.yaw+=fish.side*dt*2.9*(1-smooth(.1,1.3,p.away));
      dx=Math.sin(p.yaw); dz=Math.cos(p.yaw); dy=-.66;
    }
    // A small schooling fish can lose ground on a fast retrieve. The pause in
    // a stop-and-go retrieve gives its mouth time to close the remaining gap.
    const distance=Math.hypot(dx,dy,dz);
    const nearby=1-smooth(.13,1.3,distance);
    const speed=p.away?2.1+length:(fast?2.85:low?1.76:1.61)+Math.min(1.25,length*.66);
    if (!p.away && !this.take) {
      const heading=Math.atan2(dx,dz), delta=angWrap(heading-p.yaw);
      if (Math.hypot(dx,dz)>.035) p.yaw+=delta*Math.min(1,dt*(fast?8:5));
      p.roll=lerp(p.roll,clamp(delta,-.68,.68)*.73,1-Math.exp(-dt*6));
    } else if (this.take && !p.away) {
      // The jaw stays on the lure while the body turns across the line.
      const across=(this.takeCue()?.side||0)*.95;
      const desired=this.angle+Math.PI+across;
      p.yaw+=angWrap(desired-p.yaw)*(1-Math.exp(-dt*3.8));
      p.roll*=Math.exp(-dt*3);
    }
    if (p.away || !this.take) {
      const available=p.away?speed*dt:Math.max(0,distance-(committed?0:shadowing?.75:.23));
      const travel=Math.min(speed*dt,available)/Math.max(.001,distance);
      const next={x:p.x+dx*travel,z:p.z+dz*travel};
      if (this.overWater(next)) { p.x=next.x; p.z=next.z; }
      const x=p.x-Waves.originX,z=p.z-Waves.originZ;
      const localWater=Waves.height(x,z), bed=Islands.heightAt(x,z);
      if (localWater<=bed) {
        this.pursuit=null;
        if (!p.away) this.interest=0;
        return;
      }
      const ceiling=localWater-.018+(p.away?0:nearby*Math.max(0,.018-this.hookDepth));
      const floor=bed+.035;
      p.y=floor<=ceiling ? clamp(p.y+dy*travel,floor,ceiling) : bed+.6*(localWater-bed);
      const pitch=p.away?.43:-Math.atan2(dy,Math.max(.05,Math.hypot(dx,dz)));
      p.pitch=lerp(p.pitch,clamp(pitch,-.68,.72),1-Math.exp(-dt*4.5));
      if (!p.away && committed && Math.hypot(lx-x,lz-z,hookY-p.y)<.042)
        this.take=fish;
    } else p.pitch=lerp(p.pitch,-.035,1-Math.exp(-dt*3));
    p.beat+=dt*(5.6+1.55*speed+(this.take?1.8:nearby))*Math.min(1.45,1.13/Math.sqrt(Math.max(.24,length)));
    if (waterEffect && Math.floor(oldBeat/TAU)!==Math.floor(p.beat/TAU)) {
      const pose=FishingVisual.pursuitPose(), tail=.40*length;
      const tx=pose.p[0]-Math.sin(p.yaw)*tail,tz=pose.p[2]-Math.cos(p.yaw)*tail;
      const tailY=pose.p[1]+Math.sin(p.pitch)*tail;
      const tailWater=Waves.height(tx,tz);
      if (tailY+.09*length>tailWater-.035 && Islands.heightAt(tx,tz)<Math.min(-.38,tailWater))
        Fish.surfaceRing(tx,tz,Math.sin(p.yaw),Math.cos(p.yaw),0,p.beat,clamp(.39+.27*length,.4,.94));
    }
  },
  takeCue() {
    const take=this.take;
    if (!take) return null;
    const {kind}=take, ready=this.phase==='bite', floating=this.method==='float';
    if (ready) {
      const grip=smooth(0,.27,this.age);
      return {kind,ready,strength:.68+.32*grip,side:take.lastSide*(1+(1-Math.abs(take.lastSide))*grip),text:this.message};
    }
    if (take.elapsed<0) return null;
    const t=take.elapsed/take.duration;
    const tap=(start,width)=>smooth(start,start+width*.35,t)*(1-smooth(start+width*.35,start+width,t));
    let strength,travel=0,text,peckGrip=false;
    switch (kind) {
      case 'shoal': {
        const second=tap(.40,.36);
        peckGrip=second>.5;
        strength=.48*tap(0,.28)+.73*second;
        text=floating?(t<.4?cues.floatFirstTap:cues.floatSecondTap):cues.tipNibble;
        break;
      }
      case 'bottom':
        strength=.82*smooth(0,.60,t)*(1-.32*smooth(.68,1,t));
        text=floating?cues.floatLift:cues.tipLift;
        break;
      case 'reef':
        strength=.93*tap(.02,.35)+.30*smooth(.70,1,t); travel=.26*smooth(.60,1,t);
        text=floating?cues.floatKnock:cues.tipKnock;
        break;
      case 'glide':
        travel=.84*smooth(0,.90,t); strength=.45*travel;
        text=floating?cues.floatSideways:cues.tipSideways;
        break;
      case 'leap':
        travel=.88*tap(.01,.66); strength=.62*travel+.24*smooth(.68,1,t);
        text=floating?cues.floatGlance:cues.lureGlance;
        break;
      case 'run':
        travel=smooth(.02,.83,t); strength=.76*travel;
        text=floating?cues.floatRunning:cues.lureChase;
        break;
    }
    if (this.method==='bottom') {
      // The heavier lead keeps its station, but a tentative touch transmits less movement.
      strength*=1-.30*smooth(15,90,this.sinkerGrams);
      if (kind==='shoal') text=cues.tipTaps;
      else if (kind==='leap' || kind==='run') text=cues.tipDraw;
    }
    return {kind,ready,strength,side:take.side*travel,text,peckGrip};
  },
  retryBait(early) {
    const fish=this.take;
    if (voyageSlot!=='free' || fish.retryMessage || !this.currentFeed.pool.includes(fish.species)) return false;
    // Pulling against a filefish holding soft bait loosens it on the hook.
    // A bump, an idle miss, or a tug between the two pecks leaves it attached.
    if (early && this.method==='float' && this.rigBait==='baited' && !FirstBiteLesson.session &&
        fish.species.pecksOff?.includes(this.baitId) && this.takeCue()?.peckGrip) fish.loosenedBait=true;
    // Keep the rig in the water. Re-entering wait through transition would drop the sinker again.
    this.held=false;
    this.catchFish=null;
    this.phase='wait';
    fish.retryMessage=early?cues.earlyRetry:cues.spatRetry;
    this.message=fish.retryMessage;
    fish.elapsed=-2.1;
    this.nextFeedCheck=0;
    FishingSound.play('spit');
    return true;
  },
  loseBait() {
    this.catchFish=null;
    this.lose(t('fish-sales','baitStolen'),'spit');
    this.rigBait='stolen';
  },
  spookTake(message=cues.lureJumpedFree) {
    this.spookMessage=message;
    FishingEcology.disturb(this.school,.20*this.nearness());
    this.dismissPursuit(); this.take=null; this.interest=0;
  },
  usesWideHook(method=this.method) {
    return this.wideHook && !this.deepDrop && method!=='lure' && !FirstBiteLesson.session;
  },
  wideHookBlocks(species,length,method=this.method) {
    return this.usesWideHook(method) && species.hookGape!==undefined && length*species.hookGape<WIDE_HOOK_OPENING;
  },
  waitForFloatWater() {
    // Count only wet approach time, and end any take already in progress.
    if (this.take) { this.take=null; this.interest=0; }
    this.message=this.waterGearHint=cues.waterGone;
  },
  commitTake(takesBait=false) {
    // A retrieve or sideways take can cross the feeding ground before the bait is swallowed.
    const floating=this.method==='float';
    const hook=takesBait || ((floating || this.method==='lure') && FishingRodMotion.rigSide)
      ? FishingRodMotion.waterPoint() : null;
    const sideWater=floating && hook ? hook[1]-Islands.heightAt(hook[0],hook[2]) : null;
    // A returning fish must reach the bait itself, not just the float above it.
    if (sideWater!==null && sideWater<=(takesBait ? this.hookDepth : 0)) {
      this.waitForFloatWater();
      return;
    }
    const point=hook ? {x:hook[0]+Waves.originX,z:hook[2]+Waves.originZ} : this.target;
    const take=this.take, {ground,conditions,pool}=this.feedingWindow(undefined,point), {species,length,weight,kind}=take;
    if (!pool.includes(species)) {
      this.dismissPursuit(); this.take=null; this.interest=0;
      if (hook) this.nextFeedCheck=0;
      return;
    }
    if (takesBait) {
      this.loseBait();
      return;
    }
    // The fish can touch a wide hook before discovering it cannot take it.
    // Keep built-in lure hooks, the lesson and uncalibrated fish on stock rules.
    if (this.wideHookBlocks(species,length)) {
      this.take=null; this.interest=0; return;
    }
    if (this.deepDrop) { DeepLine.hookUp(take); return; }
    const depth=this.hookDepth, recordedDepth=sideWater===null ? depth : bedLimitedDepth(depth,sideWater);
    this.take.lastSide=this.takeCue().side;
    const learning=voyageSlot==='free' && Object.values(this.records).reduce((n,r)=>n+r.count,0)<3;
    this.biteWindow=take.window+(learning?1.65:0);
    this.catchFish={species,length,weight,visualSeed:specimenVisualSeed(this.take),
      bite:{ground,hour:Weather.hour,...conditions,bait:this.baitId,method:this.method,rod:this.rodId,takeKind:kind}};
    if (this.troll) this.catchFish.bite.trolling=true;
    if (floating) this.catchFish.bite.floatSetting=this.floatSetting;
    this.catchFish.bite.depth=Math.max(0,Math.round(recordedDepth*100)/100);
    if (this.method==='bottom') {
      this.catchFish.bite.bedKind=fishingBedAt(this.target).kind;
      this.catchFish.bite.sinkerGrams=this.sinkerGrams;
      this.catchFish.bite.bottomState=this.bottomState;
    }
    if (floating) this.held=false;
    this.transition('bite',floating?cues.floatStrike:cues.tipStrike);
    FirstBiteLesson.committed(this.method,()=>this.take===take,this.held);
    if (floating || depth<.22) {
      const [x,,z]=hook ?? FishingRodMotion.waterPoint();
      fishingSplash(x+Waves.originX,z+Waves.originZ,.42);
    }
    FishingSound.play('bite');
  },
  nearness(s=this.school,point=this.target) {
    if (!s) return 0;
    return 1-smooth(s.radius*.55,s.radius*2.5,Math.hypot(s.x-point.x,s.z-point.z));
  },
  get lureStroke() {
    if (this.phase!=='retrieve') return 0;
    const cycle=this.reelAge%.78;
    const pull=this.held ? smooth(0,.11,cycle)*(1-smooth(.11,.44,cycle)) : 0;
    return Math.max(pull,this.jerkStroke);
  },
  get retrieveMotion() {
    if (this.phase!=='retrieve') return '';
    if (this.troll) return this.troll.waterSpeed>0?'swim':'';
    if (this.jerkAge>=.045 && this.jerkAge<.48) return 'twitch';
    if (this.held) {
      if (this.reelAge>=.6) return 'swim';
      return this.reelAge>=.10 && this.flash>.4 ? 'twitch' : '';
    }
    return this.reelAge>=.24 && this.pauseAge>=.12 && this.pauseAge<=1.55 ? 'pause' : '';
  },
  advanceFeed(dt,hookPoint,floatColumn) {
    const refresh=this.age>=this.nextFeedCheck, feed=refresh ? this.feedingWindow() : this.currentFeed;
    const fish=this.take || this.pursuit?.take;
    if (fish && !this.pursuit?.away && !feed.pool.includes(fish.species)) {
      // A fish already holding a sideways bait can still be in its original grounds.
      if (refresh) {
        fish.sideFeed=null;
        if (this.take && FishingRodMotion.rigSide && this.method==='float') {
          const [x,y,z]=FishingRodMotion.waterPoint();
          const ground=fishingGroundAt({x:x+Waves.originX,z:z+Waves.originZ}).id;
          if (this.biteWeight(fish.species,ground,feed.conditions,null,0,0)>0 &&
              y>Islands.heightAt(x,z)) fish.sideFeed=feed;
        }
      }
      if (fish.sideFeed!==feed) {
        this.dismissPursuit(); this.take=null; this.interest=0;
      }
    }
    if (this.pursuit) this.swimPursuit(dt,hookPoint);
    if (!feed.pool.length && !this.take) {
      this.interest=0;
      if (!this.deepDrop) this.message=journalZh['noFish'];
      return;
    }
    if (this.take) {
      this.take.elapsed+=dt;
      // The same fish must return and grip the loosened bait again. No new roll.
      const takesBait=this.take.loosenedBait && this.takeCue()?.peckGrip;
      if (takesBait || this.take.elapsed>=this.take.duration) this.commitTake(takesBait);
      else this.message=this.takeCue()?.text ?? this.take.retryMessage;
      return;
    }
    if (this.age<this.spookedUntil) {
      this.message=this.spookMessage;
      return;
    }
    if (this.method==='float' && !this.interest) this.message=cues.floatSettle;
    const near=this.nearness(), school=this.school;
    // Count the same eligible neighbours as the picker, including a group
    // that swims up to a waiting hook after the initial survey.
    const feeding=this.deepDrop ? null : this.feedingSchool(feed.pool) || this.lateFeedingSchool(feed.pool);
    // A cast into the middle scatters the school. Most of it flees for a
    // few seconds, though a bold fish can still turn back to the bait.
    // A deep presentation can still reach the hunter below the forage.
    const startled=feeding ? Math.max(feeding.alarm || 0,feeding.source?.boatAlarm || 0) : 0;
    const contact=feeding ? Math.max(
      feed.pool.includes(feeding.species) ? this.schoolContact(feeding,feeding.species,this.hookDepth) : 0,
      feed.pool.includes(feeding.predator) ? this.schoolContact(feeding,feeding.predator,this.hookDepth) : 0) : 0;
    const feedingNear=this.nearness(feeding)*(1-.55*smooth(0,.65,startled))*contact;
    // A cast just outside a recent surface break reaches an active shoal.
    // Do not reward splashing into the school or presenting an inedible bait.
    const surfaceRun=feeding && feed.pool.includes(feeding.species) ? this.surfaceFeed(feeding) : 0;
    const affinity=lerp(.90,1.20,feedingNear)+.48*feedingNear*surfaceRun;
    let attraction=this.deepDrop ? DeepLine.presentation : this.method==='bottom' && this.bottomState==='rolling'?.56:1;
    const drawing=this.troll ? this.troll.waterSpeed>0 : this.held;
    if (this.method==='lure') {
      if (this.baitId==='popper') {
        attraction=this.held ? .47+1.65*this.lureStroke+.35*this.flash :
          this.flash*1.65*Math.max(0,1-this.pauseAge/1.8);
      } else if (this.baitId==='feather') {
        attraction=this.held ? .71+.89*this.lureStroke :
          this.flash*(.8+1.15*smooth(.03,.34,this.lureDepth));
      } else {
        const tail=this.baitId==='jig' ? .94 : this.baitId==='spoon' ? .70 : .32;
        attraction=drawing ? (this.baitId==='minnow'?1.28:.93)+.55*this.flash :
          this.flash*(.5+tail)*Math.max(0,1-this.pauseAge/2.7);
      }
    }
    if (this.method==='lure') {
      attraction+=1.35*this.jerkStroke;
      if (drawing) attraction*=.82+.18*this.lureDrive;
    }
    // A motionless float out over featureless water depends on a stray
    // feeder. Shallow banks, a worked lure and settled bottom bait offer cover
    // or movement even when the nearest shoal won't take this bait.
    // A shelf edge grades into open water. Drifting across one contour
    // shouldn't divide the feeding rate by five in a single frame.
    const search=floatColumn===undefined ? .46 : lerp(.46,.09+.20*near,smooth(10,16,floatColumn));
    if (this.pursuit?.take.species.trophy && !this.pursuit.away) {
      // It has seen plenty of bait swim past. Only one that darts or falters is worth the rush.
      const p=this.pursuit, change=Math.max(this.jerkStroke,this.flash);
      p.steady=change>.35 ? 0 : p.steady+dt;
      attraction*=.38+1.5*smooth(.2,.8,change);
      if (p.steady>4.6) { this.dismissPursuit(); this.interest=Math.min(this.interest,this.threshold*.2); return; }
    }
    this.interest+=dt*(search+feedingNear*.85)*affinity*attraction*(1-.32*Weather.cur.storm)*(1-.38*near*(school?.pressure||0));
    if (this.method==='lure' && !drawing && this.pauseAge>2.5 && this.jerkAge>.7)
      this.interest=Math.max(0,this.interest-.78*dt);
    if (this.pursuit && !this.pursuit.away) {
      if (!drawing && this.pauseAge>3 && this.interest<this.threshold*.32) this.dismissPursuit();
      else this.message=this.pursuit.steady>1.6?cues.lureIgnored:this.hookDepth<.55?cues.lureFollower:cues.feelLine;
    }
    const lure=this.method==='lure';
    if (!this.pursuit && this.interest>=this.threshold*(lure?.43:.82)) {
      this.beginBite();
      if (this.take) this.message=this.takeCue().text;
    }
  },
  nearbyCover() {
    // A grouper can reach a wet upslope in one run. Beside sandbanks and
    // out in deep water it can still sound, but has nowhere to lodge the line.
    const x=this.target.x-Waves.originX,z=this.target.z-Waves.originZ,bed=Islands.heightAt(x,z);
    if (bed < -6 || bed > -.38) return null;
    const island=Islands.nearestShore(x,z).I;
    if (!island || island.silt || !(island.type===1 || island.type===3 || island.outerSkerry)) return null;
    let best=null, rise=.32;
    const reach=2.6+Math.min(1.5,this.catchFish.length);
    for (const offset of [-2.1,-1.45,-.75,.75,1.45,2.1]) {
      const a=this.angle+offset, cx=x+Math.sin(a)*reach, cz=z+Math.cos(a)*reach;
      const y=Islands.heightAt(cx,cz);
      if (y>-.48 || y-bed<=rise) continue;
      rise=y-bed;
      best={x:cx+Waves.originX,z:cz+Waves.originZ,reach,bearing:a};
    }
    return best;
  },
  get sweepingRun() {
    return this.fightClass!=='small' && this.runNumber>1 && !this.cover && !this.circling &&
      (this.fightStyle==='leap' || this.fightStyle==='run');
  },
  get turnedIn() {
    return (this.sweepingRun || this.fightStyle==='shoal' || this.fightStyle==='glide') &&
      !this.inbound && Math.cos(this.runHeading-this.angle)<-.32;
  },
  fightCue() {
    if (this.phase!=='fight' || this.stamina<.18) return null;
    const strength=this.burst;
    if (this.cover && (strength>.12 || this.reefHold>.15)) {
      const side=Math.sign(Math.sin(this.angle-this.cover.bearing)) || this.runSide;
      return {kind:'cover',side,strength:Math.max(strength,this.reefHold),
        text:side>0?cues.reefRight:cues.reefLeft};
    }
    if (strength<.13 || (this.fightStyle==='bottom' && this.runClock>this.runDuration*.5 && strength<.50)) return null;
    const side=Math.sign(Math.sin(this.angle-this.runHeading));
    if (this.fightStyle==='leap' && this.leap>this.fishDepth)
      return {kind:'leap',side,strength,text:cues.fishJump};
    if (this.fightStyle==='shoal' && this.inbound)
      return {kind:'return',side:0,strength,text:cues.fishReturning};
    if (this.turnedIn)
      return {kind:'turned',side:0,strength,text:cues.turnedIn};
    if (this.circling)
      return {kind:'circle',side,strength,text:cues.fishCircling};
    if (this.sweepingRun && Math.abs(Math.sin(this.angle-this.runHeading))>.38)
      return {kind:'cross',side,strength,text:side>0?cues.fishRight:cues.fishLeft};
    if (this.fightStyle==='shoal' || this.fightStyle==='glide')
      return {kind:'cross',side,strength,text:side>0?cues.fishRight:cues.fishLeft};
    if (this.fightStyle==='bottom' || this.fightStyle==='reef')
      return {kind:'dive',side,strength,text:cues.fishDiving};
    return {kind:'run',side,strength,text:cues.fishRunning};
  },
  newRun() {
    const fish=this.catchFish, type=fish.species.fight, bulk=1-Math.exp(-fish.weight/66);
    this.runClock=0; this.runNumber++; this.drewIn=false;
    const random=this.fightRandom ?? voyageRandom;
    // A tired pelagic fish circles below the boat, keeping the same shoulder into the turn.
    this.circling=this.fightClass!=='small' && fish.species.shape==='tuna' && this.fightStyle==='run' &&
      this.runNumber>1 && (this.distance<12 || (this.stamina<.62 && this.runNumber%2===0));
    if (!this.circling) this.runSide*=-1;
    // Trevally dart back out between attacks. A grouper keeps trying to lodge.
    const raid=fish.species.id!=='giant-trevally' || (this.runNumber%2===1 && this.distance>Boat.ship.length*.5);
    this.cover=this.fightStyle==='reef' && raid?this.nearbyCover():null;
    this.inbound=this.fightStyle==='shoal' && this.runNumber%2===0;
    const sprint=this.cover?3.15:this.fightStyle==='glide'?2.55:this.fightStyle==='shoal' && !this.inbound?1.70:type==='dive'?2.35:type==='dash'?1.90:1.38;
    this.runDuration=sprint*(1+.82*bulk)+random()*.55;
    this.runPeriod=this.runDuration+(this.fightStyle==='shoal'?.67:1.7)+1.45*bulk+random()*1.35;
    this.runPower=(type==='school'?.73:.96)+.25*bulk;
    // Each run keeps its world heading as the boat heels, yaws and travels.
    const crossing=this.fightStyle==='shoal' || this.fightStyle==='glide';
    const sweep=crossing?1.47:type==='dash'?.88:type==='jump'?.67:.43;
    const headingDraw=random();
    this.runHeading=this.angle+this.runSide*sweep*(.61+.49*headingDraw);
    // Keep every draw of the first run, then use its last draw to isolate later runs from scenery.
    this.fightRandom ??= mulberry32(Math.floor(headingDraw*0x100000000)^0xd470a31b);
    if (this.fightClass!=='small') {
      const draw=this.fightRandom;
      if (this.runNumber===1) {
        // One individual carries the same sprint and reserve through the whole fight.
        this.power=.95+.10*draw();
        const mass=Math.min(fish.weight,400);
        this.reserve=(.96+.08*draw())*smooth(12,52,mass)*(1.3+3.85*Math.log1p(mass/65));
        // A giant tuna can empty a reel in one rush. The boat has to go with it.
        const rush=fish.species.shape==='tuna' ? 20*smooth(110,240,fish.weight) : 0;
        this.runDuration=10+4*bulk+rush+draw();
        this.runHeading=this.angle+this.runSide*(.26+.24*headingDraw);
      } else {
        this.runDuration*=.78+.56*draw();
      }
      const rest=2.6+3.4*draw();
      this.runPeriod=this.runDuration+rest;
      this.runPower*=this.power;
      this.breach=this.runNumber===1 || draw()<.34;
    }
    // Cut across the wake on alternate runs, then turn back out while
    // there is still enough thrust to take line from the clutch.
    this.crossing=this.fightClass!=='small' && fish.species.id==='swordfish' && this.runNumber%2===0;
    if (this.crossing) this.runHeading=this.angle+this.runSide*1.47;
    if (this.inbound) this.runHeading=this.angle+Math.PI+this.runSide*.19;
    if (this.cover) this.runHeading=Math.atan2(this.cover.x-this.target.x,this.cover.z-this.target.z);
    if (this.circling) this.runHeading=this.angle+this.runSide*1.36;
  },
  get warningBeat() { return this.warningAge%.44; },
  warnLine(kind,dt) {
    // One pulse train in simulation time drives both the upper guides and the sound.
    // Time starts on the first pulse, including when another danger takes priority.
    const changed=kind!==this.lineWarning;
    this.lineWarning=kind;
    this.warningAge=changed || !kind ? 0 : this.warningAge+dt;
    if (kind && (changed || this.warningBeat<dt)) FishingSound.play(kind);
  },
  wetFightLine(grip,water,liftAngle=this.rodLiftAngle) {
    const x=grip[0]+Waves.originX,z=grip[2]+Waves.originZ;
    const dx=this.target.x-x,dz=this.target.z-z,range=Math.max(.01,Math.hypot(dx,dz));
    // The wet game measures the swing relative to the low working angle.
    const low=.52,high=low+liftAngle;
    const sweep=this.rod.length*(Math.cos(low)-Math.cos(high));
    const rise=this.rod.length*(Math.sin(high)-Math.sin(low));
    const drop=grip[1]-water+this.fishDepth-this.leap+rise;
    return {x,z,dx,dz,range,rise,drop,span:Math.hypot(range+sweep,drop)};
  },
  fight(dt) {
    const fish=this.catchFish, type=fish.species.fight, bulk=1-Math.exp(-fish.weight/66);
    const towing=this.fightClass!=='small';
    const oldLift=this.rodLift, oldAngle=this.rodLiftAngle;
    const loading=this.liftTarget>oldLift;
    const soundingRun=type==='dive' && !towing && !this.cover;
    const liftRate=soundingRun ? 2.4/(1+3.4*this.linePull*this.burst) : 2.4;
    this.rodLift=lerp(oldLift,this.liftTarget,-Math.expm1(-dt*(loading?liftRate:3.6)));
    this.sidePressure=lerp(this.sidePressure,this.sideTarget,-Math.expm1(-dt*3.7));
    const liftStep=this.rodLift-oldLift;
    if(this.updateRodLanding(dt))return;
    const reach=this.landingReach;
    const r=this.updateRail(dt,reach);
    if (r?.stage==='scoop') {
      const release=Math.exp(-dt*6);
      this.warnLine(null,dt); this.headShake=0;
      this.burst*=release; this.tension*=release; this.linePull*=release; this.towLoad*=release;
      this.windRate=this.payoutRate=0;
      this.assistSlipping=false;
      this.tailPhase+=dt*SCOOP_TAIL_RATE;
      if (r.netAge>=.85) this.finishLanding();
      return;
    }
    this.runClock+=dt;
    if (!r && this.runClock>=this.runPeriod) this.newRun();
    const opening=towing && this.runNumber===1;
    const cycle=clamp(this.runClock/this.runDuration,0,1);
    let drive=Math.sin(Math.PI*cycle);
    if (opening) {
      // Hold against the strike, then keep driving until the first turn.
      drive=smooth(.48,1.2,this.runClock)*(1-smooth(.86,1,cycle));
    } else if (towing && type==='dive') {
      // A fish sounding for cover bears down and holds through the middle of its run.
      drive=smooth(0,.30,cycle)*(1-smooth(.63,1,cycle));
    } else if (this.circling) drive=(.20+.80*drive)*smooth(0,.22,this.stamina);
    // Fry still kick, but a few grams cannot stall the handle like a bream.
    const lightness=1-smooth(0,.15,fish.weight);
    this.burst=Math.min(1,drive*this.runPower*(.20+.80*this.stamina))*(1-.71*lightness);
    if (r) {
      // The kick has to stretch the line against the moving rail before any
      // force reaches the rod, clutch or hull.
      const run=smooth(0,.24,r.age)*(1-smooth(.56,1,r.age/r.runTime));
      this.burst=r.stage==='run'?run*.92:r.stage==='turn'?.13*smooth(.35,1,r.age):.035;
    }
    if (this.deepDrop) DeepLine.ascent(fish,dt);
    // Far below the keel a run is a dive against the line, not a sprint along the surface.
    const plumb=this.deepDrop && !r ? .88*smooth(6,26,this.fishDepth) : 0;
    const wasClear=this.leap>Math.max(0,this.fishDepth);
    // A heavy billfish accelerates under water, breaches, then keeps travelling after re-entry.
    // A long run is not a slow-motion jump.
    const leapAt=fish.species.id==='sailfish' && this.runClock>5 ? 5.4 : 1.65;
    const air=opening ? clamp((this.runClock-leapAt)/1.48,0,1) : clamp((cycle-.14)/.54,0,1);
    const lift=towing?4*air*(1-air)*this.stamina:this.burst;
    this.leap=type==='jump' && !r && !plumb && (!towing || this.breach) ? lift*(.52+.75*fish.length)*smooth(.12,.28,this.stamina) : 0;
    // The head swings from cheek to cheek without steering the whole run.
    this.headShake=this.leap>0 ? this.burst*1.2*Math.sin(3*TAU*(opening?air:cycle)) : 0;
    const wx=this.target.x-Waves.originX, wz=this.target.z-Waves.originZ, water=Waves.height(wx,wz);
    const bottom=Math.max(0,(this.deepDrop ? fishingBedAt(this.target,water).depth : water-Islands.heightAt(wx,wz))-.10);
    const dive=this.cover?bottom:type==='dive'?1.4+2.1*bulk:type==='jump'?0:.34+.62*bulk;
    const circleDepth=this.circling ? Math.min(3.2,.30*this.distance)*this.stamina : 0;
    const runDepth=.12+circleDepth+dive*Math.min(1,this.burst*(this.cover?1.65:1));
    const sounding=towing && fish.species.id==='bluefin';
    const offBed=this.method==='bottom' || (towing && type==='dive') || sounding;
    const level=r ? .07+(r.stage==='run' ? this.burst*(type==='dive'?1.65:.45) : .07*(1-Math.abs(r.roll))) :
      lerp(runDepth,this.strikeDepth,this.strikeBlend);
    // The side of a small tired fish must reach the surface during a
    // roll. At a fixed decimetre of depth its entire flank stays submerged.
    const rolling=r?.stage==='settle' && !this.alongside(fish);
    if (rolling && (!offBed || this.fishDepth<.20)) {
      const bank=smooth(.14,r.strong?.70:.43,Math.abs(r.roll));
      const depth=fish.length*lerp(.13,.012,bank);
      this.fishDepth=lerp(this.fishDepth,depth,-Math.expm1(-dt*8));
    } else if (!offBed) this.fishDepth=r || this.circling ? lerp(this.fishDepth,level,-Math.expm1(-dt*2.2)):level;
    this.fishDepth=Math.min(this.fishDepth,bottom);

    // Move the animal in ocean coordinates. Only a stretched line transfers
    // the fish's outward momentum back to the moving rail.
    const grip=FishingStation.grip;
    const {x,z,dx,dz,range,rise,drop,span}=this.wetFightLine(grip,water);
    // The working hand leaves the crank for the net or leader. The clutch
    // still pays out if the fish loads the held rod, including on a missed scoop.
    const holdingReel=this.held && !Number.isFinite(r?.netAge);
    // The filtered load can still be high while a returning fish leaves slack to wind.
    const assistThreshold=this.assistSlipping ? .52 : .78;
    this.assistSlipping=this.lineAssist && holdingReel && span>this.lineOut && this.tension>=assistThreshold;
    const winding=holdingReel && !this.assistSlipping;
    // During the lift the hand holds the spool against the fish. Keep
    // the clutch engaged until the rod stops taking up line.
    const liftingFree=type==='jump' && (this.leap>this.fishDepth || this.burst>.1);
    const raising=this.assistSlipping || towing || liftingFree ? 0 : smooth(.04,.40,this.liftTarget-this.rodLift);
    const selectedDrag=towing ? this.dragIndex-1 : 0;
    const drag=this.assistSlipping ? -1 : selectedDrag;
    this.appliedDrag=drag;
    // A spent fish swimming back toward the boat no longer loads the crank like a running one.
    const resistanceAtReel=towing ? bulk*lerp(this.burst,1,.22*smooth(95,220,fish.weight)) : bulk;
    // A diving fish can hold against a low rod. Lift as it eases, then
    // wind on the drop. A clutch already giving line cannot win that fight.
    const digging=!r && type==='dive' && !this.cover ? this.burst*smooth(.25,.75,this.linePull) : 0;
    // A crossing fish loads the side of the rod. Opposite pressure turns
    // its head back towards the boat and frees the handle.
    const crossing=!r && !this.inbound && (this.sweepingRun || this.fightStyle==='shoal' || this.fightStyle==='glide');
    const crossRun=crossing ? Math.sin(this.runHeading-this.angle)*this.burst : 0;
    // A billfish clears the surface without water resistance to turn its head.
    const steering=this.sweepingRun ? smooth(0,.12,this.fishDepth-this.leap) * (1+.3*drag) : 1;
    const turn=Math.max(0,crossRun*this.sidePressure)*smooth(.04,.35,this.linePull)*steering;
    // After its head comes round, the fish swims into the line. A slack
    // line offers no resistance to the handle, even mid-sprint.
    const inwardRun=crossing ? smooth(0,.60,-Math.cos(this.runHeading-this.angle)) : 0;
    const resistanceAcross=Math.max(0,Math.abs(crossRun)-turn)*(1-inwardRun)*smooth(0,.18,this.linePull);
    // A raised rod lifts a sounding fish but leaves less leverage to crank
    // under load. Lowering the rod restores the handle's mechanical advantage.
    const highLoad=(type==='dive' || crossing) ? this.rodLift*smooth(.18,.55,this.linePull) : 0;
    const purchase=(1-.78*digging)*(1-.72*resistanceAcross)*(1-.62*highLoad);
    const crank=1-.55*this.burst+1.25*this.burst*inwardRun;
    const loadedRate=(this.rod.reel*(this.deepDrop?1.6:1)+1.4*this.leadSpeed)*(1-raising)*purchase*(1+.24*drag)*crank/(1+.48*resistanceAtReel);
    // When a big fish doubles back the handle spins free. Blend back into
    // the selected drag as the belly straightens, before the line loads.
    // One boring into the reef only jerks the line: it has not turned.
    const slackPickup=towing && !this.cover ? smooth(.25,1,this.lineOut-span) : 0;
    const gain=lerp(loadedRate,2.25*this.rod.reel,slackPickup);
    const previousLine=this.lineOut;
    // Raising the rod stores only the part of its sweep worked against
    // a loaded line. Slippage and an unreeled drop both spend that travel.
    const sweep=liftStep ? span-this.wetFightLine(grip,water,oldAngle).span : 0;
    const yielding=soundingRun ? smooth(.5,.80,cycle)*(1-smooth(.05,1.7,this.runClock-this.runDuration)) : 1;
    const liftWork=Math.max(0,sweep)*smooth(.03,.28,this.linePull)*smooth(.78,.22,this.burst)*yielding;
    const dropTravel=Math.min(this.liftTravel,Math.max(0,-sweep));
    // With the manual drag, wind the slack created by the tip itself.
    const gather=towing ? Math.max(0,-sweep) : dropTravel*(1-smooth(.36,.90,span-this.lineOut));
    const netDrop=offBed?Math.max(.1,grip[1]-water+rise):drop;
    if (winding) {
      // A rising rail can bring the winding limit past the line already out.
      // Stop taking line in at that limit; only the clutch can give line back.
      const minimumLine=Math.hypot(reach*.38,netDrop);
      this.lineOut-=Math.min(gain*dt+gather,Math.max(0,this.lineOut-minimumLine));
    }
    const woundLine=this.lineOut;
    // With the handle stopped a loaded lift can still hold the spool.
    // Let the clutch run through a sprint, and let a loose drag slip sooner.
    const brace=towing && !r && !this.assistSlipping ?
      smooth(.02,.36,this.liftTarget-this.rodLift)*(1-this.burst)*(1+Math.min(0,drag)*.65) : raising;
    const brake=winding ? 1 : brace;
    // A raised blank has very little travel left when a fish sounds.
    // The clutch must give back line instead of lifting through the run.
    const pry=soundingRun ? this.rodLift*digging : 0;
    const clutch=lerp(.19+.62*this.rodLift,1.16,brake)-(!towing ? .65*digging : 0)*brake+.23*drag;
    const overrun=Math.max(0,span-this.lineOut-clutch*(1-.94*pry));
    this.lineOut+=dt*(overrun*lerp(3.4-1.6*this.rodLift,.64,brake)+6*pry*overrun)*(1-.33*drag);
    this.liftTravel=Math.max(0,this.liftTravel+liftWork-dropTravel-(this.lineOut-woundLine));
    this.windRate=dt>0?Math.max(0,previousLine-woundLine)/dt:0;
    this.payoutRate=dt>0?(this.lineOut-woundLine)/dt:0;
    if (this.windRate>this.rod.reel && this.payoutRate===0 && gather>0 && this.leadSpeed>.4) {
      this.drewIn=true;
      this.fightResponse='lift-reel';
    }
    this.lineSlope=drop/span;
    const stretch=Math.max(0,span-this.lineOut);
    // A high, already bent rod has less tip travel left to absorb a sudden run.
    const loaded=stretch/(this.rod.flex*(1-.20*this.rodLift));
    const looseLine=this.looseLine=Math.max(0,this.lineOut-span);
    const takeup=1-smooth(.1,1,looseLine);
    if ((this.inbound || towing) && looseLine>.45) this.recoveringSlack=true;
    if (this.recoveringSlack && winding && this.lineOut<previousLine && looseLine<.10) {
      this.fightResponse='gather-slack'; this.recoveringSlack=false;
    }
    const clear=this.leap>this.fishDepth;
    // A small jumping fish loses the water's resistance but can still shake a hook loose.
    const resistance=this.fightStyle==='leap' && !towing?1-.37*smooth(0,.22,this.leap-this.fishDepth):1;
    const load=lerp(.075+.39*loaded+.075*this.burst,takeup*(.25+.52*loaded+.18*this.burst),brake);
    this.tension=lerp(this.tension,clamp(load*resistance,0,1),-Math.expm1(-dt*3.4));
    this.linePull=smooth(.02,.52,stretch)*this.tension;
    this.towLoad=towing?this.linePull*(.18+.82*this.burst):0;
    const loose=this.tension<.23 && (!winding || looseLine>.6);
    if (towing && !this.lineAssist) {
      this.keelRub=r ? 0 : this.keelContact(grip,water);
      this.lineWear=clamp(this.lineWear+dt*(.065*smooth(.50,.95,this.tension)+.16*this.keelRub*smooth(.05,.4,this.linePull)),0,1);
    }
    // Cranking against a running fish tears the hook hole. A few hundred grams hardly pull at it.
    if (!towing && !this.lineAssist && winding)
      this.hookTear=clamp(this.hookTear+dt*this.burst*smooth(.60,.88,this.tension)*(.10+.34*smooth(.2,3,fish.weight))*smooth(.06,.3,fish.weight),0,1);
    const limit=this.breakingLoad;
    this.strain=this.tension>limit ? this.strain+dt : Math.max(0,this.strain-dt*2);
    this.slack=loose ? this.slack+dt : Math.max(0,this.slack-dt*(winding?2:.24));
    if (stretch>0 && clear && this.fightStyle==='leap') {
      // The rod's filtered tension can stay high briefly after the line goes slack.
      this.hookWear=Math.min(1,this.hookWear+dt*.73*smooth(.22,.82,this.rodLift)*smooth(.32,.78,this.tension)*smooth(.08,.55,this.leap-this.fishDepth));
    }
    // Give the hand time to react even to an abrupt spike. Releasing pressure
    // ends the warning immediately, while wear and exposure recover as before.
    const highHook=this.hookWear>0 && this.rodLift>.22 && stretch>0;
    const tight=this.tension>limit-.09 || highHook;
    this.warnLine(this.reefHold>0 || this.keelRub>.25?'chafe':tight?'taut':loose && this.slack>.45?'slack':null,dt);
    if (this.warningAge>=1.32) {
      if (this.lineWarning==='taut') {
        if (clear && highHook && this.hookWear>=1) { this.lose(cues.jumpLost); return; }
        if (this.strain>.62 && this.tension>limit) { 
          // Past what even a sound line holds, the line goes first.
          if (this.hookTear>.2 && this.tension<SOUND_LINE) this.lose(cues.hookTorn);
          else this.lose(this.lineWear>.4?cues.lineWorn:cues.lineSnapped,'snap');
          return;
        }
      }
      if (this.lineWarning==='slack' && this.slack>4.3) {
        FishingVisual.departOnSlack(fish,this.runSide);
        this.lose(cues.slackLost); return;
      }
    }
    if (this.lineOut>this.lineCapacity) { this.lose(cues.spooled); return; }

    if ((towing || fish.weight>.4) && !r && dt>0) this.cutWater(grip,water,dt);
    if (dt>0) FishingSound.spool(this.windRate,this.linePull,this.payoutRate);
    const pace=this.cover?3.3:this.inbound?3.1:this.fightStyle==='glide'?2.2:type==='dive'?1.08:1.45;
    const surge=!towing && !r && !this.cover && !crossing && !this.inbound && type!=='jump' ?
      smooth(.35,3,fish.weight)*this.burst*this.stamina : 0;
    const thrust=towing || r ? 1+.17*Math.sin(this.tailPhase) : 1+(type==='dive'?2.6:1.8)*surge;
    const sprint=opening && !this.cover;
    const speed=sprint ? 4.4+2.7*bulk-(type==='dive'?.72:0) :
      (r?.stage==='run'?2.65:pace)+3.55*bulk*(type==='dive'?.74:1);
    // On reaching the seabed, a halibut settles against the bed. Keep the load
    // until the angler lifts it clear, never pin it in open water.
    const settled=towing && !r && fish.species.id==='pacific-halibut' ?
      (1-smooth(.08,.55,bottom-this.fishDepth))*smooth(.22,.62,this.stamina)*smooth(.1,.5,this.burst) : 0;
    const swim=thrust*this.burst*speed*(1-.97*settled)*(sounding && opening?.97:1);
    // When a diving fish yields its head, it glides in the direction of
    // the lift. The next kick dissipates that momentum.
    if (!r && !winding && (soundingRun || (type==='jump' && !towing && !liftingFree))) this.leadSpeed+=liftWork*8;
    const towLift=towing && !r && !winding ? Math.max(0,sweep)*smooth(0,.26,stretch)*brace : 0;
    this.leadSpeed+=towLift*5;
    this.leadSpeed=r ? 0 : this.leadSpeed*Math.exp(-dt*(1.4+8*this.burst));
    const give=this.leadSpeed+stretch*(2.4+3.6*lightness+.65*(1-this.stamina)-.86*bulk*this.burst+
      2.4*turn+(towing ? Math.max(0,this.liftTarget-this.rodLift) : raising)*2.6*(1-this.burst)*yielding);
    if (offBed) {
      // The vertical component of the same tight line brings a deep fish up.
      // A diving fish can regain depth while the reel pays out.
      // The bluefin trades forward speed for depth, then turns under
      // load. The vertical pull of the very same line brings it back.
      const diveSpeed=type==='dive'?.85+1.55*bulk:sounding && !r ? (opening?1.23:.68) : .20;
      const downward=this.burst*(r?.stage==='run'?.65:this.stamina)*diveSpeed*thrust*(1-plumb)+plumb*swim*.62;
      this.fishDepth=clamp(this.fishDepth+dt*(downward-Math.max(0,drop)/span*give),0,bottom);
    }
    // Right on the angler's view is counterclockwise in the chart coordinates.
    // A slack line cannot steer a fish, and a larger fish is harder to turn.
    const sideways=this.sidePressure*smooth(.025,.32,stretch)*(1.05+3.15*this.stamina)/(1+2.6*bulk);
    if (turn>0 && inwardRun>.5 && !this.fightResponse) this.fightResponse='turn-in';
    if (turn>0 || inwardRun>0) {
      const inward=Math.sign(angWrap(this.runHeading-this.angle))*Math.PI;
      this.runHeading+=(inward-angWrap(this.runHeading-this.angle))*-Math.expm1(-dt*(turn*6.4+inwardRun*this.burst*3));
    }
    if (this.crossing && cycle>.25 && !r && turn===0 && !inwardRun) {
      this.runHeading+=angWrap(this.angle-this.runHeading)*-Math.expm1(-dt*3);
    }
    if (this.circling) {
      // The tangent turns as the fish swims around the moving rail.
      this.runHeading+=angWrap(this.angle+this.runSide*1.36-this.runHeading)*-Math.expm1(-dt*3);
    }
    if (this.cover && this.burst>.05) {
      const a=Math.atan2(this.cover.x-this.target.x,this.cover.z-this.target.z);
      this.runHeading+=angWrap(a-this.runHeading)*(-Math.expm1(-dt*3));
    }
    const sx=Math.cos(Boat.heading), sz=-Math.sin(Boat.heading);
    let pullX=-dx/span,pullZ=-dz/span;
    const hullX=this.target.x-Waves.originX-Boat.x, hullZ=this.target.z-Waves.originZ-Boat.z;
    const farSide=sx*hullX+sz*hullZ, along=-sz*hullX+sx*hullZ;
    if (farSide<.10 && range<Boat.ship.length && this.stamina<.35) {
      // Lead a tired fish on the far side around the nearer end. The direct
      // chord to the port-side grip would reel it through the hull.
      const margin=.30+.20*fish.length, end=Boat.ship.length*.5;
      const alongEnd=(along<0?-1:1)*(end+margin)-along;
      const acrossEnd=(Math.abs(along)<end ? -margin : .50)-farSide;
      const norm=Math.max(.25,Math.hypot(alongEnd,acrossEnd));
      pullX=(sx*acrossEnd-sz*alongEnd)/norm;
      pullZ=(sz*acrossEnd+sx*alongEnd)/norm;
    }
    // The jaw moves across the line. Rotating the entire thrust with the head
    // would rob a breaching fish of its forward momentum.
    const acrossLine=sideways-.42*swim*this.headShake;
    const glide=give*(1-.90*settled);
    const stride=swim*(1-plumb);
    const next={x:this.target.x+dt*(Math.sin(this.runHeading)*stride+pullX*glide-Math.cos(this.angle)*acrossLine),
                z:this.target.z+dt*(Math.cos(this.runHeading)*stride+pullZ*glide+Math.sin(this.angle)*acrossLine)};
    // A fish returning towards the reel still has to pass outside the gunwale.
    const rx=next.x-(Boat.x+Waves.originX), rz=next.z-(Boat.z+Waves.originZ);
    const fore=-sz*rx+sx*rz, across=sx*rx+sz*rz;
    if (Math.abs(fore)<Boat.ship.length*.5) {
      const width=Boat.ship.hullOffset+hullData(Boat.ship).halfBeam(fore)+.14+.15*fish.length;
      if (Math.abs(across)<width) {
        const oldAcross=across+(this.target.x-next.x)*sx+(this.target.z-next.z)*sz;
        const correction=(oldAcross<0?-width:width)-across;
        next.x+=sx*correction; next.z+=sz*correction;
      }
    }
    if (this.overWater(next)) this.target=next;
    else this.runHeading=this.angle+Math.PI; // turn back into the water
    this.angle=Math.atan2(this.target.x-x,this.target.z-z);
    this.distance=Math.hypot(this.target.x-x,this.target.z-z);
    if (this.cover) {
      const gap=Math.hypot(this.target.x-this.cover.x,this.target.z-this.cover.z);
      const towardSide=Math.sin(this.angle-Math.atan2(this.cover.x-this.target.x,this.cover.z-this.target.z));
      if (this.burst>.18 && gap>this.cover.reach+.85 && sideways*towardSide<-.3)
        this.fightResponse='clear-cover';
      const contact=(1-smooth(.65,1.85,gap))*(1-smooth(.25,1,bottom-this.fishDepth));
      this.reefHold=clamp(this.reefHold+dt*(contact*.67-(1-contact)*.74),0,1);
      if (this.reefHold>=1) { this.lose(cues.reefParted,'snap'); return; }
    } else if (this.deepDrop && this.catchFish.species.fight==='dive' && fishingBedAt(this.target).kind==='rock') {
      // Until it is clear of the ledges a bottom fish can wedge itself or saw the leader.
      const low=1-smooth(1.5,4,bottom-this.fishDepth);
      this.reefHold=clamp(this.reefHold+dt*(low*(.10+.18*this.burst)-(1-low)*.6),0,1);
      if (this.reefHold>=1) { this.lose(cues.reefParted,'snap'); return; }
    } else this.reefHold=0;
    // The filtered rod load can outlast the taut line that transmits the angler's work.
    const working=stretch>0 && winding && this.tension>.26;
    const liftGain=type==='dive' ? .145 : .085;
    // On a long tow the boat can coast into the line before the load meter reacts.
    const pumpLoad=towing ? smooth(0,.42,stretch) : smooth(.12,.60,this.tension);
    const pumpWork=soundingRun ? liftWork*.26 : stretch>0 ?
      Math.max(0,liftStep)*this.rod.length*liftGain*pumpLoad*smooth(.88,.38,this.burst) : 0;
    const endurance=this.fightStyle==='shoal'?.59+.37*smooth(.12,.5,fish.length):this.fightStyle==='glide'?1.14:1;
    const counter=Math.max(0,sideways*Math.sin(this.runHeading-this.angle))*this.burst;
    // A big fish running against the clutch sheds the crank load. The
    // angler can also turn a crossing run with the rod instead of grinding.
    const progress=(towing || soundingRun) && this.windRate>0 ? Math.max(0,1-this.payoutRate/this.windRate) : 1-raising;
    const escape=r?.stage==='run' && towing ? this.burst*smooth(.29,.60,this.stamina)*.55 : 0;
    const fatigue=.003+escape+(working?.071*progress*purchase:0)+this.burst*(this.fightStyle==='shoal'?.065:.028)+counter*.032;
    // Two kilos last about half as long again as a pan fish, and ten nearly three times.
    const reserve=Math.max(towing ? this.reserve : 0,.62*Math.log1p(1.6*Math.max(0,fish.weight-.4)));
    const recovery=towing && !working && !r && !this.burst && stretch<.12 ?
      .012*(1-smooth(150,210,this.age)) : 0;
    this.stamina=clamp(this.stamina+dt*recovery-(dt*fatigue+pumpWork+towLift*.38)/(endurance*(1-.58*lightness+2*bulk)+reserve),0,1);
    // Advance the visible tail stroke continuously across a change of run. One lateral
    // sweep can break the surface; a diving or airborne fish cannot keep slapping it.
    const lastStroke=this.tailPhase;
    const lashing=r?.stage==='turn'?5.5*smooth(.50,1.10,r.age):0;
    const cadence=(6.6+7.4*this.burst+lashing+.95*Math.sin(this.age*2.1+fish.length))*(.62+.38*this.stamina);
    this.tailPhase+=dt*cadence/(1+.16*fish.length);
    // eelWave uses the world clock for both mesh and shadow. Sample it at the tail (z = -.44).
    const eel=fish.species.shape==='eel', stroke=eel?4.5*S.simT-12*.84:this.tailPhase+2.2;
    const previousStroke=eel?stroke-4.5*dt:lastStroke+2.2;
    const atStroke=Math.floor(previousStroke/TAU)!==Math.floor(stroke/TAU);
    if (clear!==wasClear) {
      if (wasClear && this.fightStyle==='leap' && this.rodLift<.32) this.fightResponse='low-jump';
      fishingSplash(this.target.x,this.target.z,(clear?.48:.86)+fish.length*.65,clear?'breach':'entry');
    } else if (!this.rail && atStroke && !clear && this.fishDepth-this.leap<.16+.19*Math.min(3,fish.length)) {
      const effort=(.15+.76*this.burst+.30*this.tension)*(.37+.63*this.stamina);
      if (effort>.16) {
        const pose=FishingVisual.fightPose(), arm=.44*fish.length;
        const tx=pose.p[0]-Math.sin(pose.yaw)*arm, tz=pose.p[2]-Math.cos(pose.yaw)*arm;
        const tailY=pose.p[1]+Math.sin(pose.pitch)*arm;
        if (tailY>=Waves.height(tx,tz)-(.14+.16*Math.min(3,fish.length))) {
          const ring=fishingSplash(tx+Waves.originX,tz+Waves.originZ,.16+effort*(.48+.40*fish.length),'tail',pose.yaw);
          FishingRodMotion.noteFreeTailRing(ring);
        }
      }
    }
    const steady=(!towing && crossing) || this.inbound || this.drewIn || (soundingRun && yielding<.25) || this.stamina<.18;
    const slackHint=looseLine>0?cues.takeUpSlack:
      this.lineWarning==='slack' && !this.held?cues.lowTension:cues.steadyLine;
    this.message=this.assistSlipping?cues.reelSlipping:this.fightTensionHint ||
      (this.floated>.6 && looseLine>0?cues.fishFloats:'') ||
      (this.slack>1.6 || (towing && looseLine>.10)?slackHint:this.fightCue()?.text || (this.rodLift-this.liftTarget>.10?cues.windOnDrop:
      this.rodLift>.5?cues.highRod:this.tension<.24?slackHint:
      this.age<.28?this.message:steady?cues.windSteady:cues.easeOff));
    if (r) {
      this.checkNetContact(r,dt);
      this.message=this.railMessage(r);
    }
  },
  // A line dragged sideways through the sea throws up a thin sheet of spray
  // where it goes in. It shows which way the fish is running from across the water.
  cutWater(grip,water,dt) {
    const fish=this.catchFish, rush=this.burst*smooth(.1,.4,this.linePull)*smooth(.1,.5,this.lineOut-4)*lerp(.55,1,smooth(.4,9,fish.weight));
    const tick=Math.floor(this.age/.09);
    if (rush<.22 || tick===Math.floor((this.age-dt)/.09)) return;
    // A tuna's line rips the surface hard enough to be read fifty metres off.
    const size=1+1.6*smooth(30,160,fish.weight);
    const top=grip[1]+1.6-water, t=clamp(top/(top+Math.max(.05,this.fishDepth)),0,.97);
    const at=(from,to)=>lerp(from,to,t);
    lineSpray(at(grip[0],this.target.x-Waves.originX),at(grip[2],this.target.z-Waves.originZ),this.runHeading,rush,size);
    // Close under the surface, the back of a running fish pushes up its own wake.
    if (tick%2===0 && this.fishDepth<.9+.3*fish.length)
      Fish.surfaceRing(this.target.x-Waves.originX,this.target.z-Waves.originZ,Math.sin(this.runHeading),Math.cos(this.runHeading),1,S.simT,(.7+.35*fish.length)*size);
  },
  // How hard the line drags on the planking when the fish crosses to the far
  // side: zero while it still clears the rail there.
  keelContact(grip,water) {
    const sx=Math.cos(Boat.heading), sz=-Math.sin(Boat.heading), ship=Boat.ship;
    const local=(x,z)=>[sx*(x-Boat.x)+sz*(z-Boat.z),-sz*(x-Boat.x)+sx*(z-Boat.z)];
    const [ax,az]=local(grip[0],grip[2]), [bx,bz]=local(this.target.x-Waves.originX,this.target.z-Waves.originZ);
    const far=ship.hullOffset+ship.beam*.5;
    if (bx>-far) return 0;
    const t=(ax+far)/(ax-bx), along=lerp(az,bz,t);
    if (Math.abs(along)>ship.length*.5) return 0;
    const height=lerp(grip[1],water-this.fishDepth,t)-water;
    return 1-smooth(.1,.55,height);
  },
  get fightTensionHint() {
    if (this.phase!=='fight' || this.rail || this.assistSlipping) return '';
    if (this.keelRub>.25) return cues.lineUnderKeel;
    if (this.tension<=this.breakingLoad-.09) return '';
    if (!this.held) return this.rodLift>.24 ? cues.tipDownGive : cues.highTension;
    return this.rodLift>.24 ? cues.easeRod : cues.easeLine;
  },
  get landingReach() {
    const fish=this.catchFish;
    return this.alongside(fish)?Math.max(1.30,.75+.50*fish.length):1.28;
  },
  // The one landing condition to tell the angler about, most useful first:
  // where the fish lies, then the line, then a roll they only have to wait for.
  // Empty when every condition holds.
  get landingBlock() {
    const r=this.rail, inWater=this.alongside(this.catchFish), closed=inWater?cues.fishRolledAway:cues.netMissed;
    if (this.phase!=='fight' || r?.stage!=='settle') return closed;
    const hullX=this.target.x-Waves.originX-Boat.x, hullZ=this.target.z-Waves.originZ-Boat.z;
    const onWorkingSide=hullX*Math.cos(Boat.heading)-hullZ*Math.sin(Boat.heading)>0;
    if (!onWorkingSide) return inWater?cues.fishRolledAway:cues.railFarSide;
    if (this.distance>this.landingReach) return cues.railOutOfReach;
    if (this.fishDepth>=.48) return cues.railTooDeep;
    if (!flankOpen(r,r.roll)) return closed;
    return this.looseLine>=1.05?cues.railSlack:this.tension>=.82?cues.railTight:'';
  },
  get canLand() { return !this.landingBlock; },
  get landingCue() {
    const r=this.rail;
    // Only the roll is scripted. Reach, depth and line still have to hold at contact.
    return !this.rodLanding && this.canLand && !Number.isFinite(r.netAge) && flankOpen(r,railRoll(r,r.age+NET_ENTRY));
  },
  // On the side away from the angler, with the boat between them.
  get behindHull() {
    const x=this.target.x-Waves.originX-Boat.x, z=this.target.z-Waves.originZ-Boat.z, sin=Math.sin(Boat.heading), cos=Math.cos(Boat.heading);
    return cos*x-sin*z<0 && Math.abs(sin*x+cos*z)<Boat.ship.length*.5;
  },
  updateRail(dt,reach) {
    let r=this.rail;
    const fish=this.catchFish;
    // A fresh fish reaching the hull spends its remaining strength on a
    // longer escape. Do not keep reeling it through the angler's feet.
    const alongside=this.alongside(fish);
    if (!r && (this.stamina<.29 || (alongside && this.runNumber>1 && this.distance<reach)) && this.distance<reach+.90 && this.fishDepth<.72 && this.leap<.10 && !this.behindHull) {
      const strong=fish.length>=.8 || fish.weight>=4;
      r=this.rail={stage:strong?'turn':'settle',age:0,roll:0,sign:this.runSide,strong,
        rollRate:(2.95-.94*smooth(.18,1.2,fish.length))*(.92+.35*this.stamina),
        runTime:1.22+.45*Math.min(2,fish.length)+this.stamina*1.55+(alongside?5*smooth(.29,.75,this.stamina):0),netAge:Infinity,missed:false};
      // The flank light can remember the last bank as the fight changes its load.
      if(strong) r.entryFlank=FishingVisual.fightAttitude().roll;
      this.inbound=this.circling=false; this.cover=null; this.reefHold=0;
    }
    if (!r) return null;
    r.age+=dt; r.netAge+=dt;
    if (r.stage==='turn') {
      r.roll=r.sign*1.26*smooth(0,.85,r.age)*(1-smooth(1.05,1.70,r.age));
      if (r.age>=1.70) {
        // Head away from the working gunwale, with a shallower crossing angle for diving fish.
        this.runHeading=this.angle+r.sign*(fish.species.fight==='dive'?.28:.64);
        r.stage='run'; r.age=0; r.roll=0;
      }
    } else if (r.stage==='run' && r.age>=r.runTime) {
      if (this.alongside(fish) && this.stamina>.32) {
        this.rail=null;
        this.newRun();
        return null;
      }
      r.stage='settle'; r.age=0;
    } else if (r.stage==='settle') {
      r.roll=railRoll(r,r.age);
    }
    return r;
  },
  canLiftAboard() {
    const fish=this.catchFish;
    return !this.deepDrop && this.rail?.stage==='settle' && !Number.isFinite(this.rail.netAge) &&
      (this.method==='float' || this.method==='bottom') && !fish.bite?.trolling &&
      fish.length<=.38 && fish.weight<=.55 && this.distance<=this.landingReach &&
      this.fishDepth<.38 && this.tension<=.74 &&
      Boat.area<=.05 && Math.abs(Boat.rudder)<=.05 && calmForRodLift(Boat,Waves.Hs,Weather.cur.wind) &&
      !vessel.staticParts?.some(part=>part.range?.replaced);
  },
  updateRodLanding(dt) {
    let lift=this.rodLanding;
    if(!lift) {
      if(this.liftTarget<.5)this.rodLiftRetry=false;
      if(!this.held || this.liftTarget<.9 || this.rodLift<.45 || this.rodLiftRetry || !this.canLiftAboard())return false;
      const fish=this.catchFish, ship=Boat.ship;
      const pose=FishingVisual.fightPose(true), rod=FishingRodMotion.pose();
      const matrix=M4.mul(Boat.inv,M4.trs(rod.grip,rod.yaw,rod.pitch,rod.roll));
      const water=p=>{
        const world=M4.xform(Boat.model,p);
        world[1]=Waves.height(world[0],world[2]);
        return M4.xform(Boat.inv,world)[1];
      };
      const bottom=this.method==='bottom', hand=vessel.attach['fishing.hand'];
      const span=Math.hypot(...rod.tip.map((v,i)=>v-pose.mouth[i]));
      const leader=Math.min(bottom?.34:this.floatDepth,span-.24);
      const worldEye=bottom ? pose.mouth.map((v,i)=>lerp(v,rod.tip[i],leader/span))
        : FishingVisual.fightFloat(rod.tip,pose.mouth).eye;
      lift=startRodLift({ship,bearing:hand.yaw,hand:hand.at,platform:vessel.sprayPlatform,
        species:fish.species.id,bottom,reel:this.rod.reel,position:M4.xform(Boat.inv,pose.mouth),
        eye:M4.xform(Boat.inv,worldEye),water,size:fish.length,weight:fish.weight,rodLength:this.rod.length,boom:Boat.boom,rudder:Boat.rudder,
        leader,crank:FishingRodMotion.crank,rod:{grip:M4.xform(Boat.inv,rod.grip),
          tip:M4.xform(Boat.inv,rod.tip),yaw:Math.atan2(matrix[8],matrix[10]),pitch:-Math.asin(matrix[9]),
          roll:Math.atan2(matrix[1],matrix[5]),bend:FishingRodMotion.bend.x}});
      if(!lift)return false;
      this.rodLanding=lift; this.rodLiftRetry=true;
    }
    // Sheet movement alone cannot cancel a lift on a furled rig. Check
    // the actual swept tackle against the new position of the spars.
    if(lift.model && !lift.rest && Math.abs(Boat.boom-lift.boom)>.08){
      lift.contacts=null;
      lift.boom=Boat.boom;
    }
    const goingBack=lift.netRequested || this.liftTarget<.5 || !calmForRodLift(Boat,Waves.Hs,Weather.cur.wind) || Boat.area>.05 ||
      Math.abs(Boat.rudder-lift.rudder)>.05;
    lift.returning ||= !lift.rest && goingBack;
    this.message=t('fish-sales',lift.returning?'rodLiftLower':lift.time>=lift.moments[1]?'rodLiftSwing':'rodLiftHaul');
    const paid=lift.paid, resting=lift.rest;
    const result=lift.returning?lowerRodLift(lift,dt):stepRodLift(lift,dt,this.held);
    // Once the fish is clear, the swing continues with a stationary handle.
    // Do not loop the last wet winding sound through the transfer to deck.
    this.windRate=dt>0 ? Math.max(0,paid-lift.paid)/dt : 0;
    this.payoutRate=0;
    if (dt>0) FishingSound.spool(this.windRate,lift.rig.load/13);
    if (!resting && lift.rest) FishingSound.play('deck-touch');
    if(result==='deck') {
      FishingSound.play('deck-flank');
      this.finishLanding();
      return true;
    }
    if(result==='blocked' && !lift.returning && lift.air) {
      lift.returning=true;
      return true;
    }
    if(result==='moving') {
      const world=M4.xform(Boat.model,lift.rig.mouth);
      this.target={x:Waves.originX+world[0],z:Waves.originZ+world[2]};
      this.tension=clamp(lift.rig.load/13,0,1); this.warnLine(null,dt);
      return true;
    }
    this.rodLanding=null;
    if(result==='blocked' && lift.air) {
      this.lose(t('fish-sales','rodLiftFailed'));
      return true;
    }
    const world=M4.xform(Boat.model,lift.rig.mouth);
    this.target={x:Waves.originX+world[0],z:Waves.originZ+world[2]};
    const water=Waves.height(world[0],world[2]);
    this.fishDepth=Math.max(.08,water-world[1]);
    if(lift.command){
      const {tip}=lift.command,{eye,mouth}=lift.rig;
      const working=Math.hypot(...tip.map((v,i)=>v-eye[i]))+Math.hypot(...eye.map((v,i)=>v-mouth[i]));
      // Transfer slack/tension, not absolute metres: the regular wet fight
      // measures span relative to the low rod, not between these two eyes.
      this.lineOut=Math.max(.2,this.wetFightLine(FishingStation.grip,water).span+lift.paid-working);
    }
    if(lift.netRequested)this.tryLand();
    return false;
  },
  tryLand() {
    if(this.rodLanding) {
      if(this.rodLanding.rest)return false;
      this.rodLanding.netRequested=true;
      return true;
    }
    const r=this.rail;
    if (this.phase!=='fight' || !r || Number.isFinite(r.netAge)) return false;
    r.netAge=0; r.missed=false;
    this.message=this.railMessage(r);
    return true;
  },
  checkNetContact(r,dt) {
    // A new chance retires the old reason, so it cannot come back once that chance closes.
    if (r.missedHold>0) r.missedHold=this.landingCue?0:r.missedHold-dt;
    // The hoop enters ahead of the fish. Judge the moving flank while the
    // rim sweeps beneath it, so an angler can lead an approaching fish.
    if (r.netAge>=NET_ENTRY && r.netAge-dt<.32 && this.canLand) {
      r.stage='scoop'; r.age=0;
      FishingSound.stopSpool();
    } else if (r.netAge>=.32 && r.netAge-dt<.32) {
      // The conditions change every frame. Keep only the ones that failed now.
      r.missed=true; r.missedWhy=this.landingBlock; r.missedHold=NET_MISS_READ;
    }
    if (r.netAge>=.85 && r.stage!=='scoop') { r.netAge=Infinity; r.missed=false; }
  },
  railMessage(r) {
    const inWater=this.alongside(this.catchFish);
    if (r.stage==='scoop') return inWater?cues.measureAtRail:cues.netAboard;
    if (Number.isFinite(r.netAge)) return r.missed?r.missedWhy:inWater?cues.steadyFish:cues.netHeadFirst;
    // The reason outlives the withdrawn net until the next turn offers the net again.
    if (r.missedHold>0 && !this.landingCue) return r.missedWhy;
    if (r.stage==='turn') return cues.tailSet;
    if (r.stage==='run') return cues.tailKick;
    if (this.distance>this.landingReach || this.fishDepth>=.48) return cues.guideToRail;
    if (this.looseLine>=1.05 || this.tension>=.82) return this.looseLine>=1.05?cues.railSlack:cues.railTight;
    const lift=!this.rodLiftRetry && this.canLiftAboard();
    if (this.landingCue && !(lift && this.catchFish.weight<.15)) return inWater?cues.holdAlongside:cues.netTiming;
    if (lift) return t('fish-sales','rodLiftOffer');
    if (this.canLand) return cues.missedTurn;
    return cues.railWaiting;
  },
  finishLanding() {
    const fish=this.catchFish;
    FishingEcology.disturb(fish.school,.16);
    if (fish.school?.predator===fish.species) Schools.breakParty(fish.school.source,1200);
    if(!this.rodLanding?.settled)FishingVisual.secureAtRail(SCOOP_TAIL_RATE);
    this.held=false; this.leap=0; this.burst=0;
    fish.bite.fightSeconds=Math.round(this.age);
    this.transition('landed',this.rodLanding?.settled?t('fish-sales','rodLiftLanded'):cues.savingCatch);
    StoryEvents.emit('catch',fish.species.id);
    const {key,note}=this.logCatch(fish), kept=!this.alongside(fish);
    fish.note=note;
    fish.voyageReceipt=key;
    if (!kept) this.message={hoist:cues.canHoist,lash:cues.canLash}[this.keepPlan] ?? cues.canRelease;
    FishMarket.recordCatch(key,fish,note,kept).then(receipt=>{
      this.pendingNotes.delete(key); this.readLog();
      if (kept && this.catchFish===fish && this.phase==='landed') {
        this.message=receipt?.kept ? cues.catchStored : cues.catchStoreUnconfirmed;
        if (receipt?.crossedRating) fish.loadWarning=receipt;
      }
    }).catch(error=>{
      if (kept && this.catchFish===fish && this.phase==='landed') this.message=cues.catchStoreUnconfirmed;
      toast(anglingText('catchNotSaved',{error:error.message}));
    });
    // The rest of the string comes over the rail with the first fish.
    for (const mate of fish.mates ?? []) {
      const entry=this.logCatch(mate);
      FishMarket.recordCatch(entry.key,mate,entry.note,mate.weight<=Math.max(14,Boat.ship.hoistKg)).then(()=>{
        this.pendingNotes.delete(entry.key); this.readLog();
      }).catch(error=>toast(anglingText('catchNotSaved',{error:error.message})));
    }
  },
  holdFloatRange(grip=FishingStation.grip) {
    const [gx,gy,gz]=grip, [x,y,z]=FishingRodMotion.waterPoint();
    const dx=x-gx, dy=y-gy, dz=z-gz, span=Math.hypot(dx,dy,dz), capacity=this.lineCapacity;
    if (span>capacity) {
      this.lose(cues.lineFullyOut,'lift');
      return false;
    }
    if (this.floatScope===null) {
      // Give the cast a metre of loose line once it touches water. This is not the reel capacity.
      if (Number.isFinite(span) && y>Islands.heightAt(x,z)) this.floatScope=Math.min(capacity,span+1);
      return true;
    }
    if (!Number.isFinite(span) || span<=this.floatScope) return true;
    const range=Math.hypot(dx,dz), reach=Math.sqrt(Math.max(0,this.floatScope**2-dy**2));
    if (range<=reach || FishingStation.pierBetween(grip)) return true;
    const pull=range-reach, shiftX=-dx*pull/range, shiftZ=-dz*pull/range;
    const target={x:this.target.x+shiftX,z:this.target.z+shiftZ};
    if (!this.overWater(target)) return true;
    // Check the actual float's path rather than moving it through a dry crest or a shore.
    const steps=Math.ceil(pull/.5);
    for (let i=0;i<=steps;i++) {
      const px=x+shiftX*i/steps, pz=z+shiftZ*i/steps, bed=Islands.heightAt(px,pz);
      if (!(bed<-.38 && Waves.height(px,pz)>bed)) return true;
    }
    this.target=target;
    return true;
  },
  updateBottom(dt) {
    this.waterGearHint='';
    const wind=Weather.cur.wind, swell=Weather.cur.swell, mass=this.sinkerGrams;
    let bed=fishingBedAt(this.target);
    // Horizontal load from wind on the line and swell near the bed, balanced
    // against the lead's grip. A soft bottom holds the same lead more firmly.
    const load=1.65*wind+4.5*swell/(1+bed.depth*.10);
    const grip=mass*(bed.kind==='silt'?1.22:bed.kind==='rock'?1.10:1);
    const roll=clamp((load/grip-1.05)*.43,0,.78);
    const fallDrift=wind*.011*Math.sqrt(45/mass);
    const speed=this.bottomState==='sinking'?fallDrift:this.bottomState==='short'?0:roll;
    let shoreBlocked=false;
    if (speed>0) {
      const x=this.target.x+Math.sin(Waves.windAng)*speed*dt;
      const z=this.target.z+Math.cos(Waves.windAng)*speed*dt;
      const next={x,z}, nextBed=fishingBedAt(next);
      if (nextBed.kind!=='dry') { this.target=next; bed=nextBed; }
      else shoreBlocked=true;
    }
    // The chart still calls this seabed sand or rock when a trough exposes it.
    this.bottomExposed=bed.depth===0;
    if (this.bottomExposed) {
      this.sinkerY=Math.max(this.sinkerY,Islands.chartDepth(this.target.x,this.target.z));
      this.interest=0; this.take=null;
      this.message=cues.baitExposed;
      return;
    }
    const surface=Waves.height(this.target.x-Waves.originX,this.target.z-Waves.originZ);
    const [gx,gy,gz]=FishingStation.grip;
    const dx=this.target.x-Waves.originX-gx, dz=this.target.z-Waves.originZ-gz;
    // If the line cannot reach even the water, this is not a suspended lead.
    if (Math.hypot(dx,Math.max(0,gy-surface),dz)>this.lineCapacity) {
      this.lose(cues.lineFullyOut,'lift');
      return;
    }
    const reach=this.bottomReach(this.target), reachable=this.canReachBed(this.target,bed,reach);
    const stop=surface-(reachable?bed.depth:reach);
    this.sinkerY=Math.max(stop,this.sinkerY-dt*1.82*Math.sqrt(mass/45));
    if (this.sinkerY>stop+.015 || !reachable) {
      this.bottomState=this.sinkerY>stop+.015?'sinking':'short';
      this.interest=0; this.take=null;
      this.message=this.bottomState==='short'?cues.sinkerShort:cues.sinkerDropping;
      return;
    }
    this.bottomState=roll>0?'rolling':'holding';
    this.waterGearHint=this.bottomState!=='rolling'?'':shoreBlocked
      ? cues.sinkerAshore
      : cues.sinkerRolls;
    this.message=this.waterGearHint || cues.sinkerSet;
    this.advanceFeed(dt);
  },
  driftMinnow(dt,origin) {
    const [fx,fz]=Boat.fwd(), flow=Boat.waterFlow;
    // The lure shares the surface drift. Only its motion relative to this
    // water can work the lip, even when the boat crosses the chart seam.
    this.target.x=Globe.xNear(this.target.x,origin.x)+dt*(fx*flow[3]+fz*flow[2]);
    this.target.z+=dt*(fz*flow[3]-fx*flow[2]);
  },
  trollStep(dt,range) {
    const [fx,fz]=Boat.fwd();
    const x=this.target.x-Weather.absX(),z=this.target.z-Weather.absZ();
    const abaft=-(x*fx+z*fz)-Boat.ship.length*.5;
    const ahead=Boat.u-Boat.waterFlow[3];
    const motion=trollMotion(dt,ahead,abaft,range,this.troll.scope);
    this.troll.waterSpeed=motion.drive>0?motion.travel/dt:0;
    // Towing has no reel keydown to end a pause. Count only consecutive idle time.
    if (motion.drive>0) this.pauseAge=0;
    return motion;
  },
  trollingHint(motion) {
    if (motion.drive>0) return cues.trollUnderway;
    if (motion.reason==='fast') return cues.trollTooFast;
    if (Boat.area<.12) return cues.trollNeedWay;
    if (Boat.awa<noGoAngle(Boat.ship)+.22) {
      return bearAwaySide(Boat)==='port'?cues.bearAwayA:cues.bearAwayD;
    }
    if (Boat.u-Boat.waterFlow[3]<=.18) return Boat.area<.8?cues.trollTooSlow:cues.tooLittleWind;
    return cues.trollSlack;
  },
  update(dt) {
    if (this.phase==='off') return this.updateShoals(dt);
    if (this.troll && !this.trollingWaterOpen) { this.lose(cues.trollClosed,'lift',true); return; }
    let pursuitAdvanced=false;
    this.age+=dt;
    if (this.method==='float' && (this.phase==='wait' || this.phase==='bite')) this.floatWatch+=dt;
    if (this.phase==='ready' && this.held) this.castPressAge+=dt;
    this.updateShoals(dt);
    if (this.phase==='bite' && this.method==='lure' && this.baitId!=='popper') this.lureWater=this.sampleLureWater();
    if (this.phase==='sound') { FishingLead.update(dt); return; }
    if (this.phase==='lost' && this.pursuit?.away) this.swimPursuit(dt,undefined,false);
    if (this.phase==='cast') {
      const releaseAt=this.backTime+this.strokeTime, previousFlight=this.flight;
      this.flight=clamp((this.age-releaseAt)/this.flightTime,0,1);
      if (previousFlight===0 && this.flight>0) FishingSound.play('cast');
      this.distance=this.flight*this.throwRange;
      this.target.x=lerp(this.castFrom.x,this.castTo.x,this.flight); this.target.z=lerp(this.castFrom.z,this.castTo.z,this.flight);
      if (this.flight>=1 && !this.pendingCast) {
        if (!this.overWater(this.target)) { this.lose(cues.castAshore); return; }
        if (this.troll) {
          const grip=FishingStation.origin;
          this.troll.scope=Math.hypot(Globe.dx(this.target.x-grip.x),this.target.z-grip.z);
        }
        this.readyBaitChoices={};
        const bottom=this.method==='bottom';
        this.transition(this.method==='lure'?'retrieve':'wait',bottom?cues.sinkerFalling:
          this.method==='float'?cues.floatSettle:this.troll?cues.minnowTowed:cues.lureRetrieve);
        if (this.method==='float' && !this.holdFloatRange()) return;
        this.feedingWindow();
        const entry=bottom?.50+.57*smooth(15,90,this.sinkerGrams):(this.bait.entryImpact ?? .74);
        const impact=entry*(.50+.50*this.throwLoad);
        this.splashSchool(impact);
        if (this.waterColumn>0) fishingSplash(this.target.x,this.target.z,.29+.34*impact);
      }
    } else if (this.deepWaiting) {
      DeepLine.update(dt);
    } else if (this.phase==='wait' && this.method==='bottom') {
      this.updateBottom(dt);
    } else if (this.phase==='wait') {
      const grip=FishingStation.grip, drift=dt*.06;
      this.target.x=Globe.xNear(this.target.x,Waves.originX+grip[0]);
      const next={x:this.target.x+Math.sin(Waves.windAng)*drift,z:this.target.z+Math.cos(Waves.windAng)*drift};
      if (this.overWater(next)) this.target=next;
      if (!this.holdFloatRange(grip)) return;
      const water=this.waterColumn, bottom=Math.max(0,water-.10);
      this.floatDepth=Math.min(this.floatSetting,bottom,this.floatDepth+.93*dt);
      if (water===0) { this.waitForFloatWater(); return; }
      this.waterGearHint='';
      if (this.floatSetting>bottom && this.floatDepth>=bottom) this.message=cues.baitByBed;
      else if (this.floatDepth<this.floatSetting) this.message=cues.baitSettles;
      else this.message=cues.floatReady;
      this.advanceFeed(dt,undefined,water);
    } else if (this.phase==='retrieve') {
      this.flash=Math.max(0,this.flash-dt*.55);
      const origin=FishingStation.origin;
      // Rendering, strike and final range all need the same world copy of the lure as the hull.
      if (this.troll) this.driftMinnow(dt,origin);
      const dx=this.target.x-origin.x, dz=this.target.z-origin.z, range=Math.hypot(dx,dz);
      const tow=this.troll && this.trollStep(dt,range);
      const drive=tow ? tow.drive : this.held ? this.retrievePace : 0;
      const drawing=tow ? tow.drive>0 : this.held;
      const popper=this.baitId==='popper', feather=this.baitId==='feather', lastStroke=this.lureStroke;
      const beforeDepth=this.lureDepth, beforeJerk=this.jerkStroke;
      this.jerkAge=Math.min(1,this.jerkAge+dt);
      const flick=Math.max(0,this.jerkStroke-beforeJerk);
      this.lureDrive=lerp(this.lureDrive,drive,-Math.expm1(-dt*(drawing?8:12)));
      if (drawing) this.reelAge+=dt;
      else this.pauseAge+=dt;
      const stroke=this.lureStroke;
      const speed=popper?.38+1.85*stroke:feather?.74+.88*stroke:1;
      const wound=tow ? 0 : dt*(.9+.16*this.rod.reel)*speed*this.lureDrive;
      // The outward wrist stroke pulls the lure once. Lowering the tip gives slack
      // for the fall, without rewinding the lure's path or turning the crank.
      const risingAtRail=this.lureHaul && range<LURE_PICKUP_REACH;
      // The locked spool constrains the full distance, including sideways
      // drift and turns. Only the forward component makes the minnow swim.
      const pull=tow ? Math.max(0,range-this.troll.scope) : Math.min(range,wound+flick*this.rod.length*.12);
      const travel=risingAtRail ? 0 : pull/Math.max(.001,range);
      this.target.x-=dx*travel; this.target.z-=dz*travel;
      const x=this.target.x-Waves.originX, z=this.target.z-Waves.originZ, bed=Islands.heightAt(x,z);
      const water=this.sampleLureWater(), shore=bed>=-.38;
      // A wet crest can clear the reef without making it a feeding ground.
      if (shore && water.column-Math.max(0,beforeDepth)<.10) { this.lose(cues.lureScraped); return; }
      if (!popper) this.lureWater=water;
      if (popper) {
        const riding=-.007-.05*this.lureStroke;
        this.lureDepth=this.lureDepth>.02?Math.max(riding,this.lureDepth-dt*.85):riding;
        if (lastStroke<.60 && this.lureStroke>=.60) {
          fishingSplash(this.target.x,this.target.z,.28);
          this.flash=1;
        }
      } else {
        // Metres below the moving surface. Tightening the line lifts a sunk lure over
        // time; releasing the button leaves its height intact on the first frame.
        const bait=this.bait, strokeLift=feather?.17*this.lureStroke:0;
        const minnow=this.baitId==='minnow';
        // Diving lips pull a minnow deeper at speed; a metal lure planes upwards.
        const swim=minnow ? bait.swimDepth*this.lureDrive : bait.swimDepth/Math.max(.30,this.lureDrive);
        const goal=drawing ? swim-strokeLift : bait.restDepth;
        const step=dt*(drawing ? (feather?1.1:.60)*this.lureDrive : bait.restSpeed);
        const depth=this.lureDepth+clamp(goal-this.lureDepth,-step,step)-flick*(minnow?.035:.26);
        this.lureDepth=clamp(depth,0,Math.max(0,water.column-.10));
      }
      this.distance=Math.hypot(this.target.x-origin.x,this.target.z-origin.z);
      const atRail=this.distance<LURE_PICKUP_REACH, tooDeep=this.lureDepth>=LURE_PICKUP_REACH;
      if (atRail) {
        // The boat can drift to a still lure. Complete pickup only on an actual retrieve or twitch.
        if (!tooDeep && (tow || this.held || flick>0)) {
          const retreat=!tow && this.pursuit && !this.pursuit.away ? this.pursuit : null;
          if (retreat) this.dismissPursuit();
          this.lose(cues.lureReturned,'lift',this.bait.method==='lure');
          if (retreat) this.pursuit=retreat;
          return;
        }
        // At the rail, keep bringing a deep lure up without reeling it under the boat.
        if (tooDeep) this.lureHaul=true;
        this.take=this.pursuit=null;
      }
      const woundLine=risingAtRail ? Math.max(0,beforeDepth-this.lureDepth) : Math.min(range,wound);
      this.windRate=this.held && dt>0 ? woundLine/dt : 0;
      FishingSound.spool(this.windRate,.13+.15*this.lureDepth);
      const motion=this.retrieveMotion;
      this.lureMotionHint='';
      this.waterGearHint='';
      if (tow) this.message=this.waterGearHint=this.trollingHint(tow);
      else if (motion==='twitch') this.message=popper?cues.popperTwitch:
        feather?cues.featherTwitch:cues.lureTwitch;
      else if (popper) this.message=this.held?cues.popperWake:cues.popperRest;
      else if (this.held) this.message=feather?cues.featherLift:cues.lureSwimming;
      else if (this.baitId==='minnow') this.message=this.lureDepth>.016?cues.minnowRises:cues.minnowShallow;
      else if (water.column-this.lureDepth<.13) this.message=this.waterGearHint=water.column>0?cues.lureOnBed:cues.retrieveDry;
      else if (this.lureDepth>beforeDepth) this.message=feather?cues.featherSinking:cues.metalFlutters;
      else this.message=cues.lureSettled;
      // Compare the actual separation against the cast, not boat speed over ground.
      if (!this.waterGearHint && !tow && this.held && this.distance>this.throwRange+.8 && this.distance>this.lastRetrieveRange)
        this.waterGearHint=cues.boatOutrunsLure;
      if (!tow && !this.waterGearHint) this.lureMotionHint=this.message;
      this.lastRetrieveRange=this.distance;
      if (water.column<=0 || shore) {
        // Keep reeling, but close this encounter and read the wet site afresh when it returns.
        if (shore || (this.pursuit && !this.pursuit.away)) this.interest=0;
        this.pursuit=null; this.take=null;
        this.currentFeed=null; this.nextFeedCheck=0;
      } else if (!atRail && !this.lureHaul) {
        pursuitAdvanced=!!this.pursuit;
        this.advanceFeed(dt,water.point);
      }
    } else if (this.phase==='bite' && this.age>this.biteWindow) {
      if (this.method==='lure') {
        // A fish can spit the hook without taking the lure out of the water.
        const [x,,z]=FishingRodMotion.waterPoint(), depth=this.biteDepth;
        this.spookTake(cues.lureDropped);
        this.lureDepth=depth;
        this.target={x:x+Waves.originX,z:z+Waves.originZ};
        FishingRodMotion.rigSide=0;
        this.catchFish=null;
        this.transition('retrieve',this.spookMessage);
        this.nextFeedCheck=0; this.spookedUntil=1.3;
      } else {
        if (!this.retryBait(false)) {
          // The fish had the bait in its mouth, but the strike window closed without a hook.
          if (this.rigBait==='baited' && this.take && this.catchFish && !FirstBiteLesson.session) {
            this.loseBait();
          } else this.lose(cues.spatGone,'spit');
        }
      }
    } else if (this.phase==='fight') {
      // On the first run the stretching line, clutch and fish pull feed
      // back into each other. Integrate them together even on a long frame.
      const steps=this.fightClass==='small' ? 1 : Math.ceil(dt*120);
      for(let i=0;i<steps && this.phase==='fight';i++)this.fight(dt/steps);
    }
    if (!pursuitAdvanced && this.phase==='bite' && this.pursuit) this.swimPursuit(dt);
    if (this.phase==='wait' || this.phase==='retrieve' || this.phase==='bite') {
      const origin=FishingStation.origin;
      this.angle=Math.atan2(this.target.x-origin.x,this.target.z-origin.z);
      this.distance=Math.hypot(this.target.x-origin.x,this.target.z-origin.z);
    }
  }
};

export { Fishing };
