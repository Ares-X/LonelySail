// Isolate camp distance and the simulation clock, then exercise real catches,
// shared doneness, touch controls, IndexedDB writers and the official backup.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
game.search='scene=01&test';

async function enterFixture(page) {
  await page.goto(game.href);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded || document.documentElement.dataset.boot==='error');
  assert.equal(await page.evaluate(()=>!!window.sailQA?.rendererReady),true,await page.locator('#err').textContent());
  await page.evaluate(()=>{
    const actions=document.createElement('div');
    actions.style.cssText='position:fixed;inset:0 0 auto;z-index:999;background:#fff;color:#111;padding:8px';
    document.body.append(actions);
    const sim=new sailQA.CampfireSimulation('steady');
    const sample={visit:1,elapsed:0,firePoint:[0,.15,-2],canvasPoint:[1,1,-2],pinesPoint:[-2,2,-7],
      weather:{rain:0,windX:0,windZ:0,sunElevation:.3},listener:{roof:0},light:{height:0}};
    const f=window.grillFixture={distance:0,sim,time:0,sample};
    Object.defineProperty(sailQA.CampShore,'active',{configurable:true,value:true});
    sailQA.CampShore.distanceTo=()=>f.distance;
    sailQA.CampLife.site={}; sailQA.CampLife.sample=()=>f.sample;
    f.advance=seconds=>{
      f.time+=seconds; sim.advance(seconds,f.time);
      f.sample.elapsed=f.time; f.sample.fire=sim.snapshot(f.time); sailQA.CampCooking.update(seconds);
    };
    f.setFire=state=>{sim.setState(state,f.time,true); f.advance(0);};
    f.advance(0); sailQA.CampCooking.mount(actions);
  });
}
async function credit(page,id='sardine') {
  await page.evaluate(async id=>{
    const species=sailQA.Fishing.species.find(f=>f.id===id);
    const fish={species,weight:.18,length:.15,bite:{ground:'coast'}};
    const {key,note}=sailQA.Fishing.logCatch(fish);
    await sailQA.FishMarket.recordCatch(key,fish,note,true);
    sailQA.Fishing.pendingNotes.delete(key); sailQA.Fishing.readLog(); grillFixture.advance(0);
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
    await sailQA.Ledger.reload();
    return {hold:sailQA.Ledger.state.fishMarket.hold, revision:sailQA.Ledger.state.revision,
      coins:sailQA.Ledger.state.coins, log:sailQA.Ledger.state.fishMarket.log, order:sailQA.Ledger.state.fishMarket.order};
  });
}
(async()=>{
  const browser=await launchBrowser();
  try {
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,offline:true});
    const page=await context.newPage();
    await enterFixture(page);
    assert.ok(await page.locator('#camp-grill').isDisabled());
    await credit(page,'scad'); await credit(page,'scad');
    await page.evaluate(async()=>{
      await sailQA.Ledger.change(({fishMarket:m})=>{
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
      const r=sailQA.CampCooking.round;
      grillFixture.setFire('small'); grillFixture.advance(1);
      const small=r.core;
      grillFixture.setFire('roaring'); grillFixture.advance(1);
      const large=r.core-small, timings=[];
      for(let i=0;i<600;i++){
        const t=performance.now(); sailQA.CampCooking.update(1/600); timings.push(performance.now()-t);
      }
      return {small,large,p95:timings.sort((a,b)=>a-b)[Math.floor(.95*timings.length)]};
    });
    assert.ok(tick.large>tick.small && tick.small>0); assert.ok(tick.p95<=1,'Camp cooking UI tick p95='+tick.p95+'ms');
    assert.equal((await accounting(page)).revision,initial.revision,'Cooking ticks never write the ledger');
    await page.evaluate(()=>grillFixture.setFire('out'));
    assert.ok(await page.locator('#camp-grill').isDisabled()); assert.equal(await page.evaluate(()=>sailQA.CampCooking.round),null);
    await page.evaluate(()=>grillFixture.setFire('steady'));
    await cook(page);
    await page.evaluate(()=>{grillFixture.distance=4; grillFixture.advance(0);});
    assert.equal(await page.evaluate(()=>sailQA.CampCooking.round),null);
    assert.equal((await accounting(page)).revision,initial.revision);
    await page.evaluate(()=>{grillFixture.distance=0; grillFixture.advance(0);});
    await cook(page);
    await enterFixture(page); // A cooked, unserved fish must survive reloading.
    assert.equal(await page.evaluate(()=>sailQA.CampCooking.round),null);
    assert.deepEqual((await accounting(page)).hold,initial.hold);

    // Legacy stock can lack kg. On a single serving the rounded lot value and
    // inferred kilograms must both decrease using FishMarket.take.
    await page.evaluate(async()=>{
      // Write the old record itself; the weight is filled when an account is read.
      await new Promise((resolve,reject)=>{
        const tx=sailQA.Ledger.db.transaction('accounts','readwrite'), store=tx.objectStore('accounts');
        store.get('captain').onsuccess=e=>{
          const account=e.target.result; delete account.fishMarket.hold.sardine.kg; account.revision++;
          store.put(account,'captain');
        };
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      });
      await sailQA.Ledger.reload();
      grillFixture.advance(0);
    });
    const before=await accounting(page);
    await cook(page);
    await page.evaluate(()=>Promise.all([sailQA.CampCooking.serve(),sailQA.CampCooking.serve()]));
    const after=await accounting(page);
    assert.deepEqual(after.hold.sardine,{count:1,value:5,kg:.25});
    assert.equal(after.revision,before.revision+1);
    assert.equal(after.coins,before.coins); assert.deepEqual(after.log,before.log);
    assert.deepEqual(after.hold.scad,initial.hold.scad); assert.deepEqual(after.order,initial.order);
    const backup=await page.evaluate(()=>sailQA.SaveArchive.snapshot());

    // Both tabs prepare the only unreserved portion. Only the first completed
    // debit may succeed, even before the other tab processes its notification.
    const other=await context.newPage();
    await enterFixture(other);
    await Promise.all([cook(page),cook(other)]);
    const rev=(await accounting(page)).revision;
    await Promise.all([page.evaluate(()=>sailQA.CampCooking.serve()),other.evaluate(()=>sailQA.CampCooking.serve())]);
    const race=await accounting(page);
    assert.equal(race.revision,rev+1);assert.equal(race.hold.sardine,undefined);
    assert.deepEqual(race.log,initial.log);
    const results=await Promise.all([page,other].map(p=>p.locator('#camp-cook-status').textContent()));
    assert.equal(results.filter(s=>s.includes('烤好了')).length,1);
    await other.close();

    await page.evaluate(backup=>sailQA.SaveArchive.apply(backup,false),backup);
    await enterFixture(page);
    assert.deepEqual((await accounting(page)).hold,backup.account.fishMarket.hold);
    await cook(page);
    await page.evaluate(backup=>sailQA.SaveArchive.apply(backup,false),backup);
    const restored=await accounting(page);
    await page.evaluate(()=>sailQA.CampCooking.serve());
    assert.deepEqual(await accounting(page),restored,'An old serving cannot consume a restored lot');

    await cook(page);
    const seller=await context.newPage();
    await seller.goto(game.href); await seller.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    const sale=await seller.evaluate(async()=>{
      const draft=sailQA.Ledger.state, port=sailQA.HARBOURS.find(p=>p.id==='home');
      sailQA.Boat.x+=sailQA.Globe.dx(port.x-sailQA.Weather.absX()); sailQA.Boat.z+=port.z-sailQA.Weather.absZ();
      const lot=draft.fishMarket.hold.sardine, grade=sailQA.FishMarket.grade('sardine');
      const offer=sailQA.FishMarket.bid(draft,port.id,grade,lot), season=sailQA.FishMarket.season(draft);
      const quote=sailQA.FishMarket.seasonQuote(draft,season,grade,lot);
      await sailQA.FishMarket.sell('sardine',lot,offer,port.id,quote);
      return {amount:offer+quote.bonus,period:quote.period,posted:sailQA.Ledger.state.fishMarket.lastSeasonSale};
    });
    const sold=await accounting(page);
    assert.equal(sale.posted,sale.period);
    assert.equal(sold.coins,restored.coins+sale.amount);
    await page.evaluate(()=>sailQA.CampCooking.serve());
    assert.equal((await accounting(page)).revision,sold.revision);
    assert.match(await page.locator('#camp-cook-status').textContent(),/刚动过/);

    await credit(page); await cook(page);
    const cancelled=await accounting(page);
    await page.evaluate(async()=>{
      // Queue the normal read/write before immediately walking away. Its
      // mutator must verify the session and abort without consuming a portion.
      const pending=sailQA.CampCooking.serve();
      grillFixture.distance=9; grillFixture.advance(0);
      await pending;
    });
    assert.deepEqual(await accounting(page),cancelled);

    // A port may reserve the fish after it has been put on the grill. The
    // account's current order still takes precedence at serving time.
    await seller.evaluate(async()=>{
      await sailQA.Ledger.reload();
      await sailQA.FishMarket.finish(sailQA.Ledger.state.fishMarket.order.ticket,false);
    });
    await accounting(page);
    await page.evaluate(()=>{grillFixture.distance=0; grillFixture.advance(0);});
    await page.locator('#camp-fish').selectOption('scad');
    await cook(page);
    await seller.evaluate(async()=>{
      const recipe=sailQA.FishMarket.menu.find(r=>r.id==='grill');
      await sailQA.FishMarket.accept(recipe,'home',sailQA.FishMarket.terms(sailQA.Ledger.state,'home',recipe));
    });
    const reserved=await accounting(page);
    await page.evaluate(()=>sailQA.CampCooking.serve());
    assert.deepEqual(await accounting(page),reserved);
    assert.match(await page.locator('#camp-cook-status').textContent(),/刚动过/);
    await seller.close();
    console.log('通过离线触屏营地烤鱼、火力与熟度、取消和重入、鱼获预留、旧重量、跨标签竞态、备份及鱼谱；UI tick p95 '+tick.p95+'ms');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
