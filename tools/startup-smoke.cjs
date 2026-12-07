// A slow shader link must leave the launch controls available and render once the driver is ready.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const {observeBrowserAudio}=require('./observe-browser-audio.cjs');
const path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function checkDownload(browser) {
  const html=await fs.readFile(fileURLToPath(game),'utf8');
  const split=html.indexOf('<div id="coast-materials"');
  assert.ok(split>html.indexOf('id="launch"'));
  let finishDownload;
  const server=http.createServer((req,res)=>{
    if(req.url==='/partial'){
      res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end(html.slice(0,split));
      return;
    }
    if(req.url!=='/') {res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    res.write(html.slice(0,split));
    finishDownload=()=>res.end(html.slice(split));
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try {
    await page.addInitScript(observeBrowserAudio);
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'commit'});
    assert.equal(await page.locator('#boot-progress').getAttribute('value'),null);
    await page.locator('#launch').tap();
    const pending=await page.evaluate(()=>{
      window.gestureContext=window.observedAudioContexts[0];
      return [document.documentElement.hasAttribute('data-departing'),!!window.sailQA?.rendererReady,document.documentElement.dataset.boot];
    });
    assert.deepEqual(pending,[true,false,'loading']);
    finishDownload(); finishDownload=null;
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready' && sailQA.Snd.ctx?.state==='running');
    assert.deepEqual(await page.evaluate(()=>[sailQA.underway,sailQA.Snd.ctx===gestureContext]),[true,true]);
    await page.goto('http://127.0.0.1:'+server.address().port+'/partial');
    assert.equal(await page.locator('html').getAttribute('data-boot'),'error');
    assert.ok(await page.locator('#err button').isVisible());
    assert.match(await page.locator('#err').textContent(),/未完整载入/);
  } finally {
    finishDownload?.();
    await page.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

async function check(browser,mode) {
  const page=await browser.newPage({viewport:{width:900,height:600}});
  try {
    await page.addInitScript(mode=>{
      const api=WebGL2RenderingContext.prototype;
      const getExt=api.getExtension, query=api.getProgramParameter, link=api.linkProgram;
      const probe=window.bootProbe={links:0,firstCheck:0,polls:0,allowed:0,release:false};
      const order=new WeakMap();
      if(mode==='no-webgl'){
        const getContext=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(name,...args){
          return name==='webgl2'?null:getContext.call(this,name,...args);
        };
      }
      api.getExtension=function(name) {
        if (name==='KHR_parallel_shader_compile' && mode==='fallback') return null;
        return getExt.call(this,name);
      };
      api.linkProgram=function(p) { order.set(p,++probe.links); return link.call(this,p); };
      api.getProgramParameter=function(p,parameter) {
        if (parameter===this.LINK_STATUS && !probe.firstCheck) probe.firstCheck=probe.links;
        if (parameter===0x91B1 && mode==='parallel') { // COMPLETION_STATUS_KHR
          probe.polls++;
          if (!probe.release && order.get(p)>probe.allowed) return false;
        }
        return query.call(this,p,parameter);
      };
      if (mode==='invalid') {
        const source=api.shaderSource;
        api.shaderSource=function(shader,text) {
          return source.call(this,shader,!probe.links?text+'\n#error startup_regression\n':text);
        };
      }
    },mode);
    await page.goto(game);
    if (mode==='invalid' || mode==='no-webgl') {
      const detail=page.locator('#err');
      await detail.waitFor({state:'visible'});
      assert.match(await detail.textContent(),mode==='invalid'?/Shader sky\.(vs|fs)/:/WebGL2/);
      assert.ok(await detail.getByRole('button',{name:'刷新页面'}).isVisible());
      assert.deepEqual(await page.evaluate(()=>[!!window.sailQA?.rendererReady,document.documentElement.dataset.boot]),[false,'error']);
      return;
    }
    if (mode==='parallel') {
      const native=await page.evaluate(()=>!!sailQA.parallelCompile);
      if(native) {
        await page.waitForFunction(()=>bootProbe.polls>0);
        await page.evaluate(()=>{bootProbe.allowed=3;});
        await page.waitForFunction(()=>document.querySelector('#boot-progress').value===3);
        assert.equal(await page.locator('#boot-percent').textContent(),await page.locator('#boot-progress').evaluate(bar=>Math.round(bar.value/bar.max*100)+'%'));
        assert.equal(await page.locator('html').getAttribute('data-boot'),'loading');
        await page.locator('#launch').click();
        assert.deepEqual(await page.evaluate(()=>[!!window.sailQA?.rendererReady,sailQA.underway]),[false,true]);
        await page.keyboard.press('h');
        const stopped=await page.evaluate(()=>{
          const draw=sailQA.render;
          bootProbe.frames=0;
          sailQA.render=(...args)=>{draw(...args); bootProbe.frames++;};
          bootProbe.release=true;
          return sailQA.S.simT;
        });
        await page.waitForFunction(()=>bootProbe.frames===1);
        assert.equal(await page.locator('html').getAttribute('data-boot'),'ready');
        assert.ok(await page.locator('#help').isVisible());
        await page.setViewportSize({width:720,height:480});
        await page.waitForFunction(()=>sailQA.canvas.width===720 && sailQA.canvas.height===480);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.deepEqual(await page.evaluate(()=>[sailQA.S.simT,bootProbe.frames]),[stopped,2]);
        await page.keyboard.press('Escape');
      }
    }
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    if(mode==='fallback'){
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
      const idle=await page.evaluate(async()=>{
        const draw=sailQA.render, time=sailQA.S.simT;
        let frames=0;
        sailQA.render=(...args)=>{frames++; return draw(...args);};
        try {
          for(let i=0;i<6;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
          return {frames,elapsed:sailQA.S.simT-time};
        } finally { sailQA.render=draw; }
      });
      assert.ok(idle.elapsed>0 && idle.frames===0,JSON.stringify(idle));
    }
    if(!await page.evaluate(()=>sailQA.underway)) await page.locator('#launch').click();
    const last=await page.evaluate(()=>sailQA.S.simT);
    await page.waitForFunction(t=>sailQA.S.simT>t,last);
    await page.waitForFunction(()=>sailQA.coastMaterials.ready);
    const result=await page.evaluate(()=>({firstCheck:bootProbe.firstCheck,error:sailQA.gl.getError(),message:document.getElementById('err').textContent}));
    assert.ok(result.firstCheck>=20,JSON.stringify(result));
    assert.equal(result.error,0); assert.equal(result.message,'');
  } finally { await page.close(); }
}
async function checkTempleEntry(browser){
  const page=await browser.newPage({viewport:{width:720,height:480}});
  try{
    await page.goto(game);
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    if(await page.evaluate(()=>!!sailQA.parallelCompile)){
      const deferred=await page.evaluate(()=>{
        if(sailQA.PR.undersea || sailQA.PR.plankton)return false;
        const query=sailQA.gl.getProgramParameter.bind(sailQA.gl);
        window.releaseTempleLinks=false;
        sailQA.gl.getProgramParameter=(p,kind)=>{
          if(!window.releaseTempleLinks && kind===sailQA.parallelCompile.COMPLETION_STATUS_KHR &&
              (p===sailQA.PR.undersea?.p || p===sailQA.PR.plankton?.p))return false;
          return query(p,kind);
        };
        sailQA.Waves.originX=sailQA.templeSite.x+200; sailQA.Waves.originZ=sailQA.templeSite.z;
        sailQA.Boat.x=sailQA.Boat.z=0;
        sailQA.TempleView.update();
        if(!sailQA.PR.undersea || !sailQA.PR.plankton || sailQA.TempleView.near)return false;
        sailQA.Waves.originX=sailQA.templeSite.x+18;
        sailQA.TempleView.update();
        return !sailQA.TempleView.near && sailQA.byId('temple-look').hidden;
      });
      assert.ok(deferred,'Normal sailing should prepare the dive programs on approach');
      await page.evaluate(()=>{window.releaseTempleLinks=true;});
      await page.waitForFunction(()=>{sailQA.TempleView.update();return sailQA.TempleView.near;});
      await page.evaluate(()=>{sailQA.byId('temple-look').click(); sailQA.render();});
      assert.deepEqual(await page.evaluate(()=>[sailQA.TempleView.active,sailQA.gl.getError()]),[true,0]);
    }
    await page.goto(game+'?scene=19');
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    assert.deepEqual(await page.evaluate(()=>[sailQA.TempleView.active,!!sailQA.PR.undersea.u.uEye,!!sailQA.PR.plankton.u.uSite,sailQA.gl.getError()]),
      [true,true,true,0]);
  }finally{await page.close();}
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    await checkDownload(browser);
    await checkTempleEntry(browser);
    for (const mode of ['parallel','fallback','invalid','no-webgl']) await check(browser,mode);
  }
  finally { await browser.close(); }
  console.log('Streamed launch and audio, real shader progress, first frame, fallback and error recovery passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
