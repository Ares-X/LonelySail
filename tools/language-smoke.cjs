'use strict';

const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {qaGamePath} = require('./qa-build.cjs');
const {launchBrowser} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');

const words = {
  en:{tools:'Deck Tools', manual:'Handbook', settings:'Settings', language:'Language', tag:'en'},
  zh:{tools:'航具', manual:'航海手册', settings:'设置', language:'语言', tag:'zh-Hans'}
};

async function chooseSettings(page,language) {
  const {tools,manual,settings,tag}=words[language];
  await page.getByRole('button',{name:tools,exact:true}).click();
  await page.getByRole('button',{name:manual,exact:true}).click();
  const dialog=page.getByRole('dialog',{name:manual,exact:true});
  await dialog.waitFor({state:'visible'});
  assert.equal(await dialog.locator('#help-title').getAttribute('lang'),tag);
  await dialog.getByRole('button',{name:settings,exact:true}).click();
  return dialog.locator('#game-language');
}

function readProgress(page) {
  return page.evaluate(()=>({
    coins:sailQA.Ledger.state.coins,
    helm:sailQA.Shipyard.fit('sloop').helm,
    receipts:sailQA.Ledger.state.finance.entries.length
  }));
}

async function buyAndReadSave(page) {
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  await page.locator('#port-open').click();
  await page.locator('button[data-office=shipyard]').click();
  await page.locator('button[data-shipyard=helm]').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.coins===102 && sailQA.Shipyard.fit('sloop').helm===1);
  await page.keyboard.press('Escape');
  await page.locator('#port-office').waitFor({state:'hidden'});
  return readProgress(page);
}

(async () => {
  // Foundation only: the full screen/message coverage grows with the module translations.
  const url = pathToFileURL(qaGamePath()).href+'?test';
  const browser = await launchBrowser();
  try {
    for(const [locale,expected] of [[undefined,'zh'],['en-US','en']]){
      const page=await browser.newPage({offline:true,...(locale ? {locale} : {})});
      try {
        await page.goto(url);
        await waitForVoyageFrame(page);
        const initial=await page.evaluate(()=>[navigator.language,document.documentElement.lang,
          document.documentElement.dataset.gameLanguage,localStorage.getItem('lone-sail.language')]);
        assert.deepEqual(initial,[locale || 'zh-CN','zh-CN',expected,null]);
        const saved=await buyAndReadSave(page);
        const select=await chooseSettings(page,expected);
        assert.equal(await select.inputValue(),expected);
        assert.deepEqual(await select.locator('option').allTextContents(),['English','简体中文']);
        assert.equal(await select.locator('option[value=zh]').getAttribute('lang'),'zh-Hans');
        const next=expected==='zh'?'en':'zh';
        const clock=await page.evaluate(()=>performance.timeOrigin);
        await select.selectOption(next);
        assert.equal(await page.locator('#game-language-label').textContent(),words[next].language);
        assert.deepEqual(await page.evaluate(()=>[performance.timeOrigin,localStorage.getItem('lone-sail.language')]),[clock,next]);
        assert.deepEqual(await readProgress(page),saved);
        assert.equal(await page.evaluate(()=>sailQA.SaveArchive.settings()['lone-sail.language']),next);
        await page.reload();
        await waitForVoyageFrame(page);
        await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
        assert.deepEqual(await readProgress(page),saved);
        assert.equal(await (await chooseSettings(page,next)).inputValue(),next);
        await page.keyboard.press('Escape');
        await page.keyboard.press('h');
        await page.getByRole('dialog',{name:words[next].manual,exact:true}).waitFor({state:'visible'});
      } finally {await page.close();}
    }
    console.log('Browser defaults, visible settings path, live switching, and offline language/save persistence: 2/2.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
