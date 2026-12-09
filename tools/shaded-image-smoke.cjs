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
        // The sky probe and shower strips follow presentation time; hold it between the paths.
        const time = sailQA.S.t;
        const grab = shadedImage => {
          RT.shadedImage = shadedImage; sailQA.S.t = time;
          sailQA.render();
          const pixels = new Uint8Array(RT.w * RT.h * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, RT.w, RT.h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          return pixels;
        };
        const available = RT.shadedImage;
        grab(true);
        const perPixel = grab(true), inPlace = grab(false), land = grab(false);
        RT.shadedImage = false; sailQA.PR.isl = {p:sailQA.PR.islDepth.p, u:{}};
        // Black land marks its pixels; everything else that differs is the sea.
        const mask = grab(false);
        const count = () => ({pixels:0, visible:0, large:0, maximum:0});
        const result = {land:count(), sea:count()};
        for (let i = 0; i < perPixel.length; i += 4) {
          let difference = 0, covered = 0;
          for (let c = 0; c < 3; c++) {
            difference = Math.max(difference, Math.abs(perPixel[i + c] - inPlace[i + c]));
            covered = Math.max(covered, Math.abs(land[i + c] - mask[i + c]));
          }
          const surface = covered > 3 ? result.land : result.sea;
          surface.pixels++;
          if (difference > 3) surface.visible++;
          if (difference > 24) surface.large++;
          surface.maximum = Math.max(surface.maximum, difference);
        }
        return {multisampled:true, available, ...result, glError:gl.getError()};
      });
      assert.deepEqual(errors, []);
      if (!result.multisampled) { console.log(`shaded image ${scenario}: no multisampling on this driver, skipped`); await context.close(); continue; }
      assert.equal(result.available, true, 'A multisampled half-float scene shades land and sea per pixel');
      assert.equal(result.glError, 0);
      const {land, sea} = result;
      assert.ok(land.pixels > 2000, `Scene ${scenario} shows too little land to compare: ${land.pixels}`);
      // Sub-pixel spurs and silhouettes may take a neighbouring shade.
      assert.ok(land.visible <= .02 * land.pixels && land.large <= 16,
        `Scene ${scenario}: ${land.visible} of ${land.pixels} land pixels differ, ${land.large} strongly (max ${land.maximum})`);
      // The remaining pixels hold the sea, and the sky and vessel that neither path touches.
      // Along a crest's silhouette the copy takes one neighbour's shade where
      // multisampling blended two.
      assert.ok(sea.visible <= .01 * sea.pixels && sea.large <= .0005 * sea.pixels,
        `Scene ${scenario}: ${sea.visible} of ${sea.pixels} other pixels differ, ${sea.large} strongly (max ${sea.maximum})`);
      console.log(`shaded image ${scenario}: ${land.pixels} land pixels, ${land.visible} differ by more than 3/255, max ${land.maximum}; ` +
        `${sea.pixels} other pixels, ${sea.visible} differ, max ${sea.maximum}`);
      await context.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
