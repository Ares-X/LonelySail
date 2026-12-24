// Making the Turnsail Basin tower fit to live in (#1493), from the player's side: stores bought over the harbour desk,
// carried as cargo through a reload, a lot lost to the sea, the work ashore broken off once and then finished, and a
// boat tied up between the mended posts. Clock, weather and the long passage are set by the test.
'use strict';

const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {lookAt, order} = require('./shore-hand.cjs');
const {qaGameURL} = require('./qa-build.cjs');
const game = qaGameURL(process.argv[2]);

const ledger = page => page.evaluate(() => {
  const {coins, freight:{cargo}, story} = sailQA.Ledger.state;
  return {coins, parts:cargo?.parts ?? null, lost:cargo?.lost ?? 0, kg:cargo ? sailQA.Freight.manifestKg(cargo) : 0, mended:!!story.facts.rose_swell_mooring};
});
const choose = page => page.evaluate(() => {
  window.life = sailQA.TowerLives.find(({keeper}) => keeper.tower.sea === 'rose-swell'); window.keeper = window.life.keeper;
});
const run = (page, seconds) => page.evaluate(seconds => { for (let t = 0; t < seconds; t += .05) sailQA.step(.05); }, seconds);

// The K key opens the harbour office in port and at sea.
async function office(page) {
  await page.keyboard.press('k');
  await page.locator('[data-office=freight]').click();
}

async function buyMooring(page) {
  await office(page);
  await page.locator('[data-office-key=stores-rose-swell-mooring]').click();
  await page.waitForFunction(() => sailQA.Ledger.state.freight.cargo?.kind === 'tower-stores');
}

// Off the tower with the way taken off her, `out` metres to seaward of the berth.
async function arrive(page, at, heading = 0) {
  await page.evaluate(([at, heading]) => {
    const {returnToVoyage, Boat, Weather, step} = sailQA;
    Weather.setOverride(0); Weather.paused = true;
    const {x, z} = at === 'berth' ? {x:keeper.posts.x + 6*keeper.posts.seaward[0], z:keeper.posts.z + 6*keeper.posts.seaward[1]} : life.mark;
    returnToVoyage({ship:Boat.ship.id, x, z, heading, u:0, v:0, area:0, sheet:.6, autoTrim:true, hour:10, hourTgt:null});
    for (let i = 0; i < 20; i++) step(.05, 0);
  }, [at, heading]);
}

async function ashore(page) {
  await page.locator('#shore-land').click();
  await page.waitForFunction(() => { sailQA.step(.05); return sailQA.CampShore.active && !sailQA.CampShore.crossing; });
}

async function atTheSteps(page) {
  await page.evaluate(() => { const {CampShore} = sailQA; CampShore.player = CampShore.site.world(...keeper.form.sites.mooring.at.map(v => v*.985)); });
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

  // While the tower is dark nobody sells timber for it.
  await office(page);
  assert.equal(await page.locator('[data-office-key^=stores-rose]').count(), 0);
  await page.keyboard.press('Escape');
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.coins = 500; draft.story.facts.rose_swell_light = {at:1, from:['tower:rose-swell']}; }));

  // Bought, then handed back at the price paid.
  await buyMooring(page);
  assert.deepEqual(await ledger(page), {coins:390, parts:['mooring'], lost:0, kg:160, mended:false});
  await page.locator('[data-office-key=stores-return]').click();
  await page.waitForFunction(() => !sailQA.Ledger.state.freight.cargo);
  assert.equal((await ledger(page)).coins, 500);
  await page.locator('[data-office-key=stores-rose-swell-mooring]').click();
  await page.waitForFunction(() => sailQA.Ledger.state.freight.cargo);
  assert.equal(await page.locator('[data-office-key=stores-rose-swell-mooring]').count(), 0, 'one lot is enough');
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(() => { sailQA.step(.05); return Math.abs(sailQA.Boat.loadKg - 160) < 1 || sailQA.Freight.manifestKg(sailQA.Freight.current()) === 160; }));

  // The page closes halfway there. The cargo is still aboard, and still weighs what it did.
  await arrive(page, 'mark');
  await page.evaluate(() => sailQA.VoyageSurvival.checkpoint(true));
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  await choose(page);
  assert.deepEqual(await ledger(page), {coins:390, parts:['mooring'], lost:0, kg:160, mended:false});

  // As with any consignment, the captain takes it up again from the freight page, out here as well as in port.
  await office(page);
  await page.locator('[data-office-key=resume]').click();
  await page.waitForFunction(() => sailQA.Freight.storesFor(keeper.tower).length === 1);
  await page.keyboard.press('Escape');

  // Dropped in the sea it is gone, and nothing is paid back.
  await page.evaluate(() => sailQA.VoyageSurvival.throwOver('cargo', 1));
  await page.evaluate(() => sailQA.Freight.jettison('cargo'));
  await page.waitForFunction(() => !sailQA.Ledger.state.freight.cargo);
  assert.equal((await ledger(page)).coins, 390);

  // Another lot, and this time ashore with it. The posts cannot hold a boat yet: she lies to her anchor.
  await page.evaluate(() => sailQA.Ledger.change(draft => { draft.freight.cargo = {id:'stores-2', owner:sailQA.Freight.owner, kind:'tower-stores', origin:'home', destination:'rose-swell',
    x:0, z:0, elapsed:0, condition:1, lost:0, parts:['mooring']}; }));
  await arrive(page, 'mark');
  await page.locator('#shore-drop').filter({hasText:'抛锚'}).waitFor();
  await page.locator('#shore-drop').click();
  await ashore(page);
  await atTheSteps(page);
  // Half the work, then back to the boat: the lot is still in the hold and the posts are as they were.
  await order(page, 'mooring', '接桩头');
  await page.waitForFunction(() => { sailQA.step(.05); return !life.job && keeper.begun.mooring === 1; });
  assert.deepEqual((await ledger(page)).parts, ['mooring']);
  await page.locator('#shore-return').click();
  assert.deepEqual(await page.evaluate(() => [keeper.begun, keeper.progress('mooring')]), [{}, []]);

  await ashore(page);
  await atTheSteps(page);
  await order(page, 'mooring', '接桩头');
  await page.waitForFunction(() => { sailQA.step(.05); return !life.job; });
  // The last order given twice at once spends one lot.
  await lookAt(page, 'mooring', '铺石阶');
  await page.evaluate(() => { life.startJob('mooring'); life.startJob('mooring'); });
  await page.waitForFunction(() => { sailQA.step(.05); return !life.job; });
  assert.deepEqual(await ledger(page), {coins:390, parts:null, lost:0, kg:0, mended:true});
  assert.equal(await page.evaluate(() => sailQA.Freight.current()), null);
  await page.locator('#shore-return').click();
  await page.evaluate(() => sailQA.Anchorage.raise(true));

  // Tied up between the posts, whichever way she came in.
  for (const heading of [2.55, -.6, 1.0]) {
    await arrive(page, 'berth', heading);
    await page.locator('#shore-drop').filter({hasText:'系到桩上'}).waitFor();
    await page.locator('#shore-drop').click();
    await run(page, 45);
    const tied = await page.evaluate(() => {
      const {Boat, Weather, Anchorage} = sailQA, {along} = keeper.posts;
      return {off:keeper.posts.range(Weather.absX(), Weather.absZ()), line:Math.abs(Math.sin(Boat.heading)*along[0] + Math.cos(Boat.heading)*along[1]), speed:Math.hypot(Boat.u, Boat.v),
        tied:!!Anchorage.point?.moorings};
    });
    assert.ok(tied.tied && tied.off < 3 && tied.line > .9 && tied.speed < .5, 'she lies along the posts: ' + JSON.stringify(tied));
    if (heading !== 1.0) await page.evaluate(() => sailQA.Anchorage.raise(true));
  }

  // The steps bring the captain ashore, and a reload finds the boat still tied.
  await ashore(page);
  const stood = await page.evaluate(() => { const {CampShore, Tide} = sailQA, {player, site} = CampShore, {u, v} = site.local(player.x, player.z);
    return {above:site.ground(u, v) - (Tide?.level ?? 0), out:Math.hypot(u, v)}; });
  assert.ok(stood.above > .2 && stood.out > 180, JSON.stringify(stood));
  await page.locator('#shore-return').click();
  await page.evaluate(() => sailQA.VoyageSurvival.checkpoint(true));
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  await choose(page);
  assert.ok(await page.evaluate(() => sailQA.Anchorage.point?.moorings === keeper.posts), 'still tied after a reload');

  // Cast off: she is poled clear of the posts and is free to sail.
  await page.locator('#anchor-raise').click();
  await run(page, 9);
  const clear = await page.evaluate(() => { const {seaward} = keeper.posts, {Weather, Boat, Anchorage} = sailQA;
    return {out:(Weather.absX() - keeper.posts.x)*seaward[0] + (Weather.absZ() - keeper.posts.z)*seaward[1], ground:Boat.ground, held:!!Anchorage.point}; });
  assert.ok(clear.out > 2.5 && !clear.ground && !clear.held, JSON.stringify(clear));
  assert.deepEqual(errors, []);
  console.log('tower stores: bought, carried, lost, fitted and tied up');
});
