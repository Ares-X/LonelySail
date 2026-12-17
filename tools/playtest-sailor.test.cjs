
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {playOne}=require('./playtest-sailor.cjs');

function browserFixture({stopAt=null, failStart=false}={}){
 const calls=[], hooks={}, G={s:0,underway:false,closed:false,base:18,v:'aboard'};
 const v={
   get phase(){return G.v;},
   get loaded(){return true;}
 };
 const raw=(x={})=>({
   simSeconds:G.base+G.s, sailedM:G.s*1.2, x:2,z:4,place:G.s>0?'cloud-mirror':'home', harbour:G.s>0?null:'home',
   money:120,speedMps:1.2,fish:'off',underway:G.underway,sailState:'aboard',sailedState:G.v,
   journal:[],choices:[],halted:false,grounding:false,anchor:false,pilot:null,target:null,
   scenePresented:true,...x
 });
 const page={
   keyboard:{press:async code=>calls.push(['key',code]),up:async()=>{}},
   on(n,fn){hooks[n]=fn;},setDefaultTimeout(){},
   waitForFunction:async()=>({}),
   goto:async url=>calls.push(['goto',url]),
   isClosed:()=>false,
   locator(selector){return{first(){return this;},isVisible:async()=>false,isEnabled:async()=>false,click:async()=>{
     assert.equal(selector,'#launch');G.underway=true;calls.push(['click',selector]);
   }};},
   async evaluate(f,arg){
     if(f.name==='browserSnapshot')return raw(G.v==='wrecked'?{casualtyReason:'Capsize',casualtyId:'c-1'}:{});
     if(f.name==='missingBindings')return [];
     if(f.toString().includes('data-manual-frames'))return true;
     if(f.toString().includes('Chart.places'))return null;
     if(f.toString().includes('q.advanceFrame')){
       const previous=global.sailQA;
       global.sailQA={S:{simT:G.base+G.s},VoyageSurvival:v,advanceFrame(amount){
         G.s+=amount; this.S.simT=G.s+G.base;
         if(stopAt!==null && G.s>=stopAt && G.v!=='wrecked'){
           hooks.pageerror?.(new Error('diagnostic page fault'));G.v='wrecked';
         }
       },render:()=>true};
       try {return f(arg);} finally {if(previous===undefined)delete global.sailQA;else global.sailQA=previous;}
     }
     throw Error('Unmodeled browser operation: '+f.toString().slice(0,120));
   }
 };
 const context={
   newPage:async()=>page,
   newCDPSession:async()=>({send:async k=>k==='Performance.getMetrics'?{metrics:[{name:'JSHeapUsedSize',value:12345}]}:{}}),
   close:async()=>{G.closed=true;}
 };
 const browser={newContext:async o=>{assert.equal(o.offline,true);return context;}};
 const helpers={waitForVoyageFrame:async()=>{if(failStart)throw Error('No presentation');}};
 return{browser,helpers,G,calls};
}
async function run(b,minutes){return playOne(b.browser,'qa.html','wanderer',801,{minutes,rate:8},b.helpers);}

test('ordinary free launch and real simulation clock drive minute samples in runner protocol fixture',async()=>{
 const b=browserFixture(), r=await run(b,2);
 assert.equal(r.started,true);
 assert.equal(r.completed,true);
 assert.deepEqual(r.samples.map(x=>x.minute),[0,1,2]);
 assert.deepEqual(r.samples.map(x=>Math.round(x.simSeconds)),[0,60,120]);
 assert.equal(r.samples[2].heapBytes,12345);
 assert.equal(r.samples[2].eligibleChoices,null);
 assert.equal(r.samples[2].wanted,null);
 assert.equal(r.terminal.kind,'completed');assert(b.G.closed);
 const boot=new URL(b.calls.find(x=>x[0]==='goto')[1]);
 assert.deepEqual([...boot.searchParams.keys()],['test','voyage','seed']);
 assert.equal(boot.searchParams.get('voyage'),'free');
 assert.deepEqual(b.calls.filter(x=>x[0]==='click'),[['click','#launch']]);
});
test('mid-minute sinking preserves real tail incident and error without claiming another minute',async()=>{
 const b=browserFixture({stopAt:19}),r=await run(b,180);
 assert.equal(r.started,true);assert.equal(r.completed,false);
 assert.deepEqual(r.samples.map(x=>x.minute),[0]);
 assert.equal(r.terminal.kind,'shipwreck');
 assert(r.terminal.atSeconds>=19&&r.terminal.atSeconds<20);
 assert.equal(r.terminal.events.find(e=>e.kind==='shipwreck').reason,'Capsize');
 assert(r.terminal.pageErrors.includes('diagnostic page fault'));
 const {analyzeRound,renderReport}=require('./playtest-sailor-report.cjs');
 const partial=analyzeRound([r]);
 assert.equal(partial.full,false);
 assert.equal(partial.runs[0].incidents[0].partial,true);
 assert.equal(partial.runs[0].incidents[0].reason,'Capsize');
 assert.equal(partial.runs[0].faults[0].partial,true);
 assert.notEqual(partial.gates.fisherCatchRate,'pass');
 assert.notEqual(partial.gates.boredom,'pass');
 assert.match(renderReport(partial),/本轮：1 局/);
});
test('boot failure closes isolated context and yields no fictitious voyage',async()=>{
 const b=browserFixture({failStart:true}),r=await run(b,180);
 assert.equal(r.started,false);assert.equal(r.completed,false);
 assert.equal(r.terminal.kind,'setup-failed');
 assert.equal(r.samples.length,0);assert(b.G.closed);
});

