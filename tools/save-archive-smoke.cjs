'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.join(__dirname,'..','lone_sail_v2.html')).href+'?test';

async function voyage(context) {
  const page=await context.newPage();
  await page.goto(game);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded);
  return page;
}

async function unavailableDatabase(browser) {
  const context=await browser.newContext();
  await context.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('access denied');}}));
  const page=await context.newPage();
  let downloaded=false;
  page.on('download',()=>{downloaded=true;});
  await page.goto(game);
  await page.evaluate(()=>SaveArchive.exportFile());
  assert.match(await page.locator('#save-status').textContent(),/导出失败.*access denied/);
  await assert.rejects(page.evaluate(()=>SaveArchive.apply({
    format:SaveArchive.format,version:SaveArchive.version,account:Ledger.fresh(),storage:{}
  },false)),/access denied/);
  assert.equal(downloaded,false);
  await context.close();
}

async function failedWrites(page) {
  const result=await page.evaluate(async()=>{
    await Ledger.change(d=>{d.coins=914;});
    localStorage.setItem('lone-sail.ship','junk');
    localStorage.setItem('lone-sail.volA','.4');
    localStorage.setItem('other-app','preserve');
    const original=SaveArchive.settings(), backup=await SaveArchive.snapshot();
    backup.account.coins=391;
    backup.storage={'lone-sail.volA':'.8','lone-sail.volM':'.3'};
    const unchanged=async()=>{
      await Ledger.reload();
      const current=SaveArchive.settings();
      return Ledger.state.coins===914 && Object.keys(current).length===Object.keys(original).length &&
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
          if (k==='lone-sail.volM') throw new DOMException('quota fixture','QuotaExceededError');
          return set.call(this,k,v);
        };
        if (failure==='writes denied') store.setItem=function(){throw new DOMException('denied fixture','SecurityError');};
        if (failure==='reads denied') store.getItem=function(){throw new DOMException('denied fixture','SecurityError');};
        if (failure==='idb abort') db.put=function(value,k){
          const req=put.call(this,value,k);
          if (k==='captain') req.addEventListener('success',()=>this.transaction.abort());
          return req;
        };
        await SaveArchive.apply(data,false);
      } catch (err) {outcomes.push([failure,err.message]);}
      finally {store.getItem=get;store.setItem=set;db.put=put;}
      if (!await unchanged()) throw Error('restore modified existing data after '+failure);
    }
    await SaveArchive.apply(backup,false);
    return {outcomes,coins:Ledger.state.coins,unchangedShip:localStorage.getItem('lone-sail.ship')};
  });
  assert.equal(result.outcomes.length,6);
  assert.equal(result.coins,391);
  assert.equal(result.unchangedShip,'junk');
}

async function restoredTabs(context,page) {
  const owner=await voyage(context), observer=await voyage(context);
  await owner.evaluate(()=>Freight.start('mail'));
  await page.waitForFunction(()=>Ledger.state.freight.cargo?.kind==='mail');
  const oldOwner=await owner.evaluate(()=>{
    // Simulate a background tab that misses the notification and writes before resuming.
    Ledger.channel.close(); Ledger.channel=null; Ledger.sync=()=>{};
    return Freight.owner;
  });
  const before=await page.evaluate(async()=>{
    const key=FishMarket.receiptPrefix+'before-export';
    localStorage.setItem(key,JSON.stringify({species:'sardine',value:5,archiveId:Ledger.state.archiveId,cargoLoss:Ledger.state.navigation.cargoLoss}));
    const backup=await SaveArchive.snapshot();
    backup.account.revision=Number.MAX_SAFE_INTEGER;
    backup.account.coins=603;
    backup.storage={'lone-sail.preview-hotkeys':'0','lone-sail.volA':'.25'};
    return {backup,archiveId:Ledger.state.archiveId,settled:localStorage.getItem(key)===null};
  });
  assert.equal(before.backup.account.fishMarket.hold.sardine.count,1);
  assert.ok(before.settled && !before.backup.account.fishMarket.receipts);
  const oldObserver=await observer.evaluate(()=>Freight.owner);
  await page.evaluate(data=>SaveArchive.apply(data,false),before.backup);
  await observer.waitForFunction(prior=>window.GAME && Ledger.loaded && Freight.owner!==prior && Ledger.state.coins===603,oldObserver);
  assert.deepEqual(await observer.evaluate(()=>[UI.previewHotkeys,byId('volA').value,Boat.ship.id]),[false,'0.25','sloop']);
  await owner.evaluate(()=>{
    const cargo=Freight.current(); cargo.elapsed=8181; Freight.sinceSave=5; Freight.checkpoint();
  });
  await owner.waitForFunction(prior=>window.GAME && Ledger.loaded && Freight.owner!==prior,oldOwner);
  const after=await page.evaluate(async prior=>{
    // A slip from the previous voyage can appear after the replacing transaction.
    localStorage.setItem(FishMarket.receiptPrefix+'late',JSON.stringify({species:'sardine',value:5,archiveId:prior}));
    await FishMarket.restore(); await Ledger.change(d=>{d.coins++;});
    return [Ledger.state.freight.cargo.elapsed,Ledger.state.freight.cargo.owner,Ledger.state.archiveId,
      Ledger.state.coins,Ledger.state.fishMarket.hold.sardine.count,localStorage.getItem(FishMarket.receiptPrefix+'late')];
  },before.archiveId);
  assert.equal(after[0],before.backup.account.freight.cargo.elapsed);
  assert.notEqual(after[1],oldOwner);
  assert.deepEqual(after.slice(1),[after[2],after[2],604,1,null]);
}

async function repairDamagedAccount(browser) {
  const context=await browser.newContext(), page=await voyage(context);
  const backup=await page.evaluate(async()=>{
    await Ledger.change(d=>{d.coins=513;});
    const archive=await SaveArchive.snapshot();
    await new Promise((resolve,reject)=>{
      const tx=Ledger.db.transaction('accounts','readwrite'), store=tx.objectStore('accounts');
      store.put({coins:-1,original:'preserve'},'captain');
      store.put('original photograph with unknown owner','photo:orphan');
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
    });
    return archive;
  });
  await page.reload(); await page.waitForFunction(()=>Ledger.damagedAccount);
  await assert.rejects(page.evaluate(b=>SaveArchive.apply({...b,version:1},false),backup),/版本.*不兼容/);
  await page.locator('#save-import-file').setInputFiles({name:'restore.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await page.locator('#decision-accept').click();
  await page.waitForFunction(()=>window.GAME && Ledger.loaded && Ledger.state.coins===513);
  assert.match(await page.locator('#save-status').textContent(),/存档已恢复/);
  const recovered=await page.evaluate(async()=>{
    const get=key=>new Promise((resolve,reject)=>{
      const req=Ledger.db.transaction('accounts').objectStore('accounts').get(key);
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    await Ledger.change(d=>{d.coins++;});
    return [Ledger.state.coins,await get('recovery:'+Ledger.state.archiveId+':captain'),await get('photo:orphan')];
  });
  assert.deepEqual(recovered,[514,{coins:-1,original:'preserve'},'original photograph with unknown owner']);
  await context.close();
}

async function isolatedProgress(browser) {
  const context=await browser.newContext(), page=await voyage(context);
  await page.evaluate(async()=>{
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open('lone-sail.harbour',1);
      open.onupgradeneeded=()=>open.result.createObjectStore('accounts');
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result, tx=db.transaction('accounts','readwrite');
        tx.objectStore('accounts').put({coins:912,freight:{completed:8}},'captain');
        tx.oncomplete=()=>{db.close();resolve();}; tx.onabort=()=>reject(tx.error);
      };
    });
    localStorage.setItem('lone-sail.ship','black-pearl');
    localStorage.setItem('lone-sail.fishing-log.old',JSON.stringify({scad:{count:3,bestLength:.36}}));
    localStorage.setItem('lone-sail.pending-fish.old',JSON.stringify({species:'sardine',value:5}));
    localStorage.setItem('lone-sail.fishing-target','scad@coast@.5');
  });
  await page.reload();
  await page.waitForFunction(()=>window.GAME && Ledger.loaded);
  const booted=await page.evaluate(async()=>{
    const backup=await SaveArchive.snapshot();
    return {coins:Ledger.state.coins,ship:Boat.ship.id,completed:Ledger.state.freight.completed,
      fish:Object.keys(Fishing.records),target:localStorage.getItem(FishingHUD.targetKey),
      hold:Ledger.state.fishMarket.hold,settings:Object.keys(backup.storage),version:backup.version,
      oldShip:localStorage.getItem('lone-sail.ship'),oldFish:localStorage.getItem('lone-sail.pending-fish.old')!==null};
  });
  assert.deepEqual(booted,{coins:120,ship:'sloop',completed:0,fish:[],target:null,hold:{},settings:[],version:3,
    oldShip:'black-pearl',oldFish:true});
  for (const version of [1,2]) {
    await assert.rejects(page.evaluate(async version=>SaveArchive.apply({...await SaveArchive.snapshot(),version},false),version),/版本.*不兼容/);
  }
  const preview=await context.newPage();
  await preview.goto(game+'&scene=15');
  await preview.waitForFunction(()=>window.GAME && Ledger.loaded);
  await preview.evaluate(()=>Ledger.change(d=>{d.coins=817;}));
  await assert.rejects(preview.evaluate(()=>SaveArchive.snapshot()),/正式航程/);
  await page.evaluate(()=>Ledger.reload());
  assert.equal(await page.evaluate(()=>Ledger.state.coins),120);
  assert.notEqual(await page.evaluate(()=>Ledger.db.name),await preview.evaluate(()=>Ledger.db.name));
  await context.close();
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    await unavailableDatabase(browser); await isolatedProgress(browser);
    const context=await browser.newContext(), page=await voyage(context);
    await failedWrites(page); await restoredTabs(context,page);
    await context.close(); await repairDamagedAccount(browser);
    console.log('Verified old-campaign and preview isolation, database denial, damaged account repair, storage rollback, fish receipts and active voyages across restored tabs.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
