/* The test script (content/story/test.ink) answers every story event in a real voyage: facts,
   claims and rewards reach the ledger once, survive a reload without paying twice, and free
   sailing keeps no story. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const game = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function enter(page, query = '?test') {
  await page.goto(game + query);
  await waitForVoyageFrame(page);
  await page.evaluate(() => sailQA.Ledger.ready.then(() => true));
}
// Waits for the passage the event chose to run to its end.
const settle = page => page.waitForFunction(() => !sailQA.StoryRunner.run && !sailQA.StoryRunner.queue.length);
const story = page => page.evaluate(() => structuredClone(sailQA.Ledger.state.story));
const sail = (page, x, z) => page.evaluate(([x, z]) => sailQA.StoryPlaces.update(x, z), [x, z]);
// The berth the voyage opened in, where the place tracker starts.
const berth = page => page.evaluate(() => {
  const at = [sailQA.Weather.absX(), sailQA.Weather.absZ()];
  sailQA.StoryPlaces.update(...at);
  return at;
});

(async () => {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({viewport: {width: 1000, height: 660}}), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await enter(page);
    const buoy = await page.evaluate(() => sailQA.storyPlaces.find(place => place.id === 'test_buoy'));
    const coins = await page.evaluate(() => sailQA.Ledger.state.coins);
    const home = await berth(page);

    // Places: the voyage opens in the home berth, so sailing out and back reports a harbour call.
    await sail(page, buoy.x, buoy.z); await settle(page);
    assert.match(await page.locator('#toast').innerText(), /测试：抵达测试浮标，sloop，(clear|rain|fog|storm)，\d+ 时。/);
    await sail(page, buoy.x + buoy.radius * 2, buoy.z); await settle(page);
    await sail(page, buoy.x, buoy.z); await settle(page);
    assert.match(await page.locator('#toast').innerText(), /测试：再次抵达/, 'a known fact lifts the higher-priority passage');
    await sail(page, ...home); await settle(page);
    assert.match(await page.locator('#toast').innerText(), /测试：靠港。 测试：听到了港口传闻。/);

    // The harbour office's own fish market page.
    await page.locator('#port-open').click();
    await page.locator('button[data-office="market"]').click();
    await settle(page);
    await page.keyboard.press('Escape');

    // The rest come from their owners' actions; here each is reported as its owner reports it.
    await page.evaluate(() => {
      for (const [type, subject] of [['refit', 'repair'], ['mailbag', 'mirror'], ['catch', 'sardine'], ['salvage', 'reel'], ['camp', 'windcut-pines']])
        sailQA.StoryEvents.emit(type, subject);
    });
    await settle(page);
    const learned = await story(page);
    assert.deepEqual(Object.keys(learned.facts).sort(), ['test_buoy_seen', 'test_camped', 'test_fish_caught', 'test_mail_swapped',
      'test_market_seen', 'test_moored', 'test_refitted', 'test_salvaged']);
    assert.deepEqual(learned.facts.test_moored.from, ['ink:test_moor']);
    assert.deepEqual(Object.keys(learned.claims.test_port_rumour), ['ink:test_moor']);
    assert.equal(await page.evaluate(() => sailQA.Ledger.state.coins), coins + 7, 'the first harbour call pays once');

    // A reload replays nothing it already paid for.
    await enter(page); await berth(page);
    await sail(page, buoy.x, buoy.z); await settle(page);
    await sail(page, ...home); await settle(page);
    assert.equal(await page.evaluate(() => sailQA.Ledger.state.coins), coins + 7);
    assert.deepEqual((await story(page)).facts, learned.facts);

    // Free sailing keeps no story.
    await enter(page, '?test&voyage=free');
    await page.evaluate(() => sailQA.StoryEvents.emit('catch', 'sardine'));
    assert.equal(await page.evaluate(() => sailQA.StoryRunner.ink), null);
    assert.deepEqual(await story(page), {facts: {}, claims: {}});
    assert.deepEqual(errors, []);
    console.log('测试剧本回应了每个事件；事实、说法与奖励各记一次，刷新不重复，自由模式不记剧情。');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
