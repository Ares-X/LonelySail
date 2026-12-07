'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {buildSync} = require('esbuild');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

async function check() {
  const fixture = buildSync({entryPoints:[path.join(__dirname, 'fixtures/cloud-history-parity.mjs')],
    bundle:true, format:'esm', write:false, minify:true, target:'es2022'}).outputFiles[0].text;
  const server = http.createServer((req, res) => {
    if (req.url === '/fixture.js') res.writeHead(200, {'content-type':'text/javascript'}).end(fixture);
    else res.writeHead(200, {'content-type':'text/html'}).end('<!doctype html><title>Cloud history parity</title>');
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
      args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port);
    const result = await page.evaluate(async () => (await import('/fixture.js')).compare());
    if (result.skipped) { console.log('Skipped: ' + result.skipped); return; }
    const writes = [2, 0, 0, 1, 1, 2, 2, 1];
    result.samples.forEach((sample, i) => {
      assert.deepEqual(sample.writes, [writes[i], writes[i]], 'Unexpected history rebuild at '+sample.time);
      assert.ok(sample.range > 48, 'The cloud field must have visible variation.');
      assert.ok(sample.error <= 1, 'Cloud producers differ by '+sample.error+' RGBA8 levels at '+sample.time);
    });
    assert.ok(result.samples[1].motion > 0, 'Interpolation should move the density field.');
    assert.equal(result.samples[2].motion, 0, 'Paused history must remain identical.');
    console.log('Verified '+result.samples.length+' pairs of '+result.size+'² WebGPU cloud density fields.');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
