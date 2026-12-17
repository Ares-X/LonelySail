'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {strategy}=require('./playtest-sailor.cjs');

// CPU input-order fixture only: no gameplay, simulated catches, or acceptance claims.
async function activeFight(){
  const keys=[], reads=[], events=[];
  let shown=true;
  const state={now:20,harbour:null,pilot:null,fish:'off',fishSpecies:null,hold:false,sailedState:'aboard',
    halted:false,paused:false,underway:true,grounding:false,anchor:false,tension:.4,canLand:false};
  const page={
    locator(css){return {
      first(){return this;},
      async isVisible(){reads.push(css);return css==='#fish-open'||css==='#fish-load'&&shown;},
      async isEnabled(){return true;},
      async click(){keys.push(css);if(css==='#fish-open')state.fish='ready';}
    };},
    keyboard:{
      down:async key=>{keys.push('down:'+key);if(key==='Space')state.hold=true;},
      up:async key=>{keys.push('up:'+key);if(key==='Space')state.hold=false;},
      press:async key=>{keys.push('press:'+key);if(key==='f'){state.fish='off';state.fishSpecies=null;}}
    },
    async evaluate(fn){
      if(fn.name==='browserSnapshot')return {...state};
      if(fn.name==='readEmptyFishingRig')return null;
      if(fn.toString().includes('Chart.places.find'))return null;
      throw Error('unexpected CPU read: '+fn.name);
    }
  };
  const r={time:s=>s.now,add:(_s,kind)=>events.push(kind)};
  const skipper=strategy('fisher',8);
  const act=()=>skipper.act(page,{...state},r);
  assert.equal(await act(),'preparing-fishing');
  Object.assign(state,{now:179.99,fish:'fight',fishSpecies:'sand-lance'});
  assert.equal(await act(),'fishing');
  assert.deepEqual(keys,['#fish-open','down:Space']);
  return {state,act,keys,reads,events,skipper,page,show:x=>{shown=x;}};
}

test('a visible already-held fight survives the 160s relocation boundary and can release reel normally',async()=>{
  const x=await activeFight();x.state.now=180;
  assert.equal(await x.act(),'fishing');
  assert(x.reads.includes('#fish-load'));
  assert.deepEqual(x.keys,['#fish-open','down:Space']);
  x.state.now=180.2;x.state.tension=.84;
  assert.equal(await x.act(),'fishing');
  assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space']);
  x.state.now=181;x.state.tension=.40;
  assert.equal(await x.act(),'fishing');
  assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space','down:Space']);
  assert.deepEqual(x.events,[]);
});
test('not shown, missing actual fish, or no actual held reel at cutoff keeps normal stow',async()=>{
  for(const alter of [x=>x.show(false),x=>{x.state.fishSpecies=null;},x=>{x.state.hold=false;}]){
    const x=await activeFight();alter(x);x.state.now=180;await x.act();
    assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space','press:f']);
    assert.equal(x.state.fish,'off');
    assert.deepEqual(x.events,[]);
  }
});
test('terminal phase, ordinary no-fight phase, or no longer visible fight may stow and cannot create a new cast',async()=>{
  for(const phase of ['landed','lost','ready','wait','off',null]){
    const x=await activeFight();x.state.now=180;
    assert.equal(await x.act(),'fishing');
    x.state.now=181;
    if(phase===null)x.show(false);else x.state.fish=phase;
    await x.act();
    if(phase==='off') assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space']);
    else assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space','press:f']);
    assert.deepEqual(x.events,[]);
  }
});
test('lost line safety and normal supervisor release both return originally-held keys',async()=>{
  const x=await activeFight();
  x.state.now=180;assert.equal(await x.act(),'fishing');
  x.state.now=181;x.state.grounding=true;await x.act();
  assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space','press:f']);
  const y=await activeFight();
  y.state.now=180;assert.equal(await y.act(),'fishing');
  await y.skipper.release(y.page);
  await y.skipper.release(y.page);
  assert.deepEqual(y.keys,['#fish-open','down:Space','up:Space']);
  assert.deepEqual(y.events,[]);
});
test('an actual halted game preserves the existing stop path instead of trying to fish',async()=>{
  const x=await activeFight();x.state.now=180;
  assert.equal(await x.act(),'fishing');
  x.state.now=180.2;x.state.halted=true;await x.act();
  assert.deepEqual(x.keys,['#fish-open','down:Space','up:Space']);
  assert.deepEqual(x.events,[]);
});
