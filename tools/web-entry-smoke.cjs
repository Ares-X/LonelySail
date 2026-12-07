// Exercise the public site root and the separately downloadable offline game.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');

const fileTypes = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.jpg':'image/jpeg', '.png':'image/png',
  '.webp':'image/webp', '.woff2':'font/woff2'};

async function startSite() {
  const files = renderBuild(true);
  const requests = [];
  const state = {requests, scriptFailure:null, gate:null};
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    const name = pathname.slice(1) || 'index.html';
    requests.push(name);
    if (!files.has(name)) return res.writeHead(404).end();
    if (name.endsWith('.js')) {
      if (state.gate) await state.gate;
      if (state.scriptFailure === 'missing') return res.writeHead(404, {'Cache-Control':'no-store'}).end();
      if (state.scriptFailure === 'empty') return res.writeHead(200, {'Content-Type':'text/javascript', 'Cache-Control':'no-store'}).end();
    }
    res.writeHead(200, {'Content-Type':fileTypes[path.extname(name)],
      'Cache-Control':name === 'index.html' ? 'no-cache' : 'public, max-age=600'}).end(files.get(name));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return Object.assign(state, {url:'http://127.0.0.1:' + server.address().port + '/', server});
}

async function queuedVoyage(page, site) {
  let release;
  site.gate = new Promise(resolve => { release = resolve; });
  try {
    await page.goto(site.url, {waitUntil:'commit'});
    await page.waitForFunction(() => document.querySelector('#cover-art img')?.naturalWidth > 0);
    await page.locator('#launch').tap();
    assert.deepEqual(await page.evaluate(() => {
      window.gestureAudio = earlyVoyageAudio;
      return [queuedDeparture, !!window.GAME, document.documentElement.dataset.boot];
    }), [true, false, 'loading']);
  } finally {
    release();
    site.gate = null;
  }
  await page.waitForFunction(() => window.GAME && underway && S.dist > 1 && Snd.ctx?.state === 'running');
  assert.equal(await page.evaluate(() => window.gestureAudio === Snd.ctx), true);
  assert.equal(await page.evaluate(() => Boat.ship.id), 'junk', 'The first voyage starts aboard the cover ship');
  await checkIcons(page, true);
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(() => Math.abs(Boat.rudder) > .1);
  } finally { await page.keyboard.up('a'); }

  const chartImages = await page.evaluate(() => ['chart-paper', 'chart-world-paint', 'chart-landmarks'].map(id =>
    new URL(document.getElementById(id).dataset.src, location.href).pathname));
  const [paper, world, local] = chartImages.map(url => url.slice(1));
  assert.ok([paper, world, local].every(name => !site.requests.includes(name)), 'Map art downloaded before opening the chart');
  await page.keyboard.press('g');
  await page.locator('#chart[open]').waitFor();
  await page.waitForFunction(() => Chart.paper.naturalWidth && Chart.worldPlate.naturalWidth);
  assert.ok(site.requests.includes(paper) && site.requests.includes(world));
  assert.ok(!site.requests.includes(local), 'Local landmarks downloaded on the world chart');
  await page.locator('#chart-local').click();
  await page.waitForFunction(() => Chart.paintings.naturalWidth > 0);
  assert.ok(site.requests.includes(local));
  assert.equal(site.requests.filter(name => name.endsWith('.js')).length, 1, 'Preload and execution must share one game download');
  assert.equal(await page.evaluate(() => gl.getError()), 0);
  await checkRendererModule(page, 'webgpu');
  assert.equal(site.requests.filter(name => /^assets\/render\/three\.[\da-f]{16}\.js$/.test(name)).length, 1);
  assert.equal(site.requests.filter(name => name.startsWith('assets/render/')).length, 1);
}

async function checkRendererModule(page, kind) {
  // Importing the optional code must neither acquire the game's canvas nor start a second voyage.
  await page.evaluate(async kind => {
    const game = window.GAME;
    const load = kind === 'classic' ? loadClassicHarbourRenderer : loadThreeExperiment;
    const [first, second] = await Promise.all([load(), load()]);
    const create = kind === 'classic' ? first.createClassicHarbourRenderer : first.createRenderer;
    if (first !== second || typeof create !== 'function' || window.GAME !== game)
      throw new Error('The optional renderer must be a shared, lazily initialized module');
  }, kind);
}

async function checkIcons(page, online) {
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'), icon);
  assert.match(icon, online ? /^assets\/ui\/favicon\.[\da-f]{16}\.png$/ : /^data:image\/png;base64,/);
  assert.deepEqual(await page.evaluate(src => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
    img.onerror = () => reject(new Error('The favicon did not load'));
    img.src = src;
  }), icon), [180, 180]);
}

async function retryAndDirectVoyage(page, site) {
  const retry = page.locator('#err button');
  for (const [failure, message] of [['missing', /下载失败/], ['empty', /未完整载入/]]) {
    site.scriptFailure = failure;
    await page.goto(site.url + '?scene=13');
    await retry.waitFor();
    assert.match(await page.locator('#err').innerText(), message);
    assert.equal(await page.evaluate(() => !!window.GAME), false);
  }
  site.scriptFailure = null;
  site.requests.length = 0;
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}), retry.click()]);
  await page.waitForFunction(() => window.GAME && document.documentElement.dataset.boot === 'ready');
  assert.deepEqual(await page.evaluate(() => [voyage.id, Boat.ship.id, underway, gl.getError()]), ['13', 'sloop', true, 0]);
  assert.equal(site.requests.filter(name => name.endsWith('.js')).length, 1);
  await checkRendererModule(page, 'classic');
  assert.equal(site.requests.filter(name => /^assets\/render\/three-classic\.[\da-f]{16}\.js$/.test(name)).length, 1);
  assert.equal(site.requests.filter(name => name.startsWith('assets/render/')).length, 1);
}

async function missingExperiment(page, site) {
  await page.route('**/assets/render/*.js', route => route.abort());
  for (const renderer of ['webgpu', 'classic']) {
    await page.goto(site.url + '?scene=13&renderer=' + renderer);
    await page.waitForFunction(() => window.GAME && document.documentElement.dataset.boot === 'ready');
    assert.deepEqual(await page.evaluate(() => [LoneSailRenderer.actual, voyage.id, underway]), ['legacy', '13', true]);
    assert.match(await page.evaluate(() => LoneSailRenderer.fallbackReason), /Three/);
  }
}

async function offlineVoyage(page) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lone-sail-offline-'));
  try {
    const file = 'lone_sail_v2.html', target = path.join(temp, file);
    await fs.writeFile(target, renderBuild(false).get(file));
    const external = [];
    page.on('request', req => {
      if (/^https?:/.test(req.url()) || req.url().startsWith('file:') && req.url() !== pathToFileURL(target).href)
        external.push(req.url());
    });
    await page.goto(pathToFileURL(target).href);
    await page.locator('#launch').click();
    await page.waitForFunction(() => window.GAME && underway && S.dist > 1 && Snd.ctx?.state === 'running');
    assert.equal(await page.evaluate(() => Boat.ship.id), 'junk');
    await checkIcons(page, false);
    await page.keyboard.press('g');
    await page.waitForFunction(() => Chart.worldPlate.naturalWidth > 0);
    await checkRendererModule(page, 'webgpu');
    assert.deepEqual(external, [], 'The standalone download must work with no companion files');
    assert.equal(await page.evaluate(() => gl.getError()), 0);
    await page.evaluate(() => localStorage.setItem('lone-sail.ship', 'sloop'));
    await page.reload();
    await page.waitForFunction(() => window.GAME && document.documentElement.dataset.boot === 'ready');
    assert.equal(await page.evaluate(() => Boat.ship.id), 'sloop', 'A previous selection takes priority over the cover ship');
    await checkRendererModule(page, 'classic');
    assert.deepEqual(external, [], 'The classic harbour module must also work without companion files');
  } finally { await fs.rm(temp, {recursive:true, force:true}); }
}

(async () => {
  const browser = await chromium.launch({headless:true, channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  let site;
  try {
    site = await startSite();
    for (const test of [queuedVoyage, retryAndDirectVoyage, missingExperiment, offlineVoyage]) {
      const page = await browser.newPage({viewport:{width:390, height:844}, isMobile:true, hasTouch:true});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await test(page, site);
        assert.deepEqual(errors, []);
      } finally { await page.close(); }
    }
    console.log('The web build keeps one game download, accepts an early touch, loads charts on demand and retries a failed scene link. The offline game sails without network requests.');
  } finally {
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
