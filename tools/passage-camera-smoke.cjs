// Choose a port on the chart and inspect the rendered follow camera through turns and takeover.
'use strict';
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function check(page, ship, rate, touch, scene) {
  await page.goto(url+'?test'+(scene?'&practice&scene='+scene:''));
  await grantFixtureHull(page,ship);
  const press = locator => touch ? locator.tap() : locator.click();
  await press(page.locator('#deck-tools-toggle'));
  await press(page.locator('#fleet-open'));
  await press(page.locator('[data-ship="'+ship+'"]'));
  await waitForFixtureHull(page,ship);
  if (await page.locator('#launch').isVisible()) await press(page.locator('#launch'));
  if (touch) await page.keyboard.press('c'); // enter the chart with the distant view selected
  const camera = () => page.evaluate(() => [Cam.mode, Cam.yawOff, Cam.pitch]);
  const previous = await camera();
  await press(page.locator('#chart-open'));
  await press(page.locator('#chart-coasts'));
  await press(page.getByRole('button',{name:/灯岬港/}));
  await page.locator('#passage-rate').selectOption(String(rate));
  await press(page.locator('#passage-start'));
  const result = await page.evaluate(() => {
    const h = Boat.heading, x = Boat.x, z = Boat.z, rates = new Set();
    let maxAngle=0, maxOffset=0;
    for (let i=0;i<360;i++) {
      advanceFrame(1/240);
      const view = Math.atan2(Cam.dir[0],Cam.dir[2]);
      maxAngle = Math.max(maxAngle,Math.abs(angWrap(view-Boat.heading)));
      // Check the projected ends of the hull, including any lens shift.
      for (const station of [-.45,.45]) {
        const [x,y,z] = M4.xform(Boat.model,[0,0,station*Boat.ship.length]), m = Cam.vp;
        const clipX = x*m[0]+y*m[4]+z*m[8]+m[12], w = x*m[3]+y*m[7]+z*m[11]+m[15];
        maxOffset = Math.max(maxOffset,Math.abs(clipX/w));
      }
      rates.add(PassagePilot.effectiveRate);
    }
    GAME.render();
    return {maxAngle,maxOffset,mode:Cam.mode,rates:[...rates],turn:angWrap(Boat.heading-h),
      metres:Math.hypot(Boat.x-x,Boat.z-z),ground:Boat.ground,errors:[gl.getError(),document.querySelector('#err').textContent]};
  });
  assert.ok(result.rates.includes(rate) && result.metres>1,result);
  assert.ok(result.maxAngle<.0001 && result.maxOffset<.001,JSON.stringify(result));
  assert.equal(result.mode,0); assert.equal(result.ground,0); assert.deepEqual(result.errors,[0,'']);
  if (ship==='black-pearl') assert.ok(result.rates.includes(1),'keeps the stern view when the pilot slows near land');
  await page.mouse.move(120,270); await page.mouse.down(); await page.mouse.move(180,270); await page.mouse.up();
  const look = await page.evaluate(()=>{advanceFrame(.03);return angWrap(Math.atan2(Cam.dir[0],Cam.dir[2])-Boat.heading);});
  assert.ok(Math.abs(look+.30)<.01,'can look aside during passage');
  if (touch) await press(page.locator('#passage-helm')); else await page.keyboard.press('d');
  assert.equal(await page.evaluate(()=>!!PassagePilot.target),false);
  assert.deepEqual(await camera(),previous,'restores the manual view and orbit');
  console.log(ship,rate+'×',JSON.stringify(result));
}

async function checkHarbourReentry(browser) {
  const page=await browser.newPage({viewport:{width:1080,height:720}});
  try {
    await page.goto(url+'?test');
    await page.evaluate(()=>Ledger.ready);
    await page.locator('#launch').click();
    await page.keyboard.press('r');
    await page.keyboard.press('c');
    const helm=()=>page.evaluate(()=>[Boat.autoTrim,Cam.mode,Cam.yawOff,Cam.pitch]);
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

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    await checkHarbourReentry(browser);
    const desktop=await browser.newPage({viewport:{width:1000,height:680}});
    await check(desktop,'sloop',24,false);
    await check(desktop,'sloop',8,false);
    await check(desktop,'corsair',24,false,'12');
    const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await check(phone,'black-pearl',24,true);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
