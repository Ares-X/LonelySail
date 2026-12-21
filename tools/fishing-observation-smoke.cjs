// Real casts and fixed-seed voyages. FISHING_OBSERVATION_OUTPUT saves the
// three replays as JPEG frame sequences, sampled from one 960×600 deck view.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke}=require('./browser.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {aimAtSchool,land}=require('./fishing-smoke.cjs');
const game=pathToFileURL(qaGamePath());
const output=process.env.FISHING_OBSERVATION_OUTPUT;

async function voyage(browser,scene,seed,name,play) {
  // Separate profiles keep the two halves of every pair independent of
  // previous casts, bait debits, practice progress and stored pressure.
  const page=await browser.newPage({viewport:{width:960,height:600},offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let frame;
  if (output && name) {
    const dir=path.join(output,name);
    fs.mkdirSync(dir,{recursive:true});
    let index=0;
    frame=async()=>{
      await page.evaluate(()=>sailQA.render());
      await page.screenshot({path:path.join(dir,String(index++).padStart(5,'0')+'.jpg'),quality:89});
    };
  }
  try {
    await page.goto(game.href+'?test&scene='+scene+'&seed='+seed);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    if (name) {
      for (let i=0;i<4 && await page.evaluate(()=>sailQA.Cam.mode!==2);i++) await page.keyboard.press('c');
      assert.equal(await page.evaluate(()=>sailQA.Cam.mode),2);
    }
    const result=await play(page,frame);
    assert.deepEqual(errors,[]);
    return result;
  } finally {await page.close();}
}

async function ready(page) {
  await page.keyboard.press('f');
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
  const hint=await page.locator('#fish-message').innerText();
  assert.doesNotMatch(hint,/前方|左侧|右侧|\d|米/);
  assert.equal(await page.evaluate(hint=>sailQA.Fishing.species.some(f=>hint.includes(f.name)),hint),false);
}

async function cast(page,frame) {
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast' && !sailQA.Fishing.pendingCast);
  // The paired score is the first 30 seconds from release. Keep fishing
  // afterwards to measure time to the first real strike, censored at 80 s.
  const duration=80*30;
  for (let i=0;i<duration;) {
    const count=frame?5:duration;
    const state=await page.evaluate(count=>{
      const {Fishing:f,step}=sailQA;
      for (let j=1;j<=count;j++) {
        step(1/30);
        if (f.phase==='bite') return {tick:j,fish:f.catchFish.species.id,layer:f.catchFish.species.layer,id:f.school?.schoolId};
        // The drifting boat can run out of line before the 80 s observation ends.
        // Count this as a miss only when the float is actually beyond reach.
        if (f.phase==='lost' && f.method==='float' && f.message==='余线已放尽。重新备竿，换个近些的钓位。') {
          const [gx,gy,gz]=sailQA.FishingStation.grip, [x,y,z]=sailQA.FishingRodMotion.waterPoint();
          return {tick:j,span:Math.hypot(x-gx,y-gy,z-gz),capacity:f.lineCapacity};
        }
        if (!['cast','wait'].includes(f.phase)) throw Error(f.message);
      }
    },count);
    if (frame) await frame();
    if (state) {
      const {tick,...bite}=state;
      const seconds=(i+tick)/30;
      if ('span' in bite) {
        assert.equal(bite.capacity,65);
        assert.ok(bite.span>bite.capacity,JSON.stringify(bite));
        return {seconds:null,lineOutAt:seconds,...bite};
      }
      return {...bite,seconds};
    }
    i+=count;
  }
  return {seconds:null};
}

async function follow(page,frame,depart) {
  // Observe the live wildlife owners at 24 Hz, including when no frame is saved.
  let watch;
  for (let i=0;i<75*24 && !watch;) {
    const count=frame?6:75*24;
    watch=await page.evaluate(count=>{
      const {Boat,Birds,Schools,Fish,Fishing,FishingStation,S,step}=sailQA;
      const track=window.track??={};
      for (let j=0;j<count;j++) {
        step(1/24);
        const s=Schools.list[0];
        if (!s) continue;
        const range=Math.hypot(s.x-Boat.x,s.z-Boat.z);
        const birds=Birds.list.filter(b=>b.school===s && b.mode==='hunt');
        if (!track.id && birds.length) Object.assign(track,{id:s.schoolId,fish:s.species.id,birds:birds.length,far:range});
        if (!track.id || s.schoolId!==track.id) continue;
        if (birds.some(b=>b.dive>0 && b.divePoint && b.divePoint===s.feedingSign)) track.dive??=range;
        if (Fish.rings.some(r=>r.schoolId===track.id && r.entry===2)) track.swirl??=range;
        if (Fish.rings.some(r=>r.schoolId===track.id && r.entry!==2)) track.splash??=range;
        // Follow the birds with the tiller, leaving the shoal off the port bow.
        const course=Math.atan2(s.x-Boat.x,s.z-Boat.z)-.42;
        sailQA.TouchHelm.set(2.4*Boat.yawRate-2.8*sailQA.angWrap(course-Boat.heading));
        if (Fishing.passingSchool(FishingStation.origin,FishingStation.bearing,sailQA.fishingConditions())===s) {
          sailQA.TouchHelm.release();
          return {...track,close:range,time:S.simT};
        }
      }
    },count);
    i+=count;
    if (frame) await frame();
  }
  assert.ok(watch?.far>35 && watch.birds>=3 && watch.swirl>19 && watch.dive>19 &&
    watch.splash<watch.far && watch.close<17,JSON.stringify(watch));
  // Let the boat close for another second before moving to the rail.
  if (!depart) await page.evaluate(()=>{for(let i=0;i<24;i++) sailQA.step(1/24);});
  await ready(page);
  const sign=await aimAtSchool(page,watch.id);
  assert.equal(sign?.id,watch.id);
  if (frame) await frame();
  if (depart) {
    const elapsed=await fade(page,watch.id,frame);
    return {...watch,...elapsed};
  }
  await page.locator('#fish-kit').click();
  await page.locator('#fish-float-depth').selectOption('0.5');
  await page.locator('#fish-kit-done').click();
  const bite=await cast(page,frame);
  assert.equal(bite.id,watch.id,JSON.stringify(bite));
  const caught=await land(page,frame);
  assert.equal(caught.id,watch.fish);
  assert.equal(await page.evaluate(()=>sailQA.Fishing.catchFish.school?.schoolId),watch.id);
  if (frame) await frame();
  return {...watch,bite,caught};
}

async function fade(page,id,frame) {
  // Leave the fish alone until the normal school lifetime ends. Never set its
  // age, position or visibility. Sample retirement every simulation tick.
  for (let i=0;i<300;) {
    const count=frame?24:300*24;
    const result=await page.evaluate(({id,count})=>{
      const {Fishing,Schools,Fish,Birds,S,step}=sailQA;
      const track=window.track;
      for (let j=0;j<count;j++) {
        step(1/24);
        const s=Schools.list.find(s=>s.schoolId===id);
        if (s) {
          if (s.k>.9) track.strong=s.k;
          if (track.strong && s.k<.15) track.weak=s.k;
          continue;
        }
        track.gone??=S.simT;
        if (!Fishing.shoals.some(s=>s.schoolId===id) && !Fish.rings.some(r=>r.schoolId===id) &&
          !Birds.list.some(b=>b.school?.schoolId===id)) return {strong:track.strong,weak:track.weak,cleared:S.simT-track.gone};
      }
    },{id,count});
    if (frame) await frame();
    if (result) {
      assert.ok(result.strong>.9 && result.weak<.15 && result.cleared<=30,JSON.stringify(result));
      return result;
    }
    i+=count/24;
  }
  assert.fail('Retired school still leaves signs');
}

async function ledge(page,frame) {
  for (let i=0;i<24;i++) {
    await page.evaluate(()=>{for(let j=0;j<6;j++) sailQA.step(1/24);});
    if (frame) await frame();
  }
  await ready(page);
  await page.locator('#fish-sound').click();
  const bed=await page.evaluate(()=>{
    for(let i=0;i<1100 && sailQA.Fishing.phase==='sound';i++) sailQA.step(1/30);
    const m=sailQA.FishingLead.marks[0];
    return m && {depth:m.depth,kind:m.kind};
  });
  assert.ok(bed?.depth>0 && bed.depth<12,JSON.stringify(bed));
  if (frame) await frame();
  await page.locator('#fish-kit').click();
  await page.locator('#fish-method-bottom').click();
  await page.locator('#fish-bait').selectOption('shrimp');
  await page.locator('#fish-kit-done').click();
  const bite=await cast(page,frame);
  assert.equal(bite.layer,'bottom',JSON.stringify(bite));
  const caught=await land(page,frame);
  if (frame) await frame();
  return {bed,bite,caught};
}

async function pair(page,seed,follow) {
  const before=await page.evaluate(()=>{
    // Fish the two marks from a stopped hull so the blank cast does not
    // sweep back through the observed school on a taut line.
    Object.assign(sailQA.Boat,{u:0,v:0,area:0,speed:0});
    sailQA.render();
    return sailQA.Fishing.shoals.filter((s,i)=>sailQA.Schools.u[15+i*4]>0).map(s=>s.schoolId);
  });
  await ready(page);
  const sign=await aimAtSchool(page);
  assert.ok(sign && before.includes(sign.id),'the fish must already have been present under sail');
  if (!follow) {
    // Keep bait, depth and distance; turn the rod to an empty patch.
    for(let i=0;i<8-sign.steps;i++) await page.locator('#fish-left').click();
  }
  const near=await page.evaluate(()=>{
    const f=sailQA.Fishing,p=f.castPoint();
    return f.nearness(f.aimedSchool(),p);
  });
  assert.ok(follow ? near>.7 : near===0,JSON.stringify({follow,near,sign}));
  const result=await cast(page);
  if (result.lineOutAt) console.log('line limit',JSON.stringify({seed,follow,...result}));
  return result.seconds;
}

runBrowserSmoke(async browser=>{
    console.log('birds',JSON.stringify(await voyage(browser,'flying-fish',9,'birds',(p,f)=>follow(p,f,false))));
    console.log('ledge',JSON.stringify(await voyage(browser,'fishing-ledge',7,'ledge',ledge)));
    console.log('departure',JSON.stringify(await voyage(browser,'flying-fish',5,'departure',(p,f)=>follow(p,f,true))));
    await voyage(browser,'13',317,null,async page=>{
      await page.evaluate(()=>{
        const {Fishing,Boat,Weather}=sailQA;
        for(let dx=0;dx<300;dx+=4){
          if(Fishing.residentSchools({x:Weather.absX()+dx,z:Weather.absZ()}).length)continue;
          Boat.x+=dx; Fishing.findSchool(true); return;
        }
        throw Error('Missing empty water');
      });
      for (let i=0;i<2;i++) {
        assert.equal(await page.evaluate(()=>sailQA.Fishing.shoals.length),0);
        await ready(page);
        assert.equal(await page.evaluate(()=>sailQA.Fishing.shoals.length),0,'opening the rod must not populate empty water');
        await page.keyboard.press('f');
      }
    });
    const guided=[],blank=[];
    for (let seed=1;seed<=10;seed++) {
      for (const rows of [guided,blank]) rows.push(await voyage(browser,'flying-fish',seed,null,p=>pair(p,seed,rows===guided)));
    }
    const count=rows=>rows.filter(t=>t!==null && t<=30).length;
    console.log(JSON.stringify({guided,blank,guided30:count(guided),blank30:count(blank)}));
    assert.ok(count(guided)>=6 && count(blank)<=3);
});
