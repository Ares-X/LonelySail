'use strict';
// Controlled input at bloom extraction, never installed by the phone probe.
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const {qaGamePath} = require('./qa-build.cjs');
const {launchBrowser} = require('./browser.cjs');
const {installFrameCapture,startFrameCapture,finishFrameCapture,seedGame} = require('./performance-scenes.cjs');

function inject() {
  const original = GPUCommandEncoder.prototype.beginRenderPass;
  const {device,RT} = sailQA, w = 160, h = 96, pitch = w * 8;
  const cases = ['clean','finiteG','nanG','nanRB','infG','nanRGB','marker','black','clean'];
  window.labels = {};
  GPUCommandEncoder.prototype.beginRenderPass = function(desc) {
    if (desc.label === 'bloom bright' && window.__sailPerf.active && !RT.ms && qaColour.report.pending < 3 && cases.length) {
      const name = cases.shift();
      labels[qaColour.report.submitted+1] = name;
      const buffer = device.createBuffer({size:pitch*h,usage:GPUBufferUsage.COPY_SRC,mappedAtCreation:true});
      const data = new Uint16Array(buffer.getMappedRange());
      for (let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const p = (y*w+x)*4;
        data.set([0x211f,0x291f,0x2d1f,0x3c00],p);
        if ((name === 'black' || name === 'marker') && x>=40 && x<64 && y>=34 && y<62)
          data.fill(name === 'black' ? 0 : 0xbc00,p,p+(name === 'black' ? 3 : 4));
        if (x%8>=4 || y%8>=4) continue;
        if (name === 'finiteG') data[p+1] = 0x5400;
        if (name === 'nanG') data[p+1] = 0x7e00;
        if (name === 'infG') data[p+1] = 0x7c00;
        if (name === 'nanRGB') data.fill(0x7e00,p,p+3);
        if (name === 'nanRB') data[p] = data[p+2] = 0x7e00;
      }
      buffer.unmap();
      this.copyBufferToTexture({buffer,bytesPerRow:pitch},
        {texture:RT.sceneTex.texture,origin:[16,Math.round(RT.h*.25)-h/2]},[w,h]);
      queueMicrotask(()=>buffer.destroy());
    }
    return original.call(this,desc);
  };
}

async function test() {
  const file = qaGamePath();
  const lock = require('./gpu-lock.cjs').acquireGpuLock('qa-colour-599');
  let browser;
  try {
    browser = await launchBrowser();
    for (const mode of ['flash','blocks']) {
      const page = await browser.newPage({viewport:{width:856,height:1490}});
      const errors = [];
      page.on('pageerror',e=>errors.push(String(e)));
      page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,240));});
      await page.addInitScript(seedGame,9848);
      await page.addInitScript(installFrameCapture);
      await page.goto(pathToFileURL(file).href+'?practice&scene=02&seed=9848&qaColour='+mode+'&qaY=.75');
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
      await page.evaluate(()=>{sailQA.RenderResolution.level=4;sailQA.RenderResolution.held=true;});
      await page.waitForFunction(()=>!sailQA.RT.ms && !sailQA.RT.confirming && sailQA.RT.w>0);
      await page.evaluate(inject);
      await page.evaluate(startFrameCapture,{gpuPasses:false});
      try { await page.waitForFunction(()=>qaColour.report.frames.length>=12 || qaColour.report.errors.length || sailQA.runtimeHalted,null,{timeout:7000}); }
      catch(e){console.error(errors);throw e;}
      const capture = await page.evaluate(finishFrameCapture);
      const labels = await page.evaluate(()=>window.labels);
      const report = capture.initial.colourTrace;
      console.log(mode, browser.version(), report?.errors,errors,capture.errorText,report?.pending,report?.skipped);
      assert(!capture.halted && !errors.length && !report.errors.length);
      const rows = report.frames.filter(f=>labels[f.id]).sort((a,b)=>a.id-b.id).map(f=>{
        const {scene,bloom} = f.bands.at(-1);
        return {name:labels[f.id],id:f.id,w:f.width,h:f.height,format:f.format,uploadMatches:f.uploadMatches,
          skyBad:f.sky.reduce((n,p)=>n+p.nan.reduce((a,b)=>a+b)+p.inf.reduce((a,b)=>a+b),0),
          waterG:f.water?.nan[1],probeVersion:f.probeVersion,sceneNaN:scene.nan,sceneInf:scene.inf,bloomHi:bloom.hi.slice(0,3),
          bloomBad:bloom.nan,green:f.display.green,purple:f.display.purple,black:f.display.black,drops:f.display.drops,blackBad:f.display.blackBad,blackZero:f.display.blackZero,blackMarker:f.display.blackMarker,greenFinite:f.display.greenFinite,purpleFinite:f.display.purpleFinite,patch:!!f.patch};
      });
      console.log(JSON.stringify(rows));
      assert.equal(rows.length,9);
      assert(rows.every(r=>r.uploadMatches && !r.skyBad));
      assert(rows[2].sceneNaN[1]>0 && rows[3].sceneNaN[0]>0 && rows[4].sceneInf[1]>0);
      assert(rows[2].blackBad>0 && rows[2].greenFinite>0 && rows[3].purpleFinite>0);
      assert(rows[6].blackMarker>0 && !rows[6].blackBad && rows[7].blackZero>0);
      if (mode==='blocks') assert(rows[2].waterG===0 && rows[6].patch);
      await page.close();
    }
  } finally { await browser?.close(); lock.release(); }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
