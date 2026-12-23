import { anglingText } from '../i18n/angling.js';
import { journalText, baitName } from '../i18n/fishing-journal.js';
import journalZh from '../i18n/fishing-journal.zh.js';
import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { fishingGroundHints, genericFishingGrounds, places } from '../world/layout.js';
import { seaClimateAt } from '../world/climate.js';
import { TAU, angWrap, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { fishingBaits, fishingSpecies } from './species.js';
import { southernFishingGrounds } from './southern-grounds.js';
import { OPEN_PLAIN, seabedAt } from '../world/seabed.js';
import { S } from '../voyage/state.js';

/* ---------- Boat fishing: feeding grounds, tackle and line ---------- */
// Clear the harbour shore and the 170 m reef edge through the whole arrival circle.
const tideLine={kind:'sounding',id:'tide-line',symbol:'fish-rod',name:genericFishingGrounds.offshore.name,x:DEPARTURE.x-550,z:DEPARTURE.z-300,R:8,radius:40,
  get description(){return anglingText('tideLine');}};
// Water where the same hunters come back to work the bait. Terns mark it from
// a distance while the fish are feeding.
const workedWaters=[{place:tideLine,ground:'offshore',hunter:'bluefin'}];
function workedWaterNear(x,z) {
  const water=workedWaters.find(({place})=>Math.hypot(Globe.dx(place.x-x),place.z-z)<620);
  if (!water) return null;
  const {place:{id,x:px,z:pz},ground}=water, hunter=fishingSpecies.find(f=>f.id===water.hunter);
  return {id,dx:Globe.dx(px-x),dz:pz-z,ground,seed:feedingCell(px,pz),hunter,feeding:feedingWeight(hunter,ground)>0};
}
// Guide order is independent of the sea order used by weather and the renderer.
const seaFishingGrounds=places.filter(place=>place.kind==='sea')
  .map(({id,name,ecology})=>[id,{name,...(ecology??southernFishingGrounds[id])}])
  .sort(([,a],[,b])=>Number(Boolean(a.guideLast))-Number(Boolean(b.guideLast)));
const groundDefinitions=[...Object.entries(genericFishingGrounds),...seaFishingGrounds];
const reefEdges=Object.fromEntries(groundDefinitions.map(([id,{reefEdge}])=>[id,reefEdge]));
// Keep the exported catalogue shape for current chart, fish-book and save users.
const fishingGrounds=Object.fromEntries(groundDefinitions.map(([id,{name,berth,reefEdge,forage,hunters,hint}])=>[
  id,{name,...(berth?{berth}:{}),...(reefEdge?{reefEdge:reefEdge.groundId}:{}),forage,hunters,hint:fishingGroundHints[id]??hint}
]));
const southCrown='south-polar-drift', southCrownOpen='south-polar-open-water';
const iceFishingMaxC=3.8; // Game habitat cutoff for the first ice-edge fish, not a physiological limit.
// Keep one chart/fish-book sea and store cold catches in that original ground.
// Warm open water has no northern fallback and is not a separate chart entry.
Object.defineProperty(fishingGrounds,southCrownOpen,{value:{
  name:fishingGrounds[southCrown].name,berth:southCrown,forage:[],hunters:[],
  hint:journalZh['hint.south-polar-open-water']
}});
const fishingRarities = {common:journalZh['rarity.common'], uncommon:journalZh['rarity.uncommon'], rare:journalZh['rarity.rare']};
const fishingPeriods = {dawn:journalZh['period.dawn'], day:journalZh['period.day'], dusk:journalZh['period.dusk'], night:journalZh['period.night']};
const fishingHours = {dawn:journalZh['hours.dawn'], day:journalZh['hours.day'], dusk:journalZh['hours.dusk'], night:journalZh['hours.night']};
const fishingWeathers = {clear:journalZh['weather.clear'], cloud:journalZh['weather.cloud'], wind:journalZh['weather.wind'], rain:journalZh['weather.rain'], fog:journalZh['weather.fog'], storm:journalZh['weather.storm']};
const FLOAT_TRIM=.038, FLOAT_HOOK_DROP=.347; // Float centre above water and hook below the flying float, in metres.
export const WIDE_HOOK_OPENING=.018; // Clear gap from hook point to shank, in metres.
// Body motion drives the swim animation. A species can feed and escape differently
// from others with the same swimming stroke (for example a scad and a saury).
const defaultFishBehaviour={school:'shoal',dash:'run',dive:'bottom',jump:'leap'};
function fishBehaviour(fish) { return fish.behaviour || defaultFishBehaviour[fish.fight]; }
const fishBehaviourNotes={
  shoal:{takeName:journalZh['takeName.shoal'],takeTime:1.65,strikeWindow:2.52,tip:journalZh['tip.shoal'],rodTip:journalZh['rodTip.shoal']},
  glide:{takeName:journalZh['takeName.glide'],takeTime:1.30,strikeWindow:2.35,tip:journalZh['tip.glide'],rodTip:journalZh['rodTip.glide']},
  reef:{takeName:journalZh['takeName.reef'],takeTime:1.56,strikeWindow:2.00,tip:journalZh['tip.reef']},
  leap:{takeName:journalZh['takeName.leap'],takeTime:.95,strikeWindow:1.88,tip:journalZh['tip.leap']},
  run:{takeName:journalZh['takeName.run'],takeTime:1.10,strikeWindow:2.08,tip:journalZh['tip.run']},
  bottom:{takeName:journalZh['takeName.bottom'],takeTime:1.80,strikeWindow:2.65,tip:journalZh['tip.bottom'],rodTip:journalZh['rodTip.bottom']}
};
// Where in the water a fish will take a bait. Bottom fish stay within reach of
// the bed. Deep fish hold below the light by day and follow the forage up at night.
function fishingLayerWeight(species,depth,column,period='day') {
  const upper=1-smooth(.5,1.5,depth), clearance=column-depth;
  const [top,foot]=species.depths ?? (species.layer==='deep' ? [60,320] : [0,species.layer==='bottom' ? 55 : 70]);
  const shelf=(top ? smooth(.65*top,top,depth) : 1)*(1-smooth(foot,1.25*foot+5,depth));
  switch (species.layer) {
    case 'surface': return (1+1.15*upper)*(1-smooth(2,4.5,depth));
    case 'bottom': return 2.65*(1-smooth(.5,3.5,clearance))*shelf;
    case 'deep': {
      if (species.substrate) return 2.4*(1-smooth(1.5,7,clearance))*shelf;
      // By night they follow the forage towards the surface, and start up at dusk.
      const risen=period==='day' ? 0 : (period==='night' ? smooth(.3,3,depth) : smooth(2.5,5.5,depth))*(1-smooth(.4*foot,.7*foot,depth));
      return 2.4*Math.max(risen,period==='night' ? 0 : shelf);
    }
    default: return (1-.32*upper-.40*smooth(3,6,depth))*shelf;
  }
}
const fishingBedNames={sand:journalZh['bed.sand'],rock:journalZh['bed.rock'],silt:journalZh['bed.silt'],deep:journalZh['bed.deep'],dry:journalZh['bed.dry']};
function fishingBedAt(point, surface=Waves.height(point.x-Waves.originX,point.z-Waves.originZ), bed={}) {
  // The highest overlapping terrain surface carries both the seabed and the sounding lead.
  const y=Islands.chartDepth(point.x,point.z,bed);
  const depth=Math.max(0,surface-y);
  let kind='deep';
  if (y>=-.38) kind='dry';
  else if (bed.site) {
    const site=bed.site, rocky=site.type===1 || site.type===3 || site.outerSkerry;
    // Exposed rock gives way to the gravel apron further down the same bank.
    if (site.silt && !site.outerSkerry) kind='silt';
    else if (rocky && y>=-clamp(site.H*.095,2.2,5.4)) kind='rock';
    else kind='sand';
  }
  // Past the coast survey the slope runs on down, far below an ordinary line.
  if (y<-62) {
    const open=seabedAt(point.x,point.z);
    return {depth:Math.max(0,surface+open.depth),kind:open.depth<OPEN_PLAIN ? open.kind : 'deep'};
  }
  return {depth,kind};
}
function fishingBottomWeight(fish,kind) {
  if (!fish.substrate || !kind || kind==='dry' || kind==='deep') return 0;
  if (fish.substrate===kind) return 2.8;
  // Sand borders both soft mud and rock. The two extremes share fewer foragers.
  return fish.substrate==='sand' || kind==='sand' ? .74 : .18;
}
// The sea sets the catch. Within reach of a shore, a sea with a reef edge fishes as that edge.
function fishingGroundAt(point) {
  const sea=SeaRegions.at(point.x,point.z)?.id || 'offshore', reef=reefEdges[sea];
  // FeedingWindow already keys on the ground at the hook, so a change of
  // habitat invalidates a cached pool without reading the boat's weather.
  const openSouth=sea===southCrown && seaClimateAt(point.x,point.z,S.wt).waterC>iceFishingMaxC;
  const id=openSouth ? southCrownOpen : reef && Islands.nearestShore(point.x-Waves.originX,point.z-Waves.originZ).d < reef.maxShoreDistanceMExclusive
    ? reef.groundId : sea;
  return {id, ...fishingGrounds[id]};
}
// The ship clock already follows longitude. Read the water's current weather even
// during a passing front or a gradual transition between weather presets.
function fishingConditions(hour=Weather.hour, water=Weather.cur) {
  const period=hour<5 || hour>=20 ? 'night' : hour<8 ? 'dawn' : hour<17 ? 'day' : 'dusk';
  let weather='clear';
  if (water.storm>=.77 || (water.storm>=.54 && water.wind>=14)) weather='storm';
  else if (water.rain>=.09) weather='rain';
  else if (water.fogA>=.48) weather='fog';
  else if (water.wind>=11) weather='wind';
  else if (water.cloud>=.58) weather='cloud';
  return {period,weather,waterC:Math.round(water.waterC)};
}
// Season and the warm and cold currents reach the fish through the water itself.
function waterSuits({water:[cold,warm]},waterC) {
  return smooth(cold-3,cold,waterC)*(1-smooth(warm,warm+3,waterC));
}
// Neither the hour nor the weather reaches fish on a deep slope.
function feedingWeight(species, ground, conditions=fishingConditions(), below=false) {
  const home=species.grounds[ground];
  if (!home) return 0;
  const active=below || species.periods.includes(conditions.period), suited=below || species.weather.includes(conditions.weather);
  if (!active && species.rarity!=='common') return 0;
  if (!suited && species.rarity==='rare') return 0;
  const abundance=species.rarity==='rare' ? .26 : species.rarity==='uncommon' ? .61 : 1;
  return home*abundance*(active?1:.47)*(suited?1:.62)*waterSuits(species,conditions.waterC);
}
function permitsShoalFeedingSign(species,point,water) {
  const conditions=fishingConditions(Weather.hour,water);
  return species.periods.includes(conditions.period) &&
    feedingWeight(species,fishingGroundAt(point).id,conditions)>0;
}
// Feeding guilds respond differently to the same moving lure. These preferences
// shape a cast within its eligible pool; they never open a closed feeding window.
const lurePresentations={
  minnow:{school:'swim',dash:'swim',jump:'twitch',dive:'pause'},
  spoon:{school:'pause',dash:'swim',jump:'twitch',dive:'pause'},
  jig:{school:'twitch',dash:'twitch',jump:'twitch',dive:'pause'},
  popper:{school:'twitch',dash:'twitch',jump:'pause',dive:'twitch'},
  feather:{school:'twitch',dash:'swim',jump:'twitch',dive:'pause'}
};
function fishRetrieveHint(fish,baitId) {
  const motion=lurePresentations[baitId]?.[fish.fight];
  if (!motion || !fish.food.includes(baitId)) return '';
  const bait=fishingBaits.find(b=>b.id===baitId);
  const description=motion==='swim' || motion==='twitch' ? motion :
    baitId==='popper' || baitId==='minnow' ? 'pause' : 'fall';
  return journalText('retrieve.'+description,{bait:baitName(bait)});
}
// `empty` is the share of the draw in which nothing comes by. Thin water then
// means a longer wait, not a rare fish on every cast.
function pickFeedingFish(weight, random, pool=fishingSpecies, empty=0) {
  const weights=pool.map(weight), total=weights.reduce((sum,n)=>sum+n,0);
  if (total<=0) return null;
  let roll=random()*(total+empty);
  for (let i=0;i<weights.length;i++) if ((roll-=weights[i])<0) return pool[i];
  if (roll<empty) return null;
  for (let i=weights.length-1;i>=0;i--) if (weights[i]>0) return pool[i];
}
function feedingCell(x,z,cellSize=1) {
  // Hash the same fishing ground after a circumnavigation, while positions stay continuous on this lap.
  const column=Globe.xNear(x*cellSize,DEPARTURE.x)/cellSize;
  return Math.imul(column,73856093)^Math.imul(z,19349663)^0x9e3779b9;
}
function feedingFishLength(school,index) {
  const [small,large]=school.species.length;
  return Math.min(.72,lerp(small,large,.30+.66*((index*7+3)%11)/10));
}
function schoolProfile(ground, seed, hunting, scatter=false) {
  const random=mulberry32(seed), water=fishingGrounds[ground];
  const conditions=fishingConditions();
  // This school track swims at the surface, not along the seabed.
  const forage=fishingSpecies.filter(f=>water.forage.includes(f.id) ||
    (f.grounds[ground] && f.layer!=='bottom' && f.fight==='school' && f.length[1]<.85));
  const species=pickFeedingFish(f=>feedingWeight(f,ground,conditions),random,forage);
  let predator=null;
  if (hunting) {
    const hunters=fishingSpecies.filter(f=>water.hunters.includes(f.id) || (f.trophy && f.grounds[ground]));
    predator=pickFeedingFish(f=>feedingWeight(f,ground,conditions),random,hunters);
    if (!predator) {
      // Resident predators can still work the bait ball outside the trophy hunters' feeding windows.
      // Bottom fish never rise to it.
      predator=pickFeedingFish(f=>f!==species && f.layer!=='bottom' && f.length[1]>.55 && (f.food.includes('sardine') || f.food.includes('squid'))
        ? feedingWeight(f,ground,conditions) : 0,random);
    }
  }
  const formation=predator ? 'ball' : scatter ? 'scatter' : 'ribbon';
  const count=formation==='ball' ? 10 : formation==='ribbon' ? 7 : 5;
  return {species,predator,formation,count,seed:random()*TAU,heading:random()*TAU,pressure:0};
}
function feedingTurn(school,index,time,r=school.radius) {
  const length=feedingFishLength(school,index), rank=(index+.5)/school.count;
  const key=school.seed+index*2.39996, variation=.5+.5*Math.sin(key*1.41);
  const source=school.source || school, traveling=source.R!==undefined;
  const ribbon=school.formation==='ribbon', ball=school.formation==='ball';
  const leaper=school.species.shape==='flying' || school.species.shape==='needle';
  const turnRate=source.turnRate||0, boatAlarm=source.boatAlarm||0;
  const sweep=.24+.19*school.species.length[1], pace=1.13+.29*variation;
  const stroke=pace*time+key, effort=smooth(-.30,.82,Math.sin(stroke));
  const flurry=school.scatter;
  // Sample the same piece of track for position and for the direction of travel.
  // A trailing fish traces an earlier bend; it does not yaw in place with the leader.
  const track=offset=>{
    const t=time+offset;
    const seek=school.seed+t*sweep+.19*Math.sin(.53*t+school.seed);
    let along,across;
    if(ball){
      const angle=seek+key+.16*Math.sin(t*.62+key), ring=r*(.32+.49*rank);
      along=ring*Math.cos(angle);
      across=.84*ring*Math.sin(angle);
    }else if(ribbon && traveling){
      along=r*(1.06-2.12*rank+.09*Math.sin(key))+.16*Math.sin(.56*t+key);
      across=r*(.25*Math.sin(key)+.15*Math.sin(.50*t+school.seed-1.7*rank));
    }else if(ribbon){
      const angle=seek-2.20*rank+.09*Math.sin(key), lane=.11*r*Math.sin(key);
      along=(1.02*r+lane)*Math.sin(angle);
      across=(.49*r+lane)*Math.cos(angle)+.075*Math.sin(t*.66+key);
    }else{
      const station=index*TAU/school.count+school.seed;
      const angle=seek*(1+.24*variation)+key;
      along=r*(.59*Math.cos(station)+.39*Math.cos(angle));
      across=r*(.52*Math.sin(station)+.32*Math.sin(angle));
    }
    let h=school.heading+turnRate*offset;
    if(ribbon && traveling && source.trailHeading!==undefined){
      const rear=source.trailHeading+source.trailRate*offset;
      h+=rank*angWrap(rear-h);
    }
    let x=along*Math.sin(h)+across*Math.cos(h),z=along*Math.cos(h)-across*Math.sin(h),startle=0;
    if(flurry){
      const dx=x-(flurry.splashX||0),dz=z-(flurry.splashZ||0),distance=Math.hypot(dx,dz);
      const age=flurry.age+t-S.t-.05-.42*Math.min(1,distance/(2*r))-.06*variation;
      startle=flurry.strength*smooth(0,.86,age)*(1-smooth(4.5,12,age));
      const reach=r*.65*startle/(distance+.35);
      x+=dx*reach;z+=dz*reach;
    }
    const feeding=smooth(.57,.98,Math.sin(t*(.59+.14*variation)+key));
    const lift=feeding*(.42+.58*smooth(-.35,.82,Math.sin(t*.27-key)));
    const beneath=.17+.38*variation+.13*Math.sin(.64*t+key)+.10*rank;
    const depth=(school.dip||0)+length*(lerp(beneath,leaper?-.34:.008,lift)+.67*startle+.74*boatAlarm);
    return {x,z,depth,startle,lift};
  };
  const step=.035, here=track(0), prev=track(-step);
  const dx=here.x-prev.x+(school.vx||0)*step, dz=here.z-prev.z+(school.vz||0)*step;
  const yaw=Math.atan2(dx,dz),pitch=clamp(Math.atan2(here.depth-prev.depth,Math.hypot(dx,dz)),-.72,.72);
  const alarm=Math.max(here.startle,boatAlarm);
  const roll=clamp(.09*Math.sin(stroke)+.20*Math.sin(.55*time+key)+
    .32*turnRate+.46*here.lift*Math.cos(key),-.85,.85);
  // The tail slows and the stroke narrows through a glide. Shorter fish beat faster.
  const swim=time*(9.1+2.2*variation-2.1*length)-1.8*Math.cos(stroke)+key+2.4*alarm;
  const amplitude=.045+.145*effort+.10*alarm;
  return {x:school.x+here.x,z:school.z+here.z,yaw,pitch,depth:here.depth,roll,swim,amplitude,length};
}

export {
  FLOAT_HOOK_DROP, FLOAT_TRIM, feedingCell, feedingTurn, feedingWeight, fishBehaviour,
  fishBehaviourNotes, fishRetrieveHint, fishingBedAt, fishingBedNames, fishingBottomWeight,
  fishingConditions, fishingGroundAt, fishingGrounds, fishingHours, tideLine, workedWaterNear, fishingLayerWeight,
  fishingPeriods, fishingRarities, fishingWeathers, lurePresentations, permitsShoalFeedingSign, pickFeedingFish,
  schoolProfile
};
