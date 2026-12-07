// Run after editing chart terrain or geography. The pre-rendered terrain keeps
// opening the world overview independent of the cost of sampling every coast.
'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const root = path.resolve(__dirname, '..');
const build = () => execFileSync(process.execPath, ['tools/build-game.cjs'], { cwd: root, stdio: 'inherit' });

(async () => {
  const browser = await chromium.launch({
    headless:true, channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
  });
  try {
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(qaGamePath()).href + '?test&nostart');
    await waitForVoyageFrame(page);
    const plate = await page.evaluate(() => {
      const {Chart,DEPARTURE,Globe} = sailQA;
      const canvas = document.createElement('canvas');
      canvas.width = 2560;
      canvas.height = 1280;
      const { width: w, height: h } = canvas;
      Chart.drawWorldRelief(canvas.getContext('2d'), {
        cx: DEPARTURE.x, cz: DEPARTURE.z, w, h, scale: w / Globe.width, l: 0, t: 0, r: w, b: h,
      });
      return canvas.toDataURL('image/webp', .86).split(',')[1];
    });
    await fs.writeFile(path.join(root, 'assets/ui/chart-world.webp'), Buffer.from(plate, 'base64'));
  } finally {
    await browser.close();
  }
  build();
})().catch(error => { console.error(error); process.exitCode = 1; });
