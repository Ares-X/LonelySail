'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const file=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function voyage(context,scene='') {
  const page=await context.newPage();
  await page.goto(file+'?test'+scene);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded);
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
  return page.evaluate(async()=>Promise.all(Ledger.state.journal.photos.map(async entry=>[entry.id,await Naturalist.readImage(entry)])));
}

async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const source=await browser.newContext({viewport:{width:1024,height:640}});
    const preview=await voyage(source,'&scene=15');
    await openAlbum(preview);
    await preview.locator('#nature-open').click(); await preview.locator('#nature-shutter').click();
    await preview.waitForFunction(()=>!Naturalist.saving && Ledger.state.journal.photos.length===1);
    const [photo]=await readAlbum(preview);
    const page=await voyage(source);
    assert.deepEqual(await readAlbum(page),[],'scene photos belong to the scene archive');
    await page.evaluate(([id,image])=>Ledger.change(d=>d.journal.photos.push({id,image,title:'鲸',
      water:'外海',clock:'13:00'})),photo);
    // Simulate a persisted change that the current page has not read.
    await page.evaluate(async ([id,image])=>{
      await new Promise((resolve,reject)=>{
        const tx=Ledger.db.transaction('accounts','readwrite'),store=tx.objectStore('accounts'),req=store.get('captain');
        req.onsuccess=()=>{
          const account=req.result,second={...account.journal.photos[0],id:'second-'+id};
          store.put(image,'photo:'+second.id);
          account.coins=271; account.journal.photos.push(second); store.put(account,'captain');
        };
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
      });
    },photo);
    await openBackup(page);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#save-export').click()]);
    const bytes=await fs.readFile(await download.path()), backup=JSON.parse(bytes);
    assert.equal(backup.account.coins,271,'export must read the persisted account');
    assert.deepEqual(backup.account.journal.photos.map(p=>[p.id,p.image]),[photo,['second-'+photo[0],photo[1]]]);
    assert.equal(backup.version,3);
    await source.close();

    const fresh=await browser.newContext({viewport:{width:1024,height:640}}), target=await voyage(fresh);
    assert.deepEqual(await readAlbum(target),[]);
    await target.evaluate(image=>Ledger.change(d=>d.journal.photos.push({id:'prior',title:'旧照片',water:'公海',clock:'01:02',image})),photo[1]);
    await openBackup(target);
    await target.locator('#save-import-file').setInputFiles({name:'sea.json',mimeType:'application/json',buffer:bytes});
    await target.locator('#decision[open]').waitFor();
    assert.match(await target.locator('#decision-message').innerText(),/相册/);
    await Promise.all([target.waitForEvent('load'),target.locator('#decision-accept').click()]);
    await target.waitForFunction(()=>window.GAME && Ledger.loaded);
    await openAlbum(target);
    const displayed=target.locator('.nature-album figure img[src]');
    await displayed.nth(1).waitFor();
    assert.ok(await displayed.evaluateAll(async images=>{
      for (const img of images) await img.decode();
      return images.length===2 && images.every(img=>img.naturalWidth>0);
    }));
    const restored=await readAlbum(target);
    assert.deepEqual(restored,[photo,['second-'+photo[0],photo[1]]]);
    assert.equal(await target.evaluate(()=>Naturalist.readImage({id:'prior'})),undefined);

    const old=structuredClone(backup);
    old.version=1; old.account.coins=93; delete old.account.journal.photos[0].image;
    await target.keyboard.press('Escape');
    await openBackup(target);
    await target.locator('#save-import-file').setInputFiles({
      name:'old-sea.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))
    });
    await target.waitForFunction(()=>byId('save-status').textContent.includes('版本'));
    assert.equal(await target.evaluate(()=>Ledger.state.coins),271);
    assert.deepEqual(await readAlbum(target),restored,'an obsolete archive must leave the local album');

    const invalid=structuredClone(backup);
    delete invalid.account.journal.photos[0].image;
    await assert.rejects(target.evaluate(data=>SaveArchive.apply(data,false),invalid),/相片|相册/);
    invalid.account.journal.photos[0].image='data:image/jpeg;base64,'+Buffer.from([255,216,255,0,255,217]).toString('base64');
    await assert.rejects(target.evaluate(data=>SaveArchive.apply(data,false),invalid),/相片|相册/);
    assert.equal(await target.evaluate(()=>Ledger.state.coins),271);
    assert.deepEqual(await readAlbum(target),restored,'invalid JPEGs must leave the database untouched');

    const single=structuredClone(backup); single.account.journal.photos.pop();
    await assert.rejects(target.evaluate(data=>Ledger.change((draft,store)=>{
      Naturalist.restoreArchiveAlbum(data.account,draft,store);
      throw Error('abort album replacement');
    }),single),/abort album replacement/);
    assert.deepEqual(await readAlbum(target),restored,'an aborted replacement must preserve every image row');
    await target.evaluate(data=>SaveArchive.apply(data,false),single);
    assert.deepEqual(await readAlbum(target),[photo],'current backups remain portable');
    assert.equal(await target.evaluate(id=>Naturalist.readImage({id}),'second-'+photo[0]),undefined);
    await target.evaluate(()=>Ledger.change((d,s)=>s.delete('photo:'+d.journal.photos[0].id)));
    await assert.rejects(target.evaluate(()=>SaveArchive.snapshot()),/相片|相册/);
    console.log('Verified a portable two-photo album across fresh profiles, preview isolation, rejection of old backups and damaged JPEGs, and image row replacement.');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
