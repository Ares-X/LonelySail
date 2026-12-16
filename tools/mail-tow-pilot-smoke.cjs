// Resume the actual cloud-mirror mailboat tow captured after the seed-203
// meeting aboard 丹霞. From this saved fix both hulls move only by simulation.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {grantFixtureHull,waitForFixtureHull} = require('./fleet-fixture.cjs');
const file = path.resolve(process.argv[2] || qaGamePath());

async function returnTow(page, portId, weather) {
  await page.goto(pathToFileURL(file).href + '?test');
  await grantFixtureHull(page,'junk');
  await page.keyboard.press('b');
  await page.locator('#fleet [data-ship="junk"]').click();
  await waitForFixtureHull(page,'junk');
  await page.evaluate(async () => {
    await sailQA.Ledger.ready;
    const hull = Object.assign(sailQA.MailboatWater.spawn('mirror', 203), {
      x:-276634.3628695147, z:54493.55788070117, heading:.7767353462619028,
      vx:.002913284042012907, vz:-.025665695616168816,
      anchorX:-276634.36287242797, anchorZ:54493.55790636686,
      time:411.5690000000587, lineOut:20, towed:false
    });
    const boat = {x:-276624.15619620925, z:54498.972401128296, heading:-1.8936806731689533,
      area:.3693999999999995, ship:'junk', u:.5357780082576985, v:.12382418605994144,
      sheet:.6243771911328684, autoTrim:true, hour:13.674531973592906, hourTgt:null};
    await sailQA.Ledger.change(draft => {
      draft.offshoreMail.active = {id:'tow-203', owner:'prior-voyage', route:'mirror', stage:'tow',
        line:'long', hull, seed:203, boat, bearings:[], seq:14, rest:true};
    });
  });
  await page.locator('#port-open').click();
  await page.locator('[data-office=mail]').click();
  await page.locator('[data-mail-office=resume]').click();
  await page.waitForFunction(() => sailQA.OffshoreMail.live?.stage === 'tow');
  if (weather) {
    await page.evaluate(name => {
      const index = sailQA.OVR.findIndex(preset => preset.name === name);
      if (index < 0) throw new Error('Missing weather preset ' + name);
      sailQA.Weather.setOverride(index);
    }, weather);
  }
  await page.locator('[data-mail-action=map]').click();
  const name = portId === 'home' ? '起航港' : '灯岬港';
  await page.locator('#places .place').filter({has:page.getByText(name, {exact:true})}).click();
  await page.locator('#passage-start').click();
  const report = await page.evaluate(() => {
    const start=sailQA.S.simT, destination=sailQA.Chart.target, initial=sailQA.courseTo(destination).range;
    let grounded=false, eased=false, lastTack=null, replanned=start;
    // Only the pilot commands the helm and handles the loaded line.
    while (sailQA.S.simT-start<1400 && sailQA.PassagePilot.target && sailQA.OffshoreMail.live.stage==='tow' && !sailQA.OffshoreMail.fix().canLand) {
      sailQA.step(.05,0);
      const {tacking}=sailQA.Chart;
      if (tacking && tacking!==lastTack) replanned=sailQA.S.simT;
      lastTack=tacking;
      grounded ||= sailQA.Boat.ground>0;
      eased ||= sailQA.OffshoreMail.strain>.55 && sailQA.input.spill;
    }
    const trip=sailQA.OffshoreMail.live, lastProgress=sailQA.PassagePilot.towWatch.since;
    return {stalled:sailQA.S.simT-lastProgress, replanned:replanned>lastProgress,
      port:destination.id, radius:destination.radius, stage:trip.stage, elapsed:Math.round(sailQA.S.simT-start), initial,
      range:sailQA.courseTo(destination).range, water:sailQA.Islands.chartDepth(sailQA.Weather.absX(),sailQA.Weather.absZ()),
      towedWater:sailQA.Islands.chartDepth(trip.hull.x,trip.hull.z), pilot:!!sailQA.PassagePilot.target, grounded, eased,
      arrived:sailQA.OffshoreMail.fix().canLand, message:sailQA.byId('toast').textContent};
  });
  assert.equal(report.port, portId);
  assert.equal(report.stage, 'tow', JSON.stringify(report));
  assert.equal(report.grounded, false);
  if (weather==='微风') {
    // The breeze shifts while the loaded hull is stalled. Replotting a turn
    // alone must not restart the three-minute watch.
    assert.ok(report.replanned && report.stalled>=180 && report.stalled<181, JSON.stringify(report));
    assert.match(report.message, /三分钟未能接近下一航标/);
    assert.match(report.message, /[左右]舷受风.*压[左右]舵/);
    assert.ok(report.elapsed < 500, JSON.stringify(report));
  } else {
    assert.ok(report.range<=report.radius, JSON.stringify(report));
    assert.ok(report.arrived, 'Both hulls must reach the berth: '+JSON.stringify(report));
  }
  if (!weather) {
    assert.ok(report.eased, 'The pilot must ease the sail under load without a manual spill input.');
    assert.ok(report.range < report.initial - 200, JSON.stringify(report));
  }
  if (!report.arrived) {
    assert.equal(report.pilot, false, JSON.stringify(report));
    assert.ok(report.water < -4 && report.towedWater < -4, JSON.stringify(report));
    assert.match(report.message, /交还船舵|请接管船舵/);
    // The player can turn the real rudder and still owns the unsettled tow.
    const key=await page.evaluate(()=>sailQA.Boat.rudder>0?'d':'a');
    await page.keyboard.down(key);
    try {
      const rudder=await page.evaluate(()=>{ for(let i=0;i<20;i++) sailQA.step(.05,0); return sailQA.Boat.rudder; });
      assert.ok(key==='a' ? rudder>.12 : rudder<-.12);
    } finally { await page.keyboard.up(key); }
    const result=await page.evaluate(async () => {
      const coins=sailQA.Ledger.state.coins;
      await sailQA.OffshoreMail.act('land').then(()=>{throw Error('Premature settlement');},
        error=>{if(!error.message.includes('泊区')) throw error;});
      await sailQA.OffshoreMail.act('pause'); await sailQA.OffshoreMail.act('resume');
      return [sailQA.OffshoreMail.live.id, sailQA.OffshoreMail.live.stage, sailQA.OffshoreMail.live.line, sailQA.Ledger.state.coins===coins,
        sailQA.Ledger.state.offshoreMail.log.mirror===undefined];
    });
    assert.deepEqual(result, ['tow-203','tow','long',true,true]);
  }
  console.log(name, weather || '自然天气', JSON.stringify(report));
}

(async () => {
  const browser=await launchBrowser();
  try {
    for (const [port, weather] of [['home'], ['cape'], ['home','晴朗'], ['home','微风']]) {
      const page=await browser.newPage({viewport:{width:950,height:680}});
      try { await returnTow(page,port,weather); } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
