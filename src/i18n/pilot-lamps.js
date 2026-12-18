import en from './pilot-lamps.en.js';
import zh from './pilot-lamps.zh.js';

// Game presentation only: job quotes, cargo state and settlement stay with Freight.
export function pilotLampWord(key,values,language=document.documentElement.dataset.gameLanguage) {
  const text=(language==='zh'?zh:en)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}

const knownErrors=new Map(Object.keys(zh).filter(key=>key.startsWith('error')).map(key=>[zh[key],key]));
export function pilotLampError(message,language=document.documentElement.dataset.gameLanguage) {
  const key=knownErrors.get(message);
  return key ? pilotLampWord(key,undefined,language) : message;
}
