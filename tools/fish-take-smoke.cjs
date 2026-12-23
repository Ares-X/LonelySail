/* Exercise real casts, presentations and strikes. Fix only the draw inside an eligible fish's interval. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));

async function contact(page,scene,id,bait,nextFish,floatWeight,free=false) {
  await page.goto(game.href+'?test&scene='+scene+'&seed=31'+(free?'&voyage=free':''));
  await waitForVoyageFrame(page);
  // Each species/presentation case starts on an unworked patch. Miss and
  // recapture steps inside a case retain pressure from their own cast.
  await page.evaluate(()=>{
    if (typeof sailQA.FishingEcology!=='undefined') localStorage.removeItem(sailQA.FishingEcology.storageKey);
  });
  await page.locator('#fish-open').click();
  const lure=await page.evaluate(id=>sailQA.Fishing.baits.find(b=>b.id===id).method==='lure',bait);
  await page.locator('#fish-kit').click();
  if (lure) await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption(bait);
  if (floatWeight) await page.locator('#fish-float-weight').selectOption(floatWeight);
  await page.locator('#fish-kit-done').click();
  await page.evaluate(targets=>{
    sailQA.Weather.paused=true; sailQA.Weather.hour=12.3; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
    // She still carries way when the rod comes out. A cast from a running boat drags the bait off.
    sailQA.warm(8);
    sailQA.Fishing.findSchool();
    const begin=sailQA.Fishing.beginBite;
    sailQA.Fishing.beginBite=function(){
      const id=targets.shift();
      const pick=sailQA.pickFeedingFish;
      sailQA.pickFeedingFish=(weight,random,pool)=>{
        const scores=pool.map(weight),i=pool.findIndex(f=>f.id===id);
        if (i<0 || scores[i]<=0) throw Error(id+' 未进入实际候选池');
        const quantile=(scores.slice(0,i).reduce((a,b)=>a+b,0)+scores[i]/2)/scores.reduce((a,b)=>a+b,0);
        return pick(weight,()=>quantile,pool);
      };
      try { return begin.call(this); }
      finally {
        sailQA.pickFeedingFish=pick;
        if (!targets.length) sailQA.Fishing.beginBite=begin;
      }
    };
  },nextFish?[id,nextFish]:[id]);
  await page.locator('#fish-action').click();
  const landedPhase=lure?'retrieve':'wait';
  // A real-bait cast starts before its IndexedDB debit finishes. Let the
  // transaction settle before stepping synchronously; it cannot complete in that loop.
  await page.waitForFunction(expected=>{
    const {phase,pendingCast}=sailQA.Fishing;
    return !pendingCast && (phase==='cast' || phase===expected);
  },landedPhase);
  const phase=await page.evaluate(()=>{
    for (let i=0;i<150 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
    return sailQA.Fishing.phase;
  });
  assert.equal(phase,landedPhase);
  if (lure) {
    // Keep enough line out for both fish to follow and reach the lure.
    if (nextFish) await page.keyboard.press('ArrowLeft');
    await page.keyboard.down('Space');
  }
  const cue=await page.evaluate(()=>{
    for (let i=0;i<1050 && !sailQA.Fishing.takeCue() && ['retrieve','wait'].includes(sailQA.Fishing.phase);i++) sailQA.step(1/30);
    return sailQA.Fishing.takeCue();
  });
  assert.ok(cue && !cue.ready,id+' 没有出现试饵信号');
  return cue;
}

const sample=page=>page.evaluate(()=>{
  const frames=[];
  for (let i=0;i<100 && sailQA.Fishing.takeCue() && !sailQA.Fishing.takeCue().ready;i++) {
    const rod=sailQA.FishingRodMotion;
    frames.push({...sailQA.Fishing.takeCue(),heave:rod.floatHeave,lean:rod.floatLean,slip:rod.rigSide});
    sailQA.step(1/30);
  }
  const {catchFish,heavyFloat,biteWindow:window}=sailQA.Fishing;
  return {frames,cue:sailQA.Fishing.takeCue(),id:catchFish?.species.id,
    length:catchFish?.length,weight:catchFish?.weight,heavyFloat,window};
});

function checkHeavyFloat(standard,heavy) {
  assert.deepEqual([standard.heavyFloat,heavy.heavyFloat],[false,true],'两档必须由原钓具选择生效');
  assert.ok(standard.id==='scad' && standard.weight>0 && standard.weight<1.4);
  assert.deepEqual([heavy.id,heavy.length,heavy.weight],[standard.id,standard.length,standard.weight]);
  const take=frames=>frames.map(({strength,side,ready,slip})=>[strength,side,ready,slip]);
  assert.deepEqual(take(heavy.frames),take(standard.frames),'重漂不应改变试饵或钓线横移');
  assert.deepEqual(heavy.cue,standard.cue);
  assert.ok(heavy.cue?.ready && heavy.window===standard.window,'两档同一步真实吞饵，扬竿窗口不变');

  const dip=arm=>-Math.min(...arm.frames.map(frame=>frame.heave));
  const lean=arm=>Math.max(...arm.frames.map(frame=>Math.abs(frame.lean)));
  const ramps=[{standard:dip(standard),heavy:dip(heavy)},{standard:lean(standard),heavy:lean(heavy)}];
  assert.ok(ramps.every(({standard,heavy})=>standard>.04 && heavy>0 && heavy<.94*standard),
    '重漂应减弱真实小鱼的点沉与倾摆，但不能压成静止：'+JSON.stringify(ramps));
  return ramps;
}

async function heavyFloatPair(browser) {
  const arms=[];
  for (const weight of ['standard','heavy']) {
    const page=await browser.newPage({viewport:{width:800,height:600}}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    try {
      await contact(page,'fishing-ledge','scad','shrimp',null,weight);
      arms.push(await sample(page));
      assert.deepEqual(errors,[]);
    } finally { await page.close(); }
  }
  return checkHeavyFloat(...arms);
}

runBrowserSmoke(async browser=>{
    const results={heavyFloat:await heavyFloatPair(browser)};
    const page=await browser.newPage({viewport:{width:800,height:600}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(game.href+'?test&voyage=free&seed=1');
    await waitForVoyageFrame(page);
    await page.locator('#fish-open').click();
    await page.evaluate(()=>sailQA.Ledger.ready);
    const language=await page.locator('html').getAttribute('data-game-language');
    assert.ok(language==='en' || language==='zh');
    const stolenMessage=language==='zh'?'鱼叼走了饵，钩上空了。重新抛竿。':'The fish took your bait. Cast again.';
    const beforeCast=await page.evaluate(()=>({coins:sailQA.Ledger.state.coins,
      bait:sailQA.Ledger.state.fishMarket.bait[sailQA.Fishing.baitId]}));
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
    const retry=await page.evaluate(()=>{
      const f=sailQA.Fishing;
      for(let i=0;i<1800 && !f.take;i++) sailQA.step(1/30);
      const first=f.take, stock=sailQA.Ledger.state.fishMarket.bait[f.baitId];
      f.actionDown(); f.actionUp(true);
      const pause=f.phase==='wait' && f.rigBait==='baited' && !f.takeCue() && !f.catchFish;
      for(let i=0;i<300 && f.phase==='wait';i++) sailQA.step(1/30);
      const returned=f.phase==='bite' && f.rigBait==='baited' && f.take===first && f.biteWindow>first.window;
      sailQA.warm(f.biteWindow+1);
      sailQA.warm(.3);
      const state=sailQA.Ledger.state;
      return {pause,returned,phase:f.phase,sameStock:stock===state.fishMarket.bait[f.baitId],catchCount:Object.keys(f.records).length,
        stock,coins:state.coins,rig:f.rigBait,noFish:!f.take && !f.catchFish,message:f.message};
    });
    assert.deepEqual(retry,{pause:true,returned:true,phase:'lost',sameStock:true,catchCount:0,
      stock:beforeCast.bait-1,coins:beforeCast.coins,rig:'stolen',noFish:true,message:stolenMessage});
    // In an eligible feeding pool, draw one filefish. Only the second, loaded peck
    // can loosen the shrimp; once the fish returns no second lift is involved.
    await contact(page,'rose-swell','filefish','shrimp',null,null,true);
    const stripped=await page.evaluate(()=>{
      const f=sailQA.Fishing, stock=()=>JSON.stringify([sailQA.Ledger.state.fishMarket,
        sailQA.Ledger.state.coins,f.records,sailQA.Ledger.state.story.facts]);
      const before=stock(), fish=f.take;
      for(let i=0;i<360 && f.phase==='wait' && !f.takeCue()?.peckGrip;i++) sailQA.step(1/120);
      if(!f.takeCue()?.peckGrip || f.phase!=='wait') throw Error('no loaded filefish peck');
      f.actionDown(); f.actionUp(true);
      const kept=f.take===fish && f.rigBait==='baited' && !f.catchFish;
      for(let i=0;i<720 && f.phase==='wait';i++) sailQA.step(1/120);
      return [kept,f.phase,f.rigBait,!!f.catchFish,f.tryLand(),stock()===before];
    });
    assert.deepEqual(stripped,[true,'lost','stolen',false,false,true],
      '同一尾马面鲀再次衔住松饵才空钩，不重复扣饵，也不入账');
    // Replay the return at a dry shelf and a submerged rock. Keep the cast's
    // centre wet: only the sideways hook has crossed the real feeding boundary.
    for (const bed of [.04,-.15]) {
      await contact(page,'rose-swell','filefish','shrimp',null,null,true);
      await page.evaluate(()=>{
        const f=sailQA.Fishing;
        for(let i=0;i<360 && !f.takeCue()?.peckGrip;i++) sailQA.step(1/120);
        if(!f.takeCue()?.peckGrip) throw Error('no loaded filefish peck');
      });
      await page.keyboard.press('Space');
      const boundary=await page.evaluate(bed=>{
        const {Fishing:f,FishingRodMotion:rod,Islands}=sailQA;
        const heightAt=Islands.heightAt, point=rod.waterPoint(), stock=f.rigBait;
        // A terrain fixture at the drawn hook, not a replacement bite result.
        Islands.heightAt=(x,z)=>Math.hypot(x-point[0],z-point[2])<2 ? point[1]+bed : heightAt.call(Islands,x,z);
        try {
          for(let i=0;i<720 && f.phase==='wait' && f.take;i++) f.advanceFeed(1/120);
          return {phase:f.phase,bait:f.rigBait,take:!!f.take,fish:!!f.catchFish,stock};
        } finally { Islands.heightAt=heightAt; }
      },bed);
      assert.deepEqual(boundary,{phase:'wait',bait:'baited',take:false,fish:false,stock:'baited'});
      const rewetted=await page.evaluate(()=>{
        const f=sailQA.Fishing;
        for(let i=0;i<2400 && f.phase==='wait';i++) sailQA.step(1/120);
        return [f.phase,f.rigBait,f.catchFish?.species.id];
      });
      assert.ok(rewetted[0]==='bite' && rewetted[1]==='baited' && rewetted[2],JSON.stringify(rewetted));
    }
    await contact(page,'fishing-ledge','scad','shrimp');
    await page.evaluate(()=>sailQA.warm(.15)); await page.keyboard.press('Space');
    const early=await page.evaluate(()=>[sailQA.Fishing.phase,sailQA.Fishing.takeCue(),sailQA.Fishing.catchFish,Object.keys(sailQA.Fishing.records).length]);
    assert.deepEqual(early,['lost',null,null,0],'点口就提会惊鱼，图鉴也不会登记');

    const casts=[['fishing-ledge','scad','shrimp','shoal'],['fishing-ledge','sand-lance','shrimp','glide'],
      ['fishing-ledge','grouper','shrimp','reef'],['fishing-ledge','japanese-flounder','shrimp','bottom'],
      ['flying-fish','mahi','spoon','leap'],['flying-fish','rainbow-runner','spoon','run']];
    for (const [scene,id,bait,kind] of casts) {
      assert.equal((await contact(page,scene,id,bait)).kind,kind);
      const twitchLabel=kind==='run'?await page.locator('#fish-twitch').innerText():null;
      const {frames,cue,id:caught,window}=await sample(page);
      assert.equal(caught,id); assert.ok(cue?.ready && cue.kind===kind);
      assert.ok(frames.every(c=>!c.ready && c.strength>=0 && c.strength<=1 && Math.abs(c.side)<=1 && c.text));
      if (kind==='shoal') {
        const taps=frames.filter((c,i)=>c.strength>.36 && (i===0 || frames[i-1].strength<=.36));
        assert.equal(taps.length,2,'竹荚鱼给两次离散点口');
        const dips=frames.filter((c,i)=>c.heave<-.045 && (i===0 || frames[i-1].heave>=-.045));
        assert.equal(dips.length,2,'同一浮漂实际点沉两次');
      } else if (kind==='glide' || kind==='run') {
        assert.ok(Math.abs(frames.at(-1).side)>.75,'横走或追线时出现明确的侧向牵引');
        if (kind==='glide') assert.ok(Math.max(...frames.map(c=>Math.abs(c.slip)))>.65,'鱼实际带走浮漂');
      } else if (kind==='bottom') {
        assert.ok(frames.at(-1).strength>.52 && frames.at(-1).side===0 && Math.max(...frames.map(c=>c.heave))>.08,
          '鱼托饵时浮漂升高');
      }
      await page.evaluate(()=>sailQA.warm(.3));
      if (kind==='glide') {
        const slip=await page.evaluate(()=>sailQA.FishingRodMotion.rigSide);
        assert.ok(slip/frames.at(-1).slip>=1,'吞饵后浮漂不能滑回原位');
      }
      if (kind==='leap') await page.keyboard.press('j');
      else if (kind==='run') {
        assert.equal(twitchLabel,'抽竿');
        assert.equal(await page.locator('#fish-twitch').innerText(),twitchLabel,'试饵与咬钩沿用同一按钮，点击仍然扬竿');
        await page.locator('#fish-twitch').click();
      } else await page.keyboard.press('Space');
      const strike=await page.evaluate(()=>({phase:sailQA.Fishing.phase,take:sailQA.Fishing.takeCue(),note:sailQA.Fishing.catchFish.bite}));
      assert.equal(strike.phase,'fight'); assert.equal(strike.take,null);
      if (kind==='glide') {
        const heading=await page.evaluate(()=>Math.sin(sailQA.Fishing.angle-sailQA.Fishing.runHeading));
        assert.ok(heading*frames.at(-1).slip>0,'第一冲沿着漂被拖走的方向');
      }
      assert.equal(strike.note.takeKind,kind); assert.ok(Math.abs(strike.note.strikeDelay-.30)<.05);
      if (bait==='spoon') {
        assert.ok(await page.evaluate(()=>sailQA.Fishing.held),'抬竿不会替玩家松开按着的收线键');
        await page.keyboard.up('Space');
        assert.deepEqual(await page.evaluate(()=>[sailQA.Fishing.phase,sailQA.Fishing.held]),['fight',false],
          '随后松键只停止收线');
      }
      results[kind]={contact:Math.round(frames.length/30*100)/100,window};
    }
    // The exact same wrist input scares a hesitant feeder but accelerates an interception.
    for (const [id,kind] of [['redtail-scad','shoal'],['mahi','leap']]) {
      assert.equal((await contact(page,'flying-fish',id,'spoon')).kind,kind);
      await page.evaluate(()=>sailQA.warm(.1));
      await page.keyboard.press('j');
      await page.evaluate(()=>sailQA.warm(.30));
      const state=await page.evaluate(()=>({phase:sailQA.Fishing.phase,cue:sailQA.Fishing.takeCue(),message:sailQA.Fishing.message}));
      assert.equal(state.phase,kind==='shoal'?'retrieve':'bite',JSON.stringify(state));
      if (kind==='shoal') { assert.equal(state.cue,null); assert.match(state.message,/嘴边蹿开/); }
      else assert.ok(state.cue.ready);
      await page.keyboard.up('Space');
    }
    // Miss a surface take and keep working the same lure from the fish's mouth.
    await contact(page,'flying-fish','mahi','spoon','rainbow-runner');
    assert.ok((await sample(page)).cue.ready);
    const missed=await page.evaluate(()=>{
      const stock=JSON.stringify(sailQA.Ledger.state.fishMarket.bait), log=JSON.stringify(sailQA.Fishing.records);
      let jaw,depth,range;
      while(sailQA.Fishing.phase==='bite') {
        jaw=sailQA.FishingRodMotion.waterPoint(); depth=sailQA.Fishing.biteDepth; range=sailQA.Fishing.distance;
        sailQA.step(1/30);
      }
      const pos=sailQA.FishingRodMotion.waterPoint();
      return {phase:sailQA.Fishing.phase,held:sailQA.Fishing.held,fish:sailQA.Fishing.catchFish,
        gap:Math.hypot(pos[0]-jaw[0],pos[2]-jaw[2]),depthGap:Math.abs(sailQA.Fishing.lureDepth-depth),
        range,ledgerSame:stock===JSON.stringify(sailQA.Ledger.state.fishMarket.bait) && log===JSON.stringify(sailQA.Fishing.records)};
    });
    assert.ok(missed.phase==='retrieve' && missed.held && !missed.fish && missed.ledgerSame,JSON.stringify(missed));
    assert.ok(missed.gap<.12 && missed.depthGap<.06,JSON.stringify(missed));
    await page.keyboard.press('ArrowLeft');
    const again=await page.evaluate(()=>{
      for(let i=0;i<1500 && sailQA.Fishing.phase==='retrieve';i++) sailQA.step(1/30);
      return {phase:sailQA.Fishing.phase,range:sailQA.Fishing.distance,species:sailQA.Fishing.catchFish?.species.id};
    });
    assert.ok(again.phase==='bite' && again.range<missed.range,JSON.stringify({missed,again}));
    assert.equal(again.species,'rainbow-runner');
    await page.keyboard.up('Space');
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'fight','同一竿错过第一口后仍能刺中下一尾');
    // A strict feeding window closes while the same animal is mouthing the bait.
    await contact(page,'flying-fish','mahi','spoon');
    await page.evaluate(()=>{sailQA.Weather.hour=22;sailQA.warm(2);});
    assert.ok(await page.evaluate(()=>sailQA.Fishing.catchFish?.species.id!=='mahi' && sailQA.Fishing.take?.species.id!=='mahi'),
      '原先的鬼头刀试饵时段已关闭，不能再成为这一尾鱼获');
    const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    phone.on('pageerror',e=>errors.push(e.message));
    await contact(phone,'flying-fish','mahi','spoon');
    await phone.keyboard.up('Space');
    const cdp=await phone.context().newCDPSession(phone),touch=(type,y)=>
      cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:165,y}]:[]});
    await touch('touchStart',300);
    assert.ok((await sample(phone)).cue?.ready);
    await touch('touchMove',260); await touch('touchEnd');
    assert.deepEqual(await phone.evaluate(()=>[sailQA.Fishing.phase,sailQA.Fishing.held]),['fight',false],
      '竖屏用一根手指，试口时按在水面，吃牢后上划可扬竿');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(results));
});
