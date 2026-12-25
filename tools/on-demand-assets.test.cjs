'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {isOnDemand, onDemandPrefixes} = require('./game-runtime.cjs');

test('on-demand files include decorative fonts and art and the models of scenes away from the berth', () => {
  for (const file of ['assets/ui/favicon.39d666af0a0e3cd4.png', 'assets/ui/chart-paper.webp', 'assets/ui/chart-landmarks.66913a67fac9f681.webp',
    'assets/ui/chart-world.74ebfb808677672a.webp', 'assets/ui/logbook-paper.2a59b88754be3f8f.webp',
    'assets/ui/nature-site.8d8744125ea699b1.jpg', 'assets/ui/port-office.ba2b1dbfbd41adca.webp',
    'assets/ui/cargo-plates.d89ea4cc6aae6bb8.webp', 'assets/ui/mail-boat.3158fafe681d0cdb.webp',
    'assets/fonts/sail-chart.208db83a9fb6cc3b.woff2',
    'assets/camp/stone-fire-pit.f8a620acee444f46.glb', 'assets/wildlife/green-sea-turtle.d3dee429cf7eb770.glb', 'assets/wildlife/humpback.ff92aa65887a0648.glb',
    'assets/apparitions/cthulhu.bb8629e18e421840.glb',
    'assets/vessels/cabin-lantern.bc0a44d23cb1250f.glb', 'assets/archaeology/kiln-wreck.ab8e5abee24f14e3.glb']) {
    assert.equal(isOnDemand(file), true, file);
  }
  // Anything unlisted, including a file added later, stays a startup resource.
  for (const file of ['assets/coast/bedrock-albedo.bcdc0f646f85e4e6.jpg', 'assets/audio/detail-foley.bd0391d912b23f2f.mp3',
    'assets/harbour/delivery-crate.92277c877f9a1564.glb', 'assets/fonts/new-face.123456789abcdef0.woff2',
    'assets/fonts/sail-chart-alternate.123456789abcdef0.woff2',
    'assets/ui/harbour-cover.c761e01d42766fbb.webp',
    'assets/vessels/a-later-ship.glb', 'assets/ui/a-later-panel.webp']) {
    assert.equal(isOnDemand(file), false, file);
  }
  assert.ok(onDemandPrefixes.every(prefix => prefix.startsWith('assets/') && !prefix.endsWith('.')));
});

test('the published build marks every on-demand file and keeps the startup set complete', () => {
  const {renderBuild} = require('./build-game.cjs');
  const files = renderBuild(true, {previewWebsite: false});
  const lists = html => {
    const get = name => JSON.parse(html.match(new RegExp("data-" + name + "='([^']*)'"))[1].replace(/&quot;/g, '"'));
    return {assets: get('assets'), onDemand: get('on-demand'), models: get('on-demand-models'), everyModel: Object.keys(get('models'))};
  };
  const web = lists(files.get('index.html').toString('utf8'));
  assert.ok(web.onDemand.length > 0 && web.onDemand.length < web.assets.length);
  assert.deepEqual(web.onDemand, web.assets.filter(isOnDemand));
  const startup = web.assets.filter(url => !web.onDemand.includes(url));
  for (const prefix of ['assets/coast/', 'assets/audio/', 'assets/harbour/'])
    assert.ok(startup.some(url => url.startsWith(prefix)), prefix + ' stays a startup resource');
  assert.ok(web.onDemand.some(url => url.includes('/favicon.')), 'the icon streams after the helm');
  const chartFont = web.onDemand.find(url => url.startsWith('assets/fonts/sail-chart.'));
  assert.ok(chartFont, 'chart lettering does not gate the helm');
  assert.ok(files.get('sw.js').includes(JSON.stringify(chartFont)), 'the font is still in verified local-cache releases');
  assert.deepEqual(web.models, web.everyModel.filter(isOnDemand));
  assert.ok(web.everyModel.filter(url => url.startsWith('assets/harbour/')).every(url => !web.models.includes(url)),
    'the berth cargo is prepared before the helm');
  // The standalone edition embeds its files and still names the models that parse on demand.
  const offline = lists(files.get('download/lonelysail.html').toString('utf8'));
  assert.deepEqual(offline.assets, []);
  assert.deepEqual(offline.models, web.models);
});

test('camp falls back and releases decoded ownership after prepareProps rejects', async t => {
  const {readFileSync} = require('node:fs');
  const {runInNewContext} = require('node:vm');
  const {transformSync} = require('esbuild');
  const three=await import('three');
  const {BoxGeometry,Group,Mesh,MeshStandardMaterial,Scene} = three;
  const {disposeVoyageObject} = await import('../src/render/scene/gltf-resource.js');
  const file = require('node:path').join(__dirname,'../src/render/scene/camp.js');
  const code = transformSync(readFileSync(file,'utf8'),{format:'cjs',sourcefile:file}).code;
  const settle = () => new Promise(setImmediate);

  function setup(reject = false, cleanupReject = false) {
    const mesh = () => new Mesh(new BoxGeometry(),new MeshStandardMaterial());
    const tally = () => Object.assign(new Group(),{visible:false,show(){}});
    const asset=new Group(), first=mesh(), second=mesh(), fallback=mesh(), furniture=mesh();
    const sheltered=mesh(), pines=mesh(), growth=new Group();growth.add(pines);
    asset.add(first,second);
    const released = Object.fromEntries(Object.entries({first,second,fallback,furniture,pines}).map(([key,node])=>{
      const counts=[0,0];
      node.geometry.addEventListener('dispose',()=>counts[0]++);
      node.material.addEventListener('dispose',()=>counts[1]++);
      return [key,counts];
    }));
    const prepared = new Set(), warnings = [];
    let deliver;
    const loadCampProps = () => new Promise(resolve=>{deliver=()=>resolve(asset);});
    const prepareProps = root => root.traverse(node=>{
      if (!node.isMesh) return;
      if (node===second && reject) throw Error('fixture prop eligibility rejection');
      const handle={};
      prepared.add(handle);
      node.geometry.addEventListener('dispose',()=>assert.ok(prepared.delete(handle),'prepared handle disposed twice'));
    });
    if (cleanupReject) second.material.addEventListener('dispose',()=>{throw Error('fixture dispose rejection');});
    const dependencies = {
      '../../core/scene-identifiers.js':require('../src/core/scene-identifiers.js'),
      three,
      '../props.js':{prepareProps},
      './beach-ground.js':{beachGround:()=>({group:growth,clear:()=>[pines]})},
      './storm-petrels.js':{stormPetrels:()=>{throw Error('No petrels in the pines');}},
      '../../world/camp-canopy-layout.js':{campRoof:{uMin:-3,uMax:1,vMin:1,vMax:4}},
      '../../world/geography.js':{Globe:{dx:x=>x}},
      '../../world/waves.js':{Waves:{originX:0,originZ:0}},
      './camp-assets.js':{loadCampProps,disposeCampProps:disposeVoyageObject},
      './camp-furniture.js':{makeCampFurniture:()=>({shelter:furniture,sheltered,stack:tally(),creel:new Group()}),
        makeHearth:()=>({ashes:mesh(),billets:tally()}),makeHearthFallback:()=>fallback,makeFallenWood:mesh,makeArmful:tally,makePlot:mesh},
      '../fire-shade.js':{measureRim(){}},
      './camp-grill.js':{makeCampGrill:()=>({group:new Group(),update(){},dispose(){}})},
      '../../voyage/aboard.js':{CampCooking:{round:null,creel:[]},CampShore:{seated:false,place:{}},CampLife:{up:true,hearth:{u:0,v:0},wood:{pieces:[],lying:[],carried:0,stacked:0}}},
      '../../voyage/camera.js':{Cam:{pos:[0,0,0],dir:[0,0,1]}},
      './scene-material.js':{TEXTURED_PROP_RENDER_ORDER:10000}
    };
    const module = {exports:{}};
    runInNewContext(code,{module,exports:module.exports,AbortController,
      console:{warn:(label,error)=>warnings.push({label,error})},
      require:name=>{assert.ok(Object.hasOwn(dependencies,name),name);return dependencies[name];}
    },{filename:file});
    const scene=new Scene(), camp=module.exports.campScene(scene);
    const beach={name:'pine',axes:[1,0,0,1],fire:{x:0,z:0},ground:()=>0}, site={...beach,beach};
    assert.equal(camp.prepare(null),false);
    assert.equal(camp.prepare({site,storageScale:1,sky:{fogCol:[0,0,0]},
      sample:{visit:1,rise:1,axes:[1,0,0,1],firePoint:[0,0,0],weather:{wetOpen:.5,wetCovered:.03,fog:0},
        light:{red:1,green:1,blue:1,localX:0,localY:0,localZ:0,intensity:0,coalHeat:0},fire:{billets:0}}}),true);
    assert.equal(sheltered.material.userData.scene.wet,.03);
    assert.equal(furniture.material.userData.scene.wet,.5);
    assert.equal(pines.material.userData.scene.wet,.5);
    return {camp,scene,fallback,asset,released,prepared,warnings,deliver};
  }

  await t.test('the stones wait for the scanned ring, which is disposed once at exit',async()=>{
    const x=setup();
    assert.equal(x.camp.assetState,'loading');assert.equal(x.fallback.parent,null);
    x.deliver();await settle();
    assert.equal(x.camp.assetState,'ready');
    assert.equal(x.fallback.parent,null);
    assert.deepEqual(x.released.first,[0,0]);
    assert.equal(x.prepared.size,2);
    assert.deepEqual(x.released.pines,[0,0]);
    x.camp.release();
    assert.deepEqual(x.released.pines,[1,1]);
    assert.deepEqual(x.released.first,[1,1]);assert.deepEqual(x.released.second,[1,1]);
    assert.deepEqual(x.released.fallback,[0,0]);
    assert.equal(x.prepared.size,0);
    assert.equal(x.warnings.length,0);
  });

  await t.test('late asset is disposed without preparing or remounting',async()=>{
    const x=setup();
    x.camp.release();x.deliver();await settle();
    assert.equal(x.camp.assetState,'idle');
    assert.equal(x.scene.children.length,0);
    assert.deepEqual(x.released.first,[1,1]);assert.deepEqual(x.released.second,[1,1]);
    assert.equal(x.prepared.size,0);assert.equal(x.warnings.length,0);
  });

  await t.test('failed preparation disposes both meshes and the first prepared handle',async()=>{
    const x=setup(true);
    x.deliver();await settle();
    assert.equal(x.camp.assetState,'fallback');
    assert.ok(x.fallback.parent);assert.equal(x.asset.parent,null);
    assert.deepEqual(x.released.first,[1,1]);assert.deepEqual(x.released.second,[1,1]);
    assert.deepEqual(x.released.fallback,[0,0]);
    assert.equal(x.prepared.size,0);
    assert.equal(x.warnings[0].error.message,'fixture prop eligibility rejection');
    x.camp.release();
    assert.deepEqual(x.released.first,[1,1]);assert.deepEqual(x.released.fallback,[1,1]);
    assert.equal(x.scene.children.length,0);
  });

  await t.test('cleanup failure reports both errors and still uses the fallback',async()=>{
    const x=setup(true,true);
    x.deliver();await settle();
    assert.equal(x.camp.assetState,'fallback');
    assert.ok(x.fallback.parent);assert.equal(x.asset.parent,null);
    assert.equal(x.prepared.size,0);
    assert.equal(x.warnings.length,1);
    assert.deepEqual(Array.from(x.warnings[0].error.errors,error=>error.message),
      ['fixture prop eligibility rejection','fixture dispose rejection']);
    x.camp.release();assert.equal(x.scene.children.length,0);
  });
});
