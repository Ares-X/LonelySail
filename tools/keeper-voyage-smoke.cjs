/* Read the letter, steer by the gold compass needle and hand over the signal lamps from the boat. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    const url=pathToFileURL(qaGamePath()).href+'?test';
    await page.goto(url); await page.evaluate(async()=>{await sailQA.Ledger.ready; sailQA.render();});
    await page.locator('#port-open').tap();
    assert.ok(await page.locator('.freight-counter summary').isVisible());
    await page.keyboard.press('Escape');
    await page.locator('#keeper-call').tap();
    assert.ok(await page.locator('.keeper-letter').isVisible());
    assert.ok(await page.locator('#trade-size').isHidden());
    assert.ok(await page.locator('#office-tabs').isHidden());
    if (process.env.KEEPER_PHOTOS) await page.screenshot({path:path.join(process.env.KEEPER_PHOTOS,'灯岬来信.jpg'),quality:91});
    await page.locator('[data-office-key=accept-glass]').tap();
    await page.waitForFunction(()=>!sailQA.PortOffice.panel.open && sailQA.Freight.current()?.kind==='glass');
    assert.ok(await page.locator('#keeper-call').isHidden());
    const leg=await page.evaluate(()=>{
      const dest=sailQA.HARBOURS.find(p=>p.id==='cape');
      let held='',changes=0,grounded=false;
      function steer(next) {
        if (next===held) return;
        if (held) window.dispatchEvent(new KeyboardEvent('keyup',{code:'Key'+held,key:held.toLowerCase()}));
        if (next) window.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+next,key:next.toLowerCase()}));
        held=next; changes++;
      }
      for (let n=0;n<1800 && sailQA.PortOffice.atPort()!==dest;n++) {
        const fix=sailQA.Chart.pilotage(), bearing=fix.aim ?? sailQA.courseTo(dest).bearing;
        const error=sailQA.angWrap(-bearing*Math.PI/180-sailQA.Boat.heading)-1.8*sailQA.Boat.yawRate;
        steer(Math.abs(error)<.04 ? '' : error>0?'A':'D');
        for (let j=0;j<5;j++) {sailQA.step(1/30); grounded ||= sailQA.Boat.ground>0;}
      }
      steer(''); sailQA.warm(.2); sailQA.render();
      return {berth:sailQA.PortOffice.atPort()?.id,changes,grounded,condition:sailQA.Freight.current().condition,
        pilot:!!sailQA.PassagePilot.target,seconds:Math.round(sailQA.Freight.current().elapsed)};
    });
    assert.equal(leg.berth,'cape',JSON.stringify(leg));
    assert.ok(leg.changes>1 && !leg.pilot && !leg.grounded,JSON.stringify(leg));
    await page.locator('#quay-deliver').tap();
    await page.locator('#quay-reply').waitFor();
    assert.match(await page.locator('#quay-reply').innerText(),/阿岚/);
    assert.ok(await page.evaluate(()=>sailQA.Ledger.state.freight.lensInstalled));
    if (process.env.KEEPER_PHOTOS) {
      await page.evaluate(()=>{sailQA.warm(.32); sailQA.render()});
      await page.screenshot({path:path.join(process.env.KEEPER_PHOTOS,'栈桥收灯.jpg'),quality:91});
    }
    await page.reload(); await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
    assert.ok(await page.locator('#keeper-call').isHidden());
    await page.locator('#port-open').tap();
    assert.equal(await page.locator('.keeper-letter').count(),0);
    assert.deepEqual(errors,[]); console.log(leg);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
