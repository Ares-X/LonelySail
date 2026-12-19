
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {options,playOne}=require('./playtest-sailor.cjs');

function browserFixture({stopAt=null, failStart=false, drawn=()=>true, failScreenshot=false, fish='off'}={}){
 const calls=[], hooks={}, G={s:0,underway:false,closed:false,base:18,v:'aboard'};
 const v={
   get phase(){return G.v;},
   get loaded(){return true;}
 };
 const raw=(x={})=>({
   simSeconds:G.base+G.s, sailedM:G.s*1.2, x:2,z:4,place:G.s>0?'cloud-mirror':'home', harbour:G.s>0?null:'home',
   money:120,speedMps:1.2,fish,underway:G.underway,sailState:'aboard',sailedState:G.v,
   journal:[],choices:[],halted:false,grounding:false,anchor:false,pilot:null,target:null,
   scenePresented:true,...x
 });
 const page={
   keyboard:{press:async code=>calls.push(['key',code]),up:async()=>{}},
   on(n,fn){hooks[n]=fn;},setDefaultTimeout(){},
   waitForFunction:async()=>({}),
   goto:async url=>calls.push(['goto',url]),
   isClosed:()=>false,
   async screenshot({path,timeout}){
     calls.push(['screenshot',path,G.s,timeout]);
     if(failScreenshot)throw Error('image read failed');
   },
   locator(selector){return{first(){return this;},isVisible:async()=>false,isEnabled:async()=>false,click:async()=>{
     assert.equal(selector,'#launch');G.underway=true;calls.push(['click',selector]);
   }};},
   async evaluate(f,arg){
     if(f.name==='browserSnapshot'){
       const snapshot=raw(G.v==='wrecked'?{casualtyReason:'Capsize',casualtyId:'c-1'}:{});
       if(arg?.checkpointHelm)snapshot.helm={
         chartTargetId:G.s>0?'home':null,pilotTargetId:G.s>0&&G.s<120?'home':null,
         hullRevision:Math.floor(Math.min(G.s,60)),
         hull:Number.isFinite(arg.helmAt)&&snapshot.simSeconds>=arg.helmAt?{sailArea:.5}:null
       };
       return snapshot;
     }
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
       },render:()=>drawn(G.s)};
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
 assert(!Object.hasOwn(r,'traderPortWindows'));
 assert.equal(r.terminal.kind,'completed');assert(b.G.closed);
 const boot=new URL(b.calls.find(x=>x[0]==='goto')[1]);
 assert.deepEqual([...boot.searchParams.keys()],['test','voyage','seed']);
 assert.equal(boot.searchParams.get('voyage'),'free');
 assert.deepEqual(b.calls.filter(x=>x[0]==='click'),[['click','#launch']]);
});
const witnessOpts=value=>options(['--minutes','1','--role','wanderer','--seed','801','--witness',value]).witness;

test('optional witness bounds one game-time window on a single run',()=>{
 const witness=witnessOpts('12:24:frames');
 assert.equal(witness.startSeconds,12);
 assert.equal(witness.endSeconds,24);
 assert.throws(()=>witnessOpts('2:61:frames'),/within the run/);
 assert.throws(()=>witnessOpts('30:20:frames'),/within the run/);
 assert.throws(()=>options(['--role','wanderer','--seed','801','--witness','0:241:frames']),/within the run/);
 assert.throws(()=>options(['--role','wanderer','--witness','0:60:frames']),/one role and seed/);
 assert.throws(()=>options(['--role','wanderer','--seed','801','--witness','0:60:frames','--captures','minute']),/only evidence capture/);
});

test('witness selects already-drawn in-window frames and does not change inputs or scored samples in the fixture',async()=>{
 // The fixture advances in 5s chunks, with an unrendered and an unknown frame.
 const drawn=t=>t===15?false:t===25?undefined:true;
 const original=browserFixture({drawn}), captured=browserFixture({drawn}), witness=witnessOpts('6:36:frames');
 const a=await run(original,1);
 const b=await playOne(captured.browser,'qa.html','wanderer',801,{minutes:1,rate:8,witness},captured.helpers);
 assert.deepEqual(witness.frames,[
   {file:'frame-001.png',atSeconds:10},{file:'frame-002.png',atSeconds:20},
   {file:'frame-003.png',atSeconds:30},{file:'frame-004.png',atSeconds:35}
 ]);
 assert.deepEqual(captured.calls.filter(c=>c[0]==='screenshot').map(c=>c.slice(2)),[[10,3000],[20,3000],[30,3000],[35,3000]]);
 assert.deepEqual(captured.calls.filter(c=>c[0]!=='screenshot'),original.calls);
 const comparable=({timing,...r})=>({...r,samples:r.samples.map(({wallSeconds,...row})=>row)});
 assert.deepEqual(comparable(b),comparable(a));
});

test('witness does not capture every rapid step while a line is out',async()=>{
 const b=browserFixture({fish:'wait'}), witness=witnessOpts('1:9:frames');
 const result=await playOne(b.browser,'qa.html','wanderer',801,{minutes:1,rate:8,witness},b.helpers);
 assert(result.completed);
 const seconds=witness.frames.map(f=>f.atSeconds);
 assert.equal(seconds.length,4);
 assert(seconds.every(at=>at>=1&&at<=9));
 assert(seconds.every((at,i)=>i===0||at-seconds[i-1]>=2));
});

test('witness ignores a screenshot failure in voyage scoring and stops capturing',async()=>{
 const b=browserFixture({failScreenshot:true}), witness=witnessOpts('9:29:frames');
 const result=await playOne(b.browser,'qa.html','wanderer',801,{minutes:1,rate:8,witness},b.helpers);
 assert.equal(result.completed,true);
 assert.deepEqual(result.samples.flatMap(s=>s.pageErrors),[]);
 assert.deepEqual(result.terminal.pageErrors,[]);
 assert.deepEqual(witness.frames,[]);
 assert.equal(witness.captureError,'image read failed');
 assert.equal(b.calls.filter(c=>c[0]==='screenshot').length,1);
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

const {confirmFreight,readFreightDesk}=require('./playtest-sailor.cjs');
const voyageCargo={id:'glass-test-001',kind:'glass',origin:'home',destination:'cape'};
const homeDesk={harbour:'home',cargo:null,completed:0,revision:13,turn:0,
 currentEntries:[],canAccept:true,cargoRoute:false,deliverReady:false,signal:'',error:false};
const loadedDesk={...homeDesk,cargo:voyageCargo,revision:14,canAccept:false,cargoRoute:true,signal:'引航灯已装船。'};
const receiverDesk={...loadedDesk,harbour:'cape',deliverReady:true,signal:'',revision:41};
const settledDesk={...receiverDesk,cargo:null,revision:42,turn:1,completed:1,deliverReady:false,cargoRoute:false,
 signal:'交货收入 120 银币',currentEntries:[{label:'交单扣还船贷',amount:-8},{label:'引航灯运费与亮灯礼金',amount:120}]};

// Exact rendered card bodies from port-office.js and its lamp/port dictionaries at 22a025a7.
const lampRouteEn='Setsail Harbor → Beacon Cape · 140 kg · Cargo condition 100%';
const lampRouteZh='起航港 → 灯岬港 · 140 公斤 · 货物成色 100%';
const glassReturn='灯岬港 → 起航港 · 85 公斤 · 货物成色 100%';
function sampleRenderedFreight(desk,text,{lang='',lensInstalled=false,hidden=false,detached=false}={}){
 const places=[{kind:'harbour',id:'home',name:'起航港'},{kind:'harbour',id:'cape',name:'灯岬港'}];
 const visible=()=>[{}], note={textContent:text,getClientRects:hidden?()=>[]:visible};
 const button={disabled:!desk.deliverReady,getClientRects:visible,
   closest:selector=>selector==='article'?{lang,querySelector:q=>q==='.cargo-copy small'&&!detached?note:null}:null};
 const nodes={
   '[data-office="freight"][aria-pressed="true"]':{},
   '[data-office-key="accept-glass"]':{disabled:!desk.canAccept,getClientRects:visible},
   '[data-office-key="deliver"]':desk.cargo&&button,
   '#office-status':{dataset:{error:String(desk.error)},getClientRects:visible,textContent:desk.signal},
   '.cargo-copy small':note // A route elsewhere in the office cannot prove this card.
 };
 const document={querySelector:s=>s==='#port-office[open]'?{querySelector:q=>nodes[q]}:null};
 const state={freight:{cargo:desk.cargo,completed:desk.completed,lensInstalled},finance:{turn:desk.turn,
   entries:desk.currentEntries.map(e=>({...e,turn:desk.turn}))},revision:desk.revision};
 const window={sailQA:{Ledger:{loaded:true,state},Chart:{places},harbourAt:()=>({id:desk.harbour})}};
 return require('node:vm').runInNewContext('('+readFreightDesk.toString()+')()',{window,document});
}
test('the same visible English first-lamps card confirms acceptance and payout through the original receipt checks',()=>{
 const s=desk=>sampleRenderedFreight(desk,lampRouteEn,{lang:'en'});
 const loaded=s({...loadedDesk,signal:'Pilot lamps aboard. Choose Follow waypoint to sail to Beacon Cape, or go ashore first.'});
 assert.equal(loaded.cargoRoute,true);
 const accepted=confirmFreight('accept-freight',s(homeDesk),loaded);
 assert.equal(accepted.state,'confirmed');assert.equal(accepted.cargo.id,voyageCargo.id);
 const delivery=confirmFreight('deliver',s(receiverDesk),s(settledDesk));
 assert.equal(delivery.state,'confirmed');assert.equal(delivery.gross,120);
});
test('Chinese lamps and the untranslated return route retain their original visible proof',()=>{
 assert.equal(confirmFreight('accept-freight',homeDesk,sampleRenderedFreight(loadedDesk,lampRouteZh,{lang:'zh-Hans'})).state,'confirmed');
 const cargo={...voyageCargo,origin:'cape',destination:'home'};
 const desk={...loadedDesk,harbour:'cape',cargo};
 const observed=sampleRenderedFreight(desk,glassReturn,{lensInstalled:true});
 assert.equal(confirmFreight('accept-freight',{...homeDesk,harbour:'cape'},observed).state,'confirmed');
});
test('an English label cannot stand in for the cargo identity, same visible card, correct berth or newer receipt',()=>{
 for (const [desk,text,overrides] of [
   [loadedDesk,lampRouteEn,{hidden:true}],[loadedDesk,lampRouteEn,{detached:true}],
   [loadedDesk,lampRouteEn,{lang:'zh-Hans'}],[loadedDesk,lampRouteEn,{lensInstalled:true}],
   [loadedDesk,'Beacon Cape → Setsail Harbor · 140 kg · Cargo condition 100%',{}],
   [loadedDesk,'Setsail Harbor → Beacon Cape Road · 140 kg · Cargo condition 100%',{}],
   [{...loadedDesk,cargo:{...voyageCargo,kind:'mail'}},lampRouteEn,{}],
   [{...loadedDesk,cargo:{...voyageCargo,destination:'other-berth'}},lampRouteEn,{}],
   [{...loadedDesk,harbour:'cape',cargo:{...voyageCargo,origin:'cape',destination:'home'}},lampRouteEn,{}]
 ]){
   const proof=sampleRenderedFreight(desk,text,{lang:'en',...overrides});
   assert.equal(proof.cargoRoute,false);
   assert.equal(confirmFreight('accept-freight',{...homeDesk,harbour:desk.harbour},proof).state,'unverified');
 }
 const s=desk=>sampleRenderedFreight(desk,lampRouteEn,{lang:'en'});
 for (const desk of [{...loadedDesk,revision:13},{...loadedDesk,cargo:{...voyageCargo,id:''}},
     {...loadedDesk,harbour:'cape'}])
   assert.equal(confirmFreight('accept-freight',s(homeDesk),s(desk)).state,'unverified');
 assert.equal(confirmFreight('deliver',s(receiverDesk),s({...settledDesk,currentEntries:[]})).state,'unverified');
 assert.equal(confirmFreight('deliver',s(receiverDesk),s({...settledDesk,harbour:'home'})).state,'unverified');
 assert.equal(confirmFreight('deliver',s(receiverDesk),s({...settledDesk,error:true})).state,'failed');
});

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

function loadTraderFixture({missingResult=false,wrongPilot=false,afterOneMinute=false,leaveAfterVerifiedPayment=false}={}){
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
       const dock=delivered&&leaveAfterVerifiedPayment ? null : berth();
       if(dock)freeRunDocks.add(dock);
       if(dock==='cape')activePilot=null;
       return {...s,harbour:dock,place:dock||s.place,paused:false,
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
 assert.equal(r.traderPortWindows.length,1);
 const leg=r.traderPortWindows[0];
 assert.equal(leg.id,accepted.id);
 assert.equal(leg.paid,null);
 assert.equal(leg.firstObservedDestinationEntry,null);
 assert.equal(leg.firstObservedUnderwayExit.afterSeconds,0);
 assert(leg.firstObservedUnderwayExit.bySeconds<=6.2);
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
 assert.deepEqual(r.traderPortWindows,[]);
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
 assert.equal(r.traderPortWindows.length,1);
 const leg=r.traderPortWindows[0];
 assert.equal(leg.id,payments[0].id);
 assert.deepEqual(leg.paid,{atSeconds:payments[0].atSeconds,amount:120});
 assert.equal(leg.observedDestinationEntries,1);
 assert(leg.firstObservedDestinationEntry.bySeconds<=leg.paid.atSeconds);
 const {analyzeRun}=require('./playtest-sailor-report.cjs');
 const {traderPortWindows,...oldShape}=r;
 assert.deepEqual(analyzeRun(r),analyzeRun(oldShape));
});

test('a later outside observation does not erase the genuine same-berth receipt',async()=>{
 const b=loadTraderFixture({afterOneMinute:true,leaveAfterVerifiedPayment:true});
 const r=await playOne(b.browser,'qa.html','trader',1763,{minutes:2,rate:8},b.helpers);
 assert(r.completed,JSON.stringify(r.terminal));
 const paid=r.samples.flatMap(s=>s.events).filter(e=>e.kind==='delivery-completed');
 assert.equal(paid.length,1);
 assert.equal(r.samples.at(-1).place,'cloud-mirror');
 assert.equal(r.traderPortWindows.length,1);
 assert.equal(r.traderPortWindows[0].id,paid[0].id);
 assert.deepEqual(r.traderPortWindows[0].paid,{atSeconds:paid[0].atSeconds,amount:120});
});


test('the existing --report path publishes port receipts separately from the original JSON', {timeout:5000}, async()=>{
 const fs=require('node:fs');
 const {join}=require('node:path'), {compileFunction}=require('node:vm');
 const start=compileFunction(fs.readFileSync(join(__dirname,'playtest-sailor.cjs'),'utf8'),
   ['require','module','process','console']);
 for(const confirmed of [true,false]){
  const b=loadTraderFixture({afterOneMinute:true,leaveAfterVerifiedPayment:true,missingResult:!confirmed});
  const artifacts=new Map(), loaded={exports:{}};
  const silent={argv:['node','playtest-sailor.cjs','--game','qa.html','--role','trader','--seed','1763',
    '--minutes','2','--output','raw.json','--report','evidence.md']};
  await new Promise((resolve,reject)=>{
   const inject=name=>{
    if(name==='node:fs')return {
     statSync(file){assert.equal(file,'qa.html');return {isFile:()=>true};},
     writeFileSync(file,contents,opts){
      assert.deepEqual(opts,{flag:'wx'});
      artifacts.set(file,contents);
      if(file==='evidence.md')resolve();
     }
    };
    if(name==='./browser.cjs')return {launchBrowser:async()=>({...b.browser,close:async()=>{}})};
    if(name==='./game-ready.cjs')return b.helpers;
    return require(name);
   };
   inject.main=loaded;
   start(inject,loaded,silent,{error:message=>reject(Error(message))});
  });
  assert.deepEqual([...artifacts.keys()],['raw.json','evidence.md']);
  const run=JSON.parse(artifacts.get('raw.json')).runs[0], report=artifacts.get('evidence.md');
  assert.equal(run.completed,true);
  assert(!Object.hasOwn(run,'portPaymentEvidence'));
  assert(!Object.hasOwn(run,'receipts'));
  assert(report.includes('## 已核对的港务付款'));
  if(confirmed){
   const event=run.samples.flatMap(m=>m.events).find(e=>e.kind==='delivery-completed');
   assert.equal(run.samples.at(-1).place,'cloud-mirror');
   assert.equal(run.samples.at(-1).money-run.samples[0].money,112);
   assert(report.includes('| 1763 | '+event.id+' | home | 0 | cape | '+event.atSeconds+' | 120 |'));
  }else{
   assert(report.includes('| 1763 | 未证 | 未测 | 未测 | 未测 | 未测 | 未测 |'));
  }
 }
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

const {readSwimHud,readReboard,swimTowardHull,createRescueInput,simulateWindow,stepBudget}=require('./playtest-sailor.cjs');
test('real swimmer HUD and matching current rescue ID gate native climb visibility; stale phases cannot be observed',()=>{
 const oldWindow=global.window,oldDoc=global.document;
 const hull={x:11,z:14,area:0}, swimmer={x:12,z:10,id:'one',seconds:12,heading:0};
 const survival={phase:'overboard',rescueId:'one',swimmer};
 const hud={hidden:false,getClientRects:()=>[{}]},control={disabled:true,getClientRects:()=>[{}]};
 try{
  global.window={sailQA:{VoyageSurvival:survival,Boat:hull}};
  global.document={querySelector:id=>id==='#voyage-swim'?hud:control};
  assert.deepEqual(readSwimHud(),{id:'one',visible:true,climbEnabled:false,dx:-1,dz:4,heading:0,airSeconds:12});
  control.disabled=false;assert.equal(readSwimHud().climbEnabled,true);
  hud.hidden=true;assert.equal(readSwimHud(),null);hud.hidden=false;
  survival.rescueId='stale';assert.equal(readSwimHud(),null);
  survival.rescueId='one';survival.swimmer=null;survival.phase='aboard';hud.hidden=true;
  assert.deepEqual(readReboard(),{id:'one',phase:'aboard',swimmerId:null,swimHudVisible:false,sailArea:0});
 }finally{
  if(oldWindow===undefined)delete global.window;else global.window=oldWindow;
  if(oldDoc===undefined)delete global.document;else global.document=oldDoc;
 }
});
test('swimming vectors pick the normal WASD input in swimmer-relative coordinates, not boat heading or a wrong sign',()=>{
 const next=(dx,dz,heading=0,airSeconds=5)=>swimTowardHull({dx,dz,heading,airSeconds});
 assert.equal(next(0,4),'w');assert.equal(next(0,-4),'s');
 assert.equal(next(-4,0),'d');assert.equal(next(4,0),'a');
 assert.equal(next(4,0,Math.PI/2),'w');assert.equal(next(-4,0,Math.PI/2),'s');
 assert.equal(next(0,4,Math.PI/2),'d');assert.equal(next(0,-4,Math.PI/2),'a');
 assert.equal(next(0,.09),null);assert.equal(next(0,4,0,0),null);assert.equal(next(NaN,4),null);
});
function swimmerFixture({visible=true,enabled=false,outcome=null,activeId='same'}={}){
 const buttons=[],held=new Set(), tags=[], sim={simSeconds:182,sailedState:'overboard',place:'open-sea'};
 let next=0, attempts=0;
 const state={id:activeId,climbEnabled:enabled,dx:0,dz:2,heading:0,visible:true,airSeconds:14};
 const page={
  evaluate:async fn=>fn.name==='readSwimHud'?(visible?{...state}:null):outcome,
  keyboard:{down:async key=>{held.add(key);buttons.push(['down',key]);},up:async key=>{held.delete(key);buttons.push(['up',key]);}},
  locator:selector=>{
    assert.equal(selector,'#voyage-climb');
    return {first(){return this;},isVisible:async()=>visible,isEnabled:async()=>state.climbEnabled,click:async()=>{
     assert(state.climbEnabled);attempts++;buttons.push(['click','#voyage-climb']);
    }};
  }
 };
 const r={time:s=>s.simSeconds,add:(s,kind,fields)=>tags.push({atSeconds:s.simSeconds,kind,...fields})};
 const driver=createRescueInput();
 return {state,get attempts(){return attempts;},buttons,held,sim,tags,driver,
   act:()=>driver.act(page,sim,r,()=>String(++next)),release:()=>driver.release(page)};
}
test('cannot climb while disabled: use only correct existing swim keys and release if HUD disappears',async()=>{
 const b=swimmerFixture();
 await b.act();assert.deepEqual([...b.held],['w']);assert.equal(b.attempts,0);
 b.state.dx=4;b.state.dz=0;await b.act();
 assert.deepEqual(b.buttons,[['down','w'],['up','w'],['down','a']]);
 assert.equal(b.attempts,0);assert(!b.tags.some(e=>e.kind==='reboarded'));
 await b.release();assert.deepEqual([...b.held],[]);
 const hidden=swimmerFixture({visible:false,enabled:true});
 await hidden.act();assert.equal(hidden.attempts,0);assert.deepEqual(hidden.buttons,[]);
});
test('one same-ID native click only scores real aboard with the swim HUD gone; release keys and hold established sail state',async()=>{
 const b=swimmerFixture({outcome:{id:'same',phase:'aboard',swimmerId:null,swimHudVisible:false,sailArea:0}});
 assert.equal(await b.act(),'overboard');assert(b.held.has('w'));
 b.state.climbEnabled=true;
 assert.equal(await b.act(),'recovering-from-overboard');assert.deepEqual([...b.held],[]);
 assert.equal(b.attempts,1);
 const score=b.tags.find(x=>x.kind==='reboarded');
 assert.equal(score.id,'same');assert.equal(score.sailArea,0);
 assert.deepEqual(b.buttons,[['down','w'],['up','w'],['click','#voyage-climb']]);
 assert.equal(b.driver.settling(184.99),true);assert.equal(b.driver.settling(185),false);
 // A repeated speculative UI snapshot of this receipt cannot score again,
 // whether it is carried in the last complete minute or in the tail.
 b.sim.simSeconds=186;await b.act();
 assert.equal(b.attempts,1);assert.equal(b.tags.filter(x=>x.kind==='reboarded').length,1);
 assert.equal(b.tags.filter(x=>x.kind==='attempt-succeeded').length,1);
});
test('native but failed, wrong-ID or still-visible climb is never awarded as a rescue or repeatedly re-clicked',async()=>{
 const cases=[
  [{id:'same',phase:'overboard',swimmerId:'same',swimHudVisible:true},'attempt-failed'],
  [{id:'foreign',phase:'aboard',swimmerId:null,swimHudVisible:false},'attempt-unverified'],
  [{id:'same',phase:'aboard',swimmerId:null,swimHudVisible:true},'attempt-unverified']
 ];
 for(const [outcome,expected] of cases){
   const b=swimmerFixture({enabled:true,outcome});
   await b.act();await b.act();
   assert.equal(b.attempts,1);assert.deepEqual(b.tags.map(e=>e.kind),[expected]);
   assert(!b.driver.settling(182));assert.deepEqual([...b.held],[]);
 }
});
test('ordinary game stepping yields immediately on entering water and preserves the clock contract',async()=>{
 const prior=global.sailQA;
 let frames=0;
 const v={phase:'aboard'};
 global.sailQA={S:{simT:20},VoyageSurvival:v,runtimeHalted:false,advanceFrame(n){
   frames++;this.S.simT+=n;
   if(frames===2)v.phase='overboard';
 },render:()=>true};
 try{
   const page={evaluate:async(f,arg)=>f(arg)};
   const result=await simulateWindow(page,5);
   assert.equal(frames,2);assert.equal(result.simulated,.5);assert.equal(result.rendered,true);
   assert.equal(stepBudget('overboard',{fish:'off',sailedState:'overboard'},5),.22);
   assert.equal(stepBudget('sailing',{fish:'off',sailedState:'aboard'},5),5);
 }finally{if(prior===undefined)delete global.sailQA;else global.sailQA=prior;}
});

test('normal strategy rescues through original controls; later renderer stop preserves one rescue in the partial tail',async()=>{
 const fixture=browserFixture(),context=fixture.browser.newContext,G=fixture.G,held=new Set();
 let phase='aboard',fell=false,reboardedAt=null,eligible=false,halted=false,climbs=0;
 const presses=[],id='voyage-local-one';
 fixture.browser.newContext=async opts=>{
   const original=await context(opts),make=original.newPage;
   original.newPage=async()=>{
     const page=await make(),read=page.evaluate.bind(page),locate=page.locator.bind(page);
     page.keyboard.down=async k=>{held.add(k);presses.push(k);};
     page.keyboard.up=async k=>{held.delete(k);};
     page.locator=css=>{
       if(css!=='#voyage-climb')return locate(css);
       return {first(){return this;},isVisible:async()=>phase==='overboard',isEnabled:async()=>eligible,click:async()=>{
         assert(eligible&&phase==='overboard');climbs++;phase='aboard';reboardedAt=G.s;
       }};
     };
     page.evaluate=async(fn,arg)=>{
       if(fn.name==='readSwimHud'){assert.equal(phase,'overboard');return {id,climbEnabled:eligible,dx:0,dz:2,heading:0,airSeconds:10};}
       if(fn.name==='readReboard')return {id,phase,swimmerId:phase==='overboard'?id:null,swimHudVisible:phase==='overboard',sailArea:0};
       if(fn.name==='browserSnapshot')return {...await read(fn,arg),sailedState:phase,halted};
       if(fn.toString().includes('q.advanceFrame')){
         const prior=global.sailQA;
         global.sailQA={VoyageSurvival:{get phase(){return phase;}},S:{simT:G.base+G.s},
           get runtimeHalted(){return halted;},render:()=>true,advanceFrame(amount){
             G.s+=amount;this.S.simT=G.base+G.s;
             if(!fell&&G.s>=60.55){phase='overboard';fell=true;}
             if(phase==='overboard'&&held.has('w')&&G.s>=61.15)eligible=true;
             if(reboardedAt!==null&&G.s>=reboardedAt+1)halted=true;
           }};
         try{return fn(arg);}finally{if(prior===undefined)delete global.sailQA;else global.sailQA=prior;}
       }
       return read(fn,arg);
     };
     return page;
   };
   return original;
 };
 const run=await playOne(fixture.browser,'qa.html','wanderer',1763,{minutes:3,rate:8},fixture.helpers);
 assert.equal(run.terminal.kind,'runtime-halted');
 assert.equal(run.completed,false);assert.deepEqual(run.samples.map(m=>m.minute),[0,1]);
 assert.equal(climbs,1);assert.deepEqual(presses,['w']);assert.equal(held.size,0);
 const kinds=run.terminal.events.map(e=>e.kind);
 assert.equal(kinds.filter(x=>x==='reboarded').length,1);
 assert(!run.samples.some(m=>m.events.some(e=>e.kind==='reboarded')));
 assert.equal(run.terminal.events.find(e=>e.kind==='reboarded').sailArea,0);
 assert(!run.samples.concat(run.terminal).flatMap(m=>m.events).some(e=>e.kind==='shipwreck'));
});

function navigationUiFixture(witness=null,role='fisher',refusal=null) {
 const {strategy}=require('./playtest-sailor.cjs');
 const G={mode:'success',chart:false,mark:null,pilot:null,calls:[]};
 let toastNode={};
 const places=[{id:'home',name:'起航港',kind:'harbour'},
   {id:'flying-fish',name:'长屿海',kind:'sea'},{id:'star-tide',name:'星潮海',kind:'sea'}];
 const captain=strategy(role,8);
 const state=(simSeconds,fields={})=>({simSeconds,sailedState:'aboard',underway:true,place:'cape',
   harbour:'cape',fish:'off',pilot:G.pilot,grounding:false,anchor:false,journal:[],...fields});
 const record=recorder(state(0));
 const locator=(selector)=>({
   first(){return this;},locator,filter({has}){G.rowName=has;return this;},
   count:async()=>G.mode==='bad-row'?0:1,
   isVisible:async()=>selector==='#chart'?G.chart:selector!=='#port-office'&&!(selector==='#passage-start'&&G.mode==='missing-pilot-button'),
   isEnabled:async()=>selector!=='#passage-start'||G.mode!=='no-pilot-button'&&G.mode!=='active-without-button',
   async click(){
     G.calls.push(selector);
     if(selector==='#places button.place'&&G.mode!=='mark-failed')G.mark=places.find(p=>p.name===G.rowName)?.id;
     if(selector==='#places button.place'&&G.mode==='active-without-button')G.pilot='home';
     if(selector==='#passage-start'&&G.mode!=='start-rejected')G.pilot=G.mark;
     if(selector==='#passage-start'&&G.mode==='start-rejected'&&refusal&&!refusal.stale)toastNode={};
     if(selector==='#chart .panel-close')G.chart=false;
   },
   selectOption:async value=>G.calls.push(['pace',value]),
 });
 const page={
   locator,getByText:text=>text,
   keyboard:{async press(key){
     G.calls.push(key);
     if(key==='g'&&G.mode!=='chart-closed')G.chart=true;
   },async down(key){G.calls.push(['down',key]);},async up(key){G.calls.push(['up',key]);}},
   ...(witness||refusal?{async evaluateHandle(fn){
     if(refusal&&fn.toString().includes("'toast'")){
       refusal.readBefore=(refusal.readBefore??0)+1;
       return {remote:toastNode,async dispose(){refusal.disposed=(refusal.disposed??0)+1;}};
     }
     return {remote:{},async dispose(){if(witness)witness.disposed=(witness.disposed??0)+1;}};
   }}:{}),
   async evaluate(fn,arg){
     if(fn.name==='readSwimHud')return null;
     if(refusal&&fn.name==='readWaveRefusal'){
       assert.equal(G.chart,false,'the stock chart hides the toast while open');
       const note={firstChild:toastNode,innerText:refusal.text??'眼下有巨浪 · 请掌舵',
         checkVisibility:()=>!refusal.hidden,getBoundingClientRect:()=>({
           width:200,height:32,left:100,top:500,right:300,bottom:refusal.offscreen?730:532
         })};
       const oldDoc=global.document,oldWin=global.window;
       global.window={innerWidth:1280,innerHeight:720};
       global.document={hidden:Boolean(refusal.background),querySelector:()=>refusal.overlay?{}:null,
         getElementById:()=>note};
       try{return fn(arg.remote);}finally{global.document=oldDoc;global.window=oldWin;}
     }
     // Call the original collector's closures, not a duplicate route model.
     if(witness&&fn.name==='readBlockedChartNote'){
       assert.equal(G.chart,true,'read before the real chart closes');
       witness.reads=(witness.reads??0)+1;
       const hit={}, row={getAttribute:()=>witness.rowUnselected?'false':'true'};
       const note={innerText:witness.text??'风太轻，等帆吃风后再定航向。',textContent:'hidden text must not be copied',
         closest:()=>witness.inert?{}:null,checkVisibility:()=>!witness.noteHidden,contains:el=>el===hit};
       const chart={open:!witness.closed,contains:el=>el===row,querySelector:sel=>sel==='#passage-start'
         ? G.mode==='missing-pilot-button'?null:{matches:()=>!witness.buttonNowEnabled}
         : sel==='#chart-detail #pilot-note'?note:null};
       const width=1280, rect={left:10,right:witness.outOfFrame?width+1:180,top:30,bottom:44,width:170,height:14};
       const q={underway:true,runtimeHalted:false,VoyageSurvival:{phase:'aboard'},
         QS:new URLSearchParams(witness.query??'test=&voyage=free'),isVoyagePreview:()=>Boolean(witness.preview),
         PassagePilot:{target:witness.nowActive?{id:'home'}:null},
         Chart:{target:{id:witness.otherTarget?'cape':G.mark},lastPilot:witness.stale?arg.previousDraw.remote:{},rows:new Map([[G.mark,row]])}};
       const oldDoc=global.document, oldWin=global.window;
       global.window={sailQA:q,innerWidth:width,innerHeight:720};
       global.document={hidden:Boolean(witness.background),getElementById:()=>chart,
         createRange:()=>({selectNodeContents:node=>assert.equal(node,note),getClientRects:()=>witness.noTextRects?[]:[rect]}),
         elementFromPoint:(x)=>witness.covered&&x>100?{}:hit};
       try{return fn({...arg,previousDraw:arg.previousDraw.remote});}
       finally{global.document=oldDoc;global.window=oldWin;}
     }
     const previous=global.sailQA;
     global.sailQA={
       Chart:{places:G.mode==='missing'?[]:places,
         target:G.mark?{id:G.mark}:null},
       PassagePilot:{target:G.pilot?{id:G.pilot}:null},
     };
     G.calls.push(['read',arg]);
     try{return fn(arg);}finally{if(previous===undefined)delete global.sailQA;else global.sailQA=previous;}
   },
 };
 return {G,record,step:(at,fields)=>captain.act(page,state(at,fields),record),release:()=>captain.release(page)};
}

for(const [mode,reason,calls] of [
 ['chart-closed','chart-not-open',[['read','home'],'g']],
 ['bad-row','destination-not-selectable',[['read','home'],'g','#chart-coasts','#chart .panel-close']],
 ['no-pilot-button','pilot-control-unavailable',[['read','home'],'g','#chart-coasts','#places button.place',
   ['read','home'],['pace','8'],['read','home'],'#chart .panel-close']],
])test('automated return logs unverified UI: '+mode,async()=>{
 const {G,record,step}=navigationUiFixture(), at=5.995;
 G.mode=mode;
 assert.equal(await step(at),'sailing-manual');
 assert.deepEqual(G.calls,calls);
 assert.deepEqual(record.consume(),[{kind:'navigation-ui-unverified',atSeconds:at,targetId:'home',harbour:'cape',reason}]);
});

test('return UI observation leaves retry timing, attempt identity, and genuine Home pilot confirmation alone',async()=>{
 const {G,record,step}=navigationUiFixture();
 G.mode='chart-closed';
 await step(0);
 const before=G.calls.slice();
 G.mode='success';
 await step(99);
 assert(!G.calls.slice(before.length).some(call=>call==='g'));
 await step(100);
 assert.equal(G.pilot,'home');
 assert.deepEqual(record.consume(),[
   {kind:'navigation-ui-unverified',atSeconds:0,targetId:'home',harbour:'cape',reason:'chart-not-open'},
   {kind:'attempt-succeeded',atSeconds:100,action:'navigate',attemptId:'fisher-1',reason:null,targetId:'home'},
 ]);
 assert.equal(await step(200),'sailing');
 assert.deepEqual(record.consume(),[]);
});

test('explorer tries a different charted sea only after the chart actually suggests changing marks',async()=>{
 const blocked='眼下没法直穿过去，先开向开阔水面，或换个航标。';
 for(const [witness,next] of [
   [{text:blocked},'star-tide'],
   [{text:blocked,covered:true},'flying-fish'],
   [{text:'风太轻，等帆吃风后再定航向。'},'flying-fish'],
 ]){
   const {G,record,step}=navigationUiFixture(witness,'explorer');
   G.mode='no-pilot-button';await step(0);
   assert.equal(G.mark,'flying-fish');assert.equal(G.pilot,null);
   assert(!G.calls.includes('#passage-start'));
   assert.deepEqual(record.consume().map(e=>[e.kind,e.targetId]),[['navigation-ui-unverified','flying-fish']]);
   G.mode='success';await step(99);assert.equal(G.pilot,null);
   await step(100);assert.equal(G.pilot,next);
   assert.deepEqual(record.consume().map(e=>[e.kind,e.targetId]),[['attempt-succeeded',next]]);
 }
});

test('genuine attempted failures and pre-act navigation guards are not relabeled',async()=>{
 for(const [mode,expected] of [['mark-failed','destination-did-not-mark'],['start-rejected','pilot-unavailable-or-rejected']]){
   const {G,record,step}=navigationUiFixture();
   G.mode=mode;
   await step(0);
   assert.deepEqual(record.consume(),[
     {kind:'attempt-failed',atSeconds:0,action:'navigate',attemptId:'fisher-1',reason:expected,targetId:'home'},
   ]);
 }
 const {G,record,step}=navigationUiFixture();
 await step(0,{grounding:true});
 await step(1,{anchor:true});
 await step(2,{pilot:'home'});
 assert.deepEqual(G.calls,[]);assert.deepEqual(record.consume(),[]);
 G.mode='missing';
 await step(3);
 assert.deepEqual(G.calls,[['read','home']]);
 assert.deepEqual(record.consume(),[],'absent chart data never entered the UI flow');
 G.mode='active-without-button';
 await step(103);
 assert.equal(G.pilot,'home');
 assert.deepEqual(record.consume(),[],'actually active is not UI blocked even if button never clicked');
});

test('explorer witnesses only a fresh visible wave refusal from the original attempted pilot button',async()=>{
 const cue='巨浪 158° · 约 14 秒 · 收帆迎浪';
 for(const [refusal,fields,mode,witnessed,role] of [
   [{},{hudRiskNotice:cue},'start-rejected',true,'explorer'],
   [{stale:true},{hudRiskNotice:cue},'start-rejected',false,'explorer'],
   [{hidden:true},{hudRiskNotice:cue},'start-rejected',false,'explorer'],
   [{offscreen:true},{hudRiskNotice:cue},'start-rejected',false,'explorer'],
   [{overlay:true},{hudRiskNotice:cue},'start-rejected',false,'explorer'],
   [{background:true},{hudRiskNotice:cue},'start-rejected',false,'explorer'],
   [{text:'眼下找不到安全航线'},{hudRiskNotice:cue},'start-rejected',false,'explorer'],
   [{},{hudRiskNotice:'船舱进水 29% · 正在排出'},'start-rejected',false,'explorer'],
   [{},{hudRiskNotice:cue},'success',false,'explorer'],
   [{},{hudRiskNotice:cue},'no-pilot-button',false,'explorer'],
   [{},{hudRiskNotice:cue},'start-rejected',false,'fisher']
 ]){
   const {G,record,step}=navigationUiFixture(null,role,refusal);
   G.mode=mode;
   await step(8304.02,fields);
   const control=navigationUiFixture(null,role,{});
   control.G.mode=mode;
   await control.step(8304.02);
   const controls=calls=>calls.filter(call=>!Array.isArray(call)||call[0]!=='read');
   assert.deepEqual(controls(G.calls),controls(control.G.calls),'observation does not add or reorder controls');
   const rows=record.consume();
   assert.equal(rows.length,1);
   assert.equal(rows[0].kind,mode==='start-rejected'?'attempt-failed':mode==='success'?'attempt-succeeded':'navigation-ui-unverified');
   if(mode==='start-rejected')assert.equal(rows[0].reason,'pilot-unavailable-or-rejected');
   assert.deepEqual(rows[0].pilotWaveRefusal,witnessed?{source:'visible-pilot-refusal',text:'眼下有巨浪 · 请掌舵'}:undefined);
   assert.equal(G.calls.filter(x=>x==='#passage-start').length,mode==='no-pilot-button'?0:1);
   assert.equal(refusal.disposed??0,refusal.readBefore??0);
   if(!fields.hudRiskNotice.startsWith('巨浪 ')||role!=='explorer')assert.equal(refusal.readBefore,undefined);
 }
});

test('real blocked route snapshot adds only bounded visible chart text to the generic unverified event',async()=>{
 const sentence='风太轻，等帆吃风后再定航向。';
 for(const [mode,witness,expected] of [
   ['no-pilot-button',{},sentence],
   ['missing-pilot-button',{text:'🌊'.repeat(200)},'🌊'.repeat(180)],
 ]){
   const {G,record,step}=navigationUiFixture(witness);
   G.mode=mode;
   assert.equal(await step(0),'sailing-manual');
   assert.deepEqual(record.consume(),[{kind:'navigation-ui-unverified',atSeconds:0,targetId:'home',harbour:'cape',
     reason:'pilot-control-unavailable',chartNotice:{source:'visible-pilot-note',text:expected}}]);
   assert.equal(witness.reads,1);
   assert.equal(witness.disposed,1);
   assert(!G.calls.includes('#passage-start'));
   assert.equal(G.chart,false);
 }
});

test('chart witness refuses stale, nonvisible, mismatched, non-Free and actually enabled or active cases',async()=>{
 for(const opts of [
   {stale:true},{noteHidden:true},{closed:true},{background:true},{inert:true},{outOfFrame:true},
   {covered:true},{noTextRects:true},{otherTarget:true},{rowUnselected:true},{preview:true},
   {query:'test=&voyage=hc'},{query:'voyage=free'},{query:'test=&voyage=free&scene=rose-swell'},
   {buttonNowEnabled:true},{nowActive:true},{text:'   '},
 ]){
   const {G,record,step}=navigationUiFixture(opts);
   G.mode='no-pilot-button';
   await step(0);
   assert.deepEqual(record.consume(),[{kind:'navigation-ui-unverified',atSeconds:0,targetId:'home',
     harbour:'cape',reason:'pilot-control-unavailable'}],JSON.stringify(opts));
   assert.equal(opts.disposed,1);
 }
 const witness={};
 const {G,record,step}=navigationUiFixture(witness);
 G.mode='active-without-button';
 await step(0);
 assert.deepEqual(record.consume(),[]);
 assert.equal(witness.reads,undefined);
 assert.equal(witness.disposed,1);
});

test('unverified starter UI diagnostic is absent from gameplay scoring and printed report',()=>{
 const {analyzeRound,renderReport}=require('./playtest-sailor-report.cjs');
 const open={simSeconds:0,place:'cape',target:{id:'home',distanceM:2400},x:10,z:20,sailedM:0,
   money:71,sailedState:'aboard',anchor:false,grounding:false,journal:[],choices:[]};
 const model=(extra,chartNotice)=>{
   const r=recorder(open);
   const samples=Array.from({length:5},(_,minute)=>{
     const s={...open,simSeconds:60*minute};
     if(minute&&extra)r.add(s,'navigation-ui-unverified',{targetId:'home',harbour:'cape',
       reason:'pilot-control-unavailable',...(chartNotice?{chartNotice}:{})});
     return minuteSample(s,'sailing-manual',r,minute,{frameStalled:false});
   });
   return {personality:'fisher',seed:317,targetMinutes:4,completed:true,samples,
     terminal:{kind:'completed',atSeconds:240,events:[],pageErrors:[]}};
 };
 const plain=analyzeRound([model(false)],[]), noted=analyzeRound([model(true)],[]);
 const detailed=analyzeRound([model(true,{source:'visible-pilot-note',text:'读到一行，但不能作因果判断。'})],[]);
 assert.deepEqual(noted,plain);
 assert.deepEqual(detailed,plain);
 assert.equal(renderReport(noted),renderReport(plain));
 assert.equal(renderReport(detailed),renderReport(plain));
});

test('lens evidence is opt-in, separate from the original export/score and distinguishes missing probes',async()=>{
 const fs=require('node:fs'), {join}=require('node:path'), {compileFunction}=require('node:vm');
 const code=fs.readFileSync(join(__dirname,'playtest-sailor.cjs'),'utf8');
 const start=compileFunction(code.replace('if(require.main===module)main(','if(require.main===module)return main('),
   ['require','module','process','console']);
 const subject={title:'fixture-only title',encounter:'passing-whale'}, photos=[];
 const phases=[{missingAlbum:true},{},{subject,disabled:true},{subject},{subject,save:true}];
 async function launch(args,{minutes=12}={}){
   const b=browserFixture(), original=b.browser.newContext, calls=b.calls, writes=new Map();
   let look=-1;
   photos.length=0;
   b.browser.newContext=async o=>{
     const context=await original(o), makePage=context.newPage, connect=context.newCDPSession;
     context.newCDPSession=async page=>{const session=await connect(page), send=session.send;session.send=async key=>{
       calls.push(['cdp',key]);return send(key);
     };return session;};
     context.newPage=async()=>{
       const p=await makePage(), locate=p.locator, evaluate=p.evaluate, press=p.keyboard.press;
       p.keyboard.press=async key=>{if(key==='p')look++;return press(key);};
       p.locator=selector=>{
         if(!['#nature-camera','#nature-shutter','#nature-stow'].includes(selector))return locate(selector);
         return {first(){return this;},isVisible:async()=>true,isEnabled:async()=>selector!=='#nature-shutter'||!phases[look]?.disabled,
           click:async()=>{
             calls.push(['click',selector]);
             if(selector==='#nature-shutter'&&phases[look]?.save)photos.unshift({id:'album-fixture-only',title:'Saved original bird'});
           }};
       };
       p.evaluate=async (f,...arg)=>{
         const js=f.toString(), stage=js.includes('Naturalist.subject')?'lens':js.includes('journal.photos')?'album':f.name||'other';
         calls.push(['evaluate',stage]);
         if(!['lens','album'].includes(stage))return evaluate(f,...arg);
         const old=global.sailQA;
         global.sailQA={Naturalist:{active:true,subject:()=>phases[look]?.subject??null},
           Ledger:{state:{journal:{photos:phases[look]?.missingAlbum?null:photos}}}};
         try{return f(...arg);} finally {if(old===undefined)delete global.sailQA;else global.sailQA=old;}
       };
       return p;
     };
     return context;
   };
   const module={exports:{}}, messages=[];
   const runtime={argv:['node','sailor','--game','qa.html','--role','wanderer','--seed','317','--minutes',String(minutes),
      '--output','raw.json','--report','public.md',...args],stdout:{write:x=>messages.push(x)}};
   const inject=name=>{
     if(name==='node:perf_hooks')return {performance:{now:()=>0}};
     if(name==='node:fs')return {statSync:()=>({isFile:()=>true}),existsSync:f=>writes.has(f),
       writeFileSync(file,data,opts){assert(!writes.has(file));writes.set(file,{data,opts});}};
     if(name==='./browser.cjs')return {launchBrowser:async()=>({...b.browser,close:async()=>{}})};
     if(name==='./game-ready.cjs')return b.helpers;
     return require(name);
   };
   inject.main=module;
   await start(inject,module,runtime,{log:x=>messages.push(x),error:x=>{throw Error(x);}});
   return {calls,writes,messages};
 }
 const stock=await launch([]), sampled=await launch(['--look-evidence','private.json']);
 assert.deepEqual([...stock.writes.keys()],['raw.json','public.md']);
 assert.deepEqual([...sampled.writes.keys()],['raw.json','public.md','private.json']);
 assert.deepEqual(stock.calls,sampled.calls);
 assert.deepEqual(stock.messages,sampled.messages);
 for(const f of stock.writes.keys())assert.deepEqual(stock.writes.get(f),sampled.writes.get(f));
 const trace=sampled.writes.get('private.json');
 assert.deepEqual(trace.opts,{flag:'wx',mode:0o600});
 const parsed=JSON.parse(trace.data);
 assert.equal(parsed.completedRun,true);
 assert.deepEqual(parsed.observations.map(r=>[r.outcome,r.encounterId]),[
   ['unknown',null],['no-framed-subject',null],['shutter-not-dispatched','passing-whale'],
   ['shutter-no-receipt','passing-whale'],['album-saved','passing-whale']
 ]);
 assert.doesNotMatch(trace.data,/fixture-only title|album-fixture-only|Saved original bird/);
 const empty=await launch(['--look-evidence','private.json'],{minutes:1});
 assert.equal(JSON.parse(empty.writes.get('private.json').data).observations,null);
});

const {browserSnapshot:hudBrowserSnapshot}=require('./playtest-sailor.cjs');
const {runInNewContext}=require('node:vm');
const waterNotice='船舱进水 93% · 仍在上涨，进港修船';

function hudNoticeState(simSeconds,{text=null,visible=true,onScreen=true,hidden=false,phase='aboard',place='cape',ship='sloop',
 waveX,markVisible=true,overlay=false,observation,chartTarget=null,pilotTarget=null,boat={}}={}){
 const root={hasAttribute:()=>true};
 const rect={left:onScreen?3:901,right:onScreen?300:1198,top:4,bottom:30,width:297,height:26};
 const node=text===null?null:{hidden:false,innerText:text,checkVisibility:options=>{
   assert(options.opacityProperty&&options.visibilityProperty);return visible;
 },getClientRects:()=>[rect]};
 const window={innerWidth:800,innerHeight:600,sailQA:{
   Boat:{...boat,ship:{id:ship},u:1,v:0},Chart:{target:chartTarget,pilotage(){throw Error('An observation must not recompute the route');}},
   Weather:{absX:()=>0,absZ:()=>0},VoyageSurvival:{
     phase,pending:phase==='wrecked'?{id:'wreck-actual',reason:'船舱进水，船只沉没'}:null
   },Ledger:{state:{coins:120}},Anchorage:{},Fishing:{phase:'off',takeCue:()=>null},Globe:{dx:x=>x},SeaRegions:{},
   S:{simT:simSeconds},PassagePilot:{target:pilotTarget},harbourAt:()=>({id:place}),VoyageLog:{pending:[]}
 }};
 const elements={'voyage-danger':node,
   'wave-mark':waveX===undefined?null:{checkVisibility:()=>markVisible,getBoundingClientRect:()=>({
     left:293+waveX,right:307+waveX,top:5,bottom:15,width:14,height:10
   })},
   'compass-tape':{getBoundingClientRect:()=>({left:200,right:400,top:5,bottom:35})}};
 const document={hidden,documentElement:root,getElementById:id=>elements[id],querySelectorAll:()=>[],
   querySelector:()=>overlay?{}:null};
 return runInNewContext('('+hudBrowserSnapshot.toString()+')(observation)',{window,document,observation});
}

test('the stock target stays unchanged, the private observation distinguishes a pin from a live pilot',()=>{
 const chartTarget={id:'home',x:3,z:4};
 const boat={tw:[1,2],apparent:[-.5,1.2],area:.4,sheet:.24,heading:.8,yawRate:NaN,rudder:-.2,sailLoadRevision:27};
 const normal=hudNoticeState(20,{chartTarget,pilotTarget:chartTarget,boat});
 assert.equal(Object.hasOwn(normal,'helm'),false);
 const ask=(pilotTarget,helmAt)=>structuredClone(hudNoticeState(20,{
   chartTarget,boat,pilotTarget,observation:{checkpointHelm:true,helmAt}
 }));
 const active=ask(chartTarget,20), handedBack=ask(null,20);
 assert.deepEqual(active.target,{id:'home',distanceM:5});
 assert.deepEqual(handedBack.target,active.target);
 assert.equal(active.helm.pilotTargetId,'home');
 assert.equal(handedBack.helm.pilotTargetId,null);
 assert.equal(handedBack.helm.chartTargetId,'home');
 const differentPilot=ask({id:'cape',x:0,z:1},20);
 assert.equal(differentPilot.target.id,'cape');
 assert.equal(differentPilot.helm.chartTargetId,'home');
 assert.equal(differentPilot.helm.pilotTargetId,'cape');
 assert.equal(ask(null,21).helm.hull,null);
 assert.deepEqual(active.helm.hull,{
   trueWindToMps:{x:1,z:2},apparentWindToMps:{port:-.5,forward:1.2},
   headingRad:.8,yawRateRadPerSecond:null,sailArea:.4,sheetRad:.24,rudderRad:-.2
 });
});


test('the current recorder quotes the last actually visible own-ship HUD notice strictly before a wreck',()=>{
 const opening=hudNoticeState(0), before=hudNoticeState(12,{text:waterNotice}), wreck=hudNoticeState(16,{phase:'wrecked'});
 assert.equal(before.hudRiskNotice,waterNotice);
 const observed=(prev,ending=wreck,{after,unrelated=false}={})=>{
   const r=recorder(opening);
   for(const state of prev)r.observe(state);
   if(unrelated)r.add(before,'attempt-failed',{action:'anchor',attemptId:'not-a-hud-notice',reason:waterNotice});
   r.observe(ending);if(after)r.observe(after);
   return r.consume().find(e=>e.kind==='shipwreck');
 };
 const positive=observed([before]);
 assert.deepEqual(positive.priorHudNotice,{source:'visible-voyage-danger',atSeconds:12,text:waterNotice});
 assert.equal(positive.warningId,null,'the original causal match is not relaxed');
 for(const [why,prev,end,options] of [
   ['hidden CSS',[hudNoticeState(12,{text:waterNotice,visible:false})]],
   ['not in viewport',[hudNoticeState(12,{text:waterNotice,onScreen:false})]],
   ['hidden document',[hudNoticeState(12,{text:waterNotice,hidden:true})]],
   ['no previous HUD',[]],
   ['same text only in another action',[],wreck,{unrelated:true}],
   ['same text only in terminal snapshot',[],hudNoticeState(16,{phase:'wrecked',text:waterNotice})],
   ['showed then stopped',[before,hudNoticeState(14)]],
   ['another ship',[hudNoticeState(12,{text:waterNotice,ship:'junk'})]],
   ['another water context',[hudNoticeState(12,{text:waterNotice,place:'home'})]],
   ['same-time notice',[hudNoticeState(16,{text:waterNotice})]],
   ['future notice',[hudNoticeState(17,{text:waterNotice})]],
   ['post-wreck notice',[],wreck,{after:hudNoticeState(17,{phase:'wrecked',text:waterNotice})}]
 ]){
   assert.equal(Object.hasOwn(observed(prev,end,options),'priorHudNotice'),false,why);
 }
});

test('the orange wave marker only orders a turn within the visible compass tape',()=>{
 const text='巨浪 024° · 约 3 秒 · 收帆迎浪';
 for(const [opts,cue,turn] of [
   [{waveX:45},true,'d'],[{waveX:-45},true,'a'],[{waveX:8},true,null],
   [{},true,null],[{waveX:204},true,null],[{waveX:45,markVisible:false},true,null],
   [{onScreen:false},false,null],[{hidden:true},false,null],[{overlay:true},false,null]
 ]){
   const view=hudNoticeState(12,{text,...opts});
   assert.equal(Boolean(view.waveCue),cue);
   assert.equal(view.waveTurn,turn);
 }
});

test('an explorer lowers sail and corrects only a visible live wave; same tick is not sent twice',async()=>{
 const before=navigationUiFixture(null,'explorer'), actual=navigationUiFixture(null,'explorer');
 const text='巨浪 024° · 约 3 秒 · 收帆迎浪';
 const at=(time,turn,fields={})=>actual.step(time,{harbour:null,place:'flying-fish',hudRiskNotice:text,
   dangerText:text,waveCue:true,waveTurn:turn,...fields});
 await at(20,null);
 await at(20,null);
 await at(20.5,'d');
 await at(20.5,'d');
 await at(21,'a'); // The mark crossed the bow; release D but don't countersteer.
 await at(21.5,null);
 await at(21.75,'d');
 assert.deepEqual(actual.G.calls,[['down','s'],['down','d'],['up','d']]);
 const inputs=actual.record.consume();
 assert.deepEqual(inputs.map(e=>[e.kind,e.keys]),[['wave-helm-input',['s']],['wave-helm-input',['d']]]);
 await actual.step(22,{harbour:null});
 await before.step(22,{harbour:null});
 assert.deepEqual(actual.G.calls.slice(3),[['up','s'],...before.G.calls],
   'after releasing sail, the calm queue is exactly the original buttons');
 const normal=actual.record.consume();
 assert.deepEqual(normal,before.record.consume(),'the wave inputs do not advance the attempt counter');
 const {analyzeRound}=require('./playtest-sailor-report.cjs');
 const run=events=>analyzeRound([{personality:'explorer',seed:801,targetMinutes:180,completed:false,
   samples:[{minute:0,activity:'sailing',place:'flying-fish',speedMps:1,money:120,events:[],pageErrors:[]}],
   terminal:{kind:'shipwreck',place:'flying-fish',atSeconds:29,events,pageErrors:[]}}]);
 // The report retains original terminal rows verbatim beside computed results.
 const scores=({runs,...round})=>({...round,runs:runs.map(({terminal,...computed})=>computed)});
 assert.deepEqual(scores(run([...inputs,...normal])),scores(run(normal)),
   'real input receipts are not successful manoeuvres or qualified warnings');
 const reset=navigationUiFixture(null,'explorer');
 const open={harbour:null,dangerText:text,waveCue:true};
 await reset.step(10,{...open,waveTurn:'d'});
 await reset.step(10.5,{...open,waveTurn:null}); // Missing mark, same still-published cue.
 await reset.step(11,{...open,waveTurn:'a'});
 assert.deepEqual(reset.G.calls,[['down','s'],['down','d'],['up','d']]);
 await reset.step(11.5,{harbour:null,pilot:'flying-fish'}); // Genuine gap without a new navigation request.
 await reset.step(12,{...open,waveTurn:'a'});
 assert.deepEqual(reset.G.calls.slice(3),[['up','s'],['down','s'],['down','a']]);
});

test('a lost helm or state ends wave keys before any rescue input, without grabbing active pilot',async()=>{
 const probe=navigationUiFixture(null,'explorer');
 const visible={harbour:null,dangerText:'巨浪 024° · 约 3 秒 · 收帆迎浪',waveCue:true,waveTurn:'d'};
 await probe.step(4,{...visible,pilot:'star-tide'});
 assert.deepEqual(probe.G.calls,[]);
 await probe.step(5,visible);
 await probe.step(5.5,{...visible,sailedState:'overboard'});
 await probe.release();
 assert.deepEqual(probe.G.calls,[['down','s'],['down','d'],['up','d'],['up','s']]);
 for(const extra of [{paused:true},{anchor:true},{grounding:true},{fish:'wait'},{halted:true}]){
   const b=navigationUiFixture(null,'explorer');
   await b.step(4,{...visible,...extra});
   assert(!b.G.calls.some(([method])=>method==='down'));
 }
});

test('the existing frame loop exits on the first published wave only when the explorer is watching',async()=>{
 const {runInNewContext:run}=require('node:vm');
 const sample=async (noticeWave,hidden)=>{
   const view={hidden:true,textContent:'巨浪 024° · 约 3 秒 · 收帆迎浪'}, amounts=[];
   const sailQA={S:{simT:0},VoyageSurvival:{phase:'aboard'},runtimeHalted:false,advanceFrame(n){
     amounts.push(n);this.S.simT+=n;
     if(this.S.simT>=.75)view.hidden=hidden;
   },render:()=>true};
   const document={getElementById:id=>id==='voyage-danger'?view:null};
   const page={evaluate:(fn,args)=>run('('+fn.toString()+')(args)',{args,document,sailQA})};
   return {amounts,...await simulateWindow(page,5,noticeWave)};
 };
 const early=await sample(true,false);
 assert.equal(early.simulated,.75);assert.equal(early.rendered,true);
 assert.deepEqual(early.amounts,[.25,.25,.25]);
 const normal=await sample(false,false);
 assert.equal(normal.simulated,5);assert.equal(normal.amounts.length,20);
 assert.deepEqual(await sample(true,true),normal,'stale hidden text does not shorten a normal window');
});

test('the report prints prior HUD context separately and only from a qualifying shipwreck record',()=>{
 const {analyzeRound,renderReport}=require('./playtest-sailor-report.cjs');
 const r=recorder(hudNoticeState(0));r.observe(hudNoticeState(12,{text:waterNotice}));r.observe(hudNoticeState(16,{phase:'wrecked'}));
 const emitted=r.consume(), wreck=emitted.find(e=>e.kind==='shipwreck');
 const capture=events=>analyzeRound([{personality:'explorer',seed:154,targetMinutes:1,completed:false,
   samples:[{minute:0,activity:'sailing',place:'cape',speedMps:1,money:120,events:[],pageErrors:[]}],
   terminal:{kind:'shipwreck',place:'cape',atSeconds:16,events,pageErrors:[]}}]);
 const plain=emitted.map(({priorHudNotice,...others})=>others), old=capture(plain), next=capture(emitted);
 const rendered=renderReport(next);
 assert.equal(next.runs[0].incidents[0].warning,null);
 assert.equal(next.runs[0].incidents[0].priorHudNotice.atSeconds,12);
 assert.deepEqual(next.gates,old.gates,'prior display is not warning success');
 assert.equal(rendered.replace('；上次采样可见风险提示（游戏第 12.00 秒，未作因果关联）：'+waterNotice,''),renderReport(old));
 const without=entry=>assert.doesNotMatch(renderReport(capture(entry)),/上次采样可见风险提示/);
 without(plain);
 without([...plain,{kind:'warning',id:'unrelated-terminal',atSeconds:13,playerVisible:true,reason:waterNotice}]);
 for(const altered of [
   {...wreck,priorHudNotice:{...wreck.priorHudNotice,atSeconds:16}}, // same timestamp
   {...wreck,priorHudNotice:{...wreck.priorHudNotice,atSeconds:17}}, // future timestamp
   {...wreck,priorHudNotice:{...wreck.priorHudNotice,atSeconds:-1}},
   {...wreck,priorHudNotice:{...wreck.priorHudNotice,source:'another-ui-event'}},
   {...wreck,kind:'grounded'}
 ])without([altered]);
});

function checkpointFixture(t){
 const fs=require('node:fs'), {dirname,join}=require('node:path'), {tmpdir}=require('node:os');
 const {spawn}=require('node:child_process'), {once}=require('node:events');
 const dir=fs.mkdtempSync(join(tmpdir(),'sailor-checkpoint-fixture-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const src=join(__dirname,'playtest-sailor.cjs'), game=join(dir,'qa.html');
 fs.writeFileSync(game,'fixture');
 const childSource=[
   'const assert=require("node:assert/strict"), fs=require("node:fs");',
   'const [src,game,out,report,phase,...args]=process.argv.slice(1);',
   'const b=('+browserFixture.toString()+')();',
   'const load=require("node:module").createRequire(src);',
   'const original=b.browser.newContext;',
   'b.browser.newContext=async o=>{ const c=await original(o), cdp=c.newCDPSession, makePage=c.newPage;',
   'c.newPage=async()=>{const page=await makePage(), evaluate=page.evaluate;',
   'page.evaluate=async (f,arg)=>{b.calls.push(["evaluate",f.name||f.toString().includes("q.advanceFrame")&&"advanceFrame"||"other"]);return evaluate(f,arg);};',
   'return page; }; c.newCDPSession=async page=>{',
   'const session=await cdp(page), send=session.send; let samples=0;',
   'session.send=async key=>{ if(key==="Performance.getMetrics"&&++samples===3&&phase==="interrupt"){',
   'process.send("before-minute-2"); setInterval(()=>{},1000); await new Promise(()=>{}); } return send(key); };',
   'return session; }; return c; };',
   'const main={exports:{}}; let writes=0, openedBrowser=false;',
   'const inject=name=>{ if(name==="node:perf_hooks")return {performance:{now:()=>0}};',
   'if(name==="node:fs"&&phase==="full-disk")return {...fs,appendFileSync(...args){',
   'if(++writes===3){throw Error("fixture disk full");}return fs.appendFileSync(...args);}};',
   'if(name==="./browser.cjs")return {launchBrowser:async()=>{openedBrowser=true;return {...b.browser,close:async()=>{}};}};',
   'if(name==="./game-ready.cjs")return b.helpers;return load(name); }; inject.main=main;',
   'const silent={argv:["node",src,"--game",game,"--output",out,"--report",report,"--role","wanderer","--seed","801","--minutes","2",...args]};',
   'const code=fs.readFileSync(src,"utf8").replace("if(require.main===module)main(","if(require.main===module)return main(");',
   'const start=require("node:vm").compileFunction(code,["require","module","process","console"]);',
   'start(inject,main,silent,console).then(()=>{process.send({calls:b.calls,openedBrowser,code:silent.exitCode??0});process.disconnect();});'
 ].join('\n');
 return {fs,dir,
   rows:file=>fs.readFileSync(file,'utf8').split('\n').slice(0,-1).map(line=>JSON.parse(line)),
   async launch(label,destination,phase='complete'){
     const output=join(dir,label+'.json'), report=join(dir,label+'.md');
     const args=destination?[ '--checkpoint', destination ]:[];
     const child=spawn(process.execPath,['-e',childSource,src,game,output,report,phase,...args],{cwd:dirname(src),stdio:['ignore','ignore','pipe','ipc']});
     t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');});
     let observed, stderr='';
     child.stderr.setEncoding('utf8').on('data',text=>{stderr+=text;});
     child.on('message',m=>{observed=m;if(m==='before-minute-2')child.kill('SIGKILL');});
     const [status,signal]=await once(child,'close');
     return {output,report,status,signal,observed,stderr};
   }};
}

test('checkpoint is private and matches the existing completed run without changing browser inputs or report', {timeout:5000}, async t=>{
 const h=checkpointFixture(t), path=require('node:path');
 const stock=await h.launch('stock'), file=path.join(h.dir,'checkpoint.ndjson');
 const recorded=await h.launch('recorded',file), rows=h.rows(file);
 assert.equal(stock.observed.code,0);assert.equal(recorded.observed.code,0);
 assert.deepEqual(recorded.observed.calls,stock.observed.calls);
 const read=p=>h.fs.readFileSync(p,'utf8');
 assert.equal(read(recorded.output),read(stock.output));
 assert.equal(read(recorded.report),read(stock.report));
 const [run]=JSON.parse(read(stock.output)).runs;
 assert.deepEqual(rows.map(x=>x.type),['plan','minute','minute','minute','terminal']);
 const minutes=rows.filter(x=>x.type==='minute');
 assert.deepEqual(minutes.map(x=>x.sample),run.samples);
 assert.deepEqual(minutes.map(m=>m.helm),[
   {chartTargetId:null,pilotTargetId:null,hull:null},
   {chartTargetId:'home',pilotTargetId:'home',hull:{sailArea:.5}},
   {chartTargetId:'home',pilotTargetId:null,hull:null}
 ]);
 assert.equal(Object.hasOwn(run.samples[1],'helm'),false);
 assert.deepEqual(rows.at(-1).terminal,run.terminal);
 if(process.platform!=='win32')assert.equal(h.fs.statSync(file).mode&0o777,0o600);
 const older=read(file), refused=await h.launch('refused',file);
 assert.equal(refused.observed.code,2);assert.equal(refused.observed.openedBrowser,false);
 assert.equal(read(file),older);
 const collision=await h.launch('same',path.join(h.dir,'same.json'));
 assert.equal(collision.observed.code,2);assert.equal(collision.observed.openedBrowser,false);
 assert.match(collision.stderr,/new, separate private file/);
 assert.equal(h.fs.existsSync(collision.output),false);
});

test('an interrupted checkpoint retains only observed minutes, with no terminal or acceptance report', {skip:process.platform==='win32',timeout:5000}, async t=>{
 const h=checkpointFixture(t), file=require('node:path').join(h.dir,'interrupted.ndjson');
 const result=await h.launch('interrupted',file,'interrupt');
 assert.equal(result.observed,'before-minute-2');assert.equal(result.signal,'SIGKILL');
 const rows=h.rows(file);
 assert.deepEqual(rows.map(x=>x.type),['plan','minute','minute']);
 assert.deepEqual(rows.slice(1).map(x=>[x.personality,x.seed,x.sample.minute,x.sample.simSeconds]),[
   ['wanderer',801,0,0],['wanderer',801,1,60]
 ]);
 assert.equal(h.fs.existsSync(result.output),false);
 assert.equal(h.fs.existsSync(result.report),false);
});

test('a failed checkpoint write warns once and does not become a game, report or scoring error', {timeout:5000}, async t=>{
 const h=checkpointFixture(t), file=require('node:path').join(h.dir,'full-disk.ndjson');
 const result=await h.launch('full-disk',file,'full-disk');
 assert.equal(result.observed.code,0);
 assert.equal((result.stderr.match(/checkpoint incomplete/g)||[]).length,1);
 assert.match(result.stderr,/fixture disk full/);
 assert.deepEqual(h.rows(file).map(x=>x.type),['plan','minute']);
 const [run]=JSON.parse(h.fs.readFileSync(result.output,'utf8')).runs;
 assert.deepEqual(run.samples.map(x=>x.minute),[0,1,2]);assert.equal(run.terminal.kind,'completed');
 assert(h.fs.existsSync(result.report));
});
