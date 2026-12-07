// A slow shader link must leave the launch controls available and render once the driver is ready.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const {observeBrowserAudio}=require('./observe-browser-audio.cjs');
const path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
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
        assert.deepEqual(await page.evaluate(()=>[!!window.sailQA?.rendererReady,sailQA.underway,document.documentElement.hasAttribute('data-departing')]),[false,false,true]);
        await page.evaluate(()=>{bootProbe.release=true;});
        await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready' && sailQA.underway);
        await page.keyboard.press('h');
        await page.locator('#help[open]').waitFor();
        const stopped=await page.evaluate(()=>sailQA.S.simT);
        await page.setViewportSize({width:720,height:480});
        await page.waitForFunction(()=>sailQA.canvas.width===720 && sailQA.canvas.height===480);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(()=>sailQA.S.simT),stopped);
        await page.keyboard.press('Escape');
      }
    }
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    if(mode==='fallback'){
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
      const idle=await page.evaluate(async()=>{
        const draw=sailQA.render, start=[sailQA.Boat.x,sailQA.Boat.z], time=sailQA.S.simT, distance=sailQA.S.dist, started=performance.now();
        let frames=0;
        sailQA.render=(...args)=>{frames++; return draw(...args);};
        try {
          while(frames<2 && performance.now()-started<1800) await new Promise(resolve=>requestAnimationFrame(resolve));
          return {frames,elapsed:sailQA.S.simT-time,travel:Math.hypot(sailQA.Boat.x-start[0],sailQA.Boat.z-start[1]),earned:sailQA.S.dist-distance};
        } finally { sailQA.render=draw; }
      });
      assert.ok(idle.elapsed>0 && idle.frames>=2 && idle.travel>0 && idle.earned===0,JSON.stringify(idle));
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
async function checkPassages(browser) {
  const page=await browser.newPage({viewport:{width:920,height:620},offline:true});
  try {
    const storms={};
    for (const [seed,weather] of [[4,'风暴'],[5,'雷暴'],[6,'暴雨']]) {
      await page.goto(game+'?seed='+seed);
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
      const sample=await page.evaluate(()=>{
        let flash=0;
        for (let i=0;i<360;i++) {
          sailQA.step(1/30);
          flash=Math.max(flash,sailQA.Storm.flash);
        }
        return {weather:sailQA.OVR[sailQA.Weather.ovr].name,wind:sailQA.Weather.cur.wind,rain:sailQA.Weather.cur.rain,
          lightning:sailQA.Weather.cur.lightning,wave:sailQA.Waves.Hs,flash};
      });
      assert.equal(sample.weather,weather);
      storms[weather]=sample;
    }
    const gale=storms['风暴'], thunder=storms['雷暴'], rain=storms['暴雨'];
    assert.ok(gale.wind>thunder.wind && gale.wave>rain.wave,JSON.stringify(storms));
    assert.ok(rain.rain>gale.rain && rain.rain>0.9,JSON.stringify(storms));
    assert.ok(thunder.lightning>.5 && thunder.flash>0,JSON.stringify(thunder));
    assert.equal(gale.flash+rain.flash,0);
    console.log('Offline storm seas:',JSON.stringify(storms));

    await page.clock.install();
    await page.goto(game+'?seed=0');
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    const label=page.locator('#departure-weather');
    await label.waitFor();
    const firstCanvas=await page.locator('#c').elementHandle();
    assert.equal(await page.evaluate(c=>sailQA.gl.canvas===c && sailQA.harbourRenderer.renderer.getContext()===sailQA.gl,firstCanvas),true);
    assert.ok(await label.evaluate(el=>el.tabIndex<0 && !el.matches('button,a,input,[role=button]')));
    const read=()=>page.evaluate(()=>({
      weather:sailQA.OVR[sailQA.Weather.ovr].name,selection:sailQA.harbourPassage.weather,
      hour:sailQA.harbourPassage.hour,label:document.querySelector('#departure-weather').textContent
    }));
    const first=await read();
    assert.equal(first.weather,'晨间薄雾');
    await label.evaluate(el=>el.click());
    assert.deepEqual(await read(),first,'The weather description is passive');
    const seen=[first.weather];
    for(let i=0;i<7;i++) {
      await page.clock.fastForward(11000);
      const sample=await read();
      assert.equal(sample.weather,sample.selection);
      assert.ok(sample.label.includes(sample.weather),sample.label);
      const hour=await page.evaluate(()=>{sailQA.warm(2.6); return sailQA.Weather.hour;});
      assert.ok(Math.abs(hour-sample.hour)<.1,`The ship clock reached ${hour} for ${sample.weather} at ${sample.hour}`);
      assert.notEqual(sample.weather,seen.at(-1));
      seen.push(sample.weather);
    }
    assert.deepEqual(seen.slice(0,7).sort(),['晨间薄雾','微风','晴朗','小雨','风暴','雷暴','暴雨'].sort());
    console.log('Automatic first-screen passages:',seen.join(', '));
    const passage=await page.evaluate(()=>{
      const before={x:sailQA.Boat.x,z:sailQA.Boat.z,heading:sailQA.Boat.heading,hour:sailQA.Weather.hour};
      const waiting=!sailQA.underway;
      sailQA.byId('launch').click();
      return {waiting,underway:sailQA.underway,positionShift:Math.hypot(sailQA.Boat.x-before.x,sailQA.Boat.z-before.z),
        turn:sailQA.Boat.heading-before.heading,clockShift:sailQA.Weather.hour-before.hour};
    });
    assert.ok(passage.waiting && passage.underway);
    assert.equal(await page.evaluate(c=>document.querySelector('#c')===c && sailQA.gl.canvas===c,firstCanvas),true);
    await firstCanvas.dispose();
    assert.deepEqual([passage.positionShift,passage.turn,passage.clockShift],[0,0,0],'Castoff inherits the displayed vessel and clock');
    await page.evaluate(()=>{
      window.latePassages=0;
      document.addEventListener('departurepassagechange',()=>window.latePassages++);
    });
    await page.clock.fastForward(22500);
    assert.deepEqual(await page.evaluate(()=>[window.latePassages,sailQA.Weather.ovr,sailQA.underway]),[0,-1,true]);
    await page.goto(game+'?test');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && document.documentElement.hasAttribute('data-manual-frames'));
    assert.equal(await page.evaluate(()=>sailQA.scenePresented),false);
    await page.evaluate(()=>sailQA.render());
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
  } finally {await page.close();}
}
async function checkTempleEntry(browser) {
  const page=await browser.newPage({viewport:{width:720,height:480},offline:true});
  try {
    await page.goto(game);
    await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready');
    assert.ok(await page.evaluate(()=>sailQA.PR.undersea?.u.uEye && !!sailQA.PR.plankton?.u.uSite),
      'The two underwater programs are linked before the helm is handed over');
    await page.locator('#launch').click();
    await page.evaluate(()=>{
      sailQA.Waves.originX=sailQA.templeSite.x+18; sailQA.Waves.originZ=sailQA.templeSite.z;
      sailQA.Boat.x=sailQA.Boat.z=0; sailQA.TempleView.update();
    });
    await page.locator('#temple-look').click();
    assert.deepEqual(await page.evaluate(()=>[sailQA.TempleView.active,sailQA.gl.getError()]),[true,0]);
    await page.clock.install();
    await page.addInitScript(()=>{
      window.passageChanges=0;
      document.addEventListener('departurepassagechange',()=>window.passageChanges++);
    });
    await page.goto(game+'?scene=19');
    await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready');
    assert.deepEqual(await page.evaluate(()=>[sailQA.TempleView.active,!!sailQA.PR.undersea.u.uEye,!!sailQA.PR.plankton.u.uSite,sailQA.gl.getError()]),
      [true,true,true,0]);
    await page.clock.fastForward(22500);
    assert.deepEqual(await page.evaluate(()=>[sailQA.underway,sailQA.TempleView.active,window.passageChanges]),[true,true,0]);
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    await checkDownload(browser);
    await checkPassages(browser);
    await checkTempleEntry(browser);
    for (const mode of ['parallel','fallback','invalid','no-webgl']) await check(browser,mode);
  }
  finally { await browser.close(); }
  console.log('Streamed launch and audio, real shader progress, first frame, fallback and error recovery passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
