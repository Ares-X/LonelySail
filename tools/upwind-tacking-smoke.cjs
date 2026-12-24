// Every hull can recover from lying head to wind and work to windward, steered
// through the ordinary tiller input on a flat sea in a steady breeze. Fore-and-aft
// rigs tack; square rigs wear. The passage pilot then beats toward a mark dead to
// windward in open water, must hold the close-hauled track its laylines are drawn on, and
// changes tack as the hand helm does.
// In the channel west of Star Tide the largest ship must find water to wear in.
// The pilot holds the tack it has laid and re-lays a harbour fairway as the wind turns.
// Every hull driven onto that channel's shoal at speed ploughs nearly to a stop, takes
// one strike, and can bear away and work off again under sail.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {ensureUnderway,grantFixtureHull,waitForFixtureHull,resetFixtureVoyage,openBreezeDeparture}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const file = path.resolve(require.main === module && process.argv[2] || qaGamePath());
const url = pathToFileURL(file).href + '?test';
// A light coaster, a junk, a square-rigged two-master and the largest ship.
const ships = (process.env.SHIPS || 'sloop,junk,corsair,black-pearl').split(',');

async function board(page, ship, gameURL = url) {
  await resetFixtureVoyage(page,gameURL);
  await openBreezeDeparture(page,gameURL);
  if (ship !== 'sloop') {
    await grantFixtureHull(page,ship);
    await page.keyboard.press('b');
    await page.locator('[data-ship="' + ship + '"]').click();
    await waitForFixtureHull(page,ship);
  }
  await page.locator('#launch').click();
  await waitForVoyageFrame(page);
}

function trial(page, byHand = false) {
  return page.evaluate(byHand => {
    const advance = window.helmStep || sailQA.step;
    const {Boat, Waves, Weather, S, TouchHelm, PassagePilot, angWrap} = sailQA;
    const step = dt => {
      advance(dt);
      if (Boat.ground > 0) throw Error(Boat.ship.id + ' grounded during the open-water beat');
    };
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 7; S.gust.k = 1; S.gust.dir = 0; };
    Waves.setSea();
    // Air moves toward windAng, so the bow points into the wind at windAng + π.
    const eye = Math.PI;
    Object.assign(Boat, {heading: eye, u: 0, v: 0, yawRate: 0, area: 1, autoTrim: sailQA.HelmAssist.trim});
    PassagePilot.departureHeading = null;
    const noGo = Boat.ship.squareRig ? .95 : .6, dt = 1 / 60;
    const off = () => Math.abs(angWrap(Boat.heading - eye));
    // Steer for close-hauled on one tack with the passage pilot's tiller rule until the bow is off and the sail draws.
    // Footing: from a standstill bear away to a close reach, pointing up as way gathers.
    const beat = () => noGo + (Boat.ship.squareRig ? .1 : .3) + .4 * Math.max(0, Math.min(1, (1.2 - Boat.u) / .8));
    // A square rig cannot carry its way through the 110° or more between
    // close-hauled courses, so it wears: the bow turns away from the wind, the stern through it.
    let wear = 0;
    let nextAdjustment = 0;
    const helm = target => {
      if (wear && off() > 2.8) wear = 0;
      let error = angWrap(target - Boat.heading);
      if (error * wear < 0) error += 2 * Math.PI * wear;
      const order = Math.max(-1, Math.min(1, 2.8 * error - 2.4 * Boat.yawRate));
      if (!byHand) TouchHelm.axis = order;
      else if (S.simT >= nextAdjustment) {
        TouchHelm.set(-order);
        nextAdjustment = S.simT + .25;
      }
      return error;
    };
    let recovered = null, maxOff = 0, maxU = 0;
    const early = [];
    for (let i = 0; i < 90 * 60 && recovered === null; i++) {
      helm(eye + beat()); step(dt);
      if (i % 180 === 0) early.push([Math.round(angWrap(Boat.heading - eye) * 57.3), +Boat.u.toFixed(2), +Boat.sheet.toFixed(2), +Boat.boom.toFixed(2), +Boat.rudder.toFixed(2)]);
      maxOff = Math.max(maxOff, off()); maxU = Math.max(maxU, Boat.u);
      if (off() > noGo && Boat.u > .3) recovered = i * dt;
    }
    // Close-hauled on each tack, changing tack some six hull lengths off the wind's line.
    const x0 = Weather.absX(), z0 = Weather.absZ();
    let side = Math.sign(angWrap(Boat.heading - eye)) || 1, tacks = 0, turning = 0, longest = 0, stalls = 0;
    const seconds = 360, leg = 6 * Boat.ship.length, trace = [];
    let firstLeg = null;
    for (let i = 0; i < seconds * 60; i++) {
      const cross = Weather.absX() - x0; // heading eye + θ (side > 0) runs toward −x
      if (!turning && -cross * side > leg) {
        if (Boat.ship.squareRig) wear = side;
        firstLeg ??= -(Weather.absZ() - z0) / (i * dt);
        side = -side; turning = 1e-9;
      }
      const target = eye + side * beat();
      const error = helm(target);
      step(dt);
      if (i % 600 === 0) trace.push([Math.round(angWrap(Boat.heading - eye) * 57.3), +Boat.u.toFixed(2), Math.round(cross), +Boat.sheet.toFixed(2), +Boat.awa.toFixed(2)]);
      if (turning) {
        turning += dt;
        if (Math.abs(error) < .2) { tacks++; longest = Math.max(longest, turning); turning = 0; }
        else if (turning > 120) { stalls++; turning = 0; wear = 0; }
      }
    }
    TouchHelm.axis = null;
    const upwind = -(Weather.absZ() - z0); // toward the bow at eye = π
    return {ship: Boat.ship.id, squareRig: !!Boat.ship.squareRig, recovered, maxOff, maxU, tacks, stalls, longest, vmg: upwind / seconds, firstLeg, early, trace, knots: Boat.u * 1.944};
  }, byHand);
}

// A mark three kilometres dead to windward: the first leg is longer than the run,
// so the pilot holds one close-hauled course throughout.
function pilotBeat(page, backing = false) {
  return page.evaluate(backing => {
    const {Boat, Waves, Weather, S, PassagePilot, Chart, angWrap} = sailQA;
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 7; S.gust.k = 1; S.gust.dir = 0; };
    Waves.setSea();
    // The first chart fix reads the hull wind before the first step.
    const eye = Math.PI;
    // Seed 31547, homebound in the square-rigger. The wind backed onto
    // the bow and the ship was already making two knots astern.
    Object.assign(Boat, {heading: eye + (backing ? .18 : 1.3), u: backing ? -1.1 : 1.5,
      v: 0, tw: [0, 7], yawRate: 0, area: 1, autoTrim: true});
    PassagePilot.departureHeading = null;
    const start = [Weather.absX(), Weather.absZ()];
    // The nearer tack takes a backing square-rigger away from this mark.
    const east = backing ? 2000 : 0;
    if (!Chart.markSharedWaypoint(Math.round(start[0]+east), Math.round(start[1] - 3000))) return {error: 'mark'};
    const range=Chart.pilotage().directRange;
    PassagePilot.start();
    if (!PassagePilot.target) return {error: 'pilot'};
    let from;
    for (let i = 0; i < 450 * 30 && PassagePilot.target; i++) {
      sailQA.step(1 / 30);
      if (i === 150 * 30) from = [Weather.absX(), Weather.absZ()];
    }
    const dx = Weather.absX() - from[0], dz = from[1] - Weather.absZ();
    // The chart draws the port layline at this bearing; the wind blows toward atan2(wx, -wz).
    const plan = Chart.pilotage(), wind = Math.atan2(Boat.tw[0], -Boat.tw[1]);
    return {ship: Boat.ship.id, steering: !!PassagePilot.target, mode: plan.mode,
      laylineAngle: Math.abs(angWrap(plan.port * Math.PI / 180 - wind)), track: Math.atan2(Math.abs(dx), dz), vmg: dz / 300, gain: range - plan.directRange};
  }, backing);
}

// A mark 400 m dead to windward, the bow laid on port: the pilot must change tack to
// fetch it. A fore-and-aft rig tacks through the wind, as the hand helm does; wearing
// round sweeps the hull a turning circle downwind, which put it on the cape's shore
// right after casting off and lost a beat its ground at the home fairway (#787).
function pilotTack(page) {
  return page.evaluate(() => {
    const {Boat, Waves, Weather, S, PassagePilot, Chart, angWrap} = sailQA;
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 7; S.gust.k = 1; S.gust.dir = 0; };
    Waves.setSea();
    Object.assign(Boat, {heading: Math.PI + 1.3, u: 1.5, v: 0, tw: [0, 7], yawRate: 0, area: 1, autoTrim: true});
    PassagePilot.departureHeading = null;
    const start = [Weather.absX(), Weather.absZ()];
    if (!Chart.markSharedWaypoint(Math.round(start[0]), Math.round(start[1] - 400))) return {error: 'mark'};
    PassagePilot.start();
    if (!PassagePilot.target) return {error: 'pilot'};
    // Angle of the bow off the eye of the wind, and the side it lies on.
    const offWind = () => angWrap(Boat.heading - Math.atan2(-Boat.tw[0], -Boat.tw[1]));
    const first = Math.sign(offWind());
    let changed = null, widest = 0;
    for (let i = 0; i < 600 * 30 && PassagePilot.target && changed === null; i++) {
      sailQA.step(1 / 30);
      const off = offWind();
      widest = Math.max(widest, Math.abs(off));
      if (Math.sign(off) !== first && Math.abs(off) < 1.6) changed = i / 30;
    }
    return {ship: Boat.ship.id, squareRig: !!Boat.ship.squareRig, steering: !!PassagePilot.target, changed, widest: +widest.toFixed(2)};
  });
}

// A storm on the start screen reefs the sail for the unattended circuit.
// After the wind eases a player-set reef must still survive a new passage.
async function departureReef(page, entry = 'chart') {
  await page.goto(url + '&seed=4');
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  if (entry !== 'chart') {
    await page.locator('#port-open').click();
    await page.locator('[data-office=freight]').click();
    await page.locator('[data-office-key=accept-glass]').click();
    await page.waitForFunction(() => sailQA.underway);
    if (entry === 'manual') {
      await page.keyboard.press('s');
      await page.evaluate(() => sailQA.warm(1));
    }
  }
  const preview = await page.evaluate(() => {
    sailQA.UI.locateOnChart(sailQA.HARBOURS.find(port => port.id === 'cape'));
    return sailQA.Boat.area;
  });
  await page.locator('#passage-start').click();
  const running = await page.evaluate(() => {
    for (let i = 0; i < 180 * 30; i++) sailQA.step(1 / 30, 0);
    return sailQA.Boat.area;
  });
  if (entry === 'manual') {
    console.log(JSON.stringify({entry, preview, running}));
    assert.ok(preview < .4 && running <= preview, 'keep a hand reef set before the first pilot order');
    return;
  }
  await page.keyboard.press('s');
  const {manual, resumed} = await page.evaluate(() => {
    for (let i = 0; i < 30; i++) sailQA.step(1 / 30, 0);
    if (sailQA.PassagePilot.target) throw Error('manual reef did not take the helm');
    const manual = sailQA.Boat.area;
    sailQA.PassagePilot.start();
    for (let i = 0; i < 30; i++) sailQA.step(1 / 30, 0);
    if (!sailQA.PassagePilot.target) throw Error('pilot did not resume');
    return {manual, resumed: sailQA.Boat.area};
  });
  const log = {entry, preview, running, manual, resumed};
  console.log(JSON.stringify(log));
  assert.ok(running > preview && manual < running && resumed <= manual, JSON.stringify(log));
}

// Keep the selected turning point in the same patch of clear water as the boat
// advances. A tiny shift should not move it; an ordered change must start here.
function laidTurn() {
  const {Boat,Chart,Weather,SeaRegions,Globe,radiansPerDegree:r}=window.sailQA;
  const sea=SeaRegions.places.find(sea=>sea.id==='star-tide');
  Boat.x+=sea.x-Weather.absX(); Boat.z+=sea.z-Weather.absZ();
  Boat.tw=[0,3]; Boat.heading=Math.PI+1.3;
  Chart.target={kind:'waypoint',id:'layline-test',name:'Test mark',x:sea.x,z:sea.z-2700,radius:10};
  Chart.passage=Chart.tacking=Chart.firstTack=null;
  const first=Chart.pilotage();
  if (!first.turn) throw Error('No opening beat from the survey point');
  const offsets=[];
  for (let i=1;i<=9;i++) {
    Boat.x-=30*Math.sin(first.aim*r); Boat.z+=30*Math.cos(first.aim*r);
    const wind=i%2*.012;
    Boat.tw=[3*Math.sin(wind),3*Math.cos(wind)];
    const fix=Chart.pilotage();
    offsets.push(Math.hypot(Globe.dx(first.turn.x-fix.turn.x),first.turn.z-fix.turn.z));
  }
  Chart.firstTack=first.tack==='port'?'starboard':'port';
  const opposite=Chart.pilotage();
  // A header wider than the helm's leeway correction must lay the course anew.
  Boat.tw=[3*Math.sin(.32),3*Math.cos(.32)];
  const shifted=Chart.pilotage();
  return {drift:Math.max(...offsets),switched:opposite.tack!==first.tack,
    relaid:shifted.mode==='direct' || !!shifted.turn && Math.hypot(Globe.dx(shifted.turn.x-opposite.turn.x),shifted.turn.z-opposite.turn.z)>1};
}

// The pilot must turn for home without discarding the surveyed second leg.
function roundHarbourBeat() {
  const {Boat,Chart,PassagePilot,Weather,HARBOURS,input,radiansPerDegree:r}=window.sailQA;
  const cape=HARBOURS.find(port=>port.id==='cape'),home=HARBOURS.find(port=>port.id==='home');
  Boat.x+=cape.x-Weather.absX(); Boat.z+=cape.z-Weather.absZ();
  Boat.tw=[10*Math.sin(320*r),10*Math.cos(320*r)];
  Boat.heading=0;Boat.area=1;Boat.u=1;Boat.v=Boat.yawRate=0;
  Chart.target=home;Chart.passage=Chart.tacking=Chart.firstTack=null;Chart.approachFromSea=true;
  const first=Chart.pilotage();
  if (!first.turn || first.end!==home) throw Error('Expected a surveyed two-leg beat out of the cape');
  PassagePilot.start(first);
  // This fixture calls the pilot directly. Clear the course hold's last order first.
  Object.assign(input,{steer:0,sheet:0,sail:0,spill:false});
  // Finish the swing at the pier before moving the fixture to the first tack.
  for(let i=0;PassagePilot.warp && i<360;i++) {
    PassagePilot.steer(1/60);
    Boat.heading+=(input.warpRate??0)/60;
  }
  if(PassagePilot.warp) throw Error('Still moored at the cape');
  const at=first.aim*r;
  Boat.x+=first.turn.x+8*Math.sin(at)-Weather.absX();
  Boat.z+=first.turn.z-8*Math.cos(at)-Weather.absZ();
  Boat.heading=-at;Boat.u=2.9;Boat.v=0;
  Object.assign(input,{steer:0,sheet:0,sail:0,spill:false});PassagePilot.nextFix=0;
  PassagePilot.steer(.02);
  return {active:PassagePilot.target===home,keptEnd:Chart.pilotage().mode==='direct' && Chart.passage?.points[0]===first.end};
}

// At 3 m/s the first turn is still kilometres away. A short gust and a lasting
// 30-degree header favour the same tack, but only the latter warrants a turn.
async function lightAirHeader(page) {
  await page.goto(url + '&scene=star-tide&seed=1');
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.VoyageSurvival.loaded);
  await page.evaluate(() => {
    const {Boat, Waves, Weather, S, PassagePilot, Chart} = sailQA;
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    const start = S.simT;
    Waves.setSea = () => {
      const t = S.simT - start;
      const shift = t >= 30 && t < 38 ? 1 : Math.min(1, Math.max(0, (t - 60) / 30));
      Waves.windAng = shift * Math.PI / 6;
      Weather.cur.wind = 3; S.gust.k = 1; S.gust.dir = 0;
    };
    Waves.setSea();
    Object.assign(Boat, {heading: Math.PI + 1.3, u: 1, v: 0, tw: [0, 3], yawRate: 0, area: 1, autoTrim: true});
    PassagePilot.departureHeading = null;
    Chart.markSharedWaypoint(Math.round(Weather.absX()), Math.round(Weather.absZ() - 3000));
    sailQA.UI.locateOnChart(Chart.target);
  });
  await page.locator('#passage-start').click();
  return page.evaluate(() => {
    const {Boat, Chart, PassagePilot, angWrap} = sailQA;
    const first = Chart.firstTack, turns = [];
    let tack = first;
    for (let i = 0; i < 180 * 30 && PassagePilot.target; i++) {
      sailQA.step(1 / 30, 0);
      if (tack !== Chart.firstTack) {
        turns.push(i / 30);
        tack = Chart.firstTack;
      }
    }
    const plan = Chart.pilotage(), course = -Boat.heading - Math.atan2(Boat.v, Boat.u);
    const vmg = Math.hypot(Boat.u, Boat.v) * Math.cos(angWrap(course - plan.nav.bearing * Math.PI / 180));
    return {first, tack, turns, steering: !!PassagePilot.target, vmg};
  });
}

// Two planning rules that took the pilot home to a windward berth across the bay (#787),
// read straight from the chart's plan with the wind set by hand. Once the bow is laid
// for the mark, a small header must keep it close-hauled on that same tack rather than
// send it back through the wind. A harbour fairway is laid for the breeze it was
// planned in: when the wind turns the last reach into a beat, or the boat is already
// near a quay that now lies to windward, the plan gains an offing gate again.
async function windwardPlanning(page) {
  // The south bank at the departure port now blocks this approach (#855).
  // Keep the same distances, heading and wind changes in open water off the cape.
  await page.evaluate(async () => {
    const cape = sailQA.HARBOURS.find(port => port.id === 'cape');
    await sailQA.VoyageSurvival.relocate({x: cape.x, z: cape.z - 2000, heading: 0});
  });
  await page.waitForFunction(() => {
    const cape = sailQA.HARBOURS.find(port => port.id === 'cape');
    return Math.abs(sailQA.Weather.absZ() - (cape.z - 2000)) < 1;
  });
  return page.evaluate(() => {
    const {Boat, Chart, HARBOURS, Weather, radiansPerDegree} = sailQA, cape = HARBOURS.find(port => port.id === 'cape');
    // A 6 m/s wind from the given chart bearing (radians), as the plan reads it.
    const blowFrom = wind => { Boat.tw = [6 * Math.sin(wind), -6 * Math.cos(wind)]; };
    const x = Weather.absX(), z = Weather.absZ(), toQuay = sailQA.chartLeg(x, z, cape.x, cape.z).bearing * radiansPerDegree;
    Chart.select(cape);
    // The quay abeam: the plan runs straight in. Then the wind backs until it lies dead to windward.
    // The plan's own waypoints; a short tack may add its end to what the chart draws.
    const planned = () => { Chart.pilotage(); return Chart.passage.points.length; };
    blowFrom(toQuay + Math.PI / 2); Chart.passage = null;
    const abeam = planned();
    blowFrom(toQuay);
    const turned = planned();
    // The same windward quay seen from 450 m off, inside the old distance cut-off.
    Chart.passage = null;
    const near = {x: cape.x, z: cape.z - 450};
    const saved = [Boat.x, Boat.z];
    Boat.x += near.x - x; Boat.z += near.z - z;
    const nearPlan = planned();
    [Boat.x, Boat.z] = saved;
    // Lay a mark just outside the port layline, then head the boat by seven degrees, as a long beat does, with the bow still on starboard.
    Chart.passage = null;
    const wind = toQuay;
    blowFrom(wind);
    // A mark dead to windward reads the close-hauled angle the helm will hold.
    Chart.markSharedWaypoint(Math.round(x - 800 * Math.sin(wind)), Math.round(z + 800 * Math.cos(wind)));
    const angle = Chart.pilotage().helmReach, mark = wind + angle + .03;
    Chart.markSharedWaypoint(Math.round(x - 800 * Math.sin(mark)), Math.round(z + 800 * Math.cos(mark)));
    Boat.heading = -(wind + angle);
    const laid = Chart.pilotage().mode;
    Boat.heading = -(wind - angle);
    blowFrom(wind + .13);
    const headed = Chart.pilotage();
    return {abeam, turned, nearPlan, laid, headed: {mode: headed.mode, tack: headed.tack}};
  });
}

// The channel in the basalt chain, where the ocean circuit was handed back short of
// a change of tack: the turning point lay closer to the shoal than the pilot's own
// look-ahead. A light southerly, the hull already standing in toward that shore.
function narrowWater(page) {
  return page.evaluate(() => {
    const {Boat, Waves, Weather, S, PassagePilot, Chart, Islands} = sailQA;
    // #971 moved the chain independently of both sea centres. Keep the
    // original course and target relative to the shoal that tests the turn.
    const {x,z}=Islands.worldLand.find(i=>i.kind==='basalt-chain-3');
    sailQA.returnToVoyage({...sailQA.voyagePosition(), x: x-702, z: z-205, heading: -308 * Math.PI / 180, u: 1.7, v: 0, area: 1, autoTrim: true});
    Islands.timer = 0; Islands.update(0);
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 5; S.gust.k = 1; S.gust.dir = 0; };
    Waves.setSea();
    Waves.stormEncounter = () => null; // A calm sea: no crest takes the helm back.
    PassagePilot.departureHeading = null;
    Boat.tw = [0, 5];
    if (!Chart.markSharedWaypoint(x+4750,z-7600)) throw Error('channel waypoint unavailable');
    PassagePilot.start();
    let seconds = 0, grounded = 0, shallowest = Infinity;
    for (; seconds < 600 && PassagePilot.target; seconds += 1 / 30) {
      sailQA.step(1 / 30);
      if (Boat.ground > 0) grounded++;
      shallowest = Math.min(shallowest, -Islands.chartDepth(Weather.absX(), Weather.absZ()));
    }
    return {steering: !!PassagePilot.target, seconds: Math.round(seconds), grounded, shallowest,
      handedBack: document.querySelector('#toast')?.textContent.trim()};
  });
}

function grounding(page) {
  return page.evaluate(async () => {
    const step = window.helmStep || sailQA.step;
    const {Boat, Waves, Weather, S, Islands, Keys, Shipyard, angWrap} = sailQA, dt = 1 / 60, eye = Math.PI;
    const {x,z}=Islands.worldLand.find(i=>i.kind==='basalt-chain-3');
    sailQA.returnToVoyage({...sailQA.voyagePosition(), x: x-466, z: z-20,
      heading: -308 * Math.PI / 180, u: 1.54, v: 0, area: 1, autoTrim: sailQA.HelmAssist.trim});
    Islands.timer = 0; Islands.update(0);
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0); Waves.surge = null;
    Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 6; S.gust.k = 1; S.gust.dir = 0; };
    Waves.setSea(); Waves.stormEncounter = () => null;
    const strikes = [], strike = Shipyard.strike.bind(Shipyard);
    const before = Shipyard.fit(Boat.ship.id).condition;
    Shipyard.strike = (id, closing) => {
      const applied = strike(id, closing);
      strikes.push(applied);
      return applied;
    };
    let impact = 0;
    for (let t = 0; t < 60 && Boat.ground <= 0; t += dt) { impact = Math.hypot(Boat.u, Boat.v); step(dt); }
    const x0 = Weather.absX(), z0 = Weather.absZ();
    for (let i = 0; i < 60; i++) step(dt);
    const afterOne = Math.hypot(Boat.u, Boat.v);
    for (let i = 60; i < 600; i++) step(dt);
    const settled = Math.hypot(Boat.u, Boat.v), ploughed = Math.hypot(Weather.absX() - x0, Weather.absZ() - z0);
    // Hold the helm toward deeper water. The crew poles her off and the sail draws again.
    const noGo = Boat.ship.squareRig ? .95 : .6, deep = b => -Islands.chartDepth(x0 + 40 * Math.sin(b), z0 + 40 * Math.cos(b));
    const side = deep(eye + Math.PI / 2) > deep(eye - Math.PI / 2) ? 1 : -1, beam = eye + side * Math.PI / 2;
    let off = null;
    for (let t = 0; t < 300 && off === null; t += dt) {
      const lying = angWrap(Boat.heading - eye);
      const turn = Math.abs(lying) < noGo + .2 ? side : Math.sign(angWrap(beam - Boat.heading));
      Keys.KeyA = turn > 0; Keys.KeyD = turn < 0;
      step(dt);
      if (Boat.ground <= 0 && -Islands.chartDepth(Weather.absX(), Weather.absZ()) > Boat.ship.depth + 1 && Boat.u > .3 &&
          Math.hypot(Weather.absX() - x0, Weather.absZ() - z0) > 20) off = t;
    }
    Keys.KeyA = Keys.KeyD = false;
    await Promise.all(strikes);
    return {loss: before - Shipyard.fit(Boat.ship.id).condition, knotsAfter1s: afterOne * 1.944,
      impactKnots: +(impact * 1.944).toFixed(2), knotsAfter10s: +(settled * 1.944).toFixed(2),
      ploughedMetres: +ploughed.toFixed(1), strikes: strikes.length, offAfter: off && +off.toFixed(1)};
  });
}

// A new free voyage leaves the lighter on the way to the pine anchorage.
// The old chart took a shortcut through its narrow bridge after about 9 m.
// A shared coordinate can send the boat out through the very same fairway
// as a named destination. Do not try to turn around alongside the pier.
async function waypointCastOff(page) {
  await page.goto(url + '&voyage=free&seed=1');
  await ensureUnderway(page);
  await page.keyboard.press('g');
  await page.locator('#chart[open]').waitFor();
  const bearing = await page.evaluate(() => {
    const {Chart, PassagePilot} = sailQA;
    Chart.markSharedWaypoint(-275712,54616);
    PassagePilot.sync();
    return Chart.pilotage().aim;
  });
  await page.locator('#passage-start').click();
  const error = await page.evaluate(aim => {
    const {Boat, PassagePilot, angWrap, radiansPerDegree} = sailQA;
    let frames=0;
    while (PassagePilot.warp && frames++<360) {
      const before=Boat.heading;
      sailQA.advanceFrame(1/60);
      if (Math.abs(angWrap(Boat.heading-before))>.025)throw Error('abrupt turn at the pier');
    }
    if (!frames || PassagePilot.warp) throw Error('fairway swing did not complete');
    return Math.abs(angWrap(Boat.heading + aim*radiansPerDegree));
  }, bearing);
  assert.ok(error < .01, 'cast off facing the marked channel');
}

async function headwindCastOff(page) {
  await page.goto(url + '&voyage=free&seed=17');
  await ensureUnderway(page);
  await page.evaluate(()=>sailQA.Freight.start('glass'));
  await page.keyboard.press('g');
  await page.locator('#chart[open]').waitFor();
  await page.evaluate(()=>{
    const {Weather, Waves, Chart, Boat, HARBOURS}=sailQA;
    const cape=HARBOURS.find(p=>p.id==='cape');
    const wind=Math.PI-sailQA.courseTo(cape).bearing*Math.PI/180;
    Weather.windBearing=()=>wind;
    Weather.paused=true;
    Object.assign(Weather.cur,{wind:6,swell:.5,chop:.35,storm:0});
    Weather.compute=()=>Weather.cur;
    Waves.aim(wind); Waves.setSea(6,.5,.35,Weather.cur.ripple);
    Boat.tw=[6*Math.sin(wind),6*Math.cos(wind)];
    Chart.passage=null;
    Chart.pilotage();
  });
  await page.locator('#passage-rate').selectOption('24');
  await page.locator('#passage-start').click();
  const fix=await page.evaluate(()=>{
    const {PassagePilot, S, Boat}=sailQA;
    let grounded=false;
    const start=S.dist;
    for(let i=0;i<720 && PassagePilot.target;i++) {
      sailQA.step(.1,0);
      grounded ||= Boat.ground>0;
    }
    return {continuing:PassagePilot.target?.id==='cape',grounded,metres:S.dist-start};
  });
  assert.ok(fix.continuing && !fix.grounded && fix.metres>60,JSON.stringify(fix));
}

async function pineAnchorage(page) {
  await page.goto(url + '&seed=1');
  await waitForVoyageFrame(page);
  await Promise.all([page.waitForEvent('load'), page.locator('#free-mode').click()]);
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => sailQA.underway && sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
  await page.evaluate(() => {
    for (let i = 0; i < 90; i++) sailQA.step(1 / 30);
  });
  await page.locator('#chart-open').click();
  await page.locator('#chart-waters').click();
  await page.locator('#places button', {hasText: '林边锚地'}).click();
  await page.locator('#passage-start').click();
  const trip = await page.evaluate(() => {
    const {Boat, Chart, DEPARTURE: {x, z}, Globe, PassagePilot, VoyageSurvival} = sailQA;
    const mark = PassagePilot.target;
    Chart.updateRoute();
    const departure = document.querySelector('#route').innerText;
    let grounded = false;
    for (let i = 0; i < 1800 * 30 && PassagePilot.target; i++) {
      sailQA.step(1 / 30, 0);
      grounded ||= Boat.ground > 0;
    }
    return {departure, bridgeClear: Globe.clearLeg(x, z, x + 60, z),
      // A former cut across the island's shoal: the centreline is deep, the flank is not.
      shoalClear: Globe.clearLeg(x + 556.43, z - 187.3, x + 564.4, z - 201.17),
      grounded, phase: VoyageSurvival.phase, mark: mark.id, mode: Chart.pilotage().mode,
      range: sailQA.courseTo(mark).range, radius: mark.radius};
  });
  console.log(JSON.stringify(trip));
  assert.match(trip.departure,/直距 .*约 .*分钟|直距 .*约 .*秒/);
  assert.ok(!trip.bridgeClear && !trip.shoalClear && !trip.grounded && trip.phase === 'aboard');
  assert.ok(trip.mark === 'pine-camp' && trip.mode === 'arrived' && trip.range <= trip.radius);
}

// PILOT_REPLAY=1: replay the eighteen #821 departures without ledger or
// simulation clocks carrying over from a previous crossing.
async function capeDepartures(browser, errors) {
  const times = Array.from({length: 18}, (_, i) => i * 400);
  const results = [];
  async function cross() {
    while (times.length) {
      const wt = times.shift();
      const page = await browser.newPage({viewport: {width: 850, height: 650}});
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url + '&seed=1');
      await waitForVoyageFrame(page);
      await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
      const result = await page.evaluate(wt => {
        const {Boat, Chart, PassagePilot, S, VoyageSurvival, HARBOURS, harbourAt} = sailQA;
        S.wt = wt;
        VoyageSurvival.placeAtPort('cape');
        const home = HARBOURS.find(port => port.id === 'home');
        Chart.select(home);
        let handedBack = null, grounded = false, i = 0;
        const stop = PassagePilot.stop;
        PassagePilot.stop = function(reason) {
          handedBack ??= reason || 'approach';
          return stop.call(this, reason);
        };
        PassagePilot.start();
        for (; i < 3600 * 30 && PassagePilot.target && harbourAt() !== home; i++) {
          sailQA.step(1 / 30, 0);
          grounded ||= Boat.ground > 0;
        }
        return {wt, seconds: Math.round(i / 30), arrived: harbourAt() === home, phase: VoyageSurvival.phase, handedBack, grounded};
      }, wt);
      console.log(JSON.stringify(result));
      results.push(result);
      await page.close();
    }
  }
  await Promise.all([cross(), cross(), cross()]);
  const arrived = results.filter(r => r.arrived).length;
  console.log('Cape departures reaching home in one hour: ' + arrived + '/18');
  assert.ok(arrived > 14 && !results.some(r => r.grounded));
  assert.ok(results.every(r => r.phase === 'aboard'));
  assert.ok(results.every(r => !r.handedBack || (r.wt === 3600 && /来浪/.test(r.handedBack))));
  assert.deepEqual(errors, []);
}

// #742: after checking the seal offshore, a laden Night Crow kept
// wearing back out of the home berth in a southwesterly.
async function shortHarbourBeat(page) {
  await page.goto(url + '&voyage=free&seed=15731');
  await ensureUnderway(page);
  await grantFixtureHull(page,'corsair');
  await page.keyboard.press('b');
  await page.locator('[data-ship="corsair"]').click();
  await waitForFixtureHull(page,'corsair');
  await page.evaluate(async()=>{
    const {Boat,HARBOURS,Weather,Waves,S,Ledger,Freight,VoyageSurvival,radiansPerDegree:r}=sailQA;
    const home=HARBOURS.find(p=>p.id==='home');
    await VoyageSurvival.relocate({x:home.x-197,z:home.z+80,heading:-267*r});
    await Ledger.change(d=>{
      d.freight.cargo={id:'return',kind:'offshore',owner:Freight.owner,origin:'cape',destination:'home',
        condition:1,elapsed:20,station:{x:Weather.absX(),z:Weather.absZ(),depth:null}};
    });
    Boat.u=2; Boat.area=1;
    const wind=-20*r;
    Weather.windBearing=()=>wind;
    Weather.paused=true;
    Object.assign(Weather.cur,{wind:4,swell:.5,chop:.35,storm:0});
    Weather.compute=()=>Weather.cur;
    Waves.aim(wind); Waves.setSea(4,.5,.35,Weather.cur.ripple);
    Waves.setSea=()=>{Waves.windAng=wind; S.gust.k=1; S.gust.dir=0;};
    Boat.tw=[4*Math.sin(wind),4*Math.cos(wind)];
  });
  await page.keyboard.press('g');
  await page.locator('#chart-coasts').click();
  await page.locator('[data-place="home"]').click();
  await page.locator('#passage-start').click();
  const trip=await page.evaluate(()=>{
    const {Boat,Chart,PassagePilot,harbourAt,Freight}=sailQA;
    let grounded=false;
    for (let i=0;i<1200*30 && PassagePilot.target && !harbourAt();i++) {
      sailQA.step(1/30,0);
      grounded ||= Boat.ground>0;
    }
    Chart.updateRoute();
    return {berth:harbourAt()?.id,grounded,load:Freight.cargoKg};
  });
  assert.deepEqual(trip,{berth:'home',grounded:false,load:220});
  await page.keyboard.press('j');
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.completed===1);
}

async function main() {
  const browser = await launchBrowser();
  const errors = [];
  try {
    if (process.env.PILOT_REPLAY === '1') return await capeDepartures(browser, errors);
    const page = await browser.newPage({viewport: {width: 1280, height: 720}});
    page.on('pageerror', e => errors.push(e.message));
    await departureReef(page);
    for (const entry of ['lens', 'manual']) {
      const firstTrip = await browser.newPage();
      firstTrip.on('pageerror', e => errors.push(e.message));
      await departureReef(firstTrip, entry);
      await firstTrip.close();
    }
    const free = await browser.newPage({viewport: {width: 1280, height: 720}});
    free.on('pageerror', e => errors.push(e.message));
    await waypointCastOff(free);
    await pineAnchorage(free);
    await free.close();
    const loaded = await browser.newPage();
    loaded.on('pageerror', e => errors.push(e.message));
    await headwindCastOff(loaded);
    await loaded.close();
    const returning=await browser.newPage();
    returning.on('pageerror',e=>errors.push(e.message));
    await shortHarbourBeat(returning);
    await returning.close();
    const header = await lightAirHeader(page);
    console.log(JSON.stringify(header));
    assert.ok(header.steering && header.first === 'starboard' && header.tack === 'port' &&
      header.turns.length === 1 && header.turns[0] > 72 && // the lasting shift starts at 60 s, then a 12 s watch
      header.turns[0] < 130 && header.vmg > .3,
      'the pilot ignores the gust, then tacks into a lasting lift on the other side: ' + JSON.stringify(header));
    const survey=await browser.newPage();
    try {
      await board(survey,'sloop');
      const result=await survey.evaluate(laidTurn);
      assert.ok(result.drift<.001 && result.switched && result.relaid,JSON.stringify(result));
      assert.deepEqual(await survey.evaluate(roundHarbourBeat),{active:true,keptEnd:true});
    } finally { await survey.close(); }
    const results = [];
    for (const ship of ships) {
      await board(page, ship);
      // Use the same open water for both helms. The home quay now has a
      // south bank that intersects the first manual tack (#855).
      const openWater = async () => {
        await page.goto(url + '&scene=star-tide');
        await waitForVoyageFrame(page);
        await page.waitForFunction(id => sailQA.VoyageSurvival.loaded && sailQA.Boat.ship.id === id, ship);
      };
      await openWater();
      const r = await trial(page);
      console.log(JSON.stringify(r));
      results.push(r);
      assert.equal(r.ship, ship);
      assert.ok(r.recovered !== null && r.recovered < 45, ship + ' falls off from head to wind and fills its sail within 45 s: ' + r.recovered);
      const {early, trace, ...summary} = r;
      assert.ok(r.tacks >= 1, ship + ' changes tack: ' + JSON.stringify(summary));
      assert.ok(r.firstLeg > .2, ship + ' makes ground to windward close-hauled: ' + JSON.stringify(summary));
      // Wearing gives back ground to leeward; only a tacking rig must gain it over the whole run.
      if (!r.squareRig) assert.ok(r.vmg > .2, ship + ' beats to windward: ' + JSON.stringify(summary));
      await openWater();
      const pilot = await pilotBeat(page);
      console.log(JSON.stringify(pilot));
      assert.ok(pilot.steering && pilot.mode === 'tack' && pilot.track < pilot.laylineAngle + .1,
        ship + ' under the passage pilot holds its plotted close-hauled track: ' + JSON.stringify(pilot));
      assert.ok(pilot.vmg > .3, ship + ' gains ground to windward under the pilot: ' + JSON.stringify(pilot));
      await openWater();
      if (r.squareRig) {
        const recovery = await pilotBeat(page, true);
        console.log(JSON.stringify({recovery}));
        assert.ok(recovery.steering && recovery.gain > 0 && recovery.vmg > .3,
          ship + ' regains lost ground after making sternway under full sail: ' + JSON.stringify(recovery));
        await openWater();
      }
      const turn = await pilotTack(page);
      console.log(JSON.stringify(turn));
      assert.ok(turn.steering && turn.changed !== null, ship + ' changes tack under the pilot: ' + JSON.stringify(turn));
      // Close-hauled lies about 1.1 rad off the wind; a wear passes the stern through it (pi).
      assert.ok(turn.squareRig ? turn.widest > 2.6 : turn.widest < 1.6,
        ship + (turn.squareRig ? ' wears' : ' tacks through the wind') + ' under the pilot: ' + JSON.stringify(turn));
      await openWater();
      const shoal = await grounding(page);
      console.log(JSON.stringify(shoal));
      assert.ok(shoal.impactKnots > 4 && shoal.knotsAfter10s < Math.min(1.5, shoal.impactKnots * .15) && shoal.ploughedMetres < 18,
        ship + ' ploughs nearly to a stop on the shoal instead of sliding along it: ' + JSON.stringify(shoal));
      assert.equal(shoal.strikes, 1, ship + ' takes one strike for one grounding: ' + JSON.stringify(shoal));
      assert.ok(shoal.offAfter !== null, ship + ' can bear away and work off the shoal under sail: ' + JSON.stringify(shoal));
      if (ship === 'black-pearl') {
        await openWater();
        const channel = await narrowWater(page);
        console.log(JSON.stringify(channel));
        assert.ok(channel.steering && !channel.grounded, 'the pilot works the channel without handing back the helm: ' + JSON.stringify(channel));
      }
    }
    await page.goto(url);
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
    const planning = await windwardPlanning(page);
    console.log(JSON.stringify(planning));
    assert.deepEqual(planning, {abeam: 1, turned: 2, nearPlan: 2, laid: 'direct', headed: {mode: 'tack', tack: 'port'}},
      'the pilot keeps the tack it laid and re-lays the harbour fairway for the present wind: ' + JSON.stringify(planning));
    assert.deepEqual(errors, []);
    console.log('Every hull recovers from head to wind and works to windward, tacking or wearing, by hand and under the passage pilot, the largest ship through the basalt channel; each ploughs to a stop on its shoal and works off');
  } finally { await browser.close(); }
}

module.exports = {board, trial, grounding, url};
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
