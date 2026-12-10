'use strict';

// Run from any directory: node <this script> /absolute/game/tree /absolute/output base|candidate|compare.
// Use the SAME clean game tree for 649e7c69 and fd83f9b, changing only the revision between runs.
// Optional ATLAS_VIEWPORT=960x540 ATLAS_MODES=normal,safe ATLAS_SAMPLES=12 (default).
const assert = require('node:assert/strict');
const {mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const [tree, output, side] = process.argv.slice(2);
if (!tree || !output || !['base','candidate','compare','verify'].includes(side)) {
  console.error('Usage: node shower-atlas-ab.cjs /absolute/game/tree /absolute/output base|candidate|compare|verify');
  process.exit(2);
}
const root = path.resolve(tree), dest = path.resolve(output);
const file = name => path.join(dest,name);
const {launchBrowser} = require(root+'/tools/browser.cjs');
const {captureSeed,seedGame} = require(root+'/tools/performance-scenes.cjs');
const [width,height] = (process.env.ATLAS_VIEWPORT || '960x540').split('x').map(Number);
const modes = (process.env.ATLAS_MODES || 'normal,safe').split(',');
const samples = Number(process.env.ATLAS_SAMPLES || 12);
const machine = JSON.parse(execFileSync(process.execPath,['-p',`JSON.stringify({platform:process.platform,arch:process.arch,node:process.version,cpu:require('os').cpus()[0]?.model})`]));
const scenes = [
  {name:'dawn-cell',hour:6.5,active:true},
  {name:'dusk-cell',hour:17.5,active:true},
  {name:'authored-storm',hour:11.0,active:false},
];
const exact = {base:'649e7c69d4f0ce52ae63217d214a2217cfeed317',candidate:'fd83f9b2c33e3c401c45d651fdbc0578dc3d811f'};
const sha = () => execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();

async function prepare({scene}){
  const q=sailQA;
  q.render(); q.Cam.update(0);
  q.Weather.hour=scene.hour; q.Weather.hourTgt=null; q.Sky.updateLighting();
  if(scene.active){
    q.Weather.nearestShower=300;
    q.Weather.skyMix[2]=Math.min(q.Weather.skyMix[2],.70);
    q.Sky.squall=Math.min(q.Sky.squall,.70);
    const [x,,z]=q.Cam.dir, length=Math.hypot(x,z);
    if(!(length>0))throw Error('Camera points straight up/down; cannot site the test cell');
    q.Weather.showers.fill(0); q.Weather.showers.set([x/length*2400,z/length*2400,700,1]);
  }
  q.showerCapture.ready=false;
  q.render();
  await q.device.queue.onSubmittedWorkDone();
  return {adapter:window.showerTestAdapter,ready:q.showerCapture.ready,nearest:q.Weather.nearestShower, stormMix:q.Weather.skyMix[2],squall:q.Sky.squall,
    scene:scene.name,hour:q.Weather.hour,pose:{t:q.S.t,simT:q.S.simT,eye:[...q.Cam.pos],vp:[...q.Cam.vp],sun:[...q.Sky.sunDir]},
    canvas:[q.canvas.width,q.canvas.height], samples:q.RT.ms?4:1,
    atlas:[q.showerLight,q.showerDepth].map(({texture:t})=>({width:t.width,height:t.height,layers:t.depthOrArrayLayers,format:t.format,mips:t.mipLevelCount,samples:t.sampleCount}))};
}

async function benchmark({samples}){
  const q=sailQA, d=q.device, phases={};
  const initial=q.S.t;
  const pass=()=>{q.beginCommands();q.updateShowerAtlas();q.submitCommands();};
  // Only deterministic captures are timed. A CPU-only submission is not charged for timestamp readback.
  for(const [name,full] of [['full',true],['strip',false]]){
    const cpu=[],gpu=[];
    const prepare=()=>{if(full)q.showerCapture.ready=false;else q.S.t+=.05;};
    q.showerCapture.ready=false; pass(); await d.queue.onSubmittedWorkDone();
    for(let i=0;i<samples+3;i++){
      prepare(); const t=performance.now(); pass(); const spent=performance.now()-t;
      await d.queue.onSubmittedWorkDone();
      if(i>=3)cpu.push(spent);
      if(q.canTimeFrames){
        prepare(); const wait=q.timeNextFrame(); pass();
        const timing=await wait;
        const atlas=timing.passes.filter(pass=>pass.label==='shower atlas');
        if(atlas.length!==1)throw Error('Expected exactly one measured shower atlas pass');
        if(i>=3)gpu.push(atlas[0].seconds*1000);
      }
    }
    phases[name]={cpu,gpu};
  }
  q.S.t=initial;
  return phases;
}

async function work(browser,mode,scene){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
  try{
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(seedGame,captureSeed);
    await page.addInitScript(()=>{
      if(!window.GPUAdapter)return;
      const request=GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice=function(...args){
        const {vendor,architecture,description,isFallbackAdapter}=this.info;
        window.showerTestAdapter={vendor,architecture,description,isFallbackAdapter:!!isFallbackAdapter};
        return request.apply(this,args);
      };
    });
    const url=pathToFileURL(require(root+'/tools/qa-build.cjs').qaGamePath());
    url.search=new URLSearchParams({test:'',practice:'',scene:'04',seed:captureSeed,...(mode==='safe'?{graphics:'safe'}:{})}).toString();
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error',null,{timeout:100000});
    await page.evaluate(async()=>{
      const q=window.sailQA;
      if(!q?.rendererReady)throw Error(document.getElementById('err').textContent);
      q.device.pushErrorScope('validation');
      q.render();
      await q.device.queue.onSubmittedWorkDone();
    });
    await page.waitForFunction(()=>!sailQA.RT.confirming && document.documentElement.hasAttribute('data-scene-presented'),null,{timeout:30000});
    await page.evaluate(require(root+'/tools/webgpu/run.cjs').finishCoastWork);
    const state=await page.evaluate(prepare,{scene});
    const expected=(side==='candidate'&&mode==='safe')?[768,192]:[1536,384];
    assert.deepEqual(state.atlas.map(x=>[x.width,x.height,x.layers,x.format,x.mips,x.samples]),Array.from({length:2},()=>[...expected,2,'rgba16float',1,1]));
    if(scene.active)assert.equal(state.ready,true,'Controlled rain cell must actually draw its atlas');
    const png=name(mode,scene.name)+'.png';
    await page.locator('#c').screenshot({path:file(png),timeout:20000});
    console.log('FRAME',JSON.stringify({mode,png,state}));
    const phases=scene.active ? await page.evaluate(benchmark,{samples}) : null;
    const error=await page.evaluate(async()=> (await sailQA.device.popErrorScope())?.message || null);
    assert.equal(error,null);assert.deepEqual(errors,[]);
    return {mode,scene:scene.name,png,state,atlasBytes:state.atlas.reduce((n,x)=>n+x.width*x.height*x.layers*8,0),phases};
  }finally{await context.close();}
}

const name=(mode,scene)=>[side,mode,scene].join('-');
const percentile=(xs,p)=>xs.length ? [...xs].sort((a,b)=>a-b)[Math.ceil(p*xs.length)-1] : null;
const summaries=phases=>phases ? Object.fromEntries(Object.entries(phases).map(([name,x])=>[name,
  Object.fromEntries(['cpu','gpu'].map(k=>[k,{n:x[k].length,p50:percentile(x[k],.5),p95:percentile(x[k],.95)}]))])) : null;
async function compare(browser){
  const a=JSON.parse(readFileSync(file('base-summary.json'),'utf8')),b=JSON.parse(readFileSync(file('candidate-summary.json'),'utf8'));
  assert.equal(a.sha,exact.base);assert.equal(b.sha,exact.candidate);
  assert.equal(a.browser,b.browser);assert.deepEqual(a.machine,b.machine);assert.deepEqual(a.config,b.config);
  const page=await browser.newPage();
  const result=[];
  for(const x of a.runs){
    const y=b.runs.find(y=>y.mode===x.mode&&y.scene===x.scene);
    assert.ok(y,'paired scene exists');
    assert.deepEqual(x.state.pose,y.state.pose,'camera, time and sun must match');
    assert.deepEqual(x.state.adapter,y.state.adapter,'GPU adapter must match');
    assert.equal(x.state.ready,y.state.ready,'compare active with active and inactive with inactive');
    assert.equal(x.state.samples,y.state.samples,'MSAA level must match');
    assert.deepEqual(x.state.canvas,y.state.canvas,'effective resolution must match');
    const stats=await page.evaluate(async sources=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      const read=async src=>{
        const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
        canvas.width=img.width;canvas.height=img.height;ctx.drawImage(img,0,0);
        return ctx.getImageData(0,0,canvas.width,canvas.height);
      };
      const [a,b]=await Promise.all(sources.map(read));
      if(a.width!==b.width||a.height!==b.height)throw Error('image size mismatch');
      const n=a.width*a.height;let sum=0,max=0,different=0,over1=0,over4=0;
      for(let i=0;i<a.data.length;i+=4){
        let peak=0;
        for(let j=0;j<3;j++){const delta=Math.abs(a.data[i+j]-b.data[i+j]);sum+=delta;peak=Math.max(peak,delta);}
        max=Math.max(max,peak);different+=peak>0;over1+=peak>1;over4+=peak>4;
      }
      return {width:a.width,height:a.height,meanRgbLevels:sum/(3*n),maxRgbLevel:max,different,over1,over4,pixels:n};
    },[x.png,y.png].map(p=>readFileSync(file(p)).toString('base64')));
    result.push({scene:x.scene,mode:x.mode,active:x.state.ready,base:{atlasBytes:x.atlasBytes,ms:summaries(x.phases)},candidate:{atlasBytes:y.atlasBytes,ms:summaries(y.phases)},stats});
  }
  assert.equal(result.length,b.runs.length);
  writeFileSync(file('paired.json'),JSON.stringify(result,null,2)+'\n');
  for(const row of result)console.log(JSON.stringify(row));
}
(async()=>{
  if(side==='verify'){
    assert.ok(width>=320 && height>=180 && Number.isSafeInteger(samples) && samples>=4);
    assert.ok(modes.length && modes.every(m=>['normal','safe'].includes(m)));
    console.log(JSON.stringify({sha:sha(),requested:exact,modes,viewport:[width,height],samples,scenes,machine}));return;
  }
  mkdirSync(dest,{recursive:true});
  if(side!=='compare'){
    assert.equal(sha(),exact[side],'Run only against the exact paired commits');
    assert.ok(width>=320 && height>=180 && Number.isSafeInteger(samples) && samples>=4);
  }
  const lock=side==='compare'?null:require(root+'/tools/gpu-lock.cjs').acquireGpuLock('Astra #254 '+side+' same-camera atlas A/B');
  let browser;
  try{
    browser=await launchBrowser(side==='compare'?{args:['--disable-gpu']}:{ });
    if(side==='compare'){await compare(browser);return;}
    const data={sha:sha(),browser:browser.version(),machine,config:{seed:captureSeed,width,height,modes,samples},runs:[]};
    for(const mode of modes)for(const scene of scenes){
      data.runs.push(await work(browser,mode,scene));
      writeFileSync(file(side+'-summary.json'),JSON.stringify(data,null,2)+'\n');
    }
  }finally{
    if(browser)await browser.close();
    lock?.release();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
