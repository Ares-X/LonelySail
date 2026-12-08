// With multisampling the land is shaded once per pixel and copied into the
// scene by distance. The same held frame must match land shaded in place.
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
        const {gl, RT} = sailQA;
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
        const grab = landImage => {
          RT.landImage = landImage;
          sailQA.render();
          const pixels = new Uint8Array(RT.w * RT.h * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, RT.w, RT.h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          return pixels;
        };
        const available = RT.landImage, perPixel = grab(true), inPlace = grab(false), land = grab(false);
        RT.landImage = false; sailQA.PR.isl = {p:sailQA.PR.islDepth.p, u:{}};
        // Black land marks the pixels the comparison is about.
        const mask = grab(false);
        let landPixels = 0, visible = 0, large = 0, maximum = 0;
        for (let i = 0; i < perPixel.length; i += 4) {
          let difference = 0, covered = 0;
          for (let c = 0; c < 3; c++) {
            difference = Math.max(difference, Math.abs(perPixel[i + c] - inPlace[i + c]));
            covered = Math.max(covered, Math.abs(land[i + c] - mask[i + c]));
          }
          if (covered > 3) landPixels++;
          if (difference > 3) visible++;
          if (difference > 24) large++;
          maximum = Math.max(maximum, difference);
        }
        return {multisampled:true, available, landPixels, visible, large, maximum, pixels:perPixel.length / 4, glError:gl.getError()};
      });
      assert.deepEqual(errors, []);
      if (!result.multisampled) { console.log(`land image ${scenario}: no multisampling on this driver, skipped`); await context.close(); continue; }
      assert.equal(result.available, true, 'A multisampled half-float scene shades the land per pixel');
      assert.equal(result.glError, 0);
      assert.ok(result.landPixels > 2000, `Scene ${scenario} shows too little land to compare: ${result.landPixels}`);
      // Sub-pixel spurs and silhouettes may take a neighbouring shade.
      assert.ok(result.visible <= .02 * result.landPixels && result.large <= 16,
        `Scene ${scenario}: ${result.visible} of ${result.landPixels} land pixels differ, ${result.large} strongly (max ${result.maximum})`);
      console.log(`land image ${scenario}: ${result.landPixels} land pixels, ${result.visible} differ by more than 3/255, max ${result.maximum}`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
