'use strict';

// Opens the device-check build from file:// as a player would: once with WebGPU, once in a
// browser without it. Screenshots go to output/webgpu/.
//   node tools/webgpu/checkpoint.cjs [file]
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('../browser.cjs');
const {webgpuArgs} = require('./run.cjs');

const root = path.resolve(__dirname, '../..');
const file = path.resolve(process.argv[2] || path.join(root, 'docs/webgpu/checkpoint/lonelysail.html'));

async function visit(browser, label, withoutWebGPU) {
  const context = await browser.newContext({viewport:{width:1280, height:720}, deviceScaleFactor:1});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error.stack || error).slice(0, 400)));
  if (withoutWebGPU) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', {get:() => undefined}));
  await page.goto(pathToFileURL(file).href);
  // Without WebGPU the page explains itself as soon as it loads, before any departure.
  await page.waitForFunction(() => document.documentElement.dataset.boot === 'error' || document.getElementById('launch').checkVisibility(), null, {timeout:60000});
  if (await page.locator('#launch').isVisible()) await page.locator('#launch').click();
  await page.waitForFunction(() => /ready|error/.test(document.documentElement.dataset.boot), null, {timeout:180000});
  await page.waitForTimeout(3000);
  const state = await page.evaluate(() => ({
    boot:document.documentElement.dataset.boot, gpu:!!navigator.gpu, pipelineMs:document.documentElement.dataset.pipelineMs,
    message:document.getElementById('err')?.innerText.slice(0, 400),
    // What the player can still reach from here.
    controls:[...document.querySelectorAll('button, a[href], summary')].filter(node => node.checkVisibility() && !node.closest('[inert]'))
      .map(node => node.innerText.trim().replace(/\s+/g, ' ').slice(0, 24)).filter(Boolean).slice(0, 24)
  }));
  await page.screenshot({path:path.join(root, 'output/webgpu/checkpoint-' + label + '.png')});
  console.log(label, JSON.stringify(state, null, 1), errors.join('\n'));
  await context.close();
}

(async () => {
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    await visit(browser, 'webgpu', false);
    await visit(browser, 'no-webgpu', true);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
