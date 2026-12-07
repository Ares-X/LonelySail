/* Use the in-game cockpit to drop, sleep, fish and raise. The test clock makes the
   swing, world wrap and mission timing deterministic without changing input. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'../lonelysail.html'))).href;
const scene='?test&scene=fishing-ledge';

async function boot(page,query=scene) {
  await page.goto(game+query);
  await page.waitForFunction(()=>window.GAME,undefined,{timeout:90000});
  await page.evaluate(()=>GAME.render());
}
async function drop(page,touch=false) {
  const act=touch?'tap':'click';
  await page.locator('#deck-tools-toggle')[act]();
  await page.locator('#anchor-drop')[act]();
}
function state() {
  return {point:Anchorage.point,x:Weather.absX(),z:Weather.absZ(),h:Boat.heading,
    area:Boat.area,ship:Boat.ship.id,sim:S.simT,air:S.wt,clock:Weather.hour,
    target:Weather.hourTgt,cargo:Freight.current()?.elapsed,toast:byId('toast').textContent};
}
async function desktop(page) {
  await boot(page);
  await page.evaluate(()=>Ledger.change(account=>{
    account.freight.cargo={id:'anchorage-smoke',owner:Freight.owner,kind:'mail',origin:'home',destination:'cape',
      x:Weather.absX(),z:Weather.absZ(),elapsed:0,condition:1};
  }));
  await drop(page);
  const saved=await page.evaluate(state);
  assert.equal(saved.point.kind,'sand');
  assert.ok(saved.point.depth>2 && saved.point.depth<18);
  assert.equal(await page.locator('#anchor-watch').isVisible(),true);
  const controls=await page.evaluate(()=>{
    manualPace.fast=true;
    const before=S.simT;
    advanceFrame(.12);
    return {pace:manualPace.available(),delta:S.simT-before,trial:SailTrial.start()};
  });
  assert.equal(controls.pace,false);
  assert.ok(Math.abs(controls.delta-.12)<1e-8);
  assert.match(controls.trial,/先起锚/);
  await page.evaluate(()=>PassagePilot.start(null));
  assert.equal(await page.evaluate(()=>PassagePilot.target),null);
  await page.keyboard.down('w');
  await page.evaluate(()=>GAME.warm(.6));
  await page.keyboard.up('w');
  assert.equal(await page.evaluate(()=>Boat.area),0,'the sail must stay furled at anchor');

  // Keep normal waves and yaw while preventing the dug-in anchor from drifting.
  const moving=await page.evaluate(()=>{
    const a=Anchorage.point, p=[Weather.absX(),Weather.absZ(),Boat.y,Boat.heading];
    let peak=0,yMin=Boat.y,yMax=Boat.y;
    for(let i=0;i<300;i++){
      GAME.step(.05,0);
      peak=Math.max(peak,Math.hypot(Globe.dx(Weather.absX()-a.x),Weather.absZ()-a.z));
      yMin=Math.min(yMin,Boat.y); yMax=Math.max(yMax,Boat.y);
    }
    return {peak, limit:a.radius, heave:yMax-yMin, turn:Math.abs(angWrap(Boat.heading-p[3])),
      separation:Math.hypot(Globe.dx(Weather.absX()-p[0]),Weather.absZ()-p[1])};
  });
  assert.ok(moving.peak<moving.limit+.5 && moving.heave>.02 && moving.turn>.03 && moving.separation>.1,JSON.stringify(moving));

  // A dialog holds it just like existing harbour and manual modals.
  await page.locator('#anchor-rest').click();
  const beforeDialog=await page.evaluate(()=>S.simT);
  await page.evaluate(()=>GAME.step(.1));
  assert.equal(await page.evaluate(()=>S.simT),beforeDialog);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  assert.notEqual((await page.evaluate(state)).clock,6.1);

  const beforeRest=await page.evaluate(state);
  await page.locator('#anchor-rest').click();
  await page.locator('#decision-accept').click();
  await page.waitForFunction(()=>Weather.hour===6.1);
  const dawn=await page.evaluate(state);
  assert.equal(dawn.target,null);
  assert.equal(dawn.sim,beforeRest.sim);
  assert.ok(beforeRest.cargo>0 && dawn.cargo===beforeRest.cargo);
  assert.ok(dawn.air>beforeRest.air && dawn.x===beforeRest.x && dawn.z===beforeRest.z);

  await page.keyboard.press('f');
  assert.equal(await page.evaluate(()=>Fishing.phase),'ready');
  await page.locator('#fish-sound').click();
  await page.evaluate(()=>GAME.warm(.75));
  assert.equal(await page.evaluate(()=>Fishing.phase),'sound');
  assert.ok(await page.evaluate(()=>!!Anchorage.point));
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>Fishing.phase),'off');

  const voyage=await page.evaluate(async()=>{
    GAME.render(); GAME.step(.02);
    await VoyageLog.flush(true);
    return {id:VoyageLog.id,started:VoyageLog.started};
  });
  assert.ok(voyage.id && voyage.started);
  // A wave can put the ship outside its validated swing at the instant the
  // page checkpoints. Reopening must use the last valid pose at this berth.
  const excursion=await page.evaluate(()=>{
    Anchorage.save();
    const safe=history.state.loneSailAnchorage.position;
    Boat.x+=Anchorage.point.radius*3;
    const displaced=Weather.absX();
    const kept=Anchorage.save() && history.state.loneSailAnchorage.position;
    return {safe,displaced,kept};
  });
  assert.ok(Math.abs(excursion.displaced-excursion.safe.x)>saved.point.radius+1);
  assert.deepEqual(excursion.kept,excursion.safe);
  await page.reload();
  await page.waitForFunction(()=>window.GAME,undefined,{timeout:90000});
  const resumed=await page.evaluate(state);
  assert.deepEqual(resumed.point,saved.point);
  assert.equal(resumed.ship,saved.ship);
  const logbook=await page.evaluate(async()=>{
    await Ledger.ready;
    GAME.render(); GAME.step(.02);
    await VoyageLog.flush(true);
    return {id:VoyageLog.id,started:VoyageLog.started,rows:Ledger.state.logbook.voyages.length};
  });
  assert.deepEqual(logbook,{...voyage,rows:1},'Reloading at anchor must continue the same voyage journal');
  assert.ok(Math.abs(resumed.clock-6.1)<.08);
  assert.ok(Math.hypot(resumed.x-dawn.x,resumed.z-dawn.z)<1);
  if (process.env.ANCHORAGE_SHOT) {
    await page.evaluate(()=>GAME.render());
    await page.screenshot({path:process.env.ANCHORAGE_SHOT});
  }
  await page.locator('#anchor-raise').click();
  assert.equal(await page.evaluate(()=>Anchorage.point),null);
  assert.equal(await page.evaluate(()=>history.state?.loneSailAnchorage),undefined);
  await page.keyboard.down('w');
  await page.evaluate(()=>GAME.warm(.8));
  await page.keyboard.up('w');
  assert.ok(await page.evaluate(()=>Boat.area>.15 && Boat.u>.05));
  console.log('Bay, bounded swing, anchorage UI, rest, sounding, refresh and raising:',moving);
}
async function waterAndHeavyHull(page) {
  await boot(page,'?test');
  await grantFixtureHull(page,'black-pearl');
  await page.keyboard.press('b');
  await page.locator('#fleet [data-ship="black-pearl"]').click();
  await waitForFixtureHull(page,'black-pearl');
  await boot(page);
  await page.waitForFunction(()=>Ledger.loaded && Boat.ship.id==='black-pearl');
  const checks=await page.evaluate(()=>{
    const sites=Array.from({length:13},(_,i)=>({x:glassLagoon.x-50,z:glassLagoon.z-40+5*i}));
    const bay=sites.map(point=>Anchorage.survey(point,FLEET[4],720)).find(result=>typeof result==='object');
    const rock=Islands.landmarks.find(i=>i.kind==='lighthouse');
    const shallow=Anchorage.survey({x:rock.x,z:rock.z},FLEET[0],0);
    const deep=Anchorage.survey({x:DEPARTURE.x-17400,z:DEPARTURE.z-3800},FLEET[0],0);
    const fits=FLEET.map(ship=>typeof Anchorage.survey(bay,ship,720)==='object');
    return {bay,shallow,deep,fits};
  });
  assert.equal(typeof checks.bay,'object',JSON.stringify(checks));
  assert.match(checks.shallow,/水太浅|岩礁底/);
  assert.match(checks.deep,/水太深/);
  assert.ok(checks.fits.every(Boolean),JSON.stringify(checks));
  const moveToBay=()=>page.evaluate(bay=>{
    const position={...voyagePosition(),ship:'black-pearl',heading:0,u:0,v:0,area:0,
      x:bay.x+Globe.width,z:bay.z-.38*FLEET[4].length,
      distance:S.dist,airTime:S.wt,weather:Weather.ovr,fast:false};
    returnToVoyage(position);
    // Simulate the coast shifting across the chart's longitude seam.
    Waves.originX+=Globe.width;
    Islands.timer=0; Islands.update(0);
  },checks.bay);
  await moveToBay();
  await drop(page,true);
  const heavy=await page.evaluate(state);
  assert.equal(heavy.ship,'black-pearl');
  assert.ok(heavy.point,heavy.toast);
  await page.evaluate(()=>{
    GAME.warm(.25);
    Waves.originX-=768; Boat.x+=768;
    GAME.step(.05);
    UI.previewWeather(2); GAME.warm(15);
  });
  const rough=await page.evaluate(state);
  assert.deepEqual(rough.point,heavy.point);
  await page.locator('#anchor-rest').tap();
  assert.match(await page.locator('#toast').textContent(),/风浪太大/);
  await page.locator('#anchor-raise').tap();
  await moveToBay();
  await drop(page,true);
  assert.match(await page.locator('#toast').textContent(),/风浪太大/);
  assert.equal(await page.evaluate(()=>Anchorage.point),null);
  const invalid=await page.evaluate(()=>{
    history.replaceState({...history.state,loneSailAnchorage:{x:Weather.absX(),z:DEPARTURE.z+Globe.pole+10,
      cargoKg:720,position:{...voyagePosition(),distance:S.dist,airTime:S.wt,weather:Weather.ovr}}},'');
    return !Anchorage.read() && !history.state.loneSailAnchorage;
  });
  assert.equal(invalid,true);
  console.log('Shallow water, deep water, heavy-hull survey, floating origin and touch storm controls passed');
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.env.ANCHORAGE_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:
      process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    for (const mobile of [false,true]) {
      const page=await browser.newPage(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:960,height:600}});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      try {
        if (mobile) await waterAndHeavyHull(page);
        else await desktop(page);
        assert.deepEqual(errors,[]);
      } finally {await page.close();}
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
