// A slow pipeline compile must leave the launch controls available and render once the driver is ready.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const {observeBrowserAudio}=require('./observe-browser-audio.cjs');
const {observeBoot,assertBootProgress}=require('./observe-boot.cjs');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const game=qaGameURL(process.argv[2]);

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
    assert.ok(await page.locator('#err-retry').isVisible());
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
      const probe=window.bootProbe={started:0,allowed:0,release:false};
      if(mode==='gated'){
        // Hold every pipeline past the first `allowed` ones, as a slow driver would. The mip and depth-resolve pipelines
        // gpu.js compiles as it loads are not steps of the boot progress, and pass.
        const compile=GPUDevice.prototype.createRenderPipelineAsync;
        GPUDevice.prototype.createRenderPipelineAsync=async function(descriptor) {
          if(descriptor.label==='mip level' || descriptor.label==='depth resolve') return compile.call(this,descriptor);
          const order=++probe.started;
          while(order>probe.allowed && !probe.release) await new Promise(resolve=>setTimeout(resolve,20));
          return compile.call(this,descriptor);
        };
      }
    },mode);
    await page.addInitScript(observeBoot);
    await page.goto(game);
    if (mode==='gated') {
      await page.waitForFunction(()=>bootProbe.started>3);
      await page.evaluate(()=>{bootProbe.allowed=3;});
      await page.waitForFunction(()=>/^正在编译画面着色器 [1-9]\d*\/\d+$/.test(document.querySelector('#boot-status').textContent));
      // Other stages may still be moving the bar, so both are read in one call.
      assert.ok(await page.evaluate(()=>{
        const bar=document.querySelector('#boot-progress');
        return document.querySelector('#boot-percent').textContent===Math.floor(bar.value/bar.max*100)+'%';
      }));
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
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    if(mode==='idle'){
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
    await assertBootProgress(page);
    const result=await page.evaluate(()=>({halted:sailQA.runtimeHalted,message:document.getElementById('err').textContent}));
    assert.equal(result.halted,false); assert.equal(result.message,'');
  } finally { await page.close(); }
}
// Use the same standalone QA input as the rest of this smoke. Serve it from an isolated,
// stable origin so a native and a recovered voyage read the same real IndexedDB account.
async function checkGraphicsFallback(browser) {
  const html=await fs.readFile(fileURLToPath(game));
  const server=http.createServer((req,res)=>{
    if (new URL(req.url,'http://localhost').pathname!=='/') return res.writeHead(404).end();
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'}).end(html);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/?test&nostart&voyage=free#helm';
  let context;
  const state=page=>page.evaluate(()=>({boot:document.documentElement.dataset.boot, error:document.querySelector('#err').textContent}));
  const faultKey='qa-startup-required-shader', marker='startup_required_sky_regression', stage='sky.vert';
  try {
    context=await browser.newContext({viewport:{width:900,height:600},serviceWorkers:'block'});
    const origin=new URL(url).origin;
    await context.route('**/*',route=>{
      const address=new URL(route.request().url());
      return address.origin===origin||address.protocol==='data:' ? route.continue() : route.abort();
    });
    const native=await context.newPage();
    let saved;
    try {
      await native.goto(url,{waitUntil:'commit'});
      await ensureUnderway(native);
      saved=await native.evaluate(async()=>{
        const {Ledger, VoyageSurvival, Weather, rendererInfo}=sailQA;
        if (rendererInfo.actual!=='webgpu') throw Error('No WebGPU for healthy control');
        const before=VoyageSurvival.position(), coins=Ledger.state.coins+17;
        await VoyageSurvival.relocate({x:before.x+240,z:before.z-230});
        await Ledger.change(draft=>{draft.coins=coins;});
        const {x,z,ship,heading}=Ledger.state.navigation.position;
        if (Math.hypot(Weather.absX()-x,Weather.absZ()-z)>3) throw Error('Fixture save was not applied to the live voyage');
        return {id:Ledger.state.archiveId,x,z,ship,heading,coins,fromX:before.x,fromZ:before.z};
      });
      assert.ok(Math.hypot(saved.x-saved.fromX,saved.z-saved.fromZ)>250);
    } finally { await native.close(); }
    for (const mode of ['invalid','no-webgpu','both-disabled']) {
      const page=await context.newPage(), navigations=[], errors=[];
      page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations.push(frame.url());});
      page.on('pageerror',error=>errors.push(error.message));
      try {
        await page.addInitScript(({mode,faultKey,marker,stage})=>{
          if (mode!=='invalid') Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true});
          if (mode==='invalid') {
            // A real required startup pipeline from programs.js / startup.js, not the first arbitrary utility module.
            const create=GPUDevice.prototype.createShaderModule;
            GPUDevice.prototype.createShaderModule=function(descriptor) {
              if (descriptor.label===stage && !sessionStorage.getItem(faultKey)) {
                sessionStorage.setItem(faultKey,stage);
                descriptor={...descriptor,code:descriptor.code+'\n'+marker+'\n'};
              }
              return create.call(this,descriptor);
            };
          }
          if (mode==='both-disabled') {
            const getContext=HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext=function(type,...rest) {
              return type==='webgl2' ? null : getContext.call(this,type,...rest);
            };
            Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){window.bootReport=JSON.parse(text);}},configurable:true});
          }
        },{mode,faultKey,marker,stage});
        await page.goto(url,{waitUntil:'commit'});
        if (mode==='both-disabled') {
          const detail=page.locator('#err');
          await detail.waitFor({state:'visible'});
          assert.match(await detail.textContent(),/没有 WebGPU[^]*不能打开 WebGL2/);
          assert.ok(await detail.getByRole('button',{name:'刷新页面'}).isVisible());
          assert.deepEqual(await page.evaluate(()=>[!!window.sailQA?.rendererReady,document.documentElement.dataset.boot]),[false,'error']);
          await page.locator('#err-report').click();
          await page.waitForFunction(()=>window.bootReport?.schema==='lonelysail-failure/1');
          const {graphics}=await page.evaluate(()=>window.bootReport);
          assert.equal(graphics.api,null);
          assert.equal(graphics.webgpu,false);
          assert.match(graphics.fallbackReason,/没有 WebGPU/);
          assert.deepEqual(navigations,[url]);
          assert.deepEqual(errors,[]);
          continue;
        }
        await page.waitForFunction(()=>{
          const root=document.documentElement;
          return ['ready','error'].includes(root.dataset.boot)||root.hasAttribute('data-manual-frames');
        });
        const boot=await state(page);
        assert.notEqual(boot.boot,'error',boot.error);
        await ensureUnderway(page);
        const result=await page.evaluate(faultKey=>{
          const {Boat,Ledger,Weather,Telemetry,graphics,rendererInfo}=sailQA;
          Telemetry.start();
          sailQA.render();
          const video=document.createElement('canvas');
          video.width=48; video.height=27;
          const context=video.getContext('2d');
          context.drawImage(sailQA.canvas,0,0,48,27);
          const {data}=context.getImageData(0,0,48,27);
          let lo=765, hi=0;
          for(let i=0;i<data.length;i+=4){const luma=data[i]+data[i+1]+data[i+2];lo=Math.min(lo,luma);hi=Math.max(hi,luma);}
          const {backend}=JSON.parse(sailQA.reportText()), {x,z}=Ledger.state.navigation.position;
          return {api:graphics.api, renderer:rendererInfo.actual, diagnostic:backend.api, reason:graphics.fallbackReason, diagnosticReason:backend.fallbackReason,
            boot:document.documentElement.dataset.boot, halted:sailQA.runtimeHalted, under:sailQA.underway, spread:hi-lo, fault:sessionStorage.getItem(faultKey),
            id:Ledger.state.archiveId, coins:Ledger.state.coins, ship:Boat.ship.id, x,z, boatX:Weather.absX(),boatZ:Weather.absZ(), rudder:Boat.rudder};
        },faultKey);
        assert.deepEqual([result.api,result.renderer,result.diagnostic,result.boot,result.halted,result.under],['webgl2','webgl2','webgl2','ready',false,true]);
        assert.equal(result.diagnosticReason,result.reason);
        assert.match(result.reason,mode==='invalid'?/未能编译启动管线[^]*(?:sky\.vert|startup_required_sky_regression)/:/没有 WebGPU/);
        assert.equal(result.fault,mode==='invalid'?stage:null);
        assert.deepEqual(navigations,mode==='invalid'?[url,url]:[url]);
        assert.equal(page.url(),url);
        assert.ok(result.spread>50,'fallback did not paint a nonblank frame');
        assert.deepEqual([result.id,result.coins,result.ship,result.x,result.z],[saved.id,saved.coins,saved.ship,saved.x,saved.z]);
        assert.ok(Math.hypot(result.boatX-saved.x,result.boatZ-saved.z)<3,'fallback boat is not at the saved position');
        await page.keyboard.down('ArrowRight');
        try {
          const turn=await page.evaluate(()=>{
            const before=sailQA.S.simT;
            for(let i=0;i<60;i++)sailQA.step(1/60);
            return {pressed:sailQA.Keys.ArrowRight===true, rudder:sailQA.Boat.rudder, advanced:sailQA.S.simT-before};
          });
          assert.ok(turn.pressed&&turn.advanced>.5&&turn.rudder<-.08&&turn.rudder<result.rudder-.07,JSON.stringify(turn));
        } finally { await page.keyboard.up('ArrowRight'); }
        assert.deepEqual(errors,[]);
        await page.evaluate(({x,z,heading})=>sailQA.VoyageSurvival.relocate({x,z,heading}),saved);
      } finally { await page.close(); }
    }
    console.log('Required shader and absent WebGPU recover to WebGL2 on the same saved voyage; both APIs absent give an error.');
  } finally {
    await context?.close();
    await new Promise(resolve=>server.close(resolve));
  }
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
    assert.equal(await page.evaluate(c=>sailQA.canvas===c,firstCanvas),true);
    assert.ok(await label.evaluate(el=>el.tabIndex<0 && !el.matches('button,a,input,[role=button]')));
    const read=()=>page.evaluate(()=>({
      weather:sailQA.OVR[sailQA.Weather.ovr].name,selection:sailQA.harbourPassage.weather,
      hour:sailQA.harbourPassage.hour,label:document.querySelector('#departure-weather').textContent
    }));
    const first=await read();
    assert.equal(first.weather,'晨间薄雾');
    await label.evaluate(el=>el.click());
    assert.deepEqual(await read(),first,'The weather description is passive');
    const intro=page.locator('#departure-intro');
    const seenCopy=[await intro.textContent()];
    const approvedCopy=["岸上的灯火渐渐远去。今夜不急着归航。","海图上还有许多空白。趁风还在，去看看远处的海。","海图上有些地方没有名字。归来的水手很少谈起那些地方。","远处的灯塔守着归港的船。再往外，便是你未曾见过的海。","天地辽阔，此身如舟。","夜色渐深，岸线已看不见了。远处还有一盏灯没有熄灭。"];
    assert.ok(approvedCopy.includes(seenCopy[0]));
    // The opening harbour gives way to a tour of the chart's finest water.
    const berth=()=>page.evaluate(()=>({x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),hour:sailQA.Weather.hour,
      sky:sailQA.Weather.ovr,ledger:JSON.stringify(sailQA.Ledger.state)}));
    const home=await berth(), names=await page.evaluate(()=>Object.keys(sailQA.titleSeaShots));
    const seen=[];
    async function nextSea() {
      const last=await page.evaluate(()=>sailQA.titleSea);
      await page.clock.fastForward(11000);
      await page.waitForFunction(last=>sailQA.titleSea && sailQA.titleSea!==last,last);
      return page.evaluate(()=>({id:sailQA.titleSea,label:document.querySelector('#departure-weather').textContent,
        caption:window.LoneSailCover.startupText(sailQA.titleSea),x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),
        moored:!sailQA.underway}));
    }
    for (let i=0;i<names.length;i++) {
      const sea=await nextSea();
      assert.equal(sea.label,sea.caption);
      assert.ok(sea.moored,'The tour never casts the player off');
      assert.ok(Math.hypot(sea.x-home.x,sea.z-home.z)>200,sea.id+' lies away from the opening berth');
      seen.push(sea.id);
      const copy=await intro.textContent();
      assert.ok(approvedCopy.includes(copy),copy);
      assert.notEqual(copy,seenCopy.at(-1),'Cover copy does not repeat on adjacent scenes');
      seenCopy.push(copy);
    }
    assert.deepEqual(seen.slice().sort(),names.sort(),'Every sea appears once a round');
    assert.deepEqual([...new Set(seenCopy)].sort(),approvedCopy.sort(),'All approved cover lines appear');
    console.log('Start page seas:',seen.join(', '));
    // A panel, like every other control, finds the boat back at her berth under her own sky.
    const atBerth=(now,action)=>{
      assert.ok(Math.hypot(now.x-home.x,now.z-home.z)<40,action+' starts '+Math.hypot(now.x-home.x,now.z-home.z)+' m from the berth');
      assert.ok(Math.abs(now.hour-home.hour)<.3,action+' keeps the berth clock');
    };
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    const charted=await berth();
    atBerth(charted,'The chart');
    assert.equal(charted.sky,home.sky);
    assert.equal(charted.ledger,home.ledger,'The tour leaves no trace in the account');
    assert.equal(await label.textContent(),first.label);
    await page.clock.fastForward(11000);
    assert.equal(await page.evaluate(()=>sailQA.titleSea),null,'An open panel holds the tour');
    await page.keyboard.press('Escape');
    await nextSea();
    await page.evaluate(()=>sailQA.byId('launch').click());
    assert.deepEqual(await page.evaluate(()=>[sailQA.underway,sailQA.titleSea]),[true,null]);
    atBerth(await berth(),'Castoff');
    assert.equal(await page.evaluate(c=>document.querySelector('#c')===c && sailQA.canvas===c,firstCanvas),true);
    await firstCanvas.dispose();
    await page.evaluate(()=>{
      window.latePassages=0;
      document.addEventListener('departurepassagechange',()=>window.latePassages++);
    });
    const castoffCopy=await intro.textContent();
    await page.clock.fastForward(22500);
    assert.equal(await intro.textContent(),castoffCopy,'Cover text stops at castoff');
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
    // Keep the water column pending past the first playable frame, including on a fast GPU.
    await page.addInitScript(()=>{
      if (!navigator.gpu || location.search!=='?seed=4') return;
      const create=GPUDevice.prototype.createRenderPipelineAsync;
      const gate=new Promise(resolve=>{window.releaseWater=resolve;});
      GPUDevice.prototype.createRenderPipelineAsync=function(options) {
        const pipeline=create.call(this,options);
        if (options.label!=='water column') return pipeline;
        window.waterIssued=true;
        return gate.then(()=>pipeline);
      };
    });
    await page.goto(game+'?seed=4');
    await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready');
    assert.ok(await page.evaluate(()=>sailQA.PR.undersea?.u.uEye && !!sailQA.PR.plankton?.u.uSite),
      'The two underwater programs have their uniforms at handover');
    // The live departure camera can be facing away from the berth even after its cargo has loaded.
    // C twice selects the normal deck view; drag its gaze to the actual home berth.
    const cargoDeadline=Date.now()+30000;
    const cargoTimeLeft=()=>Math.max(1,cargoDeadline-Date.now());
    const berth=await page.evaluate(()=>{
      const p=sailQA.HARBOURS.find(port=>port.id==='home'), w=sailQA.harbourWorks.home;
      return [p.x,p.z,w.x,w.z,w.gangway+11];
    });
    await page.keyboard.press('c'); await page.keyboard.press('c');
    const turn=await page.waitForFunction(([x,z,dx,dz])=>{
      const {Boat,Cam,Globe,Waves,angWrap}=sailQA;
      if (Cam.mode!==2 || Cam.first) return false;
      const bearing=Math.atan2(Globe.dx(x-Waves.originX)+dx-Cam.pos[0],z-Waves.originZ+dz-Cam.pos[2]);
      return {pixels:Math.round(angWrap(bearing-Boat.heading-Cam.yawOff)/.005)};
    },berth,{timeout:cargoTimeLeft()});
    const {pixels}=await turn.jsonValue();
    await turn.dispose();
    for (let remaining=pixels;remaining;) {
      const movement=Math.max(-300,Math.min(300,remaining));
      await page.locator('#c').hover({position:{x:360,y:160},timeout:cargoTimeLeft()});
      await page.mouse.down();
      await page.mouse.move(360+movement,160);
      await page.mouse.up();
      remaining-=movement;
    }
    // Leave from the confirmed caster frame, before the regular frame loop can cull the berth.
    await page.waitForFunction(([x,z,dx,dz,radius])=>{
      const {Boat,Cam,Globe,TempleView,Waves,harbourRenderer,inView,render,templeSite}=sailQA;
      const bx=Globe.dx(x-Waves.originX)+dx,bz=z-Waves.originZ+dz;
      if (!(Math.hypot(bx-Cam.pos[0],bz-Cam.pos[2])<115 &&
            inView(Cam.vp,bx,bz,radius,13) && harbourRenderer.cargoCasters>0)) return false;
      Waves.originX=templeSite.x+18; Waves.originZ=templeSite.z;
      Boat.x=Boat.z=0; TempleView.update(); render();
      return true;
    },berth,{timeout:cargoTimeLeft()});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(()=>document.getElementById('err').textContent),'');
    await page.keyboard.press('c');  // Return from deck to the original follow view.
    await page.locator('#launch').click();
    if (await page.evaluate(()=>sailQA.rendererInfo.actual==='webgpu')) {
      assert.equal(await page.evaluate(()=>window.waterIssued),true);
      assert.ok(await page.locator('#temple-look').isDisabled());
      await page.keyboard.press('v');
      assert.equal(await page.evaluate(()=>sailQA.TempleView.active),false);
      await page.evaluate(()=>window.releaseWater());
    }
    await page.locator('#temple-look').click();
    assert.deepEqual(await page.evaluate(()=>[sailQA.TempleView.active,sailQA.runtimeHalted]),[true,false]);
    await page.clock.install();
    await page.addInitScript(()=>{
      window.passageChanges=0;
      document.addEventListener('departurepassagechange',()=>window.passageChanges++);
    });
    await page.goto(game+'?scene=19');
    await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready');
    assert.deepEqual(await page.evaluate(()=>[sailQA.TempleView.active,!!sailQA.PR.undersea.u.uEye,!!sailQA.PR.plankton.u.uSite,sailQA.runtimeHalted]),
      [true,true,true,false]);
    await page.clock.fastForward(22500);
    assert.deepEqual(await page.evaluate(()=>[sailQA.underway,sailQA.TempleView.active,window.passageChanges]),[true,true,0]);
  } finally {await page.close();}
}

(async()=>{
  const browser=await launchBrowser();
  try {
    await checkDownload(browser);
    await checkPassages(browser);
    await checkTempleEntry(browser);
    for (const mode of ['gated','idle']) await check(browser,mode);
    await checkGraphicsFallback(browser);
  }
  finally { await browser.close(); }
  console.log('Streamed launch and audio, real pipeline progress, first frame, idle harbour and error recovery passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
