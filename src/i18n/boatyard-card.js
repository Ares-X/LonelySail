import en from './boatyard-card.en.js';
import zh from './boatyard-card.zh.js';

// Only the interactive game's boatyard needs this copy. The read-only observer
// shares shipyard state and geometry with the game, but never opens this panel.
export function boatyardText(key,values,language=document.documentElement.dataset.gameLanguage) {
  const label=(language==='zh'?zh:en)[key];
  return values ? label.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : label;
}

// The shared shipyard still reports its original reason. Translate it only
// when the player's boatyard displays it, not in ship or observer logic.
const blockKeys=['recoverBeforeBoarding','weighAnchor','atHarbor','contractActive','awaitingSalvage','overweight','overSlotCap'];
const blockWords=new Map(blockKeys.map(key=>[zh[key],key]));
export function boatyardBlockText(reason,language=document.documentElement.dataset.gameLanguage) {
  const key=blockWords.get(reason);
  return key ? boatyardText(key,undefined,language) : reason;
}
