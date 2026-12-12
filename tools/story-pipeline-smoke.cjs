/* The test script (content/story/test.ink) answers every story event in a real voyage through the
   story dialogue: facts, claims and rewards reach the ledger once, survive a reload without paying
   twice, answers work by mouse, keys and touch, and free sailing keeps no story. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway} = require('./fleet-fixture.cjs');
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

// Drive the real place tracker and dialogue. Until #422 is connected, the
// test supplies its two inputs at the same boundaries as the startup flow.
async function prologue(browser, errors) {
  const page=await browser.newPage({viewport:{width:1000,height:660},offline:true,reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  const notify=()=>page.evaluate(()=>sailQA.StoryEvents.prologueBerthed());
  const choose=async text=>page.locator('#story-choices button').filter({hasText:text}).click();
  await enter(page);
  await ensureUnderway(page);
  await berth(page);
  const place=(x,z)=>page.evaluate(([x,z])=>{
    const {Boat,Waves,Globe,Weather}=sailQA;
    Object.assign(Boat,{x:Globe.dx(x-Waves.originX),z:z-Waves.originZ,u:0,v:0,area:0});
    Weather.lastSolarX=x;
    sailQA.step(1/30);
  },[x,z]);
  const cape=await page.evaluate(()=>sailQA.HARBOURS.find(port=>port.id==='cape'));
  await place(cape.x,cape.z);
  await notify();
  assert.deepEqual(await read(page),{lines:[],choices:[]},'old story accounts do not begin the prologue');
  assert.equal(await page.locator('[data-person=amos]').count(),0);
  await page.evaluate(()=>sailQA.Ledger.change(draft=>{
    draft.story.facts.prologue_started={at:Date.now(),from:['startup:prologue']};
  }));
  await place(cape.x-90,cape.z);
  await place(cape.x,cape.z);
  assert.deepEqual(await read(page),{lines:[],choices:[]},'entering the port circle is too early');
  await notify();
  assert.deepEqual((await read(page)).lines,[
    'A lantern hangs at the end of the pier, turning in the wind. Under it stands an old man in oilskins.',
    'Line! Catch.'
  ]);
  await choose('Make fast.');
  assert.deepEqual((await read(page)).lines,["Two turns round the post. ...That'll do.",'Just you?']);
  await choose('Look back at the sea');
  const hut=await read(page);
  assert.ok(hut.lines.includes('Nothing out there but rain.'));
  assert.ok(hut.lines.includes("Where'd you come from?"));
  assert.ok((await story(page)).facts.prologue_met_amos);

  await enter(page);
  await ensureUnderway(page);
  await berth(page);
  await place(cape.x,cape.z);
  await page.locator('[data-person=amos]').click();
  assert.match((await read(page)).lines[0],/^The hut leans/);
  await choose("I don't remember.");
  assert.deepEqual((await read(page)).lines,["Don't remember where, or don't remember who?"]);
  await choose('Either.');
  assert.ok((await read(page)).lines.includes("...Then don't, for now. Drink."));
  await choose('I saw a light. I followed it in.');
  await page.waitForFunction(()=>document.querySelector('#story-line').textContent.includes('Amos stirs the fire.'));
  while (await page.locator('#story-line').innerText()!=='灯不对。') await page.locator('#story-next').click();
  assert.equal((await story(page)).facts.prologue_finished,undefined);
  await page.locator('#story-next').click();
  assert.equal(await page.locator('#story-line').innerText(),"Rain's stopped. I bailed your boat.");
  if (process.env.PROLOGUE_CAPTURE) {
    await page.evaluate(()=>{sailQA.warm(8); sailQA.render();});
    await page.screenshot({path:process.env.PROLOGUE_CAPTURE,animations:'disabled'});
  }
  // Another berth observation during the same conversation must not replay it.
  await notify();
  assert.deepEqual((await read(page)).lines,[
    "Rain's stopped. I bailed your boat.","Boat wants mending, see Shaw at the harbor. Hungry, Hattie's.",'...Go on.'
  ]);
  const completed=await story(page);
  assert.ok(completed.facts.prologue_saw_watch_log && completed.facts.prologue_wrong_light && completed.facts.prologue_finished);
  await enter(page);
  await notify();
  assert.deepEqual(await read(page),{lines:[],choices:[]});
  assert.deepEqual(await story(page),completed);
  await page.close();

  const preview=await browser.newPage({offline:true});
  preview.on('pageerror',error=>errors.push(error.message));
  await enter(preview,'?test&story=prologue_morning');
  assert.equal((await read(preview)).lines.at(-1),'...Go on.');
  assert.deepEqual(await story(preview),{facts:{},claims:{}});
  await preview.close();

  const practice=await browser.newPage({offline:true});
  practice.on('pageerror',error=>errors.push(error.message));
  await enter(practice,'?test&practice=prologue&scene=rain-lighthouse');
  await practice.evaluate(()=>sailQA.StoryEvents.prologueBerthed());
  assert.equal(await practice.evaluate(()=>sailQA.StoryRunner.ink),null);
  assert.deepEqual(await story(practice),{facts:{},claims:{}});
  await practice.close();
}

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

    // Free sailing keeps no story.
    const free = await browser.newPage();
    await enter(free, '?test&voyage=free');
    await free.evaluate(() => sailQA.StoryEvents.emit('catch', 'sardine'));
    assert.equal(await free.evaluate(() => sailQA.StoryRunner.ink), null);
    assert.equal(await free.locator('#story-people button').count(), 0);
    assert.deepEqual(await story(free), {facts: {}, claims: {}});
    await free.close();
    await prologue(browser,errors);
    assert.deepEqual(errors, []);
    console.log('测试剧本经对话框回应了每个事件；鼠标、键盘、触屏都能作答；事实、说法与奖励各记一次，刷新不重复，预览不存档，自由模式不记剧情。');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
