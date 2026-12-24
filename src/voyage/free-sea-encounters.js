import { M4, mulberry32, smooth, TAU } from '../core/math.js';
import { bootQuery } from '../startup/cover-state.js';
import { fromRlyeh, voyage } from './catalog.js';
import { voyageSlot } from '../storage/keys.js';
import { Boat } from '../vessels/boat-state.js';
import { Activity } from './activity.js';
import { MailRelay, Anchorage, CampShore, FogVoyage, HomeBay, Snd } from './aboard.js';
import { S, underway } from './state.js';
import { dolphinPod, swim } from '../wildlife/dolphins.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { Islands } from '../world/coastlines.js';
import { currentAt } from '../world/currents.js';
import { DriftLantern } from '../world/drift-lantern.js';
import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { makeSeaEncounterDirector } from '../world/sea-encounter-director.js';
import { seaEncounterClue, seaEncounterLine } from '../world/sea-encounter-text.js';
import { Sky } from '../world/sky.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { waterAhead } from './sea-approach.js';
import { passingPacket, sailPacket } from './passing-packet.js';

const kinds=[
  {id:'tern-chase',after:1800},
  {id:'whale-pair',after:3600},
  {id:'passing-shower',weight:({W,light})=>Weather.ovr<0 && W.storm<.23 && W.snow===0 ? light*.84 : 0},
  {id:'bow-dolphins',weight:({W,light})=>Boat.area>.3 && Boat.u>1.1 ? light*(1-W.storm) : 0},
  {id:'drift-wreck',weight:({W})=>.6*(1-W.storm)},
  {id:'drift-crate',weight:({W})=>.85*(1-W.storm)},
  {id:'passing-packet',weight:({W})=>MailRelay.live || W.storm>.58 ? 0 : .9},
  {id:'passing-whale',weight:({W})=>(.35+.65*Weather.F.whale)*(1-.75*smooth(.38,.88,W.storm))},
  {id:'flying-fish-pass',weight:({W,light})=>(.2+.8*light)*(.25+W.warm)*(1-.82*smooth(.38,.89,W.storm))},
  {id:'feeding-terns',weight:({W,light})=>(.24+.76*light)*(.5+.5*W.fish)*(1-.70*smooth(.42,.86,W.storm))},
  {id:'unmoored-lantern',weight:({W,light})=>DriftLantern.mode==='off' || Activity.fogShip?0:.30+.8*W.fogA+.3*(1-light)}
];
// Keep one sailing clock and the existing actors. The local sea only chooses
// which kinds can begin; crossing a sea line never clears a passing actor.
const southernSights={
  'south-coral':['bow-dolphins','flying-fish-pass'],
  'copper-current':['feeding-terns','unmoored-lantern'],
  'roaring-westerlies':['drift-wreck','passing-shower'],
  'south-polar-drift':['passing-whale','drift-wreck']
};
// Beyond the first watch, alternate places worth fishing or exploring
// and crossings worth watching or hailing. Local southern fauna take priority.
const foraging=['feeding-terns','flying-fish-pass','drift-wreck','unmoored-lantern','passing-shower'];
const crossings=['passing-packet','passing-whale','bow-dolphins','drift-crate'];
function sightsFor(sea,seconds) {
  const local=sea && southernSights[sea.id];
  const watch=Math.floor(seconds/1800);
  return local || (watch===0 ? null : watch%2 ? foraging : crossings);
}
const voyageSightKinds=kinds.map(kind=>({...kind,
  weight:sample=>sample.sights && !sample.sights.includes(kind.id) ? 0 : kind.weight(sample)
}));
const driftId='unmoored-lantern', whaleId='passing-whale', fishId='flying-fish-pass', birdsId='feeding-terns';
const Local=(x,z)=>[Globe.dx(x-Waves.originX),z-Waves.originZ];

const absolute = ([x,z]) => ({x:Globe.xNear(Waves.originX+x,DEPARTURE.x),z:Waves.originZ+z});

function beginWhale(random,pair=false) {
  if(Whales.list.length) return null;
  const spot=waterAhead(random,Math.max(54,Boat.u*14),-18,(x,z,[fx,fz],side)=>{
    const sign=Math.sign(side || 1), vx=.48*fx-sign*.80*fz, vz=.48*fz+sign*.80*fx;
    return [0,48,96,155,210].every(m=>Islands.heightAt(x+vx*m,z+vz*m)<-18 &&
      (!pair || Islands.heightAt(x+vx*m+fx*13,z+vz*m+fz*13)<-18));
  });
  if(!spot)return null;
  const [x,z,side]=spot,[fx,fz]=Boat.fwd(), sign=Math.sign(side || 1);
  const whale=Whales.newWhale(x,z,[x+(.48*fx-sign*.80*fz)*230,z+(.48*fz+sign*.80*fx)*230],false,3);
  whale.crossing=true;
  whale.awaitingEncounterSong=true;
  whale.model=M4.trs([x,whale.y,z],whale.heading,0,0);
  Whales.list.push(whale);
  let companion;
  if(pair){
    companion=Whales.newWhale(x+fx*13,z+fz*13,[whale.wp[0]+fx*13,whale.wp[1]+fz*13],false,3);
    companion.crossing=true;
    companion.diveUntil=4;
    companion.model=M4.trs([companion.x,companion.y,companion.z],companion.heading,0,0);
    Whales.list.push(companion);
  }
  return {...absolute(spot),whale,companion};
}
function nearbySchool(x,z) {
  return Schools.list.find(s=>s.life-s.t>100 && Math.hypot(s.x-x,s.z-z)<12);
}
function makeRoamingSchool(x,z,random) {
  return {...Schools.roamingProfile(x,z,random),x,z,R:9+14*random(),cruise:.28+.35*random(),weave:.18+.27*random(),
    vx:0,vz:0,life:175+45*random(),t:0,k:0};
}
function beginFeedingTerns(random,spot=waterAhead(random,36,-1),low=false) {
  if(!spot)return null;
  let school=nearbySchool(spot[0],spot[1]);
  if(!school && Schools.list.length>=3)return null;
  const created=!school;
  if(created) school=makeRoamingSchool(spot[0],spot[1],random);
  const existing=Birds.list.filter(b=>b.school===school);
  const birds=existing.length?existing:Birds.spawnHunters(school,{random,approach:16});
  if(!birds.length)return null;
  if(created) Schools.list.push(school);
  if(low && !existing.length)for(const bird of birds){
    bird.alt*=.32;
    bird.p[1]=bird.alt;
    bird.rad*=.5;
    if(bird.leadHunter)bird.dive=3.2;
  }
  return {...absolute([school.x,school.z]),school,birds,ownedBirds:existing.length===0};
}
function beginFishPass(random) {
  const spot=waterAhead(random,14,-1);
  if(!spot)return null;
  const fish=Fish.spawn(1,random,spot);
  if(!fish?.length)return null;
  return {...absolute(spot),fish,random,lastBurst:0};
}
function beginLantern(random,W) {
  const drive=.12+.07*Math.max(0,Math.min(4,W.wind));
  const set=currentAt(Weather.absX(),Weather.absZ());
  const vx=set[0]+drive*Math.sin(Waves.windAng)+.06*(random()-.5), vz=set[1]+drive*Math.cos(Waves.windAng)+.06*(random()-.5);
  const spot=waterAhead(random,32,-5,(x,z)=>[60,115,170].every(age=>Islands.heightAt(x+vx*age,z+vz*age)<-5));
  if(!spot)return null;
  return {...absolute(spot),vx,vz,yaw:random()*TAU,startedAt:S.simT,expiresAt:S.simT+180};
}
function begin(id,{W},seed) {
  const random=mulberry32(seed);
  if(id==='whale-pair'){
    const pair=beginWhale(random,true);
    return pair && {...pair,id:whaleId,watch:'pair'};
  }
  if(id==='tern-chase'){
    const spot=waterAhead(random,Math.max(32,Boat.u*13),-2);
    if(!spot || Schools.list.length>=3)return null;
    const fish=Fish.spawn(1,random,spot);
    if(!fish?.length)return null;
    const hunt=beginFeedingTerns(random,spot,true);
    return hunt && {...hunt,id:birdsId,watch:'hunt',random,fish,lastBurst:0};
  }
  if(id==='bow-dolphins'){
    const side=(random()<.5?-1:1)*(Boat.ship.beam*.5+8);
    const [fx,fz]=Boat.fwd(), x=Boat.x+fz*side,z=Boat.z-fx*side;
    if(Islands.heightAt(x,z)>-5)return null;
    return {...absolute([x,z]),pod:dolphinPod(side,S.simT,seed)};
  }
  if(id==='passing-shower'){
    // Project one crossing from the departure bearing. Neither the eye nor the helm steers the cloud.
    const wx=Math.sin(Waves.windAng), wz=Math.cos(Waves.windAng);
    const drift=Math.min(W.wind*.14,.3*Boat.u);
    const fore=Math.min(152,Math.max(90,Boat.u*48));
    const spot=waterAhead(random,fore,-2,(x,z,_,side)=>Math.abs(side)<=.36*fore);
    if(!spot)return null;
    const point=absolute(spot);
    const shower={...point,vx:wx*drift,vz:wz*drift,at:S.simT,start:S.simT,width:47,turn:0};
    Weather.passingShower=shower;
    return {...point,shower};
  }
  if(id==='drift-crate' || id==='drift-wreck'){
    const wreck=id==='drift-wreck';
    const spot=waterAhead(random,wreck?50:Math.min(52,Math.max(36,Boat.u*12)),wreck?-6:-2,(x,z,_,side)=>Math.abs(side)>3 && Math.abs(side)<10);
    if(!spot)return null;
    const point=absolute(spot);
    if(wreck)return {...point,wreck:{...point,yaw:Boat.heading+.51},at:S.simT};
    return {...point,crate:{...point},at:S.simT};
  }
  if(id==='passing-packet')return passingPacket(random);
  if(id===whaleId)return beginWhale(random);
  if(id===birdsId)return beginFeedingTerns(random);
  if(id===fishId)return beginFishPass(random);
  return beginLantern(random,W);
}

function position(event) {
  if(event.pod){const [x,,z]=event.pod.animals[0].p;return [x,z];}
  const moving=event.shower || event.packet || event.crate || event.wreck;
  if(moving)return Local(moving.x,moving.z);
  if(event.whale)return [event.whale.x,event.whale.z];
  if(event.school)return [event.school.x,event.school.z];
  return event.id===driftId?DriftLantern.position(event):Local(event.x,event.z);
}
function range(event) {
  const [x,z]=position(event);
  return Math.hypot(x-Boat.x,z-Boat.z);
}
function progress(event,{W,simT},age) {
  const gap=range(event);
  if(gap>650 || (event.whale && !Whales.list.includes(event.whale)) ||
      (event.school && (!Schools.list.includes(event.school) || !event.birds.some(b=>b.school===event.school && Birds.list.includes(b)))) ||
      (event.id===driftId && (DriftLantern.mode==='off' || simT>=event.expiresAt && gap>95))) return false;
  if(event.crate?.lift && simT-event.crate.lift.at>5)return false;
  if((event.wreck || event.crate) && Islands.heightAt(...position(event))>-.2)return false;
  if(event.shower && simT-event.shower.start>=146)return false;
  if(event.watch==='hunt' && age<=20 && age-event.lastBurst>=3){
    event.lastBurst=age;
    const burst=Fish.spawn(1,event.random,[event.school.x,event.school.z]);
    event.fish=event.fish.filter(f=>Fish.list.includes(f)).concat(burst||[]);
  }
  if(event.id===fishId && age>18)return false;
  const near=event.id===whaleId?175:event.id===fishId?85:95;
  if(gap<near && age>=9)event.phase='near';
  if(event.id===fishId && age<=15 && age-event.lastBurst>=5 && gap<55 && W.storm<.93) {
    event.lastBurst=age;
    const spot=waterAhead(event.random,12,-1);
    const fish=spot && Fish.spawn(1,event.random,spot);
    if(fish?.length) event.fish.push(...fish);
    event.fish=event.fish.filter(f=>Fish.list.includes(f));
  }
  return true;
}
function discard(event) {
  if(event.shower)Weather.passingShower=null;
  for(const whale of [event.whale,event.companion]) if(whale) {
    const at=Whales.list.indexOf(whale);
    if(at!==-1)Whales.list.splice(at,1);
  }
  if(event.ownedBirds) for(const bird of event.birds) bird.life=Math.min(bird.life,0);
  // Fish finish their existing flight/entry. The real school remains under the ordinary ecology lifetime.
}
let director, randomState;

function startDirector(saved) {
  // Continue the same Mulberry32 stream after a reload. Its state advances by
  // the same additive step as mulberry32, independent of actor/world draws.
  const seed=bootQuery.get('seed');
  randomState=saved?.randomState ?? ((seed===null ? Math.random()*0x100000000 : Number(seed)) ^ 0x53456131);
  const stream=mulberry32(randomState);
  director=makeSeaEncounterDirector(voyageSightKinds,()=>{
    randomState=(randomState+0x6D2B79F5)|0;
    return stream();
  },{
    begin(id,sample,seed) {
      const event=begin(id,sample,seed);
      // Reuse the actor's seed: both lines stay paired without another draw.
      if(event)event.textVariant=((seed^(seed>>>16))>>>0)%3;
      return event;
    },
    progress,finish:discard
  },saved);
}

function isCheckpoint(saved) {
  if (!saved || !Number.isFinite(saved.elapsed) || saved.elapsed<0 ||
      !Number.isSafeInteger(saved.next) || saved.next<Math.floor(saved.elapsed+1e-8) ||
      !Number.isInteger(saved.randomState) || (saved.randomState|0)!==saved.randomState ||
      !Array.isArray(saved.last) || saved.last.length>kinds.length) return false;
  const ids=new Set();
  for (const record of saved.last) {
    if (!Array.isArray(record) || record.length!==2) return false;
    const [id,at]=record;
    if (ids.has(id) || !kinds.some(kind=>kind.id===id) ||
        !Number.isSafeInteger(at) || at<0 || at>Math.floor(saved.elapsed+1e-8)) return false;
    ids.add(id);
  }
  return true;
}

export const FreeSeaEncounters={
  get sailingSeconds(){return director?.elapsed ?? 0;},
  get active(){return director?.active;},
  position,
  get enabled(){return voyageSlot==='free';},
  update(W,travelDt) {
    if (!director) {
      startDirector();
      // A new departure can see the foraging birds before the first timed encounter.
      // The school swims and scatters normally, even if the player never casts.
      const spot=Local(DEPARTURE.x-34,DEPARTURE.z+10);
      if (Math.hypot(spot[0]-Boat.x,spot[1]-Boat.z)<65 && Islands.heightAt(...spot)<-1) {
        const patch=beginFeedingTerns(mulberry32(randomState),spot,true);
        if (patch) {
          patch.school.cruise=.16;
        }
      }
    }
    const sailing=underway && !document.hidden && !Activity.temple && Activity.trial!=='sailing' &&
      Activity.survival==='aboard' && !Anchorage.point && !HomeBay.held && !FogVoyage.holding &&
      !CampShore.active && !Boat.ground && Boat.u>.55;
    const sea=sailing && SeaRegions.at(Weather.absX(),Weather.absZ());
    const event=director.update(sailing?travelDt:0,{
      W,light:smooth(-.16,.12,Sky.sunDir[1]),simT:S.simT,sights:sightsFor(sea,director.elapsed+travelDt)
    });
    if(event?.pod && !swim(event.pod,S.simT)){director.end();return null;}
    if(event?.packet && !sailPacket(event)){director.end();return null;}
    const adrift=event?.crate || event?.wreck;
    if(adrift && !adrift.lift){
      const elapsed=S.simT-event.at, leeway=(event.wreck ? .008 : .024)*W.wind;
      const set=currentAt(adrift.x,adrift.z);
      event.at=S.simT;
      adrift.x+=(set[0]+Math.sin(Waves.windAng)*leeway)*elapsed;
      adrift.z+=(set[1]+Math.cos(Waves.windAng)*leeway)*elapsed;
    }
    return event;
  },
  end(){director?.end();},
  checkpoint() {
    return this.enabled && !voyage && !fromRlyeh && director ? {freeSea:{...director.checkpoint(),randomState}} : {};
  },
  restore(saved) {
    if (this.enabled && !voyage && !fromRlyeh && isCheckpoint(saved)) startDirector(saved);
  },
  cue(event) {
    // Rendering does not choose an encounter. Sound is the whale's existing directional cue.
    if(!event || event.cued || event.id!==whaleId || !Snd.ready)return;
    const [x,z]=position(event), location=Snd.location(x,-8,z), whale=event.whale;
    if (whale && Whales.songBusy(whale,location[0])) {
      if (whale.reserveEncounterSong === undefined) whale.reserveEncounterSong=true;
      return;
    }
    const stop=Snd.song(...location);
    event.cued=true;
    if (whale) {
      whale.awaitingEncounterSong=false;
      whale.reserveEncounterSong=false;
      whale.songBusyUntil=stop;
    }
  },
  clue(event) {
    if(!event)return '';
    if(event.shower?.crossed)return event.shower.turn>.1?seaEncounterLine('passingShowerCleared'):'';
    return range(event)<180 ? seaEncounterClue(event) : '';
  },
  encounterFor(event,subject) {
    if(!event)return null;
    if(event.school && subject.school===event.school && range(event)<105)return event.id;
    return event.fish?.includes(subject) && subject.launched && subject.clearance>.06 && range(event)<95?fishId:null;
  }
};
