'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.join(__dirname,'..','lonelysail.html')).href;

async function album(page) {
  if (!await page.locator('#port-office').isVisible()) await page.locator('#port-open').click();
  await page.locator('[data-office=journal]').click();
  await page.locator('#nature-open').waitFor();
}
async function log(page) {
  await album(page);
  await page.getByRole('button',{name:'航海日志',exact:true}).click();
  await page.locator('#voyage-log-search').waitFor();
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:1024,height:650},offline:true,acceptDownloads:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(game+'?test&scene=15');
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    await page.evaluate(()=>Shipyard.personalize(Boat.ship,{name:'听潮号'}));
    await page.evaluate(()=>{GAME.render(); GAME.step(1/30);});
    await page.waitForFunction(()=>Ledger.state.logbook.voyages[0]?.events[0]?.id==='departure');

    // Normal photo path records a real whale above water and commits the JPEG
    // and observation together.
    await album(page);
    await page.locator('#nature-open').click();
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>Ledger.state.journal.photos.length===1);
    assert.deepEqual(await page.evaluate(()=>[Ledger.state.logbook.voyages[0].ship,Ledger.state.journal.photos[0].ship]),['听潮号','听潮号']);
    await page.locator('#nature-stow').click();
    await album(page);
    await page.getByRole('button',{name:/制作明信片/}).click();
    await page.waitForFunction(()=>!document.getElementById('postcard-download')?.disabled);
    await page.locator('#postcard-message').fill('天亮时看见鲸息。\n风停时还想回来。');
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#postcard-download').click()]);
    const bytes=await fs.readFile(await download.path());
    assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
    assert.equal(bytes.readUInt32BE(16),800);
    assert.equal(bytes.readUInt32BE(20),610);
    if (process.env.JOURNAL_CAPTURES) {
      await fs.writeFile(path.join(process.env.JOURNAL_CAPTURES,'postcard.png'),bytes);
      await page.screenshot({path:path.join(process.env.JOURNAL_CAPTURES,'postcard-editor.png')});
    }

    await log(page);
    const entries=page.locator('.voyage-log-history li');
    assert.equal(await entries.count(),2);
    assert.match(await entries.last().textContent(),/记下鲸/);
    await page.locator('.voyage-log-history textarea').fill('清晨遇见鲸，回航再去寻它。');
    await page.getByRole('button',{name:'保存笔记'}).click();
    await page.waitForFunction(()=>Ledger.state.logbook.voyages[0]?.note.includes('清晨遇见鲸'));
    await page.locator('#voyage-log-search').fill('没有这趟航行');
    assert.equal(await entries.count(),0);
    await page.locator('#voyage-log-search').fill('清晨遇见鲸');
    assert.equal(await entries.count(),2);
    await page.locator('#voyage-log-search').fill('');
    if (process.env.JOURNAL_CAPTURES) {
      await page.screenshot({path:path.join(process.env.JOURNAL_CAPTURES,'voyage-log.png')});
    }
    await entries.last().getByRole('button',{name:'在海图标记'}).click();
    await page.locator('#chart').waitFor();
    const mark=await page.evaluate(()=>({name:Chart.target.name,
      x:Chart.target.x,z:Chart.target.z,photo:Ledger.state.journal.photos[0],pilot:PassagePilot.target}));
    assert.match(mark.name,/记下鲸/);
    assert.equal(mark.x,mark.photo.x);
    assert.equal(mark.z,mark.photo.z);
    assert.equal(mark.pilot,null);
    const sampled=await page.evaluate(async()=>{
      const home=HARBOURS.find(port=>port.id==='home');
      Waves.originX=home.x+Globe.width-Boat.x;
      Waves.originZ=home.z-Boat.z;
      Weather.cur.lightning=.9;
      S.dist=615;
      const revision=Ledger.state.revision;
      for (let i=0;i<12;i++) {
        S.simT+=2;
        VoyageLog.update();
        VoyageLog.update();
      }
      const beforeFlush=Ledger.state.revision;
      await VoyageLog.flush(true);
      const row=Ledger.state.logbook.voyages[0];
      return {revision,beforeFlush,distance:row.distance,labels:row.events.map(e=>e.label)};
    });
    assert.equal(sampled.revision,sampled.beforeFlush,'连续采样不逐帧写存档');
    assert.equal(sampled.distance,615);
    assert.equal(sampled.labels.filter(label=>label.startsWith('驶入起航港')).length,1);
    assert.equal(sampled.labels.filter(label=>label.startsWith('航过')).length,1);
    assert.equal(sampled.labels.filter(label=>label==='海况转为雷暴').length,1);
    const archived=await page.evaluate(async()=>{
      VoyageLog.add('watch:first','开始值更');
      const writing=VoyageLog.flush(true);
      VoyageLog.add('watch:next','交班');
      const snapshot=await SaveArchive.snapshot();
      await writing;
      return snapshot.account.logbook.voyages[0].events.filter(e=>e.id.startsWith('watch:')).map(e=>e.id);
    });
    assert.deepEqual(archived,['watch:first','watch:next'],'备份包含正在落盘和随后记录的航程事件');
    await page.reload();
    await page.waitForFunction(()=>window.GAME && Ledger.loaded);
    await log(page);
    assert.match(await page.locator('.voyage-log-history textarea').first().inputValue(),/清晨遇见鲸/);
    await page.evaluate(()=>Ledger.change(draft=>{
      const event=draft.logbook.voyages[0].events.find(e=>e.id.startsWith('photo:'));
      event.label='拍下鲸息';
    }));
    await page.locator('#voyage-log-search').fill('记下鲸息');
    await page.locator('.voyage-log-history li').filter({hasText:'记下鲸息'}).waitFor();
    assert.equal(await page.evaluate(()=>Ledger.state.logbook.voyages[0].events.find(e=>e.id.startsWith('photo:')).label),'拍下鲸息');
    await page.locator('#voyage-log-search').fill('');

    const persistence=await page.evaluate(async()=>{
      const book=Ledger.state.logbook;
      const old=Ledger.fresh(); delete old.logbook;
      const oldAccount=Ledger.readAccount(old);
      const legacyHasEntries=oldAccount.logbook.voyages.length;
      const backup=await SaveArchive.snapshot();
      const parsed=SaveArchive.parse(JSON.stringify(backup));
      // Simulate a fresh record batch and a replay of exactly that batch.
      const copy=structuredClone(book);
      const data=structuredClone(copy.voyages[0]);
      VoyageLog.merge(copy,data); VoyageLog.merge(copy,data);
      const dedup=copy.voyages[0].events.length===book.voyages[0].events.length;
      const capped={voyages:[]};
      for (let i=0;i<30;i++) VoyageLog.merge(capped,{...data,id:'17-19-'+i,started:data.started+i,
        events:Array.from({length:42},(_,j)=>({...data.events[0],id:'test:'+j}))});
      VoyageLog.validate(capped);
      const here=VoyageLog.position();
      Waves.originX+=Globe.width;
      const there=VoyageLog.position();
      Waves.originX-=Globe.width;
      await Ledger.change(draft=>{ draft.logbook.voyages[0].note='临时笔记'; });
      await SaveArchive.apply(backup,false);
      return {legacyHasEntries,note:parsed.account.logbook.voyages[0].note,
        restored:Ledger.state.logbook.voyages[0].note, voyages:capped.voyages.length,events:capped.voyages[0].events.length,
        originals:parsed.account.journal.photos[0].image.startsWith('data:image/jpeg;base64,'),
        dedup,wrapped:here.x===there.x && here.z===there.z};
    });
    assert.equal(persistence.legacyHasEntries,0);
    assert.match(persistence.note,/清晨遇见鲸/);
    assert.equal(persistence.restored,persistence.note);
    assert.equal(persistence.voyages,24);
    assert.equal(persistence.events,36);
    assert.ok(persistence.originals && persistence.dedup && persistence.wrapped);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({photo:mark.name,postcardBytes:bytes.length,entries:2,persistence}));
    await context.close();
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
