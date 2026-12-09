'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {buildStudio,publishedDrafts}=require('../build-assets.cjs');
test('Studio builds real catalog assets into an independent fingerprinted static site',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-studio-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const manifest=buildStudio({directory});
  const official=require('../../assets/catalog.json');
  assert.equal(manifest.assets.filter(a=>a.kind==='official').length,official.length);
  assert.ok(manifest.assets.filter(a=>a.kind==='official').every(a=>a.assetId===a.id&&a.version===a.model.sha256.slice(0,12)));
  const pearl=manifest.assets.find(a=>a.assetId==='black-pearl'&&a.kind==='draft');
  assert.ok(pearl.id.startsWith('black-pearl--'));
  assert.ok(pearl.images.length || pearl.model);
  for(const asset of manifest.assets)for(const file of [asset.model,asset.thumbnail,...asset.images,...asset.lods].filter(Boolean)){
    const bytes=fs.readFileSync(path.join(directory,file.url));
    assert.equal(bytes.length,file.bytes);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),file.sha256);
  }
  const html=fs.readFileSync(path.join(directory,'index.html'),'utf8');
  const entry=html.match(/src="(static\/studio-[\w-]+\.js)"/);
  assert.ok(entry);assert.ok(fs.existsSync(path.join(directory,entry[1])));
  assert.ok(!html.includes('STUDIO_ENTRY'));
  assert.ok(!fs.existsSync(path.join(directory,'download')));
  assert.ok(!fs.existsSync(path.join(directory,'sw.js')));
  assert.ok(!fs.readdirSync(directory).some(name=>name.startsWith('game.')));
});

test('only opted-in draft versions are published and associated with the stable asset ID',()=>{
  const base={id:'green-sea-turtle',title:'绿海龟候选',category:'wildlife',status:'建模中',images:[{file:'art/studio/green-sea-turtle/concept.webp',label:'参考'}]};
  const paths=[];
  const publish=(file,allowed)=>{assert.match(file,allowed);paths.push(file);return {url:file};};
  const rows=publishedDrafts([
    {...base,version:'v1',publish:true},
    {...base,version:'v2',publish:true},
    {...base,version:'private',publish:false,images:[{file:'art/studio/do-not-publish.webp',label:'未公开'}]},
    {...base,version:'unset',images:[{file:'art/studio/also-private.webp',label:'未公开'}]}
  ],publish);
  assert.deepEqual(rows.map(r=>[r.id,r.assetId,r.kind]),[
    ['green-sea-turtle--v1','green-sea-turtle','draft'],
    ['green-sea-turtle--v2','green-sea-turtle','draft']]);
  assert.equal(paths.length,2);
  assert.throws(()=>publishedDrafts([{...base,version:'v3',publish:true,status:'待集成'}],publish),/actual media\/model/);
  assert.throws(()=>publishedDrafts([{...base,version:'v1',publish:true},{...base,version:'v1',publish:true}],publish),/Duplicate draft version/);
});

test('published version records join evidence, explicit LOD and reviews only for that exact version',()=>{
  const {applyRecords}=require('./asset-data.cjs');
  const paths=[];
  const publish=(file,allowed)=>{assert.match(file,allowed);paths.push(file);return {url:file};};
  const asset={assetId:'ship',version:'v1',kind:'draft',images:[],reviews:[],lods:[],model:{url:'base.glb'}};
  const review={reviewer:'Tester',verdict:'需修改',notes:'检查桅杆',date:'2026-12-09T00:00:00Z'};
  applyRecords([asset],[
    {assetId:'ship',version:'v1',publish:true,
      images:[{file:'art/studio/ship/game.webp',label:'游戏截图',kind:'game'}],
      lods:[{level:'lod-1',file:'art/studio/ship/lod-1.glb'}],
      reviews:[{...review,publish:true},{...review,notes:'not public',publish:false}]},
    {assetId:'ship',version:'private',publish:true,images:[{file:'art/studio/ship/private.webp',label:'hidden'}]}
  ],publish,new Set());
  assert.equal(asset.images[0].kind,'game');
  assert.equal(asset.lods[0].level,'lod-1');
  assert.equal(asset.reviews.length,1);
  assert.equal(paths.length,2);
});
