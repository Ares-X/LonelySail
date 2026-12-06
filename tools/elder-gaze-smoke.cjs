// Exercise an unobstructed sighting and the same bearing from behind a real island.
'use strict';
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
    const url = pathToFileURL(path.join(__dirname, '..', 'lone_sail_v2.html'));
    // Render only the apparition. Hold the fog at the first instant so that
    // drifting mist or a rolling camera cannot make an immobile body pass.
    for (const route of ['encounter=rlyeh','scene=17']) {
      await page.goto(url.href + '?test&' + route);
      await page.waitForFunction(()=>!!window.GAME);
      const motion = await page.evaluate(() => {
        const width=320, height=180, start=S.simT;
        const uniform1f=gl.uniform1f;
        gl.uniform1f=function(location,value) {
          if(location===PR.sleeper.u.uT) value=start+sleeperBank.phase;
          return uniform1f.call(this,location,value);
        };
        function bodyFrame(time) {
          S.simT=time;
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
          gl.viewport(0,0,width,height);
          gl.clearColor(.30,.35,.39,1);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          drawVeils(Cam.vp,Cam.pos,false,elderWeather(Weather.cur));
          const pixels=new Uint8Array(width*height*4);
          gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return pixels;
        }
        try {
          const a=bodyFrame(start), b=bodyFrame(start+4);
          let changed=0;
          for(let i=0;i<a.length;i+=4) {
            if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12) changed++;
          }
          return {fraction:changed/(width*height), glError:gl.getError()};
        } finally { S.simT=start; delete gl.uniform1f; }
      });
      assert.ok(motion.fraction>.012, route+' '+JSON.stringify(motion));
      assert.equal(motion.glError, 0);
    }
    await page.goto(url.href + '?test&encounter=rlyeh');
    await page.waitForFunction(()=>!!window.GAME);

    async function advance(frames) {
      let peakLift=0;
      for (let i=0; i<frames; i++) {
        const lift=await page.evaluate(async () => {
          GAME.warm(.2);
          GAME.render();
          // WebGL only makes an asynchronous visibility query available on a later event loop turn.
          gl.finish();
          await new Promise(requestAnimationFrame);
          return Math.abs(Waves.passageHeight(Boat.x,Boat.z));
        });
        peakLift=Math.max(peakLift,lift);
      }
      return page.evaluate(peakLift => ({peakLift, level:ElderGaze.level, pressure:ElderGaze.pressure,
        seen:ElderGaze.visible===sleeperBank, captured:Number.isFinite(ElderGaze.capturedAt),
        landmark:ElderGaze.visible?.kind || null, swimmers:ReefSwimmers.heads.length,
        glError:gl.getError()}),peakLift);
    }
    const readAnchor=()=>page.evaluate(()=>{
      GAME.render();
      const p=PR.sleeper, a=gl.getUniform(p.p,p.u.uAnchor);
      return [Waves.originX+a[0],Waves.originZ+a[2]];
    });
    const startAnchor=await readAnchor();
    const exposed = await advance(50);
    const endAnchor=await readAnchor();
    const travel=Math.hypot(endAnchor[0]-startAnchor[0],endAnchor[1]-startAnchor[1]);
    assert.ok(travel>30 && travel<70,'world-space travel in ten seconds: '+travel);
    assert.ok(await page.evaluate(()=>ElderGaze.watch>.3),'meeting the eye raises pressure');

    assert.ok(exposed.seen && exposed.level>.8 && exposed.captured, JSON.stringify(exposed));
    assert.equal(exposed.glError, 0);
    assert.ok(exposed.peakLift>.35,JSON.stringify(exposed));
    await page.emulateMedia({reducedMotion:'reduce'});
    const reduced = await advance(3);
    assert.ok(reduced.level>.8 && !reduced.captured);
    const optics = await page.evaluate(() => Array.from(gl.getUniform(PR.comp.p,PR.comp.u.uGaze)));
    assert.deepEqual(optics.slice(2), [0,0], 'reduced motion keeps the grade and removes moving optics');

    await page.evaluate(() => {
      // Water on the far side of the high island southwest of the sleeper.
      const x=Globe.dx(sleeperBank.x-Waves.originX), z=sleeperBank.z-Waves.originZ;
      Cam.encounter=false; Cam.mode=3;
      Cam.dbgPos=[x-1085,2,z-1068]; Cam.dbgTgt=[x,160,z]; Cam.dbgFov=42;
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
      await page.waitForFunction(()=>!!window.GAME);
      assert.equal(new URL(page.url()).searchParams.get('scene'), id);
      assert.ok(await page.evaluate(()=>underway && Boat.ground===0));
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
    await page.evaluate(()=>{ Weather.hour=12; Weather.hourTgt=null; Weather.paused=true; });
    const daylight=await advance(60);
    assert.ok(daylight.swimmers===0 && daylight.landmark===null && daylight.level<.01, JSON.stringify(daylight));
    assert.equal(daylight.glError, 0);
    await page.goto(url.href+'?test&encounter=rlyeh');
    await page.waitForFunction(()=>!!window.GAME);
    const approach=await page.evaluate(()=>{
      const body=SleeperPassage;
      // Keep the simulation instant and camera fixed. Only the ship changes side.
      function fromSide(side){
        const bearing=body.yaw+Math.atan2(sleeperSight[0],sleeperSight[1])+side*.52;
        Boat.x=Globe.dx(body.eye[0]+460*Math.sin(bearing)-Waves.originX);
        Boat.z=body.eye[2]+460*Math.cos(bearing)-Waves.originZ;
        const initial=body.lookYaw;
        body.update(.05,Weather.cur);
        const firstStep=Math.abs(body.lookYaw-initial);
        for(let i=1;i<320;i++)body.update(.05,Weather.cur);
        return {yaw:body.lookYaw,contact:body.eyeContact,firstStep};
      }
      const left=fromSide(-1), right=fromSide(1);
      // The channel must remain at sea even where the body doubles back.
      let highestBed=-Infinity;
      const sample={};
      for(let t=0;t<264;t+=2){
        body.track(t,sample);
        highestBed=Math.max(highestBed,Islands.chartDepth(sample.x,sample.z));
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
        const site=Islands.landmarks.find(i=>i.kind===id);
        const prepare=()=>{
          Waves.originX=site.x+(site===tabletSite?1250:510); Waves.originZ=site.z;
          Boat.x=Boat.z=0; Cam.pos=[0,2,0]; Sky.sunDir=[0,-1,0];
          Islands.timer=0; Islands.update(0); ReefSwimmers.update();
        };
        prepare();
        const job=nearbyScenery.get(site.id);
        if(!job || job.mesh || !pendingScenery.has(job))return false;
        const end=performance.now()+45000;
        while(!job.mesh && performance.now()<end) await new Promise(done=>setTimeout(done,16));
        if(!job.mesh?.count)return false;
        const mesh=job.mesh;
        releaseDistantScenery(site.x,site.z+30000);
        if(nearbyScenery.has(site.id) || gl.isVertexArray(mesh.vao) ||
           Object.values(mesh.bufs).some(buffer=>gl.isBuffer(buffer)))return false;
        prepare();
        const next=nearbyScenery.get(site.id);
        releaseDistantScenery(site.x,site.z+30000);
        return !!next && next!==job && !pendingScenery.has(next) && gl.getError()===0;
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
