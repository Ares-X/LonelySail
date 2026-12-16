/* Upgrade a pre-finance save, sail a paid contract and reconcile the same loan across two tabs. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {installCrestHelm} = require('./crest-helm.cjs');
const replay=process.argv.includes('--crest');
const game=pathToFileURL(path.resolve(process.argv.slice(2).find(arg=>arg!=='--crest') || qaGamePath())).href;

async function openOffice(page,tab) {
  if (!await page.locator('#port-office').evaluate(el=>el.open)) await page.locator('#port-open').click();
  await page.locator('[data-office='+tab+']').click();
}
async function load(page,scene='') {
  await page.goto(game+'?test'+scene);
  await page.waitForFunction(()=>window.sailQA);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
}
// #997 moved the bank 12,785 m north. Replay the same relative fix from
// 8ef334e7 at t=6605 and let the actual local weather and fronts take over.
// The two-port mail run below still has to complete all four deliveries.
async function crossSea(browser) {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await load(page,'&voyage=free&seed=2');
  await ensureUnderway(page);
  await installCrestHelm(page);
  const trip=await page.evaluate(async()=>{
    const {Boat,S,VoyageSurvival,Weather,Waves,sleeperBank,chartLeg,angWrap}=sailQA;
    await VoyageSurvival.relocate({x:sleeperBank.x-32.79764,z:sleeperBank.z+872.96627,heading:-4.502902});
    S.simT=6605; S.wt=6604.5; Weather.hour=8.163929;
    Weather.setOverride(-1); Weather.advancePreview(300); Weather.init();
    Waves.aim(Weather.windBearing(Weather.cur.storm));
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
    Waves.update(S.simT);
    Object.assign(Boat,{u:3.029597,v:-1.527586,area:.76,sheet:1.179245,yawRate:.064843});
    const log={};
    addEventListener('keydown',e=>{
      if (log.warning && ['KeyA','KeyD'].includes(e.code)) log.reaction??=S.simT-log.warning.time;
    });
    for(let i=0;i<30*25;i++){
      sailQA.step(1/30,0);
      const w=VoyageSurvival.lookout;
      if (w?.id==='abyss:470') {
        const angle=Math.abs(angWrap(w.bearing-Boat.heading))*180/Math.PI;
        if (!log.warning) {
          // The old quay in the same frame as the recorded bank.
          const range=chartLeg(Weather.absX(),Weather.absZ(),sleeperBank.x+1345,sleeperBank.z+975).range;
          log.warning={time:S.simT,angle,range,speed:Boat.u,seconds:w.seconds,required:w.required};
        }
        if (w.impact) log.contact??={time:S.simT,angle,height:w.height,phase:VoyageSurvival.phase};
      }
      if (log.contact) break;
      crestHelm();
    }
    return log;
  });
  await page.close();
  console.log('原返航相对船位 · abyss:470',trip);
  const {warning,contact,reaction}=trip;
  assert.ok(warning && warning.range>1250 && warning.range<1500 && warning.angle>70 && warning.angle<120,'原航线的横浪');
  assert.ok(warning.seconds>=warning.required && warning.required>10,'须留足反应和转向时间');
  assert.ok(reaction>=2,'接舵前至少等两秒');
  assert.ok(contact && contact.phase==='aboard' && contact.angle<30,'迎浪通过并留在船上');
}
async function deliverMail(page,destination) {
  await installCrestHelm(page);
  await openOffice(page,'freight');
  const mail=page.locator('[data-office-key=accept-mail]');
  if (!await mail.isVisible()) await page.locator('.freight-counter summary').click();
  await mail.click();
  await page.locator('[data-office-key=pilot]').click();
  const trip=await page.evaluate(destination=>{
    const {Boat,S,VoyageSurvival,Weather}=sailQA;
    const roadstead=sailQA.byId('southern-approach'), pilot=sailQA.byId('passage-start');
    for (let t=0;t<sailQA.Freight.mailMinutes*60*30;t++) {
      sailQA.step(1/30,0);
      if (sailQA.harbourAt()?.id===destination) return {arrived:true};
      if (crestHelm()) continue;
      // A called crest hands back the helm (crest-helm.cjs). Across the bay the quay can lie
      // to windward: when the pilot hands back there, stand out to the southern roadstead,
      // then mark the quay again.
      if (!sailQA.PassagePilot.target && !roadstead.hidden) { roadstead.click(); pilot.click(); }
    }
    return {phase:VoyageSurvival.phase,reason:VoyageSurvival.reason,time:S.simT,position:[Weather.absX(),Weather.absZ()],speed:Boat.u};
  },destination);
  assert.ok(trip.arrived,'在急信限时内到达 '+destination+' · '+JSON.stringify(trip));
  await openOffice(page,'freight');
  await page.locator('[data-office-key=deliver]').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo===null);
}
async function partnership(browser) {
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const page=await context.newPage();
  await load(page,replay?'&seed=2':''); await openOffice(page,'finance');
  await page.locator('.treasury-share summary').click();
  const buy=page.locator('[data-office-key=share-buy-coaster]'), exit=page.locator('[data-office-key=share-exit]');
  assert.ok(await page.locator('[data-office-key=share-buy-fleet]').isDisabled());
  await buy.click(); await exit.waitFor();
  await exit.click(); await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),20);
  await exit.click(); await page.locator('#decision-accept').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.coins===110);
  await buy.click(); await exit.waitFor();
  const pending=await page.evaluate(()=>sailQA.Treasury.position(sailQA.Ledger.state));
  await deliverMail(page,'cape');
  assert.ok(await page.evaluate(p=>sailQA.Treasury.redeem('cape',p.ticket,p.payout,p.dividend).then(()=>false,()=>true),pending),
    '待放弃的分红变化后需要重新确认退伙');
  for (const dest of ['home','cape']) await deliverMail(page,dest);
  await deliverMail(page,'home');
  await openOffice(page,'finance');
  await page.locator('[data-office-key=share-collect]').waitFor();
  assert.deepEqual(await page.evaluate(()=>{
    const p=sailQA.Treasury.position(sailQA.Ledger.state);
    return [sailQA.Ledger.state.coins,p.turnover,p.elapsed,p.dividend,p.payout];
  }),[154,144,4,5,105]);
  assert.ok(await page.evaluate(p=>sailQA.Treasury.redeem('home',p.ticket,p.payout).then(()=>false,()=>true),pending),
    '到期后不能照旧的退出价结算');
  await page.reload(); await openOffice(page,'finance');
  await page.locator('[data-office-key=share-collect]').scrollIntoViewIfNeeded();
  if (process.env.SHARE_SCREENSHOT) await page.screenshot({path:process.env.SHARE_SCREENSHOT,quality:90});
  await page.locator('[data-office-key=share-collect]').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.finance.share===null);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),259);
  assert.ok(await page.evaluate(id=>sailQA.Treasury.redeem('home',id,105).then(()=>false,()=>true),pending.ticket));
  assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.finance.income,sailQA.Ledger.state.finance.expense]),[144,0]);
  await context.close();
}
async function main() {
  const browser=await launchBrowser();
  try {
    if (replay) {await crossSea(browser);return await partnership(browser);}
    const context=await browser.newContext({viewport:{width:1100,height:820}});
    const page=await context.newPage(), other=await context.newPage(), errors=[];
    for (const tab of [page,other]) tab.on('pageerror',error=>errors.push(error.message));
    await load(page);
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      draft.coins=73; draft.freight.completed=3; draft.finance.turn=3; draft.fishMarket.bait.worm=17;
    }));
    await load(page); await load(other);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Ledger.state.finance.turn,
      sailQA.Ledger.state.finance.debt,sailQA.Ledger.state.fishMarket.bait.worm,sailQA.Ledger.state.finance.entries.length]),[73,3,0,17,0]);

    const borrowers=await Promise.all([page,other].map(p=>p.evaluate(async()=>{
      try {await sailQA.Treasury.borrow('home',80);return true;} catch {return false;}
    })));
    assert.deepEqual(borrowers.sort(),[false,true],'同一借据只放款一次');
    await page.waitForFunction(()=>sailQA.Ledger.state.finance.debt===88 && sailQA.Ledger.state.coins===153);
    await openOffice(page,'shipyard');
    await page.locator('[data-shipyard=rig]').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.coins===129);
    await deliverMail(page,'cape');
    await page.waitForFunction(()=>sailQA.Ledger.state.finance.turn===4);
    await openOffice(page,'finance');
    assert.deepEqual(await page.evaluate(()=>{
      const {coins,finance}=sailQA.Ledger.state;
      return [coins,finance.debt,finance.income,finance.expense,sailQA.Treasury.terms(sailQA.Ledger.state).limit,
        finance.entries.map(e=>[e.amount,e.balance])];
    }),[156,79,36,24,140,[[-9,156],[36,165],[-24,129],[80,153]]]);
    if (process.env.FINANCE_SCREENSHOT) {
      await page.locator('.treasury-log tbody tr').last().scrollIntoViewIfNeeded();
      await page.screenshot({path:process.env.FINANCE_SCREENSHOT,quality:90});
    }

    await other.waitForFunction(()=>sailQA.Ledger.state.finance.debt===79);
    const note=await page.evaluate(()=>sailQA.Ledger.state.finance.loanId);
    const results=await Promise.all([[page,'cape'],[other,'home']].map(([tab,port])=>tab.evaluate(async ({port,note})=>{
      try {await sailQA.Treasury.repay(port,20,note,79);return true;} catch {return false;}
    },{port,note})));
    assert.deepEqual(results.sort(),[false,true],'过期还款报价不会重复扣钱');
    await page.locator('[data-office-key=repay-59]').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.finance.debt===0);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),77);
    await page.locator('[data-office-key=borrow-140]').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.finance.debt===152);
    assert.ok(await page.evaluate(old=>sailQA.Treasury.repay('cape',20,old,79).then(()=>false,()=>true),note));
    await load(page,'&scene=polar-drift'); await openOffice(page,'finance');
    assert.ok(await page.locator('[data-office-key=repay-20]').isDisabled());
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Ledger.state.finance.debt,sailQA.Treasury.terms(sailQA.Ledger.state).rate]),[217,152,8]);
    assert.ok(await page.evaluate(()=>sailQA.Treasury.repay('home',20).then(()=>false,()=>true)));

    // Stress the bounded paper trail separately from the account tested above.
    const longRun=await page.evaluate(()=>{
      const d=sailQA.AccountSchema.fresh(); d.coins=0;
      for (let period=0;period<40;period++) sailQA.Treasury.settle(d,40,'急信底薪');
      const {entries,turn,income}=d.finance;
      return [entries.length,turn,income,d.coins,entries.at(-1).balance,sailQA.Treasury.terms(d).limit,sailQA.Treasury.quote(d,220).total];
    });
    assert.deepEqual(longRun,[32,40,1600,1600,360,220,234]);
    const capped=await page.evaluate(()=>{
      const d=sailQA.AccountSchema.fresh();
      d.finance.share={...sailQA.Treasury.shares[1],start:0,turnover:0,ticket:1};
      for (let i=0;i<7;i++) sailQA.Treasury.settle(d,200,'整舱交割');
      const pos=sailQA.Treasury.position(d);
      return [pos.elapsed,pos.turnover,pos.dividend,pos.payout];
    });
    assert.deepEqual(capped,[6,1200,42,282],'合伙只计算约定期内的收入，分红封顶');
    assert.deepEqual(errors,[]);
    await context.close();
    await partnership(browser);
    console.log('旧档 73 银币 → 借 80 → 改帆 24 → 急信交付 36、代扣 9 → 钱包 156、余债 79；并发还款、商誉升档、海上只读及 40 期对账通过。合伙连续四票实航回款 144，赎回本金 100 和分红 5。');
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
