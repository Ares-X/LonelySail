import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Compiler} from 'inkjs/full';
import {storyletMatches} from './storylets-complex.js';

import {compileYarn} from './yarn-compile.js';
import {YarnRunner} from '../../node_modules/yarn-spinner-runner-ts/dist/runtime/runner.js';
const program=compileYarn(readFileSync(new URL('complex.yarn',import.meta.url),'utf8'));
function yarnMatches(variables) {
  const runner=new YarnRunner(program,{startAt:'Start',variables}), ids=[];
  while (runner.currentResult.text!=='done') {
    ids.push(runner.currentResult.text);
    assert.ok(runner.currentResult.text);
    runner.advance();
  }
  return ids;
}

const ink=new Compiler(readFileSync(new URL('complex.ink',import.meta.url),'utf8')).Compile();
let inputs;
ink.BindExternalFunction('flag',key=>inputs[key],true);
function inkMatches(flags) {
  inputs=flags;
  ink.ResetState();
  return ink.ContinueMaximally().split('\n').map(id=>id.trim()).filter(Boolean);
}

export const matchers={Ink:inkMatches,Yarn:yarnMatches,Storylet:storyletMatches};

// Compile actual VM results, never a second hand-written set of story rules.
const groups={
  'T09 · Evidence / 证据':['photo','saul','jonah','letter','ice','note','confirmed'],
  'T10 · Mail / 邮班':['mailbag','pouchSeen','extraSeen'],
  'T11 · Service / 人物':['working','danger','missing'],
  'T12 · Bag 47 / 邮袋':['wet','opened','kept','delivered'],
  'T13 · Routes / 航路':['east','cable','freed','temple']
};

export function matrix() {
  const all=Object.values(groups).flat();
  const actions=new Set();
  const cases=Object.entries(groups).map(([title,keys])=>{
    const rows=[];
    for(let mask=0;mask<2**keys.length;mask++) {
      const active=keys.filter((_,i)=>mask & (1<<i));
      if(keys.includes('working') && active.length>1) continue;
      if(active.includes('opened') && active.includes('kept')) continue;
      const flags=Object.fromEntries(all.map(k=>[k,active.includes(k)]));
      const result=inkMatches(flags);
      for(const [name,match] of Object.entries(matchers)) {
        if (match!==inkMatches) assert.deepEqual(match(flags),result,name+' '+active.join(','));
      }
      result.forEach(id=>actions.add(id));
      rows.push({active,result});
    }
    return {title,keys,rows};
  });
  const mixed=Object.fromEntries(all.map(k=>[k,['photo','note','mailbag','missing','wet','temple'].includes(k)]));
  const order=inkMatches(mixed);
  for(const match of Object.values(matchers)) assert.deepEqual(match(mixed),order);
  return {cases,actions:[...actions],mixed:{active:all.filter(k=>mixed[k]),result:order}};
}
