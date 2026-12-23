/* A real cast through the final run, a missed landing and a second opportunity. */
'use strict';
const assert = require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const {rig} = require('./big-water-smoke.cjs');

async function seek(page, until, seconds=140) {
  return page.evaluate(({until, seconds}) => {
    const f=sailQA.Fishing, dt=1/30;
    const trace=window.railTrace ??= {stages:[],runCount:0,runRange:0,runPayout:0,runPull:0,turnRoll:0};
    const key=(code,key,pressed)=>window.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code,key,bubbles:true,cancelable:true}));
    const reached=()=>{
      if (until==='open') return f.canLand;
      if (until==='closed') return !f.canLand;
      if (until==='missed') return f.rail?.missed;
      if (until==='landed') return f.phase==='landed';
      return f.rail?.stage===until;
    };
    for (let i=0;i<=Math.ceil(seconds/dt);i++) {
      const stage=f.rail?.stage;
      if (stage && stage!==trace.stages.at(-1)) {
        trace.stages.push(stage);
        if (stage==='run') {
          trace.runCount++; trace.startRange=f.distance;
          key('Space',' ',false); key('ArrowLeft','ArrowLeft',true); key('ArrowLeft','ArrowLeft',false);
        }
      }
      if (stage==='turn') trace.turnRoll=Math.max(trace.turnRoll,Math.abs(f.rail.roll));
      if (stage==='run') {
        trace.runRange=Math.max(trace.runRange,f.distance-trace.startRange);
        trace.runPull=Math.max(trace.runPull,f.linePull);
        trace.runPayout=Math.max(trace.runPayout,f.payoutRate);
      }
      if (reached()) return {...trace,phase:f.phase,depth:f.fishDepth,frame:i,canLand:f.canLand};
      if (f.phase!=='fight') break;
      if (stage!=='run') {
        if(f.held && f.tension>.72) key('Space',' ',false);
        else if (!f.held && f.tension<.46) key('Space',' ',true);
      }
      const reaching=Number.isFinite(f.rail?.netAge);
      sailQA.step(dt);
      if (reaching && Number.isFinite(f.rail?.netAge) && f.windRate>.001)
        throw Error('持网扫过鱼头时摇柄仍在卷线');
    }
    throw Error('没有到达 '+until+' '+JSON.stringify({phase:f.phase,message:f.message,rail:f.rail,
      distance:f.distance,stamina:f.stamina,depth:f.fishDepth,tension:f.tension,trace}));
  },{until,seconds});
}

async function count(page,id) {
  return page.evaluate(id=>({guide:sailQA.Fishing.records[id]?.count||0,hold:sailQA.Ledger.state.fishMarket.hold[id]?.count||0}),id);
}

runBrowserSmoke(async browser=>{
    const errors=[],page=await browser.newPage({viewport:{width:1000,height:710}});
    page.on('pageerror',e=>errors.push(e.message));
    const giant=await rig(page,'sloop','giant'), before=await count(page,giant.name);
    await page.keyboard.press('n');
    assert.ok(await page.evaluate(()=>sailQA.Fishing.phase==='fight' && !sailQA.Fishing.rail),'远处按抄网不会收鱼');
    await seek(page,'turn');
    await page.keyboard.down('n');
    const early=await seek(page,'missed',1);
    assert.ok(!early.canLand); assert.deepEqual(await count(page,giant.name),before,'近舷太早伸手不会结算');
    await seek(page,'run',4);
    const first=await seek(page,'open');
    // A fish with strength left may bolt from the hull more than once before it settles.
    assert.ok(first.runCount>=1 && first.turnRoll>.1 && first.runRange>.2 &&
      first.runPayout>.1 && first.runPull>.015,JSON.stringify(first));
    await page.keyboard.down('n'); // Native key repeat cannot turn a missed sweep into a catch.
    await seek(page,'closed',8);
    await page.keyboard.up('n');
    assert.deepEqual(await count(page,giant.name),before,'错过机会时仍由线牵住鱼');
    const second=await seek(page,'open',25);
    assert.equal(second.runCount,first.runCount,'错过窗口不让大鱼重放最后一次冲刺');
    await page.keyboard.press('n');
    assert.deepEqual(await count(page,giant.name),before,'刚伸手时未登记');
    await seek(page,'scoop',2);
    await page.keyboard.press('n');
    const ended=await seek(page,'landed',2);
    assert.deepEqual(await count(page,giant.name),{guide:before.guide+1,hold:before.hold},'巨鱼只在水里完成称量');
    const markings=await page.evaluate(()=>{
      sailQA.render();
      const seed=sailQA.Fishing.catchFish.visualSeed, {block,at,layout}=sailQA.PR.tackle.u.uMarking[0];
      return {seed,expected:Array.from(new Float32Array(sailQA.FishingVisual.skinMarking(seed))),
        actual:Array.from(block.f32.subarray(at,at+layout.count))};
    });
    assert.ok(Number.isInteger(markings.seed));
    assert.deepEqual(markings.actual,markings.expected,'船舷称量时，鱼皮着色器使用这尾鱼的纹样');
    await page.locator('#fish-release').click(); await page.keyboard.press('n');
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
    const released=await page.evaluate(()=>{
      sailQA.render();
      const fish=sailQA.FishingVisual.freeSwimmer(), {block,at,layout}=sailQA.PR.tackle.u.uMarking[0];
      return {seed:fish?.visualSeed,actual:Array.from(block.f32.subarray(at,at+layout.count))};
    });
    assert.equal(released.seed,markings.seed);
    assert.deepEqual(released.actual,markings.actual,'游离船舷的鱼仍显示同一组花纹');
    assert.deepEqual(await count(page,giant.name),{guide:before.guide+1,hold:before.hold},'放流与重复按键不重复结算');
    await page.waitForFunction(()=>sailQA.Ledger.state.logbook.voyages.some(v=>v.events.some(e=>e.label.startsWith('放流'))));
    const release=await page.evaluate(()=>sailQA.Ledger.state.logbook.voyages.flatMap(v=>v.events).filter(e=>e.id.startsWith('fish:')));
    assert.equal(release.length,1,'舷边测量和实际放流只生成一条放流日志');
    assert.match(release[0].label,/^放流/);

    const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    phone.on('pageerror',e=>errors.push(e.message));
    const small=await rig(phone,'sloop','small'), old=await count(phone,small.name);
    await seek(phone,'open');
    await phone.locator('#fish-land').tap();
    const net=await seek(phone,'landed',3);
    assert.equal(net.runCount,0);
    await phone.waitForFunction(({id,n})=>sailQA.Ledger.state.fishMarket.hold[id]?.count===n,{id:small.name,n:old.hold+1});
    assert.deepEqual(await count(phone,small.name),{guide:old.guide+1,hold:old.hold+1});
    // Leave in mid-scoop, before the fish is secured. A fresh rig must not settle it later.
    const next=await rig(phone,'sloop','small'), existing=await count(phone,next.name);
    await seek(phone,'open'); await phone.locator('#fish-land').tap();
    await seek(phone,'scoop',2);
    await phone.keyboard.press('Escape'); await phone.locator('#fish-open').tap();
    await phone.evaluate(()=>sailQA.warm(2));
    assert.deepEqual(await count(phone,next.name),existing);
    assert.ok(await phone.evaluate(()=>sailQA.Fishing.phase==='ready' && sailQA.Fishing.rail===null && !sailQA.Fishing.canLand));
    assert.equal(await phone.locator('#fish-land').isVisible(),false);

    // A small tired fish off the far gunwale swims round an end of the hull instead of hanging behind it.
    await rig(phone,'sloop','small');
    await phone.evaluate(()=>{
      const {Fishing:f,FishingStation:station,Boat,Waves,M4}=sailQA, side=M4.xform(Boat.model,[-1.6,0,-1.4]);
      f.rail=null; f.stamina=.2; f.target={x:side[0]+Waves.originX,z:side[2]+Waves.originZ};
      const dx=f.target.x-station.origin.x, dz=f.target.z-station.origin.z;
      f.angle=Math.atan2(dx,dz); f.distance=Math.hypot(dx,dz); f.lineOut=f.distance+.3;
      if (!f.behindHull) throw Error('鱼应在船的另一侧');
    });
    await seek(phone,'open',25);
    assert.equal(await phone.evaluate(()=>sailQA.runtimeHalted),false); assert.deepEqual(errors,[]);
    console.log(JSON.stringify({giant:giant.kg,small:small.kg,stages:ended.stages,runRange:first.runRange,
      payout:first.runPayout,pull:first.runPull,roll:first.turnRoll,smallStages:net.stages}));
});
