import { DEPARTURE, Globe } from '../world/geography.js';

// Southern edge of the existing weather survey, clear of the strait's main wind channel.
export const relicArea={x:DEPARTURE.x-22900,z:DEPARTURE.z+5600,radius:240};
export function atRelicArea(x,z) {
  return Number.isFinite(x) && Number.isFinite(z) &&
    Math.hypot(Globe.dx(x-relicArea.x),z-relicArea.z)<=relicArea.radius;
}
export function chooseRelicSite(clear) {
  for (const [dx,dz] of [[0,0],[-90,0],[90,0],[0,-90],[0,90],[-90,-90],[90,-90],[-90,90],[90,90],[-180,0],[180,0],[0,-180],[0,180]]) {
    const x=relicArea.x+dx,z=relicArea.z+dz;
    if (clear(x,z)) return {id:'sextant-case',kind:'sounding',name:'海峡南缘 · 红浮标',x,z,R:8,radius:20,
      description:'渔船标过的水面。留意红布浮标，低速从船侧伸钩。'};
  }
  return null;
}
// World geography is fixed for this session. Never sound the seabed every frame.
let cached;
export function relicSite() {
  if (cached===undefined && typeof Globe.clearLeg==='function')
    cached=chooseRelicSite((x,z)=>Globe.clearLeg(x,z,x,z));
  return cached || null;
}
export function alongsideFix(point,x,z,heading,length,beam,speed) {
  const dx=Globe.dx(point.x-x),dz=point.z-z;
  const sin=Math.sin(heading),cos=Math.cos(heading),fore=dx*sin+dz*cos,across=-dx*cos+dz*sin;
  return {range:Math.hypot(dx,dz),side:across<0?'port':'starboard',fore,
    alongside:Math.abs(fore)<=Math.max(4.2,length*.4) && Math.abs(across)<=beam*.5+5 && Math.abs(across)>=beam*.25,
    slow:speed<=1.85};
}
export function validRelic(entry) {
  return !!entry && atRelicArea(entry.x,entry.z) && typeof entry.clock==='string' &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.clock);
}
