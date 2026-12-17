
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

const {confirmFreight}=require('./playtest-sailor.cjs');
const voyageCargo={id:'glass-test-001',kind:'glass',origin:'home',destination:'cape'};
const homeDesk={harbour:'home',cargo:null,completed:0,revision:13,turn:0,
 currentEntries:[],canAccept:true,cargoRoute:false,deliverReady:false,signal:'',error:false};
const loadedDesk={...homeDesk,cargo:voyageCargo,revision:14,canAccept:false,cargoRoute:true,signal:'引航灯已装船。'};
const receiverDesk={...loadedDesk,harbour:'cape',deliverReady:true,signal:'',revision:41};
const settledDesk={...receiverDesk,cargo:null,revision:42,turn:1,completed:1,deliverReady:false,cargoRoute:false,
 signal:'交货收入 120 银币',currentEntries:[{label:'交单扣还船贷',amount:-8},{label:'引航灯运费与亮灯礼金',amount:120}]};

test('freight acceptance links the depot, persistent glass ID and visible destination from the first action',()=>{
 assert.deepEqual(confirmFreight('accept-freight',homeDesk,loadedDesk),{state:'confirmed',cargo:voyageCargo});
 for(const bad of [{cargo:{...voyageCargo,id:''}},{cargo:{...voyageCargo,kind:'mail'}},
   {cargo:{...voyageCargo,origin:'cape'}},{cargoRoute:false},{revision:13},{turn:1},{deliverReady:true},
   {signal:''},{harbour:'cape'}]){
   assert.equal(confirmFreight('accept-freight',homeDesk,{...loadedDesk,...bad}).state,'unverified');
 }
 assert.equal(confirmFreight('accept-freight',{...homeDesk,cargo:voyageCargo},loadedDesk).state,'unverified');
 assert.equal(confirmFreight('accept-freight',{...homeDesk,signal:loadedDesk.signal},loadedDesk).state,'unverified');
});
test('same active glass delivery requires real berth, one completed voyage and matching new-turn payment despite withholding',()=>{
 assert.deepEqual(confirmFreight('deliver',receiverDesk,settledDesk),
   {state:'confirmed',cargo:voyageCargo,gross:120});
 for(const bad of [{turn:0},{completed:0},{completed:2},{cargo:voyageCargo},{revision:41},
   {currentEntries:[{label:'售鱼',amount:120}]},{currentEntries:[{label:'港口运费',amount:0}]},
   {currentEntries:[{label:'港口运费',amount:120},{label:'引航灯运费与亮灯礼金',amount:120}]}]){
   assert.equal(confirmFreight('deliver',receiverDesk,{...settledDesk,...bad}).state,'unverified');
 }
 assert.equal(confirmFreight('deliver',{...receiverDesk,deliverReady:false},settledDesk).state,'unverified');
 assert.equal(confirmFreight('deliver',loadedDesk,{...settledDesk,harbour:'home'}).state,'unverified');
});
test('an observed port rejection and unknown confirmation are not successful or interchangeable',()=>{
 const fail={...receiverDesk,error:true,signal:'把货送到收货港再交。'};
 assert.deepEqual(confirmFreight('deliver',receiverDesk,fail),{state:'failed',reason:fail.signal});
 assert.equal(confirmFreight('deliver',receiverDesk,null).state,'unverified');
 assert.equal(confirmFreight('deliver',fail,fail).state,'unverified');
});

function loadTraderFixture({missingResult=false,wrongPilot=false,afterOneMinute=false}={}){
 const fixture=browserFixture(), originalOpen=fixture.browser.newContext, freeRunDocks=new Set();
 fixture.cargo=null;
 fixture.browser.newContext=async options=>{
   const c=await originalOpen(options), originalPage=c.newPage;
   c.newPage=async()=>{
    const p=await originalPage(), read=p.evaluate.bind(p), find=p.locator.bind(p), wait=p.waitForFunction.bind(p);
    const G=fixture.G, ops=fixture.calls;
    let tab=false,office=false,delivered=false,seenAction='',activePilot=null;
    const berth=()=>G.s===0?'home':afterOneMinute&&G.s>=65?'cape':null;
    p.locator=selector=>{
      const controls={
       '#port-open':()=>G.underway&&!!berth(),
       '#port-office':()=>office,
       '#office-tabs [data-office="freight"]':()=>office,
       '[data-office-key="accept-glass"]':()=>office&&tab&&berth()==='home'&&!fixture.cargo,
       '[data-office-key="pilot"]':()=>office&&tab&&berth()==='home'&&Boolean(fixture.cargo),
       '[data-office-key="deliver"]':()=>office&&tab&&berth()==='cape'&&Boolean(fixture.cargo),
       '#port-office .panel-close':()=>office
      };
      if(!(selector in controls))return find(selector);
      return{first(){return this;},isVisible:async()=>controls[selector](),isEnabled:async()=>controls[selector](),click:async()=>{
       assert(controls[selector]());ops.push(['click',selector]);
       if(selector==='#port-open'){office=true;seenAction='';}
       if(selector.includes('data-office="freight"'))tab=true;
       if(selector.includes('accept-glass')){fixture.cargo=voyageCargo;seenAction='loaded';}
       if(selector.includes('key="pilot"')){office=false;activePilot=wrongPilot?'wrong-id':'cape';}
       if(selector.includes('key="deliver"')){fixture.cargo=null;delivered=true;seenAction='paid';}
       if(selector.includes('panel-close'))office=false;
      }};
    };
    p.waitForFunction=async(f,arg)=>{
      if(f.toString().includes('#office-status')){
       if(missingResult){const err=new Error('timed out');err.name='TimeoutError';throw err;}
       assert(seenAction);return{dispose:async()=>{}};
      }
      return wait(f,arg);
    };
    p.evaluate=async(f,arg)=>{
      if(f.name==='readFreightDesk'){
       assert(office&&tab);
       if(berth()==='home')return fixture.cargo?loadedDesk:homeDesk;
       assert.equal(berth(),'cape');return delivered?settledDesk:receiverDesk;
      }
      if(f.name==='browserSnapshot'){
       const s=await read(f,arg);
       const dock=berth();
       if(dock)freeRunDocks.add(dock);
       if(dock==='cape')activePilot=null;
       return {...s,harbour:dock,place:dock||s.place,
        cargo:fixture.cargo,pilot:activePilot,target:activePilot?{id:activePilot,distanceM:Math.max(0,2300-G.s)}:null,
        money:delivered?232:120};
      }
      return read(f,arg);
    };
    return p;
   };
   return c;
 };
 return {...fixture,freeRunDocks};
}

test('first trader minute drives original freight UI, recording cargo and the exact destination pilot but no delivery',async()=>{
 const b=loadTraderFixture();
 const r=await playOne(b.browser,'qa.html','trader',1763,{minutes:1,rate:8},b.helpers);
 assert(r.completed,JSON.stringify(r.terminal));assert.deepEqual(r.samples.map(x=>x.minute),[0,1]);
 const events=r.samples.flatMap(s=>s.events);
 const accepted=events.find(e=>e.kind==='cargo-accepted');
 assert.equal(accepted.id,voyageCargo.id);assert.equal(accepted.destination,'cape');
 assert(events.some(e=>e.action==='navigate'&&e.kind==='attempt-succeeded'&&e.id==='cape'&&e.reason==='port-office-actual-pilot'));
 assert(!events.some(e=>e.kind==='delivery-completed'));
 assert.deepEqual(b.calls.filter(x=>x[0]==='click').map(x=>x[1]),
  ['#launch','#port-open','#office-tabs [data-office="freight"]','[data-office-key="accept-glass"]','[data-office-key="pilot"]']);
});
test('missing browser receipt retains minute evidence but records unknown without asserting an accepted or completed action',async()=>{
 const b=loadTraderFixture({missingResult:true});
 const r=await playOne(b.browser,'qa.html','trader',1763,{minutes:1,rate:8},b.helpers);
 assert(r.completed,JSON.stringify(r.terminal));
 const events=r.samples.flatMap(s=>s.events);
 assert(events.some(e=>e.kind==='attempt-unverified'&&e.action==='accept-freight'));
 assert(!events.some(e=>e.kind==='cargo-accepted'||e.kind==='delivery-completed'));
 assert(!b.calls.some(x=>x[1]==='[data-office-key="pilot"]'));
});
test('different active pilot destination cannot masquerade as the freight pilot destination',async()=>{
 const b=loadTraderFixture({wrongPilot:true});
 const r=await playOne(b.browser,'qa.html','trader',1763,{minutes:1,rate:8},b.helpers);
 assert(r.completed,JSON.stringify(r.terminal));
 const events=r.samples.flatMap(s=>s.events);
 assert(events.some(e=>e.kind==='cargo-accepted'));
 assert(events.some(e=>e.kind==='attempt-failed'&&e.action==='navigate'));
 assert(!events.some(e=>e.kind==='attempt-succeeded'&&e.action==='navigate'));
});
test('receiving harbour produces exactly one delivery event with matching cargo ID and gross credit',async()=>{
 const b=loadTraderFixture({afterOneMinute:true});
 const r=await playOne(b.browser,'qa.html','trader',1763,{minutes:2,rate:8},b.helpers);
 assert(r.completed,JSON.stringify(r.terminal));assert.deepEqual([...b.freeRunDocks],['home','cape']);
 const payments=r.samples.flatMap(s=>s.events).filter(e=>e.kind==='delivery-completed');
 assert.equal(payments.length,1);assert.equal(payments[0].id,voyageCargo.id);assert.equal(payments[0].amount,120);
});
