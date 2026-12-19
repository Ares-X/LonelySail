import en from './harbour-services.en.js';
import zh from './harbour-services.zh.js';

const language = () => document.documentElement.dataset.gameLanguage==='zh'?'zh':'en';
export function serviceWord(key, values, locale=language()) {
  const text=(locale==='zh'?zh:en)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}

// Original dish names and chart records are shared with the voyage ledger.
export const serviceOriginal = (key,values) => serviceWord(key,values,'zh');
const recordKeys = new Map(Object.keys(zh).filter(key=>key.startsWith('gal.') || key.startsWith('point.') || key.startsWith('salvage.'))
  .map(key=>[zh[key],key]));
export function serviceRecord(value, locale=language()) {
  return locale==='en' && recordKeys.has(value) ? en[recordKeys.get(value)] : value;
}
