'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {transformSync}=require('esbuild');
const {makeLandingInput,browserSnapshot}=require('./playtest-sailor.cjs');

function fixture(){
 const Activity={fishing:'fight'}, Boat={x:0,z:0,heading:0,u:0,v:0,ship:{id:'sloop'}};
 const {smooth}=require('../src/core/math.js'), mod={exports:{}};
 // Use the actual moving flank and contact window, not a second implementation.
 const source=readFileSync(require.resolve('../src/fishing/angling.js'),'utf8');
 const cues=require('../src/i18n/angling.zh.js').default;
 runInNewContext(transformSync(source,{format:'cjs'}).code,{module:mod,exports:mod.exports,require:id=>id==='../i18n/angling.zh.js'?cues:{
   Activity,Boat,smooth,Waves:{originX:0,originZ:0},randomId:()=>'',sideRandom:()=>()=>0,FishingSound:{stopSpool(){}}
 }});
 const {Fishing:f}=mod.exports, events=[];
 Object.assign(f,{catchFish:{species:{id:'mackerel'},length:.44,weight:.8},target:{x:1,z:0},distance:1,
   fishDepth:.2,tension:.25,looseLine:.4,age:0,held:false});
 const button={dataset:{open:'false'},disabled:false,hidden:false,getClientRects:()=>[{}]};
 const q={
   Boat,Fishing:f,FishMarket:{packSize:6},Weather:{absX:()=>0,absZ:()=>0},Chart:{target:null},Anchorage:{point:null},VoyageLog:{pending:[]},
   VoyageSurvival:{phase:'aboard',seen:new Set()}, Ledger:{state:{fishMarket:{bait:{}},navigation:{}}},
   SeaRegions:{at:()=>null},S:{t:0,simT:0},PassagePilot:{target:null},underway:true,harbourAt:()=>null
 };
 global.window={sailQA:q};
 global.document={documentElement:{hasAttribute:()=>true},getElementById:id=>id==='fish-land'?button:null,querySelectorAll:()=>[]};
 function sync(){
   button.dataset.open=String(Boolean(f.landingCue));
   button.disabled=Number.isFinite(f.rail?.netAge)||f.rail?.stage==='scoop';
 }
 function at(age){
   f.rail={stage:'settle',age:age-.01,rollRate:2.65,roll:0,netAge:Infinity,sign:1,strong:false,missed:false};
   f.updateRail(.01,f.landingReach);sync();
 }
 let clicks=0, id=0, accept=true;
 const page={locator(selector){
   assert.equal(selector,'#fish-land[data-open="true"]');
   return {first(){return this;},isVisible:async()=>!button.hidden&&button.dataset.open==='true',
     isEnabled:async()=>!button.disabled, async click(){
       assert.equal(button.dataset.open,'true');clicks++;
       if(accept)assert.equal(f.tryLand(),true);
       sync();
     }};
 },async evaluate(fn){return fn();}};
 const controls=makeLandingInput();
 const r={add:(_,kind,details)=>events.push({kind,...details})};
 return {f,button,events,at,sync,snapshot:browserSnapshot,reject:()=>{accept=false;},count:()=>clicks,
   update(dt=0){q.S.t+=dt;q.S.simT+=dt;controls.observe(browserSnapshot(),r);},
   try(release=async()=>{}){return controls.tryStart(page,browserSnapshot(),r,()=>String(++id),release);},
   close(){delete global.window;delete global.document;}};
}

test('the public cue leads the real flank; a closing instant and an extinguished cue do not click',async()=>{
 const s=fixture();
 try{
   s.at(1.99);
   assert.equal(s.f.canLand,true,'flank meets the current physical condition');
   assert.equal(s.f.landingCue,false,'the fish will roll back before the net reaches it');
   assert.equal(await s.try(),false);assert.equal(s.count(),0);assert.deepEqual(s.events,[]);

   s.at(1);assert.equal(s.f.landingCue,true);
   s.button.hidden=true;assert.equal(await s.try(),false);assert.equal(s.count(),0);
   s.button.hidden=false;
   assert.equal(await s.try(async()=>s.at(1.99)),true);
   assert.equal(s.count(),0);assert.deepEqual(s.events.map(e=>e.kind),['landing-cue-expired']);
   assert.equal(await s.try(),false);assert.equal(s.count(),0);
 }finally{s.close();}
});

test('lead input arms once; real contact is observed separately from securing a fish',async()=>{
 const s=fixture();
 try{
   s.at(1);assert.equal(await s.try(),true);assert.equal(await s.try(),false);assert.equal(s.count(),1);
   assert.equal(s.events[0].kind,'landing-armed');
   s.f.updateRail(.20,s.f.landingReach);s.f.checkNetContact(s.f.rail,.20);s.sync();s.update();s.update();
   assert.equal(s.f.rail.stage,'scoop');
   assert.deepEqual(s.events.map(e=>[e.kind,e.contact??null]),[['landing-armed',null],['landing-contact','scoop']]);
   // The driver reads the reported game phase: even an observed scoop is not a landed fish.
   s.f.phase='landed';s.sync();s.update();s.update();
   assert.equal(s.events[2].kind,'attempt-succeeded');assert.equal(s.events[2].attemptId,s.events[0].attemptId);
   assert.equal(s.events.length,3);
 }finally{s.close();}
});

test('a physical miss ends one arm; a delivered but unarmed input is not a second try during that cue',async()=>{
 const s=fixture();
 try{
   s.at(1);await s.try();s.f.distance=s.f.landingReach+.05;
   s.f.updateRail(.32,s.f.landingReach);s.f.checkNetContact(s.f.rail,.32);s.sync();s.update();
   assert.equal(s.events[1].contact,'miss');
   s.f.updateRail(.6,s.f.landingReach);s.f.checkNetContact(s.f.rail,.6);s.sync();s.update();
   assert.deepEqual(s.events.map(e=>e.kind),['landing-armed','landing-contact','attempt-failed']);
   assert.equal(s.events[2].reason,'net-window-ended-without-landing');

   s.update(.20);s.f.distance=1;s.at(1);s.reject();await s.try();s.update();await s.try();
   assert.equal(s.count(),2,'a second press is disallowed while the same cue remains lit');
   assert.equal(s.events[3].kind,'attempt-unverified');assert.equal(s.events[3].reason,'landing-input-not-armed');
   assert.equal(s.events.length,4);
 }finally{s.close();}
});

test('a missed scoop says which landing condition failed at the judge; reading it neither delays the next scoop nor hides the next cue',()=>{
 const zh=require('../src/i18n/angling.zh.js').default, s=fixture();
 try{
  const f=s.f, say=()=>f.railMessage(f.rail);
  // The real rail and contact window advance together.
  const advance=(seconds,dt=1/60)=>{for(let n=Math.round(seconds/dt);n>0;n--){f.updateRail(dt,f.landingReach);f.checkNetContact(f.rail,dt);}};
  const netFish={species:{id:'mackerel'},length:.44,weight:.8}, bigFish={species:{id:'bluefin'},length:1.5,weight:30};
  const failures=[
    ['off the working side',q=>{q.target={x:-1,z:0};},zh.railFarSide,zh.fishRolledAway],
    ['out of reach',q=>{q.distance=q.landingReach+.05;},zh.railOutOfReach,zh.railOutOfReach],
    ['too deep',q=>{q.fishDepth=.48;},zh.railTooDeep,zh.railTooDeep],
    ['slack line',q=>{q.looseLine=1.05;},zh.railSlack,zh.railSlack],
    ['taut line',q=>{q.tension=.82;},zh.railTight,zh.railTight],
    ['not side-on',q=>{q.rail.roll=0;},zh.netMissed,zh.fishRolledAway]
  ];
  // The same fish starts each time: at the rail, in reach, shallow, on a good line.
  const ready=(fish,far=false)=>{f.catchFish=fish;
    Object.assign(f,{target:{x:1,z:0},distance:far?f.landingReach+.05:1,fishDepth:.2,tension:.25,looseLine:.4});s.at(1);};
  // The judge, 320 ms into a scoop, on the state `fail` leaves at that frame.
  const judge=fail=>{f.updateRail(.32,f.landingReach);fail(f);f.checkNetContact(f.rail,.32);
    assert.equal(f.rail.missed,true);};

  for(const [gear,fish,enter] of [['net',netFish,zh.netHeadFirst],['alongside',bigFish,zh.steadyFish]]){
   const shown=[];
   for(const [name,fail,net,hand] of failures){
    ready(fish);assert.equal(f.canLand,true,gear+' '+name);
    assert.equal(f.tryLand(),true);assert.equal(say(),enter);
    judge(fail);
    assert.equal(say(),gear==='net'?net:hand,gear+' '+name);shown.push(say());
   }
   // Alongside, a fish off the working side and one not side-on share the existing hand cue.
   assert.equal(new Set(shown).size,gear==='net'?failures.length:failures.length-1,gear);
  }

  // Only the judge frame is kept: the line goes slack afterwards, and that takes over once the reason is read.
  ready(netFish,true);assert.equal(f.tryLand(),true);judge(()=>{});
  Object.assign(f,{distance:1,looseLine:1.05});
  let read=0;
  while(say()===zh.railOutOfReach){advance(1/60);read+=1/60;}
  assert.ok(Math.abs(read-2)<.05,'the reason stays readable for about two seconds, got '+read);
  assert.equal(say(),zh.railSlack);

  // The reason does not hold the net: it frees at the same instant as before.
  ready(netFish,true);assert.equal(f.tryLand(),true);judge(()=>{});
  assert.equal(f.tryLand(),false,'the net is still in the water');
  advance(.52);assert.equal(f.tryLand(),false);
  advance(1/60);assert.ok(f.rail.missedHold>0,'the reason is still showing when the net frees');
  assert.equal(say(),zh.railOutOfReach);
  assert.equal(f.tryLand(),true,'a second scoop is not delayed');assert.equal(say(),zh.netHeadFirst);

  // The next turn that offers the gear is never covered.
  for(const [fish,turn] of [[netFish,zh.netTiming],[bigFish,zh.holdAlongside]]){
   ready(fish,true);assert.equal(f.tryLand(),true);judge(()=>{});
   f.distance=1;advance(.53);
   assert.ok(f.rail.missedHold>0 && f.landingCue);
   assert.equal(say(),turn);
   // Nor does the old reason return when that turn closes inside its two seconds.
   f.checkNetContact(f.rail,1/60);f.rail.roll=0;
   assert.equal(f.landingCue,false);assert.notEqual(say(),zh.railOutOfReach);
  }
 }finally{s.close();}
});

test('one dark sample, repeated same-time reads, and a hidden control do not renew a cue',async()=>{
 const s=fixture();
 try{
   s.at(1);s.reject();await s.try();
   s.at(1.99);s.update(.20);s.update(); // two observations, only one time
   s.at(1);s.update(.20);assert.equal(await s.try(),false);
   s.at(1.99);s.button.hidden=true;s.update(.20);s.update(.20);
   s.button.hidden=false;s.at(1);s.update(.20);assert.equal(await s.try(),false);
   // Two distinct enabled-and-dark observations, then a new visible light.
   s.at(1.99);s.update(.20);s.update(.20);
   s.at(1);s.update(.20);assert.equal(await s.try(),true);
   assert.equal(s.count(),2);
 }finally{s.close();}
});
