import { Globe, SeaRegions } from '../world/geography.js';

// Longisles: two independent optional stories, both work before the main letter.
export const fishSpan=600;
export function fishSeparation(a,b) {
  return Math.hypot(Globe.dx(a.x-b.x),a.z-b.z);
}
export function fishDirectionDifference(a,b) {
  return Math.abs((b.bearing-a.bearing+540)%360-180);
}
export function longislesFresh() {
  return {fishSecond:null,fishReport:false,oar:null,oarReturn:null};
}

const water=SeaRegions.places.find(site=>site.id==='flying-fish');
export const oarArea={x:water.x+650,z:water.z-220,radius:360};
export function atOarArea(x,z) {
  return Number.isFinite(x) && Number.isFinite(z) &&
    Math.hypot(Globe.dx(x-oarArea.x),z-oarArea.z)<=oarArea.radius &&
    SeaRegions.at(x,z)?.id===water.id;
}
export function chooseOarSite(clear) {
  for (const [dx,dz] of [[0,0],[-110,0],[110,0],[0,-110],[0,110],[-110,-110],[110,-110],[-110,110],[110,110],[-250,0],[250,0],[0,-250],[0,250]]) {
    const x=oarArea.x+dx,z=oarArea.z+dz;
    if (atOarArea(x,z) && [[0,0],[24,0],[-24,0],[0,24],[0,-24]].every(([a,b])=>clear(x,z,x+a,z+b)))
      return {id:'longisles-oar',kind:'sounding',name:'长屿水道 · 漂桨水域',x,z,R:8,radius:24,
        description:'留意带褪色布条的木桨。慢速贴舷，用伸钩捞起。'};
  }
  return null;
}
let mark;
export function oarMark() {
  if (mark===undefined && typeof Globe.clearLeg==='function')
    mark=chooseOarSite((x,z,a,b)=>Globe.clearLeg(x,z,a,b));
  return mark || null;
}
function validOar(entry) {
  return !!entry && atOarArea(entry.x,entry.z) && typeof entry.clock==='string' &&
    /^(?:[01]\\d|2[0-3]):[0-5]\\d$/.test(entry.clock);
}
export function validateLongisles(book,validFish) {
  const s=book.longisles;
  if (!s || typeof s.fishReport!=='boolean' ||
      (s.fishSecond!==null && (!book.migration.fish || !validFish(s.fishSecond) ||
        fishSeparation(book.migration.fish,s.fishSecond)<fishSpan)) ||
      (s.fishReport && !s.fishSecond) ||
      (s.oar!==null && !validOar(s.oar)) ||
      ![null,'direct','forward'].includes(s.oarReturn) || (s.oarReturn && !s.oar))
    throw Error('第九盏灯的长屿手记无效。');
}
export function recordSecondFish(book,entry) {
  const s=book.longisles, first=book.migration.fish;
  if (!first || s.fishSecond || fishSeparation(first,entry)<fishSpan) return false;
  const {source,title,clock,x,z,bearing}=entry;
  s.fishSecond={source,title,clock,x,z,bearing};
  return true;
}
export function fileFishReport(account) {
  const s=account.ninthLight.longisles;
  if (!s.fishSecond) throw Error('先在相隔至少六百米的两处记下飞鱼。');
  if (s.fishReport) return false;
  s.fishReport=true;
  return true;
}
export function recordOar(account,entry) {
  if (!validOar(entry)) throw Error('这份木桨拾取记录对不上。');
  const s=account.ninthLight.longisles;
  if (s.oar) return false;
  const {x,z,clock}=entry;
  s.oar={x,z,clock};
  return true;
}
export function returnOar(account,port) {
  if (!['home','cape'].includes(port)) throw Error('到起航港或灯岬再交桨。');
  const s=account.ninthLight.longisles;
  if (!s.oar) throw Error('木桨还没找到。');
  if (s.oarReturn) return false;
  s.oarReturn=port==='cape'?'direct':'forward';
  return true;
}
