/* Exercise real casts, presentations and strikes. Fix only the draw inside an eligible fish's interval. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html')));

async function contact(page,scene,id,bait) {
  await page.goto(game.href+'?test&scene='+scene);
  // Each species/presentation case starts on an unworked patch. Miss and
  // recapture steps inside a case retain pressure from their own cast.
  await page.evaluate(()=>{
    if (typeof FishingEcology!=='undefined') localStorage.removeItem(FishingEcology.storageKey);
  });
  await page.locator('#fish-open').click();
  const lure=await page.evaluate(id=>Fishing.baits.find(b=>b.id===id).method==='lure',bait);
  await page.locator('#fish-kit').click();
  if (lure) await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption(bait);
  await page.locator('#fish-kit-done').click();
  await page.evaluate(id=>{
    Weather.paused=true; Weather.hour=12.3; Weather.init(OVR.find(w=>w.name==='无风'));
    Fishing.findSchool();
    const begin=Fishing.beginBite;
    Fishing.beginBite=function(){
      const pick=pickFeedingFish;
      pickFeedingFish=(weight,random,pool)=>{
        const scores=pool.map(weight),i=pool.findIndex(f=>f.id===id);
        if (i<0 || scores[i]<=0) throw Error(id+' 未进入实际候选池');
        const quantile=(scores.slice(0,i).reduce((a,b)=>a+b,0)+scores[i]/2)/scores.reduce((a,b)=>a+b,0);
        return pick(weight,()=>quantile,pool);
      };
      try { return begin.call(this); } finally { pickFeedingFish=pick; Fishing.beginBite=begin; }
    };
    Math.random=mulberry32(31);
  },id);
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>Fishing.phase==='cast');
  const phase=await page.evaluate(()=>{
    for (let i=0;i<150 && Fishing.phase==='cast';i++) GAME.step(1/30);
    return Fishing.phase;
  });
  assert.equal(phase,lure?'retrieve':'wait');
  if (lure) await page.keyboard.down('Space');
  const cue=await page.evaluate(()=>{
    for (let i=0;i<1050 && !Fishing.takeCue() && ['retrieve','wait'].includes(Fishing.phase);i++) GAME.step(1/30);
    return Fishing.takeCue();
  });
  assert.ok(cue && !cue.ready,id+' 没有出现试饵信号');
  return cue;
}

const sample=page=>page.evaluate(()=>{
  const frames=[];
  for (let i=0;i<100 && Fishing.takeCue() && !Fishing.takeCue().ready;i++) {
    frames.push({...Fishing.takeCue(),heave:FishingRodMotion.floatHeave,slip:FishingRodMotion.rigSide});
    GAME.step(1/30);
  }
  return {frames,cue:Fishing.takeCue(),id:Fishing.catchFish?.species.id,window:Fishing.biteWindow};
});

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage(),errors=[],results={};
    page.on('pageerror',e=>errors.push(e.message));
    await contact(page,'fishing-ledge','scad','shrimp');
    await page.evaluate(()=>GAME.warm(.15)); await page.keyboard.press('Space');
    const early=await page.evaluate(()=>[Fishing.phase,Fishing.takeCue(),Fishing.catchFish,Object.keys(Fishing.records).length]);
    assert.deepEqual(early,['lost',null,null,0],'点口就提会惊鱼，图鉴也不会登记');

    const casts=[['fishing-ledge','scad','shrimp','shoal'],['fishing-ledge','sand-lance','shrimp','glide'],
      ['fishing-ledge','grouper','shrimp','reef'],['fishing-ledge','japanese-flounder','shrimp','bottom'],
      ['flying-fish','mahi','spoon','leap'],['flying-fish','rainbow-runner','spoon','run']];
    for (const [scene,id,bait,kind] of casts) {
      assert.equal((await contact(page,scene,id,bait)).kind,kind);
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
      await page.evaluate(()=>GAME.warm(.3));
      if (kind==='leap') await page.keyboard.press('j');
      else if (kind==='run') {
        assert.equal(await page.locator('#fish-twitch').innerText(),'扬竿');
        await page.locator('#fish-twitch').click();
      } else await page.keyboard.press('Space');
      const strike=await page.evaluate(()=>({phase:Fishing.phase,take:Fishing.takeCue(),note:Fishing.catchFish.bite}));
      assert.equal(strike.phase,'fight'); assert.equal(strike.take,null);
      assert.equal(strike.note.takeKind,kind); assert.ok(Math.abs(strike.note.strikeDelay-.30)<.05);
      if (bait==='spoon') {
        assert.ok(await page.evaluate(()=>Fishing.held),'抬竿不会替玩家松开按着的收线键');
        await page.keyboard.up('Space');
        assert.deepEqual(await page.evaluate(()=>[Fishing.phase,Fishing.held]),['fight',false],
          '随后松键只停止收线');
      }
      results[kind]={contact:Math.round(frames.length/30*100)/100,window};
    }
    // The exact same wrist input scares a hesitant feeder but accelerates an interception.
    for (const [id,kind] of [['redtail-scad','shoal'],['mahi','leap']]) {
      assert.equal((await contact(page,'flying-fish',id,'spoon')).kind,kind);
      await page.evaluate(()=>GAME.warm(.1));
      await page.keyboard.press('j');
      await page.evaluate(()=>GAME.warm(.30));
      const state=await page.evaluate(()=>({phase:Fishing.phase,cue:Fishing.takeCue(),message:Fishing.message}));
      assert.equal(state.phase,kind==='shoal'?'retrieve':'bite',JSON.stringify(state));
      if (kind==='shoal') { assert.equal(state.cue,null); assert.match(state.message,/嘴边蹿开/); }
      else assert.ok(state.cue.ready);
      await page.keyboard.up('Space');
    }
    // Miss a surface take and keep working the same lure from the fish's mouth.
    await contact(page,'flying-fish','mahi','spoon');
    assert.ok((await sample(page)).cue.ready);
    const missed=await page.evaluate(()=>{
      const stock=JSON.stringify(Ledger.state.fishMarket.bait), log=JSON.stringify(Fishing.records);
      let jaw,depth,range;
      while(Fishing.phase==='bite') {
        jaw=FishingRodMotion.waterPoint(); depth=Fishing.biteDepth; range=Fishing.distance;
        GAME.step(1/30);
      }
      const pos=FishingRodMotion.waterPoint();
      return {phase:Fishing.phase,held:Fishing.held,fish:Fishing.catchFish,
        gap:Math.hypot(pos[0]-jaw[0],pos[2]-jaw[2]),depthGap:Math.abs(Fishing.lureDepth-depth),
        range,ledgerSame:stock===JSON.stringify(Ledger.state.fishMarket.bait) && log===JSON.stringify(Fishing.records)};
    });
    assert.ok(missed.phase==='retrieve' && missed.held && !missed.fish && missed.ledgerSame,JSON.stringify(missed));
    assert.ok(missed.gap<.12 && missed.depthGap<.06,JSON.stringify(missed));
    await page.keyboard.press('ArrowLeft');
    const again=await page.evaluate(()=>{
      for(let i=0;i<1500 && Fishing.phase==='retrieve';i++) GAME.step(1/30);
      return {phase:Fishing.phase,range:Fishing.distance};
    });
    assert.ok(again.phase==='bite' && again.range<missed.range,JSON.stringify({missed,again}));
    await page.keyboard.up('Space');
    assert.equal(await page.evaluate(()=>Fishing.phase),'fight','同一竿错过第一口后仍能刺中下一尾');
    // A strict feeding window closes while the same animal is mouthing the bait.
    await contact(page,'flying-fish','mahi','spoon');
    await page.evaluate(()=>{Weather.hour=22;GAME.warm(2);});
    assert.ok(await page.evaluate(()=>Fishing.catchFish?.species.id!=='mahi' && Fishing.take?.species.id!=='mahi'),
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
    assert.deepEqual(await phone.evaluate(()=>[Fishing.phase,Fishing.held]),['fight',false],
      '竖屏用一根手指，试口时按在水面，吃牢后上划可扬竿');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(results));
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1});
