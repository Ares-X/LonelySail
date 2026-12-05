/* A real pair of catches pays the restaurant and fishmonger through the port UI. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {cast,findBite,land}=require('./fishing-smoke.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html')));

async function market(page) {
  await page.locator('#port-open').click();
  await page.locator('[data-office="market"]').click();
  await page.locator('#market-selectedBait').waitFor();
}
async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:950,height:700}});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(game.href+'?test');
    await page.evaluate(()=>localStorage.setItem('lone-sail.fishing-log.legacy-test',
      JSON.stringify({scad:{count:38,bestLength:.40,bestWeight:.74}})));
    await market(page);
    assert.deepEqual(await page.evaluate(()=>Ledger.state.fishMarket.hold),{},'旧鱼谱不兑换成货物');
    await page.locator('#market-order-soup').click();
    await page.waitForFunction(()=>Ledger.state.fishMarket.order?.recipe==='soup');
    assert.ok(await page.locator('#market-deliver').isDisabled(),'缺少原料时不能交付');
    await page.locator('#market-buy-selectedRod').click();
    await page.waitForFunction(()=>Ledger.state.fishMarket.rods.includes('surf'));
    assert.ok(await page.locator('#market-buy-selectedRod').isDisabled(),'同一根竿只购买一次');
    await page.locator('#market-selectedBait').selectOption('worm');
    await page.locator('#market-buy-selectedBait').click();
    await page.waitForFunction(()=>Ledger.state.fishMarket.bait.worm===12);
    const afterShop=await page.evaluate(()=>Ledger.state.coins);
    assert.equal(afterShop,120-68-6,'购买钓竿和六份沙蚕正确扣款');

    await page.keyboard.press('Escape');
    await page.locator('#fish-open').click();
    await page.locator('#fish-kit').click();
    await page.locator('#fish-rod').selectOption('surf');
    assert.equal(await page.evaluate(()=>Fishing.rod.range),22,'购买的远投竿实际装备');
    await page.locator('#fish-kit-done').click();
    // Use the first positive interval of the normal weighted draw for a reproducible small fish.
    await page.evaluate(()=>{
      const draw=pickFeedingFish;
      pickFeedingFish=(weight,random,pool)=>draw(weight,()=>0,pool);
    });
    for(let count=1;count<=2;count++) {
      await cast(page,'float');
      await findBite(page,'float');
      const caught=await land(page);
      assert.equal(caught.id,'sardine');
      await page.waitForFunction(n=>Ledger.state.fishMarket.hold.sardine?.count===n,count);
      await page.locator('#fish-action').click();
    }
    assert.equal(await page.evaluate(()=>Ledger.state.fishMarket.bait.worm),10);
    await page.keyboard.press('Escape');
    const catchValue=await page.evaluate(()=>Ledger.state.fishMarket.hold.sardine.value);

    await page.reload();
    await market(page);
    const other=await context.newPage();
    other.on('pageerror',e=>errors.push(e.message));
    await other.goto(game.href+'?test'); await market(other);
    // Both tabs can see the same ticket before either submits it. Keep the two
    // original buttons so a quick cross-tab refresh cannot replace the second click.
    const deliverButtons=await Promise.all([page,other].map(tab=>tab.locator('#market-deliver').elementHandle()));
    await Promise.all(deliverButtons.map(b=>b.evaluate(button=>button.click())));
    await Promise.all([page,other].map(tab=>tab.waitForFunction(()=>!PortOffice.busy &&
      !Ledger.state.fishMarket.order && Ledger.state.fishMarket.hold.sardine?.count===1)));
    await other.close();
    await page.locator('#market-sell-sardine').click();
    await page.waitForFunction(()=>!Ledger.state.fishMarket.hold.sardine);
    assert.equal(await page.evaluate(()=>Ledger.state.coins),afterShop+12+catchValue,
      '饭馆与鱼贩只各消耗一尾，发放同批鱼的收购价与赏金');
    await page.reload();
    await page.evaluate(()=>Ledger.ready.then(()=>true));
    assert.deepEqual(await page.evaluate(()=>Ledger.state.fishMarket.hold),{});
    assert.equal(await page.evaluate(()=>Ledger.state.fishMarket.order),null);
    assert.equal(await page.evaluate(()=>Ledger.state.fishMarket.bait.worm),10);
    await page.goto(game.href+'?test&scene=polar-drift');
    await market(page);
    assert.ok(await page.locator('#market-order-grill').isDisabled(),'海上只能查看饭馆委托');
    assert.ok(await page.locator('#market-buy-selectedBait').isDisabled(),'海上不能购买饵料');
    assert.deepEqual(errors,[]);
    console.log('两次真实收竿入舱；饭馆交鱼、卖鱼、购竿换装、饵料补给、离港限制与重载存档均通过。');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
