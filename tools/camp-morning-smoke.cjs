// What a night ashore leaves behind (#1474): a lamp out at sea and its one line in the log, hands that work faster after
// a hot fish and a sleep, and something on the tide line that comes aboard once. Position, clock and catch are set by the
// test; every order is given by hand.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {order, pitchCamp} = require('./shore-hand.cjs');
const {anchorOff, land} = require('./camp-beaches-smoke.cjs');
const {qaGameURL} = require('./qa-build.cjs');

const game = qaGameURL(process.argv[2]), shots = process.env.SMOKE_SHOTS, id = 'palm-cay';
const run = (page, seconds) => page.evaluate(seconds => { for (let t = 0; t < seconds; t += .1) sailQA.step(.1); }, seconds);
// The hour of the day and the voyage's clock together, as sailing there would have brought them.
const clock = (page, hour, dawn) => page.evaluate(([hour, dawn]) => {
  Object.assign(sailQA.Weather, {hour, hourTgt:null}); sailQA.S.wt = 1440 * dawn + 60 * ((hour + 18) % 24);
}, [hour, dawn]);
const kept = page => page.evaluate(() => {
  const {camp, fishMarket:{bait}} = sailQA.Ledger.state;
  return {kept:camp.kept ?? [], combed:camp.combed ?? {}, clams:bait.clam};
});
async function capture(page, name) {
  if (!shots) return;
  await fs.mkdir(shots, {recursive:true});
  await page.evaluate(() => sailQA.render());
  await page.screenshot({path:path.join(shots, name + '.png')});
}
// Bail for two seconds and return how fast the water went down, the ship's own draining included.
const bailing = page => page.evaluate(() => {
  const {VoyageSurvival, Keys, step} = sailQA;
  VoyageSurvival.flood = .5; Keys.KeyO = true;
  for (let i = 0; i < 40; i++) step(.05, 0);
  Keys.KeyO = false;
  const rate = (.5 - VoyageSurvival.flood) / 2;
  VoyageSurvival.flood = 0;
  return rate;
});

runBrowserSmoke(async browser => {
  const page = await browser.newPage({viewport:{width:960, height:600}}), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(game + '?test&scene=pine-camp&seed=154');
  await waitForVoyageFrame(page);
  await page.evaluate(() => sailQA.Ledger.ready);

  // Few nights have anything out at sea, and fewer than half of all mornings bring something in.
  const odds = await page.evaluate(id => {
    const {campBeaches, outAtSea, stranded, Weather} = sailQA, hour = Weather.hour, seen = [], found = [];
    Weather.hour = 7;
    for (const beach of campBeaches) for (let n = 1; n < 400; n++) { seen.push(outAtSea(beach, n)?.kind); found.push(stranded(beach, n, [])); }
    const beach = campBeaches.find(beach => beach.id === id), grown = found.filter(Boolean);
    // A night with a lamp whose morning brings something for the tray.
    let night = 2;
    while (outAtSea(beach, night)?.kind !== 'lamp' || (stranded(beach, night + 1, [])?.kind ?? 'clams') === 'clams') night++;
    Weather.hour = 13;
    const noon = stranded(beach, night + 1, []);
    Weather.hour = hour;
    return {lamp:seen.filter(kind => kind === 'lamp').length / seen.length, glow:seen.filter(kind => kind === 'glow').length / seen.length,
      find:grown.length / found.length, kinds:new Set(grown.map(({kind}) => kind)).size, noon, night, from:outAtSea(beach, night).from};
  }, id);
  assert.ok(odds.lamp > .12 && odds.lamp < .28 && odds.glow > .04 && odds.glow < .14 && odds.find > .3 && odds.find < .5 && odds.kinds === 9, JSON.stringify(odds));
  assert.equal(odds.noon, null, 'The next tide has it by noon');

  await anchorOff(page, id);
  // Anchoring for a test stops the clock, and a sight has to last ten minutes on it.
  await page.evaluate(() => { sailQA.Weather.paused = false; });
  await clock(page, 17.5, odds.night);
  const plain = await bailing(page);
  await land(page);
  await pitchCamp(page);

  // A fish off the fire. A portion put by does nothing yet.
  await page.evaluate(async () => {
    const {Ledger, CampLife, CampCooking} = sailQA;
    await Ledger.change(draft => { draft.fishMarket.hold.mackerel = {count:2, value:16, kg:1.2}; });
    CampLife.wood.stacked = 5; await CampLife.ignite(); CampLife.feed();
    for (let i = 0; i < 80; i++) sailQA.step(.1);
    CampCooking.start('mackerel');
    for (let i = 0; i < 1200 && !sailQA.Galley.cooked(CampCooking.round); i++) { sailQA.step(.1); if (i === 200) CampCooking.turn(); }
  });
  await order(page, 'grill', '趁热吃');
  await page.waitForFunction(() => sailQA.workPace() === 1.25);

  await page.evaluate(() => { const {CampShore} = sailQA; CampShore.player = CampShore.site.world(-1.5, .9); });
  await order(page, 'bench', '坐在木凳上');
  await clock(page, odds.from + 1.4, odds.night);
  await page.evaluate(() => { const {CampShore, nightSea} = sailQA; for (let i = 0; i < 20; i++) sailQA.step(.05); document.getElementById('toast').textContent = ''; CampShore.face(nightSea(), .02); });
  // The log goes by the last frame drawn, and a page under test draws only when told.
  await run(page, 2);
  await page.evaluate(() => sailQA.render());
  await run(page, 24);
  const watched = await page.evaluate(() => ({kind:sailQA.nightSea()?.kind, said:document.getElementById('toast').textContent}));
  assert.deepEqual(watched, {kind:'lamp', said:''}, 'It passes without a word');
  await capture(page, 'camp-lamp');
  await page.evaluate(() => sailQA.VoyageLog.update(true));
  await page.waitForFunction(() => sailQA.Ledger.state.logbook.watch?.page.sight === 'night-lamp');

  await order(page, 'bed', '躺下');
  await run(page, 1);
  await order(page, null, '睡到天亮');
  await page.evaluate(() => { for (let i = 0; i < 160 && document.getElementById('camp-night').open; i++) sailQA.step(.05); });
  // Supper has worn off by dawn and the sleep has not.
  await page.waitForFunction(() => sailQA.Weather.hour < 7 && sailQA.workPace() === 1.25);
  await order(page, null, '起身');

  const find = await page.evaluate(() => {
    const {CampLife, CampShore} = sailQA, {washed, beach} = CampLife;
    CampShore.player = beach.world(washed.u + .5, washed.v + .9);
    return {kind:washed.kind, range:Math.hypot(washed.u, washed.v), ground:beach.ground(washed.u, washed.v)};
  });
  assert.ok(find.range > 9 && find.ground > .6, JSON.stringify(find));
  await run(page, .5);
  await page.evaluate(() => { const {CampLife, CampShore} = sailQA; CampShore.face(CampLife.beach.world(CampLife.washed.u, CampLife.washed.v), -1); });
  // Driftwood lies on the same tide line, so the whole label is asked for.
  await run(page, 1.5);
  await capture(page, 'camp-find');
  await order(page, 'stranded', await page.evaluate(() => sailQA.CampShore.place.things().find(({id}) => id === 'stranded').act[0]));
  await page.waitForFunction(kind => sailQA.Ledger.state.camp.kept?.includes(kind), find.kind);
  const aboard = await kept(page);
  assert.deepEqual(aboard.kept, [find.kind]);

  await page.locator('#shore-return').click();
  await run(page, 1);
  const rested = await bailing(page);
  assert.ok(rested > plain * 1.15 && rested < plain * 1.3, JSON.stringify({plain, rested}));

  // Closed and opened again the same morning: it is aboard, and the beach is empty.
  await page.evaluate(async () => { sailQA.Anchorage.save(); await sailQA.Ledger.settled?.(); });
  await page.reload();
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => !!sailQA.Anchorage.point, null, {polling:100});
  await page.evaluate(() => { sailQA.Weather.setOverride(0); for (let i = 0; i < 20; i++) sailQA.step(.05, 0); });
  assert.equal(await page.evaluate(() => sailQA.workPace()), 1.25);
  await land(page);
  assert.equal(await page.evaluate(() => sailQA.CampLife.washed), null, 'One morning, one find');
  // Two hands reaching at once still take it once.
  const twice = await page.evaluate(async () => {
    const {CampLife, Ledger} = sailQA, {bait} = Ledger.state.fishMarket, clams = bait.clam;
    delete CampLife.washed;
    await Ledger.change(draft => { draft.camp.combed = {}; });
    const find = {id:'stranded', kind:'clams', u:9, v:-6, turn:0};
    CampLife.washed = find; const first = CampLife.pocket();
    CampLife.washed = find; await Promise.all([first, CampLife.pocket()]);
    return Ledger.state.fishMarket.bait.clam - clams;
  });
  assert.equal(twice, 4);

  await page.locator('#shore-return').click();
  await run(page, 1);
  await page.evaluate(() => { sailQA.S.wt += 13 * 60; });
  assert.equal(await page.evaluate(() => sailQA.workPace()), 1, 'By evening it is an ordinary day, and no slower than one');
  assert.deepEqual(errors, []);
});
