import en from '../i18n/sea-encounters.en.js';
import zh from '../i18n/sea-encounters.zh.js';

import navigationZh from '../i18n/navigation.zh.js';
import navigationEn from '../i18n/navigation.en.js';

const dictionaries={en,zh};
const displayedLanguage=()=>globalThis.document?.documentElement?.dataset?.gameLanguage==='zh'?'zh':'en';
const ids=Object.keys(zh).filter(key=>key.endsWith('.name')).map(key=>key.slice(0,-5));

// The naturalist stores the original caption with a photograph. Keep that record
// unchanged; labels for a journal discovery are read in the player's language.
export const seaEncounterText=Object.fromEntries(ids.map(id=>[id,{
  name:zh[id+'.name'],clue:zh[id+'.0.clue'],near:zh[id+'.0.near']
}]));
const names=Object.fromEntries(Object.entries(dictionaries).map(([language,words])=>
  [language,Object.fromEntries(ids.map(id=>[id,words[id+'.name']]))]));
export const seaEncounterLine=(key,language=displayedLanguage())=>dictionaries[language][key];
export const watchCue=(id,language)=>dictionaries[language]["watch."+id];
export function seaEncounterNames(language=displayedLanguage()) { return names[language]; }

export function seaEncounterClue({id,phase,textVariant=0},language=displayedLanguage()) {
  return dictionaries[language][id+'.'+textVariant+'.'+(phase==='near'?'near':'clue')];
}

// bearing() supplies the same eight Chinese compass points to the photo and
// encounter paths; only the player's message uses their compass language.
const compassEn=Object.fromEntries(['N','NE','E','SE','S','SW','W','NW'].map(point=>
  [navigationZh['compass'+point],navigationEn['compass'+point]]));
export function seaBearingCue(key,direction,language=displayedLanguage()) {
  return dictionaries[language][key].replace('{direction}', language==='zh' ? direction : compassEn[direction]);
}
