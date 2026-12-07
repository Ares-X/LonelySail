/* Follow the charted water on both routes from the ordinary harbour. The clock advances
   between inputs as it does in the simulation. Neither boat is inserted at a gate. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const checkCrewReturn=require('./check-crew-return.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function sailUntil(page, stage) {
  let elapsed=0, starts=0, chartedHandover=false;
  const fixes=[];
  while (elapsed<1800) {
    const state=await page.evaluate(stage=>{
      const trip=FogVoyage.live;
      const arrived=()=>stage==='out' ? FogVoyage.sightLine() :
        stage==='meet' ? FogVoyage.range(trip.crew)<=45 : FogVoyage.canDock(trip);
      const leg=trip.leg, view=Cam.beforePassage;
      const watch=stage==='escort' && !!PassagePilot.target && byId('chart').open;
      let steps=0, grounding=false;
      // A test page has no animation loop. Leave the renderer and office responsive between batches.
      while (steps<640 && !arrived() && (PassagePilot.target || trip.waiting)) {
        GAME.step(.05,0); steps++;
        grounding ||= Boat.ground>0;
        if (watch && trip.leg!==leg) break;
      }
      GAME.step(.01); FogVoyage.hud(); GAME.render();
      return {watchedHandover:watch && trip.leg!==leg, chartPreserved:byId('chart').open && Cam.beforePassage===view,
        arrived:arrived(),elapsed:steps*.05,grounding,pilot:!!PassagePilot.target,
        message:byId('toast').textContent,mode:Chart.pilotage().mode,gap:Math.round(FogVoyage.range(trip.crew)),leg:trip.leg,
        range:Math.round(FogVoyage.range(FogVoyage.goal(trip))), waiting:!!trip.waiting};
    },stage);
    elapsed+=state.elapsed;
    if (fixes.at(-1)!==state.leg) fixes.push(state.leg);
    assert.ok(!state.grounding,stage+' grounded '+JSON.stringify(state));
    if (state.watchedHandover) {
      assert.ok(state.chartPreserved,'chart and passage camera stay open across the escort handover');
      chartedHandover=true;
      await page.keyboard.press('Escape');
    }
    if (state.arrived) {
      if (stage==='escort') assert.ok(chartedHandover,'read the chart through a real waypoint');
      if (await page.locator('#chart').isVisible()) await page.keyboard.press('Escape');
      await page.evaluate(()=>{UI.t=0; UI.update(.12,Weather.cur); GAME.render();});
      return {elapsed:Math.round(elapsed),starts,fixes,gap:state.gap};
    }
    if (!state.pilot && !state.waiting) {
      if (await page.locator('#chart').isVisible()) await page.keyboard.press('Escape');
      if (state.message==='近岸浅水，请接管船舵') {
        // Take the tiller through the narrow harbour exit when the pilot hands it back.
        const manual=await page.evaluate(()=>{
          let grounded=false;
          for (let n=0;n<180;n++){
            const p=Chart.pilotage(), aim=p.aim ?? courseTo(FogVoyage.goal(FogVoyage.live)).bearing;
            const e=angWrap(-aim*radiansPerDegree-Boat.heading)-1.8*Boat.yawRate;
            for (const [key,pressed] of [['KeyA',e>.045],['KeyD',e<-.045]]) {
              if (!!Keys[key]!==pressed) dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code:key,key:key[3].toLowerCase()}));
            }
            GAME.step(.05,0); grounded ||= Boat.ground>0;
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
    if (photos) {await page.evaluate(()=>GAME.render()); await page.screenshot({path:path.join(photos,route+'-'+name+'.jpg'),quality:91});}
  }
  const ready=()=>page.evaluate(()=>Ledger.ready.then(()=>true));
  const office=()=>page.keyboard.press('k');
  const action=async id=>{
    const scope=await page.locator('#port-office').isVisible()?'#port-office':'#fog-watch';
    await page.locator(scope+' [data-fog-action="'+id+'"]').click();
  };
  try {
    await page.goto(pathToFileURL(path.resolve(__dirname,'..','lone_sail_v2.html')).href+'?test');
    await ready(); await office(); await action('start');
    await page.waitForFunction(()=>FogVoyage.live?.stage==='out' && !FogVoyage.busy);
    const outward=await sailUntil(page,'out');
    const originalView=await page.evaluate(()=>{
      const v=Cam.beforePassage || Cam; return [v.mode,v.yawOff,v.pitch];
    });
    const looked=await page.locator('#fog-watch [data-fog-action=look]').isVisible();
    if (looked) await action('look');
    await page.waitForFunction(()=>FogVoyage.canLog());
    await snap('透过石拱');
    let expectedView=originalView;
    if (looked && route==='inner'){
      // Keep a player's framing if they moved the camera while taking the bearing.
      await page.mouse.move(542,400); await page.mouse.down(); await page.mouse.move(542,388,{steps:3}); await page.mouse.up();
      expectedView=await page.evaluate(()=>[Cam.mode,Cam.yawOff,Cam.pitch]);
      assert.ok(Math.abs(originalView[2]-expectedView[2])>.01);
    }
    await action('note'); await page.waitForFunction(()=>FogVoyage.live?.stage==='meet' && !FogVoyage.busy);
    if(looked) assert.deepEqual(await page.evaluate(()=>[Cam.mode,Cam.yawOff,Cam.pitch]),expectedView);
    const meet=await sailUntil(page,'meet');
    const view=await page.evaluate(()=>[Cam.mode,Cam.yawOff]);
    await page.locator('#fog-glance').click();
    const alignment=await page.evaluate(()=>{
      const crew=FogVoyage.companion;
      const x=Globe.dx(crew.x-Waves.originX)-Cam.pos[0], z=crew.z-Waves.originZ-Cam.pos[2];
      return (x*Cam.dir[0]+z*Cam.dir[2])/Math.hypot(x,z);
    });
    assert.ok(alignment>.98,'the glance actually frames the other boat');
    await snap('岩外相遇');
    await page.locator('#fog-glance').click();
    assert.deepEqual(await page.evaluate(()=>[Cam.mode,Cam.yawOff]),view);
    if (route==='inner') {
      const record=await page.evaluate(()=>({id:FogVoyage.live.id,ship:Boat.ship.id,mark:{...FogVoyage.live.log.mark}}));
      await action('later'); await page.waitForFunction(()=>FogVoyage.live?.rest && !FogVoyage.busy);
      assert.ok(await page.locator('#fog-watch').isHidden());
      await page.reload(); await ready();
      await page.keyboard.press('b');
      assert.ok(await page.locator('.fleet-ship[data-ship]:not([aria-pressed=true])').first().isDisabled(),
        'A paused escort keeps its assigned boat');
      await page.keyboard.press('Escape');
      await office(); await action('resume');
      await page.waitForFunction(()=>FogVoyage.live?.stage==='meet' && !FogVoyage.busy);
      assert.deepEqual(await page.evaluate(()=>({id:FogVoyage.live.id,ship:Boat.ship.id,mark:FogVoyage.live.log.mark})),record);
    }
    await action(route); await page.waitForFunction(()=>FogVoyage.live?.stage==='escort' && !FogVoyage.busy);
    if (route==='outer') {
      await office(); await action('rest'); await page.waitForFunction(()=>FogVoyage.live.rest && !FogVoyage.busy);
      await action('resume'); await page.waitForFunction(()=>!FogVoyage.live.rest && !FogVoyage.busy);
    }
    const home=await sailUntil(page,'escort');
    assert.deepEqual(home.fixes,[0,1,2,3,4]);
    const arrival=await page.evaluate(()=>({mist:FogVoyage.mist(),player:PortOffice.atPort()?.id,
      crew:Math.round(chartLeg(FogVoyage.berth.x,FogVoyage.berth.z,FogVoyage.live.crew.x,FogVoyage.live.crew.z).range)}));
    assert.equal(arrival.player,'cape'); assert.ok(arrival.crew<=40 && arrival.mist>.6);
    await snap('雾中靠港');
    if (photos) {
      await page.locator('#fog-glance').click();
      await snap('渔船灯火');
      await page.locator('#fog-glance').click();
    }
    await action('dock');
    await page.waitForFunction(()=>!FogVoyage.live && !FogVoyage.busy);
    await office(); await action('map');
    assert.ok(await page.locator('#fog-track-key').isVisible(),'local chart identifies both tracks');
    await snap('同行航迹');
    const fishing=await checkCrewReturn(page,route,action,snap);
    await page.reload(); await ready();
    const archive=await page.evaluate(()=>({route:FogVoyage.book.last.route,returns:FogVoyage.book.returns,active:FogVoyage.book.active,
      player:FogVoyage.chartLog.player.length,follower:FogVoyage.chartLog.follower.length}));
    assert.equal(archive.route,route); assert.equal(archive.returns,1); assert.equal(archive.active,null);
    assert.ok(archive.player>32 && archive.follower>32); assert.deepEqual(errors,[]);
    console.log(route,{outward,meet,home,arrival,archive,fishing});
  } finally {await context.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {for (const route of ['inner','outer']) await run(browser,route);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
