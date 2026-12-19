'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {inspect,encode}=require('./playtest-sailor-video.cjs');

function fixture(t,times=[2,8,12,18]) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sailor-video-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const frames=times.map((atSeconds,i)=>({atSeconds,file:'frame-'+String(i+1).padStart(3,'0')+'.png'}));
  const index={scope:'drawn-frames-only',role:'trader',seed:317,startSeconds:0,endSeconds:20,frames,captureError:null};
  const save=()=>fs.writeFileSync(path.join(dir,'witness.json'),JSON.stringify(index));
  for(const f of frames)fs.writeFileSync(path.join(dir,f.file),''); // index-only checks
  save();
  return {dir,index,save};
}
test('preserves uneven observed cadence; rejects omitted, reordered or unindexed files',t=>{
  const {dir,index,save}=fixture(t);
  assert.equal(inspect(dir,6).largestGap,6);
  index.frames[2].atSeconds=8;save();assert.throws(()=>inspect(dir,6),/increase/);
  index.frames[2].atSeconds=12;index.frames[2].file='frame-004.png';save();
  assert.throws(()=>inspect(dir,6),/frame index/);
  index.frames[2].file='frame-003.png';save();
  fs.writeFileSync(path.join(dir,'frame-005.png'),'');assert.throws(()=>inspect(dir,6),/Unindexed/);
  fs.unlinkSync(path.join(dir,'frame-005.png'));
  fs.unlinkSync(path.join(dir,'frame-003.png'));assert.throws(()=>inspect(dir,6),/ENOENT/);
});
test('refuses missing time at front, middle, or end and explicit errors',t=>{
  for(const times of [[7,10,14,18],[2,8,16,18],[2,6,10,13]]) {
    const {dir}=fixture(t,times);
    assert.throws(()=>inspect(dir,6),/Sampling gap/);
  }
  const {dir,index,save}=fixture(t);index.captureError='screenshot timeout';save();
  assert.throws(()=>inspect(dir,6),/completed/);
});
const hasTools=['ffmpeg','ffprobe'].every(c=>spawnSync(c,['-version'],{stdio:'ignore'}).status===0);
test('codec roundtrip keeps actual indexed PNGs and VFR times; no partial or duplicate output',{skip:!hasTools},t=>{
  const {dir}=fixture(t);
  // This pattern is only a codec fixture, never voyage evidence.
  const made=spawnSync('ffmpeg',['-nostdin','-y','-loglevel','error','-f','lavfi','-i','testsrc2=size=64x48:rate=1','-frames:v','4','-threads','1','frame-%03d.png'],{cwd:dir,encoding:'utf8'});
  assert.equal(made.status,0,made.stderr);
  const result=encode(dir,6);
  assert.equal(result.frames,4);assert.deepEqual(result.observed,[2,18]);assert.equal(result.largestGapGameSeconds,6);
  assert.throws(()=>encode(dir,6),/already exists/);
  fs.unlinkSync(path.join(dir,'witness.mp4'));fs.writeFileSync(path.join(dir,'frame-002.png'),'invalid PNG');
  assert.throws(()=>encode(dir,6),/capture PNG/);
  assert(!fs.existsSync(path.join(dir,'witness.mp4')));
  assert(!fs.readdirSync(dir).some(f=>f.startsWith('.encode-')));
});
