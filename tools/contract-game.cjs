'use strict';

const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {qaGamePath} = require('./qa-build.cjs');

async function withContractGame(check) {
  const browser = await chromium.launch({headless:true, channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage({viewport:{width:640,height:480}});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const url = pathToFileURL(qaGamePath());
    url.search = 'test&nostart&seed=154';
    await page.goto(url.href);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await check(page);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}

module.exports = {withContractGame};
