// A slow shader link must leave the launch controls available and render once the driver is ready.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;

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
    await page.goto('http://127.0.0.1:'+server.address().port,{waitUntil:'commit'});
    assert.equal(await page.locator('#boot-progress').getAttribute('value'),null);
    await page.locator('#launch').tap();
    const pending=await page.evaluate(()=>{
      window.gestureContext=earlyVoyageAudio;
      return [queuedDeparture,!!window.GAME,document.documentElement.dataset.boot];
    });
    assert.deepEqual(pending,[true,false,'loading']);
    finishDownload(); finishDownload=null;
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready' && Snd.ctx?.state==='running');
    assert.deepEqual(await page.evaluate(()=>[underway,Snd.ctx===gestureContext]),[true,true]);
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
      assert.deepEqual(await page.evaluate(()=>[!!window.GAME,document.documentElement.dataset.boot]),[false,'error']);
      return;
    }
    if (mode==='parallel') {
      const native=await page.evaluate(()=>!!parallelCompile);
      if(native) {
        await page.waitForFunction(()=>bootProbe.polls>0);
        await page.evaluate(()=>{bootProbe.allowed=3;});
        await page.waitForFunction(()=>document.querySelector('#boot-progress').value===3);
        assert.equal(await page.locator('#boot-percent').textContent(),await page.locator('#boot-progress').evaluate(bar=>Math.round(bar.value/bar.max*100)+'%'));
        assert.equal(await page.locator('html').getAttribute('data-boot'),'loading');
        await page.locator('#launch').click();
        assert.deepEqual(await page.evaluate(()=>[!!window.GAME,underway]),[false,true]);
        await page.keyboard.press('h');
        const stopped=await page.evaluate(()=>{
          const draw=render;
          bootProbe.frames=0;
          render=(...args)=>{draw(...args); bootProbe.frames++;};
          bootProbe.release=true;
          return S.simT;
        });
        await page.waitForFunction(()=>bootProbe.frames===1);
        assert.equal(await page.locator('html').getAttribute('data-boot'),'ready');
        assert.ok(await page.locator('#help').isVisible());
        await page.setViewportSize({width:720,height:480});
        await page.waitForFunction(()=>canvas.width===720 && canvas.height===480);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.deepEqual(await page.evaluate(()=>[S.simT,bootProbe.frames]),[stopped,2]);
        await page.keyboard.press('Escape');
      }
    }
    await page.waitForFunction(()=>!!window.GAME);
    if(mode==='fallback'){
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
      const idle=await page.evaluate(async()=>{
        const draw=render, time=S.simT;
        let frames=0;
        render=(...args)=>{frames++; return draw(...args);};
        try {
          for(let i=0;i<6;i++) await new Promise(resolve=>requestAnimationFrame(resolve));
          return {frames,elapsed:S.simT-time};
        } finally { render=draw; }
      });
      assert.ok(idle.elapsed>0 && idle.frames===0,JSON.stringify(idle));
    }
    if(!await page.evaluate(()=>underway)) await page.locator('#launch').click();
    const last=await page.evaluate(()=>GAME.S.simT);
    await page.waitForFunction(t=>GAME.S.simT>t,last);
    await page.waitForFunction(()=>coastMaterials.ready);
    const result=await page.evaluate(()=>({firstCheck:bootProbe.firstCheck,error:gl.getError(),message:document.getElementById('err').textContent}));
    assert.ok(result.firstCheck>=20,JSON.stringify(result));
    assert.equal(result.error,0); assert.equal(result.message,'');
  } finally { await page.close(); }
}
async function checkTempleEntry(browser){
  const page=await browser.newPage({viewport:{width:720,height:480}});
  try{
    await page.goto(game);
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    if(await page.evaluate(()=>!!parallelCompile)){
      const deferred=await page.evaluate(()=>{
        if(PR.undersea || PR.plankton)return false;
        const query=gl.getProgramParameter.bind(gl);
        window.releaseTempleLinks=false;
        gl.getProgramParameter=(p,kind)=>{
          if(!window.releaseTempleLinks && kind===parallelCompile.COMPLETION_STATUS_KHR &&
              (p===PR.undersea?.p || p===PR.plankton?.p))return false;
          return query(p,kind);
        };
        Waves.originX=templeSite.x+200; Waves.originZ=templeSite.z;
        Boat.x=Boat.z=0;
        TempleView.update();
        if(!PR.undersea || !PR.plankton || TempleView.near)return false;
        Waves.originX=templeSite.x+18;
        TempleView.update();
        return !TempleView.near && byId('temple-look').hidden;
      });
      assert.ok(deferred,'Normal sailing should prepare the dive programs on approach');
      await page.evaluate(()=>{window.releaseTempleLinks=true;});
      await page.waitForFunction(()=>{TempleView.update();return TempleView.near;});
      await page.evaluate(()=>{byId('temple-look').click(); GAME.render();});
      assert.deepEqual(await page.evaluate(()=>[TempleView.active,gl.getError()]),[true,0]);
    }
    await page.goto(game+'?scene=19');
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    assert.deepEqual(await page.evaluate(()=>[TempleView.active,!!PR.undersea.u.uEye,!!PR.plankton.u.uSite,gl.getError()]),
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
