// Check the input and return paths that cross sailing, the harbour journal and the chart.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');

async function main() {
  const browser=await launchBrowser();
  try {
    for (const width of [1180,390]) {
      const page=await browser.newPage({viewport:{width,height:800},hasTouch:width===390});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(pathToFileURL(qaGamePath()).href+'?test');
      await page.evaluate(async()=>{await sailQA.Ledger.ready; sailQA.render();});

      const middle=width*.5, prior=await page.evaluate(()=>sailQA.Cam.yawOff);
      await page.mouse.move(middle,330);
      await page.mouse.down();
      await page.mouse.move(middle+50,330,{steps:5});
      await page.mouse.up();
      const looking=await page.evaluate(()=>({angle:sailQA.Cam.yawOff,underway:sailQA.underway}));
      assert.notEqual(looking.angle,prior,'can look around the berth');
      assert.equal(looking.underway,false,'looking around leaves the ship moored');

      await page.locator('#port-open').click();
      await page.locator('[data-office="journal"]').click();
      await page.getByRole('button',{name:'翻阅鱼类图鉴'}).click();
      await page.locator('#fish-search').fill('鲷');
      await page.locator('#fish-book-close').click();
      assert.ok(await page.locator('#fish-book').isHidden());
      assert.ok(await page.locator('#port-office').isVisible(),'closing the guide returns to the journal');
      await page.getByRole('button',{name:'海图上标记观鲸水域'}).click();
      assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'lantern-gyre');
      await page.getByRole('button',{name:'返回港务',exact:true}).click();
      assert.ok(await page.locator('#nature-open').isVisible(),'return to the same port section');

      await page.getByRole('button',{name:'海图上标记观鲸水域'}).click();
      await page.locator('#passage-start').click();
      assert.deepEqual(await page.evaluate(()=>[!!sailQA.PassagePilot.target,sailQA.underway,document.querySelectorAll('dialog[open]').length]),
        [true,true,0],'departing goes straight from chart to sea');
      await page.keyboard.press('h');
      await page.locator('#scene-course').focus();
      await page.keyboard.press('g');
      assert.equal(await page.locator('#chart').isVisible(),false,'typing in a selector stays in the manual');
      await page.locator('#help-tabs button', {hasText:'设置'}).click();
      await page.locator('#music-toggle').click();
      await page.locator('#calm-interface').check();
      await page.locator('#volA').focus();
      await page.keyboard.press('Home');
      await page.keyboard.press('ArrowRight');
      const volume=await page.locator('#volA').inputValue();
      assert.equal(Number(volume),.01);
      await page.reload();
      await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
      assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'),'false');
      assert.equal(await page.locator('#volA').inputValue(),volume);
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.motion),'calm','the calm interface setting survives a reload');
      assert.equal(await page.locator('#help').evaluate(dialog=>{dialog.showModal(); const opacity=getComputedStyle(dialog).opacity; dialog.close(); return opacity;}),'1',
        'a calm interface opens panels without fading');
      await page.keyboard.press('m');
      assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'),'true');
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Dockside camera, journal return and departure work on wide and narrow screens.');
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
