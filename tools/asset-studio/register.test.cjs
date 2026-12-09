'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {registerBatch,registerReview}=require('./register.cjs');
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-register-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const repo=path.join(root,'repo'),input=path.join(root,'in');
  fs.mkdirSync(path.join(repo,'art/studio'),{recursive:true});fs.mkdirSync(path.join(repo,'assets'));
  fs.writeFileSync(path.join(repo,'art/studio/catalog.json'),'[]');
  fs.writeFileSync(path.join(repo,'art/studio/records.json'),'[]');
  fs.writeFileSync(path.join(repo,'assets/catalog.json'),'[]');
  const dir=path.join(input,'test-ship','v1');fs.mkdirSync(dir,{recursive:true});
  const real=path.resolve(__dirname,'../../assets/harbour/coiled-rope.glb');
  fs.copyFileSync(real,path.join(dir,'model.glb'));fs.copyFileSync(real,path.join(dir,'lod-1.glb'));
  fs.copyFileSync(path.resolve(__dirname,'../../assets/discover/pearl-dusk.webp'),path.join(dir,'game-dusk.webp'));
  return {repo,input};
}
test('batch import copies real GLB, explicit LOD and screenshot without public opt-in by default',t=>{
  const {repo,input}=fixture(t);
  const plan=registerBatch(repo,input,{category:'vessels',dryRun:true});
  assert.equal(plan[0].publish,false);
  assert.equal(plan[0].images[0].kind,'game');
  assert.equal(plan[0].lods[0].level,'lod-1');
  assert.ok(!fs.existsSync(path.join(repo,plan[0].model)));
  const [entry]=registerBatch(repo,input,{category:'vessels'});
  assert.ok(fs.existsSync(path.join(repo,entry.model)));
  assert.throws(()=>registerBatch(repo,input,{category:'vessels'}),/existing asset version/);
});
test('review import targets an actual version; notes are not published unless opted in',t=>{
  const {repo,input}=fixture(t);
  registerBatch(repo,input,{category:'vessels'});
  const review={assetId:'test-ship',version:'v1',reviewer:'Reviewer',date:'2026-12-09T00:00:00.000Z',verdict:'需修改',notes:'修正帆索'};
  assert.throws(()=>registerReview(repo,{...review,version:'missing'}),/existing asset version/);
  const record=registerReview(repo,review);
  assert.equal(record.reviews[0].publish,false);
  assert.throws(()=>registerReview(repo,review),/already recorded/);
  assert.equal(registerReview(repo,{...review,date:'2026-12-10T00:00:00.000Z'},{publish:true}).reviews[1].publish,true);
});
