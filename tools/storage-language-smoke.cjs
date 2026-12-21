'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');

const words={
  zh:{
    tools:'航具', handbook:'航海手册', settings:'设置', tab:'存档', heading:'存档备份', export:'导出存档', import:'导入存档', accept:'导入并刷新', restored:'存档已恢复。',
    old:'这个版本读不了旧存档。 请换用当前版本导出的备份，或返回启动页选择开始新游戏。'
  },
  en:{
    tools:'Deck Tools', handbook:'Handbook', settings:'Settings', tab:'Saves', heading:'Save backups', export:'Export save', import:'Import save', accept:'Import and reload', restored:'Save restored.',
    old:'This version cannot read older saves. Use a backup made with this version, or return to the start screen to start a new game.'
  }
};

async function ready(page) {
  await waitForVoyageFrame(page);
  await page.waitForFunction(()=>sailQA.Ledger.loaded);
}

async function openHandbook(page,language) {
  const copy=words[language];
  await page.getByRole('button',{name:copy.tools,exact:true}).click();
  await page.getByRole('button',{name:copy.handbook,exact:true}).click();
  return page.getByRole('dialog',{name:copy.handbook,exact:true});
}

async function selectLanguage(page,from,to) {
  const dialog=await openHandbook(page,from);
  await dialog.getByRole('button',{name:words[from].settings,exact:true}).click();
  await dialog.locator('#game-language').selectOption(to);
  await page.keyboard.press('Escape');
}

async function saveTab(page,language) {
  const copy=words[language], dialog=await openHandbook(page,language);
  await dialog.getByRole('button',{name:copy.tab,exact:true}).click();
  await dialog.getByRole('heading',{name:copy.heading,exact:true}).waitFor();
  return dialog;
}

async function progress(page) {
  return page.evaluate(()=>{
    const ledger=sailQA.Ledger.state;
    return {
      coins:ledger.coins,
      helm:sailQA.Shipyard.fit('sloop').helm,
      locale:document.documentElement.dataset.gameLanguage,
      preference:localStorage.getItem('lone-sail.language'),
      volume:localStorage.getItem('lone-sail.volA'),
      started:performance.timeOrigin
    };
  });
}

async function createBackup(page,language,buyHelm) {
  if(buyHelm) {
    await page.locator('#port-open').click();
    await page.locator('button[data-office=shipyard]').click();
    await page.locator('button[data-shipyard=helm]').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.coins===102 && sailQA.Shipyard.fit('sloop').helm===1);
    await page.keyboard.press('Escape');
  }
  const dialog=await openHandbook(page,language);
  await dialog.getByRole('button',{name:words[language].settings,exact:true}).click();
  const slider=dialog.locator('#volA');
  await slider.press(buyHelm?'End':'Home');
  await slider.press(buyHelm?'ArrowLeft':'ArrowRight');
  const actual=await progress(page);
  await dialog.getByRole('button',{name:words[language].tab,exact:true}).click();
  const [download]=await Promise.all([page.waitForEvent('download'),dialog.getByRole('button',{name:words[language].export,exact:true}).click()]);
  const chunks=[];
  for await(const chunk of await download.createReadStream()) chunks.push(chunk);
  await download.delete();
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  assert.equal(data.version,3);
  assert.equal(data.format,'lone-sail-save');
  assert.equal(data.account.coins,actual.coins);
  assert.equal(data.storage['lone-sail.volA'],actual.volume);
  assert.equal(data.storage['lone-sail.language'],language);
  await page.keyboard.press('Escape');
  return {data,actual};
}

async function chooseFile(page,dialog,language,data) {
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),
    dialog.getByRole('button',{name:words[language].import,exact:true}).click()]);
  await chooser.setFiles({
    name:'test-voyage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))
  });
}

async function rejectOldLayout(page,language,backup,layout) {
  const dialog=await saveTab(page,language);
  const before=await progress(page);
  const older=structuredClone(backup);
  older.account.navigation.chartLayout=layout;
  await chooseFile(page,dialog,language,older);
  await page.waitForFunction(text=>document.querySelector('#save-status').textContent===text,words[language].old);
  assert.equal(await page.locator('#decision').isVisible(),false);
  assert.deepEqual(await progress(page),before);
  await page.keyboard.press('Escape');
}

async function restore(page,from,to,backup,preference) {
  const dialog=await saveTab(page,from);
  await chooseFile(page,dialog,from,backup.data);
  await page.locator('#decision[open]').waitFor();
  assert.equal(await page.locator('#decision-title').textContent(),words[from].import);
  assert.equal(await page.locator('#decision-accept').textContent(),words[from].accept);
  await Promise.all([page.waitForEvent('domcontentloaded'),page.getByRole('button',{name:words[from].accept,exact:true}).click()]);
  await ready(page);
  const actual=await progress(page);
  assert.equal(actual.locale,to);
  assert.equal(actual.preference,preference);
  assert.equal(actual.coins,backup.actual.coins);
  assert.equal(actual.helm,backup.actual.helm);
  assert.equal(actual.volume,backup.actual.volume);
  assert.equal(await page.locator('#save-status').textContent(),words[to].restored);
  assert.equal(await page.evaluate(()=>window.storageNoticeAtBoot),'restored');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('lone-sail.import-result')),null);
  await page.reload();
  await ready(page);
  assert.equal(await page.locator('#save-status').textContent(),'');
  assert.equal(await page.evaluate(()=>window.storageNoticeAtBoot),null);
  const {started:before,...expected}=actual;
  const {started:after,...observed}=await progress(page);
  assert.notEqual(before,after);
  assert.deepEqual(observed,expected);
}

(async()=>{
  const browser=await launchBrowser();
  const file=pathToFileURL(qaGamePath()).href+'?test';
  try {
    const zh=await browser.newPage({locale:'en-US',offline:true});
    const en=await browser.newPage({locale:'zh-CN',offline:true});
    try {
      for(const page of [zh,en]) await page.addInitScript(()=>{
        window.storageNoticeAtBoot=sessionStorage.getItem('lone-sail.import-result');
      });
      await Promise.all([zh.goto(file),en.goto(file)]);
      await Promise.all([ready(zh),ready(en)]);
      await selectLanguage(zh,'en','zh');
      await selectLanguage(en,'zh','en');
      const zhBackup=await createBackup(zh,'zh',true),enBackup=await createBackup(en,'en',false);
      assert.notEqual(zhBackup.actual.coins,enBackup.actual.coins);
      assert.notEqual(zhBackup.actual.helm,enBackup.actual.helm);
      assert.notEqual(zhBackup.actual.volume,enBackup.actual.volume);
      await rejectOldLayout(zh,'zh',enBackup.data,1);
      await rejectOldLayout(en,'en',zhBackup.data,2);
      await restore(zh,'zh','en',enBackup,'en');
      await restore(en,'en','zh',zhBackup,'zh');
      const absent=structuredClone(zhBackup);
      delete absent.data.storage['lone-sail.language'];
      await restore(zh,'en','en',absent,null); // Browser defaults to English without an archived preference.
      await zh.locator('#new-game').click();
      await zh.locator('#decision[open]').waitFor();
      await Promise.all([zh.waitForEvent('domcontentloaded'),zh.locator('#decision-accept').click()]);
      await ready(zh);
      const restarted=await progress(zh);
      assert.equal(restarted.coins,120);
      assert.equal(restarted.helm,0);
      assert.equal(restarted.locale,'en');
      assert.equal(restarted.volume,absent.actual.volume);
      assert.equal(await zh.locator('#save-status').textContent(),'A new voyage begins.');
      assert.equal(await zh.evaluate(()=>window.storageNoticeAtBoot),'newVoyage');
      assert.equal(await zh.evaluate(()=>sessionStorage.getItem('lone-sail.import-result')),null);
      console.log('Offline save recovery: both language directions, legacy layout rejection without writes, saved upgrade/volume, unset preference, and one-time notices passed.');
    } finally {await Promise.all([zh.close(),en.close()]);}
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
