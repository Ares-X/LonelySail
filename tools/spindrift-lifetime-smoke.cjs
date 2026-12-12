'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');

// Synchronise the normally staggered emitters and keep their seeds and wave field fixed. Only the clock inputs change
// (two uniforms added to the unminified translation of the shipping vertex stage), so the shipping shader still
// determines opacity and culling. Every patch must find its text, or the shader has changed and this must follow.
function drivenEmitterClock(source){
  const patches=[
    ['    uAspect: f32,\n}','    uAspect: f32,\n    testCadence: f32,\n    testAge: f32,\n}'],
    [/cadence = \(1\.62f \+ \(1\.25f \* _e\d+\)\);/,'cadence = unnamed.testCadence;'],
    [/clock = \(\(_e\d+ \/ _e\d+\) \+ (_e\d+)\);/,'clock = $1;'],
    [/age_3 = \(fract\((_e\d+)\) \* (_e\d+)\);/,'age_3 = min($2, unnamed.testAge);']
  ];
  for(const [from,to] of patches){
    const patched=source.replace(from,to);
    assert.notEqual(patched,source,'The emitter clock is no longer where this test patches it: '+from);
    source=patched;
  }
  return source;
}

(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  try {
    const entry=process.argv[2] || qaGamePath();
    const game=/^https?:/.test(entry)?new URL(entry):pathToFileURL(path.resolve(entry));
    game.searchParams.set('test','');game.searchParams.set('seed','9848');game.searchParams.set('scene','squall-passage');
    const vertex=drivenEmitterClock(fs.readFileSync(path.join(__dirname,'../src/shaders/wgsl/windblown-sea-spray.vert.wgsl'),'utf8'));
    const page=await browser.newPage({viewport:{width:960,height:540},offline:game.protocol==='file:'});
    await installReadback(page);
    await page.goto(game.href);
    await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady));
    const results=await page.evaluate(async vertex=>{
      const device=sailQA.device;
      device.pushErrorScope('validation');
      sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='风暴'));
      const w=sailQA.Weather.cur;
      sailQA.Waves.setSea(w.wind,w.swell,w.chop,w.ripple);
      sailQA.warm(1.2);
      sailQA.render();
      const original=sailQA.PR.spindrift;
      const test=sailQA.program({vert:vertex,frag:original.wgsl.frag},'spindrift lifetime regression');
      if(!test.u.testAge || !test.u.testCadence)throw Error('The test must drive the emitter clock');
      const tex=sailQA.makeTexture({label:'spindrift lifetime',size:[sailQA.RT.w,sailQA.RT.h],format:'rgba8unorm',target:true});
      const target=sailQA.makeTarget({color:[tex]});
      const samples=[];
      try {
        sailQA.PR.spindrift=test;
        for(const cadence of [1.64,2.60]){
          const totals=[];
          for(const remaining of [.20,.08,.003]){
            sailQA.setU(test,'testCadence',cadence);sailQA.setU(test,'testAge',Math.min(cadence,1.78)-remaining);
            sailQA.withCommands(()=>{
              sailQA.beginPass(target,{clear:[0,0,0,0],label:'spindrift lifetime'});
              sailQA.drawSpindrift(w);
              sailQA.endPass();
            });
            const pixels=await readTexture(tex,0,0,tex.width,tex.height);
            let alpha=0;
            for(let i=3;i<pixels.length;i+=4)alpha+=Math.round(pixels[i]*255);
            totals.push(alpha);
          }
          samples.push({cadence,totals});
        }
      } finally {
        sailQA.PR.spindrift=original;
        tex.texture.destroy();
      }
      await device.queue.onSubmittedWorkDone();
      return {samples,fault:(await device.popErrorScope())?.message??null};
    },vertex);
    assert.equal(results.fault,null);
    for(const {cadence,totals:[live,fading,end]} of results.samples){
      assert.ok(live>fading && fading>100,`Spray must remain visible before retiring at cadence ${cadence}`);
      assert.equal(end,0,`Spray must fade before the source is replaced at cadence ${cadence}`);
    }
    console.log(JSON.stringify(results));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
