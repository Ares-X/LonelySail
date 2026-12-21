// The normal launch controls, with the sailing clock advanced at a repeatable rate.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {grantFixtureHull,waitForFixtureHull,resetFixtureVoyage,openBreezeDeparture}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const file = path.resolve(process.argv[2] || qaGamePath());
const url = pathToFileURL(file).href + '?test';

async function castOff(page, ship='sloop') {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  if (await page.evaluate(()=>sailQA.Boat.ship.id)!==ship) {
    await grantFixtureHull(page,ship);
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#fleet-open').click();
    await page.locator('[data-ship="'+ship+'"]').click();
    await waitForFixtureHull(page,ship);
    // Boarding resets the boat at the quay. Re-enter with the chosen hull to sail the opening circuit.
    await openBreezeDeparture(page,url);
    await waitForFixtureHull(page,ship);
  }
  const circuit=await page.evaluate(()=>{
    const {Boat,harbourPassage,Weather,OVR}=sailQA;
    const heading=Boat.heading;
    for (let i=0;i<180;i++) sailQA.step(1/60,0);
    return {label:harbourPassage?.weather,preset:OVR[Weather.ovr]?.name,turn:sailQA.angWrap(Boat.heading-heading)};
  });
  assert.equal(circuit.label,'微风');
  assert.equal(circuit.preset,circuit.label);
  assert.ok(circuit.turn<-.25,'the unattended helmsman sails the harbour circle');
  await page.locator('#launch').click({timeout:90000});
  assert.deepEqual(await page.evaluate(()=>[sailQA.Boat.ship.id,sailQA.underway,sailQA.Boat.autoTrim,
    sailQA.harbourPassage,sailQA.Weather.ovr,sailQA.PassagePilot.turningOut]),[ship,true,true,null,-1,true]);
  // The click retains the circle's tangent. Give the real helmsman time to join the outbound reach.
  const acquired=await page.evaluate(()=>{
    const {Boat,PassagePilot,angWrap}=sailQA, course=PassagePilot.departureHeading;
    for (let i=0;i<60*60;i++) {
      sailQA.step(1/60,0);
      if (PassagePilot.departureHeading!==course || Boat.ground>0) break;
      if (!PassagePilot.turningOut && Math.abs(angWrap(Boat.heading-course))<.12) return (i+1)/60;
    }
    return null;
  });
  assert.ok(acquired!==null,'the departure helm reaches its outbound course on '+ship);
}

async function coast(page, seconds, hz=60) {
  return page.evaluate(({seconds,hz})=>{
    const heading=sailQA.Boat.heading, x=sailQA.Weather.absX(), z=sailQA.Weather.absZ(), dt=1/hz;
    const course=sailQA.PassagePilot.departureHeading;
    let courseError=0, maxTurn=0, minSpeed=Infinity, wet=0, grounded=false;
    for (let i=0;i<seconds*hz;i++) {
      sailQA.step(dt,0);
      if (course!==null) courseError=Math.max(courseError,Math.abs(sailQA.angWrap(sailQA.Boat.heading-course)));
      maxTurn=Math.max(maxTurn,Math.abs(sailQA.angWrap(sailQA.Boat.heading-heading)));
      minSpeed=Math.min(minSpeed,sailQA.Boat.u);
      wet+=Number(sailQA.Boat.waterborne);
      grounded ||= sailQA.Boat.ground>0;
    }
    return {metres:Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-x),sailQA.Weather.absZ()-z),
      heading,courseError,turn:sailQA.angWrap(sailQA.Boat.heading-heading),maxTurn,minKnots:minSpeed*1.944,
      knots:sailQA.Boat.u*1.944,wetFraction:wet/(seconds*hz),grounded,rudder:sailQA.Boat.rudder,
      hasHold:sailQA.PassagePilot.departureHeading!==null,trim:sailQA.Boat.autoTrim};
  },{seconds,hz});
}

async function checkTakeover(page,touch) {
  await castOff(page);
  const before=await coast(page,10);
  assert.ok(before.hasHold);
  if (touch) {
    const box=await page.locator('#helm-axis').boundingBox();
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',
      touchPoints:[{x:box.x+box.width*.91,y:box.y+box.height*.5}]});
    const held=await coast(page,4);
    assert.ok(!held.hasHold && held.rudder<-.28 && held.turn<-.05, 'thumb steers off the departure course');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await cdp.detach();
  } else {
    // A tap wholly between two physics frames must release the departure helm too.
    await page.keyboard.press('a');
    assert.equal(await page.evaluate(()=>sailQA.PassagePilot.departureHeading),null);
    await page.keyboard.down('d');
    const held=await coast(page,4);
    await page.keyboard.up('d');
    assert.ok(!held.hasHold && held.rudder<-.35 && held.turn<-.05, 'keyboard takes the helm');
  }
  const free=await coast(page,6);
  assert.ok(free.hasHold && free.trim && free.maxTurn<.25, 'released helm settles on the new heading without steering back: '+JSON.stringify(free));
}

async function main() {
  const browser=await launchBrowser();
  try {
    const desktop=await browser.newContext({viewport:{width:840,height:560}});
    const page=await desktop.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    for (const ship of ['sloop','junk','catamaran','corsair','black-pearl']) {
      await castOff(page,ship);
      const r=await coast(page,120);
      console.log(ship, JSON.stringify(r));
      assert.ok(r.hasHold && r.trim && !r.grounded && r.wetFraction>.98, 'normal sailing '+ship);
      assert.ok(r.metres>135 && r.minKnots>1 && r.knots>2, 'continues making way '+ship);
      assert.ok(r.courseError<.25, 'keeps the outbound reach '+ship);
      if (await page.evaluate(()=>sailQA.Boat.ship.squareRig)) {
        const out=await coast(page,480,30);
        console.log(ship,'next eight minutes',JSON.stringify(out));
        assert.ok(out.hasHold && !out.grounded, 'square rig clears the bay '+ship);
      }
    }
    for (const scene of ['01','07']) {
      await page.goto(url+'&practice&scene='+scene,{waitUntil:'domcontentloaded',timeout:90000});
      await waitForVoyageFrame(page);
      // The needles lie about two kilometres off a shore on this course.
      const r=await coast(page,scene==='07'?300:600,30);
      // The cape scene starts in Cloud Mirror's lee, where the breeze is lighter.
      assert.ok(r.hasHold && !r.grounded && r.metres>(scene==='01'?780:900) && r.minKnots>1,scene+' '+JSON.stringify(r));
      await page.keyboard.press('a');
      assert.equal(await page.evaluate(()=>sailQA.PassagePilot.departureHeading),null,scene+' helm takeover');
      console.log(scene,Math.round(r.metres)+' m clear');
    }
    await checkTakeover(page,false);
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#help-open').click();
    await page.locator('#help-tabs [data-manual=trial]').click();
    await page.locator('#scene-course').selectOption('squall-passage');
    const opening=desktop.waitForEvent('page');
    await page.locator('#scene-sail').click();
    const storm=await opening;
    storm.on('pageerror',e=>errors.push(e.message));
    await storm.waitForFunction(()=>!!window.sailQA?.rendererReady);
    // The scene opens with the voyage under way and the helmsman on the tiller. In a
    // squall the rudder saturates and the boat still falls off, so only the hold is asserted.
    assert.deepEqual(await storm.evaluate(()=>{
      sailQA.warm(2);
      const held=Number.isFinite(sailQA.PassagePilot.departureHeading) && sailQA.input.steer!==0;
      return [sailQA.voyage?.id,sailQA.underway,held,sailQA.Boat.waterborne,document.querySelector('#err').textContent];
    }),['squall-passage',true,true,true,'']);
    // Release both desktop canvases before allocating the next device.
    await desktop.close();
    const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const phone=await mobile.newPage();
    phone.on('pageerror',e=>errors.push(e.message));
    await checkTakeover(phone,true);
    await resetFixtureVoyage(phone,url);
    await openBreezeDeparture(phone,url);
    assert.ok(await phone.locator('#instruments').isHidden());
    assert.ok(await phone.locator('#helm').isHidden());
    await phone.locator('#deck-tools-toggle').tap();
    await phone.keyboard.press('End');
    assert.equal(await phone.evaluate(()=>document.activeElement.id),'help-open');
    assert.equal(await phone.evaluate(()=>sailQA.underway),false);
    await phone.keyboard.press('Enter');
    assert.ok(await phone.locator('#help').isVisible());
    await phone.keyboard.press('Escape');
    assert.equal(await phone.evaluate(()=>document.activeElement.id),'deck-tools-toggle');
    await phone.locator('#launch').tap();
    assert.ok(await phone.locator('#instruments').isVisible());
    assert.ok(await phone.locator('#spill-wind').isVisible());
    assert.ok(await phone.locator('#rig-controls').isHidden());
    await phone.locator('#rig-toggle').tap();
    assert.ok(await phone.locator('[data-steer=KeyW]').isVisible());
    await phone.locator('#trim-mode').tap();
    assert.ok(await phone.locator('[data-steer=KeyQ]').isVisible());
    await phone.locator('#rig-toggle').tap();
    assert.ok(await phone.locator('[data-steer=KeyW]').isHidden());
    assert.deepEqual(errors,[]);
  } finally {
    try { await Promise.all(browser.contexts().map(context=>context.close())); }
    finally { await browser.close(); }
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
