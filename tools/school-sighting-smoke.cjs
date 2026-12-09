'use strict';
const {qaGamePath} = require('./qa-build.cjs');

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const file=pathToFileURL(qaGamePath()).href+'?test&scene=flying-fish';

async function main() {
  const browser=await launchBrowser();
  try {
    const context=await browser.newContext({viewport:{width:1024,height:640},offline:true,reducedMotion:'reduce'});
    const page=await context.newPage(), errors=[];
    // Every draw returns the same value, so the school's path does not depend on
    // how many numbers birds, weather or any other system takes first.
    await page.addInitScript(()=>{Math.random=()=>.4;});
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(file);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    const far=await page.evaluate(()=>{
      for (let i=0;i<740;i++) {
        sailQA.step(1/24);
        const school=sailQA.Schools.list[0];
        const terns=sailQA.Birds.list.filter(b=>b.school===school && b.mode==='hunt');
        if (school && terns.length) {
          window.watchedSchool=school;
          return {id:school.schoolId,fish:school.species.id,
            range:Math.hypot(school.x-sailQA.Boat.x,school.z-sailQA.Boat.z),terns:terns.length,at:sailQA.S.simT};
        }
      }
    });
    assert.match(far?.id || '',/^roaming:/);
    assert.ok(far.range>35 && far.terns>=3 && far.terns<=6);
    const boil=await page.evaluate(()=>{
      const school=window.watchedSchool;
      for (let i=0;i<245;i++) {
        sailQA.step(1/24);
        const signs=sailQA.Fish.rings.filter(r=>r.schoolId===school.schoolId && r.entry===2 && r.age>.22);
        if (!signs.length) continue;
        return {count:signs.length,position:Math.max(...signs.map(r=>Math.hypot(r.x-school.x,r.z-school.z))),
          range:Math.hypot(school.x-sailQA.Boat.x,school.z-sailQA.Boat.z),age:signs[0].age};
      }
    });
    assert.ok(boil?.count && boil.count<=2 && boil.position<6 && boil.range>19,JSON.stringify(boil));

    // Use the normal deck camera and mouse look with all indicators hidden.
    await page.keyboard.press('u');
    for (let i=0;i<4 && await page.evaluate(()=>sailQA.Cam.mode!==2);i++) await page.keyboard.press('c');
    const aim=await page.evaluate(()=>{
      sailQA.Cam.first=true; sailQA.Cam.update(0);
      const s=window.watchedSchool;
      const bearing=Math.atan2(s.x-sailQA.Cam.pos[0],s.z-sailQA.Cam.pos[2]);
      return sailQA.angWrap(bearing-sailQA.Boat.heading-sailQA.Cam.yawOff)/.005;
    });
    for (let remaining=aim;Math.abs(remaining)>.5;) {
      const movement=Math.round(Math.max(-400,Math.min(400,remaining)));
      await page.mouse.move(507,308); await page.mouse.down();
      await page.mouse.move(507+movement,308); await page.mouse.up();
      remaining-=movement;
    }
    const visible=await page.evaluate(()=>{
      sailQA.Cam.first=true; sailQA.Cam.update(0); sailQA.render(); sailQA.render();
      const school=window.watchedSchool;
      const canvas2=document.createElement('canvas');
      canvas2.width=sailQA.canvas.width; canvas2.height=sailQA.canvas.height;
      const ctx=canvas2.getContext('2d',{willReadFrequently:true});
      const ringLayer=sailQA.Fish.rings;
      const pixels=()=>{
        sailQA.render(); ctx.drawImage(sailQA.canvas,0,0);
        return ctx.getImageData(0,0,canvas2.width,canvas2.height).data;
      };
      const withSigns=pixels();
      sailQA.Fish.rings=ringLayer.filter(r=>r.schoolId!==school.schoolId || r.entry!==2);
      const withoutSigns=pixels();
      sailQA.Fish.rings=ringLayer;
      sailQA.render();
      let different=0;
      for (let i=0;i<withSigns.length;i+=4) {
        if (Math.max(...[0,1,2].map(channel=>Math.abs(withSigns[i+channel]-withoutSigns[i+channel])))>=6) different++;
      }
      return {different,hidden:sailQA.UI.hidden,mode:sailQA.Cam.mode,gl:sailQA.gl.getError()};
    });
    assert.equal(visible.gl,0);
    assert.ok(visible.hidden && visible.mode===2 && visible.different>5,JSON.stringify(visible));
    if (process.env.SCHOOL_SIGHTINGS) await page.screenshot({path:path.join(process.env.SCHOOL_SIGHTINGS,'school-surface.png')});

    const approach=await page.evaluate(()=>{
      const target=window.watchedSchool;
      for (let i=0;i<650;i++) {
        sailQA.step(1/24);
        const school=sailQA.Fishing.passingSchool(sailQA.FishingStation.origin,sailQA.FishingStation.bearing,sailQA.fishingConditions());
        if (school!==target) continue;
        return {id:school.schoolId,range:Math.hypot(school.x-sailQA.Boat.x,school.z-sailQA.Boat.z),at:sailQA.S.simT};
      }
    });
    assert.equal(approach?.id,far.id,JSON.stringify(approach));
    assert.ok(approach.range<17 && approach.range<far.range/2);
    await page.keyboard.press('f');
    const ready=await page.evaluate(()=>{
      const school=sailQA.Fishing.shoals.find(s=>s.source===window.watchedSchool);
      if (!school) return null;
      const origin=sailQA.FishingStation.origin;
      const distance=Math.hypot(school.x-origin.x,school.z-origin.z);
      return {id:school.schoolId,fish:school.species.id,distance};
    });
    assert.equal(ready?.id,far.id);
    assert.equal(ready.fish,far.fish);
    const range=page.locator('#fish-range');
    await range.press('End');
    for (let n=Number(await range.inputValue());n>Math.round(ready.distance);n--) await range.press('ArrowLeft');
    for (let i=0;i<20;i++) {
      const offset=await page.evaluate(()=>{
        const school=sailQA.Fishing.shoals.find(s=>s.source===window.watchedSchool), origin=sailQA.FishingStation.origin;
        return sailQA.angWrap(Math.atan2(school.x-origin.x,school.z-origin.z)-sailQA.FishingStation.bearing);
      });
      if (Math.abs(offset)<.085) break;
      await page.locator(offset>0?'#fish-left':'#fish-right').click();
    }
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
    const landed=await page.evaluate(()=>{
      for (let i=0;i<180 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
      sailQA.step(1/30);
      const s=sailQA.Fishing.school;
      const feed=sailQA.Fishing.feedingWindow();
      return {phase:sailQA.Fishing.phase,id:s?.schoolId,fish:s?.species.id,
        source:s?.source===window.watchedSchool,eligible:feed.pool.includes(window.watchedSchool.species),
        radius:Math.hypot(s.x-sailQA.Fishing.target.x,s.z-sailQA.Fishing.target.z)};
    });
    assert.equal(landed.phase,'wait');
    assert.deepEqual([landed.id,landed.fish,landed.source,landed.eligible],[far.id,far.fish,true,true],JSON.stringify(landed));
    assert.ok(landed.radius<4.5);

    if (process.env.SCHOOL_SIGHTINGS) {
      await page.evaluate(()=>sailQA.render());
      await page.screenshot({path:path.join(process.env.SCHOOL_SIGHTINGS,'school-cast.png')});
    }
    const retired=await page.evaluate(()=>{
      const target=window.watchedSchool;
      target.t=target.life-.02;
      sailQA.step(1/24);
      for (let i=0;i<58;i++) sailQA.step(1/24);
      return {school:sailQA.Schools.list.includes(target),rod:sailQA.Fishing.shoals.some(s=>s.source===target),
        birds:sailQA.Birds.list.some(b=>b.mode==='hunt' && b.school===target),signs:sailQA.Fish.rings.filter(r=>r.schoolId===target.schoolId).length};
    });
    assert.deepEqual(retired,{school:false,rod:false,birds:false,signs:0});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({far,boil,visible,approach,landed,retired}));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
