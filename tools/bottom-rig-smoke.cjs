/* Compare sinkers in the temple current, land a natural bottom bite at the lighthouse, then cast offshore. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {land} = require('./fishing-smoke.cjs');

const game = pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
const captureDir = process.env.FISH_BOTTOM_CAPTURE_DIR;
async function capture(page,name) {
  if (!captureDir) return;
  await page.evaluate(()=>{ sailQA.FishingHUD.update(0); sailQA.render(); });
  await page.screenshot({path:path.join(captureDir,name+'.jpg'),type:'jpeg',quality:86});
}

async function cast(browser,{scene,grams,wind,touch=false,leftClicks=0}) {
  const page=await browser.newPage(touch ? {isMobile:true,hasTouch:true,viewport:{width:390,height:844}} :
    {viewport:{width:1080,height:720}});
  const press=id=>touch ? page.locator(id).tap() : page.locator(id).click();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(game.href+'?test&scene='+scene);
  await waitForVoyageFrame(page);
  await press('#fish-open');
  await page.evaluate(windy=>{
    sailQA.Weather.paused=true;
    if (windy!==undefined) {
      sailQA.Weather.hour=12; sailQA.Weather.init(sailQA.OVR.find(p=>p.name===(windy?'大风':'无风')));
      const w=sailQA.Weather.cur;
      sailQA.Waves.setSea(w.wind,w.swell,w.chop,w.ripple);
      sailQA.Fishing.findSchool();
    }
    Math.random=sailQA.mulberry32(71);
  },wind);
  await press('#fish-kit');
  await press('#fish-method-lure');
  assert.equal(await page.locator('#fish-sinker').isVisible(),false);
  await press('#fish-method-bottom');
  assert.equal(await page.locator('#fish-float-depth').isVisible(),false);
  await page.locator('#fish-sinker').selectOption(String(grams));
  await page.locator('#fish-bait').selectOption('shrimp');
  await press('#fish-kit-done');
  for(let i=0;i<leftClicks;i++) await press('#fish-left');
  await page.evaluate(()=>sailQA.Ledger.ready);
  const before=await page.evaluate(()=>({stock:sailQA.Ledger.state.fishMarket.bait.shrimp,
    bed:sailQA.fishingBedAt(sailQA.Fishing.castPoint()),wind:sailQA.Weather.cur.wind}));
  if (touch) await press('#fish-action');
  else { await page.locator('#fish-action').focus(); await page.keyboard.press('Space'); }
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast' && !sailQA.Fishing.pendingCast);
  const start=await page.evaluate(()=>{
    for(let i=0;i<150 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
    return {phase:sailQA.Fishing.phase,state:sailQA.Fishing.bottomState,entry:{...sailQA.Fishing.target},stock:sailQA.Ledger.state.fishMarket.bait.shrimp};
  });
  assert.deepEqual([start.phase,start.state,start.stock],['wait','sinking',before.stock-1],'一竿消耗一份真饵，入水后先放线');
  return {page,before,entry:start.entry,errors};
}

async function fall(page) {
  return page.evaluate(()=>{
    let frames=0;
    while(sailQA.Fishing.bottomState==='sinking' && frames<3600) {
      if (sailQA.Fishing.take || sailQA.Fishing.catchFish || sailQA.Fishing.phase!=='wait') throw Error('铅坠仍在下沉时已出现底部吃口');
      sailQA.step(1/30); frames++;
    }
    return {seconds:frames/30,state:sailQA.Fishing.bottomState,depth:sailQA.Fishing.bottomDepth,
      bed:sailQA.fishingBedAt(sailQA.Fishing.target),capacity:sailQA.Fishing.lineCapacity,position:{...sailQA.Fishing.target}};
  });
}

async function stroke(trial,grams,expected) {
  const {page,before}=trial;
  const bottom=await fall(page);
  assert.equal(bottom.state,expected,JSON.stringify({before,bottom,grams}));
  assert.ok(bottom.seconds>0 && bottom.depth>1 && bottom.depth<12);
  const after=await page.evaluate(()=>{sailQA.warm(1); sailQA.FishingHUD.update(0); sailQA.render();
    return {x:sailQA.Fishing.target.x,z:sailQA.Fishing.target.z,depth:sailQA.Fishing.bottomDepth,gl:sailQA.gl.getError()};});
  assert.equal(after.gl,0);
  const drift=Math.hypot(after.x-bottom.position.x,after.z-bottom.position.z);
  await capture(page,'坠重-'+grams);
  return {grams,drift,wind:before.wind,seconds:bottom.seconds,bed:bottom.bed.kind,depth:bottom.depth};
}

async function landFromBed(page) {
  // Sample the actual fight each frame, before the landing animation puts the fish in the net.
  await page.evaluate(()=>{
    const fight=sailQA.Fishing.fight;
    window.depthTrace={start:null,midway:false,last:null,frames:0};
    sailQA.Fishing.fight=function(dt) {
      const trace=window.depthTrace;
      trace.start ??= this.fishDepth;
      trace.last=this.fishDepth; trace.frames++;
      if (this.fishDepth>.65 && this.fishDepth<trace.start-.4) trace.midway=true;
      fight.call(this,dt);
      if (this.phase!=='fight') this.fight=fight;
    };
  });
  const caught=await land(page);
  const trace=await page.evaluate(()=>window.depthTrace);
  assert.ok(trace.start>1 && trace.midway && trace.frames>30 && trace.last<.62, JSON.stringify(trace));
  return {caught,trace};
}

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const light=await cast(browser,{scene:'19',grams:15,wind:true});
    const rolling=await stroke(light,15,'rolling');
    assert.deepEqual(light.errors,[]); await light.page.close();
    const heavy=await cast(browser,{scene:'19',grams:90,wind:true});
    const holding=await stroke(heavy,90,'holding');
    assert.equal(rolling.bed,holding.bed);
    assert.ok(Math.abs(holding.wind-rolling.wind)<.10 && Math.hypot(heavy.entry.x-light.entry.x,heavy.entry.z-light.entry.z)<2.5);
    assert.ok(rolling.seconds>holding.seconds && rolling.drift>holding.drift+.02,JSON.stringify({rolling,holding}));
    assert.deepEqual(heavy.errors,[]); await heavy.page.close();

    const calm=await cast(browser,{scene:'fishing-ledge',grams:45,leftClicks:6});
    const {page}=calm,settled=await fall(page);
    assert.equal(settled.state,'holding');
    assert.equal(settled.bed.kind,'rock','灯岬向左抛到浅岩礁');
    assert.equal(holding.bed,'sand','神殿钓位处于砂砾底');
    await page.mouse.move(540,360); await page.mouse.down();
    const bite=await page.evaluate(()=>{
      for(let i=0;i<1800 && sailQA.Fishing.phase==='wait';i++) sailQA.step(1/30);
      if(sailQA.Fishing.phase!=='bite') throw Error('可达浅底没有产生自然咬口：'+sailQA.Fishing.message);
      return {note:sailQA.Fishing.catchFish.bite,bed:sailQA.fishingBedAt(sailQA.Fishing.target),name:sailQA.Fishing.catchFish.species.name};
    });
    assert.equal(bite.note.method,'bottom'); assert.equal(bite.note.sinkerGrams,45);
    assert.equal(bite.note.bottomState,'holding'); assert.equal(bite.note.bedKind,bite.bed.kind);
    assert.ok(bite.note.depth>0 && Math.abs(bite.note.depth-bite.bed.depth)<.5);
    await page.mouse.move(540,320);
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'fight','等口时按住的手势能连续扬竿');
    await page.mouse.move(562,296);
    assert.ok(await page.evaluate(()=>sailQA.Fishing.liftTarget>0 && sailQA.Fishing.sideTarget>0));
    await page.mouse.move(540,320); await page.mouse.up();
    const {caught,trace}=await landFromBed(page);
    await page.waitForFunction(id=>sailQA.Ledger.state.fishMarket.hold[id]?.count===1,caught.id);
    await page.evaluate(()=>sailQA.warm(.35));
    await capture(page,'沉底上鱼');
    await page.locator('#fish-journal').click();
    const note=await page.locator('#fish-first-note').innerText();
    assert.match(note,/沉底钓/); assert.match(note,/45\s*克/); assert.match(note,/咬钩水深/);
    await capture(page,'沉底首获笔记');
    await page.goto(game.href+'?test&scene=19');
    await waitForVoyageFrame(page);
    await page.locator('#fish-open').click();
    const saved=await page.evaluate(id=>sailQA.Fishing.records[id].first,caught.id);
    assert.deepEqual([saved.method,saved.depth,saved.sinkerGrams,saved.bedKind,saved.bottomState],
      ['bottom',bite.note.depth,45,bite.bed.kind,'holding']);
    assert.deepEqual(calm.errors,[]); await page.close();

    const deep=await cast(browser,{scene:'flying-fish',grams:90,wind:false,touch:true});
    const short=await fall(deep.page);
    assert.equal(short.state,'short'); assert.ok(short.depth<=short.capacity && short.bed.kind==='deep');
    await deep.page.evaluate(()=>sailQA.warm(20));
    assert.ok(await deep.page.evaluate(()=>sailQA.Fishing.phase==='wait' && !sailQA.Fishing.take && !sailQA.Fishing.catchFish),'够不到海床时不会出现底鱼咬口');
    await deep.page.locator('#fish-action').tap();
    assert.equal(await deep.page.evaluate(()=>sailQA.Fishing.phase),'ready','触屏可收回余线不足的钓组');
    await deep.page.locator('#fish-kit').tap();
    await deep.page.locator('#fish-method-float').tap();
    assert.equal(await deep.page.locator('#fish-float-depth').isVisible(),true);
    assert.equal(await deep.page.locator('#fish-sinker').isVisible(),false);
    assert.deepEqual(deep.errors,[]);
    console.log(JSON.stringify({rolling,holding,short:{depth:short.depth,seconds:short.seconds},caught:caught.name,trace,note}));
  } finally { await browser.close(); }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
