// Exercise the real lesson menu, cast and ledger with the browser's diagnostic clock.
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {launchBrowser}=require('./browser.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');

const base=pathToFileURL(resolve(process.argv[2] || qaGamePath())).href;
const hint='#fish-first-bite';
const entry='#fish-lesson-start';
const learned=page=>page.evaluate(()=>!!sailQA.Ledger.state.story.facts.fishing_first_swallow);
const selections={
  float:{scene:'fishing-ledge',bait:'shrimp'},
  lure:{scene:'flying-fish',bait:'minnow'},
  bottom:{scene:'fishing-ledge',bait:'shrimp'}
};

async function open(page,method,flags='') {
  await page.goto(base+'?scene='+selections[method].scene+'&seed=31'+flags);
  await waitForVoyageFrame(page);
  if (!await page.evaluate(()=>sailQA.underway)) await page.locator('#launch').click();
  await page.evaluate(()=>{
    sailQA.running=false;
    const locale=new URL(location.href).searchParams.get('lang');
    if(locale) document.documentElement.lang=locale;
    return sailQA.Ledger.ready;
  });
}
async function guide(page) {
  await page.keyboard.press('h');
  await page.locator('#help-tabs [data-manual=living]').click();
}
async function rig(page,method,lesson) {
  if (lesson) {await guide(page); await page.locator(entry).click();}
  else await page.locator('#fish-open').click();
  await fit(page,method);
}
async function fit(page,method) {
  await page.locator('#fish-kit').click();
  await page.locator('#fish-method-'+method).click();
  if(method==='lure') await page.locator('#fish-rod').selectOption('spinning');
  await page.locator('#fish-bait').selectOption(selections[method].bait);
  await page.locator('#fish-kit-done').click();
  await page.evaluate(method=>{
    sailQA.Weather.paused=true;
    if(method==='bottom') return;
    sailQA.Weather.hour=12.3;
    sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
    if(method==='lure') Object.assign(sailQA.Boat,{area:0,u:0,v:0});
    sailQA.Fishing.findSchool();
  },method);
  if(method==='lure') {
    const slider=page.locator('#fish-range');
    await slider.press('End');
    await slider.press('ArrowLeft');
  }
  if (method==='bottom') for(let i=0;i<6;i++) await page.locator('#fish-left').click();
}
async function contact(page,method,completed=false) {
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast' && !sailQA.Fishing.pendingCast);
  const phase=await page.evaluate(()=>{
    for(let i=0;i<150 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
    return sailQA.Fishing.phase;
  });
  assert.equal(phase,method==='lure'?'retrieve':'wait');
  if(method==='bottom') {
    assert.equal(await page.evaluate(()=>sailQA.Fishing.bottomState),'sinking');
    assert.equal(await page.locator(hint).isVisible(),false,'沉铅不会触发教学');
  }
  if(method==='lure') {
    await page.keyboard.press('ArrowLeft');
    for(let i=0;i<35;i++) {
      if(await page.evaluate(()=>sailQA.Fishing.phase)!=='retrieve') break;
      await page.keyboard.down('Space');
      if(await sampleContact(page,27)) break;
      await page.keyboard.up('Space');
      if(await sampleContact(page,11)) break;
    }
  }
  const cue=await sampleContact(page,method==='lure'?0:1800);
  assert.ok(cue && !cue.ready,method+' needs a real contact before the fish commits');
  assert.equal(await page.locator(hint).isVisible(),false,'试饵不会显示教学提示');
  assert.equal(await learned(page),completed);
}
const sampleContact=(page,steps)=>page.evaluate(steps=>{
  for(let i=0;i<steps && !sailQA.Fishing.takeCue() && ['wait','retrieve'].includes(sailQA.Fishing.phase);i++) sailQA.step(1/30);
  return sailQA.Fishing.takeCue();
},steps);
async function swallow(page,duplicate=false,exitBeforeWrite=false) {
  const bite=await page.evaluate(({duplicate,exitBeforeWrite})=>{
    const f=sailQA.Fishing;
    const commit=f.commitTake;
    if(duplicate) f.commitTake=function(){commit.call(this);commit.call(this);};
    try{
      for(let i=0;i<150 && f.take && f.phase!=='bite';i++) sailQA.step(1/30);
      const result={phase:f.phase,method:f.catchFish?.bite.method,fish:f.catchFish?.species.name};
      if(exitBeforeWrite) window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
      return result;
    }finally{f.commitTake=commit;}
  },{duplicate,exitBeforeWrite});
  assert.equal(bite.phase,'bite',JSON.stringify(bite));
  return bite;
}
async function capture(page,name) {
  if (!process.env.BITE_CAPTURE) return;
  await page.evaluate(()=>sailQA.render());
  await page.screenshot({path:resolve(process.env.BITE_CAPTURE,name+'.jpg'),quality:90});
}
async function settings(page) {
  await page.keyboard.press('h');
  await page.locator('#help-tabs [data-manual=settings]').click();
  return page.locator('#fish-bite-reminder');
}
async function missTwice(page) {
  for (let i=1;i<=2;i++) {
    await page.locator('#fish-action').click();
    await page.waitForFunction(()=>sailQA.Fishing.phase==='cast' && !sailQA.Fishing.pendingCast);
    await page.evaluate(()=>{
      for(let n=0;n<120 && sailQA.Fishing.phase==='cast';n++) sailQA.step(1/30);
    });
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'wait');
    assert.equal(await page.locator(hint).isVisible(),false);
    await page.locator('#fish-action').click();
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
  }
}
async function emptyPair(page,enabled) {
  await missTwice(page);
  await contact(page,'float');
  assert.equal((await page.locator('#fish-message').textContent()).includes('漂尖轻点'),enabled);
  if (enabled) await capture(page,'waiting');
  const fish=await swallow(page);
  assert.equal(await page.locator(hint).isVisible(),enabled);
  if (enabled) {
    assert.equal(await page.locator(hint).innerText(),'鱼已吞饵，按空格或点下方按钮扬竿。');
    assert.equal(await page.locator('#fish-stage').innerText(),'现在扬竿');
    assert.equal(await page.locator('#fish-message').innerText(),'');
    await capture(page,'reminder');
  }
  assert.equal(await learned(page),false,'自动提醒不占用手动教学');
  return fish;
}
async function reminders(page) {
  await open(page,'float','&voyage=free');
  await rig(page,'float',false);
  await page.locator('#fish-kit').click();
  await page.locator('#fish-line-assist').selectOption('on');
  await page.locator('#fish-kit-done').click();
  await emptyPair(page,true);
  const expiry=await page.evaluate(()=>{
    const {Fishing:f,FishingHUD:h,S}=sailQA, dt=1/30, take=f.take;
    const state=()=>({phase:f.phase,hud:h.phase,age:f.age,window:f.biteWindow,kind:f.take?.kind??null,sim:S.simT});
    const before=state(), budget=Math.ceil((before.window-before.age)/dt)+2;
    let steps=0, lastAge=before.age;
    // Step the ordinary voyage through this fish's own strike window. A stuck clock is a failure.
    if (budget<=150) for (;steps<budget && f.phase==='bite';steps++) {
      const now=S.simT;
      lastAge=f.age;
      sailQA.step(dt);
      if (S.simT===now) break;
    }
    return {before,after:state(),steps,lastAge,dt,
      retaking:!!take && f.take===take && take.elapsed<0 && !!take.retryMessage};
  });
  const expiryLog=JSON.stringify(expiry);
  assert.equal(expiry.before.phase,'bite',expiryLog);
  assert.ok(expiry.steps>0 && expiry.lastAge+expiry.dt>expiry.before.window,expiryLog);
  assert.equal(expiry.after.hud,expiry.after.phase,expiryLog);
  assert.equal(await page.locator(hint).isVisible(),false,expiryLog);
  if (expiry.after.phase==='wait') {
    assert.ok(expiry.retaking,expiryLog);
    // The line is still in the water; the action button does not cast during the retry.
    const cue=await sampleContact(page,1800);
    assert.ok(cue && !cue.ready,'同饵再咬前须真的触饵');
    assert.equal(await page.locator(hint).isVisible(),false,'试饵不会显示教学提示');
  } else {
    assert.equal(expiry.after.phase,'lost',expiryLog);
    await page.locator('#fish-action').click();
    await contact(page,'float');
  }
  const bite=await swallow(page);
  assert.equal(await page.locator(hint).isVisible(),false,'仍未中鱼时不反复提醒');
  await page.keyboard.down('Space');
  await page.evaluate(()=>{
    for (let i=0;i<1800 && sailQA.Fishing.phase==='fight' && !sailQA.Fishing.canLand;i++) sailQA.step(1/60);
  });
  assert.ok(await page.evaluate(()=>sailQA.Fishing.canLand),JSON.stringify(bite));
  await page.keyboard.press('n');
  await page.evaluate(()=>sailQA.warm(2));
  await page.keyboard.up('Space');
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'landed');
  await page.waitForFunction(()=>!sailQA.Fishing.pendingNotes.size);
  await capture(page,'landed');
  await page.keyboard.press('Escape');
  const toggle=await settings(page);
  assert.equal(await toggle.isChecked(),true);
  await toggle.uncheck();
  await toggle.evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture(page,'off');
  await open(page,'float','&voyage=free');
  assert.equal(await (await settings(page)).isChecked(),false);
  assert.deepEqual(await page.evaluate(()=>Object.values(sailQA.Ledger.state.fishMarket.hold).map(lot=>lot.count)),[1]);
  console.log('Reminder',bite);
}
async function restore(page) {
  await open(page,'float');
  const toggle=await settings(page);
  const initial=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
  await toggle.uncheck();
  const disabled=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
  await toggle.check();
  for (const [archive,expected] of [[disabled,false],[initial,true]]) {
    await Promise.all([page.waitForEvent('domcontentloaded'),page.evaluate(data=>sailQA.SaveArchive.apply(data),archive)]);
    await waitForVoyageFrame(page);
    assert.equal(await toggle.isChecked(),expected);
    if (!expected) {
      if (!await page.evaluate(()=>sailQA.underway)) await page.locator('#launch').click();
      await page.evaluate(()=>{sailQA.running=false;return sailQA.Ledger.ready;});
      await rig(page,'float',false);
      await emptyPair(page,false);
      await capture(page,'silent');
      await page.keyboard.press('Escape');
    }
  }
}

(async()=>{
  const browser=await launchBrowser();
  const errors=[];
  const newPage=async()=>{
    const page=await browser.newPage({viewport:{width:1000,height:680},offline:true});
    page.on('pageerror',error=>errors.push(error.message));
    return page;
  };
  try{
    for (const run of [reminders,restore]) {
      const page=await newPage();
      try {await run(page);} finally {await page.close();}
    }
    const results=[];
    for(const method of Object.keys(selections)){
      const page=await newPage();
      await open(page,method);
      if(method==='float'){
        await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=137;}));
        await open(page,method,'&lang=en');
        assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),137);
      }
      await rig(page,method,false);
      await contact(page,method);
      const ordinary=await swallow(page);
      assert.equal(await page.locator(hint).isVisible(),false);
      assert.equal(await learned(page),false);
      if(method==='lure') await page.keyboard.up('Space');
      await open(page,method);
      await rig(page,method,true);
      await contact(page,method);
      await page.evaluate(()=>{
        const target=document.getElementById('fish-first-bite');
        window.lessonDisplays=0;
        new MutationObserver(records=>{
          if (!target.hidden && records.some(record=>record.oldValue!==null)) window.lessonDisplays++;
        }).observe(target,{attributes:true,attributeOldValue:true,attributeFilter:['hidden']});
      });
      const taught=await swallow(page,true);
      await page.locator(hint).waitFor({state:'visible'});
      await page.waitForFunction(()=>!!sailQA.Ledger.state.story.facts.fishing_first_swallow);
      if (method==='float') await capture(page,'lesson');
      const text=await page.locator(hint).innerText();
      assert.match(text,method==='float'?/漂尖/:method==='lure'?/拟饵/:/回弹/);
      assert.equal(await page.evaluate(()=>window.lessonDisplays),1,'重复真咬只显示一次');
      if(method==='float'){
        await page.evaluate(()=>sailQA.warm(4));
        await page.locator('#fish-action').click();
        await contact(page,method,true);
        await swallow(page);
        assert.equal(await page.locator(hint).isVisible(),false);
        assert.equal(await page.evaluate(()=>window.lessonDisplays),1,'同次教学再次吞饵也不展示');
      }
      await page.keyboard.press('Escape');
      if(method==='lure') await page.keyboard.up('Space');
      assert.equal(await page.locator(hint).isVisible(),false);
      await open(page,method,'&lang=en');
      await guide(page);
      assert.ok(await page.locator(entry).isDisabled());
      assert.equal(await page.locator(entry).innerText(),'已完成咬口教学');
      if (method==='lure') {
        await page.keyboard.press('Escape');
        await rig(page,'float',false);
        await missTwice(page);
        await fit(page,'lure');
        await contact(page,'lure',true);
        await page.keyboard.down('Space');
        await swallow(page);
        assert.equal(await page.locator(hint).innerText(),'鱼咬住了，松手扬竿。');
        await capture(page,'lure');
        await page.keyboard.up('Space');
        assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'fight');
      }
      results.push({method,ordinary,taught,text});
      console.log('Lesson',method,ordinary.fish,taught.fish);
      await page.close();
    }
    for(const flags of ['&practice=trial','&test']){
      const page=await newPage();
      for(const method of Object.keys(selections)){
        await open(page,method,flags);
        await guide(page);
        assert.equal(await page.locator(entry).isVisible(),false);
        await page.keyboard.press('Escape');
        await rig(page,method,false);
        await contact(page,method);
        await swallow(page);
        assert.equal(await page.locator(hint).isVisible(),false);
        assert.equal(await learned(page),false);
        if(method==='lure') await page.keyboard.up('Space');
      }
      await page.close();
    }
    const page=await newPage();
    await open(page,'float');
    await rig(page,'float',true);
    await contact(page,'float');
    await page.keyboard.press('Escape');
    assert.equal(await learned(page),false);
    await open(page,'float');
    await rig(page,'float',true);
    await contact(page,'float');
    await swallow(page,false,true);
    assert.equal(await page.locator(hint).isVisible(),false);
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'off');
    assert.equal(await learned(page),false);
    await open(page,'float');
    await rig(page,'float',true);
    await contact(page,'float');
    await page.evaluate(()=>{
      const schema=sailQA.Ledger.schema, prepare=schema.prepareWrite;
      schema.prepareWrite=function(draft,store){
        if(draft.story.facts.fishing_first_swallow) throw Error('教学写入测试中断');
        return prepare.call(this,draft,store);
      };
    });
    await swallow(page);
    await page.locator(hint).waitFor({state:'visible'});
    await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('教学写入测试中断'));
    assert.equal(await learned(page),false);
    await open(page,'float');
    await rig(page,'float',true);
    await contact(page,'float');
    await swallow(page);
    await page.waitForFunction(()=>!!sailQA.Ledger.state.story.facts.fishing_first_swallow);
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({methods:results,practiceAndTest:true,legacy:true,abortAndReentry:true}));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
