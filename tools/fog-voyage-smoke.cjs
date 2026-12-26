/* Follow the charted water on both routes from the keeper's quay. The clock advances
   between inputs as it does in the simulation. Neither boat is inserted at a gate. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const checkCrewReturn=require('./check-crew-return.cjs');
const {launchBrowser} = require('./browser.cjs');

async function sailUntil(page, stage) {
  let elapsed=0, starts=0, chartedHandover=false;
  const fixes=[];
  while (elapsed<3600) {
    // A button's ledger write resolves on the wall clock; the game advances a frame or so meanwhile, not a batch.
    await page.waitForFunction(()=>!sailQA.FogVoyage.busy);
    const state=await page.evaluate(stage=>{
      const trip=sailQA.FogVoyage.live;
      const arrived=()=>stage==='out' ? sailQA.FogVoyage.sightLine() :
        stage==='meet' ? sailQA.FogVoyage.range(trip.crew)<=45 : sailQA.FogVoyage.canDock(trip);
      const leg=trip.leg, view=sailQA.Cam.beforePassage;
      const watch=stage==='escort' && !!sailQA.PassagePilot.target && sailQA.byId('chart').open;
      let steps=0, grounding=false, widestGap=0;
      // A test page has no animation loop. Leave the renderer and office responsive between batches.
      while (steps<640 && !arrived() && (sailQA.PassagePilot.target || trip.waiting)) {
        sailQA.step(.05,0); steps++;
        grounding ||= sailQA.Boat.ground>0;
        if (stage==='escort') widestGap=Math.max(widestGap,sailQA.FogVoyage.range(trip.crew));
        if (watch && trip.leg!==leg) break;
      }
      sailQA.step(.01); sailQA.FogVoyage.hud(); sailQA.render();
      return {widestGap,watchedHandover:watch && trip.leg!==leg, chartPreserved:sailQA.byId('chart').open && sailQA.Cam.beforePassage===view,
        arrived:arrived(),elapsed:steps*.05,grounding,pilot:!!sailQA.PassagePilot.target,
        message:sailQA.byId('toast').textContent,mode:sailQA.Chart.pilotage().mode,gap:Math.round(sailQA.FogVoyage.range(trip.crew)),leg:trip.leg,
        range:Math.round(sailQA.FogVoyage.range(sailQA.FogVoyage.goal(trip))), waiting:!!trip.waiting};
    },stage);
    elapsed+=state.elapsed;
    if (fixes.at(-1)!==state.leg) fixes.push(state.leg);
    assert.ok(!state.grounding,stage+' grounded '+JSON.stringify(state));
    assert.ok(state.widestGap<=55,'Following her channel should not leave the fishing boat behind '+JSON.stringify(state));
    if (state.watchedHandover) {
      assert.ok(state.chartPreserved,'chart and passage camera stay open across the escort handover');
      chartedHandover=true;
      await page.keyboard.press('Escape');
    }
    if (state.arrived) {
      if (stage==='escort') assert.ok(chartedHandover,'read the chart through a real waypoint');
      if (await page.locator('#chart').isVisible()) await page.keyboard.press('Escape');
      await page.evaluate(()=>{sailQA.UI.t=0; sailQA.UI.update(.12,sailQA.Weather.cur); sailQA.render();});
      return {elapsed:Math.round(elapsed),starts,fixes,gap:state.gap};
    }
    if (!state.pilot && !state.waiting) {
      if (await page.locator('#chart').isVisible()) await page.keyboard.press('Escape');
      if (state.message==='近岸浅水，请接管船舵') {
        // Take the tiller through the narrow harbour exit when the pilot hands it back.
        const manual=await page.evaluate(()=>{
          let grounded=false;
          for (let n=0;n<180;n++){
            const p=sailQA.Chart.pilotage(), aim=p.aim ?? sailQA.courseTo(sailQA.FogVoyage.goal(sailQA.FogVoyage.live)).bearing;
            const e=sailQA.angWrap(-aim*sailQA.radiansPerDegree-sailQA.Boat.heading)-1.8*sailQA.Boat.yawRate;
            for (const [key,pressed] of [['KeyA',e>.045],['KeyD',e<-.045]]) {
              if (!!sailQA.Keys[key]!==pressed) dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code:key,key:key[3].toLowerCase()}));
            }
            sailQA.step(.05,0); grounded ||= sailQA.Boat.ground>0;
          }
          for(const key of ['KeyA','KeyD']) dispatchEvent(new KeyboardEvent('keyup',{code:key,key:key[3].toLowerCase()}));
          return grounded;
        });
        assert.ok(!manual,stage+' grounded while hand steering'); elapsed+=9;
      }
      assert.ok(starts++<8,stage+' could not hold the fairway '+JSON.stringify(state));
      const guide=page.locator('#fog-watch [data-fog-action="pilot"]');
      if (await guide.isVisible()) await guide.click();
      else {
        await page.keyboard.press('g');
        assert.ok(await page.locator('#passage-start').isEnabled(),stage+' cannot navigate '+JSON.stringify(state));
        await page.locator('#passage-start').click();
      }
      if (stage==='escort' && !chartedHandover) await page.keyboard.press('g');
    } else if (stage==='escort' && state.pilot && !chartedHandover && !await page.locator('#chart').isVisible()) {
      await page.keyboard.press('g');
    }
  }
  assert.fail(stage+' exceeded crossing duration');
}
async function run(browser,route) {
  const context=await browser.newContext({viewport:route==='inner'?{width:1100,height:760}:{width:390,height:844},hasTouch:route==='outer'});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const photos=process.env.FOG_PHOTOS;
  async function snap(name) {
    if (photos) {await page.evaluate(()=>sailQA.render()); await page.screenshot({path:path.join(photos,route+'-'+name+'.jpg'),quality:91});}
  }
  const ready=async()=>{
    await waitForVoyageFrame(page);
    await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  };
  const office=()=>page.keyboard.press('k');
  const action=async id=>{
    const scope=await page.locator('#port-office').isVisible()?'#port-office':'#fog-watch';
    await page.locator(scope+' [data-fog-action="'+id+'"]').click();
  };
  try {
    // The opening is one of seven live harbour passages; keep the same noon breeze on both routes.
    await page.goto(pathToFileURL(qaGamePath()).href+'?test&seed=154');
    await ready();
    // Borrow the chart at the keeper's quay: the Moon Gate waters lie off the cape,
    // across the bay from the departure quay (#732). harbour-windward sails that crossing.
    await page.evaluate(()=>sailQA.VoyageSurvival.placeAtPort('cape'));
    await office(); await action('start');
    await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='out' && !sailQA.FogVoyage.busy);
    assert.equal(await page.evaluate(()=>sailQA.Chart.stopAtMark),true,'slow down at the sighting station');
    const outward=await sailUntil(page,'out');
    const originalView=await page.evaluate(()=>{
      const v=sailQA.Cam.beforePassage || sailQA.Cam; return [v.mode,v.yawOff,v.pitch];
    });
    const looked=await page.locator('#fog-watch [data-fog-action=look]').isVisible();
    if (looked) await action('look');
    await page.waitForFunction(()=>sailQA.FogVoyage.canLog());
    if (looked) assert.equal(await page.evaluate(()=>sailQA.Chart.pilotage().mode),'arrived','no course reversal while drawing the arch');
    await snap('透过石拱');
    let expectedView=originalView;
    if (looked && route==='inner'){
      // Keep a player's framing if they moved the camera while taking the bearing.
      await page.mouse.move(542,400); await page.mouse.down(); await page.mouse.move(542,388,{steps:3}); await page.mouse.up();
      expectedView=await page.evaluate(()=>[sailQA.Cam.mode,sailQA.Cam.yawOff,sailQA.Cam.pitch]);
      assert.ok(Math.abs(originalView[2]-expectedView[2])>.01);
    }
    await action('note'); await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='meet' && !sailQA.FogVoyage.busy);
    if(looked) assert.deepEqual(await page.evaluate(()=>[sailQA.Cam.mode,sailQA.Cam.yawOff,sailQA.Cam.pitch]),expectedView);
    const meet=await sailUntil(page,'meet');
    const view=await page.evaluate(()=>[sailQA.Cam.mode,sailQA.Cam.yawOff]);
    await page.locator('#fog-glance').click();
    const alignment=await page.evaluate(()=>{
      const crew=sailQA.FogVoyage.companion;
      const x=sailQA.Globe.dx(crew.x-sailQA.Waves.originX)-sailQA.Cam.pos[0], z=crew.z-sailQA.Waves.originZ-sailQA.Cam.pos[2];
      return (x*sailQA.Cam.dir[0]+z*sailQA.Cam.dir[2])/Math.hypot(x,z);
    });
    assert.ok(alignment>.98,'the glance actually frames the other boat');
    await snap('岩外相遇');
    await page.locator('#fog-glance').click();
    assert.deepEqual(await page.evaluate(()=>[sailQA.Cam.mode,sailQA.Cam.yawOff]),view);
    if (route==='inner') {
      const record=await page.evaluate(()=>({id:sailQA.FogVoyage.live.id,ship:sailQA.Boat.ship.id,mark:{...sailQA.FogVoyage.live.log.mark}}));
      await action('later'); await page.waitForFunction(()=>sailQA.FogVoyage.live?.rest && !sailQA.FogVoyage.busy);
      assert.ok(await page.locator('#fog-watch').isHidden());
      await page.reload(); await ready();
      await page.keyboard.press('b');
      assert.ok(await page.locator('.fleet-ship[data-ship]:not([aria-pressed=true])').first().isDisabled(),
        'A paused escort keeps its assigned boat');
      await page.keyboard.press('Escape');
      await office(); await action('resume');
      await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='meet' && !sailQA.FogVoyage.busy);
      assert.deepEqual(await page.evaluate(()=>({id:sailQA.FogVoyage.live.id,ship:sailQA.Boat.ship.id,mark:sailQA.FogVoyage.live.log.mark})),record);
    }
    await action(route); await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='escort' && !sailQA.FogVoyage.busy);
    if (route==='outer') {
      await office(); await action('rest'); await page.waitForFunction(()=>sailQA.FogVoyage.live.rest && !sailQA.FogVoyage.busy);
      await action('resume'); await page.waitForFunction(()=>!sailQA.FogVoyage.live.rest && !sailQA.FogVoyage.busy);
    }
    const home=await sailUntil(page,'escort');
    // Sampled every half minute, so a short leg can pass between two readings.
    assert.ok(home.fixes[0]===0 && home.fixes.at(-1)===4 && home.fixes.every((leg,i)=>!i || leg>home.fixes[i-1]),JSON.stringify(home));
    const arrival=await page.evaluate(()=>({mist:sailQA.FogVoyage.mist(),player:sailQA.harbourAt()?.id,
      crew:Math.round(sailQA.chartLeg(sailQA.FogVoyage.berth.x,sailQA.FogVoyage.berth.z,sailQA.FogVoyage.live.crew.x,sailQA.FogVoyage.live.crew.z).range)}));
    assert.equal(arrival.player,'cape'); assert.ok(arrival.crew<=40 && arrival.mist>.6);
    await snap('雾中靠港');
    if (photos) {
      await page.locator('#fog-glance').click();
      await snap('渔船灯火');
      await page.locator('#fog-glance').click();
    }
    await action('dock');
    await page.waitForFunction(()=>!sailQA.FogVoyage.live && !sailQA.FogVoyage.busy);
    await office(); await action('map');
    assert.ok(await page.locator('#fog-track-key').isVisible(),'local chart identifies both tracks');
    await snap('同行航迹');
    const fishing=await checkCrewReturn(page,route,action,snap,ready);
    await page.reload(); await ready();
    const archive=await page.evaluate(()=>({route:sailQA.FogVoyage.book.last.route,returns:sailQA.FogVoyage.book.returns,active:sailQA.FogVoyage.book.active,
      player:sailQA.FogVoyage.chartLog.player.length,follower:sailQA.FogVoyage.chartLog.follower.length}));
    assert.equal(archive.route,route); assert.equal(archive.returns,1); assert.equal(archive.active,null);
    assert.ok(archive.player>32 && archive.follower>32); assert.deepEqual(errors,[]);
    console.log(route,{outward,meet,home,arrival,archive,fishing});
  } finally {await context.close();}
}
(async()=>{
  const browser=await launchBrowser();
  try {for (const route of ['inner','outer']) await run(browser,route);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
