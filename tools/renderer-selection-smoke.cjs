// Exercise the published bundles and observe the browser APIs used by the active canvas.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const vm = require('node:vm');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');
const {checkRendererActions} = require('./renderer-action-cases.cjs');

function checkRouteSelection() {
  const scripts = ['cover.js', 'renderer-entry.js'].map(file =>
    fs.readFileSync(path.join(__dirname, '../src/startup', file), 'utf8'));
  const select = new vm.Script(scripts.join('\n') + '\n;[initialRenderer,needsRendererPreparation,rendererInfo.fallbackReason]');
  function boot(search, state = null) {
    const attributes = new Set();
    const document = new EventTarget();
    document.documentElement = {toggleAttribute(name, enabled) {
      if (enabled) attributes.add(name);
      else attributes.delete(name);
    }};
    const result = select.runInNewContext({window:new EventTarget(), document, URLSearchParams,
      location:{search}, history:{state}, sessionStorage:{getItem:() => null}});
    return {result:Array.from(result), direct:attributes.has('data-direct-voyage')};
  }
  const cases = [
    ['scene=19', 'native route: 19'], ['scene=20', 'native route: 20'],
    ['scene=17', 'native route: 17'], ['scene=dagon-tablet', 'native route: dagon-tablet'],
    ['scene=glacier-approach', 'native route: glacier-approach'], ['encounter=rlyeh', 'native encounter: rlyeh'],
    ['scene=04', null], ['scene=13', null], ['', null],
  ];
  for (const renderer of ['legacy', 'classic', 'webgpu', 'forceWebGL']) {
    for (const [route, nativeReason] of cases) {
      const bootQuery = new URLSearchParams(route);
      bootQuery.set('renderer', renderer);
      const {result} = boot(bootQuery.toString());
      const reason = renderer === 'legacy' || renderer === 'classic' ? null : nativeReason;
      const expected = reason ? 'legacy' : renderer;
      assert.deepEqual(result, [expected, expected !== 'legacy', reason],
        renderer + ' ' + route);
    }
  }
  assert.deepEqual(boot('renderer=classic&graphics=safe').result, ['legacy',false,'graphics-safe']);
  const history = {loneSailRenderer:{requested:'forceWebGL', next:'legacy', reason:'first frame failed', departing:true}};
  assert.equal(boot('renderer=forceWebGL', history).direct, true, 'A pending departure hides the launch before the game loads.');
  assert.equal(boot('renderer=webgpu', history).direct, false, 'An unrelated history entry must not hide the launch.');
}

async function serveGame() {
  const files = renderBuild(true);
  const server = http.createServer((request, response) => {
    const file = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html';
    if (!files.has(file)) return response.writeHead(404).end();
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html;charset=utf-8' : undefined;
    response.writeHead(200, type ? {'Content-Type':type} : {}).end(files.get(file));
  });
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve));
  return {url:'http://127.0.0.1:' + server.address().port + '/', server};
}

// Record object identity, including contexts created on a canvas before it enters the DOM.
function observeGraphics(fault) {
  const probe = window.graphicsProbe = {attempts:[], devices:[], denied:null};
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    if (type !== 'webgpu' && type !== 'webgl2') return getContext.call(this, type, ...args);
    if (fault === 'first-canvas' && !probe.denied) probe.denied = this;
    const context = this === probe.denied ? null : getContext.call(this, type, ...args);
    probe.attempts.push({canvas:this, type, context});
    return context;
  };
  if (window.GPUAdapter) {
    const requestDevice = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function(...args) {
      const device = await requestDevice.apply(this, args);
      probe.devices.push(device);
      return device;
    };
  }
  if (fault === 'stacked-first-frame' && !history.state?.loneSailRenderer) {
    // A previous WebGPU attempt has already left a pending player command.
    history.replaceState({...history.state, loneSailRenderer:{
      requested:'webgpu', next:'forceWebGL', reason:'WebGPU first frame failed', action:'fleet',
    }}, '');
  }
  const injectFrameFailure = fault === 'first-frame' && !history.state?.loneSailRenderer ||
    fault === 'stacked-first-frame' && history.state?.loneSailRenderer?.next === 'forceWebGL';
  if (injectFrameFailure) {
    const api = WebGL2RenderingContext.prototype;
    let submitted = false, injected = false;
    for (const method of ['drawArrays', 'drawElements']) {
      const draw = api[method];
      api[method] = function(...args) {
        const result = draw.apply(this, args);
        if (this.canvas.id === 'c') submitted = true;
        return result;
      };
    }
    const getError = api.getError;
    api.getError = function() {
      const error = getError.call(this);
      if (this.canvas.id === 'c' && submitted && !error && !injected) {
        injected = true;
        return this.INVALID_FRAMEBUFFER_OPERATION;
      }
      return error;
    };
  }
  if (fault === 'no-adapter' && navigator.gpu) {
    navigator.gpu.requestAdapter = async () => null;
  }
}

function entry(base, renderer) {
  const url = new URL(base);
  url.searchParams.set('scene', '01');
  url.searchParams.set('test', '');
  if (renderer) url.searchParams.set('renderer', renderer);
  return url.href;
}

async function ready(page) {
  await page.waitForFunction(() => window.GAME && Ledger.loaded || document.documentElement.dataset.boot === 'error',
    null, {timeout:90000});
  assert.ok(await page.evaluate(() => !!window.GAME), await page.locator('#err').innerText());
  await page.evaluate(() => GAME.render());
  assert.equal(await page.locator('html').getAttribute('data-boot'), 'ready');
}

async function inspect(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('c');
    const probe = graphicsProbe;
    const contexts = [...new Set(probe.attempts.filter(call => call.context && call.canvas === canvas).map(call => call.type))];
    return {
      requested:LoneSailRenderer.requested, actual:LoneSailRenderer.actual, reason:LoneSailRenderer.fallbackReason,
      contexts, otherContexts:probe.attempts.filter(call => call.context && call.canvas !== canvas).length,
      deniedFresh:!!probe.denied && probe.denied !== canvas,
      errors:document.getElementById('err').textContent,
    };
  });
}

async function checkImage(page) {
  // Read a tiny diagnostic copy in the rendering task before the browser can discard the drawing buffer.
  const sample = await page.evaluate(() => {
    const sample = document.createElement('canvas');
    sample.width = 32; sample.height = 24;
    const context = sample.getContext('2d');
    GAME.render();
    context.drawImage(document.getElementById('c'), 0, 0, sample.width, sample.height);
    const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
    const levels = new Set(), rgb = [0, 0, 0];
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const y = .213 * pixels[i] + .715 * pixels[i + 1] + .072 * pixels[i + 2];
      levels.add(Math.round(y));
      sum += y;
      for (let c = 0; c < 3; c++) rgb[c] += pixels[i + c];
    }
    const count = pixels.length / 4;
    return {levels:levels.size, luminance:sum / count, rgb:rgb.map(total => total / count)};
  });
  assert.ok(sample.levels > 12, 'The scene must draw a shaded image, observed ' + sample.levels + ' luminance levels.');
  return sample;
}

async function checkFleetHandoff(page) {
  const before = await page.evaluate(() => {
    for (let i = 0; i < 120; i++) GAME.step(1 / 30);
    return voyagePosition();
  });
  const documentTime = await page.evaluate(() => performance.timeOrigin);
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#fleet-open').click();
  await page.waitForFunction(time => performance.timeOrigin !== time, documentTime);
  await ready(page);
  await page.locator('#fleet[open]').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('#fleet canvas[data-drawn]').length === FLEET.length);
  const after = await page.evaluate(() => ({
    actual:LoneSailRenderer.actual, consumed:!history.state?.loneSailRenderer?.action, position:voyagePosition(),
  }));
  assert.equal(after.actual, 'legacy');
  assert.equal(after.consumed, true);
  assert.equal(after.position.ship, before.ship);
  assert.ok(Math.hypot(before.x - after.position.x, before.z - after.position.z) < 4);
  await page.reload();
  await ready(page);
  assert.equal(await page.locator('#fleet[open]').count(), 0, 'A consumed handoff must never replay.');
}

async function checkEntry(browser, base, requested, fault) {
  const page = await browser.newPage({viewport:{width:720, height:440}});
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  try {
    await page.addInitScript(observeGraphics, fault);
    const url = entry(base, requested);
    await page.goto(url);
    await ready(page);
    const state = await inspect(page);
    assert.equal(state.requested, requested || 'legacy');
    const expected = !requested || fault === 'first-canvas' ? 'legacy' :
      requested === 'forceWebGL' || fault === 'no-adapter' ? 'three-webgl2' : null;
    if (expected) assert.equal(state.actual, expected, JSON.stringify(state));
    else {
      // If the browser can provide the required device, an unexpected fallback is a regression.
      const hasDevice = await page.evaluate(async () => {
        const adapter = await navigator.gpu?.requestAdapter();
        if (!adapter) return false;
        try { const device = await adapter.requestDevice(); device.destroy(); return true; }
        catch { return false; }
      });
      assert.equal(state.actual, hasDevice ? 'webgpu' : 'three-webgl2', JSON.stringify(state));
    }
    assert.deepEqual(state.contexts, [state.actual === 'webgpu' ? 'webgpu' : 'webgl2']);
    if (state.actual !== 'legacy') assert.equal(state.otherContexts, 0, 'Candidate boot acquired a second GPU canvas.');
    if (fault || requested === 'webgpu' && state.actual !== 'webgpu') assert.ok(state.reason, 'Report the fallback cause.');
    if (fault === 'first-canvas') assert.ok(state.deniedFresh, 'Fallback must acquire a new canvas.');
    assert.equal(state.errors, '');
    const day = await checkImage(page);
    if (base.startsWith('http') && !fault && requested) {
      // The public time shortcut drives the live sky, vessel tint and reflections.
      await page.keyboard.press('6');
      await page.evaluate(() => GAME.warm(9));
      const night = await checkImage(page);
      assert.ok(night.luminance < day.luminance * .85, JSON.stringify({day, night}));
      assert.ok(night.rgb[2] > night.rgb[0], 'The night sky and water should retain their cool tint.');
    }
    if (base.startsWith('file:')) {
      if (requested === 'forceWebGL') await checkFleetHandoff(page);
      assert.deepEqual(requests.filter(resource => /^(https?|file):/.test(resource) && resource !== url), [],
        'The offline game must have all of its resources in the single HTML.');
    } else if (!requested) {
      assert.equal(requests.filter(resource => new URL(resource).pathname.endsWith('.js')).length, 1,
        'Default launch must only fetch the game runtime.');
    }
    if (base.startsWith('http') && !fault && requested !== 'webgpu')
      await checkRendererActions(page, state.actual);
    assert.deepEqual(errors, []);
    console.log(new URL(base).protocol, requested || 'default', fault || '', '=>', state.actual, state.reason || '');
    return state.actual;
  } finally { await page.close(); }
}

async function departWhileLoading(page, url) {
  // Hold the candidate module while the player casts off from the already visible cover.
  let release;
  const resumed = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/render/three.*.js', async route => {
    await resumed;
    await route.continue();
  });
  try {
    await page.goto(url, {waitUntil:'commit'});
    await page.locator('#launch').click();
    assert.equal(await page.evaluate(() => queuedDeparture && !window.GAME), true);
  } finally { release(); }
}

async function checkFirstFrameRecovery(browser, base, stacked) {
  const page = await browser.newPage({viewport:{width:720, height:440}});
  const url = new URL(base);
  url.searchParams.set('renderer', stacked ? 'webgpu' : 'forceWebGL');
  try {
    await page.addInitScript(observeGraphics, stacked ? 'stacked-first-frame' : 'first-frame');
    if (stacked) await page.goto(url.href);
    else await departWhileLoading(page, url.href);
    await ready(page);
    const state = await inspect(page);
    assert.equal(state.actual, 'legacy');
    assert.match(state.reason, /首帧失败/, 'The candidate must submit and reject its first frame.');
    if (stacked) {
      await page.locator('#fleet[open]').waitFor();
      assert.equal(await page.evaluate(() => history.state?.loneSailRenderer?.action ?? null), null);
      await page.reload();
      await ready(page);
      assert.equal(await page.locator('#fleet[open]').count(), 0, 'The fleet handoff is consumed on first presentation.');
    } else {
      assert.equal(new URL(page.url()).search, '?renderer=forceWebGL');
      assert.deepEqual(await page.evaluate(() => [underway, Boat.area, Boat.ship.id]), [true, .8, 'junk']);
      await page.locator('#cover-art').waitFor({state:'hidden'});
      await page.locator('#departure').waitFor({state:'hidden'});
      await page.keyboard.down('a');
      try { await page.waitForFunction(() => Math.abs(Boat.rudder) > .12); }
      finally { await page.keyboard.up('a'); }
    }
    console.log(stacked ? 'Recovered pending fleet action across stacked first-frame failures.' :
      'Recovered an early manual castoff after first-frame failure with live helm, sails and cover state intact.');
  } finally { await page.close(); }
}

async function checkLoss(browser, base, requested) {
  const page = await browser.newPage({viewport:{width:720, height:440}});
  let documents = 0;
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents++;
  });
  try {
    await page.addInitScript(observeGraphics);
    const live = new URL(entry(base, requested));
    live.searchParams.delete('test');
    if (requested === 'forceWebGL') {
      live.searchParams.delete('scene');
      await departWhileLoading(page, live.href);
    } else { await page.goto(live.href); }
    await ready(page);
    assert.equal(await page.evaluate(() => underway), true);
    await page.keyboard.down('a');
    try { await page.waitForFunction(() => Math.abs(Boat.rudder) > .12); }
    finally { await page.keyboard.up('a'); }
    const state = await inspect(page);
    const saved = await page.evaluate(async () => {
      await Ledger.change(draft => { draft.coins += 9; });
      // Move well away from the initial position using the same simulation as the real RAF.
      const initial = voyagePosition();
      for (let i = 0; i < 540; i++) GAME.step(1 / 30);
      GAME.render();
      document.getElementById('help').showModal();
      return {initial, position:voyagePosition(), distance:S.dist, coins:Ledger.state.coins, revision:Ledger.state.revision};
    });
    assert.ok(Math.hypot(saved.initial.x - saved.position.x, saved.initial.z - saved.position.z) > 12);
    const documentTime = await page.evaluate(() => performance.timeOrigin);
    await page.evaluate(actual => {
      if (actual === 'webgpu') graphicsProbe.devices.at(-1).destroy();
      else {
        const canvas = document.getElementById('c');
        const gl = graphicsProbe.attempts.find(call => call.canvas === canvas && call.context)?.context;
        gl.getExtension('WEBGL_lose_context').loseContext();
      }
    }, state.actual);
    // replaceState emits a same-document navigation before the real reload.
    await page.waitForFunction(time => performance.timeOrigin !== time, documentTime, {timeout:90000});
    await ready(page);
    const restored = await page.evaluate(() => ({
      actual:LoneSailRenderer.actual, position:voyagePosition(), distance:S.dist,
      coins:Ledger.state.coins, revision:Ledger.state.revision,
      consumed:!history.state?.loneSailPosition,
    }));
    assert.equal(restored.actual, 'legacy');
    assert.deepEqual([restored.coins, restored.revision, restored.position.ship, restored.consumed],
      [saved.coins, saved.revision, saved.position.ship, true]);
    assert.ok(Math.hypot(restored.position.x - saved.position.x, restored.position.z - saved.position.z) < 4);
    assert.ok(Math.abs(restored.distance - saved.distance) < 4);
    assert.ok(Math.abs(restored.position.heading - saved.position.heading) < .06);
    assert.equal(documents, 2, 'One legacy restart should restore the voyage.');
    console.log('Recovered', state.actual, 'loss on legacy with ship position and ledger intact.');
  } finally { await page.close(); }
}

(async () => {
  checkRouteSelection();
  if (process.argv.includes('--routes-only')) {
    console.log('Renderer selection and early departure routes passed.');
    return;
  }
  const site = await serveGame();
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
      args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
    const offline = pathToFileURL(path.join(__dirname, '..', 'lone_sail_v2.html')).href;
    let onlineWebGPU;
    for (const base of [site.url, offline]) {
      await checkEntry(browser, base);
      await checkEntry(browser, base, 'forceWebGL');
      const actual = await checkEntry(browser, base, 'webgpu');
      if (base === site.url) onlineWebGPU = actual;
    }
    await checkEntry(browser, site.url, 'webgpu', 'no-adapter');
    await checkEntry(browser, site.url, 'forceWebGL', 'first-canvas');
    await checkFirstFrameRecovery(browser, site.url, false);
    await checkFirstFrameRecovery(browser, site.url, true);
    await checkLoss(browser, site.url, 'forceWebGL');
    if (onlineWebGPU === 'webgpu') await checkLoss(browser, site.url, 'webgpu');
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
