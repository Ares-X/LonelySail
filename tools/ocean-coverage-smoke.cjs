// On steep faces, a difference in vertex rounding between waterDepth and waterColor can leave the scene clear
// colour visible through the sea. Compare against the one-draw entry on the same GPU after the mist and spray have tinted the gaps.
'use strict';
const assert = require('node:assert/strict');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {open, installMigration, finishCoastWork, settle, captureMigration, fetchGrab} = require('./webgpu/compare.cjs');

async function main() {
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    const {page, errors} = await open(browser, process.argv[2] || qaGamePath(), 'storm', .7, 1280, 720, installMigration);
    await page.evaluate(finishCoastWork);
    await page.evaluate(settle, 90);
    await page.evaluate(finishCoastWork);
    assert.ok(await page.evaluate(() => !sailQA.RT.shadedImage && !!sailQA.PR.oceanDepth));
    await page.evaluate(captureMigration);
    const {data:water} = await fetchGrab(page, 'canvas');
    await page.evaluate(() => {
      const {PR} = sailQA;
      PR.oceanDepth = null;
      PR.ocean = {...PR.ocean, fragmentEntry:'main', pipelines:new Map()};
    });
    await page.evaluate(captureMigration);
    const {data:reference} = await fetchGrab(page, 'canvas');
    let holes = 0;
    for (let i = 0; i < water.length; i += 4) {
      // The covered storm has no black crests. Count only transitions from lit water to near black.
      const lit = Math.max(reference[i], reference[i+1], reference[i+2]);
      const drawn = Math.max(water[i], water[i+1], water[i+2]);
      if (drawn < 10 && lit - drawn > 20) holes++;
    }
    assert.deepEqual([...errors, ...await page.evaluate(() => window.__faults)], []);
    assert.equal(holes, 0, 'Unshaded pixels behind ocean depth');
    console.log('Storm water coverage matches the single-draw shader.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
