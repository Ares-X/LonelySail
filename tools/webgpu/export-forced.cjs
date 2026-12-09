'use strict';
// The programs three compiled for the harbour cargo and the sea turtle. inventory.cjs never draws them: the cargo only
// exists beside the home berth and the turtle only when one is sighted. This drives the frozen baseline into that
// state (home berth in view, its cargo loaded, a turtle placed before the camera), records the programs with the
// inventory's own hooks, and writes their GLSL under output/webgpu/glsl-extra (a directory of this checkout: the
// inventory's output/webgpu/glsl is shared). The programs are added to docs/webgpu/shader-inventory.json, marked as
// exported in a forced state; tools/webgpu/translate.cjs reads both directories.
// usage: node tools/webgpu/export-forced.cjs
const fs = require('node:fs'), path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const {BASELINE, baselineDir, baselineGameUnminified} = require('./baseline.cjs');
const scenes = require(path.join(baselineDir, 'tools/performance-scenes.cjs'));
const {launchBrowser, defaultBrowserArgs} = require('../browser.cjs');

// The hook source is inventory.cjs's own, so both record the same fields.
const text = fs.readFileSync(path.join(__dirname, 'inventory.cjs'), 'utf8');
const hooks = new Function('return ' + text.slice(text.indexOf('function inventoryHooks()'), text.indexOf('\nconst runs = []')))();
const hash = source => createHash('sha256').update(source).digest('hex').slice(0, 12);
const out = path.join(root, 'output/webgpu/glsl-extra'), inventoryFile = path.join(root, 'docs/webgpu/shader-inventory.json');

// The id of a program, by what three compiled into it (the defines at the head of the stage).
function identify(record) {
  const frag = record.frag, has = pattern => pattern.test(frag);
  if (/^#define USE_SKINNING\b/m.test(record.vert)) return 'three-turtle';
  if (/contactOpacity/.test(record.vert)) return 'three-cargo-contact';
  if (frag.length < 600 && /gl_Position=projectionMatrix\*modelViewMatrix\*vec4\(position,1\.\)/.test(record.vert)) return 'three-cargo-depth';
  if (has(/uBoatShadow/) && has(/STANDARD/)) {
    // m map, a aoMap, n normalMap, r roughnessMap, x metalnessMap, c vertex colours, t alpha test
    const letters = [['m', /#define USE_MAP\b/], ['a', /#define USE_AOMAP\b/], ['n', /#define USE_NORMALMAP\b/], ['r', /#define USE_ROUGHNESSMAP\b/],
      ['x', /#define USE_METALNESSMAP\b/], ['c', /#define USE_COLOR\b/], ['t', /#define USE_ALPHATEST\b/]].filter(([, pattern]) => has(pattern)).map(([letter]) => letter);
    return 'three-cargo-' + letters.join('');
  }
  return null;
}

(async () => {
  const file = baselineGameUnminified(), o = {width:1280, height:720, dpr:1, renderScale:1, quality:1, file};
  const browser = await launchBrowser({args:defaultBrowserArgs()});
  const lock = require('../gpu-lock.cjs').acquireGpuLock('webgpu export forced');
  try {
    const context = await browser.newContext({viewport:{width:1280, height:720}, deviceScaleFactor:1});
    const page = await context.newPage();
    page.on('pageerror', error => console.log('pageerror', error.message));
    await page.addInitScript(scenes.seedGame, scenes.captureSeed);
    await page.addInitScript(hooks);
    await page.goto(scenes.gameURL(o, 'home-landing', true), {timeout:120000});
    await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
    await page.evaluate(() => sailQA.render());
    await scenes.configureScene(page, o, 'home-landing');
    await page.evaluate(() => {
      window.__inv.scene = 'forced';
      for (let i = 0; i < 20; i++) { sailQA.step(1 / 30); sailQA.render(); }
    });
    await page.waitForFunction(() => { sailQA.step(1 / 30); sailQA.render(); return sailQA.harbourRenderer.cargo.assetState === 'ready'; }, null, {timeout:60000, polling:100});
    // A turtle on the sea where the camera looks.
    await page.evaluate(() => {
      const target = sailQA.Cam.tgt, sea = sailQA.Waves.height(target[0] + sailQA.Waves.originX, target[2] + sailQA.Waves.originZ);
      sailQA.SeaTurtle.animal = {p:[target[0], sea + .1, target[2]], sea, slopeX:0, slopeZ:0, surface:1, height:.1, yaw:.6, pitch:0, roll:0, time:1, boatRange:9};
    });
    await page.waitForFunction(() => { sailQA.render(); return sailQA.harbourRenderer.turtle.assetState === 'ready'; }, null, {timeout:60000, polling:100});
    // The works' shadow layer casts the cargo once the light fit changes: step until it has.
    await page.evaluate(() => { for (let i = 0; i < 40; i++) { sailQA.step(1 / 30); sailQA.render(); } });
    const records = await page.evaluate(() => window.__inv.collect());
    fs.rmSync(out, {recursive:true, force:true}); fs.mkdirSync(out, {recursive:true});
    const note = 'Exported in a forced state (tools/webgpu/export-forced.cjs): home-landing with the berth cargo loaded and a turtle placed before the camera.';
    const found = [];
    for (const record of records) {
      if (record.name) continue;
      const id = identify(record);
      if (!id || found.some(f => f.id === id)) continue;
      fs.writeFileSync(path.join(out, id + '.vert'), record.vert); fs.writeFileSync(path.join(out, id + '.frag'), record.frag);
      found.push({id, name:null, source:'three', note, hash:{vert:hash(record.vert), frag:hash(record.frag)}, bytes:{vert:record.vert.length, frag:record.frag.length},
        linkedIn:['forced state'], draws:Object.values(record.draws).map(row => ({...row, scenes:['forced state']})),
        uniforms:record.uniforms, samplers:record.samplers, attributes:record.attributes, blocks:record.blocks, pointSprite:false});
    }
    found.sort((a, b) => a.id.localeCompare(b.id));
    fs.writeFileSync(path.join(out, 'inventory.json'), JSON.stringify({baseline:BASELINE, programs:found}, null, 1));
    const inventory = JSON.parse(fs.readFileSync(inventoryFile, 'utf8'));
    inventory.programs = [...inventory.programs.filter(p => !found.some(f => f.id === p.id)), ...found];
    fs.writeFileSync(inventoryFile, JSON.stringify(inventory, null, 1) + '\n');
    console.log('exported', found.map(f => f.id).join(', '));
  } finally { await browser.close(); lock.release(); }
})().catch(error => { console.error(error); process.exit(1); });
