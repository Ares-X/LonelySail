'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {runBrowserSmoke} = require('./browser.cjs');
const file = qaGameURL(process.argv[2]);

async function album(page) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=journal]').click();
  await page.locator('#nature-open').waitFor();
}

async function capture(page, scene, expected, touch) {
  await page.goto(file+'?test&scene='+scene);
  await page.waitForFunction(() => !!window.sailQA?.rendererReady);
  await album(page);
  await page.locator('#nature-open')[touch ? 'tap':'click']();
  if (touch) await page.locator('#nature-shutter').tap();
  else await page.keyboard.press('p');
  await page.waitForFunction(() => !sailQA.Naturalist.saving);
  const shot = await page.evaluate(async () => {
    const photo=sailQA.Ledger.state.journal.photos[0];
    return {title:photo?.title, image:photo && await sailQA.Naturalist.readImage(photo), clock:photo?.clock, water:photo?.water,
      feedback:document.querySelector('#nature-trace').textContent};
  });
  assert.match(shot.title || '',expected,shot.feedback);
  assert.match(shot.image,/^data:image\/jpeg;base64,/);
  assert.match(shot.clock,/^\d{2}:\d{2}$/); assert.ok(shot.water);
  if (process.env.NATURALIST_PHOTOS) {
    fs.writeFileSync(path.join(process.env.NATURALIST_PHOTOS,scene+'.jpg'),Buffer.from(shot.image.split(',')[1],'base64'));
  }
  await page.locator('#nature-stow').click();
  await page.reload();
  await album(page);
  const image=page.locator('.nature-album figure').first().locator('img[src]');
  assert.equal(await image.getAttribute('alt'),shot.title);
  assert.equal(await image.getAttribute('src'),shot.image);
  assert.ok(await image.evaluate(async img=>{await img.decode();return Math.max(img.naturalWidth,img.naturalHeight)<=720;}));
  return {scene,title:shot.title,clock:shot.clock,water:shot.water,bytes:Buffer.byteLength(shot.image.split(',')[1],'base64')};
}
runBrowserSmoke(async browser=>{
    const context=await browser.newContext({viewport:{width:1024,height:640}}), page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const whale=await capture(page,'15',/鲸/,false);
    const count=await page.locator('.nature-album figure').count();
    await page.locator('#nature-open').click();
    const box=await page.locator('#c').boundingBox();
    await page.mouse.move(box.width*.15,box.height*.51); await page.mouse.down();
    await page.mouse.move(box.width*.15+Math.PI/.005,box.height*.51); await page.mouse.up();
    await page.evaluate(()=>sailQA.step(1/30));
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!sailQA.Naturalist.saving);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.journal.photos.length),count,'空镜不得入册');
    const gyre=await capture(page,'lantern-gyre',/鲸息/,false);
    await page.locator('#nature-open').click();
    assert.match(await page.locator('#nature-trace').textContent(),/面传来鲸息，鲸正向/);
    // Her model is fetched at the first frame that shows her; the steps below leave no time for it to arrive.
    await page.waitForFunction(()=>{sailQA.render(); return sailQA.Humpback.ready;});
    const phases=await page.evaluate(()=>{
      const observed=new Set();
      for (let i=0;i<1200;i++) {
        sailQA.step(1/30);
        const whale=sailQA.Whales.list.find(w=>w.gyre);
        if (!whale) break;
        observed.add(whale.state);
        // Pressed in the same step: she is out of the water for little more than a second.
        if (whale.state==='breach' && whale.y-sailQA.Waves.height(whale.x,whale.z)>1.5) {
          sailQA.render(); document.querySelector('#nature-shutter').click(); break;
        }
      }
      return [...observed];
    });
    assert.deepEqual(phases,['surface','shallow','breach']);
    await page.waitForFunction(()=>!sailQA.Naturalist.saving);
    const breach=await page.evaluate(()=>{
      const {title,water,clock}=sailQA.Ledger.state.journal.photos[0];
      return {title,water,clock};
    });
    assert.equal(breach.title,'鲸跃'); assert.equal(breach.water,'南回海盆');
    assert.deepEqual(errors,[]);
    await context.close();
    const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const phone=await mobile.newPage();
    const bird=await capture(phone,'16',/海鸟/,true);
    const remove=phone.getByRole('button',{name:'移除记录 · '+bird.title});
    await remove.tap(); await phone.keyboard.press('Escape');
    assert.equal(await phone.locator('.nature-album figure').count(),1);
    await remove.tap(); await phone.locator('#decision-accept').tap();
    await phone.waitForFunction(()=>sailQA.Ledger.state.journal.photos.length===0);
    assert.equal(await phone.locator('#err').textContent(),'');
    console.log(JSON.stringify({whale,bird,gyre,breach}));
});
