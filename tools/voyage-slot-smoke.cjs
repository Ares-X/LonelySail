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
  assert.equal(await page.locator('#fleet-list .ship-unlock, #fleet-list .ship-voucher-ready').count(),0,'free hulls have no purchase price');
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

async function main() {
  const browser=await launchBrowser();
  try {
    const context=await browser.newContext({viewport:{width:1024,height:640}});
    let page=await context.newPage(), choices;
    const visit=async()=>{({page,choices}=await opening(context,page));return choices;};
    page.on('pageerror',error=>errors.push(error.message));
    assert.deepEqual(await visit(),['开始新游戏','自由模式','硬核模式']);
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=777;}));
    assert.deepEqual(await visit(),['继续游戏','开始新游戏','自由模式','硬核模式']);
    await page.locator('#launch').click();
    assert.equal(await coins(page),777,'the current story continues');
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
    await assert.rejects(page.evaluate(()=>sailQA.SaveArchive.snapshot()),/剧情航程/,'free sailing stays outside story backup');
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
    for (const slot of ['free','hardcore','story']) {
      const query=slot==='story' ? '?test' : '?test&voyage='+slot;
      await boot(page,query);
      const corrupt=await page.evaluate(slot=>new Promise((resolve,reject)=>{
        const raw=structuredClone(sailQA.Ledger.state);
        if (slot==='hardcore') raw.coins=-1;
        else delete raw.navigation.chartLayout;
        const tx=sailQA.Ledger.db.transaction('accounts','readwrite');
        tx.objectStore('accounts').put(raw,'captain');
        tx.oncomplete=()=>resolve(raw); tx.onabort=()=>reject(tx.error);
      }),slot);
      // Queue the ordinary cover click before the bad account is read. The manual build
      // waits for render() to present its first frame and dispatch queued departures.
      const early=slot==='story' && await page.addInitScript(()=>{
        addEventListener('DOMContentLoaded',()=>document.getElementById('launch').click(),{once:true});
      });
      await page.reload();
      if (early) await early.dispose();
      await page.waitForFunction(()=>window.sailQA?.Ledger.damagedAccount);
      if (slot==='story') {
        await page.waitForFunction(()=>sailQA.rendererReady);
        assert.equal(await page.locator('html[data-boot=loading][data-departing]').count(),1);
        await page.evaluate(()=>sailQA.render());
        await page.keyboard.press('ArrowLeft');
        assert.equal(await page.locator('html[data-boot=ready]:not([data-underway],[data-departing])').count(),1);
        assert.ok(await page.locator('#new-game').isVisible());
        await page.locator('#new-game').click();
        assert.ok(await page.locator('#launch').isHidden());
        await page.keyboard.press('Escape');
        assert.deepEqual(await page.evaluate(()=>new Promise(resolve=>{
          const req=sailQA.Ledger.transaction().objectStore('accounts').get('captain');
          req.onsuccess=()=>resolve(req.result);
        })),corrupt,'cancelling preserves the original');
        await page.locator('#new-game').click();
      }
      await page.locator('#decision[open]').waitFor();
      assert.match(await page.locator('#decision-title').textContent(),slot==='hardcore'
        ? /这份存档无法读取|This save cannot be read|このセーブデータを読み込めません/
        : /这个版本读不了旧存档|older saves|古いセーブ/);
      await choose(page,'#decision-accept');
      assert.equal(await coins(page),120);
      assert.equal(new URL(page.url()).searchParams.get('voyage') || 'story',slot);
      await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=131;}));
      await boot(page,query);
      assert.equal(await coins(page),131);
    }
    assert.deepEqual(errors,[]);
    console.log('Verified the four opening choices, separate slots, resume and new-game recovery, and one hardcore death removing its save.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
