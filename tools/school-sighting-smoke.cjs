'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const file=pathToFileURL(path.join(__dirname,'..','lonelysail.html')).href+'?test&scene=flying-fish&seed=30';

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:1024,height:640},offline:true,reducedMotion:'reduce'});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(file);
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    const far=await page.evaluate(()=>{
      for (let i=0;i<740;i++) {
        GAME.step(1/24);
        const school=Schools.list[0];
        const terns=Birds.list.filter(b=>b.school===school && b.mode==='hunt');
        if (school && terns.length) {
          window.watchedSchool=school;
          return {id:school.schoolId,fish:school.species.id,
            range:Math.hypot(school.x-Boat.x,school.z-Boat.z),terns:terns.length,at:S.simT};
        }
      }
    });
    assert.match(far?.id || '',/^roaming:/);
    assert.ok(far.range>35 && far.terns>=3 && far.terns<=6);
    const boil=await page.evaluate(()=>{
      const school=window.watchedSchool;
      for (let i=0;i<245;i++) {
        GAME.step(1/24);
        const signs=Fish.rings.filter(r=>r.schoolId===school.schoolId && r.entry===2 && r.age>.22);
        if (!signs.length) continue;
        return {count:signs.length,position:Math.max(...signs.map(r=>Math.hypot(r.x-school.x,r.z-school.z))),
          range:Math.hypot(school.x-Boat.x,school.z-Boat.z),age:signs[0].age};
      }
    });
    assert.ok(boil?.count && boil.count<=2 && boil.position<6 && boil.range>19,JSON.stringify(boil));

    // Use the normal deck camera and mouse look with all indicators hidden.
    await page.keyboard.press('u');
    for (let i=0;i<4 && await page.evaluate(()=>Cam.mode!==2);i++) await page.keyboard.press('c');
    const aim=await page.evaluate(()=>{
      Cam.first=true; Cam.update(0);
      const s=window.watchedSchool;
      const bearing=Math.atan2(s.x-Cam.pos[0],s.z-Cam.pos[2]);
      return angWrap(bearing-Boat.heading-Cam.yawOff)/.005;
    });
    for (let remaining=aim;Math.abs(remaining)>.5;) {
      const movement=Math.round(Math.max(-400,Math.min(400,remaining)));
      await page.mouse.move(507,308); await page.mouse.down();
      await page.mouse.move(507+movement,308); await page.mouse.up();
      remaining-=movement;
    }
    const visible=await page.evaluate(()=>{
      Cam.first=true; Cam.update(0); GAME.render(); GAME.render();
      const school=window.watchedSchool;
      const canvas2=document.createElement('canvas');
      canvas2.width=canvas.width; canvas2.height=canvas.height;
      const ctx=canvas2.getContext('2d',{willReadFrequently:true});
      const ringLayer=Fish.rings;
      const pixels=()=>{
        GAME.render(); ctx.drawImage(canvas,0,0);
        return ctx.getImageData(0,0,canvas2.width,canvas2.height).data;
      };
      const withSigns=pixels();
      Fish.rings=ringLayer.filter(r=>r.schoolId!==school.schoolId || r.entry!==2);
      const withoutSigns=pixels();
      Fish.rings=ringLayer;
      GAME.render();
      let different=0;
      for (let i=0;i<withSigns.length;i+=4) {
        if (Math.max(...[0,1,2].map(channel=>Math.abs(withSigns[i+channel]-withoutSigns[i+channel])))>=6) different++;
      }
      return {different,hidden:UI.hidden,mode:Cam.mode,gl:gl.getError()};
    });
    assert.equal(visible.gl,0);
    assert.ok(visible.hidden && visible.mode===2 && visible.different>5,JSON.stringify(visible));
    if (process.env.SCHOOL_SIGHTINGS) await page.screenshot({path:path.join(process.env.SCHOOL_SIGHTINGS,'school-surface.png')});

    const approach=await page.evaluate(()=>{
      const target=window.watchedSchool;
      for (let i=0;i<650;i++) {
        GAME.step(1/24);
        const school=Fishing.passingSchool(FishingStation.origin,FishingStation.bearing,fishingConditions());
        if (school!==target) continue;
        return {id:school.schoolId,range:Math.hypot(school.x-Boat.x,school.z-Boat.z),at:S.simT};
      }
    });
    assert.equal(approach?.id,far.id,JSON.stringify(approach));
    assert.ok(approach.range<17 && approach.range<far.range/2);
    await page.keyboard.press('f');
    const ready=await page.evaluate(()=>{
      const school=Fishing.shoals.find(s=>s.source===window.watchedSchool);
      if (!school) return null;
      const origin=FishingStation.origin;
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
        const school=Fishing.shoals.find(s=>s.source===window.watchedSchool), origin=FishingStation.origin;
        return angWrap(Math.atan2(school.x-origin.x,school.z-origin.z)-FishingStation.bearing);
      });
      if (Math.abs(offset)<.085) break;
      await page.locator(offset>0?'#fish-left':'#fish-right').click();
    }
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>Fishing.phase==='cast');
    const landed=await page.evaluate(()=>{
      for (let i=0;i<180 && Fishing.phase==='cast';i++) GAME.step(1/30);
      GAME.step(1/30);
      const s=Fishing.school;
      const feed=Fishing.feedingWindow();
      return {phase:Fishing.phase,id:s?.schoolId,fish:s?.species.id,
        source:s?.source===window.watchedSchool,eligible:feed.pool.includes(window.watchedSchool.species),
        radius:Math.hypot(s.x-Fishing.target.x,s.z-Fishing.target.z)};
    });
    assert.equal(landed.phase,'wait');
    assert.deepEqual([landed.id,landed.fish,landed.source,landed.eligible],[far.id,far.fish,true,true],JSON.stringify(landed));
    assert.ok(landed.radius<4.5);

    if (process.env.SCHOOL_SIGHTINGS) {
      await page.evaluate(()=>GAME.render());
      await page.screenshot({path:path.join(process.env.SCHOOL_SIGHTINGS,'school-cast.png')});
    }
    const retired=await page.evaluate(()=>{
      const target=window.watchedSchool;
      target.t=target.life-.02;
      GAME.step(1/24);
      for (let i=0;i<58;i++) GAME.step(1/24);
      return {school:Schools.list.includes(target),rod:Fishing.shoals.some(s=>s.source===target),
        birds:Birds.list.some(b=>b.mode==='hunt' && b.school===target),signs:Fish.rings.filter(r=>r.schoolId===target.schoolId).length};
    });
    assert.deepEqual(retired,{school:false,rod:false,birds:false,signs:0});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({far,boil,visible,approach,landed,retired}));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
