// Exercise an unobstructed sighting and the same bearing from behind a real island.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');

runBrowserSmoke(async browser=>{
    const page = await browser.newPage({viewport: {width: 768, height: 432}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = pathToFileURL(qaGamePath());
    await page.goto(url.href + '?test&encounter=rlyeh');
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    // The first frames ask for the sleeper's model; nothing of it is drawn before it is in.
    await page.waitForFunction(()=>{sailQA.render();return sailQA.Sleeper.state==='ready';},null,{timeout:240000});
    await waitForVoyageFrame(page);
    // This encounter starts under full sail in a storm. A skipper reefs before
    // watching the apparition; otherwise a wreck resets the occlusion camera.
    await page.keyboard.down('s');
    await page.evaluate(()=>{sailQA.warm(3.5);sailQA.render();});
    await page.keyboard.up('s');
    assert.equal(await page.evaluate(()=>sailQA.Boat.area),0);

    async function advance(frames) {
      let peakLift=0;
      for (let i=0; i<frames; i++) {
        const lift=await page.evaluate(async () => {
          sailQA.warm(.2);
          sailQA.render();
          // The visibility query's answer arrives on a later event loop turn.
          await new Promise(requestAnimationFrame);
          return Math.abs(sailQA.Waves.passageHeight(sailQA.Boat.x,sailQA.Boat.z));
        });
        peakLift=Math.max(peakLift,lift);
      }
      return page.evaluate(peakLift => ({peakLift, level:sailQA.ElderGaze.level, pressure:sailQA.ElderGaze.pressure,
        seen:sailQA.ElderGaze.visible===sailQA.sleeperBank, captured:Number.isFinite(sailQA.ElderGaze.capturedAt),
        landmark:sailQA.ElderGaze.visible?.kind || null, quiet:sailQA.ElderGaze.quiet,swimmers:sailQA.ReefSwimmers.heads.length}),peakLift);
    }
    const readAnchor=()=>page.evaluate(()=>{
      sailQA.render();
      return [sailQA.SleeperPassage.x,sailQA.SleeperPassage.z];
    });
    await page.evaluate(()=>document.addEventListener('click',()=>{
      const {Snd}=sailQA;
      Snd.init(); Snd.setVol(.32,.76); Snd.ctx.resume();
    },{once:true}));
    await page.mouse.click(10,200);
    await page.waitForFunction(()=>sailQA.Snd.ctx?.state==='running');
    const quiet=await page.evaluate(async()=>{
      const {Snd,ElderGaze,step,render}=sailQA, ctx=Snd.ctx;
      const meter=ctx.createAnalyser(), wave=new Float32Array(meter.fftSize);
      Snd.apparitionGate.connect(meter);
      const peak=()=>{meter.getFloatTimeDomainData(wave);return Math.max(...wave.map(Math.abs));};
      const deadline=performance.now()+12000;
      let start=null, before=0, during=0, recovered=0, beforeReveal=0, duration=0;
      while (performance.now()<deadline) {
        const now=ctx.currentTime;
        step(.032); render();
        if (ElderGaze.quiet) {
          start??=now;
          beforeReveal=Math.max(beforeReveal,ElderGaze.level,ElderGaze.watch);
          if(now-start>.12)during=Math.max(during,peak());
        } else if (start===null) before=Math.max(before,peak());
        else {
          duration||=now-start;
          if(now-start>duration+.45) {
            recovered=Math.max(recovered,peak());
            if(recovered>.0001)break;
          }
        }
        await new Promise(resolve=>setTimeout(resolve,24));
      }
      Snd.apparitionGate.disconnect(meter);
      return {before,during,recovered,beforeReveal,duration};
    });
    assert.ok(quiet.duration>=2.98 && quiet.duration<3.22,JSON.stringify(quiet));
    assert.ok(quiet.during<1e-7 && quiet.beforeReveal===0 && quiet.recovered>.0001,JSON.stringify(quiet));
    console.log('Apparition output gate:',JSON.stringify(quiet));
    const startAnchor=await readAnchor();
    const exposed = await advance(50);
    const endAnchor=await readAnchor();
    const travel=Math.hypot(endAnchor[0]-startAnchor[0],endAnchor[1]-startAnchor[1]);
    assert.ok(travel>30 && travel<70,'world-space travel in ten seconds: '+travel);
    assert.ok(await page.evaluate(()=>sailQA.ElderGaze.watch>.3),'meeting the eye raises pressure');

    assert.ok(exposed.seen && exposed.level>.8 && exposed.captured, JSON.stringify(exposed));
    assert.ok(exposed.peakLift>.35,JSON.stringify(exposed));
    await page.emulateMedia({reducedMotion:'reduce'});
    const reduced = await advance(3);
    assert.ok(reduced.level>.8 && !reduced.captured);

    await page.evaluate(() => {
      // After the sea chart moved, the southwest sightline is open water.
      // Look back across the seaward side of the eastern skerry.
      const x=sailQA.Globe.dx(sailQA.sleeperBank.x-sailQA.Waves.originX), z=sailQA.sleeperBank.z-sailQA.Waves.originZ;
      sailQA.Cam.encounter=false; sailQA.Cam.mode=3;
      sailQA.Cam.dbgPos=[x+676,.32,z+585]; sailQA.Cam.dbgTgt=[x,160,z]; sailQA.Cam.dbgFov=42;
    });
    const hidden = await advance(80);
    assert.equal(await page.evaluate(()=>sailQA.VoyageSurvival.phase),'aboard','occlusion requires a living skipper');
    assert.ok(hidden.pressure>.3 && !hidden.seen && hidden.level<.015 && !hidden.quiet, JSON.stringify(hidden));

    await page.locator('#chart-open').click();
    await page.locator('#chart-coasts').click();
    for(const [name,id] of [['深渊独石','dagon-tablet'],['魔鬼礁','devil-reef']]){
      await page.locator('#places .place').filter({hasText:name}).click();
      assert.equal(await page.locator('#sea-depart').getAttribute('href'), '?scene='+id);
    }
    await page.keyboard.press('Escape');
    async function sailTo(id){
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#help-open').click();
      await page.locator('#help-tabs [data-manual=trial]').click();
      await page.locator('#scene-course').selectOption(id);
      // The free-sailing manual opens this link in a new tab; reuse the test context.
      await page.goto(await page.locator('#scene-sail').evaluate(anchor=>anchor.href));
      await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
      assert.equal(new URL(page.url()).searchParams.get('scene'), id);
      assert.ok(await page.evaluate(()=>sailQA.underway && sailQA.Boat.ground===0));
    }
    await sailTo('dagon-tablet');
    const relief = await advance(35);
    assert.ok(relief.landmark==='dagon-tablet' && relief.level>.12, JSON.stringify(relief));
    await sailTo('devil-reef');
    // Dawn here is already daylight at 05:41 after the chart moved north.
    // Use the same position and a night/day pair for the visibility check.
    await page.evaluate(()=>{ sailQA.Weather.hour=2; sailQA.Weather.hourTgt=null; sailQA.Weather.paused=true; });
    const crossing = await advance(30);
    assert.ok(crossing.landmark==='devil-reef' && crossing.level>.09, JSON.stringify(crossing));
    assert.equal(crossing.peakLift,0);
    await page.evaluate(()=>{ sailQA.Weather.hour=12; sailQA.Weather.hourTgt=null; sailQA.Weather.paused=true; });
    const daylight=await advance(60);
    assert.ok(daylight.swimmers===0 && daylight.landmark===null && daylight.level<.01, JSON.stringify(daylight));
    await page.goto(url.href+'?test&encounter=rlyeh');
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const approach=await page.evaluate(()=>{
      const body=sailQA.SleeperPassage;
      // Keep the simulation instant and camera fixed. Only the ship changes side.
      function fromSide(side){
        const bearing=body.yaw+Math.atan2(sailQA.sleeperSight[0],sailQA.sleeperSight[1])+side*.52;
        sailQA.Boat.x=sailQA.Globe.dx(body.eye[0]+460*Math.sin(bearing)-sailQA.Waves.originX);
        sailQA.Boat.z=body.eye[2]+460*Math.cos(bearing)-sailQA.Waves.originZ;
        const initial=body.lookYaw;
        body.update(.05,sailQA.Weather.cur);
        const firstStep=Math.abs(body.lookYaw-initial);
        for(let i=1;i<320;i++)body.update(.05,sailQA.Weather.cur);
        return {yaw:body.lookYaw,contact:body.eyeContact,firstStep};
      }
      const left=fromSide(-1), right=fromSide(1);
      // The channel must remain at sea even where the body doubles back.
      let highestBed=-Infinity;
      const sample={};
      for(let t=0;t<264;t+=2){
        body.track(t,sample);
        highestBed=Math.max(highestBed,sailQA.Islands.chartDepth(sample.x,sample.z));
      }
      return {left,right,highestBed};
    });
    assert.ok(approach.left.yaw<-.20 && approach.right.yaw>.20,JSON.stringify(approach));
    assert.ok([approach.left,approach.right].every(s=>s.contact>.65 && s.firstStep<.01),JSON.stringify(approach));
    assert.ok(approach.highestBed<0,JSON.stringify(approach));
    // Enter each local effect from offshore, then leave and return. Its close-up
    // mesh must finish off-frame, drop out of the streaming table, and allow a fresh request.
    for(const id of ['dagon-tablet','devil-reef']){
      const streamed=await page.evaluate(async id=>{
        const site=sailQA.Islands.landmarks.find(i=>i.kind===id);
        const prepare=()=>{
          sailQA.Waves.originX=site.x+(site===sailQA.tabletSite?1250:510); sailQA.Waves.originZ=site.z;
          sailQA.Boat.x=sailQA.Boat.z=0; sailQA.Cam.pos=[0,2,0]; sailQA.Sky.sunDir=[0,-1,0];
          sailQA.Islands.timer=0; sailQA.Islands.update(0); sailQA.ReefSwimmers.update();
        };
        prepare();
        const job=sailQA.nearbyScenery.get(site.id);
        if(!job || job.mesh || !sailQA.pendingScenery.has(job))return false;
        const end=performance.now()+45000;
        while(!job.mesh && performance.now()<end) await new Promise(done=>setTimeout(done,16));
        if(!job.mesh?.count)return false;
        sailQA.releaseDistantScenery(site.x,site.z+30000);
        if(sailQA.nearbyScenery.has(site.id))return false;
        prepare();
        const next=sailQA.nearbyScenery.get(site.id);
        sailQA.releaseDistantScenery(site.x,site.z+30000);
        return !!next && next!==job && !sailQA.pendingScenery.has(next);
      },id);
      assert.ok(streamed,id+' offshore approach, eviction and re-entry');
    }
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(()=>sailQA.runtimeHalted), false);
    assert.equal((await page.locator('#err').textContent()).trim(), '');
    console.log(JSON.stringify({travel,approach,exposed,reduced,hidden,relief,crossing,daylight}));
});
