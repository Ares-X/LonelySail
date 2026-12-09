'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Execute the same closure that page.evaluate serializes, without a GPU.
const source = fs.readFileSync(process.env.ABLATION_SOURCE || path.join(__dirname, 'render-ablation.cjs'), 'utf8');
const start = source.indexOf('  state.sync = async () => {');
const end = source.indexOf('\n  };', start) + '\n  };'.length;
assert(start >= 0 && end > start, 'state.sync not found');
const syncSource = source.slice(start,end);

function fixture({statuses=[], create=true, lost=false, loseOnTask=false, timeStep=10000}={}) {
  const state = {}, stats={created:0,deleted:0,waits:0,flushes:0,tasks:0};
  let clock=0;
  const gl={ALREADY_SIGNALED:0x911A,TIMEOUT_EXPIRED:0x911B,CONDITION_SATISFIED:0x911C,WAIT_FAILED:0x911D,SYNC_GPU_COMMANDS_COMPLETE:0x9117,
    isContextLost:()=>lost,
    fenceSync(){stats.created++;return create?{}:null;},
    flush(){stats.flushes++;},
    clientWaitSync(){stats.waits++;return statuses.shift() ?? gl.TIMEOUT_EXPIRED;},
    deleteSync(){stats.deleted++;}
  };
  vm.runInNewContext(syncSource,{state,gl,performance:{now:()=>clock},nextTask:async()=>{
    stats.tasks++;clock+=timeStep;if(loseOnTask)lost=true;
    if(stats.tasks>6)throw Error('fixture detected unbounded wait');
  }});
  return {sync:state.sync,stats};
}
test('already signaled fence succeeds and deletes exactly once',async()=>{
  const f=fixture({statuses:[0x911A]});await f.sync();assert.equal(f.stats.deleted,1);assert.equal(f.stats.tasks,0);
});
test('timeout then signaled succeeds and deletes exactly once',async()=>{
  const f=fixture({statuses:[0x911B,0x911C]});await f.sync();assert.equal(f.stats.deleted,1);assert.equal(f.stats.tasks,1);
});
test('WAIT_FAILED rejects instead of reporting a completed frame',async()=>{
  const f=fixture({statuses:[0x911D]});await assert.rejects(f.sync(),/fence wait failed/i);assert.equal(f.stats.deleted,1);
});
test('null fence fails before polling',async()=>{
  const f=fixture({create:false,statuses:[0x911D]});await assert.rejects(f.sync(),/create GPU fence/i);assert.equal(f.stats.waits,0);assert.equal(f.stats.deleted,0);
});
test('context already lost fails before allocating a fence',async()=>{
  const f=fixture({lost:true,statuses:[0x911D]});await assert.rejects(f.sync(),/context lost/i);assert.equal(f.stats.created,0);
});
test('context lost while polling rejects and retires fence',async()=>{
  const f=fixture({loseOnTask:true,statuses:[0x911B,0x911D]});await assert.rejects(f.sync(),/context lost/i);assert.equal(f.stats.deleted,1);assert.equal(f.stats.waits,1);
});
test('permanently pending fence exits at deadline and retires fence',async()=>{
  const f=fixture();await assert.rejects(f.sync(),/within 30s/i);assert.equal(f.stats.tasks,3);assert.equal(f.stats.deleted,1);
});
