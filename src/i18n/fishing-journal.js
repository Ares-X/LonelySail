import en from './fishing-journal.en.js';
import zh from './fishing-journal.zh.js';
import speciesEn from './fishing-species.en.js';

// Only interactive fishing imports the English catalogue. The ledger and observer
// share the original species records and never need the English journal text.
const language=()=>document.documentElement.dataset.gameLanguage==='zh'?'zh':'en';
export function journalText(key,values,locale=language()) {
  const text=(locale==='zh'?zh:en)[key];
  return values?text.replace(/\{(\w+)\}/g,(_,name)=>values[name]):text;
}
export function journalChoice(group,id,original,locale=language()) {
  if (group==='ground' && id==='south-polar-open-water') id='south-polar-drift';
  if (locale==='zh') return group==='ground' && zh['ground-record.'+id]===original ?
    zh['ground.'+id] : original;
  return en[group+'.'+id] ?? (group==='place'?en['ground.'+id]:undefined) ?? original;
}
export const fishName=(f,locale=language())=>locale==='zh'?f.name:speciesEn['fish.'+f.id];
export const habitatNote=(f,locale=language())=>locale==='zh'?f.habitat+'。':speciesEn['habitat.'+f.id];
export const baitName=(bait,locale=language())=>locale==='zh'?bait.name:speciesEn['bait.'+bait.id];
export const baitNote=(bait,locale=language())=>locale==='zh'?bait.note:speciesEn['baitNote.'+bait.id];
