// Regression checks for globe-wrapped fog sightings, modal render pausing,
// non-secure-context mail IDs, legacy browser API guards, and mode transitions.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const file = path.resolve(process.argv[2] || qaGamePath());
const url = pathToFileURL(file).href;

async function main() {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));

    await page.goto(url);
    await waitForVoyageFrame(page);

    // 1. Circumnavigation must preserve FogVoyage.sightLine()
    const sight = await page.evaluate(() => {
      const look = sailQA.FogWater.look;
      sailQA.Waves.originX = look.x; sailQA.Waves.originZ = look.z; sailQA.Boat.x = 0; sailQA.Boat.z = 0;
      const base = sailQA.FogVoyage.sightLine();
      sailQA.Waves.originX = look.x + sailQA.Globe.width;
      const east = sailQA.FogVoyage.sightLine();
      sailQA.Waves.originX = look.x - sailQA.Globe.width;
      const west = sailQA.FogVoyage.sightLine();
      return { base, east, west };
    });
    assert.deepEqual(sight, { base: true, east: true, west: true }, 'FogVoyage.sightLine wraps across globe seam');

    // 2. shipClock wraps cleanly at 24h and negative inputs
    const clocks = await page.evaluate(() => [sailQA.shipClock(0), sailQA.shipClock(23.999), sailQA.shipClock(24), sailQA.shipClock(-0.5)]);
    assert.deepEqual(clocks, ['00:00', '23:59', '00:00', '23:30'], 'shipClock wraps modulo 24h');

    // 3. TempleView exits on Escape
    await page.evaluate(() => {
      sailQA.Waves.originX = sailQA.templeSite.x; sailQA.Waves.originZ = sailQA.templeSite.z; sailQA.Boat.x = 0; sailQA.Boat.z = 0;
    });
    // Wait for the live navigation update to report arrival at the temple.
    await page.waitForFunction(() => !document.getElementById('temple-look').hidden);
    await page.keyboard.press('v');
    assert.equal(await page.evaluate(() => sailQA.TempleView.active), true, 'V opens the dive at the temple');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => sailQA.TempleView.active), false, 'Escape exits TempleView');

    // 4. toggleFishing closes Naturalist immediately without waiting for UI.update
    const handoff = await page.evaluate(() => {
      sailQA.Naturalist.open();
      const before = sailQA.Naturalist.active;
      sailQA.toggleFishing();
      const after = { nat: sailQA.Naturalist.active, fish: sailQA.Fishing.phase };
      sailQA.toggleFishing();
      return { before, ...after };
    });
    assert.deepEqual(handoff, { before: true, nat: false, fish: 'ready' }, 'toggleFishing closes Naturalist immediately');

    // 5. closeDeckTools tolerates missing hidePopover (Safari 15-16 / older Firefox)
    const popoverSafe = await page.evaluate(() => {
      const tools = sailQA.byId('deck-tools');
      const orig = tools.hidePopover;
      Object.defineProperty(tools, 'hidePopover', { configurable: true, value: undefined });
      try {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', code: 'KeyU' }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', code: 'KeyU' }));
        return true;
      } finally {
        if (orig) Object.defineProperty(tools, 'hidePopover', { configurable: true, value: orig });
        else delete tools.hidePopover;
      }
    });
    assert.equal(popoverSafe, true, 'HUD toggle works without Popover API');

    // 6. MailRelay works even when crypto.randomUUID is unavailable (non-secure context)
    const mailRelayOk = await page.evaluate(async () => {
      sailQA.Waves.originX = sailQA.DEPARTURE.x; sailQA.Waves.originZ = sailQA.DEPARTURE.z; sailQA.Boat.x = 0; sailQA.Boat.z = 0;
      await sailQA.Ledger.change(d => {
        d.offshoreMail.log = { mirror: true, squall: true };
        d.offshoreMail.active = null;
        if (d.mailRelay) d.mailRelay.active = null;
      });
      const orig = crypto.randomUUID;
      Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined });
      try {
        await sailQA.MailRelay.act('start-sound');
        const id = sailQA.Ledger.state.mailRelay?.active?.id;
        await sailQA.MailRelay.act('cancel');
        return typeof id === 'string' && id.length > 10;
      } finally {
        Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: orig });
      }
    });
    assert.equal(mailRelayOk, true, 'MailRelay starts without crypto.randomUUID');

    // 7. Shipyard dye swatches use standard sRGB rgb() syntax
    await page.locator('#port-open').click();
    await page.locator('[data-office=shipyard]').click();
    const swatches = await page.evaluate(() =>
      [...document.querySelectorAll('.yard-swatch')].map(el => el.style.backgroundColor)
    );
    assert.ok(swatches.length >= 3 && swatches.every(c => /^rgb\(/.test(c)), 'Shipyard swatches use rgb()');

    // 8. Galley ignores unlisted fish species left by older saves
    await page.evaluate(async () => {
      await sailQA.Ledger.change(d => { d.fishMarket.hold['removed_legacy_fish'] = { count: 1, value: 10, kg: 0.5 }; });
    });
    await page.locator('[data-office=market]').click();
    await page.locator('#galley-open').click();
    const galleyOptions = await page.locator('#galley-catch option').evaluateAll(opts => opts.map(o => o.value));
    assert.ok(galleyOptions.includes('practice') && !galleyOptions.includes('removed_legacy_fish'), 'Galley skips unlisted fish');
    await page.locator('#galley-close').click();
    await page.locator('#port-office .panel-close').click();

    // 9. Paused modals freeze simulation and skip redundant WebGL draws
    await page.evaluate(() => { sailQA.setSail(); });
    await page.waitForFunction(() => sailQA.S.dist > 0);
    await page.keyboard.press('h'); // open #help modal
    const pausedStats = await page.evaluate(() => new Promise(resolve => {
      const origRender = sailQA.render;
      let draws = 0;
      const startDist = sailQA.S.dist;
      sailQA.render = (...args) => { draws++; return origRender(...args); };
      setTimeout(() => {
        sailQA.render = origRender;
        resolve({ open: sailQA.byId('help').open, draws, moved: +(sailQA.S.dist - startDist).toFixed(4) });
      }, 350);
    }));
    assert.deepEqual(pausedStats, { open: true, draws: 0, moved: 0 }, 'Open #help modal pauses simulation and rendering');
    await page.keyboard.press('Escape');

    // 10. resize() tolerates null from gl.getInternalformatParameter
    const resizeSafe = await page.evaluate(() => {
      const orig = sailQA.gl.getInternalformatParameter.bind(sailQA.gl);
      sailQA.gl.getInternalformatParameter = () => null;
      const prevW = sailQA.RT.w;
      const advertised = sailQA.RT.supportedSamples;
      delete sailQA.RT.supportedSamples;
      sailQA.RT.w = 0;
      try {
        sailQA.resize();
        return sailQA.RT.w === prevW && sailQA.RT.supportedSamples === 0 && !sailQA.RT.ms && sailQA.gl.getError() === 0;
      } finally {
        sailQA.RT.supportedSamples = advertised;
        sailQA.gl.getInternalformatParameter = orig;
        sailQA.RT.w = 0;
        sailQA.resize();
      }
    });
    assert.equal(resizeSafe, true, 'resize() handles null getInternalformatParameter');

    // 11. Weather shortcuts apply in a practice scene and persist across its reload.
    await page.goto(url+'?practice&scene=cloud-mirror');
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded);
    await page.keyboard.press('h');
    await page.getByText('天气与船钟', { exact: true }).click();
    await page.getByText('天气与时段快捷键', { exact: true }).click();
    await page.locator('#preview-hotkeys').uncheck();
    await page.keyboard.press('Escape');
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => sailQA.Weather.ovr), -1);
    await page.reload();
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded);
    assert.equal(await page.locator('#preview-hotkeys').isChecked(), false);
    await page.keyboard.press('h');
    await page.getByText('天气与船钟', { exact: true }).click();
    await page.getByText('天气与时段快捷键', { exact: true }).click();
    await page.locator('#preview-hotkeys').check();
    await page.keyboard.press('Escape');
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => sailQA.Weather.ovr), 2);
    await page.keyboard.press('0');
    assert.equal(await page.evaluate(() => sailQA.Weather.ovr), -1);
    await page.goto(url);
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded);
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => sailQA.Weather.ovr), -1,'campaign weather does not use the practice shortcuts');

    // 12. Exercise the actual download, file picker, cancel, confirmation and reload.
    await page.evaluate(async () => {
      await sailQA.Ledger.change(d => { d.coins = 777; });
      localStorage.setItem('lone-sail.volA', '.6');
    });
    await page.keyboard.press('h');
    await page.getByText('存档备份', { exact: true }).click();
    const downloadEvent = page.waitForEvent('download');
    await page.locator('#save-export').click();
    const download = await downloadEvent;
    const { buffer } = require('node:stream/consumers');
    const backup = { name: download.suggestedFilename(), mimeType: 'application/json',
      buffer: await buffer(await download.createReadStream()) };
    assert.match(backup.name, /^lonelysail-save-.*\.json$/);
    const account = JSON.parse(backup.buffer).account;
    assert.equal(account.coins, 777);
    await page.evaluate(async () => {
      await sailQA.Ledger.change(d => { d.coins = 50; });
      localStorage.setItem('lone-sail.volA', '.4');
    });
    async function selectBackup(file) {
      const event = page.waitForEvent('filechooser');
      await page.locator('#save-import').click();
      await (await event).setFiles(file);
    }
    await selectBackup({ ...backup, buffer: Buffer.from('{') });
    await page.waitForFunction(() => sailQA.byId('save-status').textContent.includes('失败'));
    await selectBackup(backup);
    await page.locator('#decision button[value="cancel"]').click();
    assert.equal(await page.evaluate(() => sailQA.Ledger.state.coins), 50);
    assert.equal(await page.evaluate(() => localStorage.getItem('lone-sail.volA')), '.4');
    await selectBackup(backup);
    const reload = page.waitForEvent('load');
    await page.locator('#decision-accept').click();
    await reload;
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded);
    assert.deepEqual(await page.evaluate(() => [sailQA.Ledger.state.coins, sailQA.byId('volA').value]), [777, '0.6']);

    // 13. Synchronous throw from indexedDB.open rejects Ledger.ready cleanly instead of crashing boot
    const idbPage = await browser.newPage({ viewport: { width: 800, height: 500 } });
    const idbErrors = [];
    idbPage.on('pageerror', e => idbErrors.push(e.message));
    await idbPage.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', {
        configurable: true,
        value: { open() { throw new DOMException('Blocked', 'SecurityError'); } }
      });
    });
    await idbPage.goto(url + '?test');
    await idbPage.waitForFunction(() => !!window.sailQA?.rendererReady);
    const ledgerErr = await idbPage.evaluate(async () => {
      await sailQA.Ledger.ready.catch(() => {});
      return sailQA.Ledger.error;
    });
    assert.match(ledgerErr, /账本打不开/, 'Synchronous indexedDB.open throw surfaces in Ledger.error');
    assert.deepEqual(idbErrors, [], 'No uncaught pageerror when indexedDB.open throws');
    await idbPage.close();

    assert.deepEqual(pageErrors, [], 'No page errors during audit regression run');
    console.log('audit-regression-smoke: all 13 checks passed');
  } finally {
    await browser.close();
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
