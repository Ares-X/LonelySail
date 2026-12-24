// The beaches a captain can camp on besides Wind-Pine Isle (#1474), from the player's side: anchor, land, choose the
// ground for the canvas, gather wood, light a fire, sit by it after dark, sleep, take the canvas down and leave the
// stones. One camp is reloaded halfway. Position, clock and weather are set by the test; every order is given by hand.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {order, offered, pitchCamp} = require('./shore-hand.cjs');
const {qaGameURL} = require('./qa-build.cjs');

const game = qaGameURL(process.argv[2]), shots = process.env.SMOKE_SHOTS;
const camp = page => page.evaluate(() => {
  const {CampLife, Ledger, Anchorage} = sailQA;
  return {pitched:CampLife.pitched, hearth:CampLife.hearth, up:CampLife.up, wood:CampLife.wood?.held, fire:CampLife.current?.fire.state,
    fuel:CampLife.fire?.checkpoint().fuel, hearths:Object.keys(Ledger.state.camp?.hearths ?? {}), anchored:!!Anchorage.point};
});
const run = (page, seconds) => page.evaluate(seconds => { for (let t = 0; t < seconds; t += .1) sailQA.step(.1); }, seconds);
async function capture(page, name) {
  if (!shots) return;
  await fs.mkdir(shots, {recursive:true});
  await page.evaluate(() => sailQA.render());
  await page.screenshot({path:path.join(shots, name + '.png')});
}

// Off the beach with the sails down, on a fair evening.
async function anchorOff(page, id) {
  await page.evaluate(id => {
    const {returnToVoyage, campBeaches, Boat, Weather, Anchorage, step} = sailQA, beach = campBeaches.find(beach => beach.id === id);
    const {landingWater:{x, z}, axes:[, , vx, vz]} = beach, bow = Anchorage.bow;
    Weather.setOverride(0); Weather.paused = true;
    returnToVoyage({ship:Boat.ship.id, x:x - vx * bow, z:z - vz * bow, heading:Math.atan2(vx, vz), u:0, v:0, area:0, sheet:.6, autoTrim:true, hour:17, hourTgt:null});
    for (let i = 0; i < 40; i++) step(.05, 0);
  }, id);
  await page.locator('#shore-drop').click();
  assert.equal((await camp(page)).anchored, true, id + ': ' + await page.locator('#toast').textContent());
}

async function land(page) {
  await page.locator('#shore-land').click();
  await page.waitForFunction(() => { sailQA.step(.05); return sailQA.CampShore.active && !sailQA.CampShore.crossing; });
}

// Walk up to a piece the way the keys would, without crossing the whole beach on foot.
async function gather(page, count) {
  for (let i = 0; i < count; i++) {
    const id = await page.evaluate(() => {
      const {CampLife, CampShore} = sailQA, {site} = CampShore, piece = CampLife.wood.lying.find(({kind}) => kind === 'drift'), at = site.from(piece);
      CampShore.player = site.world(at.u, at.v + 1);
      return piece.id;
    });
    await order(page, id, '捡起漂木');
  }
}

async function evening(page, id, name) {
  await anchorOff(page, id);
  await land(page);
  // At the edge of the water there is a reason in place of an order.
  await page.evaluate(() => {
    const {CampShore, CampLife} = sailQA, {beach} = CampLife;
    let v = 0; while (beach.ground(0, v) > .75) v -= .2;
    CampShore.player = beach.world(0, v); CampShore.face(beach.world(6, v), -.2);
  });
  assert.equal(await offered(page, null, '离水太近'), false);
  await pitchCamp(page);
  await gather(page, 3);
  await page.evaluate(() => { const {CampShore} = sailQA; CampShore.player = CampShore.site.world(1.3, -.8); });
  await order(page, 'hearth', '生火');
  await order(page, 'hearth', '添柴');
  await page.evaluate(() => sailQA.Weather.jumpHour(22));
  await run(page, 12);
  await page.evaluate(() => { const {CampShore} = sailQA; CampShore.player = CampShore.site.world(-1.5, .9); });
  await order(page, 'bench', '坐在木凳上');
  await run(page, 2);
  const lit = await camp(page);
  assert.ok(lit.fire === 'burning' && lit.wood === 2 && lit.hearths.includes(id), JSON.stringify(lit));
  await capture(page, name + '-night');
  return lit;
}

async function morning(page, id, name) {
  // The blankets are within reach of the bench.
  await order(page, 'bed', '躺下');
  await run(page, 1);
  await order(page, null, '睡到天亮');
  await page.evaluate(() => { for (let i = 0; i < 160 && document.getElementById('camp-night').open; i++) sailQA.step(.05); });
  const hour = await page.evaluate(() => sailQA.Weather.hour);
  assert.ok(hour > 5.5 && hour < 7, 'Woke at ' + hour);
  await order(page, null, '起身');
  await capture(page, name + '-morning');
  // The lines are let go at the post by the fire.
  await page.evaluate(() => {
    const {CampShore} = sailQA, post = CampShore.place.things().find(({id}) => id === 'canvas');
    CampShore.player = CampShore.site.world(post.u + .3, post.v - .9);
  });
  await order(page, 'canvas', '收起天幕');
  await run(page, .2);
  const struck = await camp(page);
  assert.ok(!struck.up && struck.hearth && struck.wood === 2, 'The stones and the wood stay: ' + JSON.stringify(struck));
  await capture(page, name + '-left');
  await page.locator('#shore-return').click();
  await run(page, 1);
  await page.locator('#anchor-raise').click();
  assert.equal((await camp(page)).anchored, false);
}

module.exports = {anchorOff, land};
if (require.main === module) runBrowserSmoke(async browser => {
  const page = await browser.newPage({viewport:{width:960, height:600}}), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(game + '?test&scene=pine-camp&seed=154');
  await waitForVoyageFrame(page);
  await page.evaluate(() => sailQA.Ledger.ready);

  for (const [id, name] of [['palm-cay', 'palm'], ['basalt-strand', 'basalt'], ['ice-foot', 'ice']]) {
    await evening(page, id, name);
    await morning(page, id, name);
    console.log('Camped and left:', name);
  }

  // Another beach, and the page closed with the fire burning. The canvas, the wood and the fire are where they were.
  const before = await evening(page, 'mangrove-bay', 'mangrove');
  await page.locator('#shore-return').click();
  await run(page, 1);
  await page.evaluate(async () => { sailQA.Anchorage.save(); await sailQA.Ledger.settled?.(); });
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => !!sailQA.Anchorage.point, null, {polling:100});
  await page.evaluate(() => { sailQA.Weather.setOverride(0); for (let i = 0; i < 20; i++) sailQA.step(.05, 0); });
  await land(page);
  const after = await camp(page);
  assert.deepEqual(after.pitched, before.pitched);
  assert.deepEqual(after.hearths, ['palm-cay', 'basalt-strand', 'ice-foot', 'mangrove-bay']);
  assert.ok(after.up && after.fire === 'burning' && after.wood === before.wood && Math.abs(after.fuel - before.fuel) < .1, JSON.stringify({before, after}));
  // Weighing with the canvas still up brings it aboard. The next beach is found without it, with its old stones.
  await page.locator('#shore-return').click();
  await run(page, 1);
  await page.locator('#anchor-raise').click();
  assert.equal((await camp(page)).pitched, null);
  await anchorOff(page, 'palm-cay');
  await land(page);
  const old = await camp(page);
  assert.ok(!old.up && old.hearth, JSON.stringify(old));
  await page.evaluate(() => {
    const {CampShore} = sailQA, {site} = CampShore;
    CampShore.player = site.world(1.5, -1); CampShore.face(site.world(-1, 1.6), -.5);
  });
  await order(page, null, '在这里支天幕');
  assert.deepEqual((await camp(page)).pitched, {id:'palm-cay', ...old.hearth}, 'Beside the old stones it is their fire that is meant');
  assert.deepEqual(errors, []);
});
