/* Exercise the handheld sounding lead from the casting station with real player inputs. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const marks=page=>page.evaluate(()=>sailQA.FishingLead.marks);
const assets=page=>page.evaluate(async()=>{
  await sailQA.Ledger.ready;
  return {bait:sailQA.Ledger.state.fishMarket.bait,hold:sailQA.Ledger.state.fishMarket.hold,records:sailQA.Fishing.records};
});

async function advanceTo(page,stage) {
  const result=await page.evaluate(goal=>{
    for(let i=0;i<1500 && (goal==='ready' ? sailQA.Fishing.phase!=='ready' : sailQA.FishingLead.stage!==goal);i++) {
      if (sailQA.Fishing.phase!=='sound' || sailQA.Fishing.catchFish || sailQA.Fishing.take) break;
      sailQA.step(1/30);
    }
    sailQA.FishingHUD.update(0);
    let straightLine;
    if (goal==='read' || goal==='drop') {
      const {FishingLead,FishingRodMotion,FishingStation,Globe}=sailQA;
      const [x,y,z]=FishingLead.tipPoint(FishingRodMotion.pose());
      const [gx,gy,gz]=FishingStation.grip;
      straightLine=Math.hypot(Globe.dx(x-gx),y-gy,z-gz);
    }
    return {stage:sailQA.FishingLead.stage,phase:sailQA.Fishing.phase,depth:sailQA.FishingLead.depth,
      message:sailQA.byId('fish-message').textContent,reading:sailQA.byId('fish-reading').textContent,
      straightLine,mark:sailQA.FishingLead.marks[0],
      bed:sailQA.fishingBedAt(sailQA.FishingLead.mark),reach:sailQA.Fishing.bottomReach(sailQA.FishingLead.mark)};
  },stage);
  assert.equal(stage==='ready'?result.phase:result.stage,stage,JSON.stringify(result));
  return result;
}

async function start(page,key=false) {
  if (key) await page.keyboard.press('p');
  else await page.locator('#fish-sound').click();
  assert.equal(await page.evaluate(()=>sailQA.FishingLead.stage),'cast');
}

async function checkHaulAudio(page,interrupt) {
  await page.waitForFunction(()=>sailQA.Snd.ready && sailQA.Snd.ctx.state==='running');
  const meter=await page.evaluateHandle(async()=>{
    sailQA.warm(sailQA.FishingLead.duration*.38);
    // Give the native audio thread a turn before sampling the current winding speed.
    await new Promise(r=>setTimeout(r,32)); sailQA.step(1/30);
    const wheel=sailQA.FishingSound.windWheel.voice;
    if (!wheel || sailQA.FishingSound.dragWheel.voice) throw Error('收铅时线轮方向不符');
    const meter=sailQA.Snd.ctx.createAnalyser(); wheel.pan.connect(meter); return meter;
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
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'off');
  } else await advanceTo(page,'ready');
  // The isolated wheel tap excludes the rod stow that also plays on Escape.
  await page.waitForFunction(meter=>{
    const wave=new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(wave);
    return !sailQA.FishingSound.windWheel.voice && !sailQA.FishingSound.windWheel.retiring && wave.every(v=>Math.abs(v)<.00005);
  },meter);
  await meter.dispose(); return peak;
}

async function sound(page,key=false) {
  await start(page,key);
  await advanceTo(page,'drop');
  const result=await advanceTo(page,'read');
  assert.match(result.reading,/^探深 (?:不足 0\.1|\d+\.\d) 米 · 线长约 \d+\.\d 米$/);
  assert.ok(Number.isFinite(result.mark.depth) && result.mark.depth>0);
  const depth=result.depth<.05?'不足 0.1':result.depth.toFixed(1);
  assert.equal(result.reading,'探深 '+depth+' 米 · 线长约 '+result.straightLine.toFixed(1)+' 米');
  if (result.mark.kind==='deep') {
    assert.ok(result.reach<result.bed.depth && Math.abs(result.mark.depth-result.reach)<.02);
  } else {
    assert.equal(result.mark.kind,result.bed.kind);
    assert.ok(Math.abs(result.mark.depth-result.bed.depth)<.02);
  }
  assert.equal((await advanceTo(page,'haul')).reading,result.reading,'收回时保留同次探深和估算线长');
  await advanceTo(page,'ready');
  return result;
}

async function aim(page,steps,range) {
  const current=await page.evaluate(()=>Math.round(sailQA.FishingStation.aim/(Math.PI/24)));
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
  const target=await page.evaluate(()=>sailQA.Fishing.castPoint());
  assert.ok(distance(target,mark)<.7,'复投误差须在钓位的半径内：'+distance(target,mark));
  assert.equal(await page.locator('#fish-sound-note').isVisible(),true);
  return target;
}

// Change rods as soon as the 10 m sounding comes back. Both can reach
// that exact setting. A later recall has to account for the boat's drift.
async function checkRodSwap(page,nearMark) {
  const count=(await marks(page)).length;
  await choose(page,nearMark);
  assert.equal(Number(await page.locator('#fish-range').inputValue()),10);
  const fitRod=async id=>{
    await page.locator('#fish-kit').click();
    await page.locator('#fish-rod').selectOption(id);
    await page.locator('#fish-kit-done').click();
  };
  await fitRod('boat');
  assert.equal(Number(await page.locator('#fish-range').inputValue()),10,'换竿后应保留仍够得着的抛距');
  assert.ok(distance(await page.evaluate(()=>sailQA.Fishing.castPoint()),nearMark)<.7,'换竿不应改变已选可达的实测点');
  assert.equal(await page.locator('#fish-sound-note').isVisible(),true);
  const afterSwap=await sound(page);
  assert.ok(distance(afterSwap.mark,nearMark)<.7,'换竿后用真测铅复测仍命中原点');
  assert.equal((await marks(page)).length,count,'重复测点不新建第二笔海图记录');
  await fitRod('shore');
  return afterSwap.mark;
}

async function main() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:1080,height:720}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.goto(game.href+'?test&scene=fishing-ledge');
    // Keys sent before the scene has its resources are only queued as a departure.
    await waitForVoyageFrame(page);
    await page.keyboard.press('f');
    const before=await assets(page);
    assert.equal(await page.locator('#fish-sound-note').isVisible(),false);

    // Stop the lead while it is still in open water. No bottom mark has been earned.
    await start(page,true); await advanceTo(page,'drop');
    await page.evaluate(()=>sailQA.warm(.2));
    assert.ok(await page.evaluate(()=>sailQA.FishingLead.depth>0 && !sailQA.FishingLead.measured));
    const partial=await advanceTo(page,'drop');
    const partialDepth=partial.depth<.05?'不足 0.1':partial.depth.toFixed(1);
    assert.equal(partial.reading,'探深 '+partialDepth+' 米 · 线长约 '+partial.straightLine.toFixed(1)+' 米');
    await page.locator('#fish-action').click();
    assert.equal(await page.evaluate(()=>sailQA.FishingLead.stage),'haul');
    assert.deepEqual(await page.evaluate(()=>{
      sailQA.FishingHUD.update(0);
      return {stage:sailQA.FishingLead.stage,reading:sailQA.byId('fish-reading').textContent};
    }),{stage:'haul',reading:''});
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
      visits.push(range===10 ? await checkRodSwap(page,mark) : mark);
    }
    const remaining=await marks(page);
    assert.equal(remaining.length,8);
    assert.ok(!remaining.some(m=>distance(m,rock.mark)<1.5),'第九个独立测点淘汰最早的岩礁点');
    assert.deepEqual(remaining,[...visits].reverse(),'测点按最近实测排序');
    // Recall the same mark after the boat has drifted. The chart stores a
    // point on the bottom, not the range that first put it there.
    const nearMark=visits[2];
    const origin=await page.evaluate(()=>sailQA.FishingStation.origin);
    await choose(page,nearMark);
    assert.equal(Number(await page.locator('#fish-range').inputValue()),Math.round(distance(origin,nearMark)));
    await choose(page,remaining[2]);
    assert.deepEqual(await assets(page),before);

    await page.goto(game.href+'?test&scene=flying-fish');
    await waitForVoyageFrame(page);
    // This linked voyage opens at speed. Furl before taking the rod, then coast in real simulation time.
    await page.keyboard.down('s');
    try {
      await page.evaluate(()=>{for(let i=0;i<100;i++) sailQA.step(1/30);});
    } finally {
      await page.keyboard.up('s');
    }
    assert.equal(await page.evaluate(()=>sailQA.Boat.area),0,'先用原收帆键卸下船速');
    await page.evaluate(()=>sailQA.warm(15));
    await page.locator('#fish-open').click();
    assert.deepEqual(await marks(page),[],'新航程从空测点表开始');
    await aim(page,3,12);
    const deep=await sound(page);
    assert.equal(deep.mark.kind,'deep'); assert.match(deep.message,/绳已放尽.*未着底/);
    await choose(page,deep.mark);
    assert.match(await page.locator('#fish-sound-note').innerText(),/下探.*仍未触底/);
    assert.equal((await marks(page)).length,1);
    assert.deepEqual(await assets(page),before,'测深全程不消耗饵料、不增加鱼舱或图鉴鱼获');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({sand:sand.mark.depth,rock:rock.mark.depth,
      haulPeak,interruptedPeak,marks:remaining.length,recastError:distance(target,sand.mark),offshore:deep.mark.depth}));
  } finally { await browser.close(); }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
