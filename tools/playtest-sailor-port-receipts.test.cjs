'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { analyzeRound, renderReport } = require('./playtest-sailor-report.cjs');
const { portPaymentEvidence } = require('./playtest-sailor-port-receipts.cjs');

const route = { id:'local-glass-17', origin:'home', destination:'cape' };
const at = 60.00312500000001;
const accepted = { ...route, kind:'cargo-accepted',atSeconds:0 };
const paid = { ...route, kind:'delivery-completed',atSeconds:at,amount:119,
  reason:'new-freight-counter-and-ledger-receipt' };
const window = { ...route, acceptedAtSeconds:0, paid:{ atSeconds:at,amount:119 } };
const receipt = { id:route.id, accepted:{ port:'home',atGameSeconds:0 },
  settled:{ port:'cape',atGameSeconds:at,grossSilver:119 } };

function trial(events=[accepted,paid], windows=[window], tail=false) {
  const tick = (minute, events) => ({minute,simSeconds:minute*60,place:'cloud-mirror',events});
  return { personality:'trader',seed:1763,started:true,completed:!tail,targetMinutes:1,
    samples:tail ? [tick(0,[])] : [tick(0,[]),tick(1,events)],traderPortWindows:windows,
    terminal:{kind:tail?'runtime-halted':'completed',atSeconds:at,events:tail?events:[],pageErrors:[]} };
}

test('a verified payment after the last sampled minute stays reportable without completing a run',()=>{
  const run = trial(undefined,undefined,true);
  assert.deepEqual(portPaymentEvidence(run),[receipt]);
  assert.deepEqual(run.samples.map(s=>s.minute),[0]);
  assert.equal(run.completed,false);
});

test('windowless legacy, unknown setup, or incomplete payment evidence is not a zero ledger',()=>{
  const {traderPortWindows,...missing} = trial();
  for(const run of [missing, trial(undefined,[]), { ...missing,started:false }, { ...missing,personality:'fisher' },
    trial([accepted]),trial([paid]),trial(undefined,[{...window,paid:null}]),
    trial([accepted,{kind:'port-arrival',id:'cape',atSeconds:at},{kind:'attempt-succeeded',action:'deliver',id:route.id,atSeconds:at}])]){
    assert.equal(portPaymentEvidence(run),null);
  }
});

test('an inconsistent ID, route, game time, amount, confirmation, or repeated record cannot certify payment',()=>{
  for(const changed of [{id:'other-cargo'},{origin:'cape'},{destination:'home'},{atSeconds:59.9},{atSeconds:0},
    {amount:118},{amount:0},{reason:'button'}]) assert.equal(portPaymentEvidence(trial([accepted,{...paid,...changed}])),null);
  assert.equal(portPaymentEvidence(trial(undefined,[window,window])),null);
  for(const event of [accepted,paid]){
    const run = trial();
    run.terminal.events.push(event);
    assert.equal(portPaymentEvidence(run),null);
  }
});

test('report appends exact receipt fields, preserving source input and the complete old scoring output',()=>{
  const run = trial(), before = JSON.stringify(run), round = analyzeRound([run]), original = renderReport(round);
  assert.deepEqual(portPaymentEvidence(run),[receipt]);
  const visible = renderReport(round,[run]);
  const start = visible.indexOf('## 已核对的港务付款'), end = visible.indexOf('## 待看录像');
  assert(start>=0 && end>start);
  assert(visible.includes('| 1763 | local-glass-17 | home | 0 | cape | '+at+' | 119 |'));
  assert(visible.includes('扣款前毛额'));
  assert.equal(visible.slice(0,start)+visible.slice(end),original);
  assert.equal(JSON.stringify(run),before);
  assert.deepEqual(analyzeRound([run]),round);
});

test('unknown trader rows never invent payment; non-trader runs have no irrelevant section',()=>{
  const run = trial([accepted]);
  const output = renderReport(analyzeRound([run]),[run]);
  assert(output.includes('| 1763 | 未证 | 未测 | 未测 | 未测 | 未测 | 未测 |'));
  assert(output.includes('未证不等于未付款'));
  assert(!output.includes('| 1763 | local-glass-17'));
  const fisher = {...run,personality:'fisher'};
  const round = analyzeRound([fisher]);
  assert.equal(renderReport(round,[fisher]),renderReport(round));
});
