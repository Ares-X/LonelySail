'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const entry=process.argv[2] || qaGamePath();
    const game=/^https?:/.test(entry)?new URL(entry):pathToFileURL(path.resolve(entry));
    game.searchParams.set('test','');game.searchParams.set('seed','9848');game.searchParams.set('scene','squall-passage');
    const page=await browser.newPage({viewport:{width:960,height:540},offline:game.protocol==='file:'});
    await page.goto(game.href);
    await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady));
    const results=await page.evaluate(()=>{
      sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='风暴'));
      const w=sailQA.Weather.cur;
      sailQA.Waves.setSea(w.wind,w.swell,w.chop,w.ripple);
      sailQA.warm(1.2);
      sailQA.render();
      // Synchronise the normally staggered emitters and keep their seeds and wave field fixed.
      // Only the clock inputs change, so the shipping shader still determines opacity and culling.
      const source=sailQA.VS_SPINDRIFT.replace('void main(){','uniform float testCadence,testAge; void main(){')
        .replace('float clock=uT/cadence+phase;', 'cadence=testCadence; float clock=phase;')
        .replace('age=fract(clock)*cadence','age=min(cadence,testAge)');
      const test=sailQA.sceneProgram(source,sailQA.FS_SPINDRIFT,'spindrift lifetime regression');
      if(!test.u.testAge || !test.u.testCadence)throw Error('The test must drive the emitter clock');
      const original=sailQA.PR.spindrift,tex=sailQA.makeTex(sailQA.RT.w,sailQA.RT.h,false),fbo=sailQA.makeFBO(tex,'spindrift lifetime');
      const bytes=new Uint8Array(4*sailQA.RT.w*sailQA.RT.h);
      const samples=[];
      try {
        sailQA.PR.spindrift=test;
        sailQA.gl.viewport(0,0,sailQA.RT.w,sailQA.RT.h);sailQA.gl.disable(sailQA.gl.DEPTH_TEST);
        sailQA.gl.activeTexture(sailQA.gl.TEXTURE7);sailQA.gl.bindTexture(sailQA.gl.TEXTURE_3D,sailQA.cloudNoise);sailQA.gl.activeTexture(sailQA.gl.TEXTURE0);
        for(const cadence of [1.64,2.60]){
          const totals=[];
          for(const remaining of [.20,.08,.003]){
            sailQA.gl.clearColor(0,0,0,0);sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT);
            sailQA.gl.useProgram(test.p);
            sailQA.setU(test,'testCadence',cadence);sailQA.setU(test,'testAge',Math.min(cadence,1.78)-remaining);
            sailQA.drawSpindrift(w);
            sailQA.gl.readPixels(0,0,sailQA.RT.w,sailQA.RT.h,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,bytes);
            let alpha=0;
            for(let i=3;i<bytes.length;i+=4)alpha+=bytes[i];
            totals.push(alpha);
          }
          samples.push({cadence,totals});
        }
      } finally {
        sailQA.PR.spindrift=original;
        sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);sailQA.gl.deleteFramebuffer(fbo);sailQA.gl.deleteTexture(tex);sailQA.gl.deleteProgram(test.p);
      }
      return {samples,error:sailQA.gl.getError()};
    });
    assert.equal(results.error,0);
    for(const {cadence,totals:[live,fading,end]} of results.samples){
      assert.ok(live>fading && fading>100,`Spray must remain visible before retiring at cadence ${cadence}`);
      assert.equal(end,0,`Spray must fade before the source is replaced at cadence ${cadence}`);
    }
    console.log(JSON.stringify(results));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
