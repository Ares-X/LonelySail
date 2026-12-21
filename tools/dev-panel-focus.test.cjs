'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {launchBrowser}=require('./browser.cjs');

test('closing Dev from a field returns keyboard control to the sea or the original button',async()=>{
  const browser=await launchBrowser({args:['--disable-gpu','--mute-audio']});
  try {
    const page=await browser.newPage();
    await page.setContent('<canvas id="sea" tabindex="-1"></canvas><button id="open">Test</button><div id="host"></div>');
    const source=readFileSync(join(__dirname,'dev-panel-ui.mjs')).toString('base64');
    await page.evaluate(async source=>{
      const {initManualTestPanel}=await import('data:text/javascript;base64,'+source);
      initManualTestPanel({host:document.querySelector('#host'),opener:document.querySelector('#open'),
        fallbackFocus:document.querySelector('#sea'),locale:()=>'en',
        adapter:{canOpen:()=>true,subscribe:()=>()=>{},getState:()=>({active:true,editable:true,weatherOptions:[]})}});
    },source);
    for (const from of ['BODY','manual-test-opener']) {
      if (from!=='BODY') await page.locator('#'+from).focus();
      await page.keyboard.press('Shift+Backquote');
      await page.locator('#manual-test-panel input[type=checkbox]').focus();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#manual-test-panel').isHidden(),true);
      assert.equal(await page.evaluate(()=>document.activeElement.id),from==='BODY'?'sea':from);
      await page.keyboard.press('Shift+Backquote');
      assert.equal(await page.locator('#manual-test-panel').isVisible(),true);
      await page.keyboard.press('Escape');
    }
  } finally {await browser.close();}
});

