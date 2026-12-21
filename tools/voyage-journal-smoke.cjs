'use strict';
const {qaGameURL} = require('./qa-build.cjs');

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {waitForVoyageFrame}=require('./game-ready.cjs');
const {openBreezeDeparture}=require('./fleet-fixture.cjs');
const {runBrowserSmoke} = require('./browser.cjs');
const game=qaGameURL();

async function album(page) {
  if (!await page.locator('#port-office').isVisible()) await page.locator('#port-open').click();
  await page.locator('[data-office=journal]').click();
  await page.locator('#nature-open').waitFor();
}
async function log(page,label='航海日志') {
  await album(page);
  await page.getByRole('button',{name:label,exact:true}).click();
  await page.locator('#voyage-log-search').waitFor();
}

async function refreshWhileEditing(page,selector,text) {
  const field=page.locator(selector);
  await field.fill(text);
  await field.evaluate(input=>input.setSelectionRange(2,5,'backward'));
  await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.coins++;}));
  assert.equal(await field.inputValue(),text,'a ledger refresh must preserve the unsaved text');
  assert.deepEqual(await field.evaluate(input=>({
    focused:document.activeElement===input,
    selection:[input.selectionStart,input.selectionEnd,input.selectionDirection]
  })),{focused:true,selection:[2,5,'backward']},'editing can continue at the same selection');
}

async function dailyLog(browser,anchored) {
  const page=await browser.newPage({viewport:{width:1024,height:690},offline:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  if (anchored) {
    await page.goto(game+'?test&scene=fishing-ledge&seed=154');
    await waitForVoyageFrame(page);
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#anchor-drop').click();
    for (let i=1;i<=3;i++) {
      await page.evaluate(()=>sailQA.warm(.6));
      await page.locator('#anchor-rest').click();
      await page.locator('#decision-accept').click();
      await page.waitForFunction(n=>sailQA.Ledger.state.logbook.days?.length===n,i);
    }
  } else {
    await openBreezeDeparture(page,game+'?test');
    await page.locator('#launch').click();
    await page.evaluate(()=>sailQA.warm(.3));
    await page.locator('[data-person=test_keeper]').click();
    await page.locator('#story-next').click();
    await page.locator('#story-next').click();
    await page.locator('#story-choices button').first().click();
    await page.locator('#story-next').click();
    await page.waitForFunction(()=>sailQA.StoryRunner.idle);
    await page.keyboard.down('w');
    await page.evaluate(()=>sailQA.warm(28));
    await page.keyboard.up('w');
    await page.evaluate(()=>{sailQA.Weather.hour=23.93; sailQA.warm(9);});
    await page.waitForFunction(()=>sailQA.Ledger.state.logbook.days.length===1);
    await page.evaluate(()=>sailQA.VoyageSurvival.checkpoint(true));
  }
  const number=anchored?2:1, field='#voyage-note-day-'+number;
  for (const reload of [false,true]) {
    if (reload) {
      await page.reload();
      await waitForVoyageFrame(page);
      await page.evaluate(()=>sailQA.warm(.3));
    }
    await log(page);
    await page.getByRole('button',{name:'旧日志 · 后半本'}).click();
    const row=page.locator('.voyage-log-history details');
    assert.equal(await row.count(),1);
    if (anchored) {
      assert.match(await row.innerText(),/第1至3日.*未出海/);
      await page.locator('#journal-day').selectOption('1');
    } else {
      const words=await row.locator('p').first().innerText();
      for (const fact of ['起航港','云镜海','东','米','微风','测试守灯人']) assert.ok(words.includes(fact),words);
      assert.doesNotMatch(await row.innerText(),/钓得|捞起/);
    }
    if (reload) assert.equal(await page.locator(field).inputValue(),'潮过了，灯还在。');
    else {
      await refreshWhileEditing(page,field,'潮过了，灯还在。');
      await page.getByRole('button',{name:'保存笔记'}).click();
      await page.waitForFunction(n=>sailQA.Ledger.state.logbook.days[n-1].note,number);
    }
  }
  const saved=await page.evaluate(async()=>(await sailQA.SaveArchive.snapshot()).account.logbook.days);
  assert.equal(saved.length,anchored?3:1);
  assert.doesNotMatch(JSON.stringify(saved),/共行|未出海|见了测试/);
  if (anchored) assert.deepEqual(saved.map(day=>day.note),['','潮过了，灯还在。','']);
  else assert.deepEqual(saved[0].facts,['test_talked']);
  assert.deepEqual(errors,[]);
  await page.close();
}

runBrowserSmoke(async browser=>{
    const context=await browser.newContext({viewport:{width:1024,height:650},offline:true,acceptDownloads:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(game+'?test&scene=15');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await page.evaluate(()=>sailQA.Shipyard.personalize(sailQA.Boat.ship,{name:'听潮号'}));
    await page.evaluate(()=>{sailQA.render(); sailQA.step(1/30);});
    await page.waitForFunction(()=>sailQA.Ledger.state.logbook.voyages[0]?.events[0]?.id==='departure');

    // Normal photo path records a real whale above water and commits the JPEG
    // and observation together.
    await album(page);
    assert.equal(await page.getByText('图册里没有照片。',{exact:true}).count(),1);
    await page.locator('#nature-open').click();
    await page.locator('#nature-shutter').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.journal.photos.length===1);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.logbook.voyages[0].ship,sailQA.Ledger.state.journal.photos[0].ship]),['听潮号','听潮号']);
    await page.locator('#nature-stow').click();
    await album(page);
    assert.equal(await page.getByText('图册里没有照片。',{exact:true}).count(),0);
    await page.getByRole('button',{name:/制作明信片/}).click();
    await page.waitForFunction(()=>!document.getElementById('postcard-download')?.disabled);
    await refreshWhileEditing(page,'#postcard-message','天亮时看见鲸息。\n风停时还想回来。');
    await page.waitForFunction(()=>!document.getElementById('postcard-download')?.disabled);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#postcard-download').click()]);
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'lonely-sail-postcard-'));
    let bytes;
    try {
      const postcard=path.join(dir,'postcard.png');
      await download.saveAs(postcard);
      bytes=await fs.readFile(postcard);
    } finally {
      await fs.rm(dir,{recursive:true,force:true});
    }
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
    await refreshWhileEditing(page,'.voyage-log-history textarea','清晨遇见鲸，回航再去寻它。');
    await page.getByRole('button',{name:'保存笔记'}).click();
    await page.waitForFunction(()=>sailQA.Ledger.state.logbook.voyages[0]?.note.includes('清晨遇见鲸'));
    await refreshWhileEditing(page,'#voyage-log-search','没有这趟航行');
    assert.equal(await entries.count(),0);
    await page.locator('#voyage-log-search').fill('清晨遇见鲸');
    assert.equal(await entries.count(),2);
    await page.locator('#voyage-log-search').fill('');
    if (process.env.JOURNAL_CAPTURES) {
      await page.screenshot({path:path.join(process.env.JOURNAL_CAPTURES,'voyage-log.png')});
    }
    await entries.last().getByRole('button',{name:'在海图标记'}).click();
    await page.locator('#chart').waitFor();
    const mark=await page.evaluate(()=>({name:sailQA.Chart.target.name,
      x:sailQA.Chart.target.x,z:sailQA.Chart.target.z,photo:sailQA.Ledger.state.journal.photos[0],pilot:sailQA.PassagePilot.target}));
    assert.match(mark.name,/记下鲸/);
    assert.equal(mark.x,mark.photo.x);
    assert.equal(mark.z,mark.photo.z);
    assert.equal(mark.pilot,null);
    const sampled=await page.evaluate(async()=>{
      const home=sailQA.HARBOURS.find(port=>port.id==='home');
      sailQA.Waves.originX=home.x+sailQA.Globe.width-sailQA.Boat.x;
      sailQA.Waves.originZ=home.z-sailQA.Boat.z;
      sailQA.Weather.cur.lightning=.9;
      sailQA.S.dist=615;
      const revision=sailQA.Ledger.state.revision;
      for (let i=0;i<12;i++) {
        sailQA.S.simT+=2;
        sailQA.VoyageLog.update();
        sailQA.VoyageLog.update();
      }
      const beforeFlush=sailQA.Ledger.state.revision;
      await sailQA.VoyageLog.flush(true);
      const row=sailQA.Ledger.state.logbook.voyages[0];
      return {revision,beforeFlush,distance:row.distance,labels:row.events.map(e=>e.label)};
    });
    assert.equal(sampled.revision,sampled.beforeFlush,'连续采样不逐帧写存档');
    assert.equal(sampled.distance,615);
    assert.equal(sampled.labels.filter(label=>label.startsWith('驶入起航港')).length,1);
    assert.equal(sampled.labels.filter(label=>label.startsWith('航过')).length,1);
    assert.equal(sampled.labels.filter(label=>label==='海况转为雷暴').length,1);
    const archived=await page.evaluate(async()=>{
      sailQA.VoyageLog.add('watch:first','开始值更');
      const writing=sailQA.VoyageLog.flush(true);
      sailQA.VoyageLog.add('watch:next','交班');
      const snapshot=await sailQA.SaveArchive.snapshot();
      await writing;
      return snapshot.account.logbook.voyages[0].events.filter(e=>e.id.startsWith('watch:')).map(e=>e.id);
    });
    assert.deepEqual(archived,['watch:first','watch:next'],'备份包含正在落盘和随后记录的航程事件');
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    await log(page);
    assert.match(await page.locator('.voyage-log-history textarea').first().inputValue(),/清晨遇见鲸/);
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      const event=draft.logbook.voyages[0].events.find(e=>e.id.startsWith('photo:'));
      event.label='拍下鲸息';
    }));
    await page.locator('#voyage-log-search').fill('记下鲸息');
    await page.locator('.voyage-log-history li').filter({hasText:'记下鲸息'}).waitFor();
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.logbook.voyages[0].events.find(e=>e.id.startsWith('photo:')).label),'拍下鲸息');
    await page.locator('#voyage-log-search').fill('');

    const persistence=await page.evaluate(async()=>{
      const book=sailQA.Ledger.state.logbook;
      const backup=await sailQA.SaveArchive.snapshot();
      const parsed=sailQA.SaveArchive.parse(JSON.stringify(backup));
      // Simulate a fresh record batch and a replay of exactly that batch.
      const copy=structuredClone(book);
      const data=structuredClone(copy.voyages[0]);
      sailQA.VoyageLog.merge(copy,data); sailQA.VoyageLog.merge(copy,data);
      const dedup=copy.voyages[0].events.length===book.voyages[0].events.length;
      const capped={voyages:[]};
      for (let i=0;i<30;i++) sailQA.VoyageLog.merge(capped,{...data,id:'17-19-'+i,started:data.started+i,
        events:Array.from({length:42},(_,j)=>({...data.events[0],id:'test:'+j}))});
      sailQA.VoyageLog.validate(capped);
      const passage={voyages:[]};
      const record=(...ids)=>sailQA.VoyageLog.merge(passage,{...data,events:ids.map(id=>({...data.events[0],id}))});
      record('departure');
      for (let i=1;i<=70;i++) {
        record('leg:'+i,'weather:'+i);
        if(i===42) record('sea:seaGroup','whale:breath','sea:solarTotality','shore:camp','contract:mail');
      }
      record('port:home','wreck:1');
      sailQA.VoyageLog.validate(passage);
      const kept=passage.voyages[0].events.map(e=>e.id).filter(id=>!/^(leg|weather):/.test(id));
      const here=sailQA.VoyageLog.position();
      sailQA.Waves.originX+=sailQA.Globe.width;
      const there=sailQA.VoyageLog.position();
      sailQA.Waves.originX-=sailQA.Globe.width;
      await sailQA.Ledger.change(draft=>{ draft.logbook.voyages[0].note='临时笔记'; });
      await sailQA.SaveArchive.apply(backup,false);
      return {note:parsed.account.logbook.voyages[0].note,
        restored:sailQA.Ledger.state.logbook.voyages[0].note, voyages:capped.voyages.length,events:capped.voyages[0].events.length,
        originals:parsed.account.journal.photos[0].image.startsWith('data:image/jpeg;base64,'),
        dedup,kept,wrapped:here.x===there.x && here.z===there.z};
    });
    assert.match(persistence.note,/清晨遇见鲸/);
    assert.equal(persistence.restored,persistence.note);
    assert.equal(persistence.voyages,24);
    assert.equal(persistence.events,36);
    assert.deepEqual(persistence.kept,['departure','sea:seaGroup','whale:breath','sea:solarTotality','shore:camp','contract:mail','port:home','wreck:1']);
    assert.ok(persistence.originals && persistence.dedup && persistence.wrapped);
    await page.evaluate(()=>localStorage.setItem('lone-sail.language','en'));
    await page.reload();
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded &&
      document.documentElement.dataset.gameLanguage==='en');
    await log(page,'Voyage log');
    await page.locator('#voyage-log-search').fill('sailed 615 m');
    await page.locator('.voyage-log-history li').filter({hasText:'Sailed 615 m'}).waitFor();
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.logbook.voyages[0].events.find(e=>e.id==='leg:1').label),'航过 615 米');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({photo:mark.name,postcardBytes:bytes.length,entries:2,persistence}));
    await context.close();
    await dailyLog(browser,false);
    await dailyLog(browser,true);
});
