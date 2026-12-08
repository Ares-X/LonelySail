// Exercise bounded target-allocation failure and resize churn through the real scene.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

function installProbe({maxPixels,rgba8}) {
  window.probe = {attempts:[],live:new Set(),released:0,limit:maxPixels};
  const proto=WebGL2RenderingContext.prototype;
  let allocating=false;
  // Display allocation starts with the reflection's colour texture and depth
  // renderbuffer. Other targets (e.g. the dock previews) use different attachments.
  const attach=proto.framebufferRenderbuffer;
  proto.framebufferRenderbuffer=function(target,attachment,storage,buffer) {
    attach.apply(this,arguments);
    if (this.canvas.id!=='c' || attachment!==this.DEPTH_ATTACHMENT || !buffer ||
        this.getRenderbufferParameter(storage,this.RENDERBUFFER_INTERNAL_FORMAT)!==this.DEPTH_COMPONENT16 ||
        this.getFramebufferAttachmentParameter(target,this.COLOR_ATTACHMENT0,this.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE)!==this.TEXTURE) return;
    allocating=true;
    probe.live.add(this.getParameter(this.FRAMEBUFFER_BINDING));
    probe.live.add(this.getFramebufferAttachmentParameter(target,this.COLOR_ATTACHMENT0,this.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME));
    probe.live.add(buffer);
  };
  const bind=proto.bindFramebuffer;
  proto.bindFramebuffer=function(target,fbo) {
    if (this.canvas.id==='c' && !fbo) allocating=false;
    return bind.apply(this,arguments);
  };
  for (const kind of ['Texture','Framebuffer','Renderbuffer']) {
    const create=proto['create'+kind], destroy=proto['delete'+kind];
    proto['create'+kind]=function(...args){
      const object=create.apply(this,args);
      if(object && allocating && this.canvas.id==='c')probe.live.add(object);
      return object;
    };
    proto['delete'+kind]=function(object){
      if (probe.live.delete(object)) probe.released++;
      return destroy.call(this,object);
    };
  }
  const storage=proto.texStorage2D;
  proto.texStorage2D=function(target,levels,format,w,h){
    if (format===this.DEPTH_COMPONENT24 && w!==h) {
      probe.attempts.push([w,h]);
      if (w*h>probe.limit) return; // Leave a real incomplete depth attachment, like a rejected allocation.
    }
    return storage.apply(this,arguments);
  };
  if (rgba8) {
    const get=proto.getExtension;
    proto.getExtension=function(name){return name==='EXT_color_buffer_float' ? null : get.call(this,name);};
  }
}

async function exercise(browser,mode) {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  try {
    await page.addInitScript(installProbe,mode);
    await page.goto(url+'?test&scene=04');
    if (!mode.maxPixels) {
      await page.locator('#err button').waitFor();
      const terminal=await page.evaluate(()=>({count:probe.attempts.length,boot:document.documentElement.dataset.boot,
        live:probe.live.size,released:probe.released,error:document.querySelector('#err').textContent}));
      assert.equal(terminal.count,3);
      assert.equal(terminal.boot,'error');
      assert.ok(terminal.released>=terminal.count,'each unsuccessful depth allocation must release resources');
      assert.equal(terminal.live,0,'terminal failure must delete all allocated GL objects');
      assert.match(terminal.error,/无法分配航行画面/);
      console.log('Terminal allocation failure', JSON.stringify({attempts:terminal.count,released:terminal.released,live:terminal.live}));
      return;
    }
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.RT.w>0);
    const start=await page.evaluate(()=>{
      sailQA.step(1/30);sailQA.render();
      return {attempts:probe.attempts,kind:sailQA.COLOR_FORMAT_NAME,ms:!!sailQA.RT.ms,bloom:sailQA.RT.bl.length,
        low:sailQA.RT.profile===sailQA.renderProfiles.low,depth:sailQA.gl.getContextAttributes().depth,live:probe.live.size,gl:sailQA.gl.getError()};
    });
    assert.equal(start.live,9+2*start.bloom+(start.ms?3:0),'failed allocations must release every target');
    assert.equal(start.gl,0);
    assert.equal(start.depth,false);
    assert.equal(start.kind,mode.rgba8?'SRGB8_ALPHA8':'RGBA16F');
    assert.deepEqual(start.attempts[0],[1366,768]);
    assert.equal(start.attempts.length,mode.maxPixels<1366*768 ? 2 : 1);
    if (start.attempts.length>1) {
      assert.equal(start.ms,false);
      assert.equal(start.low,true);
    }
    await page.evaluate(()=>{probe.attempts.length=0;});
    // Use the browser's resize notifications and give the renderer a turn during the drag.
    for(let i=0;i<9;i++) {
      await page.setViewportSize({width:1100+i*5,height:740-i*4});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>{sailQA.resize();done();})));
    }
    await page.waitForFunction(()=>{sailQA.resize();return sailQA.RenderResolution.width===1140 && performance.now()>sailQA.RT.settleUntil && probe.attempts.length>0;});
    const end=await page.evaluate(()=>{
      sailQA.step(1/30);sailQA.render();
      const draw={w:sailQA.RT.w,h:sailQA.RT.h};
      for(let i=0;i<12;i++)sailQA.resize();
      return {...draw,live:probe.live.size,count:probe.attempts.length,gl:sailQA.gl.getError()};
    });
    assert.equal(end.live,start.live,'size-dependent allocation must release every replaced resource');
    assert.ok(end.count<9,'rapid resizing must coalesce allocations');
    assert.ok(end.w*end.h<=mode.maxPixels);
    assert.equal(end.gl,0);
    console.log(start.kind,JSON.stringify({attempts:start.attempts,dragAllocations:end.count,live:end.live}));
  } finally { await page.close(); }
}
async function stableVoyage(browser) {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  try {
    await page.goto(url+'?test&scene=04');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.RT.w>0);
    const runs=await page.evaluate(()=>[true,false].map(hasTimer=>{
      const resolution=sailQA.RenderResolution;
      resolution.observe(0); resolution.level=6; sailQA.resize();
      let time=0, changes=0;
      // This viewport just makes the display deadline at level 5, but misses
      // it at 6. Count actual framebuffer rebuilds across three simulated minutes.
      while(time<180){
        const full=resolution.level===6, elapsed=full?.034:.0167;
        time+=elapsed;
        resolution.observe(elapsed,.003,hasTimer ? (full?.030:.014) : null);
        if(sailQA.resize())changes++;
      }
      const last=resolution.level;
      for(let i=0;i<4200;i++)resolution.observe(.0167,.003,hasTimer ? .006 : null);
      sailQA.resize(); sailQA.render();
      return {hasTimer,changes,last,recovered:resolution.level,gl:sailQA.gl.getError()};
    }));
    assert.deepEqual(runs[0],{hasTimer:true,changes:3,last:5,recovered:6,gl:0});
    assert.ok(runs[1].changes<=11 && runs[1].last===5 && runs[1].recovered===6 && !runs[1].gl);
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
    const safe=await page.evaluate(()=>[sailQA.RT.w,sailQA.RT.h,!!sailQA.RT.ms,sailQA.HAS_FLOAT,
      localStorage.getItem('lone-sail.quality'),sailQA.RenderResolution.automatic,sailQA.gl.getError()]);
    const [width,height,...rest]=safe;
    assert.ok(width*height<=854*480 && height>=475,JSON.stringify(safe));
    assert.deepEqual(rest,[false,true,'1.5',false,0]);
    console.log('Restored tab sails within a 480p pixel budget with HDR; manual preference retained.');
  } finally { await page.close(); }
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    await exercise(browser,{maxPixels:2e6,rgba8:false});
    for(const rgba8 of [false,true])await exercise(browser,{maxPixels:650000,rgba8});
    await exercise(browser,{maxPixels:0,rgba8:false});
    await recoveredTab(browser);
    await stableVoyage(browser);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
