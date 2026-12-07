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
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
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
  for(const f of frames){
    const key=f.width+'x'+f.height+'@'+f.level;
    dimensions[key]=(dimensions[key]||0)+1;
  }
  const simSeconds=frames.length>1?frames.at(-1).sim-frames[0].sim:0;
  return {frameCount:frames.length,captureWallMs,observedSpanMs:span,
    averageFps:span>0?intervals.length*1000/span:null,
    observedSimulationSeconds:simSeconds,
    simulationSecondsPerWallSecond:span>0?simSeconds*1000/span:null,
    frameIntervalMs:distribution(intervals),
    frameCallbackWallMs:distribution(frames.map(f=>f.callback)),
    simulationCallbackWallMs:distribution(frames.filter(f=>f.steps>0).map(f=>f.simMs)),
    renderSubmissionWallMs:distribution(frames.filter(f=>f.draws>0).map(f=>f.renderMs)),
    gpuSampleMs:distribution(gpu),
    longFrameOver33msRatio:intervals.length?intervals.filter(v=>v>33.34).length/intervals.length:null,
    longFrameOver50msRatio:intervals.length?intervals.filter(v=>v>50).length/intervals.length:null,
    maxGapIncludingCaptureEndMs:frames.length?intervals.reduce((max,value)=>Math.max(max,value),Math.max(frames[0].ts,captureWallMs-frames.at(-1).ts)):captureWallMs,
    dimensionsAndQualityFrames:dimensions};
}
function selfTest(){
  assert.equal(distribution([]),null);
  assert.deepEqual(distribution([5,1,3,2,4]),{count:5,mean:3,p50:3,p95:5,p99:5,max:5});
  const rows=[0,20,40,100].map((ts,i)=>({ts,sim:i*.025,callback:2,steps:1,draws:1,simMs:1,renderMs:1,width:800,height:450,level:6}));
  const s=summarize(rows,[7,9],110);
  assert.equal(s.averageFps,30);
  assert.equal(s.frameIntervalMs.p95,60);
  assert.equal(s.longFrameOver50msRatio,1/3);
  assert.equal(s.gpuSampleMs.mean,8);
  assert.equal(s.maxGapIncludingCaptureEndMs,60);
  assert.equal(s.dimensionsAndQualityFrames['800x450@6'],4);
  assert.ok(Math.abs(s.simulationSecondsPerWallSecond-.75)<1e-9);
  assert.equal(summarize([],[],100).averageFps,null);
  console.log('Performance baseline aggregation self-test passed');
}
function options(args){
  const o={scenario:'all',seconds:30,warmup:5,width:1920,height:1080,dpr:1,
    file:path.resolve(__dirname,'..','lone_sail_v2.html'),output:null,headless:false};
  for(const a of args){
    if(a==='--headless'){o.headless=true;continue;}
    const m=/^--([^=]+)=(.+)$/.exec(a);
    if(!m||!Object.hasOwn(o,m[1])||m[1]==='headless')throw Error('Unknown option: '+a);
    o[m[1]]=typeof o[m[1]]==='number'?Number(m[2]):m[2];
  }
  for(const k of ['seconds','warmup','width','height','dpr']){
    if(!Number.isFinite(o[k])||o[k]<(k==='warmup'?0:1))throw Error('Invalid '+k);
  }
  if(!Number.isSafeInteger(o.width)||!Number.isSafeInteger(o.height)||o.width>7680||o.height>4320||o.dpr>4||o.seconds>3600||o.warmup>120)throw Error('Invalid size or capture duration');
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
    // Capture the actual game callback. No manual rendering, no synthetic clock and no readPixels.
    await page.addInitScript(()=>{
      let seed=9848;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const state=window.__sailPerf={active:false,frames:[],gpu:[],simMs:0,renderMs:0,steps:0,draws:0,start:0};
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>cb.name==='frame'?raf(ts=>{
        if(!state.active){cb(ts);return;}
        const start=performance.now();
        state.simMs=state.renderMs=state.steps=state.draws=0;
        cb(ts);
        const callback=performance.now()-start;
        state.frames.push({ts:ts-state.start,callback,sim:GAME.S.simT,
          simMs:state.simMs,renderMs:state.renderMs,steps:state.steps,draws:state.draws,
          width:RT.w,height:RT.h,level:RenderResolution.level});
      }):raf(cb);
    });
    await page.goto(pathToFileURL(path.resolve(o.file)).href+'?'+config.query,{timeout:120000});
    await page.waitForFunction(()=>Boolean(window.GAME),{},{timeout:120000});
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
    const device=await page.evaluate(()=>{
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,
        vendor:info?gl.getParameter(info.UNMASKED_VENDOR_WEBGL):null,
        timerQuery:!!seaFrameTimer.ext,devicePixelRatio:window.devicePixelRatio,
        userAgent:navigator.userAgent,ship:GAME.Boat.ship.id,
        weather:GAME.Weather.cur,initialClock:GAME.S.wt};
    });
    await page.waitForTimeout(o.warmup*1000);
    await page.evaluate(()=>{
      const state=window.__sailPerf,advance=advanceFrame,draw=render,read=seaFrameTimer.read;
      advanceFrame=function(...args){
        if(!state.active)return advance.apply(this,args);
        const start=performance.now();
        try{return advance.apply(this,args);}finally{state.steps++;state.simMs+=performance.now()-start;}
      };
      render=function(...args){
        if(!state.active)return draw.apply(this,args);
        const start=performance.now();
        try{return draw.apply(this,args);}finally{state.draws++;state.renderMs+=performance.now()-start;}
      };
      seaFrameTimer.read=function(...args){
        const value=read.apply(this,args);
        if(state.active&&value!==null&&Number.isFinite(value))state.gpu.push(value*1000);
        return value;
      };
      state.start=performance.now();
      state.active=true;
    });
    await page.waitForTimeout(o.seconds*1000);
    const capture=await page.evaluate(()=>{
      const s=window.__sailPerf;
      s.active=false;
      return {frames:s.frames,gpu:s.gpu,wall:performance.now()-s.start,
        contextLost:gl.isContextLost(),errorText:document.getElementById('err').textContent,
        visibility:document.visibilityState,finalClock:GAME.S.wt,finalShip:GAME.Boat.ship.id};
    });
    const summary=summarize(capture.frames,capture.gpu,capture.wall);
    const warnings=[];
    if(!device.renderer)warnings.push('GPU renderer unavailable; cannot confirm hardware acceleration');
    if(/swiftshader|llvmpipe|software|softpipe/i.test(device.renderer||''))warnings.push('Software renderer: not representative of hardware performance');
    if(capture.frames.length<2||capture.wall<o.seconds*1000*.95)warnings.push('Insufficient frame capture');
    if(capture.visibility!=='visible')warnings.push('Page was not visible at capture end');
    if(summary.gpuSampleMs===null)warnings.push('No existing GPU timer samples; GPU time unavailable');
    if(capture.contextLost||capture.errorText||errors.length)warnings.push('Runtime error/context loss during run');
    return {scenario:name,query:config.query,device,summary,warnings,
      contextLost:capture.contextLost,errorText:capture.errorText,errors,
      finalClock:capture.finalClock,finalShip:capture.finalShip};
  }finally{await context.close();}
}
async function main(){
  if(process.argv.includes('--self-test')){selfTest();return;}
  const o=options(process.argv.slice(2));
  const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');
  const bytes=await fs.readFile(o.file);
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    headless:o.headless,args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const report={schemaVersion:1,createdAt:new Date().toISOString(),options:o,
    gameSha256:createHash('sha256').update(bytes).digest('hex'),
    host:{platform:os.platform(),arch:os.arch(),cpu:os.cpus()[0]?.model,memoryBytes:os.totalmem(),browser:browser.version()},
    notes:['Actual requestAnimationFrame cadence, not synthetic ?test frames.',
      'CPU callback wall time can include driver blocking; render submission is not GPU elapsed time.',
      'GPU samples come from the existing adaptive-quality timer (whole-frame, conditional sampling), not per-pass or unbiased GPU measurements.',
      'Browser viewport/DPR emulation is not physical mobile testing. No cross-device FPS pass/fail threshold.'],
    scenarios:[]};
  try{
    for(const name of o.scenario==='all'?Object.keys(scenarios):[o.scenario]){
      try{
        const result=await measure(browser,o,name);
        report.scenarios.push(result);
        console.error(name+': '+(result.summary.averageFps?.toFixed(1)??'n/a')+' FPS; '+result.warnings.join('; '));
        if(result.contextLost||result.errorText||result.errors.length||result.summary.frameCount<2)process.exitCode=1;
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
