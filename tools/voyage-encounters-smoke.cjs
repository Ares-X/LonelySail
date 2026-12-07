'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game = pathToFileURL(path.join(__dirname, '..', 'lone_sail_v2.html')).href+'?scene=rose-swell&test';

async function routeChecks(page) {
  await page.goto(game);
  await page.waitForFunction(() => window.GAME);
  const traces=await page.evaluate(()=>{
    const director=VoyageEncounters;
    const origin=[Waves.originX,Waves.originZ];
    const clear={storm:0,fogA:0};
    Islands.heightAt=()=>-100;
    Weather.F.whale=1;
    Sky.sunDir[1]=.13;
    Boat.area=1; Boat.u=2.5; Boat.heading=0; Boat.x=0;
    function trace(dx,dz,step,hidden=false,storm=0) {
      Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
      Object.assign(director,{active:null,lastWindow:-1,eligibleAt:75});
      Waves.originX=origin[0]+dx; Waves.originZ=origin[1]+dz;
      Whales.list.length=0;
      const found=[];
      for (let t=0;t<=3600;t+=step) {
        S.simT=t; S.dist=2.5*t; Boat.z=S.dist;
        const previous=director.active;
        director.update({...clear,storm});
        if (!previous && director.active) {
          const event=director.active;
          found.push({time:t,x:event.x,z:event.z,vx:event.vx,vz:event.vz});
        }
        if (Whales.list.length>1) throw Error('More than one event whale');
      }
      delete document.hidden;
      return found;
    }
    return {a:trace(0,0,1),b:trace(0,0,.5),seam:trace(Globe.width,0,1),
      different:trace(2048,0,1),hidden:trace(0,0,1,true),storm:trace(0,0,1,false,.87)};
  });
  assert.deepEqual(traces.a,traces.b,'same route and simulation clock');
  assert.deepEqual(traces.a,traces.seam,'world images agree across longitude wrap');
  assert.notDeepEqual(traces.a.map(e=>e.time),traces.different.map(e=>e.time),'route alters scheduling');
  assert.ok(traces.a.length>0 && traces.a.length<=9,'quiet intervals limit encounters');
  assert.deepEqual(traces.hidden,[]);
  assert.deepEqual(traces.storm,[]);
  for (let i=1;i<traces.a.length;i++) {
    assert.ok(traces.a[i].time-traces.a[i-1].time>=220);
  }
  return traces.a.length;
}

async function playEncounter(page) {
  await page.goto(game);
  await page.waitForFunction(() => window.GAME && Ledger.loaded);
  await page.keyboard.press('1');
  await page.evaluate(()=>{
    const makeEligible=()=>{
      for (let t=78;t<1200;t+=6) {
        Object.assign(S,{simT:t,dist:130});
        VoyageEncounters.update(Weather.cur);
        if (VoyageEncounters.active) return;
      }
      throw Error('The open-water starting route must offer a crossing.');
    };
    Boat.area=1;
    makeEligible();
    GAME.step(1/30);
    if (VoyageEncounters.active?.whale) throw Error('Whale appeared before the cue');
  });
  assert.match(await page.locator('#toast').textContent(),/面有低沉鲸鸣/);
  await page.keyboard.press('p');
  assert.match(await page.locator('#nature-trace').textContent(),/低沉鲸鸣/);
  await page.locator('#nature-zoom').click();
  await page.locator('#nature-zoom').click();

  const approach=await page.evaluate(()=>{
    for (let i=0;i<1750;i++) {
      GAME.step(.025);
      const w=VoyageEncounters.active?.whale;
      if (!w || w.state!=='surface' || w.t<3.1 || !VoyageEncounters.sighting(w)) continue;
      Cam.mode=3;
      Cam.dbgPos=[Boat.x+16,Math.max(6,Boat.y+6),Boat.z];
      Cam.dbgTgt=[w.x,Waves.height(w.x,w.z)+.35,w.z];
      Cam.dbgFov=52;
      Cam.update(0);
      if (Naturalist.subject()?.encounter) {
        GAME.render();
        return {range:VoyageEncounters.range(VoyageEncounters.active),state:w.state};
      }
    }
    return {weather:Weather.cur.storm,active:VoyageEncounters.active,boatSpeed:Boat.u};
  });
  assert.equal(approach.state,'surface',JSON.stringify(approach));
  assert.ok(approach.range<175);
  if (process.env.ENCOUNTER_CAPTURES) {
    await page.screenshot({path:path.join(process.env.ENCOUNTER_CAPTURES,'whale-crossing.png')});
  }

  async function shutter() {
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!Naturalist.saving);
  }
  await shutter();
  assert.match(await page.locator('#nature-trace').textContent(),/记下了海上发现 · 远洋过鲸/);
  await shutter();
  const state=await page.evaluate(async()=>{
    const backup=await SaveArchive.snapshot();
    const data=SaveArchive.parse(JSON.stringify(backup));
    const old=Ledger.fresh();
    delete old.journal.discoveries;
    return {photos:data.account.journal.photos.length,discoveries:data.account.journal.discoveries,
      legacy:Ledger.readAccount(old).journal.discoveries,coins:Ledger.state.coins,
      error:gl.getError()};
  });
  assert.equal(state.photos,2);
  assert.equal(state.discoveries.length,1);
  assert.equal(state.discoveries[0].id,'passing-whale');
  assert.equal(state.coins,120);
  assert.equal(state.error,0);
  assert.deepEqual(state.legacy,[]);
  await page.reload();
  await page.waitForFunction(() => window.GAME && Ledger.loaded);
  await page.locator('#port-open').click();
  await page.locator('[data-office=journal]').click();
  const record=page.locator('.nature-discoveries');
  await record.waitFor();
  assert.match(await record.textContent(),/海上发现.*远洋过鲸.*\d\d:\d\d/);
  await page.waitForFunction(()=>{
    const photos=[...document.querySelectorAll('.nature-album img')];
    return photos.length===2 && photos.every(photo=>photo.complete && photo.naturalWidth>0);
  });
  if (process.env.ENCOUNTER_CAPTURES) {
    await page.screenshot({path:path.join(process.env.ENCOUNTER_CAPTURES,'whale-journal.png')});
  }
  return approach;
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const ctx=await browser.newContext({viewport:{width:960,height:540}}), page=await ctx.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const encounters=await routeChecks(page);
    const approach=await playEncounter(page);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({encountersInSimulatedHour:encounters,approach}));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
