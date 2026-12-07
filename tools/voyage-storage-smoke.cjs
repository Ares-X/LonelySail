'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(qaGamePath()).href+'?test';

async function ready(page) {
  await page.goto(game);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  await page.evaluate(()=>sailQA.render());
}

async function verifyWatch(page) {
  await page.keyboard.press('k');
  await page.locator('[data-fog-action="start"]').click();
  await page.waitForFunction(()=>sailQA.FogVoyage.live?.stage==='out' && !sailQA.FogVoyage.busy);
  const result=await page.evaluate(async()=>{
    const photo={id:'older-watch',title:'鲸',water:'公海',clock:'06:05',image:'data:image/jpeg;base64,older-photo'};
    // Populate the previous persisted layout before the next checkpoint.
    const db=sailQA.Ledger.db, account=structuredClone(sailQA.Ledger.state); account.journal.photos=[photo]; account.revision++;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('accounts','readwrite'); tx.objectStore('accounts').put(account,'captain');
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
    });
    await sailQA.Ledger.reload();
    const writes=[], put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      writes.push([key,key==='captain' && value.journal.photos.some(p=>'image' in p)]);
      return put.call(this,value,key);
    };
    try {await sailQA.FogVoyage.save(); await sailQA.FogVoyage.save();} finally {IDBObjectStore.prototype.put=put;}
    const storedPhoto=sailQA.Ledger.state.journal.photos[0];
    const image=await sailQA.Naturalist.readImage(storedPhoto);
    await sailQA.FogVoyage.act('rest');
    const saved=structuredClone(sailQA.FogVoyage.book.active);
    const rejected=[];
    for (const field of ['log','boat','crew','route']){
      await sailQA.Ledger.change(d=>{
        const bad=structuredClone(saved); bad.owner='other-watch';
        if (field==='route') {bad.stage='escort';bad.route='unmapped';} else delete bad[field];
        d.fogVoyage.active=bad;
      });
      const revision=sailQA.Ledger.state.revision;
      try {await sailQA.FogVoyage.act('resume');} catch (error) {
        rejected.push([/航簿/.test(error.message),sailQA.Ledger.state.revision===revision,sailQA.FogVoyage.book.active.owner==='other-watch']);
      }
    }
    await sailQA.Ledger.change(d=>{d.fogVoyage.active=saved;});
    sailQA.Boat.x+=70; sailQA.Weather.hour=(saved.boat.hour+6)%24;
    sailQA.Spray.emit([sailQA.Boat.x,0,sailQA.Boat.z],[0,1,0],1,1,1,.5);
    sailQA.Fish.rings.push({x:sailQA.Boat.x,z:sailQA.Boat.z}); sailQA.Schools.list.push({x:sailQA.Boat.x,z:sailQA.Boat.z});
    const jump=Math.abs(sailQA.Weather.absX()-saved.boat.x);
    await sailQA.FogVoyage.act('resume');
    return {writes,image,metadata:!('image' in storedPhoto),rejected,jump,
      restored:Math.abs(sailQA.Weather.absX()-saved.boat.x)<.001 && sailQA.Weather.hour===saved.boat.hour,
      stale:sailQA.Schools.list.length+sailQA.Fish.rings.length+sailQA.Spray.p.filter((v,i)=>i%4===3 && v>0).length};
  });
  assert.deepEqual(result.writes,[['photo:older-watch',false],['captain',false],['captain',false]]);
  assert.ok(result.metadata && result.image==='data:image/jpeg;base64,older-photo');
  assert.deepEqual(result.rejected,Array.from({length:4},()=>[true,true,true]));
  assert.ok(result.jump>0 && result.jump<512 && result.restored && !result.stale);
}

async function verifyFishLog(context,page) {
  await page.evaluate(()=>localStorage.setItem(sailQA.Fishing.logPrefix+'previous-watch',JSON.stringify({scad:{count:2,bestLength:.35,bestWeight:.55}})));
  const second=await context.newPage(); await ready(second);
  await Promise.all([page,second].map((p,i)=>p.evaluate(async i=>{
    const note={at:100+i,hour:6,length:.4,weight:.7,ground:'coast',period:'dawn',weather:'clear',bait:'worm',method:'float',rod:'shore'};
    const fish={species:sailQA.Fishing.species.find(f=>f.id==='scad'),weight:note.weight};
    // One released and one retained specimen share a species; both tabs write at once.
    await sailQA.FishMarket.recordCatch(sailQA.FishMarket.receiptPrefix+'tab-'+i,fish,note,i===1);
  },i)));
  await ready(page);
  const logs=await page.evaluate(async()=>{
    const key=sailQA.FishMarket.receiptPrefix+'broken', raw='{broken'; localStorage.setItem(key,raw);
    await sailQA.FishMarket.restore(); await sailQA.FishMarket.restore(); sailQA.Fishing.readLog();
    const m=sailQA.Ledger.state.fishMarket;
    const rejected=await new Promise((resolve,reject)=>{
      const req=sailQA.Ledger.db.transaction('accounts').objectStore('accounts').get('rejected-fish:broken');
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
    return {count:sailQA.Fishing.records.scad.count,persisted:m.log.scad.count,kept:m.hold.scad.count,
      legacy:Object.keys(localStorage).filter(k=>k.startsWith(sailQA.Fishing.logPrefix)),
      pending:Object.keys(localStorage).filter(k=>k.startsWith(sailQA.FishMarket.receiptPrefix)),
      rejected};
  });
  assert.deepEqual(logs,{count:4,persisted:2,kept:1,legacy:['lone-sail.fishing-log.previous-watch'],pending:[],rejected:'{broken'});
}

async function verifyQuotaFallback(page) {
  const result=await page.evaluate(async()=>{
    sailQA.FishingHUD.openBook(false);
    const fish={species:sailQA.Fishing.species.find(f=>f.id==='mackerel'),length:.4,weight:.7,
      bite:{hour:6,ground:'coast',period:'dawn',weather:'clear',bait:'worm',method:'float',rod:'shore'}};
    const {key,note}=sailQA.Fishing.logCatch(fish);
    const store=Storage.prototype, set=store.setItem, remove=store.removeItem, put=IDBObjectStore.prototype.put;
    const otherKey=sailQA.FishMarket.receiptPrefix+'waiting-for-cleanup';
    try {
      store.removeItem=function(k){
        if (k===otherKey) throw new DOMException('cleanup blocked','SecurityError');
        return remove.call(this,k);
      };
      const scad={...fish,species:sailQA.Fishing.species.find(f=>f.id==='scad')};
      await sailQA.FishMarket.recordCatch(otherKey,scad,note,false);
    } finally {store.removeItem=remove;}
    let failed, stillPending, published;
    try {
      store.setItem=function(k,value){
        if (k===key) throw new DOMException('storage is full','QuotaExceededError');
        return set.call(this,k,value);
      };
      IDBObjectStore.prototype.put=function(value,k){
        if (k==='captain') throw Error('abort catch write');
        return put.call(this,value,k);
      };
      try {await sailQA.FishMarket.recordCatch(key,fish,note,true);} catch (error) {failed=error.message;}
      stillPending=sailQA.Fishing.pendingNotes.has(key);
      IDBObjectStore.prototype.put=put;
      addEventListener('ledgerchange',()=>{
        published=document.querySelector('#fish-records [data-species=mackerel]').textContent;
      },{once:true});
      await sailQA.FishMarket.recordCatch(key,fish,note,true);
    } finally {store.setItem=set; IDBObjectStore.prototype.put=put;}
    const market=sailQA.Ledger.state.fishMarket;
    const receiptKept=market.receipts.length===1 && market.receipts[0]===otherKey;
    await sailQA.FishMarket.restore(); await sailQA.FishMarket.settle([otherKey]);
    return {failed,stillPending,published,queued:sailQA.Fishing.pendingNotes.has(key),slip:localStorage.getItem(key),
      receiptKept,receipts:sailQA.Ledger.state.fishMarket.receipts,otherSlip:localStorage.getItem(otherKey),
      otherCreditedOnce:sailQA.Ledger.state.fishMarket.log.scad.count===market.log.scad.count,
      logged:market.log.mackerel.count,held:market.hold.mackerel.count};
  });
  assert.equal(result.failed,'abort catch write'); assert.ok(result.stillPending);
  assert.match(result.published,/已钓 1 尾/);
  assert.ok(result.receiptKept && result.otherCreditedOnce); assert.equal(result.otherSlip,null);
  assert.deepEqual([result.queued,result.slip,result.receipts,result.logged,result.held],[false,null,[],1,1]);
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext(), page=await context.newPage(), errors=[];
    context.on('weberror',error=>errors.push(error.error().message));
    await ready(page); await verifyWatch(page); await verifyFishLog(context,page); await verifyQuotaFallback(page); assert.deepEqual(errors,[]);
    console.log('Validated old albums, repeated checkpoints, corrupt watches, short-range travel, two-tab fish receipts and quota fallback.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
