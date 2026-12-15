'use strict';
const {qaGamePath} = require('./qa-build.cjs');

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const file=pathToFileURL(qaGamePath()).href+'?test&scene=flying-fish&seed=317';

async function verifyPracticeIsolation(context,page) {
  const normal=await page.evaluate(()=>({
    key:sailQA.FishingEcology.storageKey,
    stored:localStorage.getItem(sailQA.FishingEcology.storageKey)
  }));
  const practice=await context.newPage();
  try {
    await practice.goto(file+'&practice');
    await practice.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    const isolated=await practice.evaluate(()=>{
      const ecology=sailQA.FishingEcology;
      const inherited=ecology.load().size;
      ecology.disturb({schoolId:'local:31415:27182',pressure:0},.5);
      return {inherited,key:ecology.storageKey,stored:localStorage.getItem(ecology.storageKey)};
    });
    assert.equal(isolated.inherited,0,'trial fishing must not inherit the captain’s persistent school pressure');
    assert.notEqual(isolated.key,normal.key,'trial and regular voyages need separate ecology records');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),normal.key),normal.stored,
      'a trial cast must not change regular fishing grounds');
    await practice.reload();
    await practice.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    assert.equal(await practice.evaluate(()=>sailQA.FishingEcology.load().get('local:31415:27182')?.pressure),.5,
      'trial ecology still survives reloading its own voyage');
    const backup=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    assert.equal(backup.storage[normal.key],normal.stored);
    assert.equal(backup.storage[isolated.key],undefined,'regular backups exclude trial ecology');
  } finally {await practice.close();}
}

async function main() {
  const browser=await launchBrowser();
  try {
    const context=await browser.newContext({viewport:{width:920,height:575},offline:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(file);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await page.locator('#fish-open').click();
    const before=await page.evaluate(()=>{
      sailQA.Weather.paused=true; sailQA.Weather.hour=11.9;
      sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='微风'));
      sailQA.Boat.u=sailQA.Boat.v=0;
      sailQA.Fishing.findSchool();
      return sailQA.Fishing.shoals.map(s=>({id:s.schoolId,fish:s.species.id,x:s.anchorX,z:s.anchorZ}));
    });
    assert.ok(before.length>=2);
    const {after, site}=await page.evaluate(()=>{
      const {Boat, Fishing, FishingStation, Waves, Weather}=sailQA;
      Weather.hour=12.1;
      Fishing.findSchool();
      return {
        after:Fishing.shoals.map(s=>({id:s.schoolId,fish:s.species.id,x:s.anchorX,z:s.anchorZ})),
        site:{x:Boat.x,z:Boat.z,heading:Boat.heading,model:[...Boat.model],inv:[...Boat.inv],
          originX:Waves.originX,originZ:Waves.originZ,grip:FishingStation.grip,bearing:FishingStation.bearing}
      };
    });
    assert.deepEqual(after,before,'same daytime feeding window across noon');
    await page.evaluate(()=>{
      const s=sailQA.Fishing.shoals[0], origin=sailQA.FishingStation.origin;
      const dx=s.x-origin.x,dz=s.z-origin.z;
      sailQA.FishingStation.aim=sailQA.angWrap(sailQA.FishingStation.bearing-Math.atan2(dx,dz));
      sailQA.Fishing.setRange(Math.hypot(dx,dz));
    });
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
    const cast=await page.evaluate(()=>{
      for (let i=0;i<180 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
      sailQA.render();
      const s=sailQA.Fishing.shoals.find(s=>s.pressure>.10);
      return {id:s?.schoolId,fish:s?.species.id,pressure:s?.pressure,
        scatter:!!s?.scatter,phase:sailQA.Fishing.phase};
    });
    assert.equal(cast.phase,'wait');
    assert.ok(cast.id && cast.pressure>.10 && cast.scatter);
    if (process.env.ECOLOGY_CAPTURES) await page.screenshot({path:path.join(process.env.ECOLOGY_CAPTURES,'cast.png')});

    await page.locator('#fish-open').click();
    const awayX=await page.evaluate(()=>{
      const {Waves, Islands}=sailQA;
      Waves.originX+=480; Islands.update(0);
      return Waves.originX;
    });
    assert.equal(awayX,site.originX+480);
    await page.locator('#fish-open').click();
    assert.ok(await page.evaluate(id=>!sailQA.Fishing.shoals.some(s=>s.schoolId===id),cast.id));
    await page.locator('#fish-open').click();
    await page.evaluate(saved=>{
      const {Boat, Waves, Islands, Globe, Weather}=sailQA;
      // The actual cast drifted the hull. Resurvey the original casting arc
      // in the next world copy without resetting time or school memory.
      Boat.x=saved.x; Boat.z=saved.z; Boat.heading=saved.heading;
      Boat.model.set(saved.model); Boat.inv.set(saved.inv);
      Waves.originX=saved.originX+Globe.width; Waves.originZ=saved.originZ;
      Islands.update(0);
      Weather.hour=12.1;
    },site);
    await page.locator('#fish-open').click();
    const returned=await page.evaluate(id=>{
      const {Fishing, FishingStation, Waves, Globe, Weather}=sailQA;
      const s=Fishing.shoals.find(s=>s.schoolId===id);
      return {id:s?.schoolId,species:s?.species.id,pressure:s?.pressure,width:Globe.width,
        origin:[Waves.originX,Waves.originZ],boat:[Weather.absX(),Weather.absZ()],
        rail:FishingStation.origin,bearing:FishingStation.bearing};
    },cast.id);
    const wrappedX=site.originX+returned.width;
    assert.deepEqual(returned.origin,[wrappedX,site.originZ]);
    assert.deepEqual(returned.boat,[wrappedX+site.x,site.originZ+site.z]);
    assert.deepEqual(returned.rail,{x:wrappedX+site.grip[0],z:site.originZ+site.grip[2]});
    assert.equal(returned.bearing,site.bearing,'same casting half-plane on return');
    assert.equal(returned.id,cast.id,'same surveyed school ID on return');
    assert.equal(returned.species,cast.fish);
    assert.ok(Math.abs(returned.pressure-cast.pressure)<.02);
    let samples=await page.evaluate(id=>{
      const s=sailQA.Fishing.shoals.find(s=>s.schoolId===id), original=sailQA.S.simT;
      const record=sailQA.FishingEcology.records.get(id), initial=sailQA.FishingEcology.pressure(record);
      // Pausing or sampling more frames at one simulation tick changes nothing.
      for (let i=0;i<100;i++) sailQA.FishingEcology.attach(s);
      const repeat=s.pressure;
      sailQA.S.simT+=20;
      sailQA.FishingEcology.attach(s);
      const cooled=s.pressure;
      sailQA.S.simT=original;
      sailQA.FishingEcology.attach(s);
      return {initial,repeat,cooled};
    },cast.id);
    assert.equal(samples.initial,samples.repeat);
    assert.ok(Math.abs((samples.initial-samples.cooled)-.08)<.000001);

    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await page.locator('#fish-open').click();
    const restored=await page.evaluate(async id=>{
      sailQA.Weather.paused=true; sailQA.Weather.hour=12.1;
      sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='微风'));
      sailQA.Fishing.findSchool();
      const backup=await sailQA.SaveArchive.snapshot(), s=sailQA.Fishing.shoals.find(s=>s.schoolId===id);
      return {pressure:s?.pressure,fish:s?.species.id,stored:JSON.parse(backup.storage[sailQA.FishingEcology.storageKey])};
    },cast.id);
    assert.equal(restored.fish,cast.fish);
    assert.ok(Math.abs(restored.pressure-cast.pressure)<.03);
    assert.ok(restored.stored.some(([id])=>id===cast.id));

    const live=await page.evaluate(()=>{
      const origin=sailQA.FishingStation.origin, angle=sailQA.FishingStation.bearing;
      const localX=origin.x-sailQA.Waves.originX+Math.sin(angle)*12;
      const localZ=origin.z-sailQA.Waves.originZ+Math.cos(angle)*12;
      const ground=sailQA.fishingGroundAt({x:localX+sailQA.Waves.originX,z:localZ+sailQA.Waves.originZ}).id;
      const source=Object.assign({x:localX,z:localZ,R:10,k:1,life:60,t:10},
        sailQA.schoolProfile(ground,351,true));
      source.schoolId=sailQA.FishingEcology.roamingId(source.x+sailQA.Waves.originX,source.z+sailQA.Waves.originZ);
      sailQA.Schools.list.push(source);
      sailQA.Fishing.nextPassingSchool=0;
      sailQA.step(1/30);
      const selected=sailQA.Fishing.shoals.find(s=>s.source===source);
      if (!selected) return null;
      sailQA.FishingEcology.disturb(selected,.25);
      sailQA.Fishing.findSchool();
      const resurvey=sailQA.Fishing.shoals.find(s=>s.source===source);
      sailQA.Schools.list.splice(sailQA.Schools.list.indexOf(source),1);
      sailQA.step(1/30);
      return {id:resurvey?.schoolId,fish:resurvey?.species.id,source:source.species.id,pressure:resurvey?.pressure,
        gone:!sailQA.Fishing.shoals.some(s=>s.schoolId===source.schoolId)};
    });
    assert.match(live?.id || '',/^roaming:/);
    assert.equal(live.fish,live.source);
    assert.equal(live.pressure,.25);
    assert.ok(live.gone,'departed moving school cannot remain as a castable ghost');

    const bounds=await page.evaluate(()=>{
      for (let i=0;i<100;i++) sailQA.FishingEcology.disturb({schoolId:'local:'+i+':12',pressure:0},.5);
      const stored=JSON.parse(localStorage.getItem(sailQA.FishingEcology.storageKey));
      return {live:sailQA.FishingEcology.records.size,stored:stored.length,bytes:JSON.stringify(stored).length};
    });
    assert.deepEqual([bounds.live,bounds.stored],[64,64]);
    assert.ok(bounds.bytes<4000);
    await verifyPracticeIsolation(context,page);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({cast,returned,restored:restored.pressure,live,bounds}));
  } finally {await browser.close();}
}

main().catch(error=>{console.error(error);process.exitCode=1;});
