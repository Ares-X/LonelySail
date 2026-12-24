/* Every hull keeps her own history (#233): the leg she sailed, the seas that struck her and the
   repairs, read back in the shipwright's shop. Long use grows at most two tempers, and the
   history goes down and comes up with the hull. */
'use strict';
const assert=require('node:assert/strict');
const {qaGameURL}=require('./qa-build.cjs');
const {runBrowserSmoke}=require('./browser.cjs');
const {waitForGameControls}=require('./game-ready.cjs');

const ready=async page=>{
  await waitForGameControls(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
};
const cast=async page=>{
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  await page.evaluate(()=>{
    const {Boat,Ledger,SeaRisk,VoyageSurvival,step}=sailQA;
    // Only the seas this script sends may strike.
    SeaRisk.encounter=()=>null;
    window.sail=async(seconds,area)=>{
      for (let i=0;i<seconds*30;i++) { Boat.area=area; step(1/30,0); }
      await VoyageSurvival.checkpoint(true);
    };
    window.historyOf=ship=>structuredClone(Ledger.state.shipyard[ship]?.history ?? null);
  });
};

runBrowserSmoke(async browser=>{
  const page=await browser.newPage({viewport:{width:900,height:700}}), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(qaGameURL(process.argv[2])+'?test&seed=132');
  await ready(page); await cast(page);

  // Out of the bay under the player's own sail, then one sea on the beam and a torn sail.
  const sailed=await page.evaluate(async()=>{
    const {Boat,S,VoyageSurvival}=sailQA, from=S.dist;
    for (let i=0;i<8;i++) await sail(10,1);
    VoyageSurvival.strike({id:'smoke-beam',bearing:Boat.heading+1.4,height:3.4,seconds:0},0);
    VoyageSurvival.flood=0;
    VoyageSurvival.tearSail(0);
    await sail(1,.35);
    return {metres:S.dist-from,history:historyOf('sloop')};
  });
  assert.ok(sailed.metres>150 && Math.abs(sailed.history.metres-sailed.metres)<25,'航程按实际走过的水面记 '+JSON.stringify(sailed));
  assert.equal(sailed.history.wave.height,3.4,'记下打上来的最高浪');
  assert.equal(sailed.history.crests,1);
  assert.ok(sailed.history.seas.length>0,'记下到过的海域');
  assert.deepEqual(sailed.history.notes.map(note=>note.kind),['torn']);

  // Shoal water is what she has mostly known. The last metres of it settle her.
  const grown=await page.evaluate(async()=>{
    const {Boat,Islands,Ledger,VoyageSurvival,Waves,S}=sailQA;
    await Ledger.change(draft=>{draft.shipyard.sloop.history.shoal=1998; draft.shipyard.sloop.condition=100;});
    let spot;
    for (let r=40;r<900 && !spot;r+=20) for (let a=0;a<6.2 && !spot;a+=.2) {
      const x=Boat.x+r*Math.cos(a), z=Boat.z+r*Math.sin(a);
      const clear=[-12,0,12].every(dx=>[-12,0,12].every(dz=>{const bed=Islands.heightAt(x+dx,z+dz); return bed<-3 && bed>-11;}));
      if (clear) spot=[x,z];
    }
    [Boat.x,Boat.z]=spot; Boat.u=Boat.v=0; Waves.update(S.simT);
    await VoyageSurvival.checkpoint(true);
    const before=historyOf('sloop').tempers;
    for (let i=0;i<4 && !historyOf('sloop').tempers.length;i++) await sail(4,.6);
    await Ledger.change(draft=>{Object.assign(draft.shipyard.sloop.history,{crests:40,deliveries:40,metres:90000});});
    for (let i=0;i<4;i++) await sail(1,.35);
    const events=Ledger.state.logbook.voyages.flatMap(voyage=>voyage.events).filter(event=>event.id.startsWith('sea:temper'));
    return {before,tempers:historyOf('sloop').tempers,events:events.map(event=>event.id)};
  });
  assert.deepEqual(grown,{before:[],tempers:['shoal','seas'],events:['sea:temperShoal','sea:temperSeas']},'走够浅水养出脾性，最多两项，日志各记一句');

  const loss=await page.evaluate(async()=>{
    const {Ledger,Shipyard}=sailQA, ground=async tempers=>{
      await Ledger.change(draft=>{const fit=draft.shipyard.sloop; fit.condition=100; fit.history.tempers=tempers;});
      await Shipyard.strike('sloop',4);
      return 100-Shipyard.fit('sloop').condition;
    };
    return [await ground([]),await ground(['shoal','seas'])];
  });
  assert.deepEqual(loss,[10,7],'走惯浅水的船擦底伤得轻些');

  await page.reload(); await ready(page);
  await page.evaluate(()=>sailQA.UI.togglePanel('port-office'));
  await page.locator('button[data-office="shipyard"]').click();
  const book=page.locator('.yard-ledger');
  assert.match(await book.innerText(),/到如今走了 48\.\d 海里。[\s\S]*见过最高的浪有 3\.4 米，第1日[\s\S]*平安交过 40 趟货。[\s\S]*风太大，帆撕开一道口子。[\s\S]*这条船在浅水里走惯了[\s\S]*大浪经得多了/,'刷新后在船匠工坊读到旧账');
  await page.keyboard.press('Escape'); await cast(page);

  // Another hull starts on a clean page, sinks insured, and comes up with her own accounts.
  const other=await page.evaluate(async()=>{
    const {Ledger,Shipyard,VoyageSurvival}=sailQA, sloop=historyOf('sloop').metres;
    await VoyageSurvival.relocate({ship:'junk'});
    const fresh=historyOf('junk');
    await sail(1,.8); await sail(20,.8);
    await Ledger.change(draft=>{draft.coins=900; draft.shipyard.junk={...Shipyard.fit('junk',draft.shipyard),policy:{remaining:4,total:4,premium:20,insuredValue:300}};});
    const metres=historyOf('junk').metres;
    VoyageSurvival.lose('salvageCapsized'); await VoyageSurvival.settle();
    const sunk=Ledger.state.fleet.salvage.junk;
    await VoyageSurvival.returnToPort();
    return {fresh,metres,kept:sunk.fit.history.metres,fee:sunk.fee,sloop:historyOf('sloop').metres-sloop};
  });
  assert.ok(other.fresh===null && other.metres>10 && other.kept===other.metres && other.sloop<5,'换船各记各的 '+JSON.stringify(other));
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  const raised=await page.evaluate(async()=>{
    const {Shipyard,harbourAt}=sailQA;
    await Shipyard.raiseSalvage(harbourAt().id,'junk');
    return Shipyard.fit('junk').history;
  });
  assert.ok(raised.metres===other.metres && raised.notes.at(-1).kind==='raised','投了保的船捞上来，旧账还在 '+JSON.stringify(raised));
  assert.deepEqual(errors,[]);
  console.log('通过 4 项，失败 0 项：航程与险情入账、脾性至多两项、工坊翻看与刷新、换船与打捞。');
});
