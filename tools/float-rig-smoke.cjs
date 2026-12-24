/* Set the float stop from the tackle box, then watch the hook settle and land the fish. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const {land}=require('./fishing-smoke.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));

async function rig(page,shallow) {
  // The shallow case opens on the ordinary harbour: keep the seeded noon breeze.
  await page.goto(game.href+'?test'+(shallow?'&seed=154':'&scene=flying-fish'));
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').click();
  await page.evaluate(()=>{
    sailQA.Weather.paused=true; sailQA.Weather.hour=12; sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='无风'));
    sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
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
    const cape=sailQA.Chart.places.find(p=>p.id==='cape');
    for (let z=-45;z<=45;z+=2) for (let x=-45;x<=45;x+=2) {
      sailQA.Boat.x=cape.x-sailQA.Waves.originX+x; sailQA.Boat.z=cape.z-sailQA.Waves.originZ+z;
      if (sailQA.Islands.heightAt(sailQA.Boat.x,sailQA.Boat.z)>-3) continue;
      sailQA.Boat.model=sailQA.M4.trs([sailQA.Boat.x,sailQA.Boat.y,sailQA.Boat.z],sailQA.Boat.heading,0,0);
      const p=sailQA.Fishing.castPoint(), bed=sailQA.Islands.heightAt(p.x-sailQA.Waves.originX,p.z-sailQA.Waves.originZ);
      if (bed< -1.2 && bed> -2.6) { sailQA.Fishing.findSchool(); return; }
    }
    throw Error('灯岬附近找不到浅水抛投位置');
  });
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
  return page.evaluate(()=>{
    for (let i=0;i<180 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
    // A later natural bite gives the drop time to finish for both comparison casts.
    Math.random=sailQA.mulberry32(71); sailQA.Fishing.threshold=14;
    const wet=sailQA.Fishing.floatDepth;
    sailQA.warm(.5);
    const falling=sailQA.Fishing.floatDepth;
    sailQA.warm(6.5); sailQA.render();
    return {wet,falling,settled:sailQA.Fishing.floatDepth,column:sailQA.Fishing.waterColumn,phase:sailQA.Fishing.phase};
  });
}

runBrowserSmoke(async browser=>{
    const page=await browser.newPage({viewport:{width:920,height:640}}), errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    const shallow=await rig(page,true);
    assert.ok(shallow.phase==='wait' && Math.abs(shallow.wet-.309)<.002 && shallow.falling>shallow.wet && shallow.falling<1,JSON.stringify(shallow));
    assert.ok(shallow.settled<3 && Math.abs(shallow.column-shallow.settled-.1)<.04,JSON.stringify(shallow));
    const deep=await rig(page,false);
    assert.ok(deep.phase==='wait' && deep.falling<1 && deep.settled===6,JSON.stringify(deep));
    const layers=await page.evaluate(()=>{
      const fish=id=>sailQA.Fishing.species.find(s=>s.id===id);
      const at=(id,d,c,period)=>sailQA.fishingLayerWeight(fish(id),d,c,period);
      return {surface:[at('halfbeak',.5,20),at('halfbeak',6,20)],
        // By day the oilfish keeps below a float's reach. It comes up to feed after dark.
        deep:[at('oilfish',.5,20,'night'),at('oilfish',6,20,'night')],
        bed:[at('japanese-flounder',2,2.1),at('japanese-flounder',2,20)]};
    });
    assert.ok(layers.surface[0]>layers.surface[1]*2 && layers.deep[1]>layers.deep[0]*2 && layers.bed[0]>layers.bed[1]*2);
    const bite=await page.evaluate(()=>{
      // The hook has settled. Return to a natural wait below the shoal.
      sailQA.Fishing.threshold=sailQA.Fishing.interest+4;
      for (let i=0;i<9000 && sailQA.Fishing.phase==='wait';i++) sailQA.step(1/30);
      if (sailQA.Fishing.phase!=='bite') throw Error('实钓未中鱼');
      sailQA.warm(.18);return {depth:sailQA.Fishing.biteDepth,record:sailQA.Fishing.catchFish.bite.depth};
    });
    assert.equal(bite.record,6);assert.ok(bite.depth>6);
    const fish=await land(page);
    assert.equal(await page.evaluate(()=>sailQA.Fishing.strikeDepth),bite.depth,'鱼从饵所在水层起搏');
    await page.locator('#fish-journal').click();
    assert.match(await page.locator('#fish-first-note').innerText(),/咬钩水深 6\.0 米/);
    assert.match(await page.locator('#fish-facts').innerText(),/觅食水层/);
    const earlierLog=await page.evaluate(()=>{
      const r=structuredClone(sailQA.Fishing.records[sailQA.Fishing.catchFish.species.id]);
      delete r.first.depth; delete r.heaviest.depth;
      return {[sailQA.Fishing.catchFish.species.id]:r};
    });
    const older=await browser.newPage();
    older.on('pageerror',err=>errors.push(err.message));
    await older.goto(game.href+'?test&seed=154');
    await waitForVoyageFrame(older);
    await older.evaluate(log=>sailQA.Ledger.change(({fishMarket})=>{fishMarket.log=log;}),earlierLog);
    await older.locator('#fish-open').click(); await older.locator('#fish-journal').click();
    await older.locator('#fish-records button').filter({hasText:fish.name}).first().click();
    const note=await older.locator('#fish-first-note').innerText();
    assert.match(note,/首获笔记/); assert.doesNotMatch(note,/咬钩水深/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({shallow,deep,layers,landed:fish.id,bite}));
});
