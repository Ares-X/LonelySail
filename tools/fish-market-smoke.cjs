/* A real pair of catches pays the restaurant and fishmonger through the port UI. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {cast,findBite,land}=require('./fishing-smoke.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));

async function market(page,desk='market') {
  if (!await page.locator('#port-office').isVisible()) await page.locator('#port-open').click();
  await page.locator('[data-office="'+desk+'"]').click();
  const target={market:'.market-menu',fishhold:'.market-hold',tackle:'.market-shop'};
  await page.locator(target[desk]).waitFor();
}
async function checkCargoMass(page,expected,reason) {
  const cargo=await page.evaluate(()=>{
    sailQA.step(1/30);
    return sailQA.Boat.massKg-sailQA.waterplanes.get(sailQA.Boat.ship).hydro.dryMassKg;
  });
  assert.ok(Math.abs(cargo-expected)<1e-8,`${reason}：${cargo} / ${expected} kg`);
}
// Hold a real IndexedDB writer in the other voyage through a navigation, then let
// the queued cast or fish-market transaction resume on the normal storage clock.
async function holdAccount(tab) {
  await tab.evaluate(async()=>{
    await sailQA.Ledger.ready;
    window.holdAccount=true;
    const store=sailQA.Ledger.db.transaction('accounts','readwrite').objectStore('accounts');
    const hold=()=>{ if (window.holdAccount) store.get('unrelated-key').onsuccess=hold; };
    hold();
  });
}
// Several fish of equal base value isolate the price effects from catch weight.
// Quote, accept and handover still go through the visible controls and IndexedDB.
async function checkPrices(browser) {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  await page.goto(game.href+'?test&seed=154');
  await market(page);
  await page.evaluate(()=>sailQA.Ledger.change(({fishMarket})=>{
    fishMarket.hold={sardine:{count:6,value:60,kg:1.8},scad:{count:2,value:20,kg:1.1},
      'black-bream':{count:5,value:50,kg:4.5},mackerel:{count:2,value:20,kg:1.4}};
  }));
  assert.equal(await page.locator('.market-menu [id^=market-order-]').first().getAttribute('id'),'market-order-grill','舱内鱼可做的招牌菜排在鱼汤前');
  const staleContract=await page.locator('#market-order-grill').elementHandle();
  await market(page,'fishhold');
  const sardines=page.locator('.market-hold .market-row').filter({hasText:'沙丁鱼'});
  assert.match(await sardines.innerText(),/起航港 53 银币 ／ 灯岬港 71 银币/,'整批按每尾的边际收购价报价');
  const staleSale=await page.locator('#market-sell-scad').elementHandle();
  await page.locator('#market-sell-sardine').click();
  await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.hold.sardine);
  const homeRates=page.locator('.market-quotes tbody tr').first().locator('td');
  assert.deepEqual(await homeRates.allTextContents(),['70%','130%'],'本港仅已卸货鱼类降价');
  assert.deepEqual(await page.locator('.market-quotes tbody tr').last().locator('td').allTextContents(),['130%','100%']);
  await staleSale.evaluate(b=>b.click());
  await page.waitForFunction(()=>document.querySelector('#office-status').textContent.includes('收购价已有变动'));
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),173,'旧报价不能收款');
  await staleContract.evaluate(b=>b.click());
  await page.waitForFunction(()=>document.querySelector('#office-status').textContent.includes('菜单报价已更新'));
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.order),null,'旧菜单不能签约');

  await market(page);
  await page.locator('#market-order-grill').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.order?.recipe==='grill');
  assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.order.terms),{rate:70,bonus:22});
  await market(page,'fishhold');
  const balanceOnOrder=await page.evaluate(()=>sailQA.Ledger.state.coins);
  assert.equal(await page.locator('#market-sell-scad').count(),0,'同一批鱼留给掌勺，不显示卖出操作');
  assert.equal(await page.locator('#market-season-sell-scad').count(),0,'饭馆预留同样禁止航季买家');
  await staleSale.evaluate(b=>b.click());
  await page.waitForFunction(()=>document.querySelector('#office-status').textContent.includes('交给饭馆'));
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),balanceOnOrder);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold.scad.count),2,'接单前打开的收购按钮也不能卖出留鱼');
  await page.locator('#market-sell-black-bream').click();
  await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.hold['black-bream']);
  assert.equal(await homeRates.first().textContent(),'60%','大量供货在八档封底');
  await page.reload(); await market(page);
  assert.match(await page.locator('.market-active-order').innerText(),/取 2 尾竹荚鱼，共 36 银币/);
  await market(page,'fishhold');
  assert.match(await page.locator('.market-board').innerText(),/签约鱼价 70% · 赏金 22 银币/);
  const before=await page.evaluate(()=>sailQA.Ledger.state.coins);
  assert.match(await page.locator('.market-promise').innerText(),/起航港饭馆在等 2 尾竹荚鱼/);
  await page.locator('.market-row').filter({hasText:'竹荚鱼'}).getByRole('button',{name:'去饭馆交鱼'}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'market-deliver','从鱼舱可以直接回到交鱼操作');
  await page.locator('#market-deliver').click();
  await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.order);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),before+36,'按签订的合同付款');
  await market(page,'fishhold');
  assert.equal(await homeRates.first().textContent(),'60%','交餐但不出海，鱼贩库存不会恢复');
  await page.reload(); await market(page);
  assert.match(await page.locator('.market-menu').innerText(),/这趟已经收过你的鱼了/);
  assert.equal(await page.locator('#market-order-soup').count(),0);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.finance.turn),0,'交餐不算货运交割');
  const currentHold=await page.evaluate(async()=>{
    await sailQA.Ledger.change(({fishMarket})=>{fishMarket.hold={sardine:{count:2,value:14,kg:1.5}}});
    const key=sailQA.FishMarket.receiptPrefix+'weighed';
    localStorage.setItem(key,JSON.stringify({species:'sardine',value:5,kg:.25}));
    await sailQA.FishMarket.restore();
    const market=sailQA.Ledger.state.fishMarket;
    return [market.hold.sardine,sailQA.FishMarket.holdKg(market),localStorage.getItem(key)];
  });
  assert.deepEqual(currentHold,[{count:3,value:19,kg:1.75},1.75,null],'小票与既有库存的实重相加');
  await page.close();
}

// Partial but valid stocks and hull fittings persist through the actual IndexedDB path.
async function checkCurrentAccount(browser) {
  const page=await browser.newPage();
  await page.goto(game.href+'?test&seed=154');
  const replaceAccount=async value=>{
    await page.evaluate(value=>new Promise((resolve,reject)=>{
      const tx=sailQA.Ledger.db.transaction('accounts','readwrite');
      tx.objectStore('accounts').put(value,'captain');
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
    }),value);
    await page.reload();
  };
  await page.evaluate(()=>sailQA.Ledger.ready);
  const current=await page.evaluate(()=>{
    const account=sailQA.AccountSchema.fresh();
    account.coins=75; account.shipyard.sloop={rig:1}; account.fishMarket.bait.shrimp=0;
    return account;
  });
  await replaceAccount(current);
  await market(page,'tackle');
  assert.equal(await page.evaluate(()=>Object.hasOwn(sailQA.Ledger.state.navigation,'tradeTrip')),false,'缺航次字段的健康存档无需迁移就能读');
  assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Ledger.state.fishMarket.bait.clam,
    sailQA.Ledger.state.fishMarket.bait.shrimp,sailQA.Shipyard.fit('sloop').condition,sailQA.Shipyard.fit('sloop').rig]),[75,6,0,100,1]);
  await page.locator('#market-selectedBait').selectOption('clam');
  const quantity=page.locator('#market-bait-quantity'), buy=page.locator('#market-buy-selectedBait');
  assert.deepEqual(await quantity.locator('option').allTextContents(),['6','12','24']);
  assert.equal(await quantity.inputValue(),'1','默认一包仍为六份');
  await buy.click();
  await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.bait.clam===12);
  for (const [packs,cost,aboard,balance] of [[2,18,24,48],[4,36,48,12]]) {
    await quantity.selectOption(String(packs));
    assert.match(await buy.textContent(),new RegExp(cost+' 银币'));
    await buy.click();
    await page.waitForFunction(n=>sailQA.Ledger.state.fishMarket.bait.clam===n,aboard);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Ledger.state.finance.entries[0].amount]),
      [balance,-cost],'多包同价，一次入账');
  }
  assert.ok(await buy.isDisabled());
  assert.match(await page.locator('#market-bait-purchase-shortfall').textContent(),/24 银币/);
  await page.reload(); await market(page,'tackle');
  assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Ledger.state.fishMarket.bait.clam]),[12,48]);

  await page.evaluate(async()=>{
    localStorage.setItem(sailQA.FishMarket.receiptPrefix+'old-species',JSON.stringify({species:'former-species',value:10}));
    await sailQA.FishMarket.restore();
  });
  await market(page);
  await page.locator('#galley-open').click();
  assert.equal(await page.locator('#galley-catch').inputValue(),'practice');
  await page.locator('#galley-close').click();
  await market(page,'fishhold');
  assert.match(await page.locator('.market-hold').innerText(),/未登记的鱼/);
  const balance=await page.evaluate(()=>sailQA.Ledger.state.coins);
  await page.locator('#market-sell-former-species').click();
  await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.hold['former-species']);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),balance+13);

  await replaceAccount({...current,coins:-5});
  await page.locator('#port-open').click();
  await page.getByText('账本打不开 · 银币余额无效。').waitFor();
  assert.equal(await page.evaluate(()=>new Promise(resolve=>{
    const req=sailQA.Ledger.db.transaction('accounts').objectStore('accounts').get('captain');
    req.onsuccess=()=>resolve(req.result.coins);
  })),-5,'损坏的原始记录保留供恢复');
  await page.close();
}

async function checkSeasonalBuyer(browser) {
  const context=await browser.newContext({viewport:{width:320,height:660},hasTouch:true});
  const page=await context.newPage(), peer=await context.newPage();
  try {
    // The openings are live harbour passages that keep rotating in real time; the seasonal
    // voyage prescribes its own weather, so hold the carousel on the seeded noon breeze.
    await page.goto(game.href+'?test&seed=154');
    await page.evaluate(()=>window.LoneSailCover.stopDeparturePassages());
    await page.evaluate(()=>sailQA.Ledger.change(({fishMarket,navigation,freight})=>{
      navigation.tradeTrip={count:3,origin:'home',away:false};
      fishMarket.mealTrips={cape:3};
      fishMarket.hold={mackerel:{count:4,value:36,kg:5},skipjack:{count:2,value:36,kg:3}};
      fishMarket.stock={home:{offshore:{trip:3,count:8}}};
      freight.tradeSeason={byTrip:true,index:0,small:2,large:0};
    }));
    await market(page,'fishhold');
    assert.match(await page.locator('.market-board').innerText(),/春汛 · 起航港收近岸鱼/);
    assert.equal(await page.evaluate(()=>sailQA.Freight.tradeQuota('small').left),0,'等在港里不会恢复配额');
    await page.keyboard.press('Escape');
    // Start from a charted offshore fix. The whole return to the quay runs
    // through the normal helm, hull and pilot, including the inshore downshift.
    await page.evaluate(()=>{
      const {x,z}=sailQA.southernApproach, to=sailQA.HARBOURS[1];
      const heading=Math.atan2(sailQA.Globe.dx(to.x-x),to.z-z);
      sailQA.returnToVoyage({x,z,heading,ship:'sloop',u:1.8,v:0,area:.9,sheet:.8,autoTrim:true,hour:12,hourTgt:null});
      sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='晴朗'));
      sailQA.warm(.2);
    });
    await page.locator('#chart-open').click();
    await page.evaluate(()=>{
      const port=sailQA.HARBOURS.find(port=>port.id==='cape');
      sailQA.Chart.select(port);
      sailQA.PassagePilot.sync();
    });
    assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'cape');
    await page.locator('#passage-rate').selectOption('24');
    await page.locator('#passage-start').click();
    const voyage=await page.evaluate(()=>{
      const initial=sailQA.S.dist, rates=new Set();
      sailQA.Weather.jumpHour((sailQA.Weather.hour+12)%24);
      let ground=false;
      for(let i=0;i<15000 && sailQA.harbourAt()?.id!=='cape' && sailQA.PassagePilot.target;i++) {
        rates.add(sailQA.PassagePilot.effectiveRate);
        sailQA.advanceFrame(.05);
        ground ||= sailQA.Boat.ground>0;
      }
      return {port:sailQA.harbourAt()?.id,metres:sailQA.S.dist-initial,ground,
        rates:[...rates],period:sailQA.FishMarket.season(sailQA.Ledger.state).index};
    });
    assert.ok(voyage.port==='cape' && voyage.metres>1000 && !voyage.ground,JSON.stringify(voyage));
    assert.deepEqual(voyage.rates,[24,1]);
    await page.keyboard.down('s');
    try {
      for (let i=0;i<10;i++) {
        const landed=await page.evaluate(()=>{
          for(let j=0;j<50;j++) sailQA.advanceFrame(.05);
          return sailQA.Ledger.state.navigation.tradeTrip?.count===4;
        });
        if (landed) break;
      }
    } finally { await page.keyboard.up('s'); }
    await page.waitForFunction(()=>sailQA.Ledger.state.navigation.tradeTrip?.count===4);
    assert.equal(await page.evaluate(()=>sailQA.Freight.tradeQuota('small').left),2,'靠上第四趟，自营玻璃补货');
    await market(page);
    assert.ok(await page.locator('#market-order-soup').isEnabled(),'该饭馆交过一单，下一趟又可接');
    await market(page,'fishhold');
    assert.match(await page.locator('.market-board').innerText(),/夏汛 · 灯岬港收外海鱼/);
    assert.match(await page.locator('.market-hold').innerText(),/起航港 34 银币 ／ 灯岬港 33 银币/);
    assert.match(await page.locator('#market-season-sell-mackerel').innerText(),/45 银币/);
    const layout=await page.locator('#office-content').evaluate(desk=>({overflow:desk.scrollWidth-desk.clientWidth,
      taps:[...desk.querySelectorAll('[id^=market-season-sell-]')].every(el=>el.offsetHeight>=44),
      fullWidthCopy:[...desk.querySelectorAll('.market-season-row')].every(row=>
        row.querySelector('.port-copy').clientWidth>=row.clientWidth*.9)}));
    assert.deepEqual(layout,{overflow:0,taps:true,fullWidthCopy:true});
    if (process.env.SEASONAL_MARKET_SCREENSHOT) await page.screenshot({path:process.env.SEASONAL_MARKET_SCREENSHOT});

    // A peer listing a different lot must not use the same season's allowance.
    await peer.goto(game.href+'?test&seed=154');
    await peer.evaluate(async()=>{
      await sailQA.Ledger.ready;
      const port=sailQA.HARBOURS[1]; sailQA.Waves.originX=port.x; sailQA.Waves.originZ=port.z; sailQA.Boat.x=sailQA.Boat.z=0;
    });
    await market(peer,'fishhold');
    const buttons=await Promise.all([page.locator('#market-season-sell-mackerel').elementHandle(),
      peer.locator('#market-season-sell-skipjack').elementHandle()]);
    await Promise.all(buttons.map(b=>b.evaluate(button=>button.click())));
    await Promise.all([page,peer].map(tab=>tab.waitForFunction(()=>!sailQA.PortOffice.busy && sailQA.Ledger.state.fishMarket.lastTripSeasonSale===1)));
    const state=await page.evaluate(()=>({coins:sailQA.Ledger.state.coins,
      hold:Object.keys(sailQA.Ledger.state.fishMarket.hold),turn:sailQA.Ledger.state.finance.turn,
      posts:sailQA.Ledger.state.finance.entries.filter(e=>e.label==='鱼市航季收购').map(e=>e.amount)}));
    assert.equal(state.posts.length,1,'两标签只能结算一次季节加价');
    assert.deepEqual(state.posts,state.hold[0]==='skipjack'?[45]:[47]);
    assert.equal(state.coins,120+state.posts[0]);
    assert.equal(state.turn,0,'只有出海换季，并没有做任何付费货运');
    assert.equal(await page.locator('[id^=market-season-sell-]').count(),0);
    const stalePremium=await peer.evaluate(async()=>{
      const id=Object.keys(sailQA.Ledger.state.fishMarket.hold)[0], lot=sailQA.Ledger.state.fishMarket.hold[id];
      try {
        await sailQA.FishMarket.sell(id,lot,sailQA.FishMarket.bid(sailQA.Ledger.state,'cape','offshore',lot),'cape',
          {period:1,count:lot.count,bonus:12});
      } catch (err) {return err.message;}
      return '';
    });
    assert.match(stalePremium,/航季收购已变动/,'刷新普通价也不能再领同季加价');
    const exported=await page.evaluate(async()=>{
      const saved=sailQA.SaveArchive.parse(JSON.stringify(await sailQA.SaveArchive.snapshot())).account;
      return [saved.fishMarket.lastTripSeasonSale,sailQA.FishMarket.season(saved).index,saved.coins,saved.navigation.tradeTrip];
    });
    assert.deepEqual(exported,[1,1,state.coins,{count:4,origin:'cape',away:false}]);
    await page.reload(); await market(page,'fishhold');
    assert.match(await page.locator('.market-board').innerText(),/本季加价已用/);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),state.coins);
    console.log(`航季收购: ${voyage.metres.toFixed(1)} 米靠泊，普通价 34 / 33，灯岬港季价 45。并发仅收一次，备份保留期限。`);
  } finally {await context.close();}
}

async function checkMarketVoyage(browser) {
  const context=await browser.newContext({viewport:{width:950,height:700}});
  const errors=[];
  let caughtKg=0;
  try {
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(game.href+'?test&seed=154');
    await page.evaluate(()=>sailQA.Ledger.change(({fishMarket})=>{
      fishMarket.log={scad:{count:38,bestLength:.40,bestWeight:.74}};
    }));
    await market(page);
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold),{},'鱼谱记录不兑换成货物');
    assert.match(await page.locator('.market-menu .market-row').filter({has:page.locator('[id^=market-order-]')}).first().innerText(),/给刚靠岸的船工煮锅热汤/);
    await page.locator('#market-order-soup').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.order?.recipe==='soup');
    assert.ok(await page.locator('#market-deliver').isDisabled(),'缺少原料时不能交付');
    assert.match(await page.locator('.market-active-order').innerText(),/赏金 12 银币/,'接单后仍可查看赏金');
    await market(page,'tackle');
    await page.locator('#market-buy-selectedRod').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.rods.includes('surf'));
    assert.ok(await page.locator('#market-buy-selectedRod').isDisabled(),'同一根竿只购买一次');
    await page.locator('#market-selectedBait').focus();
    await page.locator('#market-selectedBait').selectOption('worm');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'market-selectedBait','换饵后保留键盘焦点');
    await page.locator('#market-buy-selectedBait').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.bait.worm===12);
    const afterShop=await page.evaluate(()=>sailQA.Ledger.state.coins);
    assert.equal(afterShop,120-68-6,'购买钓竿和六份沙蚕正确扣款');

    await page.keyboard.press('Escape');
    await ensureUnderway(page);
    await page.locator('#fish-open').click();
    await page.locator('#fish-kit').click();
    await page.locator('#fish-rod').selectOption('surf');
    assert.equal(await page.evaluate(()=>sailQA.Fishing.rod.range),22,'购买的远投竿实际装备');
    await page.locator('#fish-kit-done').click();
    const other=await context.newPage();
    other.on('pageerror',e=>errors.push(e.message));
    await other.goto(game.href+'?test&seed=154');
    await holdAccount(other);
    const startBait=await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait[sailQA.Fishing.baitId]);
    await page.locator('#fish-action').click();
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase==='ready' && !!sailQA.Fishing.pendingCast),true);
    assert.ok(await page.locator('#fish-journal').isDisabled(),'等待扣饵期间不能把图鉴盖在抛竿画面上');
    assert.ok(await page.locator('#fish-kit').isDisabled());
    await page.locator('#fish-open').click();
    await other.evaluate(()=>window.holdAccount=false);
    await page.evaluate(()=>sailQA.Ledger.reload());
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait[sailQA.Fishing.baitId]),startBait,'排队中收竿不会消耗饵');
    await page.locator('#fish-open').click();
    // Force a store abort after the throw was accepted. No bait or fish can
    // survive the rollback, and the actual reason is returned to the player.
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args) {
        const request=put.apply(this,args);
        IDBObjectStore.prototype.put=put;
        this.transaction.abort();
        return request;
      };
    });
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='ready' && !sailQA.Fishing.pendingCast && sailQA.Fishing.castError);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait[sailQA.Fishing.baitId]),startBait);
    const paidPhase=page.evaluate(()=>new Promise(resolve=>
      addEventListener('ledgerchange',()=>resolve(sailQA.Fishing.phase),{once:true})));
    await page.locator('#fish-action').click();
    assert.equal(await paidPhase,'cast','库存变更可见时钓线已经抛出');
    await page.locator('#fish-open').click(); await page.locator('#fish-open').click();
    // Use the first positive interval of the normal weighted draw for a reproducible small fish.
    await page.evaluate(()=>{
      const draw=sailQA.pickFeedingFish;
      sailQA.pickFeedingFish=(weight,random,pool)=>draw(weight,()=>0,pool);
    });
    const berth=await page.evaluate(()=>({x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),heading:sailQA.Boat.heading}));
    for(let count=1;count<=2;count++) {
      await cast(page,'float');
      await findBite(page,'float');
      if (count===2) await holdAccount(other);
      const caught=await land(page);
      assert.equal(caught.id,'sardine');
      caughtKg+=caught.weight;
      if (count===2) {
        const key=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith(sailQA.FishMarket.receiptPrefix)));
        assert.ok(key,'鱼已上岸但鱼舱写入待结算');
        assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).kg,key),caught.weight);
        // This voyage races the reopened tab to settle the same landed fish.
        await other.evaluate(()=>{window.settling=sailQA.FishMarket.restore()});
        await page.reload({waitUntil:'domcontentloaded'});
        // The game script, and sailQA with it, runs after the startup shell; the ledger is still loading then.
        await page.waitForFunction(()=>window.sailQA);
        await other.evaluate(()=>{window.holdAccount=false; return window.settling});
        assert.equal(await page.evaluate(async()=>{await sailQA.Ledger.ready; return sailQA.Ledger.state.fishMarket.hold.sardine?.count}),2,
          '航海账本就绪时已经加回待入舱鱼获');
        await checkCargoMass(page,caughtKg,'跨页重开仅入舱一次，船体增加实际鱼重');
        await ensureUnderway(page);
        await page.locator('#fish-open').click();
        assert.equal(await page.evaluate(()=>sailQA.Fishing.records.sardine.count),2,'立即重开，图鉴和鱼舱各有两尾');
        assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null,'确认入舱后撤下凭据');
      } else {
        await page.waitForFunction(n=>sailQA.Ledger.state.fishMarket.hold.sardine?.count===n,count);
        await page.locator('#fish-action').click();
      }
    }
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.worm),10);
    const keeps=await page.evaluate(()=>sailQA.Ledger.state.logbook.voyages.flatMap(v=>v.events).filter(e=>e.label==='留存沙丁鱼'));
    assert.equal(keeps.length,2,'两尾入舱各写一条留存日志，跨页结算不重复');
    assert.notEqual(keeps[0].id,keeps[1].id);
    await page.keyboard.press('Escape');
    const catchValue=await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold.sardine.value);

    // An unanchored boat drifts while a fish is played (fishing-smoke checks that drift), and two fights carry it out
    // of the harbour. Bring it back to the berth so both tabs can hand the same fish to the cook.
    await page.evaluate(b=>{
      sailQA.returnToVoyage({...b,ship:sailQA.Boat.ship.id,u:0,v:0,area:0,sheet:.8,autoTrim:true,hour:sailQA.Weather.hour,hourTgt:null});
      sailQA.warm(.1);
    },berth);
    await page.reload();
    await market(page);
    await market(other);
    assert.deepEqual(await Promise.all([page,other].map(tab=>tab.evaluate(()=>sailQA.harbourAt()?.id))),['home','home'],'两个标签页都在起航港交鱼');
    // Both tabs can see the same ticket before either submits it. Keep the two
    // original buttons so a quick cross-tab refresh cannot replace the second click.
    const deliverButtons=await Promise.all([page,other].map(tab=>tab.locator('#market-deliver').elementHandle()));
    await Promise.all(deliverButtons.map(b=>b.evaluate(button=>button.click())));
    await Promise.all([page,other].map(tab=>tab.waitForFunction(()=>!sailQA.PortOffice.busy &&
      !sailQA.Ledger.state.fishMarket.order && sailQA.Ledger.state.fishMarket.hold.sardine?.count===1)));
    const seller=(await page.locator('#office-status').innerText()).includes('沙丁鱼鲜汤端上桌了')?page:other;
    assert.match(await seller.locator('#office-status').innerText(),/沙丁鱼鲜汤端上桌了。掌勺付了 \d+ 银币/);
    assert.match(await page.locator('.market-served').innerText(),/沙丁鱼鲜汤/);
    if (process.env.MARKET_PHOTOS) {
      await seller.setViewportSize({width:390,height:844});
      await seller.screenshot({path:path.join(process.env.MARKET_PHOTOS,'饭馆端菜-竖屏.jpg'),quality:91});
    }
    await other.close();
    await page.keyboard.press('Escape');
    await checkCargoMass(page,caughtKg/2,'并发交付一尾只扣该批平均重量一次');
    await market(page,'fishhold');
    await page.locator('#market-sell-sardine').click();
    await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.hold.sardine);
    await page.keyboard.press('Escape');
    await checkCargoMass(page,0,'最后一尾售出后船体卸重');
    const mealBase=Math.round(catchValue/2);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),afterShop+12+Math.round(mealBase*1.15)+catchValue-mealBase,
      '饭馆按 115% 签约价交一尾，剩余一尾按本港现价出售');
    await page.reload();
    await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold),{});
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.order),null);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.lastDish.home),'沙丁鱼鲜汤');
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.worm),10);
    await page.goto(game.href+'?test&scene=polar-drift');
    await market(page);
    assert.ok(await page.locator('#market-order-grill').isDisabled(),'海上只能查看饭馆委托');
    await market(page,'tackle');
    assert.ok(await page.locator('#market-buy-selectedBait').isDisabled(),'海上不能购买饵料');
    await page.evaluate(()=>sailQA.Ledger.change(d=>{
      d.fishMarket.hold={sardine:{count:2,kg:.3125,value:11},scad:{count:1,kg:.25,value:5}};
      d.fishMarket.bait.sardine=0;
    }));
    await market(page,'fishhold');
    const cut='market-cut-sardine';
    assert.equal(await page.locator('#market-cut-scad').count(),0);
    await page.locator('#'+cut).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.bait.sardine===3);
    assert.match(await page.locator('#office-status').innerText(),/3 份沙丁鱼片/);
    await page.reload(); await market(page,'fishhold');
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold.sardine),{count:1,kg:.15625,value:5});
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.sardine),3,'切片结果和减重都写在同一份存档');
    await page.locator('#'+cut).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.fishMarket.bait.sardine===6);
    assert.equal(await page.locator('#'+cut).count(),0,'用完最后一尾后不再提供切饵');
    const phone=await browser.newPage({viewport:{width:320,height:568},hasTouch:true});
    await phone.goto(game.href+'?test&seed=154');
    await market(phone,'tackle');
    const layout=await phone.locator('#port-office').evaluate(panel=>{
      const content=panel.querySelector('#office-content');
      const targets=panel.querySelectorAll('#office-tabs button:not([hidden]),select');
      return {overflow:content.scrollWidth-content.clientWidth,
        tappable:Array.from(targets).every(el=>el.offsetWidth>=44 && el.offsetHeight>=44)};
    });
    assert.deepEqual(layout,{overflow:0,tappable:true},'窄屏页签与钓具选择可点按');
    await phone.close();
  } finally { await context.close(); }
  return {caughtKg,errors};
}

async function main() {
  const browser=await launchBrowser();
  try {
    const {caughtKg,errors}=await checkMarketVoyage(browser);
    await checkPrices(browser);
    await checkCurrentAccount(browser);
    await checkSeasonalBuyer(browser);
    assert.deepEqual(errors,[]);
    console.log('已验两次收竿入舱、购竿补饵、离港限制与重载。两港批价、供给冲击与恢复、旧报价拒绝、签约锁价和每趟饭馆限一单均通过。');
    console.log(`两尾鱼实重 ${caughtKg.toFixed(4)} kg；双标签交餐后 ${(caughtKg/2).toFixed(4)} kg，售空 0 kg。鱼舱与新票据合计 1.75 kg。`);
  } finally { await browser.close(); }
}
if (require.main===module) main().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={checkMarketVoyage};
