import {Engine} from '@storylet-studio/runtime';
import bundle from './complex-bundle.json' with {type: 'json'};

export function storyletMatches(flags) {
  // The compiler folds property names to lower case.
  const properties=Object.fromEntries(Object.entries(flags).map(([name,value])=>[name.toLowerCase(),value]));
  const engine=new Engine(bundle,{hostScopes:{world:{get:name=>!!properties[name]}}});
  return engine.openFlow('encounters').peek('world').cards.map(card=>card.gameId);
}
