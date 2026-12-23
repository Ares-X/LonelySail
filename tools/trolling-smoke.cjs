/* Natural free-voyage casts. Same boat, patch, seed, rod and 12 m range; no forced draws or phase jumps. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {qaGameURL}=require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {launchBrowser}=require('./browser.cjs');
const game=qaGameURL(process.argv[2])+'?test&voyage=free&scene=fishing-ledge&seed=8';

// Set TROLLING_CAPTURE to save a JPEG sequence per method at 15 fps.
function recorder(page,method) {
  const dir=path.join(process.env.TROLLING_CAPTURE,method);
  fs.mkdirSync(dir,{recursive:true});
  let index=0;
  return async (hold=1)=>{
    await page.evaluate(()=>sailQA.render());
    const frame=await page.screenshot({type:'jpeg',quality:89});
    for (let i=0;i<hold;i++) fs.writeFileSync(path.join(dir,String(index++).padStart(5,'0')+'.jpg'),frame);
  };
}
async function step(page,n) {
  return page.evaluate(n=>{
    const {Fishing:f}=sailQA;
    for (let i=0;i<n;i++) sailQA.step(1/60);
    return {phase:f.phase,landingCue:f.landingCue,helm:f.towingHelm,speed:f.troll?.waterSpeed,
      steering:sailQA.input.steer,raising:sailQA.input.sail,range:f.distance,depth:f.hookDepth};
  },n);
}
async function cast(page,method,frame) {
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
  await frame?.(22);
  await ui('kit-done').click();
  await ui('range').press('Home');
  for (let m=5;m<12;m++) await ui('range').press('ArrowRight');
  await frame?.(9);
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
  const frame=process.env.TROLLING_CAPTURE && recorder(page,method);
  const advance=async n=>{
    let state;
    for (let i=0;i<n;i+=4) {
      state=await step(page,Math.min(n-i,4));
      await frame?.();
    }
    return state;
  };
  if (troll) {
    await key.down('w'); await advance(55); await key.up('w');
  }
  await cast(page,method,frame);
  assert.equal(await shrimp(),before-(troll?0:1));
  let drawn=false,net=false,bit=0;
  for (let t=4;t<=3600;t+=4) {
    const s=await advance(4);
    if (troll && s.phase==='retrieve') {
      assert.ok(s.helm && s.range<20);
      if (!drawn && s.speed>0 && s.depth>.02) {
        assert.match(await page.locator('#fish-rig').textContent(),/船首 \d{3}° · .*\d+\.\d 节 · 帆 \d+%/);
        // Sample the same wake with slack, then taut line, without disturbing the live cast.
        const pauses=await page.evaluate(()=>{
          const f=sailQA.Fishing, {scope}=f.troll;
          const line={target:f.target,troll:{scope},pauseAge:2};
          const sample=range=>{ f.trollStep.call(line,1/60,range); return line.pauseAge; };
          return [sample(scope),sample(scope+.01)];
        });
        assert.deepEqual(pauses,[2,0],'米诺恢复游动后，下一次短暂停游不能沿用之前的停顿');
        drawn=true;
      }
    } else if (s.phase==='bite') {
      assert.equal(s.helm,troll);
      if (troll) {
        assert.match(await page.locator('#fish-rig').innerText(),/船首/);
        await key.down('a');
      }
      assert.ok(!bit);
      bit=t;
      await advance(16);
      await key.down('Space');
      if (troll) {
        const hooked=await step(page,1);
        assert.ok(!hooked.helm && !hooked.steering);
        await key.up('a');
      }
    } else if (s.phase==='fight' && s.landingCue) {
      // Scoop when the flank shows, and again if the fish slips past the hoop.
      await key.press('n');
      net=true;
    } else if (s.phase==='landed' || s.phase==='lost') break;
  }
  await key.up('Space');
  assert.equal((await step(page,0)).phase,'landed',method);
  assert.ok(bit && net && (!troll || drawn));
  await page.waitForFunction(()=>!sailQA.Fishing.pendingNotes.size);
  if (frame) await advance(120);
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
  // Isolate held keys from the automatic course correction after release.
  await page.evaluate(()=>{sailQA.HelmAssist.hold=false;});
  await cast(page,'troll');
  const key=page.keyboard;
  assert.equal((await step(page,120)).phase,'retrieve');
  // Equivalent longitude on the other copy of the world must stay a short line.
  // Displace the bait across the wake. A sideways pull must take up
  // slack without paying out more line or moving the spool.
  const scope=await page.evaluate(()=>{
    const {Fishing:f,Boat,Globe}=sailQA;
    const [fx,fz]=Boat.fwd();
    f.target.x+=Globe.width+fz*7;
    f.target.z-=fx*7;
    return f.troll.scope;
  });
  await key.down('a'); await key.down('w');
  const live=await step(page,12);
  assert.ok(live.helm && live.steering>0 && live.raising>0 && live.range<20);
  assert.ok(live.range<=scope+1e-6,'转弯和横漂不能凭空从锁住的线轮放线');
  await key.press('f');
  await key.down('a'); // repeated keydown from the held tow must not turn the ship
  const ended=await step(page,2);
  assert.equal(ended.phase,'off');
  assert.ok(!ended.helm && !ended.steering && !ended.raising,JSON.stringify(ended));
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
