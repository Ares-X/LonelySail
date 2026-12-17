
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

const proofState=(simSeconds,fish,changes={})=>({simSeconds,fish,place:'cloud-mirror',journal:[],caughtEntries:[],
 sailedState:'aboard',fishSpecies:null,fishReceipt:null,...changes});
const sampleFish={fishSpecies:'scad',fishReceipt:'run-local-001'};
const durable={id:'fish:'+sampleFish.fishReceipt,label:'留存竹荚鱼'};

test('reader distinguishes a committed cast, bite, actual hook, actual landing, and matching persisted logbook receipt',()=>{
 const r=recorder(proofState(0,'off'));
 r.castStarted(proofState(21,'cast'),'fisher-1',{rangeM:12,method:'float'});
 r.observe(proofState(22,'wait'));
 r.observe(proofState(26,'bite',{fishSpecies:'scad',money:340,journal:[durable]}));
 assert.deepEqual(r.consume().map(x=>x.kind),['fish-cast']);
 r.observe(proofState(26.2,'fight',{fishSpecies:'scad'}));
 r.observe(proofState(36,'landed',{...sampleFish,money:525,journal:[durable]}));
 assert.deepEqual(r.consume().map(x=>x.kind),['fish-hooked','fish-landed','novelty']);
 r.observe(proofState(37,'ready',{caughtEntries:[durable]}));
 r.observe(proofState(38,'ready',{caughtEntries:[durable]}));
 const final=r.consume();assert.deepEqual(final.map(x=>x.kind),['fish-caught']);
 assert.equal(final[0].attemptId,'fisher-1');
 assert.equal(final[0].id,durable.id);
});
test('stale or wrong fish receipts, unknown capture phase and money never manufacture fish catch or sale',()=>{
 const r=recorder(proofState(0,'off'));
 r.castStarted(proofState(22,'cast'),'fisher-1',{rangeM:12,method:'float'});
 r.observe(proofState(30,'bite',{fishSpecies:'scad'}));r.observe(proofState(30.2,'fight',{fishSpecies:'scad'}));
 r.observe(proofState(40,'landed',{...sampleFish,fishSpecies:'bluefin',caughtEntries:[durable],money:10000}));
 r.observe(proofState(42,'ready',{caughtEntries:[durable]}));
 const events=r.consume();assert.deepEqual(events.map(x=>x.kind),['fish-cast','fish-hooked']);
});

function firstFisherCast({result='confirm'}={}){
 const b=browserFixture(), newContext=b.browser.newContext, round=[];
 b.browser.newContext=async options=>{
  const c=await newContext(options), newPage=c.newPage;
  c.newPage=async()=>{
   const p=await newPage(), originalFind=p.locator, originalEval=p.evaluate, originalWait=p.waitForFunction;
   const G=b.G;
   let phase='off',claimed=false;
   // Test fixture exposes only the original input endpoints and a configurable
   // mock IndexedDB commit result. It is not evidence from the game engine.
   p.locator=css=>{
    if(css!=='#fish-open'&&css!=='#fish-action')return originalFind(css);
    const available=()=>css==='#fish-open'?G.underway&&G.s>=18&&phase==='off':phase==='ready'&&!claimed;
    return{first(){return this;},isVisible:async()=>available(),isEnabled:async()=>available(),click:async()=>{
      assert(available());
      round.push({css,seconds:G.s});
      if(css==='#fish-open')phase='ready';
      else {claimed=true;phase='cast';}
    }};
   };
   p.waitForFunction=async(f,arg,opts)=>{
    if(!f.toString().includes('f.pendingCast'))return originalWait(f,arg,opts);
    assert.equal(opts.timeout,5000);
    if(result==='timeout'){const error=new Error('receipt not observed');error.name='TimeoutError';throw error;}
    const old=global.sailQA;
    const Fishing={phase:'cast',pendingCast:{},method:'float',throwRange:11.4,castError:''};
    global.sailQA={Fishing};
    try {
      assert.equal(f(),false,'visual casting while bait journal write is pending is not confirmation');
      Fishing.pendingCast=null;
      if(result==='reject'){Fishing.phase='ready';Fishing.castError='船偏了，原落点已够不到。';}
      const proof=f(); phase=Fishing.phase;
      return{jsonValue:async()=>proof,dispose:async()=>{b.disposed=true;}};
    } finally {if(old===undefined)delete global.sailQA;else global.sailQA=old;}
   };
   p.evaluate=async(f,arg)=>{
    if(f.name==='readEmptyFishingRig')return null;
    if(f.name==='browserSnapshot'){
      const x=await originalEval(f,arg);
      const phaseNow=phase==='cast'&&G.s>28?'wait':phase;
      return {...x,fish:phaseNow,harbour:G.s<18?'home':null,fishSpecies:null,fishReceipt:null,caughtEntries:[],money:142};
    }
    return originalEval(f,arg);
   };
   return p;
  };
  return c;
 };
 return {...b,round,run:()=>playOne(b.browser,'qa.html','fisher',1763,{minutes:1,rate:8},b.helpers)};
}
test('1763 first-minute protocol clicks normal fish entry and cast after leaving harbour; no fake bite, landing or income',async()=>{
 const b=firstFisherCast(), r=await b.run();
 assert(r.completed,JSON.stringify(r.terminal));
 assert.deepEqual(r.samples.map(x=>x.minute),[0,1]);
 assert.deepEqual(b.round.map(x=>x.css),['#fish-open','#fish-action']);
 assert(b.round[0].seconds>=20&&b.round[0].seconds<60);
 const events=r.samples.flatMap(x=>x.events);
 assert.equal(events.find(e=>e.kind==='fish-cast').rangeM,11.4);
 assert(events.some(e=>e.kind==='attempt-succeeded'&&e.action==='cast'));
 assert(!events.some(e=>['fish-hooked','fish-landed','fish-caught','fish-sold'].includes(e.kind)));
});
test('normal UI rejection versus unobserved commit are different; neither gets a cast, catch or income credit',async()=>{
 for(const expected of ['reject','timeout']){
   const b=firstFisherCast({result:expected}), r=await b.run();
   assert(r.completed,JSON.stringify(r.terminal));
   const events=r.samples.flatMap(s=>s.events);
   const action=events.find(e=>e.action==='cast');
   assert.equal(action.kind,expected==='reject'?'attempt-failed':'attempt-unverified');
   assert(!events.some(e=>e.kind==='fish-cast'||e.kind==='fish-caught'));
 }
});

const {readBoatOffers,recorder,minuteSample}=require('./playtest-sailor.cjs');
test('no warehouse visit means no quoted purchase wish (not [] or synthetic offer)',()=>{
 const oldW=global.window, oldD=global.document;
 try {
   global.window={sailQA:{harbourAt:()=>null}};
   global.document={querySelector:()=>{throw Error('not at dock');}};
   assert.equal(readBoatOffers(['helm']),null);
   global.window.sailQA.harbourAt=()=>({id:'home'});
   global.document.querySelector=()=>null;
   assert.equal(readBoatOffers(['helm']),null);
 } finally {if(oldW===undefined)delete global.window;else global.window=oldW;if(oldD===undefined)delete global.document;else global.document=oldD;}
});
test('visible real quote plus verified live price is a wish even when unaffordable, not a purchase',()=>{
 const oldW=global.window, oldD=global.document;
 try {
   const fake={harbourAt:()=>({id:'cape'}),Boat:{ship:{id:'sloop'}},Ledger:{state:{coins:12}},
     Shipyard:{fit:()=>({helm:1,rig:3}),fittings:{helm:{prices:[18,31,62]},rig:{prices:[45,90,180]}},
       fittingPrice:(ship,id,level)=>{assert.equal(ship.id,'sloop');assert.equal(id,'helm');assert.equal(level,1);return 31;}}};
   const visible=(id)=>({getClientRects:()=>[{}],getAttribute:()=>id,disabled:true});
   global.window={sailQA:fake};
   global.document={querySelector:selector=>selector.includes('aria-pressed')?{}:selector.includes('helm')?visible('h'):visible('r'),
     getElementById:id=>{assert.equal(id,'h');return {childNodes:[{nodeType:3,textContent:'舵叶'},{nodeType:1,textContent:'1/3'}]}}};
   const q=readBoatOffers(['helm','rig']);
   assert.deepEqual(q,{ship:'sloop',offers:[{id:'helm',ship:'sloop',level:2,name:'舵叶',price:31,coinsSeen:12,available:false,source:'visible-shipyard'}]});
   const b={journal:[],discoveries:[],simSeconds:0,place:'home'};
   const row=minuteSample(b,'port',recorder(b),0,{wishes:q.offers});
   assert.deepEqual(row.wanted,['舵叶 L2 · 31 银币']);assert.deepEqual(row.events,[]);
   assert.equal(row.eligibleChoices,null);
 } finally {if(oldW===undefined)delete global.window;else global.window=oldW;if(oldD===undefined)delete global.document;else global.document=oldD;}
});
test('only fresh game-confirmed stable discovery entries become sighting novelty',()=>{
 const start={journal:[],discoveries:['already-studied'],simSeconds:0,place:'cloud-mirror'};
 const r=recorder(start);
 r.observe({...start,simSeconds:15,activeEncounter:'bow-dolphins'});
 assert.deepEqual(r.consume(),[]);
 r.observe({...start,simSeconds:17,discoveries:['already-studied','bow-dolphins']});
 r.observe({...start,simSeconds:20,discoveries:['already-studied','bow-dolphins']});
 assert.deepEqual(r.consume(),[{kind:'novelty',atSeconds:17,id:'observed:bow-dolphins',source:'in-game-journal-discovery'}]);
});

test('stack logs wall time alongside exact game seconds, preserving no-start, early stop and completed horizon',async()=>{
 const done=await run(browserFixture(),2);
 const short=await run(browserFixture({stopAt:19}),180);
 const unstarted=await run(browserFixture({failStart:true}),180);
 assert.equal(done.completed,true);
 assert.deepEqual(done.samples.map(x=>Math.round(x.simSeconds)),[0,60,120]);
 assert(done.samples.every((x,i)=>Number.isFinite(x.wallSeconds) && x.wallSeconds>=0 && x.wallSeconds>=(done.samples[i-1]?.wallSeconds??0)));
 assert.equal(Math.round(done.timing.simulatedSeconds),120);
 assert(done.timing.playWallSeconds>=done.samples.at(-1).wallSeconds);
 assert(done.timing.totalWallSeconds>=done.timing.playWallSeconds);
 assert(Math.abs(done.timing.setupWallSeconds+done.timing.playWallSeconds+done.timing.cleanupWallSeconds-done.timing.totalWallSeconds)<1e-9);
 assert.equal(short.completed,false); assert.equal(short.samples.length,1);
 assert(short.timing.simulatedSeconds>=19&&short.timing.simulatedSeconds<20);
 assert(short.timing.playWallSeconds>=short.samples[0].wallSeconds);
 assert.equal(unstarted.started,false); assert.equal(unstarted.timing.playWallSeconds,null);
 assert.equal(unstarted.timing.simulatedSeconds,null); assert(unstarted.timing.totalWallSeconds>=0);
});

test('fisher and trader contracts stay separate, and report tail cannot count an already sampled receipt twice',async()=>{
 const pair=await Promise.all([
   firstFisherCast().run(),
   (()=>{const b=loadTraderFixture({afterOneMinute:true});return playOne(b.browser,'qa.html','trader',1763,{minutes:2,rate:8},b.helpers);})()
 ]);
 const fish=pair[0].samples.flatMap(x=>x.events),cargo=pair[1].samples.flatMap(x=>x.events);
 assert(fish.some(e=>e.kind==='fish-cast'));
 assert(!fish.some(e=>e.kind==='cargo-accepted'||e.kind==='delivery-completed'));
 assert(cargo.some(e=>e.kind==='cargo-accepted'));
 assert(!cargo.some(e=>e.kind==='fish-cast'||e.kind==='fish-caught'));
 const pay=cargo.find(e=>e.kind==='delivery-completed');
 assert.equal(pay.id,'glass-test-001');
 const {analyzeRun,analyzeRound}=require('./playtest-sailor-report.cjs');
 const auditTrader={...pair[1],targetMinutes:180,completed:false,
   terminal:{kind:'runner-error',atSeconds:120.5,events:[pay],pageErrors:[]}};
 assert.equal(analyzeRun(auditTrader).hours[0].deliveries,1);
 const castReport=analyzeRun(pair[0]); assert.equal(castReport.hours[0].fish,0);
 const caught={id:'fish:ordinary-one',kind:'fish-caught',atSeconds:58,attemptId:'fisher-1'};
 const partiallyPlayed={...pair[0],targetMinutes:180,completed:false,
   samples:pair[0].samples.map(row=>row.minute===1?{...row,events:[...row.events,caught]}:row),
   terminal:{kind:'runner-error',atSeconds:60.5,events:[caught],pageErrors:[]}};
 const summary=analyzeRound([auditTrader,partiallyPlayed]);
 assert.equal(summary.full,false);
 assert.equal(summary.runs.find(x=>x.personality==='fisher').hours[0].fish,1);
 assert.equal(summary.runs.find(x=>x.personality==='trader').hours[0].deliveries,1);
 assert.equal(summary.runs.find(x=>x.personality==='fisher').hours[0].deliveries,0);
 assert.equal(summary.runs.find(x=>x.personality==='trader').hours[0].fish,0);
});

const {readEmptyFishingRig,chooseVisibleBait}=require('./playtest-sailor.cjs');
test('empty HUD must be visible and actually disabled; only ordinary owned visible stock is selected',()=>{
 const win=global.window, doc=global.document;
 const visible={getClientRects:()=>[{}]};
 const bait=[{id:'shrimp',method:'float'},{id:'live-scad',method:'float',entryImpact:1},
  {id:'worm',method:'float'},{id:'clam',method:'float'},{id:'minnow',method:'lure'}];
 const f={Fishing:{phase:'ready',outOfBait:true,baitId:'shrimp',baits:bait,baitInStock:b=>b.id!=='shrimp'},
   Ledger:{state:{fishMarket:{bait:{shrimp:0,worm:6,clam:3}}}}};
 const action={...visible,disabled:true},note={...visible,textContent:'这种饵已用尽。'},options={...visible,options:bait.map(b=>({value:b.id}))};
 try{
  global.window={sailQA:f};global.document={querySelector:css=>css==='#fish-action'?action:css==='#fish-message'?note:options};
  assert.deepEqual(readEmptyFishingRig(),{baitId:'shrimp',stock:0,message:note.textContent});
  assert.equal(chooseVisibleBait('shrimp'),'worm');
  options.options.find(o=>o.value==='worm').disabled=true;
  assert.equal(chooseVisibleBait('shrimp'),'clam');
  options.options.find(o=>o.value==='clam').disabled=true;
  assert.equal(chooseVisibleBait('shrimp'),null);
  action.disabled=false;assert.equal(readEmptyFishingRig(),null);
 }finally{
  if(win===undefined)delete global.window;else global.window=win;
  if(doc===undefined)delete global.document;else global.document=doc;
 }
});

function sixPacks({hasSpare=true,rejectChoice=false}={}){
 const b=browserFixture(), base=b.browser.newContext;
 let simThrows=0,bait='shrimp',book=false,choice=0,phase='off',lastAt=0,stow=0,menuOpens=0;
 const G=b.G, stock=()=>bait==='shrimp'?Math.max(0,6-simThrows):16;
 const currentPhase=()=>phase==='cast'&&G.s-lastAt>1?'ready':phase;
 b.browser.newContext=async options=>{
  const c=await base(options), make=c.newPage;
  c.newPage=async()=>{
   const p=await make(), ev=p.evaluate.bind(p), loc=p.locator.bind(p), wait=p.waitForFunction.bind(p);
   p.locator=css=>{
    const selectors={
     '#fish-open':()=>G.underway&&G.s>=18&&!book,
     '#fish-action':()=>currentPhase()==='ready'&&!book&&stock()>0,
     '#fish-kit':()=>currentPhase()==='ready'&&!book,
     '#fish-book[open]':()=>book,
     '#fish-book[open] #fish-bait':()=>book,
     '#fish-kit-done':()=>book
    };
    if(!(css in selectors))return loc(css);
    return {first(){return this;},isVisible:async()=>selectors[css](),isEnabled:async()=>selectors[css](),
     click:async()=>{
       assert(selectors[css](),css);
       if(css==='#fish-open'){
         if(phase==='off')phase='ready';
         else {stow++;phase='off';}
       }
       if(css==='#fish-action'){simThrows++;lastAt=G.s;phase='cast';}
       if(css==='#fish-kit'){book=true;menuOpens++;}
       if(css==='#fish-kit-done')book=false;
     },
     selectOption:async id=>{
       assert(css==='#fish-book[open] #fish-bait'&&book);assert.equal(id,'worm');choice++;
       if(!rejectChoice)bait=id;
     }
    };
   };
   p.waitForFunction=async(fn,arg,opt)=>{
    if(fn.toString().includes('f.pendingCast')){
      assert.equal(phase,'cast');
      return {jsonValue:async()=>({state:'confirmed',method:'float',rangeM:12,baitId:bait}),dispose:async()=>{}};
    }
    return wait(fn,arg,opt);
   };
   p.evaluate=async(f,arg)=>{
    if(f.name==='readEmptyFishingRig')
     return currentPhase()==='ready'&&stock()===0?{baitId:bait,stock:0,message:'这种饵已用尽。'}:null;
    if(f.name==='chooseVisibleBait'){assert(book);assert.equal(arg,'shrimp');return hasSpare?'worm':null;}
    if(f.toString().includes("f.baitId===bait"))return bait===arg&&currentPhase()==='ready'&&stock()>0&&!book?{id:bait,stock:stock()}:null;
    if(f.toString().includes("Fishing.phase==='off'"))return phase==='off';
    if(f.name==='browserSnapshot'){
       const x=await ev(f,arg);
       return {...x,fish:currentPhase(),harbour:G.s>=18?null:'home',fishSpecies:null,fishReceipt:null,caughtEntries:[]};
    }
    return ev(f,arg);
   };
   return p;
  };
  return c;
 };
 return {get settings(){return {simThrows,choice,menuOpens,stow};},
  run:()=>playOne(b.browser,'game.html','fisher',1763,{minutes:1,rate:8},b.helpers)};
}
test('after six synthetic casts, the seventh requires native tackle selection plus a separately confirmed cast',async()=>{
 const b=sixPacks(), r=await b.run();
 assert(r.completed,JSON.stringify(r.terminal));
 const events=r.samples.flatMap(x=>x.events), casts=events.filter(e=>e.kind==='fish-cast');
 assert.deepEqual(casts.slice(0,7).map(x=>x.bait),['shrimp','shrimp','shrimp','shrimp','shrimp','shrimp','worm']);
 const change=events.find(e=>e.kind==='bait-changed');
 assert.equal(change.from,'shrimp');assert.equal(change.item,'worm');assert.equal(change.notice,'这种饵已用尽。');assert.equal(change.previousStock,0);assert(change.stock>0);
 assert(casts[6].atSeconds>=change.atSeconds);
 assert(events.some(x=>x.kind==='attempt-succeeded'&&x.action==='cast'&&x.attemptId===casts[6].id));
 assert.equal(b.settings.choice,1);assert.equal(b.settings.menuOpens,1);
});
test('no normal owned bait or invalid stock selection stops phantom fishing without retrying the same menu',async()=>{
 for(const params of [{hasSpare:false},{rejectChoice:true}]){
   const b=sixPacks(params), r=await b.run();
   assert(r.completed,JSON.stringify(r.terminal));
   const events=r.samples.flatMap(x=>x.events);
   assert.equal(events.filter(e=>e.kind==='fish-cast').length,6);
   assert.equal(events.filter(e=>e.kind==='fishing-supplies-needed').length,1);
   assert.equal(events.filter(e=>e.kind==='bait-changed').length,0);
   assert.equal(b.settings.menuOpens,1);
   assert.equal(b.settings.stow,1);
   assert.notEqual(r.samples.at(-1).activity,'fishing');
 }
});
