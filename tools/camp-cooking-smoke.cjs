// Isolate camp distance and the simulation clock, then exercise real catches,
// shared doneness, touch controls, IndexedDB writers and the official backup.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html')));
game.search='scene=01&test';

async function enterFixture(page) {
  await page.goto(game.href);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded || document.documentElement.dataset.boot==='error');
  assert.equal(await page.evaluate(()=>!!window.GAME),true,await page.locator('#err').textContent());
  await page.evaluate(()=>{
    const actions=document.createElement('div');
    actions.style.cssText='position:fixed;inset:0 0 auto;z-index:999;background:#fff;color:#111;padding:8px';
    document.body.append(actions);
    const sim=new CampfireSimulation('steady');
    const sample={visit:1,elapsed:0,firePoint:[0,.15,-2],canvasPoint:[1,1,-2],pinesPoint:[-2,2,-7],
      weather:{rain:0,windX:0,windZ:0,sunElevation:.3},listener:{roof:0},light:{height:0}};
    const f=window.grillFixture={distance:0,sim,time:0,sample};
    Object.defineProperty(CampShore,'active',{configurable:true,value:true});
    CampShore.distanceTo=()=>f.distance;
    CampLife.site={}; CampLife.sample=()=>f.sample;
    f.advance=seconds=>{
      f.time+=seconds; sim.advance(seconds,f.time);
      f.sample.elapsed=f.time; f.sample.fire=sim.snapshot(f.time); CampCooking.update(seconds);
    };
    f.setFire=state=>{sim.setState(state,f.time,true); f.advance(0);};
    f.advance(0); CampCooking.mount(actions);
  });
}
async function credit(page,id='sardine') {
  await page.evaluate(async id=>{
    const species=Fishing.species.find(f=>f.id===id);
    const fish={species,weight:.18,length:.15,bite:{ground:'coast'}};
    const {key,note}=Fishing.logCatch(fish);
    await FishMarket.recordCatch(key,fish,note,true);
    Fishing.pendingNotes.delete(key); Fishing.readLog(); grillFixture.advance(0);
  },id);
}
async function cook(page) {
  await page.locator('#camp-grill').tap();
  await page.evaluate(()=>grillFixture.advance(8));
  await page.locator('#camp-turn').tap();
  await page.evaluate(()=>grillFixture.advance(16));
  assert.ok(await page.locator('#camp-serve').isEnabled());
}
async function accounting(page) {
  return page.evaluate(async()=>{
    await Ledger.reload();
    return {hold:Ledger.state.fishMarket.hold, revision:Ledger.state.revision,
      coins:Ledger.state.coins, log:Ledger.state.fishMarket.log, order:Ledger.state.fishMarket.order};
  });
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,offline:true});
    const page=await context.newPage();
    await enterFixture(page);
    assert.ok(await page.locator('#camp-grill').isDisabled());
    await credit(page,'scad'); await credit(page,'scad');
    await page.evaluate(async()=>{
      await Ledger.change(({fishMarket:m})=>{
        m.order={recipe:'grill',port:'home',ticket:'camp-test'};
        m.hold['retired-fish']={count:1,value:9};
      });
      grillFixture.advance(0);
    });
    assert.equal(await page.locator('#camp-fish option').count(),0,'Reserved and unknown catches are unavailable');
    await credit(page); await credit(page);
    const initial=await accounting(page);
    await page.locator('#camp-grill').tap();
    const tick=await page.evaluate(()=>{
      const r=CampCooking.round;
      grillFixture.setFire('small'); grillFixture.advance(1);
      const small=r.core;
      grillFixture.setFire('roaring'); grillFixture.advance(1);
      const large=r.core-small, timings=[];
      for(let i=0;i<600;i++){
        const t=performance.now(); CampCooking.update(1/600); timings.push(performance.now()-t);
      }
      return {small,large,p95:timings.sort((a,b)=>a-b)[Math.floor(.95*timings.length)]};
    });
    assert.ok(tick.large>tick.small && tick.small>0); assert.ok(tick.p95<=1,'Camp cooking UI tick p95='+tick.p95+'ms');
    assert.equal((await accounting(page)).revision,initial.revision,'Cooking ticks never write the ledger');
    await page.evaluate(()=>grillFixture.setFire('out'));
    assert.ok(await page.locator('#camp-grill').isDisabled()); assert.equal(await page.evaluate(()=>CampCooking.round),null);
    await page.evaluate(()=>grillFixture.setFire('steady'));
    await cook(page);
    await page.evaluate(()=>{grillFixture.distance=4; grillFixture.advance(0);});
    assert.equal(await page.evaluate(()=>CampCooking.round),null);
    assert.equal((await accounting(page)).revision,initial.revision);
    await page.evaluate(()=>{grillFixture.distance=0; grillFixture.advance(0);});
    await cook(page);
    await enterFixture(page); // A cooked, unserved fish must survive reloading.
    assert.equal(await page.evaluate(()=>CampCooking.round),null);
    assert.deepEqual((await accounting(page)).hold,initial.hold);

    // Legacy stock can lack kg. On a single serving the rounded lot value and
    // inferred kilograms must both decrease using FishMarket.take.
    await page.evaluate(async()=>{
      await Ledger.change(({fishMarket:m})=>{delete m.hold.sardine.kg;});
      grillFixture.advance(0);
    });
    const before=await accounting(page);
    await cook(page);
    await page.evaluate(()=>Promise.all([CampCooking.serve(),CampCooking.serve()]));
    const after=await accounting(page);
    assert.deepEqual(after.hold.sardine,{count:1,value:5,kg:.25});
    assert.equal(after.revision,before.revision+1);
    assert.equal(after.coins,before.coins); assert.deepEqual(after.log,before.log);
    assert.deepEqual(after.hold.scad,initial.hold.scad); assert.deepEqual(after.order,initial.order);
    const backup=await page.evaluate(()=>SaveArchive.snapshot());

    // Both tabs prepare the only unreserved portion. Only the first completed
    // debit may succeed, even before the other tab processes its notification.
    const other=await context.newPage();
    await enterFixture(other);
    await Promise.all([cook(page),cook(other)]);
    const rev=(await accounting(page)).revision;
    await Promise.all([page.evaluate(()=>CampCooking.serve()),other.evaluate(()=>CampCooking.serve())]);
    const race=await accounting(page);
    assert.equal(race.revision,rev+1);assert.equal(race.hold.sardine,undefined);
    assert.deepEqual(race.log,initial.log);
    const results=await Promise.all([page,other].map(p=>p.locator('#camp-cook-status').textContent()));
    assert.equal(results.filter(s=>s.includes('烤好了')).length,1);
    await other.close();

    await page.evaluate(backup=>SaveArchive.apply(backup,false),backup);
    await enterFixture(page);
    assert.deepEqual((await accounting(page)).hold,backup.account.fishMarket.hold);
    await cook(page);
    await page.evaluate(backup=>SaveArchive.apply(backup,false),backup);
    const restored=await accounting(page);
    await page.evaluate(()=>CampCooking.serve());
    assert.deepEqual(await accounting(page),restored,'An old serving cannot consume a restored lot');

    await cook(page);
    const seller=await context.newPage();
    await seller.goto(game.href); await seller.waitForFunction(()=>window.GAME && Ledger.loaded);
    const sale=await seller.evaluate(async()=>{
      const draft=Ledger.state, port=HARBOURS.find(p=>p.id==='home');
      Boat.x+=Globe.dx(port.x-Weather.absX()); Boat.z+=port.z-Weather.absZ();
      const lot=draft.fishMarket.hold.sardine, grade=FishMarket.grade('sardine');
      const offer=FishMarket.bid(draft,port.id,grade,lot), season=FishMarket.season(draft);
      const quote=FishMarket.seasonQuote(draft,season,grade,lot);
      await FishMarket.sell('sardine',lot,offer,port.id,quote);
      return {amount:offer+quote.bonus,period:quote.period,posted:Ledger.state.fishMarket.lastSeasonSale};
    });
    const sold=await accounting(page);
    assert.equal(sale.posted,sale.period);
    assert.equal(sold.coins,restored.coins+sale.amount);
    await page.evaluate(()=>CampCooking.serve());
    assert.equal((await accounting(page)).revision,sold.revision);
    assert.match(await page.locator('#camp-cook-status').textContent(),/刚动过/);

    await credit(page); await cook(page);
    const cancelled=await accounting(page);
    await page.evaluate(async()=>{
      // Queue the normal read/write before immediately walking away. Its
      // mutator must verify the session and abort without consuming a portion.
      const pending=CampCooking.serve();
      grillFixture.distance=9; grillFixture.advance(0);
      await pending;
    });
    assert.deepEqual(await accounting(page),cancelled);

    // A port may reserve the fish after it has been put on the grill. The
    // account's current order still takes precedence at serving time.
    await seller.evaluate(async()=>{
      await Ledger.reload();
      await FishMarket.finish(Ledger.state.fishMarket.order.ticket,false);
    });
    await accounting(page);
    await page.evaluate(()=>{grillFixture.distance=0; grillFixture.advance(0);});
    await page.locator('#camp-fish').selectOption('scad');
    await cook(page);
    await seller.evaluate(async()=>{
      const recipe=FishMarket.menu.find(r=>r.id==='grill');
      await FishMarket.accept(recipe,'home',FishMarket.terms(Ledger.state,'home',recipe));
    });
    const reserved=await accounting(page);
    await page.evaluate(()=>CampCooking.serve());
    assert.deepEqual(await accounting(page),reserved);
    assert.match(await page.locator('#camp-cook-status').textContent(),/刚动过/);
    await seller.close();
    console.log('通过离线触屏营地烤鱼、火力与熟度、取消和重入、鱼获预留、旧重量、跨标签竞态、备份及鱼谱；UI tick p95 '+tick.p95+'ms');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
