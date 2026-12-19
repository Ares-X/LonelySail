'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {advanceWindow,addSpans,heapAfterGC,options,framePlan,reviewBudget,captureFrames,recorder}=require('./playtest-sailor.cjs');
const {summarize,topFive,report}=require('./playtest-sailor-report.cjs');
const clock=()=>({player:0,sea:0,rates:[]});
const base=(changes={})=>({schemaVersion:2,personality:'trader',seed:1763,minutes:90,terminal:'completed',
   timing:{player:5400,sea:7200},samples:[{player:0,sea:0,choices:[]},{player:1800,sea:2500,choices:[],heap:100},
   {player:5400,sea:7200,choices:[],heap:120}],events:[],errors:[],...changes});

test('defaults: same three seeds across four skippers, 90 player minutes; obsolete switches refused',()=>{
 const o=options([]);assert.equal(o.minutes,90);assert.equal(options(['--minutes','.025']).minutes,.025);assert.equal(o.roles.length*o.seeds.length,12);
 assert.throws(()=>options(['--rate','8']));assert.throws(()=>options(['--minutes','180']));
 assert.throws(()=>options(['--seed','3,3']));assert.throws(()=>options(['--review','old.json']));
});
test('clock integrates substeps, including a real 24→1→24 transition within one collection window',()=>{
 const c=clock(),q={S:{simT:67},PassagePilot:{target:{id:'cape'}},VoyageSurvival:{phase:'aboard'},render:()=>true};
 let n=0,rates=[24,24,1,1,24];
 q.voyageRate=()=>rates[Math.min(n,rates.length-1)];
 q.advanceFrame=(dt)=>{q.S.simT+=dt*q.voyageRate();n++;};
 global.window={sailQA:q};
 try{
   const win=advanceWindow({playerBudget:.12,seaBudget:2,watch:false});
   addSpans(c,win.spans);
   assert.deepEqual(c.rates.map(r=>r.rate),[24,1,24]);
   assert.ok(Math.abs(c.player-.12)<1e-7);
   assert.ok(Math.abs(c.sea-1.04)<1e-7);
   assert.notEqual(c.player,c.sea/24);
   q.advanceFrame=()=>{};assert.deepEqual(advanceWindow({playerBudget:3,seaBudget:3,watch:false}).spans,[]);
 }finally{delete global.window;}
});
test('time cap accepts truncated steps, rejects a crossed rate boundary',()=>{
 const q={S:{simT:0},PassagePilot:{target:null},VoyageSurvival:{phase:'aboard'},voyageRate:()=>1,render:()=>true,
   advanceFrame(dt){this.S.simT+=dt/2;}};
 global.window={sailQA:q};
 try{
   const c=clock(),w=advanceWindow({playerBudget:.1,seaBudget:.2,watch:false});addSpans(c,w.spans);
   assert.ok(c.player<=.1&&c.player>.09999);
   q.advanceFrame=()=>{q.S.simT+=1;};assert.throws(()=>advanceWindow({playerBudget:.01,seaBudget:1,watch:false}),/beyond/);
 }finally{delete global.window;}
});
test('GC is awaited immediately before reading heap; no raw estimate on failure',async()=>{
 const calls=[];assert.equal(await heapAfterGC({async send(k){calls.push(k);return {usedSize:234};}}),234);
 assert.deepEqual(calls,['HeapProfiler.collectGarbage','Runtime.getHeapUsage']);
 await assert.rejects(heapAfterGC({send:async()=>{throw Error('GC unavailable');}}),/GC unavailable/);
 const exact=summarize(base());assert.equal(exact.growth,.2);assert.ok(!exact.findings.some(r=>r.kind==='memory'));
 const bad=base();bad.samples.at(-1).heap=121;assert.ok(summarize(bad).findings.some(r=>r.kind==='memory'));
});
test('credited receipts, real bait gaps and errors use player time, not sea time',()=>{
 const r=base({personality:'fisher',events:[{kind:'fish-caught',id:'a',atSeconds:20},
    {kind:'fish-caught',id:'a',atSeconds:20},{kind:'fishing-supplies-needed',atSeconds:80},
    {kind:'purchase',atSeconds:381,baitId:'shrimp'}],errors:[{player:1,text:'bad'}]});
 const s=summarize(r);assert.equal(s.got,1);assert.equal(s.largestGap,301);
 assert.ok(s.findings.some(f=>f.kind==='bait-gap'));assert.equal(s.pageErrors,1);
 assert.ok(s.findings.some(f=>f.kind==='fisher-rate'));assert.equal(s.rate,2/3);
 assert.throws(()=>summarize({...r,schemaVersion:1}),/Old game-time/);
});
test('a warning must precede wreck by ≤20 player seconds with matching crest, not merely danger text',()=>{
 const s={simSeconds:210,place:'cape',ship:'a',fish:'off',journal:[],sailedState:'aboard',choices:[]},c=clock(),r=recorder(s,c);
 c.player=20;r.observe({...s,simSeconds:480,hudRiskNotice:'巨浪 168°',dangerText:'巨浪 168°',waveCue:true,crestId:'w'});
 c.player=39;r.observe({...s,simSeconds:499,sailedState:'wrecked',casualtyId:'x',casualtyReason:'尾浪冲偏船尾 · 船身倾覆',lastHit:'w'});
 const events=r.consume();assert.ok(!summarize(base({events})).findings.some(f=>f.kind==='shipwreck-without-matched-warning'));
 events.at(-1).atSeconds+=2;assert.ok(summarize(base({events})).findings.some(f=>f.kind==='shipwreck-without-matched-warning'));
 events.at(-1).atSeconds=39;events.at(-1).warningId=null;assert.ok(summarize(base({events})).findings.some(f=>f.kind==='shipwreck-without-matched-warning'));
});
test('incomplete destination paths are unknown, not proven stuck; distinct issue classes only',()=>{
 const x=base({minutes:1,terminal:'completed',timing:{player:60,sea:240},samples:[{player:0,choices:[]},{player:60,choices:[]}],
   openRoute:{id:'cape',start:0},events:[{kind:'route-start',id:'cape',atSeconds:0}]});
 const r=summarize(x);assert.equal(r.full,false);assert.equal(r.open,1);assert.equal(r.findings.length,0);
 const t=summarize(base({errors:[{player:0,text:'bad'},{player:1,text:'bad again'}]}));
 assert.equal(topFive([t]).filter(x=>x.kind==='page-error').length,1);assert.match(report([t]),/非完整验收/);
});
test('only six consecutive live-render captures count; no padding a renderer or discarded frame',async()=>{
 const p=framePlan([{kind:'quiet',at:20,rank:1}]);const shot=[],page={async screenshot({path}){shot.push(path);}};
 assert.ok(reviewBudget(p,0).limit>19);assert.equal(reviewBudget(p,19.81).limit,1/30);
 for(let i=0;i<8;i++)await captureFrames(page,p,19.81+i/30,10+i,true,'/example',true);
 assert.equal(shot.length,6);assert.deepEqual(p[0].frames.map(f=>f.sequence),[10,11,12,13,14,15]);
 const invalid=framePlan([{kind:'quiet',at:20,rank:2}]);
 await captureFrames(page,invalid,19.81,1,true,'/example',true);
 await captureFrames(page,invalid,19.83,3,true,'/example',true);
 assert.ok(invalid[0].invalid);assert.equal(invalid[0].frames.length,1);
});
