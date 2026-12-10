/* Real browser frame cadence baseline, not a synthetic ?test simulation.
   npm ci && npm run build
   node tools/performance-baseline.cjs --scenario=storm --seconds=30
   node tools/performance-baseline.cjs --scenario=all --seconds=30 --output=output/perf.json
   node tools/performance-baseline.cjs --scenario=storm --seconds=1800 --width=390 --height=844 --dpr=3
   Chrome runs headless. A small viewport is not a mobile-device benchmark.
   CHROME_CHANNEL and PLAYWRIGHT_PATH work like the existing smoke tools.
*/
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {execFileSync,spawnSync} = require('node:child_process');
const {captureSeed,scenarios,seedGame,readRenderer,gameURL,configureScene,captureVisuals,pineDrawCensus} = require('./performance-scenes.cjs');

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
  const submitted=frames.filter(f=>f.draws>0);
  const submitIntervals=submitted.slice(1).map((f,i)=>f.ts-submitted[i].ts);
  const submitSpan=submitted.length>1?submitted.at(-1).ts-submitted[0].ts:0;
  const dimensions={};
  let qualityChanges=0, previousQuality;
  for(const f of frames){
    const key=f.width+'x'+f.height+'@'+f.quality;
    dimensions[key]=(dimensions[key]||0)+1;
    if (previousQuality!==undefined && previousQuality!==key) qualityChanges++;
    previousQuality=key;
  }
  const simSeconds=frames.length>1?frames.at(-1).sim-frames[0].sim:0;
  const clockSeconds=frames.length>1?frames.at(-1).clock-frames[0].clock:0;
  const distance=frames.length>1?frames.at(-1).distance-frames[0].distance:0;
  return {frameCount:frames.length,faultedFrames:frames.filter(f=>f.faulted).length,presentationCount:submitted.length,captureWallMs,observedSpanMs:span,
    averageFps:span>0?intervals.length*1000/span:null,
    averageSubmissionFps:submitSpan>0?submitIntervals.length*1000/submitSpan:null,
    observedSimulationSeconds:simSeconds,
    simulationSecondsPerWallSecond:span>0?simSeconds*1000/span:null,
    clockSecondsPerWallSecond:span>0?clockSeconds*1000/span:null,
    distanceMeters:distance,effectiveSpeedKnots:span>0?distance*1943.844/span:null,
    frameIntervalMs:distribution(intervals),
    submissionIntervalMs:distribution(submitIntervals),
    frameCallbackWallMs:distribution(frames.map(f=>f.callback)),
    simulationCallbackWallMs:distribution(frames.filter(f=>f.steps>0).map(f=>f.simMs)),
    renderSubmissionWallMs:distribution(submitted.map(f=>f.renderMs)),
    gpuSampleMs:distribution(gpu),
    longFrameOver33msRatio:intervals.length?intervals.filter(v=>v>33.34).length/intervals.length:null,
    longFrameOver50msRatio:intervals.length?intervals.filter(v=>v>50).length/intervals.length:null,
    maxGapIncludingCaptureEndMs:frames.length?intervals.reduce((max,value)=>Math.max(max,value),Math.max(frames[0].ts,captureWallMs-frames.at(-1).ts)):captureWallMs,
    dimensionsAndQualityFrames:dimensions,qualityChanges};
}

function estimateTargetStorage({canvas,mirror,mist,bloom,colorFormat,samples}) {
  const colorBytes=({RGBA16F:8,SRGB8_ALPHA8:4,RGBA8:4})[colorFormat];
  if(!colorBytes || ![...canvas,...mirror,...mist,...bloom.flat(),samples].every(Number.isSafeInteger))return null;
  const scenePixels=canvas[0]*canvas[1];
  const mirrorPixels=mirror[0]*mirror[1];
  let mirrorMipPixels=mirrorPixels;
  for(let [w,h]=mirror;w>1 || h>1;){
    w=Math.max(1,w>>1);
    h=Math.max(1,h>>1);
    mirrorMipPixels+=w*h;
  }
  // Use four bytes for a depth pixel. The estimate covers shared
  // scene-sized attachments and counts the mirror mip chain once.
  const attachments={
    scene:scenePixels*(colorBytes+4),
    multisample:scenePixels*samples*(colorBytes+4),
    mirror:mirrorMipPixels*colorBytes+mirrorPixels*2,
    mist:mist[0]*mist[1]*colorBytes,
    bloom:bloom.reduce((pixels,[w,h])=>pixels+w*h,0)*colorBytes
  };
  return {...attachments,total:Object.values(attachments).reduce((sum,bytes)=>sum+bytes,0)};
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
  const recovered=summarize([{...rows[0],draws:0,faulted:true},rows[1]],[],40);
  assert.equal(recovered.faultedFrames,1);
  assert.equal(recovered.presentationCount,1);
  assert.equal(s.averageSubmissionFps,s.averageFps);
  const capped=summarize(rows.map((frame,index)=>({...frame,draws:index%2===0?1:0})),[],110);
  assert.equal(capped.averageFps,30);
  assert.equal(capped.averageSubmissionFps,25);
  assert.equal(capped.submissionIntervalMs.p95,40);
  assert.ok(Math.abs(s.effectiveSpeedKnots-5.831532)<1e-9);
  assert.ok(Math.abs(s.simulationSecondsPerWallSecond-.75)<1e-9);
  assert.equal(summarize([],[],100).averageFps,null);
  assert.deepEqual(measurements(options(['--scenario=home-landing','--rounds=3'])).map(m=>m.round),[1,2,3]);
  assert.equal(measurements(options([])).some(m=>m.scenario==='home-landing'),false);
  const numbered='09';
  assert.deepEqual(measurements(options(['--scenario='+numbered])),[{scenario:numbered,round:1}]);
  assert.ok(!measurements(options([])).some(item=>item.scenario===numbered));
  assert.equal(new URL(gameURL(options([]),numbered)).searchParams.get('scene'),numbered);
  assert.throws(()=>options(['--scenario=21']),/Unknown scenario/);
  assert.equal(options(['--gpu-passes']).quality,1);
  assert.equal(options(['--gpu-passes','--quality=.75']).quality,.75);
  assert.equal(options(['--quality=.5','--render-scale=1']).renderScale,1);
  assert.throws(()=>options(['--render-scale=1']),/requires --quality/);
  assert.throws(()=>options(['--quality=1','--render-scale=0']),/Invalid render scale/);
  assert.throws(()=>options(['--quality=.1']),/Invalid quality/);
  assert.throws(()=>options(['--rounds=1.5']),/Invalid rounds/);
  const route={scenario:'storm'};
  const [rounds]=summarizeRounds([1,2,50].map(p95=>({...route,failed:p95===50,summary:{frameIntervalMs:{p95}}})));
  assert.deepEqual(rounds.rafP95Ms,{min:1,median:1.5,max:2});
  assert.equal(rounds.excludedRounds,1);
  assert.equal(rounds.gpuP95Ms,null);
  const example={canvas:[8,4],mirror:[4,2],mist:[2,2],bloom:[[4,2],[2,1]],samples:4,colorFormat:'RGBA16F'};
  assert.deepEqual(estimateTargetStorage(example),{scene:384,multisample:1536,mirror:104,mist:32,bloom:80,total:2136});
  assert.equal(estimateTargetStorage({...example,samples:0,colorFormat:'SRGB8_ALPHA8'}).total,372);
  const seededURL=gameURL(options([]),'harbour',true);
  assert.equal(new URL(seededURL).searchParams.get('seed'),String(captureSeed));
  assert.deepEqual([...new URL(seededURL).searchParams.keys()],['nostart','seed','test']);
  for(const name of ['calm','storm','glacier','fishing','pine-approach','pine-camp','myth','black-pearl']){
    assert.ok(new URL(gameURL(options([]),name)).searchParams.has('practice'),name+' uses the authored scene or ship');
  }
  assert.ok(!new URL(gameURL(options([]),'home-landing')).searchParams.has('practice'));
  testGameRandomness();
  console.log('Performance baseline aggregation self-tests passed');
}
function testGameRandomness(){
  const {createVoyageRandom}=require('../src/core/voyage-random.js');
  const original=Math.random, query=new URLSearchParams({seed:String(captureSeed)});
  const draw=random=>[random(),random(),random()];
  try {
    const baseline=draw(createVoyageRandom(query));
    seedGame(captureSeed);
    assert.deepEqual(draw(Math.random),baseline);
    const current=createVoyageRandom(query);
    const withEngine=Array.from({length:3},()=>{ Math.random(); return current(); });
    assert.deepEqual(withEngine,baseline);
    assert.notDeepEqual(draw(createVoyageRandom(new URLSearchParams('seed=23'))),baseline);
    const ordinary=createVoyageRandom(new URLSearchParams());
    Math.random=()=>.625;
    assert.equal(ordinary(),.625);
  } finally { Math.random=original; }
}
function options(args){
  const o={scenario:'all',seconds:30,warmup:5,width:1920,height:1080,dpr:1,
    file:path.resolve(__dirname,'..','lonelysail.html'),output:null,
    quality:0,renderScale:null,gpuPasses:false,rounds:1,raw:false,visuals:null};
  for(const a of args){
    if(a==='--headless')continue;
    if(a==='--gpu-passes'){o.gpuPasses=true;continue;}
    if(a==='--raw'){o.raw=true;continue;}
    const m=/^--([^=]+)=(.+)$/.exec(a);
    if(m?.[1]==='render-scale'){o.renderScale=Number(m[2]);continue;}
    if(!m||m[1]==='renderScale'||!Object.hasOwn(o,m[1])||typeof o[m[1]]==='boolean')throw Error('Unknown option: '+a);
    o[m[1]]=typeof o[m[1]]==='number'?Number(m[2]):m[2];
  }
  for(const k of ['seconds','warmup','width','height','dpr']){
    if(!Number.isFinite(o[k])||o[k]<(k==='warmup'?0:1))throw Error('Invalid '+k);
  }
  if(!Number.isSafeInteger(o.width)||!Number.isSafeInteger(o.height)||o.width>7680||o.height>4320||o.dpr>4||o.seconds>3600||o.warmup>120)throw Error('Invalid size or capture duration');
  if(o.quality!==0 && (!Number.isFinite(o.quality)||o.quality<.5||o.quality>1.5))throw Error('Invalid quality');
  if(o.renderScale!==null){
    if(!Number.isFinite(o.renderScale)||o.renderScale<.5||o.renderScale>2)throw Error('Invalid render scale');
    if(!o.quality)throw Error('--render-scale requires --quality');
  }
  if(o.gpuPasses && !o.quality)o.quality=1;
  if(o.scenario!=='all'&&!Object.hasOwn(scenarios,o.scenario))throw Error('Unknown scenario '+o.scenario);
  if(!Number.isInteger(o.rounds)||o.rounds<1||o.rounds>30)throw Error('Invalid rounds');
  return o;
}
function measurements(o) {
  const plan=[];
  for(const scenario of o.scenario==='all'?Object.keys(scenarios).filter(key=>!scenarios[key].focused):[o.scenario]){
    for(let round=1;round<=o.rounds;round++)plan.push({scenario,round});
  }
  return plan;
}
function summarizeRounds(runs){
  const groups=new Map();
  for(const run of runs){
    const key=run.scenario;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(run);
  }
  return [...groups.values()].map(group=>{
    const valid=group.filter(run=>!run.failed);
    const spread=values=>{
      const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
      if(!sorted.length)return null;
      const middle=Math.floor(sorted.length/2);
      const median=sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
      return {min:sorted[0],median,max:sorted.at(-1)};
    };
    return {scenario:group[0].scenario,validRounds:valid.length,
      excludedRounds:group.length-valid.length,firstFrameReadyMs:spread(valid.map(r=>r.firstFrameReadyMs)),
      averageFps:spread(valid.map(r=>r.summary.averageFps)),cpuSubmitMeanMs:spread(valid.map(r=>r.summary.renderSubmissionWallMs?.mean)),
      rafP95Ms:spread(valid.map(r=>r.summary.frameIntervalMs?.p95)),
      submissionP95Ms:spread(valid.map(r=>r.summary.submissionIntervalMs?.p95)),
      cpuSubmitP95Ms:spread(valid.map(r=>r.summary.renderSubmissionWallMs?.p95)),
      gpuP95Ms:spread(valid.map(r=>r.summary.gpuSampleMs?.p95)),
      renderGpuP95Ms:spread(valid.map(r=>r.gpuPasses?.elapsedMs?.gameRender?.p95))};
  });
}
async function measure(browser,o,name){
  const context=await browser.newContext({viewport:{width:o.width,height:o.height},deviceScaleFactor:o.dpr});
  try{
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('crash',()=>errors.push('page crashed'));
    let capturing=false;
    // The game catches frame exceptions and clears the HUD as soon as a later
    // frame succeeds. Keep the original error in the long-voyage report.
    page.on('console',message=>{
      if(capturing && message.type()==='error' && !errors.includes(message.text()))errors.push(message.text());
    });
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
        // Ignore animation callbacks that never simulated or drew a game frame.
        if(cb!==sailQA.frame && !state.steps && !state.draws)return;
        const callback=performance.now()-start;
        state.frames.push({ts:ts-state.start,callback,sim:sailQA.S.simT,clock:sailQA.S.wt,distance:sailQA.S.dist,
          faulted:typeof sailQA.faultStreak!=='undefined' && sailQA.faultStreak>0,
          simMs:state.simMs,renderMs:state.renderMs,steps:state.steps,draws:state.draws,
          width:state.canvas.width,height:state.canvas.height,quality:sailQA.RenderResolution.automatic?'auto:'+sailQA.RenderResolution.level:'manual:'+sailQA.RT.quality});
      });
    });
    const url=gameURL(o,name);
    await page.goto(url,{timeout:120000});
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready',null,{timeout:120000});
    if(!await page.evaluate(()=>!!window.sailQA?.rendererReady)){
      throw Error('This release file has no performance probes. Use its matching QA build from tools/qa-build.cjs.');
    }
    await configureScene(page,o,name);
    const renderer=await page.evaluate(readRenderer);
    const device=await page.evaluate(()=>{
      const info=sailQA.device.adapterInfo;
      return {renderer:[info.architecture,info.device,info.description].filter(Boolean).join(' ')||null,
        vendor:info.vendor||null,
        timerQuery:sailQA.canTimeFrames,devicePixelRatio:window.devicePixelRatio,
        secureContext:isSecureContext,userAgent:navigator.userAgent};
    });
    await page.waitForTimeout(o.warmup*1000);
    const sharedTargets=await page.evaluate(()=>{
      return {canvas:[sailQA.RT.w,sailQA.RT.h],mirror:[sailQA.RT.mirrorW,sailQA.RT.mirrorH],mist:[sailQA.RT.mistW,sailQA.RT.mistH],
        bloom:sailQA.RT.bl.map(({w,h})=>[w,h]),colorFormat:typeof sailQA.COLOR_FORMAT_NAME==='string'?sailQA.COLOR_FORMAT_NAME:null,
        samples:sailQA.RT.ms?sailQA.RT.supportedSamples:0,profile:sailQA.RT.profile,
        tier:typeof sailQA.renderProfiles==='undefined'?null:Object.keys(sailQA.renderProfiles).find(key=>sailQA.renderProfiles[key]===sailQA.RT.profile)??null,
        memoryFallback:Number.isFinite(sailQA.RT.pixelLimit)};
    });
    sharedTargets.estimatedStorageBytes=estimateTargetStorage(sharedTargets);
    capturing=true;
    await page.evaluate(({gpuPasses})=>{
      const state=window.__sailPerf,advance=sailQA.advanceFrame,draw=sailQA.render;
      state.canvas=document.getElementById('c');
      sailQA.device.lost.then(info=>{state.deviceLost=info.reason;});
      // A query queued during warm-up is outside the measured interval.
      sailQA.seaFrameTimer.reset();
      // Time one frame in 45 ms with the device's own timestamps: the whole frame, and the passes by their labels.
      state.profileAvailable=gpuPasses && sailQA.canTimeFrames;
      state.passSamples={};
      state.nextSample=0;
      state.timing=false;
      sailQA.advanceFrame=function(...args){
        if(!state.inFrame)return advance.apply(this,args);
        const start=performance.now();
        try{return advance.apply(this,args);}finally{state.steps++;state.simMs+=performance.now()-start;}
      };
      sailQA.render=function(...args){
        if(!state.inFrame)return draw.apply(this,args);
        const start=performance.now();
        if(state.profileAvailable && !state.timing && !sailQA.RenderResolution.automatic && start>=state.nextSample){
          state.nextSample=start+45;
          state.timing=true;
          sailQA.timeNextFrame().then(({seconds,passes})=>{
            const frame={gameRender:seconds*1000};
            for(const {label,seconds:pass} of passes)frame[label]=(frame[label]??0)+pass*1000;
            for(const [label,ms] of Object.entries(frame))(state.passSamples[label]??=[]).push(ms);
            state.timing=false;
          });
        }
        try{
          const value=draw.apply(this,args);
          state.draws++;
          return value;
        }finally{state.renderMs+=performance.now()-start;}
      };
      const read=sailQA.seaFrameTimer.read;
      sailQA.seaFrameTimer.read=function(...args){
        const value=read.apply(this,args);
        if(state.inFrame&&value!==null&&Number.isFinite(value))state.gpu.push(value*1000);
        return value;
      };
      state.initial={simT:sailQA.S.simT,clock:sailQA.S.wt,hour:sailQA.Weather.hour,weather:{...sailQA.Weather.cur},
        gameplaySeed:sailQA.QS.get('seed'),
        camera:Array.from(sailQA.Cam.pos),ship:sailQA.Boat.ship.id,profile:sailQA.RenderResolution.profile()};
      state.hidden=document.hidden;
      state.start=performance.now();
      state.active=true;
    },{gpuPasses:o.gpuPasses});
    await page.waitForTimeout(o.seconds*1000);
    const capture=await page.evaluate(()=>{
      const s=window.__sailPerf;
      s.active=false;
      const wall=performance.now()-s.start;
      return {frames:s.frames,gpu:s.gpu,wall,readyMs:s.readyMs,profileAvailable:s.profileAvailable,
        passSamples:s.passSamples,
        initial:s.initial, deviceLost:s.deviceLost??null, halted:sailQA.runtimeHalted,
        errorText:document.getElementById('err').textContent, hidden:s.hidden,
        final:{clock:sailQA.S.wt,hour:sailQA.Weather.hour,ship:sailQA.Boat.ship.id,camera:Array.from(sailQA.Cam.pos)}};
    });
    capturing=false;
    const summary=summarize(capture.frames,capture.gpu,capture.wall);
    if(scenarios[name].pine)summary.postCaptureDiagnostic=await page.evaluate(pineDrawCensus);
    const warnings=[];
    if(!device.renderer)warnings.push('GPU renderer unavailable; cannot confirm hardware acceleration');
    if(/swiftshader|llvmpipe|software|softpipe/i.test(device.renderer||''))warnings.push('Software renderer: not representative of hardware performance');
    const insufficient=capture.frames.length<2 || summary.presentationCount<2 || capture.wall<o.seconds*1000*.95;
    if(insufficient)warnings.push('Insufficient frame capture');
    if(o.renderScale!==null){
      sharedTargets.requestedCanvas=[o.width,o.height].map(size=>Math.max(16,Math.floor(size*o.renderScale)));
    }
    const fixedSizeMiss=o.renderScale!==null && (
      sharedTargets.memoryFallback || sharedTargets.requestedCanvas.some((size,index)=>size!==sharedTargets.canvas[index]) ||
      capture.frames.some(f=>f.width!==sharedTargets.requestedCanvas[0] || f.height!==sharedTargets.requestedCanvas[1]));
    if(fixedSizeMiss)warnings.push('Scene size differed from the fixed request or graphics memory fallback was active');
    if(capture.hidden)warnings.push('Page was hidden during capture');
    const gpuPasses=o.gpuPasses?{
      supported:capture.profileAvailable,
      elapsedMs:Object.fromEntries(Object.entries(capture.passSamples).map(([pass,values])=>[pass,distribution(values)]))
    }:null;
    if(gpuPasses && Object.keys(gpuPasses.elapsedMs).length===0)warnings.push('GPU pass timings unavailable');
    if(!o.gpuPasses && !o.quality && summary.gpuSampleMs===null)
      warnings.push('No adaptive whole-frame GPU samples in this capture');
    const runtimeError=!!(summary.faultedFrames||capture.deviceLost||capture.halted||capture.errorText||errors.length);
    if(runtimeError)warnings.push('Runtime error/device loss during run');
    return {scenario:name,query:new URL(url).search.slice(1),renderer,device,summary,gpuPasses,sharedTargets,
      gpuTiming:{source:device.timerQuery?'timestamp-query':null,wholeFrameAvailable:summary.gpuSampleMs!==null || !!gpuPasses?.elapsedMs?.gameRender,
        passStatus:!gpuPasses?'not-requested':Object.keys(gpuPasses.elapsedMs).length?'sampled':'unavailable'},
      firstFrameReadyMs:capture.readyMs,warnings,failed:runtimeError||insufficient||fixedSizeMiss||capture.hidden,
      raw:o.raw?{frames:capture.frames,wholeFrameGpuMs:capture.gpu,passGpuMs:capture.passSamples}:undefined,
      deviceLost:capture.deviceLost,halted:capture.halted,errorText:capture.errorText,errors,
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
// The last pre-module sampler measures archived standalone games through their
// original frame hooks. Keep the shipping build and current sampler free of them.
async function measureClassicFile(args,options) {
  const revision='dccb53a04a276569cbb72180334e7b37cbef271b';
  const root=path.resolve(__dirname,'..');
  const temporary=await fs.mkdtemp(path.join(os.tmpdir(),'lonelysail-classic-perf-'));
  const output=path.join(temporary,'report.json');
  try {
    for(const name of ['performance-baseline.cjs','performance-scenes.cjs']) {
      let source;
      try { source=execFileSync('git',['show',revision+':tools/'+name],{cwd:root,stdio:['ignore','pipe','ignore']}); }
      catch { throw Error('The archived sampler is unavailable in this checkout. Fetch commit '+revision+' or run the benchmark from the archive’s original checkout.'); }
      await fs.writeFile(path.join(temporary,name),source);
    }
    const child=spawnSync(process.execPath,[path.join(temporary,'performance-baseline.cjs'),
      ...args.filter(a=>!a.startsWith('--output=')),'--output='+output],{
      stdio:'inherit',env:{...process.env,PLAYWRIGHT_PATH:process.env.PLAYWRIGHT_PATH || require.resolve('playwright-core')}});
    if(child.error)throw child.error;
    if(child.status!==0)process.exitCode=child.status || 1;
    const report=JSON.parse(await fs.readFile(output,'utf8'));
    report.harnessCheckout={head:revision,modified:false};
    report.instrumentation='classic';
    if(options.output) {
      await saveReport(options.output,report);
      console.error('Report: '+path.resolve(options.output));
    } else process.stdout.write(JSON.stringify(report,null,2)+'\n');
  } finally { await fs.rm(temporary,{recursive:true,force:true}); }
}
async function main(){
  if(process.argv.includes('--self-test')){selfTest();return;}
  const args=process.argv.slice(2),o=options(args);
  const explicit=args.some(arg=>arg.startsWith('--file='));
  if(!explicit)o.file=require('./qa-build.cjs').qaGamePath();
  const bytes=await fs.readFile(o.file);
  if(explicit && /window\.GAME\s*=\s*\{\s*warm\b/.test(bytes.toString('utf8')))return measureClassicFile(args,o);
  // Other sessions' GPU work swings timings by ±20%: one browser/GPU job at a time.
  const lock=require('./gpu-lock.cjs').acquireGpuLock('performance-baseline');
  setInterval(lock.touch,60000).unref();
  const {launchBrowser} = require('./browser.cjs');
  const browser=await launchBrowser();
  const report={schemaVersion:5,instrumentation:explicit?null:'esm-qa',createdAt:new Date().toISOString(),options:o,headless:true,randomSeed:captureSeed,
    harnessCheckout:checkoutRevision(),gameBytes:bytes.length,
    gameSha256:createHash('sha256').update(bytes).digest('hex'),
    host:{platform:os.platform(),kernel:os.release(),arch:os.arch(),cpu:os.cpus()[0]?.model,memoryBytes:os.totalmem(),browser:browser.version()},
    notes:['Headless mode measures browser-scheduled callbacks without a physical display presentation rate.',
      'Actual requestAnimationFrame cadence, not synthetic ?test frames.',
      'CPU callback wall time can include driver blocking; render submission is not GPU elapsed time.',
      'Adaptive-quality GPU samples come from the existing conditional whole-frame timer.',
      'GPU diagnostics time one frame in 45 ms with timestamp queries: gameRender is the frame, the other entries its passes by label (a label drawn more than once in a frame is summed).',
      'Target storage is a nominal byte estimate for the scene, MSAA, mirror mip chain, sea mist and bloom attachments.',
      'Browser viewport/DPR emulation is not physical mobile testing. No cross-device FPS pass/fail threshold.'],
    complete:false,scenarios:[]};
  try{
    const plan=measurements(o);
    for(const {scenario,round} of plan){
      try{
        const result=await measure(browser,o,scenario);
        report.instrumentation='esm-qa';
        report.scenarios.push({...result,round});
        console.error(scenario+' #'+round+': '+(result.summary.averageFps?.toFixed(1)??'n/a')+' FPS; '+result.warnings.join('; '));
        if(result.failed)process.exitCode=1;
      }catch(e){report.scenarios.push({scenario,round,error:String(e),failed:true});console.error(scenario+' #'+round+': '+e);process.exitCode=1;}
      if(o.output)await saveReport(o.output,report);
    }
    if(o.visuals){
      report.visuals=[];
      for(const {scenario} of plan.filter(m=>m.round===1)){
        try{report.visuals.push(await captureVisuals(browser,o,scenario));}
        catch(e){report.visuals.push({scenario,error:String(e)});console.error(scenario+' capture: '+e);process.exitCode=1;}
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
