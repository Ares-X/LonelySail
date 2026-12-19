import en from './boatyard-card.en.js';
import zh from './boatyard-card.zh.js';
import namesEn from './ship-fittings.en.js';
import namesZh from './ship-fittings.zh.js';

// Only the interactive game's boatyard needs this copy. The read-only observer
// shares shipyard state and geometry with the game, but never opens this panel.
export function boatyardText(key,values,language=document.documentElement.dataset.gameLanguage) {
  const label=(language==='zh'?zh:en)[key];
  return values ? label.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : label;
}

export function portVesselName(ship,customName,language=document.documentElement.dataset.gameLanguage) {
  const key='repairShip-'+ship.id;
  return customName || (language!=='zh' && namesZh[key]===ship.name ? namesEn[key] : ship.name);
}

export function applyFleetShortcutLanguage(button,language=document.documentElement.dataset.gameLanguage) {
  const {shipName,shipType,shipPolicy}=button.dataset;
  const words=[boatyardText('shortcutTitle',undefined,language)];
  if (shipType) words.push(shipName,boatyardText(shipType,undefined,language));
  if (shipPolicy) words.push(boatyardText(shipPolicy,undefined,language));
  button.title=words.join(' · ');
}

// The shared shipyard still reports its original reason. Translate it only
// when the player's boatyard displays it, not in ship or observer logic.
const blockKeys=['recoverBeforeBoarding','weighAnchor','atHarbor','contractActive','awaitingSalvage','overweight','overSlotCap'];
const blockWords=new Map(blockKeys.map(key=>[zh[key],key]));
export function boatyardBlockText(reason,language=document.documentElement.dataset.gameLanguage) {
  const key=blockWords.get(reason);
  return key ? boatyardText(key,undefined,language) : reason;
}

// Locale switches relabel the existing options without resetting an edit.
export function applySailclothLanguage(select,language=document.documentElement.dataset.gameLanguage) {
  const tag=language==='zh'?'zh-Hans':'en';
  for (const option of select.options) {
    option.lang=tag;
    option.textContent=boatyardText('cloth-'+option.value,undefined,language);
  }
}

const identityKeys=['identityWrongShip','identityDyeDock','identityDyeOwned','identityPreview','identityAboard','identityOtherTab'];
const identityErrors=new Map(identityKeys.map(key=>[zh[key],key]));
export function boatyardIdentityErrorText(reason,limit,language=document.documentElement.dataset.gameLanguage) {
  const values={limit};
  if (reason===boatyardText('identityNameTooLong',values,'zh')) return boatyardText('identityNameTooLong',values,language);
  const key=identityErrors.get(reason);
  return key ? boatyardText(key,undefined,language) : reason;
}

const insuranceErrors=new Map(['insuranceOwn','insuranceRequote'].map(key=>[zh[key],key]));
export const boatyardInsurance={
  word:boatyardText,
  async buy(action,{term,premium},language=document.documentElement.dataset.gameLanguage) {
    try {
      const message=await action();
      return language==='zh' ? message : boatyardText('insurancePaid',{term,premium},language);
    } catch (error) {
      const key=insuranceErrors.get(error.message);
      if (!key || language==='zh') throw error;
      throw Error(boatyardText(key,undefined,language),{cause:error});
    }
  }
};
