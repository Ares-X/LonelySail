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
const {pathToFileURL} = require('node:url');
const captureSeed = 9848;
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
    quality:0,gpuPasses:false};
  for(const a of args){
    if(a==='--headless'){o.headless=true;continue;}
    if(a==='--gpu-passes'){o.gpuPasses=true;continue;}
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
  return o;
}
async function measure(browser,o,name){
  const config=scenarios[name];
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
    await page.addInitScript(seed=>{
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const state=window.__sailPerf={active:false,inFrame:false,hidden:false,frames:[],gpu:[],simMs:0,renderMs:0,steps:0,draws:0,start:0};
      document.addEventListener('visibilitychange',()=>{
        if(state.active && document.hidden)state.hidden=true;
      });
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>cb.name==='frame'?raf(ts=>{
        if(!state.active){cb(ts);return;}
        const start=performance.now();
        state.simMs=state.renderMs=state.steps=state.draws=0;
        state.inFrame=true;
        try{cb(ts);}finally{state.inFrame=false;}
        const callback=performance.now()-start;
        state.frames.push({ts:ts-state.start,callback,sim:GAME.S.simT,clock:GAME.S.wt,distance:GAME.S.dist,
          simMs:state.simMs,renderMs:state.renderMs,steps:state.steps,draws:state.draws,
          width:RT.w,height:RT.h,quality:RenderResolution.automatic?'auto:'+RenderResolution.level:'manual:'+RT.quality});
      }):raf(cb);
    },captureSeed);
    await page.goto(pathToFileURL(path.resolve(o.file)).href+'?'+config.query,{timeout:120000});
    await page.waitForFunction(()=>Boolean(window.GAME) && document.documentElement.dataset.boot==='ready',
      null,{timeout:120000});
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
    const device=await page.evaluate(()=>{
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,
        vendor:info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL):null,
        timerQuery:!!seaFrameTimer.ext,devicePixelRatio:window.devicePixelRatio,
        userAgent:navigator.userAgent};
    });
    await page.waitForTimeout(o.warmup*1000);
    await page.evaluate(({gpuPasses,renderPasses})=>{
      const state=window.__sailPerf,advance=advanceFrame,draw=render,read=seaFrameTimer.read;
      state.contextLosses=0;
      canvas.addEventListener('webglcontextlost',()=>state.contextLosses++);
      // A query queued during warm-up is outside the measured interval.
      seaFrameTimer.reset();
      const ext=seaFrameTimer.ext;
      state.profileAvailable=gpuPasses && typeof RenderPassProfiler!=='undefined' && !!ext &&
        gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)>0;
      if(state.profileAvailable)state.profiler=new RenderPassProfiler(gl,ext,renderPasses);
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
      seaFrameTimer.read=function(...args){
        const value=read.apply(this,args);
        if(state.inFrame&&value!==null&&Number.isFinite(value))state.gpu.push(value*1000);
        return value;
      };
      state.initial={clock:GAME.S.wt,hour:GAME.Weather.hour,weather:{...GAME.Weather.cur},ship:GAME.Boat.ship.id};
      state.hidden=document.hidden;
      state.start=performance.now();
      state.active=true;
    },{gpuPasses:o.gpuPasses,renderPasses});
    capturing=true;
    await page.waitForTimeout(o.seconds*1000);
    const capture=await page.evaluate(()=>{
      const s=window.__sailPerf;
      s.active=false;
      const wall=performance.now()-s.start;
      const contextLost=gl.isContextLost();
      if(s.profiler){
        if(!contextLost)s.profiler.poll();
        s.profiler.discardPending();
      }
      return {frames:s.frames,gpu:s.gpu,wall,profileAvailable:s.profileAvailable,
        passSamples:s.profiler?.samples, disjointEvents:s.profiler?.disjoint, droppedQueries:s.profiler?.dropped,
        initial:s.initial, contextLost, contextLosses:s.contextLosses, glError:contextLost?null:gl.getError(),
        errorText:document.getElementById('err').textContent, hidden:s.hidden,
        final:{clock:GAME.S.wt,hour:GAME.Weather.hour,ship:GAME.Boat.ship.id}};
    });
    const summary=summarize(capture.frames,capture.gpu,capture.wall);
    const warnings=[];
    if(!device.renderer)warnings.push('GPU renderer unavailable; cannot confirm hardware acceleration');
    if(/swiftshader|llvmpipe|software|softpipe/i.test(device.renderer||''))warnings.push('Software renderer: not representative of hardware performance');
    const insufficient=capture.frames.length<2 || summary.presentationCount<2 || capture.wall<o.seconds*1000*.95;
    if(insufficient)warnings.push('Insufficient frame capture');
    if(capture.hidden)warnings.push('Page was hidden during capture');
    const gpuPasses=o.gpuPasses?{
      supported:capture.profileAvailable,
      elapsedMs:Object.fromEntries(Object.entries(capture.passSamples??{}).map(([pass,values])=>[pass,distribution(values)])),
      disjointEvents:capture.disjointEvents??0,droppedQueries:capture.droppedQueries??0
    }:null;
    if(gpuPasses && Object.keys(gpuPasses.elapsedMs).length===0)warnings.push('GPU pass timings unavailable');
    if(gpuPasses?.supported && /ANGLE Metal/i.test(device.renderer??''))
      warnings.push('ANGLE Metal times command-buffer intervals. Treat per-pass values as approximate and verify changes with a separate cadence capture.');
    if(!o.gpuPasses && !o.quality && summary.gpuSampleMs===null)
      warnings.push('No adaptive whole-frame GPU samples in this capture');
    const runtimeError=!!(capture.contextLost||capture.contextLosses||capture.errorText||capture.glError||errors.length);
    if(runtimeError)warnings.push('Runtime error/context loss during run');
    return {scenario:name,query:config.query,device,summary,gpuPasses,warnings,failed:runtimeError||insufficient||capture.hidden,
      contextLost:capture.contextLost,contextLosses:capture.contextLosses,glError:capture.glError,errorText:capture.errorText,errors,
      initial:capture.initial,final:capture.final};
  }finally{await context.close();}
}
async function main(){
  if(process.argv.includes('--self-test')){selfTest();return;}
  const o=options(process.argv.slice(2));
  const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
  const bytes=await fs.readFile(o.file);
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    headless:o.headless,args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const report={schemaVersion:2,createdAt:new Date().toISOString(),options:o,randomSeed:captureSeed,
    gameSha256:createHash('sha256').update(bytes).digest('hex'),
    host:{platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,memoryBytes:os.totalmem(),browser:browser.version()},
    notes:['Actual requestAnimationFrame cadence, not synthetic ?test frames.',
      'CPU callback wall time can include driver blocking; render submission is not GPU elapsed time.',
      'Adaptive-quality GPU samples come from the existing conditional whole-frame timer.',
      'Optional fixed-quality pass capture rotates one query per sampled frame. Use a separate capture without GPU pass queries to assess frame cadence.',
      'Browser viewport/DPR emulation is not physical mobile testing. No cross-device FPS pass/fail threshold.'],
    scenarios:[]};
  try{
    for(const name of o.scenario==='all'?Object.keys(scenarios):[o.scenario]){
      try{
        const result=await measure(browser,o,name);
        report.scenarios.push(result);
        console.error(name+': '+(result.summary.averageFps?.toFixed(1)??'n/a')+' FPS; '+result.warnings.join('; '));
        if(result.failed)process.exitCode=1;
      }catch(e){report.scenarios.push({scenario:name,error:String(e)});console.error(name+': '+e);process.exitCode=1;}
    }
  }finally{await browser.close();}
  const json=JSON.stringify(report,null,2)+'\n';
  if(o.output){
    await fs.mkdir(path.dirname(path.resolve(o.output)),{recursive:true});
    await fs.writeFile(o.output,json);
    console.error('Report: '+path.resolve(o.output));
  }else process.stdout.write(json);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
