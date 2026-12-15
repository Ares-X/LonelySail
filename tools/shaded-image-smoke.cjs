// With multisampling the land and the sea are shaded once per pixel and copied
// into the scene by distance. The same held frame must match both shaded in place.
'use strict';
const assert = require('node:assert/strict');
const {launchBrowser} = require('./browser.cjs');
const {captureSeed, seedGame, gameURL, configureScene} = require('./performance-scenes.cjs');
const {qaGamePath} = require('./qa-build.cjs');

(async () => {
  const o = {file:process.argv[2] || qaGamePath(), quality:1, renderScale:1};
  const browser = await launchBrowser();
  try {
    for (const scenario of ['04', '08']) {
      const context = await browser.newContext({viewport:{width:960, height:540}, deviceScaleFactor:1});
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(seedGame, captureSeed);
      await page.goto(gameURL(o, scenario, true), {timeout:120000});
      await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:120000});
      await configureScene(page, o, scenario);
      const result = await page.evaluate(async () => {
        const {RT, canvas} = sailQA;
        for (let i = 0; i < 90; i++) { sailQA.step(1 / 30); if (i % 3 === 0) sailQA.render(); }
        // Let the coast tiles and their 380 ms fades finish; they follow the wall clock.
        const deadline = performance.now() + 40000;
        for (let quiet = 0; quiet < 20;) {
          sailQA.render();
          quiet = sailQA.pendingCoastalTiles.size || sailQA.pendingScenery.size || sailQA.pendingGroves.size ? 0 : quiet + 1;
          if (performance.now() > deadline) throw Error('Scene streaming did not settle');
          await new Promise(resolve => setTimeout(resolve, 30));
        }
        if (!RT.ms) return {multisampled:false};
        // The sky probe and shower strips follow presentation time; hold it between the paths.
        const time = sailQA.S.t;
        const grab = shadedImage => {
          RT.shadedImage = shadedImage; sailQA.S.t = time;
          sailQA.render();
          // The canvas holds the frame only until the task ends: copy it out now.
          const plate = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {willReadFrequently:true});
          plate.drawImage(canvas, 0, 0);
          return plate.getImageData(0, 0, canvas.width, canvas.height).data;
        };
        const available = RT.shadedImage;
        grab(true);
        const perPixel = grab(true), inPlace = grab(false);
        let visible = 0, large = 0, maximum = 0;
        for (let i = 0; i < perPixel.length; i += 4) {
          let difference = 0;
          for (let c = 0; c < 3; c++) difference = Math.max(difference, Math.abs(perPixel[i + c] - inPlace[i + c]));
          if (difference > 3) visible++;
          if (difference > 24) large++;
          maximum = Math.max(maximum, difference);
        }
        return {multisampled:true, available, visible, large, maximum, pixels:perPixel.length / 4};
      });
      assert.deepEqual(errors, []);
      if (!result.multisampled) { console.log(`shaded image ${scenario}: no multisampling on this driver, skipped`); await context.close(); continue; }
      assert.equal(result.available, true, 'A multisampled half-float scene shades land and sea per pixel');
      assert.equal(await page.evaluate(() => sailQA.runtimeHalted), false);
      // Silhouettes take one neighbour's shade where multisampling blended two.
      // Sun glitter on distant water was shaded once per sliver triangle and is now shaded once.
      assert.ok(result.visible <= .03 * result.pixels && result.large <= .001 * result.pixels,
        `Scene ${scenario}: ${result.visible} of ${result.pixels} pixels differ, ${result.large} strongly (max ${result.maximum})`);
      console.log(`shaded image ${scenario}: ${result.visible} of ${result.pixels} pixels differ by more than 3/255, ` +
        `${result.large} by more than 24/255, max ${result.maximum}`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
