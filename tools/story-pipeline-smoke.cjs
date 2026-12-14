/* The test script (content/story/test.ink) answers every story event in a real voyage through the
   story dialogue: facts, claims and rewards reach the ledger once, survive a reload without paying
   twice, answers work by mouse, keys and touch, and free sailing keeps no story. */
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
// The passage an event chose: wait until it is showing words or answers, or has ended unseen.
const shown = page => page.waitForFunction(() => sailQA.StoryRunner.idle || sailQA.StoryDialogue.open);
// Reads the dialogue line by line with the given press until it offers answers or closes.
async function read(page, press = () => page.locator('#story-next').click()) {
  await shown(page);
  const lines = [];
  // An answered stretch clears its words until the next one has been committed.
  const ready = () => page.waitForFunction(() => !sailQA.StoryDialogue.open ||
    document.querySelector('#story-line').textContent || document.querySelector('#story-choices').childElementCount);
  while (await ready() && await page.evaluate(() => sailQA.StoryDialogue.open)) {
    if (await page.locator('#story-choices button').count())
      return {lines, choices: await page.locator('#story-choices button').allInnerTexts()};
    lines.push(await page.locator('#story-line').innerText());
    await press();
  }
  await shown(page);
  return {lines, choices: []};
}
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
    await sail(page, buoy.x, buoy.z);
    assert.match((await read(page)).lines[0], /^测试：抵达测试浮标，sloop，(clear|rain|fog|storm)，\d+ 时。$/);
    await sail(page, buoy.x + buoy.radius * 2, buoy.z);
    assert.deepEqual((await read(page)).lines, ['测试：离开测试浮标。']);
    await sail(page, buoy.x, buoy.z);
    assert.deepEqual((await read(page)).lines, ['测试：再次抵达测试浮标。'], 'a known fact lifts the higher-priority passage');
    await sail(page, ...home);
    assert.deepEqual((await read(page)).lines, ['测试：离开测试浮标。'], 'leaving and mooring wait their turn');
    assert.deepEqual((await read(page, () => page.keyboard.press('Enter'))).lines, ['测试：靠港。', '测试：听到了港口传闻。']);

    // Talking: the keeper stands in the home berth. Skip to the answers, then answer with a key.
    await page.locator('#story-people [data-person=test_keeper]').click();
    await shown(page);
    assert.equal(await page.locator('#story-speaker').innerText(), '测试守灯人');
    assert.match(await page.locator('#story-portrait').getAttribute('src'), /^data:image\/png;base64,/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#story-line').innerText(), '测试：第二句。');
    assert.deepEqual((await read(page)).choices, ['1测试选项一', '2测试选项二']);
    await page.keyboard.press('1');
    assert.deepEqual((await read(page)).lines, ['测试：选了一。', '测试：你到过浮标。']);
    assert.ok((await story(page)).facts.test_talked);

    // The harbour office's own fish market page: its passage waits until the office is closed.
    await page.locator('#port-open').click();
    await page.locator('button[data-office="market"]').click();
    await page.keyboard.press('Escape');
    assert.deepEqual((await read(page)).lines, ['测试：查看鱼市。']);

    // The rest come from their owners' actions; here each is reported as its owner reports it.
    for (const [type, subject, line] of [['refit', 'repair', '测试：船坞改装。'], ['mailbag', 'mirror', '测试：邮袋换手。'],
      ['catch', 'sardine', '测试：钓获。'], ['salvage', 'reel', '测试：打捞。'], ['camp', 'windcut-pines', '测试：登岸营地。']]) {
      await page.evaluate(([type, subject]) => sailQA.StoryEvents.emit(type, subject), [type, subject]);
      assert.deepEqual((await read(page)).lines, [line]);
    }
    // A cutscene stages the camera, clock, weather, helm, a sound and a picture, waits for the boat
    // to reach the buoy, and puts everything back when it ends, read through or skipped.
    const staging = () => page.evaluate(() => ({view: sailQA.Cam.mode, ovr: sailQA.Weather.ovr, paused: sailQA.Weather.paused,
      helm: sailQA.StoryCutscene.helm}));
    const before = await staging();
    await page.evaluate(() => sailQA.StoryEvents.emit('catch', 'scad'));
    await shown(page);
    assert.equal(await page.locator('#story-line').innerText(), '测试：过场开始。');
    assert.equal((await staging()).view, 1);
    await page.locator('#story-next').click();
    assert.deepEqual(await staging(), {view: 1, ovr: await page.evaluate(() => sailQA.OVR.findIndex(p => p.name === '小雨')), paused: true, helm: false});
    await page.locator('#story-next').click();
    assert.equal((await staging()).helm, true);
    assert.ok(await page.locator('#story-picture').isVisible());
    await page.evaluate(() => { sailQA.Keys.KeyA = true; sailQA.step(.05, 0); });
    assert.equal(await page.evaluate(() => sailQA.input.steer), 0, 'a taken helm sets the player\'s orders aside');
    await page.evaluate(() => { sailQA.Keys.KeyA = false; });
    await page.locator('#story-next').click();
    await page.waitForFunction(() => sailQA.StoryDialogue.waiting);
    await sail(page, buoy.x, buoy.z);
    await page.waitForFunction(() => sailQA.StoryDialogue.open);
    assert.equal(await page.locator('#story-line').innerText(), '测试：到浮标了。');
    assert.deepEqual((await read(page)).lines, ['测试：到浮标了。', '测试：交还船舵。']);
    assert.deepEqual(await staging(), before, 'the cutscene hands everything back');
    await sail(page, ...home); await read(page); await read(page);
    await page.evaluate(() => sailQA.StoryEvents.emit('catch', 'scad'));
    await shown(page); await page.locator('#story-next').click(); await page.locator('#story-next').click();
    assert.equal((await staging()).helm, true);
    await page.keyboard.press('Escape');
    assert.deepEqual((await read(page)).lines, ['测试：交还船舵。']);
    assert.deepEqual(await staging(), before, 'skipping hands everything back too');

    const learned = await story(page);
    assert.deepEqual(Object.keys(learned.facts).sort(), ['test_buoy_seen', 'test_camped', 'test_fish_caught', 'test_mail_swapped',
      'test_market_seen', 'test_moored', 'test_refitted', 'test_salvaged', 'test_talked']);
    assert.deepEqual(learned.facts.test_moored.from, ['ink:test_moor']);
    assert.deepEqual(Object.keys(learned.claims.test_port_rumour), ['ink:test_moor']);
    assert.equal(await page.evaluate(() => sailQA.Ledger.state.coins), coins + 7, 'the first harbour call pays once');

    // A reload replays nothing it already paid for.
    await enter(page); await berth(page);
    await sail(page, buoy.x, buoy.z); await read(page);
    await sail(page, ...home); await read(page); await read(page);
    assert.equal(await page.evaluate(() => sailQA.Ledger.state.coins), coins + 7);
    assert.deepEqual((await story(page)).facts, learned.facts);
    await page.close();

    // Touch: tap through the keeper's lines and tap the second answer.
    const phone = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    const touch = await phone.newPage();
    touch.on('pageerror', error => errors.push(error.message));
    await enter(touch); await berth(touch);
    await touch.locator('#story-people [data-person=test_keeper]').tap();
    assert.deepEqual((await read(touch, () => touch.locator('#story-next').tap())).choices, ['1测试选项一', '2测试选项二']);
    const box = await touch.locator('#story-choices button').nth(1).boundingBox();
    assert.ok(box.height >= 44, 'answers are large enough to tap');
    await touch.locator('#story-choices button').nth(1).tap();
    const narration = await read(touch, () => touch.locator('#story-next').tap());
    assert.deepEqual(narration.lines, ['测试：旁白。']);
    await phone.close();

    // Preview: a passage opened from the address reads only the facts given there and saves nothing.
    const preview = await browser.newPage();
    preview.on('pageerror', error => errors.push(error.message));
    await enter(preview, '?test&story=test_talk&facts=test_buoy_seen');
    assert.deepEqual((await read(preview)).choices, ['1测试选项一', '2测试选项二']);
    await preview.keyboard.press('1');
    assert.deepEqual((await read(preview)).lines, ['测试：选了一。', '测试：你到过浮标。']);
    assert.deepEqual(await story(preview), {facts: {}, claims: {}});
    await preview.close();

    // Rehearse all three expressions in a single procedurally drawn portrait.
    const cast = await browser.newPage({viewport:{width:390,height:844}});
    cast.on('pageerror', error => errors.push(error.message));
    const nextLine = () => cast.locator('#story-next').click();
    async function checkExpression(frame) {
      assert.equal(await cast.locator('#story-speaker').innerText(), 'Amos Pell');
      const actor = cast.locator('#story-actor');
      assert.equal(await actor.getAttribute('data-expression'), String(frame));
      assert.equal(await actor.evaluate(c => c.getContext('2d').getImageData(96,96,1,1).data[3]),255);
    }
    for (const light of [true, false]) {
      await enter(cast, '?test&story=test_amos');
      await cast.locator('#story-actor').waitFor();
      await checkExpression(0);
      await cast.keyboard.press('Escape');
      await cast.locator('#story-choices button').nth(light ? 0 : 1).click();
      if (light) {
        await cast.getByText('Amos stirs the fire.').waitFor();
        assert.equal(await cast.locator('#story-actor').isVisible(), false);
        await nextLine();
      } else await cast.getByText('Beacon Cape.', {exact:false}).first().waitFor();
      await checkExpression(light ? 1 : 0);
      await nextLine();
      await checkExpression(0);
      await cast.waitForFunction(() => sailQA.Snd.foley?.amosMatch?.duration > 1);
      await cast.keyboard.press('Escape');
      await checkExpression(2);
      await cast.keyboard.press('Escape');
      assert.equal(await cast.locator('#story-dialogue').isVisible(), false);
      assert.deepEqual(await story(cast), {facts:{}, claims:{}});
    }
    await enter(cast, '?test&story=test_amos_hut');
    const scene=cast.locator('#story-action');
    await scene.waitFor();
    await nextLine();
    assert.equal(await cast.locator('#story-actor').isVisible(),false);
    assert.equal(await cast.locator('#story-zh').innerText(),'湿衣裳搭灶边。毛巾是干的。');
    await nextLine();
    assert.equal(await scene.getAttribute('data-action'),'amos_broth');
    await cast.keyboard.press('Escape');
    assert.equal(await scene.isVisible(),false);
    assert.equal(await cast.locator('#story-choices button').count(),2);
    assert.deepEqual(await story(cast),{facts:{},claims:{}});
    await cast.close();

    // Free sailing keeps no story.
    const free = await browser.newPage();
    await enter(free, '?test&voyage=free');
    await free.evaluate(() => sailQA.StoryEvents.emit('catch', 'sardine'));
    assert.equal(await free.evaluate(() => sailQA.StoryRunner.ink), null);
    assert.equal(await free.locator('#story-people button').count(), 0);
    assert.deepEqual(await story(free), {facts: {}, claims: {}});
    assert.deepEqual(errors, []);
    console.log('测试剧本经对话框回应了每个事件；鼠标、键盘、触屏都能作答；事实、说法与奖励各记一次，刷新不重复，预览不存档，自由模式不记剧情。');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
