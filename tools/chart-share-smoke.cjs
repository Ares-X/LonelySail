// A share link names a chart mark without changing the recipient's voyage.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const game=pathToFileURL(path.join(__dirname,'../lone_sail_v2.html'));
    const page=await browser.newPage({viewport:{width:800,height:600}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
    await page.goto(game.href+'?nostart&test');
    await page.waitForFunction(()=>window.GAME);
    await page.keyboard.press('g');
    await page.locator('#places .place').filter({hasText:'云镜海'}).click();
    await page.locator('#chart-marginalia summary').click();
    await page.locator('#chart-share').click();
    const link=await page.locator('#chart-share-link').inputValue();
    assert.equal(link,'https://lonelysail.ares-x.com/?mark=cloud-mirror');
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{
      value:{writeText:async value=>{window.copiedMark=value;}}
    }));
    await page.locator('#chart-share').click();
    assert.equal(await page.evaluate(()=>window.copiedMark),link);
    assert.equal(await page.locator('#chart-share-status').textContent(),'已复制航标链接');
    await page.locator('#clear-target').click();
    assert.equal(await page.locator('#chart-share-link').isVisible(),false);
    const query=new URL(link).search;
    await page.goto(game.href+query);
    await page.waitForFunction(()=>window.GAME);
    assert.deepEqual(await page.evaluate(()=>[Chart.target.id,underway,Weather.absX(),Weather.absZ()]),
      ['cloud-mirror',false,-275712,54016]);
    await page.goto(game.href+query+'&scene=13');
    await page.waitForFunction(()=>window.GAME);
    assert.deepEqual(await page.evaluate(()=>[Chart.target.id,voyage.id,underway]),['cloud-mirror','13',true]);
    await page.goto(game.href+'?mark=missing-mark&test');
    await page.waitForFunction(()=>window.GAME);
    assert.equal(await page.evaluate(()=>Chart.target),null);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
