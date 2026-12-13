// Exercise bounded target-allocation failure and resize churn through the real scene.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

// Allocation failure and quality-tier changes are exercised by tools/webgpu/robustness.cjs (oom, oom-floor, tier-*).
// Here: rapid resizing coalesces into few scene-target allocations.
async function resizeChurn(browser) {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  try {
    await page.goto(url+'?test&scene=04');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.RT.w>0);
    await page.evaluate(()=>{
      const device=sailQA.device, create=device.createTexture;
      window.depthAllocations=0;
      device.createTexture=function(descriptor){
        if(descriptor.label==='场景深度')depthAllocations++;
        return create.call(this,descriptor);
      };
    });
    // Use the browser's resize notifications and give the renderer a turn during the drag.
    for(let i=0;i<9;i++) {
      await page.setViewportSize({width:1100+i*5,height:740-i*4});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>{sailQA.resize();done();})));
    }
    await page.waitForFunction(()=>{sailQA.resize();return sailQA.RenderResolution.width===1140 && performance.now()>sailQA.RT.settleUntil && depthAllocations>0;});
    const end=await page.evaluate(()=>{
      sailQA.step(1/30);sailQA.render();
      for(let i=0;i<12;i++)sailQA.resize();
      return {count:depthAllocations,halted:sailQA.runtimeHalted};
    });
    assert.ok(end.count<9,'rapid resizing must coalesce allocations');
    assert.equal(end.halted,false);
    console.log('Resize churn',JSON.stringify({dragAllocations:end.count}));
  } finally { await page.close(); }
}
async function stableVoyage(browser) {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  try {
    await page.goto(url+'?test&scene=04');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.RT.w>0);
    const runs=await page.evaluate(async()=>{
      const runs=[];
      for(const hasTimer of [true,false]){
        const resolution=sailQA.RenderResolution;
        resolution.observe(0); resolution.level=6; sailQA.resize();
        let time=0, changes=0;
        // This viewport just makes the display deadline at level 5, but misses
        // it at 6. Count actual framebuffer rebuilds across three simulated minutes.
        while(time<180){
          const full=resolution.level===6, elapsed=full?.034:.0167;
          time+=elapsed;
          resolution.observe(elapsed,.003,hasTimer ? (full?.030:.014) : null);
          if(sailQA.resize()){
            changes++;
            // The device answers an allocation asynchronously; nothing rebuilds until it has.
            while(sailQA.RT.confirming)await new Promise(done=>setTimeout(done));
          }
        }
        const last=resolution.level;
        for(let i=0;i<4200;i++)resolution.observe(.0167,.003,hasTimer ? .006 : null);
        sailQA.resize(); sailQA.render();
        runs.push({hasTimer,changes,last,recovered:resolution.level,halted:sailQA.runtimeHalted});
      }
      return runs;
    });
    assert.deepEqual(runs[0],{hasTimer:true,changes:3,last:5,recovered:6,halted:false});
    assert.ok(runs[1].changes<=11 && runs[1].last===5 && runs[1].recovered===6 && !runs[1].halted);
    console.log('Stable marginal GPU for 180 seconds',runs);
  } finally { await page.close(); }
}

async function recoveredTab(browser) {
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  try {
    await page.addInitScript(()=>{
      localStorage.setItem('lone-sail.quality','1.5');
    });
    await page.goto(url+'?graphics=safe');
    await page.locator('#launch').click();
    await page.waitForFunction(()=>sailQA.S.dist>3 && document.documentElement.dataset.boot==='ready');
    const safe=await page.evaluate(()=>[sailQA.RT.w,sailQA.RT.h,!!sailQA.RT.ms,
      localStorage.getItem('lone-sail.quality'),sailQA.RenderResolution.automatic,sailQA.runtimeHalted]);
    const [width,height,...rest]=safe;
    assert.ok(width*height<=854*480 && height>=475,JSON.stringify(safe));
    assert.deepEqual(rest,[false,'1.5',false,false]);
    console.log('Restored tab sails within a 480p pixel budget; manual preference retained.');
  } finally { await page.close(); }
}
// #599: write raw half-floats between the mirror draw and its resolve. Cover every finite
// half (including signed zero and bright HDR) and every NaN/Inf encoding in each channel.
async function mirrorResolve() {
  const {device,MirrorView}=sailQA, width=256, height=94, bytesPerRow=width*8;
  const input=new Uint16Array(width*height*4);
  let n=0;
  for(let bits=0;bits<65536;bits++) if((bits&0x7c00)!==0x7c00) input[n++]=bits;
  const finite=n;
  for(let bits=0;bits<65536;bits++) if((bits&0x7c00)===0x7c00) {
    for(let channel=0;channel<4;channel++){
      input.fill(0x3c00,n,n+4); input[n+channel]=bits; n+=4;
    }
  }
  const upload=device.createBuffer({size:input.byteLength,usage:GPUBufferUsage.COPY_SRC,mappedAtCreation:true});
  new Uint16Array(upload.getMappedRange()).set(input);
  upload.unmap();
  const proto=GPUCommandEncoder.prototype, begin=proto.beginRenderPass;
  proto.beginRenderPass=function(desc) {
    if(desc.label==='sceneReflection resolve') {
      this.copyBufferToTexture({buffer:upload,bytesPerRow},{texture:MirrorView.tex.mirrorSource.texture},[width,height]);
    }
    return begin.call(this,desc);
  };
  try { sailQA.render(); } finally { proto.beginRenderPass=begin; upload.destroy(); }
  const read=device.createBuffer({size:input.byteLength,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  const encoder=device.createCommandEncoder();
  encoder.copyTextureToBuffer({texture:MirrorView.tex.texture},{buffer:read,bytesPerRow},[width,height]);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const actual=new Uint16Array(read.getMappedRange());
  let changed=0, leaked=0;
  for(let i=0;i<finite;i++) if(actual[i]!==input[i]) changed++;
  for(let i=finite;i<n;i++) if(actual[i]!==0) leaked++;
  read.destroy();
  return {finite,invalidTexels:(n-finite)/4,changed,leaked};
}

// Issue #488 stop-gap: WebKit's WebGPU draws the high and medium tiers single-sample; Chromium keeps ×4. The engine is told by
// navigator.vendor in one place (context.js), so that is what the test emulates.
async function webkitEngine(browser) {
  const seen={};
  for (const [name,vendor,quality] of [['WebKit','Apple Computer, Inc.'],['Chrome',null],['Chrome low',null,'.65']]) {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    try {
      await page.addInitScript(({vendor,quality})=>{
        if (vendor) Object.defineProperty(Navigator.prototype,'vendor',{get:()=>vendor});
        if (quality) localStorage.setItem('lone-sail.quality',quality);
      },{vendor,quality});
      await page.goto(url+'?test&scene=04&telemetry=1');
      await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.RT.w>0);
      seen[name]=await page.evaluate(()=>{
        const oceanPipelines=new Set();
        const proto=GPURenderPassEncoder.prototype, setPipeline=proto.setPipeline;
        proto.setPipeline=function(pipeline) {
          if (['ocean','ocean depth','ocean resolve'].includes(pipeline.label)) oceanPipelines.add(pipeline.label);
          return setPipeline.call(this,pipeline);
        };
        try {
          for(let i=0;i<3;i++){sailQA.step(1/30); sailQA.render();}
        } finally { proto.setPipeline=setPipeline; }
        const {PR, RT, Telemetry, runtimeHalted, rendererInfo}=sailQA, t=Telemetry.state?.config;
        return {api:rendererInfo.actual,multisampled:!!RT.ms,hud:t?.multisampled,tier:t?.tier,halted:runtimeHalted,
          mirrorResolve:!!sailQA.MirrorView.tex.mirrorSource,water:[PR.ocean.fragmentEntry ?? 'main',...oceanPipelines]};
      });
      if (vendor) {
        const result=await page.evaluate(mirrorResolve);
        assert.deepEqual(result,{finite:63488,invalidTexels:8192,changed:0,leaked:0});
        console.log('WebKit mirror resolve',result);
      }
    } finally { await page.close(); }
  }
  assert.deepEqual(seen,{
    WebKit:{api:'webgpu',multisampled:false,hud:false,tier:'high',halted:false,mirrorResolve:true,water:['main','ocean']},
    Chrome:{api:'webgpu',multisampled:true,hud:true,tier:'high',halted:false,mirrorResolve:false,water:['waterColor','ocean','ocean resolve']},
    'Chrome low':{api:'webgpu',multisampled:false,hud:false,tier:'low',halted:false,mirrorResolve:false,water:['waterColor','ocean depth','ocean']}
  });
  console.log('WebKit draws water in one pass; Chromium keeps MSAA or its water depth prepass',JSON.stringify(seen));
}
(async()=>{
  const browser=await launchBrowser();
  try {
    await resizeChurn(browser);
    await recoveredTab(browser);
    await webkitEngine(browser);
    await stableVoyage(browser);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
