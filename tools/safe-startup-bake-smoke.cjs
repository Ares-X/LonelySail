'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');
const {installReadback}=require('./qa-readback.cjs');

(async()=>{
  const url=pathToFileURL(process.env.QA_HTML_PATH || qaGamePath()).href;
  const browser=await launchBrowser();
  try {
    const modes=process.argv[2]==='normal' ? [false] : process.argv[2]==='safe' ? [true] : [true,false];
    for(const safe of modes){
      const context=await browser.newContext({viewport:{width:800,height:450},deviceScaleFactor:1,offline:true});
      try {
        const page=await context.newPage(), errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await installReadback(page);
        await page.goto(url+'?practice&scene=02&seed=9848'+(safe?'&graphics=safe':''),{waitUntil:'commit'});
        await waitForVoyageFrame(page);
        await page.keyboard.down('a');
        try { await page.waitForFunction(()=>Math.abs(sailQA.Boat.rudder)>.1,null,{polling:100,timeout:45000}); }
        finally {await page.keyboard.up('a');}
        const size=safe?Number(process.env.SAFE_BAKE_SIZE || 512):1024;
        const result=await page.evaluate(async size=>{
          const bakes={};
          for(const [name,texture] of Object.entries({waveDetail:sailQA.waveDetail,seaFilm:sailQA.seaFilm})){
            const mip=await readTexture(texture,0,0,size/2,size/2,1);
            bakes[name]={width:texture.width,height:texture.height,levels:texture.levels,format:texture.format,mipSum:mip.reduce((a,b)=>a+b,0)};
          }
          return {bakes,actual:sailQA.rendererInfo.actual,halted:sailQA.runtimeHalted};
        },size);
        for(const [name,bake] of Object.entries(result.bakes)){
          assert.equal(bake.width,size,name); assert.equal(bake.height,size,name);
          assert.equal(bake.levels,Math.log2(size)+1,name); assert.ok(bake.mipSum>0,name+' mip chain was generated');
        }
        assert.equal(result.actual,'webgpu'); assert.equal(result.halted,false);
        assert.deepEqual(errors,[]);
        console.log(safe?'Safe startup bake':'Normal startup bake',result);
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
