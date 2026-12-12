'use strict';
// The programs the full inventory never saw: lazily built ones whose scenes the inventory does not visit. Each is
// exported from the frozen baseline in a state that builds and draws it, with the same hooks as inventory.cjs
// (read from that file), and added to docs/webgpu/shader-inventory.json and output/webgpu/glsl/inventory.json.
// The GLSL goes to tools/webgpu/extra-glsl (tracked; translate.cjs reads it next to output/webgpu/glsl) and output/webgpu/glsl.
// usage: node tools/webgpu/inventory-forced.cjs [--frames=24]
const fs = require('node:fs'), path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const {BASELINE, baselineGameUnminified} = require('./baseline.cjs');
const scenes = require('../performance-scenes.cjs');
const {launchBrowser, defaultBrowserArgs} = require('../browser.cjs');

const source = fs.readFileSync(path.join(__dirname, 'inventory.cjs'), 'utf8');
const inventoryHooks = new Function('return ' + /function inventoryHooks\(\) \{[\s\S]*?\n\}\n(?=\nconst runs)/.exec(source)[0])();

// Programs by their linked name. night: the ship's clock goes to 23:00. Each case is one forced state.
const cases = [
  {label:'lantern-gyre-night@high', scene:'lantern-gyre', night:true, wanted:['lantern jellyfish']},
  {label:'star-tide-night@high', scene:'star-tide', night:true, wanted:['night swimmers']},
  {label:'devil-reef-night@high', scene:'devil-reef', night:true, wanted:['reef swimmers', 'reef swimmer wakes']}
];

async function capture(browser, run, frames, file) {
  const o = {width:1280, height:720, dpr:1, renderScale:1, quality:1, file};
  const context = await browser.newContext({viewport:{width:o.width, height:o.height}, deviceScaleFactor:1});
  try {
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(scenes.seedGame, scenes.captureSeed);
    await page.addInitScript(inventoryHooks);
    await page.goto(scenes.gameURL(o, run.scene, true), {timeout:120000});
    await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
    await page.evaluate(() => sailQA.render());
    await scenes.configureScene(page, o, run.scene);
    await page.evaluate(async ({name, night, frames}) => {
      window.__inv.scene = name;
      if (night) { sailQA.Weather.hour = 23; sailQA.Weather.hourTgt = null; }
      for (let i = 0; i < 240; i++) { sailQA.step(1 / 30); if (i % 4 === 0) sailQA.render(); }
      const deadline = performance.now() + 40000;
      for (;;) {
        sailQA.render();
        if ((!sailQA.coastMaterials || sailQA.coastMaterials.ready) && !sailQA.pendingCoastalTiles.size && !sailQA.pendingScenery.size && !sailQA.pendingGroves.size) break;
        if (performance.now() > deadline) throw Error('Scene streaming did not settle');
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      for (let i = 0; i < frames; i++) { sailQA.step(1 / 30); sailQA.render(); await new Promise(resolve => setTimeout(resolve, 20)); }
    }, {name:run.label, night:!!run.night, frames});
    if (errors.length) throw Error(run.label + ': ' + errors[0]);
    return await page.evaluate(() => window.__inv.collect());
  } finally { await context.close(); }
}

(async () => {
  const args = Object.fromEntries(process.argv.slice(2).map(a => /^--([^=]+)=(.+)$/.exec(a).slice(1))), frames = Number(args.frames ?? 24);
  const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
  const file = baselineGameUnminified(), found = new Map();
  const lock = require('../gpu-lock.cjs').acquireGpuLock('webgpu inventory forced');
  const browser = await launchBrowser({args:defaultBrowserArgs()});
  try {
    for (const run of cases) {
      const records = await capture(browser, run, frames, file);
      lock.touch();
      for (const name of run.wanted) {
        const r = records.find(record => record.name === name);
        if (!r) throw Error(`${run.label}: "${name}" was never linked`);
        const entry = found.get(name) ?? found.set(name, {name, source:'program()', vert:r.vert, frag:r.frag, hash:{vert:hash(r.vert), frag:hash(r.frag)},
          bytes:{vert:r.vert.length, frag:r.frag.length}, linkedIn:[], draws:{}}).get(name);
        entry.linkedIn.push(run.label);
        for (const field of ['uniforms', 'samplers', 'attributes', 'blocks']) entry[field] = r[field];
        for (const [key, row] of Object.entries(r.draws)) if (row.scenes[run.label]) (entry.draws[key] ??= {...row, scenes:{}}).scenes[run.label] = row.scenes[run.label];
        console.log(`${run.label}: ${name}: ${Object.keys(r.draws).length} kinds of draw, ${Object.values(r.draws).reduce((n, d) => n + (d.scenes[run.label] ?? 0), 0)} draws`);
      }
    }
  } finally { await browser.close(); lock.release(); }
  const glslDir = path.join(root, 'output/webgpu/glsl'), extraDir = path.join(__dirname, 'extra-glsl');
  fs.mkdirSync(extraDir, {recursive:true});
  const added = [...found.values()].map(p => {
    const id = p.name.replace(/[^\w]+/g, '-');
    for (const dir of [glslDir, extraDir]) { fs.writeFileSync(path.join(dir, id + '.vert'), p.vert); fs.writeFileSync(path.join(dir, id + '.frag'), p.frag); }
    const {vert, frag, ...rest} = p;
    return {id, ...rest, pointSprite:/gl_PointSize|gl_PointCoord/.test(vert + frag),
      note:'Exported in a forced state (tools/webgpu/inventory-forced.cjs): the full inventory runs never built this program.',
      draws:Object.values(p.draws).map(row => ({...row, scenes:Object.keys(row.scenes)}))};
  });
  const manifestFile = path.join(root, 'docs/webgpu/shader-inventory.json'), manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  manifest.programs = manifest.programs.filter(p => !added.some(a => a.id === p.id)).concat(added.map(({id, name, source, ...rest}) => ({id, name, source, ...rest})))
    .sort((a, b) => (a.name ?? '~').localeCompare(b.name ?? '~') || a.hash.frag.localeCompare(b.hash.frag));
  manifest.forcedRuns = cases.map(c => c.label);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 1) + '\n');
  fs.writeFileSync(path.join(glslDir, 'inventory.json'), JSON.stringify(manifest, null, 1));
  console.log(added.map(p => p.id + ' ' + p.hash.vert + ' ' + p.hash.frag).join('\n'));
})().catch(error => { console.error(error); process.exit(1); });
