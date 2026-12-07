// Exercise the cockpit from a normal launch, then measure the same gaze in waves.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const game=pathToFileURL(path.resolve(process.argv[2]||qaGamePath())).href;

async function run() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // The seated helmsman and the gaze pivot exercised here belong to 白鹭.
    await page.addInitScript(()=>localStorage.setItem('lone-sail.ship','sloop'));
    await page.goto(game);
    await page.locator('#launch').tap();
    const manual=page.locator('#help-open');
    if (!await manual.isVisible()) await page.locator('#deck-tools-toggle').tap();
    await manual.tap();
    await page.locator('#sailing-view').selectOption('2');
    await page.waitForFunction(()=>sailQA.Cam.mode===2 && sailQA.Cam.atCrewEye);
    assert.equal(await page.locator('#help').isVisible(),false);
    const touch=await page.context().newCDPSession(page);
    const swipe=(type,y)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:184,y}]:[]});
    await swipe('touchStart',160);
    for (const y of [250,340,430,520]) await swipe('touchMove',y);
    await swipe('touchEnd');
    await page.waitForFunction(()=>sailQA.Cam.dir[1]<-.8);
    await page.keyboard.press('c');
    await page.waitForFunction(()=>sailQA.Cam.mode===0 && !sailQA.Cam.atCrewEye);
    assert.ok(await page.evaluate(()=>Math.abs(sailQA.Cam.pitch)<.3));
    assert.ok(await page.evaluate(()=>sailQA.S.dist>0 && !sailQA.gl.isContextLost()));

    for(const id of ['04','09','15','18']) {
      await page.goto(game+'?test&practice&scene='+id);
      // A key sent before the scene has its resources is only queued as a departure.
      await waitForVoyageFrame(page);
      if (id==='04') { await page.keyboard.press('c'); await page.keyboard.press('c'); }
      const sample=await page.evaluate(()=>{
        let lo=90,hi=-90,clearance=Infinity;
        for(let i=0;i<300;i++) {
          sailQA.step(1/60);
          const tilt=Math.asin(sailQA.Cam.dir[1])*180/Math.PI;
          lo=Math.min(lo,tilt); hi=Math.max(hi,tilt);
          clearance=Math.min(clearance,sailQA.Cam.pos[1]-sailQA.Waves.height(sailQA.Cam.pos[0],sailQA.Cam.pos[2]));
        }
        sailQA.render();
        return {mode:sailQA.Cam.mode,crew:sailQA.Cam.atCrewEye,lo,hi,clearance,gl:sailQA.gl.getError()};
      });
      assert.equal(sample.mode,2);
      assert.equal(sample.crew,id!=='18');
      assert.equal(sample.gl,0);
      assert.ok(Number.isFinite(sample.lo) && sample.clearance>0);
      if(id==='04') assert.ok(sample.hi-sample.lo>2 && sample.hi-sample.lo<25,JSON.stringify(sample));
      console.log(id,sample);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
