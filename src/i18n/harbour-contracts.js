import en from './harbour-contracts.en.js';
import zh from './harbour-contracts.zh.js';
import fittingsEn from './ship-fittings.en.js';
import fittingsZh from './ship-fittings.zh.js';
import surveyEn from './weather-survey.en.js';
import surveyZh from './weather-survey.zh.js';
import servicesEn from './harbour-services.en.js';
import servicesZh from './harbour-services.zh.js';
import { marketEntryLabel } from './fish-sales.js';
import { boatyardLedgerText } from './boatyard-card.js';

const language=()=>document.documentElement.dataset.gameLanguage==='zh'?'zh':'en';
export function contractWord(key,values,locale=language()) {
  const text=(locale==='zh'?zh:en)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}

// Existing mailbag receipts store the original letter and reply rather than an ID.
// Translate known records for display. Unrecognized text from a save stays intact.
const recordKeys=new Map(Object.keys(zh).filter(key=>key==='waveDamage' || /^(run|stop|who|letter|reply|story|station|cargo|reason|tag|entry)\./.test(key)).map(key=>[zh[key],key]));
export function originalContractWord(key) {return zh[key];}
export function contractRecord(value,locale=language()) {
  const key=recordKeys.get(value);
  return key && locale==='en' ? en[key] : value;
}

// Finance entries predate language selection. Match only our own issued labels;
// a saved label from another activity is neither rewritten nor guessed.
const entryLabels=new Map();
const entryTypes=[
  ['relayEntry','job',['letter.template','letter.home','letter.price','letter.lights']],
  ['postEntry','job',['story.mirror.title','story.squall.title']],
  ['specCost','cargo',['cargo.lampGlass','cargo.salt','cargo.obsidian','cargo.ice']]
];
for (const [format,slot,keys] of entryTypes) for (const key of keys) {
  entryLabels.set(contractWord(format,{[slot]:zh[key]},'zh'),contractWord(format,{[slot]:en[key]},'en'));
}
// Older accounts store the issued description as written. Decode only formats
// owned by the bank, and copy the name on a salvage loan back verbatim.
const bankEntries=['entry.shareMature','entry.shareExit','entry.loanBorrow','entry.loanSalvage',
  'entry.jettisonCargo','entry.jettisonCatch','entry.sweptCargo','entry.towerStores','entry.lostStores'].map(key=>{
  const slots=[];
  const fragments=zh[key].split(/(\{\w+\})/g).map((fragment,i)=>{
    if (i%2===0) return fragment.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');
    const slot=fragment.slice(1,-1);
    slots.push(slot);
    return slot==='ship' || slot==='cargo'?'(.+)':'(\\d+)';
  });
  return {key,slots,pattern:new RegExp('^'+fragments.join('')+'$','u')};
});
for (const id of ['coaster','fleet']) entryLabels.set(
  contractWord('entry.shareSubscribe',{name:zh['bank.share'+id]},'zh'),
  contractWord('entry.shareSubscribe',{name:en['bank.share'+id]},'en'));
for (const key of ['channel-station','south-station']) entryLabels.set(
  surveyZh.ledgerEntry.replace('{site}',()=>surveyZh[key]),surveyEn.ledgerEntry.replace('{site}',()=>surveyEn[key]));
entryLabels.set(servicesZh['salvage.entryRedeem'],servicesEn['salvage.entryRedeem']);
for (const kind of ['keepsake','float','box','reel']) {
  const key='salvage.'+kind+'Name';
  entryLabels.set(servicesZh['salvage.entrySell'].replace('{item}',()=>servicesZh[key]),
    servicesEn['salvage.entrySell'].replace('{item}',()=>servicesEn[key]));
}
const repairLedger=new RegExp('^'+fittingsZh.repairEntry.replace('{ship}','(.+)')
  .replace('{condition}','(100|[1-9]?\\d)')+'$','u');
const fleetNames=new Map(Object.keys(fittingsZh).filter(key=>key.startsWith('repairShip-')).map(key=>[fittingsZh[key],fittingsEn[key]]));
export function contractEntry(value,locale=language()) {
  if (locale==='zh') return value;
  const repair=repairLedger.exec(value);
  if (repair) {
    return fittingsEn.repairEntry.replace('{condition}',repair[2]).replace('{ship}',()=>fleetNames.get(repair[1]) ?? repair[1]);
  }
  const canvas=' · '+fittingsZh.sailCanvas;
  if (value.endsWith(canvas)) {
    const ship=value.slice(0,-canvas.length);
    return (fleetNames.get(ship) ?? ship)+' · '+fittingsEn.sailCanvas;
  }
  for (const {key,slots,pattern} of bankEntries) {
    const match=pattern.exec(value);
    if (match) return contractWord(key,Object.fromEntries(slots.map((slot,i)=>[slot,slot==='cargo'?contractRecord(match[i+1],locale):match[i+1]])),'en');
  }
  return entryLabels.get(value) ?? contractRecord(marketEntryLabel(boatyardLedgerText(value,locale)),locale);
}
