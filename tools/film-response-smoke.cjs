// Continuity of the finished frame: rain radiance stays finite, the rain bow shows both its sides, and the
// near-water reflections do not jump at the twilight switch or the wind-travel wraps.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

// The frame as 8-bit RGBA rows [y0, y0+rows) from the top. The canvas holds the frame only until the task ends, so
// this runs right after render().
function canvasRows(y0, rows) {
  const {canvas} = sailQA, plate = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {willReadFrequently:true});
  plate.drawImage(canvas, 0, 0);
  return plate.getImageData(0, y0, canvas.width, rows).data;
}

// The scene colour the compositor reads is linear half-float; a ray through the spray plume's summit must not leave NaN or infinity in it.
async function sceneIsFinite() {
  const {device, RT} = sailQA, {texture, width, height} = RT.sceneTex, stride = Math.ceil(width * 8 / 256) * 256;
  sailQA.warm(2); sailQA.render();
  const buffer = device.createBuffer({size:stride * height, usage:GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({texture}, {buffer, bytesPerRow:stride}, [width, height]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const hdr = new Float16Array(buffer.getMappedRange());
  const finite = hdr.every(Number.isFinite);
  buffer.destroy();
  return finite;
}

function waterContinuity(check) {
  sailQA.warm(2);
  const w = sailQA.canvas.width, h = Math.floor(sailQA.canvas.height / 3);
  function read() {
    sailQA.render();
    return canvasRows(sailQA.canvas.height - h, h);
  }
  function changedFraction(a, b) {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      const delta = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]));
      if (delta >= 8) changed++;
    }
    return changed / (w*h);
  }
  if (check === 'wind') {
    // One millimetre before the shader's 4096 m wind wrap, the caustics
    // and wave facets should still lie on the same pixels as at zero.
    const edge = 4096 - 1/1024;
    function wind(x, z) {
      sailQA.S.windTravel[0] = x;
      sailQA.S.windTravel[1] = z;
      return read();
    }
    const reference = wind(0, 0);
    return {x:changedFraction(reference, wind(edge, 0)),
      z:changedFraction(reference, wind(0, edge))};
  }
  // Scene 02 straddles the former day/night normal switch within 0.54 s.
  function hour(value) {
    sailQA.Weather.hour = value;
    sailQA.Sky.update(sailQA.Weather.cur,value);
    return read();
  }
  const before = 5.92431, after = 5.92446;
  return {dawn:changedFraction(hour(before),hour(after)),
    dusk:changedFraction(hour(24-after),hour(24-before))};
}

(async () => {
  const game = path.resolve(process.argv[2] || qaGamePath());
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    await page.addInitScript('window.canvasRows = ' + canvasRows);
    const open = async query => { await page.goto(pathToFileURL(game).href + query); await page.waitForFunction(() => window.sailQA?.rendererReady); };
    await page.addInitScript(() => {
      let seed = 1961;
      Math.random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
    });
    await open('?test&practice&scene=14');
    await open('?test&practice&scene=18');
    const finite = await page.evaluate(sceneIsFinite);
    assert.ok(finite, 'rain above and below the summit of the spray plume produces finite radiance');
    await open('?test&practice&scene=10');
    const bow = await page.evaluate(() => {
      const readSky = () => {
        sailQA.render();
        return canvasRows(0, Math.floor(sailQA.canvas.height / 2));
      };
      sailQA.warm(2);
      const amount = sailQA.Weather.cur.rainbow;
      readSky();
      const lit = readSky();
      sailQA.Weather.cur.rainbow = 0;
      const unlit = readSky();
      sailQA.Weather.cur.rainbow = amount;
      const repeat = readSky();
      let red = 0, blue = 0;
      for (let i = 0; i < lit.length; i += 4) {
        if (repeat[i] !== lit[i] || repeat[i+2] !== lit[i+2]) continue;
        const r = lit[i] - unlit[i], b = lit[i+2] - unlit[i+2];
        if (r >= 2 && r > b) red++;
        if (b >= 2 && b > r) blue++;
      }
      return {red, blue, weather:sailQA.Weather.ovr};
    });
    await open('?test&practice&scene=02');
    const twilight = await page.evaluate(waterContinuity,'twilight');
    await open('?test&practice&scene=glass-lagoon');
    const wind = await page.evaluate(waterContinuity,'wind');
    console.log({bow, twilight, wind});
    assert.ok(bow.red > 100 && bow.blue > 100, 'the opening view must intersect both visible sides of the natural rain bow');
    assert.equal(bow.weather, -1, 'the rain comes from the sailing world');
    assert.ok(Math.max(twilight.dawn,twilight.dusk) < .01, 'near-water reflections must change continuously at twilight');
    assert.ok(Math.max(wind.x,wind.z) < .01, 'shallow-water caustics and surface reflections must survive both wind travel wraps');
    assert.equal(await page.evaluate(() => sailQA.runtimeHalted), false);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
