/* Natural free-voyage casts. Same boat, patch, seed, rod and 12 m range; no forced draws or phase jumps. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {launchBrowser}=require('./browser.cjs');
const game=pathToFileURL(process.argv[2] || qaGamePath()).href+'?test&voyage=free&scene=fishing-ledge&seed=8';

async function capture(page,method,stage) {
  const folder=process.env.TROLLING_CAPTURE;
  if (!folder) return;
  await page.evaluate(()=>sailQA.render());
  await page.screenshot({path:path.join(folder,method+'-'+stage+'.jpg'),quality:90});
}
async function step(page,n) {
  return page.evaluate(n=>{
    const {Fishing:f}=sailQA;
    for (let i=0;i<n;i++) sailQA.step(1/60);
    return {phase:f.phase,canLand:f.canLand,helm:f.towingHelm,speed:f.troll?.waterSpeed,
      steering:sailQA.input.steer,raising:sailQA.input.sail,range:f.distance,depth:f.hookDepth};
  },n);
}
async function cast(page,method) {
  const ui=id=>page.locator('#fish-'+id);
  await page.keyboard.press('f');
  await ui('kit').click();
  await ui('method-'+method).click();
  if (method==='troll') {
    assert.equal(await ui('bait').inputValue(),'minnow');
    await ui('method-lure').click();
    assert.equal(await ui('method-troll').getAttribute('aria-pressed'),'false');
    await ui('method-troll').click();
  } else {
    await ui('bait').selectOption('shrimp');
    if (method==='float') await ui('float-depth').selectOption('0.5');
    if (method==='bottom') await ui('sinker').selectOption('45');
  }
  await ui('line-assist').selectOption('on');
  await ui('kit-done').click();
  await ui('range').press('Home');
  for (let m=5;m<12;m++) await ui('range').press('ArrowRight');
  await ui('action').click();
  await page.waitForFunction(()=>!sailQA.Fishing.pendingCast);
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'cast');
}
async function land(page,method) {
  await page.goto(game);
  await ensureUnderway(page);
  const key=page.keyboard,troll=method==='troll';
  const shrimp=()=>page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp);
  const before=await shrimp();
  if (troll) {
    await key.down('w'); await step(page,55); await key.up('w');
  }
  await cast(page,method);
  assert.equal(await shrimp(),before-(troll?0:1));
  let drawn=false,net=false,bit=0;
  for (let t=4;t<=3600;t+=4) {
    const s=await step(page,4);
    if (t===240 || (bit && t===bit+120)) await capture(page,method,s.phase);
    if (troll && s.phase==='retrieve') {
      assert.ok(s.helm && s.range<20);
      if (s.speed>0 && s.depth>.02) drawn=true;
    } else if (s.phase==='bite') {
      assert.ok(!s.helm && !bit);
      bit=t;
      await step(page,16);
      await capture(page,method,'strike');
      await key.down('Space');
    } else if (s.phase==='fight' && s.canLand && !net) {
      await capture(page,method,'net');
      await key.press('n');
      net=true;
    } else if (s.phase==='landed' || s.phase==='lost') break;
  }
  await key.up('Space');
  assert.equal((await step(page,0)).phase,'landed',method);
  assert.ok(bit && net && (!troll || drawn));
  await page.waitForFunction(()=>!sailQA.Fishing.pendingNotes.size);
  const {name,record}=await page.evaluate(()=>{
    const fish=sailQA.Fishing.catchFish.species;
    return {name:fish.name,record:sailQA.Ledger.state.fishMarket.log[fish.id]};
  });
  const note=record.latest;
  assert.equal(record.count,1);
  assert.equal(note.trolling?'troll':note.method,method);
  if (method==='bottom') assert.equal(note.bottomState,'holding');
  if (method==='float') assert.equal(note.depth,.5);
  console.log(method,name,bit+' ticks',note.depth+' m',note.weight.toFixed(4)+' kg');
  return name;
}

async function release(page) {
  await page.goto(game);
  await ensureUnderway(page);
  await cast(page,'troll');
  const key=page.keyboard;
  assert.equal((await step(page,120)).phase,'retrieve');
  // Equivalent longitude on the other copy of the world must stay a short line.
  await page.evaluate(()=>{sailQA.Fishing.target.x+=sailQA.Globe.width;});
  await key.down('a'); await key.down('w');
  const live=await step(page,12);
  assert.ok(live.helm && live.steering>0 && live.raising>0 && live.range<20);
  await key.press('f');
  await key.down('a'); // repeated keydown from the held tow must not turn the ship
  const ended=await step(page,2);
  assert.equal(ended.phase,'off');
  assert.ok(!ended.helm && !ended.steering && !ended.raising);
  await key.up('a'); await key.up('w'); await key.down('a');
  assert.ok((await step(page,2)).steering>0);
  await key.up('a');
}

(async()=>{
  const {trollMotion}=await import('../src/fishing/trolling-minnow.js');
  for (const [speed,abaft,range] of [[0,2,15],[-1,2,15],[1,-2,15],[1,2,11],[3,2,15]])
    assert.equal(trollMotion(1/60,speed,abaft,range,12).drive,0);
  assert.equal(trollMotion(1/60,3,2,15,12).travel,.05);
  const browser=await launchBrowser(),errors=[],caught=new Set();
  try {
    for (const method of ['float','bottom','troll','cancel']) {
      const page=await browser.newPage({viewport:{width:1280,height:720}});
      page.on('pageerror',e=>errors.push(e.message));
      try {
        if (method==='cancel') await release(page);
        else caught.add(await land(page,method));
      } finally { await page.close(); }
    }
    assert.equal(caught.size,3);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
