/* A cargo mesh counts as loaded only when the helmsman's ordinary deck camera can see it. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href+'?test';

async function harbour(page) {
  if (!await page.locator('#port-office').evaluate(el=>el.open)) await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
}
async function lookAtCargoBed(page) {
  await page.keyboard.press('c'); await page.keyboard.press('c');
  const [dx,dy]=await page.evaluate(()=>{
    const [x,y,z]=vessel.cargoBed.map((v,i)=>v-vessel.eye[i]);
    return [Math.atan2(x,z)/.005,(Cam.pitch-.12-Math.atan2(y+.30,Math.hypot(x,z)))/.004];
  });
  await page.mouse.move(510,265); await page.mouse.down();
  await page.mouse.move(510+dx,265+dy); await page.mouse.up();
}
async function pixelChange(page,saveReference=false) {
  return page.evaluate(save=>{
    Cam.update(0); GAME.render();
    const sample=document.createElement('canvas'); sample.width=250; sample.height=165;
    const ctx=sample.getContext('2d');
    ctx.drawImage(document.querySelector('#c'),0,0,sample.width,sample.height);
    const frame=ctx.getImageData(0,0,sample.width,sample.height).data;
    if (save) {window.emptyDeckFrame=frame; return 0;}
    let changed=0;
    for (let i=0;i<frame.length;i+=4) {
      if (Math.max(...[0,1,2].map(c=>Math.abs(frame[i+c]-window.emptyDeckFrame[i+c])))>6) changed++;
    }
    return changed;
  },saveReference);
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    for (const ship of ['sloop','corsair','junk','catamaran','black-pearl']) {
      const page=await browser.newPage({viewport:{width:1000,height:660}}),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(game); await page.evaluate(()=>Ledger.ready.then(()=>true));
      if (ship!=='sloop') {
        await page.locator('#deck-tools-toggle').click();
        await page.locator('#fleet-open').click(); await page.locator('[data-ship="'+ship+'"]').click();
      }
      await lookAtCargoBed(page);
      await pixelChange(page,true);
      await harbour(page); await page.locator('[data-office-key=accept-glass]').click();
      await page.waitForFunction(()=>!!Freight.current());
      assert.ok(await pixelChange(page)>250,ship+' 应能从舵位看到船上的透镜');
      await harbour(page); await page.locator('[data-office-key=cancel]').click();
      await page.waitForFunction(()=>!Ledger.state.freight.cargo);
      assert.equal(await pixelChange(page),0,ship+' 卸货后的甲板恢复原状');
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('五艘船均可从舵位看到透镜，卸货后恢复空舱。');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
