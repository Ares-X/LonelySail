'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const file=pathToFileURL(path.join(__dirname,'..','lonelysail.html')).href+'?test&scene=flying-fish&seed=317';

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:920,height:575},offline:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(file);
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    await page.locator('#fish-open').click();
    const before=await page.evaluate(()=>{
      Weather.paused=true; Weather.hour=11.9;
      Weather.init(OVR.find(w=>w.name==='微风'));
      Boat.u=Boat.v=0;
      Fishing.findSchool();
      return Fishing.shoals.map(s=>({id:s.schoolId,fish:s.species.id,x:s.anchorX,z:s.anchorZ}));
    });
    assert.ok(before.length>=2);
    const after=await page.evaluate(()=>{
      Weather.hour=12.1;
      Fishing.findSchool();
      return Fishing.shoals.map(s=>({id:s.schoolId,fish:s.species.id,x:s.anchorX,z:s.anchorZ}));
    });
    assert.deepEqual(after,before,'same feeding window across a tide boundary');
    await page.evaluate(()=>{
      const s=Fishing.shoals[0], origin=FishingStation.origin;
      const dx=s.x-origin.x,dz=s.z-origin.z;
      FishingStation.aim=angWrap(FishingStation.bearing-Math.atan2(dx,dz));
      Fishing.setRange(Math.hypot(dx,dz));
    });
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>Fishing.phase==='cast');
    const cast=await page.evaluate(()=>{
      for (let i=0;i<180 && Fishing.phase==='cast';i++) GAME.step(1/30);
      GAME.render();
      const s=Fishing.shoals.find(s=>s.pressure>.10);
      return {id:s?.schoolId,fish:s?.species.id,pressure:s?.pressure,
        scatter:!!s?.scatter,phase:Fishing.phase,gl:gl.getError()};
    });
    assert.equal(cast.phase,'wait');
    assert.ok(cast.id && cast.pressure>.10 && cast.scatter);
    assert.equal(cast.gl,0);
    if (process.env.ECOLOGY_CAPTURES) await page.screenshot({path:path.join(process.env.ECOLOGY_CAPTURES,'cast.png')});

    await page.locator('#fish-open').click();
    const startingX=await page.evaluate(()=>Waves.originX);
    await page.evaluate(()=>{ Waves.originX+=480; Islands.update(0); });
    await page.locator('#fish-open').click();
    assert.ok(await page.evaluate(id=>!Fishing.shoals.some(s=>s.schoolId===id),cast.id));
    await page.locator('#fish-open').click();
    await page.evaluate(x=>{
      // A full lap uses a different absolute image of the same patch of ocean.
      Waves.originX=x+Globe.width; Islands.update(0);
      Weather.hour=12.1;
    },startingX);
    await page.locator('#fish-open').click();
    const returned=await page.evaluate(id=>{
      const s=Fishing.shoals.find(s=>s.schoolId===id);
      return {species:s?.species.id,pressure:s?.pressure,scene:Weather.absX()};
    },cast.id);
    assert.equal(returned.species,cast.fish);
    assert.ok(Math.abs(returned.pressure-cast.pressure)<.02);
    let samples=await page.evaluate(id=>{
      const s=Fishing.shoals.find(s=>s.schoolId===id), original=S.simT;
      const record=FishingEcology.records.get(id), initial=FishingEcology.pressure(record);
      // Pausing or sampling more frames at one simulation tick changes nothing.
      for (let i=0;i<100;i++) FishingEcology.attach(s);
      const repeat=s.pressure;
      S.simT+=20;
      FishingEcology.attach(s);
      const cooled=s.pressure;
      S.simT=original;
      FishingEcology.attach(s);
      return {initial,repeat,cooled};
    },cast.id);
    assert.equal(samples.initial,samples.repeat);
    assert.ok(Math.abs((samples.initial-samples.cooled)-.08)<.000001);

    await page.reload();
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    await page.locator('#fish-open').click();
    const restored=await page.evaluate(async id=>{
      Weather.paused=true; Weather.hour=12.1;
      Weather.init(OVR.find(w=>w.name==='微风'));
      Fishing.findSchool();
      const backup=await SaveArchive.snapshot(), s=Fishing.shoals.find(s=>s.schoolId===id);
      return {pressure:s?.pressure,fish:s?.species.id,stored:JSON.parse(backup.storage[FishingEcology.storageKey])};
    },cast.id);
    assert.equal(restored.fish,cast.fish);
    assert.ok(Math.abs(restored.pressure-cast.pressure)<.03);
    assert.ok(restored.stored.some(([id])=>id===cast.id));

    const live=await page.evaluate(()=>{
      const origin=FishingStation.origin, angle=FishingStation.bearing;
      const localX=origin.x-Waves.originX+Math.sin(angle)*12;
      const localZ=origin.z-Waves.originZ+Math.cos(angle)*12;
      const ground=fishingGroundAt({x:localX+Waves.originX,z:localZ+Waves.originZ}).id;
      const source=Object.assign({x:localX,z:localZ,R:10,k:1,life:60,t:10},
        schoolProfile(ground,351,true));
      source.schoolId=FishingEcology.roamingId(source.x+Waves.originX,source.z+Waves.originZ);
      Schools.list.push(source);
      Fishing.nextPassingSchool=0;
      GAME.step(1/30);
      const selected=Fishing.shoals.find(s=>s.source===source);
      if (!selected) return null;
      FishingEcology.disturb(selected,.25);
      Fishing.findSchool();
      const resurvey=Fishing.shoals.find(s=>s.source===source);
      Schools.list.splice(Schools.list.indexOf(source),1);
      GAME.step(1/30);
      return {id:resurvey?.schoolId,fish:resurvey?.species.id,source:source.species.id,pressure:resurvey?.pressure,
        gone:!Fishing.shoals.some(s=>s.schoolId===source.schoolId)};
    });
    assert.match(live?.id || '',/^roaming:/);
    assert.equal(live.fish,live.source);
    assert.equal(live.pressure,.25);
    assert.ok(live.gone,'departed moving school cannot remain as a castable ghost');

    const bounds=await page.evaluate(()=>{
      for (let i=0;i<100;i++) FishingEcology.disturb({schoolId:'local:'+i+':12',pressure:0},.5);
      const stored=JSON.parse(localStorage.getItem(FishingEcology.storageKey));
      return {live:FishingEcology.records.size,stored:stored.length,bytes:JSON.stringify(stored).length};
    });
    assert.deepEqual([bounds.live,bounds.stored],[64,64]);
    assert.ok(bounds.bytes<4000);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({cast,returned,restored:restored.pressure,live,bounds}));
  } finally {await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
