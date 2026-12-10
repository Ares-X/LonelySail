/* Story and hardcore saves stay apart; one hardcore death leaves nothing behind. */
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
const coins=page=>page.evaluate(()=>sailQA.Ledger.state.coins);
const hardcoreTraces=page=>page.evaluate(async()=>[
  ...(await indexedDB.databases()).map(db=>db.name), ...Object.keys(localStorage)
].filter(name=>name.startsWith('lone-sail.hardcore.')));

async function main() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:1024,height:640}}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await boot(page,'?test');
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=777;}));

    await boot(page,'?test&voyage=hardcore');
    assert.equal(await coins(page),120,'a hardcore voyage starts from its own empty ledger');
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins=555;}));
    await assert.rejects(page.evaluate(()=>sailQA.SaveArchive.snapshot()),/剧情航程/,'hardcore is never backed up');
    await boot(page,'?test&voyage=hardcore');
    assert.equal(await coins(page),555,'a living hardcore voyage continues');

    await boot(page,'?test');
    assert.equal(await coins(page),777);
    const backup=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    assert.equal(backup.account.coins,777);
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
    assert.deepEqual(errors,[]);
    console.log('Verified separate story and hardcore saves, and that one hardcore death removes the save.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
