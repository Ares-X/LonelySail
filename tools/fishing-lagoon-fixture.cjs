'use strict';
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const src=pathToFileURL(path.resolve(__dirname,'../src')+path.sep).href;

function schoolFixture(surfaces, context) {
  const grounds = src + 'fishing/grounds-and-gear.js';
  return (url, ctx, next) => {
    if (url === grounds) return {format:'module', shortCircuit:true, source:`
      export * from '${grounds}?source';
      import {pickFeedingFish as originalPick} from '${grounds}?source';
      export function pickFeedingFish(weight, random, pool) {
        const p=${context};
        if (p.weights!==null) throw Error('unexpected second picker call');
        const weights=pool.map(fish=>[fish.id,weight(fish)]);
        p.weights=Object.fromEntries(weights);
        return p.pick ? originalPick(weight,random,pool) : null;
      }`};
    const stub=surfaces[url.slice(src.length)];
    if (stub===undefined) return next(url,ctx);
    const source=/^(export|import|const) /.test(stub) ? stub : stub.split(' ').map(name =>
      `export function ${name}(){throw Error("unexpected headless dependency: ${name}");}`).join('\n');
    return {format:'module', shortCircuit:true, source};
  };
}

// Preserve the original overlap at White Sand for the picker tests. The real
// survey no longer guarantees an occupied cell in every casting lane.
function lagoonSchools() {
  const {FishingEcology}=require('../src/fishing/school-ecology.js');
  const {fishingGroundAt,schoolProfile}=require('../src/fishing/grounds-and-gear.js');
  return [[-69354,15081,false],[-69356,15082,true],[-69351,15081,false]].map(([x,z,hunting])=>{
    const s=FishingEcology.localCell(x,z);
    return Object.assign(s,schoolProfile(fishingGroundAt(s).id,s.seed,hunting,Boolean(s.seed&1)));
  });
}

module.exports={lagoonSchools,schoolFixture};
