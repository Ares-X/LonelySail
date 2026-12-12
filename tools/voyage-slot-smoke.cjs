/* The opening page's four choices: separate saves, a new game that can be undone,
   and one hardcore death that leaves nothing behind. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function boot(page,query) {
  await page.goto(url+query);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
}
// A choice on the opening page reloads into its slot and casts off by itself.
async function choose(page,selector) {
  await Promise.all([page.waitForEvent('load'),page.locator(selector).click()]);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  // Manual-frame builds cast off once a frame has been presented.
  await page.evaluate(()=>sailQA.render());
  await page.waitForFunction(()=>document.documentElement.hasAttribute('data-underway'));
}
// A new tab is a fresh visit: reloading the tab mid-sail goes straight back to sea instead.
async function opening(context,previous) {
  const page=await context.newPage();
  await previous.close();
  page.on('pageerror',error=>errors.push(error.message));
  await boot(page,'?test');
  await page.locator('#free-mode').waitFor();
  return page.locator('#departure-actions button:not(#keeper-call):visible').allInnerTexts()
    .then(texts=>({page,choices:texts.map(text=>text.replace(/\s*→/,'').trim().split('\n')[0])}));
}
const errors=[];
const coins=page=>page.evaluate(()=>sailQA.Ledger.state.coins);
const hardcoreTraces=page=>page.evaluate(async()=>[
  ...(await indexedDB.databases()).map(db=>db.name), ...Object.keys(localStorage)
].filter(name=>name.startsWith('lone-sail.hardcore.')));

// Any hull, any sky, and straight to a mark on a fully open chart.
async function freeSailing(page) {
  await page.locator('#free-open').click();
  await page.locator('#free-weather').selectOption({index:3});
  await page.locator('#free-hour').fill('21.5');
  await page.locator('#free-pause').check();
  assert.deepEqual(await page.evaluate(()=>[sailQA.Weather.ovr,sailQA.Weather.hour,sailQA.Weather.paused]),[2,21.5,true]);
  await page.locator('#free-fleet').click();
  await page.locator('[data-ship="black-pearl"]').click();
  await page.waitForFunction(()=>sailQA.Boat.ship.id==='black-pearl');
  await page.locator('#free-open').click();
  await page.locator('#free-chart').click();
  assert.ok(await page.locator('#chart-survey-mode').isHidden(),'the free chart is open everywhere');
  const marks=await page.evaluate(()=>sailQA.Chart.places.map(place=>place.id));
  for (const id of ['cape',marks.find(name=>name==='rose-swell')]) {
    if (!await page.locator('#chart').evaluate(el=>el.open)) await page.locator('#chart-open').click();
    const mark=await page.evaluate(name=>{
      const place=sailQA.Chart.places.find(item=>item.id===name);
      sailQA.Chart.select(place);
      return {x:place.x,z:place.z};
    },id);
    const before=await page.evaluate(()=>sailQA.Ledger.state.navigation.epoch);
    await page.locator('#chart-teleport').click();
    await page.waitForFunction(epoch=>sailQA.VoyageSurvival.epoch>epoch,before);
    const here=await page.evaluate(()=>sailQA.VoyageSurvival.position());
    const range=await page.evaluate(([a,b])=>Math.hypot(sailQA.Globe.dx(a.x-b.x),a.z-b.z),[here,mark]);
    assert.ok(range<1300,id+' arrival is beside the mark: '+range);
    assert.ok(await page.evaluate(()=>sailQA.Islands.chartDepth(sailQA.Weather.absX(),sailQA.Weather.absZ())<=-4),id+' arrival is afloat');
    assert.equal(here.ship,'black-pearl');
  }
}

async function storyPrologue(browser) {
  const context=await browser.newContext({viewport:{width:1024,height:640}});
  try {
    const query='?test&story-prologue=1';
    let page;
    async function freshVisit(address) {
      if (page) await page.close();
      page=await context.newPage();
      page.on('pageerror', error=>errors.push(error.message));
      await boot(page,address);
    }
    const state=()=>page.evaluate(()=>({slot:sailQA.Ledger.name,coins:sailQA.Ledger.state.coins,
      stage:sailQA.Ledger.state.navigation.prologue,position:sailQA.Ledger.state.navigation.position,
      facts:sailQA.Ledger.state.story.facts}));
    const finishFacts=['prologue_saw_watch_log','prologue_wrong_light','prologue_finished'];
    const storyChoice=text=>page.locator('#story-choices button').filter({hasText:text}).click();
    const storyLine=()=>page.locator('#story-line');
    const next=()=>page.locator('#story-next').click();
    async function readUntil(text) {
      for (let i=0;i<14;i++) {
        if (await storyLine().textContent()===text) return;
        await next();
      }
      assert.fail('missing dialogue line: '+text);
    }
    async function reloadVoyage() {
      await page.reload();
      await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
      await page.evaluate(()=>sailQA.advanceFrame(.001));
    }
    await freshVisit(query+'&practice=prologue&scene=rain-lighthouse');
    assert.equal((await state()).slot,'lone-sail.preview.harbour');
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=946;}));
    await freshVisit(query);
    await page.locator('#prologue-skip').waitFor();
    await choose(page,'#launch');
    await page.waitForFunction(()=>sailQA.Ledger.state.navigation.prologue==='rain');
    assert.equal((await state()).slot,'lone-sail.harbour');
    assert.equal((await state()).coins,120,'practice coins never enter the story');
    assert.equal(await page.evaluate(()=>sailQA.Weather.hour),21);
    assert.deepEqual((await state()).facts.prologue_started.from,['startup:prologue']);
    const before=await page.evaluate(async()=>{
      await sailQA.Ledger.change(draft=>{ draft.coins=831; });
      sailQA.step(1/30);
      await sailQA.VoyageSurvival.checkpoint(true);
      return sailQA.Ledger.state.navigation.position;
    });
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
    const resumed=await state();
    assert.equal(resumed.coins,831);
    assert.equal(resumed.stage,'rain');
    assert.ok(Math.hypot(resumed.position.x-before.x,resumed.position.z-before.z)<5);
    const live=await page.evaluate(()=>sailQA.VoyageSurvival.position());
    assert.ok(Math.hypot(live.x-before.x,live.z-before.z)<5,'the resumed hull uses the saved position');
    await page.evaluate(()=>{
      window.berths=[];
      sailQA.StoryEvents.listen((type,subject)=>{
        if (type==='prologue_berthed') window.berths.push({subject,
          stage:sailQA.Ledger.state.navigation.prologue,berth:sailQA.Ledger.state.navigation.berth});
      });
      const cape=sailQA.HARBOURS.find(port=>port.id==='cape');
      sailQA.VoyageSurvival.applyPosition({...sailQA.VoyageSurvival.position(),x:cape.x,z:cape.z,u:0.1,v:0,area:.8,swimmer:null});
      sailQA.StoryEvents.emit('moor','cape');
      sailQA.advanceFrame(.001);
    });
    assert.equal((await state()).stage,'rain','the earlier moor event and entering under sail cannot advance the prologue');
    assert.equal(await page.locator('#story-dialogue').isVisible(),false);
    await page.evaluate(()=>{
      Object.assign(sailQA.Boat,{u:.1,v:0,area:.2});
      sailQA.advanceFrame(.001);
    });
    await page.waitForFunction(()=>window.berths.length===1);
    assert.deepEqual(await page.evaluate(()=>window.berths),[{subject:undefined,stage:'berthed',berth:'cape'}]);
    await readUntil('Line! Catch.');
    await reloadVoyage();
    assert.equal((await state()).stage,'berthed');
    assert.equal((await state()).coins,831);
    assert.equal(await page.locator('#prologue-skip').count(),0);

    await readUntil('Line! Catch.');
    await next();
    await storyChoice('Make fast.');
    await readUntil('Just you?');
    await next();
    await storyChoice('Nod');
    await readUntil("Where'd you come from?");
    await reloadVoyage();
    await readUntil("Where'd you come from?");
    await next();
    await storyChoice('The sea.');
    await readUntil('That boat of yours. Ribs done the old way. Nobody takes that trouble now.');
    await next();
    await storyChoice('I saw a light.');
    await readUntil("Rain's stopped. I bailed your boat.");
    await readUntil('...Go on.');
    const stateFacts=(await state()).facts;
    assert.deepEqual(finishFacts.map(id=>stateFacts[id]),[undefined,undefined,undefined]);
    await next();
    await page.waitForFunction(ids=>ids.every(id=>sailQA.Ledger.state.story.facts[id]),finishFacts);
    const completed=(await state()).facts;
    await reloadVoyage();
    assert.deepEqual((await state()).facts,completed);
    assert.equal(await page.locator('#story-dialogue').isVisible(),false,'a finished prologue does not replay');

    // Starting over through the real confirmation backs up the official story before writing the next one.
    await freshVisit(query);
    await page.locator('#new-game').click();
    await choose(page,'#decision-accept');
    assert.equal((await state()).stage,'rain');
    assert.equal((await state()).coins,120);
    assert.deepEqual(Object.keys((await state()).facts),['prologue_started']);
    const backup=await page.evaluate(()=>sailQA.SaveArchive.previous());
    assert.equal(backup.account.coins,831);
    assert.equal(backup.account.navigation.prologue,'berthed');
    assert.deepEqual(backup.account.story.facts,completed);
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#prologue-skip').click();
    await choose(page,'#decision-accept');
    assert.equal((await state()).stage,'skipped');
    assert.equal(await page.locator('#prologue-skip').count(),0);
    assert.equal((await page.evaluate(()=>sailQA.SaveArchive.previous())).account.coins,831);
    await boot(page,query+'&practice=prologue&scene=rain-lighthouse');
    assert.equal((await state()).slot,'lone-sail.preview.harbour');
    assert.equal((await state()).stage,undefined);
    assert.deepEqual((await state()).facts,{});
    assert.equal(await page.locator('#prologue-skip').count(),0);
    await boot(page,query);
    assert.equal((await state()).stage,'skipped');
  } finally { await context.close(); }
}

async function main() {
  const browser=await launchBrowser();
  try {
    if (process.env.STORY_PROLOGUE_SMOKE==='only') {
      await storyPrologue(browser);
      assert.deepEqual(errors,[]);
      console.log('Verified the formal story prologue from launch through berth, dialogue, recovery and skip.');
      return;
    }
    const context=await browser.newContext({viewport:{width:1024,height:640}});
    let page=await context.newPage(), choices;
    const visit=async()=>{({page,choices}=await opening(context,page));return choices;};
    page.on('pageerror',error=>errors.push(error.message));
    assert.deepEqual(await visit(),['开始新游戏','自由模式','硬核模式']);
    // A ledger from before fleets were recorded is still a story to continue.
    await page.evaluate(()=>new Promise((resolve,reject)=>{
      const tx=sailQA.Ledger.db.transaction('accounts','readwrite');
      tx.objectStore('accounts').put({revision:3,coins:777},'captain');
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
    }));
    assert.deepEqual(await visit(),['继续游戏','开始新游戏','自由模式','硬核模式']);
    await page.locator('#launch').click();
    assert.equal(await coins(page),777,'an upgraded old save continues');
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-underway'));
    await page.evaluate(async()=>{
      for (let i=0;i<900;i++) sailQA.step(1/30);
      await sailQA.VoyageSurvival.checkpoint(true);
    });
    const left=await page.evaluate(()=>sailQA.Ledger.state.navigation.position);
    await visit();
    assert.ok(!await page.evaluate(()=>document.documentElement.hasAttribute('data-underway')),'a fresh visit waits on the start page');
    await page.locator('#launch').click();
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-underway'));
    const here=await page.evaluate(()=>sailQA.VoyageSurvival.position());
    assert.ok(Math.hypot(here.x-left.x,here.z-left.z)<5,'continue resumes where the story was left');

    await visit();
    await choose(page,'#free-mode');
    assert.equal(await coins(page),120);
    await freeSailing(page);
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=999;}));
    await Promise.all([page.waitForEvent('load'),page.locator('#practice-return').click()]);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    assert.equal(await coins(page),777,'free sailing leaves the story alone');

    await visit();
    await choose(page,'#hardcore-mode');
    assert.equal(await coins(page),120,'a hardcore voyage starts from its own empty ledger');
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=555;}));
    await assert.rejects(page.evaluate(()=>sailQA.SaveArchive.snapshot()),/剧情航程/,'hardcore is never backed up');
    assert.deepEqual(await visit(),['继续剧情航程','继续硬核航程','开始新游戏','自由模式','硬核模式']);
    await choose(page,'#continue-hardcore');
    assert.equal(await coins(page),555,'a living hardcore voyage continues');

    await visit();
    await page.locator('#new-game').click();
    await choose(page,'#decision-accept');
    assert.equal(await coins(page),120,'the new game starts from nothing');
    await visit();
    await page.locator('#launch').click();
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#help-open').click();
    await page.locator('#help-tabs [data-manual="save"]').click();
    await page.locator('#save-previous').click();
    await Promise.all([page.waitForEvent('load'),page.locator('#decision-accept').click()]);
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    assert.equal(await coins(page),777,'the story before the new game comes back');
    const backup=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    assert.ok(!Object.keys(backup.storage).some(key=>key.startsWith('lone-sail.hardcore.')));

    await boot(page,'?test&voyage=hardcore');
    await page.locator('#launch').click();
    await page.evaluate(()=>{
      sailQA.step(1/30);
      sailQA.VoyageSurvival.lose('船身倾覆');
      for (let i=0;i<120;i++) sailQA.step(1/30);
    });
    await page.locator('#wreck-report[open]').waitFor();
    assert.match(await page.locator('#wreck-loss').innerText(),/航行 \d+ 天[\s\S]*已经清空/);
    await Promise.all([page.waitForEvent('load'),page.locator('#wreck-return').click()]);
    assert.ok(!new URL(page.url()).searchParams.has('voyage'),'death returns to the opening page');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await page.waitForFunction(()=>!localStorage.getItem('lone-sail.hardcore.dead'));
    assert.deepEqual(await hardcoreTraces(page),[],'nothing of the dead voyage remains');
    assert.equal(await coins(page),777,'the story save is untouched');
    await boot(page,'?test&voyage=hardcore');
    assert.equal(await coins(page),120,'the next hardcore voyage starts over');
    await storyPrologue(browser);
    assert.deepEqual(errors,[]);
    console.log('Verified the four opening choices, separate slots, resume and new-game recovery, and one hardcore death removing its save.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
