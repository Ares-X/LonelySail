import { Globe, SeaRegions } from '../world/geography.js';

// A reciprocal passage over three sounded gates, not a timed race.
const water=SeaRegions.places.find(s=>s.id==='rose-swell');
const offsets=[[0,0],[650,0],[-650,0],[0,650],[0,-650],[1300,0],[-1300,0]];
const names=['南端','中段','北端'];
export const gateRadius=85;
export function homewardFresh() { return {site:null,legs:[],active:null,filed:false}; }
export function passageGates(id) {
  const offset=offsets[id];
  if (!Number.isInteger(id) || !offset) return [];
  return [-480,0,480].map((dz,i)=>({id:'homeward-'+id+'-'+i,kind:'sounding',name:'回帆海盆 · '+names[i],
    x:water.x+offset[0],z:water.z+offset[1]+dz,R:8,radius:gateRadius,
    description:'航到标记附近，打开旧事中的两种风，记下当前船位和风。'}));
}
export function choosePassage(clear) {
  for (let id=0;id<offsets.length;id++) {
    const gates=passageGates(id);
    if (gates.every(p=>SeaRegions.at(p.x,p.z)?.id===water.id &&
      [[0,0],[gateRadius,0],[-gateRadius,0],[0,gateRadius],[0,-gateRadius]].every(([x,z])=>clear(p.x,p.z,p.x+x,p.z+z))) &&
      gates.slice(1).every((p,i)=>clear(gates[i].x,gates[i].z,p.x,p.z))) return id;
  }
  return null;
}
let site;
export function passageSite() {
  if (site===undefined && typeof Globe.clearLeg==='function')
    site=choosePassage((x,z,a,b)=>Globe.clearLeg(x,z,a,b));
  return site ?? null;
}
export function gateFor(id,direction,index) {
  return passageGates(id)[direction==='north'?index:2-index];
}
export function gateDistance(a,b) { return Math.hypot(Globe.dx(a.x-b.x),a.z-b.z); }
export function windAngle(from,direction) {
  return from===null?null:((from-(direction==='north'?0:180)+540)%360)-180;
}
const finite=(n,min,max)=>Number.isFinite(n) && n>=min && n<=max;
const clockValid=clock=>typeof clock==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock);
function validReading(p,gate) {
  return !!p && !!gate && [p.x,p.z].every(Number.isFinite) && gateDistance(p,gate)<=gateRadius &&
    SeaRegions.at(p.x,p.z)?.id===water.id && clockValid(p.clock) &&
    Number.isFinite(p.time) && p.time>=0 && Number.isFinite(p.distance) && p.distance>=0 &&
    finite(p.wind,0,100) && (p.wind<.7?p.from===null:finite(p.from,0,359.99999999999994)) &&
    finite(p.heading,0,359.99999999999994) && finite(p.speed,0,100) && finite(p.sail,0,1) &&
    typeof p.ship==='string' && /^[a-z0-9-]{1,40}$/.test(p.ship) &&
    Number.isSafeInteger(p.epoch) && p.epoch>=0;
}
function follows(a,b) {
  return a.ship===b.ship && a.epoch===b.epoch && b.time>a.time &&
    b.distance-a.distance>=gateDistance(a,b)-3;
}
function validLeg(leg,id,complete) {
  return !!leg && ['north','south'].includes(leg.direction) && Array.isArray(leg.samples) &&
    (complete?leg.samples.length===3:leg.samples.length>=1 && leg.samples.length<=2) &&
    leg.samples.every((p,i)=>validReading(p,gateFor(id,leg.direction,i)) && (!i || follows(leg.samples[i-1],p)));
}
export function validateHomeward(book) {
  const s=book.homeward;
  if (!s || typeof s.filed!=='boolean' || !Array.isArray(s.legs) || s.legs.length>2 ||
    (s.site!==null && !passageGates(s.site).length) ||
    (s.site===null && (s.legs.length || s.active!==null)) ||
    !s.legs.every(leg=>validLeg(leg,s.site,true)) ||
    (s.legs.length===2 && s.legs[0].direction===s.legs[1].direction) ||
    (s.active!==null && (s.legs.length>=2 || !validLeg(s.active,s.site,false) ||
      s.legs.some(leg=>leg.direction===s.active.direction))) ||
    (s.filed && s.legs.length!==2)) throw Error('回帆海盆的两程航记无效。');
}
export function recordPassage(account,id,direction,reading) {
  const s=account.ninthLight.homeward;
  if (!['north','south'].includes(direction) || s.legs.length===2 ||
      (s.site!==null && s.site!==id) || s.legs.some(l=>l.direction===direction) ||
      (s.active && s.active.direction!==direction)) throw Error('按手记中下一处船位续记。');
  const samples=s.active?.samples ?? [], gate=gateFor(id,direction,samples.length);
  if (!validReading(reading,gate)) throw Error('驶到标记附近的安全水面，再记风与船位。');
  if (samples.length && !follows(samples.at(-1),reading))
    throw Error('这段航程接不上上一处船位。可回到起点重记这一程。');
  // Copy only the measured fields; no alias to the mutable boat or UI state.
  const {x,z,clock,time,distance,wind,from,heading,speed,sail,ship,epoch}=reading;
  const next={direction,samples:[...samples,{x,z,clock,time,distance,wind,from,heading,speed,sail,ship,epoch}]};
  s.site=id;
  if (next.samples.length===3) {s.legs.push(next);s.active=null;}
  else s.active=next;
  return next.samples.length;
}
export function abandonPassage(account) {
  const s=account.ninthLight.homeward;
  if (!s.active) return false;
  s.active=null;
  if (!s.legs.length) s.site=null;
  return true;
}
export function filePassages(account) {
  const s=account.ninthLight.homeward;
  if (s.legs.length!==2) throw Error('先把往返两程记齐。');
  if (s.filed) return false;
  s.filed=true;return true;
}
export function passageSummary(leg) {
  const a=leg.samples[0], b=leg.samples.at(-1);
  const distance=b.distance-a.distance, direct=gateDistance(a,b);
  return {distance,direct,seconds:b.time-a.time,
    angles:leg.samples.map(p=>windAngle(p.from,leg.direction))};
}
