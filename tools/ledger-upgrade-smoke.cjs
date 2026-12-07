'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=new URL(process.argv[2] || pathToFileURL(qaGamePath()));
game.searchParams.set('test','');
const future=new URL(game);
future.searchParams.set('future-build','');

async function upgrade(context) {
  // Only this isolated test build requests version 2. Exercise the real open,
  // versionchange, blocked, and transaction events in the browser.
  await context.addInitScript(()=>{
    if (!location.search.includes('future-build')) return;
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(name,...args) {
      if (name!=='lone-sail.harbour') return open.call(this,name,...args);
      const request=open.call(this,name,2);
      request.addEventListener('blocked',()=>{window.upgradeBlocked=true;});
      return request;
    };
  });
  const old=await context.newPage(), next=await context.newPage();
  await old.goto(game.href);
  await old.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  const saved=await old.evaluate(async()=>{
    await sailQA.Ledger.ready;
    // Simulate a third connection left behind by an older release with no
    // versionchange handler. The upgrade must resume once this user leaves.
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('lone-sail.harbour',1);
      req.onsuccess=()=>{window.legacyConnection=req.result; resolve();};
      req.onerror=()=>reject(req.error);
    });
    await sailQA.Ledger.change((draft,store)=>{
      draft.coins=537;
      store.put('original JPEG fixture','photo:upgrade');
    });
    return structuredClone(sailQA.Ledger.state);
  });
  await next.goto(future.href);
  await next.waitForFunction(()=>window.upgradeBlocked);
  const notices=await Promise.all([old,next].map(p=>p.evaluate(()=>{
    sailQA.PortOffice.open();
    return {loaded:sailQA.Ledger.loaded,error:sailQA.Ledger.error,port:sailQA.byId('office-content').textContent};
  })));
  assert.equal(notices[0].loaded,false,'the old tab must release its upgraded database');
  assert.match(notices[0].port,/刷新/);
  assert.match(notices[1].port,/关闭其他.*标签页/);
  await assert.rejects(old.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=0;})),/刷新/);
  await assert.rejects(old.evaluate(()=>sailQA.Ledger.reload()),/刷新/);
  await assert.rejects(old.evaluate(()=>sailQA.Naturalist.readImage({id:'upgrade'})),/刷新/);
  await old.evaluate(()=>sailQA.SaveArchive.exportFile());
  assert.match(await old.locator('#save-status').textContent(),/导出失败.*刷新/);

  await next.waitForFunction(()=>sailQA.byId('office-content').textContent.includes('仍在等待'));
  await old.evaluate(()=>legacyConnection.close());
  await next.waitForFunction(()=>sailQA.Ledger.loaded);
  const upgraded=await next.evaluate(async()=>({account:sailQA.Ledger.state,version:sailQA.Ledger.db.version,
    photo:await sailQA.Naturalist.readImage({id:'upgrade'}),error:sailQA.Ledger.error}));
  assert.deepEqual(upgraded,{account:saved,version:2,photo:'original JPEG fixture',error:''});
  await old.reload();
  await old.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.error);
  assert.match(await old.evaluate(()=>sailQA.Ledger.error),/新版/);
  await next.evaluate(()=>sailQA.Ledger.change(d=>{d.coins++;}));
  await old.goto(future.href);
  await old.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded && sailQA.Ledger.state.coins===538);
  await old.evaluate(()=>sailQA.Ledger.change(d=>{d.coins++;}));
  await next.waitForFunction(()=>sailQA.Ledger.state.coins===539);
  assert.equal(await next.evaluate(()=>sailQA.Ledger.state.revision),saved.revision+2);
  console.log('Version 1 yielded to version 2, the blocked upgrade resumed, captain and photo rows survived, and two refreshed tabs synchronized writes.');
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:640,height:400},offline:game.protocol==='file:'});
    const errors=[];
    context.on('weberror',event=>errors.push(event.error().message));
    await upgrade(context);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
