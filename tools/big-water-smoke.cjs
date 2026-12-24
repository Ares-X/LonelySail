/* Real casts on the game's fixed-step clock. Seed the bite draw so the hull and
   brake comparisons get the same fish regardless of the ship's spray particles. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const game = pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
const prior = {count: 3, bestLength: .36, bestWeight: .51};

async function rig(page, ship, size) {
  const trophy = size !== 'small';
  await page.goto(game.href + '?test&practice&scene=flying-fish');
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#fleet-open').click();
  await page.locator('[data-ship="' + ship + '"]').click();
  await page.evaluate(async ({prior, seed, target}) => {
    await sailQA.Ledger.change(({fishMarket})=>{fishMarket.log={scad:prior};});
    const selectBite = sailQA.Fishing.beginBite;
    sailQA.Fishing.beginBite = function () {
      const previous=Math.random, draw=sailQA.pickFeedingFish;
      Math.random=sailQA.mulberry32(seed);
      sailQA.pickFeedingFish=(weight,random,pool)=>{
        const scores=pool.map(weight), i=pool.findIndex(f=>f.id===target);
        if(i<0 || !scores[i]) throw new Error('对照鱼种不在当前咬钩范围 '+target);
        const start=scores.slice(0,i).reduce((a,b)=>a+b,0), total=scores.reduce((a,b)=>a+b,0);
        // Select a point in the actual CDF. Keep subsequent size and mass draws on the same seed.
        return draw(weight,()=>{random();return (start+scores[i]/2)/total},pool);
      };
      try {return selectBite.call(this);} finally {Math.random=previous;sailQA.pickFeedingFish=draw;}
    };
  }, {prior, target:trophy?'black-marlin':'flying-fish',seed:{small:3,large:1,giant:111}[size]});
  await page.locator('#fish-open').click();
  // Keep the same midday, settled calm sea for the small fish, hull and brake trials.
  await page.evaluate(() => {
    sailQA.Weather.hour=12.5; sailQA.Weather.paused=true;
    sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='无风'));
    const w=sailQA.Weather.cur;
    sailQA.Waves.setSea(w.wind,w.swell,w.chop,w.ripple);
    // Start from rest, so any way the hull makes is the fish's doing.
    sailQA.Boat.u=sailQA.Boat.v=sailQA.Boat.yawRate=0;
    sailQA.warm(3);
  });
  const first = await page.evaluate(() => ({
    position: [sailQA.Weather.absX(), sailQA.Weather.absZ()],
    sea:{height:sailQA.Waves.Hs,wind:sailQA.Weather.cur.wind,storm:sailQA.Weather.cur.storm,hour:sailQA.Weather.hour},
    schools: sailQA.Fishing.shoals.map(s => ({x:s.x,z:s.z,formation:s.formation})),
    log: sailQA.Fishing.records.scad
  }));
  assert.ok(first.sea.height<.6 && first.sea.wind<.7 && first.sea.storm<.01, JSON.stringify(first.sea));
  assert.ok(first.log.count >= prior.count && first.log.bestLength >= prior.bestLength && first.log.bestWeight >= prior.bestWeight,
    '旧航程的竹荚鱼纪录可在新鱼谱读取');
  assert.ok(first.schools.length, '附近有可钓的鱼群');
  await page.evaluate(() => sailQA.warm(1));
  assert.ok(await page.evaluate(initial => sailQA.Fishing.shoals.some((s,i) =>
    Math.hypot(s.x-initial[i].x,s.z-initial[i].z) > .015), first.schools), '鱼群随时间移动');
  await page.locator('#fish-kit').click();
  await page.locator('#fish-rod').selectOption('boat');
  await page.locator('#fish-bait').selectOption(trophy ? 'live-scad' : 'worm');
  await page.locator('#fish-kit-done').click();
  const aim = await page.evaluate(trophy => {
    const s = (trophy && sailQA.Fishing.shoals.find(s => s.predator?.id === 'black-marlin')) || sailQA.Fishing.school;
    const o=sailQA.FishingStation.origin,dx=s.x-o.x,dz=s.z-o.z;
    return {angle:sailQA.angWrap(Math.atan2(dx,dz)-sailQA.FishingStation.bearing),range:Math.min(sailQA.Fishing.rod.range,Math.round(Math.hypot(dx,dz)))};
  }, trophy);
  const direction = aim.angle > 0 ? '#fish-left' : '#fish-right';
  for (let i=0; i<Math.round(Math.abs(aim.angle)/(Math.PI/24)); i++) await page.locator(direction).click();
  const range = page.locator('#fish-range');
  await range.press('End');
  for (let i=Number(await range.inputValue()); i>aim.range; i--) await range.press('ArrowLeft');
  await page.evaluate(() => { Math.random = sailQA.mulberry32(83); });
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
  const bite = await page.evaluate(() => {
    let frames=0;
    while (frames<1800 && sailQA.Fishing.phase!=='bite') { sailQA.step(1/30); frames++; }
    return {seconds:frames/30,phase:sailQA.Fishing.phase, name:sailQA.Fishing.catchFish?.species.id, size:sailQA.Fishing.fightClass, previousCount:sailQA.Fishing.records[sailQA.Fishing.catchFish?.species.id]?.count||0, kg:sailQA.Fishing.catchFish?.weight, position:[sailQA.Weather.absX(),sailQA.Weather.absZ()]};
  });
  assert.equal(bite.phase, 'bite');
  assert.ok(Math.hypot(bite.position[0]-first.position[0],bite.position[1]-first.position[1])<25,'候漂期间船只随水慢漂');
  assert.equal(bite.size, size, '钓获体量与预期一致 ' + JSON.stringify(bite));
  await page.evaluate(() => { Math.random = sailQA.mulberry32(707); });
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => sailQA.Fishing.phase), 'fight');
  return {...bite,cast:aim,sea:first.sea};
}

async function fight(page, seconds, mode) {
  // Send keyboard events through the regular controls. Sampling actual world
  // transforms catches regressions where only the camera or HUD moves.
  return page.evaluate(({seconds, mode}) => {
    const key=(pressed) => window.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',
      {code:'Space',key:' ',bubbles:true,cancelable:true}));
    const x=sailQA.Weather.absX(),z=sailQA.Weather.absZ(),heading=sailQA.Boat.heading, initialRange=sailQA.Fishing.distance, initialLine=sailQA.Fishing.lineOut;
    let travel=0, maxRoll=0, yaw=0, peakLoad=0, peakTension=0, elapsed=0;
    for (let i=0; i<seconds*30 && sailQA.Fishing.phase==='fight'; i++) {
      const f=sailQA.Fishing;
      if (f.fightCue()?.kind==='leap' && f.leap<=f.fishDepth) throw Error('鱼已回水仍报跃出');
      if (mode==='hold' && !f.held) key(true);
      if (mode==='play') {
        if (sailQA.Fishing.canLand && !Number.isFinite(sailQA.Fishing.rail.netAge)) document.getElementById('fish-land').click();
        if (sailQA.Fishing.held && sailQA.Fishing.tension>.72) key(false);
        else if (!sailQA.Fishing.held && sailQA.Fishing.tension<.46) key(true);
      }
      const px=sailQA.Weather.absX(),pz=sailQA.Weather.absZ();
      sailQA.step(1/30); elapsed+=1/30;
      travel+=Math.hypot(sailQA.Weather.absX()-px,sailQA.Weather.absZ()-pz);
      maxRoll=Math.max(maxRoll,Math.abs(sailQA.Boat.roll)*180/Math.PI);
      yaw=Math.max(yaw,Math.abs(sailQA.angWrap(sailQA.Boat.heading-heading))*180/Math.PI);
      peakLoad=Math.max(peakLoad,sailQA.Fishing.towLoad);
      peakTension=Math.max(peakTension,sailQA.Fishing.tension);
    }
    key(false);
    sailQA.render();
    return {travel,maxRoll,yaw,peakLoad,peakTension,elapsed,net:Math.hypot(sailQA.Weather.absX()-x,sailQA.Weather.absZ()-z),
      rangeChange:sailQA.Fishing.distance-initialRange,lineChange:sailQA.Fishing.lineOut-initialLine,phase:sailQA.Fishing.phase,message:sailQA.Fishing.message,
      error:document.querySelector('#err').textContent};
  }, {seconds, mode});
}

async function main() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:920,height:600}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    const trial=async (ship, size, drag, seconds, mode) => {
      const bite=await rig(page,ship,size);
      if(size==='giant') {
        const rail = await page.evaluate(()=>({eye:[...sailQA.Cam.pos],chase:sailQA.FishingStation.chaseActive()}));
        assert.equal(rail.chase,false,'扬竿后仍留在船舷');
        await page.locator('#fish-view').click();
        const stern = await page.evaluate(()=>({eye:[...sailQA.Cam.pos],chase:sailQA.FishingStation.chaseActive()}));
        assert.ok(stern.chase && Math.hypot(...stern.eye.map((v,i)=>v-rail.eye[i]))>2,'船体全景与船舷机位不同');
        await page.keyboard.press('c');
        assert.equal(await page.evaluate(()=>sailQA.FishingStation.chaseActive()),false);
        if (drag!==1) await page.locator('#fish-drag').press(drag===0?'Home':'End');
        assert.equal(await page.evaluate(()=>sailQA.Fishing.dragIndex),drag);
        await page.locator('#fish-action').focus();
      }
      const result=await fight(page,seconds,mode);
      assert.equal(result.error,'');
      return {...result,fish:bite.name,kg:bite.kg,previousCount:bite.previousCount,cast:bite.cast,biteSeconds:bite.seconds,sea:bite.sea};
    };
    const ordinary=await trial('sloop','small',1,120,'play');
    assert.equal(ordinary.phase,'landed',ordinary.message);
    assert.equal(ordinary.peakLoad,0,'小鱼不会拖船');
    const large=await trial('sloop','large',1,80,'play');
    assert.ok(large.phase==='landed' && large.travel>1, JSON.stringify(large));
    const light=await trial('sloop','giant',1,240,'play');
    assert.equal(light.phase,'landed',JSON.stringify(light));
    assert.ok(light.travel>3 && light.net>2 && light.maxRoll>ordinary.maxRoll+5 && light.yaw>2,JSON.stringify(light));
    assert.equal(await page.evaluate(() => sailQA.Fishing.records[sailQA.Fishing.catchFish.species.id].count),light.previousCount+1);
    await page.locator('#fish-view').click();
    assert.equal(await page.locator('#fish-view').getAttribute('aria-pressed'),'true');
    assert.match(await page.locator('#fish-target-note').innerText(),/搏鱼 \d+ 秒.*位移/);
    const [card]=await Promise.all([page.waitForEvent('download'),page.locator('#fish-save-catch').click()]);
    assert.match(card.suggestedFilename(),/^lonelysail-black-marlin-.*\.png$/);
    assert.equal(await card.failure(),null);
    await card.delete();
    await page.locator('#fish-release').click();
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready','舷边放流后可再抛竿');
    // Ledger writes queue up, so a catch wrongly kept would be in the hold once this one is through.
    await page.evaluate(()=>sailQA.Ledger.change(()=>{}));
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold['black-marlin']),undefined,'放流的黑枪鱼不入舱贩卖');
    await page.keyboard.press('Escape');
    await page.keyboard.down('a'); await page.evaluate(()=>sailQA.warm(.5)); await page.keyboard.up('a');
    assert.ok(await page.evaluate(()=>sailQA.Fishing.phase==='off' && Math.abs(sailQA.Boat.rudder)>.08),'收竿后恢复舵效');
    const heavy=await trial('black-pearl','giant',1,240,'play');
    assert.equal(heavy.phase,'landed',JSON.stringify(heavy));
    assert.equal(heavy.kg,light.kg);
    assert.ok(heavy.travel<light.travel && heavy.maxRoll<light.maxRoll,JSON.stringify({light,heavy}));
    const loose=await trial('sloop','giant',0,1.6,'hold');
    const free=await trial('sloop','giant',1,1.6,'release');
    const tight=await trial('sloop','giant',2,1.6,'hold');
    assert.equal(loose.kg,tight.kg);
    assert.ok(loose.peakLoad<tight.peakLoad && loose.peakTension<tight.peakTension,JSON.stringify({loose,tight}));
    assert.ok(loose.lineChange>tight.lineChange && loose.rangeChange>tight.rangeChange,JSON.stringify({loose,tight}));
    assert.ok(free.peakLoad<loose.peakLoad && free.travel<loose.travel,JSON.stringify({free,loose}));
    const pump=await checkPump(browser);
    await page.keyboard.press('Escape');
    await page.locator('#fish-open').click();
    await page.locator('#fish-journal').click();
    const waters=page.locator('#fish-waters');
    const regions=await waters.locator('option').evaluateAll(opts=>opts.map(o=>o.value).filter(Boolean));
    assert.ok(regions.length>=10);
    const listings={};
    for (const region of regions) {
      await waters.selectOption(region);
      listings[region]=await page.locator('#fish-records [data-species]').evaluateAll(rows=>rows.map(r=>r.dataset.species).sort());
    }
    assert.equal(new Set(Object.values(listings).map(ids=>ids.join(','))).size,regions.length,'每片海域有不同的鱼谱');
    assert.ok(listings.coast.includes('giant-grouper') && listings.offshore.includes('bluefin') && listings['flying-fish'].includes('black-marlin'));
    assert.ok(listings['polar-drift'].includes('capelin') && listings['verdant-atoll'].includes('fusilier') &&
      listings['squall-passage'].includes('atlantic-herring') && listings['flying-fish'].includes('yellowfin') && listings['lantern-gyre'].includes('oilfish'));
    assert.deepEqual(errors,[]);
    const speciesByRegion=Object.fromEntries(Object.entries(listings).map(([region,ids])=>[region,ids.length]));
    console.log(JSON.stringify({ordinary,large,light,heavy,loose,tight,free,pump,speciesByRegion},null,2));
  } finally { await browser.close(); }
}

async function checkPump(browser) {
  const page=await browser.newPage({viewport:{width:920,height:600}});
  const touch=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try {
    // Match the end of the first run and reel for exactly the same time.
    // Move the high rod with the second thumb while the first operates the reel.
    const pumpCycle=async (tab,lift)=>{
      await rig(tab,'sloop','giant');
      await tab.evaluate(()=>{
        for (let i=0;i<900 && sailQA.Fishing.phase==='fight' && sailQA.Fishing.runClock<sailQA.Fishing.runDuration+.03;i++) sailQA.step(1/30);
        if (sailQA.Fishing.phase!=='fight' || sailQA.Fishing.burst>.05) throw Error('测试鱼尚未结束第一段冲刺');
      });
      if (lift) await tab.locator('#fish-pump').tap();
      const high=await tab.evaluate(()=>{sailQA.warm(.9); return sailQA.Fishing.rodLift;});
      if (lift) {
        assert.ok(high>.75 && high<1,'竿位连续上升');
        const cdp=await tab.context().newCDPSession(tab);
        const point=async(id,n)=>{
          const r=await tab.locator(id).boundingBox();
          return {id:n,x:r.x+r.width/2,y:r.y+r.height/2};
        };
        const reel=await point('#fish-action',1), pump=await point('#fish-pump',2);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[reel]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[reel,pump]});
        assert.ok(await tab.evaluate(()=>sailQA.Fishing.liftTarget===0 && sailQA.Fishing.held),'收线时第二指可落竿');
        await tab.evaluate(()=>sailQA.warm(.8));
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await cdp.detach();
      } else {
        await tab.keyboard.down('Space'); await tab.evaluate(()=>sailQA.warm(.8)); await tab.keyboard.up('Space');
      }
      return tab.evaluate(()=>({line:sailQA.Fishing.lineOut,range:sailQA.Fishing.distance,stamina:sailQA.Fishing.stamina,
        ready:sailQA.Fishing.phase==='fight' && sailQA.Fishing.rodLift<.10 && !sailQA.Fishing.held}));
    };
    const plain=await pumpCycle(page,false), paced=await pumpCycle(touch,true);
    assert.ok(plain.ready && paced.ready);
    assert.ok(paced.line<plain.line-.12 && paced.range<plain.range-.05 && paced.stamina<plain.stamina,
      '抬竿后边降边收比同时间平竿收线拉得更近 '+JSON.stringify({plain,paced}));
    // Pushing hard through a live run loads the line more heavily. A down
    // command takes time to unload it, even if it immediately follows up.
    async function pull(high) {
      await rig(page,'sloop','giant');
      if (high) await page.keyboard.press('ArrowUp');
      await page.keyboard.down('Space'); await page.evaluate(()=>sailQA.warm(1.2));
      const load=await page.evaluate(()=>sailQA.Fishing.tension);
      if (!high) {await page.keyboard.up('Space'); await page.keyboard.press('ArrowDown');}
      // How soon it parts depends on which way the fish tows her.
      await page.evaluate(time=>sailQA.warm(time),high ? 2.5 : 1.3);
      await page.keyboard.up('Space');
      if (!high) {
        const halfStroke=await page.locator('#c').evaluate(c=>Math.min(150,Math.max(72,c.clientHeight*.22))*.5);
        await page.mouse.move(440,230); await page.mouse.down();
        await page.mouse.move(440,230-halfStroke,{steps:4}); await page.mouse.up();
        const mid=await page.evaluate(()=>{
          sailQA.warm(1.25);
          return {target:sailQA.Fishing.liftTarget,lift:sailQA.Fishing.rodLift};
        });
        assert.ok(Math.abs(mid.target-.5)<.01 && mid.lift>.45 && mid.lift<.51,'水面拖至半竿放开后保持该竿位 '+JSON.stringify(mid));
      }
      return {load,phase:await page.evaluate(()=>sailQA.Fishing.phase)};
    }
    const level=await pull(false), high=await pull(true);
    assert.ok(high.load>level.load+.025 && high.phase==='lost' && level.phase==='fight',JSON.stringify({level,high}));
    return {plain,paced,level,high};
  } finally {await page.close(); await touch.close();}
}
if (require.main===module) main().catch(error => { console.error(error); process.exitCode=1; });
module.exports={rig};
