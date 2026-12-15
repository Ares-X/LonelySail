/* Follow a seeded fog sighting with the real helm and save it through the camera. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const game=pathToFileURL(qaGamePath()).href+'?scene=rose-swell&test';

async function helm(page, away, stopAt) {
  let held=null;
  await page.keyboard.down('w');
  try {
    for (let segment=0;segment<165;segment++) {
      const state=await page.evaluate(away=>{
        const event=sailQA.VoyageEncounters.active;
        if (event?.id!==sailQA.DriftLantern.id) return null;
        const [x,z]=sailQA.DriftLantern.position(event), dx=x-sailQA.Boat.x, dz=z-sailQA.Boat.z;
        const desired=Math.atan2(dx,dz)+(away?Math.PI:0);
        return {distance:Math.hypot(dx,dz), correction:sailQA.angWrap(desired-sailQA.Boat.heading)-sailQA.Boat.yawRate*1.5,
          speed:sailQA.Boat.u, elapsed:sailQA.S.simT-event.startedAt};
      },away);
      if (!state || (!away && state.distance<stopAt)) return state;
      const key=state.correction>.13?'a':state.correction<-.13?'d':null;
      if (key!==held) {
        if (held) await page.keyboard.up(held);
        if (key) await page.keyboard.down(key);
        held=key;
      }
      await page.evaluate(()=>{ for(let tick=0;tick<42;tick++) sailQA.step(1/30); });
    }
    throw Error('The sail did not reach the expected range or depart.');
  }finally{
    if(held)await page.keyboard.up(held);
    await page.keyboard.up('w');
  }
}

(async()=>{
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(game);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await page.keyboard.press('4');
    await page.evaluate(()=>sailQA.warm(16));
    // Start on a broad reach. On the initial heading a lamp off the port
    // bow lies directly upwind in this basin, beyond the fog sighting window.
    await page.keyboard.down('w');
    await page.keyboard.down('d');
    await page.evaluate(()=>{
      const {Boat,Waves,angWrap}=sailQA;
      for(let i=0;i<60*30 && Math.abs(angWrap(Boat.heading-Waves.windAng))>.75;i++) sailQA.step(1/30);
    });
    await page.keyboard.up('d');
    await page.keyboard.up('w');
    const first=await page.evaluate(()=>{
      const director=sailQA.VoyageEncounters;
      sailQA.S.dist=180;
      for (let time=78;time<1400;time+=6) {
        sailQA.S.simT=time;
        director.update(sailQA.Weather.cur);
        const event=director.active;
        if (event?.id!==sailQA.DriftLantern.id) continue;
        const [x,z]=sailQA.DriftLantern.position(event);
        const hidden=!sailQA.DriftLantern.inView(x,z,5);
        const cellX=Math.floor(sailQA.Globe.dx(sailQA.Weather.absX()-sailQA.DEPARTURE.x)/256);
        const cellZ=Math.floor((sailQA.Weather.absZ()-sailQA.DEPARTURE.z)/256);
        const seed=director.seed+Math.floor(time/director.interval);
        const repeat=sailQA.DriftLantern.start(sailQA.Weather.cur,cellX,cellZ,seed);
        const deterministic=repeat?.x===event.x && repeat?.z===event.z &&
          repeat?.vx===event.vx && repeat?.vz===event.vz;
        const worldX=event.x;
        // Moving the floating origin by one image of the globe preserves the sighting.
        sailQA.Waves.originX+=sailQA.Globe.width;
        const seam=sailQA.DriftLantern.position(event);
        sailQA.Waves.originX-=sailQA.Globe.width;
        director.cue();
        return {distance:Math.hypot(x-sailQA.Boat.x,z-sailQA.Boat.z),hidden,seamError:Math.abs(seam[0]-x),
          fog:sailQA.Weather.cur.fogA,worldX,time,deterministic};
      }
      return {fog:sailQA.Weather.cur.fogA,storm:sailQA.Weather.cur.storm,underway:sailQA.underway,u:sailQA.Boat.u,dist:sailQA.S.dist};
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
      const event=sailQA.VoyageEncounters.active;
      const [x,z]=sailQA.DriftLantern.position(event);
      return sailQA.angWrap(Math.atan2(x-sailQA.Cam.pos[0],z-sailQA.Cam.pos[2])-Math.atan2(sailQA.Cam.dir[0],sailQA.Cam.dir[2]));
    });
    const dx=Math.round(aimed/.005);
    async function pan(pixels) {
      await page.mouse.move(480,280);
      await page.mouse.down();
      await page.mouse.move(480+pixels,280);
      await page.mouse.up();
      await page.evaluate(()=>{sailQA.Cam.update(0); sailQA.render();});
    }
    if(Math.abs(dx)>3) await pan(dx);
    // Pan past the light. A miss should point back at it without recording a discovery.
    for (const offset of [160,-160]) {
      await pan(offset);
      await page.locator('#nature-shutter').click();
      assert.match(await page.locator('#nature-trace').textContent(),offset>0?/往右转/:/往左转/);
      assert.equal(await page.evaluate(()=>sailQA.Ledger.state.journal.discoveries.length),0);
      await pan(-offset);
    }
    const subject=await page.evaluate(()=>{
      sailQA.Cam.update(0);
      sailQA.render();
      return sailQA.Naturalist.subject()?.encounter;
    });
    assert.equal(subject,'unmoored-lantern');
    if(process.env.ENCOUNTER_CAPTURES) {
      await page.screenshot({path:path.join(process.env.ENCOUNTER_CAPTURES,'unmoored-lantern.png')});
    }
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!sailQA.Naturalist.saving);
    assert.match(await page.locator('#nature-trace').textContent(),/记下了海上发现 · 无主漂灯/);
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!sailQA.Naturalist.saving);
    const recorded=await page.evaluate(async()=>{
      const snapshot=sailQA.SaveArchive.parse(JSON.stringify(await sailQA.SaveArchive.snapshot())).account.journal;
      return {discoveries:snapshot.discoveries,photos:snapshot.photos.map(photo=>photo.title)};
    });
    assert.deepEqual(recorded.discoveries.map(entry=>entry.id),['unmoored-lantern']);
    assert.deepEqual(recorded.photos,['无主漂灯','无主漂灯']);

    await page.keyboard.press('Escape');
    await helm(page,true);
    const cooldown=await page.evaluate(()=>({next:sailQA.VoyageEncounters.eligibleAt-sailQA.S.simT,active:sailQA.VoyageEncounters.active,mesh:sailQA.DriftLantern.mesh.count}));
    assert.equal(cooldown.active,null);
    assert.ok(cooldown.next>200);
    assert.ok(cooldown.mesh<2000,'one small static mesh');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.evaluate(()=>sailQA.DriftLantern.quiet()),true);
    await page.keyboard.press('h');
    await page.locator('#help-tabs button', {hasText:'设置'}).click();
    await page.locator('#drift-lantern-mode').selectOption('off');
    const disabled=await page.evaluate(()=>sailQA.DriftLantern.start({...sailQA.Weather.cur,fogA:1,rain:0,storm:0},0,0,0));
    assert.equal(disabled,null);

    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    assert.equal(await page.evaluate(()=>sailQA.DriftLantern.mode),'off');
    await page.locator('#port-open').click();
    await page.locator('[data-office=journal]').click();
    assert.match(await page.locator('.nature-discoveries').textContent(),/无主漂灯/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({first,reached,cooldown:cooldown.next,vertices:cooldown.mesh,photos:recorded.photos.length}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
