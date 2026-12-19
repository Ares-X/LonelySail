import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { fishingGroundHints, genericFishingGrounds, places } from '../world/layout.js';
import { seaClimateAt } from '../world/climate.js';
import { TAU, angWrap, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { fishingBaits, fishingSpecies } from './species.js';
import { southernFishingGrounds } from './southern-grounds.js';
import { S } from '../voyage/state.js';

/* ---------- 船钓 · feeding grounds, tackle and line ---------- */
// Clear the harbour shore and the 170 m reef edge through the whole arrival circle.
const tideLine={kind:'sounding',id:'tide-line',symbol:'fish-rod',name:genericFishingGrounds.offshore.name,x:DEPARTURE.x-550,z:DEPARTURE.z-300,R:8,radius:40,
  description:'出港往东南约六百米，云镜海的静水到此为止，外海的潮线带着浮沫贴过来。'};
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
  hint:'冰退得远，外侧少见鱼影。水凉下来时，可以在留下的冰缘再试。'
}});
const fishingRarities = {common:'常见', uncommon:'少见', rare:'稀有'};
const fishingPeriods = {dawn:'清晨', day:'白昼', dusk:'黄昏', night:'夜间'};
const fishingHours = {dawn:'05–08时', day:'08–17时', dusk:'17–20时', night:'20–05时'};
const fishingWeathers = {clear:'普通海况', cloud:'阴云', wind:'大风', rain:'降雨', fog:'海雾', storm:'风暴'};
const FLOAT_TRIM=.038, FLOAT_HOOK_DROP=.347; // Float centre above water and hook below the flying float, in metres.
export const WIDE_HOOK_OPENING=.018; // Clear gap from hook point to shank, in metres.
// Body motion drives the swim animation. A species can feed and escape differently
// from others with the same swimming stroke (for example a scad and a saury).
const defaultFishBehaviour={school:'shoal',dash:'run',dive:'bottom',jump:'leap'};
function fishBehaviour(fish) { return fish.behaviour || defaultFishBehaviour[fish.fight]; }
const fishBehaviourNotes={
  shoal:{takeName:'连续点饵',takeTime:1.65,strikeWindow:2.52,tip:'漂尖连续轻点时让它吃稳。鱼折回船边，及时卷走松线。',rodTip:'竿尖细碎连点时先等一等。遛鱼时它一折回，及时卷走松线。'},
  glide:{takeName:'衔饵横走',takeTime:1.30,strikeWindow:2.35,tip:'留意漂尖横着走、钓线偏向一边。中鱼后顺着线看它换向。',rodTip:'钓线横移时留意竿尖，等鱼持续带线再扬竿。'},
  reef:{takeName:'向下重顿',takeTime:1.56,strikeWindow:2.00,tip:'竿尖往下拗时留意礁坡。它贴向哪边，就把竿低低带向另一边。'},
  leap:{takeName:'掠饵回咬',takeTime:.95,strikeWindow:1.88,tip:'鱼往上冲时压低竿尖，给它跃水的余地。落水后收起松线。'},
  run:{takeName:'追饵拉线',takeTime:1.10,strikeWindow:2.08,tip:'吃饵会把钓线迅速拉直。第一阵冲势强时让线，缓下来再收。'},
  bottom:{takeName:'衔饵上托',takeTime:1.80,strikeWindow:2.65,tip:'衔饵上抬时漂尖会升起来。鱼往深处扎时稳住竿，趁它歇劲再牵。',rodTip:'鱼托起钩饵时，压弯的竿尖会回直。等竿梢重新持续吃重再扬竿。'}
};
// Feeding layers describe where the fish intercepts a bait, independent of how it fights.
const fishingLayers={
  surface:'贴浪觅食，先试水面至水下半米。',
  midwater:'在水层中巡游，先从漂下 1.5 至 3 米试起。',
  deep:'守在饵鱼群下方，先探水下 3 至 6 米。',
  bottom:'多在近底觅食，先把饵送近海底。'
};
function fishingLayerWeight(species,depth,column) {
  const upper=1-smooth(.5,1.5,depth), lower=smooth(1.5,5,depth);
  switch (species.layer) {
    case 'surface': return 1+1.15*upper-.70*lower;
    case 'deep': return 1-.62*upper+1.40*lower;
    case 'bottom': return 1-.70*upper+.65*lower+1.65*(1-smooth(.25,1.65,column-depth));
    default: return 1-.32*upper-.40*smooth(3,6,depth);
  }
}
const fishingBedNames={sand:'砂砾底',rock:'岩礁底',silt:'软泥底',deep:'未触底',dry:'岸石'};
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
  return {period,weather};
}
function feedingWeight(species, ground, conditions=fishingConditions()) {
  const home=species.grounds[ground];
  if (!home) return 0;
  const active=species.periods.includes(conditions.period), suited=species.weather.includes(conditions.weather);
  if (!active && species.rarity!=='common') return 0;
  if (!suited && species.rarity==='rare') return 0;
  const abundance=species.rarity==='rare' ? .26 : species.rarity==='uncommon' ? .61 : 1;
  return home*abundance*(active?1:.47)*(suited?1:.62);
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
  const bait=fishingBaits.find(b=>b.id===baitId).name;
  if (motion==='swim') return bait+'连续匀收，让它追上移动的饵。';
  if (motion==='twitch') return bait+'停半拍再短收，它爱追突然蹿动的饵。';
  if (baitId==='popper' || baitId==='minnow') return bait+'收一截再停半拍，它常趁拟饵停游时下口。';
  return bait+'收一截再松手，它常在拟饵飘落时截口。';
}
function pickFeedingFish(weight, random, pool=fishingSpecies) {
  const weights=pool.map(weight), total=weights.reduce((sum,n)=>sum+n,0);
  if (total<=0) return null;
  let roll=random()*total;
  for (let i=0;i<weights.length;i++) if ((roll-=weights[i])<0) return pool[i];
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
      predator=pickFeedingFish(f=>f!==species && f.length[1]>.55 && (f.food.includes('sardine') || f.food.includes('squid'))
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
    const depth=length*(lerp(beneath,leaper?-.34:.008,lift)+.67*startle+.74*boatAlarm);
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
  fishingConditions, fishingGroundAt, fishingGrounds, fishingHours, tideLine, fishingLayerWeight, fishingLayers,
  fishingPeriods, fishingRarities, fishingWeathers, lurePresentations, permitsShoalFeedingSign, pickFeedingFish,
  schoolProfile
};
