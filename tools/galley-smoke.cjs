/* Cook from the restaurant with the same heat, fish and ledger as a normal voyage. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {mkdir}=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const {ensureUnderway} = require('./fleet-fixture.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
const photos=process.env.GALLEY_PHOTOS;

async function restaurant(page) {
  // The title page keeps the harbour call off a phone screen; the boat has to be cast off first.
  await ensureUnderway(page,true);
  await page.locator('#port-open').click();
  await page.locator('[data-office="market"]').click();
  await page.locator('#galley-open').waitFor();
}
async function snap(page,name) {
  if (!photos) return;
  await mkdir(photos,{recursive:true});
  await page.screenshot({path:path.join(photos,name+'.jpg'),quality:88,animations:'disabled'});
}
async function cookTender(page) {
  await page.locator('#galley-start').click();
  const sign=page.locator('#galley-sign');
  await sign.filter({hasText:'贴网一面边缘卷起'}).waitFor();
  await page.locator('#galley-turn').click();
  await sign.filter({hasText:'贴网一面边缘卷起'}).waitFor();
  await page.locator('#galley-zone').click();
  await sign.filter({hasText:'鱼心刚白'}).waitFor();
  await page.locator('#galley-turn').click();
  await snap(page,'余烬上翻面');
  await page.locator('#galley-serve').click();
  await page.locator('#galley-done').waitFor();
}
runBrowserSmoke(async browser=>{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'zh-CN'});
    const errors=[]; page.on('pageerror',err=>errors.push(err.message));
    await page.goto(game.href);
    await restaurant(page); await page.locator('#galley-open').click();
    assert.equal(await page.locator('#galley-catch').inputValue(),'practice');
    await page.locator('#galley-start').click();
    // Check the signal before it joins the sea and score. A series of short,
    // separated samples used to leave long gaps with the fish still on the grate.
    await page.waitForFunction(()=>sailQA.Snd.grill);
    const hot=await page.evaluate(async()=>{
      const {Snd}=sailQA, ctx=Snd.ctx, grill=Snd.grill, meter=ctx.createAnalyser();
      meter.fftSize=4096;
      grill.spatial.connect(meter);
      const pcm=new Float32Array(meter.fftSize), start=ctx.currentTime;
      let min=Infinity, maxSources=0;
      while(ctx.currentTime-start<1.85){
        await new Promise(resolve=>setTimeout(resolve,45));
        if(ctx.currentTime-start<.15)continue;
        meter.getFloatTimeDomainData(pcm);
        min=Math.min(min,Math.sqrt(pcm.reduce((s,x)=>s+x*x,0)/pcm.length));
        maxSources=Math.max(maxSources,grill.sources.size);
      }
      grill.spatial.disconnect(meter);
      return {min,maxSources,gain:grill.gain.gain.value};
    });
    assert.ok(hot.min>.002 && hot.maxSources===2,JSON.stringify(hot));
    await page.keyboard.press('k');
    assert.ok(await page.locator('#galley-turn').isVisible());
    await page.locator('#galley-turn').click(); await page.locator('#galley-zone').click();
    await page.waitForFunction(level=>sailQA.Snd.grill.gain.gain.value<level*.55,hot.gain);
    await page.evaluate(()=>{window.embers=sailQA.Snd.grill;});
    await page.locator('#galley-serve').click();
    await page.waitForFunction(()=>!sailQA.Snd.grill && !embers.sources.size);
    assert.match(await page.locator('#galley-sign').innerText(),/试火这一尾做成了回炉烤鱼/);
    await page.locator('#galley-done').click();
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold),{});

    // Keep the scad for the kitchen order and try the stove with spare sardines.
    await page.evaluate(()=>sailQA.Ledger.change(({fishMarket})=>{
      for (const [species,count] of [['scad',2],['sardine',2]]) {
        for (let i=0;i<count;i++) sailQA.FishMarket.credit(fishMarket,{species,kg:.18,value:5});
      }
    }));
    await page.locator('#market-order-grill').click();
    await page.locator('#market-deliver').waitFor();
    await page.locator('#galley-open').click();
    assert.deepEqual(await page.locator('#galley-catch option').evaluateAll(opts=>opts.map(o=>o.value)),['sardine','practice']);
    await page.locator('#galley-start').click(); await page.keyboard.press('Escape');
    await page.waitForFunction(()=>!sailQA.Snd.grill);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold.sardine.count),2);
    assert.ok(await page.locator('#galley-open').evaluate(b=>b===document.activeElement));
    const before=await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp);
    for(let plate=1;plate<=2;plate++) {
      await page.locator('#galley-open').click(); await cookTender(page);
      assert.match(await page.locator('#galley-sign').innerText(),/给我留块鱼腮/);
      assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp),before+3,'首道拿手菜才回赠鱼饵');
      await page.locator('#galley-done').click();
    }
    await page.reload(); await restaurant(page);
    assert.match(await page.locator('.market-hearth').innerText(),/余烬嫩烤 · 沙丁鱼/);
    assert.deepEqual(await page.evaluate(()=>Object.keys(sailQA.Ledger.state.fishMarket.hold)),['scad']);
    assert.ok(await page.locator('#market-deliver').isEnabled());
    // Use the other kitchen at its actual berth and aim for a crisp skin there.
    await page.locator('#port-office .panel-close').click();
    await page.evaluate(()=>{
      const cape=sailQA.HARBOURS.find(p=>p.id==='cape');
      sailQA.Boat.x+=sailQA.Globe.dx(cape.x-sailQA.Weather.absX()); sailQA.Boat.z+=cape.z-sailQA.Weather.absZ();
    });
    await restaurant(page);
    await page.evaluate(()=>sailQA.Ledger.change(({fishMarket})=>sailQA.FishMarket.credit(fishMarket,{species:'sardine',kg:.18,value:5})));
    await page.locator('#galley-open').click();
    assert.match(await page.locator('#galley-guest').innerText(),/阿岚/);
    await page.locator('#galley-start').click();
    const sign=page.locator('#galley-sign');
    await sign.filter({hasText:'贴网一面金黄'}).waitFor();
    await page.locator('#galley-turn').click();
    await sign.filter({hasText:'贴网一面金黄'}).waitFor();
    await page.locator('#galley-zone').click();
    await sign.filter({hasText:'鱼心刚白'}).waitFor();
    await page.locator('#galley-serve').click();
    await sign.filter({hasText:'就这个响儿'}).waitFor();
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hearth.cape.dish),'双面脆皮');
    await page.locator('#galley-done').click();
    // Coastal salvage checks the actual handover. Revisit its saved outcome at the cape stove.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      draft.salvage.returned.home=['keepsake'];
      sailQA.FishMarket.credit(draft.fishMarket,{species:'sardine',kg:.18,value:5});
    }));
    await page.locator('#galley-open').click();
    assert.match(await page.locator('#galley-guest').innerText(),/从门边的旧网上解下/);
    await page.locator('#galley-start').click();
    await sign.filter({hasText:'贴网一面边缘卷起'}).waitFor();
    await page.locator('#galley-turn').click();
    await sign.filter({hasText:'贴网一面边缘卷起'}).waitFor();
    await page.locator('#galley-zone').click();
    await sign.filter({hasText:'鱼心刚白'}).waitFor();
    await page.locator('#galley-turn').click();
    await sign.filter({hasText:'鱼肉已开始收紧'}).waitFor({timeout:60000});
    await page.locator('#galley-serve').click();
    await sign.filter({hasText:'我那颗也还在'}).waitFor();
    assert.equal(await page.locator('#hearth').getAttribute('data-dish'),'tea');
    await snap(page,'小禾的茶泡饭');
    await page.reload(); await restaurant(page);
    assert.match(await page.locator('.market-hearth').innerText(),/小禾/);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hearth.cape.teaForSister),'沙丁鱼');
    assert.deepEqual(errors,[]);
    console.log('通过两港借灶、三道拿手菜、留鱼交单、首份回礼、姐妹回信和读档');
});
