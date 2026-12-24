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

export function chartWreckName(wreck,language=document.documentElement.dataset.gameLanguage) {
  const builtIn=namesZh['repairShip-'+wreck.ship];
  return wreck.defaultShipName===true && builtIn===wreck.name ? portVesselName({id:wreck.ship,name:builtIn},undefined,language) : wreck.name;
}

export function applyFleetShortcutLanguage(button,language=document.documentElement.dataset.gameLanguage) {
  const {shipName,shipType,shipPolicy,shipId,shipAlias}=button.dataset;
  const words=[boatyardText('shortcutTitle',undefined,language)];
  if (shipType) words.push(shipId ? portVesselName({id:shipId,name:shipName},shipAlias,language) : shipName,
    boatyardText(shipType,undefined,language));
  if (shipPolicy) words.push(boatyardText(shipPolicy,undefined,language));
  button.title=words.join(' · ');
}

// The shared shipyard still reports its original reason. Translate it only
// when the player's boatyard displays it, not in ship or observer logic.
const blockKeys=['recoverBeforeBoarding','weighAnchor','atHarbor','contractActive','awaitingSalvage','overweight','overSlotCap'];
const blockWords=new Map(blockKeys.map(key=>[zh[key],key]));
export function boatyardBlockText(reason,language=document.documentElement.dataset.gameLanguage) {
  const key=blockWords.get(reason) ?? (typeof reason==='string' ? blockWords.get(reason.replace(/。$/u,'')) : undefined);
  return key && language!=='zh' ? boatyardText(key,undefined,language) : reason;
}
export function boatyardErrorText(error,language=document.documentElement.dataset.gameLanguage) {
  const key=error.yardKey;
  if (language!=='zh' && Object.hasOwn(en,key)) return boatyardText(key,error.yardValues,language);
  return boatyardBlockText(error.message,language);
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

// Insured salvage retains the original fit, including any player name. A
// legacy snapshot with no fit name may still carry a one-off saved alias.
function salvageVesselName(ship,record,language=document.documentElement.dataset.gameLanguage) {
  const name=record.fit?.name || record.name;
  if (!ship) return name || record.ship;
  return portVesselName(ship,record.fit?.name || (name===ship.name ? undefined : name),language);
}

const salvageReasonKeys=new Set(['salvageStormOverboard','salvageBeamSea','salvageFollowingSea','salvageBowWave',
  'salvageCapsized','salvageFlooded','salvageDidNotClimb','salvageForfeitedCause','salvageWreck']);
const salvageReasons=new Map([...salvageReasonKeys].map(key=>[zh[key],key]));
export function wreckCauseText(reason,language=document.documentElement.dataset.gameLanguage) {
  if (!reason) return boatyardText('salvageWreck',undefined,language);
  return reason.split(' · ').map(part=>{
    const key=salvageReasonKeys.has(part)?part:salvageReasons.get(part);
    return key ? boatyardText(key,undefined,language) : part;
  }).join(' · ');
}

const salvageErrors=new Map(['salvageRecordChanged','salvageQuoteChanged','salvageCashEnough',...identityKeys]
  .map(key=>[zh[key],key]));
const salvageCopy={
  word:boatyardText,
  name:salvageVesselName,
  reason:wreckCauseText,
  async complete(action,kind) {
    try {
      const {ship,record,fee,loan,scrap}=await action();
      const name=salvageVesselName(ship,record);
      if (kind==='drop') return boatyardText('salvageGivenUp',{name,scrap});
      return boatyardText('salvageRecovered',{name,fee,loan:loan ? boatyardText('salvageWithLoan',loan) : ''});
    } catch (error) {
      const key=salvageErrors.get(error.message);
      if (!key) throw error;
      throw Error(boatyardText(key),{cause:error});
    }
  }
};

// The old ledger stores original descriptions, not structured boat names.
// Only purchases wrote canonical names; a policy or salvage may carry an alias.
const purchaseEntries=['shipLedgerVoucher','shipLedgerDirect'];
const ledgerPrefixes=[...purchaseEntries,'shipLedgerInsure','shipLedgerRenew','shipLedgerSalvage','shipLedgerRelic','shipLedgerScrap']
  .map(key=>[key,zh[key].split('{name}')[0]]);
const originalHullNames=new Map(Object.entries(namesZh).filter(([key])=>key.startsWith('repairShip-'))
  .map(([key,name])=>[name,namesEn[key]]));
export function boatyardLedgerText(value,language=document.documentElement.dataset.gameLanguage) {
  if (language==='zh') return value;
  const entry=ledgerPrefixes.find(([,prefix])=>value.startsWith(prefix) && value.length>prefix.length);
  if (!entry) return value;
  const [key,prefix]=entry;
  const saved=value.slice(prefix.length);
  const name=purchaseEntries.includes(key) ? originalHullNames.get(saved) || saved : saved;
  return boatyardText(key,{name},language);
}

const insuranceErrors=new Map(['insuranceOwn','insuranceRequote'].map(key=>[zh[key],key]));
export const boatyardInsurance={
  word:boatyardText,
  salvage:salvageCopy,
  async buy(action,{term,premium},language=document.documentElement.dataset.gameLanguage) {
    try {
      const message=await action();
      return language==='zh' ? message : boatyardText('insurancePaid',{term,premium},language);
    } catch (error) {
      const key=insuranceErrors.get(error.message);
      if (language==='zh' || (!key && !error.yardKey)) throw error;
      throw Error(key ? boatyardText(key,undefined,language) : boatyardErrorText(error,language),{cause:error});
    }
  }
};
