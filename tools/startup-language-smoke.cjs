'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');

const bounds=[[1440,900],[1024,700],[800,550]];
const text={
  en:{title:'LonelySail',weather:'Early morning · Morning mist',newGame:'New game',resume:'Continue',free:'Free mode',hardcore:'Hardcore',
    confirmation:'Back up and start',cancel:'Cancel',relaunch:'Reload page',copy:'Copy diagnostic report',noGPU:'This browser does not provide WebGPU.'},
  zh:{title:'孤帆',weather:'清晨 · 晨间薄雾',newGame:'开始新游戏',resume:'继续游戏',free:'自由模式',hardcore:'硬核模式',
    confirmation:'备份并开始',cancel:'取消',relaunch:'刷新页面',copy:'复制诊断报告',noGPU:'此浏览器没有 WebGPU。'}
};

const buttonLabel=loc=>loc.evaluate(node=>node.firstChild.textContent.trim());
async function coverLayout(page) {
  const issues=await page.evaluate(()=>{
    const buttons=[...document.querySelectorAll('#departure-actions button')].filter(node=>!node.hidden);
    const title=document.querySelector('#departure-title');
    const all=[title,...buttons], out=[];
    for(const node of all) {
      const {left,right,top,bottom}=node.getBoundingClientRect();
      if(left<0||right>innerWidth+1||top<0||bottom>innerHeight+1||node.scrollWidth>node.clientWidth+1)
        out.push({id:node.id,left,right,top,bottom,scroll:node.scrollWidth,width:node.clientWidth});
    }
    for(let i=0;i<buttons.length;i++) for(let j=i+1;j<buttons.length;j++) {
      const a=buttons[i].getBoundingClientRect(),b=buttons[j].getBoundingClientRect();
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
        out.push([buttons[i].id,buttons[j].id]);
    }
    return out;
  });
  assert.deepEqual(issues,[],JSON.stringify(issues));
}

async function freshAndRestore(browser,file,language,locale) {
  const words=text[language],context=await browser.newContext({locale,offline:true});
  let page=await context.newPage();
  try {
    await page.goto(file);
    await waitForVoyageFrame(page);
    await page.waitForFunction(()=>sailQA.Ledger.loaded);
    await page.locator('#free-mode').waitFor({state:'visible'});
    assert.equal(await page.locator('#departure-title').textContent(),words.title);
    assert.equal(await page.locator('#departure-weather').textContent(),words.weather);
    assert.equal(await buttonLabel(page.locator('#launch')),words.newGame);
    assert.equal(await buttonLabel(page.locator('#free-mode')),words.free);
    assert.equal(await buttonLabel(page.locator('#hardcore-mode')),words.hardcore);
    assert.equal(await page.locator('#new-game').isVisible(),false);
    for(const [width,height] of bounds) {
      await page.setViewportSize({width,height});
      await coverLayout(page);
    }
    if (language==='en') {
      const words=await page.locator('#departure').innerText();
      assert.doesNotMatch(words,/\p{Script=Han}/u);
      assert.equal(await page.locator('#departure-subtitle').isVisible(),false);
    }
    await page.getByRole('button',{name:words.newGame,exact:true}).click();
    await page.waitForFunction(()=>sailQA.underway);
    await page.locator('#port-open').click();
    await page.locator('button[data-office=shipyard]').click();
    await page.locator('button[data-shipyard=helm]').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.coins===102&&sailQA.Shipyard.fit('sloop').helm===1);
    // Reloading the sailing tab resumes it. A fresh visit in this same profile
    // is the player's way back to the opening page (see voyage-slot-smoke.cjs).
    const opening=await context.newPage();
    await page.close();
    page=opening;
    await page.goto(file);
    await waitForVoyageFrame(page);
    await page.waitForFunction(()=>sailQA.Ledger.loaded);
    await page.locator('#new-game').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>sailQA.underway),false);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Shipyard.fit('sloop').helm]),[102,1]);
    assert.equal(await buttonLabel(page.locator('#launch')),words.resume);
    await page.getByRole('button',{name:new RegExp('^'+words.newGame)}).click();
    await page.locator('#decision[open]').waitFor();
    assert.equal(await page.locator('#decision-title').textContent(),words.newGame);
    assert.equal(await page.locator('#decision-accept').textContent(),words.confirmation);
    await page.locator('#decision').getByRole('button',{name:words.cancel,exact:true}).click();
    assert.equal(await page.locator('#decision').isVisible(),false);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Shipyard.fit('sloop').helm]),[102,1]);
  } finally {await context.close();}
}

async function earlyFailure(browser,file,language) {
  const words=text[language],page=await browser.newPage({offline:true,locale:language==='en'?'zh-CN':'en-US'});
  try {
    await page.addInitScript(language=>{
      localStorage.setItem('lone-sail.language',language); // Seed only this disposable browser profile, before any module.
      Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true});
      const context=HTMLCanvasElement.prototype.getContext;
      window.startupWebGLRequests=0;
      HTMLCanvasElement.prototype.getContext=function(type,...options) {
        if (type==='webgl2') { window.startupWebGLRequests++; return null; }
        return context.call(this,type,...options);
      };
      Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){window.startupReport=JSON.parse(value);}},configurable:true});
    },language);
    await page.goto(file);
    await page.locator('#err').waitFor();
    await page.getByRole('button',{name:words.copy,exact:true}).click();
    await page.waitForFunction(()=>!!window.startupReport);
    const evidence=await page.evaluate(()=>({
      boot:document.documentElement.dataset.boot,
      lang:document.documentElement.dataset.gameLanguage,
      live:!!window.sailQA?.rendererReady,
      graphics:window.startupReport.graphics,
      stage:document.documentElement.dataset.failStage,
      reportStage:window.startupReport.failStage,
      scenePresented:document.documentElement.hasAttribute('data-scene-presented'),
      webGLRequests:window.startupWebGLRequests,
      notice:document.getElementById('err').textContent,
      keys:Object.keys(localStorage)
    }));
    assert.equal(evidence.lang,language);
    assert.equal(evidence.boot,'error');
    assert.equal(evidence.live,false);
    assert.equal(evidence.graphics.webgpu,false);
    assert.equal(evidence.graphics.api,null);
    assert.equal(evidence.graphics.fallbackReason,words.noGPU);
    assert.equal(evidence.webGLRequests,1);
    assert.equal(evidence.scenePresented,false);
    assert.ok(evidence.notice.includes(words.noGPU));
    // The first pending files and the graphics probe start concurrently.
    // Either pre-frame stage is valid, but the on-screen and copied stages must agree.
    assert.match(evidence.stage,/^(?:files|scene)$/);
    assert.equal(evidence.reportStage,evidence.stage);
    assert.ok(evidence.keys.every(key=>['lone-sail.language','lone-sail.departure-scenes'].includes(key)));
    assert.equal(await page.getByRole('button',{name:words.relaunch,exact:true}).isVisible(),true);
  } finally {await page.close();}
}

(async()=>{
  const browser=await launchBrowser();
  const file=pathToFileURL(qaGamePath()).href+'?test&seed=0';
  try {
    for(const [language,locale] of [['en','en-US'],['zh','zh-CN']]) {
      await freshAndRestore(browser,file,language,locale);
      await earlyFailure(browser,file,language);
    }
    console.log('Offline opening and three viewport sizes in both languages, real continue and new game, and early GPU failure with intact diagnostic reports.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
