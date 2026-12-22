/* Exercise per-ship hull insurance, 30% total-value salvage + emergency loan, dual-track ship unlocks, scaled upgrades, seasonal trade quota, wave badges, and chart wreck pins. */
'use strict';
const {qaGameURL}=require('./qa-build.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {launchBrowser}=require('./browser.cjs');
const {chooseDesk,seasonedCaptain}=require('./fleet-fixture.cjs');

const game=qaGameURL(process.argv[2]);
const shots=process.env.CORE_SYSTEMS_SHOTS || '';

async function snap(page,name) {
  if (!shots) return;
  await fs.mkdir(shots,{recursive:true});
  await page.screenshot({path:path.join(shots,name+'.png')});
}

async function boot(page,query='?test') {
  await page.goto(game+query);
  await waitForVoyageFrame(page);
  await page.waitForFunction(()=>window.sailQA && sailQA.Ledger.loaded);
  await seasonedCaptain(page);
  await page.evaluate(()=>sailQA.render());
}

async function openOffice(page,tab) {
  if (!await page.locator('#port-office').evaluate(el=>el.open)) await page.locator('#port-open').click();
  await chooseDesk(page,tab);
}

async function main() {
  const browser=await launchBrowser();
  try {
    const context=await browser.newContext({viewport:{width:1120,height:760}});
    const page=await context.newPage(), other=await context.newPage(), errors=[];
    for (const tab of [page,other]) tab.on('pageerror',e=>errors.push(e.message));
    await boot(page);

    await assert.rejects(page.evaluate(()=>{
      const partial=sailQA.AccountSchema.fresh();
      delete partial.fleet.salvage;
      sailQA.AccountSchema.readAccount(partial);
    }),/fleet\.salvage/);
    // 1. Current accounts must round-trip through the ledger. Missing required
    // fields are rejected by AccountSchema, never filled in during load.
    await page.evaluate(async()=>{
      const account=sailQA.AccountSchema.fresh();
      account.coins=420;
      const id='squall-observation-v1/'+'a'.repeat(32), site=sailQA.WeatherSurvey.sites[0];
      account.weatherSurvey.receipt={id,port:'cape',gross:150,net:150,reading:{id:id+'/reading',site:site.id,
        x:site.x,z:site.z,hour:12,time:30,wind:8,from:90,waves:1.5,rain:.2,fog:.1}};
      account.shipyard.sloop={helm:1,rig:0,hull:0,condition:92,dye:'original',wardrobe:[]};
      await new Promise((resolve,reject)=>{
        const tx=sailQA.Ledger.db.transaction('accounts','readwrite');
        tx.objectStore('accounts').put(account,'captain');
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      });
    });
    await boot(page); await boot(other);
    const restoredAccount=await page.evaluate(()=>({
      coins:sailQA.Ledger.state.coins,
      surveyGross:sailQA.Ledger.state.weatherSurvey.receipt.gross,
      salvage:sailQA.Ledger.state.fleet.salvage,
      wrecks:sailQA.Ledger.state.navigation.wrecks,
      ncd:sailQA.Ledger.state.finance.noClaimStreak,
      penalty:sailQA.Ledger.state.finance.claimPenalty,
      tradeSeason:sailQA.Ledger.state.freight.tradeSeason,
      policy:sailQA.Shipyard.fit('sloop').policy
    }));
    assert.deepEqual(restoredAccount,{
      coins:420, surveyGross:150, salvage:{}, wrecks:[], ncd:0, penalty:0,
      tradeSeason:{index:0,small:0,large:0,offshore:0}, policy:null
    });
    // A cashed survey counts toward the lore track; later steps start without it.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.weatherSurvey.receipt=null;}));

    // 2. Check tier-scaled pricing & flood threshold formula.
    const scaling=await page.evaluate(()=>{
      const ship=id=>sailQA.FLEET.find(s=>s.id===id);
      return {
        sloop:[0,1,2].map(l=>sailQA.Shipyard.fittingPrice(ship('sloop'),'helm',l)),
        junk:[sailQA.Shipyard.fittingPrice(ship('junk'),'helm',0),sailQA.Shipyard.fittingPrice(ship('junk'),'rig',0),sailQA.Shipyard.fittingPrice(ship('junk'),'hull',0)],
        pearl:sailQA.Shipyard.fittingPrice(ship('black-pearl'),'rig',2),
        floods:[0,1,2,3].map(h=>sailQA.Shipyard.floodThreshold('junk',{junk:{...sailQA.Shipyard.standard,hull:h}}))
      };
    });
    assert.deepEqual(scaling,{sloop:[18,32,48],junk:[32,43,36],pearl:236,floods:[36,32,28,24]});

    // 3. Wave difficulty badges across freight, mail, and weather-survey.
    await openOffice(page,'freight');
    await page.locator('.freight-counter summary').click();
    assert.ok(await page.locator('#office-content .wave-rating').count()>=4,'Freight cards render wave ratings');
    await page.locator('.freight-counter').scrollIntoViewIfNeeded();
    await snap(page,'freight-waves');
    await openOffice(page,'mail');
    assert.ok(await page.locator('#office-content .wave-rating').count()>=1,'Mail card renders wave rating');
    await openOffice(page,'weather-survey');
    assert.ok(await page.locator('#office-content .wave-rating').count()>=1,'Weather survey renders wave rating');
    await page.keyboard.press('Escape');

    // 4. Dual-track fleet UI: check zero nested interactive controls & unlock via single branch OR direct buy.
    await page.keyboard.press('b');
    await page.waitForFunction(()=>document.querySelectorAll('#fleet canvas[data-drawn]').length===sailQA.FLEET.length);
    const nested=await page.evaluate(()=>document.querySelectorAll('.fleet-ship button, .fleet-ship details, .fleet-ship summary, .fleet-ship a').length);
    assert.equal(nested,0,'No nested interactive elements inside .fleet-ship buttons');
    await page.locator('.fleet-card[data-vessel="junk"] .ship-unlock summary').click();
    const unclipped=await page.evaluate(()=>[...document.querySelectorAll('.fleet-card')].every(card=>card.scrollHeight<=card.clientHeight+1));
    assert.equal(unclipped,true,'Every fleet card displays its full height without vertical clipping');
    await snap(page,'fleet-desktop');
    const junkBtn=page.locator('button[data-ship=junk]');
    assert.match(await junkBtn.innerText(),/商行直购 · 340/);
    // Direct purchase without any quest completed.
    await junkBtn.click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='junk' && sailQA.Ledger.state.coins===80);

    // Unlock 渡星 solely through 博物 branch (weatherSurvey receipt) without 领航 or 渔火.
    const catUnlock=await page.evaluate(()=>{
      const cat=sailQA.FLEET.find(s=>s.id==='catamaran');
      const before=sailQA.Shipyard.unlockStatus(cat,sailQA.Ledger.state);
      const after=sailQA.Shipyard.unlockStatus(cat,{...sailQA.Ledger.state,weatherSurvey:{active:null,receipt:{id:'x',port:'cape',gross:260,net:260}}});
      return {before:before.activePrice,after:after.activePrice,unlocked:after.unlocked};
    });
    assert.deepEqual(catUnlock,{before:680,after:480,unlocked:true});

    // 5. Upgrade 丹霞 (helm Lv1 = 32, hull Lv1 = 36, indigo dye = 28 -> total 336 -> 30% salvage = 101).
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=220; d.shipyard.junk={...sailQA.Shipyard.fit('junk',d.shipyard),name:'云帆号'};}));
    await openOffice(page,'shipyard');
    await page.locator('[data-shipyard="helm"]').click();
    await page.waitForFunction(()=>sailQA.Shipyard.fit('junk').helm===1);
    await page.locator('[data-shipyard="hull"]').click();
    await page.waitForFunction(()=>sailQA.Shipyard.fit('junk').hull===1);
    await page.locator('[data-shipyard="indigo"]').click();
    await page.waitForFunction(()=>sailQA.Shipyard.fit('junk').wardrobe.includes('indigo'));
    const quote=await page.evaluate(()=>sailQA.Shipyard.insuranceQuote(sailQA.Boat.ship,sailQA.Ledger.state));
    assert.deepEqual({hull:quote.hull,fittings:quote.fittings,dyes:quote.dyes,total:quote.total,salvageFee:quote.salvageFee,scrap:quote.scrap,premium:quote.premium},
      {hull:240,fittings:68,dyes:28,total:336,salvageFee:101,scrap:34,premium:21});

    // Concurrent insurance purchase across two tabs commits once.
    const insResults=await Promise.all([page,other].map(tab=>tab.evaluate(async premium=>{
      try { await sailQA.Shipyard.insure('home','junk',premium); return true; } catch { return false; }
    },quote.premium)));
    assert.deepEqual(insResults.sort(),[false,true]);
    await page.waitForFunction(()=>sailQA.Shipyard.policyOf('junk')?.remaining===4);
    await page.locator('.yard-policy-card').scrollIntoViewIfNeeded();
    await snap(page,'shipyard-policy');

    // Policy does NOT drain while parked (sailing sloop), DOES drain when settling aboard junk.
    const policyTick=await page.evaluate(()=>{
      const d=structuredClone(sailQA.Ledger.state);
      d.fleet.active='sloop';
      sailQA.Treasury.settle(d,36,'白鹭交单');
      const whileParked=d.shipyard.junk.policy.remaining;
      d.fleet.active='junk';
      sailQA.Treasury.settle(d,36,'丹霞交单');
      return {whileParked, afterActive:d.shipyard.junk.policy.remaining, streak:d.finance.noClaimStreak};
    });
    assert.deepEqual(policyTick,{whileParked:4,afterActive:3,streak:2});
    await page.keyboard.press('Escape');

    // 6. Insured shipwreck -> moves to salvage pool (30% of total = 101), keeps refits, penalty=2.
    await page.evaluate(()=>{ sailQA.VoyageSurvival.lose('横浪倾覆测试'); });
    await page.waitForFunction(()=>!!sailQA.Ledger.state.fleet.salvage.junk && !sailQA.Ledger.state.fleet.owned.junk);
    await page.evaluate(()=>sailQA.VoyageSurvival.report());
    await page.locator('#wreck-return').waitFor();
    assert.match(await page.locator('#wreck-badge').innerText(),/已投保 · 登记待打捞/);
    assert.match(await page.locator('#wreck-loss').innerText(),/101/);
    await page.locator('#wreck-return').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='sloop' && !document.getElementById('wreck-report').open);

    // Cannot purchase duplicate 丹霞 while awaiting salvage.
    assert.ok(await page.evaluate(()=>sailQA.Shipyard.board(sailQA.FLEET.find(s=>s.id==='junk'),true).then(()=>false,()=>true)));

    // 7. Salvage emergency loan when short on coins (21 on hand, need 101 -> borrow 80, fee 8 -> debt 88).
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=21;}));
    await openOffice(page,'finance');
    await page.locator('.treasury-insurance').scrollIntoViewIfNeeded();
    await snap(page,'treasury-salvage');
    await page.locator('[data-office-key="treasury-salvage-loan-junk"]').click();
    await page.locator('#decision-accept').click();
    await page.waitForFunction(()=>!!sailQA.Ledger.state.fleet.owned.junk && !sailQA.Ledger.state.fleet.salvage.junk);
    const raised=await page.evaluate(()=>({
      coins:sailQA.Ledger.state.coins,
      debt:sailQA.Ledger.state.finance.debt,
      loanKind:sailQA.Ledger.state.finance.loan.kind,
      fit:sailQA.Shipyard.fit('junk'),
      penalty:sailQA.Ledger.state.finance.claimPenalty
    }));
    assert.equal(raised.coins,0);
    assert.equal(raised.debt,88);
    assert.equal(raised.loanKind,'salvage');
    assert.equal(raised.fit.condition,25);
    assert.equal(raised.fit.helm,1);
    assert.equal(raised.fit.hull,1);
    assert.equal(raised.fit.name,'云帆号');
    assert.deepEqual(raised.fit.wardrobe,['indigo']);
    assert.equal(raised.fit.policy,null);
    assert.equal(raised.penalty,2);

    // 8. Re-insure with +20% claim penalty -> ceil(336 * 0.06 * 1.2) = 25 -> penalty decrements 2 -> 1.
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=200; d.finance.debt=0; d.finance.loan=null; d.finance.loanId=0;}));
    const penalizedQuote=await page.evaluate(()=>sailQA.Shipyard.insuranceQuote(sailQA.FLEET.find(s=>s.id==='junk'),sailQA.Ledger.state));
    assert.equal(penalizedQuote.premium,25);
    await page.locator('[data-office-key="insure-junk"]').click();
    await page.waitForFunction(()=>sailQA.Shipyard.policyOf('junk')?.remaining===4 && sailQA.Ledger.state.finance.claimPenalty===1);

    // Board, wreck again, then forfeit salvage for 10% scrap (34) + permanent chart wreck pin.
    await page.keyboard.press('Escape');
    await page.keyboard.press('b');
    await page.locator('button[data-ship=junk]').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='junk');
    await page.evaluate(()=>{ sailQA.VoyageSurvival.lose('二次试浪'); });
    await page.waitForFunction(()=>!!sailQA.Ledger.state.fleet.salvage.junk);
    await page.evaluate(()=>sailQA.VoyageSurvival.report());
    await page.locator('#wreck-return').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='sloop' && !document.getElementById('wreck-report').open);
    const beforeScrap=await page.evaluate(()=>sailQA.Ledger.state.coins);
    await page.keyboard.press('b');
    await page.locator('[data-office-key="fleet-salvage-forfeit-junk"]').click();
    await page.locator('#decision-accept').click();
    await page.waitForFunction(()=>!sailQA.Ledger.state.fleet.salvage.junk && sailQA.Ledger.state.navigation.wrecks.length===1);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),beforeScrap+34);
    await page.keyboard.press('Escape');

    // Open sea chart to confirm wreck pin draws cleanly without errors.
    await page.locator('#chart-open').click();
    await page.evaluate(()=>sailQA.Chart.draw());
    await page.keyboard.press('Escape');

    // 9. Seasonal trade quota (small cap = 2 per four trips, resets four trips later).
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=400; d.navigation.tradeTrip={count:4,origin:'home',away:false}; d.freight.tradeSeason=sailQA.AccountSchema.fresh().freight.tradeSeason;}));
    for (let i=0;i<2;i++) {
      await page.evaluate(async()=>{
        await sailQA.Freight.start('trade',{size:'small',insured:false,origin:'home'});
        await sailQA.Freight.cancel(sailQA.Ledger.state.freight.cargo.id);
      });
    }
    assert.ok(await page.evaluate(()=>sailQA.Freight.start('trade',{size:'small',insured:false,origin:'home'}).then(()=>false,()=>true)),
      'Third small trade lot in the same season must be rejected');
    await openOffice(page,'freight');
    if (!await page.locator('[data-office-key=buy-glass]').isVisible()) await page.locator('.freight-counter summary').click();
    assert.ok(await page.locator('[data-office-key=buy-glass]').isDisabled());
    assert.match(await page.locator('[data-office-key=buy-glass]').innerText(),/售罄/);
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.navigation.tradeTrip.count=8;}));
    await page.waitForFunction(()=>!document.querySelector('[data-office-key=buy-glass]').disabled);

    // 10. Mobile viewport (390x844 touch) overflow & 44px tap target check on #fleet.
    const mobileCtx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const mPage=await mobileCtx.newPage();
    mPage.on('pageerror',e=>errors.push(e.message));
    await boot(mPage);
    await mPage.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=500; d.fleet.owned.junk=true;}));
    await mPage.keyboard.press('b');
    await mPage.waitForFunction(()=>document.querySelectorAll('#fleet canvas[data-drawn]').length===sailQA.FLEET.length);
    await snap(mPage,'fleet-mobile');
    const mobileCheck=await mPage.evaluate(()=>{
      const dialog=document.getElementById('fleet'), box=dialog.getBoundingClientRect();
      const buttons=[...dialog.querySelectorAll('.ship-insure-btn, .ship-unlock summary')];
      const unclipped=[...dialog.querySelectorAll('.fleet-card')].every(card=>card.scrollHeight<=card.clientHeight+1);
      return {
        overflow:dialog.scrollWidth>dialog.clientWidth+1,
        withinViewport:box.width<=window.innerWidth+1,
        unclipped,
        tapHeights:buttons.map(el=>Math.round(el.getBoundingClientRect().height))
      };
    });
    assert.equal(mobileCheck.overflow,false,'Mobile fleet dialog has no horizontal overflow');
    assert.equal(mobileCheck.withinViewport,true);
    assert.equal(mobileCheck.unclipped,true,'Mobile fleet cards are never vertically clipped');
    assert.ok(mobileCheck.tapHeights.length>0 && mobileCheck.tapHeights.every(h=>h>=44),
      'Coarse-pointer fleet controls meet 44px height: '+JSON.stringify(mobileCheck.tapHeights));
    await mobileCtx.close();

    assert.deepEqual(errors,[]);
    console.log('Core systems smoke passed: required fields and account reload, dual-track unlocks, scaled refits, per-ship insurance + NCD/penalty, 30% total-value salvage + emergency loan, forfeit + chart wreck pin, seasonal quota, wave ratings, and mobile 44px targets.');
  } finally { await browser.close(); }
}

main().catch(err=>{ console.error(err); process.exitCode=1; });
