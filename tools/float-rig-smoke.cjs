/* Set the float stop from the tackle box, then watch the hook settle and land the fish. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {land}=require('./fishing-smoke.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html')));

async function rig(page,shallow) {
  await page.goto(game.href+'?test'+(shallow?'':'&scene=flying-fish'));
  await page.locator('#fish-open').click();
  await page.evaluate(()=>{
    Weather.paused=true; Weather.hour=12; Weather.init(OVR.find(p=>p.name==='无风'));
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
  });
  await page.locator('#fish-kit').click();
  await page.locator('#fish-method-lure').click();
  assert.equal(await page.locator('#fish-float-depth').isVisible(),false);
  await page.locator('#fish-method-float').click();
  assert.equal(await page.locator('#fish-float-depth').inputValue(),'1.5');
  await page.locator('#fish-float-depth').selectOption('6');
  await page.locator('#fish-kit-done').click();
  if (shallow) await page.evaluate(()=>{
    // Set up this cast at an actual wet reef edge with enough draft to float the boat.
    const cape=Chart.places.find(p=>p.id==='cape');
    for (let z=-45;z<=45;z+=2) for (let x=-45;x<=45;x+=2) {
      Boat.x=cape.x-Waves.originX+x; Boat.z=cape.z-Waves.originZ+z;
      if (Islands.heightAt(Boat.x,Boat.z)>-3) continue;
      Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,0,0);
      const p=Fishing.castPoint(), bed=Islands.heightAt(p.x-Waves.originX,p.z-Waves.originZ);
      if (bed< -1.2 && bed> -2.6) { Fishing.findSchool(); return; }
    }
    throw Error('灯岬附近找不到浅水抛投位置');
  });
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>Fishing.phase==='cast');
  return page.evaluate(()=>{
    for (let i=0;i<180 && Fishing.phase==='cast';i++) GAME.step(1/30);
    // A later natural bite gives the drop time to finish for both comparison casts.
    Math.random=mulberry32(71); Fishing.threshold=14;
    const wet=Fishing.floatDepth;
    GAME.warm(.5);
    const falling=Fishing.floatDepth;
    GAME.warm(6.5); GAME.render();
    return {wet,falling,settled:Fishing.floatDepth,column:Fishing.waterColumn,phase:Fishing.phase};
  });
}

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,args:['--use-angle=metal']});
  try {
    const page=await browser.newPage({viewport:{width:920,height:640}}), errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const shallow=await rig(page,true);
    assert.ok(shallow.phase==='wait' && Math.abs(shallow.wet-.309)<.002 && shallow.falling>shallow.wet && shallow.falling<1,JSON.stringify(shallow));
    assert.ok(shallow.settled<3 && Math.abs(shallow.column-shallow.settled-.1)<.04,JSON.stringify(shallow));
    const deep=await rig(page,false);
    assert.ok(deep.phase==='wait' && deep.falling<1 && deep.settled===6,JSON.stringify(deep));
    const layers=await page.evaluate(()=>{
      const fish=id=>Fishing.species.find(s=>s.id===id);
      const at=(id,d,c)=>fishingLayerWeight(fish(id),d,c);
      return {surface:[at('halfbeak',.5,20),at('halfbeak',6,20)],
        deep:[at('oilfish',.5,20),at('oilfish',6,20)],
        bed:[at('japanese-flounder',2,2.1),at('japanese-flounder',2,20)]};
    });
    assert.ok(layers.surface[0]>layers.surface[1]*2 && layers.deep[1]>layers.deep[0]*2 && layers.bed[0]>layers.bed[1]*2);
    const bite=await page.evaluate(()=>{
      for (let i=0;i<2400 && Fishing.phase==='wait';i++) GAME.step(1/30);
      if (Fishing.phase!=='bite') throw Error('实钓未中鱼');
      GAME.warm(.18);return {depth:Fishing.biteDepth,record:Fishing.catchFish.bite.depth};
    });
    assert.equal(bite.record,6);assert.ok(bite.depth>6);
    const fish=await land(page);
    assert.equal(await page.evaluate(()=>Fishing.strikeDepth),bite.depth,'鱼从饵所在水层起搏');
    await page.locator('#fish-journal').click();
    assert.match(await page.locator('#fish-first-note').innerText(),/咬钩水深 6\.0 米/);
    assert.match(await page.locator('#fish-facts').innerText(),/觅食水层/);
    const legacy=await page.evaluate(()=>{
      const r=structuredClone(Fishing.records[Fishing.catchFish.species.id]);
      delete r.first.depth; delete r.heaviest.depth;
      return {[Fishing.catchFish.species.id]:r};
    });
    const older=await browser.newPage();
    older.on('pageerror',err=>errors.push(err.message));
    await older.goto(game.href+'?test');
    await older.evaluate(log=>{
      localStorage.setItem(Fishing.logPrefix+'old',JSON.stringify(log));
      Fishing.readLog();
    },legacy);
    await older.locator('#fish-open').click(); await older.locator('#fish-journal').click();
    await older.locator('#fish-records button').filter({hasText:fish.name}).first().click();
    const note=await older.locator('#fish-first-note').innerText();
    assert.match(note,/首获笔记/); assert.doesNotMatch(note,/咬钩水深/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({shallow,deep,layers,landed:fish.id,bite}));
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
