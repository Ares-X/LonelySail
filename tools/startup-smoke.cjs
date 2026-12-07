// A slow shader link must leave the launch controls available and render once the driver is ready.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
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
        assert.deepEqual(await page.evaluate(()=>[!!window.GAME,underway,queuedDeparture]),[false,false,true]);
        await page.evaluate(()=>{bootProbe.release=true;});
        await page.waitForFunction(()=>bootRoot.dataset.boot==='ready' && underway);
        await page.keyboard.press('h');
        await page.locator('#help[open]').waitFor();
        const stopped=await page.evaluate(()=>S.simT);
        await page.setViewportSize({width:720,height:480});
        await page.waitForFunction(()=>canvas.width===720 && canvas.height===480);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(()=>S.simT),stopped);
        await page.keyboard.press('Escape');
      }
    }
    await page.waitForFunction(()=>!!window.GAME);
    if(mode==='fallback'){
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
      const idle=await page.evaluate(async()=>{
        const draw=render, start=[Boat.x,Boat.z], time=S.simT, distance=S.dist, started=performance.now();
        let frames=0;
        render=(...args)=>{frames++; return draw(...args);};
        try {
          while(frames<2 && performance.now()-started<1800) await new Promise(resolve=>requestAnimationFrame(resolve));
          return {frames,elapsed:S.simT-time,travel:Math.hypot(Boat.x-start[0],Boat.z-start[1]),earned:S.dist-distance};
        } finally { render=draw; }
      });
      assert.ok(idle.elapsed>0 && idle.frames>=2 && idle.travel>0 && idle.earned===0,JSON.stringify(idle));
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
          GAME.step(1/30);
          flash=Math.max(flash,Storm.flash);
        }
        return {weather:OVR[Weather.ovr].name,wind:Weather.cur.wind,rain:Weather.cur.rain,
          lightning:Weather.cur.lightning,wave:Waves.Hs,flash};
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
    assert.equal(await page.evaluate(c=>gl.canvas===c && harbourRenderer.renderer.getContext()===gl,firstCanvas),true);
    assert.ok(await label.evaluate(el=>el.tabIndex<0 && !el.matches('button,a,input,[role=button]')));
    const read=()=>page.evaluate(()=>({
      weather:OVR[Weather.ovr].name,selection:departurePassage.weather,
      hour:harbourPassage.hour,label:document.querySelector('#departure-weather').textContent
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
      const hour=await page.evaluate(()=>{GAME.warm(2.6); return Weather.hour;});
      assert.ok(Math.abs(hour-sample.hour)<.1,`The ship clock reached ${hour} for ${sample.weather} at ${sample.hour}`);
      assert.notEqual(sample.weather,seen.at(-1));
      seen.push(sample.weather);
    }
    assert.deepEqual(seen.slice(0,7).sort(),['晨间薄雾','微风','晴朗','小雨','风暴','雷暴','暴雨'].sort());
    console.log('Automatic first-screen passages:',seen.join(', '));
    const passage=await page.evaluate(()=>{
      const before={x:Boat.x,z:Boat.z,heading:Boat.heading,hour:Weather.hour};
      const waiting=!underway;
      byId('launch').click();
      return {waiting,underway,positionShift:Math.hypot(Boat.x-before.x,Boat.z-before.z),
        turn:Boat.heading-before.heading,clockShift:Weather.hour-before.hour};
    });
    assert.ok(passage.waiting && passage.underway);
    assert.equal(await page.evaluate(c=>document.querySelector('#c')===c && gl.canvas===c,firstCanvas),true);
    await firstCanvas.dispose();
    assert.deepEqual([passage.positionShift,passage.turn,passage.clockShift],[0,0,0],'Castoff inherits the displayed vessel and clock');
    await page.evaluate(()=>{
      window.latePassages=0;
      document.addEventListener('departurepassagechange',()=>window.latePassages++);
    });
    await page.clock.fastForward(22500);
    assert.deepEqual(await page.evaluate(()=>[window.latePassages,Weather.ovr,underway]),[0,-1,true]);
    await page.goto(game+'?test');
    await page.waitForFunction(()=>window.GAME && document.documentElement.hasAttribute('data-manual-frames'));
    assert.equal(await page.evaluate(()=>scenePresented),false);
    await page.evaluate(()=>GAME.render());
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
  } finally {await page.close();}
}
async function checkTempleEntry(browser) {
  const page=await browser.newPage({viewport:{width:720,height:480},offline:true});
  try {
    await page.goto(game);
    await page.waitForFunction(()=>bootRoot.dataset.boot==='ready');
    assert.ok(await page.evaluate(()=>PR.undersea?.u.uEye && !!PR.plankton?.u.uSite),
      'The two underwater programs are linked before the helm is handed over');
    await page.locator('#launch').click();
    await page.evaluate(()=>{
      Waves.originX=templeSite.x+18; Waves.originZ=templeSite.z;
      Boat.x=Boat.z=0; TempleView.update();
    });
    await page.locator('#temple-look').click();
    assert.deepEqual(await page.evaluate(()=>[TempleView.active,gl.getError()]),[true,0]);
    await page.clock.install();
    await page.addInitScript(()=>{
      window.passageChanges=0;
      document.addEventListener('departurepassagechange',()=>window.passageChanges++);
    });
    await page.goto(game+'?scene=19');
    await page.waitForFunction(()=>bootRoot.dataset.boot==='ready');
    assert.deepEqual(await page.evaluate(()=>[TempleView.active,!!PR.undersea.u.uEye,!!PR.plankton.u.uSite,gl.getError()]),
      [true,true,true,0]);
    await page.clock.fastForward(22500);
    assert.deepEqual(await page.evaluate(()=>[underway,TempleView.active,window.passageChanges]),[true,true,0]);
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
