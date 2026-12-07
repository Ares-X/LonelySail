/* Real browser frame cadence baseline, not a synthetic ?test simulation.
   npm ci && npm run build
   node tools/performance-baseline.cjs --scenario=storm --seconds=30
   node tools/performance-baseline.cjs --scenario=all --seconds=30 --output=output/perf.json
   node tools/performance-baseline.cjs --scenario=storm --seconds=1800 --width=390 --height=844 --dpr=3
   Chrome runs headless by default. A small viewport is not a mobile-device benchmark.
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
const {captureSeed,backendForRequest,scenarios,seedGame,readBackend,gameURL,configureScene,captureVisuals,positionBenchmarkWindow,installHarbourProfile} = require('./performance-scenes.cjs');
const renderPasses = ['ocean','showerAtlas','skyReflection','vesselShadow','sceneReflection','sky','seaMist','spindrift','postProcess'];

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
  assert.equal(options([]).headless,true);
  assert.deepEqual(measurements(options(['--scenario=home-landing','--renderer=legacy,classic','--rounds=3'])).map(m=>m.renderer),
    ['legacy','classic','classic','legacy','legacy','classic']);
  assert.equal(measurements(options([])).some(m=>m.scenario==='home-landing'),false);
  assert.throws(()=>options(['--harbour-profile']),/requires --scenario=home-landing/);
  assert.equal(options(['--scenario=home-landing','--renderer=classic','--harbour-profile']).quality,1);
  assert.equal(options(['--gpu-passes']).quality,1);
  assert.equal(options(['--gpu-passes','--quality=.75']).quality,.75);
  assert.throws(()=>options(['--quality=.1']),/Invalid quality/);
  assert.throws(()=>options(['--renderer=auto']),/Unknown renderer/);
  assert.throws(()=>options(['--rounds=1.5']),/Invalid rounds/);
  assert.throws(()=>options(['--cloud-compute']),/requires --renderer=webgpu/);
  assert.deepEqual(measurements(options(['--scenario=storm','--renderer=legacy,webgpu,forceWebGL','--rounds=3'])).map(m=>m.renderer),
    ['legacy','webgpu','forceWebGL','webgpu','forceWebGL','legacy','forceWebGL','legacy','webgpu']);
  const route={scenario:'storm',requestedRenderer:'webgpu',matched:true};
  const [rounds]=summarizeRounds([1,2,50].map(p95=>({...route,failed:p95===50,summary:{frameIntervalMs:{p95}}})));
  assert.deepEqual(rounds.rafP95Ms,{min:1,median:1.5,max:2});
  assert.equal(rounds.excludedRounds,1);
  assert.equal(rounds.gpuP95Ms,null);
  const seededURL=gameURL(options([]),'harbour','webgpu',true);
  assert.equal(new URL(seededURL).searchParams.get('seed'),String(captureSeed));
  testGameRandomness();
  testPassProfiler();
  testHarbourProfile();
  console.log('Performance baseline aggregation and asynchronous GPU timing self-tests passed');
}
function testGameRandomness(){
  const source=readFileSync(path.join(__dirname,'..','src','core','math.js'),'utf8');
  const draw=(query,code)=>vm.runInNewContext(source+'\n'+code,{bootQuery:new URLSearchParams(query)});
  const query='seed='+captureSeed;
  const baseline=draw(query,'[voyageRandom(),voyageRandom(),voyageRandom()]');
  const withEngine=draw(query,'[voyageRandom(),(Math.random(),voyageRandom()),(Math.random(),voyageRandom())]');
  assert.deepEqual(Array.from(withEngine),Array.from(baseline));
  assert.notDeepEqual(Array.from(draw('seed=23','[voyageRandom(),voyageRandom(),voyageRandom()]')),Array.from(baseline));
  assert.equal(draw('','Math.random=()=>.625; voyageRandom()'),.625);
}
function testHarbourProfile(){
  const home={count:300},tower={count:24}, log=[];
  const state={inFrame:true}, clock={now:()=>1};
  const fixture={window:{__sailPerf:state},HARBOURS:[{id:'home'}],harbourWorks:{home:{mesh:home}},lightMesh:tower,
    performance:clock,drawHarbourPass(){log.push('draw');return 7;}};
  const context=vm.createContext(fixture);
  vm.runInContext('('+installHarbourProfile.toString()+')()',context);
  const objects=[{mesh:home},{mesh:tower}], pass={width:640,height:360,mirrored:true};
  assert.equal(fixture.drawHarbourPass(null,objects,pass),7);
  assert.deepEqual(log,['draw']);
  assert.equal(state.harbour.homeMirror.homeVisiblePasses,1);
  assert.equal(state.harbour.homeMirror.meshGroups['home@100+lighthouse@8'],1);
  assert.equal(state.harbour.homeMirror.cpuMs.length,1);
  state.harbourTimer={selected:'homeMirror',begin:()=>log.push('begin'),end:ok=>{if(ok!==false)log.push('end');}};
  fixture.drawHarbourPass(null,objects,pass);
  assert.deepEqual(log,['draw','begin','draw','end']);
  assert.equal(state.harbour.homeMirror.cpuMs.length,1);
  state.harbourQueryIssued=false;
  state.harbourTimer.selected='gameRender';
  fixture.drawHarbourPass(null,objects,pass);
  assert.deepEqual(log,['draw','begin','draw','end','draw']);
  assert.equal(state.harbour.homeMirror.calls,3);
  assert.equal(state.harbour.homeMain.calls,0);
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
    file:path.resolve(__dirname,'..','lone_sail_v2.html'),output:null,headless:true,
    quality:0,gpuPasses:false,harbourProfile:false,renderer:'legacy',rounds:1,raw:false,visuals:null,cloudCompute:false};
  for(const a of args){
    if(a==='--headless'){o.headless=true;continue;}
    if(a==='--headed'){o.headless=false;continue;}
    if(a==='--gpu-passes'){o.gpuPasses=true;continue;}
    if(a==='--harbour-profile'){o.harbourProfile=true;continue;}
    if(a==='--raw'){o.raw=true;continue;}
    if(a==='--cloud-compute'){o.cloudCompute=true;continue;}
    const m=/^--([^=]+)=(.+)$/.exec(a);
    if(!m||!Object.hasOwn(o,m[1])||typeof o[m[1]]==='boolean')throw Error('Unknown option: '+a);
    o[m[1]]=typeof o[m[1]]==='number'?Number(m[2]):m[2];
  }
  for(const k of ['seconds','warmup','width','height','dpr']){
    if(!Number.isFinite(o[k])||o[k]<(k==='warmup'?0:1))throw Error('Invalid '+k);
  }
  if(!Number.isSafeInteger(o.width)||!Number.isSafeInteger(o.height)||o.width>7680||o.height>4320||o.dpr>4||o.seconds>3600||o.warmup>120)throw Error('Invalid size or capture duration');
  if(o.quality!==0 && (!Number.isFinite(o.quality)||o.quality<.5||o.quality>1.5))throw Error('Invalid quality');
  if((o.gpuPasses || o.harbourProfile) && !o.quality)o.quality=1;
  if(o.scenario!=='all'&&!Object.hasOwn(scenarios,o.scenario))throw Error('Unknown scenario '+o.scenario);
  if(!Number.isInteger(o.rounds)||o.rounds<1||o.rounds>30)throw Error('Invalid rounds');
  const renderers=o.renderer.split(',');
  for(const renderer of renderers)if(!Object.hasOwn(backendForRequest,renderer))throw Error('Unknown renderer '+renderer);
  if(o.harbourProfile && (o.gpuPasses || o.scenario!=='home-landing' || renderers.some(r=>r!=='legacy' && r!=='classic')))
    throw Error('--harbour-profile requires --scenario=home-landing with legacy or classic and a separate run from --gpu-passes');
  if(new Set(renderers).size!==renderers.length)throw Error('Duplicate renderer');
  if(o.cloudCompute && o.renderer!=='webgpu')throw Error('--cloud-compute requires --renderer=webgpu');
  return o;
}
function measurements(o) {
  const plan=[], renderers=o.renderer.split(',');
  for(const scenario of o.scenario==='all'?Object.keys(scenarios).filter(key=>!scenarios[key].focused):[o.scenario]){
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
      excludedRounds:group.length-valid.length,firstFrameReadyMs:spread(valid.map(r=>r.firstFrameReadyMs)),
      averageFps:spread(valid.map(r=>r.summary.averageFps)),cpuSubmitMeanMs:spread(valid.map(r=>r.summary.renderSubmissionWallMs?.mean)),
      rafP95Ms:spread(valid.map(r=>r.summary.frameIntervalMs?.p95)),
      cpuSubmitP95Ms:spread(valid.map(r=>r.summary.renderSubmissionWallMs?.p95)),
      gpuP95Ms:spread(valid.map(r=>r.summary.gpuSampleMs?.p95))};
  });
}
async function measure(browser,o,name,renderer){
  const context=await browser.newContext({viewport:{width:o.width,height:o.height},deviceScaleFactor:o.dpr});
  try{
    const page=await context.newPage(), errors=[];
    const windowBounds=await positionBenchmarkWindow(page,o.headless);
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
    const backend=await page.evaluate(readBackend),gameWebGL=['legacy','classic'].includes(backend.actual);
    const device=await page.evaluate(gameWebGL=>{
      const info=gameWebGL && gl.getExtension('WEBGL_debug_renderer_info');
      return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,
        vendor:info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL):null,
        timerQuery:gameWebGL?!!seaFrameTimer.ext:null,devicePixelRatio:window.devicePixelRatio,
        secureContext:isSecureContext,userAgent:navigator.userAgent,screenX:window.screenX,screenY:window.screenY};
    },gameWebGL);
    // Only reuse hardware information if supplied by the renderer that owns the active device.
    if(!gameWebGL){
      const adapter=backend.capabilities?.adapter;
      device.renderer=adapter && adapter!=='unavailable'?adapter:null;
      device.timerQuery=backend.capabilities?.timestampQuery??null;
    }
    await page.waitForTimeout(o.warmup*1000);
    const sharedTargets=gameWebGL?await page.evaluate(()=>{
      const af=gl.getExtension('EXT_texture_filter_anisotropic');
      let waveAnisotropy=null;
      if(af && typeof waveDetail!=='undefined' && waveDetail){
        const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
        gl.bindTexture(gl.TEXTURE_2D,waveDetail);
        try{waveAnisotropy=gl.getTexParameter(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT);}
        finally{gl.bindTexture(gl.TEXTURE_2D,previous);}
      }
      return {canvas:[RT.w,RT.h],mirror:[RT.mirrorW,RT.mirrorH],mist:[RT.mistW,RT.mistH],
        bloom:RT.bl.map(({w,h})=>[w,h]),colorFormat:typeof COLOR_FORMAT_NAME==='string'?COLOR_FORMAT_NAME:null,
        samples:RT.ms?RT.supportedSamples:0,waveAnisotropy,profile:RT.profile};
    }):null;
    if(o.harbourProfile)await page.evaluate(installHarbourProfile);
    await page.evaluate(({gameWebGL,gpuPasses,harbourProfile,renderPasses})=>{
      const state=window.__sailPerf,advance=advanceFrame,draw=render;
      state.contextLosses=0;
      state.canvas=document.getElementById('c');
      state.canvas.addEventListener('webglcontextlost',()=>state.contextLosses++);
      // A query queued during warm-up is outside the measured interval.
      if(gameWebGL)seaFrameTimer.reset();
      const ext=gameWebGL && seaFrameTimer.ext;
      state.profileAvailable=(gpuPasses || harbourProfile) && typeof RenderPassProfiler!=='undefined' && !!ext &&
        gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)>0;
      if(state.profileAvailable)state.profiler=new RenderPassProfiler(gl,ext,harbourProfile?['homeMain','homeMirror','gameRender']:renderPasses);
      if(!gameWebGL && gpuPasses && typeof voyageRenderer!=='undefined' && voyageRenderer?.diagnostics){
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
        state.harbourTimer=harbourProfile?timer:null;
        state.harbourQueryIssued=false;
        if(harbourProfile)timer?.begin('gameRender');
        try{
          const value=draw.call(this,args[0],harbourProfile?null:timer);
          if(harbourProfile && timer?.selected==='gameRender')timer.end();
          return value;
        }finally{
          // If a draw faults halfway through a pass, close that query before
          // yielding to the browser and discard the incomplete measurement.
          timer?.end(false);
          state.draws++;
          state.renderMs+=performance.now()-start;
        }
      };
      if(gameWebGL){
        const read=seaFrameTimer.read;
        seaFrameTimer.read=function(...args){
          const value=read.apply(this,args);
          if(state.inFrame&&value!==null&&Number.isFinite(value))state.gpu.push(value*1000);
          return value;
        };
      }
      state.classicCounts=()=>{
        if(typeof classicHarbourRenderer==='undefined' || !classicHarbourRenderer)return {};
        return {classicDrawCounts:{...classicHarbourRenderer.drawCounts},classicPassCounts:{...classicHarbourRenderer.passCounts}};
      };
      state.initial={simT:GAME.S.simT,clock:GAME.S.wt,hour:GAME.Weather.hour,weather:{...GAME.Weather.cur},
        gameplaySeed:typeof voyageSeed==='string'?voyageSeed:null,
        camera:Array.from(GAME.Cam.pos),ship:GAME.Boat.ship.id,profile:RenderResolution.profile(),
        ...state.classicCounts()};
      state.hidden=document.hidden;
      state.start=performance.now();
      state.active=true;
    },{gameWebGL,gpuPasses:o.gpuPasses,harbourProfile:o.harbourProfile,renderPasses});
    capturing=true;
    await page.waitForTimeout(o.seconds*1000);
    const capture=await page.evaluate(gameWebGL=>{
      const s=window.__sailPerf;
      s.active=false;
      const wall=performance.now()-s.start;
      const contextLost=gameWebGL?gl.isContextLost():null;
      if(s.profiler){
        if(!contextLost)s.profiler.poll();
        s.profiler.discardPending();
      }
      const webgpuProfile=s.gpuDiagnostics?.endCapture();
      return {frames:s.frames,gpu:s.gpu,wall,readyMs:s.readyMs,profileAvailable:s.profileAvailable,webgpuProfile,
        passSamples:s.profiler?.samples, disjointEvents:s.profiler?.disjoint, droppedQueries:s.profiler?.dropped,
        initial:s.initial, harbour:s.harbour, contextLost, contextLosses:s.contextLosses, glError:gameWebGL && !contextLost?gl.getError():null,
        errorText:document.getElementById('err').textContent, hidden:s.hidden,
        final:{clock:GAME.S.wt,hour:GAME.Weather.hour,ship:GAME.Boat.ship.id,camera:Array.from(GAME.Cam.pos),
          ...s.classicCounts()}};
    },gameWebGL);
    const finalBackend=await page.evaluate(readBackend);
    const matched=backend.actual===backendForRequest[renderer] && backend.actual===finalBackend.actual;
    const computeMatched=!o.cloudCompute || backend.capabilities?.cloudHistory?.actual==='compute';
    const summary=summarize(capture.frames,capture.gpu,capture.wall);
    const warnings=[];
    if(!matched)warnings.push('Requested '+renderer+', observed '+backend.actual+' → '+finalBackend.actual+'; exclude from requested-backend comparisons');
    if(!computeMatched)warnings.push('Requested compute cloud history but the active renderer did not select it');
    if(!gameWebGL)warnings.push('Experimental scene subset. Asset and pass parity are pending.');
    if(!device.renderer)warnings.push('GPU renderer unavailable; cannot confirm hardware acceleration');
    if(/swiftshader|llvmpipe|software|softpipe/i.test(device.renderer||''))warnings.push('Software renderer: not representative of hardware performance');
    const insufficient=capture.frames.length<2 || summary.presentationCount<2 || capture.wall<o.seconds*1000*.95;
    if(insufficient)warnings.push('Insufficient frame capture');
    if(capture.hidden)warnings.push('Page was hidden during capture');
    const counterDelta=key=>{
      const initial=capture.initial[key],final=capture.final[key];
      return initial && final?{main:final.main-initial.main,mirror:final.mirror-initial.mirror}:null;
    };
    const classicDraws=counterDelta('classicDrawCounts'),classicPasses=counterDelta('classicPassCounts');
    const landingDrawn=!(name==='home-landing' && renderer==='classic') ||
      (classicDraws?.main>0 && classicDraws?.mirror>0 && classicPasses?.main>0 && classicPasses?.mirror>0);
    const harbourProfile=capture.harbour?Object.fromEntries(Object.entries(capture.harbour).map(([key,stats])=>[key,{
      calls:stats.calls,homeVisiblePasses:stats.homeVisiblePasses,target:stats.target,meshGroups:stats.meshGroups,cpuWallMs:distribution(stats.cpuMs)
    }])):null;
    const bothViews=!o.harbourProfile || (harbourProfile?.homeMain.homeVisiblePasses>0 && harbourProfile?.homeMirror.homeVisiblePasses>0);
    if(!landingDrawn || !bothViews)warnings.push('Home landing draw missing from main or mirror view');
    let gpuPasses=(o.gpuPasses || o.harbourProfile)?{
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
    return {scenario:name,query:new URL(url).search.slice(1),requestedRenderer:renderer,backend,finalBackend,matched,device,windowBounds,summary,gpuPasses,sharedTargets,classicDraws,classicPasses,harbourProfile,
      gpuTiming:{source:gameWebGL && device.timerQuery?'EXT_disjoint_timer_query_webgl2':capture.webgpuProfile?.method??null,wholeFrameAvailable:summary.gpuSampleMs!==null || !!gpuPasses?.elapsedMs?.gameRender,
        passStatus:!gpuPasses?'not-requested':Object.keys(gpuPasses.elapsedMs).length?'sampled':'unavailable'},
      firstFrameReadyMs:capture.readyMs,warnings,failed:runtimeError||insufficient||capture.hidden||!matched||!computeMatched||!landingDrawn||!bothViews,
      raw:o.raw?{frames:capture.frames,wholeFrameGpuMs:capture.gpu,passGpuMs:capture.passSamples??{},harbourDraws:capture.harbour,webgpuPassFrames:capture.webgpuProfile?.samples}:undefined,
      contextLost:capture.contextLost,contextLosses:capture.contextLosses,glError:capture.glError,errorText:capture.errorText,errors,
      initial:capture.initial,final:capture.final};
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
    host:{platform:os.platform(),kernel:os.release(),arch:os.arch(),cpu:os.cpus()[0]?.model,memoryBytes:os.totalmem(),browser:browser.version()},
    notes:['Headless mode measures browser-scheduled callbacks without a physical display presentation rate.',
      'Harbour profiling times submission of all visible harbour meshes in each main and mirror pass. Mesh groups record ordered object names and triangle counts. Host time is collected only on frames without an active diagnostic timer. gameRender spans the full render call on other sampled frames.',
      'Actual requestAnimationFrame cadence, not synthetic ?test frames.',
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
