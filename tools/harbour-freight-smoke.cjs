/* Exercise both piers, the pilot and cross-tab settlement on the standalone game. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href+'?test';

async function office(page) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
}
async function loadCargo(page,kind) {
  const name=kind==='mail'?'港口急信':'灯塔透镜';
  await page.locator('.port-row').filter({hasText:name}).getByRole('button',{name:'装货接单'}).click();
  await page.waitForFunction(k=>Ledger.state.freight.cargo?.kind===k,kind);
}
async function sail(page,destination) {
  await page.keyboard.press('Escape');
  await page.locator('#chart-open').click();
  await page.locator('#passage-start').click();
  for (let batch=0;batch<40;batch++) {
    const reached=await page.evaluate(id=>{
      for (let i=0;i<300;i++) {
        GAME.step(1/30,0);
        if (PortOffice.atPort()?.id===id) return true;
      }
      return false;
    },destination);
    if (reached) return;
  }
  throw Error('未能按航标驶抵 '+destination+' · '+await page.locator('#route').innerText());
}
async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:1080,height:720}});
    const page=await context.newPage(), other=await context.newPage(), errors=[];
    for (const tab of [page,other]) {
      tab.on('pageerror',e=>errors.push(e.message));
      await tab.goto(url);
      await tab.evaluate(()=>Ledger.ready);
    }
    await office(page);
    await loadCargo(page,'glass');
    assert.ok(await page.getByRole('button',{name:'交货收款'}).isDisabled());
    await other.waitForFunction(()=>Ledger.state.freight.cargo?.kind==='glass');
    await office(other);
    assert.ok(await other.getByRole('button',{name:'交货收款'}).isDisabled());
    const id=await page.evaluate(()=>Ledger.state.freight.cargo.id);
    await sail(page,'cape');
    await office(page);
    const lens=await page.evaluate(()=>({...Freight.current(),fee:Freight.payment(Freight.current())}));
    await page.getByRole('button',{name:'交货收款'}).click();
    await page.waitForFunction(()=>Ledger.state.freight.completed===1);
    assert.ok(await page.evaluate(()=>Ledger.state.freight.lensInstalled));
    await other.waitForFunction(()=>Ledger.state.freight.cargo===null);
    const rejected=await other.evaluate(async id=>{try {await Freight.deliver(id);return false;} catch {return true;}},id);
    assert.ok(rejected,'已结清的运单不会重复入账');
    await loadCargo(page,'mail');
    await sail(page,'home');
    await office(page);
    const mail=await page.evaluate(()=>({...Freight.current(),fee:Freight.payment(Freight.current())}));
    await page.getByRole('button',{name:'交货收款'}).click();
    await page.waitForFunction(()=>Ledger.state.freight.completed===2);
    await page.reload();
    await page.evaluate(()=>Ledger.ready);
    const coins=await page.evaluate(()=>Ledger.state.coins);
    assert.equal(coins,120+lens.fee+mail.fee);

    // Competing quotes must read the committed balance, including when one sale is rejected.
    const spend=tab=>tab.evaluate(async price=>{
      try {
        await Ledger.change(d=>{if (d.coins<price) throw Error('余额不足'); d.coins-=price;});
        return true;
      } catch {return false;}
    },coins);
    assert.deepEqual((await Promise.all([spend(page),spend(other)])).sort(),[false,true]);
    await other.waitForFunction(()=>Ledger.state.coins===0);
    await page.waitForFunction(()=>Ledger.state.coins===0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({lensSeconds:lens.elapsed,lensCondition:lens.condition,lensFee:lens.fee,
      mailSeconds:mail.elapsed,mailFee:mail.fee,coinsAfterTwoTrips:coins}));
  } finally {await browser.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
