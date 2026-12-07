'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const entry=process.argv[2] || path.join(__dirname,'..','lonelysail.html');
    const game=/^https?:/.test(entry)?new URL(entry):pathToFileURL(path.resolve(entry));
    game.searchParams.set('test','');game.searchParams.set('seed','9848');game.searchParams.set('scene','squall-passage');
    const page=await browser.newPage({viewport:{width:960,height:540},offline:game.protocol==='file:'});
    await page.goto(game.href);
    await page.waitForFunction(()=>Boolean(window.GAME));
    const results=await page.evaluate(()=>{
      Weather.init(OVR.find(p=>p.name==='风暴'));
      const w=Weather.cur;
      Waves.setSea(w.wind,w.swell,w.chop,w.ripple);
      GAME.warm(1.2);
      GAME.render();
      // Synchronise the normally staggered emitters and keep their seeds and wave field fixed.
      // Only the clock inputs change, so the shipping shader still determines opacity and culling.
      const source=VS_SPINDRIFT.replace('void main(){','uniform float testCadence,testAge; void main(){')
        .replace('float clock=uT/cadence+phase;', 'cadence=testCadence; float clock=phase;')
        .replace('age=fract(clock)*cadence','age=min(cadence,testAge)');
      const test=sceneProgram(source,FS_SPINDRIFT,'spindrift lifetime regression');
      if(!test.u.testAge || !test.u.testCadence)throw Error('The test must drive the emitter clock');
      const original=PR.spindrift,tex=makeTex(RT.w,RT.h,false),fbo=makeFBO(tex,'spindrift lifetime');
      const bytes=new Uint8Array(4*RT.w*RT.h);
      const samples=[];
      try {
        PR.spindrift=test;
        gl.viewport(0,0,RT.w,RT.h);gl.disable(gl.DEPTH_TEST);
        gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_3D,cloudNoise);gl.activeTexture(gl.TEXTURE0);
        for(const cadence of [1.64,2.60]){
          const totals=[];
          for(const remaining of [.20,.08,.003]){
            gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(test.p);
            setU(test,'testCadence',cadence);setU(test,'testAge',Math.min(cadence,1.78)-remaining);
            drawSpindrift(w);
            gl.readPixels(0,0,RT.w,RT.h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
            let alpha=0;
            for(let i=3;i<bytes.length;i+=4)alpha+=bytes[i];
            totals.push(alpha);
          }
          samples.push({cadence,totals});
        }
      } finally {
        PR.spindrift=original;
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteTexture(tex);gl.deleteProgram(test.p);
      }
      return {samples,error:gl.getError()};
    });
    assert.equal(results.error,0);
    for(const {cadence,totals:[live,fading,end]} of results.samples){
      assert.ok(live>fading && fading>100,`Spray must remain visible before retiring at cadence ${cadence}`);
      assert.equal(end,0,`Spray must fade before the source is replaced at cadence ${cadence}`);
    }
    console.log(JSON.stringify(results));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
