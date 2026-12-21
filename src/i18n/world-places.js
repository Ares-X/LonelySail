import placesEn from './world-places.en.js';
import placesZh from './world-places.zh.js';
import portsEn from './port-office.en.js';
import portsZh from './port-office.zh.js';
import fishingEn from './fishing-journal.en.js';
import fishingZh from './fishing-journal.zh.js';
import shipsEn from './ship-fittings.en.js';
import shipsZh from './ship-fittings.zh.js';

// Only the visible name changes. Ports and fishing grounds already have agreed
// names; a mark from a contract or another chart may carry its own name.
const languageNow=()=>globalThis.document?.documentElement?.dataset?.gameLanguage;

export function chartedPlaceName(place,language=languageNow()) {
  const {id,name}=place;
  const key=Object.hasOwn(placesEn,place.landGroup) ? place.landGroup : id;
  // Named land and weather marks keep no prose in the shared geometry.
  if (name===undefined && Object.hasOwn(placesEn,key)) return worldWords(key,undefined,language);
  if (place.pole!==undefined && name===undefined) {
    const longitude=id.slice(id.lastIndexOf('-')+1);
    return worldWords(place.side>0?'polar.north':'polar.south',{longitude},language);
  }
  if (place.kind==='sea') {
    const water='ground.'+id;
    if (Object.hasOwn(fishingEn,water) && (fishingZh[water]===name || fishingZh['ground-record.'+id]===name))
      return (language==='zh'?fishingZh:fishingEn)[water];
    return name;
  }
  if (language==='zh') return name;
  if (place.kind==='harbour' && (id==='home' || id==='cape') && portsZh[id]===name)
    return portsEn[id];
  if (id==='tide-line' && fishingZh['place.tide-line']===name) return fishingEn['place.tide-line'];
  if (place.voyageId && placesZh['scene.'+place.voyageId]===name) return placesEn['scene.'+place.voyageId];
  return Object.hasOwn(placesEn,key) && placesZh[key]===name ? placesEn[key] : name;
}

// A moving, player-shared or quest waypoint can reuse a location's id but
// supply different directions. Keep those directions with their owner.
export function chartedPlaceNote(place,language=languageNow()) {
  const note=place.description;
  const group=place.landGroup, key='note.'+(place.pole!==undefined ? 'polar-mouth' :
    group==='north-ice' || group==='south-ice' ? 'polar-shelf' :
    group && !Object.hasOwn(placesEn,'note.'+place.id) ? 'charted-'+group+'-0' : place.id);
  if (note===undefined && (group || place.pole!==undefined) && Object.hasOwn(placesEn,key))
    return worldWords(key,undefined,language);
  if (language==='zh') return note;
  return Object.hasOwn(placesEn,key) && note===placesZh[key] ? placesEn[key] : note;
}

export function worldWords(key,values,language=languageNow()) {
  const text=(language==='zh' ? placesZh : placesEn)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,field)=>values[field]) : text;
}

export function localizeSceneCourses(select,language=languageNow()) {
  const words=language==='zh' ? placesZh : placesEn, fishing=language==='zh' ? fishingZh : fishingEn;
  const ships=language==='zh' ? shipsZh : shipsEn;
  select.lang=language==='zh'?'zh-Hans':'en';
  for (const group of select.querySelectorAll('optgroup[data-world-group]'))
    group.label=words['scene.'+group.dataset.worldGroup];
  for (const option of select.options) {
    const id=option.value,title=words['scene.'+id]??fishing['ground.'+id];
    if (title) {
      const vessel=ships['repairShip-'+option.dataset.vesselId] ?? option.dataset.vessel;
      option.textContent=(option.parentElement===select && /^\d+$/.test(id)?id+'　':'')+title.replace('{vessel}',vessel);
    }
  }
}
