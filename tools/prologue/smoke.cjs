'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {waitForVoyageFrame}=require('../game-ready.cjs');
const {launchBrowser}=require('../browser.cjs');
const {configureScene,gameURL}=require('../performance-scenes.cjs');
require('../gpu-lock.cjs').acquireGpuLock('prologue rehearsal');

const file=path.resolve(__dirname,'../../output/prologue/qa.html');
const scenario='prologue-arrival';
async function main() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720},offline:true});
    const errors=[];
    page.on('pageerror',error=>{errors.push(error.message);console.error(error.message.slice(0,280));});
    page.on('console',msg=>{if (msg.text().includes('小屋声音')) errors.push(msg.text());});
    const click=selector=>page.locator(selector).click({timeout:7000});
    const line=async text=>{
      await page.locator('#story-line').getByText(text).waitFor({timeout:15000});
      console.log(text);
    };
    const frame=()=>page.evaluate(()=>{sailQA.frame(performance.now());});
    const snapshot=()=>page.evaluate(()=>{
      const {Waves,Boat,Ledger}=sailQA;
      return {x:Waves.originX,z:Waves.originZ,ship:Boat.ship.id,story:Ledger.state.story};
    });
    const capture=async name=>{
      await page.evaluate(()=>Promise.all(document.querySelector('#story-dialogue').getAnimations({subtree:true})
        .filter(animation=>animation.effect.getTiming().iterations!==Infinity).map(animation=>animation.finished)));
      await page.screenshot({path:path.join(path.dirname(file),name+'.png')});
    };
    await page.goto(pathToFileURL(path.join(path.dirname(file),'play.html')).href);
    await waitForVoyageFrame(page);
    assert.equal(await page.evaluate(()=>typeof window.sailQA),'undefined');
    await click('#launch');
    await page.locator('#rain-lighthouse-guide').waitFor();
    await capture('approach');
    for (const choice of [0,1,2]) {
      await page.emulateMedia({reducedMotion:choice===1?'reduce':'no-preference'});
      if (choice===1) await page.setViewportSize({width:390,height:844});
      if (choice===2) await page.setViewportSize({width:1280,height:720});
      await page.goto(gameURL({file},scenario,true));
      await page.waitForFunction(()=>window.sailQA?.rendererReady);
      await page.evaluate(()=>sailQA.Ledger.ready);
      await configureScene(page,{file},scenario);
      const before=await snapshot();
      await click('#rain-land');
      await frame();
      await click('.shore-door');
      if(await page.locator('#shore-skip').isVisible())await click('#shore-skip');
      await frame();
      await click('#shore-ways button:has-text("进小屋") .shore-door');
      await line('进屋吧');
      if (choice===2) {
        await click('#story-next');
        await click('#hut-skip');
        await line('喝点热的');
        await click('#story-next');
        await page.keyboard.press('Escape');
        await line('你从哪儿来的');
        await click('#story-next');
        await click('[data-choice="0"]');
        await click('#story-skip');
        await click('#story-next');
      } else {
        await click('#story-next');
        await line('喝点热的');
        await click('#story-next');
        if (!choice) {
          await page.waitForTimeout(4600);
          await capture('lamp');
          assert.equal(await page.evaluate(()=>sailQA.Snd.ctx.state),'running');
        }
        await line('你从哪儿来的');
        await click('#story-next');
        await page.locator('[data-choice="1"]').waitFor();
        await capture(choice?'portrait':'choices');
        if(choice) await click('[data-choice="1"]');
        else await page.keyboard.press('1');
        await line(choice?'灯？':'一点儿也想不起来');
        await click('#story-next');
        await line('这儿是灯岬');
        for(let i=0;i<3;i++) await click('#story-next');
        await line('笔尖');
        if (!choice) await capture('ledger');
        for(let i=0;i<6;i++) await click('#story-next');
        await line('醒了');
        await frame();
        assert.equal(await page.evaluate(()=>sailQA.Weather.hour),6);
        assert.equal(await page.evaluate(()=>sailQA.Sky.lightSample.hour),6);
        if (!choice) await capture('dawn');
        for(let i=0;i<5;i++) await click('#story-next');
      }
      await page.locator('#shore-ways').waitFor();
      assert.equal(await page.locator('#amos-hut,#shore-ways button:has-text("进小屋")').count(),0);
      assert.equal(await page.evaluate(()=>sailQA.StoryRunner.idle),true);
      await click('#shore-back');
      assert.deepEqual(await snapshot(),before);
      assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'home');
      assert.ok(!await page.locator('#rain-land').isVisible());
      await page.evaluate(()=>{
        const {Chart,returnToVoyage,voyagePosition,step,UI}=sailQA;
        const {x,z}=Chart.target;
        returnToVoyage({...voyagePosition(),x,z,u:0,v:0,area:0});
        step(1/30);
        UI.updateRainLighthouse();
      });
      await click('#rain-land');
      assert.equal(await page.locator('#shore-location').textContent(),'起航港 · 栈桥');
      await click('#shore-back');
      assert.deepEqual(errors,[]);
    }
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
