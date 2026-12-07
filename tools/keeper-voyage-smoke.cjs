/* Read the letter, steer by the gold compass needle and hand over the signal lamps from the boat. */
'use strict';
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
    const url=pathToFileURL(path.resolve(__dirname,'..','lonelysail.html')).href+'?test';
    await page.goto(url); await page.evaluate(async()=>{await Ledger.ready; GAME.render();});
    await page.locator('#port-open').tap();
    assert.ok(await page.locator('.freight-counter summary').isVisible());
    await page.keyboard.press('Escape');
    await page.locator('#keeper-call').tap();
    assert.ok(await page.locator('.keeper-letter').isVisible());
    assert.ok(await page.locator('#trade-size').isHidden());
    assert.ok(await page.locator('#office-tabs').isHidden());
    if (process.env.KEEPER_PHOTOS) await page.screenshot({path:path.join(process.env.KEEPER_PHOTOS,'灯岬来信.jpg'),quality:91});
    await page.locator('[data-office-key=accept-glass]').tap();
    await page.waitForFunction(()=>!PortOffice.panel.open && Freight.current()?.kind==='glass');
    assert.ok(await page.locator('#keeper-call').isHidden());
    const leg=await page.evaluate(()=>{
      const dest=HARBOURS.find(p=>p.id==='cape');
      let held='',changes=0,grounded=false;
      function steer(next) {
        if (next===held) return;
        if (held) window.dispatchEvent(new KeyboardEvent('keyup',{code:'Key'+held,key:held.toLowerCase()}));
        if (next) window.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+next,key:next.toLowerCase()}));
        held=next; changes++;
      }
      for (let n=0;n<1800 && PortOffice.atPort()!==dest;n++) {
        const fix=Chart.pilotage(), bearing=fix.aim ?? courseTo(dest).bearing;
        const error=angWrap(-bearing*Math.PI/180-Boat.heading)-1.8*Boat.yawRate;
        steer(Math.abs(error)<.04 ? '' : error>0?'A':'D');
        for (let j=0;j<5;j++) {GAME.step(1/30); grounded ||= Boat.ground>0;}
      }
      steer(''); GAME.warm(.2); GAME.render();
      return {berth:PortOffice.atPort()?.id,changes,grounded,condition:Freight.current().condition,
        pilot:!!PassagePilot.target,seconds:Math.round(Freight.current().elapsed)};
    });
    assert.equal(leg.berth,'cape',JSON.stringify(leg));
    assert.ok(leg.changes>1 && !leg.pilot && !leg.grounded,JSON.stringify(leg));
    await page.locator('#quay-deliver').tap();
    await page.locator('#quay-reply').waitFor();
    assert.match(await page.locator('#quay-reply').innerText(),/阿岚/);
    assert.ok(await page.evaluate(()=>Ledger.state.freight.lensInstalled));
    if (process.env.KEEPER_PHOTOS) {
      await page.evaluate(()=>{GAME.warm(.32); GAME.render()});
      await page.screenshot({path:path.join(process.env.KEEPER_PHOTOS,'栈桥收灯.jpg'),quality:91});
    }
    await page.reload(); await page.evaluate(()=>Ledger.ready.then(()=>true));
    assert.ok(await page.locator('#keeper-call').isHidden());
    await page.locator('#port-open').tap();
    assert.equal(await page.locator('.keeper-letter').count(),0);
    assert.deepEqual(errors,[]); console.log(leg);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
