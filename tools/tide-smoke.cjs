// The same narrow channel stops a boat at low water and lets her through at high water. Every berth holds every ship at
// both, the anchor allows for the coming low water, and the chart lists the times.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway} = require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href + '?test&seed=1';

// Runs in the page before each part: the lowest and the highest water of a month, and a move to a place at that moment.
function prepare() {
  const {S, Tide, Boat, Weather, Globe, VoyageSurvival} = sailQA;
  VoyageSurvival.observe = () => {}; Weather.ovr = 0;
  const times = {low: 0, high: 0}, levels = {low: 9, high: -9};
  for (let t = 0; t < 43200; t += 5) {
    S.wt = t;
    if (Tide.level < levels.low) { levels.low = Tide.level; times.low = t; }
    if (Tide.level > levels.high) { levels.high = Tide.level; times.high = t; }
  }
  window.tideQA = {times, levels, put(x, z, time) {
    S.wt = time;
    Boat.x += Globe.dx(x - Weather.absX()); Boat.z += z - Weather.absZ();
    Object.assign(Boat, {y: Tide.level, vy: 0, u: 0, v: 0, yawRate: 0, area: 0, shoal: null, struck: null, ground: 0, stream: [0, 0]});
  }};
}
// Between the two islets at the northwest of the atoll, down the middle of the water.
function channel(tide) {
  const {Boat, Weather, Waves, Globe, Islands, PassagePilot, TouchHelm, UI, FLEET, S, angWrap} = sailQA;
  UI.board(FLEET.find(ship => ship.id === 'sloop'));
  PassagePilot.stop(); PassagePilot.departureHeading = null;
  const middle = [];
  for (let k = 21, x = -294280, reach = 12; k >= -26; k--, reach = 6) {
    const z = 54306 + 3 * k, across = Array.from({length: 4 * reach + 1}, (_, i) => x - reach + i / 2);
    const bed = Math.min(...across.map(q => Islands.chartDepth(q, z))), deep = across.filter(q => Islands.chartDepth(q, z) < bed + .25);
    x = (deep[0] + deep.at(-1)) / 2; middle.push([x, z, bed]);
  }
  const thread = middle.map(([, z], i) => {
    const near = middle.slice(Math.max(0, i - 3), i + 4);
    return [near.reduce((sum, p) => sum + p[0], 0) / near.length, z];
  });
  const sea = Waves.setSea.bind(Waves);
  Waves.setSea = (...a) => { sea(...a); Waves.windAng = Math.PI; Weather.cur.wind = 6; S.gust.k = 1; S.gust.dir = 0; };
  tideQA.put(...thread[0], tideQA.times[tide]);
  Boat.heading = Math.atan2(thread[4][0] - thread[0][0], thread[4][1] - thread[0][1]);
  Boat.area = 1; Boat.u = 2;
  const end = thread.at(-1), through = () => Weather.absZ() <= end[1];
  let seconds = 0;
  for (; seconds < 60 && !through() && !Boat.shoal; seconds += 1 / 20) {
    const z = Weather.absZ(), aim = thread.find(p => p[1] < z - 7) || end;
    TouchHelm.axis = Math.max(-1, Math.min(1, 2.8 * angWrap(Math.atan2(Globe.dx(aim[0] - Weather.absX()), aim[1] - z) - Boat.heading) - 2.4 * Boat.yawRate));
    sailQA.step(1 / 20, 0);
  }
  TouchHelm.axis = null;
  return {grounded: !!Boat.shoal, through: through(), seconds, sill: -Math.max(...middle.map(p => p[2]))};
}
function berths() {
  const {Tide, S, Boat, Waves, Weather, Islands, Anchorage, CampShore, HomeBay, TowerLives, campBeaches, HARBOURS, homeBayBerth, FLEET, UI} = sailQA;
  const {times, levels, put} = tideQA, faults = [], places = [
    ...HARBOURS.map(({id, x, z}) => ({id, x, z, reach: 40})),
    ...TowerLives.map(({site, reach}) => ({id: site.id, ...site.landingWater, reach, ground: site.ground(...Object.values(site.local(site.landing.x, site.landing.z)))})),
    ...campBeaches.map(beach => ({id: beach.id, ...beach.landingWater, reach: 25, ground: beach.ground(...beach.ashore)}))
  ];
  for (const place of places) {
    if (place.ground < levels.high + .2) faults.push(place.id + ' landing under water');
    for (const ship of FLEET) for (const water of [levels.low, levels.high]) {
      let room = 0;
      for (let dx = -place.reach; dx <= place.reach; dx += 6) for (let dz = -place.reach; dz <= place.reach; dz += 6)
        if (Math.hypot(dx, dz) <= place.reach && typeof Anchorage.survey({x: place.x + dx, z: place.z + dz}, ship, ship.capacityKg, null, water) !== 'string') room++;
      if (!room) faults.push([place.id, ship.id, water.toFixed(2)].join(' '));
    }
  }
  const tied = [];
  for (const ship of FLEET) for (const time of [times.low, times.high]) {
    UI.board(ship); put(homeBayBerth.x, homeBayBerth.z, time); sailQA.step(1 / 60, 0);
    if (!HomeBay.canTie()) tied.push(ship.id + ' ' + Tide.level.toFixed(2));
  }
  // Off the pine landing towards the beach: water the sloop can lie in now and not at the next low.
  const sloop = FLEET.find(ship => ship.id === 'sloop'), {landingWater: at, landing: shore} = campBeaches[0];
  UI.board(sloop); S.wt = times.high;
  const answers = Array.from({length: 40}, (_, i) => {
    const point = {x: at.x + (shore.x - at.x) * i / 40, z: at.z + (shore.z - at.z) * i / 40}, survey = Anchorage.survey(point, sloop, 0, null);
    return typeof survey === 'string' ? survey : 'holds';
  });
  // A night at anchor: the hull wakes on the water, wherever the tide has gone.
  put(at.x, at.z, times.high); for (let i = 0; i < 200; i++) sailQA.step(1 / 20, 0);
  Anchorage.point = {x: at.x, z: at.z, ...Anchorage.survey({x: at.x, z: at.z}, sloop, 0, null)};
  const before = Tide.level, afloat = Boat.y - before; Anchorage.syncHolding();
  const holding = document.getElementById('anchor-holding').textContent;
  Anchorage.wake(6.1, 6); const moved = Tide.level - before, rides = Boat.y - Tide.level - afloat;
  Anchorage.point = null;
  const swell = Waves.height(Boat.x, Boat.z) - Tide.level, depth = Islands.shoalDepth(Boat.x, Boat.z) + Islands.chartDepth(Weather.absX(), Weather.absZ());
  return {levels, faults, tied, answers: [...new Set(answers)], holding, moved, rides, swell, depth: depth - Tide.level, hs: Waves.Hs, landed: CampShore.active};
}
function chart() {
  const {UI, Chart, Tide, Weather, S} = sailQA;
  S.wt = tideQA.times.low + 30; Weather.hour = 9.5;
  if (!document.getElementById('chart').open) UI.togglePanel('chart');
  document.getElementById('chart-tides').open = true; Chart.draw();
  const rows = [...document.getElementById('chart-tides-table').rows].map(row => [...row.cells].map(cell => cell.textContent));
  return {title: document.getElementById('chart-tides-title').textContent, now: document.getElementById('chart-tides-now').textContent, rows, turns: Tide.turns(4), hour: Weather.hour};
}

runBrowserSmoke(async browser => {
  const errors = [];
  const open = async (run, value, locale = 'zh-CN') => {
    const page = await (await browser.newContext({viewport: {width: 820, height: 620}, locale})).newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url); await ensureUnderway(page);
    await page.evaluate(prepare);
    return page.evaluate(run, value);
  };
  const [low, high, held, zh, en] = await Promise.all([open(channel, 'low'), open(channel, 'high'), open(berths), open(chart), open(chart, null, 'en-US')]);
  const log = JSON.stringify({low, high, held, zh, en}, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v);
  console.log(log);
  assert.ok(low.sill > 1.2 && low.sill < 1.5 && low.grounded && !low.through, 'low water shuts the channel: ' + log);
  assert.ok(high.through && !high.grounded, 'high water opens it: ' + log);
  assert.deepEqual([held.faults, held.tied], [[], []]);
  assert.ok(held.answers.includes('holds') && held.answers.includes('anchorLowWater'), log);
  assert.match(held.holding, /水深 [\d.]+ 米，低潮 [\d.]+ 米/);
  assert.ok(Math.abs(held.moved) > .5 && Math.abs(held.rides) < .01, 'the hull rides the tide through the night: ' + log);
  assert.ok(Math.abs(held.swell) < held.hs + .2 && Math.abs(held.depth) < .4, 'the sea and its depth stand at the same level: ' + log);
  for (const [text, words] of [[zh, ['低潮', '高潮']], [en, ['Low tide', 'High tide']]]) {
    assert.equal(text.rows.length, 4);
    text.turns.forEach((turn, i) => {
      const hour = (text.hour + turn.hours) % 24, [kind, time, height] = text.rows[i], [h, m] = time.split(':').map(Number);
      assert.equal(kind, words[+turn.high]);
      assert.ok(Math.abs(h + m / 60 - hour) < .02 && height.includes(Math.abs(turn.level).toFixed(1)), time + ' ' + height);
    });
  }
  assert.deepEqual(errors, []);
  console.log('Tide: the shoal channel at low and high water, all berths, the low-water anchorage and the chart’s tide times passed.');
});
