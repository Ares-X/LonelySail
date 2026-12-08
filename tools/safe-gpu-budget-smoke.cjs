'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {qaGamePath}=require('./qa-build.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');

(async()=>{
  const url=pathToFileURL(qaGamePath()).href;
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome'});
  try {
    const modes=process.argv[2]==='normal' ? [false] : process.argv[2]==='safe' ? [true] : [true,false];
    for(const safe of modes) {
      const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,offline:true});
      try {
        const page=await context.newPage(), errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.goto(url+'?practice&scene=02&seed=9848'+(safe?'&graphics=safe':''),{waitUntil:'commit'});
        await waitForVoyageFrame(page);
        const result=await page.evaluate(()=>{
          const {RT,gl,RenderResolution,S}=sailQA;
          sailQA.running=false;
          sailQA.resetVoyageClock();
          const frameStart=performance.now();
          const live={width:RT.w,height:RT.h,msaa:!!RT.ms,beforeError:gl.getError()};
          const render=sailQA.render, initial=S.simT, format=sailQA.HAS_FLOAT;
          const trace={renders:0,timerProbes:0}, timer=sailQA.seaFrameTimer;
          const read=timer.read;
          sailQA.render=()=>{trace.renders++;};
          timer.read=(...args)=>{trace.timerProbes++;return read.apply(timer,args);};
          try {
            for(let i=0;i<=120;i++) sailQA.frame(frameStart+i*(1000/120));
          } finally {
            sailQA.render=render;
            timer.read=read;
          }
          return {...live,...trace,elapsedSimulation:S.simT-initial,format,error:gl.getError()};
        });
        assert.deepEqual(errors,[]);
        assert.equal(result.beforeError,0);
        assert.equal(result.error,0);
        assert.ok(result.elapsedSimulation>.8 && result.elapsedSimulation<1.2,JSON.stringify(result));
        if (safe) {
          assert.ok(result.width*result.height<=854*480 && result.height>=475,JSON.stringify(result));
          assert.equal(result.msaa,false);
          assert.ok(result.renders>=30 && result.renders<=31,JSON.stringify(result));
          assert.equal(result.timerProbes,0);
        } else {
          assert.deepEqual([result.width,result.height],[1280,720]);
          assert.equal(result.renders,121);
          assert.ok(result.timerProbes>0);
        }
        console.log(safe?'Safe recovery budget':'Normal render budget',result);
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
