// Charge, cancel and release through the player's keyboard, touchscreen and button.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');

const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;
async function enter(page) {
  await page.goto(game+'?test&scene=flying-fish');
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').click();
  await page.evaluate(()=>sailQA.Ledger.ready);
}
const advance=(page,seconds)=>page.evaluate(t=>sailQA.warm(t),seconds);
async function finishCast(page) {
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
  return page.evaluate(()=>{
    const release=sailQA.Fishing.backTime+sailQA.Fishing.strokeTime;
    let steps=0;
    while (sailQA.Fishing.phase==='cast' && steps<180) {
      sailQA.step(1/60); steps++;
      if (sailQA.Fishing.age<release && sailQA.Fishing.phase==='cast' && sailQA.Fishing.flight!==0) throw Error('前送完成前鱼线已放出');
    }
    return {range:sailQA.Fishing.throwRange,seconds:sailQA.Fishing.flightTime,phase:sailQA.Fishing.phase,
      elapsed:steps/60,keyUpLoad:sailQA.Fishing.castStartLoad,autoBack:sailQA.Fishing.backTime,
      error:Math.hypot(sailQA.Fishing.target.x-sailQA.Fishing.castTo.x,sailQA.Fishing.target.z-sailQA.Fishing.castTo.z)};
  });
}
async function checkRodAction(page) {
  await enter(page);
  await page.locator('#fish-kit').click(); await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption('spoon'); await page.locator('#fish-kit-done').click();
  await page.evaluate(()=>{
    Math.random=sailQA.mulberry32(24); sailQA.Weather.paused=true; sailQA.Weather.hour=12; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
    sailQA.Fishing.findSchool(); sailQA.warm(.8);
  });
  const pose=(dt=0)=>page.evaluate(dt=>{
    if (dt) sailQA.step(dt);
    sailQA.render();
    // The CPU-side block still holds the last line the tackle drew; a submerged leader has its own draw call below the rod tip.
    const {block,at}=sailQA.PR.tackle.u.uLineB[0];
    return {tip:Array.from(sailQA.FishingRodMotion.pose().tip),hook:Array.from(block.f32.subarray(at,at+3))};
  },dt);
  const span=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const rest=await pose();
  await page.keyboard.down('Space');
  assert.deepEqual(await pose(),rest,'仅重绘备竿不能推进竿尖或钩饵');
  await advance(page,.70);
  const back=await pose();
  assert.ok(span(rest.tip,back.tip)>.40,'后摆时能看到竿尖离开原位');
  await page.keyboard.up('Space');
  const released=await pose();
  assert.ok(span(back.hook,released.hook)<.01,'松键这一瞬，饵仍悬在原竿尖下');
  const forward=await pose(1/24);
  assert.ok(span(released.hook,forward.hook)<.25,'前送第一帧的钩饵随竿移动');
  assert.deepEqual(await pose(),forward,'重复绘制同一模拟帧不能改变线的两端');
  await finishCast(page);
  // The strike threshold is rolled per cast. Keep it at its floor so the strike
  // below does not depend on where the draw lands or on earlier casts on this page.
  await page.evaluate(()=>{sailQA.Fishing.threshold=2.8;});
  await page.keyboard.down('Space');
  const winding=await page.evaluate(()=>{
    const motion=sailQA.FishingRodMotion, start=motion.crank, startSpool=motion.spool;
    let wound=0,tipAction=0;
    for(let i=0;i<30;i++){
      sailQA.step(1/60);
      wound+=sailQA.Fishing.windRate/60;
      tipAction=Math.max(tipAction,Math.abs(motion.bend.x+.065));
    }
    return {wound,tipAction,handleError:sailQA.angWrap(motion.crank-start-wound*sailQA.TAU*motion.handleTurnsPerMetre),
      spoolTravel:motion.spool-startSpool};
  });
  assert.ok(winding.wound>.1 && winding.tipAction>.025,'亮片开始游动时竿梢承受水阻');
  assert.ok(Math.abs(winding.handleError)<.0001 && winding.spoolTravel===0,'曲柄随收进的实际线长转，泄力线杯保持不动');
  await page.evaluate(()=>{
    for (let i=0;i<900 && sailQA.Fishing.phase==='retrieve';i++) sailQA.step(1/60);
  });
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'bite',JSON.stringify(await page.evaluate(()=>{
    const f=sailQA.Fishing;
    return {message:f.message,distance:f.distance,interest:f.interest,threshold:f.threshold,pressure:f.school?.pressure};
  })));
  const bite=await pose();
  await page.keyboard.up('Space');
  const struck=await pose();
  assert.ok(span(bite.tip,struck.tip)<.005 && span(bite.hook,struck.hook)<.01,'刺中时鱼嘴和竿尖均留在原位');
  const next=await pose(1/24);
  assert.ok(span(struck.tip,next.tip)<.20,'刺鱼由手腕带起，竿尖不能在第一帧跳走');
}

// Use the same local shoal on each visit. Select a reachable mark with the
// ordinary aiming increments, then hit it through the game's actual controls.
async function schoolEntry(page,edge) {
  await enter(page);
  await page.locator('#fish-kit').click();
  await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption('jig');
  await page.locator('#fish-kit-done').click();
  const plan=await page.evaluate(edge=>{
    sailQA.Weather.paused=true; sailQA.Weather.hour=12; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
    Math.random=sailQA.mulberry32(41);
    sailQA.Fishing.findSchool(); sailQA.warm(.15);
    const school=sailQA.Fishing.shoals[0], origin=sailQA.FishingStation.origin, heading=sailQA.FishingStation.bearing;
    let best=null;
    for(let steps=-7;steps<=7;steps++) for(let range=5;range<=sailQA.Fishing.rod.range;range++) {
      const p=sailQA.Fishing.castPoint(origin,heading-steps*Math.PI/24,range);
      const fraction=Math.hypot(p.x-school.x,p.z-school.z)/school.radius;
      const score=Math.abs(fraction-(edge?1.45:0));
      if ((!best || score<best.score) && sailQA.Fishing.closestSchool(p.x,p.z)===school && sailQA.Fishing.overWater(p)) best={steps,range,score};
    }
    return best;
  },edge);
  assert.ok(plan && plan.score<.30, '测试鱼群在竿的射程内');
  for(let i=0;i<Math.abs(plan.steps);i++) await page.keyboard.press(plan.steps>0?'ArrowRight':'ArrowLeft');
  const slider=page.locator('#fish-range');
  await slider.press('Home');
  for(let r=5;r<plan.range;r++) await slider.press('ArrowRight');
  await page.locator('#fish-action').focus(); await page.keyboard.press('Space');
  await finishCast(page);
  const sample=()=>page.evaluate(()=>{
    const s=sailQA.Fishing.shoals[0], delta=Math.hypot(s.x-sailQA.Fishing.target.x,s.z-sailQA.Fishing.target.z);
    return {schoolId:s.schoolId,pressure:s.pressure,alarm:s.alarm || 0,delta};
  });
  const landed=await sample(); await advance(page,2); const startled=await sample();
  await advance(page,12); const settled=await sample();
  return {landed,startled,settled};
}

async function main() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await enter(page);
    const results=[];
    for (const hold of [0,.36,.71,1.4]) {
      const stock=await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp);
      await page.keyboard.down('Space');
      if (hold) await advance(page,hold);
      const aim=await page.evaluate(()=>({phase:sailQA.Fishing.phase,range:sailQA.Fishing.plannedRange,load:sailQA.Fishing.castLoad,
        stock:sailQA.Ledger.state.fishMarket.bait.shrimp,deposit:!!sailQA.Fishing.pendingCast}));
      assert.deepEqual([aim.phase,aim.stock,aim.deposit],['ready',stock,false],'后摆阶段可以放弃，不会扣饵');
      if (hold) assert.ok(aim.load>0);
      await page.keyboard.up('Space');
      const drop=await finishCast(page);
      assert.equal(drop.phase,'wait');
      assert.ok(Math.abs(drop.range-aim.range)<.001 && drop.error<.001,'所见距离就是入水距离');
      assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp),stock-1);
      assert.equal(!!drop.autoBack,hold===0);
      results.push(drop);
      await page.keyboard.press('f'); await page.keyboard.press('f');
    }
    const [tap,short,half,full]=results;
    assert.ok(short.range<6.5 && half.range>8 && half.range<12 && Math.abs(full.range-tap.range)<.01,JSON.stringify(results));
    assert.ok(tap.range>14.9 && short.seconds<half.seconds && half.seconds<full.seconds);
    const wind={};
    for(const [trial,bait,side] of [['left','popper',1],['iron','jig',1],['right','popper',-1]]) {
      await page.locator('#fish-kit').click();
      await page.locator('#fish-method-lure').click(); await page.locator('#fish-bait').selectOption(bait);
      await page.locator('#fish-kit-done').click();
      const aim=await page.evaluate(direction=>{
        sailQA.Weather.cur.wind=16;
        sailQA.Waves.windAng=sailQA.FishingStation.bearing+direction*Math.PI/2;
        return {...sailQA.Fishing.castPoint(),bearing:sailQA.FishingStation.bearing};
      },side);
      await page.keyboard.press('Space');
      assert.equal((await finishCast(page)).phase,'retrieve');
      wind[trial]=await page.evaluate(aim=>{
        const {x,z}=sailQA.Fishing.target, a=aim.bearing;
        if(Math.hypot(x-aim.x,z-aim.z)>.001) throw Error('风偏预计落点与实际入水位置不符');
        return (x-sailQA.Fishing.castFrom.x)*Math.cos(a)-(z-sailQA.Fishing.castFrom.z)*Math.sin(a);
      },aim);
      await page.keyboard.press('f'); await page.keyboard.press('f');
    }
    assert.ok(wind.left>1 && wind.iron>0 && wind.iron<wind.left/2 && wind.right< -1,JSON.stringify(wind));
    await page.keyboard.down('Space'); await advance(page,.67);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur'))); await page.keyboard.up('Space');
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase==='ready' && !sailQA.Fishing.held && !sailQA.Fishing.pendingCast),true);

    const mobile=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    mobile.on('pageerror',e=>errors.push(e.message)); await enter(mobile);
    const cdp=await mobile.context().newCDPSession(mobile), action=mobile.locator('#fish-action');
    const current=()=>mobile.evaluate(()=>sailQA.Ledger.state.fishMarket.bait.shrimp);
    const stock=await current();
    for(const ending of ['touchCancel','touchEnd']) {
      const b=await action.boundingBox(),point={x:b.x+b.width/2,y:b.y+b.height/2};
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      await advance(mobile,.71);
      assert.equal(await mobile.locator('#fish-verb').innerText(),'松手抛竿');
      await cdp.send('Input.dispatchTouchEvent',{type:ending,touchPoints:[]});
      if(ending==='touchCancel') {
        assert.equal(await mobile.evaluate(()=>sailQA.Fishing.phase==='ready' && !sailQA.Fishing.held && !sailQA.Fishing.pendingCast),true);
        assert.equal(await current(),stock);
      } else {
        const cast=await finishCast(mobile);
        assert.ok(Math.abs(cast.range-half.range)<.35 && await current()===stock-1);
      }
    }
    await mobile.keyboard.press('f'); await mobile.keyboard.press('f');
    await action.press('Enter');
    const enterCast=await finishCast(mobile);
    assert.equal(Math.round(enterCast.range),15,'单次激活按预设抛距');
    // School pressure survives a reload. Compare the same shoal in two untouched saves.
    async function freshCast(edge) {
      const trial=await browser.newPage();
      trial.on('pageerror',e=>errors.push(e.message));
      try { return await schoolEntry(trial,edge); }
      finally { await trial.close(); }
    }
    const centre=await freshCast(false), edge=await freshCast(true);
    assert.ok(centre.landed.schoolId);
    assert.equal(edge.landed.schoolId,centre.landed.schoolId);
    assert.ok(centre.startled.alarm>.40 && centre.startled.delta>centre.landed.delta+1,
      '重饵投进鱼群中心后小鱼散开，原钓点离鱼群变远');
    assert.ok(centre.landed.pressure>.1 && edge.landed.pressure===0 && edge.startled.alarm===0,
      '落在同一群外缘可以从开水收进鱼群');
    assert.ok(centre.settled.alarm===0,'惊群后会重新聚拢');
    await checkRodAction(page);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({metres:results.map(r=>+r.range.toFixed(2)),flight:results.map(r=>+r.seconds.toFixed(2)),
      windMetres:wind,shoalMetres:[centre.landed.delta,centre.startled.delta],touch:'取消保饵、松手单次出手、Enter 点投通过'}));
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1});
