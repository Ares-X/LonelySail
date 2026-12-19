import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutCatchForBait } from '../src/harbour/cut-bait.js';
import { AccountSchema } from '../src/storage/account-schema.js';

const fill=()=>{
  const state=AccountSchema.fresh();
  Object.assign(state.fishMarket.hold,{sardine:{count:3,kg:.48,value:16},scad:{count:1,kg:.26,value:5}});
  state.fishMarket.bait.sardine=0;
  return state;
};
const quote=(state,id='sardine')=>({id,archiveId:state.archiveId,...state.fishMarket.hold[id]});

test('a real sardine becomes three existing strips; weight, value and saved records follow the debit',()=>{
  const state=fill(), market=state.fishMarket, untouched=structuredClone(state), first=quote(state);
  assert.match(cutCatchForBait(state,first,undefined),/Added 3 sardine strips/);
  assert.equal(market.bait.sardine,3);
  assert.equal(market.hold.sardine.count,2);
  assert.ok(Math.abs(market.hold.sardine.kg-.32)<1e-12);
  assert.equal(market.hold.sardine.value,11);
  assert.deepEqual(market.hold.scad,untouched.fishMarket.hold.scad);
  assert.throws(()=>cutCatchForBait(state,first,undefined),/fish hold has changed/);
  for (let i=0;i<2;i++) cutCatchForBait(state,quote(state),undefined);
  assert.equal(market.bait.sardine,9);
  assert.ok(!Object.hasOwn(market.hold,'sardine'),'the last fish removes the lot');
  const reloaded=AccountSchema.readAccount(structuredClone(state));
  assert.deepEqual(reloaded.fishMarket,market);
  assert.equal(reloaded.coins,untouched.coins);
  assert.deepEqual(reloaded.freight,untouched.freight);
  assert.deepEqual(reloaded.provisions,untouched.provisions);
  assert.deepEqual(reloaded.logbook,untouched.logbook);
});

test('nothing is consumed for a reserved lot, a wrong species, an empty hold or an old archive',()=>{
  const state=fill(), before=structuredClone(state);
  assert.throws(()=>cutCatchForBait(state,quote(state),'sardine'),/restaurant order/);
  assert.throws(()=>cutCatchForBait(state,quote(state,'scad'),undefined),/fish hold has changed/);
  assert.throws(()=>cutCatchForBait(state,{...quote(state),archiveId:'another-voyage'},undefined),/fish hold has changed/);
  assert.deepEqual(state,before);
  const original=quote(state);
  delete state.fishMarket.hold.sardine;
  const empty=structuredClone(state);
  assert.throws(()=>cutCatchForBait(state,original,undefined),/fish hold has changed/);
  assert.deepEqual(state,empty);
});
