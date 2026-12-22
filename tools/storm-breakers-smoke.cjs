'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {waitForGameControls} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');

// The seas that go over in open water, run through the game's own step and frame.
async function check(page) {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(qaGameURL() + '?test&scene=squall-passage&seed=132');
  await waitForGameControls(page);
  const result = await page.evaluate(async () => {
    const {Weather, Waves, StormBreakers, Boat, Cam, S, Globe, shoreBreakers} = sailQA;
    if (!sailQA.rendererReady) throw Error(document.querySelector('#err').textContent);
    const STEP = 1 / 30;
    const weather = name => {
      Weather.init(sailQA.OVR.find(p => p.name === name || p.labelKey === name));
      Weather.paused = true; Weather.hour = 12.7;
      const {wind, swell, chop, ripple} = Weather.cur;
      Waves.setSea(wind, swell, chop, ripple);
      sailQA.warm(2);
      StormBreakers.clear();
    };
    const run = (seconds, each = () => {}) => {
      for (let i = 0; i < seconds / STEP; i++) { sailQA.step(STEP); StormBreakers.update(Boat.x, Boat.z, S.simT); each(); }
    };
    const kept = () => JSON.stringify(StormBreakers.crests.map(crest => [crest.x, crest.z, crest.hx, crest.hz, crest.sections]));
    // How many crests go over in a weather, and how many of them throw a lip.
    const count = name => {
      weather(name);
      const seen = new Set(), lips = new Set();
      run(12, () => { for (const crest of StormBreakers.crests) { seen.add(crest); if (crest.sections.some(s => s?.plunge > .5)) lips.add(crest); } });
      return {crests:seen.size, lips:lips.size};
    };
    const clear = count('无风'), gale = count('freeWeatherStrongWind'), storm = count('风暴');

    // A crest breaks on the top of the drawn sea and runs on with it.
    // The nearest that is well under way and clear of the hull, where they run down.
    const range = crest => Math.hypot(StormBreakers.localX(crest.x) - Boat.x, crest.z - Waves.originZ - Boat.z);
    const under = crest => crest.sections.findIndex(s => s && !s.spent && s.peak > .6 && S.simT - s.born > .8);
    const crest = StormBreakers.crests.filter(crest => under(crest) >= 0 && range(crest) > 60).sort((a, b) => range(a) - range(b))[0];
    const lane = under(crest), section = crest.sections[lane], from = section.at, speed = section.speed;
    const [x, z] = StormBreakers.place(crest, lane, section.at), top = Waves.height(x, z);
    const sides = [-9, 9].map(d => Waves.height(x + crest.hx * d, z + crest.hz * d));
    run(.2);
    const ran = (section.at - from) / .2;

    // Neither the camera nor a shift of the origin starts or ends one.
    const before = kept();
    Cam.yawOff += 1.6; Cam.first = true; Cam.update(0);
    sailQA.render();
    const turned = kept();
    Cam.yawOff -= 1.6; Cam.first = true; Cam.update(0);
    const place = () => StormBreakers.crests.map(crest => [Globe.dx(StormBreakers.localX(crest.x) - Boat.x), crest.z - Waves.originZ - Boat.z]);
    const near = place();
    Waves.originX += 256; Boat.x -= 256; Waves.originZ -= 256; Boat.z += 256;
    StormBreakers.update(Boat.x, Boat.z, S.simT);
    const shifted = place(), rebased = kept();
    Waves.originX -= 256; Boat.x += 256; Waves.originZ += 256; Boat.z -= 256;

    // They show in the frame, and leave the sea and the ship alone.
    const hull = [...Boat.model], height = Waves.height(Boat.x, Boat.z);
    const [cx, cz] = StormBreakers.place(crest, lane, section.at), ex = cx + 24 * crest.hx, ez = cz + 24 * crest.hz;
    Cam.mode = 3; Cam.frameX = Cam.frameY = 0; Cam.dbgFov = 50;
    Cam.dbgPos = [ex, Math.max(2, Waves.height(ex, ez) + 3), ez]; Cam.dbgTgt = [cx, Waves.height(cx, cz), cz];
    Cam.update(0);
    const frame = () => {
      sailQA.render();
      const {canvas} = sailQA, plate = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {willReadFrequently:true});
      plate.drawImage(canvas, 0, 0);
      return plate.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const on = frame(), strips = shoreBreakers.count, draw = shoreBreakers.draw;
    shoreBreakers.draw = () => {};
    const off = frame();
    shoreBreakers.draw = draw;
    let changed = 0;
    for (let i = 0; i < on.length; i += 4) if (Math.max(Math.abs(on[i] - off[i]), Math.abs(on[i + 1] - off[i + 1]), Math.abs(on[i + 2] - off[i + 2])) > 8) changed++;
    return {clear, gale, storm, crest:{top, sides, speed, ran}, turned:turned === before, rebased:rebased === before,
      drift:Math.max(...near.map((p, i) => Math.hypot(p[0] - shifted[i][0], p[1] - shifted[i][1]))),
      strips, changed:changed / (on.length / 4), still:hull.every((v, i) => v === Boat.model[i]) && height === Waves.height(Boat.x, Boat.z), halted:sailQA.runtimeHalted};
  });
  assert.deepEqual(errors, []);
  assert.equal(result.halted, false);
  return result;
}

runBrowserSmoke(async browser => {
  const page = await browser.newPage({viewport:{width:960, height:540}, offline:true});
  try {
    const {clear, gale, storm, crest, ...rest} = await check(page);
    console.log({clear, gale, storm, crest, ...rest});
    assert.equal(clear.crests, 0, 'no sea goes over in a calm');
    assert.equal(gale.lips, 0, 'a gale only spills');
    assert.ok(storm.crests > 2 * gale.crests && storm.lips > 0 && storm.lips < .3 * storm.crests, 'a storm mostly spills, and seldom throws a lip');
    assert.ok(crest.top > Math.max(...crest.sides) + .5, 'a breaker stands on the top of a wave');
    assert.ok(Math.abs(crest.ran / crest.speed - 1) < .35, 'a breaker runs on with its wave');
    assert.ok(rest.turned, 'turning the camera neither starts nor ends a breaker');
    assert.ok(rest.rebased && rest.drift < 1e-6, 'a shift of the origin leaves every breaker where it was');
    assert.ok(rest.strips > 0 && rest.changed > .005, 'the breakers show in the frame');
    assert.ok(rest.still, 'the breakers move neither the sea nor the ship');
  } finally { await page.close(); }
});
