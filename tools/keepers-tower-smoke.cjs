// The Turnsail Basin tower (#1448) from the player's side: a dark tower, supplies bought in port, a repair broken
// off halfway, the lamp lit once, a night at its foot, and a light that still burns after the page is closed.
// Clock, weather and the long passage are set by the test. Everything else goes through the game's own controls.
'use strict';

const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {qaGameURL} = require('./qa-build.cjs');
const game = qaGameURL(process.argv[2]);

const account = page => page.evaluate(() => {
  const {coins, provisions, story} = sailQA.Ledger.state;
  return {coins, oil:provisions.lampOil || 0, glass:provisions.lampGlass || 0, fact:!!story.facts.rose_swell_light};
});
const status = page => page.locator('#tower-status').textContent();

async function buy(page, id) {
  await page.locator('#provision-buy-' + id).click();
  await page.waitForFunction(id => sailQA.Ledger.state.provisions[id] === 1, id);
}

// Out on the chart mark, sails down, at night.
async function anchorOffTheTower(page) {
  await page.evaluate(() => {
    const {TowerLife, returnToVoyage, Boat, Weather, step} = sailQA, {x, z} = TowerLife.mark;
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
  await page.locator('#tower-climb').click();
  await page.waitForFunction(() => sailQA.TowerLife.up && !sailQA.TowerLife.climb);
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

  // In port: both supplies are on the shelf, one of each.
  const start = await account(page);
  await page.keyboard.press('k');
  await page.locator('button[data-office="tackle"]').click();
  await buy(page, 'lampGlass');
  assert.equal(await page.locator('#provision-buy-lampGlass').isDisabled(), true, 'one set is enough');
  assert.equal(await page.evaluate(() => sailQA.Provisions.buy('lampGlass', 'home').catch(error => error.message)), '船上已经有一份了。');
  await page.keyboard.press('Escape');

  // The tower is dark. With the glass alone nothing can be mended.
  await anchorOffTheTower(page);
  const dark = await page.evaluate(() => {
    const {Anchorage, Waves, TowerLife, Sky, keepersTower} = sailQA;
    // The same swell turns a boat away from the open water next to this landing.
    const height = Waves.Hs, {x, z} = TowerLife.mark;
    Waves.Hs = 1.9;
    const refused = [0, 160].map(out => Anchorage.exposed({x:x + .64*out, z:z + .77*out}));
    Waves.Hs = height;
    return {lit:keepersTower.lit, night:Sky.night, note:TowerLife.mark.description, refused};
  });
  assert.equal(dark.lit, false);
  assert.ok(dark.night > .9);
  assert.deepEqual(dark.refused, [false, true]);
  assert.match(dark.note, /^目前未点亮/);
  await ashoreAtTheDoor(page);
  assert.match(await status(page), /值守簿/);
  assert.equal(await page.locator('#tower-rest').isVisible(), false, 'nobody sleeps at the dark tower');
  await climb(page);
  assert.match(await status(page), /^还缺灯塔灯油/);
  assert.equal(await page.locator('#tower-mend').isVisible(), false);

  // The oil comes aboard. Break the work off after two steps: nothing is spent, and it starts over.
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.provisions.lampOil = 1; }));
  const ready = await account(page);
  assert.equal(ready.coins, start.coins - 24);
  for (const label of ['嵌上玻璃', '添灯油']) await page.locator('#tower-mend', {hasText:label}).click();
  assert.equal(await page.evaluate(() => sailQA.keepersTower.glazed), true);
  await page.locator('#shore-return').click();
  assert.deepEqual(await account(page), ready, 'leaving halfway spends nothing');
  assert.equal(await page.evaluate(() => sailQA.keepersTower.glazed), false);

  // Light it, with the last order given four times at once.
  await ashoreAtTheDoor(page);
  await climb(page);
  for (const label of ['嵌上玻璃', '添灯油']) await page.locator('#tower-mend', {hasText:label}).click();
  await page.locator('#tower-mend', {hasText:'点灯'}).waitFor();
  await page.evaluate(() => {
    const {TowerLife} = sailQA;
    document.querySelector('#tower-mend').click();
    TowerLife.lighting = false; // A second page would not know about the first one's order.
    return Promise.all([TowerLife.light(), TowerLife.mend(), TowerLife.light()]);
  });
  await page.waitForFunction(() => sailQA.keepersTower.lit && !sailQA.TowerLife.lighting);
  const lit = await account(page);
  assert.deepEqual([lit.oil, lit.glass, lit.fact, lit.coins], [0, 0, true, ready.coins]);
  assert.match(await status(page), /^火苗稳住了/);
  assert.equal(await page.locator('#tower-mend').isVisible(), false);
  assert.match(await page.evaluate(() => sailQA.TowerLife.mark.description), /^你点亮了它/);

  // A night at its foot.
  await page.locator('#tower-descend').click();
  await page.locator('#tower-rest').click();
  await page.locator('#decision button', {hasText:'休息'}).last().click();
  await page.locator('#camp-skip').click();
  const morning = await page.evaluate(() => ({hour:sailQA.Weather.hour, seated:sailQA.CampShore.seated,
    night:sailQA.keepersTower.night, anchored:!!sailQA.Anchorage.point}));
  assert.ok(Math.abs(morning.hour - 6.1) < .1, 'wakes at dawn, at ' + morning.hour);
  assert.deepEqual([morning.seated, morning.night, morning.anchored], [true, 0, true]);
  await page.locator('#shore-return').click();

  // Close the page and come back through the start page.
  await page.evaluate(() => sailQA.VoyageSurvival.checkpoint(true));
  await page.goto(game + '?seed=154');
  await page.waitForFunction(() => window.sailQA?.rendererReady);
  await Promise.all([page.waitForEvent('load'), page.locator('#free-mode').click()]);
  await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  assert.equal(await page.evaluate(() => sailQA.keepersTower.lit), true, 'the light still burns after reloading');
  assert.deepEqual(errors, []);
  console.log('Keeper’s tower: supplies, a broken-off repair, one lighting, a night ashore and the reload passed.');
});
