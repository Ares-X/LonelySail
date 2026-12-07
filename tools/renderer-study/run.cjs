'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createHash } = require('node:crypto');
const os = require('node:os');
const { chromium } = require('playwright-core');
const esbuild = require('esbuild');

const args = new Map(process.argv.slice(2).map(arg => {
  const [name, value] = arg.replace(/^--/, '').split('=');
  return [name, value ?? true];
}));
const root = path.resolve(__dirname, '../..');
const out = path.resolve(root, args.get('output') || 'output/issue152/minimal');
const width = Number(args.get('width') || 960);
const height = Number(args.get('height') || 540);
const gpuOnly = args.has('gpu-only');
const scale = Number(args.get('scale') || 4);
const rounds = Number(args.get('rounds') || 12);
const frames = Number(args.get('frames') || 120);
const groups = Number(args.get('groups') || 6);
const cadenceFrames = Number(args.get('cadence') || 48);
const backendNames = String(args.get('backends') || 'raw,three-gl,three-gpu,three-fallback').split(',');
const variants = String(args.get('variants') || 'analytic,filtered,anisotropic').split(',');
const configs = backendNames.flatMap(backend => variants.map(variant => ({ backend, variant })));
const poses = Array.from({length: 6}, (_, i) => ({ id: 'p' + String(i).padStart(2, '0'), time: 2 + i / 30 }));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// With even n, every path occupies every position and precedes each other path once per block.
function roundOrder(configurations, r) {
  const count = configurations.length;
  const row = [0];
  for (let i = 1; i < count; i++) row.push(i % 2 ? (i + 1) / 2 : count - i / 2);
  return row.map(idx => configurations[(idx + r) % count]);
}

async function main() {
  assert([width,height,scale,rounds,frames,groups,cadenceFrames].every(x => Number.isSafeInteger(x) && x > 0));
  assert(frames >= groups);
  fs.mkdirSync(out, {recursive:true});
  const js = esbuild.buildSync({entryPoints:[path.join(__dirname, 'browser.mjs')],
    format:'esm', bundle:true, write:false, minify:true, target:'es2022'}).outputFiles[0].contents;
  const html = '<!doctype html><meta charset="utf-8"><title>LonelySail renderer study</title><style>body{margin:0}canvas{display:block}</style><script type="module" src="/study.js"></script>';
  const server = http.createServer((req, res) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    if (req.url === '/favicon.ico') res.writeHead(204).end();
    else if (req.url === '/') res.writeHead(200, {'Content-Type':'text/html'}).end(html);
    else if (req.url === '/study.js') res.writeHead(200, {'Content-Type':'text/javascript'}).end(js);
    else res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    const flags = [];
    if (process.platform === 'darwin') flags.push('--use-angle=metal');
    browser = await chromium.launch({channel:'chrome', headless:true, args:flags});
    const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor:1});
    page.setDefaultTimeout(60_000);
    const errors = [], warnings = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (['warning','error'].includes(msg.type())) warnings.push(msg.text()); });
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.waitForFunction(() => !!window.rendererStudy);
    async function init(cfg, factor = 1, profileGPU = false) {
      return page.evaluate(options => window.rendererStudy.init(options), {...cfg,width:width*factor,height:height*factor,profileGPU});
    }
    async function release() { await page.evaluate(() => window.rendererStudy.dispose()); }
    const report = {started:new Date().toISOString(), host:{platform:os.platform(),release:os.release(),cpu:os.cpus()[0]?.model},
      browser:browser.version(),browserMode:'headless',flags,width,height,scale,poses,rounds,frames,groups,cadenceFrames,bundleSha256:sha(js),backendNames,variants,
      display:await page.evaluate(() => ({screen:[screen.width,screen.height],dpr:devicePixelRatio,isolated:crossOriginIsolated})),
      runs:[],errors,warnings};
    async function savePng(file, time) {
      const url = await page.evaluate(t => window.rendererStudy.capture(t), time);
      assert(url.startsWith('data:image/png;base64,'), 'Capture must be a lossless PNG');
      fs.writeFileSync(path.join(out, file), Buffer.from(url.split(',')[1], 'base64'));
    }
    if (!args.has('timing-only') && !gpuOnly) {
      await init({backend:'raw',variant:'analytic'}, scale);
      for (const pose of poses) await savePng(`ref${scale}x-${pose.id}.png`,pose.time);
      await release();
      for (const cfg of configs) {
        console.log('capture', cfg.backend, cfg.variant);
        await init(cfg);
        for (const pose of poses) await savePng(`${cfg.backend}-${cfg.variant}-${pose.id}.png`,pose.time);
        await release();
      }
    }
    if (!args.has('capture-only')) {
      for (let round = 0; round < rounds; round++) {
        for (const cfg of roundOrder(configs, round)) {
          const diagnostics = await init(cfg, 1, gpuOnly);
          if (gpuOnly) {
            const gpu = await page.evaluate(o => window.rendererStudy.measureGPU(o), {frames,start:2});
            report.runs.push({...cfg,round:round+1,diagnostics,gpu});
            await release();
            continue;
          }
          const batch = await page.evaluate(o => window.rendererStudy.benchmark(o),
            {frames,start:2,sampleGroups:groups,warmupFrames:48,fps:60});
          const cadence = await page.evaluate(o => window.rendererStudy.cadence(o), {frames:cadenceFrames,start:2});
          report.runs.push({...cfg,round:round+1,diagnostics,batch,cadence});
          await release();
        }
        fs.writeFileSync(path.join(out, gpuOnly ? 'gpu.json' : 'timing.json'), JSON.stringify(report));
        console.log(`completed round ${round+1}/${rounds}`);
      }
    }
    report.finished = new Date().toISOString();
    fs.writeFileSync(path.join(out, args.has('capture-only') ? 'capture.json' : gpuOnly ? 'gpu.json' : 'timing.json'), JSON.stringify(report,null,2)+'\n');
    assert.deepEqual(errors, []);
  } finally {
    try { await browser?.close(); }
    finally { await new Promise(resolve => server.close(resolve)); }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
