'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createDevPanelCore,assertPlayerRelease,DEV_ARTIFACT}=require('./dev-panel-core.cjs');

test('ordinary build, unknown mode, practice, and manual-fixture starts cannot open',()=>{
  let reads=0;const readSnapshot=()=>{reads++;throw Error('must not read a voyage');};
  const cases=[{mode:'story'},{developerBuild:'true',mode:'free'},{developerBuild:true,mode:'dev'},
    {developerBuild:true,mode:'hardcore',practice:true},{developerBuild:true,mode:'free',manualFrames:true}];
  for(const policy of cases){
    const api=createDevPanelCore({...policy,readSnapshot,query:'?dev=1',localPreference:true});
    assert.equal(api.open(),false);
    assert.equal(api.getState(),null);
    assert.deepEqual(api.apply({type:'teleport'}),{ok:false,reason:'write-isolation-unverified'});
  }
  assert.equal(reads,0);
});
test('same Story, Free and Hardcore slots get a frozen read projection, no gameplay or save writes',()=>{
  for(const mode of ['story','free','hardcore']){
    const data=Object.freeze({hour:12,windMps:3,windFrom:180,speedMps:2,clockPaused:false,account:'private-ignored'});
    let reads=0, writes=0;
    const api=createDevPanelCore({developerBuild:true,mode,readSnapshot:()=>{reads++;return data;},relocate(){writes++;}});
    assert.equal(api.authorized,true);assert.equal(api.canOpen(),true);
    assert.equal(api.getState(),null);assert.equal(reads,0);assert.equal(api.open(),true);
    const view=api.getState();
    assert.deepEqual(view,{mode,hour:12,windMps:3,windFrom:180,speedMps:2,clockPaused:false});
    assert(Object.isFrozen(view));assert.notEqual(view,data);
    assert.deepEqual(api.apply({type:'teleport',x:9,z:8}),{ok:false,reason:'write-isolation-unverified'});
    assert.deepEqual(api.apply({type:'weather',preset:1}),{ok:false,reason:'write-isolation-unverified'});
    assert.deepEqual(api.safeRestore(),{ok:true,changedVoyage:false});
    assert.equal(api.getState(),null);assert.equal(writes,0);assert.equal(reads,1);
  }
});
test('release fuse blocks Dev or QA markers in normal game HTML, offline download and standalone JavaScript',()=>{
  assert.doesNotThrow(()=>assertPlayerRelease(new Map([['index.html','<html>Player</html>'],
    ['download/lonelysail.html',Buffer.from('<html>Offline player</html>')],['assets/observer.deadbeef.js','/* readonly observer */']])));
  for(const [path,source] of [['index.html','<main data-lonelysail-dev-panel>Dev</main>'],
    ['download/lonelysail.html','/* '+DEV_ARTIFACT+' */'],
    ['game.123.js','Object.defineProperty(window,"sailQA",{})'],
    ['assets/observer.deadbeef.js','/*! LonelySail browser probes v1 */']]){
    assert.throws(()=>assertPlayerRelease(new Map([[path,Buffer.from(source)]])),/Non-player diagnostics in release output/);
  }
});
