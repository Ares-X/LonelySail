'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');

const source=fs.readFileSync(path.join(__dirname,'../src/community/encounter-pose.js'),'utf8');
const protocol=vm.runInNewContext(source+'\nEncounterPose');
const pose={x:-275712,z:54016,heading:1.2,ship:'sloop',sail:.8};

test('only accepts the unordered, non-retransmitting WebRTC channel',()=>{
  const channel={label:protocol.label,ordered:false,maxRetransmits:0,maxPacketLifeTime:null,negotiated:false};
  assert.equal(protocol.accepts(channel),true);
  for (const change of [{ordered:true},{maxRetransmits:1},{maxPacketLifeTime:30},{negotiated:true},{label:'unrelated'}]) {
    assert.equal(protocol.accepts({...channel,...change}),false);
  }
});

test('drops congested samples and preserves the existing v1 wire envelope',()=>{
  const frames=[];
  const channel={readyState:'open',bufferedAmount:40,send:value=>frames.push(value)};
  const frame={v:1,seq:0};
  assert.equal(protocol.send(channel,frame,pose),false);
  assert.equal(frame.seq,0);
  channel.bufferedAmount=0;
  assert.equal(protocol.send(channel,frame,{...pose,sail:.4}),true);
  assert.deepEqual(frames.map(value=>JSON.parse(value)),[{v:1,seq:1,...pose,sail:.4}]);
});

test('rejects duplicate, earlier, malformed and oversized incoming frames',()=>{
  const frame=JSON.stringify({v:1,seq:3,...pose});
  assert.equal(protocol.read(frame,2)?.seq,3);
  assert.equal(protocol.read(frame,3),null);
  assert.equal(protocol.read(frame,4),null);
  assert.equal(protocol.read('{garbled',0),null);
  assert.equal(protocol.read(JSON.stringify({v:1,seq:3,ship:'帆'.repeat(180)}),0),null);
  assert.equal(protocol.utf8Bytes('帆🛟'),7);
});
