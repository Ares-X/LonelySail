/* Follow a seeded fog sighting with the real helm and save it through the camera. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
const game=pathToFileURL(path.join(__dirname,'..','lone_sail_v2.html')).href+'?scene=rose-swell&test';

async function helm(page, away, stopAt) {
  let held=null;
  await page.keyboard.down('w');
  try {
    for (let segment=0;segment<165;segment++) {
      const state=await page.evaluate(away=>{
        const event=VoyageEncounters.active;
        if (event?.id!==DriftLantern.id) return null;
        const [x,z]=DriftLantern.position(event), dx=x-Boat.x, dz=z-Boat.z;
        const desired=Math.atan2(dx,dz)+(away?Math.PI:0);
        return {distance:Math.hypot(dx,dz), correction:angWrap(desired-Boat.heading)-Boat.yawRate*1.5,
          speed:Boat.u, elapsed:S.simT-event.startedAt};
      },away);
      if (!state || (!away && state.distance<stopAt)) return state;
      const key=state.correction>.13?'a':state.correction<-.13?'d':null;
      if (key!==held) {
        if (held) await page.keyboard.up(held);
        if (key) await page.keyboard.down(key);
        held=key;
      }
      await page.evaluate(()=>{ for(let tick=0;tick<42;tick++) GAME.step(1/30); });
    }
    throw Error('The sail did not reach the expected range or depart.');
  }finally{
    if(held)await page.keyboard.up(held);
    await page.keyboard.up('w');
  }
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(game);
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    await page.keyboard.press('4');
    const first=await page.evaluate(()=>{
      GAME.warm(16);
      const director=VoyageEncounters;
      S.dist=180;
      for (let time=78;time<1400;time+=6) {
        S.simT=time;
        director.update(Weather.cur);
        const event=director.active;
        if (event?.id!==DriftLantern.id) continue;
        const [x,z]=DriftLantern.position(event);
        const hidden=!DriftLantern.inView(x,z,5);
        const cellX=Math.floor(Globe.dx(Weather.absX()-DEPARTURE.x)/256);
        const cellZ=Math.floor((Weather.absZ()-DEPARTURE.z)/256);
        const seed=director.seed+Math.floor(time/director.interval);
        const repeat=DriftLantern.start(Weather.cur,cellX,cellZ,seed);
        const deterministic=repeat?.x===event.x && repeat?.z===event.z &&
          repeat?.vx===event.vx && repeat?.vz===event.vz;
        const worldX=event.x;
        // Moving the floating origin by one image of the globe preserves the sighting.
        Waves.originX+=Globe.width;
        const seam=DriftLantern.position(event);
        Waves.originX-=Globe.width;
        director.cue();
        return {distance:Math.hypot(x-Boat.x,z-Boat.z),hidden,seamError:Math.abs(seam[0]-x),
          fog:Weather.cur.fogA,worldX,time,deterministic};
      }
      return {fog:Weather.cur.fogA,storm:Weather.cur.storm,underway,u:Boat.u,dist:S.dist};
    });
    assert.ok(first.distance>150 && first.distance<260,JSON.stringify(first));
    assert.equal(first.hidden,true);
    assert.equal(first.deterministic,true);
    assert.ok(first.seamError<1e-7);
    assert.match(await page.locator('#toast').textContent(),/雾里透出一盏漂灯/);

    const reached=await helm(page,false,62);
    assert.ok(reached && reached.distance<62,JSON.stringify(reached));
    await page.keyboard.press('c');
    await page.keyboard.press('c');
    await page.keyboard.press('p');
    assert.match(await page.locator('#nature-trace').textContent(),/漂灯/);
    await page.locator('#nature-zoom').click();
    await page.locator('#nature-zoom').click();
    const aimed=await page.evaluate(()=>{
      const event=VoyageEncounters.active;
      const [x,z]=DriftLantern.position(event);
      return angWrap(Math.atan2(x-Cam.pos[0],z-Cam.pos[2])-Math.atan2(Cam.dir[0],Cam.dir[2]));
    });
    const dx=Math.round(aimed/.005);
    if(Math.abs(dx)>3) {
      await page.mouse.move(480,280);
      await page.mouse.down();
      await page.mouse.move(480+dx,280);
      await page.mouse.up();
    }
    const subject=await page.evaluate(()=>{
      Cam.update(0);
      GAME.render();
      return Naturalist.subject()?.encounter;
    });
    assert.equal(subject,'unmoored-lantern');
    if(process.env.ENCOUNTER_CAPTURES) {
      await page.waitForFunction(()=>getComputedStyle(byId('cover-art')).opacity==='0');
      await page.screenshot({path:path.join(process.env.ENCOUNTER_CAPTURES,'unmoored-lantern.png')});
    }
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!Naturalist.saving);
    assert.match(await page.locator('#nature-trace').textContent(),/记下了海上发现 · 无主漂灯/);
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!Naturalist.saving);
    const recorded=await page.evaluate(async()=>{
      const snapshot=SaveArchive.parse(JSON.stringify(await SaveArchive.snapshot())).account.journal;
      return {discoveries:snapshot.discoveries,photos:snapshot.photos.map(photo=>photo.title),error:gl.getError()};
    });
    assert.deepEqual(recorded.discoveries.map(entry=>entry.id),['unmoored-lantern']);
    assert.deepEqual(recorded.photos,['无主漂灯','无主漂灯']);
    assert.equal(recorded.error,0);

    await page.keyboard.press('Escape');
    await helm(page,true);
    const cooldown=await page.evaluate(()=>({next:VoyageEncounters.eligibleAt-S.simT,active:VoyageEncounters.active,mesh:DriftLantern.mesh.count}));
    assert.equal(cooldown.active,null);
    assert.ok(cooldown.next>200);
    assert.ok(cooldown.mesh<2000,'one small static mesh');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.evaluate(()=>DriftLantern.quiet()),true);
    await page.keyboard.press('h');
    await page.locator('#help summary', {hasText:'声音与画质'}).click();
    await page.locator('#drift-lantern-mode').selectOption('off');
    const disabled=await page.evaluate(()=>DriftLantern.start({...Weather.cur,fogA:1,rain:0,storm:0},0,0,0));
    assert.equal(disabled,null);

    await page.reload();
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    assert.equal(await page.evaluate(()=>DriftLantern.mode),'off');
    await page.locator('#port-open').click();
    await page.locator('[data-office=journal]').click();
    assert.match(await page.locator('.nature-discoveries').textContent(),/无主漂灯/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({first,reached,cooldown:cooldown.next,vertices:cooldown.mesh,photos:recorded.photos.length}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
