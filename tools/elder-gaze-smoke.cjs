// Exercise an unobstructed sighting and the same bearing from behind a real island.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function main() {
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage({viewport: {width: 768, height: 432}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = pathToFileURL(qaGamePath());
    // Render only the apparition. Hold the fog at the first instant so that
    // drifting mist or a rolling camera cannot make an immobile body pass.
    for (const route of ['encounter=rlyeh','scene=17']) {
      await page.goto(url.href + '?test&' + route);
      await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
      const motion = await page.evaluate(() => {
        const width=320, height=180, start=sailQA.S.simT;
        const uniform1f=sailQA.gl.uniform1f;
        sailQA.gl.uniform1f=function(location,value) {
          if(location===sailQA.PR.sleeper.u.uT) value=start+sailQA.sleeperBank.phase;
          return uniform1f.call(this,location,value);
        };
        function bodyFrame(time) {
          sailQA.S.simT=time;
          sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);
          sailQA.gl.viewport(0,0,width,height);
          sailQA.gl.clearColor(.30,.35,.39,1);
          sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT | sailQA.gl.DEPTH_BUFFER_BIT);
          sailQA.drawVeils(sailQA.Cam.vp,sailQA.Cam.pos,false,sailQA.elderWeather(sailQA.Weather.cur));
          const pixels=new Uint8Array(width*height*4);
          sailQA.gl.readPixels(0,0,width,height,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,pixels);
          return pixels;
        }
        try {
          const a=bodyFrame(start), b=bodyFrame(start+4);
          let changed=0;
          for(let i=0;i<a.length;i+=4) {
            if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12) changed++;
          }
          return {fraction:changed/(width*height), glError:sailQA.gl.getError()};
        } finally { sailQA.S.simT=start; delete sailQA.gl.uniform1f; }
      });
      assert.ok(motion.fraction>.012, route+' '+JSON.stringify(motion));
      assert.equal(motion.glError, 0);
    }
    await page.goto(url.href + '?test&encounter=rlyeh');
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);

    async function advance(frames) {
      let peakLift=0;
      for (let i=0; i<frames; i++) {
        const lift=await page.evaluate(async () => {
          sailQA.warm(.2);
          sailQA.render();
          // WebGL only makes an asynchronous visibility query available on a later event loop turn.
          sailQA.gl.finish();
          await new Promise(requestAnimationFrame);
          return Math.abs(sailQA.Waves.passageHeight(sailQA.Boat.x,sailQA.Boat.z));
        });
        peakLift=Math.max(peakLift,lift);
      }
      return page.evaluate(peakLift => ({peakLift, level:sailQA.ElderGaze.level, pressure:sailQA.ElderGaze.pressure,
        seen:sailQA.ElderGaze.visible===sailQA.sleeperBank, captured:Number.isFinite(sailQA.ElderGaze.capturedAt),
        landmark:sailQA.ElderGaze.visible?.kind || null, swimmers:sailQA.ReefSwimmers.heads.length,
        glError:sailQA.gl.getError()}),peakLift);
    }
    const readAnchor=()=>page.evaluate(()=>{
      sailQA.render();
      const p=sailQA.PR.sleeper, a=sailQA.gl.getUniform(p.p,p.u.uAnchor);
      return [sailQA.Waves.originX+a[0],sailQA.Waves.originZ+a[2]];
    });
    const startAnchor=await readAnchor();
    const exposed = await advance(50);
    const endAnchor=await readAnchor();
    const travel=Math.hypot(endAnchor[0]-startAnchor[0],endAnchor[1]-startAnchor[1]);
    assert.ok(travel>30 && travel<70,'world-space travel in ten seconds: '+travel);
    assert.ok(await page.evaluate(()=>sailQA.ElderGaze.watch>.3),'meeting the eye raises pressure');

    assert.ok(exposed.seen && exposed.level>.8 && exposed.captured, JSON.stringify(exposed));
    assert.equal(exposed.glError, 0);
    assert.ok(exposed.peakLift>.35,JSON.stringify(exposed));
    await page.emulateMedia({reducedMotion:'reduce'});
    const reduced = await advance(3);
    assert.ok(reduced.level>.8 && !reduced.captured);
    const optics = await page.evaluate(() => Array.from(sailQA.gl.getUniform(sailQA.PR.comp.p,sailQA.PR.comp.u.uGaze)));
    assert.deepEqual(optics.slice(2), [0,0], 'reduced motion keeps the grade and removes moving optics');

    await page.evaluate(() => {
      // Water on the far side of the high island southwest of the sleeper.
      const x=sailQA.Globe.dx(sailQA.sleeperBank.x-sailQA.Waves.originX), z=sailQA.sleeperBank.z-sailQA.Waves.originZ;
      sailQA.Cam.encounter=false; sailQA.Cam.mode=3;
      sailQA.Cam.dbgPos=[x-1085,2,z-1068]; sailQA.Cam.dbgTgt=[x,160,z]; sailQA.Cam.dbgFov=42;
    });
    const hidden = await advance(80);
    assert.ok(hidden.pressure>.3 && !hidden.seen && hidden.level<.015, JSON.stringify(hidden));
    assert.equal(hidden.glError, 0);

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
    assert.equal(relief.glError, 0);
    await sailTo('devil-reef');
    const crossing = await advance(30);
    assert.ok(crossing.landmark==='devil-reef' && crossing.level>.09, JSON.stringify(crossing));
    assert.equal(crossing.glError, 0);
    assert.equal(crossing.peakLift,0);
    await page.evaluate(()=>{ sailQA.Weather.hour=12; sailQA.Weather.hourTgt=null; sailQA.Weather.paused=true; });
    const daylight=await advance(60);
    assert.ok(daylight.swimmers===0 && daylight.landmark===null && daylight.level<.01, JSON.stringify(daylight));
    assert.equal(daylight.glError, 0);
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
    // mesh must finish off-frame, free the GPU buffers, and allow a fresh request.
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
        const mesh=job.mesh;
        sailQA.releaseDistantScenery(site.x,site.z+30000);
        if(sailQA.nearbyScenery.has(site.id) || sailQA.gl.isVertexArray(mesh.vao) ||
           Object.values(mesh.bufs).some(buffer=>sailQA.gl.isBuffer(buffer)))return false;
        prepare();
        const next=sailQA.nearbyScenery.get(site.id);
        sailQA.releaseDistantScenery(site.x,site.z+30000);
        return !!next && next!==job && !sailQA.pendingScenery.has(next) && sailQA.gl.getError()===0;
      },id);
      assert.ok(streamed,id+' offshore approach, eviction and re-entry');
    }
    assert.deepEqual(errors, []);
    assert.equal((await page.locator('#err').textContent()).trim(), '');
    console.log(JSON.stringify({travel,approach,exposed,reduced,hidden,relief,crossing,daylight}));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
