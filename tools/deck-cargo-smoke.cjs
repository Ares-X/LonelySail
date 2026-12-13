/* A cargo mesh counts as loaded only when the helmsman's ordinary deck camera can see it. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull,openBreezeDeparture}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test';

// The former 250 × 165 sample required the visible load to change over 250 pixels.
const minimumCargoCoverage=1/165;

async function harbour(page) {
  if (!await page.locator('#port-office').evaluate(el=>el.open)) await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
}
async function lookAtCargoBed(page) {
  await page.keyboard.press('c'); await page.keyboard.press('c');
  const [dx,dy]=await page.evaluate(()=>{
    const [x,y,z]=sailQA.vessel.attach['cargo.bed'].at.map((v,i)=>v-sailQA.vessel.attach.eye.at[i]);
    return [Math.atan2(x,z)/.005,(sailQA.Cam.pitch-.12-Math.atan2(y+.30,Math.hypot(x,z)))/.004];
  });
  await page.mouse.move(510,265); await page.mouse.down();
  await page.mouse.move(510+dx,265+dy); await page.mouse.up();
}
async function changedFraction(page,saveReference=false) {
  return page.evaluate(save => {
    sailQA.Cam.update(0);
    sailQA.render();
    const canvas=document.querySelector('#c');
    const sample=document.createElement('canvas');
    sample.width=canvas.width;
    sample.height=canvas.height;
    const ctx=sample.getContext('2d');
    ctx.drawImage(canvas,0,0);
    const frame=ctx.getImageData(0,0,sample.width,sample.height);
    if (save) {
      window.emptyDeckFrame=frame;
      return 0;
    }
    const ref=window.emptyDeckFrame;
    if (ref.width!==frame.width || ref.height!==frame.height) throw new Error('两次甲板取样的尺寸不同。');
    let changed=0;
    for (let i=0;i<frame.data.length;i+=4) {
      if (Math.abs(frame.data[i]-ref.data[i])>6 ||
          Math.abs(frame.data[i+1]-ref.data[i+1])>6 ||
          Math.abs(frame.data[i+2]-ref.data[i+2])>6) changed++;
    }
    return changed/(frame.width*frame.height);
  },saveReference);
}
// The first render at the cargo camera requests land for both the visible view
// and its reflection. A ready tile may still be fading, and polar silhouettes
// finish moving between mesh levels over several rendered frames.
async function settledReference(page) {
  await page.waitForFunction(() => {
    const pending = () => sailQA.pendingCoastalTiles.size ||
      (typeof sailQA.pendingScenery !== 'undefined' && sailQA.pendingScenery.size);
    if (pending()) return false;
    const beforeRender = performance.now();
    sailQA.Cam.update(0);
    sailQA.render();
    if (pending() || !sailQA.coastMaterials.ready) return false;
    for (const {view} of sailQA.nearbyScenery.values()) {
      if (view && view.time>=beforeRender && view.level!==view.goal) return false;
    }
    return [...sailQA.coastalSurveys.values()].every(s => !s.active ||
      beforeRender - Math.max(s.firstTileAt ?? s.changed, s.changed) >= 500);
  }, null, {polling: 100, timeout: 60000});
  await changedFraction(page,true);
}
(async()=>{
  const browser=await launchBrowser();
  try {
    for (const ship of ['sloop','corsair','junk','catamaran','black-pearl']) {
      const page=await browser.newPage({viewport:{width:1000,height:660}}),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      // The opening is a live harbour passage in one of seven weathers. Keep the
      // same daytime breeze for every hull, and wait until the scene takes the helm:
      // keys sent earlier are only queued as a departure.
      await openBreezeDeparture(page,game); await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
      if (ship!=='sloop') {
        await grantFixtureHull(page,ship);
        await page.locator('#deck-tools-toggle').click();
        await page.locator('#fleet-open').click(); await page.locator('[data-ship="'+ship+'"]').click();
        await waitForFixtureHull(page,ship);
      }
      await lookAtCargoBed(page);
      await settledReference(page);
      await harbour(page); await page.locator('[data-office-key=accept-glass]').click();
      await page.waitForFunction(()=>!!sailQA.Freight.current());
      assert.ok(await changedFraction(page)>minimumCargoCoverage,ship+' 应能从舵位看到船上的引航灯');
      await harbour(page); await page.locator('[data-office-key=cancel]').click();
      await page.waitForFunction(()=>!sailQA.Ledger.state.freight.cargo);
      assert.equal(await changedFraction(page),0,ship+' 卸货后的甲板恢复原状');
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('五艘船均可从舵位看到引航灯，卸货后恢复空舱。');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
