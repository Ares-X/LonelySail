import { TAU } from '../core/math.js';
import { seasonLength } from '../world/climate.js';

// Ship-clock zero is the northward equinox. March's overlap belongs to
// the outward leg, and both halves of the chart use the same local year.
function whaleSeason(latitude, time) {
  const year=((time+(latitude<0?seasonLength/2:0))%seasonLength)/seasonLength;
  return year<10/48 ? 'poleward' : year<26/48 ? 'feeding' : year<38/48 ? 'equatorward' : 'breeding';
}

// The chart is only 67 km around. Compress horizontal habitat bands to
// 100 chart metres per design mile. Keep soundings and animals in metres.
export function whaleHabitat({latitude,time,shore,depth,current,waterC}) {
  const phase=whaleSeason(latitude,time), lat=Math.abs(latitude);
  if (depth<16 || shore<30) return null;
  if (phase==='feeding' ? lat<48 || lat>80 :
      phase==='breeding' ? lat<10 || lat>28 || waterC<18 : lat<25 || lat>50) return null;
  let species;
  if (shore<=800 && depth<=200 && (shore>=50 || phase==='poleward') && !(shore>=200 && current>.35)) species='gray';
  else if (depth>500 && shore>=1500) species='blue';
  else if (shore>=200 && shore<=3000 && (depth<=500 || phase==='poleward' || phase==='equatorward')) species='humpback';
  else return null;
  const calves=phase==='poleward' && shore<=300 && depth<=200;
  const feeding=phase==='feeding';
  return {species,phase,shore,calves,feeding,hemisphere:Math.sign(latitude),
    // Cold coastal currents concentrate feeding groups along the shelf.
    density:feeding ? .72+.28*Math.max(0,-current) : .65};
}

const count=(random,min,max)=>min+Math.floor(random()*(max-min+1));
export function whalePod(habitat,random) {
  const {species,phase,feeding,hemisphere,calves}=habitat;
  const blue=species==='blue', gray=species==='gray', breeding=phase==='breeding';
  const pair=calves && (habitat.shore<50 || random()<(gray?.34:.27));
  const size=pair ? 2 : blue ? (random()<.8?1:2) : breeding ? count(random,2,gray?4:5) :
    feeding && !gray ? (random()<.025?10:count(random,2,8)) : count(random,1,3);
  const migrating=!feeding && !breeding;
  const north=(phase==='poleward')===(hemisphere>0);
  const heading=migrating ? (north?0:Math.PI)+(random()-.5)*1.1 : random()*TAU;
  const speed=breeding ? .55+random() : migrating ? 1.55+random()*1.5 : .8+random()*.75;
  const breach=!blue && random()<(gray?.012:feeding?.06:.17);
  const slaps=!blue && !breach && random()<(gray?.04:migrating?.10:.22) ? count(random,2,5) : 0;
  const blows=gray || blue ? count(random,3,5) : count(random,2,4);
  const interval=20+20*random();
  const diveMinutes=blue ? count(random,8,15) : gray ? count(random,3,6) : count(random,5,12);
  return {species,phase,feeding,pair,size,heading,speed,breach,slaps,blows,interval,diveMinutes};
}
