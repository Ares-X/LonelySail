import placesEn from './world-places.en.js';
import placesZh from './world-places.zh.js';
import portsEn from './port-office.en.js';
import portsZh from './port-office.zh.js';
import fishingEn from './fishing-journal.en.js';
import fishingZh from './fishing-journal.zh.js';

// Only the visible name changes. Ports and fishing grounds already have agreed
// names; a mark from a contract or another chart may carry its own name.
const languageNow=()=>globalThis.document?.documentElement?.dataset?.gameLanguage;

export function chartedPlaceName(place,language=languageNow()) {
  if (language==='zh') return place.name;
  const {id,name}=place;
  if (place.kind==='harbour' && (id==='home' || id==='cape') && portsZh[id]===name)
    return portsEn[id];
  if (place.kind==='sea') {
    const key='ground.'+id;
    return fishingZh[key]===name && Object.hasOwn(fishingEn,key) ? fishingEn[key] : name;
  }
  if (id==='tide-line' && fishingZh['place.tide-line']===name) return fishingEn['place.tide-line'];
  if (place.pole!==undefined) {
    const longitude=id.slice(id.lastIndexOf('-')+1), key=place.side>0?'polar.north':'polar.south';
    if (worldWords(key,{longitude},'zh')===name) return worldWords(key,{longitude},'en');
  }
  if (place.voyageId && placesZh['scene.'+place.voyageId]===name) return placesEn['scene.'+place.voyageId];
  const key=place.landGroup==='basalt-chain' ? place.landGroup : id;
  return Object.hasOwn(placesEn,key) && placesZh[key]===name ? placesEn[key] : name;
}

// A moving, player-shared or quest waypoint can reuse a location's id but
// supply different directions. Keep those directions with their owner.
export function chartedPlaceNote(place,language=languageNow()) {
  const note=place.description;
  if (language==='zh') return note;
  const group=place.landGroup, key='note.'+(place.pole!==undefined ? 'polar-mouth' :
    group==='north-ice' || group==='south-ice' ? 'polar-shelf' :
    group && !Object.hasOwn(placesEn,'note.'+place.id) ? 'charted-'+group+'-0' : place.id);
  return Object.hasOwn(placesEn,key) && note===placesZh[key] ? placesEn[key] : note;
}

export function worldWords(key,values,language=languageNow()) {
  const text=(language==='zh' ? placesZh : placesEn)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,field)=>values[field]) : text;
}

export function localizeSceneCourses(select,language=languageNow()) {
  const words=language==='zh' ? placesZh : placesEn, fishing=language==='zh' ? fishingZh : fishingEn;
  select.lang=language==='zh'?'zh-Hans':'en';
  for (const group of select.querySelectorAll('optgroup[data-world-group]'))
    group.label=words['scene.'+group.dataset.worldGroup];
  for (const option of select.options) {
    const id=option.value,title=words['scene.'+id]??fishing['ground.'+id];
    if (title) option.textContent=(option.parentElement===select && /^\d+$/.test(id)?id+'　':'')+title.replace('{vessel}',option.dataset.vessel);
  }
}
