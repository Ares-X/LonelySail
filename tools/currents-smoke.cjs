// A furled boat drifts with the current. The same course takes less time down the stream than up it, a held W always
// gains on the land, and the passage pilot points up into a cross-current to stay on the laid track.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway} = require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href + '?test&seed=1';

// The heart of the west-wind channel: a strong, even set to the east and no land near.
function sail(part) {
  const {Boat, Waves, Weather, S, Globe, SeaRegions, PassagePilot, Chart, TouchHelm, VoyageSurvival, currentAt, angWrap} = sailQA;
  // This sea's own weather would throw the skipper overboard within the minute.
  VoyageSurvival.observe = () => {};
  const sea = SeaRegions.places.find(place => place.id === 'roaring-westerlies');
  let wind = 0, from = 0;
  Waves.setSea = () => { Waves.windAng = from; Weather.cur.wind = wind; S.gust.k = 1; S.gust.dir = 0; };
  const calm = () => { Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0); Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0; Waves.setSea(); };
  const [vx, vz] = currentAt(sea.x, sea.z), rate = Math.hypot(vx, vz), down = Math.atan2(vx, vz);
  const place = (heading, area) => {
    PassagePilot.stop(); PassagePilot.departureHeading = null;
    Object.assign(Boat, {heading, u: 0, v: 0, yawRate: 0, area, autoTrim: true, stream: [0, 0], rudder: 0});
    Boat.x += Globe.dx(sea.x - Weather.absX()); Boat.z += sea.z - Weather.absZ();
    calm();
  };
  // Made good along and across a direction, per second.
  const run = (seconds, course, each) => {
    const x = Weather.absX(), z = Weather.absZ();
    for (let i = 0; i < seconds * 20; i++) { calm(); each?.(); sailQA.step(1 / 20, 0); }
    const dx = Globe.dx(Weather.absX() - x), dz = Weather.absZ() - z;
    return [(dx * Math.sin(course) + dz * Math.cos(course)) / seconds, (dx * Math.cos(course) - dz * Math.sin(course)) / seconds];
  };
  const hold = course => () => { TouchHelm.axis = Math.max(-1, Math.min(1, 2.8 * angWrap(course - Boat.heading) - 2.4 * Boat.yawRate)); };
  const made = (course, blow, area = 1) => {
    wind = blow; from = down + Math.PI / 2;
    place(course, area); run(25, course, hold(course));
    const out = run(40, course, hold(course)); TouchHelm.axis = null; return out;
  };
  const result = {rate};
  if (part === 'hand') {
    wind = 0; from = down; place(down + .6, 0); run(40, down);
    result.adrift = run(40, down);
    result.with = made(down, 7); result.against = made(down + Math.PI, 7); result.across = made(down + Math.PI / 2, 7);
    // Dead to windward and against the stream, on the hands' sweeps alone.
    wind = 7; from = down; place(down + Math.PI, 1); run(25, down + Math.PI, hold(down + Math.PI));
    result.worst = run(40, down + Math.PI, hold(down + Math.PI)); TouchHelm.axis = null;
    return result;
  }
  // A passage straight across the stream.
  wind = 7; from = down + Math.PI / 2; place(down + Math.PI / 2, 1);
  const x = Math.round(Weather.absX() + 3000 * Math.cos(down)), z = Math.round(Weather.absZ() - 3000 * Math.sin(down));
  if (!Chart.markSharedWaypoint(x, z)) throw Error('no mark');
  PassagePilot.start();
  if (!PassagePilot.target) throw Error('the pilot did not take the helm: ' + JSON.stringify([Chart.pilotage().mode, document.getElementById('toast')?.textContent]));
  run(40, 0);
  result.pilot = run(90, down + Math.PI / 2); result.piloting = !!PassagePilot.target;
  result.crab = angWrap(Boat.heading - (down + Math.PI / 2));
  return result;
}

runBrowserSmoke(async browser => {
  const errors = [];
  const parts = await Promise.all(['hand', 'pilot'].map(async part => {
    const page = await (await browser.newContext({viewport: {width: 820, height: 520}})).newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await ensureUnderway(page);
    return page.evaluate(sail, part).catch(error => ({error: error.message.slice(0, 300)}));
  }));
  const r = Object.assign({}, ...parts), log = JSON.stringify(r, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v);
  console.log(log);
  assert.ok(!r.error && r.rate > .6, log);
  assert.ok(r.adrift[0] > .75 * r.rate && r.adrift[0] < r.rate && Math.abs(r.adrift[1]) < .15, 'a furled boat goes with the water: ' + log);
  assert.ok(Math.abs(r.with[0] - r.against[0] - 2 * r.rate) < .35, 'down the stream against up it: ' + log);
  assert.ok(r.against[0] > .5 && r.worst[0] > .25, 'a held W gains on the land: ' + log);
  assert.ok(Math.abs(r.across[1]) > .5 * r.rate, 'a cross-current sets her off the course: ' + log);
  assert.ok(r.piloting && Math.abs(r.pilot[1] / r.pilot[0]) < .04 && Math.abs(r.crab) > .1, 'the pilot stays on the track: ' + log);
  assert.deepEqual(errors, []);
  console.log('Currents: drift, down- and up-stream passages, headway against the stream and the pilot’s allowance passed.');
});
