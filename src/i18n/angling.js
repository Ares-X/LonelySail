import en from './angling.en.js';
import zh from './angling.zh.js';

const language=()=>globalThis.document?.documentElement?.dataset.gameLanguage==='zh'?'zh':'en';
export function anglingText(key,values,locale=language()) {
  const text=(locale==='zh'?zh:en)[key];
  return values?text.replace(/\{(\w+)\}/g,(_,name)=>values[name]):text;
}

// The simulation retains its original cues; other tackle systems and the QA reader
// observe those values. Translate only at the rail, including a cue already on screen
// when the player switches languages. Unrelated text (e.g. a sounding) passes through.
const liveEnglish=new Map(Object.keys(zh).map(key=>[zh[key],en[key]]));
export function anglingReadout(cue,locale=language()) {
  return locale==='zh'?cue:(liveEnglish.get(cue)??cue);
}
