#!/usr/bin/env node
'use strict';

// #1065: isolated, read-only observation of a fresh anonymous captain. The
// only game-state changes we send are trusted browser presses/buttons and
// the existing diagnostic advanceFrame used by the shipping smoke harness.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

const PERSONALITIES=['fisher','trader','wanderer','explorer'];
const SEEDS=[1763,801,1649];
const ROW_VERSION=1;
const BUTTON={
  launch:'#launch',chart:'#chart',coasts:'#chart-coasts',waters:'#chart-waters',
  pilot:'#passage-start',pace:'#passage-rate',hand:'#passage-helm',closeChart:'#chart .panel-close',
  office:'#port-office',freight:'#office-tabs [data-office="freight"]',
  accept:'[data-office-key="accept-glass"]',freightPilot:'[data-office-key="pilot"]',
  deliver:'[data-office-key="deliver"]',closeOffice:'#port-office .panel-close',
  cast:'#fish-action',land:'#fish-land'
};
const EXIT={complete:0,operation:1,configuration:2};

function gameURL(file,seed){
 const u=pathToFileURL(path.resolve(file));
 u.search=new URLSearchParams({test:'',voyage:'free',seed:String(seed)});
 return u.href;
}
function options(argv){
 const found={minutes:180,roles:PERSONALITIES.slice(),seeds:SEEDS.slice(),game:null,output:null,
   captures:null,chrome:null,report:null,reviews:null,rate:8};
 for(let i=0;i<argv.length;i++){
  const key=argv[i];
  if(key==='--self-check'){found.selfCheck=true;continue;}
  if(key==='--help'){found.help=true;continue;}
  if(!['--minutes','--role','--seed','--game','--output','--captures','--chrome','--rate','--report','--reviews'].includes(key)||!argv[i+1]||argv[i+1].startsWith('--'))
    throw Error('Unknown/missing option '+key);
  const value=argv[++i];
  switch(key){
   case '--minutes':found.minutes=Number(value);break;
   case '--role':found.roles=value.split(',');break;
   case '--seed':found.seeds=value.split(',').map(Number);break;
   case '--rate':found.rate=Number(value);break;
   default:found[key.slice(2)]=value;
  }
 }
 assert(Number.isInteger(found.minutes)&&found.minutes>=1&&found.minutes<=180,'--minutes: 1–180');
 assert(found.roles.length&&found.roles.every(x=>PERSONALITIES.includes(x))&&new Set(found.roles).size===found.roles.length,'Invalid or duplicate role');
 assert(found.seeds.length&&found.seeds.every(x=>Number.isSafeInteger(x)&&x>0&&x<=0xffffffff)&&new Set(found.seeds).size===found.seeds.length,'Invalid or duplicate seed');
 assert([1,8,24].includes(found.rate),'--rate: 1, 8 or 24');
 return found;
}

function browserSnapshot(){
 const q=window.sailQA;
 const {Boat,Chart,Weather,VoyageSurvival,Ledger,Anchorage,Fishing,Globe,SeaRegions,S,PassagePilot}=q;
 const account=Ledger.state;
 const x=Weather.absX(),z=Weather.absZ(), atHarbour=q.harbourAt(), chart=Chart.target, actualTarget=PassagePilot.target||chart;
 const target=actualTarget?.id && Number.isFinite(actualTarget.x)&&Number.isFinite(actualTarget.z)
   ? {id:actualTarget.id,distanceM:Math.hypot(Globe.dx(x-actualTarget.x),z-actualTarget.z)} : null;
 const root=document.documentElement, pageError=document.getElementById('err')?.textContent.trim();
 const danger=document.getElementById('voyage-danger');
 const dangerText=danger && !danger.hidden && danger.getClientRects().length ? danger.innerText.trim() : null;
 const fish=Fishing.phase;
 const f=account?.freight, cargo=f?.cargo ? {id:f.cargo.id,kind:f.cargo.kind,origin:f.cargo.origin,destination:f.cargo.destination} : null;
 // Watch journal ids from the durable ledger and its current pending spool.
 // These are observations only; never flush, replay or seed the journal.
 const logs=(account?.logbook?.voyages||[]).slice(0,3).flatMap(v=>v.events||[]);
 const pending=q.VoyageLog.pending||[];
 const own=account?.fleet?.owned||{};
 return {simSeconds:S.simT,sailedM:S.dist,x,z,place:atHarbour?.id || SeaRegions.at(x,z)?.id || 'open-sea',
   harbour:atHarbour?.id || null,ship:Boat.ship.id,owned:Object.keys(own).filter(key=>own[key]),
   money:Number.isFinite(account?.coins)?account.coins:null,
   speedMps:Math.hypot(Boat.u,Boat.v), fish, hold:Fishing.held, strikeable:Boolean(Fishing.takeCue()?.ready),
   canLand:Boolean(Fishing.canLand), tension:Fishing.tension, fishSpecies:Fishing.catchFish?.species.id||null,
   railNet:Number.isFinite(Fishing.rail?.netAge),lastFishReason:fish==='lost'?Fishing.message:null,
   underway:q.underway,paused:document.hidden,anchor:Boolean(Anchorage.point),
   pilot:PassagePilot.target?.id||null, target, cargo, sailedState:VoyageSurvival.phase,
   casualtyId:VoyageSurvival.pending?.id || account?.navigation?.casualty?.id || null,
   casualtyReason:VoyageSurvival.pending?.reason || account?.navigation?.casualty?.reason || VoyageSurvival.reason || null,
   grounding:Boolean(Boat.ground),dangerText,halted:q.runtimeHalted,frameNotice:pageError||null,
   clockSlowed:Boolean(S.clockSlowed),scenePresented:root.hasAttribute('data-scene-presented'),
   journal:[...logs,...pending].filter(e=>e?.id).map(({id,label})=>({id,label})),
   choices:[...document.querySelectorAll('button[data-office-key]:enabled, #shore-hooks button:enabled, #relay-watch button:enabled, #mail-watch button:enabled')]
     .filter(e=>e.getClientRects().length).map(e=>e.id||e.dataset.officeKey||e.dataset.hook).filter(Boolean)};
}
function missingBindings(){
 const q=window.sailQA;
 // Fail setup if we're not in the existing anonymous diagnostic page. This
 // checks exposure only; no hook or property in the game is changed.
 const expected={S:'object',Boat:'object',Weather:'object',Chart:'object',Fishing:'object',PassagePilot:'object',
  VoyageSurvival:'object',Ledger:'object',Anchorage:'object',Globe:'object',SeaRegions:'object',VoyageLog:'object',
  harbourAt:'function',runtimeHalted:'boolean',advanceFrame:'function',render:'function'};
 return Object.keys(expected).filter(k=>!q||typeof q[k]!==expected[k]||q[k]===null);
}

function recorder(first){
 const known=new Set(first.journal.map(e=>e.id));
 const seenSpecies=new Set();
 const seenPlaces=new Set([first.place]);
 const warnings=new Map();
 const origin=first.simSeconds;
 let previous=first, ordinal=0, events=[];
 const time=s=>Math.max(0,s.simSeconds-origin);
 function add(state,kind,details={}){events.push({kind,atSeconds:time(state),...details});}
 function observe(s){
   if(s.dangerText && s.dangerText!==previous.dangerText){
     const id='ship-warning-'+ ++ordinal;
     warnings.set(s.dangerText,{id,time:time(s)});
     add(s,'warning',{id,reason:s.dangerText,playerVisible:true});
   }
   // Generic danger text and a later sinking do not establish causation.
   // If the exact casualty reason was visible earlier, link only that text.
   if(s.sailedState!==previous.sailedState){
     if(s.sailedState==='overboard')add(s,'overboard',{id:null,reason:s.casualtyReason,warningId:null});
     if(s.sailedState==='wrecked')add(s,'shipwreck',{id:s.casualtyId,reason:s.casualtyReason,
       warningId:warnings.get(s.casualtyReason)?.id??null});
   }
   if(s.grounding&&!previous.grounding)add(s,'grounded',{reason:null,warningId:null});
   if(s.place!==previous.place&&!seenPlaces.has(s.place)){
     seenPlaces.add(s.place);
     add(s,'novelty',{id:'place:'+s.place});
   }
   for(const e of s.journal){
     if(known.has(e.id))continue;
     known.add(e.id);
     if(e.id.startsWith('fish:'))add(s,'fish-caught',{id:e.id,reason:e.label});
     else if(e.id.startsWith('port:'))add(s,'port-arrival',{id:e.id,reason:e.label});
     else if(!e.id.startsWith('leg:')&&!e.id.startsWith('weather:'))
       add(s,'journal',{id:e.id,reason:e.label});
   }
   if(s.fish==='landed'&&previous.fish!=='landed'&&s.fishSpecies&&!seenSpecies.has(s.fishSpecies)){
     seenSpecies.add(s.fishSpecies);
     add(s,'novelty',{id:'species:'+s.fishSpecies});
   }
   previous=s;
 }
 return {time,observe,add,consume(){const out=events;events=[];return out;}};
}

function visible(page,css){return page.locator(css).first().isVisible();}
async function activate(page,css){
 const target=page.locator(css).first();
 if(!await target.isVisible()||!await target.isEnabled())return false;
 await target.click();
 return true;
}

async function sailTo(page,{id,name,kind},rate){
 await page.keyboard.press('g');
 if(!await visible(page,BUTTON.chart))return {attempted:false,active:false,reason:'chart-not-open'};
 const scope=page.locator(BUTTON.chart);
 try {
   if(kind==='sea')await activate(page,BUTTON.waters);
   else await activate(page,BUTTON.coasts);
   const row=scope.locator('#places button.place').filter({has:page.getByText(name,{exact:true})});
   if(await row.count()!==1||!await row.isVisible()||!await row.isEnabled())
     return {attempted:false,active:false,reason:'destination-not-selectable'};
   await row.click();
   if(await page.evaluate(id=>sailQA.Chart.target?.id!==id,id))
     return {attempted:true,active:false,reason:'destination-did-not-mark'};
   if(await visible(page,BUTTON.pace))await page.locator(BUTTON.pace).selectOption(String(rate));
   const attempted=await activate(page,BUTTON.pilot);
   const active=await page.evaluate(id=>sailQA.PassagePilot.target?.id===id,id);
   return {attempted,active,reason:active?null:'pilot-unavailable-or-rejected'};
 } finally {
   if(await visible(page,BUTTON.chart))await activate(page,BUTTON.closeChart);
 }
}

function strategy(personality,rate){
 let nextNavigation=0, nextFish=105, nextOffice=0, nextMove=0, fishStart=0, fishing=false, held=false, attempt=0, net=null;
 const keyId=()=>personality+'-'+ ++attempt;
 const routeIds=personality==='explorer'?['flying-fish','star-tide','squall-passage','verdant-atoll']:['cape','home'];
 let leg=0;
 async function release(page){
   if(held){await page.keyboard.up('Space');held=false;}
 }
 async function sayAttempt(r,s,action,id,success,reason){
   r.add(s,success?'attempt-succeeded':'attempt-failed',{action,attemptId:id,reason});
 }
 async function navigate(page,s,r){
   if(r.time(s)<nextNavigation||s.pilot||s.grounding||s.anchor)return;
   nextNavigation=r.time(s)+100;
   let id=routeIds[leg%routeIds.length];
   if(id===s.harbour)id=routeIds[++leg%routeIds.length];
   // Resolve existing chart entries by id; the action itself is only the
   // visible directory button and never Chart.select or setPosition.
   const target=await page.evaluate(mark=>{
     const a=sailQA.Chart.places.find(p=>p.id===mark);
     return a && {id:a.id,name:a.name,kind:a.kind};
   },id);
   if(!target)return;
   const move=await sailTo(page,target,rate);
   if(move.attempted)await sayAttempt(r,s,'navigate',keyId(),move.active,move.reason);
   if(move.active)leg++;
 }
 async function trade(page,s,r){
   if(!s.harbour || r.time(s)<nextOffice || s.pilot)return false;
   nextOffice=r.time(s)+45;
   await page.keyboard.press('k');
   if(!await visible(page,BUTTON.office))return false;
   try {
     if(!await activate(page,BUTTON.freight))return false;
     if(s.cargo && s.cargo.destination===s.harbour && await activate(page,BUTTON.deliver)){
       const id=keyId();
       const delivered=await page.waitForFunction(expected=>!sailQA.Ledger.state.freight.cargo &&
          sailQA.Ledger.state.coins>expected,s.money,{timeout:5000}).then(()=>true,e=>{
            if(e.name==='TimeoutError')return false; throw e;
          });
       const observed=await page.evaluate(browserSnapshot);
       await sayAttempt(r,observed,'deliver',id,delivered,delivered?null:'no-delivery-confirmation');
       if(delivered)r.add(observed,'delivery-completed',{id:s.cargo.id,reason:'freight-removed-and-balance-increased'});
       return delivered;
     }
     if(!s.cargo && await activate(page,BUTTON.accept)){
       await page.waitForFunction(()=>!!sailQA.Ledger.state.freight.cargo,null,{timeout:5000});
       const observed=await page.evaluate(browserSnapshot);
       r.add(observed,'cargo-accepted',{id:observed.cargo?.id});
     }
     if(await visible(page,BUTTON.freightPilot) && await page.locator(BUTTON.freightPilot).first().isEnabled()){
       // This is the same onboard freight button as the player's marked passage.
       if(await activate(page,BUTTON.freightPilot)){
         const confirmed=Boolean(await page.evaluate(()=>sailQA.PassagePilot.target));
         await sayAttempt(r,s,'navigate',keyId(),confirmed,confirmed?null:'freight-pilot-not-started');
         return confirmed;
       }
     }
   } finally {
      if(await visible(page,BUTTON.office))await activate(page,BUTTON.closeOffice);
   }
   return false;
 }
 async function fish(page,s,r){
   const now=r.time(s);
   if(!fishing){
     if(now<nextFish||s.harbour||s.grounding)return false;
     if(s.pilot&&!await activate(page,BUTTON.hand))return false;
     await page.keyboard.press('f');
     const entered=await page.evaluate(()=>sailQA.Fishing.phase==='ready');
     if(!entered){nextFish=now+120;return false;}
     fishing=true;fishStart=now;
   }
   const f=await page.evaluate(browserSnapshot);
   if(net&&(f.fish==='landed'||f.fish==='lost'||now-net.at>=1.5&&!f.railNet)){
     const id=net.id;net=null;
     if(f.fish==='landed')await sayAttempt(r,f,'net',id,true,null);
     else if(f.fish==='lost'||f.fish==='fight')await sayAttempt(r,f,'net',id,false,f.lastFishReason||'net-window-ended-without-landing');
   }
   if(!f.underway||f.sailedState!=='aboard'||now-fishStart>=160){
     await release(page);
     if(f.fish!=='off')await page.keyboard.press('f');
     fishing=false;nextFish=now+120;
     return false;
   }
   if(f.fish==='ready'||f.fish==='lost'||f.fish==='landed'){
     await release(page);
     if(now>=nextMove){nextMove=now+3;await activate(page,BUTTON.cast);}
   }else if(f.fish==='bite'&&f.strikeable){
     await release(page);await page.keyboard.press('Space');
   }else if(f.fish==='fight'){
     if(f.canLand&&!f.railNet&&!net){
       await release(page);
       if(await activate(page,BUTTON.land))net={id:keyId(),at:now};
     }else {
       const reel=held?f.tension<.72:f.tension<.46;
       if(reel&&!held){await page.keyboard.down('Space');held=true;}
       if(!reel)await release(page);
     }
   }
   return true;
 }
 return {
   async act(page,s,r){
     if(s.sailedState!=='aboard'||s.halted||!s.underway){
       await release(page);
       return s.sailedState;
     }
     if(personality==='fisher'&&await fish(page,s,r))return 'fishing';
     if(personality==='trader'&&await trade(page,s,r))return 'cargo';
     await navigate(page,s,r);
     if(s.pilot)return 'sailing';
     if(s.anchor)return 'anchored';
     return 'sailing-manual';
   },
   release
 };
}

async function simulateWindow(page,limit){
 // Run the repository's ordinary frame budget. Small bursts give IndexedDB
 // transactions, input and rendering normal event-loop opportunities.
 return page.evaluate(limit=>{
   const q=sailQA, from=q.S.simT;
   for(let count=0;count<120&&q.S.simT-from<limit&&!q.runtimeHalted;count++){
     q.advanceFrame(Math.min(.25,limit),20);
     if(q.VoyageSurvival.phase==='wrecked')break;
   }
   const rendered=q.render();
   return {simulated:q.S.simT-from,rendered:typeof rendered==='boolean'?rendered:null};
 },limit);
}

function minuteSample(state,activity,record,minute,extra={}){
 return {minute,simSeconds:record.time(state),place:state.place,activity,speedMps:state.speedMps,
   speedSource:'boat-horizontal-magnitude',targetId:state.target?.id??null,targetDistanceM:state.target?.distanceM??null,
   money:state.money,heapBytes:extra.heap??null,wanted:null,events:record.consume(),pageErrors:extra.errors||[],
   frameStalled:extra.frameStalled??null,position:{x:state.x,z:state.z},eligibleChoices:null,visibleActionIds:state.choices,
   health:{grounded:state.grounding,phase:state.sailedState,rendererHalted:state.halted,
    frameNotice:state.frameNotice,clockSlowed:state.clockSlowed,sailedM:state.sailedM}};
}

async function playOne(browser,file,personality,seed,settings,helpers){
 const context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',offline:true});
 const game=gameURL(file,seed), errors=[];
 const result={schemaVersion:ROW_VERSION,personality,seed,targetMinutes:settings.minutes,started:false,completed:false,
   samples:[],terminal:null,captureMode:settings.captures?'minute-screenshots':'none'};
 const skipper=strategy(personality,settings.rate);
 let page,session,observer,activity='departure',lastPlace=null,latestSeconds;
 const read=()=>page.evaluate(browserSnapshot);
 try{
   page=await context.newPage();page.setDefaultTimeout(7000);
   page.on('pageerror',e=>errors.push(e.message));
   page.on('crash',()=>errors.push('page crashed'));
   await page.goto(game,{waitUntil:'domcontentloaded',timeout:30000});
   await helpers.waitForVoyageFrame(page);
   await page.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded,null,{timeout:90000});
   const missing=await page.evaluate(missingBindings);
   assert(!missing.length,'Missing QA bindings: '+missing.join(', '));
   assert(await page.evaluate(()=>document.documentElement.hasAttribute('data-manual-frames') &&
     sailQA.Ledger.loaded&&sailQA.VoyageSurvival.loaded&&!sailQA.isVoyagePreview()),'Expected ready ordinary free-voyage QA document');
   const initial=await read();
   assert(!initial.underway,'Fresh anonymous captain must not start at sea');
   assert.equal(initial.harbour,'home','Ordinary captain must start at the home berth');
   await page.locator(BUTTON.launch).click();
   await page.waitForFunction(()=>sailQA.underway);
   const first=await read();lastPlace=first.place;latestSeconds=0;observer=recorder(first);
   session=await context.newCDPSession(page);
   await session.send('Performance.enable');
   result.started=true;
   let minute=0, lastView=first, stagnant=0, renderSamples=0, renderFailures=0, unknownDraw=false;
   const sample=async(state,stalled)=>{
     const {metrics}=await session.send('Performance.getMetrics');
     const heap=metrics.find(m=>m.name==='JSHeapUsedSize')?.value??null;
     result.samples.push(minuteSample(state,activity,observer,minute,{heap,errors:errors.splice(0),frameStalled:stalled}));
     if(settings.captures){
       const name=personality+'-'+seed+'-m'+String(minute).padStart(3,'0')+'.png';
       await page.screenshot({path:path.join(settings.captures,name)});
     }
   };
   await sample(first,null);
   minute++;
   while(minute<=settings.minutes){
     activity=await skipper.act(page,lastView,observer);
     const target=minute*60-observer.time(lastView);
     const simulated=await simulateWindow(page,stepBudget(activity,lastView,target));
     const s=await read(); lastPlace=s.place; latestSeconds=observer.time(s); observer.observe(s);
     if(simulated.simulated<.001)stagnant++;
     else stagnant=0;
     renderSamples++;
     if(simulated.rendered===null)unknownDraw=true;
     if(simulated.rendered===false)renderFailures++;
     if(observer.time(s)+1e-6>=minute*60){
       // Observe progress, not one last frame. Missing evidence must not
       // become a green no-freeze result or a guessed renderer fault.
       const stalled=!unknownDraw&&renderSamples>=2 ?
         renderFailures===0?false:renderFailures===renderSamples?true:null : null;
       await sample(s,stalled);
       minute++;renderSamples=0;renderFailures=0;unknownDraw=false;
     }
     if(s.sailedState==='wrecked'||s.halted||stagnant===5){
       result.terminal={kind:s.sailedState==='wrecked'?'shipwreck':s.halted?'runtime-halted':'clock-stalled',
         atSeconds:observer.time(s),place:s.place,reason:s.casualtyReason||s.frameNotice||null,events:observer.consume(),pageErrors:errors.splice(0)};
       return result;
     }
     if(errors.length && !s.scenePresented){
       result.terminal={kind:'scene-unavailable',atSeconds:observer.time(s),place:s.place,events:observer.consume(),pageErrors:errors.splice(0)};
       return result;
     }
     lastView=s;
   }
   assert(reachedHorizon(result),'Cannot finish before consecutive simulation-minute samples');
   result.completed=true;
   result.terminal={kind:'completed',atSeconds:observer.time(lastView),place:lastView.place,events:observer.consume(),pageErrors:errors.splice(0)};
   return result;
 }catch(e){
   result.terminal={kind:result.started?'runner-error':'setup-failed',reason:e.message,
     atSeconds:observer&&latestSeconds!==undefined?latestSeconds:null,place:lastPlace,events:observer?observer.consume():[],pageErrors:errors.splice(0)};
   return result;
 }finally{
   if(page&&!page.isClosed())await skipper.release(page).catch(()=>{});
   await context.close();
 }
}

function stepBudget(activity,state,remaining){
 // Strikes can expire in well under a normal 5-second navigation batch.
 return Math.min(activity==='fishing'||state.fish!=='off'?.22:5,Math.max(.04,remaining));
}

function reachedHorizon(result){
 return result.started && result.samples.length===result.targetMinutes+1 &&
  result.samples.every((row,minute)=>row.minute===minute && Number.isFinite(row.simSeconds) &&
    row.simSeconds+1e-6>=minute*60);
}

function selfCheck(){
 const launch=new URL(gameURL('output/qa/lonelysail.html',1763));
 assert.equal(launch.protocol,'file:');assert.equal(launch.searchParams.get('voyage'),'free');
 assert.equal(launch.searchParams.get('seed'),'1763');
 assert.deepEqual([...launch.searchParams.keys()],['test','voyage','seed']);
 assert.equal(options([]).roles.length*options([]).seeds.length,12);
 assert.throws(()=>options(['--minutes','181']));assert.throws(()=>options(['--role','trader,trader']));
 const s={journal:[],place:'home',simSeconds:22,sailedState:'aboard'};
 const r=recorder(s);
 const open={...s,place:'cloud-mirror',simSeconds:28,dangerText:'Wave warning'};
 r.observe(open);r.observe({...open,simSeconds:29});r.observe({...open,simSeconds:40,place:'home'});
 r.observe({...open,simSeconds:41,sailedState:'wrecked',casualtyId:'x',casualtyReason:'Another reason'});
 const e=r.consume();
 assert.deepEqual(e.map(x=>x.kind),['warning','novelty','shipwreck']);
 assert.equal(e[2].warningId,null);
 assert.equal(minuteSample({...open,money:null},'sailing',r,1).money,null);
 assert.equal(stepBudget('fishing',{fish:'wait'},5),.22);
 assert.equal(stepBudget('sailing',{fish:'off'},5),5);
 assert.equal(stepBudget('sailing',{fish:'off'},.08),.08);
 const baseRun={started:true,targetMinutes:2,samples:[{minute:0,simSeconds:0},{minute:1,simSeconds:60}]};
 assert(!reachedHorizon(baseRun));
 assert(!reachedHorizon({...baseRun,samples:[...baseRun.samples,{minute:2,simSeconds:119.9}]}));
 assert(!reachedHorizon({...baseRun,samples:[...baseRun.samples,{minute:1,simSeconds:120}]}));
 assert(reachedHorizon({...baseRun,samples:[...baseRun.samples,{minute:2,simSeconds:120}]}));
 assert(!reachedHorizon({...baseRun,started:false,targetMinutes:1}));
 const same=recorder(s);
 same.observe(open);same.observe({...open,simSeconds:50,sailedState:'wrecked',casualtyReason:'Wave warning'});
 assert.equal(same.consume().at(-1).warningId,'ship-warning-1');
 console.log('Playtest sailor collector self-check passed (no browser).');
}

async function main(argv){
 const o=options(argv);
 if(o.help){
   console.log('node tools/playtest-sailor.cjs [--game OFFLINE_QA_HTML] [--role fisher,trader,wanderer,explorer] [--seed 1763,801,1649] [--minutes 180] [--rate 8] [--output FILE.json] [--captures DIR] [--chrome EXEC] [--report FILE.md] [--reviews FILE.json] [--self-check]');
   return;
 }
 if(o.selfCheck){selfCheck();return;}
 const {launchBrowser}=require('./browser.cjs');
 const {waitForVoyageFrame}=require('./game-ready.cjs');
 const file=o.game||require('./qa-build.cjs').qaGamePath();
 if(!fs.statSync(file).isFile())throw Error('Offline diagnostic HTML required');
 if(o.captures)fs.mkdirSync(o.captures,{recursive:true});
 const browser=await launchBrowser(o.chrome?{channel:undefined,executablePath:path.resolve(o.chrome)}:{});
 const runs=[];
 try {
   matrix: for(const personality of o.roles)for(const seed of o.seeds){
     const r=await playOne(browser,file,personality,seed,o,{waitForVoyageFrame});
     runs.push(r);
     // A missing browser or boot contract is shared by all runs, not 12 fake defeats.
     if(!r.started)break matrix;
   }
 }finally{await browser.close();}
 const output=JSON.stringify({schemaVersion:ROW_VERSION,runs},null,2)+'\n';
 if(o.output)fs.writeFileSync(o.output,output,{flag:'wx'});
 else process.stdout.write(output);
 if(o.report){
   const {analyzeRound,renderReport}=require('./playtest-sailor-report.cjs');
   const reviews=o.reviews?JSON.parse(fs.readFileSync(o.reviews,'utf8')):[];
   fs.writeFileSync(o.report,renderReport(analyzeRound(runs,reviews)),{flag:'wx'});
 }
 if(runs.some(r=>!r.completed))process.exitCode=EXIT.operation;
}

module.exports={options,gameURL,recorder,minuteSample,stepBudget,reachedHorizon,simulateWindow,playOne,selfCheck};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=EXIT.configuration;});

