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


test('Dev confirms an intentional exit without treating the closed editor as missing readback',async()=>{
  const browser=await launchBrowser({args:['--disable-gpu','--mute-audio']});
  try {
    const panelSource=readFileSync(join(__dirname,'dev-panel-ui.mjs')).toString('base64');
    const bindingSource=readFileSync(join(__dirname,'dev-scenario-binding.mjs')).toString('base64');
    for(const ended of [true,false]){
      const page=await browser.newPage();
      await page.setContent('<canvas id="sea" tabindex="-1"></canvas><button id="open">Test</button><div id="host"></div>');
      await page.evaluate(async ({panelSource,bindingSource,ended})=>{
        const unpack=base64=>import('data:text/javascript;base64,'+base64);
        const {initManualTestPanel}=await unpack(panelSource);
        const {createScenarioBinding}=await unpack(bindingSource);
        const base={canOpen:()=>true,subscribe:()=>()=>{},getState:()=>({weatherOptions:[]})};
        const status=document.createElement('p');
        status.setAttribute('role','status');
        const binding=createScenarioBinding({base,prove:()=>true,
          connect:()=>({preview:()=>({ok:true,view:{revision:1,requested:{}}}),close(){}}),
          onExit(){status.textContent='Test ended. Earlier test activity was not undone. Close this test page.';}});
        const adapter=ended ? binding.adapter : {...binding.adapter,leaveTest:()=>({ok:true,applied:true,view:null})};
        initManualTestPanel({adapter,host:document.querySelector('#host'),opener:document.querySelector('#open'),
          fallbackFocus:document.querySelector('#sea'),locale:()=>'en'});
        const activate=document.createElement('button');
        activate.textContent='Activate fixture';
        activate.onclick=event=>{
          if(!binding.activate(event).ok) throw Error('The test only accepts a trusted activation click');
          activate.remove();
        };
        document.body.append(activate);
        document.querySelector('#manual-test-panel').append(status);
      },{panelSource,bindingSource,ended});
      await page.getByRole('button',{name:'Activate fixture'}).click();
      await page.keyboard.press('Shift+Backquote');
      const panel=page.locator('#manual-test-panel'), opener=page.locator('#manual-test-opener');
      assert.equal(await opener.getAttribute('data-test-state'),'active');
      await panel.getByRole('button',{name:'Exit testing'}).click();
      const warning=panel.locator('.manual-test-message');
      if(ended) {
        const closeNotice=panel.getByText('Close this test page.',{exact:false});
        await closeNotice.waitFor({state:'visible'});
        assert.equal(await warning.isVisible(),false,'an intentional exit is not a readback failure');
        assert.equal(await opener.getAttribute('data-test-state'),null);
        assert.equal(await page.evaluate(()=>document.activeElement.id),'manual-test-panel');
        assert.equal(await panel.locator('input[type=number]').first().isDisabled(),true);
        assert.equal(await panel.getByRole('button',{name:'Exit testing'}).count(),0);
      } else {
        await warning.waitFor({state:'visible'});
        assert.match(await warning.innerText(),/Do not exit again/);
        assert.equal(await opener.getAttribute('data-test-state'),'pending');
        assert.equal(await panel.getByRole('button',{name:'Exit testing'}).isDisabled(),true);
      }
      await page.close();
    }
  } finally {await browser.close();}
});
