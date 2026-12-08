'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {qaGamePath}=require('./qa-build.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');

(async()=>{
  const url=pathToFileURL(process.env.QA_HTML_PATH || qaGamePath()).href;
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome'});
  try {
    const modes=process.argv[2]==='normal' ? [false] : process.argv[2]==='safe' ? [true] : [true,false];
    for(const safe of modes){
      const context=await browser.newContext({viewport:{width:800,height:450},deviceScaleFactor:1,offline:true});
      try {
        const page=await context.newPage(), errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        await page.addInitScript(()=>{
          const proto=WebGL2RenderingContext.prototype;
          const bind=proto.bindTexture, storage=proto.texStorage2D, mip=proto.generateMipmap;
          const current=new WeakMap(), target=new WeakMap(), records=new WeakMap();
          window.oceanBakeForQA={records, allocations:[], timings:{}};
          proto.activeTexture=(original=>function(unit){
            if(this.canvas.id==='c')target.set(this,unit);
            return original.apply(this,arguments);
          })(proto.activeTexture);
          const key=(ctx,type)=>(target.get(ctx)||ctx.TEXTURE0)+'/'+type;
          proto.bindTexture=function(type,tex){
            if(this.canvas.id==='c'){
              if(!current.has(this))current.set(this,new Map());
              current.get(this).set(key(this,type),tex);
            }
            return bind.apply(this,arguments);
          };
          proto.texStorage2D=function(type,levels,format,width,height){
            const tex=current.get(this)?.get(key(this,type));
            if(tex && type===this.TEXTURE_2D && width===height && levels===Math.log2(width)+1){
              const entry={format,width,height,levels,mip:false};
              records.set(tex,entry);
              oceanBakeForQA.allocations.push(entry);
            }
            return storage.apply(this,arguments);
          };
          proto.generateMipmap=function(type){
            const entry=records.get(current.get(this)?.get(key(this,type)));
            if(entry) entry.mip=true;
            return mip.apply(this,arguments);
          };
          new MutationObserver(()=>{
            const d=document.documentElement, t=oceanBakeForQA.timings; if(!d)return;
            if(d.hasAttribute('data-scene-presented') && t.frame===undefined)t.frame=performance.now();
            if(d.dataset.boot==='ready' && t.ready===undefined)t.ready=performance.now();
          }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-scene-presented','data-boot']});
        });
        await page.goto(url+'?practice&scene=02&seed=9848'+(safe?'&graphics=safe':''),{waitUntil:'commit'});
        await waitForVoyageFrame(page);
        await page.keyboard.down('a');
        try { await page.waitForFunction(()=>Math.abs(sailQA.Boat.rudder)>.1,null,{polling:100,timeout:45000}); }
        finally {await page.keyboard.up('a');}
        const size=safe?Number(process.env.SAFE_BAKE_SIZE || 512):1024;
        const result=await page.evaluate(size=>{
          const gl=sailQA.gl, wave=oceanBakeForQA.records.get(sailQA.waveDetail);
          return {wave,film:oceanBakeForQA.allocations.filter(a=>a.width===size&&a.format===gl.RGBA8&&a.mip).length,
            timings:oceanBakeForQA.timings,actual:sailQA.rendererInfo.actual,err:gl.getError()};
        },size);
        assert.equal(result.wave?.width,size); assert.equal(result.wave?.height,size);
        assert.equal(result.wave?.levels,Math.log2(size)+1); assert.equal(result.wave?.mip,true);
        assert.ok(result.film>=1); assert.equal(result.actual,'three-webgl2'); assert.equal(result.err,0);
        assert.deepEqual(errors,[]);
        console.log(safe?'Safe startup bake':'Normal startup bake',result);
      } finally {await context.close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
