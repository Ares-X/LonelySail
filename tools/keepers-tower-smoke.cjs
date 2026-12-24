// The old towers (#1448, #207) from the player's side. The Turnsail Basin one in full: a dark tower, supplies bought
// in port, a repair broken off halfway, the lamp lit once, a night at its foot, and a light that still burns after
// the page is closed. The others from the anchorage to the flame, over their own ground and with their own work.
// Clock, weather and the long passage are set by the test. Everything else goes through the game's own controls.
'use strict';

const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {lookAt, order} = require('./shore-hand.cjs');
const {qaGameURL} = require('./qa-build.cjs');
const game = qaGameURL(process.argv[2]);

const account = page => page.evaluate(() => {
  const {coins, provisions, story} = sailQA.Ledger.state;
  return {coins, oil:provisions.lampOil || 0, glass:provisions.lampGlass || 0, fact:!!story.facts.rose_swell_light};
});
// Which tower the page helpers below speak of.
const choose = (page, sea) => page.evaluate(sea => {
  window.life = sailQA.TowerLives.find(({keeper}) => keeper.tower.sea === sea); window.keeper = window.life.keeper;
}, sea);
const status = page => page.locator('#shore-note').textContent();

async function buy(page, id) {
  await page.locator('#provision-buy-' + id).click();
  await page.waitForFunction(id => sailQA.Ledger.state.provisions[id] === 1, id);
}

// Out at the anchorage, sails down, at night.
async function anchorOffTheTower(page) {
  await page.evaluate(() => {
    const {returnToVoyage, Boat, Weather, step} = sailQA, {x, z} = life.mark;
    Weather.setOverride(0); Weather.paused = true;
    returnToVoyage({ship:Boat.ship.id, x, z, heading:0, u:0, v:0, area:0, sheet:.6, autoTrim:true, hour:21, hourTgt:null});
    for (let i = 0; i < 40; i++) step(.05, 0);
  });
  await page.locator('#shore-drop').click();
}

async function ashoreAtTheDoor(page) {
  await page.locator('#shore-land').click();
  await page.waitForFunction(() => sailQA.CampShore.active && !sailQA.CampShore.crossing);
  assert.equal(await page.evaluate(() => sailQA.CampShore.site.id), 'rose-swell-tower');
  const at = () => page.evaluate(() => {
    const {player, site} = sailQA.CampShore, {u, v} = site.local(player.x, player.z);
    return {u, v, away:Math.hypot(u, v)};
  });
  const {away} = await at();
  await page.keyboard.down('w');
  await page.waitForFunction(limit => {
    const {player, site} = sailQA.CampShore, {u, v} = site.local(player.x, player.z);
    return Math.hypot(u, v) < limit;
  }, away - 1.5);
  await page.keyboard.up('w');
  // Skip the rest of the walk, then try to push through the wall beside the door.
  await page.evaluate(() => {
    const c = sailQA.CampShore;
    c.player = c.site.world(8.2, -.6); c.face(c.site.world(0, -.6), -.05);
  });
  const from = await page.evaluate(() => sailQA.S.simT);
  await page.keyboard.down('w');
  await page.waitForFunction(from => sailQA.S.simT > from + 1.6, from);
  await page.keyboard.up('w');
  const stopped = await at();
  assert.ok(stopped.u > 5.7 && stopped.u < 6.6, 'the lodge wall stops the captain, at ' + stopped.u);
}

async function climb(page) {
  await order(page, 'door', '上塔');
  await page.waitForFunction(() => life.up && !life.climb);
}

// Each of the other towers: its work in order, and what it costs.
const towers = [
  ['star-tide', ['清掉鸟窝', '添灯油', '点灯'], ['lampOil']],
  ['lantern-gyre', ['修遮光板', '添灯油', '点灯'], ['repairKit', 'lampOil']],
  ['verdant-atoll', ['割开藤蔓', '换廊板', '添灯油', '点灯'], ['repairKit', 'lampOil']],
  ['flying-fish', ['刮净灯窗', '嵌上玻璃', '添灯油', '点灯'], ['lampGlass', 'lampOil']],
  ['squall-passage', ['补棚顶', '嵌上玻璃', '添灯油', '点灯'], ['repairKit', 'lampGlass', 'lampOil']],
  ['polar-drift', ['生火化冰', '添灯油', '点灯'], ['firestarter', 'lampOil']]
];

async function relight(page, sea, work, spent) {
  await choose(page, sea);
  await page.evaluate(spent => sailQA.Ledger.change(draft => { for (const id of spent) draft.provisions[id] = 2; }), spent);
  await anchorOffTheTower(page);
  await page.locator('#shore-land').click();
  await page.waitForFunction(() => sailQA.CampShore.active && !sailQA.CampShore.crossing);
  assert.equal(await page.evaluate(() => sailQA.CampShore.site.id), sea + '-tower');
  // The whole way up on foot, with the clock hurried along.
  await page.keyboard.down('w');
  const reached = await page.evaluate(() => {
    const {CampShore, step} = sailQA;
    for (let i = 0; i < 4000 && !life.atDoor(); i++) { CampShore.face(CampShore.site.world(...keeper.form.door), -.05); step(.05); }
    return life.atDoor();
  });
  await page.keyboard.up('w');
  assert.ok(reached, sea + ': the captain can walk from the beach to the door');
  assert.match(await status(page), /值守簿/);
  await climb(page);
  for (const label of work) await order(page, 'lamp', label);
  await page.waitForFunction(() => keeper.lit && !life.lighting);
  assert.deepEqual(await page.evaluate(spent => spent.map(id => sailQA.Ledger.state.provisions[id]), spent), spent.map(() => 1));
  assert.match(await page.evaluate(() => life.mark.description), /^你点亮了它/);
  await page.locator('#shore-return').click();
}

runBrowserSmoke(async browser => {
  const page = await browser.newPage({viewport:{width:1280, height:720}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.setDefaultTimeout(15000);
  await page.goto(game + '?voyage=free&seed=154');
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded);

  await choose(page, 'rose-swell');
  // In port: both supplies are on the shelf, as many as there are dark towers in want of them.
  const start = await account(page);
  await page.keyboard.press('k');
  await page.locator('button[data-office="tackle"]').click();
  await buy(page, 'lampGlass');
  // The other two that want glass are lit for the length of this question.
  assert.equal(await page.locator('#provision-buy-lampGlass').isDisabled(), false, 'three towers want glass');
  await page.evaluate(() => sailQA.Ledger.change(draft => { for (const id of ['flying_fish_light', 'squall_passage_light']) draft.story.facts[id] = {at:1, from:['tower:x']}; }));
  assert.equal(await page.evaluate(() => sailQA.Provisions.buy('lampGlass', 'home').catch(error => error.message)), '船上的已经够用了。');
  await page.evaluate(() => sailQA.Ledger.change(draft => { delete draft.story.facts.flying_fish_light; delete draft.story.facts.squall_passage_light; }));
  await page.keyboard.press('Escape');

  // The tower is dark. With the glass alone nothing can be mended.
  await anchorOffTheTower(page);
  const dark = await page.evaluate(() => {
    const {Anchorage, Waves, Sky} = sailQA;
    // The same swell turns a boat away from the open water next to this landing.
    const height = Waves.Hs, {x, z} = life.mark;
    Waves.Hs = 1.9;
    const refused = [0, 160].map(out => Anchorage.exposed({x:x + .64*out, z:z + .77*out}));
    Waves.Hs = height;
    return {lit:keeper.lit, night:Sky.night, note:life.mark.description, refused};
  });
  assert.equal(dark.lit, false);
  assert.ok(dark.night > .9);
  assert.deepEqual(dark.refused, [false, true]);
  assert.match(dark.note, /^目前未点亮/);
  await ashoreAtTheDoor(page);
  assert.match(await status(page), /值守簿/);
  await order(page, 'bench', '坐在木凳上');
  assert.equal(await page.evaluate(() => sailQA.CampShore.place.otherwise()), null, 'nobody sleeps at the dark tower');
  await page.keyboard.press('Escape');
  await climb(page);
  assert.match(await status(page), /^还缺灯塔灯油/);
  assert.equal(await page.evaluate(() => life.mending()), null);

  // The oil comes aboard. Break the work off after two steps: nothing is spent, and it starts over.
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.provisions.lampOil = 1; }));
  const ready = await account(page);
  assert.equal(ready.coins, start.coins - 24);
  for (const label of ['嵌上玻璃', '添灯油']) await order(page, 'lamp', label);
  assert.deepEqual(await page.evaluate(() => keeper.done), ['glass', 'oil']);
  await page.locator('#shore-return').click();
  assert.deepEqual(await account(page), ready, 'leaving halfway spends nothing');
  assert.deepEqual(await page.evaluate(() => keeper.done), []);

  // Light it, with the last order given four times at once.
  await ashoreAtTheDoor(page);
  await climb(page);
  for (const label of ['嵌上玻璃', '添灯油']) await order(page, 'lamp', label);
  await lookAt(page, 'lamp', '点灯');
  await page.evaluate(() => {
    document.querySelector('#shore-act').click();
    life.lighting = false; // A second page would not know about the first one's order.
    return Promise.all([life.kindle(), life.mend(), life.kindle()]);
  });
  await page.waitForFunction(() => keeper.lit && !life.lighting);
  const lit = await account(page);
  assert.deepEqual([lit.oil, lit.glass, lit.fact, lit.coins], [0, 0, true, ready.coins]);
  await page.locator('#shore-note').filter({hasText:/^火苗稳住了/}).waitFor();
  assert.equal(await page.evaluate(() => life.mending()), null);
  assert.match(await page.evaluate(() => life.mark.description), /^你点亮了它/);

  // A night at its foot.
  await order(page, 'lamp', '下塔');
  await page.waitForFunction(() => !life.up && !life.climb);
  await order(page, 'bench', '坐在木凳上');
  await order(page, null, '在塔下过夜');
  await page.locator('#camp-skip').click();
  const morning = await page.evaluate(() => ({hour:sailQA.Weather.hour, seated:sailQA.CampShore.seated,
    night:keeper.night, anchored:!!sailQA.Anchorage.point}));
  assert.ok(Math.abs(morning.hour - 6.1) < .1, 'wakes at dawn, at ' + morning.hour);
  assert.deepEqual([morning.seated, morning.night, morning.anchored], [true, 0, true]);
  await page.locator('#shore-return').click();

  for (const [sea, work, spent] of towers) await relight(page, sea, work, spent);

  // In the strait a rough sea still leaves a boat in peace behind the old mole, and nowhere else around it.
  await choose(page, 'squall-passage');
  await anchorOffTheTower(page);
  assert.deepEqual(await page.evaluate(() => {
    const {Anchorage, Waves, Weather} = sailQA, {x, z} = life.mark, was = [Waves.Hs, Waves.windAng];
    // Four metres outside, from the west-south-west, as on most days there. The berth already sees its own share of it.
    Object.assign(Waves, {Hs:4.2*Waves.transmission, windAng:-68*Math.PI/180});
    const refused = [[0, 0], [70, -20], [-60, 0]].map(([dx, dz]) => Anchorage.exposed({x:x + dx, z:z + dz}));
    [Waves.Hs, Waves.windAng] = was;
    return refused;
  }), [false, true, true]);
  const before = await page.evaluate(() => sailQA.Ledger.state.provisions);

  // Close the page and come back through the start page.
  await page.evaluate(() => sailQA.VoyageSurvival.checkpoint(true));
  await page.goto(game + '?seed=154');
  await page.waitForFunction(() => window.sailQA?.rendererReady);
  await Promise.all([page.waitForEvent('load'), page.locator('#free-mode').click()]);
  await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  assert.ok(await page.evaluate(() => sailQA.keepersTowers.every(keeper => keeper.lit)), 'the lights still burn after reloading');
  assert.deepEqual(await page.evaluate(() => sailQA.Ledger.state.provisions), before);
  assert.deepEqual(errors, []);
  console.log(`Old towers: supplies, a broken-off repair, one lighting, a night ashore, ${towers.length} more towers and the reload passed.`);
});
