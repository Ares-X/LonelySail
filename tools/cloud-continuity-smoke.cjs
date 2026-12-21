// Exercise temporal presentation through the real atlas scheduler and the real sky probe pass. A known cloud front (a
// test fragment stage in place of the offshore-air program) isolates cache jumps from stochastic cloud shading.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const url=qaGameURL(process.argv[2]);

// What the front writes: light and distance maps that are zero before the clock passes 1000.025 and a fixed colour after.
const FRONT = `struct gl_DefaultUniformBlock {
    uTime: f32,
}
struct FragmentOutput {
    @location(0) member: vec4<f32>,
    @location(1) member_1: vec4<f32>,
}
@group(1) @binding(0)
var<uniform> unnamed: gl_DefaultUniformBlock;
@fragment
fn main() -> FragmentOutput {
    let v = step(1000.025, unnamed.uTime);
    return FragmentOutput(v * vec4<f32>(.8, .4, .2, 1.), v * vec4<f32>(.2, .3, .4, .5));
}`;

async function exercise(browser,low){
  const page=await browser.newPage({viewport:{width:480,height:320}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(url+'?test&scene=04');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    const setTier=async quality=>{
      await page.evaluate(value=>{sailQA.RenderResolution.automatic=false;sailQA.RT.quality=value;},quality);
      await page.waitForFunction(()=>{sailQA.resize();return !sailQA.RT.confirming && sailQA.RT.profile===sailQA.RenderResolution.profile();});
    };
    await setTier(low?.7:1);
    const result=await page.evaluate(async ({front,low})=>{
      const device=sailQA.device, width=sailQA.showerLight.width, strips=sailQA.SHOWER_STRIPS, row=sailQA.showerLight.height>>1;
      const step=low?.07:.05;
      const size=[sailQA.showerLight,sailQA.showerDepth].map(({width,height})=>[width,height]);
      device.pushErrorScope('validation');
      sailQA.render();
      const original=sailQA.PR.shower, saved={nearest:sailQA.Weather.nearestShower,mix:sailQA.Weather.skyMix[2],squall:sailQA.Sky.squall};
      const fixture=sailQA.program({vert:original.wgsl.vert,frag:front},'cloud test front');
      // Each capture is one pass of the atlas scheduler.
      let captures=0;
      const begin=GPUCommandEncoder.prototype.beginRenderPass;
      GPUCommandEncoder.prototype.beginRenderPass=function(descriptor){
        if(descriptor.label==='shower atlas') captures++;
        return begin.call(this,descriptor);
      };
      const update=()=>sailQA.withCommands(()=>sailQA.updateShowerAtlas());
      const reflect=timer=>sailQA.withCommands(()=>sailQA.updateSkyReflection(timer));
      // The water and sky shaders present the atlas by sampleShowerAtlas: each strip blends its two layers by its own weight, and
      // a sample interpolates the two neighbouring texels, each at its own strip's weight. This reads the atlas as the
      // shaders do, at a row of the front (which is uniform in height) and returns what the shaders would see as 8-bit
      // values: light red, coverage, and the two distance channels.
      const rowBytes=width*8;
      async function atlas(){
        const blend=Float32Array.from(sailQA.showerCapture.blend);
        const readback=device.createBuffer({size:rowBytes*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        const encoder=device.createCommandEncoder();
        [[sailQA.showerLight,0],[sailQA.showerLight,1],[sailQA.showerDepth,0],[sailQA.showerDepth,1]].forEach(([record,layer],i)=>
          encoder.copyTextureToBuffer({texture:record.texture,origin:[0,row,layer]},{buffer:readback,offset:i*rowBytes,bytesPerRow:rowBytes},[width,1,1]));
        device.queue.submit([encoder.finish()]);
        await readback.mapAsync(GPUMapMode.READ);
        const maps=[0,1,2,3].map(i=>Float32Array.from(new Float16Array(readback.getMappedRange(i*rowBytes,rowBytes))));
        readback.destroy();
        const texel=(light,x,amount)=>{
          const [a,b]=light?[maps[0],maps[1]]:[maps[2],maps[3]], i=((x+width)%width)*4;
          return [0,1,2,3].map(c=>amount<=0?a[i+c]:amount>=1?b[i+c]:a[i+c]+(b[i+c]-a[i+c])*amount);
        };
        const sampleAt=(light,x)=>{
          const at=x-.5, left=Math.floor(at), right=left+1, fraction=at-left;
          const a=blend[((left+width)%width)/(width/strips)|0], b=blend[((right+width)%width)/(width/strips)|0];
          const l=texel(light,left,a), r=texel(light,right,b);
          return a===b?l:l.map((v,c)=>v+(r[c]-v)*fraction);
        };
        return x=>{
          const light=sampleAt(true,x), depth=sampleAt(false,x);
          return [light[0],light[3],depth[1],depth[3]].map(v=>Math.round(255*Math.min(1,Math.max(0,v))));
        };
      }
      const read=async(x=10.5)=>(await atlas())(x);
      function reset(){
        sailQA.Weather.nearestShower=0;sailQA.Weather.skyMix[2]=0;sailQA.Sky.squall=0;
        sailQA.S.t=1000;sailQA.showerCapture.ready=false;update();
      }
      const mirrorReady=()=>{const [{block,at}]=sailQA.PR.reflection.u.uShowerReady;return block.f32[at];};
      try{
        sailQA.PR.shower=fixture;reset(); const initial=await read();
        sailQA.S.t+=step;update();const first=await read();
        const samples=[first], captureCounts=[captures];
        for(let i=0;i<6;i++){sailQA.S.t+=1/60;update();samples.push(await read());captureCounts.push(captures);}
        const before=await read(), drawBefore=captures;update();const paused=await read();
        const repeatDraws=captures-drawBefore;
        const stripWidth=width/strips;
        const edges=async xs=>{const sample=await atlas();return xs.map(sample);};
        const stripEdge=await edges([stripWidth-.5,stripWidth,stripWidth+.5]);
        const wrapEdge=await edges([width-.5,0,.5]);
        // A one-second cut in a time-lapse used to leave fifteen old
        // bearings beside one newly painted strip (#93).
        reset();sailQA.S.t+=1;update();
        const across=Array.from({length:strips},(_,i)=>(i+.5)*stripWidth);
        const jump=await edges(across);
        reset();
        const cells=sailQA.Weather.showers, radius=cells[2];
        let replaced;
        try {
          cells[2]=radius+500;sailQA.S.t+=step;update();replaced=await edges(across);
        } finally {cells[2]=radius;}
        sailQA.S.t=999;update();const rollback=await read();
        reset();sailQA.S.t+=step;update();sailQA.S.t+=.06;update();const thirty=await read();
        reset();sailQA.S.t+=step;update();for(let i=0;i<3;i++){sailQA.S.t+=.02;update();}const fifty=await read();
        // A change to the visible atlas must also reach the rough-water sky probe
        // in this frame. Drive both passes in the same order as drawVoyageFrame.
        reflect();
        sailQA.Weather.nearestShower=32000;update();reflect();const hidden=!sailQA.showerCapture.ready;
        const mirrorHidden=mirrorReady();
        sailQA.Weather.nearestShower=0;update();reflect();const resumed=await read();
        const mirrorResumed=mirrorReady();
        let sunUpdates=0;
        const counter={begin(){sunUpdates++;},end(){}};
        const sun=sailQA.Sky.sunDir.slice();
        try{
          [sailQA.Sky.sunDir[0],sailQA.Sky.sunDir[2]]=[-sun[2],sun[0]];
          reflect(counter);reflect(counter);
        }finally{for(let i=0;i<3;i++) sailQA.Sky.sunDir[i]=sun[i];}
        reset();sailQA.S.t+=step;update();sailQA.Cam.pos[0]+=100;sailQA.S.t+=.01;update();const relocated=await read();sailQA.Cam.pos[0]-=100;
        reset();sailQA.S.t+=step;update();sailQA.S.t+=.025;update();
        sailQA.S.t-=.01;update();const subStripRollback=await read();
        sailQA.PR.shower=original;
        sailQA.Weather.nearestShower=saved.nearest;sailQA.Weather.skyMix[2]=saved.mix;sailQA.Sky.squall=saved.squall;
        sailQA.showerCapture.ready=false;
        sailQA.render();
        await device.queue.onSubmittedWorkDone();
        return {jump,replaced,size,sunUpdates,mirrorHidden,mirrorResumed,subStripRollback,initial,first,samples,before,paused,repeatDraws,rollback,thirty,fifty,hidden,resumed,relocated,captureCounts,stripEdge,wrapEdge,fault:(await device.popErrorScope())?.message??null};
      }finally{
        GPUCommandEncoder.prototype.beginRenderPass=begin;
        sailQA.PR.shower=original;
      }
    },{front:FRONT,low});
    const expected=low?[1024,384]:[2048,768];
    assert.deepEqual(result.size,[expected,expected]);
    assert.equal(result.fault,null,JSON.stringify(result));
    for (const row of [result.jump,result.replaced])
      assert.ok(row.every(texel=>texel[1]===255),'all bearings must show the new weather together');
    assert.equal(result.sunUpdates,1,'in-place sun rotation must refresh the probe exactly once at the same timestamp');
    assert.equal(result.mirrorHidden,0,'the water probe must drop hidden showers immediately');
    assert.equal(result.mirrorResumed,1,'the water probe must pick up a new shower immediately');
    assert.equal(result.subStripRollback[1],255,'rewinding between captures must discard the future presentation');
    assert.deepEqual(result.initial,[0,0,0,0]);
    assert.deepEqual(result.first,result.initial,'a new strip must begin at the previous coverage');
    for(let i=1;i<result.samples.length;i++)assert.ok(result.samples[i][1]>result.samples[i-1][1], 'cloud coverage must keep moving between raymarch captures');
    assert.equal(result.captureCounts[0],result.captureCounts[1],'first visible transition requires no additional capture');
    const fullLight=result.resumed[0];
    assert.ok(Math.abs(fullLight-204)<=2,'the half-float atlas must represent the bright cloud');
    for(const sample of result.samples){
      assert.ok(Math.abs(sample[0]-fullLight*sample[1]/255)<=3,
        `cloud radiance must follow coverage: ${sample} at full radiance ${fullLight}`);
      assert.ok(Math.abs(sample[2]-.3*sample[1])<=3,'premultiplied distance tracks coverage');
      assert.ok(Math.abs(sample[3]-.5*sample[1])<=3,'last distance tracks coverage');
    }
    assert.deepEqual(result.before,result.paused,'repeated photo renders do not advance history');
    assert.equal(result.repeatDraws,0);
    assert.deepEqual(result.rollback,[0,0,0,0],'time rewind resets old weather');
    assert.ok(Math.abs(result.thirty[1]-result.fifty[1])<=3,'equal elapsed time has equal response at different frame rates');
    assert.ok(result.hidden && result.resumed[1]===255 && result.relocated[1]===255,'re-entry and relocation bypass stale history');
    for(const [left,edge,right] of [result.stripEdge,result.wrapEdge]){
      assert.notEqual(left[1],right[1]);
      for(let channel=0;channel<4;channel++)assert.ok(Math.abs(edge[channel]-(left[channel]+right[channel])/2)<=1);
    }
    if(low){
      await setTier(1);
      const switched=await page.evaluate(async ()=>{
        sailQA.device.pushErrorScope('validation');
        const before=sailQA.showerCapture.ready;
        sailQA.Weather.nearestShower=1500;sailQA.Weather.skyMix[2]=0;sailQA.Sky.squall=0;
        sailQA.render();
        return {before,after:sailQA.showerCapture.ready,width:sailQA.showerLight.width,
          fault:(await sailQA.device.popErrorScope())?.message??null};
      });
      assert.deepEqual(switched,{before:false,after:true,width:2048,fault:null});
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));
  }finally{await page.close();}
}
(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  try{await exercise(browser,false);await exercise(browser,true);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
