'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=new URL(process.argv[2] || pathToFileURL(path.join(__dirname,'..','lonelysail.html')));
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
  await old.waitForFunction(()=>window.GAME && Ledger.loaded);
  const saved=await old.evaluate(async()=>{
    await Ledger.ready;
    // Simulate a third connection left behind by an older release with no
    // versionchange handler. The upgrade must resume once this user leaves.
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('lone-sail.harbour',1);
      req.onsuccess=()=>{window.legacyConnection=req.result; resolve();};
      req.onerror=()=>reject(req.error);
    });
    await Ledger.change((draft,store)=>{
      draft.coins=537;
      store.put('original JPEG fixture','photo:upgrade');
    });
    return structuredClone(Ledger.state);
  });
  await next.goto(future.href);
  await next.waitForFunction(()=>window.upgradeBlocked);
  const notices=await Promise.all([old,next].map(p=>p.evaluate(()=>{
    PortOffice.open();
    return {loaded:Ledger.loaded,error:Ledger.error,port:byId('office-content').textContent};
  })));
  assert.equal(notices[0].loaded,false,'the old tab must release its upgraded database');
  assert.match(notices[0].port,/刷新/);
  assert.match(notices[1].port,/关闭其他.*标签页/);
  await assert.rejects(old.evaluate(()=>Ledger.change(d=>{d.coins=0;})),/刷新/);
  await assert.rejects(old.evaluate(()=>Ledger.reload()),/刷新/);
  await assert.rejects(old.evaluate(()=>Naturalist.readImage({id:'upgrade'})),/刷新/);
  await old.evaluate(()=>SaveArchive.exportFile());
  assert.match(await old.locator('#save-status').textContent(),/导出失败.*刷新/);

  await next.waitForFunction(()=>byId('office-content').textContent.includes('仍在等待'));
  await old.evaluate(()=>legacyConnection.close());
  await next.waitForFunction(()=>Ledger.loaded);
  const upgraded=await next.evaluate(async()=>({account:Ledger.state,version:Ledger.db.version,
    photo:await Naturalist.readImage({id:'upgrade'}),error:Ledger.error}));
  assert.deepEqual(upgraded,{account:saved,version:2,photo:'original JPEG fixture',error:''});
  await old.reload();
  await old.waitForFunction(()=>window.GAME && Ledger.error);
  assert.match(await old.evaluate(()=>Ledger.error),/新版/);
  await next.evaluate(()=>Ledger.change(d=>{d.coins++;}));
  await old.goto(future.href);
  await old.waitForFunction(()=>window.GAME && Ledger.loaded && Ledger.state.coins===538);
  await old.evaluate(()=>Ledger.change(d=>{d.coins++;}));
  await next.waitForFunction(()=>Ledger.state.coins===539);
  assert.equal(await next.evaluate(()=>Ledger.state.revision),saved.revision+2);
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
