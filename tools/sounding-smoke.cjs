/* Exercise the handheld sounding lead from the casting station with real player inputs. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html')));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const marks=page=>page.evaluate(()=>FishingLead.marks);
const assets=page=>page.evaluate(async()=>{
  await Ledger.ready;
  return {bait:Ledger.state.fishMarket.bait,hold:Ledger.state.fishMarket.hold,records:Fishing.records};
});

async function advanceTo(page,stage) {
  const result=await page.evaluate(goal=>{
    for(let i=0;i<1500 && (goal==='ready' ? Fishing.phase!=='ready' : FishingLead.stage!==goal);i++) {
      if (Fishing.phase!=='sound' || Fishing.catchFish || Fishing.take) break;
      GAME.step(1/30);
    }
    FishingHUD.update(0);
    return {stage:FishingLead.stage,phase:Fishing.phase,depth:FishingLead.depth,
      message:byId('fish-message').textContent,mark:FishingLead.marks[0],
      bed:fishingBedAt(FishingLead.mark),reach:Fishing.bottomReach(FishingLead.mark)};
  },stage);
  assert.equal(stage==='ready'?result.phase:result.stage,stage,JSON.stringify(result));
  return result;
}

async function start(page,key=false) {
  if (key) await page.keyboard.press('p');
  else await page.locator('#fish-sound').click();
  assert.equal(await page.evaluate(()=>FishingLead.stage),'cast');
}

async function checkHaulAudio(page,interrupt) {
  await page.waitForFunction(()=>Snd.ready && Snd.ctx.state==='running');
  const meter=await page.evaluateHandle(async()=>{
    GAME.warm(FishingLead.duration*.38);
    // Give the native audio thread a turn before sampling the current winding speed.
    await new Promise(r=>setTimeout(r,32)); GAME.step(1/30);
    const wheel=FishingSound.windWheel.voice;
    if (!wheel || FishingSound.dragWheel.voice) throw Error('收铅时线轮方向不符');
    const meter=Snd.ctx.createAnalyser(); wheel.pan.connect(meter); return meter;
  });
  const peak=await page.evaluate(async meter=>{
    const wave=new Float32Array(meter.fftSize); let loudest=0;
    for(let i=0;i<10;i++) {
      await new Promise(r=>setTimeout(r,18)); meter.getFloatTimeDomainData(wave);
      for(const v of wave) loudest=Math.max(loudest,Math.abs(v));
    }
    return loudest;
  },meter);
  assert.ok(peak>.001,'收铅线轮应产生可辨的声音 '+peak);
  if (interrupt) {
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>Fishing.phase),'off');
  } else await advanceTo(page,'ready');
  // The isolated wheel tap excludes the rod stow that also plays on Escape.
  await page.waitForFunction(meter=>{
    const wave=new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(wave);
    return !FishingSound.windWheel.voice && !FishingSound.windWheel.retiring && wave.every(v=>Math.abs(v)<.00005);
  },meter);
  await meter.dispose(); return peak;
}

async function sound(page,key=false) {
  await start(page,key);
  await advanceTo(page,'drop');
  const result=await advanceTo(page,'read');
  assert.ok(Number.isFinite(result.mark.depth) && result.mark.depth>0);
  if (result.mark.kind==='deep') {
    assert.ok(result.reach<result.bed.depth && Math.abs(result.mark.depth-result.reach)<.02);
  } else {
    assert.equal(result.mark.kind,result.bed.kind);
    assert.ok(Math.abs(result.mark.depth-result.bed.depth)<.02);
  }
  await advanceTo(page,'haul');
  await advanceTo(page,'ready');
  return result;
}

async function aim(page,steps,range) {
  const current=await page.evaluate(()=>Math.round(FishingStation.aim/(Math.PI/24)));
  const button=page.locator(current>steps?'#fish-left':'#fish-right');
  for(let i=0;i<Math.abs(current-steps);i++) await button.click();
  const slider=page.locator('#fish-range');
  const delta=range-Number(await slider.inputValue());
  for(let i=0;i<Math.abs(delta);i++) await slider.press(delta>0?'ArrowRight':'ArrowLeft');
  assert.equal(Number(await slider.inputValue()),range);
}

async function choose(page,mark) {
  await page.locator('#fish-kit').click();
  const index=(await marks(page)).findIndex(m=>distance(mark,m)<.01);
  assert.ok(index>=0,'原始测点仍在记录中');
  await page.locator('#fish-sound-marks').selectOption(String(index));
  assert.equal(await page.locator('#fish-book').isVisible(),false);
  const target=await page.evaluate(()=>Fishing.castPoint());
  assert.ok(distance(target,mark)<.7,'复投误差须在钓位的半径内：'+distance(target,mark));
  assert.equal(await page.locator('#fish-sound-note').isVisible(),true);
  return target;
}

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:1080,height:720}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.goto(game.href+'?test&scene=fishing-ledge');
    await page.keyboard.press('f');
    const before=await assets(page);
    assert.equal(await page.locator('#fish-sound-note').isVisible(),false);

    // Stop the lead while it is still in open water. No bottom mark has been earned.
    await start(page,true); await advanceTo(page,'drop');
    await page.evaluate(()=>GAME.warm(.2));
    assert.ok(await page.evaluate(()=>FishingLead.depth>0 && !FishingLead.measured));
    await page.locator('#fish-action').click();
    assert.equal(await page.evaluate(()=>FishingLead.stage),'haul');
    const haulPeak=await checkHaulAudio(page,false); assert.deepEqual(await marks(page),[]);
    await start(page); await advanceTo(page,'drop'); await page.locator('#fish-action').click();
    const interruptedPeak=await checkHaulAudio(page,true);
    await page.keyboard.press('f');

    const sand=await sound(page,true);
    assert.equal(sand.mark.kind,'sand');
    assert.match(sand.message,/砂砾/);
    await aim(page,-6,15);
    const rock=await sound(page);
    assert.equal(rock.mark.kind,'rock');
    assert.match(rock.message,/硬面/);
    assert.ok(sand.mark.depth>rock.mark.depth+.4 && distance(sand.mark,rock.mark)>5);
    const target=await choose(page,sand.mark);
    assert.match(await page.locator('#fish-sound-note').innerText(),/砂砾底/);
    const repeat=await sound(page);
    assert.ok(distance(repeat.mark,target)<.01 && (await marks(page)).length===2,'复测更新原标点');

    // The ship stays at the lighthouse slope. All further marks come from actual casts.
    const visits=[repeat.mark];
    for(const [turn,range] of [[0,6],[0,10],[0,13],[5,7],[5,11],[5,15],[-4,9]]) {
      await aim(page,turn,range);
      const {mark}=await sound(page);
      assert.ok(visits.every(previous=>distance(previous,mark)>1.5),'每处测点必须独立');
      visits.push(mark);
    }
    const remaining=await marks(page);
    assert.equal(remaining.length,8);
    assert.ok(!remaining.some(m=>distance(m,rock.mark)<1.5),'第九个独立测点淘汰最早的岩礁点');
    assert.deepEqual(remaining,[...visits].reverse(),'测点按最近实测排序');
    await choose(page,remaining[2]);
    assert.deepEqual(await assets(page),before);

    await page.goto(game.href+'?test&scene=flying-fish');
    await page.locator('#fish-open').click();
    assert.deepEqual(await marks(page),[],'新航程从空测点表开始');
    const deep=await sound(page);
    assert.equal(deep.mark.kind,'deep'); assert.match(deep.message,/绳已放尽.*未着底/);
    assert.match(await page.locator('#fish-sound-note').innerText(),/放线.*仍未触底/);
    assert.equal((await marks(page)).length,1);
    assert.deepEqual(await assets(page),before,'测深全程不消耗饵料、不增加鱼舱或图鉴鱼获');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({sand:sand.mark.depth,rock:rock.mark.depth,
      haulPeak,interruptedPeak,marks:remaining.length,recastError:distance(target,sand.mark),offshore:deep.mark.depth}));
  } finally { await browser.close(); }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
