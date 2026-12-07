/* Real browser frame cadence baseline, not a synthetic ?test simulation.
   npm ci && npm run build
   node tools/performance-baseline.cjs --scenario=storm --seconds=30
   node tools/performance-baseline.cjs --scenario=all --seconds=30 --output=output/perf.json
   node tools/performance-baseline.cjs --scenario=storm --seconds=1800 --width=390 --height=844 --dpr=3
   Headed Chrome is the default. A small viewport is not a mobile-device benchmark.
   CHROME_CHANNEL and PLAYWRIGHT_PATH work like the existing smoke tools.
*/
'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const captureSeed = 9848;
const backendForRequest = {legacy:'legacy',webgpu:'webgpu',forceWebGL:'three-webgl2'};
const renderPasses = ['ocean','showerAtlas','skyReflection','vesselShadow','sceneReflection','sky','seaMist','spindrift','postProcess'];
const scenarios = {
  harbour: {query:'nostart'},
  calm: {query:'scene=02'},
  storm: {query:'scene=04'},
  glacier: {query:'scene=glacier-approach'},
  fishing: {query:'scene=fishing-ledge', action:'fishing'},
  myth: {query:'scene=17'},
  'black-pearl': {query:'nostart',action:'black-pearl'}
};

function distribution(values) {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!sorted.length) return null;
  const p=q=>sorted[Math.max(0,Math.ceil(q*sorted.length)-1)];
  return {count:sorted.length,mean:sorted.reduce((a,b)=>a+b,0)/sorted.length,
    p50:p(.5),p95:p(.95),p99:p(.99),max:sorted.at(-1)};
}
function summarize(frames,gpu,captureWallMs) {
  const intervals=frames.slice(1).map((f,i)=>f.ts-frames[i].ts);
  const span=frames.length>1?frames.at(-1).ts-frames[0].ts:0;
  const dimensions={};
  let qualityChanges=0, presentationCount=0, previousQuality;
  for(const f of frames){
    if (f.draws>0) presentationCount++;
    const key=f.width+'x'+f.height+'@'+f.quality;
    dimensions[key]=(dimensions[key]||0)+1;
    if (previousQuality!==undefined && previousQuality!==key) qualityChanges++;
    previousQuality=key;
  }
  const simSeconds=frames.length>1?frames.at(-1).sim-frames[0].sim:0;
  const clockSeconds=frames.length>1?frames.at(-1).clock-frames[0].clock:0;
  const distance=frames.length>1?frames.at(-1).distance-frames[0].distance:0;
  return {frameCount:frames.length,presentationCount,captureWallMs,observedSpanMs:span,
    averageFps:span>0?intervals.length*1000/span:null,
    observedSimulationSeconds:simSeconds,
    simulationSecondsPerWallSecond:span>0?simSeconds*1000/span:null,
    clockSecondsPerWallSecond:span>0?clockSeconds*1000/span:null,
    distanceMeters:distance,effectiveSpeedKnots:span>0?distance*1943.844/span:null,
    frameIntervalMs:distribution(intervals),
    frameCallbackWallMs:distribution(frames.map(f=>f.callback)),
    simulationCallbackWallMs:distribution(frames.filter(f=>f.steps>0).map(f=>f.simMs)),
    renderSubmissionWallMs:distribution(frames.filter(f=>f.draws>0).map(f=>f.renderMs)),
    gpuSampleMs:distribution(gpu),
    longFrameOver33msRatio:intervals.length?intervals.filter(v=>v>33.34).length/intervals.length:null,
    longFrameOver50msRatio:intervals.length?intervals.filter(v=>v>50).length/intervals.length:null,
    maxGapIncludingCaptureEndMs:frames.length?intervals.reduce((max,value)=>Math.max(max,value),Math.max(frames[0].ts,captureWallMs-frames.at(-1).ts)):captureWallMs,
    dimensionsAndQualityFrames:dimensions,qualityChanges};
}
function selfTest(){
  assert.equal(distribution([]),null);
  assert.deepEqual(distribution([5,1,3,2,4]),{count:5,mean:3,p50:3,p95:5,p99:5,max:5});
  const rows=[0,20,40,100].map((ts,i)=>({ts,sim:i*.025,clock:i*.025,distance:i*.1,
    callback:2,steps:1,draws:1,simMs:1,renderMs:1,width:800,height:450,quality:i===3?'auto:5':'auto:6'}));
  const s=summarize(rows,[7,9],110);
  assert.equal(s.averageFps,30);
  assert.equal(s.frameIntervalMs.p95,60);
  assert.equal(s.longFrameOver50msRatio,1/3);
  assert.equal(s.gpuSampleMs.mean,8);
  assert.equal(s.maxGapIncludingCaptureEndMs,60);
  assert.equal(s.dimensionsAndQualityFrames['800x450@auto:6'],3);
  assert.equal(s.qualityChanges,1);
  assert.equal(s.presentationCount,4);
  assert.ok(Math.abs(s.effectiveSpeedKnots-5.831532)<1e-9);
  assert.ok(Math.abs(s.simulationSecondsPerWallSecond-.75)<1e-9);
  assert.equal(summarize([],[],100).averageFps,null);
  assert.equal(options(['--gpu-passes']).quality,1);
  assert.equal(options(['--gpu-passes','--quality=.75']).quality,.75);
  assert.throws(()=>options(['--quality=.1']),/Invalid quality/);
  assert.throws(()=>options(['--renderer=auto']),/Unknown renderer/);
  assert.throws(()=>options(['--rounds=1.5']),/Invalid rounds/);
  assert.deepEqual(measurements(options(['--scenario=storm','--renderer=legacy,webgpu,forceWebGL','--rounds=3'])).map(m=>m.renderer),
    ['legacy','webgpu','forceWebGL','webgpu','forceWebGL','legacy','forceWebGL','legacy','webgpu']);
  const route={scenario:'storm',requestedRenderer:'webgpu',matched:true};
  const [rounds]=summarizeRounds([1,2,50].map(p95=>({...route,failed:p95===50,summary:{frameIntervalMs:{p95}}})));
  assert.deepEqual(rounds.rafP95Ms,{min:1,median:1.5,max:2});
  assert.equal(rounds.excludedRounds,1);
  assert.equal(rounds.gpuP95Ms,null);
  testPassProfiler();
  console.log('Performance baseline aggregation and asynchronous GPU timing self-tests passed');
}
function testPassProfiler() {
  const source=readFileSync(path.join(__dirname,'..','src','render','performance.js'),'utf8');
  const RenderPassProfiler=vm.runInNewContext(source+'\nRenderPassProfiler;');
  const ext={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2};
  let active=null, disjoint=false, available=false, lost=false, deleted=0;
  const gl={
    CURRENT_QUERY:3, QUERY_RESULT_AVAILABLE:4, QUERY_RESULT:5,
    isContextLost:()=>lost, getParameter:()=>{const value=disjoint; disjoint=false; return value;},
    getQuery:()=>active, createQuery:()=>({}),
    deleteQuery:()=>deleted++,
    beginQuery:(_,query)=>{assert.equal(active,null); active=query;},
    endQuery:()=>{assert.ok(active); active=null;},
    getQueryParameter:(_,parameter)=>{
      if(parameter===gl.QUERY_RESULT_AVAILABLE)return available;
      assert.ok(available,'must not ask for results until the GPU is ready');
      return 2_500_000;
    }
  };
  const p=new RenderPassProfiler(gl,ext,['ocean','sky']);
  assert.equal(p.frame(0,false),null);
  assert.equal(p.frame(0,true),p);
  p.begin('ocean');
  assert.throws(()=>p.begin('ocean'),/overlap/);
  p.begin('sky');
  p.end();
  p.poll();
  assert.equal(deleted,0);
  available=true;
  assert.equal(p.frame(44,true),null);
  assert.equal(p.samples.ocean[0],2.5);
  assert.equal(deleted,1);
  assert.equal(p.frame(100,true),p);
  p.begin('sky'); p.end();
  disjoint=true;
  p.poll();
  assert.equal(p.disjoint,1);
  assert.equal(p.samples.sky,undefined);
  assert.equal(p.dropped,1);
  assert.equal(deleted,2);
  active={};
  assert.equal(p.frame(200,true),null);
  active=null;
  assert.equal(p.frame(200,true),p);
  p.begin('ocean'); p.end(false);
  assert.equal(active,null);
  assert.equal(deleted,3);
  assert.equal(p.frame(250,true),p);
  p.begin('sky'); p.end();
  lost=true;
  assert.equal(p.frame(300,true),null);
  assert.equal(p.pending.length,0);
  assert.equal(deleted,3);
}
function options(args){
  const o={scenario:'all',seconds:30,warmup:5,width:1920,height:1080,dpr:1,
    file:path.resolve(__dirname,'..','lone_sail_v2.html'),output:null,headless:false,
    quality:0,gpuPasses:false,renderer:'legacy',rounds:1,raw:false,visuals:null};
  for(const a of args){
    if(a==='--headless'){o.headless=true;continue;}
    if(a==='--gpu-passes'){o.gpuPasses=true;continue;}
    if(a==='--raw'){o.raw=true;continue;}
    const m=/^--([^=]+)=(.+)$/.exec(a);
    if(!m||!Object.hasOwn(o,m[1])||typeof o[m[1]]==='boolean')throw Error('Unknown option: '+a);
    o[m[1]]=typeof o[m[1]]==='number'?Number(m[2]):m[2];
  }
  for(const k of ['seconds','warmup','width','height','dpr']){
    if(!Number.isFinite(o[k])||o[k]<(k==='warmup'?0:1))throw Error('Invalid '+k);
  }
  if(!Number.isSafeInteger(o.width)||!Number.isSafeInteger(o.height)||o.width>7680||o.height>4320||o.dpr>4||o.seconds>3600||o.warmup>120)throw Error('Invalid size or capture duration');
  if(o.quality!==0 && (!Number.isFinite(o.quality)||o.quality<.5||o.quality>1.5))throw Error('Invalid quality');
  if(o.gpuPasses && !o.quality)o.quality=1;
  if(o.scenario!=='all'&&!Object.hasOwn(scenarios,o.scenario))throw Error('Unknown scenario '+o.scenario);
  if(!Number.isInteger(o.rounds)||o.rounds<1||o.rounds>30)throw Error('Invalid rounds');
  const renderers=o.renderer.split(',');
  for(const renderer of renderers)if(!Object.hasOwn(backendForRequest,renderer))throw Error('Unknown renderer '+renderer);
  if(new Set(renderers).size!==renderers.length)throw Error('Duplicate renderer');
  return o;
}
function measurements(o) {
  const plan=[], renderers=o.renderer.split(',');
  for(const scenario of o.scenario==='all'?Object.keys(scenarios):[o.scenario]){
    for(let round=0;round<o.rounds;round++){
      for(let i=0;i<renderers.length;i++)plan.push({scenario,round:round+1,renderer:renderers[(i+round)%renderers.length]});
    }
  }
  return plan;
}
function summarizeRounds(runs){
  const groups=new Map();
  for(const run of runs){
    const key=run.scenario+'/'+run.requestedRenderer;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(run);
  }
  return [...groups.values()].map(group=>{
    const valid=group.filter(run=>!run.failed && run.matched);
    const spread=values=>{
      const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
      if(!sorted.length)return null;
      const middle=Math.floor(sorted.length/2);
      const median=sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
      return {min:sorted[0],median,max:sorted.at(-1)};
    };
    return {scenario:group[0].scenario,renderer:group[0].requestedRenderer,validRounds:valid.length,
      excludedRounds:group.length-valid.length,rafP95Ms:spread(valid.map(r=>r.summary.frameIntervalMs?.p95)),
      cpuSubmitP95Ms:spread(valid.map(r=>r.summary.renderSubmissionWallMs?.p95)),
      gpuP95Ms:spread(valid.map(r=>r.summary.gpuSampleMs?.p95))};
  });
}
function seedGame(seed){
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function readBackend(){
  const info=window.LoneSailRenderer;
  // Historical baseline builds predate the selector. Only the already-running
  // native context can identify those builds, never the URL or navigator.gpu.
  if(!info)return {requested:null,actual:typeof gl!=='undefined' && gl instanceof WebGL2RenderingContext?'legacy':null,
    fallbackReason:null,capabilities:null,revision:null};
  const {requested,actual,fallbackReason,capabilities,revision}=info;
  return {requested,actual,fallbackReason,capabilities,revision};
}
function gameURL(o,name,renderer,testing=false) {
  const url=pathToFileURL(path.resolve(o.file));
  url.search=scenarios[name].query;
  url.searchParams.set('renderer',renderer);
  if(o.gpuPasses && renderer==='webgpu' && !testing)url.searchParams.set('gpuProfile','1');
  if(testing)url.searchParams.set('test','');
  return url.href;
}
async function configureScene(page,o,name){
  const config=scenarios[name];
  if(config.action==='black-pearl'){
    await page.keyboard.press('b');
    await page.locator('#fleet-list button[data-ship="black-pearl"]').click();
    if(await page.locator('#fleet').evaluate(el=>el.open))await page.locator('#fleet .panel-close').click();
    assert.equal(await page.evaluate(()=>GAME.Boat.ship.id),'black-pearl');
  }
  if(config.action==='fishing'){
    await page.keyboard.press('f');
    await page.waitForFunction(()=>GAME.Fishing.phase!=='off');
  }
  if(o.quality)await page.evaluate(quality=>{
    RenderResolution.automatic=false;
    RT.quality=quality;
    RenderResolution.observe(0);
  },o.quality);
}
async function measure(browser,o,name,renderer){
  const context=await browser.newContext({viewport:{width:o.width,height:o.height},deviceScaleFactor:o.dpr});
  try{
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('crash',()=>errors.push('page crashed'));
    let capturing=false;
    page.on('framenavigated',frame=>{
      if(capturing && frame===page.mainFrame())errors.push('game navigated or reloaded during capture');
    });
    // Capture the actual game callback. No manual rendering, no synthetic clock and no readPixels.
    await page.addInitScript(seedGame,captureSeed);
    await page.addInitScript(()=>{
      const state=window.__sailPerf={active:false,inFrame:false,hidden:false,frames:[],gpu:[],simMs:0,renderMs:0,steps:0,draws:0,start:0};
      const ready=new MutationObserver(()=>{
        if(document.documentElement?.dataset.boot==='ready'){
          state.readyMs=performance.now();
          ready.disconnect();
        }
      });
      ready.observe(document,{subtree:true,attributes:true,attributeFilter:['data-boot']});
      document.addEventListener('visibilitychange',()=>{
        if(state.active && document.hidden)state.hidden=true;
      });
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>raf(ts=>{
        if(!state.active){cb(ts);return;}
        const start=performance.now();
        state.simMs=state.renderMs=state.steps=state.draws=0;
        state.inFrame=true;
        try{cb(ts);}finally{state.inFrame=false;}
        // Three dispatches the game callback from its own RAF wrapper. Ignore
        // unrelated animation callbacks that never simulated or drew a frame.
        if(cb.name!=='frame' && !state.steps && !state.draws)return;
        const callback=performance.now()-start;
        state.frames.push({ts:ts-state.start,callback,sim:GAME.S.simT,clock:GAME.S.wt,distance:GAME.S.dist,
          simMs:state.simMs,renderMs:state.renderMs,steps:state.steps,draws:state.draws,
          width:state.canvas.width,height:state.canvas.height,quality:RenderResolution.automatic?'auto:'+RenderResolution.level:'manual:'+RT.quality});
      });
    });
    const url=gameURL(o,name,renderer);
    await page.goto(url,{timeout:120000});
    await page.waitForFunction(()=>Boolean(window.GAME) && document.documentElement.dataset.boot==='ready',
      null,{timeout:120000});
    await configureScene(page,o,name);
    const backend=await page.evaluate(readBackend),legacy=backend.actual==='legacy';
    const device=await page.evaluate(legacy=>{
      const info=legacy && gl.getExtension('WEBGL_debug_renderer_info');
      return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,
        vendor:info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL):null,
        timerQuery:legacy?!!seaFrameTimer.ext:null,devicePixelRatio:window.devicePixelRatio,
        secureContext:isSecureContext,userAgent:navigator.userAgent};
    },legacy);
    // Only reuse hardware information if supplied by the renderer that owns the active device.
    if(!legacy){
      const adapter=backend.capabilities?.adapter;
      device.renderer=adapter && adapter!=='unavailable'?adapter:null;
      device.timerQuery=backend.capabilities?.timestampQuery??null;
    }
    await page.waitForTimeout(o.warmup*1000);
    await page.evaluate(({legacy,gpuPasses,renderPasses})=>{
      const state=window.__sailPerf,advance=advanceFrame,draw=render;
      state.contextLosses=0;
      state.canvas=document.getElementById('c');
      state.canvas.addEventListener('webglcontextlost',()=>state.contextLosses++);
      // A query queued during warm-up is outside the measured interval.
      if(legacy)seaFrameTimer.reset();
      const ext=legacy && seaFrameTimer.ext;
      state.profileAvailable=gpuPasses && typeof RenderPassProfiler!=='undefined' && !!ext &&
        gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)>0;
      if(state.profileAvailable)state.profiler=new RenderPassProfiler(gl,ext,renderPasses);
      if(!legacy && gpuPasses && typeof voyageRenderer!=='undefined' && voyageRenderer?.diagnostics){
        state.gpuDiagnostics=voyageRenderer.diagnostics;
        state.gpuDiagnostics.beginCapture();
      }
      advanceFrame=function(...args){
        if(!state.inFrame)return advance.apply(this,args);
        const start=performance.now();
        try{return advance.apply(this,args);}finally{state.steps++;state.simMs+=performance.now()-start;}
      };
      render=function(...args){
        if(!state.inFrame)return draw.apply(this,args);
        const start=performance.now();
        const timer=state.profiler?.frame(start,!RenderResolution.automatic);
        try{return draw.call(this,args[0],timer);}finally{
          // If a draw faults halfway through a pass, close that query before
          // yielding to the browser and discard the incomplete measurement.
          timer?.end(false);
          state.draws++;
          state.renderMs+=performance.now()-start;
        }
      };
      if(legacy){
        const read=seaFrameTimer.read;
        seaFrameTimer.read=function(...args){
          const value=read.apply(this,args);
          if(state.inFrame&&value!==null&&Number.isFinite(value))state.gpu.push(value*1000);
          return value;
        };
      }
      state.initial={simT:GAME.S.simT,clock:GAME.S.wt,hour:GAME.Weather.hour,weather:{...GAME.Weather.cur},
        camera:Array.from(GAME.Cam.pos),ship:GAME.Boat.ship.id,profile:RenderResolution.profile()};
      state.hidden=document.hidden;
      state.start=performance.now();
      state.active=true;
    },{legacy,gpuPasses:o.gpuPasses,renderPasses});
    capturing=true;
    await page.waitForTimeout(o.seconds*1000);
    const capture=await page.evaluate(legacy=>{
      const s=window.__sailPerf;
      s.active=false;
      const wall=performance.now()-s.start;
      const contextLost=legacy?gl.isContextLost():null;
      if(s.profiler){
        if(!contextLost)s.profiler.poll();
        s.profiler.discardPending();
      }
      const webgpuProfile=s.gpuDiagnostics?.endCapture();
      return {frames:s.frames,gpu:s.gpu,wall,readyMs:s.readyMs,profileAvailable:s.profileAvailable,webgpuProfile,
        passSamples:s.profiler?.samples, disjointEvents:s.profiler?.disjoint, droppedQueries:s.profiler?.dropped,
        initial:s.initial, contextLost, contextLosses:s.contextLosses, glError:legacy && !contextLost?gl.getError():null,
        errorText:document.getElementById('err').textContent, hidden:s.hidden,
        final:{clock:GAME.S.wt,hour:GAME.Weather.hour,ship:GAME.Boat.ship.id}};
    },legacy);
    const finalBackend=await page.evaluate(readBackend);
    const matched=backend.actual===backendForRequest[renderer] && backend.actual===finalBackend.actual;
    const summary=summarize(capture.frames,capture.gpu,capture.wall);
    const warnings=[];
    if(!matched)warnings.push('Requested '+renderer+', observed '+backend.actual+' → '+finalBackend.actual+'; exclude from requested-backend comparisons');
    if(!legacy)warnings.push('Experimental scene subset. Asset and pass parity are pending.');
    if(!device.renderer)warnings.push('GPU renderer unavailable; cannot confirm hardware acceleration');
    if(/swiftshader|llvmpipe|software|softpipe/i.test(device.renderer||''))warnings.push('Software renderer: not representative of hardware performance');
    const insufficient=capture.frames.length<2 || summary.presentationCount<2 || capture.wall<o.seconds*1000*.95;
    if(insufficient)warnings.push('Insufficient frame capture');
    if(capture.hidden)warnings.push('Page was hidden during capture');
    let gpuPasses=o.gpuPasses?{
      supported:capture.profileAvailable,
      elapsedMs:Object.fromEntries(Object.entries(capture.passSamples??{}).map(([pass,values])=>[pass,distribution(values)])),
      disjointEvents:capture.disjointEvents??0,droppedQueries:capture.droppedQueries??0
    }:null;
    if(capture.webgpuProfile){
      const profile=capture.webgpuProfile, byPass={};
      for(const frame of profile.samples){
        for(const [pass,ms] of Object.entries(frame.elapsedMs)){
          (byPass[pass]??=[]).push(ms);
        }
      }
      gpuPasses={supported:true,method:profile.method,completedFrames:profile.samples.length,skippedIncomplete:profile.skippedIncomplete,
        elapsedMs:Object.fromEntries(Object.entries(byPass).map(([pass,values])=>[pass,distribution(values)])),
        drawCalls:distribution(profile.samples.map(frame=>frame.drawCalls)),
        triangles:distribution(profile.samples.map(frame=>frame.triangles)),
        trackedBytes:distribution(profile.samples.map(frame=>frame.trackedBytes)),
        textureBytes:distribution(profile.samples.map(frame=>frame.textureBytes)),
        attributeBytes:distribution(profile.samples.map(frame=>frame.attributeBytes))};
    }
    if(gpuPasses && Object.keys(gpuPasses.elapsedMs).length===0)warnings.push('GPU pass timings unavailable');
    if(gpuPasses?.supported && /ANGLE Metal/i.test(device.renderer??''))
      warnings.push('ANGLE Metal times command-buffer intervals. Treat per-pass values as approximate and verify changes with a separate cadence capture.');
    if(!o.gpuPasses && !o.quality && summary.gpuSampleMs===null)
      warnings.push('No adaptive whole-frame GPU samples in this capture');
    const runtimeError=!!(capture.contextLost||capture.contextLosses||capture.errorText||capture.glError||errors.length);
    if(runtimeError)warnings.push('Runtime error/context loss during run');
    return {scenario:name,query:new URL(url).search.slice(1),requestedRenderer:renderer,backend,finalBackend,matched,device,summary,gpuPasses,
      gpuTiming:{source:legacy && device.timerQuery?'EXT_disjoint_timer_query_webgl2':capture.webgpuProfile?.method??null,wholeFrameAvailable:summary.gpuSampleMs!==null,
        passStatus:!o.gpuPasses?'not-requested':Object.keys(gpuPasses.elapsedMs).length?'sampled':'unavailable'},
      firstFrameReadyMs:capture.readyMs,warnings,failed:runtimeError||insufficient||capture.hidden||!matched,
      raw:o.raw?{frames:capture.frames,wholeFrameGpuMs:capture.gpu,passGpuMs:capture.passSamples??{},webgpuPassFrames:capture.webgpuProfile?.samples}:undefined,
      contextLost:capture.contextLost,contextLosses:capture.contextLosses,glError:capture.glError,errorText:capture.errorText,errors,
      initial:capture.initial,final:capture.final};
  }finally{await context.close();}
}
// Render the still at the same simulation tick in a fresh session, then run the
// ordinary frame callback for the video. Recording never shares a timed run.
async function captureVisuals(browser,o,scenario,renderer){
  const viewport={width:o.width,height:o.height};
  const context=await browser.newContext({viewport,deviceScaleFactor:o.dpr});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(seedGame,captureSeed);
    await page.goto(gameURL(o,scenario,renderer,true),{timeout:120000});
    await page.waitForFunction(()=>window.GAME,null,{timeout:120000});
    await configureScene(page,o,scenario);
    const pose=await page.evaluate(async()=>{
      GAME.warm(1);
      // Give terrain tiles and material uploads time to settle without advancing
      // either the simulation or the camera.
      const deadline=performance.now()+40000;
      for(;;){
        GAME.render();
        if((typeof coastMaterials==='undefined'||!coastMaterials||coastMaterials.ready) &&
           (typeof pendingCoastalTiles==='undefined'||!pendingCoastalTiles.size) &&
           (typeof pendingScenery==='undefined'||!pendingScenery.size) &&
           (typeof pendingGroves==='undefined'||!pendingGroves.size))break;
        if(performance.now()>deadline)throw Error('Scene streaming did not settle');
        await new Promise(resolve=>setTimeout(resolve,30));
      }
      const surface=document.getElementById('c');
      return {simT:GAME.S.simT,camera:Array.from(GAME.Cam.pos),width:surface.width,height:surface.height,
        ship:GAME.Boat.ship.id,hour:GAME.Weather.hour,origin:[GAME.Waves.originX,GAME.Waves.originZ]};
    });
    const backend=await page.evaluate(readBackend);
    assert.equal(backend.actual,backendForRequest[renderer],'Visual capture selected a different backend');
    await page.waitForFunction(()=>{
      const cover=document.getElementById('cover-art');
      return !cover || (getComputedStyle(cover).visibility==='hidden' && Number(getComputedStyle(cover).opacity)===0);
    });
    // Keep the same lens and gameplay state, and isolate the rendered world
    // from the instruments, cover art, and browser overlays in both captures.
    await page.addStyleTag({content:'body > :not(#c) { opacity: 0 !important; pointer-events: none !important; }'});
    const prefix=path.resolve(o.visuals,scenario+'-'+renderer);
    await fs.mkdir(path.dirname(prefix),{recursive:true});
    const still=prefix+'.png',video=prefix+'.webm';
    await page.screenshot({path:still});
    await page.screencast.start({path:video,size:viewport});
    try{
      await page.evaluate(()=>{
        if(running)throw Error('Test entry unexpectedly scheduled the game loop');
        running=true;
        resetVoyageClock();
        if(typeof startVoyageLoop==='function')startVoyageLoop();
        else requestAnimationFrame(frame); // historical native baseline
      });
      await page.waitForTimeout(10000);
    }finally{await page.screencast.stop();}
    const end=await page.evaluate(()=>({simT:GAME.S.simT,error:document.getElementById('err').textContent}));
    assert.ok(end.simT>pose.simT && !end.error, 'Visual capture did not sustain an active voyage: '+end.error);
    assert.deepEqual(errors,[]);
    assert.equal((await page.evaluate(readBackend)).actual,backend.actual,'Backend changed while recording');
    return {scenario,renderer,backend:backend.actual,pose,finalSimT:end.simT,still,video};
  }finally{await context.close();}
}
function checkoutRevision() {
  const cwd=path.join(__dirname,'..');
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  try {return {head:git('rev-parse','HEAD'),modified:!!git('status','--porcelain')};}
  catch {return null;}
}
async function saveReport(file,report){
  const target=path.resolve(file);
  await fs.mkdir(path.dirname(target),{recursive:true});
  const temporary=target+'.'+process.pid+'.tmp';
  try{
    await fs.writeFile(temporary,JSON.stringify(report,null,2)+'\n');
    await fs.rename(temporary,target);
  }finally{await fs.rm(temporary,{force:true});}
}
async function main(){
  if(process.argv.includes('--self-test')){selfTest();return;}
  const o=options(process.argv.slice(2));
  const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
  const bytes=await fs.readFile(o.file);
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    headless:o.headless,args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const report={schemaVersion:3,createdAt:new Date().toISOString(),options:o,randomSeed:captureSeed,
    harnessCheckout:checkoutRevision(),gameBytes:bytes.length,
    gameSha256:createHash('sha256').update(bytes).digest('hex'),
    host:{platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,memoryBytes:os.totalmem(),browser:browser.version()},
    notes:['Actual requestAnimationFrame cadence, not synthetic ?test frames.',
      'CPU callback wall time can include driver blocking; render submission is not GPU elapsed time.',
      'Adaptive-quality GPU samples come from the existing conditional whole-frame timer.',
      'Optional legacy pass capture rotates one query per sampled frame. On supported WebGPU devices gpuProfile=1 enables separate async render-pass timestamps. Pass durations exclude time between passes.',
      'Browser viewport/DPR emulation is not physical mobile testing. No cross-device FPS pass/fail threshold.'],
    complete:false,scenarios:[]};
  try{
    const plan=measurements(o);
    for(const {scenario,renderer,round} of plan){
      try{
        const result=await measure(browser,o,scenario,renderer);
        report.scenarios.push({...result,round});
        console.error(scenario+' '+renderer+' #'+round+': '+(result.summary.averageFps?.toFixed(1)??'n/a')+' FPS; '+result.warnings.join('; '));
        if(result.failed)process.exitCode=1;
      }catch(e){report.scenarios.push({scenario,requestedRenderer:renderer,round,error:String(e),failed:true});console.error(scenario+' '+renderer+': '+e);process.exitCode=1;}
      if(o.output)await saveReport(o.output,report);
    }
    if(o.visuals){
      report.visuals=[];
      for(const {scenario,renderer} of plan.filter(m=>m.round===1)){
        try{report.visuals.push(await captureVisuals(browser,o,scenario,renderer));}
        catch(e){report.visuals.push({scenario,renderer,error:String(e)});console.error(scenario+' '+renderer+' capture: '+e);process.exitCode=1;}
      }
    }
  }finally{await browser.close();}
  report.acrossRounds=summarizeRounds(report.scenarios);
  report.complete=true;
  if(o.output){
    await saveReport(o.output,report);
    console.error('Report: '+path.resolve(o.output));
  }else process.stdout.write(JSON.stringify(report,null,2)+'\n');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
