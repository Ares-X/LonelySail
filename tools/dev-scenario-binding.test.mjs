import assert from 'node:assert/strict';
import test from 'node:test';
import {createScenarioBinding} from './dev-scenario-binding.mjs';

const click={isTrusted:true}; // synthetic unit witness; native UI requires actual browser event
const base={canOpen:()=>true,getState:()=>({weatherOptions:[],editable:false}),subscribe:()=>()=>{}};
function setup(){
 let allowed=false, auth, closed=0, writes=0, exits=0;
 const editor={
   preview(a){return {ok:true,view:{revision:1,requested:{windSpeed:8},effective:a?.effective??null}};},
   apply(){writes++;return {ok:true,applied:true,revision:1};},
   restoreNatural(){return {ok:true,applied:false,revision:1};},
   close(){closed++;}
 };
 const b=createScenarioBinding({base,prove:()=>allowed,connect(a){auth=a;return a.writableSession()===a.lease?editor:null;},
   readActual:()=>({windSpeed:5}),onExit:()=>{assert.equal(auth.writableSession(),null);exits++;}});
 return {b,allow:()=>{allowed=true;},deny:()=>{allowed=false;},check:()=>({auth,closed,writes,exits})};
}
test('default denied and admission does not bypass the explicit user gesture',()=>{
 const absent=createScenarioBinding({base,connect(){throw Error('must not connect')}});
 assert.equal(absent.canActivate(),false);
 assert.equal(absent.activate(click).ok,false);
 const s=setup();
 assert.equal(s.b.activate(click).ok,false);
 s.allow();
 assert.equal(s.b.activate({isTrusted:false}).ok,false);
 assert.equal(s.b.adapter.apply({windSpeed:8}).ok,false);
 assert.equal(s.check().auth,undefined);
});
test('lease is local, only one, reports measured and requested separately; no map',()=>{
 const s=setup();s.allow();assert.equal(s.b.activate(click).ok,true);
 assert.equal(s.b.activate(click).ok,false);
 assert.equal(s.b.adapter.armChartPick().ok,false);
 assert.equal(s.b.adapter.placeSelected().ok,false);
 assert.equal(s.b.adapter.getState().canPick,false);
 assert.equal(s.b.adapter.apply({windSpeed:8}).view.effective.windSpeed,5);
 assert.equal(s.b.adapter.getState().view.requested.windSpeed,8);
 assert.equal(s.check().writes,1);
 assert.equal(s.b.adapter.restoreNatural().applied,false);
});
test('proof loss closes and never re-arms a realm; Exit revokes before external disposal',()=>{
 const s=setup();s.allow();s.b.activate(click);s.deny();
 assert.equal(s.b.adapter.apply({windSpeed:8}).ok,false);
 assert.equal(s.check().auth.writableSession(),null);
 assert.equal(s.check().closed,1);s.allow();assert.equal(s.b.activate(click).ok,false);
 const e=setup();e.allow();e.b.activate(click);
 assert.deepEqual(e.b.adapter.leaveTest(),{ok:true,applied:true,view:null,ended:true});
 assert.equal(e.check().exits,1);assert.equal(e.check().closed,1);
 assert.equal(e.b.adapter.leaveTest().ok,false);
 assert.equal(e.b.adapter.apply({windSpeed:8}).ok,false);
 assert.equal(e.b.activate(click).ok,false);
});

test('search and selection need a user click and the current private lease',()=>{
 let proof=true, searches=0, choices=[];
 const binding=createScenarioBinding({base,prove:()=>proof,connect:()=>({close(){}}),
   connectPlacement:()=>({searchNearby(){searches++;return {ok:true};},chooseNearby(...xs){choices.push(xs);return {ok:true};},close(){}})});
 const a=binding.adapter, point={x:120,z:155};
 assert.equal(a.searchNearby(click).ok,false);
 assert.equal(binding.activate(click).ok,true);
 assert.equal(a.searchNearby({isTrusted:false}).ok,false);
 assert.equal(a.chooseNearby(undefined,point,true).ok,false);
 assert.equal(a.searchNearby(click).ok,true);
 assert.equal(a.chooseNearby(click,point,true).ok,true);
 proof=false;
 assert.equal(a.searchNearby(click).ok,false);
 assert.equal(a.chooseNearby(click,point,true).ok,false);
 assert.equal(searches,1);
 assert.deepEqual(choices,[[point,true]]);
});
