'use strict';

// #1065: isolated, read-only observation of a fresh anonymous captain. The
// only game-state changes we send are trusted browser presses/buttons and
// the existing diagnostic advanceFrame used by the shipping smoke harness.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {performance}=require('node:perf_hooks');
const {createTraderPortWindows}=require('./playtest-sailor-trader-port-windows.cjs');

const PERSONALITIES=['fisher','trader','wanderer','explorer'];
const SEEDS=[1763,801,1649];
const ROW_VERSION=1;
const SCOUT_ROLES=new Set(['wanderer','explorer']);
// An automatic captain wants one depicted upgrade, not every item on the
// desk. Use the actual displayed options and this policy in all worlds.
const DOCK_INTENT={
 fisher:['helm','rig'],trader:['rig','hull'],wanderer:['helm','rig'],explorer:['hull','rig']
};
const BUTTON={
  launch:'#launch',chart:'#chart',coasts:'#chart-coasts',waters:'#chart-waters',
  pilot:'#passage-start',pace:'#passage-rate',closeChart:'#chart .panel-close',
  office:'#port-office',openOffice:'#port-open',freight:'#office-tabs [data-office="freight"]',
  accept:'[data-office-key="accept-glass"]',freightPilot:'[data-office-key="pilot"]',
  deliver:'[data-office-key="deliver"]',closeOffice:'#port-office .panel-close',
  fishOpen:'#fish-open',cast:'#fish-action',land:'#fish-land',fightLoad:'#fish-load',
  fishKit:'#fish-kit',fishBook:'#fish-book[open]',fishBait:'#fish-book[open] #fish-bait',closeFishKit:'#fish-kit-done',
  yard:'#office-tabs [data-office="shipyard"]',
  tackle:'#office-tabs [data-office="tackle"]',shopBait:'#port-office[open] #market-selectedBait',buyBait:'#port-office[open] #market-buy-selectedBait',
  camera:'#nature-camera',shutter:'#nature-shutter',stow:'#nature-stow',climb:'#voyage-climb'
};
const EXIT={complete:0,operation:1,configuration:2};
const LINE_IN_USE=new Set(['cast','wait','retrieve','bite','fight']);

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
  if(!['--minutes','--role','--seed','--game','--output','--captures','--chrome','--rate','--report','--reviews','--look-evidence','--fish-loss-evidence','--witness','--checkpoint'].includes(key)||!argv[i+1]||argv[i+1].startsWith('--'))
    throw Error('Unknown/missing option '+key);
  const value=argv[++i];
  switch(key){
   case '--minutes':found.minutes=Number(value);break;
   case '--role':found.roles=value.split(',');break;
   case '--seed':found.seeds=value.split(',').map(Number);break;
   case '--rate':found.rate=Number(value);break;
   case '--fish-loss-evidence':found.fishLossEvidence=value;break;
   case '--look-evidence':found.lookEvidence=value;break;
   case '--witness':{
    const parts=/^(\d+):(\d+):(.+)$/.exec(value);
    assert(parts&&parts[3].trim(),'--witness requires START:END:NEW_DIRECTORY (game seconds)');
    found.witness={startSeconds:Number(parts[1]),endSeconds:Number(parts[2]),directory:path.resolve(parts[3]),frames:[],captureError:null};
    break;
   }
   default:found[key.slice(2)]=value;
  }
 }
 assert(Number.isInteger(found.minutes)&&found.minutes>=1&&found.minutes<=180,'--minutes: 1–180');
 assert(found.roles.length&&found.roles.every(x=>PERSONALITIES.includes(x))&&new Set(found.roles).size===found.roles.length,'Invalid or duplicate role');
 assert(found.seeds.length&&found.seeds.every(x=>Number.isSafeInteger(x)&&x>0&&x<=0xffffffff)&&new Set(found.seeds).size===found.seeds.length,'Invalid or duplicate seed');
 assert([1,8,24].includes(found.rate),'--rate: 1, 8 or 24');
 if(found.witness){
   const {startSeconds,endSeconds}=found.witness;
   assert(found.roles.length===1&&found.seeds.length===1,'--witness requires one role and seed');
   assert(startSeconds<endSeconds&&endSeconds<=found.minutes*60&&endSeconds-startSeconds<=240,
     '--witness window must be within the run and at most 240 game seconds');
   assert(!found.captures&&!found.lookEvidence&&!found.fishLossEvidence,'--witness must be the only evidence capture');
 }
 if(found.lookEvidence)assert(found.roles.length===1&&SCOUT_ROLES.has(found.roles[0])&&found.seeds.length===1,
   '--look-evidence requires one wanderer/explorer seed');
 if(found.fishLossEvidence)assert(found.fishLossEvidence.trim()&&found.roles.length===1&&found.roles[0]==='fisher'&&found.seeds.length===1,
   '--fish-loss-evidence requires one fisher seed');
 return found;
}

function browserSnapshot(observation=false){
 const observeFishLoss=observation===true||observation?.fishLoss===true;
 const q=window.sailQA;
 const {Boat,Chart,Weather,VoyageSurvival,Ledger,Anchorage,Fishing,Globe,SeaRegions,S,PassagePilot}=q;
 const account=Ledger.state;
 const x=Weather.absX(),z=Weather.absZ(), atHarbour=q.harbourAt(), chart=Chart.target, actualTarget=PassagePilot.target||chart;
 const target=actualTarget?.id && Number.isFinite(actualTarget.x)&&Number.isFinite(actualTarget.z)
   ? {id:actualTarget.id,distanceM:Math.hypot(Globe.dx(x-actualTarget.x),z-actualTarget.z)} : null;
 const root=document.documentElement, pageError=document.getElementById('err')?.textContent.trim();
 const danger=document.getElementById('voyage-danger');
 const dangerText=danger && !danger.hidden && danger.getClientRects().length ? danger.innerText.trim() : null;
 const hudRiskNotice=dangerText && !document.hidden &&
   danger.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true}) &&
   [...danger.getClientRects()].some(r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<window.innerWidth&&r.top<window.innerHeight)
   ? dangerText : null;
 // The orange mark is the visible offset from the center of the heading strip.
 // Do not steer from the private crest model or from an obscured/hidden mark.
 const waveCue=hudRiskNotice?.startsWith('巨浪 ') && !document.querySelector('dialog[open], :popover-open');
 let waveTurn=null;
 if(waveCue){
   const mark=document.getElementById('wave-mark'), tape=document.getElementById('compass-tape');
   if(mark?.checkVisibility({opacityProperty:true,visibilityProperty:true})){
     const m=mark.getBoundingClientRect(), t=tape.getBoundingClientRect();
     if(m.width>0&&m.height>0&&m.left>=Math.max(0,t.left)&&m.right<=Math.min(window.innerWidth,t.right)&&
         m.top>=Math.max(0,t.top)&&m.bottom<=Math.min(window.innerHeight,t.bottom)){
       const x=(m.left+m.right-t.left-t.right)/2;
       // At 3 CSS pixels per degree, leave eight degrees for the rudder to settle.
       if(Math.abs(x)>24)waveTurn=x<0?'a':'d';
     }
   }
 }
 const fish=Fishing.phase;
 const lossNode=observeFishLoss&&fish==='lost'?document.getElementById('fish-message'):null;
 const lossText=lossNode?.getClientRects().length&&lossNode.checkVisibility({opacityProperty:true,visibilityProperty:true})
   ?lossNode.innerText.trim():null;
 // Only pair text with this exact lost state, not an old wait/strike notice.
 const reason=lossText?Fishing.message:null;
 const verifiedLossText=reason&&(lossText===reason||S.clockSlowed&&lossText===reason+' 帧率过低，动作暂时放慢。')?lossText:null;
 const f=account?.freight, cargo=f?.cargo ? {id:f.cargo.id,kind:f.cargo.kind,origin:f.cargo.origin,destination:f.cargo.destination} : null;
 // Watch journal ids from the durable ledger and its current pending spool.
 // These are observations only; never flush, replay or seed the journal.
 const logs=(account?.logbook?.voyages||[]).slice(0,3).flatMap(v=>v.events||[]);
 const caughtEntries=logs.filter(e=>e?.id?.startsWith('fish:'));
 const pending=q.VoyageLog.pending||[];
 const own=account?.fleet?.owned||{};
 const journal=account?.journal;
 const discoveries=Array.isArray(journal?.discoveries)?journal.discoveries.map(d=>d?.id).filter(x=>typeof x==='string'&&x):null;
 let helm;
 if(observation?.checkpointHelm){
   const finite=value=>Number.isFinite(value)?value:null;
   helm={chartTargetId:chart?.id??null,pilotTargetId:PassagePilot.target?.id??null,
     hullRevision:Boat.sailLoadRevision,
     // Read the two airflow vectors (world/boat coordinates, pointing with the flow)
     // and physical helm only when this existing snapshot can become a minute sample.
     hull:Number.isFinite(observation.helmAt)&&S.simT>=observation.helmAt ? {
       trueWindToMps:{x:finite(Boat.tw?.[0]),z:finite(Boat.tw?.[1])},
       apparentWindToMps:{port:finite(Boat.apparent?.[0]),forward:finite(Boat.apparent?.[1])},
       headingRad:finite(Boat.heading),yawRateRadPerSecond:finite(Boat.yawRate),
       sailArea:finite(Boat.area),sheetRad:finite(Boat.sheet),rudderRad:finite(Boat.rudder)
     }:null};
 }
 return {...(helm?{helm}:{}),simSeconds:S.simT,sailedM:S.dist,x,z,place:atHarbour?.id || SeaRegions.at(x,z)?.id || 'open-sea',
   harbour:atHarbour?.id || null,ship:Boat.ship.id,owned:Object.keys(own).filter(key=>own[key]),
   money:Number.isFinite(account?.coins)?account.coins:null,
   speedMps:Math.hypot(Boat.u,Boat.v), fish, hold:Fishing.held, strikeable:Boolean(Fishing.takeCue()?.ready),
   canLand:Boolean(Fishing.canLand), tension:Fishing.tension, fishSpecies:Fishing.catchFish?.species.id||null,
   fishReceipt:fish==='landed'?Fishing.catchFish?.voyageReceipt||null:null,
   ...(observeFishLoss&&fish==='lost'?{fishLossText:verifiedLossText}:{}),
   caughtEntries, railNet:Number.isFinite(Fishing.rail?.netAge),lastFishReason:fish==='lost'?Fishing.message:null,
   underway:q.underway,paused:document.hidden,anchor:Boolean(Anchorage.point),
   pilot:PassagePilot.target?.id||null, target, cargo, sailedState:VoyageSurvival.phase,
   casualtyId:VoyageSurvival.pending?.id || account?.navigation?.casualty?.id || null,
   casualtyReason:VoyageSurvival.pending?.reason || account?.navigation?.casualty?.reason || VoyageSurvival.reason || null,
   grounding:Boolean(Boat.ground),dangerText,hudRiskNotice,waveCue,waveTurn,halted:q.runtimeHalted,frameNotice:pageError||null,
   clockSlowed:Boolean(S.clockSlowed),scenePresented:root.hasAttribute('data-scene-presented'),
   discoveries,journal:[...logs,...pending].filter(e=>e?.id).map(({id,label})=>({id,label})),
   choices:[...document.querySelectorAll('button[data-office-key]:enabled, #shore-hooks button:enabled, #relay-watch button:enabled, #mail-watch button:enabled')]
     .filter(e=>e.getClientRects().length).map(e=>e.id||e.dataset.officeKey||e.dataset.hook).filter(Boolean)};
}
function missingBindings(){
 const q=window.sailQA;
 // Fail setup if we're not in the existing anonymous diagnostic page. This
 // checks exposure only; no hook or property in the game is changed.
 const expected={S:'object',Boat:'object',Weather:'object',Chart:'object',Fishing:'object',PassagePilot:'object',
  VoyageSurvival:'object',Ledger:'object',Anchorage:'object',Globe:'object',SeaRegions:'object',VoyageLog:'object',
  harbourAt:'function',runtimeHalted:'boolean',advanceFrame:'function',render:'function',Naturalist:'object',Shipyard:'object'};
 return Object.keys(expected).filter(k=>!q||typeof q[k]!==expected[k]||q[k]===null);
}

function recorder(first,freightRows,fishLossRows){
 const freightTracker=freightRows ? createTraderPortWindows() : null;
 const known=new Set(first.journal.map(e=>e.id));
 const seenSpecies=new Set();
 const seenDiscoveries=new Set(first.discoveries||[]);
 const seenPlaces=new Set([first.place]);
 const warnings=new Map(),landedReceipts=new Map(),scoredCatches=new Set();
 let currentCast=null;
 const origin=first.simSeconds;
 let previous=first, ordinal=0, events=[];
 const time=s=>Math.max(0,s.simSeconds-origin);
 function finishFreight(){
   const row=freightTracker?.finish();
   if(row)freightRows.push(row);
 }
 function add(state,kind,details={},freight){
   const atSeconds=time(state);
   events.push({kind,atSeconds,...details});
   if(!freightTracker||!freight)return;
   const {confirmation,after}=freight;
   // A later navigation snapshot cannot replace the original desk's receipt berth or cargo.
   const witness={...state,harbour:after.harbour,cargo:after.cargo};
   if(kind==='cargo-accepted'){
     finishFreight();
     freightTracker.accept(atSeconds,witness,confirmation);
   }else if(kind==='delivery-completed'){
     const row=freightTracker.pay(atSeconds,witness,confirmation);
     if(row)freightRows.push(row);
   }
 }
 function castStarted(s,id,result){
   currentCast={id,hookedSpecies:null};
   add(s,'fish-cast',{id,rangeM:result.rangeM,method:result.method,bait:result.baitId});
 }
 function observeFishing(s){
   if(currentCast&&previous.fish==='bite'&&s.fish==='fight'&&!currentCast.hookedSpecies&&s.fishSpecies){
     currentCast.hookedSpecies=s.fishSpecies;
     add(s,'fish-hooked',{id:currentCast.id,item:s.fishSpecies});
   }
   if(currentCast?.hookedSpecies&&s.fish==='landed'&&s.fishSpecies===currentCast.hookedSpecies&&s.fishReceipt){
     const id='fish:'+s.fishReceipt;
     if(!landedReceipts.has(id)){
       landedReceipts.set(id,{castId:currentCast.id,species:s.fishSpecies});
       add(s,'fish-landed',{id,attemptId:currentCast.id,item:s.fishSpecies});
     }
   }
   for(const e of s.caughtEntries||[]){
     const catchInfo=landedReceipts.get(e.id);
     // A wallet change, a pending journal entry or a prefix alone cannot prove
     // this was the fish that actually reached the rail on this run's cast.
     if(!catchInfo||scoredCatches.has(e.id))continue;
     scoredCatches.add(e.id);
     add(s,'fish-caught',{id:e.id,attemptId:catchInfo.castId,item:catchInfo.species,reason:e.label});
   }
   if(fishLossRows&&currentCast&&previous.fish!=='lost'&&s.fish==='lost')fishLossRows.push({
     atSeconds:time(s),from:previous.fish,text:s.fishLossText??null
   });
   if(s.fish==='off'||s.fish==='lost'||(s.fish==='ready'&&previous.fish==='landed'))currentCast=null;
 }
 function observe(s){
   if(freightTracker)freightTracker.observe(time(s),s);
   observeFishing(s);
   if(s.dangerText && s.dangerText!==previous.dangerText){
     const id='ship-warning-'+ ++ordinal;
     warnings.set(s.dangerText,{id,time:time(s)});
     add(s,'warning',{id,reason:s.dangerText,playerVisible:true});
   }
   // Generic danger text and a later sinking do not establish causation.
   // If the exact casualty reason was visible earlier, link only that text.
   if(s.sailedState!==previous.sailedState){
     if(s.sailedState==='overboard')add(s,'overboard',{id:null,reason:s.casualtyReason,warningId:null});
     if(s.sailedState==='wrecked'){
       // Quote the immediately preceding visible HUD sample, never a causal link.
       const atSeconds=time(previous), text=previous.hudRiskNotice;
       const priorHudNotice=previous.sailedState==='aboard'&&previous.ship&&previous.ship===s.ship&&
         previous.place===s.place&&Number.isFinite(s.simSeconds)&&typeof text==='string'&&text.trim()&&Number.isFinite(previous.simSeconds)&&previous.simSeconds>=origin&&atSeconds<time(s)
         ? {source:'visible-voyage-danger',atSeconds,text} : null;
       add(s,'shipwreck',{id:s.casualtyId,reason:s.casualtyReason,warningId:warnings.get(s.casualtyReason)?.id??null,
         ...(priorHudNotice?{priorHudNotice}:{})});
     }
   }
   if(s.grounding&&!previous.grounding)add(s,'grounded',{reason:null,warningId:null});
   if(s.place!==previous.place&&!seenPlaces.has(s.place)){
     seenPlaces.add(s.place);
     add(s,'novelty',{id:'place:'+s.place});
   }
   for(const e of s.journal){
     if(known.has(e.id))continue;
     known.add(e.id);
     if(e.id.startsWith('fish:'))continue;
     if(e.id.startsWith('port:'))add(s,'port-arrival',{id:e.id,reason:e.label});
     else if(!e.id.startsWith('leg:')&&!e.id.startsWith('weather:'))
       add(s,'journal',{id:e.id,reason:e.label});
   }
   // Game-authoritative real record: unframed/disappearing subjects and
   // queued encounter generation have no discovery receipt.
   for(const id of s.discoveries||[]){
     if(seenDiscoveries.has(id))continue;
     seenDiscoveries.add(id);
     add(s,'novelty',{id:'observed:'+id,source:'in-game-journal-discovery'});
   }
   if(s.fish==='landed'&&previous.fish!=='landed'&&s.fishSpecies&&s.fishReceipt&&landedReceipts.has('fish:'+s.fishReceipt)&&!seenSpecies.has(s.fishSpecies)){
     seenSpecies.add(s.fishSpecies);
     add(s,'novelty',{id:'species:'+s.fishSpecies});
   }
   previous=s;
 }
 return {time,observe,add,castStarted,finishFreight,consume(){const out=events;events=[];return out;}};
}

function visible(page,css){return page.locator(css).first().isVisible();}
async function activate(page,css){
 const target=page.locator(css).first();
 if(!await target.isVisible()||!await target.isEnabled())return false;
 await target.click();
 return true;
}

function readChartedBaitPort(fallback){
 const q=window.sailQA;
 let nearest=null,best=Infinity;
 for(const place of q.Chart.places){
   if(place.kind!=='harbour'||(place.id!=='home'&&place.id!=='cape'))continue;
   const row=q.Chart.rows?.get(place.id);
   if(!row?.getClientRects().length||row.disabled||!row.querySelector('.place-range')?.textContent.trim())continue;
   const name=row.querySelector('.place-name')?.textContent.trim();
   if(!name)continue;
   // Same direct distance as the visible directory. This is not a route clearance check.
   const {range}=q.courseTo(place);
   if(Number.isFinite(range)&&(range<best||range===best&&place.id===fallback)){
     nearest={id:place.id,name};best=range;
   }
 }
 return nearest;
}

function readBlockedChartNote({id,previousDraw}){
 const q=window.sailQA, chart=document.getElementById('chart');
 if (!chart?.open || document.hidden || !q?.underway || q.runtimeHalted!==false ||
     q.VoyageSurvival?.phase!=='aboard' || q.QS?.get('voyage')!=='free' ||
     !q.QS.has('test') || q.QS.has('scene') || q.isVoyagePreview?.()!==false ||
     q.PassagePilot?.target || q.Chart?.target?.id!==id ||
     !q.Chart.lastPilot || q.Chart.lastPilot===previousDraw) return null;
 const row=q.Chart.rows?.get(id), start=chart.querySelector('#passage-start');
 if (row?.getAttribute('aria-pressed')!=='true' || !chart.contains(row) ||
     start && !start.matches(':disabled')) return null;
 const note=chart.querySelector('#chart-detail #pilot-note');
 if (!note || note.closest('[aria-hidden="true"], [inert]') ||
     !note.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true})) return null;
 const range=document.createRange();
 range.selectNodeContents(note);
 const lines=[...range.getClientRects()].filter(({width,height})=>width>0&&height>0);
 if (!lines.length || lines.some(({left,right,top,bottom})=>
   left<0||top<0||right>window.innerWidth||bottom>window.innerHeight||
   [.05,.5,.95].some(t=>!note.contains(document.elementFromPoint(left+(right-left)*t,(top+bottom)/2))))) return null;
 const text=Array.from(note.innerText.trim()).slice(0,180).join('');
 return text?{source:'visible-pilot-note',text}:null;
}

function readWaveRefusal(previousText){
 const toast=document.getElementById('toast');
 // The chart hides the toast. Observe its freshly replaced text only once
 // back on the normal HUD, not a previous click or an unchecked guard flag.
 if(document.hidden||document.querySelector('dialog[open]')||!toast?.firstChild||toast.firstChild===previousText||
   !toast.checkVisibility({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true}))return null;
 const {left,top,right,bottom,width,height}=toast.getBoundingClientRect();
 if(width<=0||height<=0||left<0||top<0||right>window.innerWidth||bottom>window.innerHeight)return null;
 const text=toast.innerText.trim();
 return text==='眼下有巨浪 · 请掌舵'?{source:'visible-pilot-refusal',text}:null;
}

async function sailTo(page,{id,name,kind},rate,{restock,witnessWave}={}){
 await page.keyboard.press('g');
 if(!await visible(page,BUTTON.chart))return {attempted:false,active:false,reason:'chart-not-open'};
 const scope=page.locator(BUTTON.chart);
 let previousDraw, previousToast, result;
 try {
   if(kind==='sea')await activate(page,BUTTON.waters);
   else await activate(page,BUTTON.coasts);
   if(restock){
     const port=await page.evaluate(readChartedBaitPort,id);
     if(port)({id,name}=port);
   }
   const row=scope.locator('#places button.place').filter({has:page.getByText(name,{exact:true})});
   if(await row.count()!==1||!await row.isVisible()||!await row.isEnabled())
     return {targetId:id,attempted:false,active:false,reason:'destination-not-selectable'};
   // The selected row repaints the stock note; an unchanged chart draw is not evidence.
   previousDraw=await page.evaluateHandle?.(()=>window.sailQA.Chart.lastPilot).catch(()=>null);
   await row.click();
   if(await page.evaluate(id=>sailQA.Chart.target?.id!==id,id))
     return {targetId:id,attempted:true,active:false,reason:'destination-did-not-mark'};
   if(await visible(page,BUTTON.pace))await page.locator(BUTTON.pace).selectOption(String(rate));
   if(witnessWave)previousToast=await page.evaluateHandle(()=>document.getElementById('toast')?.firstChild??null).catch(()=>null);
   const attempted=await activate(page,BUTTON.pilot);
   const active=await page.evaluate(id=>sailQA.PassagePilot.target?.id===id,id);
   const chartNotice=!active&&!attempted&&previousDraw
     ? await page.evaluate(readBlockedChartNote,{id,previousDraw}).catch(()=>null) : null;
   result={targetId:id,attempted,active,reason:active?null:attempted?'pilot-unavailable-or-rejected':'pilot-control-unavailable',
     ...(chartNotice?{chartNotice}:{})};
 } finally {
   if(previousDraw)await previousDraw.dispose().catch(()=>{});
   try {
     if(await visible(page,BUTTON.chart))await activate(page,BUTTON.closeChart);
     if(previousToast&&result?.attempted&&!result.active){
       const receipt=await page.evaluate(readWaveRefusal,previousToast).catch(()=>null);
       if(receipt)result.pilotWaveRefusal=receipt;
     }
   }finally{
     if(previousToast)await previousToast.dispose().catch(()=>{});
   }
 }
 return result;
}

function readFreightDesk(){
 const q=window.sailQA, panel=document.querySelector('#port-office[open]');
 if(!panel?.querySelector('[data-office="freight"][aria-pressed="true"]')||!q.Ledger.loaded)return null;
 const {freight,finance}=q.Ledger.state, {cargo}=freight;
 const harbour=q.harbourAt()?.id||null;
 const control=(key)=>panel.querySelector('[data-office-key="'+key+'"]');
 const deliver=control('deliver'), card=deliver?.closest('article'), cargoLine=card?.querySelector('.cargo-copy small');
 const status=panel.querySelector('#office-status');
 const name=(id)=>q.Chart.places.find(p=>p.kind==='harbour'&&p.id===id)?.name;
 const start=name(cargo?.origin), end=name(cargo?.destination);
 // The first outbound lamps card alone uses the English Port Office names.
 const englishLamps=card?.lang==='en'&&cargo?.kind==='glass'&&cargo.origin==='home'&&cargo.destination==='cape'&&!freight.lensInstalled;
 const route=start&&end&&(englishLamps?'Setsail Harbor → Beacon Cape':start+' → '+end);
 return {
   harbour,cargo:cargo && {id:cargo.id,kind:cargo.kind,origin:cargo.origin,destination:cargo.destination},
   completed:freight.completed, revision:q.Ledger.state.revision, turn:finance.turn,
   currentEntries:finance.entries.filter(x=>x.turn===finance.turn).map(x=>({label:x.label,amount:x.amount})),
   canAccept:Boolean(control('accept-glass')?.getClientRects().length&&!control('accept-glass').disabled),
   cargoRoute:Boolean(route&&cargoLine?.getClientRects().length&&cargoLine.textContent.startsWith(route+' · ')),
   deliverReady:Boolean(deliver?.getClientRects().length&&!deliver.disabled),
   signal:status?.getClientRects().length?status.textContent.trim():'',
   error:status?.dataset.error==='true'
 };
}

function confirmFreight(action,before,after){
 const unseen={state:'unverified',reason:'no-matching-port-and-ledger-receipt'};
 if(!before||!after||!after.signal||after.signal===before.signal)return unseen;
 if(after.error)return {state:'failed',reason:after.signal};
 if(!before.harbour||after.harbour!==before.harbour||
    ![before.revision,after.revision,before.completed,before.turn].every(Number.isSafeInteger)||
    after.revision<=before.revision)return unseen;
 const cargo=action==='accept-freight'?after.cargo:before.cargo;
 if(!cargo||cargo.kind!=='glass'||typeof cargo.id!=='string'||!cargo.id.trim()||
    typeof cargo.destination!=='string'||!cargo.destination||cargo.origin===cargo.destination)return unseen;
 if(action==='accept-freight'){
   if(before.cargo!==null||!before.canAccept||cargo.origin!==before.harbour||!after.cargoRoute||
      after.deliverReady||after.completed!==before.completed||after.turn!==before.turn)return unseen;
   return {state:'confirmed',cargo};
 }
 if(action!=='deliver'||!before.cargoRoute||!before.deliverReady||cargo.destination!==before.harbour||
    after.cargo!==null||after.completed!==before.completed+1||after.turn!==before.turn+1)return unseen;
 // Treasury.settle posts the positive freight credit and optional loan
 // withholding in the same new turn. A higher wallet alone is not a receipt.
 const rows=after.currentEntries.filter(x=>['港口运费','引航灯运费与亮灯礼金'].includes(x.label)&&
   Number.isSafeInteger(x.amount)&&x.amount>0);
 return rows.length===1?{state:'confirmed',cargo,gross:rows[0].amount}:unseen;
}

async function readFreightResult(page,signal){
 let result;
 try{
   result=await page.waitForFunction(previous=>{
     const box=document.querySelector('#port-office[open] #office-status');
     const line=box?.getClientRects().length?box.textContent.trim():'';
     return Boolean(line&&line!==previous);
   },signal,{timeout:5000});
 }catch(e){
   if(e.name==='TimeoutError')return null;
   throw e;
 }
 await result.dispose();
 return page.evaluate(readFreightDesk);
}

function readEmptyFishingRig(){
 const q=window.sailQA, f=q.Fishing, action=document.querySelector('#fish-action'), notice=document.querySelector('#fish-message');
 if(f.phase!=='ready'||!f.outOfBait||!action?.disabled||!action.getClientRects().length||!notice?.getClientRects().length)return null;
 return {baitId:f.baitId,stock:q.Ledger.state.fishMarket.bait[f.baitId],message:notice.textContent.trim()};
}

function chooseVisibleBait(oldBait){
 const q=window.sailQA, f=q.Fishing;
 const select=document.querySelector('#fish-book[open] #fish-fitting:not([hidden]) #fish-bait');
 if(f.phase!=='ready'||f.baitId!==oldBait||!f.outOfBait||!select?.getClientRects().length||select.disabled)return null;
 // Maintain the player's method, rod and hook. Pick the first already-owned
 // normal consumable from the official fitting selector, not rare live bait.
 const options=Array.from(select.options).filter(option=>!option.disabled).map(option=>option.value);
 const alternate=f.baits.find(b=>b.id!==oldBait&&b.method==='float'&&!b.entryImpact&&options.includes(b.id)&&f.baitInStock(b));
 return alternate?.id||null;
}

async function swapStockFishingBait(page,empty){
 if(!await activate(page,BUTTON.fishKit)||!await visible(page,BUTTON.fishBook))
   return {changed:false,reason:'tackle-panel-unavailable'};
 let bait;
 try{
   bait=await page.evaluate(chooseVisibleBait,empty.baitId);
   if(!bait)return {changed:false,reason:'no-owned-ordinary-bait-in-active-selector'};
   const control=page.locator(BUTTON.fishBait);
   if(!await control.isVisible()||!await control.isEnabled())
     return {changed:false,reason:'bait-selector-unavailable'};
   await control.selectOption(bait);
 }finally{
   if(await visible(page,BUTTON.fishBook))await activate(page,BUTTON.closeFishKit);
 }
 const confirmed=await page.evaluate(bait=>{
   const q=window.sailQA, f=q.Fishing,action=document.querySelector('#fish-action');
   const stock=q.Ledger.state.fishMarket.bait[bait];
   return f.phase==='ready'&&f.baitId===bait&&!f.outOfBait&&action&&!action.disabled&&Number.isSafeInteger(stock)&&stock>0
     ? {id:bait,stock} : null;
 },bait);
 return confirmed?{changed:true,baitId:confirmed.id,stock:confirmed.stock}:{changed:false,reason:'tackle-did-not-enable-cast'};
}

// Buy only the current ordinary bait through the manual harbour tackle shelf.
function readBaitCounter(id){
 const q=window.sailQA, panel=document.querySelector('#port-office[open]');
 const shown=e=>Boolean(e?.getClientRects().length&&!e.closest('[hidden]'));
 const active=panel?.querySelector('[data-office="tackle"][aria-pressed="true"]');
 const select=panel?.querySelector('#market-selectedBait'), buy=panel?.querySelector('#market-buy-selectedBait');
 const status=panel?.querySelector('#office-status');
 const bait=q.Fishing.baits.find(b=>b.id===id&&b.method==='float'&&!b.entryImpact);
 const harbour=q.harbourAt()?.id, a=q.Ledger.state, pack=q.FishMarket?.packSize;
 if(!q.Ledger.loaded||!harbour||!bait||q.Fishing.phase!=='off'||q.Fishing.baitId!==id||
    !shown(panel)||!shown(active)||!shown(select)||!status||select.disabled||
    !Array.from(select.options).some(o=>o.value===id&&!o.disabled))return null;
 return {harbour,id,name:bait.name,pack,price:bait.packPrice,stock:a.fishMarket.bait[id],coins:a.coins,revision:a.revision,
   turn:a.finance.turn,entry:a.finance.entries[0]||null,selected:select.value,optionLabel:select.selectedOptions[0]?.textContent.trim(),
   canBuy:shown(buy)&&!buy.disabled,busy:q.PortOffice.busy,ackVisible:shown(status),
   status:status.textContent.trim(),error:status.dataset.error==='true'};
}

function baitPurchaseReady(before){
 return Boolean(before?.harbour&&before.canBuy&&before.busy===false&&before.status===''&&
   before.id===before.selected&&before.optionLabel===before.name&&
   before.stock===0&&[before.pack,before.price,before.coins,before.revision,before.turn].every(Number.isSafeInteger)&&
   before.pack>0&&before.price>0&&before.coins>=before.price);
}

function confirmBaitRestock(before,after){
 if(!baitPurchaseReady(before)||!after||before.id!==after.id||before.harbour!==after.harbour||
    before.name!==after.name||before.id!==after.selected||after.optionLabel!==after.name||
    after.pack!==before.pack||after.price!==before.price||after.stock!==before.stock+before.pack||
    after.coins!==before.coins-before.price||!Number.isSafeInteger(after.revision)||after.revision<=before.revision||
    after.turn!==before.turn||after.busy!==false||after.error||!after.ackVisible||after.status!==before.name+'已补充。')return null;
 const e=after.entry;
 if(!e||e.turn!==before.turn||e.label!=='购入'+before.name||e.amount!==-before.price||e.balance!==after.coins)return null;
 return {id:before.id,name:before.name,harbour:before.harbour,amount:before.price,stock:after.stock};
}

async function restockBait(page,harbour,id){
 if(!await activate(page,BUTTON.openOffice)||!await visible(page,BUTTON.office))
   return {reason:'bait-counter-unavailable'};
 try {
   if(!await activate(page,BUTTON.tackle))return {reason:'bait-counter-unavailable'};
   const pick=await page.evaluate(readBaitCounter,id);
   if(!pick||pick.harbour!==harbour||pick.stock!==0)return {reason:'no-visible-empty-counter-at-berth'};
   if(pick.selected!==id){
     const select=page.locator(BUTTON.shopBait);
     if(!await select.isVisible()||!await select.isEnabled())return {reason:'bait-option-unavailable'};
     await select.selectOption(id);
   }
   const before=await page.evaluate(readBaitCounter,id);
   if(!baitPurchaseReady(before)||before.harbour!==harbour||before.id!==id)
     return {reason:'bait-not-buyable-once'};
   const buy=page.locator(BUTTON.buyBait).first();
   if(!await buy.isVisible()||!await buy.isEnabled())return {reason:'bait-not-buyable-once'};
   try{await buy.click({timeout:5000});}
   catch(error){if(error.name==='TimeoutError')return {reason:'bait-buy-button-unavailable'};throw error;}
   let ready;
   try{
     // A ledgerchange first refreshes the shelf; only this completed original
     // action then writes the new visible acknowledgment to the office.
     ready=await page.waitForFunction(({revision,ack})=>{
       const q=window.sailQA, status=document.querySelector('#port-office[open] #office-status');
       const line=status?.getClientRects().length?status.textContent.trim():'';
       return !q.PortOffice.busy&&Boolean(line)&&(status.dataset.error==='true'||
         q.Ledger.state.revision>revision&&line===ack);
     },{revision:before.revision,ack:before.name+'已补充。'},{timeout:5000});
   }catch(error){if(error.name==='TimeoutError')return {reason:'no-matching-bait-purchase-receipt'};throw error;}
   await ready.dispose();
   const purchase=confirmBaitRestock(before,await page.evaluate(readBaitCounter,id));
   return purchase?{purchase}:{reason:'no-matching-bait-purchase-receipt'};
 } finally {if(await visible(page,BUTTON.office))await activate(page,BUTTON.closeOffice);}
}

async function castFromReady(page){
 if(!await activate(page,BUTTON.cast))return null;
 let result;
 try {
   // A real float/bottom cast consumes bait in IndexedDB. The stock game
   // allows the visual throw to begin before commit; wait for that write.
   result=await page.waitForFunction(()=>{
     const f=sailQA.Fishing;
     if(f.pendingCast)return false;
     if(f.castError)return {state:'failed',reason:f.castError};
     return f.phase==='cast'&&Number.isFinite(f.throwRange)&&f.throwRange>0 ? {state:'confirmed',rangeM:f.throwRange,method:f.method,baitId:f.baitId}:false;
   },null,{timeout:5000});
 } catch(e){
   if(e.name==='TimeoutError')return {state:'unverified',reason:'no-confirmed-cast'};
   throw e;
 }
 try{return await result.jsonValue();}finally{await result.dispose();}
}

function readBoatOffers(intents){
 const q=window.sailQA;
 if(!q.harbourAt() || !document.querySelector('#port-office[open] [data-office="shipyard"][aria-pressed="true"]'))return null;
 const {Boat,Ledger,Shipyard}=q, account=Ledger.state, ship=Boat.ship, fit=Shipyard.fit(ship.id);
 const offers=[];
 for(const id of intents){
   const control=document.querySelector('#port-office[open] .yard-upgrades [data-shipyard="'+id+'"]');
   const max=Shipyard.fittings[id]?.prices?.length;
   const level=fit[id];
   if(!control?.getClientRects().length||!Number.isInteger(level)||!Number.isInteger(max)||level<0||level>max)return null;
   if(level===max)continue;
   const title=document.getElementById(control.getAttribute('aria-describedby'));
   const name=title && Array.from(title.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
   const price=Shipyard.fittingPrice(ship,id,level);
   if(!name||!Number.isSafeInteger(price)||!Number.isSafeInteger(account.coins))return null;
   offers.push({id,ship:ship.id,level:level+1,name,price,coinsSeen:account.coins,available:!control.disabled,source:'visible-shipyard'});
 }
 return {ship:ship.id,offers};
}

async function observePhoto(page,r,lookProbes,atSeconds){
 const note=(outcome,target)=>lookProbes?.push({atSeconds,outcome,encounterId:target?.lookEncounter??null});
 // Look even if no internal encounter is scheduled, as a player would.
 // Only the game's official shutter can write the discovery. Safety and
 // occlusion gates remain owned by Naturalist.capture.
 await page.keyboard.press('p');
 if(!await visible(page,BUTTON.camera)){note('camera-not-open');return false;}
 try{
   const read=(includeEvidence=false)=>{
     if(!sailQA.Naturalist.active)return includeEvidence?{lookUnknown:true}:null;
     const subject=sailQA.Naturalist.subject();
     const photos=sailQA.Ledger.state.journal.photos;
     if(!Array.isArray(photos))return includeEvidence?{lookUnknown:true}:null;
     if(!subject?.title)return null;
     const target={title:subject.title,count:photos.length,last:photos[0]?.id||null};
     if(includeEvidence&&typeof subject.encounter==='string')target.lookEncounter=subject.encounter;
     return target;
   };
   const target=lookProbes?await page.evaluate(read,true):await page.evaluate(read);
   if(!target||target.lookUnknown){note(target?'unknown':'no-framed-subject');return true;}
   if(!await activate(page,BUTTON.shutter)){note('shutter-not-dispatched',target);return true;}
   await page.waitForFunction(()=>!sailQA.Naturalist.saving,null,{timeout:4000}).catch(e=>{
     if(e.name!=='TimeoutError')throw e;
   });
   const witnesses=await page.evaluate(pre=>{
     const album=sailQA.Ledger.state.journal.photos;
     const photo=album[0];
     return photo && album.length>pre.count && photo.id!==pre.last
       ? {photo:photo.id,title:photo.title} : null;
   },target);
   if(witnesses)r.add(await page.evaluate(browserSnapshot),'photo',{id:witnesses.photo,reason:witnesses.title,source:'in-game-shutter'});
   note(witnesses?'album-saved':'shutter-no-receipt',target);
   return true;
 }finally{await activate(page,BUTTON.stow);}
}


function readSwimHud(){
 const q=window.sailQA, v=q.VoyageSurvival;
 const hud=document.querySelector('#voyage-swim'),climb=document.querySelector('#voyage-climb');
 if(v.phase!=='overboard'||!v.swimmer?.id||v.rescueId!==v.swimmer.id||hud?.hidden||!hud?.getClientRects().length)
   return null;
 const crew=v.swimmer, b=q.Boat;
 return {id:crew.id,visible:true,climbEnabled:Boolean(climb?.getClientRects().length&&!climb.disabled),
   dx:b.x-crew.x,dz:b.z-crew.z,heading:crew.heading,airSeconds:crew.seconds};
}

function readReboard(){
 const q=window.sailQA, v=q.VoyageSurvival, hud=document.querySelector('#voyage-swim');
 return {id:v.rescueId,phase:v.phase,swimmerId:v.swimmer?.id??null,
   swimHudVisible:Boolean(hud&&!hud.hidden&&hud.getClientRects().length),sailArea:q.Boat.area};
}

function swimTowardHull({dx,dz,heading,airSeconds}){
 if(![dx,dz,heading,airSeconds].every(Number.isFinite)||airSeconds<=0||Math.hypot(dx,dz)<.20)return null;
 // The player-facing W maps to swimmer heading and D to its right in
 // VoyageSurvival.swim, even when the boat's own heading has already changed.
 const sin=Math.sin(heading),cos=Math.cos(heading);
 const forward=dx*sin+dz*cos, right=-dx*cos+dz*sin;
 return Math.abs(forward)>=Math.abs(right)?(forward>=0?'w':'s'):(right>=0?'d':'a');
}

function createRescueInput(){
 let held=null, settledUntil=0;
 const climbed=new Set();
 async function release(page){
   if(held){await page.keyboard.up(held);held=null;}
 }
 async function act(page,s,r,keyId){
   const view=await page.evaluate(readSwimHud);
   if(!view){await release(page);return 'overboard';}
   const {id}=view;
   if(view.climbEnabled&&!climbed.has(id)){
     await release(page);
     if(await activate(page,BUTTON.climb)){
       climbed.add(id);
       const attemptId=keyId(),after=await page.evaluate(readReboard);
       if(after.id===id&&after.phase==='aboard'&&after.swimmerId===null&&!after.swimHudVisible){
         // Don't auto-raise canvas or start a route on the same return frame.
         settledUntil=r.time(s)+3;
         r.add(s,'attempt-succeeded',{action:'reboard',attemptId,reason:'same-rescue-id-back-aboard'});
         r.add(s,'reboarded',{id,attemptId,sailArea:after.sailArea,source:'visible-enabled-climb-button'});
         return 'recovering-from-overboard';
       }
       const failed=after.id===id&&after.phase==='overboard'&&after.swimmerId===id&&after.swimHudVisible;
       r.add(s,failed?'attempt-failed':'attempt-unverified',{action:'reboard',attemptId,
         reason:failed?'still-in-water-after-climb':'same-rescue-not-confirmed'});
     }
     return 'overboard';
   }
   const key=view.climbEnabled?null:swimTowardHull(view);
   if(key!==held){
     await release(page);
     if(key){await page.keyboard.down(key);held=key;
       r.add(s,'swim-input',{attemptId:keyId(),item:key,source:'visible-original-swim-hud'});
     }
   }
   return 'overboard';
 }
 return {act,release,settling:(seconds)=>seconds<settledUntil};
}

function watchWave(personality,s){
 return personality==='explorer'&&s.sailedState==='aboard'&&s.underway&&!s.halted&&!s.paused&&
   !s.harbour&&!s.anchor&&!s.grounding&&s.fish==='off';
}

function strategy(personality,rate,lookProbes){
 const rescue=createRescueInput();
 let lowering=false,waveHelm=null,steeredForWave=false;
 async function releaseWave(page){
   if(waveHelm){await page.keyboard.up(waveHelm);waveHelm=null;}
   if(lowering){await page.keyboard.up('s');lowering=false;}
 }
 async function faceWave(page,s,r){
   const pressed=[];
   if(!lowering){await page.keyboard.down('s');lowering=true;pressed.push('s');}
   if(waveHelm&&s.waveTurn!==waveHelm){await page.keyboard.up(waveHelm);waveHelm=null;}
   // A crossing or missing mark ends the one turn; do not chase the
   // compass across the bow while the same continuous warning is up.
   if(!steeredForWave&&s.waveTurn){
     await page.keyboard.down(s.waveTurn);waveHelm=s.waveTurn;steeredForWave=true;pressed.push(waveHelm);
   }
   // This is a dispatched player input, never a successful manoeuvre or a scored discovery.
   if(pressed.length)r.add(s,'wave-helm-input',{keys:pressed,source:'visible-voyage-danger'});
 }

 // Let the first leg leave the harbour before looking for a normal cast.
 let nextNavigation=0, nextFish=20, nextOffice=0, nextMove=0, fishStart=0, fishing=false, retainingFight=false, held=false, attempt=0, net=null;
 let baitNeed=null;
 const keyId=()=>personality+'-'+ ++attempt;
 const routeIds=personality==='explorer'?['flying-fish','star-tide','squall-passage','verdant-atoll']:['cape','home'];
 let leg=0,nextLook=100,nextYard=65,quote=null,returnDeskBerth=null;
 async function viewDockWishes(page,s,r){
   const now=r.time(s);
   if(!s.harbour||s.pilot||s.fish!=='off'||now<nextYard)return;
   nextYard=now+240;
   await page.keyboard.press('k');
   if(!await visible(page,BUTTON.office))return;
   try {
     if(!await activate(page,BUTTON.yard))return;
     quote=await page.evaluate(readBoatOffers,DOCK_INTENT[personality]);
     // Quotes only. We haven't validated the separate buy-and-confirm loop.
     if(quote?.offers[0]){
       const lead=quote.offers[0];
       r.add(s,'wish-observed',{id:'shipyard:'+lead.ship+':'+lead.id+':'+lead.level,
        item:lead.name,amount:lead.price,reason:'role-priority-from-visible-real-shop'});
     }
   }finally {await activate(page,BUTTON.closeOffice);}
 }
 async function releaseFishing(page){
   if(held){await page.keyboard.up('Space');held=false;}
 }
 async function sayAttempt(r,s,action,id,success,reason,details){
   r.add(s,success?'attempt-succeeded':'attempt-failed',{action,attemptId:id,reason,...details});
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
   // Running out of bait is a supply trip, not the next leg of the scenic circuit.
   const restock=Boolean(baitNeed&&!baitNeed.tried&&!s.harbour);
   const witnessWave=personality==='explorer'&&s.hudRiskNotice?.startsWith('巨浪 ');
   const move=await sailTo(page,target,rate,{restock,witnessWave});
   const targetId=move.targetId??id;
   if(move.attempted)await sayAttempt(r,s,'navigate',keyId(),move.active,move.reason,{
     targetId,...(move.pilotWaveRefusal?{pilotWaveRefusal:move.pilotWaveRefusal}:{})
   });
   // Only an observed UI blocker, not a dispatched or failed voyage.
   else if(!move.active)r.add(s,'navigation-ui-unverified',{targetId,harbour:s.harbour,reason:move.reason,
      ...(move.chartNotice?{chartNotice:move.chartNotice}:{})});
   // An explorer can follow the chart's visible advice and try the next listed sea.
   // A disabled button on its own could just be light wind; keep that destination.
   const otherMark=personality==='explorer'&&move.chartNotice?.text.includes('换个航标');
   if(targetId===id&&(move.active||otherMark))leg++;
 }
 async function trade(page,s,r){
   const recheck=returnDeskBerth!==null&&returnDeskBerth===s.harbour;
   returnDeskBerth=null; // one next dispatch only, never another berth
   if(!s.harbour || (!recheck&&r.time(s)<nextOffice) || s.pilot)return false;
   nextOffice=r.time(s)+45;
   if(!await activate(page,BUTTON.openOffice)||!await visible(page,BUTTON.office))return false;
   try {
     if(!await activate(page,BUTTON.freight))return false;
     const before=await page.evaluate(readFreightDesk);
     if(!before)return false;
     let cargo=before.cargo, action=null;
     if(cargo?.kind==='glass'&&cargo.destination===before.harbour&&before.deliverReady&&await activate(page,BUTTON.deliver)){
       action='deliver';
     }else if(cargo===null&&before.canAccept&&await activate(page,BUTTON.accept)){
       action='accept-freight';
     }
     if(action){
       const attemptId=keyId(), after=await readFreightResult(page,before.signal);
       const confirmation=confirmFreight(action,before,after);
       const now=await page.evaluate(browserSnapshot);
       if(confirmation.state==='unverified'){
         r.add(now,'attempt-unverified',{action,attemptId,reason:confirmation.reason});
         return false;
       }
       if(confirmation.state==='failed'){
         await sayAttempt(r,now,action,attemptId,false,confirmation.reason);
         return false;
       }
       await sayAttempt(r,now,action,attemptId,true,null);
       cargo=confirmation.cargo;
       r.add(now,action==='deliver'?'delivery-completed':'cargo-accepted',{
         id:cargo.id,origin:cargo.origin,destination:cargo.destination,
         ...(action==='deliver'?{amount:confirmation.gross,reason:'new-freight-counter-and-ledger-receipt'}:{})
       },{confirmation,after});
       if(action==='deliver'){
         // Give the next ordinary harbour turn a chance to collect a return load
         // before the generic route leaves port. The real desk still decides.
         if(now.harbour===cargo.destination&&now.cargo===null)returnDeskBerth=now.harbour;
         return true;
       }
     }
     // Ground truth is the pilot's actual target after the existing port UI,
     // not the chart mark, a different pilot target or a button click.
     if(cargo?.kind==='glass'&&cargo.origin===before.harbour&&await activate(page,BUTTON.freightPilot)){
       const now=await page.evaluate(browserSnapshot);
       const confirmed=now.pilot===cargo.destination;
       r.add(now,confirmed?'attempt-succeeded':'attempt-failed',{
         action:'navigate',attemptId:keyId(),id:cargo.destination,
         reason:confirmed?'port-office-actual-pilot':'freight-pilot-destination-not-active'
       });
       return confirmed;
     }
     return false;
   } finally {
      if(await visible(page,BUTTON.office))await activate(page,BUTTON.closeOffice);
   }
 }
 async function fish(page,s,r){
   const now=r.time(s);
   if(baitNeed)return s.fish==='off'?false:'supplies-needed';
   if(!fishing){
     if(now<nextFish||s.harbour||s.grounding||s.anchor)return false;
     // The same player-facing entry stops cruise control itself, retaining
     // ordinary wind/current drift and preserving the selected sail area.
     if(!await activate(page,BUTTON.fishOpen))return false;
   }
   const f=await page.evaluate(browserSnapshot);
   if(!fishing){
     if(f.fish!=='ready'){nextFish=now+120;return false;}
     fishing=true;retainingFight=false;fishStart=now;
   }
   if(net&&(f.fish==='landed'||f.fish==='lost'||now-net.at>=1.5&&!f.railNet)){
     const id=net.id;net=null;
     if(f.fish==='landed')await sayAttempt(r,f,'net',id,true,null);
     else if(f.fish==='lost'||f.fish==='fight')await sayAttempt(r,f,'net',id,false,f.lastFishReason||'net-window-ended-without-landing');
   }
   const timeToMove=now-fishStart>=160;
   if(timeToMove){
     // This is the skipper's relocation time, not a game deadline. Finish
     // one visibly active, already-held fight; don't start another cast.
     retainingFight=Boolean(f.underway&&f.sailedState==='aboard'&&!f.halted&&!f.paused&&!f.grounding&&
       f.fish==='fight'&&f.fishSpecies&&(retainingFight||held&&f.hold)&&await visible(page,BUTTON.fightLoad));
   }
   if(!f.underway||f.sailedState!=='aboard'||(timeToMove&&!retainingFight)){
     await releaseFishing(page);
     if(f.fish!=='off')await page.keyboard.press('f');
     fishing=false;retainingFight=false;nextFish=now+120;
     return false;
   }
   let castConfirmed=false;
   if(f.fish==='ready'||f.fish==='lost'||f.fish==='landed'){
     await releaseFishing(page);
     if(now>=nextMove){
       nextMove=now+3;
       if(f.fish!=='ready')await activate(page,BUTTON.cast); // Return/reset is not a new throw.
       else {
         const empty=await page.evaluate(readEmptyFishingRig);
         if(empty){
           const change=await swapStockFishingBait(page,empty);
           const after=await page.evaluate(browserSnapshot);
           if(!change.changed){
             r.add(after,'fishing-supplies-needed',{id:keyId(),item:empty.baitId,stock:empty.stock,reason:change.reason,notice:empty.message});
             // Don't mark phantom fishing or keep reopening the same empty
             // tackle. A supply return/purchase is a separate player action.
             baitNeed={id:empty.baitId,tried:false};fishing=false;
             const stow=await activate(page,BUTTON.fishOpen);
             const confirmed=stow&&await page.evaluate(()=>window.sailQA.Fishing.phase==='off');
             if(!confirmed)r.add(after,'attempt-unverified',{
               action:'stow-rod',attemptId:keyId(),reason:'cannot-stow-after-bait-shortage'
             });
             return 'supplies-needed';
           }
           r.add(after,'bait-changed',{id:keyId(),from:empty.baitId,item:change.baitId,previousStock:empty.stock,stock:change.stock,notice:empty.message,
             reason:'ordinary-owned-bait-via-tackle'});
         }
         const result=await castFromReady(page);
         if(result){
           const id=keyId(), observed=await page.evaluate(browserSnapshot);
           if(result.state==='confirmed'){
             castConfirmed=true;
             r.castStarted(observed,id,result);
             await sayAttempt(r,observed,'cast',id,true,null);
           }else if(result.state==='failed')await sayAttempt(r,observed,'cast',id,false,result.reason);
           else r.add(observed,'attempt-unverified',{action:'cast',attemptId:id,reason:result.reason});
         }
       }
     }
   }else if(f.fish==='bite'&&f.strikeable){
     await releaseFishing(page);await page.keyboard.press('Space');
     r.observe(await page.evaluate(browserSnapshot));
   }else if(f.fish==='fight'){
     if(f.canLand&&!f.railNet&&!net){
       await releaseFishing(page);
       if(await activate(page,BUTTON.land))net={id:keyId(),at:now};
     }else {
       const reel=held?f.tension<.72:f.tension<.46;
       if(reel&&!held){await page.keyboard.down('Space');held=true;}
       if(!reel)await releaseFishing(page);
     }
   }
   return castConfirmed||LINE_IN_USE.has(f.fish)?'fishing':'preparing-fishing';
 }
 return {
   async act(page,s,r){
     // A briefly obscured marker is not a new wave. Wait for an actual gap
     // in the published HUD warning before permitting another turn.
     if(steeredForWave&&!s.paused&&!s.dangerText?.startsWith('巨浪 '))steeredForWave=false;
     if(watchWave(personality,s)&&s.waveCue&&!s.pilot&&!rescue.settling(r.time(s))){
       await faceWave(page,s,r);
       return 'sailing-manual';
     }
     if(lowering||waveHelm)await releaseWave(page);
     if(s.sailedState==='overboard'&&!s.halted&&s.underway){
       await releaseFishing(page);
       fishing=false;retainingFight=false;net=null;
       return rescue.act(page,s,r,keyId);
     }
     await rescue.release(page);
     if(s.sailedState!=='aboard'||s.halted||!s.underway){
       await releaseFishing(page);
       return s.sailedState;
     }
     if(rescue.settling(r.time(s)))return 'recovering-from-overboard';
     if(personality==='fisher'){
       if(baitNeed&&!baitNeed.tried&&s.harbour&&!s.pilot&&s.fish==='off'){
         baitNeed.tried=true; // No repeat click on disabled, hidden or unconfirmed purchases.
         const {purchase,reason}=await restockBait(page,s.harbour,baitNeed.id);
         const after=await page.evaluate(browserSnapshot);
         if(purchase){
           r.add(after,'purchase',{id:keyId(),item:purchase.name,amount:purchase.amount,baitId:purchase.id,stock:purchase.stock,
             harbour:purchase.harbour,reason:'ordinary-bait-dock-receipt'});
           baitNeed=null;
           return 'resupplying';
         }
         r.add(after,'bait-restock-unverified',{id:keyId(),item:baitNeed.id,harbour:s.harbour,reason});
       }
       const activity=await fish(page,s,r);
       if(activity)return activity;
     }
     if(personality==='trader'&&await trade(page,s,r))return 'cargo';
     if(s.fish==='off')await viewDockWishes(page,s,r);
     if(SCOUT_ROLES.has(personality)&&!s.harbour&&s.fish==='off'&&r.time(s)>=nextLook){
       const atSeconds=r.time(s);
       nextLook=atSeconds+130;
       if(await observePhoto(page,r,lookProbes,atSeconds))return 'observing';
     }
     await navigate(page,s,r);
     if(s.pilot)return 'sailing';
     if(s.anchor)return 'anchored';
     return 'sailing-manual';
   },
   async release(page){await releaseWave(page);await releaseFishing(page);await rescue.release(page);},
   wishes(s){
     if(!quote||quote.ship!==s.ship)return null;
     return quote.offers.slice(0,1);
   }
 };
}

async function simulateWindow(page,limit,noticeWave=false){
 // Run the repository's ordinary frame budget. Small bursts give IndexedDB
 // transactions, input and rendering normal event-loop opportunities.
 return page.evaluate(({limit,noticeWave})=>{
   const q=sailQA, from=q.S.simT, phase=q.VoyageSurvival.phase;
   const warning=noticeWave?document.getElementById('voyage-danger'):null;
   for(let count=0;count<120&&q.S.simT-from<limit&&!q.runtimeHalted;count++){
     q.advanceFrame(Math.min(.25,limit),20);
     if(q.VoyageSurvival.phase==='wrecked'||phase==='aboard'&&q.VoyageSurvival.phase==='overboard')break;
     // Let the normal frame draw a newly published HUD cue before the next
     // input, rather than jumping another five simulated seconds over it.
     if(warning&&!warning.hidden&&warning.textContent.startsWith('巨浪 '))break;
   }
   const rendered=q.render();
   return {simulated:q.S.simT-from,rendered:typeof rendered==='boolean'?rendered:null};
 },{limit,noticeWave});
}

function minuteSample(state,activity,record,minute,extra={}){
 return {minute,simSeconds:record.time(state),wallSeconds:extra.wallSeconds??null,place:state.place,activity,speedMps:state.speedMps,
   speedSource:'boat-horizontal-magnitude',targetId:state.target?.id??null,targetDistanceM:state.target?.distanceM??null,
   money:state.money,heapBytes:extra.heap??null,
   wanted:extra.wishes?extra.wishes.map(o=>o.name+' L'+o.level+' · '+o.price+' 银币'):null,
   observedOffers:extra.wishes??null,events:record.consume(),pageErrors:extra.errors||[],
   frameStalled:extra.frameStalled??null,position:{x:state.x,z:state.z},eligibleChoices:null,visibleActionIds:state.choices,
   health:{grounded:state.grounding,phase:state.sailedState,rendererHalted:state.halted,
    frameNotice:state.frameNotice,clockSlowed:state.clockSlowed,sailedM:state.sailedM}};
}

async function witnessFrame(page,witness,atSeconds,rendered){
 // Only sample the frame already drawn by the ordinary loop. Do not insert
 // steps to meet this cadence: missing or sparse frames stay visible in the index.
 if(rendered!==true||atSeconds<witness.startSeconds||atSeconds>witness.endSeconds||
   atSeconds-(witness.frames.at(-1)?.atSeconds??-Infinity)<2)return;
 const file='frame-'+String(witness.frames.length+1).padStart(3,'0')+'.png';
 try{
   await page.screenshot({path:path.join(witness.directory,file),timeout:3000});
   witness.frames.push({file,atSeconds});
 }catch(error){
   // Unavailable evidence does not mean the game halted.
   witness.captureError=error.message;
 }
}

function openCheckpoint(o,file){
 if(!o.checkpoint)return null;
 const resolve=p=>path.join(fs.realpathSync(path.dirname(path.resolve(p))),path.basename(p));
 const target=resolve(o.checkpoint);
 assert(![file,o.output,o.report,o.reviews,o.lookEvidence,o.fishLossEvidence].some(p=>p&&fs.existsSync(path.dirname(path.resolve(p)))&&resolve(p)===target),
   '--checkpoint needs a new, separate private file');
 const fd=fs.openSync(target,'wx',0o600);
 let failed=false;
 const write=row=>{
   if(failed)return;
   try{fs.appendFileSync(fd,JSON.stringify(row)+'\n');}
   catch(error){
     failed=true;
     console.warn('Sailor checkpoint incomplete; voyage and scoring unchanged: '+error.message);
   }
 };
 write({type:'plan',schemaVersion:ROW_VERSION,roles:o.roles,seeds:o.seeds,targetMinutes:o.minutes,rate:o.rate});
 return {write,close:()=>fs.closeSync(fd)};
}

async function playOne(browser,file,personality,seed,settings,helpers){
 const startWall=performance.now();
 const game=gameURL(file,seed), errors=[];
 const result={schemaVersion:ROW_VERSION,personality,seed,targetMinutes:settings.minutes,started:false,completed:false,
   samples:[],terminal:null,captureMode:settings.captures?'minute-screenshots':'none'};
 const skipper=strategy(personality,settings.rate,settings.lookProbes);
 let context,page,session,observer,playWall=null,activity='departure',lastPlace=null,latestSeconds;
 const read=(helmAt=null)=>helpers.checkpoint
   ? page.evaluate(browserSnapshot,{checkpointHelm:true,helmAt,fishLoss:Boolean(settings.fishLossRows)})
   : settings.fishLossRows?page.evaluate(browserSnapshot,true):page.evaluate(browserSnapshot);
 try{
   context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',offline:true});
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
   const first=await read();lastPlace=first.place;latestSeconds=0;
   if(personality==='trader')result.traderPortWindows=[];
   observer=recorder(first,result.traderPortWindows,settings.fishLossRows);
   playWall=performance.now();
   session=await context.newCDPSession(page);
   await session.send('Performance.enable');
   result.started=true;
   let minute=0, lastView=first, stagnant=0, renderSamples=0, renderFailures=0, unknownDraw=false;
   const sample=async(state,stalled,prior)=>{
     const {metrics}=await session.send('Performance.getMetrics');
     const heap=metrics.find(m=>m.name==='JSHeapUsedSize')?.value??null;
     result.samples.push(minuteSample(state,activity,observer,minute,{
       heap,errors:errors.splice(0),frameStalled:stalled,wishes:skipper.wishes(state),wallSeconds:(performance.now()-playWall)/1000
     }));
     if(helpers.checkpoint){
       const {chartTargetId,pilotTargetId,hullRevision,hull}=state.helm;
       // Only publish wind/helm after a new sail-forces update in the ordinary window.
       const priorRevision=prior?.helm.hullRevision;
       const fresh=Number.isInteger(hullRevision)&&Number.isInteger(priorRevision)&&hullRevision>priorRevision&&
         state.underway&&state.sailedState==='aboard'&&!state.paused&&!state.halted;
       helpers.checkpoint.write({type:'minute',personality,seed,sample:result.samples.at(-1),
         helm:{chartTargetId,pilotTargetId,hull:fresh?hull:null}});
     }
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
     const lookout=watchWave(personality,lastView), budget=stepBudget(activity,lastView,target);
     const simulated=await simulateWindow(page,lookout&&lastView.waveCue?Math.min(.5,budget):budget,lookout&&!lastView.waveCue);
     const s=await read(first.simSeconds+minute*60-1e-6);
     lastPlace=s.place; latestSeconds=observer.time(s); observer.observe(s);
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
       await sample(s,stalled,simulated.simulated>0?lastView:undefined);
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
     if(settings.witness&&!settings.witness.captureError)await witnessFrame(page,settings.witness,latestSeconds,simulated.rendered);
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
   const endPlayWall=performance.now();
   observer?.finishFreight();
   if(page&&!page.isClosed())await skipper.release(page).catch(()=>{});
   if(context)await context.close();
   const endWall=performance.now();
   // Runtime planning metrics: no wall-clock field participates in minute
   // eligibility, sampling gates, game progress or acceptance scoring.
   result.timing={setupWallSeconds:((playWall??endPlayWall)-startWall)/1000,
     playWallSeconds:playWall===null?null:(endPlayWall-playWall)/1000,
     cleanupWallSeconds:(endWall-endPlayWall)/1000,totalWallSeconds:(endWall-startWall)/1000,
     simulatedSeconds:result.terminal?.atSeconds??null};
 }
}

function stepBudget(activity,state,remaining){
 // Strikes can expire in well under a normal 5-second navigation batch.
 return Math.min(activity==='fishing'||state.fish!=='off'||state.sailedState==='overboard'?.22:5,Math.max(.04,remaining));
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
   console.log('node tools/playtest-sailor.cjs [--game OFFLINE_QA_HTML] [--role fisher,trader,wanderer,explorer] [--seed 1763,801,1649] [--minutes 180] [--rate 8] [--output FILE.json] [--captures DIR] [--chrome EXEC] [--report FILE.md] [--reviews FILE.json] [--fish-loss-evidence PRIVATE.json] [--witness START:END:NEW_DIRECTORY] [--checkpoint NEW_PRIVATE.ndjson] [--self-check]');
   console.log('--checkpoint contains anonymous test-save observations, including separate chart and pilot targets. Read complete newline-terminated records after an interruption; a missing terminal means the outcome is unknown, not a completed or failed run.');
   return;
 }
 if(o.selfCheck){selfCheck();return;}
 if(o.lookEvidence){
   assert(![o.output,o.report,o.reviews,o.game].some(p=>p&&path.resolve(p)===path.resolve(o.lookEvidence))&&
     !fs.existsSync(o.lookEvidence),'--look-evidence needs a new, separate private path');
   o.lookProbes=[];
 }
 if(o.fishLossEvidence){
   assert(![o.output,o.report,o.reviews,o.game].some(p=>p&&path.resolve(p)===path.resolve(o.fishLossEvidence))&&
     !fs.existsSync(o.fishLossEvidence),'--fish-loss-evidence needs a new, separate private path');
   o.fishLossRows=[];
 }
 const {launchBrowser}=require('./browser.cjs');
 const {waitForVoyageFrame}=require('./game-ready.cjs');
 const file=o.game||require('./qa-build.cjs').qaGamePath();
 if(!fs.statSync(file).isFile())throw Error('Offline diagnostic HTML required');
 if(o.captures)fs.mkdirSync(o.captures,{recursive:true});
 if(o.witness)fs.mkdirSync(o.witness.directory,{mode:0o700});
 const startWall=performance.now();
 const checkpoint=openCheckpoint(o,file), runs=[];
 let browser;
 try {
   browser=await launchBrowser(o.chrome?{channel:undefined,executablePath:path.resolve(o.chrome)}:{});
   matrix: for(const personality of o.roles)for(const seed of o.seeds){
     const r=await playOne(browser,file,personality,seed,o,{waitForVoyageFrame,checkpoint});
     runs.push(r);
     checkpoint?.write({type:'terminal',personality,seed,started:r.started,completed:r.completed,terminal:r.terminal});
     // A missing browser or boot contract is shared by all runs, not 12 fake defeats.
     if(!r.started)break matrix;
   }
 }finally{
   try{if(browser)await browser.close();}
   finally{checkpoint?.close();}
 }
 const timing={totalWallSeconds:(performance.now()-startWall)/1000,
   simulatedSeconds:runs.reduce((n,r)=>n+(r.timing.simulatedSeconds??0),0),
   startedRuns:runs.filter(r=>r.started).length,completedRuns:runs.filter(r=>r.completed).length};
 const output=JSON.stringify({schemaVersion:ROW_VERSION,timing,runs},null,2)+'\n';
 if(o.output)fs.writeFileSync(o.output,output,{flag:'wx'});
 else process.stdout.write(output);
 if(o.report){
   const {analyzeRound,renderReport}=require('./playtest-sailor-report.cjs');
   const reviews=o.reviews?JSON.parse(fs.readFileSync(o.reviews,'utf8')):[];
   fs.writeFileSync(o.report,renderReport(analyzeRound(runs,reviews),runs),{flag:'wx'});
 }
 // A missing probe is not evidence of no encounters. This file is outside the score/report.
 if(o.lookEvidence){
   const run=runs[0], rows=o.lookProbes;
   fs.writeFileSync(o.lookEvidence,JSON.stringify({scope:'camera-probes-only',role:o.roles[0],seed:o.seeds[0],
     completedRun:run.completed,observations:rows.length?rows:null},null,2)+'\n',{flag:'wx',mode:0o600});
 }
 if(o.fishLossEvidence){
   const run=runs[0], rows=o.fishLossRows;
   fs.writeFileSync(o.fishLossEvidence,JSON.stringify({scope:'fishing-loss-notices-only',role:'fisher',seed:o.seeds[0],
     completedRun:run.completed,observations:rows.length?rows:null},null,2)+'\n',{flag:'wx',mode:0o600});
 }
 if(o.witness){
   const {directory,startSeconds,endSeconds,frames,captureError}=o.witness;
   fs.writeFileSync(path.join(directory,'witness.json'),JSON.stringify({
     scope:'drawn-frames-only',role:o.roles[0],seed:o.seeds[0],startSeconds,endSeconds,frames,captureError
   },null,2)+'\n',{flag:'wx',mode:0o600});
 }
 if(runs.some(r=>!r.completed))process.exitCode=EXIT.operation;
}

module.exports={browserSnapshot,options,gameURL,recorder,minuteSample,stepBudget,strategy,reachedHorizon,simulateWindow,readSwimHud,readReboard,swimTowardHull,createRescueInput,readEmptyFishingRig,chooseVisibleBait,swapStockFishingBait,readBaitCounter,confirmBaitRestock,restockBait,readFreightDesk,confirmFreight,readBoatOffers,playOne,selfCheck};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=EXIT.configuration;});
