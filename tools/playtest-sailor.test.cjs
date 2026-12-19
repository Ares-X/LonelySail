'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {advanceWindow,addSpans,heapAfterGC,options,framePlan,reviewBudget,captureFrames,recorder,matchedFrameEvent,noteRender,voyageStop,chooseBaitPacks,restockBait,chartMoves,strategy,playOne,checkClockBoundary}=require('./playtest-sailor.cjs');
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
 const c=clock(),q={S:{t:1,simT:67},Ledger:{state:{navigation:{epoch:0}}},PassagePilot:{target:{id:'cape'}},VoyageSurvival:{phase:'aboard'},render:()=>true};
 let n=0,rates=[24,24,1,1,24];
 q.voyageRate=()=>rates[Math.min(n,rates.length-1)];
 q.advanceFrame=(dt)=>{q.S.t+=dt*q.voyageRate();q.S.simT+=dt*q.voyageRate();n++;};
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
 const q={S:{t:0,simT:0},Ledger:{state:{navigation:{epoch:0}}},PassagePilot:{target:null},VoyageSurvival:{phase:'aboard'},voyageRate:()=>1,render:()=>true,
   advanceFrame(dt){this.S.t+=dt/2;this.S.simT+=dt/2;}};
 global.window={sailQA:q};
 try{
   const c=clock(),w=advanceWindow({playerBudget:.1,seaBudget:.2,watch:false});addSpans(c,w.spans);
   assert.ok(c.player<=.1&&c.player>.09999);
   q.advanceFrame=()=>{q.S.t+=1;q.S.simT+=1;};assert.throws(()=>advanceWindow({playerBudget:.01,seaBudget:1,watch:false}),/beyond/);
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
    {kind:'purchase',atSeconds:381,baitId:'shrimp',stock:12}],errors:[{player:1,text:'bad'}]});
 const s=summarize(r);assert.equal(s.got,1);assert.equal(s.largestGap,301);
 assert.ok(s.findings.some(f=>f.kind==='bait-gap'));assert.equal(s.pageErrors,1);
 assert.ok(s.findings.some(f=>f.kind==='fisher-rate'));assert.equal(s.rate,2/3);
 assert.throws(()=>summarize({...r,schemaVersion:1}),/Old game-time/);
});
test('a warning must precede wreck by ≤20 player seconds with matching crest, not merely danger text',()=>{
 const s={simSeconds:210,place:'cape',ship:'a',fish:'off',journal:[],sailedState:'aboard',choices:[]},c=clock(),r=recorder(s,c);
 c.player=20;r.observe({...s,simSeconds:480,hudRiskNotice:'巨浪 168°',dangerText:'巨浪 168°',waveCue:true,crestId:'w'});
 for(let i=1;i<19;i++) {
   c.player=20+i;
   r.observe({...s,simSeconds:480+i,hudRiskNotice:'巨浪 · 约 '+(19-i)+' 秒',waveCue:true,crestNotice:true,crestId:'w'});
 }
 c.player=39;r.observe({...s,simSeconds:499,sailedState:'wrecked',casualtyId:'x',casualtyReason:'尾浪冲偏船尾 · 船身倾覆',lastHit:'w'});
 const events=r.consume();assert.equal(events.filter(e=>e.kind==='warning').length,1);assert.ok(!summarize(base({events})).findings.some(f=>f.kind==='shipwreck-without-matched-warning'));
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
 assert.ok(reviewBudget(p,0).limit>19);assert.equal(reviewBudget(p,19.94).limit,1/30);
 for(let i=0;i<8;i++)await captureFrames(page,p,19.94+i/30,10+i,true,'/example',true);
 assert.equal(shot.length,6);assert.deepEqual(p[0].frames.map(f=>f.sequence),[10,11,12,13,14,15]);
 const invalid=framePlan([{kind:'quiet',at:20,rank:2}]);
 await captureFrames(page,invalid,19.94,1,true,'/example',true);
 await captureFrames(page,invalid,19.96,3,true,'/example',true);
 assert.ok(invalid[0].invalid);assert.equal(invalid[0].frames.length,1);
});

test('single missed render recovers; three misses cannot become a completed voyage',()=>{
 const awake={sailedState:'aboard',halted:false};
 let misses=noteRender(0,false);
 assert.equal(voyageStop(awake,misses,0),null);assert.equal(noteRender(misses,true),0);
 misses=noteRender(noteRender(misses,false),false);
 const terminal=voyageStop(awake,misses,0);
 assert.equal(terminal,'render-unavailable');
 const s=summarize(base({terminal}));assert.equal(s.full,false);
 assert.ok(s.findings.some(f=>f.kind==='render-unavailable'));
});
test('a nearby same-class event cannot match six frames outside its time or a different destination',()=>{
 const [p]=framePlan([{kind:'destination-no-progress',at:20,key:'cape',rank:1}]);
 p.frames=Array.from({length:6},(_,i)=>({playerSeconds:19.835+i/30}));
 const observed={at:20.45,key:'cape',kind:p.kind};
 assert.equal(matchedFrameEvent(p,[observed]),null);
 assert.equal(matchedFrameEvent(p,[{...observed,at:19.95,key:'home'}]),null);
 assert.equal(matchedFrameEvent(p,[{...observed,at:19.95}]).at,19.95);
 assert.equal(framePlan([{kind:'quiet',at:20,rank:1}],20)[0].from,19.8);
});
test('confirmed dock choices between samples split otherwise quiet periods; stock without receipt ends dry spell',()=>{
 const events=[{kind:'fishing-supplies-needed',atSeconds:1},{kind:'bait-stock-restored',stock:24,atSeconds:230},
   {kind:'wish-observed',atSeconds:480},{kind:'delivery-completed',id:'order',atSeconds:730}];
 const timing={player:1000,sea:1500};
 const s=summarize(base({minutes:1000/60,timing,events}));
 assert.equal(s.largestGap,229);assert.equal(s.quietPeriods,0);
 assert.ok(summarize(base({minutes:1000/60,timing})).quietPeriods>0);
});

test('new tackle UI picks largest affordable 24/12/6; proof comes from debit, stock and receipt, not banner',async()=>{
 const timeout=()=>Object.assign(Error('not completed'),{name:'TimeoutError'});
 for(const [coins,expected,outcome] of [[100,4,'ok'],[29,2,'ok'],[10,1,'ok'],[8,0,'ok'],[40,4,'missing-receipt'],[40,4,'rejected']]){
   let berth=false, active=false, packs=1, bait='worm', clicks=0, status='';
   const a={coins,revision:24,fishMarket:{bait:{shrimp:0}},finance:{turn:9,entries:[]}};
   const q={FishMarket:{packSize:6},Fishing:{phase:'off',baitId:'shrimp',baits:[{id:'shrimp',name:'虾饵',method:'float',packPrice:9}]},
     Ledger:{loaded:true,state:a},PortOffice:{busy:false},harbourAt:()=>({id:'home'})};
   const node={getClientRects:()=>[{}],closest:()=>null,disabled:false};
   const desk={...node,querySelector(sel){
     if(sel.startsWith('[data-office'))return active?node:null;
     if(sel==='#market-selectedBait')return {...node,value:bait,options:[{value:'shrimp'},{value:'worm'}]};
     if(sel==='#market-bait-quantity')return {...node,value:String(packs),options:[1,2,4].map(value=>({value:String(value)}))};
     if(sel==='#market-buy-selectedBait')return {...node,disabled:a.coins<9*packs};
     throw Error('unexpected selector: '+sel);
   }};
   const doc={querySelector:k=>k.endsWith('#office-status')?{dataset:{error:outcome==='rejected'?'true':undefined},textContent:status}:berth?desk:null};
   const selectors=[];
   const page={locator(sel){return {first(){return this;},isVisible:async()=>true,isEnabled:async()=>true,
     async selectOption(val){selectors.push([sel,val]);if(sel.endsWith('quantity'))packs=Number(val);else bait=val;},
     async click(){if(sel==='#port-open')berth=true;else if(sel.endsWith('tackle"]'))active=true;else if(sel.endsWith('.panel-close'))berth=false;
       else {clicks++;if(outcome==='rejected')return;const amount=9*packs;
         a.coins-=amount;a.fishMarket.bait.shrimp+=6*packs;a.revision++;
         status='已补充 '+6*packs+' 份，随船现有 '+a.fishMarket.bait.shrimp+' 份。';
         if(outcome==='ok')a.finance.entries.unshift({turn:9,label:'购入虾饵',amount:-amount,balance:a.coins});
       }
     }};},
     async evaluate(fn,arg){return fn(arg);},
     async waitForFunction(fn,arg){if(!fn(arg))throw timeout();return {dispose:async()=>{}};}
   };
   global.window={sailQA:q};global.document=doc;
   try{
     const result=await restockBait(page,'home','shrimp');
     assert.deepEqual(selectors,expected>1?[['#port-office[open] #market-selectedBait','shrimp'],['#market-bait-quantity',String(expected)]]:[['#port-office[open] #market-selectedBait','shrimp']]);
     assert.equal(clicks,Number(expected>0));assert.equal(berth,false);
     if(outcome==='ok'&&expected)assert.deepEqual(result.purchase,{id:'shrimp',name:'虾饵',harbour:'home',amount:9*expected,stock:6*expected});
     else {assert.ok(result.reason);assert.equal(result.purchase,undefined);assert.equal(result.stock??null,outcome==='missing-receipt'?24:null);}
   } finally {delete global.window;delete global.document;}
 }
 assert.equal(chooseBaitPacks({harbour:'home',stock:0,id:'shrimp',selected:'shrimp',busy:false,
   pack:6,price:9,coins:100,revision:3,turn:2,choices:[1,2]}),2);
});

test('the fisher stocks at an actual berth on departure and does not stall or claim a rejected purchase',async()=>{
 const {sourceHost,memoryAccount}=require('./first-hour-economy.cjs');
 const e=await sourceHost(),home=e.HARBOURS.find(p=>p.id==='home'),cape=e.HARBOURS.find(p=>p.id==='cape');
 const {AccountSchema,Boat,FishMarket,Ledger,fishingBaits,harbourAt,harbourTrip}=e;
 const Fishing={phase:'off',baitId:'shrimp',baits:fishingBaits};
 const globals=['window','sailQA','document','localStorage','dispatchEvent'];
 const saved=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 const state=()=>Ledger.state, aboard=()=>state().fishMarket.bait.shrimp;
 const {packPrice:price}=Fishing.baits.find(b=>b.id==='shrimp');
 const q={FishMarket,Fishing,Ledger,harbourAt,PortOffice:{busy:false},Chart:{places:e.HARBOURS,rows:new Map()}};
 Object.assign(Boat,{ship:e.FLEET_SPECS[0]});
 global.sailQA=q;global.window={sailQA:q};
 try{
   for(const [name,start,coins,inPort,reject,packets] of [
     ['normal departure',6,120,true,false,4],['next smaller choice',6,price*2,true,false,2],
     ['one pack affordable',6,price,true,false,1],['enough in the box',12,120,true,false,0],
     ['not enough silver',6,price-1,true,false,0],['at sea',6,120,false,false,0],
     ['berth changed at submit',6,120,true,true,0]
   ]){
     const account=AccountSchema.fresh();account.coins=coins;account.fishMarket.bait.shrimp=start;
     Object.assign(Boat,{x:home.x,z:home.z+(inPort?0:12000)});
     memoryAccount(e,account);assert.equal(harbourAt()?.id,inPort?'home':undefined,name);
     let open=false,tackle=false,packs=1,clicks=0,counters=0,error=null,selected='shrimp';
     const shown={getClientRects:()=>[{}],closest:()=>null,disabled:false};
     const panel={...shown,querySelector(sel){
       if(sel.startsWith('[data-office'))return tackle?shown:null;
       if(sel==='#market-selectedBait')return {...shown,value:selected,options:[{value:'shrimp'}]};
       if(sel==='#market-bait-quantity')return {...shown,value:String(packs),options:[1,2,4].map(value=>({value}))};
       if(sel==='#market-buy-selectedBait')return {...shown,disabled:state().coins<price*packs};
       throw Error('unexpected selector: '+sel);
     }};
     global.document={documentElement:{dataset:{gameLanguage:'zh'}},querySelector(sel){
       return sel.endsWith('#office-status')?{dataset:{error:error?'true':undefined}}:open?panel:null;
     }};
     const keys=[],events=[];
     const page={keyboard:{async press(key){keys.push(key);}},locator(sel){return {
       first(){return this;}, async isEnabled(){return true;},async isVisible(){
         if(sel==='#chart')return false;
         if(sel==='#port-office'||sel.endsWith(' .panel-close'))return open;
         return Boolean(harbourAt());
       },
       async selectOption(val){if(sel.endsWith('quantity'))packs=Number(val);else selected=val;},
       async click(){
         if(sel==='#port-open'){counters++;open=true;return;}
         if(sel.endsWith('tackle"]')){tackle=true;return;}
         if(sel.endsWith(' .panel-close')){open=false;tackle=false;return;}
         assert.match(sel,/#market-buy-selectedBait$/);clicks++;
         const shopPort=harbourAt().id;
         if(reject)Boat.z+=12000;
         try {await FishMarket.buy(selected,shopPort,packs);}
         catch(e){error=e;}
         finally {if(reject)Boat.z-=12000;}
       }
     };},async evaluate(fn,arg){return fn(arg);},async waitForFunction(fn,arg){
       assert.ok(fn(arg));return {async dispose(){}};
     }};
     const snap=()=>{
       const port=harbourAt()?.id,trip=harbourTrip(state());
       return {simSeconds:0,sailedState:'aboard',underway:true,harbour:port??null,fish:'off',pilot:null,
         baitId:'shrimp',baitStock:aboard(),baitPack:FishMarket.packSize,baitVisit:port===trip.origin&&!trip.away?port+':'+trip.count:null};
     };
     const skipper=strategy('fisher',24),record={time:()=>0,add(_s,kind,entry){events.push({kind,...entry});}};
     const first=await skipper.act(page,snap(),record);
     assert.equal(first,packets?'resupplying':'drifting',name);
     assert.equal(open,false);
     assert.equal(aboard(),start+FishMarket.packSize*packets,name);
     assert.equal(state().coins,coins-price*packets,name);
     assert.equal(events.filter(e=>e.kind==='purchase').length,Number(Boolean(packets)),name);
     assert.equal(events.filter(e=>e.kind==='bait-stock-restored').length,0,name);
     if(packets)assert.deepEqual(state().finance.entries.map(e=>e.amount),[-price*packets]);
     else assert.deepEqual(state().finance.entries,[]);
     if(reject) assert.deepEqual({code:error.code,message:error.message},{code:'wrong-harbor',message:'Return to the original port.'});
     const once=clicks;
     await skipper.act(page,snap(),record);
     assert.equal(clicks,once,name+' must not repeat at the same berth; a rejection also uses the visit');
     assert.ok(keys.includes('g'),name+' must still pass control to navigation');
     if(!inPort||start>=12)assert.equal(counters,0);
     if(name==='normal departure'){
       // A genuinely new berth has a new ledger trip and may buy again.
       await Ledger.change(d=>{d.fishMarket.bait.shrimp=1;d.navigation.tradeTrip={origin:'cape',count:1,away:false};});
       Object.assign(Boat,{x:cape.x,z:cape.z});
       // The next exact port ID must be used in the original purchase transaction.
       selected='shrimp';error=null;
       assert.equal(snap().baitVisit,'cape:1'); // live port and ledger both agree
       assert.equal(await skipper.act(page,snap(),record),'resupplying');
       assert.equal(aboard(),25);
       assert.equal(state().coins,120-price*8);
       assert.equal(events.filter(e=>e.kind==='purchase').at(-1).harbour,'cape');
     }
   }
 }finally{
   globals.forEach((k,i)=>{if(saved[i])Object.defineProperty(globalThis,k,saved[i]);else delete globalThis[k];});
 }
});

test('a terminal wreck uses six actual pre-impact draws including the last frame, never post-wreck padding',async()=>{
 const kind='shipwreck-without-matched-warning',key='尾浪';
 const [p]=framePlan([{kind,key,at:20,rank:1}]);const files=new Map();
 const page={async screenshot({path}){files.set(path,step);}};
 assert.ok(reviewBudget([p],19.3).limit<=1/30+1e-6);
 let step=0;
 // Real observation comes a little earlier than the reference. Stop on that draw, with no later calls.
 for(;;step++){
   await captureFrames(page,[p],19.34+step/30,step,true,'/example',true);
   if(voyageStop({sailedState:step>=14?'wrecked':'aboard'},0,0))break;
 }
 const at=19.34+14/30;
 assert.ok(reviewBudget([p],at).active);assert.equal(files.size,6);
 assert.deepEqual(p.frames.map(f=>f.sequence),[9,10,11,12,13,14]);
 assert.deepEqual(p.frames.map(f=>files.get('/example/'+f.file)),[9,10,11,12,13,14]);
 assert.equal(matchedFrameEvent(p,[{kind,key,at}]).at,at);
 assert.equal(matchedFrameEvent(p,[{kind,key,at:at+.02}]),null);
 assert.equal(matchedFrameEvent(p,[{kind,key,at:at-.02}]),null);
 const [early]=framePlan([{kind,key,at:.06,rank:1}]);
 await captureFrames(page,[early],.02,1,true,'/example',true);
 await captureFrames(page,[early],.04,2,true,'/example',true);
 await captureFrames(page,[early],.06,3,true,'/example',true);
 assert.equal(matchedFrameEvent(early,[{kind,key,at:.06}]),null);
});

test('a crashed tab needs no key release and a failing context close must not erase the original crash',async()=>{
 const handlers={};let closes=0;
 const page={setDefaultTimeout(){},on(event,callback){handlers[event]=callback;},
    async goto(){handlers.crash();throw Error('Target crashed');}};
 const browser={async newContext(){return {newPage:async()=>page,async close(){closes++;throw Error('Context already gone');}};}};
 const run=await playOne(browser,'sail.html','trader',1763,{minutes:90});
 assert.equal(closes,1);assert.equal(run.terminal,'setup-failed');assert.equal(run.error,'Target crashed');
 assert.deepEqual(run.errors,[{player:0,text:'page crashed'}]);
 assert.deepEqual(run.cleanupErrors,['context close: Context already gone']);
 const md=report([summarize(run)],['browser close: disconnected']);
 assert.match(md,/Target crashed.*Context already gone/);assert.match(md,/browser close: disconnected/);
});

test('an applied delayed rescue save restores wave phase without altering elapsed physics or player time',()=>{
 const q={S:{t:11,simT:100},Ledger:{state:{navigation:{epoch:8,position:{waveTime:98,swimmer:{id:'rescue'}}}}},
   VoyageSurvival:{phase:'aboard',epoch:8},PassagePilot:{target:null},voyageRate:()=>1,
   advanceFrame(dt){this.S.t+=dt;this.S.simT+=dt;},render:()=>true};
 global.window={sailQA:q};
 try{
   const elapsed=clock(),w=advanceWindow({playerBudget:.12,seaBudget:.12,watch:false});
   addSpans(elapsed,w.spans);
   // Actual IndexedDB oncomplete runs between evaluations, after the skipper was already aboard.
   q.Ledger.state.navigation={epoch:9,position:{waveTime:100,swimmer:null}};
   q.VoyageSurvival.epoch=9;q.S.simT=q.Ledger.state.navigation.position.waveTime;
   const after={simSeconds:q.S.t,waveTime:q.S.simT,savedWaveTime:100,epoch:9,appliedEpoch:9};
   const restores=[];
   const observation=(before,s,dt)=>checkClockBoundary(before,s,dt,detail=>restores.push(detail));
   assert.throws(()=>observation(w.start,{...after,epoch:8,appliedEpoch:8},.12),/without an applied ledger position/);
   assert.throws(()=>observation(w.start,{...after,savedWaveTime:99},.12),/without an applied ledger position/);
   assert.throws(()=>observation(w.start,{...after,simSeconds:q.S.t+.25},.12),/outside measured substeps/);
   assert.throws(()=>observation(w.start,{...after,simSeconds:q.S.t-.25},.12),/outside measured substeps/);
   observation(w.start,after,.12);
   assert.equal(restores.length,1);assert.equal(restores[0].savedWaveTime,100);
   assert.ok(Math.abs(restores[0].adjustment+.12)<1e-8);
   assert.ok(Math.abs(elapsed.player-.12)<1e-8&&Math.abs(elapsed.sea-.12)<1e-8);
   q.advanceFrame=()=>{q.S.t-=.001;};
   assert.throws(()=>advanceWindow({playerBudget:.04,seaBudget:.04,watch:false}),/regressed/);
   q.advanceFrame=()=>{q.S.simT+=.02;};
   assert.throws(()=>advanceWindow({playerBudget:.04,seaBudget:.04,watch:false}),/Wave clock moved inside/);
 }finally{delete global.window;}
});

test('only a dry skipper with an explicit chart refusal tries the other berth once',async()=>{
 const grounded={sailedState:'aboard',underway:true,fish:'off',grounding:true};
 assert.equal(await strategy('fisher',24).act(null,grounded,{time:()=>31}),'grounded');
 const zh='眼下没法直穿过去，先开向开阔水面，或换个航标。',en='You can’t go straight through. Make for open water first, or pick another waypoint.';
 for(const [restock,note,canStart,expected] of [[true,zh,true,['cape','home']],[true,en,true,['cape','home']],
   [true,zh,false,['cape','home']],[true,'先开向开阔水面',true,['cape']],[true,'等风',true,['cape']],[false,zh,true,['cape']]]){
   const ports=['cape','home'].map((id,i)=>({id,name:['灯岬港','起航港'][i],kind:'harbour'}));
   const names=note===en?['Beacon Cape','Setsail Harbor']:ports.map(p=>p.name),moves=[],marked=[];let selected,active;
   const q={Chart:{places:ports,rows:new Map(ports.map((p,i)=>[p.id,{getClientRects:()=>[{}],querySelector:sel=>({textContent:sel==='.place-name'?names[i]:'55m'})}])),
     get target(){return {id:selected};}},courseTo:({id})=>({range:id==='cape'?55:95}),PassagePilot:{get target(){return active?{id:active}:null;}}};
   global.window={sailQA:q};global.sailQA=q;
   try{
     const page={keyboard:{press:async k=>assert.equal(k,'g')},getByText:(name,{exact})=>(assert.equal(exact,true),name),evaluate:async(fn,arg)=>fn(arg),locator(sel){let name;
       return {first(){return this;},filter({has}){name=has;return this;},count:async()=>Number(names.includes(name)),isVisible:async()=>true,
         isEnabled:async()=>sel!=='#passage-start'||selected==='home'&&canStart,innerText:async()=>note,selectOption:async()=>{},
         async click(){if(name)marked.push(selected=ports[names.indexOf(name)].id);else if(sel==='#passage-start')active=selected;}};}};
     for await(const move of chartMoves(page,'cape',24,restock))moves.push(move);
     assert.deepEqual(marked,expected);assert.deepEqual(moves.filter(move=>move.active).map(move=>move.targetId),canStart&&expected.includes('home')?['home']:[]);
   }finally{delete global.window;delete global.sailQA;}
 }
});
