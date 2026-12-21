import en from './pilot-lamps.en.js';
import zh from './pilot-lamps.zh.js';

// Game presentation only: job quotes, cargo state and settlement stay with Freight.
export function pilotLampWord(key,values,language=document.documentElement.dataset.gameLanguage) {
  const text=(language==='zh'?zh:en)[key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}

// Keep the first-light promise aligned with Freight's unrounded 60% gate.
export function pilotLampCondition(condition,firstLights,language) {
  const percent=Math.round(condition*100);
  return firstLights && condition<.60 && percent===60
    ? pilotLampWord('belowFirstLight',undefined,language)
    : pilotLampWord('cargoCondition',{percent},language);
}

const knownErrors=new Map(Object.keys(zh).filter(key=>key.startsWith('error')).map(key=>[zh[key],key]));
export function pilotLampError(message,language=document.documentElement.dataset.gameLanguage) {
  const key=knownErrors.get(message);
  return key ? pilotLampWord(key,undefined,language) : message;
}
