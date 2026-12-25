'use strict';
// #209: CPU-only economic transaction simulation; explicitly scenario inputs, not player telemetry.
// node tools/first-hour-economy.cjs [--seeds=200] | node tools/first-hour-economy.cjs --check
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), {build}=require('esbuild');
const root=path.resolve(__dirname,'..');
// The angler's rods as sold, read from the one place that prices them.
const authoredRods=fs.readFileSync(path.join(root,'src/fishing/angling.js'),'utf8').match(/\n  rods:(\[[\s\S]*?\n  \]),/)[1].replace(/journalZh\[('[^']+')\]/g,'$1');
const nothing='const noop=()=>{};\n';
const standins={
 'src/voyage/catalog.js':"export const QS=new URLSearchParams('voyage=free'),isVoyagePreview=()=>false;",
 'src/world/waves.js':"export const Waves={height:()=>0,originX:0,originZ:0};",
 'src/render/gpu.js':nothing+"export const State={},vertexLayout=a=>a;export {noop as draw,noop as setU,noop as updateBuffer,noop as destroyAfterSubmit,noop as makeMesh,noop as makeIndex,noop as bindTexture,noop as linear,noop as makeTexture,noop as writeTexture};",
 'src/render/scene-resources.js':"export const vessel={sails:[{rig:'gaff',color:[.5,.5,.5]}]};",
 'src/render/harbour-scene.js':"export const HarbourScene={};",
 'src/render/targets.js':"export const RT={},renderProfiles={};",
 'src/vessels/rig-strain.js':"export const RigStrain={};",
 'src/vessels/wrecked-ship.js':nothing+"export const buildWreckedShip=()=>({keel:0}),wreckPlan=()=>({pitch:0,roll:0,sink:1,loot:{board:[0,0,-4],crate:[0,0,0],purse:[0,0,-1.5]}});export {noop as nameBoard};",
 'src/vessels/tiller-sleeve.js':nothing+"export {noop as poseSeatedCrew,noop as uploadTillerSleeve,noop as weldCrew};",
 'src/ui/dom.js':nothing+"export const byId=()=>({});export function setReadoutAttribute(el,name,value){if(el.getAttribute(name)!==value)el.setAttribute(name,value);}export {noop as officeIcon,noop as setReadout,noop as toast,noop as closeDeckTools,noop as confirmAction};",
 'src/audio/soundscape.js':nothing+"export const Snd={glassTap:noop};",
 'src/navigation/chart.js':nothing+"import {chartLeg} from '../world/geography.js';import {Weather} from '../world/weather.js';export const Chart={updateRoute:noop},courseTo=mark=>{if(mark.kind!=='sounding')throw Error('model only uses sounding marks');return {...chartLeg(Weather.absX(),Weather.absZ(),mark.x,mark.z),inside:false};},distanceText=noop;",
 'src/harbour/port-office.js':nothing+"export const PortOffice={mark:noop,run:fn=>fn()};",
 'src/harbour/fog-voyage.js':"export const FogVoyage={section:'fogVoyage',live:null};",
 'src/harbour/mail-relay.js':"export const MailRelay={section:'mailRelay'};",
 'src/harbour/offshore-mail.js':"export const OffshoreMail={section:'offshoreMail'};",
 'src/harbour/weather-survey.js':"export const WeatherSurvey={section:'weatherSurvey'};",
 'src/harbour/galley.js':"export const Galley={};",
 'src/fishing/angling.js':"import {fishingSpecies,fishingBaits} from './species.js';export const Fishing={species:fishingSpecies,baits:fishingBaits,rods:"+authoredRods+",pendingNotes:new Map()};",
 'src/journal/voyage-log.js':"export const VoyageLog={fishEvent:()=>null,seaEvent:()=>null,merge:()=>{}};",
 'src/story/events.js':nothing+"export const StoryEvents={emit:noop};",
 'src/voyage/survival.js':"export const VoyageSurvival={canAct:true,epoch:0,flood:0,recordBerth(d,berth){d.navigation.berth=berth;}};",
 'src/voyage/aboard.js':nothing+
   "export {Ledger} from '../storage/ledger.js';export {Fishing} from '../fishing/angling.js';"+
   "export {Freight} from '../harbour/freight.js';export {FishMarket} from '../harbour/fish-market.js';"+
   "export {Treasury} from '../harbour/treasury.js';export {ShipHistory} from '../vessels/ship-history.js';export {Provisions} from '../harbour/provisions.js';"+
   "export {PortOffice} from '../harbour/port-office.js';export {VoyageSurvival} from './survival.js';"+
   "export const Anchorage={point:null},CampShore={active:false},ChartSurvey={},FreeSeaEncounters={active:null},HomeBay={},readGraphicsVoyage=noop,StoryEvents={emit:noop},UI={toast:noop,shipyardWarning:noop};"
};
const entry=[
 ['harbour/freight','Freight SpecialtyFreight'],['fishing/angling','Fishing'],['harbour/fish-market','FishMarket'],['harbour/provisions','Provisions'],
 ['i18n/language','setLanguage t'],['i18n/boatyard-card','boatyardInsurance'],['i18n/angling','anglingText'],
 ['harbour/contracts','HarbourContracts'],['harbour/port','harbourAt'],['harbour/specialty-cargo','specialtyCargo'],['vessels/hull-dynamics','initializeWaterplanes waterplanes seaDensity'],
 ['harbour/shore-salvage','ShoreSalvage'],['harbour/old-wrecks','OldWrecks'],['vessels/ship-history','ShipHistory'],['world/currents','currentAt'],['harbour/treasury','Treasury'],['vessels/shipyard','Shipyard'],
 ['storage/ledger','Ledger'],['storage/account-schema','AccountSchema'],
 ['storage/provisions-record','PROVISIONS_ITEMS PROVISIONS_REPAIR_DURATION'],
 ['voyage/state','S setUnderway'],['voyage/survival','VoyageSurvival'],['vessels/boat-state','Boat'],
 ['vessels/fleet-catalog','FLEET_SPECS'],['core/math','mulberry32 lerp'],
 ['world/weather','Weather SeaRisk'],['world/northern-lighthouse-sites','northernTowers towersWanting fitted fittingFact'],['story/facts','storyRecord'],['world/climate','seaClimateAt'],['world/geography','HARBOURS Globe chartLeg'],
 ['fishing/grounds-and-gear','feedingWeight fishingBottomWeight fishingLayerWeight tideLine fishingBedAt fishingGroundAt fishingConditions pickFeedingFish'],
 ['fishing/species','fishingSpecies fishingBaits'], ['harbour/voyage-trips','harbourTrip advanceHarbourTrip']
].map(([file,ids])=>"export {"+ids.replaceAll(' ',',')+"} from './src/"+file+".js';").join('\n');
async function sourceHost(){
 const sourced=new Set();
 const result=await build({stdin:{contents:entry,resolveDir:root,sourcefile:'economy-node-entry.js'},
   bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',
   plugins:[{name:'cpu-environment-only',setup(builder){
     builder.onLoad({filter:/\.js$/},({path:file})=>{
       const key=path.relative(root,file);
       const contents=key==='src/vessels/fleet.js'?"export {FLEET_SPECS as FLEET} from './fleet-catalog.js';":standins[key];
       if(contents)return {contents,loader:'js',resolveDir:path.dirname(file)};
       sourced.add(key);
     });
   }}]});
 const mod={exports:{}};
 vm.compileFunction(result.outputFiles[0].text,['module','exports'])(mod,mod.exports);
 return {...mod.exports,sourced:[...sourced].sort()};
}
// The real Ledger calls change/write/readAccount/prepareWrite/publish. Only the
// browser's storage I/O and events are replaced; the draft is never written on abort.
function memoryAccount(e,state){
 let saved=structuredClone(state), pending=Promise.resolve();
 const {Ledger,AccountSchema}=e;
 globalThis.dispatchEvent=()=>true;
 globalThis.document??={documentElement:{dataset:{gameLanguage:'en'}}};
 globalThis.localStorage={getItem:()=>null,setItem(){throw Error('headless: use real no-slip fallback');}};
 Ledger.state=state;Ledger.schema=AccountSchema;Ledger.ready=Promise.resolve();Ledger.loaded=true;
 Ledger.db={transaction(_store,mode){
   assert.equal(mode,'readwrite');
   const tx={abort(){this.aborted=true;}};
   tx.objectStore=name=>{
     assert.equal(name,'accounts');
     return {get(key){
       assert.equal(key,'captain');
       const req={};
       pending=pending.then(()=>{
         req.result=structuredClone(saved);req.onsuccess();
         if(tx.aborted)tx.onabort();
         else {saved=req.next;tx.oncomplete();}
       });
       tx.put=(value,key)=>{assert.equal(key,'captain');req.next=structuredClone(value);};
       return req;
     },put:(value,key)=>tx.put(value,key)};
   };
   return tx;
 }};
 return async ()=>{await pending;await Promise.resolve();await pending;await Promise.resolve();};
}

function repairReadout(){
 const attrs=new Map();
 return {getAttribute:name=>attrs.get(name)??null,setAttribute(name,value){attrs.set(name,String(value));}};
}
function resetRepairHud(Provisions){
 Object.assign(Provisions,{repair:null,repairButton:{},repairLabel:repairReadout(),mealButton:{},mendButton:{},mendLabel:repairReadout(),repairCard:repairReadout(),repairCancel:{},repairText:{}});
}

function node(label){
 const children=[];
 return {label,children,dataset:{},style:{},append(...items){children.push(...items);},setAttribute(){},before(){},
   get firstElementChild(){return children.find(x=>x&&typeof x==='object');}};
}
async function workshop(e,action,inspect=false){
 const before=globalThis.document;
 globalThis.document={...before,createElement:node};
 try{
   const panel=node('root');e.Shipyard.render(panel,(key,values)=>e.t('ship-fittings',key,values),e.boatyardInsurance);
   function find(x){if(!x||typeof x!=='object')return null;
     if(x.dataset.shipyard===action)return x;
     return x.children.map(find).find(Boolean);
   }
   const button=find(panel);
   assert.ok(button,action+' exists on the authored workshop panel');
   if(typeof inspect==='function')return inspect(button,panel);
   if(inspect)return !button.disabled;
   assert.ok(!button.disabled,action+' is actually available on the authored workshop panel');
   return await button.onclick();
 }finally{if(before)globalThis.document=before;else delete globalThis.document;}
}

const minute=60, horizon=60*minute, times=[10,30,60].map(n=>n*minute);
// Measured 2026-12-24 in the QA build with the ocean currents running: 30 autopilot round trips between the ports, all
// four ships, in clear, rainy and stormy weather. Speed made good over the chart chord was 1.4 to 1.6 times hullSpeed
// out and 1.1 to 1.4 back, by the wind; stilling the stream changed either by under 3%. The 8x glass skipped seven
// eighths of all but the first and last minute.
const autopilotFactor=[1.2,1.5], harbourWork=65, fastest=3;
// Hand steering, detours and a badly set sail. An assumption, nobody was timed.
const learnerFactor=[.85,1.3];
const profiles={
 fishing:{boatFactor:autopilotFactor,pace:8,catchRate:.65,cast:[58,113]},
 freight:{boatFactor:autopilotFactor,pace:8,catchRate:0,cast:null},
 mixed:{boatFactor:autopilotFactor,pace:8,catchRate:.65,cast:[58,113]},
 salvage:{boatFactor:autopilotFactor,pace:8,catchRate:0,cast:null},
 newcomer:{boatFactor:learnerFactor,pace:1,catchRate:.35,cast:[85,158]}
};
// The same passage on three clocks: the ship's own, the player's, and the sun's, which a fast glass drives at most 3x.
function passage(shipSeconds,pace){
 const player=Math.min(shipSeconds,harbourWork+shipSeconds/pace);
 return {ship:shipSeconds,player,world:Math.min(shipSeconds,fastest*player)};
}
// The size draw of a hooked fish, as angling.js makes it.
function catchWeight(e,species,random){
 const length=e.lerp(...species.length,random()**1.32);
 return species.mass*length**3*(.92+random()*.16);
}
const quantile=(s,q)=>[...s].sort((a,b)=>a-b)[Math.floor((s.length-1)*q)];
const distribution=s=>Object.fromEntries([['p10',.10],['p50',.50],['p90',.90]].map(([k,q])=>[k,quantile(s,q)]));
async function run(e,kind,seed,exhausted=false){
 const {AccountSchema,Ledger,Shipyard,FishMarket,Freight,ShoreSalvage,Provisions,Treasury,Boat,
   Weather,seaClimateAt,S,Globe,HARBOURS,chartLeg,lerp,mulberry32,fishingSpecies,feedingWeight,fishingConditions,
   pickFeedingFish,FLEET_SPECS,VoyageSurvival,PROVISIONS_ITEMS,PROVISIONS_REPAIR_DURATION}=e;
 const random=mulberry32(seed), profile=profiles[kind];
 const home=HARBOURS.find(p=>p.id==='home'),lift=HARBOURS.find(p=>p.id==='cape'),sloop=FLEET_SPECS[0];
 const range=(a,b)=>chartLeg(a.x,a.z,b.x,b.z).range;
 const state=AccountSchema.fresh(), starting=state.coins;
 if(exhausted){
   state.coins=0;
   // Deliberate adverse but valid same-version starting state: at home, sails,
   // right to earn, zero cash/bait, still owes a normal previous advance.
   for(const id of Object.keys(state.fishMarket.bait))state.fishMarket.bait[id]=0;
   const loan=Treasury.quote(state,40);state.finance.debt=loan.total;state.finance.loanId=1;state.finance.loan=loan;
 }
 const flush=memoryAccount(e,state);
 Object.assign(Boat,{ship:sloop,x:0,z:0,u:0,v:0,heading:0,roll:0,ground:0});e.setUnderway(true);
 Object.assign(VoyageSurvival,{epoch:0,flood:0,canAct:true});
 Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,lostCargoId:null,weighedAccount:null});
 Object.assign(ShoreSalvage,{busy:false,card:null,lift:null,floatingBox:null});
 resetRepairHud(Provisions);
 const ledger=()=>Ledger.state;
 const fit=Shipyard.fittingPrice(sloop,'helm',0);
 const loanTarget=()=>Shipyard.unlockStatus(FLEET_SPECS.find(x=>x.grade===2),ledger()).activePrice;
 const balance=[], counts={helm:0,catches:0,freight:0,salvage:0,provisions:0,repairs:0,loans:0,denied:0};
 let t=0,sun=0,firstUseful=null,firstEarned=null,firstPurchased=null,firstBoat=null,recovery=null,debtClearedAt=null,site=home,port=home,marks=0;
 const stroke=(a,b)=>lerp(a,b,random());
 const place=p=>{site=p;Boat.x=p.x;Boat.z=p.z;};
 const watch=()=>{
   if(ledger().coins>=fit)firstUseful??=t;
   if(ledger().finance.income-ledger().finance.expense>=fit)firstEarned??=t;
   if(ledger().coins>=loanTarget())firstBoat??=t;
   if(exhausted&&ledger().coins>=fit)recovery??=t;
 };
 weather();
 function weather(){
   Weather.hour=(6.52+sun/60)%24;S.simT=S.t=sun;
   Weather.cur={storm:0,rain:0,fogA:0,wind:7,cloud:.18,waterC:seaClimateAt(site.x,site.z,0).waterC};
 }
 function wait(seconds,world=seconds){
   const end=t+seconds;sun+=world;
   while(marks<times.length&&times[marks]<end) { balance.push(ledger().coins);marks++; }
   t=end;weather();
   return t<=horizon;
 }
 place(home);watch();
 const other=()=>port===home?lift:home;
 const speed=()=>Boat.ship.hullSpeed*stroke(...profile.boatFactor);
 async function cruise(to,cargo=false,lossy=false){
   const from=site, clocks=passage(Math.max(15,range(from,to)/speed()),profile.pace),steps=Math.ceil(clocks.ship/90),dt=clocks.ship/steps;
   for(let n=0;n<steps;n++){
     if(!wait(clocks.player/steps,clocks.world/steps))return false;
     const f=(n+1)/steps;
     place({x:from.x+Globe.dx(to.x-from.x)*f,z:lerp(from.z,to.z,f)});
     if(cargo){
       // Weather/handling witness inputs, not a model of the sailing physics.
       Boat.roll=stroke(0,lossy?.43:.26);
       Freight.update(dt,lossy&&random()<.03?stroke(.70,1.26):.2);
       await flush();
     }
   }
   place(to);Boat.u=Boat.v=Boat.roll=0;
   return true;
 }
 async function cast(){
   const bait='shrimp';
   if(!ledger().fishMarket.bait[bait])return false;
   assert.notEqual(e.fishingBedAt(site).kind,'dry','first-hour fishing station is on land: '+JSON.stringify(site));
   if(!wait(stroke(...profile.cast)))return false;
   // A policy trial represents a cast that reached its soak. The real hook
   // timer is not simulated; subtract one from this already-released cast.
   await Ledger.change(d=>{d.fishMarket.bait[bait]--;});
   if(random()>profile.catchRate)return true;
   const ground=e.fishingGroundAt(site).id,conditions=fishingConditions();
   const species=pickFeedingFish(s=>s.trophy||!s.food.includes(bait)?0:feedingWeight(s,ground,conditions),random,fishingSpecies);
   if(species){
     await FishMarket.recordCatch('trial-fish-'+counts.catches,{species,weight:catchWeight(e,species,random)},null,true);
     counts.catches++;
   }
   return true;
 }
 async function sell(){
   for(const [id,lot] of Object.entries(ledger().fishMarket.hold)){
     const grade=FishMarket.grade(id),season=FishMarket.season(ledger());
     const premium=season.port===port.id?FishMarket.seasonQuote(ledger(),season,grade,lot):null;
     await FishMarket.sell(id,lot,FishMarket.bid(ledger(),port.id,grade,lot),port.id,premium);
   }
   watch();
 }
 async function fishing(){
   if(!ledger().fishMarket.bait.shrimp){
     try{await FishMarket.buy('shrimp',port.id);}catch(e){if(!e.message.startsWith('银币不够'))throw e;counts.denied++;return false;}
   }
   // Keep the scenario's original sailing distance, but head out along the
   // harbour leg: applying the same westward offset at Cape drove onto land.
   const departure=port,to=other(),leg=chartLeg(port.x,port.z,to.x,to.z);
   const f=Math.hypot(95,18)/leg.range,p={x:lerp(port.x,leg.x,f),z:lerp(port.z,leg.z,f)};
   if(!await cruise(p))return false;
   for(let i=0;i<4;i++){if(!await cast())break;}
   if(t>horizon||!await cruise(departure)||!wait(65))return false;
   await sell();
   return true;
 }
 async function freight(withFish=false,novice=false){
   const to=other(), shipment=novice&&random()<.28?'trade':ledger().freight.lensInstalled&&random()<.45?'mail':'glass';
   const terms=Freight.terms('small',true), sellsLot=Freight.tradeQuota('small').left>0&&ledger().coins>=terms.cost+terms.premium;
   if(shipment==='trade'&&!sellsLot)counts.denied++;
   const mode=shipment==='trade'&&!sellsLot?'mail':shipment;
   await Freight.start(mode,mode==='trade'?{size:'small',origin:port.id,insured:true}:undefined);
   if(withFish){
     const mid={x:site.x+Globe.dx(to.x-site.x)*.5,z:(to.z+site.z)/2};
     if(!await cruise(mid,true,novice))return false;
     for(let i=0;i<3&&ledger().fishMarket.bait.shrimp;i++){
       const before=t;if(!await cast())break;
       Freight.update(t-before,.2);await flush();
     }
   }
   if(t>horizon||!await cruise(to,true,novice)||!wait(75))return false;
   port=to;
   await Freight.deliver(ledger().freight.cargo.id);counts.freight++;watch();
   if(withFish)await sell();
   return true;
 }
 async function salvage(){
   const n=ledger().salvage.landed,mark=ShoreSalvage.point(n);
   if(!await cruise(mark)||!wait(stroke(65,160)))return false;
   const on=ShoreSalvage.point(n);place({x:on.x+Boat.ship.beam,z:on.z});
   const fix=ShoreSalvage.fix(n);assert.ok(fix.alongside&&fix.slow);
   await ShoreSalvage.hook(fix.side);
   assert.equal(ledger().salvage.aboard,true,'A real hook must have accepted the staged pose');
   const to=range(home,site)<range(lift,site)?home:lift;
   if(!await cruise(to)||!wait(55))return false;
   port=to;
   await ShoreSalvage.land(n,port.id,false);counts.salvage++;watch();
   return true;
 }
 async function upkeep(){
   if(firstEarned!==null&&firstPurchased===null&&ledger().coins>=fit){
     const cash=ledger().coins;
     await workshop(e,'helm');
     assert.equal(Shipyard.fit(sloop.id).helm,1);
     assert.equal(ledger().coins,cash-fit);
     firstPurchased=t;counts.helm++;
   }
   const kit=PROVISIONS_ITEMS.repairKit;
   if(random()<(kind==='newcomer'?.33:.085)){
     // Actual strike accounting, then real slow-moored repair when needed.
     await Shipyard.strike(sloop.id,stroke(2.3,4.4));await flush();
   }
   if(Shipyard.fit(sloop.id).condition<=75&&ledger().coins>=kit.price){
     if(!ledger().provisions.repairKit){await Provisions.buy('repairKit',port.id);counts.provisions++;}
     if(Provisions.startRepair()){
       if(!wait(PROVISIONS_REPAIR_DURATION))return;
       Provisions.update(PROVISIONS_REPAIR_DURATION);
       await flush();counts.repairs++;
     }
   }
   if(kind==='newcomer'&&random()<.22&&ledger().coins>=PROVISIONS_ITEMS.firestarter.price&&
      Provisions.slotsUsed(ledger().provisions)<Provisions.slotCap(sloop)){
     await Provisions.buy('firestarter',port.id);counts.provisions++;
   }
   if(!exhausted&&kind==='newcomer'&&ledger().coins<fit&&ledger().finance.debt===0){
     await Treasury.borrow(port.id,40);counts.loans++;watch();
   }
 }
 if(exhausted){
   // Same legitimate recovery policy, independent of the speculative catch rate.
   await assert.rejects(Provisions.buy('repairKit',home.id),{message:'Not enough silver, or the amount is invalid.'});
   assert.equal(ledger().coins,0);
   await assert.rejects(Treasury.borrow(home.id,40),{message:'Pay off this loan before taking another.'});
   assert.deepEqual([ledger().coins,ledger().finance.debt],[0,state.finance.debt]);
   assert.ok(await salvage());
   assert.equal(ledger().finance.debt,state.finance.debt);
   assert.ok(await salvage());
   const debt=ledger().finance.debt;
   assert.ok(ledger().coins>=debt);
   await Treasury.repay(port.id,debt);
   assert.equal(ledger().finance.debt,0);
   debtClearedAt=t;
 }else {
   while(t<horizon){
     const selected=kind==='newcomer'?['fishing','freight','salvage'][Math.floor(random()*3)]:kind;
     const done=selected==='fishing'?await fishing():selected==='salvage'?await salvage():await freight(selected==='mixed',kind==='newcomer');
     if(t>horizon||!done)break;
     await upkeep();
   }
 }
 while(balance.length<times.length)balance.push(ledger().coins);
 const v=ledger(), net=v.finance.income-v.finance.expense;
 assert.ok(balance.every(Number.isSafeInteger));assert.ok(v.coins>=0&&v.finance.debt>=0);
 return {balance,firstUseful,firstEarned,firstPurchased,firstBoat,recovery,debtClearedAt,counts,
   gross:v.finance.income,net,debt:v.finance.debt,openingCash:exhausted?0:starting,usefulPartCoins:fit,secondVesselCoins:loanTarget(),
   harbourRangeM:range(home,lift),paidPortTurns:v.finance.turn};
}
function summarise(rows){
 const time=k=>{const reached=rows.map(r=>r[k]).filter(v=>v!==null);return {reached:reached.length,p50Minutes:reached.length?+(quantile(reached,.5)/60).toFixed(2):null};};
 return {cash:{10:distribution(rows.map(r=>r.balance[0])),30:distribution(rows.map(r=>r.balance[1])),60:distribution(rows.map(r=>r.balance[2]))},
   firstUseful:time('firstUseful'),firstEarned:time('firstEarned'),firstPurchased:time('firstPurchased'),secondVessel:time('firstBoat'),
   gross:distribution(rows.map(r=>r.gross)),net:distribution(rows.map(r=>r.net)),finalDebt:distribution(rows.map(r=>r.debt)),
   actions:Object.fromEntries(Object.keys(rows[0].counts).map(key=>[key,rows.reduce((sum,r)=>sum+r.counts[key],0)]))};
}
async function checkTransactions(e){
 const {Ledger,AccountSchema,Shipyard,Boat,FLEET_SPECS,HARBOURS,Provisions,VoyageSurvival,Treasury,Freight,PROVISIONS_REPAIR_DURATION}=e;
 const state=AccountSchema.fresh(),home=HARBOURS.find(p=>p.id==='home'),cape=HARBOURS.find(p=>p.id==='cape');
 const applyPort=p=>{Boat.x=p.x;Boat.z=p.z;};
 const flush=memoryAccount(e,state);
 Object.assign(Boat,{ship:FLEET_SPECS[0],u:0,v:0});
 resetRepairHud(Provisions);
 Object.assign(Freight,{voyage:null,lostCargoId:null});
 Object.assign(VoyageSurvival,{canAct:true,epoch:0,flood:.4});
 applyPort(home);
 const amount=Treasury.quote(state,40);await Treasury.borrow(home.id,40);
 assert.equal(Ledger.state.coins,state.coins+40);assert.equal(Ledger.state.finance.debt,amount.total);
 const loanSnapshot=structuredClone(Ledger.state.finance);
 await assert.rejects(Treasury.borrow(home.id,40),{message:'Pay off this loan before taking another.'});
 assert.deepEqual(Ledger.state.finance,loanSnapshot);
 assert.equal(Ledger.state.coins,state.coins+40);
 await Provisions.buy('repairKit',home.id);
 const kit=Ledger.state.provisions.repairKit;
 await Ledger.change(a=>{a.shipyard.sloop={...Shipyard.fit('sloop'),condition:40};}); // adverse starting health, not randomness
 Boat.u=2;assert.equal(Provisions.startRepair(),false);assert.equal(Ledger.state.provisions.repairKit,kit);
 Boat.u=0;assert.equal(Provisions.startRepair(),true);
 assert.equal(Provisions.repairLabel.getAttribute('lang'),'en');assert.equal(Provisions.repairCard.getAttribute('aria-label'),'Repairs at sea');
 Provisions.update(PROVISIONS_REPAIR_DURATION-1);await flush();
 assert.equal(Ledger.state.provisions.repairKit,kit);
 Provisions.update(1);await flush();
 assert.equal(Ledger.state.provisions.repairKit,kit-1);assert.equal(VoyageSurvival.flood,0);assert.equal(Shipyard.fit('sloop').condition,62);
 const full=Shipyard.repairPrice(Shipyard.fit('sloop').condition),before=Ledger.state.coins;
 await workshop(e,'repair');
 assert.equal(Shipyard.fit('sloop').condition,100);assert.equal(Ledger.state.coins,before-full);
 await Freight.start('mail');const id=Ledger.state.freight.cargo.id;
 await assert.rejects(Freight.deliver(id),/receiving port/);assert.equal(Ledger.state.freight.cargo.id,id);
 applyPort(cape);
 const debt=Ledger.state.finance.debt;
 await Freight.deliver(id);
 assert.ok(Ledger.state.finance.debt<debt);
 const closed=Ledger.state.coins;
 await assert.rejects(Freight.deliver(id),/receiving port/);assert.equal(Ledger.state.coins,closed);
 const tabQuote=Ledger.state.finance.debt;
 await Treasury.repay(cape.id,tabQuote);
 assert.equal(Ledger.state.finance.debt,0);
 return 'loan/duplicate loan, paid supplies, early/fast repair guards, real workshop, wrong-port freight, withheld debt, duplicate freight, repayment';
}

async function checkFirstSoup(e){
 const {Ledger,AccountSchema,FishMarket,Boat,FLEET_SPECS,HARBOURS,fishingSpecies,setLanguage}=e;
 Boat.ship=FLEET_SPECS[0];
 const sardine=fishingSpecies.find(f=>f.id==='sardine'), scad=fishingSpecies.find(f=>f.id==='scad');
 const soup=FishMarket.menu.find(f=>f.id==='soup');
 const fresh=port=>{memoryAccount(e,AccountSchema.fresh());Boat.x=port.x;Boat.z=port.z;};
 const catchFish=(key,species,weight,kept=true)=>FishMarket.recordCatch(key,{species,weight},null,kept);
 const offer=portId=>FishMarket.firstSoupOffer(Ledger.state,portId);
 for(const port of HARBOURS){
   fresh(port);
   assert.equal(offer(port.id),null);
   await catchFish('thrown-back',sardine,.125,false);
   assert.equal(offer(port.id),null);
   await catchFish('kept-sardine',sardine,.125);
   await catchFish('kept-scad',scad,.375);
   const quote=offer(port.id), account=Ledger.state;
   assert.deepEqual(quote,{id:sardine.id,quote:22});
   assert.equal(offer(undefined),null);
   assert.equal(offer('unknown-berth'),null);
   const old={...account,fishMarket:{...account.fishMarket,ordersCompleted:0,lastDish:{[port.id]:'首份汤'}}};
   assert.equal(FishMarket.firstSoupOffer(old,port.id),null);
   const lot=account.fishMarket.hold[quote.id], grade=FishMarket.grade(quote.id);
   const bid=FishMarket.bid(account,port.id,grade,lot), before=account.coins;
   if(port.id==='home'){
     const season=FishMarket.season(account);
     assert.equal(season.port,port.id);
     assert.ok(FishMarket.seasonQuote(account,season,grade,lot));
     const spent={...account,fishMarket:{...account.fishMarket,lastSeasonSale:season.index}};
     assert.deepEqual(FishMarket.firstSoupOffer(spent,port.id),quote);
     const terms=FishMarket.terms(account,port.id,soup), fish=FishMarket.ingredients(soup,account.fishMarket.hold);
     await FishMarket.accept(soup,port.id,terms);
     assert.equal(offer(port.id),null);
     const ticket=Ledger.state.fishMarket.order.ticket;
     await FishMarket.finish(ticket,true,fish);
     assert.equal(offer(port.id),null);
     assert.equal(Ledger.state.coins,before+quote.quote);
     await assert.rejects(FishMarket.finish(ticket,true,fish),{message:'That restaurant order is closed.'});
     assert.equal(Ledger.state.coins,before+quote.quote);
     assert.equal(Ledger.state.finance.turn,0);
     assert.equal(Ledger.state.fishMarket.mealTrips[port.id],0);
   }else{
     assert.equal(bid,12);
     await FishMarket.sell(quote.id,lot,bid,port.id);
     assert.equal(Ledger.state.coins,before+12);
     assert.equal(Ledger.state.finance.turn,0);
     assert.notEqual(offer(port.id)?.id,quote.id);
     const settled=Ledger.state, snapshot=structuredClone(settled), berth=[Boat.x,Boat.z];
     try {
       for(const [lang,message] of [
         ['en','The catch or its price has changed. Check the new offer.'],
         ['zh','鱼舱或收购价已有变动，请查看新报价。'],
       ]){
         setLanguage(lang);
         await assert.rejects(FishMarket.sell(quote.id,lot,bid,port.id),{name:'Error',message});
         assert.strictEqual(Ledger.state,settled,'rejected sale must not publish a transaction');
         assert.deepEqual(Ledger.state,snapshot);
         assert.deepEqual([Boat.x,Boat.z],berth);
       }
     } finally {setLanguage('en');}
     assert.equal(Ledger.state.coins,before+12);
   }
 }
}

async function checkCatchLoad(e){
 const {AccountSchema,Boat,FishMarket,Freight,FLEET_SPECS,HARBOURS,Ledger,Provisions,VoyageSurvival,fishingSpecies,anglingText}=e;
 const ship=FLEET_SPECS[0], sardine=fishingSpecies.find(f=>f.id==='sardine');
 const key=id=>FishMarket.receiptPrefix+'load-'+id;
 const setup=port=>{
   memoryAccount(e,AccountSchema.fresh());
   Object.assign(Boat,{ship,x:port.x,z:port.z});
   Object.assign(VoyageSurvival,{canAct:true,epoch:0,flood:0});
   Object.assign(Freight,{voyage:null,weighedAccount:null,lostCargoId:null});
 };
 const fish=(id,weight,kept=true)=>FishMarket.recordCatch(key(id),{species:sardine,weight},null,kept);
 setup(HARBOURS.find(p=>p.id==='cape'));
 await Provisions.buy('repairKit','cape');
 await Provisions.buy('repairKit','cape');
 await Provisions.buy('firestarter','cape');
 await Freight.start('obsidian');
 assert.equal(Freight.cargoKg,239);
 const silver=Ledger.state.coins,slips=new Map();
 // Keep the committed receipt so a second settlement of the same slip is exercised.
 localStorage={getItem:k=>slips.get(k)??null,setItem:(k,v)=>slips.set(k,v),removeItem(){}};
 const released=await fish('release',3,false);
 assert.deepEqual(released,{kept:false,beforeKg:239,afterKg:239,capacityKg:240,crossedRating:false});
 const [exact,crossed]=await Promise.all([fish('equal',1),fish('cross',2.3)]);
 assert.deepEqual(exact,{kept:true,beforeKg:239,afterKg:240,capacityKg:240,crossedRating:false});
 assert.deepEqual(crossed,{kept:true,beforeKg:240,afterKg:242.3,capacityKg:240,crossedRating:true});
 const above=await fish('already-over',.7);
 assert.deepEqual(above,{kept:true,beforeKg:242.3,afterKg:243,capacityKg:240,crossedRating:false});
 assert.equal(Freight.cargoKg,243);
 const duplicate=await FishMarket.settle([key('cross'),key('cross')]);
 assert.equal(duplicate.get(key('cross')),null);
 const slip=JSON.parse(slips.get(key('cross')));
 slips.set(key('older-trip'),JSON.stringify({...slip,archiveId:'previous-archive'}));
 assert.equal((await FishMarket.settle([key('older-trip')])).get(key('older-trip')),null);
 const damage=Ledger.change(draft=>{draft.navigation.cargoLoss++;});
 const missed=fish('stale-load',.4);
 await damage;
 const lost=await missed;
 assert.deepEqual(lost,{kept:false,beforeKg:243,afterKg:243,capacityKg:240,crossedRating:false});
 const lot=Ledger.state.fishMarket.hold.sardine;
 assert.equal(lot.count,3);
 assert.equal(lot.kg,4);
 assert.equal(lot.value,3*FishMarket.baseValue[sardine.rarity]+[1,2.3,.7].reduce((sum,kg)=>sum+Math.round(4*kg),0));
 assert.equal(Ledger.state.coins,silver);
 assert.match(anglingText('catchOverload',{load:242.3,limit:240},'en'),/242\.3 kg.+240 kg/);
 assert.match(anglingText('catchOverload',{load:242.3,limit:240},'zh'),/242\.3 千克.+240 千克/);
 // With no localStorage, the draft receipt uses the same live melting cargo as the HUD.
 setup(HARBOURS.find(p=>p.id==='home'));
 await Freight.start('glacier-ice');
 Freight.current().elapsed=1800;
 const iceLoad=Freight.cargoKg;
 assert.equal(Ledger.state.freight.cargo.elapsed,0);
 assert.ok(Math.abs(iceLoad-113.1)<1e-8);
 const melting=await fish('without-slip',.7);
 assert.deepEqual(melting,{kept:true,beforeKg:iceLoad,afterKg:iceLoad+.7,capacityKg:240,crossedRating:false});
 assert.equal(Freight.cargoKg,melting.afterKg);
 return {released,exact,crossed,above,lost,melting,duplicateAndPreviousArchiveSkipped:true,unchangedSilver:true};
}

async function specialtyTrials(e){
 const {Ledger,AccountSchema,FLEET_SPECS,HARBOURS,Boat,VoyageSurvival,Freight,FishMarket,fishingSpecies,SpecialtyFreight,HarbourContracts,
   Shipyard,Provisions,S,specialtyCargo,initializeWaterplanes,waterplanes,seaDensity}=e;
 assert.equal(SpecialtyFreight.station,undefined);
 assert.equal(HarbourContracts.forTab('specialty-freight'),undefined);
 assert.ok(!HarbourContracts.entries.includes(SpecialtyFreight));
 assert.equal(SpecialtyFreight.update,undefined,'The existing voyage update must run only once');
 const ship=FLEET_SPECS[0];
 initializeWaterplanes([ship]);
 const plane=waterplanes.get(ship).hydro.waterplaneM2;
 const origins=Object.fromEntries(HARBOURS.map(p=>[p.id,p]));
 const place=port=>{Boat.x=port.x;Boat.z=port.z;};
 const rows=[];
 const outcomes={
   'lighthouse-glass':{pay:38,dt:120,roll:.57,ground:0,flood:0},
   'sea-salt':{pay:38,dt:350,roll:0,ground:0,flood:.20},
   obsidian:{pay:41,dt:30,roll:0,ground:1,flood:0},
   'glacier-ice':{pay:39,dt:1800,roll:0,ground:0,flood:0}
 };
 for(const [id,spec] of Object.entries(specialtyCargo))for(const washed of [false,true]){
   const state=AccountSchema.fresh(), flush=memoryAccount(e,state);
   Object.assign(Boat,{ship,u:0,v:0,roll:0,ground:0});Object.assign(VoyageSurvival,{canAct:true,flood:0,epoch:0});
   Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,lostCargoId:null,weighedAccount:null});
   e.setUnderway(true);S.t=S.simT=0;
   const here=origins[spec.origin], there=HARBOURS.find(x=>x!==here);
   place(there);await assert.rejects(Freight.start(id),/loads at the other port/);
   place(here);
   assert.ok(HarbourContracts.freightOffers(here).includes(id));
   assert.ok(!HarbourContracts.freightOffers(there).includes(id));
   await Freight.start(id);
   const before=Ledger.state.freight.cargo;
   assert.equal(Freight.cargoKg,spec.kg);assert.equal(before.condition,1);
   let o=washed?outcomes[id]:{dt:1200,roll:.22,ground:0,flood:0};S.t=S.simT=o.dt;
   Object.assign(Boat,{roll:o.roll,ground:o.ground});VoyageSurvival.flood=o.flood;
   Freight.update(o.dt,.2);await flush();
   const inHold=Freight.current(),kg=Freight.cargoKg;
   assert.equal(Ledger.state.freight.cargo.condition,inHold.condition);
   assert.equal(Ledger.state.freight.cargo.damageCause,inHold.damageCause);
   Freight.voyage=null;
   assert.equal(Freight.current().condition,inHold.condition,'A resumed cargo cannot lose its accrued damage or regain its weight');
   assert.equal(Freight.cargoKg,kg);
   if(washed){assert.ok(inHold.condition<1);assert.equal(inHold.damageCause,spec.cause);}
   else assert.equal(inHold.condition,1);
   if(washed&&id==='glacier-ice')assert.ok(Math.abs(kg-113.1)<1e-8);
   else assert.equal(kg,spec.kg);
   await assert.rejects(Freight.deliver(before.id),/receiving port/);
   place(there);
   const expected=washed?o.pay:spec.pay, startCash=Ledger.state.coins;
   assert.equal(Freight.payment(inHold),expected);
   const text=await Freight.deliver(before.id);
   assert.equal(Ledger.state.coins,startCash+expected);
   assert.equal(Ledger.state.freight.cargo,null);
   assert.equal(Ledger.state.freight.completed,1);
   assert.equal(Ledger.state.freight.lensInstalled,false);
   assert.equal(Ledger.state.navigation.berth,there.id);
   assert.equal(Ledger.state.finance.entries[0].amount,expected);
   assert.equal(Ledger.state.finance.turn,1);
   assert.ok(text.includes('Delivery paid '+expected+' silver'));
   if(washed){assert.ok(text.includes('Quoted freight: '+spec.pay+' silver'));assert.ok(text.includes({'lighthouse-glass':'The boat heeled too far and the glass broke','sea-salt':'Bilge water soaked the salt',obsidian:'The loaded boat grounded; some stone was broken or lost','glacier-ice':'Ice melted on the passage'}[id]));assert.ok(text.includes('Damage deduction: '+(spec.pay-expected)+' silver'));}
   else assert.doesNotMatch(text,/Damage deduction/);
   await assert.rejects(Freight.deliver(before.id),/receiving port/);
   assert.equal(Ledger.state.coins,startCash+expected);
   rows.push({id,washed,condition:+inHold.condition.toFixed(4),kg:+kg.toFixed(3),
     addedContactDraftM:+(kg/(seaDensity*plane)).toFixed(6),earned:expected,loss:spec.pay-expected,
     persisted:true,wrongPortRejected:true,duplicateRejected:true,text});
 }
 const setup=AccountSchema.fresh();memoryAccount(e,setup);place(origins.cape);
 for(let i=0;i<3;i++)await Provisions.buy('repairKit','cape');
 assert.ok(!Shipyard.canLoad(ship,specialtyCargo.obsidian.kg));
 await assert.rejects(Freight.start('obsidian'),/can’t carry that much cargo/);
 assert.equal(Ledger.state.freight.cargo,null);
 const fishControl=AccountSchema.fresh();
 memoryAccount(e,fishControl);place(origins.home);
 const specimen=fishingSpecies.find(s=>s.id==='sardine');
 await FishMarket.recordCatch('release-control',{species:specimen,weight:specimen.mass*specimen.length[0]**3},null,false);
 assert.deepEqual(Ledger.state.fishMarket.hold,{});assert.equal(Ledger.state.coins,fishControl.coins);
 const ice=AccountSchema.fresh(), flush=memoryAccount(e,ice);
 Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,weighedAccount:null,lostCargoId:null});
 place(origins.home);await Freight.start('glacier-ice');
 Freight.update(1319,.2);await flush();
 const revision=Ledger.state.revision, before=Freight.cargoKg;
 Freight.update(5,.2);
 assert.equal(Ledger.state.revision,revision,'Melt must affect live ship displacement before an account checkpoint');
 assert.ok(Freight.cargoKg<before);
 return {rows, extra:{overloadRejected:true,returnedFishNoCoinOrHold:true,iceBeforeSaveKg:[before,Freight.cargoKg],waterplaneM2:plane,source:'Actual hull-dynamics waterplanes + sailing keel-contact kg/(rho*A), not an underway physics test'}};
}
async function checkInsuranceRounding(e){
 const {AccountSchema,Boat,FLEET_SPECS,HARBOURS,Ledger,Shipyard}=e;
 const ship=FLEET_SPECS.find(v=>v.id==='corsair');
 const dock=(port,policy)=>{
  const state=AccountSchema.fresh();
  state.fleet.active=ship.id;state.fleet.owned[ship.id]=true;
  if(policy)state.shipyard[ship.id]={...Shipyard.standard,policy};
  memoryAccount(e,state);
  Object.assign(Boat,{ship,x:port.x,z:port.z});
  return state.coins;
 };
 for(const port of HARBOURS){
  const balance=dock(port);
  assert.equal(Shipyard.insuranceQuote(ship).premium,42,'600 silver at 7% is exactly 42');
  const raced=await Promise.allSettled([
   Shipyard.insure(port.id,ship.id,43),Shipyard.insure(port.id,ship.id,42),Shipyard.insure(port.id,ship.id,42)
  ]);
  assert.deepEqual(raced.map(result=>result.status),['rejected','fulfilled','rejected']);
  assert.match(raced[0].reason.message,/重看一次报价/);
  assert.equal(Ledger.state.coins,balance-42);
  assert.equal(Shipyard.policyOf(ship.id).premium,42);
  const buttonBalance=dock(port);
  const control=button=>({label:button.textContent,disabled:button.disabled});
  assert.deepEqual(await workshop(e,'insure',control),{label:'Insure for 4 deliveries · 42 silver',disabled:false});
  assert.equal(await workshop(e,'insure'),'Hull insured for 4 deliveries. Paid 42 silver.');
  assert.equal(Ledger.state.coins,buttonBalance-42);
  assert.deepEqual(await workshop(e,'insure',control),{label:'Covered · Deliveries left: 4',disabled:true});
  const renewalBalance=dock(port,{remaining:1,total:4,premium:42,insuredValue:600});
  assert.deepEqual(await workshop(e,'insure',control),{label:'Renew for 4 deliveries · 42 silver',disabled:false});
  if(port===HARBOURS[0]){
   document.documentElement.dataset.gameLanguage='zh';
   try{
    assert.deepEqual(await workshop(e,'insure',control),{label:'续保至 4 期 · 42 银币',disabled:false});
    assert.match(await workshop(e,'insure'),/已续保 4 期船险，付了 42 银币。/);
   }finally{document.documentElement.dataset.gameLanguage='en';}
   assert.equal(Ledger.state.coins,renewalBalance-42);
   assert.equal(Shipyard.policyOf(ship.id).remaining,4);
  }
 }
 const oldPolicy={remaining:4,total:4,premium:43,insuredValue:600};
 const oldBalance=dock(HARBOURS[0],oldPolicy);
 await assert.rejects(Shipyard.insure(HARBOURS[0].id,ship.id,42),/还有 4 期/);
 assert.deepEqual(Shipyard.policyOf(ship.id),oldPolicy);
 assert.equal(Ledger.state.coins,oldBalance);
 const junk=FLEET_SPECS.find(v=>v.id==='junk'), state=AccountSchema.fresh();
 state.shipyard[junk.id]={...Shipyard.standard,helm:3,rig:3,hull:1,wardrobe:['indigo','madder']};
 Object.assign(state.finance,{noClaimStreak:1,claimPenalty:1});
 assert.equal(Shipyard.insuranceQuote(junk,state).total,731);
 assert.equal(Shipyard.insuranceQuote(junk,state).premium,51,'50.0004 must still round up');
}

function checkFirstPilotLamps({AccountSchema,Freight,Ledger}){
 const before=AccountSchema.fresh(), cargo={kind:'glass',origin:'home',destination:'cape'};
 const saved=Ledger.state;
 try {
  Ledger.state=before;
  assert.equal(Freight.job(cargo.kind,cargo.origin).kg,140);
  assert.equal(Freight.firstLightBonus,72);
  const conditions=[0,.5,.5949,.595,.599,.59999,.60,.6001,1];
  assert.deepEqual(conditions.map(condition=>Freight.payment({...cargo,condition},before)),[16,32,35,35,35,35,107,107,120]);
  before.freight.lensInstalled=true;
  assert.deepEqual(conditions.map(condition=>Freight.payment({...cargo,condition},before)),[16,32,35,35,35,35,35,35,48],
    'repeat deliveries do not award the first-light bonus');
 } finally { Ledger.state=saved; }
}

// What the sea takes, in silver: torn canvas, a piece of the deck cargo, a basket of fish. Real books throughout.
async function seaCosts(e){
 const {AccountSchema,Boat,FLEET_SPECS,FishMarket,Freight,HARBOURS,Ledger,Shipyard,VoyageSurvival,fishingSpecies}=e;
 const home=HARBOURS.find(p=>p.id==='home'), rows=[];
 for(const ship of FLEET_SPECS){
   const aboard=()=>{
     const state=AccountSchema.fresh();
     state.coins=2000;state.fleet.active=ship.id;state.fleet.owned[ship.id]=true;
     Object.assign(Boat,{ship,x:home.x,z:home.z,u:0,v:0,roll:0,ground:0});
     Object.assign(VoyageSurvival,{canAct:true,epoch:0,flood:0});
     Object.assign(Freight,{voyage:null,sinceSave:0,saving:false,lostCargoId:null,weighedAccount:null});
     return memoryAccount(e,state);
   };
   const canvas=[];
   for(const size of [.55,.8,1]){
     aboard();
     await Ledger.change(d=>{d.shipyard[ship.id]={...Shipyard.fit(ship.id),torn:{sail:0,size,mended:false}};});
     const before=Ledger.state.coins;
     await workshop(e,'canvas');
     assert.equal(Shipyard.fit(ship.id).torn,null);
     canvas.push(before-Ledger.state.coins);
     assert.ok(canvas.at(-1)>0);
   }
   const cargo={};
   for(const kind of ['glass','offshore'])if(kind==='glass'||ship.grade>=Freight.routes.offshore.grade){
     aboard();
     await Ledger.change(d=>{d.freight.lensInstalled=true;d.freight.voyages.offshore=1;});
     await Freight.start(kind);
     const live=Freight.current(),pieces=Freight.pieces(live),due=[Freight.payment(live,Ledger.state)],coins=Ledger.state.coins;
     // A load thrown to leeward heels the boat; it costs nothing until a piece goes.
     Freight.shove(1,.8);for(let i=0;i<20;i++)Freight.slide(live,.1);
     assert.equal(live.shift,.8);assert.equal(Freight.payment(live,Ledger.state),due[0]);
     for(let i=0;i<pieces;i++){
       await Freight.jettison('cargo');
       const left=Ledger.state.freight.cargo;
       assert.equal(left?.lost??pieces,i+1,'the books must follow each piece over the side');
       due.push(left?Freight.payment(left,Ledger.state):0);
     }
     assert.equal(Ledger.state.freight.cargo,null);assert.equal(Ledger.state.coins,coins);
     cargo[kind]=due;
   }
   aboard();
   const cod=fishingSpecies.find(f=>f.id==='sardine');
   for(let i=0;i<4;i++)await FishMarket.recordCatch('basket-'+i,{species:cod,weight:3},null,true);
   const value=Ledger.state.fishMarket.hold.sardine.value;
   await Freight.jettison('catch');
   assert.equal(Ledger.state.fishMarket.hold.sardine,undefined);
   rows.push({ship:ship.id,canvas,cargo,twelveKiloBasket:value});
 }
 return rows;
}
// Lamp oil and glass are sold only while a tower still needs them; lighting one spends them and pays nothing.
async function lightTower(e,tower){
 const before=e.Ledger.state.coins;
 await e.Ledger.change(draft=>{
   for(const id of tower.supplies){assert.ok(draft.provisions[id]>0,id+' must be aboard');draft.provisions[id]--;}
   assert.ok(e.storyRecord.learn(draft.story,tower.relight,'tower:'+tower.sea));
 });
 assert.equal(e.Ledger.state.coins,before);
}
async function checkFarSeaBooks(e){
 const {AccountSchema,Boat,FLEET_SPECS,FishMarket,Freight,HARBOURS,Ledger,PROVISIONS_ITEMS,Provisions,SeaRisk,fishingSpecies,northernTowers,towersWanting}=e;
 const home=HARBOURS.find(p=>p.id==='home'), state=AccountSchema.fresh();
 state.coins=2000;memoryAccount(e,state);
 Object.assign(Boat,{ship:FLEET_SPECS.find(s=>s.id==='corsair'),x:home.x,z:home.z,u:0,v:0});
 Object.assign(Freight,{voyage:null,weighedAccount:null,lostCargoId:null});
 await Ledger.change(d=>{d.fleet.owned.corsair=true;d.fleet.active='corsair';});
 for(const tower of northernTowers){
   assert.ok(SeaRisk.at(...tower.water).level>=2,'canvas and deck cargo are at risk off every tower');
   const price=tower.supplies.reduce((sum,id)=>sum+PROVISIONS_ITEMS[id].price,0),before=Ledger.state.coins;
   for(const id of tower.supplies)await Provisions.buy(id,home.id);
   assert.equal(Ledger.state.coins,before-price);
   await lightTower(e,tower);
 }
 assert.equal(towersWanting('lampOil'),0);
 await assert.rejects(Provisions.buy('lampOil',home.id));
 // The winch rod is bought once; a bluefin too heavy to hoist is lashed alongside and sells by the side.
 const coins=Ledger.state.coins;
 await FishMarket.buy('deep',home.id);
 assert.equal(coins-Ledger.state.coins,94);
 await assert.rejects(FishMarket.buy('deep',home.id));
 const bluefin=fishingSpecies.find(s=>s.id==='bluefin');
 await FishMarket.recordCatch('party',{species:bluefin,weight:110,length:1.86,visualSeed:1},null,true,true);
 assert.equal(FishMarket.lashedFish().kg,110);assert.equal(FishMarket.holdKg(Ledger.state.fishMarket),0);
 const lot=Ledger.state.fishMarket.hold.bluefin,offer=FishMarket.bid(Ledger.state,'home','offshore',lot),purse=Ledger.state.coins;
 assert.equal(lot.value,FishMarket.worth(bluefin,110));
 await FishMarket.sell('bluefin',lot,offer,'home');
 assert.equal(Ledger.state.coins,purse+offer);assert.equal(FishMarket.lashedFish(),null);
}

async function main(){
 const check=process.argv.includes('--check');
 const seeds=check?4:Number(process.argv.find(x=>x.startsWith('--seeds='))?.slice(8)??200);
 assert.ok(Number.isSafeInteger(seeds)&&seeds>=1&&seeds<=1000);
 const e=await sourceHost(), results={};const transactionProbe=await checkTransactions(e);const specialty=await specialtyTrials(e);
 const catchLoad=check ? await checkCatchLoad(e) : undefined;
 if(check){await checkFirstSoup(e);await checkInsuranceRounding(e);checkFirstPilotLamps(e);await seaCosts(e);await checkFarSeaBooks(e);}
 if(process.argv.includes('--goods-only')){console.log(JSON.stringify({transactionProbe,specialty,actualImports:e.sourced},null,2));return;}
 let first;
 for(const k of Object.keys(profiles)){
   const rows=[];
   for(let seed=1;seed<=seeds;seed++)rows.push(await run(e,k,seed));
   first??=rows[0];
   results[k]=summarise(rows);
 }
 const adverse=[];
 for(let seed=1;seed<=seeds;seed++)adverse.push(await run(e,'salvage',seed,true));
 assert.ok(adverse.every(x=>x.recovery!==null&&x.recovery<=10*60&&x.debtClearedAt!==null&&x.counts.salvage===2));
 if(check){
   assert.equal(Object.keys(results).length,5);assert.ok(results.freight.actions.freight>0&&results.fishing.actions.catches>0);
   assert.ok(Object.values(results).every(x=>x.firstUseful.reached===seeds&&x.firstUseful.p50Minutes===0));
 }
 console.log(JSON.stringify({seeds, specialty,transactionProbe,catchLoad,actualImports:e.sourced,openingCash:first.openingCash,firstUsefulPartCoins:first.usefulPartCoins,
   harbourRangeM:first.harbourRangeM,assumptions:{profiles,route:'chart chord at the measured share of hull speed; minutes are the player\'s, with the autopilot glass at each profile\'s pace',
   hours:'6:31 at start, one in-game hour a minute, up to three on a fast passage',
   fishing:'controlled cast/landing rates; feeding ground sampled at boat position (no drift or cast trajectory), original bait prices, species masses and market settlement',
   cash:'wallet at 10/30/60; gross and net are operating entries, exclude loan draw and principal repayments',
   useful:'first working helm upgrade; policy bought only once earned operating net can cover it, via actual workshop button; second vessel quote is checked, never bought',
   recovery:'at valid berth with zero cash/bait and outstanding loan; salvaging access not proof for every world state'},
   strategies:results,recovery:{runs:adverse.length,recovered:adverse.filter(x=>x.recovery!==null).length,
   firstGearAffordableMinutes:distribution(adverse.map(x=>+(x.recovery/60).toFixed(2))),debtClearedMinutes:distribution(adverse.map(x=>+(x.debtClearedAt/60).toFixed(2))),endingBalance:distribution(adverse.map(x=>x.balance[2]))}},null,check?0:2));
}
module.exports={sourceHost,memoryAccount,workshop,checkTransactions,passage,catchWeight,seaCosts,lightTower,autopilotFactor,learnerFactor};
if(require.main===module) main().catch(error=>{console.error(error);process.exitCode=1;});
