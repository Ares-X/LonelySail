// Exercise the standalone Wiki without starting the game or its observer.
'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
const {launchBrowser} = require('./browser.cjs');
const {websiteFiles} = require('./build-website.cjs');
const {prepareAssets} = require('./prepare-assets.cjs');
const tracks = require('../website/ost-tracks.json');

const audioOrigin = 'https://assets.lonelysail.app/ost/audio/v1/';
const type = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css',
  '.webp':'image/webp', '.mp4':'video/mp4'};

// Small real WAV, generated for this smoke only. Never contacts the OST CDN or needs a media fixture in Git.
function testTone() {
  const rate = 8000, samples = rate * 3;
  const wav = Buffer.alloc(44 + samples * 2);
  for (const [offset, word] of [[0,'RIFF'], [8,'WAVEfmt '], [36,'data']]) wav.write(word, offset);
  for (const [offset, n] of [[4,wav.length-8], [16,16], [24,rate], [28,rate*2], [40,samples*2]]) wav.writeUInt32LE(n, offset);
  for (const [offset, n] of [[20,1], [22,1], [32,2], [34,16]]) wav.writeUInt16LE(n, offset);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(512 * Math.sin(i * Math.PI * 2 * 220 / rate)), 44 + i * 2);
  return wav;
}

async function main() {
  await prepareAssets(path.join(__dirname, '..'));
  process.env.LONELYSAIL_OST_AUDIO_JSON = JSON.stringify(Object.fromEntries(tracks.map(({id}) =>
    [id, audioOrigin + createHash('sha256').update(id).digest('hex') + '.mp3'])));
  delete process.env.LONELYSAIL_OST_COVERS_JSON;
  const files = websiteFiles(), audio = testTone();
  const server = http.createServer((request, response) => {
    let file = new URL(request.url, 'http://localhost').pathname.slice(1);
    if (!file || file.endsWith('/')) file += 'index.html';
    if (!files.has(file)) return response.writeHead(404).end();
    response.writeHead(200, {'Content-Type':type[path.extname(file)] || 'application/octet-stream'}).end(files.get(file));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  try {
    browser = await launchBrowser({args:[]});
    const context = await browser.newContext({serviceWorkers:'block', reducedMotion:'reduce', locale:'en-US'});
    context.setDefaultTimeout(10000);
    const page = await context.newPage(), audioRequests = [], graphics = [], errors = [];
    let releasePrefetch;
    let prefetchGate = Promise.resolve();
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', async route => {
      const request = route.request(), requestUrl = request.url();
      if (requestUrl.startsWith(url)) {
        if (/^(?:game\.|observer\/|assets\/website\/observer\.)/.test(requestUrl.slice(url.length))) graphics.push(requestUrl);
        return route.continue();
      }
      if (!requestUrl.startsWith(audioOrigin)) return route.abort();
      const background = request.resourceType() === 'fetch';
      audioRequests.push({url:requestUrl, background});
      // Hold full background copies back until native playback has actually begun.
      if (background) await prefetchGate;
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range || '');
      const from = range ? Number(range[1]) : 0;
      const to = range?.[2] ? Math.min(Number(range[2]), audio.length - 1) : audio.length - 1;
      const headers = {'Content-Type':background ? 'audio/mpeg' : 'audio/wav', 'Accept-Ranges':'bytes', 'Access-Control-Allow-Origin':'*'};
      if (range) headers['Content-Range'] = 'bytes ' + from + '-' + to + '/' + audio.length;
      return route.fulfill({status:range ? 206 : 200, headers, body:audio.subarray(from, to + 1)});
    });
    for (const [locale, prefix] of [['zh-CN',''], ['ja','ja/'], ['en','en/']]) {
      await page.setViewportSize(locale === 'zh-CN' ? {width:390,height:844} : {width:1280,height:800});
      if (locale === 'en') {
        audioRequests.length = 0;
        prefetchGate = new Promise(resolve => { releasePrefetch = resolve; });
      }
      await page.goto(url + prefix + 'ost/');
      assert.equal(await page.locator('html').getAttribute('lang'), locale);
      const buttons = page.locator('[data-track-audio]');
      assert.equal(await buttons.count(), 14);
      await buttons.first().waitFor();
      const details = page.locator('#tides-of-the-nameless .album-lyrics');
      const summary = details.locator('summary');
      const line = details.locator('p').first();
      assert.equal(await line.isVisible(), false);
      if (locale === 'en') await summary.press('Enter');
      else await summary.click();
      assert.equal(await line.isVisible(), true);
      assert.equal(await line.locator('span').first().getAttribute('lang'), 'en');
      assert.equal(await line.locator('[lang="zh-Hans"]').count(), locale === 'zh-CN' ? 1 : 0);
      if (locale === 'en') await summary.press('Enter');
      else await summary.click();
      assert.equal(await line.isVisible(), false);
      assert.equal(await page.locator('audio').getAttribute('src'), null, 'Prefetch must not set the player source or autoplay');
    }
    // The queue begins before the first click, and native playback does not depend on EOF.
    await page.waitForFunction(() => true);
    assert.equal(await page.locator('audio').evaluate(el => el.paused), true);
    const first = page.locator('[data-track-audio]').last();
    const onlyTrack = await first.getAttribute('data-track-audio');
    await first.click();
    await page.waitForFunction(() => {
      const player = document.querySelector('audio');
      return !player.paused && player.currentTime > 0;
    });
    assert.ok(audioRequests.some(request => request.url === onlyTrack && !request.background), 'Selected uncached track streamed natively');
    assert.ok(audioRequests.some(request => request.background && request.url !== onlyTrack), 'Other songs are already prefetching');
    releasePrefetch();
    const modeButton = page.locator('[data-album-playback]');
    await modeButton.press('ArrowDown');
    const menu = page.getByRole('menu', {name:'Playback mode'});
    assert.equal(await menu.getByRole('menuitemradio').count(), 3);
    assert.equal(await menu.getByRole('menuitemradio', {name:'In order'}).getAttribute('aria-checked'), 'true');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    assert.equal(await menu.isHidden(), true);
    assert.equal(await modeButton.getAttribute('aria-label'), 'Playback mode: Repeat one');
    assert.equal(await modeButton.evaluate(e => e === document.activeElement), true);
    await page.locator('[data-album-close]').click();
    // Allow all 14 full-file requests to be scheduled, including after the player closes.
    const deadline = Date.now() + 10000;
    while (new Set(audioRequests.filter(request => request.background).map(request => request.url)).size < tracks.length && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(new Set(audioRequests.filter(request => request.background).map(request => request.url)).size, tracks.length);
    assert.equal(await page.locator('#album-player').isHidden(), true);
    assert.equal(await page.locator('audio').getAttribute('src'), null);
    await page.goto(url + 'ja/guide/?from=smoke#questions');
    await page.locator('details.language summary').click();
    await page.locator('a[data-language="en"]').click();
    await page.waitForURL(url + 'en/guide/?from=smoke#questions');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.deepEqual(graphics, [], 'Independent Wiki routes do not start the game or observer');
    assert.deepEqual(errors, [], 'Wiki scripts actually run without page errors');
    // Keep the locale regression separate from the article-only renderer check.
    await context.route(url + 'observer/**', route => route.abort());
    await page.evaluate(() => localStorage.removeItem('lonelysail.website.language'));
    await page.goto(url);
    assert.equal(page.url(), url, 'A fresh visit to the Chinese canonical URL must not redirect based on browser language');
    assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
    await page.locator('details.language summary').click();
    await page.locator('a[data-language="en"]').click();
    await page.waitForURL(url+'en/');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.goto(url);
    await page.waitForURL(url+'en/');
    console.log('Verified standalone Wiki: three localized OST routes, bounded album prefetch, independent native playback, close, and chapter-preserving language switch.');
  } finally {
    try { await browser?.close(); }
    finally { await new Promise(resolve => server.close(resolve)); }
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
