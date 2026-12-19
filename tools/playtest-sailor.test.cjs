'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {advanceWindow,addSpans,heapAfterGC,options,recorder,stallWatch,recordKeys,captureFinding,matchesReview,frameFindings,accountFrame,voyageStop,chooseBaitPacks,confirmBaitRestock,chartMoves,strategy,playOne,checkClockBoundary}=require('./playtest-sailor.cjs');
const {ROW_VERSION,summarize,topFive,report}=require('./playtest-sailor-report.cjs');
const clock=()=>({player:0,sea:0,drawn:0,missedFrames:0,skips:0,frame:0,rates:[]});
const base=(changes={})=>({schemaVersion:ROW_VERSION,personality:'trader',seed:1763,minutes:90,terminal:'completed',
   timing:{player:5400,sea:7200,drawn:5400,missedFrames:0},samples:[{player:0,sea:0,choices:[]},{player:1800,sea:2500,choices:[],heap:100},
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
test('the sentinel reports once at 180 player seconds in a port shoal, not after 180 sea seconds or while merely at port',()=>{
 const c=clock(),watch=stallWatch();
 const s={underway:true,scenePresented:true,sailedState:'aboard',fish:'ready',x:0,z:0,place:'cape',harbour:'cape',grounding:true};
 const at=(sea,rate)=>{watch.before(s,s,c.player);const spans=[{sea,rate}];addSpans(c,spans);return watch.after(s,s,c,{spans,rendered:true});};
 assert.equal(at(180,24),null);assert.equal(at(172,1),null);
 const event=at(.5,1);assert.equal(event.seconds,180);assert.equal(at(13,1),null);
 const row=summarize(base({events:[{kind:'grounded',atSeconds:0},{kind:'stuck',atSeconds:180,...event}]}));
 assert.equal(row.stuck,1);assert.equal(topFive([row])[0].kind,'stuck');assert.match(report([row]),/\| 卡死 \| 水手/u);
});
test('a genuinely active berth, fishing, night, epoch, and missing draw each break the 180-second window',()=>{
 const s={underway:true,scenePresented:true,sailedState:'aboard',fish:'off',x:0,z:0,epoch:1,appliedEpoch:1,weatherTime:2};
 for(const pause of [{moored:true},{sleeping:true},{fish:'cast'},{fish:'wait'},{fish:'retrieve'},{fish:'bite'},{fish:'fight'},
     {epoch:2,appliedEpoch:2},{weatherTime:182},{badRender:true},{leftPatch:true}]){
   const c=clock(),watch=stallWatch(),updated={...s,...pause};
   const sample=(before,after,seconds,{rendered=true,leftPatch=false}={})=>{
     watch.before(before,after,c.player);const spans=[{sea:seconds,rate:1}];addSpans(c,spans);
     return watch.after(after,after,c,{spans,rendered,leftPatch});
   };
   assert.equal(sample(s,s,179),null);assert.equal(sample(s,updated,1,{rendered:!pause.badRender,leftPatch:pause.leftPatch}),null);
   assert.equal(sample(updated,s,179),null);assert.equal(sample(s,s,1).seconds,180);
 }
});
test('the actual substep path uses the world seam and catches an exit followed by return inside one observation',async()=>{
 const {Globe}=await import('../src/world/geography.js');const x=Globe.width/2-2,c=clock(),watch=stallWatch();
 let n=0,where=x;
 const s={underway:true,scenePresented:true,sailedState:'aboard',fish:'off',x,z:0};
 const q={S:{t:0,simT:0},Ledger:{state:{navigation:{epoch:0}}},PassagePilot:{target:null},VoyageSurvival:{phase:'aboard'},
   Weather:{absX:()=>where,absZ:()=>0},Globe,voyageRate:()=>1,render:()=>true,
   advanceFrame(dt){q.S.t+=dt;q.S.simT+=dt;where=n++===1?x-51:-Globe.width/2+2;}};
 global.window={sailQA:q};
 try{
   const patch=watch.before(s,s,0);
   const across=advanceWindow({playerBudget:.04,seaBudget:1,patch});
   assert.equal(across.leftPatch,false);
   const returned=advanceWindow({playerBudget:.08,seaBudget:1,patch});
   assert.equal(returned.leftPatch,true);assert.equal(Globe.dx(where-x),4);
   c.player=180;assert.equal(watch.after(s,{...s,x:where},c,returned),null);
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
 assert.throws(()=>summarize({...r,schemaVersion:2}),/current sentinel report/);
});
test('one visible warning per known crest; an observed warning over 20 seconds earlier and actually sent keys are retained',async()=>{
 const s={simSeconds:210,place:'cape',ship:'a',fish:'off',journal:[],sailedState:'aboard',choices:[]},c=clock(),r=recorder(s,c);
 const keys={down:async()=>{},up:async()=>{},press:async()=>{throw Error('send rejected');}};
 recordKeys(keys,r);
 c.player=19;r.observe({...s,simSeconds:479,hudRiskNotice:'obscured',waveCue:true,crestId:'w'},{drawn:false});
 c.player=20;r.observe({...s,simSeconds:480,hudRiskNotice:'巨浪 168°',dangerText:'巨浪 168°',waveCue:true,crestId:'w'});
 c.player=21;await keys.down('s');await assert.rejects(()=>keys.press('g'),/send rejected/);
 c.player=26;r.observe({...s,simSeconds:486,hudRiskNotice:'巨浪更新',waveCue:true,crestNotice:true,crestId:'w'});await keys.up('s');
 c.player=33;r.observe({...s,simSeconds:493,sailedState:'overboard',lastHit:'w'});await keys.down('w');
 c.player=48;const wreck=r.observe({...s,simSeconds:508,sailedState:'wrecked',casualtyId:'x',casualtyReason:'salvageBeamSea · salvageDidNotClimb',lastHit:'w'});
 assert.equal(r.events().filter(e=>e.kind==='warning').length,1);
 assert.equal(wreck.warningToWreck,28);assert.equal(wreck.sameCrest,true);
 assert.deepEqual(wreck.inputs.map(e=>[e.after,e.operation,e.key]),[[1,'down','s'],[6,'up','s'],[13,'down','w']]);
 assert.match(report([summarize(base({events:r.events()}))]),/28\.0 玩家秒.*按下 s.*松开 s.*按下 w/);
 const sequence=recorder(s,c);
 for(const [at,crestId] of [[10,'early'],[20,'late']]){
   c.player=at;sequence.observe({...s,hudRiskNotice:crestId,waveCue:true,crestId,inDanger:true});
   if(at===10){c.player=11;sequence.riskInput('down','s');}
 }
 c.player=25;
 const chain=sequence.observe({...s,sailedState:'wrecked',lastHit:'late'});
 assert.equal(chain.warningToWreck,15);assert.equal(chain.sameCrest,true);
 assert.equal(chain.inputAnchor.kind,'warning');
 assert.equal(sequence.events().filter(e=>e.kind==='warning').length,2);
 assert.deepEqual(chain.inputs,[{after:1,operation:'down',key:'s'}]);
 const stale=recorder(s,c);
 stale.observe({...s,hudRiskNotice:'巨浪',waveCue:true,crestId:'other'});
 stale.observe({...s,lastHit:'other'});
 const unrelated=stale.observe({...s,lastHit:'other',sailedState:'wrecked',casualtyId:'y'});
 assert.equal(unrelated.sameCrest,false);assert.equal(unrelated.warningToWreck,null);
 for(const safe of [false,true]){
   const gap=recorder(s,c), visible={...s,waveCue:true,crestId:'gap',hudRiskNotice:'巨浪'};
   c.player=2;gap.observe(visible);
   gap.observe({...visible,inDanger:true},{drawn:false,missed:true});
   if(safe)gap.observe(s);
   c.player=4;gap.observe({...visible,inDanger:true,crestId:'later'});
   c.player=8;
   const wreck=gap.observe({...s,lastHit:'later',sailedState:'wrecked'});
   assert.equal(wreck.sameCrest,true);assert.equal(wreck.warningToWreck,safe?4:null);
   assert.equal(wreck.interrupted,!safe);
 }
});
test('a no-warning wreck retains actual risk inputs from the observed fall, not earlier same-second inputs',()=>{
 const c=clock(), s={simSeconds:0,fish:'off',journal:[],sailedState:'aboard',inDanger:true,epoch:1,appliedEpoch:1};
 const r=recorder(s,c);
 c.player=2;r.riskInput('down','d');
 r.observe({...s,sailedState:'overboard'},{drawn:false,missed:true});
 c.player=3;r.riskInput('down','w');
 c.player=4;r.riskInput('click','climb aboard');
 c.player=8;const wreck=r.observe({...s,sailedState:'wrecked'});
 assert.deepEqual(wreck.inputs,[{after:1,operation:'down',key:'w'},{after:2,operation:'click',key:'climb aboard'}]);
 assert.equal(wreck.warningToWreck,null);
 assert.deepEqual(wreck.inputAnchor,{kind:'overboard',atSeconds:2,frame:0});
 assert.match(report([summarize(base({events:r.events()}))]),/未记录到当前危险时段的可见警示，间隔未知.*落水后.*1\.0 秒 按下 w.*2\.0 秒 点 climb aboard/);
});
test('safe samples delimit no-warning inputs, but neither an old epoch nor missing draws prove a safe boundary',()=>{
 const safe={simSeconds:0,fish:'off',journal:[],sailedState:'aboard',inDanger:false,epoch:1,appliedEpoch:1};
 for(const changes of [{},{gap:true},{epoch:2,appliedEpoch:2}]){
   const c=clock(), r=recorder(safe,c), danger={...safe,...changes,inDanger:true};
   c.player=1;r.observe(safe);
   c.player=2;r.observe(danger,{drawn:!changes.gap,missed:Boolean(changes.gap)});
   c.player=3;r.riskInput('up','s');
   c.player=4;const wreck=r.observe({...danger,sailedState:'wrecked'});
   assert.equal(wreck.warningToWreck,null);
   if(Object.keys(changes).length){
     assert.equal(wreck.inputAnchor,null);
     assert.match(report([summarize(base({events:r.events()}))]),/动作窗口不明/);
   }else{
     assert.equal(wreck.inputAnchor.kind,'safe');
     assert.deepEqual(wreck.inputs,[{after:2,operation:'up',key:'s'}]);
     assert.match(report([summarize(base({events:r.events()}))]),/从最后一次确认安全起.*2\.0 秒 松开 s/);
   }
 }
});
test('incomplete destination paths are unknown, not proven stuck; distinct issue classes only',()=>{
 const x=base({minutes:1,terminal:'completed',timing:{player:60,sea:240,drawn:60,missedFrames:0},samples:[{player:0,choices:[]},{player:60,choices:[]}],
   openRoute:{id:'cape',start:0},events:[{kind:'route-start',id:'cape',atSeconds:0}]});
 const r=summarize(x);assert.equal(r.full,false);assert.equal(r.open,1);assert.equal(r.findings.length,0);
 const t=summarize(base({errors:[{player:0,text:'bad'},{player:1,text:'bad again'}]}));
 assert.equal(topFive([t]).filter(x=>x.kind==='page-error').length,1);assert.match(report([t]),/非完整验收/);
});
test('isolated missed rendering permits continuation, not coverage; three consecutive misses stop',()=>{
 const c=clock(),awake={sailedState:'aboard',halted:false};
 const draw=rendered=>accountFrame(c,{spans:[{sea:24,rate:24}],rendered});
 draw(false);assert.equal(voyageStop(awake,c.skips,0),null);
 draw(true);assert.equal(c.skips,0);assert.equal(c.drawn,1);assert.equal(c.player,2);
 draw(false);draw(false);draw(false);
 const terminal=voyageStop(awake,c.skips,0), s=summarize(base({terminal,timing:c}));
 assert.equal(terminal,'render-unavailable');assert.equal(s.full,false);
 assert.ok(s.findings.some(f=>f.kind==='render-unavailable'));
});
test('repeating two missed frames then one draw cannot validate a whole simulated voyage',()=>{
 const c=clock();
 for(let i=0;i<90;i++)for(const rendered of [false,false,true]){
   accountFrame(c,{spans:[{sea:20,rate:1}],rendered});
   assert.equal(voyageStop({sailedState:'aboard'},c.skips,0),null);
 }
 assert.equal(c.player,5400);assert.equal(c.drawn,1800);assert.equal(c.missedFrames,180);
 const row=summarize(base({timing:c}));assert.equal(row.full,false);
 assert.match(report([row]),/30\.0 \/ 90\.0 \/ 90\.0 \| 180 \/ 3600\.0/u);
 assert.ok(!row.findings.some(e=>e.kind==='no-discovery'||e.kind==='quiet'));
});
test('evidence is one actual draw/event, not an earlier screenshot or a different route',async(t)=>{
 const directory='/sentinel-proof';t.mock.method(require('node:fs'),'mkdirSync',()=>{});
 const e={kind:'stuck',atSeconds:180},shots=[], page={async screenshot({path}){shots.push(path);}};
 await captureFinding(page,e,'fisher',1763,{directory,href:'proof'},true);
 assert.equal(e.evidence.type,'原运行帧');assert.equal(e.evidence.playerSeconds,180);assert.equal(shots.length,1);
 const blank={kind:'shipwreck',atSeconds:181};
 await captureFinding(page,blank,'fisher',1763,{directory,href:'proof'},false);
 assert.match(blank.evidenceError,/未画出/);assert.equal(shots.length,1);
 const sample={kind:'stuck',key:'cape',at:180};
 assert.ok(matchesReview(sample,sample,180));assert.ok(!matchesReview(sample,sample,180.1));
 assert.ok(!matchesReview({...sample,key:'home'},sample,180));assert.ok(!matchesReview({...sample,at:181},sample,181));
});
test('the same player second in two different observation windows never lends a screenshot',()=>{
 const c=clock(), state={simSeconds:0,fish:'off',journal:[]}, rec=recorder(state,c);
 Object.assign(c,{frame:1,player:180});
 rec.observe({...state,grounding:true},{drawn:false,missed:true});
 const run=base({timing:c,events:rec.events(),terminal:'active'});
 assert.deepEqual(frameFindings(summarize(run).findings,c).map(f=>f.kind),['grounded']);
 c.frame=2;run.terminal='clock-stalled';
 run.proofs=[{kind:'grounded',at:180,frame:2,evidence:{file:'unrelated.png'}}];
 const {findings}=summarize(run);
 assert.deepEqual(frameFindings(findings,c).map(f=>f.kind),['clock-stalled']);
 assert.equal(findings.find(f=>f.kind==='grounded').evidence,undefined);
});
test('a verified 10-player-minute route binds its own frame; a draw gap or re-engagement breaks the claim',()=>{
 const event={at:600,frame:11,kind:'destination-no-progress',key:'cape',evidence:{file:'one.png',type:'原运行帧'}};
 const samples=Array.from({length:11},(_,i)=>({player:i*60,frame:i+1,target:'cape',range:120,routeStart:0,missedFrames:0,choices:[]}));
 const found=changes=>summarize(base({samples,proofs:[event],...changes})).findings.find(f=>f.kind===event.kind);
 assert.equal(found().evidence.file,'one.png');
 for(const change of [{routeStart:320},{missedFrames:1}])
   assert.equal(found({samples:samples.map((s,i)=>i<6?s:{...s,...change})}),undefined);
 const unpictured=found({proofs:[{...event,at:599}]});
 assert.equal(unpictured.evidence,undefined);
 const chosen=topFive([{findings:[unpictured]},{findings:[{...found(),seed:801}]}])[0];
 assert.equal(chosen.seed,801);assert.equal(chosen.count,2);
 assert.match(report([{...summarize(base()),findings:[chosen]}],[],{build:'0123',customChrome:true}),
   /--seed 801 --chrome "\$CHROME"/);
});
test('confirmed dock choices between samples split otherwise quiet periods; stock without receipt ends dry spell',()=>{
 const events=[{kind:'fishing-supplies-needed',atSeconds:1},{kind:'bait-stock-restored',stock:24,atSeconds:230},
   {kind:'wish-observed',atSeconds:480},{kind:'delivery-completed',id:'order',atSeconds:730}];
 const timing={player:1000,sea:1500,drawn:1000,missedFrames:0};
 const s=summarize(base({minutes:1000/60,timing,events}));
 assert.equal(s.largestGap,229);assert.equal(s.quietPeriods,0);
 assert.ok(summarize(base({minutes:1000/60,timing})).quietPeriods>0);
});

test('bait counter proves the actual debit, inventory and ledger receipt, not a banner',()=>{
 const before={harbour:'home',id:'shrimp',name:'虾饵',selected:'shrimp',busy:false,canBuy:true,packs:4,pack:6,price:9,stock:0,coins:100,revision:3,turn:2,choices:[1,2,4]};
 const after={...before,coins:64,stock:24,revision:4,entry:{turn:2,label:'购入虾饵',amount:-36,balance:64}};
 assert.equal(chooseBaitPacks({...before,choices:[1,2]}),2);
 assert.equal(confirmBaitRestock(before,after).stock,24);
 for(const broken of [{entry:null},{coins:100},{stock:0},{harbour:'cape'},{revision:3}])
   assert.equal(confirmBaitRestock(before,{...after,...broken}),null);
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
     let open=false,tackle=false,packs=1,clicks=0,counters=0,error=null,selected='worm';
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

test('a crashed tab needs no key release and a failing context close must not erase the original crash',async()=>{
 const handlers={};let closes=0;
 const page={setDefaultTimeout(){},on(event,callback){handlers[event]=callback;},
    async goto(){handlers.crash();throw Error('Target crashed');}};
 const browser={async newContext(){return {newPage:async()=>page,async close(){closes++;throw Error('Context already gone');}};}};
 const run=await playOne(browser,'sail.html','trader',1763,{minutes:90});
 assert.equal(closes,1);assert.equal(run.terminal,'setup-failed');assert.equal(run.error,'Target crashed');
 assert.deepEqual(run.errors,[{player:0,frame:0,text:'page crashed'}]);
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
