'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createTraderPortWindows } = require('./playtest-sailor-trader-port-windows.cjs');

const load = { id:'outbound', kind:'glass', origin:'home', destination:'cape' };
const returned = { id:'return', kind:'glass', origin:'cape', destination:'home' };
const receipt = (cargo, gross) => ({ state:'confirmed', cargo, gross });
function snapshot(cargo, harbour, other={}) {
  return { cargo, harbour, underway:true, sailedState:'aboard', anchor:false, grounding:false,
    paused:false, halted:false, pilot:cargo?.destination ?? null, ...other };
}

test('normal outbound and later return keep their own receipt IDs and brackets', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(load,'home'),receipt(load)));
  tracker.observe(4,snapshot(load,null));
  tracker.observe(8,snapshot(load,'cape',{ pilot:null }));
  const first = tracker.pay(10,snapshot(null,'cape'),receipt(load,119));
  assert.deepEqual(first,{ id:'outbound', origin:'home', destination:'cape', acceptedAtSeconds:0,
    firstObservedOriginExit:{ afterSeconds:0,bySeconds:4,pilot:'cape',anchor:false,grounded:false,activeAboard:true },
    firstObservedUnderwayExit:{ afterSeconds:0,bySeconds:4,pilot:'cape',anchor:false,grounded:false,activeAboard:true },
    firstObservedDestinationEntry:{ afterSeconds:4,bySeconds:8,pilot:null },
    lastObservedDestinationEntry:{ afterSeconds:4,bySeconds:8,pilot:null },
    observedDestinationEntries:1, observedDestinationExits:0, observationGaps:0, paid:{ atSeconds:10,amount:119 } });
  assert(tracker.accept(15.25,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(18,snapshot(returned,null));
  tracker.observe(22,snapshot(returned,'home',{ pilot:null }));
  assert.equal(tracker.pay(23,snapshot(null,'home'),receipt(load,44)),null);
  const leg = tracker.pay(24,snapshot(null,'home'),receipt(returned,44));
  assert.equal(leg.id,'return');
  assert.deepEqual(leg.firstObservedUnderwayExit,{ afterSeconds:15.25,bySeconds:18,pilot:'home',anchor:false,grounded:false,activeAboard:true });
  assert.deepEqual(leg.paid,{ atSeconds:24,amount:44 });
  assert.equal(tracker.finish(),null);
});

test('successful acceptance requires the same visible desk receipt and original port', () => {
  const tracker = createTraderPortWindows();
  assert.equal(tracker.accept(0,snapshot(load,'home'),{ ...receipt(load),state:'unverified' }),false);
  assert.equal(tracker.accept(0,snapshot(load,'cape'),receipt(load)),false);
  assert.equal(tracker.accept(0,snapshot(returned,'home'),receipt(load)),false);
  assert.equal(tracker.finish(),null);
});

test('being in or waiting at origin proves no departure or settlement', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(2,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(6,snapshot(returned,'cape',{ anchor:true }));
  tracker.observe(11,snapshot(returned,'cape'));
  const leg = tracker.finish();
  assert.equal(leg.firstObservedOriginExit,null);
  assert.equal(leg.firstObservedUnderwayExit,null);
  assert.equal(leg.observedDestinationEntries,0);
  assert.equal(leg.observedDestinationExits,0);
  assert.equal(leg.observationGaps,0);
  assert.equal(leg.paid,null);
});

test('an anchored, grounded or overboard ship exiting the circle is not effective underway', () => {
  for (const [condition,flags] of [
    [{ anchor:true },{ anchor:true,grounded:false,activeAboard:true }],
    [{ grounding:true },{ anchor:false,grounded:true,activeAboard:true }],
    [{ anchor:undefined },{ anchor:null,grounded:false,activeAboard:true }],
    [{ sailedState:'overboard' },{ anchor:false,grounded:false,activeAboard:false }],
  ]) {
    const tracker = createTraderPortWindows();
    assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
    tracker.observe(4,snapshot(returned,null,condition));
    tracker.observe(8,snapshot(returned,null));
    const leg = tracker.finish();
    assert.deepEqual(leg.firstObservedOriginExit,{ afterSeconds:0,bySeconds:4,pilot:'home',...flags });
    assert.equal(leg.firstObservedUnderwayExit,null);
  }
});

test('a later qualified exit does not overwrite an earlier physical exit', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(5,snapshot(returned,null,{ anchor:true }));
  tracker.observe(10,snapshot(returned,'cape'));
  tracker.observe(15,snapshot(returned,null));
  const leg = tracker.finish();
  assert.deepEqual(leg.firstObservedOriginExit,
    { afterSeconds:0,bySeconds:5,pilot:'home',anchor:true,grounded:false,activeAboard:true });
  assert.deepEqual(leg.firstObservedUnderwayExit,
    { afterSeconds:10,bySeconds:15,pilot:'home',anchor:false,grounded:false,activeAboard:true });
});

test('an unrelated harbour is not destination contact even with that chart or pilot target', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(5,snapshot(returned,null));
  tracker.observe(10,snapshot(returned,'side-port',{ pilot:'home',target:{ id:'home',distanceM:0 } }));
  const leg = tracker.finish();
  assert.equal(leg.observedDestinationEntries,0);
  assert.equal(leg.firstObservedDestinationEntry,null);
  assert.deepEqual(leg.firstObservedUnderwayExit,{ afterSeconds:0,bySeconds:5,pilot:'home',anchor:false,grounded:false,activeAboard:true });
});

test('a drift outside after entering, followed by re-entry retains both brackets and counts, not a tape', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(5,snapshot(returned,null));
  tracker.observe(10,snapshot(returned,'home'));
  tracker.observe(12,snapshot(returned,null,{ pilot:null }));
  tracker.observe(16,snapshot(returned,'home',{ pilot:null }));
  tracker.observe(18,snapshot(returned,'home',{ pilot:null }));
  const leg = tracker.pay(19,snapshot(null,'home'),receipt(returned,44));
  assert.equal(leg.observedDestinationEntries,2);
  assert.equal(leg.observedDestinationExits,1);
  assert.deepEqual(leg.firstObservedDestinationEntry,{ afterSeconds:5,bySeconds:10,pilot:'home' });
  assert.deepEqual(leg.lastObservedDestinationEntry,{ afterSeconds:12,bySeconds:16,pilot:null });
  assert.equal(leg.paid.atSeconds,19);
});

test('a missing reading or too-wide jump does not fabricate exit or entry', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(5,snapshot(returned,undefined));
  tracker.observe(6,null);
  tracker.observe(9,snapshot(returned,null));
  tracker.observe(17,snapshot(returned,'home'));
  const leg = tracker.pay(18,snapshot(null,'home'),receipt(returned,44));
  assert.equal(leg.observationGaps,2);
  assert.equal(leg.firstObservedOriginExit,null);
  assert.equal(leg.firstObservedUnderwayExit,null);
  assert.equal(leg.observedDestinationEntries,0);
  assert.equal(leg.firstObservedDestinationEntry,null);
  assert.equal(leg.paid.amount,44);
});

test('the actual stock burst upper bound is allowed without inventing a wider interval', () => {
  const short = createTraderPortWindows(), long = createTraderPortWindows();
  for (const tracker of [short,long]) assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  short.observe(6.2,snapshot(returned,null));
  long.observe(6.201,snapshot(returned,null));
  assert.deepEqual(short.finish().firstObservedUnderwayExit,{ afterSeconds:0,bySeconds:6.2,pilot:'home',anchor:false,grounded:false,activeAboard:true });
  const unseen = long.finish();
  assert.equal(unseen.firstObservedUnderwayExit,null);
  assert.equal(unseen.observationGaps,1);
});

test('a time discontinuity never becomes a positional crossing', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(3,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(3,snapshot(returned,null));
  tracker.observe(2,snapshot(returned,'home'));
  tracker.observe(7,snapshot(returned,'home'));
  const row = tracker.finish();
  assert.equal(row.observationGaps,2);
  assert.equal(row.firstObservedUnderwayExit,null);
  assert.equal(row.observedDestinationEntries,0);
});

test('pay requires the confirmed same load, cleared hold, true destination and positive credit', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(5,snapshot(returned,'home'));
  assert.equal(tracker.pay(6,snapshot(null,'home'),{ ...receipt(returned,44),state:'unverified' }),null);
  assert.equal(tracker.pay(6,snapshot(returned,'home'),receipt(returned,44)),null);
  assert.equal(tracker.pay(6,snapshot(null,'side-port'),receipt(returned,44)),null);
  assert.equal(tracker.pay(6,snapshot(null,'home'),receipt({ ...returned,origin:'other' },44)),null);
  assert.equal(tracker.pay(6,snapshot(null,'home'),receipt(returned,0)),null);
  const settled = tracker.pay(6,snapshot(null,'home'),receipt(returned,44));
  assert.deepEqual(settled.paid,{ atSeconds:6,amount:44 });
  assert.equal(tracker.pay(6,snapshot(null,'home'),receipt(returned,44)),null);
});

test('cancelled legs do not leak into the next load or another observer instance', () => {
  const tracker = createTraderPortWindows();
  assert(tracker.accept(0,snapshot(returned,'cape'),receipt(returned)));
  tracker.observe(5,snapshot(returned,null));
  assert.equal(tracker.cancel(load.id),false);
  assert.equal(tracker.accept(6,snapshot(load,'home'),receipt(load)),false);
  assert.equal(tracker.cancel(returned.id),true);
  assert.equal(tracker.finish(),null);
  assert(tracker.accept(7,snapshot(load,'home'),receipt(load)));
  assert.equal(createTraderPortWindows().finish(),null);
  tracker.observe(12,snapshot(load,null,{ x:1,z:2, fareDetail:'not retained' }));
  const row = tracker.finish();
  assert.equal(row.id,load.id);
  assert.equal(row.paid,null);
  assert(!/fareDetail|"x"|"z"|wallSeconds|snapshot/.test(JSON.stringify(row)));
  assert.deepEqual(Object.keys(row).sort(),[
    'id','origin','destination','acceptedAtSeconds','firstObservedOriginExit','firstObservedUnderwayExit','firstObservedDestinationEntry','lastObservedDestinationEntry',
    'observedDestinationEntries','observedDestinationExits','observationGaps','paid',
  ].sort());
  assert.equal(tracker.finish(),null);
});
