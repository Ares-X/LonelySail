// Standalone #825 regression: preserve the old relative fix at the relocated bank.
// Delivery speed, four mail runs, and ledger assertions remain in port-finance-smoke.
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {installCrestHelm}=require('./crest-helm.cjs');
const load=async(page,file,scene)=> {
  await page.goto(file+'?test'+scene);
  await page.waitForFunction(()=>window.sailQA);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
};
async function crossSea(browser,file=pathToFileURL(qaGamePath()).href) {
  const page=await browser.newPage({viewport:{width:1280,height:800},offline:true});
  await load(page,file,'&voyage=free&seed=2');
  await ensureUnderway(page);
  await installCrestHelm(page);
  const trip=await page.evaluate(async()=>{
    const {Boat,S,VoyageSurvival,Weather,Waves,sleeperBank,chartLeg,angWrap}=sailQA;
    await VoyageSurvival.relocate({x:sleeperBank.x-32.79764,z:sleeperBank.z+872.96627,heading:-4.502902});
    Weather.firstWatch=6605; S.simT=6605; S.wt=6604.5; Weather.hour=8.163929;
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
// An ordinary free-sailing front just starting to build. Start the
// passage pilot, wait two player seconds after the call, reef and answer
// the helm. Measure the interval to the actual impact of that same crest.
async function fastWatch(browser,sea,time,offset) {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await load(page,pathToFileURL(qaGamePath()).href,'&voyage=free&seed=1649');
  await ensureUnderway(page);
  await installCrestHelm(page);
  const trip=await page.evaluate(async({sea,time,offset})=>{
    const {SeaRegions,Boat,Weather,Waves,Chart,PassagePilot:pilot,VoyageSurvival:watch,S}=sailQA;
    const {x,z}=SeaRegions.places.find(area=>area.id===sea);
    await watch.relocate({x,z,heading:0});
    S.simT=time+offset;S.wt=time;
    Weather.firstWatch=800;Weather.hour=12;Weather.setOverride(-1);Weather.advancePreview(300);Weather.init();
    Waves.aim(Weather.windBearing(Weather.cur.storm));
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
    Waves.update(S.simT);
    Boat.u=2.7;Boat.area=.91;
    Boat.heading=sea==='squall-passage'?0:1.9;
    Chart.select({id:'windward',name:'外水',kind:'waypoint',x:x+500,z:z+500,radius:12});
    pilot.rate=24;pilot.start();
    const pace=sailQA.voyageRate();
    let first,lower=false;
    for (let i=0;i<1500;i++) {
      sailQA.advanceFrame(1/30);
      const a=watch.lookout;
      // A crest sighted while the storm is still growing can fade. Time the one that reaches the hull.
      if (a?.seconds>0 && a.id!==first?.id) {
        first={id:a.id,frame:i,rate:sailQA.voyageRate(),manual:!pilot.target};
      }
      if (!first) continue;
      if (watch.seen.has(first.id)) return {pace,first,lead:(i-first.frame)/30,phase:watch.phase,area:Boat.area};
      if (i-first.frame>=60 && lower!==(Boat.area>.20)) {
        lower=!lower;
        dispatchEvent(new KeyboardEvent(lower?'keydown':'keyup',{key:'s',code:'KeyS',bubbles:true}));
      }
      crestHelm();
    }
    return {pace,first,phase:watch.phase};
  },{sea,time,offset});
  console.log(sea,trip);
  assert.ok(trip.pace===24 && trip.first?.rate===1 && trip.first.manual && trip.area<.3 &&
    trip.lead>=15 && trip.phase==='aboard',JSON.stringify(trip));
  await page.close();
}
// Reproduce the second strike after climbing back aboard. Only the time
// remaining at the tiller counts. The short-warning contact still floods.
async function reboard(browser) {
  const page=await browser.newPage();
  await load(page,pathToFileURL(qaGamePath()).href,'&voyage=free&seed=62513');
  await ensureUnderway(page);
  const trip=await page.evaluate(async()=>{
    const {Boat,Chart,HARBOURS,SeaRegions,VoyageSurvival:v,PassagePilot:p}=sailQA;
    const {x,z}=SeaRegions.places.find(area=>area.id==='star-tide');
    await v.relocate({x,z,heading:0});
    Object.assign(Boat,{u:0,v:0,roll:0});
    v.fall(Math.PI/2);
    const crest={id:'cross-sea',height:4,bearing:Math.PI/2,required:14};
    for(let i=0;i<400;i++) v.observe({...crest,seconds:16-i*.02},.02);
    dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true}));
    for(let i=0;i<400;i++) v.observe({...crest,seconds:8-i*.02},.02);
    v.observe({...crest,seconds:0,impact:true},.02);
    const {phase,flood}=v;
    Chart.select(HARBOURS[0]); p.sync();
    const blocked=p.button.disabled && p.button.dataset.navigationText==='pilotAfterCrest';
    for(let i=0;i<250;i++) v.observe(null,.02);
    const ready=!p.button.disabled && p.button.dataset.navigationText==='pilotFollow';
    p.rate=24; p.start();
    const lull=sailQA.voyageRate();
    for(let i=0;i<800;i++) v.observe(null,.02);
    return {blocked,ready,phase,flood,lull,selected:p.rate,resumed:sailQA.voyageRate()};
  });
  console.log('落水八秒后爬回原船 · 横浪与重新循标',trip);
  assert.ok(trip.blocked && trip.ready,'The chart explains the handover, then offers the pilot again');
  assert.ok(trip.phase==='aboard' && trip.flood>0 && trip.lull===1 &&
    trip.selected===24 && trip.resumed===24,JSON.stringify(trip));
  await page.close();
}
module.exports={crossSea};
if (require.main===module) (async()=>{
  if (!(process.send && process.env.SMOKE_BROWSER_IPC)) require('./gpu-lock.cjs').acquireGpuSlot('crest-warning-smoke');
  const browser=await launchBrowser();
  try {
    await reboard(browser);
    await crossSea(browser);
    await fastWatch(browser,'flying-fish',4320,9);
    await fastWatch(browser,'squall-passage',1080,14);
  }
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
