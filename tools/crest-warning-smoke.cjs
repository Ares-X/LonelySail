// Standalone #825 regression: preserve the old relative fix at the relocated bank.
// Delivery speed, four mail runs, and ledger assertions remain in port-finance-smoke.
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {installCrestHelm}=require('./crest-helm.cjs');
const load=async(page,scene)=> {
  const file=pathToFileURL(qaGamePath()).href;
  await page.goto(file+'?test'+scene);
  await page.waitForFunction(()=>window.sailQA);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
};
async function crossSea(browser) {
  const page=await browser.newPage({viewport:{width:1280,height:800},offline:true});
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
(async()=>{
  if (!(process.send && process.env.SMOKE_BROWSER_IPC)) require('./gpu-lock.cjs').acquireGpuLock('crest-warning-smoke');
  const browser=await launchBrowser();
  try {await crossSea(browser);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
