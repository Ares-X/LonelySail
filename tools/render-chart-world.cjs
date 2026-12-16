// Run after editing chart terrain or geography. The pre-rendered terrain keeps
// opening the world overview independent of the cost of sampling every coast.
// Export to output/ for review and asset-repository import, never overwrite the locked asset.
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'output', 'chart-world.webp');

(async () => {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(qaGamePath()).href + '?test&nostart');
    await waitForVoyageFrame(page);
    const plate = await page.evaluate(() => {
      const {Chart,DEPARTURE,Globe} = sailQA;
      const canvas = document.createElement('canvas');
      canvas.width = 2560;
      canvas.height = Math.round(canvas.width * Globe.zSpan / Globe.width);
      const { width: w, height: h } = canvas;
      Chart.drawWorldRelief(canvas.getContext('2d'), {
        cx: DEPARTURE.x, cz: Globe.zCenter, w, h, scale: w / Globe.width, l: 0, t: 0, r: w, b: h,
      });
      return {w,h,base64:canvas.toDataURL('image/webp', .86).split(',')[1]};
    });
    await fs.mkdir(path.dirname(output), {recursive:true});
    await fs.writeFile(output, Buffer.from(plate.base64, 'base64'));
    console.log(`${path.relative(root, output)}: ${plate.w} × ${plate.h}`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
