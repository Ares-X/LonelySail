// Revisit the actual last two kilometres of the weather observer's homeward passage.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');

(async()=>{
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:850,height:650}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(qaGamePath()).href+'?test');
    await page.evaluate(async()=>{
      await sailQA.Ledger.ready;
      const cape=sailQA.HARBOURS.find(port=>port.id==='cape');
      // Two kilometres out from the cape berth, where the observer's return was replayed.
      const boat={x:cape.x-1331.87,z:cape.z+1525.85,heading:2.117106007433103,ship:'sloop',
        u:.2656182130225595,v:-.08880865541425306,area:.94,sheet:.795908402108772,autoTrim:true,hour:22.43241248070278,hourTgt:null};
      await sailQA.Ledger.change(d=>{
        d.offshoreMail.active={id:'observatory-return',owner:'prior-watch',route:'squall',stage:'ride',rest:true,
          seq:1,boat,hull:sailQA.MailboatWater.spawn('squall',203),line:'long',bearings:[],guess:null};
      });
    });
    await page.locator('#port-open').click();
    await page.locator('[data-office=mail]').click();
    await page.locator('[data-mail-office=resume]').click();
    await page.locator('[data-mail-action=map]').click();
    const notes=page.locator('#chart-marginalia summary'), alternate=page.locator('#southern-approach');
    await notes.click(); await alternate.click();
    const turningWater=await page.evaluate(()=>({
      mark:sailQA.Chart.target.id,water:sailQA.Islands.chartDepth(sailQA.Chart.target.x,sailQA.Chart.target.z),
      harbours:sailQA.HARBOURS.every(p=>sailQA.Globe.passage(sailQA.Chart.target.x,sailQA.Chart.target.z,p.x,p.z)?.length)
    }));
    assert.equal(turningWater.mark,'south-roadstead');
    assert.ok(turningWater.water < -4 && turningWater.harbours);
    await notes.click(); await page.getByRole('button',{name:'改标灯岬港'}).click();
    assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'cape');
    const calmWatch=await page.evaluate(()=>{
      const realWind=sailQA.Boat.tw;
      try {
        sailQA.Boat.tw=[0,0]; sailQA.Chart.passage=null;
        const calm=sailQA.Chart.pilotage().mode, waitingPlan=sailQA.Chart.passage;
        sailQA.Chart.pilotage();
        const stayed=sailQA.Chart.passage===waitingPlan;
        sailQA.Boat.tw=realWind; sailQA.Chart.pilotage();
        return {calm,stayed,replotted:sailQA.Chart.passage!==waitingPlan};
      } finally {sailQA.Boat.tw=realWind;}
    });
    assert.deepEqual(calmWatch,{calm:'calm',stayed:true,replotted:true});
    await page.locator('#passage-start').click();
    const fairway=await page.evaluate(()=>{
      const [gate,quay]=sailQA.Chart.passage.points, x=sailQA.Weather.absX(), z=sailQA.Weather.absZ();
      const lastLeg=sailQA.chartLeg(gate.x,gate.z,quay.x,quay.z), windFrom=Math.atan2(sailQA.Boat.tw[0],-sailQA.Boat.tw[1]);
      return {
        quayRange:sailQA.chartLeg(quay.x,quay.z,sailQA.Chart.target.x,sailQA.Chart.target.z).range,
        clear:sailQA.Globe.clearLeg(x,z,gate.x,gate.z) && sailQA.Globe.clearLeg(gate.x,gate.z,quay.x,quay.z),
        finalWindAngle:Math.abs(sailQA.angWrap(lastLeg.bearing*sailQA.radiansPerDegree-windFrom)),
        offing:lastLeg.range
      };
    });
    assert.ok(fairway.clear && fairway.quayRange<1 && fairway.offing>200 && fairway.finalWindAngle>=Math.PI/2-1e-6, JSON.stringify(fairway));
    const result=await page.evaluate(()=>{
      const initial=sailQA.courseTo(sailQA.Chart.target).range;
      let travelled=0,grounded=false;
      for (let i=0;i<48000 && sailQA.PassagePilot.target && !sailQA.OffshoreMail.fix().canLand && travelled<6500;i++) {
        const x=sailQA.Weather.absX(),z=sailQA.Weather.absZ();
        if (!window.inboundFix && sailQA.courseTo(sailQA.Chart.target).range<900) window.inboundFix=sailQA.voyagePosition();
        sailQA.step(.15,0);
        travelled+=Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-x),sailQA.Weather.absZ()-z);
        grounded ||= sailQA.Boat.ground>0;
      }
      return {initial,travelled,grounded,berth:sailQA.harbourAt()?.id,canLand:sailQA.OffshoreMail.fix().canLand};
    });
    assert.ok(result.initial>2000 && result.initial<2100);
    assert.ok(result.canLand && result.berth==='cape' && !result.grounded && result.travelled<6500,JSON.stringify(result));
    // Load a measured nearshore fix and an overdue lookout report. The player
    // can keep the quay selected or steer to the other turning water.
    await page.evaluate(()=>{
      sailQA.PassagePilot.stop(); sailQA.returnToVoyage(window.inboundFix);
      sailQA.UI.locateOnChart(sailQA.HARBOURS.find(port=>port.id==='cape'));
    });
    await page.locator('#passage-start').click();
    await page.evaluate(()=>{
      sailQA.PassagePilot.approachWatch={range:sailQA.courseTo(sailQA.Chart.target).range,distance:sailQA.S.dist-2401};
      for (let i=0;i<12 && sailQA.PassagePilot.target;i++) sailQA.step(.15,0);
    });
    assert.ok(await page.locator('#chart[open] #chart-marginalia[open]').isVisible());
    assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'cape');
    await alternate.click(); assert.equal(await page.evaluate(()=>sailQA.Chart.target.id),'south-roadstead');
    await page.locator('#chart-steer').click();
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));

    // Cast off from the cape berth and come home across the bay under the pilot
    // (#732). The berth must not point the bow at the pier, and the fairway's
    // final reach must not cut through the home pier.
    const crossing=await browser.newPage({viewport:{width:850,height:650}});
    crossing.on('pageerror',e=>errors.push(e.message));
    await crossing.goto(pathToFileURL(qaGamePath()).href+'?test&seed=1');
    await waitForVoyageFrame(crossing);
    await crossing.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
    const home=await crossing.evaluate(()=>{
      sailQA.VoyageSurvival.placeAtPort('cape');
      sailQA.Weather.init(sailQA.OVR.find(preset=>preset.name==='晴朗'));
      sailQA.Chart.select(sailQA.HARBOURS.find(port=>port.id==='home'));
      let handedBack=null, seconds=0, grounded=false;
      const stop=sailQA.PassagePilot.stop;
      sailQA.PassagePilot.stop=function(reason) { handedBack??=reason ?? 'approach'; return stop.call(this,reason); };
      sailQA.PassagePilot.start();
      for (;sailQA.PassagePilot.target && seconds<3600;seconds+=.05) {
        sailQA.step(.05,0); grounded ||= sailQA.Boat.ground>0;
      }
      return {berth:sailQA.harbourAt()?.id,handedBack,grounded,seconds:Math.round(seconds)};
    });
    assert.ok(home.berth==='home' && !home.grounded && /起航港/.test(home.handedBack),JSON.stringify(home));
    // From the cape in a southerly, a previously plotted turning gate can lie
    // astern even though we can now sail straight into the home berth (#742).
    const inbound=await crossing.evaluate(()=>{
      const {Boat,Chart,Waves,HARBOURS,VoyageSurvival,radiansPerDegree:r}=sailQA;
      const port=HARBOURS.find(p=>p.id==='home');
      VoyageSurvival.placeAtPort('cape'); Chart.select(null); Chart.select(port);
      function fix(m,bearing) {
        Boat.x=port.x-Waves.originX+m*Math.sin(bearing*r);
        Boat.z=port.z-Waves.originZ-m*Math.cos(bearing*r);
        Boat.tw=[6*Math.sin(182*r),-6*Math.cos(182*r)];
        const p=Chart.pilotage();
        return [p.mode,p.points.length,Math.round(p.aim),Math.round(p.nav.range)];
      }
      const upwind=fix(174,182), near=fix(174,239), final=fix(52,234);
      return {upwind,near,final,fromSea:Chart.approachFromSea};
    });
    assert.ok(inbound.fromSea && inbound.upwind[1]>1,JSON.stringify(inbound));
    assert.deepEqual(inbound.near,['direct',1,239,174]);
    assert.ok(inbound.final[1]===1 && inbound.final[3]<=52 && inbound.final[2]>=234 && inbound.final[2]<250,JSON.stringify(inbound));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({home,inbound}));

    // The junk has just delivered at the east side of the berth, still
    // carrying way toward the pier. The chart target is a sea, not a quay.
    const outbound=await browser.newPage({viewport:{width:1000,height:680}});
    outbound.on('pageerror',e=>errors.push(e.message));
    await outbound.goto(pathToFileURL(qaGamePath()).href+'?test&voyage=free&seed=1763');
    await ensureUnderway(outbound);
    await outbound.keyboard.press('b');
    await outbound.locator('[data-ship="junk"]').click();
    await waitForFixtureHull(outbound,'junk');
    const departure=await outbound.evaluate(()=>{
      const {Boat,Weather,Waves,Chart,PassagePilot,S,SeaRegions,DEPARTURE:port,radiansPerDegree:r}=sailQA;
      PassagePilot.stop();
      Object.assign(Boat,{x:port.x-Waves.originX-32,z:port.z-Waves.originZ,heading:-267*r,u:.56,v:0,yawRate:0,area:0,rudder:0});
      // Reproduce the observed 193° light breeze throughout the manoeuvre.
      Waves.setSea=()=>{Waves.windAng=-13*r;Weather.cur.wind=3;S.gust.k=1;S.gust.dir=0;};
      sailQA.step(.05,0);
      Chart.select(SeaRegions.places.find(sea=>sea.id==='star-tide'));
      PassagePilot.start();
      let grounded=false;
      for(let i=0;i<2400 && PassagePilot.target;i++) {
        sailQA.step(.05,0);
        grounded ||= Boat.ground>0;
      }
      return {pilot:PassagePilot.target?.id,grounded,range:Math.round(sailQA.courseTo(port).range)};
    });
    assert.ok(departure.pilot==='star-tide' && !departure.grounded && departure.range>40,JSON.stringify(departure));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({departure}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
