import { DEPARTURE, Globe, SeaRegions, chartedWorldLand } from '../world/geography.js';
// Service floats hold waterproof copies, not functioning ports or the original buildings.
const glacier=chartedWorldLand.find(part=>part.glacier);
export const recordStations=[
  {id:'east',field:'eastStation',water:'verdant-atoll',name:'浮翠旧邮站 · 登记浮标',
    x:DEPARTURE.x+20380,z:DEPARTURE.z+4910,radius:210,mesh:'mail-float'},
  {id:'north',field:'northStation',water:'polar-drift',name:'冰缘旧观测站 · 记录浮标',
    x:glacier.x-250,z:glacier.z-1620,radius:210,mesh:'ice-float'}
];
export function atRecordStation(site,x,z) {
  return !!site && Number.isFinite(x) && Number.isFinite(z) &&
    Math.hypot(Globe.dx(x-site.x),z-site.z)<=site.radius && SeaRegions.at(x,z)?.id===site.water;
}
export function chooseRecordStation(site,clear) {
  if (!site) return null;
  for (const [dx,dz] of [[0,0],[-90,0],[90,0],[0,-90],[0,90],[-90,-90],[90,-90],[-90,90],[90,90],[-180,0],[180,0],[0,-180],[0,180]]) {
    const x=site.x+dx,z=site.z+dz;
    if (atRecordStation(site,x,z) && [[0,0],[24,0],[-24,0],[0,24],[0,-24]].every(([a,b])=>clear(x,z,x+a,z+b))) {
      return {id:'record-'+site.id,kind:'sounding',name:site.name,x,z,R:8,radius:24,
        description:'旧站外的系留记录浮标。减速，从船侧钩住绳圈，抄录防水匣里的纸页。'};
    }
  }
  return null;
}
const marks=new Map();
export function stationMark(id) {
  if (!marks.has(id) && typeof Globe.clearLeg==='function')
    marks.set(id,chooseRecordStation(recordStations.find(site=>site.id===id),(x,z,a,b)=>Globe.clearLeg(x,z,a,b)));
  return marks.get(id) || null;
}
export function validStationRecord(id,entry) {
  return !!entry && atRecordStation(recordStations.find(site=>site.id===id),entry.x,entry.z) &&
    typeof entry.clock==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.clock);
}
