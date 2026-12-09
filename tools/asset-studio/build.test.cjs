'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {buildStudio}=require('../build-assets.cjs');
test('Studio builds real catalog assets into an independent fingerprinted static site',t=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-studio-'));
  t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
  const manifest=buildStudio({directory});
  const official=require('../../assets/catalog.json');
  assert.equal(manifest.assets.filter(a=>a.status==='已集成').length,official.length);
  const pearl=manifest.assets.find(a=>a.id==='black-pearl');
  assert.ok(pearl.images.length);assert.ok(!pearl.model);
  for(const asset of manifest.assets)for(const file of [asset.model,...asset.images].filter(Boolean)){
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
