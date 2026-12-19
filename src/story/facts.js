import { t } from '../i18n/language.js';

// What the captain knows. A fact is so; a claim is only what one source said ("the letter
// says she is still waiting"), so content can tell believing from knowing. Each keeps when
// it was first learned and every source it came from. Written only inside Ledger.change,
// in the same transaction as whatever taught it.
const name=/^[a-z][a-z0-9_]{0,47}$/, source=/^[a-z0-9_:.-]{1,64}$/;
const sourceLimit=8;
const time=value=>Number.isSafeInteger(value) && value>=0;

export const storyRecord={
  fresh:()=>({facts:{},claims:{}}),
  validate({facts,claims}) {
    const record=value=>value!==null && typeof value==='object' && !Array.isArray(value);
    for (const [id,fact] of Object.entries(facts)) {
      if (!name.test(id) || !record(fact) || !time(fact.at) || !Array.isArray(fact.from) ||
          !fact.from.length || fact.from.length>sourceLimit || fact.from.some(from=>typeof from!=='string' || !source.test(from)))
        throw Error(t('storage','storyFactInvalid',{id}));
    }
    for (const [id,said] of Object.entries(claims)) {
      if (!name.test(id) || !record(said) || !Object.keys(said).length || Object.keys(said).length>sourceLimit ||
          Object.entries(said).some(([from,at])=>!source.test(from) || !time(at)))
        throw Error(t('storage','storyClaimInvalid',{id}));
    }
  },
  // Returns whether the captain did not know it before.
  learn(story,id,from,at=Date.now()) {
    const fact=story.facts[id];
    if (!fact) { story.facts[id]={at,from:[from]}; return true; }
    if (!fact.from.includes(from) && fact.from.length<sourceLimit) fact.from.push(from);
    return false;
  },
  hear(story,id,from,at=Date.now()) {
    const said=story.claims[id] ??= {};
    if (said[from]===undefined && Object.keys(said).length<sourceLimit) said[from]=at;
  }
};
