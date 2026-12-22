/* A new captain's chart and harbour office grow with each voyage brought home. */
'use strict';
const assert=require('node:assert/strict');
const {qaGameURL}=require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {runBrowserSmoke}=require('./browser.cjs');
const url=qaGameURL(process.argv[2])+'?test&voyage=free&seed=1';

const desks=page=>page.locator('#office-tabs button:visible').evaluateAll(buttons=>buttons.map(b=>b.dataset.office));
async function comeHome(page) {
  await page.evaluate(async()=>{
    const {Boat,Ledger,VoyageSurvival,Waves,HARBOURS}=sailQA, home=HARBOURS.find(port=>port.id==='home');
    await Ledger.change(draft=>{
      const nav=draft.navigation;
      nav.tradeTrip={...(nav.tradeTrip ?? {count:0,origin:'home'}),away:true};
    });
    Waves.originX=home.x-Boat.x; Waves.originZ=home.z-Boat.z; Boat.u=Boat.v=0;
    await VoyageSurvival.checkpoint(true);
  });
}
async function office(page) {
  await page.keyboard.press('k');
  await page.locator('#port-office').waitFor();
  const shown=await desks(page), status=await page.locator('#office-status').textContent();
  await page.keyboard.press('Escape');
  await page.locator('#port-office').waitFor({state:'hidden'});
  return {shown,status};
}

runBrowserSmoke(async browser=>{
  const page=await browser.newPage({viewport:{width:1280,height:720}}), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  // This captain has never touched the chart setting.
  await page.addInitScript(()=>localStorage.removeItem('lone-sail.chart-survey'));
  await page.goto(url);
  await ensureUnderway(page);
  const known=()=>page.evaluate(()=>Object.keys(sailQA.Ledger.state.exploration.places));

  const first=['freight','market','fishhold','tackle','shipyard','journal'];
  assert.deepEqual((await office(page)).shown,first);
  await page.locator('#chart-open').click();
  assert.equal(await page.locator('#chart-survey-mode').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#places').getByRole('button',{name:/风暴海峡/}).isVisible(),false);
  await page.keyboard.press('Escape');

  const gained=[['mail'],['finance'],['weather-survey']];
  const open=new Set(first);
  for (const fresh of gained) {
    const before=await known();
    await comeHome(page);
    const heard=(await known()).filter(id=>!before.includes(id));
    assert.equal(heard.length,1,'码头上每趟说起一处地方');
    assert.match(await page.locator('#toast').textContent(),/^码头上听来：/);
    fresh.forEach(desk=>open.add(desk));
    const {shown,status}=await office(page);
    assert.deepEqual(new Set(shown),open);
    assert.match(status,/开始接待你了/);
    assert.equal((await office(page)).status,'','新柜台只报一次');
  }

  // The fish somebody asks for is paid above the market, once a season.
  const ask=await page.evaluate(async()=>{
    const {FishMarket,Ledger}=sailQA, wanted=FishMarket.wanted(Ledger.state,'home');
    await Ledger.change(draft=>{draft.fishMarket.hold[wanted.species]={count:2,value:80,kg:4};});
    return {...wanted,coins:Ledger.state.coins,plain:FishMarket.bid(Ledger.state,'home',FishMarket.grade(wanted.species),{count:1,value:40})};
  });
  await page.keyboard.press('k');
  await page.locator('[data-office=market]').click();
  await page.locator('[data-office-key=market-wanted], #market-wanted').first().click();
  await page.waitForFunction(id=>sailQA.Ledger.state.fishMarket.hold[id]?.count===1,ask.species);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),ask.coins+ask.plain+ask.bonus);
  assert.equal(await page.evaluate(()=>sailQA.FishMarket.wanted(sailQA.Ledger.state,'home')),null);
  await page.keyboard.press('Escape');

  // Fast passage covers more water without spinning the day past three times its pace.
  const pace=await page.evaluate(()=>[1,3,8,24].map(rate=>{
    for (let i=0;i<5;i++) sailQA.simulateVoyage(.05,.05,.05/rate,.05/rate,0);
    return rate*sailQA.Weather.clockPace;
  }));
  assert.deepEqual(pace.map(value=>+value.toFixed(3)),[1,3,3,3]);
  assert.deepEqual(errors,[]);
  console.log('Port welcome passed: '+[...open].join(' · '));
});
