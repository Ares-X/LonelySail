// Named marks and shared coordinates set only a chart target, including offline.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForGameControls} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const game=pathToFileURL(qaGamePath());
    const page=await browser.newPage({viewport:{width:800,height:600}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
    await page.goto(game.href+'?nostart&test');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    await waitForGameControls(page);
    await page.keyboard.press('g');
    await page.locator('#places .place').filter({hasText:'云镜海'}).click();
    await page.locator('#chart-marginalia summary').click();
    await page.locator('#chart-share').click();
    const link=await page.locator('#chart-share-link').inputValue();
    assert.equal(link,'https://lonelysail.app/?mark=cloud-mirror');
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
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.target.id,sailQA.underway,sailQA.Weather.absX(),sailQA.Weather.absZ()]),
      ['cloud-mirror',false,-275712,54016]);
    await page.goto(game.href+query+'&scene=13');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.target.id,sailQA.voyage.id,sailQA.underway]),['cloud-mirror','13',true]);
    await page.goto(game.href+'?mark=missing-mark&test');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    assert.equal(await page.evaluate(()=>sailQA.Chart.target),null);

    await page.context().setOffline(true);
    await waitForGameControls(page);
    await page.keyboard.press('g');
    await page.locator('#chart-share-position').click();
    const positionLink=new URL(await page.locator('#chart-share-link').inputValue());
    assert.equal(positionLink.origin,'https://lonelysail.app');
    assert.equal(positionLink.search,'');
    assert.equal(positionLink.hash,'#waypoint=1,-275712,54016');
    assert.equal(await page.evaluate(()=>sailQA.Chart.target),null);
    await page.goto(game.href+positionLink.hash);
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Chart.target.id,sailQA.Chart.target.x,sailQA.Chart.target.z,sailQA.underway,
      sailQA.Weather.absX(),sailQA.Weather.absZ(),sailQA.PassagePilot.target]),
      ['shared-waypoint',-275712,54016,false,-275712,54016,null]);
    await waitForGameControls(page);
    await page.keyboard.press('g');
    assert.equal(await page.locator('#chart-destination').textContent(),'共享航点');
    await page.waitForFunction(()=>document.querySelector('#chart').open &&
      sailQA.Chart.hits.some(hit=>hit.I===sailQA.Chart.target),null,{polling:100});

    const seam=await page.evaluate(()=>{
      const x=sailQA.DEPARTURE.x-sailQA.Globe.width/2;
      const z=Array.from({length:40},(_,i)=>sailQA.DEPARTURE.z+(i-20)*600)
        .find(z=>sailQA.Chart.canMarkSharedWaypoint(x,z));
      if (z===undefined) throw Error('No navigable test waypoint at the seam');
      sailQA.Waves.originX=x+sailQA.Globe.width; sailQA.Waves.originZ=z; sailQA.Boat.x=sailQA.Boat.z=0;
      return {x,z};
    });
    await page.locator('#chart-share-position').click();
    assert.equal(new URL(await page.locator('#chart-share-link').inputValue()).hash,`#waypoint=1,${seam.x},${seam.z}`);
    const linked=await page.evaluate(async ({x,z})=>{
      history.replaceState({testCheckpoint:'preserve'},'');
      const changed=new Promise(resolve=>addEventListener('hashchange',resolve,{once:true}));
      location.hash=`#waypoint=1,${x},${z}`;
      await changed;
      return [sailQA.Chart.target.x,sailQA.Chart.target.z,sailQA.underway,history.state,sailQA.Globe.dx(sailQA.Weather.absX()-x)];
    },seam);
    // The fragment creates a new history entry while the saved state on the previous entry stays intact.
    assert.deepEqual(linked,[seam.x,seam.z,false,null,0]);
    await page.goBack();
    await page.waitForFunction(()=>history.state?.testCheckpoint==='preserve');
    for (const hash of ['#waypoint=2,-275712,54016','#waypoint=1,-275712,90000',
      '#waypoint=1,-198912,54016','#waypoint=1,-275712,NaN','#waypoint=1,-275712,54016,extra']) {
      await page.goto(game.href+'?test&mark=cloud-mirror'+hash);
      await page.waitForFunction(()=>window.sailQA?.rendererReady);
      assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'cloud-mirror');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
