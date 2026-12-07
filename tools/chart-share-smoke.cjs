// Named marks and shared coordinates set only a chart target, including offline.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const game=pathToFileURL(path.join(__dirname,'../lonelysail.html'));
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
    await page.waitForFunction(()=>window.GAME);
    assert.deepEqual(await page.evaluate(()=>[Chart.target.id,underway,Weather.absX(),Weather.absZ()]),
      ['cloud-mirror',false,-275712,54016]);
    await page.goto(game.href+query+'&scene=13');
    await page.waitForFunction(()=>window.GAME);
    assert.deepEqual(await page.evaluate(()=>[Chart.target.id,voyage.id,underway]),['cloud-mirror','13',true]);
    await page.goto(game.href+'?mark=missing-mark&test');
    await page.waitForFunction(()=>window.GAME);
    assert.equal(await page.evaluate(()=>Chart.target),null);

    await page.context().setOffline(true);
    await page.keyboard.press('g');
    await page.locator('#chart-share-position').click();
    const positionLink=new URL(await page.locator('#chart-share-link').inputValue());
    assert.equal(positionLink.origin,'https://lonelysail.app');
    assert.equal(positionLink.search,'');
    assert.equal(positionLink.hash,'#waypoint=1,-275712,54016');
    assert.equal(await page.evaluate(()=>Chart.target),null);
    await page.goto(game.href+'?test'+positionLink.hash);
    await page.waitForFunction(()=>window.GAME);
    assert.deepEqual(await page.evaluate(()=>[Chart.target.id,Chart.target.x,Chart.target.z,underway,
      Weather.absX(),Weather.absZ(),PassagePilot.target]),
      ['shared-waypoint',-275712,54016,false,-275712,54016,null]);
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    assert.equal(await page.locator('#chart-destination').textContent(),'共享航点');
    assert.equal(await page.evaluate(()=>Chart.hits.some(hit=>hit.I===Chart.target)),true);

    const seam=await page.evaluate(()=>{
      const x=DEPARTURE.x-Globe.width/2;
      const z=Array.from({length:40},(_,i)=>DEPARTURE.z+(i-20)*600)
        .find(z=>Chart.canMarkSharedWaypoint(x,z));
      if (z===undefined) throw Error('No navigable test waypoint at the seam');
      Waves.originX=x+Globe.width; Waves.originZ=z; Boat.x=Boat.z=0;
      return {x,z};
    });
    await page.locator('#chart-share-position').click();
    assert.equal(new URL(await page.locator('#chart-share-link').inputValue()).hash,`#waypoint=1,${seam.x},${seam.z}`);
    const linked=await page.evaluate(async ({x,z})=>{
      history.replaceState({testCheckpoint:'preserve'},'');
      const changed=new Promise(resolve=>addEventListener('hashchange',resolve,{once:true}));
      location.hash=`#waypoint=1,${x},${z}`;
      await changed;
      return [Chart.target.x,Chart.target.z,underway,history.state,Globe.dx(Weather.absX()-x)];
    },seam);
    // The fragment creates a new history entry while the saved state on the previous entry stays intact.
    assert.deepEqual(linked,[seam.x,seam.z,false,null,0]);
    await page.goBack();
    await page.waitForFunction(()=>history.state?.testCheckpoint==='preserve');
    for (const hash of ['#waypoint=2,-275712,54016','#waypoint=1,-275712,90000',
      '#waypoint=1,-198912,54016','#waypoint=1,-275712,NaN','#waypoint=1,-275712,54016,extra']) {
      await page.goto(game.href+'?test&mark=cloud-mirror'+hash);
      await page.waitForFunction(()=>window.GAME);
      assert.equal(await page.evaluate(()=>Chart.target.id),'cloud-mirror');
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
