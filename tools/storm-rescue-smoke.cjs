/* A storm asks three things of the crew (#247): canvas pressed too hard parts and a reefed sail
   does not, a sea on the beam throws the deck load to leeward, and goods given to the sea are
   settled once in the ledger. */
'use strict';
const assert=require('node:assert/strict');
const {qaGameURL}=require('./qa-build.cjs');
const {runBrowserSmoke}=require('./browser.cjs');
const {waitForGameControls}=require('./game-ready.cjs');

async function openSea(page) {
  await page.evaluate(()=>{
    const {Boat,OVR,SeaRegions,SeaRisk,Waves,Weather,step}=sailQA;
    // Only the seas this script sends may strike.
    SeaRisk.encounter=()=>null;
    const at=SeaRegions.places.find(place=>place.id==='squall-passage');
    Object.assign(Boat,{x:0,z:0}); Object.assign(Waves,{originX:at.x,originZ:at.z});
    // Each trial meets the same young storm, before its seas grow tall enough to roll her over.
    window.storm=()=>{Weather.init(OVR.find(({labelKey})=>labelKey==='freeWeatherStorm')); Weather.paused=true;};
    window.sail=(seconds,area,off)=>{
      for (let i=0;i<seconds*30;i++) {
        Boat.area=area; Boat.autoTrim=true;
        Boat.heading=Math.atan2(Boat.tw?.[0] || 0,Boat.tw?.[1] || 1)+Math.PI+off;
        // Nobody is at the helm to ease her through the gusts.
        Boat.roll*=.98;
        step(1/30,0);
      }
    };
    storm(); sail(1,.35,1.6);
  });
}
const settled=page=>page.evaluate(()=>sailQA.Ledger.change(()=>{}));

runBrowserSmoke(async browser=>{
  const page=await browser.newPage({viewport:{width:900,height:600}}), errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(qaGameURL(process.argv[2])+'?test&seed=132');
  await waitForGameControls(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  await page.evaluate(()=>sailQA.Freight.start('glass'));
  const quoted=await page.evaluate(()=>sailQA.Freight.payment(sailQA.Freight.current()));
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  await openSea(page);

  const canvas=await page.evaluate(()=>{
    const {Boat,VoyageSurvival}=sailQA, calm=()=>{VoyageSurvival.flood=0; return VoyageSurvival.torn;};
    let warned=false, seconds=0;
    sail(30,.45,1.6);
    const reefed=calm();
    storm();
    while (!calm() && seconds<60) { sail(1,1,1.6); seconds++; warned ||= !calm() && VoyageSurvival.strained; }
    sail(8,1,.8);
    storm();
    return {reefed,warned,seconds,torn:calm(),speed:Boat.u,rent:Boat.rent};
  });
  assert.equal(canvas.reefed,null,'收了帆的船在同一场风暴里不裂帆');
  assert.ok(canvas.warned && canvas.seconds>8 && canvas.torn,'满帆硬撑先有预警再裂帆 '+JSON.stringify(canvas));
  assert.ok(canvas.speed>.5 && canvas.rent>0,'裂帆后迎风仍能前进 '+JSON.stringify(canvas));

  const cargo=await page.evaluate(()=>{
    const {Boat,Freight,VoyageSurvival}=sailQA;
    const meet=(id,off)=>{VoyageSurvival.strike({id,bearing:Boat.heading+off,height:1.7,seconds:0},6); VoyageSurvival.flood=0; sail(1.5,.35,1.6);};
    meet('smoke-bow',0);
    const bow=Freight.current().shift || 0;
    meet('smoke-beam',Math.PI/2);
    return {bow,beam:Freight.current().shift,list:Boat.list,phase:VoyageSurvival.phase,lost:Freight.current().lost};
  });
  assert.equal(cargo.bow,0,'迎浪不移货');
  assert.ok(cargo.beam<-.35 && cargo.list<0 && !cargo.lost,'左舷横浪把货推向右舷 '+JSON.stringify(cargo));

  await page.evaluate(()=>{sailQA.VoyageSurvival.flood=.4; sail(.1,.35,1.6); sailQA.VoyageSurvival.refresh();});
  assert.ok(await page.locator('#heave-cargo').isVisible(),'危急时出现推货按钮');
  const books=()=>page.evaluate(()=>{
    const {Boat,Freight,Ledger}=sailQA, {coins,freight,finance}=Ledger.state;
    return {coins,lost:freight.cargo?.lost || 0,entries:finance.entries.map(({label,amount})=>[label,amount]),kg:Freight.cargoKg,mass:Boat.massKg};
  });
  const before=await books();
  await page.keyboard.down('KeyJ'); await page.evaluate(()=>sail(1,.35,1.6)); await page.keyboard.up('KeyJ');
  await page.evaluate(()=>sail(1.2,.35,1.6)); await settled(page);
  assert.equal((await books()).lost,0,'中途松手不推货');
  await page.keyboard.down('KeyJ'); await page.evaluate(()=>sail(5,.35,1.6)); await page.keyboard.up('KeyJ');
  await settled(page);
  const after=await books();
  assert.equal(after.lost,1,'一直按着也只推一件');
  assert.equal(after.coins,before.coins);
  assert.equal(after.entries.length,before.entries.length+1);
  assert.match(after.entries[0][0],/^弃货保船 · 引航灯 70 公斤/);
  assert.ok(after.kg===before.kg-70 && after.mass<before.mass-70,'船立刻变轻 '+JSON.stringify([before,after]));

  await page.reload(); await waitForGameControls(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  const kept=await page.evaluate(()=>{
    const {Freight,Ledger}=sailQA, cargo=Ledger.state.freight.cargo;
    return {lost:cargo.lost,entries:Ledger.state.finance.entries.length,kg:Freight.manifestKg(cargo),torn:Ledger.state.shipyard.sloop.torn,
      share:Freight.payment({...cargo,condition:1})};
  });
  assert.deepEqual([kept.lost,kept.entries,kept.kg],[1,after.entries.length,after.kg],'刷新后不重复扣货');
  assert.equal(kept.torn.sail,canvas.torn.sail,'破帆随船保存');
  // The first lamp's bonus is for lighting it, whatever became of the spare.
  assert.equal(quoted-kept.share,24,'运费只付送到的那一半，与账上记的一致');
  assert.deepEqual(errors,[]);
  console.log('通过 3 项，失败 0 项：收帆不裂与硬撑裂帆、横浪移货、弃货一次入账。');
});
