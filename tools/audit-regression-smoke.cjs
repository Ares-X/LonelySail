// Regression checks for globe-wrapped fog sightings, modal render pausing,
// non-secure-context mail IDs, legacy browser API guards, and mode transitions.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html'));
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
    await page.waitForFunction(() => !!window.GAME);

    // 1. Circumnavigation must preserve FogVoyage.sightLine()
    const sight = await page.evaluate(() => {
      const look = FogWater.look;
      Waves.originX = look.x; Waves.originZ = look.z; Boat.x = 0; Boat.z = 0;
      const base = FogVoyage.sightLine();
      Waves.originX = look.x + Globe.width;
      const east = FogVoyage.sightLine();
      Waves.originX = look.x - Globe.width;
      const west = FogVoyage.sightLine();
      return { base, east, west };
    });
    assert.deepEqual(sight, { base: true, east: true, west: true }, 'FogVoyage.sightLine wraps across globe seam');

    // 2. shipClock wraps cleanly at 24h and negative inputs
    const clocks = await page.evaluate(() => [shipClock(0), shipClock(23.999), shipClock(24), shipClock(-0.5)]);
    assert.deepEqual(clocks, ['00:00', '23:59', '00:00', '23:30'], 'shipClock wraps modulo 24h');

    // 3. TempleView exits on Escape
    const temple = await page.evaluate(() => {
      Waves.originX = templeSite.x; Waves.originZ = templeSite.z; Boat.x = 0; Boat.z = 0;
      TempleView.update();
      TempleView.toggle();
      const opened = TempleView.active;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
      return { opened, afterEsc: TempleView.active };
    });
    assert.deepEqual(temple, { opened: true, afterEsc: false }, 'Escape exits TempleView');

    // 4. toggleFishing closes Naturalist immediately without waiting for UI.update
    const handoff = await page.evaluate(() => {
      Naturalist.open();
      const before = Naturalist.active;
      toggleFishing();
      const after = { nat: Naturalist.active, fish: Fishing.phase };
      toggleFishing();
      return { before, ...after };
    });
    assert.deepEqual(handoff, { before: true, nat: false, fish: 'ready' }, 'toggleFishing closes Naturalist immediately');

    // 5. closeDeckTools tolerates missing hidePopover (Safari 15-16 / older Firefox)
    const popoverSafe = await page.evaluate(() => {
      const tools = byId('deck-tools');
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
      Waves.originX = DEPARTURE.x; Waves.originZ = DEPARTURE.z; Boat.x = 0; Boat.z = 0;
      await Ledger.change(d => {
        d.offshoreMail.log = { mirror: true, squall: true };
        d.offshoreMail.active = null;
        if (d.mailRelay) d.mailRelay.active = null;
      });
      const orig = crypto.randomUUID;
      Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: undefined });
      try {
        await MailRelay.act('start-sound');
        const id = Ledger.state.mailRelay?.active?.id;
        await MailRelay.act('cancel');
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
      await Ledger.change(d => { d.fishMarket.hold['removed_legacy_fish'] = { count: 1, value: 10, kg: 0.5 }; });
    });
    await page.locator('[data-office=market]').click();
    await page.locator('#galley-open').click();
    const galleyOptions = await page.locator('#galley-catch option').evaluateAll(opts => opts.map(o => o.value));
    assert.ok(galleyOptions.includes('practice') && !galleyOptions.includes('removed_legacy_fish'), 'Galley skips unlisted fish');
    await page.locator('#galley-close').click();
    await page.locator('#port-office .panel-close').click();

    // 9. Paused modals freeze simulation and skip redundant WebGL draws
    await page.evaluate(() => { setSail(); });
    await page.waitForFunction(() => S.dist > 0);
    await page.keyboard.press('h'); // open #help modal
    const pausedStats = await page.evaluate(() => new Promise(resolve => {
      const origRender = render;
      let draws = 0;
      const startDist = S.dist;
      render = (...args) => { draws++; return origRender(...args); };
      setTimeout(() => {
        render = origRender;
        resolve({ open: byId('help').open, draws, moved: +(S.dist - startDist).toFixed(4) });
      }, 350);
    }));
    assert.deepEqual(pausedStats, { open: true, draws: 0, moved: 0 }, 'Open #help modal pauses simulation and rendering');
    await page.keyboard.press('Escape');

    // 10. resize() tolerates null from gl.getInternalformatParameter
    const resizeSafe = await page.evaluate(() => {
      const orig = gl.getInternalformatParameter.bind(gl);
      gl.getInternalformatParameter = () => null;
      const prevW = RT.w;
      const advertised = RT.supportedSamples;
      delete RT.supportedSamples;
      RT.w = 0;
      try {
        resize();
        return RT.w === prevW && RT.supportedSamples === 0 && !RT.ms && gl.getError() === 0;
      } finally {
        RT.supportedSamples = advertised;
        gl.getInternalformatParameter = orig;
        RT.w = 0;
        resize();
      }
    });
    assert.equal(resizeSafe, true, 'resize() handles null getInternalformatParameter');

    // 11. Weather shortcuts apply in a practice scene and persist across its reload.
    await page.goto(url+'?practice&scene=cloud-mirror');
    await page.waitForFunction(() => window.GAME && Ledger.loaded);
    await page.keyboard.press('h');
    await page.getByText('天气与船钟', { exact: true }).click();
    await page.getByText('天气与时段快捷键', { exact: true }).click();
    await page.locator('#preview-hotkeys').uncheck();
    await page.keyboard.press('Escape');
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => Weather.ovr), -1);
    await page.reload();
    await page.waitForFunction(() => window.GAME && Ledger.loaded);
    assert.equal(await page.locator('#preview-hotkeys').isChecked(), false);
    await page.keyboard.press('h');
    await page.getByText('天气与船钟', { exact: true }).click();
    await page.getByText('天气与时段快捷键', { exact: true }).click();
    await page.locator('#preview-hotkeys').check();
    await page.keyboard.press('Escape');
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => Weather.ovr), 2);
    await page.keyboard.press('0');
    assert.equal(await page.evaluate(() => Weather.ovr), -1);
    await page.goto(url);
    await page.waitForFunction(() => window.GAME && Ledger.loaded);
    await page.keyboard.press('3');
    assert.equal(await page.evaluate(() => Weather.ovr), -1,'campaign weather does not use the practice shortcuts');

    // 12. Exercise the actual download, file picker, cancel, confirmation and reload.
    await page.evaluate(async () => {
      await Ledger.change(d => { d.coins = 777; });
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
    assert.match(backup.name, /^lone-sail-save-.*\.json$/);
    const account = JSON.parse(backup.buffer).account;
    assert.equal(account.coins, 777);
    await page.evaluate(async () => {
      await Ledger.change(d => { d.coins = 50; });
      localStorage.setItem('lone-sail.volA', '.4');
    });
    async function selectBackup(file) {
      const event = page.waitForEvent('filechooser');
      await page.locator('#save-import').click();
      await (await event).setFiles(file);
    }
    await selectBackup({ ...backup, buffer: Buffer.from('{') });
    await page.waitForFunction(() => byId('save-status').textContent.includes('失败'));
    await selectBackup(backup);
    await page.locator('#decision button[value="cancel"]').click();
    assert.equal(await page.evaluate(() => Ledger.state.coins), 50);
    assert.equal(await page.evaluate(() => localStorage.getItem('lone-sail.volA')), '.4');
    await selectBackup(backup);
    const reload = page.waitForEvent('load');
    await page.locator('#decision-accept').click();
    await reload;
    await page.waitForFunction(() => window.GAME && Ledger.loaded);
    assert.deepEqual(await page.evaluate(() => [Ledger.state.coins, byId('volA').value]), [777, '0.6']);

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
    await idbPage.waitForFunction(() => !!window.GAME);
    const ledgerErr = await idbPage.evaluate(async () => {
      await Ledger.ready.catch(() => {});
      return Ledger.error;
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
