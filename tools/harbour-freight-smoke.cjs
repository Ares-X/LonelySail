/* Sail both piers under long frames and settle each delivery once across tabs. */
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {grantFixtureHull,ensureUnderway,seasonedCaptain}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {runBrowserSmoke} = require('./browser.cjs');
const url=qaGameURL(process.argv[2])+'?test&seed=9848';

// The game script starts once the GPU device is open, so sailQA appears a moment after load.
async function ledgerReady(page) {
  await page.waitForFunction(()=>window.sailQA?.Ledger);
  await page.evaluate(()=>sailQA.Ledger.ready);
}
async function office(page) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
}
async function loadCargo(page,kind) {
  const accept=page.locator('[data-office-key=accept-'+kind+']');
  if (!await accept.isVisible()) await page.locator('.freight-counter summary').click();
  await accept.click();
  await page.waitForFunction(k=>sailQA.Ledger.state.freight.cargo?.kind===k,kind);
}
async function sail(page,destination) {
  if (destination==='home') await page.getByRole('button',{name:'循标出港'}).click();
  else {
    if (await page.locator('#port-office').evaluate(el=>el.open)) await page.keyboard.press('Escape');
    await page.locator('#chart-open').click();
    await page.locator('#passage-start').click();
  }
  for (let batch=0;batch<40;batch++) {
    const reached=await page.evaluate(id=>{
      const cargo=sailQA.Freight.current(), clock=sailQA.S.simT, elapsed=cargo.elapsed;
      const completed=sailQA.Ledger.state.freight.completed, coins=sailQA.Ledger.state.coins;
      const intervals=[.1,.25,.5,5.5,5.5];
      let arrived=false;
      // A fast passage can take several physics steps per displayed frame.
      const update=sailQA.updateBoat;
      sailQA.updateBoat=function(boat,...args) {
        const slam=update(boat,...args);
        if (boat.ground>0 || sailQA.Islands.heightAt(boat.x,boat.z)>=0)
          throw Error('循标船在长帧中触岸');
        return slam;
      };
      try {
        const roadstead=sailQA.byId('southern-approach'), pilot=sailQA.byId('passage-start');
        for (let i=0;i<100 && !arrived;i++) {
          sailQA.advanceFrame(intervals[i%intervals.length]);
          arrived=sailQA.harbourAt()?.id===id;
          // Across the bay the quay can lie to windward. As a skipper would when the pilot
          // hands back, stand out to the southern roadstead, then mark the quay again.
          if (!arrived && !sailQA.PassagePilot.target && !roadstead.hidden) { roadstead.click(); pilot.click(); }
        }
      } finally { sailQA.updateBoat=update; }
      if (Math.abs((sailQA.S.simT-clock)-(cargo.elapsed-elapsed))>1e-6)
        throw Error('运单累计的航行时间与实际模拟时间不符');
      if (sailQA.Ledger.state.freight.completed!==completed || sailQA.Ledger.state.coins!==coins)
        throw Error('递交前运单已结算');
      return arrived;
    },destination);
    if (reached) return;
  }
  throw Error('未能按航标驶抵 '+destination+' · '+await page.locator('#route').innerText());
}
async function pierView(page) {
  return page.evaluate(()=>{
    sailQA.render();
    const canvas=sailQA.canvas, sample=document.createElement('canvas');
    sample.width=canvas.width; sample.height=canvas.height;
    const ctx=sample.getContext('2d'); ctx.drawImage(canvas,0,0);
    const lamps=[.334,.7].map(x=>{
      const pixels=ctx.getImageData(Math.round((x-.035)*sample.width),Math.round(.43*sample.height),
        Math.ceil(.07*sample.width),Math.ceil(.16*sample.height)).data;
      let lit=0;
      for (let i=0;i<pixels.length;i+=4) if (pixels[i+1]>160 && pixels[i+1]-pixels[i]>26) lit++;
      return lit;
    });
    return {jpeg:canvas.toDataURL('image/jpeg',.94).split(',')[1],lamps};
  });
}
async function merchantTrips(page,other,opening) {
  const buy=page.locator('[data-office-key=buy-glass]');
  if (!await buy.isVisible()) await page.locator('.freight-counter summary').click();
  assert.ok(await page.locator('#trade-size option[value=large]').isDisabled());
  const stale=await other.evaluate(()=>sailQA.Freight.start('trade',{size:'large',insured:false,origin:'home'}).then(()=>false,()=>true));
  assert.ok(stale,'未满三期不能买整舱');
  await buy.click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo?.kind==='trade');
  const terms=await page.evaluate(()=>sailQA.Freight.current().terms);
  assert.ok(await page.evaluate(()=>{
    for (const size of Object.keys(sailQA.Freight.lots)) {
      const insured=sailQA.Freight.terms(size,true);
      let previous=-1;
      for (let step=0;step<=10000;step++) {
        const {gross}=sailQA.Freight.proceeds(insured,step/10000);
        if (gross<previous) return false;
        previous=gross;
      }
    }
    return true;
  }),'任何完好度下故意增加货损都无法多领银币');
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),opening-terms.cost);
  await page.reload();
  await ledgerReady(page);
  await office(page);
  await page.getByRole('button',{name:'接续运单'}).click();
  await page.waitForFunction(()=>!!sailQA.Freight.current());
  assert.deepEqual(await page.evaluate(()=>sailQA.Freight.current().terms),terms,'重开后保留锁定的买价与收购价');
  await sail(page,'cape');
  // Arriving with cargo for this quay opens the office on the freight page, marked as business.
  await page.locator('#port-open').click();
  assert.deepEqual(await page.locator('[data-office=freight]').evaluate(b=>[b.getAttribute('aria-pressed'),b.hasAttribute('data-due')]),['true',true]);
  await page.locator('[data-office=freight]').click();
  const first=await page.evaluate(()=>sailQA.Freight.proceeds(sailQA.Freight.current().terms,sailQA.Freight.current().condition));
  await page.getByRole('button',{name:'交货收款'}).click();
  await page.waitForFunction(()=>sailQA.Ledger.state.finance.turn===3);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),opening+first.profit);
  assert.ok(first.profit>48,'安全自营航次比免费玻璃委托多获利');

  if (!await buy.isVisible()) await page.locator('.freight-counter summary').click();
  await page.locator('#trade-size').selectOption('large');
  await page.locator('[data-office-key=trade-insure]').click();
  assert.match(await buy.innerText(),/174/);
  await buy.click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo?.kind==='trade');
  const insured=await page.evaluate(()=>sailQA.Freight.current().terms);
  assert.equal(insured.cost+insured.premium,174);
  await sail(page,'home');
  // Repeated heavy wave impacts run through the same cargo-damage function as a storm at sea.
  const damaged=await page.evaluate(()=>{
    for (let i=0;i<1500;i++) sailQA.Freight.update(1/30,2.2);
    const c=sailQA.Freight.current(), result=sailQA.Freight.proceeds(c.terms,c.condition);
    return {id:c.id,condition:c.condition,...result};
  });
  assert.equal(damaged.condition,0);
  assert.deepEqual([damaged.sale,damaged.claim,damaged.profit],[24,76,-74]);
  await office(page);
  assert.match(await page.locator('.trade-terms').innerText(),/预计亏 74/);
  await page.getByRole('button',{name:'交货收款'}).click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo===null);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),opening+first.profit+damaged.profit);
  assert.ok(await other.evaluate(id=>sailQA.Freight.deliver(id).then(()=>false,()=>true),damaged.id),'货款与互保只付一次');

  await page.locator('#trade-size').selectOption('small');
  await buy.click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo?.kind==='trade');
  const afterBuy=await page.evaluate(()=>sailQA.Ledger.state.coins);
  const id=await page.evaluate(()=>sailQA.Freight.current().id);
  assert.ok(await other.evaluate(id=>sailQA.Freight.cancel(id).then(()=>false,()=>true),id),'另一标签页不能丢弃在途的货物');
  await page.getByRole('button',{name:'放弃货物'}).click();
  await page.locator('#decision').getByRole('button',{name:'取消'}).click();
  assert.ok(await page.evaluate(()=>!!sailQA.Ledger.state.freight.cargo));
  await page.getByRole('button',{name:'放弃货物'}).click();
  await page.locator('#decision-accept').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo===null);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),afterBuy,'弃货的货本和保费不能取回');
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.finance.turn),4,'弃货不增长商誉');
  return {available:afterBuy,safeProfit:first.profit,wreckProfit:damaged.profit,indemnity:damaged.claim};
}
async function offshoreTrips(page) {
  const open = async () => {
    if (!await page.locator('#port-office').evaluate(el=>el.open)) await office(page);
  };
  const accept=page.locator('[data-office-key=accept-offshore]');
  const card=page.locator('.cargo-offer').filter({has:accept});
  const placeAndDeliver=()=>page.evaluate(async()=>{
    const {Boat,Weather,Globe,Ledger,Freight}=sailQA;
    const place=mark=>{Boat.x+=Globe.dx(mark.x-Weather.absX()); Boat.z+=mark.z-Weather.absZ();};
    const cargo=Freight.current();
    place(Freight.nextMark(cargo));
    await Freight.recordWaypoint(cargo);
    place(Freight.nextMark(Freight.current()));
    await Freight.deliver(cargo.id);
    return Ledger.state.freight.voyages.offshore.pay;
  });
  const glass=await page.evaluate(()=>sailQA.Freight.tradeQuota('small').left);
  for (const [quote,pay,left] of [['105–210',210,2],['45–90',90,1]]) {
    await open();
    assert.match(await card.innerText(),new RegExp(quote+' 银币'));
    assert.match(await card.innerText(),new RegExp('本航季剩 '+left+' / 2 单'));
    await loadCargo(page,'offshore');
    assert.equal(await placeAndDeliver(),pay);
  }
  await open();
  assert.equal(await accept.isDisabled(),true);
  assert.equal(await accept.innerText(),'本航季已接满');
  assert.match(await page.evaluate(()=>sailQA.Freight.start('offshore').then(()=>'',err=>err.message)),/本航季外运委托已接满/);
  assert.equal(await page.evaluate(()=>sailQA.Freight.tradeQuota('small').left),glass);
}
async function mixedIceReceipt(browser) {
  const page=await browser.newPage();
  try {
    await page.goto(url+'&voyage=free&nostart');
    await ledgerReady(page);
    await page.waitForFunction(()=>sailQA.rendererReady && sailQA.VoyageSurvival.loaded);
    await office(page);
    await loadCargo(page,'glacier-ice');
    await page.locator('#port-office .panel-close').click();

    // Feed the real ice and crest callbacks at the charted route, without sailing or rendering this fixture.
    await page.evaluate(()=>{
      sailQA.S.simT+=1316;
      sailQA.Freight.update(1316,.2);
    });
    await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo?.elapsed===1316 && !sailQA.Freight.saving);
    await page.evaluate(()=>{
      const {Boat,Freight,HARBOURS,S,VoyageSurvival,Waves}=sailQA, [home,cape]=HARBOURS;
      Object.assign(Boat,{x:(home.x+cape.x)/2-Waves.originX,z:(home.z+cape.z)/2-Waves.originZ,
        heading:0,area:1,u:1.2,v:0,roll:0,rv:0});
      S.simT+=9.875; Freight.update(9.875,.2);
      // Same order as the normal frame: strike enqueues the hull/hold change, then freight reaches its checkpoint.
      VoyageSurvival.observe({id:'mixed-ice-receipt',height:3.1,bearing:Math.PI/2,seconds:0,required:10.8,impact:true},.02);
      S.simT+=.125; Freight.update(.125,.2);
    });
    await page.waitForFunction(()=>!sailQA.Freight.saving && sailQA.Ledger.state.freight.cargo?.elapsed===1326 &&
      sailQA.Ledger.state.navigation.crests.includes('mixed-ice-receipt'));
    await page.evaluate(()=>{
      const {Boat,HARBOURS,Waves}=sailQA, cape=HARBOURS.find(port=>port.id==='cape');
      Object.assign(Boat,{x:cape.x-Waves.originX,z:cape.z-Waves.originZ});
    });
    await office(page);
    await page.getByRole('button',{name:'交货收款'}).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.freight.completed===1);
    await page.waitForFunction(()=>document.querySelector('#office-status').textContent.includes('交货收入'));
    assert.match(await page.locator('#office-status').innerText(), /原运费 47 银币 · 多重货损（含破浪），货损少付 2 银币 · 交货收入 45 银币/);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),165);
  } finally { await page.close(); }
}
// Read the very same berth state in both languages without taking another physics or delivery step.
async function checkEnglishQuay(page,label,hint) {
  await page.keyboard.press('h');
  const help=page.locator('#help');
  await help.locator('button[data-manual="settings"]').click();
  const language=help.locator('#game-language');
  const repaint=()=>page.evaluate(()=>sailQA.Chart.updateRoute(sailQA.Chart.lastPilot));
  await language.selectOption('en');
  await repaint();
  const quay=page.locator('#quay-deliver');
  assert.equal(await quay.getAttribute('lang'),'en');
  assert.equal(await quay.locator('span').textContent(),label);
  assert.match(await page.locator('#route').textContent(),hint);
  await language.selectOption('zh');
  await repaint();
  await page.keyboard.press('Escape');
}
async function overshoot(page) {
  await page.keyboard.press('Escape');
  await page.locator('#chart-open').click();
  await page.locator('#passage-start').click();
  const leg=phase=>page.evaluate(phase=>{
    const {step,harbourAt,PassagePilot,Chart,Boat,S}=sailQA;
    const start=S.simT;
    const moving=()=>phase==='sail' ? PassagePilot.target : phase==='miss' ? harbourAt() : !harbourAt();
    const limit=phase==='sail'?2400:120;
    let grounded=false;
    for (let i=0;i<limit*20 && moving();i++) {
      step(.05,0); grounded ||= Boat.ground>0;
    }
    step(.1); Chart.updateRoute();
    return {port:harbourAt()?.id,grounded,elapsed:S.simT-start};
  },phase);
  const first=await leg('sail');
  assert.ok(first.port==='cape' && !first.grounded,JSON.stringify(first));
  assert.match(await page.locator('#route').innerText(),/收帆减速/);
  await checkEnglishQuay(page,'Deliver pilot lamps',/Lower sail to slow down/);
  await page.keyboard.down('w');
  const miss=await leg('miss');
  await page.keyboard.up('w');
  // Holding W for two minutes past the berth can run on to the far bank.
  assert.ok(!miss.port,JSON.stringify(miss));
  assert.match(await page.locator('#quay-deliver').innerText(),/收缆回泊/);
  await checkEnglishQuay(page,'Haul back to berth',/You passed the berth/);
  await page.keyboard.press('j');
  await page.evaluate(()=>sailQA.Chart.updateRoute(sailQA.Chart.lastPilot));
  assert.match(await page.locator('#quay-deliver').innerText(),/松缆/);
  await checkEnglishQuay(page,'Release line',/Steer to take over/);
  const back=await leg('back');
  assert.ok(back.port==='cape' && !back.grounded && back.elapsed<=120,JSON.stringify(back));
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.freight.completed),0);
  await page.keyboard.press('j');
  await page.locator('#quay-reply').waitFor();
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.freight.completed),1);
}
runBrowserSmoke(async browser=>{
    // The same letter in a free voyage must leave the choice of departure to the skipper.
    const free=await browser.newPage();
    await free.goto(url+'&voyage=free&nostart');
    await ledgerReady(free);
    await office(free);
    await loadCargo(free,'glass');
    await free.locator('#port-office[open] [data-office-key=pilot]').waitFor();
    assert.ok(await free.locator('#shore-open').isVisible());
    await free.close();
    const late=await browser.newPage();
    await late.goto(url.replace('9848','17')+'&voyage=free');
    await ensureUnderway(late);
    await office(late);
    await loadCargo(late,'glass');
    await overshoot(late);
    await late.close();
    await mixedIceReceipt(browser);

    const context=await browser.newContext({viewport:{width:1080,height:720}});
    // The QA host cannot send to GA4. Capture the real game owners' notifications instead.
    await context.addInitScript(()=>{
      window.analyticsProgress=[];
      window.recordLonelySailProgress=action=>window.analyticsProgress.push(action);
      window.recordLonelySailMode=mode=>{window.analyticsMode=mode;};
    });
    const page=await context.newPage(), other=await context.newPage(), errors=[];
    for (const tab of [page,other]) {
      tab.on('pageerror',e=>errors.push(e.message));
      // The second tab watches the pier through a fixed lens from a voyage already
      // at sea. Keep the departure cover's offset composition on the departing tab.
      await tab.goto(tab===other ? url+'&nostart' : url);
      await ledgerReady(tab);
    }
    await office(page);
    await loadCargo(page,'glass');
    assert.ok(await page.locator('#quay-deliver').isHidden(),'刚出港不能把引航灯交给对岸');
    await other.waitForFunction(()=>sailQA.Ledger.state.freight.cargo?.kind==='glass');
    await other.evaluate(()=>{
      sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='晴朗'));
      sailQA.Weather.hour=21; sailQA.Weather.hourTgt=null; sailQA.Weather.paused=true; sailQA.warm(.3);
      // The lens stands just off the cape berth, across the bay from this tab's boat.
      const cape=sailQA.HARBOURS.find(port=>port.id==='cape'), x=cape.x-sailQA.DEPARTURE.x, z=cape.z-sailQA.DEPARTURE.z;
      Object.assign(sailQA.Cam,{mode:3,dbgPos:[x+4,6.1,z-2],dbgTgt:[x-29,4.9,z+23],dbgFov:39}); sailQA.Cam.update(0);
    });
    const darkPier=await pierView(other);
    await office(other);
    assert.ok(await other.getByRole('button',{name:'交货收款'}).isDisabled());
    const id=await page.evaluate(()=>sailQA.Ledger.state.freight.cargo.id);
    await sail(page,'cape');
    await page.evaluate(()=>sailQA.warm(.7));
    assert.equal(await page.evaluate(()=>window.analyticsMode),'story');
    assert.ok(await page.evaluate(()=>window.analyticsProgress.includes('moor')),'A real arrival reaches the progress hook');
    assert.ok(await page.evaluate(()=>!window.analyticsProgress.includes('contract')),'Arrival alone is not a paid contract');
    await page.locator('#quay-deliver').waitFor();
    assert.match(await page.locator('#quay-deliver').innerText(),/递上引航灯/);
    assert.ok(await page.locator('#passage-helm').isHidden(),'到栈桥时引水员交还了船舵');
    // Give a skipper time to read the handover before pressing J.
    const berth=await page.evaluate(()=>{
      for(let i=0;i<900;i++) sailQA.advanceFrame(1/30);
      return {port:sailQA.harbourAt()?.id,canvas:sailQA.Boat.area,ground:sailQA.Boat.ground};
    });
    assert.deepEqual(berth,{port:'cape',canvas:0,ground:0});
    const lens=await page.evaluate(()=>({...sailQA.Freight.current(),fee:sailQA.Freight.payment(sailQA.Freight.current())}));
    await page.keyboard.press('j');
    await page.locator('#quay-reply').waitFor();
    assert.match(await page.locator('#quay-reply').innerText(),/阿岚.*试两下灯/);
    assert.ok(await page.locator('#quay-deliver').isHidden(),'交出的货不能再交');
    const signal=await page.evaluate(()=>{
      const readings=[];
      for (const time of [.3,1.4,2.3,4.2]) {
        while (sailQA.S.simT<sailQA.Freight.litAt+time) sailQA.step(1/30,0);
        readings.push(sailQA.Freight.lampSignal()>.5);
      }
      return readings;
    });
    assert.deepEqual(signal,[true,false,true,false],'守灯人的试灯有两次独立的明灭');
    await page.waitForFunction(()=>sailQA.Ledger.state.freight.completed===1);
    assert.ok(await page.evaluate(()=>sailQA.Ledger.state.freight.lensInstalled));
    await other.waitForFunction(()=>sailQA.Ledger.state.freight.cargo===null);
    const litPier=await pierView(other);
    for (let i=0;i<2;i++) assert.ok(litPier.lamps[i]>darkPier.lamps[i]+10,'交货后两盏绿灯各自亮起');
    if (process.env.FREIGHT_PHOTOS) {
      for (const [name,jpeg] of [['交货前',darkPier.jpeg],['交货后',litPier.jpeg]]) {
        await fs.writeFile(path.join(process.env.FREIGHT_PHOTOS,'灯岬栈桥-'+name+'.jpg'),Buffer.from(jpeg,'base64'));
      }
    }
    const rejected=await other.evaluate(async id=>{try {await sailQA.Freight.deliver(id);return false;} catch {return true;}},id);
    assert.ok(rejected,'已结清的运单不会重复入账');
    assert.equal(await page.evaluate(()=>window.analyticsProgress.filter(type=>type==='contract').length),1,'The successful payer records the completion after commit');
    assert.equal(await other.evaluate(()=>window.analyticsProgress.filter(type=>type==='contract').length),0,'Reloading another tab or a rejected delivery does not record completion');
    await office(page);
    await loadCargo(page,'mail');
    await sail(page,'home');
    await office(page);
    const mail=await page.evaluate(()=>({...sailQA.Freight.current(),fee:sailQA.Freight.payment(sailQA.Freight.current())}));
    await page.getByRole('button',{name:'交货收款'}).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.freight.completed===2);
    await page.reload();
    await ledgerReady(page);
    const coins=await page.evaluate(()=>sailQA.Ledger.state.coins);
    assert.equal(coins,120+lens.fee+mail.fee);

    await office(page);
    await loadCargo(page,'mail');
    await page.reload();
    await ledgerReady(page);
    await office(page);
    await page.getByRole('button',{name:'接续运单'}).click();
    await page.waitForFunction(()=>!!sailQA.Freight.current());
    assert.equal(await page.evaluate(()=>sailQA.Freight.payment({...sailQA.Freight.current(),elapsed:sailQA.Freight.mailMinutes*60+1})),20);
    await page.getByRole('button',{name:'撤单',exact:true}).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo===null);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),coins);
    await page.keyboard.press('Escape');
    await grantFixtureHull(page,'junk');
    await page.keyboard.press('b');
    await page.locator('[data-ship=junk]').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='junk');
    await seasonedCaptain(page);
    await office(page);
    const merchant=await merchantTrips(page,other,coins);
    // Competing quotes must read the committed balance, including when one sale is rejected.
    const spend=tab=>tab.evaluate(async price=>{
      try {
        await sailQA.Ledger.change(d=>{if (d.coins<price) throw Error('余额不足'); d.coins-=price;});
        return true;
      } catch {return false;}
    },merchant.available);
    assert.deepEqual((await Promise.all([spend(page),spend(other)])).sort(),[false,true]);
    await other.waitForFunction(()=>sailQA.Ledger.state.coins===0);
    await page.waitForFunction(()=>sailQA.Ledger.state.coins===0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({lensSeconds:lens.elapsed,lensCondition:lens.condition,lensFee:lens.fee,
      mailSeconds:mail.elapsed,mailFee:mail.fee,coinsAfterTwoTrips:coins,merchant}));
});
