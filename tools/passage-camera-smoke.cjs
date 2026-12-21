// Choose a port on the chart and inspect the rendered follow camera through turns and takeover.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {ensureUnderway,grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const url = qaGameURL(process.argv[2]);

async function check(page, ship, rate, touch, scene) {
  await page.goto(url+'?test'+(scene?'&practice&scene='+scene:''));
  await grantFixtureHull(page,ship);
  const press = locator => touch ? locator.tap() : locator.click();
  await press(page.locator('#deck-tools-toggle'));
  await press(page.locator('#fleet-open'));
  await press(page.locator('[data-ship="'+ship+'"]'));
  await waitForFixtureHull(page,ship);
  await ensureUnderway(page,touch);
  if (touch) await page.keyboard.press('c'); // enter the chart with the distant view selected
  const camera = () => page.evaluate(() => [sailQA.Cam.mode, sailQA.Cam.yawOff, sailQA.Cam.pitch]);
  const previous = await camera();
  await press(page.locator('#chart-open'));
  await press(page.locator('#chart-coasts'));
  await press(page.getByRole('button',{name:/灯岬港/}));
  await page.locator('#passage-rate').selectOption(String(rate));
  await press(page.locator('#passage-start'));
  const waitForApproach=ship==='black-pearl';
  const result = await page.evaluate(waitForApproach => {
    const h = sailQA.Boat.heading, x = sailQA.Boat.x, z = sailQA.Boat.z, rates = new Set();
    let maxAngle=0, maxOffset=0;
    // The first 360 frames cover only departure. Keep checking the hull
    // projection until the pilot actually slows on the approach.
    const frames=waitForApproach ? 12000 : 360;
    // Only the mooring turn orbits the hull. Keep the full sailing sample
    // and reject a stalled turn instead of counting it as passage time.
    const turn=sailQA.PassagePilot.warp;
    for(let i=0;sailQA.PassagePilot.warp;i++){
      if(i>Math.ceil(turn.duration*240)) throw Error('Mooring turn stalled');
      sailQA.advanceFrame(1/240);
    }
    for (let i=0;i<frames;i++) {
      sailQA.advanceFrame(1/240);
      const view = Math.atan2(sailQA.Cam.dir[0],sailQA.Cam.dir[2]);
      maxAngle = Math.max(maxAngle,Math.abs(sailQA.angWrap(view-sailQA.Boat.heading)));
      // Check the projected ends of the hull, including any lens shift.
      for (const station of [-.45,.45]) {
        const [x,y,z] = sailQA.M4.xform(sailQA.Boat.model,[0,0,station*sailQA.Boat.ship.length]), m = sailQA.Cam.vp;
        const clipX = x*m[0]+y*m[4]+z*m[8]+m[12], w = x*m[3]+y*m[7]+z*m[11]+m[15];
        maxOffset = Math.max(maxOffset,Math.abs(clipX/w));
      }
      if (!sailQA.PassagePilot.target) throw Error('Lost the pilot before camera takeover');
      rates.add(sailQA.PassagePilot.effectiveRate);
      if (waitForApproach && i>=359 && rates.has(1)) break;
    }
    sailQA.render();
    return {maxAngle,maxOffset,mode:sailQA.Cam.mode,rates:[...rates],turn:sailQA.angWrap(sailQA.Boat.heading-h),
      metres:Math.hypot(sailQA.Boat.x-x,sailQA.Boat.z-z),ground:sailQA.Boat.ground,error:document.querySelector('#err').textContent};
  },waitForApproach);
  assert.ok(result.rates.includes(rate) && result.metres>1,JSON.stringify(result));
  assert.ok(result.maxAngle<.0001 && result.maxOffset<.001,JSON.stringify(result));
  assert.equal(result.mode,0); assert.equal(result.ground,0); assert.equal(result.error,'');
  if (waitForApproach) assert.ok(result.rates.includes(1),'keeps the stern view when the pilot slows near land');
  await page.mouse.move(120,270); await page.mouse.down(); await page.mouse.move(180,270); await page.mouse.up();
  const look = await page.evaluate(()=>{sailQA.advanceFrame(.03);return sailQA.angWrap(Math.atan2(sailQA.Cam.dir[0],sailQA.Cam.dir[2])-sailQA.Boat.heading);});
  assert.ok(Math.abs(look+.30)<.01,'can look aside during passage');
  if (touch) await press(page.locator('#passage-helm')); else await page.keyboard.press('d');
  assert.equal(await page.evaluate(()=>!!sailQA.PassagePilot.target),false);
  assert.deepEqual(await camera(),previous,'restores the manual view and orbit');
  console.log(ship,rate+'×',JSON.stringify(result));
}

async function checkHarbourReentry(browser) {
  const page=await browser.newPage({viewport:{width:1080,height:720}});
  try {
    await page.goto(url+'?test');
    await page.evaluate(()=>sailQA.Ledger.ready);
    // Keys sent before the scene has its resources are only queued as a departure.
    await waitForVoyageFrame(page);
    await page.locator('#launch').click();
    await page.keyboard.press('r');
    await page.keyboard.press('c');
    const helm=()=>page.evaluate(()=>[sailQA.Boat.autoTrim,sailQA.Cam.mode,sailQA.Cam.yawOff,sailQA.Cam.pitch]);
    const previous=await helm();
    assert.deepEqual(previous.slice(0,2),[false,1]);
    await page.keyboard.press('k');
    await page.locator('[data-office=freight]').click();
    const cargo=page.locator('[data-office-key=accept-mail]');
    if (!await cargo.isVisible()) await page.locator('.freight-counter summary').click();
    await cargo.click();
    const depart=page.getByRole('button',{name:'循标出港'});
    await depart.click();
    assert.deepEqual((await helm()).slice(0,2),[true,0]);
    await page.keyboard.press('k');
    await depart.click();
    await page.keyboard.press('d');
    assert.deepEqual(await helm(),previous,'second departure preserves original helm and camera');
  } finally {await page.close();}
}

runBrowserSmoke(async browser=>{
    await checkHarbourReentry(browser);
    const desktop=await browser.newPage({viewport:{width:1000,height:680}});
    await check(desktop,'sloop',24,false);
    await check(desktop,'sloop',8,false);
    await check(desktop,'corsair',24,false,'12');
    const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await check(phone,'black-pearl',24,true);
});
