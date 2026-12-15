'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const game=pathToFileURL(qaGamePath()).href+'?test';

async function voyage(context) {
  const page=await context.newPage();
  await page.goto(game);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  return page;
}

async function confirmArchiveImport(page) {
  // The old document publishes the restored coins before requesting its reload.
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#decision-accept').click()]);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
}

async function unavailableDatabase(browser) {
  const context=await browser.newContext();
  await context.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('access denied');}}));
  const page=await context.newPage();
  let downloaded=false;
  page.on('download',()=>{downloaded=true;});
  await page.goto(game);
  // The document can load before the GPU opens and starts the game. A
  // denied database never reaches Ledger.loaded, so wait for the rejection.
  await page.waitForFunction(()=>window.sailQA?.Ledger.error);
  await page.evaluate(()=>sailQA.SaveArchive.exportFile());
  assert.match(await page.locator('#save-status').textContent(),/导出失败.*access denied/);
  await assert.rejects(page.evaluate(()=>sailQA.SaveArchive.apply({
    format:sailQA.SaveArchive.format,version:1,account:{coins:50},storage:{}
  },false)),/access denied/);
  assert.equal(downloaded,false);
  await context.close();
}

async function classicFleetMigration(browser) {
  const context=await browser.newContext(), page=await voyage(context);
  try {
    const old=await page.evaluate(async()=>{
      const {fleet,coins}=sailQA.Ledger.state;
      if (coins!==120 || fleet.active!=='sloop' || Object.keys(fleet.owned).length!==1)
        throw Error('A new captain must start with 120 coins and only the sloop');
      const account=structuredClone(sailQA.Ledger.state);
      delete account.fleet; delete account.navigation; delete account.freight.voyages;
      account.coins=387; account.shipyard.junk={name:'归潮',hull:2,dye:'indigo',wardrobe:['indigo','madder']};
      account.homeBay={owned:true,lit:true,ornament:'shell'};
      localStorage.removeItem('lone-sail.ship');
      await new Promise((resolve,reject)=>{
        const tx=sailQA.Ledger.db.transaction('accounts','readwrite');
        tx.objectStore('accounts').put(account,'captain');
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
      return {format:'lone-sail-save',version:2,account,storage:{'lone-sail.ship':'catamaran','lone-sail.volA':'.75'}};
    });
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    const fleet=()=>page.evaluate(()=>({db:sailQA.Ledger.db.name,channel:sailQA.Ledger.channel.name,active:sailQA.Ledger.state.fleet.active,
      owned:Object.keys(sailQA.Ledger.state.fleet.owned).sort(),coins:sailQA.Ledger.state.coins,fit:sailQA.Ledger.state.shipyard.junk,
      home:sailQA.Ledger.state.homeBay,loss:sailQA.Ledger.state.navigation.cargoLoss}));
    const expected={db:'lone-sail.harbour',channel:'lone-sail.harbour',active:'junk',coins:387,
      owned:['black-pearl','catamaran','corsair','junk','sloop'],fit:old.account.shipyard.junk,home:old.account.homeBay,loss:0};
    assert.deepEqual(await fleet(),expected,'A classic captain without a ship preference keeps the original default junk, outfits and fitted home');
    const watchShips=await page.evaluate(backup=>{
      function pick(offshore,fog,preference) {
        const old=structuredClone(backup);
        old.storage['lone-sail.ship']=preference;
        old.account.offshoreMail.active=offshore;
        old.account.fogVoyage={active:fog};
        return sailQA.SaveArchive.parse(JSON.stringify(old)).account.fleet.active;
      }
      const mail={boat:{ship:'corsair'},rest:true}, escort={boat:{ship:'catamaran'},rest:true};
      return [pick(mail,null,'junk'),pick(null,escort,'junk'),pick(mail,escort,'catamaran'),
        pick({...mail,rest:false},escort,'catamaran'),pick(mail,{...escort,rest:false},'corsair')];
    },old);
    assert.deepEqual(watchShips,['corsair','catamaran','catamaran','corsair','catamaran'],
      'Saved mission hulls outrank stale preferences, and a voyage still under way outranks a parked one');
    await page.locator('#save-import-file').setInputFiles({name:'classic-v2.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(old))});
    await confirmArchiveImport(page);
    assert.deepEqual(await fleet(),{...expected,active:'catamaran'},'An imported legacy captain uses the backup’s selected hull');
    const current=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
    assert.equal(current.version,3);
    assert.equal(current.storage['lone-sail.volA'],'.75');
    delete current.account.fleet;
    await assert.rejects(page.evaluate(data=>sailQA.SaveArchive.apply(data,false),current),/船队/);
    assert.deepEqual(await fleet(),{...expected,active:'catamaran'});
  } finally {await context.close();}
}

// #732 moved the cape across the home bay. A captain moored at the old cape
// berth reopens moored at the new one, and the chart keeps the cape revealed.
async function capeLayoutMigration(browser) {
  const context=await browser.newContext(), page=await voyage(context);
  try {
    await page.evaluate(async()=>{
      const {DEPARTURE:D}=sailQA, account=structuredClone(sailQA.Ledger.state);
      delete account.navigation.chartLayout;
      account.navigation.berth='cape';
      account.navigation.position={ship:'sloop',x:D.x-150,z:D.z+74,heading:1,u:0,v:0,area:0,sheet:.8,autoTrim:true,
        hour:12,weatherTime:5,waveTime:5,flood:0,savedAt:Date.now()};
      account.exploration={cells:btoa(String.fromCharCode(...new Uint8Array(4096))),places:{'charted-lighthouse':true,cape:true}};
      await new Promise((resolve,reject)=>{
        const tx=sailQA.Ledger.db.transaction('accounts','readwrite');
        tx.objectStore('accounts').put(account,'captain');
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
      });
    });
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    const after=await page.evaluate(()=>{
      const {Ledger,HARBOURS,ChartSurvey,Weather,harbourAt}=sailQA, cape=HARBOURS.find(p=>p.id==='cape');
      const nav=Ledger.state.navigation, light=sailQA.Islands.landmarks.find(I=>I.kind==='lighthouse');
      ChartSurvey.load();
      const id=ChartSurvey.row(light.z)*sailQA.surveyColumns+ChartSurvey.column(light.x);
      return {layout:nav.chartLayout,saved:Math.hypot(nav.position.x-cape.x,nav.position.z-cape.z),
        aboard:Math.hypot(Weather.absX()-cape.x,Weather.absZ()-cape.z),port:harbourAt()?.id,charted:ChartSurvey.has(id)};
    });
    assert.equal(after.layout,1);
    assert.ok(after.saved<1e-6,'the ledger moves the old cape berth to the new one');
    assert.ok(after.aboard<40 && after.port==='cape','the captain reopens in the new cape berth '+JSON.stringify(after));
    assert.ok(after.charted,'the known cape is charted at its new place');
  } finally {await context.close();}
}

async function failedWrites(page) {
  const result=await page.evaluate(async()=>{
    await sailQA.Ledger.change(d=>{d.coins=914;});
    localStorage.setItem('lone-sail.ship','junk');
    localStorage.setItem('lone-sail.volA','.4');
    localStorage.setItem('other-app','preserve');
    const original=sailQA.SaveArchive.settings(), backup=await sailQA.SaveArchive.snapshot();
    backup.account.coins=391;
    backup.storage={'lone-sail.volA':'.8','lone-sail.testQuota':'new'};
    const unchanged=async()=>{
      await sailQA.Ledger.reload();
      const current=sailQA.SaveArchive.settings();
      return sailQA.Ledger.state.coins===914 && Object.keys(current).length===Object.keys(original).length &&
        Object.entries(original).every(([key,val])=>current[key]===val) && localStorage.getItem('other-app')==='preserve';
    };
    const outcomes=[];
    for (const failure of ['missing account','missing settings','quota','writes denied','reads denied','idb abort']) {
      const data=structuredClone(backup), store=Storage.prototype, db=IDBObjectStore.prototype;
      const get=store.getItem, set=store.setItem, put=db.put;
      try {
        if (failure==='missing account') delete data.account;
        if (failure==='missing settings') delete data.storage;
        if (failure==='quota') store.setItem=function(k,v){
          if (k==='lone-sail.testQuota') throw new DOMException('quota fixture','QuotaExceededError');
          return set.call(this,k,v);
        };
        if (failure==='writes denied') store.setItem=function(){throw new DOMException('denied fixture','SecurityError');};
        if (failure==='reads denied') store.getItem=function(){throw new DOMException('denied fixture','SecurityError');};
        if (failure==='idb abort') db.put=function(value,k){
          const req=put.call(this,value,k);
          if (k==='captain') req.addEventListener('success',()=>this.transaction.abort());
          return req;
        };
        await sailQA.SaveArchive.apply(data,false);
      } catch (err) {outcomes.push([failure,err.message]);}
      finally {store.getItem=get;store.setItem=set;db.put=put;}
      if (!await unchanged()) throw Error('restore modified existing data after '+failure);
    }
    const incomplete={...backup,version:1}; delete incomplete.storage;
    await sailQA.SaveArchive.apply(incomplete,false);
    return {outcomes,coins:sailQA.Ledger.state.coins,unchangedShip:localStorage.getItem('lone-sail.ship')};
  });
  assert.equal(result.outcomes.length,6);
  assert.equal(result.coins,391);
  assert.equal(result.unchangedShip,'junk');
}

async function restoredTabs(context,page) {
  const owner=await voyage(context), observer=await voyage(context);
  await owner.evaluate(()=>sailQA.Freight.start('mail'));
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.cargo?.kind==='mail',null,{polling:100});
  const oldOwner=await owner.evaluate(()=>{
    // Simulate a background tab that misses the notification and writes before resuming.
    sailQA.Ledger.channel.close(); sailQA.Ledger.channel=null; sailQA.Ledger.sync=()=>{};
    return sailQA.Freight.owner;
  });
  const before=await page.evaluate(async()=>{
    const key=sailQA.FishMarket.receiptPrefix+'before-export';
    localStorage.setItem(key,JSON.stringify({species:'sardine',value:5,archiveId:sailQA.Ledger.state.archiveId}));
    const backup=await sailQA.SaveArchive.snapshot();
    backup.account.revision=Number.MAX_SAFE_INTEGER;
    backup.account.coins=603;
    backup.storage={'lone-sail.preview-hotkeys':'0','lone-sail.volA':'.25'};
    return {backup,archiveId:sailQA.Ledger.state.archiveId,settled:localStorage.getItem(key)===null};
  });
  assert.equal(before.backup.account.fishMarket.hold.sardine.count,1);
  assert.ok(before.settled && !before.backup.account.fishMarket.receipts);
  const priorLogs=[];
  for (const tab of [page,observer]) {
    await tab.goto(game+'&scene=fishing-ledge');
    await tab.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await tab.evaluate(()=>{sailQA.render();sailQA.step(.03);});
    await tab.locator('#deck-tools-toggle').click();
    await tab.locator('#anchor-drop').click();
    const priorLog=await tab.evaluate(()=>history.state?.loneSailAnchorage?.position.logbook?.id);
    assert.ok(priorLog,'The old voyage is anchored with a journal checkpoint');
    assert.ok(!before.backup.account.logbook.voyages.some(entry=>entry.id===priorLog));
    priorLogs.push(priorLog);
  }
  const oldObserver=await observer.evaluate(()=>sailQA.Freight.owner);
  await page.locator('#save-import-file').setInputFiles({name:'captain.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(before.backup))});
  await confirmArchiveImport(page);
  const account=await page.evaluate(()=>({id:sailQA.Ledger.state.archiveId,coins:sailQA.Ledger.state.coins}));
  assert.notEqual(account.id,before.archiveId); assert.equal(account.coins,603);
  await observer.waitForFunction(({prior,id})=>window.sailQA?.rendererReady && sailQA.Ledger.loaded &&
    sailQA.Freight.owner!==prior && sailQA.Ledger.state.archiveId===id && sailQA.Ledger.state.coins===603,
    {prior:oldObserver,id:account.id},{polling:100,timeout:90000});
  for (const tab of [page,observer]) {
    const voyage=await tab.evaluate(async()=>{
      sailQA.render();sailQA.step(.03);
      await sailQA.VoyageLog.flush(true);
      return {anchor:sailQA.Anchorage.point,checkpoint:history.state?.loneSailAnchorage,position:history.state?.loneSailPosition,
        id:sailQA.VoyageLog.id,logIds:sailQA.Ledger.state.logbook.voyages.map(entry=>entry.id)};
    });
    assert.ok(!voyage.anchor && !voyage.checkpoint && !voyage.position,'An imported account must discard the previous anchor and position');
    assert.ok(voyage.id && !priorLogs.includes(voyage.id) && !priorLogs.some(id=>voyage.logIds.includes(id)));
  }
  assert.deepEqual(await observer.evaluate(()=>[sailQA.UI.previewHotkeys,sailQA.byId('volA').value,localStorage.getItem('lone-sail.ship')]),[false,'0.25',null]);
  // This tab missed the broadcast. Its rejected stale write must trigger a new
  // document, even when the browser is withholding animation frames from it.
  await Promise.all([owner.waitForEvent('domcontentloaded',{timeout:90000}),owner.evaluate(()=>{
    const cargo=sailQA.Freight.current(); cargo.elapsed=8181; sailQA.Freight.sinceSave=5; sailQA.Freight.checkpoint();
  })]);
  await owner.waitForFunction(({prior,id})=>window.sailQA?.rendererReady && sailQA.Ledger.loaded && sailQA.Freight.owner!==prior &&
    sailQA.Ledger.state.archiveId===id,{prior:oldOwner,id:account.id},{polling:100,timeout:90000});
  const after=await page.evaluate(async prior=>{
    // A slip from the previous voyage can appear after the replacing transaction.
    localStorage.setItem(sailQA.FishMarket.receiptPrefix+'late',JSON.stringify({species:'sardine',value:5,archiveId:prior}));
    await sailQA.FishMarket.restore(); await sailQA.Ledger.change(d=>{d.coins++;});
    return [sailQA.Ledger.state.freight.cargo.elapsed,sailQA.Ledger.state.freight.cargo.owner,sailQA.Ledger.state.archiveId,
      sailQA.Ledger.state.coins,sailQA.Ledger.state.fishMarket.hold.sardine.count,localStorage.getItem(sailQA.FishMarket.receiptPrefix+'late')];
  },before.archiveId);
  assert.equal(after[0],before.backup.account.freight.cargo.elapsed);
  assert.notEqual(after[1],oldOwner);
  assert.deepEqual(after.slice(1),[after[2],after[2],604,1,null]);
}

async function repairDamagedAccount(browser) {
  const context=await browser.newContext(), page=await voyage(context);
  const backup=await page.evaluate(async()=>{
    await sailQA.Ledger.change(d=>{d.coins=513;});
    const archive=await sailQA.SaveArchive.snapshot();
    await new Promise((resolve,reject)=>{
      const tx=sailQA.Ledger.db.transaction('accounts','readwrite'), store=tx.objectStore('accounts');
      store.put({coins:-1,original:'preserve'},'captain');
      store.put('original photograph with unknown owner','photo:orphan');
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
    });
    return archive;
  });
  await page.reload(); await page.waitForFunction(()=>window.sailQA?.Ledger.damagedAccount);
  await assert.rejects(page.evaluate(b=>sailQA.SaveArchive.apply({version:1,format:b.format,account:{coins:45}},false),backup),/完整备份/);
  await page.locator('#save-import-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await confirmArchiveImport(page);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),513);
  assert.match(await page.locator('#save-status').textContent(),/存档已恢复/);
  const recovered=await page.evaluate(async()=>{
    const get=key=>new Promise((resolve,reject)=>{
      const req=sailQA.Ledger.db.transaction('accounts').objectStore('accounts').get(key);
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    await sailQA.Ledger.change(d=>{d.coins++;});
    return [sailQA.Ledger.state.coins,await get('recovery:'+sailQA.Ledger.state.archiveId+':captain'),await get('photo:orphan')];
  });
  assert.deepEqual(recovered,[514,{coins:-1,original:'preserve'},'original photograph with unknown owner']);
  await context.close();
}

async function lostConnection(browser) {
  const context=await browser.newContext();
  // Chrome starts the reopen while its own clear is still tearing the origin down and
  // fails it with "connection was closed". Hold the reopen until the clear has finished.
  await context.addInitScript(()=>{
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(...args) {
      if (!window.holdOpen) return open.apply(this,args);
      const req={};
      setTimeout(()=>{
        const real=open.apply(this,args);
        for (const type of ['blocked','upgradeneeded','error','success'])
          real['on'+type]=event=>{req.result=real.result; req.error=real.error; req['on'+type]?.(event);};
      },500);
      return req;
    };
  });
  const page=await voyage(context);
  try {
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=641;}));
    // Chrome has no switch that drops one connection and keeps the data, so clearing the
    // origin's IndexedDB is how the browser is made to close the ledger's connection.
    await page.evaluate(()=>{window.holdOpen=true;});
    await (await context.newCDPSession(page)).send('Storage.clearDataForOrigin',{origin:'file://',storageTypes:'indexeddb'});
    await page.evaluate(()=>sailQA.Ledger.change(d=>{d.coins=777;}));
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),777,'A write after the browser closed the connection survives a reload');
  } finally {await context.close();}
}

(async()=>{
  const browser=await launchBrowser();
  try {
    await unavailableDatabase(browser);
    await classicFleetMigration(browser);
    await capeLayoutMigration(browser);
    const context=await browser.newContext({viewport:{width:800,height:600}}), page=await voyage(context);
    await failedWrites(page); await restoredTabs(context,page);
    await context.close(); await repairDamagedAccount(browser); await lostConnection(browser);
    console.log('Verified database denial, damaged account repair, rollback after storage failures, fish receipts, active voyages across restored tabs and a ledger the browser closed.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
