import en from './harbour-contracts.en.js';
import zh from './harbour-contracts.zh.js';
import fittingsEn from './ship-fittings.en.js';
import fittingsZh from './ship-fittings.zh.js';

const language=()=>document.documentElement.dataset.gameLanguage==='zh'?'zh':'en';
export function contractWord(key,values,locale=language()) {
  const text=(locale==='zh'?zh:en)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}

// Existing mailbag receipts store the original letter and reply rather than an ID.
// Translate known records for display. Unrecognized text from a save stays intact.
const recordKeys=new Map(Object.keys(zh).filter(key=>/^(run|stop|who|letter|reply|story|station|cargo|reason|tag|entry)\./.test(key)).map(key=>[zh[key],key]));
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
const repairLedger=new RegExp('^'+fittingsZh.repairEntry.replace('{ship}','(.+)')
  .replace('{condition}','(100|[1-9]?\\d)')+'$','u');
const fleetNames=new Map(['repairShip-sloop','repairShip-black-pearl'].map(key=>[fittingsZh[key],fittingsEn[key]]));
export function contractEntry(value,locale=language()) {
  if (locale==='zh') return value;
  const repair=repairLedger.exec(value);
  if (repair) {
    return fittingsEn.repairEntry.replace('{condition}',repair[2]).replace('{ship}',()=>fleetNames.get(repair[1]) ?? repair[1]);
  }
  return entryLabels.get(value) ?? contractRecord(value,locale);
}
