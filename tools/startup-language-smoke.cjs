'use strict';

const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');

const bounds=[[1440,900],[1024,700],[800,550]];
const text={
  en:{title:'LonelySail',ready:'Ready to sail',weather:'Early morning · Morning mist',newGame:'New game',resume:'Continue',free:'Free mode',hardcore:'Hardcore',
    confirmation:'Back up and start',cancel:'Cancel',relaunch:'Reload page',copy:'Copy diagnostic report',noGPU:'This browser does not provide WebGPU.'},
  zh:{title:'孤帆',ready:'海面就绪',weather:'清晨 · 晨间薄雾',newGame:'开始新游戏',resume:'继续游戏',free:'自由模式',hardcore:'硬核模式',
    confirmation:'备份并开始',cancel:'取消',relaunch:'刷新页面',copy:'复制诊断报告',noGPU:'此浏览器没有 WebGPU。'}
};

const buttonLabel=loc=>loc.evaluate(node=>node.firstChild.textContent.trim());
async function coverLayout(page,file) {
  assert.equal(page.url(),file);
  const issues=await page.evaluate(()=>{
    const buttons=[...document.querySelectorAll('#departure-actions button')].filter(node=>!node.hidden);
    const title=document.querySelector('#departure-title'), weather=document.querySelector('#departure-weather');
    const all=[title,weather,...buttons], out=[];
    const style=getComputedStyle(weather), {width,height}=weather.getBoundingClientRect();
    const boot=document.documentElement.dataset.boot, underway=sailQA.underway;
    if (location.protocol!=='file:' || boot!=='ready' || underway || weather.hidden || !weather.textContent.trim() ||
        style.display==='none' || style.visibility!=='visible' || !width || !height)
      out.push({id:weather.id,protocol:location.protocol,boot,underway,hidden:weather.hidden,display:style.display,visibility:style.visibility,width,height});
    for(const node of all) {
      const {left,right,top,bottom}=node.getBoundingClientRect();
      if(left<0||right>innerWidth+1||top<0||bottom>innerHeight+1||node.scrollWidth>node.clientWidth+1)
        out.push({id:node.id,left,right,top,bottom,scroll:node.scrollWidth,width:node.clientWidth});
    }
    // Compare text, not the empty part of the HUD's clipped log box.
    const deckLog=document.querySelector('#deck-log'), logBounds=deckLog.getBoundingClientRect();
    const range=document.createRange();
    range.selectNodeContents(weather);
    const weatherLines=[...range.getClientRects()];
    for (const item of [document.querySelector('#deck-location'),deckLog]) {
      const flow=document.createTreeWalker(item,NodeFilter.SHOW_TEXT);
      while(flow.nextNode()) {
        const node=flow.currentNode;
        if(!node.textContent.trim() || getComputedStyle(node.parentElement).visibility!=='visible') continue;
        range.selectNodeContents(node);
        for(const line of range.getClientRects()) for(const cloud of weatherLines) {
          const clip=item===deckLog?logBounds:line;
          if(Math.min(line.right,cloud.right,clip.right)-Math.max(line.left,cloud.left,clip.left)>1 &&
              Math.min(line.bottom,cloud.bottom,clip.bottom)-Math.max(line.top,cloud.top,clip.top)>1)
            out.push({id:weather.id,overlapping:item.id,text:node.textContent});
        }
      }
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
    const status=page.locator('#boot-status');
    assert.ok(await status.isVisible());
    assert.equal(await status.innerText(),words.ready);
    assert.equal(await status.getAttribute('lang'),language==='zh'?'zh-Hans':'en');
    assert.equal(await page.locator('#departure-weather').textContent(),words.weather);
    assert.equal(await buttonLabel(page.locator('#launch')),words.newGame);
    assert.equal(await buttonLabel(page.locator('#free-mode')),words.free);
    assert.equal(await buttonLabel(page.locator('#hardcore-mode')),words.hardcore);
    assert.equal(await page.locator('#new-game').isVisible(),false);
    for(const [width,height] of bounds) {
      await page.setViewportSize({width,height});
      await coverLayout(page,file);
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

// The opening page as a player meets it, on the live clock: no voyage tools, the other
// language one click away by its own name, and settings that return the focus.
async function openingLinks(browser,file) {
  const page=await browser.newPage({offline:true,locale:'en-US',viewport:{width:1280,height:720}});
  const read=()=>page.evaluate(()=>[document.documentElement.lang,document.querySelector('#departure-language').textContent,
    document.querySelector('#departure-weather').textContent]);
  const tools=['#chart-open','#fish-open','#port-open','#deck-tools-toggle'];
  try {
    await page.goto(file);
    await page.locator('html[data-boot=ready]').waitFor();
    for (const tool of tools) assert.ok(await page.locator(tool).isHidden(),tool+' belongs to the voyage');
    assert.deepEqual(await read(),['en','简体中文',text.en.weather]);
    await page.locator('#departure-language').click();
    assert.deepEqual(await read(),['zh-Hans','English',text.zh.weather]);
    assert.match(await page.locator('#departure-intro').innerText(),/\p{Script=Han}/u);
    assert.equal(await buttonLabel(page.locator('#launch')),text.zh.newGame);
    await page.locator('#departure-settings').click();
    assert.equal(await page.locator('#game-language').inputValue(),'zh');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'departure-settings');
    await page.locator('#launch').click();
    await page.locator('html[data-underway]').waitFor();
    for (const tool of tools) assert.ok(await page.locator(tool).isVisible(),tool+' returns with the voyage');
    assert.ok(await page.locator('#departure-language').isHidden());
  } finally {await page.close();}
}

async function earlyFailure(browser,file,language) {
  const words=text[language],page=await browser.newPage({offline:true,locale:language==='en'?'zh-CN':'en-US'});
  try {
    await page.addInitScript(language=>{
      localStorage.removeItem('lone-sail.chart-survey'); // launchBrowser stores this one; the game must not.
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
    await openingLinks(browser,file.replace('?test&','?'));
    console.log('Offline opening and three viewport sizes in both languages, real continue and new game, and early GPU failure with intact diagnostic reports.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
