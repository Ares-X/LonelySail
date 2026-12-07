'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const file=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function voyage(context) {
  const page=await context.newPage();
  await page.goto(file+'?test&scene=15');
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  return page;
}

async function openAlbum(page) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=journal]').click();
  await page.locator('#nature-open').waitFor();
}

async function openBackup(page) {
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#help-open').click();
  await page.locator('details').filter({has:page.locator('#save-export')}).locator('summary').click();
}

async function readAlbum(page) {
  return page.evaluate(async()=>Promise.all(sailQA.Ledger.state.journal.photos.map(async entry=>[entry.id,await sailQA.Naturalist.readImage(entry)])));
}

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const source=await browser.newContext({viewport:{width:1024,height:640}}), page=await voyage(source);
    await openAlbum(page);
    await page.locator('#nature-open').click(); await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>!sailQA.Naturalist.saving && sailQA.Ledger.state.journal.photos.length===1);
    await page.locator('#nature-stow').click();
    const [photo]=await readAlbum(page);
    // Leave a second JPEG in the old inline layout. The in-memory captain stays stale.
    await page.evaluate(async ([id,image])=>{
      await new Promise((resolve,reject)=>{
        const tx=sailQA.Ledger.db.transaction('accounts','readwrite'),store=tx.objectStore('accounts'),req=store.get('captain');
        req.onsuccess=()=>{
          const account=req.result,legacy={...account.journal.photos[0],id:'old-'+id,image};
          account.coins=271; account.journal.photos.push(legacy); store.put(account,'captain');
        };
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      });
    },photo);
    await openBackup(page);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#save-export').click()]);
    const bytes=await fs.readFile(await download.path()), backup=JSON.parse(bytes);
    assert.equal(backup.account.coins,271,'export must read the persisted account');
    assert.deepEqual(backup.account.journal.photos.map(p=>[p.id,p.image]),[photo,['old-'+photo[0],photo[1]]]);
    assert.equal(backup.version,3);
    await source.close();

    const fresh=await browser.newContext({viewport:{width:1024,height:640}}), target=await voyage(fresh);
    assert.deepEqual(await readAlbum(target),[]);
    await target.evaluate(image=>sailQA.Ledger.change(d=>d.journal.photos.push({id:'prior',title:'旧照片',water:'公海',clock:'01:02',image})),photo[1]);
    await openBackup(target);
    await target.locator('#save-import-file').setInputFiles({name:'sea.json',mimeType:'application/json',buffer:bytes});
    await target.locator('#decision[open]').waitFor();
    assert.match(await target.locator('#decision-message').innerText(),/图册/);
    await Promise.all([target.waitForEvent('load'),target.locator('#decision-accept').click()]);
    await target.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await openAlbum(target);
    const displayed=target.locator('.nature-album figure img[src]');
    await displayed.nth(1).waitFor();
    assert.ok(await displayed.evaluateAll(async images=>{
      for (const img of images) await img.decode();
      return images.length===2 && images.every(img=>img.naturalWidth>0);
    }));
    const restored=await readAlbum(target);
    assert.deepEqual(restored,[photo,['old-'+photo[0],photo[1]]]);
    assert.equal(await target.evaluate(()=>sailQA.Naturalist.readImage({id:'prior'})),undefined);

    const old=structuredClone(backup);
    old.version=1; old.account.coins=93; delete old.account.journal.photos[0].image;
    await target.keyboard.press('Escape');
    await openBackup(target);
    await target.locator('#save-import-file').setInputFiles({
      name:'old-sea.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))
    });
    await target.locator('#decision[open]').waitFor();
    assert.match(await target.locator('#decision-message').innerText(),/保留本机图册/);
    await target.locator('#decision button[value=cancel]').click();
    assert.equal(await target.evaluate(()=>sailQA.Ledger.state.coins),271);
    await target.evaluate(data=>sailQA.SaveArchive.apply(data,false),old);
    assert.equal(await target.evaluate(()=>sailQA.Ledger.state.coins),93);
    assert.deepEqual(await readAlbum(target),restored,'v1 missing images must retain the whole local album');
    delete old.account.journal;
    await target.evaluate(data=>sailQA.SaveArchive.apply(data,false),old);
    assert.deepEqual(await readAlbum(target),restored,'a missing v1 album must retain local photos');

    const invalid=structuredClone(backup);
    delete invalid.account.journal.photos[0].image;
    await assert.rejects(target.evaluate(data=>sailQA.SaveArchive.apply(data,false),invalid),/图册/);
    invalid.account.journal.photos[0].image='data:image/jpeg;base64,'+Buffer.from([255,216,255,0,255,217]).toString('base64');
    await assert.rejects(target.evaluate(data=>sailQA.SaveArchive.apply(data,false),invalid),/图册/);
    assert.equal(await target.evaluate(()=>sailQA.Ledger.state.coins),93);
    assert.deepEqual(await readAlbum(target),restored,'invalid JPEGs must leave the database untouched');

    old.account.journal={photos:[backup.account.journal.photos[0]]};
    await assert.rejects(target.evaluate(data=>sailQA.Ledger.change((draft,store)=>{
      sailQA.Naturalist.restoreArchiveAlbum(data.account,draft,store,true);
      throw Error('abort album replacement');
    }),old),/abort album replacement/);
    assert.deepEqual(await readAlbum(target),restored,'an aborted replacement must preserve every image row');
    await target.evaluate(data=>sailQA.SaveArchive.apply(data,false),old);
    assert.deepEqual(await readAlbum(target),[photo],'old inline backups remain portable');
    assert.equal(await target.evaluate(id=>sailQA.Naturalist.readImage({id}),'old-'+photo[0]),undefined);
    await target.evaluate(()=>sailQA.Ledger.change((d,s)=>s.delete('photo:'+d.journal.photos[0].id)));
    await assert.rejects(target.evaluate(()=>sailQA.SaveArchive.snapshot()),/图册/);
    console.log('Verified a portable two-photo album across fresh profiles, old inline and incomplete backups, damaged JPEG rejection, and removal of replaced image rows.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
