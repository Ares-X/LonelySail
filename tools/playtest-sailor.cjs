'use strict';

// #1065: isolated, read-only observation of a fresh anonymous captain. The
// only game-state changes we send are trusted browser presses/buttons and
// the existing diagnostic advanceFrame used by the shipping smoke harness.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {performance}=require('node:perf_hooks');
const {summarize, topFive, report}=require('./playtest-sailor-report.cjs');

const PERSONALITIES=['fisher','trader','wanderer','explorer'];
const SEEDS=[1763,801,1649];
const ROW_VERSION=3;
const SCOUT_ROLES=new Set(['wanderer','explorer']);
const BAIT_RESERVE_PACKS=2;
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
  fishOpen:'#fish-open',cast:'#fish-action',land:'#fish-land[data-open="true"]',fightLoad:'#fish-load',
  fishKit:'#fish-kit',fishBook:'#fish-book[open]',fishBait:'#fish-book[open] #fish-bait',closeFishKit:'#fish-kit-done',
  yard:'#office-tabs [data-office="shipyard"]',
  tackle:'#office-tabs [data-office="tackle"]',shopBait:'#port-office[open] #market-selectedBait',buyBait:'#port-office[open] #market-buy-selectedBait',
  camera:'#nature-camera',shutter:'#nature-shutter',stow:'#nature-stow',climb:'#voyage-climb'
};
const EXIT={complete:0,operation:1,configuration:2};
const LINE_IN_USE=new Set(['cast','wait','retrieve','bite','fight']);
const STALL_RADIUS=50, STALL_SECONDS=180;

function gameURL(file,seed){
 const u=pathToFileURL(path.resolve(file));
 u.search=new URLSearchParams({test:'',voyage:'free',seed:String(seed)});
 return u.href;
}
function options(argv){
 const o={minutes:90,roles:[...PERSONALITIES],seeds:[...SEEDS],output:'sailor-round.json',report:'sailor-round.md'};
 for(let i=0;i<argv.length;i++){
   if(argv[i]==='--help'){o.help=true;continue;}
   if(argv[i]==='--software-gpu'){o.softwareGpu=true;continue;}
   const key=argv[i].slice(2),v=argv[++i];
   assert(v&&!v.startsWith('--')&&['minutes','role','seed','game','chrome','output','report','review','frames'].includes(key),'Invalid option or value');
   if(key==='minutes')o.minutes=Number(v);
   else if(key==='role')o.roles=v.split(',');
   else if(key==='seed')o.seeds=v.split(',').map(Number);
   else o[key]=v;
 }
 assert(Number.isFinite(o.minutes)&&o.minutes>=1/60&&o.minutes<=90,'--minutes: 1 player second to 90 player minutes');
 assert(o.roles.every(r=>PERSONALITIES.includes(r))&&new Set(o.roles).size===o.roles.length,'Invalid/duplicate role');
 assert(o.seeds.every(n=>Number.isSafeInteger(n)&&n>0&&n<=0xffffffff)&&new Set(o.seeds).size===o.seeds.length,'Invalid/duplicate seed');
 assert(Boolean(o.review)===Boolean(o.frames),'--review ROUND.json requires --frames NEW_DIR');
 return o;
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
 const hudRiskNotice=dangerText && !document.hidden &&
   danger.checkVisibility?.({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true}) &&
   [...danger.getClientRects()].some(r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<window.innerWidth&&r.top<window.innerHeight)
   ? dangerText : null;
 // The orange mark is the visible offset from the center of the heading strip.
 // Do not steer from the private crest model or from an obscured/hidden mark.
 const crestNotice=Boolean(dangerText&&danger.hasAttribute('data-crest'));
 const waveCue=Boolean(hudRiskNotice&&crestNotice&&!document.querySelector('dialog[open], :popover-open'));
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
 const fish=Fishing.phase, land=document.getElementById('fish-land'), rail=Fishing.rail;
 const landLight=land&&!land.hidden&&!land.disabled&&land.getClientRects().length ? land.dataset.open : null;
 const f=account?.freight, cargo=f?.cargo ? {id:f.cargo.id,kind:f.cargo.kind,origin:f.cargo.origin,destination:f.cargo.destination} : null;
 // Watch journal ids from the durable ledger and its current pending spool.
 // These are observations only; never flush, replay or seed the journal.
 const logs=(account?.logbook?.voyages||[]).slice(0,3).flatMap(v=>v.events||[]);
 const caughtEntries=logs.filter(e=>e?.id?.startsWith('fish:'));
 const pending=q.VoyageLog.pending||[];
 const own=account?.fleet?.owned||{};
 const journal=account?.journal;
 const discoveries=Array.isArray(journal?.discoveries)?journal.discoveries.map(d=>d?.id).filter(x=>typeof x==='string'&&x):null;
 const nav=account.navigation, trip=nav.tradeTrip??{origin:nav.berth,count:0,away:false};
 const baitVisit=atHarbour&&trip.origin===atHarbour.id&&!trip.away ? atHarbour.id+':'+trip.count : null;
 const grounding=Boolean(Boat.shoal || Boat.ground), speedMps=Math.hypot(Boat.u,Boat.v);
 const moored=!grounding&&Boolean(VoyageSurvival.moored || Anchorage.point || q.HomeBay?.held ||
   atHarbour && !PassagePilot.target && Boat.area===0 && speedMps<1.1);
 const sleeping=Boolean(document.getElementById('camp-night')?.open);
 return {simSeconds:S.t,waveTime:S.simT,weatherTime:S.wt,savedWaveTime:nav.position?.waveTime,
   epoch:nav.epoch,appliedEpoch:VoyageSurvival.epoch,sailedM:S.dist,x,z,place:atHarbour?.id || SeaRegions.at(x,z)?.id || 'open-sea',
   harbour:atHarbour?.id || null,ship:Boat.ship.id,owned:Object.keys(own).filter(key=>own[key]),
   money:Number.isFinite(account?.coins)?account.coins:null,
   baitId:Fishing.baitId,baitStock:account?.fishMarket?.bait[Fishing.baitId]??null,
   baitVisit,baitPack:q.FishMarket.packSize,
   speedMps, fish, hold:Fishing.held, strikeable:Boolean(Fishing.takeCue()?.ready),
   netWindow:landLight==='true', netDark:landLight==='false',
   tension:Fishing.tension, fishSpecies:Fishing.catchFish?.species.id||null,
   fishReceipt:fish==='landed'?Fishing.catchFish?.voyageReceipt||null:null,
   caughtEntries, railNet:Number.isFinite(rail?.netAge), railStage:rail?.stage??null, railMissed:rail?.missed===true,
   railGear:rail ? (Fishing.alongside(Fishing.catchFish)?'hand':'net') : null, lastFishReason:fish==='lost'?Fishing.message:null,
   underway:q.underway,paused:document.hidden,anchor:Boolean(Anchorage.point),
   pilot:PassagePilot.target?.id||null, target, cargo, sailedState:VoyageSurvival.phase,
   casualtyId:VoyageSurvival.pending?.id || account?.navigation?.casualty?.id || null,
   casualtyReason:VoyageSurvival.pending?.reason || account?.navigation?.casualty?.reason || VoyageSurvival.reason || null,
   crestId:VoyageSurvival.lookout?.id??null,lastHit:[...VoyageSurvival.seen].at(-1)??null,
   grounding,moored,sleeping,inDanger:VoyageSurvival.danger>0,
   canPush:!!document.getElementById('push-off')?.getClientRects().length,
   canAnchor:!!document.getElementById('fish-anchor')?.getClientRects().length,hudRiskNotice,crestNotice,waveCue,waveTurn,halted:q.runtimeHalted,frameNotice:pageError||null,
   clockSlowed:Boolean(S.clockSlowed),scenePresented:root.hasAttribute('data-scene-presented'),
   discoveries,journal:[...logs,...pending].filter(e=>e?.id).map(({id,label})=>({id,label})),
   choices:[...document.querySelectorAll('button[data-office-key]:enabled, #shore-hooks button:enabled, #relay-watch button:enabled, #mail-watch button:enabled')]
     .filter(e=>e.getClientRects().length).map(e=>e.id||e.dataset.officeKey||e.dataset.hook).filter(Boolean)};
}

function stallWatch(){
 let patch=null;
 const eligible=s=>s.underway&&s.sailedState==='aboard'&&s.scenePresented&&!s.halted&&!s.paused&&
   !s.sleeping&&!s.moored&&!LINE_IN_USE.has(s.fish);
 const same=(s,p)=>s.epoch===p.epoch&&s.appliedEpoch===p.appliedEpoch&&s.ship===p.ship;
 const start=(s,t)=>({x:s.x,z:s.z,from:t,epoch:s.epoch,appliedEpoch:s.appliedEpoch,ship:s.ship,reported:false});
 return {
   before(previous,input,t){
     if(!eligible(input)){patch=null;return null;}
     // An instantaneous overnight jump, ledger handover, or unmapped position
     // cannot extend a measured window, even without a modal frame.
     if(!patch||!same(input,patch)||previous.weatherTime!==input.weatherTime||previous.x!==input.x||previous.z!==input.z)
       patch=start(input,t);
     return {x:patch.x,z:patch.z,radius:STALL_RADIUS,remaining:patch.reported?Infinity:Math.max(0,patch.from+STALL_SECONDS-t)};
   },
   after(input,s,clock,result){
     if(!eligible(s)||!result.rendered||!result.spans.length){patch=null;return null;}
     if(!patch||!same(input,patch)||!same(s,patch)||result.leftPatch){patch=start(s,clock.player);return null;}
     const seconds=clock.player-patch.from;
     if(patch.reported||seconds<STALL_SECONDS-1e-6)return null;
     patch.reported=true;
     return {from:patch.from,seconds,place:s.place,x:patch.x,z:patch.z,grounding:s.grounding,ship:s.ship,pilot:s.pilot};
   }
 };
}
function missingBindings(){
 const q=window.sailQA;
 // Fail setup if we're not in the existing anonymous diagnostic page. This
 // checks exposure only; no hook or property in the game is changed.
 const expected={S:'object',Boat:'object',Weather:'object',Chart:'object',Fishing:'object',PassagePilot:'object',
  VoyageSurvival:'object',Ledger:'object',FishMarket:'object',Anchorage:'object',Globe:'object',SeaRegions:'object',VoyageLog:'object',
  harbourAt:'function',runtimeHalted:'boolean',voyageRate:'function',advanceFrame:'function',render:'function',Naturalist:'object',Shipyard:'object'};
 return Object.keys(expected).filter(k=>!q||typeof q[k]!==expected[k]||q[k]===null);
}

function recorder(first,clock){
 const known=new Set(first.journal.map(e=>e.id));
 const seenSpecies=new Set();
 const seenDiscoveries=new Set(first.discoveries||[]);
 const seenPlaces=new Set([first.place]);
 let previousTime=0, firstFlood=null, firstVisible=null, fallCrest=null, unknownCrestShown=false, drawGap=0;
 const warnings=new Map(),landedReceipts=new Map(),scoredCatches=new Set();
 let currentCast=null;
 const origin=first.simSeconds;
 let previous=first, ordinal=0, events=[];
 const time=()=>clock.player; // Manual frames are the only way this page advances.
 function add(state,kind,details={}){
   const event={kind,atSeconds:clock.player,simSeconds:state.simSeconds-origin,...details};
   events.push(event);return event;
 }
 function riskInput(operation,key){
   if(previous.inDanger||previous.hudRiskNotice||previous.sailedState==='overboard')add(previous,'risk-input',{operation,key});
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
   if(s.fish==='off'||s.fish==='lost'||(s.fish==='ready'&&previous.fish==='landed'))currentCast=null;
 }
 function observe(s,{drawn=true,missed=false}={}){
   let wreck=null;
   if(missed)drawGap++;
   observeFishing(s);
   const impact=s.lastHit!==previous.lastHit?s.lastHit:null;
   // Only a drawn, actually exposed warning starts the player's clock. Bearing
   // and countdown text change, but the same observed crest ID is one notice.
   if(drawn&&s.hudRiskNotice&&(s.waveCue||!s.crestNotice)){
     const crestId=s.waveCue?s.crestId:null;
     if(crestId==null ? (s.waveCue ? !unknownCrestShown : !firstFlood) : !warnings.has(crestId)){
       const warning=add(s,'warning',{id:'ship-warning-'+ ++ordinal,reason:s.hudRiskNotice,crestId,playerVisible:true,drawGap});
       if(crestId!=null)warnings.set(crestId,warning);
       else if(!s.waveCue)firstFlood=warning;
       firstVisible??=warning;
     }
   }else if(drawn&&!s.hudRiskNotice&&s.sailedState==='aboard'&&!s.inDanger){
     firstFlood=null;firstVisible=null;
   }
   if(drawn)unknownCrestShown=Boolean(s.hudRiskNotice&&s.waveCue&&s.crestId==null);
   if(s.sailedState!==previous.sailedState){
     if(s.sailedState==='overboard'){fallCrest=impact;add(s,'overboard',{id:null,reason:s.casualtyReason,warningId:null});}
     if(s.sailedState==='aboard')fallCrest=null;
     if(s.sailedState==='wrecked'){
       // Quote the immediately preceding visible HUD sample, never a causal link.
       const atSeconds=previousTime, text=previous.hudRiskNotice;
       const priorHudNotice=previous.sailedState==='aboard'&&previous.ship&&previous.ship===s.ship&&
         previous.place===s.place&&Number.isFinite(s.simSeconds)&&typeof text==='string'&&text.trim()&&Number.isFinite(previous.simSeconds)&&previous.simSeconds>=origin&&atSeconds<time(s)
         ? {source:'visible-voyage-danger',atSeconds,text} : null;
       // The last crest can remain in the hull's history after recovery; only
       // the impact observed at the fall or sinking is eligible as a match.
       const sameCrest=warnings.get(impact||(previous.sailedState==='overboard'?fallCrest:null)), warning=sameCrest||firstVisible;
       const from=warning?.atSeconds??null;
       const inputs=events.filter(e=>e.kind==='risk-input'&&from!==null&&e.atSeconds>=from)
         .map(({atSeconds,operation,key})=>({after:atSeconds-from,operation,key}));
       wreck=add(s,'shipwreck',{id:s.casualtyId,reason:s.casualtyReason,warningId:warning?.id??null,
         sameCrest:Boolean(sameCrest),warningToWreck:warning?.drawGap===drawGap?time()-from:null,inputs,...(priorHudNotice?{priorHudNotice}:{})});
     }
   }
   if(!s.grounding&&previous.grounding)add(s,'refloated');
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
   previousTime=clock.player;previous=s;
   return wreck;
 }
 return {time,observe,add,riskInput,castStarted,events:()=>events};
}

function recordKeys(keyboard,rec){
 for(const operation of ['down','up','press']){
   const send=keyboard[operation].bind(keyboard);
   keyboard[operation]=async(key,...args)=>{await send(key,...args);rec.riskInput(operation,key);};
 }
}

function visible(page,css){return page.locator(css).first().isVisible();}
async function activate(page,css){
 const target=page.locator(css).first();
 if(!await target.isVisible()||!await target.isEnabled())return false;
 await target.click();
 return true;
}

function makeLandingInput(){
 let usedWindow=false, darkAt=null, attempt=null;
 return {
   observe(f,r){
     // A hidden or busy button does not mark a fresh opportunity. Ignore a
     // brief dip: require two visible, dark observations as sea time advances.
     if(f.fish!=='fight'){usedWindow=false;darkAt=null;}
     else if(usedWindow&&f.netDark){
       if(darkAt===null)darkAt=f.simSeconds;
       else if(f.simSeconds>darkAt)usedWindow=false;
     }else darkAt=null;
     if(!attempt)return;
     if(!attempt.contact&&(f.railStage==='scoop'||f.railMissed)){
       attempt.contact=f.railStage==='scoop'?'scoop':'miss';
       r.add(f,'landing-contact',{...attempt.details,contact:attempt.contact});
     }
     if(f.fish==='fight'&&f.railNet)return;
     const landed=f.fish==='landed';
     const known=landed||f.fish==='lost'||f.fish==='fight';
     const reason=landed?null:f.fish==='lost'?f.lastFishReason||'fish-lost':
       f.fish==='fight'?'net-window-ended-without-landing':'landing-interrupted';
     r.add(f,landed?'attempt-succeeded':known?'attempt-failed':'attempt-unverified',
       {...attempt.details,action:'net',reason,contact:attempt.contact});
     attempt=null;
   },
   async tryStart(page,f,r,keyId,release){
     if(!f.netWindow||f.railNet||usedWindow||attempt)return false;
     // The visible cue already leads the turn for the moving net. A lit
     // snapshot is not permission to click if the cue closes during release.
     usedWindow=true;
     await release(page);
     const details={attemptId:keyId(),item:f.fishSpecies,gear:f.railGear};
     if(!await activate(page,BUTTON.land)){
       r.add(f,'landing-cue-expired',details);
       return true;
     }
     const after=await page.evaluate(browserSnapshot);
     if(after.fish==='fight'&&after.railNet){
       attempt={details,contact:null};
       r.add(after,'landing-armed',{...details,railStage:after.railStage,source:'visible-landing-cue'});
     }else r.add(after,'attempt-unverified',{...details,action:'net',reason:'landing-input-not-armed'});
     return true;
   }
 };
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

async function sailTo(page,{id,name,kind},rate,{restock}={}){
 await page.keyboard.press('g');
 if(!await visible(page,BUTTON.chart))return {attempted:false,active:false,reason:'chart-not-open'};
 try{
   await activate(page,kind==='sea'?BUTTON.waters:BUTTON.coasts);
   if(restock){const port=await page.evaluate(readChartedBaitPort,id);if(port)({id,name}=port);}
   const row=page.locator('#chart #places button.place').filter({has:page.getByText(name,{exact:true})});
   if(await row.count()!==1||!await row.isVisible()||!await row.isEnabled())
     return {targetId:id,attempted:false,active:false,reason:'destination-not-selectable'};
   await row.click();
   if(await page.evaluate(mark=>sailQA.Chart.target?.id!==mark,id))
     return {targetId:id,attempted:true,active:false,reason:'destination-did-not-mark'};
   await page.locator(BUTTON.pace).selectOption(String(rate));
   const attempted=await activate(page,BUTTON.pilot);
   const active=await page.evaluate(mark=>sailQA.PassagePilot.target?.id===mark,id);
   const note=page.locator('#chart #pilot-note');
   const chartNotice=!active&&await note.isVisible()?{text:await note.innerText()}:null;
   return {targetId:id,attempted,active,chartNotice,reason:active?null:'pilot-unavailable-or-rejected'};
 }finally{if(await visible(page,BUTTON.chart))await activate(page,BUTTON.closeChart);}
}

const suggestsAnotherMark=move=>/(换个航标|pick another waypoint)/.test(move.chartNotice?.text);
async function* chartMoves(page,id,rate,restock){
 const find=mark=>page.evaluate(key=>{
   const {Chart}=sailQA, p=Chart.places.find(x=>x.id===key);
   return p&&{id:p.id,name:Chart.rows.get(key)?.querySelector('.place-name').textContent.trim()||p.name,kind:p.kind};
 },mark);
 for(let target=await find(id);target;){
   const move=await sailTo(page,target,rate,{restock});
   yield move;
   // Only a published refusal lets a supply run try the other listed harbour once.
   if(!restock||move.active||!suggestsAnotherMark(move))return;
   restock=false;
   target=await find(move.targetId==='cape'?'home':'cape');
 }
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

// Buy only the active ordinary bait through the visible harbour tackle shelf.
function readBaitCounter(id){
 const q=window.sailQA, panel=document.querySelector('#port-office[open]');
 const shown=e=>Boolean(e?.getClientRects().length&&!e.closest('[hidden]'));
 const active=panel?.querySelector('[data-office="tackle"][aria-pressed="true"]');
 const select=panel?.querySelector('#market-selectedBait'), buy=panel?.querySelector('#market-buy-selectedBait');
 const quantity=panel?.querySelector('#market-bait-quantity');
 const bait=q.Fishing.baits.find(b=>b.id===id&&b.method==='float'&&!b.entryImpact);
 const harbour=q.harbourAt()?.id, a=q.Ledger.state, pack=q.FishMarket?.packSize;
 if(!q.Ledger.loaded||!harbour||!bait||q.Fishing.phase!=='off'||q.Fishing.baitId!==id||
    !shown(panel)||!shown(active)||!shown(select)||select.disabled||
    !Array.from(select.options).some(o=>o.value===id&&!o.disabled))return null;
 return {harbour,id,name:bait.name,pack,price:bait.packPrice,stock:a.fishMarket.bait[id],coins:a.coins,revision:a.revision,
   turn:a.finance.turn,entry:a.finance.entries[0]||null,selected:select.value,packs:Number(quantity?.value??1),
   choices:quantity?(shown(quantity)&&!quantity.disabled?Array.from(quantity.options).filter(o=>!o.disabled).map(o=>Number(o.value)):[]):[1],
   canBuy:shown(buy)&&!buy.disabled,busy:q.PortOffice.busy};
}

function chooseBaitPacks(s){
 if(!s?.harbour||s.id!==s.selected||s.busy!==false||
    ![s.pack,s.price,s.stock,s.coins,s.revision,s.turn].every(Number.isSafeInteger)||
    s.pack<=0||s.price<=0||s.stock<0||s.stock>=BAIT_RESERVE_PACKS*s.pack)return 0;
 return Math.max(0,...s.choices.filter(p=>[1,2,4].includes(p)&&p*s.price<=s.coins));
}

function confirmBaitRestock(before,after){
 const p=before?.packs, cost=p*before?.price;
 if(!p||!before.canBuy||chooseBaitPacks(before)!==p||!after||before.id!==after.id||before.harbour!==after.harbour||
    after.stock!==before.stock+p*before.pack||after.coins!==before.coins-cost||after.busy!==false||
    !Number.isSafeInteger(after.revision)||after.revision<=before.revision||after.turn!==before.turn)return null;
 const e=after.entry;
 if(!e||e.turn!==before.turn||e.label!=='购入'+before.name||e.amount!==-cost||e.balance!==after.coins)return null;
 return {id:before.id,name:before.name,harbour:before.harbour,amount:cost,stock:after.stock};
}

async function restockBait(page,harbour,id){
 if(!await activate(page,BUTTON.openOffice)||!await visible(page,BUTTON.office))
   return {reason:'bait-counter-unavailable'};
 try {
   if(!await activate(page,BUTTON.tackle))return {reason:'bait-counter-unavailable'};
   const pick=await page.evaluate(readBaitCounter,id);
   if(!pick||pick.harbour!==harbour)return {reason:'no-visible-bait-counter-at-berth'};
  if(pick.stock>=BAIT_RESERVE_PACKS*pick.pack)return {reason:'bait-reserve-already-enough'};
   const select=async(css,value)=>{
     try{await page.locator(css).selectOption(value,{timeout:5000});return true;}
     catch(error){if(error.name==='TimeoutError')return false;throw error;}
   };
   if(pick.selected!==id&&!await select(BUTTON.shopBait,id))return {reason:'bait-option-unavailable'};
   let before=await page.evaluate(readBaitCounter,id);
   const packs=chooseBaitPacks(before);
   if(!packs)return {reason:'no-affordable-bait-quantity'};
   if(before.packs!==packs){
     if(!await select('#market-bait-quantity',String(packs)))return {reason:'bait-quantity-unavailable'}; // select uses packs.
     before=await page.evaluate(readBaitCounter,id);
   }
   if(chooseBaitPacks(before)!==packs||before.packs!==packs||before.harbour!==harbour||!before.canBuy)
     return {reason:'bait-not-buyable-once'};
   let clicked=false;
   try{
     await page.locator(BUTTON.buyBait).first().click({timeout:5000});clicked=true;
     const ready=await page.waitForFunction(({revision,id,priorStock})=>{
       const q=window.sailQA, status=document.querySelector('#port-office[open] #office-status');
       const a=q.Ledger.state;
       return !q.PortOffice.busy&&(a.revision>revision&&a.fishMarket.bait[id]!==priorStock||status?.dataset.error==='true');
     },{revision:before.revision,id,priorStock:before.stock},{timeout:5000});
     await ready.dispose();
   }catch(error){if(error.name!=='TimeoutError')throw error;}
   const after=await page.evaluate(readBaitCounter,id);
   const purchase=confirmBaitRestock(before,after);
   if(purchase)return {purchase};
   // No assumed receipt, but actual usable stock lets fishing resume even if the account record cannot be matched.
   const stock=after?.id===id&&after.harbour===harbour&&Number.isSafeInteger(after.stock)&&after.stock>before.stock?after.stock:null;
   return {stock,reason:clicked?'no-matching-bait-purchase-receipt':'bait-buy-button-unavailable'};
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

async function observePhoto(page,r){
 await page.keyboard.press('p');
 if(!await visible(page,BUTTON.camera))return false;
 try{
   const before=await page.evaluate(()=>sailQA.Naturalist.active&&sailQA.Naturalist.subject()?.title
     ? sailQA.Ledger.state.journal.photos[0]?.id||'' : null);
   if(before===null||!await activate(page,BUTTON.shutter))return true;
   await page.waitForFunction(()=>!sailQA.Naturalist.saving,null,{timeout:4000});
   const photo=await page.evaluate(()=>sailQA.Ledger.state.journal.photos[0]);
   if(photo&&photo.id!==before)r.add(await page.evaluate(browserSnapshot),'photo',{id:photo.id,reason:photo.title});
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
       r.riskInput?.('click','climb aboard');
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

function watchWave(s){
 return s.sailedState==='aboard'&&s.underway&&!s.halted&&!s.paused&&
   !s.harbour&&!s.anchor&&!s.grounding&&s.fish==='off';
}

function strategy(personality,rate){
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
 let pushing=false, anchoredAt=null;
 let nextNavigation=0, nextFish=20, nextOffice=0, nextMove=0, fishStart=0, fishing=false, retainingFight=false, held=false, attempt=0, net=null;
 let baitNeed=null,lastBaitVisit=null;
 const keyId=()=>personality+'-'+ ++attempt;
 const routeIds=personality==='explorer'?['flying-fish','star-tide','squall-passage','verdant-atoll']:['cape','home'];
 let leg=0,nextLook=100,nextYard=65,returnDeskBerth=null;
 async function viewDockWishes(page,s,r){
   const now=r.time(s);
   if(!s.harbour||s.pilot||s.fish!=='off'||now<nextYard)return;
   nextYard=now+240;
   await page.keyboard.press('k');
   if(!await visible(page,BUTTON.office))return;
   try {
     if(!await activate(page,BUTTON.yard))return;
     const lead=(await page.evaluate(readBoatOffers,DOCK_INTENT[personality]))?.offers[0];
     if(lead){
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
   const restock=Boolean(baitNeed&&!baitNeed.tried&&!s.harbour);
   for await(const move of chartMoves(page,id,rate,restock)){
     const targetId=move.targetId??id;
     const detail={targetId,...(move.chartNotice?{chartNotice:move.chartNotice}:{})};
     if(move.attempted)await sayAttempt(r,s,'navigate',keyId(),move.active,move.reason,detail);
     else if(!move.active)r.add(s,'navigation-ui-unverified',{...detail,harbour:s.harbour,reason:move.reason});
     if(targetId===id&&(move.active||personality==='explorer'&&suggestsAnotherMark(move)))leg++;
     if(move.active)return true;
   }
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
       });
       if(action==='deliver'){
         // Give the next ordinary harbour turn a chance to collect a return load
         // before the generic route leaves port. The real desk still decides.
         if(now.harbour===cargo.destination&&now.cargo===null)returnDeskBerth=now.harbour;
         return true;
       }
     }
     // Ground truth is the pilot's actual target after the existing port UI,
     // not the chart mark, a different pilot target or a button click.
     if(cargo?.kind==='glass'&&cargo.origin===before.harbour&&await visible(page,BUTTON.freightPilot)){
       // Configure the ordinary chart selector before starting from the office. Both entry points use this selection.
       if(await page.evaluate(()=>sailQA.PassagePilot.rate)!==rate)return false;
       if(!await activate(page,BUTTON.freightPilot))return false;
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
     if(now<nextFish||s.harbour||s.grounding||(s.anchor && anchoredAt===null))return false;
     // The same player-facing entry stops cruise control itself, retaining
     // ordinary wind/current drift and preserving the selected sail area.
     if(!await activate(page,BUTTON.fishOpen))return false;
   }
   const f=await page.evaluate(browserSnapshot);
   if(!fishing){
     if(f.fish!=='ready'){nextFish=now+120;return false;}
     fishing=true;retainingFight=false;fishStart=now;
   }
   const landing=net??=makeLandingInput();
   landing.observe(f,r);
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
     r.observe(await page.evaluate(browserSnapshot),{drawn:false});
   }else if(f.fish==='fight'){
     if(!await landing.tryStart(page,f,r,keyId,releaseFishing)){
       const reel=held?f.tension<.72:f.tension<.46;
       if(reel&&!held){await page.keyboard.down('Space');held=true;}
       if(!reel)await releaseFishing(page);
     }
   }
   return castConfirmed||LINE_IN_USE.has(f.fish)?'fishing':'preparing-fishing';
 }
 return {
   async act(page,s,r){
     if(pushing && (!s.canPush || s.sailedState!=='aboard')){
       await page.keyboard.up('z');pushing=false;
       nextNavigation=0;nextFish=r.time(s)+45;
       r.add(s,'pole-release',{});
     }
     if(s.sailedState==='aboard' && (s.canPush || (s.grounding && s.fish!=='off'))){
       if(s.fish!=='off'){
         await releaseFishing(page);await page.keyboard.press('f');
         fishing=false;retainingFight=false;net=null;
       }else if(!pushing){
         await releaseWave(page);await page.keyboard.down('z');pushing=true;
         r.add(s,'pole-start',{});
       }
       return 'pushing-off';
     }
     // A briefly obscured marker is not a new wave. Wait for an actual gap
     // in the published HUD warning before permitting another turn.
     if(steeredForWave&&!s.paused&&!s.crestNotice)steeredForWave=false;
     // The game's own lookout has handed back the helm. Ordinary roles still keep their routes, but none ignores this order.
     if(watchWave(s)&&s.waveCue&&!s.pilot&&!rescue.settling(r.time(s))){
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
       if(s.anchor && anchoredAt!==null && r.time(s)-anchoredAt>90 && s.fish==='off'){
         await page.locator('#anchor-raise').click();anchoredAt=null;nextNavigation=0;
         return 'weighing-anchor';
       }
       if(s.canAnchor && s.fish==='ready'){
         await releaseFishing(page);await page.locator('#fish-anchor').click();
         anchoredAt=r.time(s);fishing=false;nextFish=0;
         return 'anchoring';
       }
       if(baitNeed&&s.baitId===baitNeed.id&&s.baitStock>0){
         r.add(s,'bait-stock-restored',{id:keyId(),item:baitNeed.id,stock:s.baitStock});
         baitNeed=null;
       }
       // One visit per real leg counted by the voyage ledger, not a GPS edge.
       // Buy before the last pack runs out, even on the initial departure.
       if(s.baitVisit&&s.baitVisit!==lastBaitVisit&&!s.pilot&&s.fish==='off'&&
          Number.isSafeInteger(s.baitStock)&&s.baitStock<BAIT_RESERVE_PACKS*s.baitPack){
         lastBaitVisit=s.baitVisit;
         if(baitNeed)baitNeed.tried=true;
         const {purchase,reason,stock}=await restockBait(page,s.harbour,s.baitId);
         if(purchase){
           r.add(s,'purchase',{id:keyId(),item:purchase.name,amount:purchase.amount,baitId:purchase.id,stock:purchase.stock,
             harbour:purchase.harbour,reason:'ordinary-bait-dock-receipt'});
           baitNeed=null;
           return 'resupplying';
         }
         r.add(s,'bait-restock-unverified',{id:keyId(),item:s.baitId,harbour:s.harbour,reason});
         if(stock){
           r.add(s,'bait-stock-restored',{id:keyId(),item:s.baitId,stock});
           baitNeed=null;
           return 'resupplying';
         }
       }
       const activity=await fish(page,s,r);
       if(activity)return activity;
     }
     if(personality==='trader'&&await trade(page,s,r))return 'cargo';
     if(s.fish==='off')await viewDockWishes(page,s,r);
     if(SCOUT_ROLES.has(personality)&&!s.harbour&&s.fish==='off'&&r.time(s)>=nextLook){
       const atSeconds=r.time(s);
       nextLook=atSeconds+130;
       if(await observePhoto(page,r))return 'observing';
     }
     if(s.pilot||await navigate(page,s,r))return 'sailing';
     return s.anchor?'anchored':s.grounding?'grounded':'drifting';
   }
 };
}

// Called inside the diagnostic document: one game physics substep per advanceFrame call.
// Reading the true rate *before* that substep includes a change to 1× inside the same render window.
// Count actual dt, never requested update time: modal pauses and CPU short-steps do not inflate play time.
function advanceWindow({playerBudget, seaBudget, watch, patch}){
 const q=window.sailQA, initialPhase=q.VoyageSurvival.phase, spans=[];
 const nav=q.Ledger.state.navigation;
 const start={simSeconds:q.S.t,waveTime:q.S.simT,savedWaveTime:nav.position?.waveTime,
   epoch:nav.epoch,appliedEpoch:q.VoyageSurvival.epoch};
 let sea=0,player=0,leftPatch=false;
 for(let n=0;n<256 && playerBudget-player>1e-6 && seaBudget-sea>1e-6 && !q.runtimeHalted;n++){
   const rate=q.voyageRate();
   if(!(Number.isFinite(rate)&&rate>0))throw Error('Invalid game rate '+rate);
   const maxDt=q.PassagePilot.target&&rate>1?.12:.04;
   const allowed=Math.min(maxDt,seaBudget-sea,(playerBudget-player)*rate);
   const before=q.S.t;
   q.advanceFrame(allowed/rate,20);
   const dt=q.S.t-before;
   if(dt<0)throw Error('Simulation time regressed within a measured substep');
   if(!dt)break;
   if(dt>allowed+1e-6)throw Error('Game advanced beyond the sampled rate segment');
   const prev=spans.at(-1);
   if(prev&&prev.rate===rate)prev.sea+=dt;else spans.push({rate,sea:dt});
   sea+=dt;player+=dt/rate;
   if(patch&&!leftPatch)leftPatch=Math.hypot(q.Globe.dx(q.Weather.absX()-patch.x),q.Weather.absZ()-patch.z)>patch.radius;
   if(q.VoyageSurvival.phase==='wrecked'||q.VoyageSurvival.phase!==initialPhase)break;
   if(watch){const hud=document.getElementById('voyage-danger');
     if(!hud.hidden&&hud.hasAttribute('data-crest'))break;}
 }
 // A ledger callback cannot interleave with this synchronous simulation window.
 if(Math.abs(q.S.simT-start.waveTime-sea)>1e-4)throw Error('Wave clock moved inside a measured substep');
 return {spans,start,leftPatch,rendered:q.render()===true};
}

function checkClockBoundary(before,after,elapsed,recordRestore){
 const travel=after.simSeconds-before.simSeconds;
 if(!Number.isFinite(travel)||Math.abs(travel-elapsed)>1e-4)
   throw Error('Simulation moved outside measured substeps: observed '+travel+', measured '+elapsed);
 const shift=after.waveTime-before.waveTime-elapsed;
 if(!Number.isFinite(shift))throw Error('Invalid wave clock');
 if(Math.abs(shift)<=1e-4)return;
 // The world phase can roll back as a saved position is applied; no physics elapsed from the jump.
 if(after.epoch!==before.epoch+1||after.appliedEpoch!==after.epoch||after.waveTime!==after.savedWaveTime)
   throw Error('Wave clock moved without an applied ledger position: '+shift);
 recordRestore({fromEpoch:before.epoch,toEpoch:after.epoch,fromWaveTime:before.waveTime+elapsed,
   savedWaveTime:after.savedWaveTime,adjustment:shift});
}

function addSpans(clock,spans){
 for(const {sea,rate} of spans){
   if(!(sea>0&&Number.isFinite(sea)&&rate>0&&Number.isFinite(rate)))throw Error('Invalid clock segment');
   const last=clock.rates.at(-1);
   if(!last||last.rate!==rate)clock.rates.push({seaFrom:clock.sea,playerFrom:clock.player,rate});
   clock.player+=sea/rate; clock.sea+=sea;
 }
}
async function heapAfterGC(session){
 await session.send('HeapProfiler.collectGarbage');
 const {usedSize}=await session.send('Runtime.getHeapUsage');
 assert(Number.isFinite(usedSize)&&usedSize>0,'Heap reading unavailable after GC');
 return usedSize;
}
function markRoute(rec,state,old,clock,route){
 const id=state.pilot, t=clock.player;
 if(route.open&&route.open.id!==id){
   const reached=route.open.id===state.harbour||route.open.id===state.place;
   rec.add(state,reached?'destination-arrived':'route-ended',{id:route.open.id,from:route.open.start,remainingM:old.target?.distanceM??null});
   route.open=null;
 }
 if(id&&!route.open){route.open={id,start:t};rec.add(state,'route-start',{id});}
}
// Verification replay, not a movie of the previous run. Match the reported finding on the same seed after replay;
// unmatchable or missing real frames remain explicitly unverified.
// A normal renderer can skip one or two calls while pipelines are settling. Three consecutive misses are not verified play.
function noteRender(skips,rendered){return rendered?0:skips+1;}
function voyageStop(s,skips,idle){
 return s.sailedState==='wrecked'?'shipwreck':s.halted?'runtime-halted':skips>=3?'render-unavailable':idle>=3?'clock-stalled':null;
}
const matchesReview=(actual,wanted,now)=>actual.kind===wanted.kind&&actual.key===wanted.key&&
 Math.abs(actual.at-now)<=1e-6&&Math.abs(actual.at-wanted.at)<=.5;
async function closeForReport(resource,errors,label){
 if(!resource)return;
 try{await resource.close();}
 catch(e){errors.push(label+': '+e.message);}
}
async function captureFinding(page,finding,role,seed,evidence,drawn){
 if(!evidence||!drawn){finding.evidenceError=drawn?'证据目录未配置':'该次未画出有效帧';return;}
 const file=role+'-'+seed+'-'+finding.kind+'.png';
 try{
   fs.mkdirSync(evidence.directory,{recursive:true,mode:0o700});
   await page.screenshot({path:path.join(evidence.directory,file),timeout:5000});
   finding.evidence={file:path.posix.join(evidence.href,file),type:evidence.replay?'复现帧':'原运行帧',playerSeconds:finding.atSeconds};
 }catch(error){finding.evidenceError=error.name;}
}
async function playOne(browser,file,personality,seed,o,waitForVoyageFrame,targets=[]){
 const clock={player:0,sea:0,rates:[]},run={schemaVersion:ROW_VERSION,personality,seed,minutes:o.minutes,
   samples:[],events:[],errors:[],cleanupErrors:[],timing:clock,terminal:'setup-failed'};
 const skipper=strategy(personality,24), route={open:null}, stall=stallWatch(), reviewed=new Map();
 const wallStart=performance.now();
 let context,page,rec;
 try{
   context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',offline:true});
   page=await context.newPage();page.setDefaultTimeout(7000);
   page.on('pageerror',e=>run.errors.push({player:clock.player,text:e.message}));
   page.on('crash',()=>run.errors.push({player:clock.player,text:'page crashed'}));
   await page.goto(gameURL(file,seed),{waitUntil:'domcontentloaded',timeout:30000});
   await waitForVoyageFrame(page);
   await page.waitForFunction(()=>sailQA.Ledger.loaded&&sailQA.VoyageSurvival.loaded,null,{timeout:90000});
   const missing=await page.evaluate(missingBindings);
   assert(!missing.length,'Missing QA bindings: '+missing.join(', '));
   assert(await page.evaluate(()=>document.documentElement.hasAttribute('data-manual-frames')&&!sailQA.isVoyagePreview()),'Expected an ordinary, manual-frame test game');
   let state=await page.evaluate(browserSnapshot);
   assert(!state.underway&&state.harbour==='home','Not a fresh anonymous home berth');
   await page.locator(BUTTON.launch).click();
   await page.waitForFunction(()=>sailQA.underway);
   state=await page.evaluate(browserSnapshot);
   const origin=state.simSeconds;
   const cdp=await context.newCDPSession(page);
   rec=recorder(state,clock);
   recordKeys(page.keyboard,rec);
   const photographed=new Set();
   let next=Math.min(1,o.minutes),activity='departure',idle=0,skips=0;
   const sample=async(s,heap=false)=>{
     run.samples.push({player:clock.player,sea:clock.sea,place:s.place,harbour:s.harbour,activity,
       target:s.pilot,range:s.target?.distanceM??null,choices:s.choices,money:s.money,
       heap:heap?await heapAfterGC(cdp):null});
   };
   await sample(state);
   const boundary=(before,after,elapsed)=>checkClockBoundary(before,after,elapsed,
     detail=>rec.add(after,'wave-clock-restored',detail));
   run.terminal='active';
   while(clock.player+1e-6<o.minutes*60){
     activity=await skipper.act(page,state,rec);
     // The input may start the pilot, change targets, finish an order or enter combat without advancing either clock.
     const input=await page.evaluate(browserSnapshot);
     boundary(state,input,0);
     markRoute(rec,input,state,clock,route);rec.observe(input,{drawn:false});
     const look=watchWave(input);
     const seaBudget=activity==='pushing-off'?.5:activity==='fishing'||input.fish!=='off'||input.sailedState==='overboard'?.20:look&&input.waveCue?.45:5;
     const patch=stall.before(state,input,clock.player);
     const left=Math.min(next*60-clock.player,patch?.remaining||Infinity);
     const result=await page.evaluate(advanceWindow,{playerBudget:left,seaBudget,watch:look&&!input.crestNotice,patch});
     boundary(input,result.start,0);
     const elapsed=result.spans.reduce((sum,span)=>sum+span.sea,0);
     addSpans(clock,result.spans);
     const s=await page.evaluate(browserSnapshot);
     boundary(result.start,s,elapsed);
     if(Math.abs(s.simSeconds-origin-clock.sea)>1e-4)throw Error('Cumulative simulation moved outside measured substeps');
     const wreck=rec.observe(s,{drawn:result.rendered,missed:!result.rendered});markRoute(rec,s,input,clock,route);
     const still=stall.after(input,s,clock,result), stuck=still?rec.add(s,'stuck',still):null;
     for(const finding of [stuck,wreck])if(finding&&!targets.length&&!photographed.has(finding.kind)){
       photographed.add(finding.kind);
       await captureFinding(page,finding,personality,seed,o.evidence,result.rendered);
     }
     skips=noteRender(skips,result.rendered);
     idle=result.spans.length?0:idle+1;
     const stop=voyageStop(s,skips,idle);
     if(stop)run.terminal=stop;
     if(!stop&&clock.player+1e-6>=next*60){
       // At the final time boundary, permit the last skipped frame to recover without advancing either clock.
       if(next===o.minutes)while(skips>0&&skips<3)
         skips=noteRender(skips,await page.evaluate(()=>window.sailQA.render()===true));
       if(skips>=3){run.terminal='render-unavailable';break;}
       await sample(s,next===30||next===o.minutes);next=Math.min(next+1,o.minutes);
     }
     const wanted=targets.filter(t=>!reviewed.has(t.rank)&&Math.abs(t.at-clock.player)<=.5);
     if(wanted.length){
       const findings=summarize({...run,events:rec.events(),terminal:stop||(clock.player+1e-6>=o.minutes*60?'completed':run.terminal)}).findings;
       for(const t of wanted){const actual=findings.find(f=>matchesReview(f,t,clock.player));if(actual){
         await captureFinding(page,Object.assign(actual,{atSeconds:actual.at}),personality,seed,o.evidence,result.rendered&&result.spans.length>0);
         reviewed.set(t.rank,actual);
       }}
     }
     if(stop)break;
     state=s;
   }
   if(run.terminal==='active')run.terminal='completed';
 }catch(e){
   run.error=e.message;run.terminal=run.terminal==='setup-failed'?'setup-failed':'runner-error';
 }finally{
   if(route.open)run.openRoute=route.open;
   if(rec)run.events=rec.events();
   // An isolated context releases its own keys. A crashed page cannot service a keyboard release.
   await closeForReport(context,run.cleanupErrors,'context close');
   run.wallSeconds=(performance.now()-wallStart)/1000;
 }
 if(targets.length)run.review=targets.map(t=>({rank:t.rank,kind:t.kind,key:t.key,expectedPlayer:t.at,
   matched:reviewed.get(t.rank)??null}));
 return run;
}
async function main(argv){
 const o=options(argv);
 if(o.help){console.log([
   'node tools/playtest-sailor.cjs [--minutes 90] [--role fisher,trader,wanderer,explorer] [--seed 1763,801,1649]',
   '[--game offline-QA.html] [--chrome EXEC] [--software-gpu: cloud software renderer] [--output NEW.json] [--report NEW.md]',
   'Optional replay: --review ROUND.json --frames NEW_DIRECTORY. Only matched events get one replay image.',
   'Times in report: effective player seconds and simulation seconds. Each pilot requests 24× via the ordinary chart.'
 ].join('\n'));return;}
 const {launchBrowser,defaultBrowserArgs}=require('./browser.cjs'),{waitForVoyageFrame}=require('./game-ready.cjs');
 const file=o.game||require('./qa-build.cjs').qaGamePath();
 const {createHash}=require('node:crypto');
 const build=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 let jobs=o.roles.flatMap(role=>o.seeds.map(seed=>({role,seed,targets:[]})));
 if(o.review){
   const old=JSON.parse(fs.readFileSync(o.review,'utf8'));
   assert(old.schemaVersion===ROW_VERSION&&old.build===build&&Boolean(old.softwareGpu)===Boolean(o.softwareGpu),'Replay must use same diagnostic build and schema');
   fs.mkdirSync(o.frames,{mode:0o700});o.minutes=old.minutes;
   const wanted=topFive(old.runs.map(summarize));
   jobs=[];
   for(const t of wanted){
     let job=jobs.find(j=>j.role===t.role&&j.seed===t.seed);
     if(!job){job={role:t.role,seed:t.seed,targets:[]};jobs.push(job);}
     job.targets.push(t);
   }
   o.output=path.join(o.frames,'replay.json');o.report=path.join(o.frames,'replay.md');
 }
 assert(!fs.existsSync(o.output)&&!fs.existsSync(o.report)&&path.resolve(o.output)!==path.resolve(o.report),'Output paths must be new and distinct');
 const directory=o.output+'.images';assert(!fs.existsSync(directory),'Evidence directory must be new');
 o.evidence={directory,href:path.relative(path.dirname(o.report),directory).split(path.sep).join('/'),replay:Boolean(o.review)};
 const runs=[],cleanupErrors=[],browser=await launchBrowser({...o.chrome?{channel:undefined,executablePath:path.resolve(o.chrome)}:{},args:[...defaultBrowserArgs(),'--mute-audio',...(o.softwareGpu?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']:[])]});
 try{
   for(const {role,seed,targets} of jobs){
     const run=await playOne(browser,file,role,seed,o,waitForVoyageFrame,targets);
     runs.push(run);
     if(run.terminal==='setup-failed')break;
   }
 }finally{await closeForReport(browser,cleanupErrors,'browser close');}
 fs.writeFileSync(o.output,JSON.stringify({schemaVersion:ROW_VERSION,build,softwareGpu:Boolean(o.softwareGpu),minutes:o.minutes,runs,cleanupErrors},null,2)+'\n',{flag:'wx',mode:0o600});
 fs.writeFileSync(o.report,report(runs.map(summarize),cleanupErrors,{minutes:o.minutes,build,softwareGpu:o.softwareGpu}),{flag:'wx'});
 if(cleanupErrors.length||runs.some(r=>r.cleanupErrors.length||!['completed','shipwreck'].includes(r.terminal)))process.exitCode=1;
}
module.exports={options,advanceWindow,addSpans,heapAfterGC,recorder,stallWatch,recordKeys,captureFinding,matchesReview,noteRender,voyageStop,chooseBaitPacks,confirmBaitRestock,restockBait,chartMoves,strategy,playOne,checkClockBoundary,makeLandingInput,browserSnapshot};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=EXIT.configuration;});
