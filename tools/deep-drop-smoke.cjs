/* One deep drop on the Cloud Mirror seamount: the winch rod, the fall, the string, the haul and the notes it leaves. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const {qaGamePath} = require('./qa-build.cjs');
const {runBrowserSmoke} = require('./browser.cjs');

const DT = 1/30;

// Lie to over the crown on a quiet forenoon.
async function overSeamount(page) {
  await page.evaluate(() => {
    const q=sailQA, mount=q.seamounts.find(place=>place.sea==='cloud-mirror');
    Math.random=q.mulberry32(23);
    q.Weather.hour=11; q.Weather.paused=true; q.Weather.init(q.OVR[0]);
    q.Waves.originX=mount.x; q.Waves.originZ=mount.z;
    Object.assign(q.Boat,{x:0,z:0,u:0,v:0,heading:.6,yawRate:0,area:0});
    q.warm(1);
  });
}

const stock = page => page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp);

async function letGo(page) {
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>['cast','wait'].includes(sailQA.Fishing.phase) && !sailQA.Fishing.pendingCast);
  return page.evaluate(dt => {
    const q=sailQA, f=q.Fishing, line=q.DeepLine;
    while (f.phase==='cast') q.step(dt);
    let seconds=0, tip=0, sprung=-Infinity;
    while (!line.onBed && seconds<120) { q.step(dt); seconds+=dt; tip=q.FishingRodMotion.quiver.x; }
    for (let i=0;i<8;i++) { q.step(dt); sprung=Math.max(sprung,q.FishingRodMotion.quiver.x-tip); }
    return {seconds,out:line.out,depth:f.hookDepth,bed:line.bed.depth,sprung,running:line.running,interest:f.interest};
  },DT);
}

// Watch the tip until something is on, then give the other hooks a little longer.
const waitForFish = page => page.evaluate(dt => {
  const q=sailQA, f=q.Fishing, line=q.DeepLine;
  let t=0, first=0, tug=0;
  for (;t<150 && f.phase==='wait';t+=dt) {
    q.step(dt); tug=Math.max(tug,line.tug);
    if (line.clearance>4 && !line.running) line.payOut();
    if (line.running && line.onBed) f.actionDown();
    if (line.hooked.length && !first) first=t;
    if (first && t-first>6) break;
  }
  q.FishingHUD.update(1);
  return {t,first,tug,hooked:line.hooked.map(fish=>fish.species.id),said:document.querySelector('#fish-message').textContent};
},DT);

const haul = page => page.evaluate(dt => {
  const q=sailQA, f=q.Fishing, start=f.phase;
  let t=0, seen=0;
  if (q.DeepLine.running) f.actionDown();
  f.actionDown();
  for (;t<320 && ['wait','fight'].includes(f.phase);t+=dt) {
    if (f.phase==='fight') {
      if (f.landingCue) f.tryLand();
      if (f.held && f.tension>f.breakingLoad-.2) f.actionUp(); else if (!f.held && f.tension<.52) f.actionDown();
      f.sideTarget=-(f.fightCue()?.side || 0);
      if (q.FishingVisual.risingString().length) seen+=dt;
    }
    q.step(dt);
  }
  f.actionUp(); f.sideTarget=0;
  const fish=f.catchFish;
  return {start,t,seen,phase:f.phase,why:f.message || f.castError,note:fish?.note,id:fish?.species.id,
    depths:fish && [fish,...fish.mates].map(({species})=>species.depths ?? null),mates:fish?.mates?.length};
},DT);

runBrowserSmoke(async browser => {
  // Chromium now and then hands a reloaded file:// page an empty localStorage, so serve the build.
  const build=fs.readFileSync(qaGamePath());
  const server=http.createServer((request,response)=>response.setHeader('content-type','text/html').end(build));
  server.unref();
  await new Promise(ready=>server.listen(0,'127.0.0.1',ready));
  const errors=[], page=await browser.newPage({viewport:{width:1100,height:720}});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?test&scene=flying-fish`);
  await page.waitForFunction(()=>window.sailQA);
  await page.evaluate(()=>sailQA.Ledger.ready);
  await overSeamount(page);

  await page.locator('#fish-open').click();
  await page.locator('#fish-kit').click();
  assert.equal(await page.locator('#fish-method-deep').isVisible(),false,'没有绞盘竿时，钓具里没有深放');
  await page.evaluate(()=>sailQA.Ledger.change(draft=>{
    draft.fishMarket.rods.push('deep'); draft.fishMarket.bait.shrimp=30;
  }));
  const rod=await page.evaluate(()=>sailQA.Fishing.rodId);
  await page.locator('#fish-method-deep').click();
  assert.deepEqual(await page.evaluate(()=>[sailQA.Fishing.rodId,sailQA.Fishing.sinkerGrams]),['deep',500]);
  assert.equal(await page.locator('#fish-sinker').isVisible(),false);
  await page.locator('#fish-method-bottom').click();
  assert.equal(await page.evaluate(()=>sailQA.Fishing.rodId),rod,'换回沉底钓，手里还是原来的竿');
  await page.locator('#fish-method-deep').click();
  await page.locator('#fish-bait').selectOption('shrimp');
  await page.locator('#fish-kit-done').click();

  const before=await stock(page), fall=await letGo(page);
  assert.equal(await stock(page),before-3,'一串三钩，用三份饵');
  assert.ok(fall.depth>90 && Math.abs(fall.depth-fall.bed)<3,'铅坠放到海山顶：'+JSON.stringify(fall));
  assert.ok(fall.seconds>25 && fall.seconds<60 && fall.running,'重铅沉底要半分多钟，线轴不会自己停');
  assert.ok(fall.sprung>.15,'铅到底时竿梢弹起：'+fall.sprung);
  assert.equal(fall.interest,0,'线还在跑时没有鱼咬钩');
  await page.locator('#fish-action').click();
  assert.equal(await page.evaluate(()=>sailQA.DeepLine.running),false);
  assert.ok(await page.locator('#fish-pump').isVisible());

  let landed;
  for (let trip=0;trip<4 && !landed;trip++) {
    if (trip) { await letGo(page); await page.locator('#fish-action').click(); }
    const wait=await waitForFish(page);
    if (wait.hooked.length) {
      assert.ok(wait.tug>.2,'挂上鱼后竿梢在点');
      assert.doesNotMatch(wait.said,/鱼|钩/,'鱼在不在钩上，只能看竿梢');
    }
    const result=await haul(page);
    console.log(JSON.stringify({trip,wait,result}));
    if (result.phase==='landed') landed=result;
    else await page.evaluate(()=>{ if (sailQA.Fishing.phase!=='ready') sailQA.Fishing.reset(); sailQA.FishingHUD.update(1); });
  }
  assert.ok(landed,'四趟之内应当起上一尾');
  assert.ok(landed.note.deep && landed.note.depth>85 && landed.note.sinkerGrams===500);
  assert.ok(landed.depths.every(range=>range?.[1]>85),'百米以下起上来的都是深水鱼：'+JSON.stringify(landed));
  assert.ok(landed.t>35 && landed.seen>1.5,'起鱼要一阵子，最后十几米看得见鱼浮上来');
  await page.waitForFunction(count=>Object.values(sailQA.Ledger.state.fishMarket.log ?? {}).reduce((n,r)=>n+r.count,0)===count,1+landed.mates);

  // The depth felt by the lead stays on the chart after the voyage is reopened.
  const marks=await page.evaluate(()=>sailQA.DeepSoundings.marks);
  assert.ok(marks.length>=1 && marks[0].depth>90);
  await page.reload();
  await page.waitForFunction(()=>window.sailQA);
  assert.deepEqual(await page.evaluate(()=>sailQA.DeepSoundings.marks),marks);
  assert.deepEqual(errors,[]);
  console.log('深放：绞盘竿解锁、放线到底、竿梢报底、挂钩、起鱼、记录水深并重开保留，均已走通。');
});
