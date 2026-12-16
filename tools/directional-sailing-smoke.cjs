/* Run with an installed Playwright and Chrome. An optional HTML path selects the game. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway,grantFixtureHull,waitForFixtureHull,resetFixtureVoyage}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const file = process.argv[2] || qaGamePath();
const url = pathToFileURL(path.resolve(file)).href + '?test&nostart';

async function measure(page, kind, degrees) {
  await resetFixtureVoyage(page);
  await page.goto(url);
  await ensureUnderway(page);
  await grantFixtureHull(page,'black-pearl');
  await page.keyboard.press('b');
  await page.locator('[data-ship="black-pearl"]').click();
  await waitForFixtureHull(page,'black-pearl');
  await page.keyboard.press('a');
  return page.evaluate(({kind, degrees}) => {
    const windTest = kind === 'wind', bearing = degrees * Math.PI / 180;
    const speed = windTest ? 0 : 2.5, dt = 1 / 60;
    const input = {steer: 0, sail: 0, sheet: 0}, gust = {dir: 0, k: 1};
    const weather = {...sailQA.Weather.cur, wind: windTest ? 10 : speed, rain: 0};
    // Hold course and speed in open water. During the tow the sails are furled
    // and the air travels with the boat, isolating the incident wave forces.
    sailQA.Islands.active = [];
    Object.assign(sailQA.Boat, {x: 0, z: 0, y: 0, vy: 0, roll: 0, rv: 0, pitch: 0, pv: 0,
      area: windTest ? 1 : 0, sheet: .8, boom: 0, yard: 0, jib: 0, autoTrim: true, waterShip: null});
    sailQA.Waves.originX = sailQA.Waves.originZ = 0;
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
    sailQA.Waves.surge = null; sailQA.Waves.setBound = 0; sailQA.Waves.Hs = 0; sailQA.Waves.windSeaHeight = 0;
    sailQA.Waves.windAng = windTest ? bearing : 0;
    if (!windTest) {
      // Single 48 m travelling wave in the same spectrum the game normally samples.
      sailQA.Waves.dir[0] = [Math.sin(bearing), Math.cos(bearing)];
      sailQA.Waves.L[0] = 48; sailQA.Waves.k[0] = 2 * Math.PI / 48;
      sailQA.Waves.om[0] = Math.sqrt(9.81 * sailQA.Waves.k[0]); sailQA.Waves.phi0[0] = .61;
      sailQA.Waves.A[0] = 1.36; sailQA.Waves.Q[0] = .62; sailQA.Waves.shape[0] = .09;
      sailQA.Waves.Hs = 2 * Math.SQRT2 * sailQA.Waves.A[0];
    }
    const crossings = [], yaw = [];
    for (let frame = 0; frame < (windTest ? 14 : 55) / dt; frame++) {
      sailQA.Boat.heading = 0; sailQA.Boat.u = speed; sailQA.Boat.v = 0; sailQA.Boat.yawRate = 0;
      const previousPitch = sailQA.Boat.pitch;
      sailQA.Waves.update(frame * dt);
      sailQA.updateBoat(sailQA.Boat, dt, input, weather, gust);
      if (frame * dt <= 10 || windTest) continue;
      if (sailQA.Boat.pitch > 0 && previousPitch <= 0) crossings.push(frame * dt);
      if (frame % 12 === 0) yaw.push(sailQA.Boat.yawRate / dt);
    }
    sailQA.render();
    if (sailQA.runtimeHalted) throw Error('Voyage halted');
    return {
      heel: sailQA.Boat.roll,
      jib: sailQA.Boat.sailLoads.find(p => p.sail.rig === 'jib').billow,
      square: sailQA.Boat.sailLoads.filter(p => p.sail.rig === 'square').map(p => p.billow),
      hz: crossings.length > 1 ? (crossings.length - 1) / (crossings.at(-1) - crossings[0]) : 0,
      yaw
    };
  }, {kind, degrees});
}

async function main() {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({viewport: {width: 820, height: 520}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Wave and wind bearings are propagation directions. Port wind blows towards -X.
    const port = await measure(page, 'wind', -90), starboard = await measure(page, 'wind', 90);
    assert.ok(port.heel * starboard.heel < 0 && Math.abs(port.heel + starboard.heel) < .02, 'opposite wind must reverse heel');
    assert.ok(port.jib * starboard.jib < 0, 'opposite wind must fill the other side of the jib');
    assert.ok(Math.max(...port.square) - Math.min(...port.square) > .001, 'square sails must load independently');

    const head = await measure(page, 'wave', 180), following = await measure(page, 'wave', 0);
    const stillHz = Math.sqrt(9.81 * 2 * Math.PI / 48) / (2 * Math.PI);
    assert.ok(Math.abs(head.hz - (stillHz + 2.5 / 48)) < .01, 'head-sea pitch encounter frequency');
    assert.ok(Math.abs(following.hz - (stillHz - 2.5 / 48)) < .01, 'following-sea pitch encounter frequency');
    const plus = await measure(page, 'wave', 45), minus = await measure(page, 'wave', -45);
    const peak = Math.max(...plus.yaw.map(Math.abs));
    assert.ok(peak > .001 && plus.yaw.every((v, i) => Math.abs(v + minus.yaw[i]) < .05 * peak),
      'mirrored quartering waves must excite opposite yaw at each phase');
    const stern = await page.evaluate(() => {
      // Prescribe the same immersion on both quarters. A bow impact should
      // not paint a stern wave when anchored, backing, or out of the water.
      sailQA.Waves.A.fill(0); sailQA.Boat.waterFlow.fill(0); sailQA.bowHead.fill(.35);
      sailQA.Boat.model = sailQA.M4.ident(); sailQA.Boat.model[13] = -sailQA.Boat.ship.depth; sailQA.Boat.v = 0;
      function pressure(speed, yaw = 0, wet = true) {
        sailQA.Boat.u = speed; sailQA.Boat.yawRate = yaw; sailQA.Boat.waterborne = wet;
        sailQA.Trail.update(0, sailQA.S.simT); sailQA.render();
        return [...sailQA.Trail.sternHead];
      }
      // Record a knot, advance the live stern, then freeze it on the next knot.
      const trail=sailQA.Trail, boat=sailQA.Boat;
      trail.reset();
      boat.waterborne=true; boat.u=2; boat.yawRate=0;
      const sample=(t,z)=>{
        boat.model[14]=z;
        trail.update(0,sailQA.S.simT+t);
        return Array.from({length:trail.n},(_,i)=>trail.u[4*i+2]);
      };
      const ages=[sample(0,0),sample(.5,1),sample(.75,1.5),sample(1,2)];
      boat.u=0;
      ages.push(sample(1.25,2),sample(19,2));
      // Test the upload after trail simulation has produced the live head and history.
      const ship=boat.ship;
      const point=(x,t,axis=128,z=0)=>({x,z,t,s:1,flow:axis | 128<<8 | 84<<16 | 99<<24});
      const packed=(hullOffset,head,latest,older)=>{
        trail.reset();
        boat.ship={...ship,hullOffset};
        boat.waterborne=false;
        trail.head=head;
        trail.pts=[latest,older];
        trail.update(0,head.t);
        return {points:Array.from({length:trail.n},(_,i)=>Math.round(trail.u[4*i]*1000)),
          history:trail.pts.map(knot=>knot.x)};
      };
      const folded=packed(0,point(.004,3),point(0,2.996),point(-.35,2.54));
      const long=packed(0,point(.00801,3),point(0,2.996),point(-.35,2.54));
      const twin=packed(.6,point(.007,3,129),point(0,2.996),point(-.35,2.54));
      const twinShort=packed(.6,point(.004,3),point(0,2.996),point(-.35,2.54));
      const twinSuccessor=packed(.6,point(.004,3),point(0,2.996),point(.067,2.54,136,.003));
      const broken=packed(0,point(.004,3),point(0,2.996),point(-.35,1.898));
      boat.ship=ship;
      trail.reset();
      return {ages,folded,long,twin,twinShort,twinSuccessor,broken,ahead:pressure(3), port:pressure(3,.25), starboard:pressure(3,-.25),
        stopped:pressure(0), backing:pressure(-2), dry:pressure(3,0,false)};
    });
    assert.deepEqual(stern.ages,[[0],[0,.5],[0,.25,.75],[0,.5,1],[.25,.75,1.25],[]]);
    assert.deepEqual(stern.folded,{points:[4,-350],history:[0,-.35]});
    assert.deepEqual(stern.long.points,[8,0,-350]);
    assert.deepEqual(stern.twin.points,[7,0,-350],'fold only if both sterns have a short segment');
    assert.deepEqual(stern.twinShort.points,[4,-350]);
    assert.deepEqual(stern.twinSuccessor.points,[4,0,67],'keep the next segment valid for both sterns');
    assert.deepEqual(stern.broken.points,[4,0,-350],'keep the discontinuity boundary');
    assert.ok(stern.ahead.every(head => head > 0) && stern.port[0] < stern.port[1]);
    assert.deepEqual(stern.port, stern.starboard.slice().reverse(), 'mirrored turns exchange stern loads');
    for (const state of ['stopped','backing','dry']) assert.deepEqual(stern[state], [0,0], state);
    const drops=await page.evaluate(()=>{
      const {Foam,Boat,S,Trail}=sailQA;
      Foam.reset();
      // Separate quarter-metre cells, spanning more than two uniform batches.
      for (let i=0;i<53;i++) Foam.land(Boat.x+i*.3,Boat.z,.125);
      Foam.update(Foam.step,S.simT,Trail.sternHead);
      const frame=Foam.pending[0];
      const count=frame.batches.reduce((sum,batch)=>sum+batch.count,0);
      sailQA.render();
      return {count,pending:Foam.pending.length};
    });
    assert.deepEqual(drops,{count:53,pending:0});
    assert.deepEqual(errors, []);
    console.log('Directional sail loads, heel, pitch encounter frequency and quartering-wave yaw passed.');
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
