// Living in the Turnsail Basin tower (#1493), from the player's side: the last two lots fitted in the keeper's room, a fire,
// a fish and a night there, the watch at the window, a hull patched from the steps, and the way back to it after a wreck.
// Clock, weather and the long passage are set by the test.
'use strict';

const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {lookAt, order} = require('./shore-hand.cjs');
const {qaGameURL} = require('./qa-build.cjs');
const game = qaGameURL(process.argv[2]);

const choose = page => page.evaluate(() => {
  window.life = sailQA.TowerLives.find(({keeper}) => keeper.tower.sea === 'rose-swell'); window.keeper = window.life.keeper;
});
const until = (page, test) => page.waitForFunction(test => { sailQA.step(.05); return (0, eval)('(' + test + ')')(); }, test.toString());
const stand = (page, spot) => page.evaluate(spot => { const {CampShore} = sailQA; CampShore.player = CampShore.site.world(...(typeof spot === 'string' ? keeper.form.room[spot] : spot)); sailQA.step(.05); }, spot);
const state = page => page.evaluate(() => { const {coins, freight:{cargo}, story, navigation, provisions, fleet} = sailQA.Ledger.state;
  return {coins, parts:cargo?.parts ?? null, works:keeper.works, berth:navigation.berth, trip:navigation.tradeTrip, kits:provisions.repairKit, ship:fleet.active, facts:Object.keys(story.facts).filter(id => /^rose_swell/.test(id)).sort()}; });

async function reload(page) {
  await page.evaluate(() => sailQA.VoyageSurvival.checkpoint(true));
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  await choose(page);
}

async function tieUp(page) {
  await page.evaluate(() => {
    const {returnToVoyage, Ledger, Weather, step} = sailQA, {x, z, seaward} = keeper.posts;
    Weather.setOverride(0); Weather.paused = true;
    returnToVoyage({ship:Ledger.state.fleet.active, x:x + 6*seaward[0], z:z + 6*seaward[1], heading:2.55, u:0, v:0, area:0, sheet:.6, autoTrim:true, hour:16, hourTgt:null});
    for (let i = 0; i < 20; i++) step(.05, 0);
  });
  await page.locator('#shore-drop').filter({hasText:'系到桩上'}).waitFor();
  await page.locator('#shore-drop').click();
  await page.evaluate(() => { for (let i = 0; i < 500; i++) sailQA.step(.05); });
}
// Three kilometres off the tower, she goes down.
async function sink(page) {
  await page.evaluate(() => { const {returnToVoyage, Boat, step, VoyageSurvival} = sailQA, {x, z, seaward} = keeper.posts;
    returnToVoyage({ship:Boat.ship.id, x:x + 3000*seaward[0], z:z + 3000*seaward[1], heading:0, u:0, v:0, area:0, sheet:.6, autoTrim:true, hour:10, hourTgt:null});
    for (let i = 0; i < 20; i++) step(.05, 0);
    VoyageSurvival.lose('进水沉没'); });
  await page.waitForFunction(() => sailQA.Ledger.state.navigation.casualty);
}
async function ashore(page) {
  await page.locator('#shore-land').click();
  await until(page, () => sailQA.CampShore.active && !sailQA.CampShore.crossing);
}
async function inside(page) {
  await page.evaluate(() => { const {CampShore} = sailQA, [u, v] = keeper.form.door; CampShore.player = CampShore.site.world(u, v); });
  await order(page, 'door', '进屋');
  await until(page, () => life.indoors && !life.climb);
}
async function fit(page, id, words) {
  for (const word of words) { await order(page, id, word); await until(page, () => !life.job); }
}

runBrowserSmoke(async browser => {
  const page = await browser.newPage({viewport:{width:1280, height:720}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.setDefaultTimeout(20000);
  await page.goto(game + '?voyage=free&seed=154');
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  await choose(page);
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.coins = 500; draft.story.facts.rose_swell_light = {at:1, from:['tower:rose-swell']}; }));

  // The Egret takes one lot at a time.
  const buy = id => page.locator('[data-office-key=stores-rose-swell-' + id + ']');
  await page.keyboard.press('k');
  await page.locator('[data-office=freight]').click();
  await buy('hearth').click();
  await page.waitForFunction(() => sailQA.Ledger.state.freight.cargo?.parts?.length === 1);
  for (const id of ['mooring', 'watch']) assert.ok(!await buy(id).count() || await buy(id).isDisabled(), 'the Egret has no room for ' + id);
  // Lost on the way, the lot goes down with her: nothing comes back, and the desk sells another.
  await page.keyboard.press('Escape');
  await page.locator('#launch').click();
  await page.waitForFunction(() => document.querySelector('#hud').classList.contains('underway'));
  await sink(page);
  const lost = {coins:350, parts:null, works:[], facts:['rose_swell_light']};
  const left = async () => { const {coins, parts, works, facts} = await state(page); return {coins, parts, works, facts}; };
  assert.deepEqual(await left(), lost);
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.VoyageSurvival.loaded && document.querySelector('#wreck-report').open);
  await choose(page);
  await page.locator('#wreck-return').click();
  await page.waitForFunction(() => !sailQA.Ledger.state.navigation.casualty && !document.querySelector('#wreck-report').open);
  assert.deepEqual(await left(), lost);
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.coins = 500; }));
  await page.keyboard.press('k');
  await page.locator('[data-office=freight]').click();
  await buy('hearth').click();
  await page.waitForFunction(() => sailQA.Ledger.state.freight.cargo?.parts?.length === 1);
  await page.locator('[data-office-key=stores-return]').click();
  await page.waitForFunction(() => !sailQA.Ledger.state.freight.cargo);
  await page.keyboard.press('Escape');

  // A big ship takes all three, bought one after the other over the same desk.
  const big = await page.evaluate(async () => {
    const {FLEET, Ledger, UI} = sailQA, ship = FLEET.filter(({price}) => price > 0).at(-1);
    await Ledger.change(draft => { draft.fleet.owned[ship.id] = true; draft.fleet.active = ship.id; });
    UI.board(ship); return ship.id;
  });
  await page.keyboard.press('k');
  await page.locator('[data-office=freight]').click();
  for (const [i, id] of ['mooring', 'hearth', 'watch'].entries()) {
    await buy(id).click();
    await page.waitForFunction(count => sailQA.Ledger.state.freight.cargo?.parts?.length === count, i + 1);
  }
  await page.keyboard.press('Escape');
  assert.deepEqual((await state(page)).coins, 100, 'the three lots come to 400');
  // The posts are for tower-stores-smoke. Here they are already in.
  await page.evaluate(() => sailQA.Ledger.change(draft => {
    draft.story.facts.rose_swell_mooring = {at:2, from:['tower:rose-swell']}; draft.freight.cargo.parts = ['hearth', 'watch'];
    draft.provisions.repairKit = 1; draft.fishMarket.hold.mackerel = {count:2, value:6, kg:1.6};
  }));

  await tieUp(page);
  assert.notEqual(await page.evaluate(() => { sailQA.VoyageSurvival.refresh(); return sailQA.VoyageSurvival.berth; }), 'rose-swell', 'no refuge before the room is done');
  await ashore(page);
  await inside(page);
  // Rain comes in through the old roof, and there is nowhere to lie down.
  assert.deepEqual(await page.evaluate(() => life.things().map(({id}) => id).sort()), ['door', 'hearth', 'stair', 'watch']);
  await fit(page, 'hearth', ['换屋面', '砌炉灶']);
  await fit(page, 'watch', ['装窗', '挂气压计']);
  assert.deepEqual(await state(page), {coins:100, parts:null, works:['roof', 'stove', 'window', 'barometer'], berth:'home', trip:(await state(page)).trip, kits:1, ship:big,
    facts:['rose_swell_hearth', 'rose_swell_light', 'rose_swell_mooring', 'rose_swell_watch']});

  // The old shingles start the first fire, and a fish from the hold goes over it.
  await stand(page, [3.05, -.05]);
  await order(page, 'hearth', '生火');
  await until(page, () => sailQA.CampShore.fire.fire.state !== 'out');
  await order(page, 'hearth', '添柴');
  await page.evaluate(() => { for (let i = 0; i < 4000 && sailQA.CampShore.fire.fire.heat < .5; i++) sailQA.step(.05); });
  await order(page, 'creel', '架上');
  await page.evaluate(() => { for (let i = 0; i < 40000 && sailQA.CampCooking.round && !sailQA.Galley.cooked(sailQA.CampCooking.round) && sailQA.CampCooking.round.faces[0] < 1; i++) sailQA.step(.05); });
  await order(page, 'grill', '翻面');
  await page.evaluate(() => { for (let i = 0; i < 40000 && sailQA.CampCooking.round && !sailQA.Galley.cooked(sailQA.CampCooking.round); i++) sailQA.step(.05); });
  await order(page, 'grill', '趁热吃');
  await page.waitForFunction(() => sailQA.Ledger.state.fishMarket.hold.mackerel.count === 1);

  // A night in the bunk ends at dawn, in the bunk, with the tide of that hour outside.
  const evening = await page.evaluate(() => ({wt:sailQA.S.wt, hour:sailQA.Weather.hour}));
  await stand(page, 'watch');
  await order(page, 'bunk', '躺下');
  await order(page, null, '睡到天亮');
  await until(page, () => sailQA.S.wt > 0 && sailQA.Weather.hour > 5 && sailQA.Weather.hour < 10 && !document.querySelector('#camp-night').open);
  const morning = await page.evaluate(() => ({wt:sailQA.S.wt, hour:sailQA.Weather.hour, indoors:life.indoors, stance:sailQA.CampShore.stance?.id}));
  assert.ok(morning.indoors && morning.stance === 'bunk', JSON.stringify(morning));
  assert.ok(Math.abs((morning.wt - evening.wt)/60 - ((morning.hour - evening.hour + 24)%24)) < .1, JSON.stringify({evening, morning}));
  // By day getting up is the first order, not the second. The label follows on the next step.
  await page.evaluate(() => sailQA.step(.05));
  await order(page, null, '起身');
  await until(page, () => !sailQA.CampShore.seated && !sailQA.CampShore.crossing);

  // The window reads the game's own tide and forecast.
  await page.evaluate(() => { const {Weather} = sailQA; Weather.setOverride(-1); Weather.paused = false; for (let i = 0; i < 1500 && Weather.preview.amount > .02; i++) sailQA.step(.05); });
  await stand(page, 'watch');
  const note = await page.evaluate(() => { for (let i = 0; i < 4; i++) sailQA.step(.05); sailQA.render(); return document.querySelector('#shore-note').innerText; });
  const said = await page.evaluate(() => { const {Tide, Weather} = sailQA; return {level:Math.abs(Tide.turns(1)[0].level).toFixed(1), pressure:Math.round(Weather.cur.pressure)}; });
  for (const words of ['高潮', '低潮', said.level + ' 米', said.pressure + ' 百帕', '3 小时后', '6 小时后', '12 小时后']) assert.ok(note.includes(words), words + ' in ' + note);

  // Out again. The same rain is dull on the roof from inside and open on the turf outside, and a dry day has neither.
  const rain = name => page.evaluate(async name => {
    const {Snd, Weather, OVR, step} = sailQA;
    Weather.setOverride(name ? OVR.findIndex(o => o.name === name) : 0);
    for (let i = 0; i < 240; i++) Weather.update(.5);
    for (let i = 0; i < 40; i++) { step(.05); await new Promise(resolve => setTimeout(resolve, 50)); }
    const heard = layer => layer.source ? layer.gain.value : 0;
    return {roof:heard(Snd.cabinRain), ground:heard(Snd.sandRain), muffled:Snd.exterior.frequency.value < 1500};
  }, name);
  const room = await rain('中雨');
  await stand(page, 'enter');
  await order(page, 'door', '出门');
  await until(page, () => !life.indoors && !life.climb);
  const yard = await rain('中雨'), dry = await rain(null);
  assert.ok(room.roof > .1 && room.muffled && yard.roof < .01 && !yard.muffled && yard.ground > 2*room.ground && dry.roof + dry.ground < .01, JSON.stringify({room, yard, dry}));
  // From the steps the hull can be patched, with the kit from the boat.
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.shipyard[draft.fleet.active].condition = 40; }));
  await page.evaluate(() => { const {CampShore} = sailQA; CampShore.player = CampShore.site.world(...keeper.form.stairs.map(v => v*.985)); });
  await order(page, 'hull', '补船壳');
  await until(page, () => sailQA.Ledger.state.provisions.repairKit === 0 && !sailQA.Provisions.repair);
  assert.ok(await page.evaluate(() => sailQA.Ledger.state.shipyard[sailQA.Ledger.state.fleet.active].condition) > 40);

  // Tied up here with everything mended, this is where she would start again. A reload finds the fire and the wood as they were left.
  await page.locator('#shore-return').click();
  const before = await page.evaluate(() => { sailQA.VoyageSurvival.refresh(); return {berth:sailQA.VoyageSurvival.berth, wood:life.fireside.wood.held}; });
  assert.equal(before.berth, 'rose-swell');
  await reload(page);
  assert.deepEqual(await page.evaluate(() => ({berth:sailQA.Ledger.state.navigation.berth, wood:life.fireside.wood.held, tied:sailQA.Anchorage.point?.moorings === keeper.posts})), {...before, tied:true});

  // Lost at sea afterwards. The captain comes back to the tower with the free Egret, and business stays with the port.
  await page.locator('#anchor-raise').click();
  await page.evaluate(() => { for (let i = 0; i < 200; i++) sailQA.step(.05); });
  await sink(page);
  await page.evaluate(() => { for (let i = 0; i < 80; i++) sailQA.step(.05); });
  assert.match(await page.locator('#wreck-loss').textContent(), /白鹭已经送到塔下/);
  await page.locator('#wreck-return').filter({hasText:'回帆海盆灯塔'}).click();
  await page.waitForFunction(() => !sailQA.Ledger.state.navigation.casualty && !document.querySelector('#wreck-report').open);
  const home = () => page.evaluate(() => { const {Weather, Ledger, Boat} = sailQA; return {off:Math.round(keeper.posts.range(Weather.absX(), Weather.absZ())), ship:Ledger.state.fleet.active, boat:Boat.ship.id,
    origin:Ledger.state.navigation.tradeTrip.origin, berth:Ledger.state.navigation.berth, ground:!!Boat.ground}; });
  const back = await home();
  assert.deepEqual(back, {off:9, ship:'sloop', boat:'sloop', origin:'home', berth:'rose-swell', ground:false});
  // Closed before casting off, it opens at the same place.
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  await choose(page);
  assert.deepEqual(await home(), back);
  await page.locator('#launch').click();
  await page.waitForFunction(() => document.querySelector('#hud').classList.contains('underway'));
  await page.keyboard.down('w');
  const out = await page.evaluate(() => { const {posts} = keeper, {Weather} = sailQA; for (let i = 0; i < 1200; i++) sailQA.step(.05); return {off:posts.range(Weather.absX(), Weather.absZ()), ground:!!sailQA.Boat.ground}; });
  await page.keyboard.up('w');
  assert.ok(out.off > 25 && !out.ground, 'she sails away from the posts: ' + JSON.stringify(out));
  assert.deepEqual((await state(page)).facts.length, 4);
  assert.deepEqual(errors, []);
  console.log('tower hearth: roofed, cooked, slept, watched, patched and come back to');
});
