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

    async function advance(frames) {
      for (let i=0; i<frames; i++) {
        await page.evaluate(async () => {
          GAME.warm(.2);
          GAME.render();
          // WebGL only makes an asynchronous visibility query available on a later event loop turn.
          gl.finish();
          await new Promise(requestAnimationFrame);
        });
      }
      return page.evaluate(() => ({level:ElderGaze.level, pressure:ElderGaze.pressure,
        seen:ElderGaze.visible===sleeperBank, captured:Number.isFinite(ElderGaze.capturedAt),
        landmark:ElderGaze.visible?.kind || null, swimmers:ReefSwimmers.heads.length,
        glError:gl.getError()}));
    }
    const exposed = await advance(50);
    assert.ok(exposed.seen && exposed.level>.8 && exposed.captured, JSON.stringify(exposed));
    assert.equal(exposed.glError, 0);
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
      await page.locator('#help-open').click();
      await page.locator('#scene-course').selectOption(id);
      // The free-sailing manual opens this link in a new tab; reuse the test context.
      await page.goto(await page.locator('#scene-sail').evaluate(anchor=>anchor.href));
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
    await page.evaluate(()=>{ Weather.hour=12; Weather.hourTgt=null; Weather.paused=true; });
    const daylight=await advance(60);
    assert.ok(daylight.swimmers===0 && daylight.landmark===null && daylight.level<.01, JSON.stringify(daylight));
    assert.equal(daylight.glError, 0);
    assert.deepEqual(errors, []);
    assert.equal((await page.locator('#err').textContent()).trim(), '');
    console.log(JSON.stringify({exposed, reduced, hidden, relief, crossing, daylight}));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
