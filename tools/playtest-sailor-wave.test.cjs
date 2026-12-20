'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {advanceWindow,strategy}=require('./playtest-sailor.cjs');
const open={underway:true,sailedState:'aboard',fish:'off',harbour:null,anchor:false,grounding:false,paused:false,
  halted:false,pilot:null,crestNotice:true,waveCue:true,waveTurn:'a',dangerText:'巨浪 174° · 约 2 秒 · 收帆迎浪'};
function wheel(){
 const calls=[],notices=[],page={
   keyboard:{down:async k=>calls.push('down:'+k),up:async k=>calls.push('up:'+k),press:async k=>calls.push('press:'+k)},
   locator(){return {first(){return this;},isVisible:async()=>false};},evaluate:async()=>null
 };
 return {calls,notices,page,receipt:{time:()=>545,add(s,kind,details){notices.push([kind,details]);}}};
}
test('each skipper acts on the same published crest once the ordinary pilot has handed back the helm',async()=>{
 for(const role of ['explorer','trader','wanderer','fisher']){
   const {calls,notices,page,receipt}=wheel(),captain=strategy(role,24);
   await captain.act(page,open,receipt);
   await captain.act(page,open,receipt);
   assert.deepEqual(calls,['down:s','down:a'],role);
   assert.deepEqual(notices,[['wave-helm-input',{keys:['s','a'],source:'visible-voyage-danger'}]],role);
   // A briefly obscured HUD is not a new crest. Do not redouble the same turn.
   await captain.act(page,{...open,waveCue:false},receipt);
   await captain.act(page,open,receipt);
   assert.deepEqual(calls.filter(k=>!k.startsWith('press:')),['down:s','down:a','up:a','up:s','down:s'],role);
 }
});
test('a fresh order can reverse the tiller between breakers while the skipper bails',async()=>{
 const {calls,page,receipt}=wheel(),captain=strategy('explorer',24);
 for(const waveTurn of ['a',null,'a','d'])await captain.act(page,{...open,waveTurn,canBail:true},receipt);
 await captain.act(page,{...open,crestNotice:false,waveCue:false,inDanger:true},receipt);
 assert.deepEqual(calls,['down:o','down:s','down:a','up:a','down:a','up:a','down:d','up:o','up:d','up:s']);
});
test('flooding alone, an obscured mark, or helm not free never makes a crest manoeuvre',async()=>{
 for(const changes of [{crestNotice:false,waveCue:false,hudRiskNotice:'船舱进水 99% · 仍在上涨，进港修船'},
   {waveCue:false},{harbour:'cape'},{pilot:'home'},{paused:true},{grounding:true},{anchor:true},{fish:'fight'}]){
   const {calls,notices,page,receipt}=wheel();
   await strategy('trader',24).act(page,{...open,...changes},receipt);
   assert.deepEqual(calls.filter(k=>!k.startsWith('press:')),[]);
   assert.deepEqual(notices,[]);
 }
});
test('step observes the actual crest marker at normal rate, not generic flood text',()=>{
 let crest=false,n=0;
 const q={S:{t:0,simT:0},Ledger:{state:{navigation:{epoch:0}}},PassagePilot:{target:null},VoyageSurvival:{phase:'aboard'},
   voyageRate:()=>1,render:()=>true,advanceFrame(dt){this.S.t+=dt;this.S.simT+=dt;crest=++n===2;}};
 const hud={hidden:false,textContent:'Breaking wave · Furl sail and turn into the wave',hasAttribute:key=>crest&&key==='data-crest'};
 global.window={sailQA:q};global.document={getElementById:()=>hud};
 try{
   const w=advanceWindow({playerBudget:1,seaBudget:1,watch:true});
   assert.equal(n,2);
   assert.equal(w.spans[0].sea,.08);
   crest=false;n=0;hud.textContent='船舱进水 99% · 仍在上涨，进港修船';
   q.advanceFrame=function(dt){this.S.t+=dt;this.S.simT+=dt;n++;};
   assert.ok(Math.abs(advanceWindow({playerBudget:.20,seaBudget:1,watch:true}).spans[0].sea-.20)<1e-9);
   assert.equal(n,5);
 }finally{delete global.window;delete global.document;}
});
