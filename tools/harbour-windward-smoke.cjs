// Revisit the actual last two kilometres of the weather observer's homeward passage.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:850,height:650}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(__dirname,'..','lone_sail_v2.html')).href+'?test');
    await page.evaluate(async()=>{
      await Ledger.ready;
      const boat={x:-277193.86557848833,z:55615.85441090777,heading:2.117106007433103,ship:'sloop',
        u:.2656182130225595,v:-.08880865541425306,area:.94,sheet:.795908402108772,autoTrim:true,hour:22.43241248070278,hourTgt:null};
      await Ledger.change(d=>{
        d.offshoreMail.active={id:'observatory-return',owner:'prior-watch',route:'squall',stage:'ride',rest:true,
          seq:1,boat,hull:MailboatWater.spawn('squall',203),line:'long',bearings:[],guess:null};
      });
    });
    await page.locator('#port-open').click();
    await page.locator('[data-office=mail]').click();
    await page.locator('[data-mail-office=resume]').click();
    await page.locator('[data-mail-action=map]').click();
    const notes=page.locator('#chart-marginalia summary'), alternate=page.locator('#southern-approach');
    await notes.click(); await alternate.click();
    const turningWater=await page.evaluate(()=>({
      mark:Chart.target.id,water:Islands.chartDepth(Chart.target.x,Chart.target.z),
      harbours:HARBOURS.every(p=>Globe.passage(Chart.target.x,Chart.target.z,p.x,p.z)?.length)
    }));
    assert.equal(turningWater.mark,'south-roadstead');
    assert.ok(turningWater.water < -4 && turningWater.harbours);
    await notes.click(); await page.getByRole('button',{name:'改标灯岬港'}).click();
    assert.equal(await page.evaluate(()=>Chart.target.id),'cape');
    const calmWatch=await page.evaluate(()=>{
      const realWind=Boat.tw;
      try {
        Boat.tw=[0,0]; Chart.passage=null;
        const calm=Chart.pilotage().mode, waitingPlan=Chart.passage;
        Chart.pilotage();
        const stayed=Chart.passage===waitingPlan;
        Boat.tw=realWind; Chart.pilotage();
        return {calm,stayed,replotted:Chart.passage!==waitingPlan};
      } finally {Boat.tw=realWind;}
    });
    assert.deepEqual(calmWatch,{calm:'calm',stayed:true,replotted:true});
    await page.locator('#passage-start').click();
    const fairway=await page.evaluate(()=>{
      const [gate,quay]=Chart.passage.points, x=Weather.absX(), z=Weather.absZ();
      const lastLeg=chartLeg(gate.x,gate.z,quay.x,quay.z), windFrom=Math.atan2(Boat.tw[0],-Boat.tw[1]);
      return {
        quayRange:chartLeg(quay.x,quay.z,Chart.target.x,Chart.target.z).range,
        clear:Globe.clearLeg(x,z,gate.x,gate.z) && Globe.clearLeg(gate.x,gate.z,quay.x,quay.z),
        finalWindAngle:Math.abs(angWrap(lastLeg.bearing*radiansPerDegree-windFrom)),
        offing:lastLeg.range
      };
    });
    assert.ok(fairway.clear && fairway.quayRange<1 && fairway.offing>200 && fairway.finalWindAngle>=Math.PI/2-1e-6, JSON.stringify(fairway));
    const result=await page.evaluate(()=>{
      const initial=courseTo(Chart.target).range;
      let travelled=0,grounded=false;
      for (let i=0;i<48000 && PassagePilot.target && !OffshoreMail.fix().canLand && travelled<6500;i++) {
        const x=Weather.absX(),z=Weather.absZ();
        if (!window.inboundFix && courseTo(Chart.target).range<900) window.inboundFix=voyagePosition();
        GAME.step(.15,0);
        travelled+=Math.hypot(Globe.dx(Weather.absX()-x),Weather.absZ()-z);
        grounded ||= Boat.ground>0;
      }
      return {initial,travelled,grounded,berth:PortOffice.atPort()?.id,canLand:OffshoreMail.fix().canLand};
    });
    assert.ok(result.initial>2000 && result.initial<2100);
    assert.ok(result.canLand && result.berth==='cape' && !result.grounded && result.travelled<6500,JSON.stringify(result));
    // Load a measured nearshore fix and an overdue lookout report. The player
    // can keep the quay selected or steer to the other turning water.
    await page.evaluate(()=>{
      PassagePilot.stop(); returnToVoyage(window.inboundFix);
      UI.locateOnChart(HARBOURS.find(port=>port.id==='cape'));
    });
    await page.locator('#passage-start').click();
    await page.evaluate(()=>{
      PassagePilot.approachWatch={range:courseTo(Chart.target).range,distance:S.dist-2401};
      for (let i=0;i<12 && PassagePilot.target;i++) GAME.step(.15,0);
    });
    assert.ok(await page.locator('#chart[open] #chart-marginalia[open]').isVisible());
    assert.equal(await page.evaluate(()=>Chart.target.id),'cape');
    await alternate.click(); assert.equal(await page.evaluate(()=>Chart.target.id),'south-roadstead');
    await page.locator('#chart-steer').click();
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
