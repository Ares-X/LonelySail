// Compare two independently built, offline release files. The reference must
// come from the unmodified main revision; disabling a uniform would keep the
// new shader/CPU overhead in the reference. Run with exclusive GPU access.
// node tools/shore-propagation-profile.cjs --baseline=/path/to/main.html --quick
// Omitting --quick runs 3 alternating A/B rounds of 600 frames per build.
// --visuals captures a separate fixed-camera clip, advancing real boat physics.
// --ocean-only alternates both release shaders in one fenced WebGL context.
'use strict';
const {reviewArtifact} = require('./review-artifact.cjs');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');

function configure(kind){
  sailQA.RenderResolution.automatic=false;sailQA.RenderResolution.eco=false;sailQA.RT.quality=1;sailQA.resize();
  sailQA.Weather.cur.swell=2.8;sailQA.Weather.cur.wind=5.5;sailQA.Weather.cur.chop=.55;
  sailQA.Weather.hour=16.25;sailQA.Weather.hourTgt=null;sailQA.Weather.paused=true;
  sailQA.Weather.update=()=>{};sailQA.Sky.update(sailQA.Weather.cur,sailQA.Weather.hour);
  sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
  const site=sailQA.Islands.landmarks.find(i=>i.kind===(kind==='offshore'?'arch':kind));
  const absX=site.x+(kind==='offshore'?3200:0),absZ=site.z;
  const x=sailQA.Globe.dx(absX-sailQA.Waves.originX),z=absZ-sailQA.Waves.originZ;
  // Place the boat in navigable water close enough for its own hull to sample
  // the survey. Use the established soundings available in both builds.
  let berth=null;
  for(let i=-17;i<=17;i++)for(let j=-17;j<=17;j++){
    const u=i*site.R/16,v=j*site.R/16,depth=-sailQA.Islands.heightAt(x+u,z+v);
    if(depth<3.5 || kind!=='offshore' && depth>18)continue;
    const score=(u-.71*site.R)**2+(v+.21*site.R)**2;
    if(!berth||score<berth.score)berth={u,v,depth,score};
  }
  if(!berth)throw Error('No wet point for the boat');
  sailQA.Boat.x=x+berth.u;sailQA.Boat.z=z+berth.v;sailQA.Boat.u=sailQA.Boat.v=sailQA.Boat.area=0;
  sailQA.Cam.mode=3;sailQA.Cam.frameX=sailQA.Cam.frameY=sailQA.Cam.minFrameAspect=0;
  const camera=sailQA.Cam.update;
  sailQA.Cam.update=function(...args){
    const cx=sailQA.Globe.dx(absX-sailQA.Waves.originX),cz=absZ-sailQA.Waves.originZ;
    // Look along the wet eastern flank of the needles. Its centre is dry rock.
    const needles=kind==='needles';
    this.dbgPos=[cx+(needles?1.20:.99)*site.R,needles?10:13,cz+(needles?1.10:.83)*site.R];
    this.dbgTgt=[cx+(needles?.69:.10)*site.R,needles?-.3:1,cz+(needles?.61:-.13)*site.R];this.dbgFov=52;
    return camera.apply(this,args);
  };
  sailQA.Cam.update(0);sailQA.warm(1.1);sailQA.render();
  const ext=sailQA.gl.getExtension('WEBGL_debug_renderer_info');
  return {kind,berth,absoluteEye:[sailQA.Cam.pos[0]+sailQA.Waves.originX,sailQA.Cam.pos[1],sailQA.Cam.pos[2]+sailQA.Waves.originZ],
    target:[sailQA.RT.w,sailQA.RT.h],mirror:[sailQA.RT.mirrorW,sailQA.RT.mirrorH],multisampling:sailQA.RT.ms?sailQA.RT.supportedSamples:0,
    site:{x:absX,z:absZ,radius:site.R},exposure:sailQA.Sky.expo,weather:{hour:sailQA.Weather.hour,wind:sailQA.Weather.cur.wind,swell:sailQA.Weather.cur.swell},
    format:sailQA.COLOR_FORMAT_NAME,device:ext&&sailQA.gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
}

async function measure({frames,warmSeconds}){
  const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const deadline=performance.now()+warmSeconds*1000;
  while(performance.now()<deadline){sailQA.render();await raf();}
  const ext=sailQA.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if(!ext||!sailQA.gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT))throw Error('A hardware GPU timer is required');
  const profiler=new sailQA.RenderPassProfiler(sailQA.gl,ext,['ocean','gameRender']);
  const rafMs=[],submission=[],simulation=[];
  const originalRender=sailQA.render,originalStep=sailQA.advanceFrame;
  const state={last:null};
  // Browser rAF schedules the real production frame. Advancing one fixed
  // input step per rendered frame keeps matching A/B weather, exposure and wave
  // phase even if one build misses a refresh.
  sailQA.advanceFrame=function(){const start=performance.now();originalStep(1/60);simulation.push(performance.now()-start);};
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{sailQA.running=false;reject(Error('Timed out waiting for release frames'));},Math.max(45000,frames*650));
    sailQA.render=function(...args){
      try{
        const query=profiler.frame(performance.now(),true),whole=query?.selected==='gameRender',start=performance.now();
        if(whole)query.begin('gameRender');
        try{originalRender(args[0],whole?null:query);}finally{if(whole)query.end();}
        submission.push(performance.now()-start);
        if(state.last!==null)rafMs.push(sailQA.last-state.last);
        state.last=sailQA.last;
        if(submission.length===frames){sailQA.running=false;clearTimeout(timer);resolve();}
      }catch(error){sailQA.running=false;clearTimeout(timer);reject(error);throw error;}
    };
    sailQA.running=true;sailQA.resetVoyageClock();requestAnimationFrame(sailQA.frame);
  }).finally(()=>{sailQA.running=false;sailQA.render=originalRender;sailQA.advanceFrame=originalStep;});
  const timeout=performance.now()+3000;
  while(profiler.pending.length&&performance.now()<timeout){await raf();profiler.poll();}
  profiler.discardPending();
  return {rafMs,submission,simulation,gpu:profiler.samples,disjoint:profiler.disjoint,dropped:profiler.dropped,
    error:sailQA.gl.getError(),hidden:document.hidden,sim:sailQA.S.simT};
}

function distribution(data){
  const values=data.slice().sort((a,b)=>a-b);
  const q=f=>values[Math.ceil(f*values.length)-1];
  return {n:values.length,p50:q(.5),p95:q(.95),p99:q(.99)};
}

async function openGame(browser,file,variant,site){
  const url=pathToFileURL(path.resolve(file));
  url.search='test&seed=110&scene='+(site==='needles'?'07':'06');
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,offline:true});
  try{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url.href);
    await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error',null,{timeout:90000});
    assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').textContent());
    if(variant==='candidate')await page.waitForFunction(()=>sailQA.ShorePropagation.sites.length===2&&sailQA.ShorePropagation.sites.every(s=>s.ready),null,{timeout:60000});
    const details=await page.evaluate(configure,site);
    await page.waitForFunction(()=>{sailQA.render();return sailQA.coastMaterials.ready&&!sailQA.pendingCoastalTiles.size&&!sailQA.pendingScenery.size&&!sailQA.pendingGroves.size;},null,{timeout:45000,polling:120});
    assert.deepEqual(details.target,[1280,720]);assert.deepEqual(errors,[]);
    return {page,errors,details};
  }catch(e){await page.close();throw e;}
}

async function captureMotion(page,dir,label){
  const n=48,fps=12;
  const start=await page.evaluate(()=>{
    // Bring the full sailboat, displaced sea and particles to the same starting
    // instant before the first captured frame. The camera and weather stay fixed.
    const ticks=Math.max(0,Math.round((19.3-sailQA.S.simT)*60));
    for(let i=0;i<ticks;i++)sailQA.step(1/60);
    return {time:sailQA.S.simT,boat:[sailQA.Boat.x+sailQA.Waves.originX,sailQA.Boat.y,sailQA.Boat.z+sailQA.Waves.originZ],eye:[...sailQA.Cam.pos],exposure:sailQA.Sky.expo};
  });
  for(let i=0;i<n;i++){
    const data=await page.evaluate(({label,i,fps})=>{
      if(i)for(let tick=0;tick<60/fps;tick++)sailQA.step(1/60);
      sailQA.render();
      const copy=document.createElement('canvas');copy.width=sailQA.canvas.width;copy.height=sailQA.canvas.height;
      const ctx=copy.getContext('2d');ctx.drawImage(sailQA.canvas,0,0);ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(16,16,242,42);
      ctx.fillStyle='white';ctx.font='20px sans-serif';ctx.fillText(label+'  '+(i/fps).toFixed(2)+' s',27,44);
      return copy.toDataURL('image/jpeg',.96).split(',')[1];
    },{label,i,fps});
    await fs.writeFile(path.join(dir,String(i).padStart(3,'0')+'.jpg'),Buffer.from(data,'base64'));
  }
  const end=await page.evaluate(()=>({time:sailQA.S.simT,boat:[sailQA.Boat.x+sailQA.Waves.originX,sailQA.Boat.y,sailQA.Boat.z+sailQA.Waves.originZ],eye:[...sailQA.Cam.pos],exposure:sailQA.Sky.expo}));
  assert.ok(Math.abs(end.time-start.time-(n-1)/fps)<1e-6,'Voyage clock must advance throughout the recording');
  assert.deepEqual(end.eye,start.eye);
  return {start,end};
}

async function isolatedOcean({vs,fs}){
  const candidate=sailQA.PR.ocean,main=sailQA.sceneProgram(vs,fs,'frozen main ocean calibration');
  const ext=sailQA.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const bits=ext&&sailQA.gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT);
  if(!bits)throw Error('A hardware GPU timer is required');
  // Both programs consume the same already-populated uniform buffers and
  // startup foam phases, including the live fish school and wind patch UBOs.
  for(let i=0;i<sailQA.gl.getProgramParameter(main.p,sailQA.gl.ACTIVE_UNIFORM_BLOCKS);i++){
    const name=sailQA.gl.getActiveUniformBlockName(main.p,i),index=sailQA.gl.getUniformBlockIndex(candidate.p,name);
    if(index===sailQA.gl.INVALID_INDEX)throw Error('Missing production block '+name);
    sailQA.gl.uniformBlockBinding(main.p,i,sailQA.gl.getActiveUniformBlockParameter(candidate.p,index,sailQA.gl.UNIFORM_BLOCK_BINDING));
  }
  const foam=new Float32Array(sailQA.NW*4);
  for(let i=0;i<sailQA.NW;i++)foam.set(sailQA.gl.getUniform(candidate.p,sailQA.gl.getUniformLocation(candidate.p,'uFoamLag['+i+']')),4*i);
  sailQA.gl.useProgram(main.p);sailQA.gl.uniform4fv(main.u.uFoamLag,foam);
  const pause=()=>new Promise(resolve=>setTimeout(resolve,2));
  async function drain(){
    const sync=sailQA.gl.fenceSync(sailQA.gl.SYNC_GPU_COMMANDS_COMPLETE,0),deadline=performance.now()+5000;
    sailQA.gl.flush();
    try{
      for(;;){
        const state=sailQA.gl.clientWaitSync(sync,0,0);
        if(state===sailQA.gl.CONDITION_SATISFIED||state===sailQA.gl.ALREADY_SIGNALED)return;
        if(state===sailQA.gl.WAIT_FAILED||performance.now()>deadline)throw Error('Ocean calibration fence failed');
        await pause();
      }
    }finally{sailQA.gl.deleteSync(sync);}
  }
  const draw=sailQA.oceanMesh.draw,stop={},blocks=[[],[],[]];
  const targets={},disjoint=()=>sailQA.gl.getParameter(ext.GPU_DISJOINT_EXT);
  async function sample(program,name,time){
    sailQA.PR.ocean=program;sailQA.S.t=sailQA.S.simT=time;sailQA.Waves.update(time);
    let center=null;
    // Stop immediately before the indexed ocean mesh. The game has prepared
    // the real colour/depth attachments, resolved the island depth prepass,
    // and bound every production sampler, uniform and vertex resource.
    sailQA.oceanMesh.draw=(...args)=>{center=args;throw stop;};
    try{sailQA.render();}catch(error){if(error!==stop)throw error;}
    finally{sailQA.oceanMesh.draw=draw;}
    if(!center)throw Error('Frame did not reach the ocean');
    if(!targets[name]){
      const fbo=sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING);
      const viewport=Array.from(sailQA.gl.getParameter(sailQA.gl.VIEWPORT));
      if(fbo!==(sailQA.RT.ms||sailQA.RT.sceneFBO)||sailQA.gl.getParameter(sailQA.gl.CURRENT_PROGRAM)!==program.p||
        !sailQA.gl.isEnabled(sailQA.gl.DEPTH_TEST)||!sailQA.gl.getParameter(sailQA.gl.DEPTH_WRITEMASK)||sailQA.gl.getParameter(sailQA.gl.DEPTH_FUNC)!==sailQA.gl.LEQUAL||
        viewport[2]!==1280||viewport[3]!==720)throw Error('Unexpected ocean pass state');
      targets[name]={viewport,depth:'LEQUAL, write enabled',samples:sailQA.RT.ms?sailQA.RT.supportedSamples:0,center,texFormat:sailQA.COLOR_FORMAT_NAME};
    }
    await drain();
    if(disjoint())throw Error('GPU disjoint before ocean interval');
    const query=sailQA.gl.createQuery();
    try{
      sailQA.gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      try{draw.apply(sailQA.oceanMesh,center);}finally{sailQA.gl.endQuery(ext.TIME_ELAPSED_EXT);}
      await drain();
      const deadline=performance.now()+5000;
      while(!sailQA.gl.getQueryParameter(query,sailQA.gl.QUERY_RESULT_AVAILABLE)){
        if(performance.now()>deadline)throw Error('Ocean query did not resolve');await pause();
      }
      if(disjoint())throw Error('GPU disjoint during ocean interval');
      const ns=sailQA.gl.getQueryParameter(query,sailQA.gl.QUERY_RESULT);
      if(!Number.isFinite(ns)||ns<=0)throw Error('Invalid ocean query '+ns);
      return ns/1e6;
    }finally{sailQA.gl.deleteQuery(query);}
  }
  try{
    for(let i=0;i<5;i++){await sample(main,'main',19.3);await sample(candidate,'candidate',19.3);}
    for(let group=0;group<blocks.length;group++)for(let i=0;i<54;i++){
      const order=(group+i)%2?['candidate','main']:['main','candidate'],time=19.3+(group*54+i)/16,row={time,first:order[0]};
      for(const name of order)row[name]=await sample(name==='main'?main:candidate,name,time);
      blocks[group].push(row);
    }
    const error=sailQA.gl.getError();
    if(error)throw Error('Ocean probe left WebGL error '+error);
  }finally{
    sailQA.PR.ocean=candidate;sailQA.oceanMesh.draw=draw;sailQA.gl.deleteProgram(main.p);sailQA.render();
  }
  const times=[...new Set(blocks.flat().flatMap(r=>[r.main,r.candidate]).map(ms=>Math.round(ms*1e6)))].sort((a,b)=>a-b);
  const smallestObservedDeltaNs=Math.min(...times.slice(1).map((v,i)=>v-times[i]));
  return {blocks,targets,timer:{counterBits:bits,returnedUnit:'ns',smallestObservedDeltaNs}};
}

function pairedOceanStatistics(blocks){
  const differences=rows=>{
    const main=distribution(rows.map(r=>r.main)),candidate=distribution(rows.map(r=>r.candidate));
    return {main,candidate,differenceOfP50:candidate.p50-main.p50,differenceOfP95:candidate.p95-main.p95,
      pairedDifference:distribution(rows.map(r=>r.candidate-r.main))};
  };
  // Resample consecutive pairs within each thermal/time block. Drawing the
  // main and candidate value independently would erase the pairing.
  let seed=110;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  const intervals={differenceOfP95:[],medianPairDifference:[]};
  for(let iteration=0;iteration<2000;iteration++){
    const rows=[];
    for(const block of blocks){
      for(let n=0;n<block.length;n+=6){
        const start=Math.floor(random()*block.length);
        for(let j=0;j<Math.min(6,block.length-n);j++)rows.push(block[(start+j)%block.length]);
      }
    }
    const stats=differences(rows);
    intervals.differenceOfP95.push(stats.differenceOfP95);
    intervals.medianPairDifference.push(stats.pairedDifference.p50);
  }
  for(const [name,values] of Object.entries(intervals)){
    values.sort((a,b)=>a-b);intervals[name]=[values[49],values[1949]];
  }
  return {all:differences(blocks.flat()),byBlock:blocks.map(differences),pairedBlockBootstrap95:intervals,
    bootstrap:{resamples:2000,consecutivePairs:6,seed:110}};
}

async function main(){
  const opts={baseline:'',candidate:'',site:'arch',
    output:path.join(__dirname,'..','output','nearshore'),quick:false,visuals:false,'visuals-only':false,'offshore-parity':false,'ocean-only':false};
  for(const arg of process.argv.slice(2)){
    const key=arg.slice(2).split('=')[0],value=arg.slice(key.length+3);
    if(!arg.startsWith('--')||!Object.hasOwn(opts,key))throw Error('Unknown option '+arg);
    opts[key]=typeof opts[key]==='boolean'?true:value;
  }
  if(!opts.baseline || !['arch','needles','offshore'].includes(opts.site) && !(opts['visuals-only'] && opts.site==='both'))throw Error('Provide --baseline=MAIN.html and --site=arch|needles|offshore');
  const files={}, hashes={};
  for(const [label,input] of Object.entries({main:opts.baseline,candidate:opts.candidate})){
    const {source,sample}=reviewArtifact(input);
    files[label]=sample;
    hashes[label]=createHash('sha256').update(await fs.readFile(sample)).digest('hex');
    if(source!==sample)hashes[label+'Source']=createHash('sha256').update(await fs.readFile(source)).digest('hex');
  }
  assert.notEqual(hashes.main,hashes.candidate,'A/B requires two different builds');
  const output=path.resolve(opts.output);await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal','--enable-webgl-draft-extensions']:['--enable-webgl-draft-extensions']});
  const rounds=opts.quick?1:3,spec={frames:opts.quick?64:600,warmSeconds:opts.quick?2:30},runs=[];
  const report={site:opts.site,hashes,spec,rounds,browser:browser.version(),runs,startedAt:new Date().toISOString(),
    host:{platform:os.platform(),kernel:os.release(),cpu:os.cpus()[0]?.model,temperatureSampled:false},
    timing:'Browser-scheduled game frames, deterministic input steps; sparse disjoint queries alternate ocean and whole render. ANGLE Metal measures command-buffer intervals.'};
  const save=()=>fs.writeFile(path.join(output,opts.site+'-profile.json'),JSON.stringify(report,null,2)+'\n');
  try{
    if(opts['ocean-only']){
      const reference=await openGame(browser,files.main,'main',opts.site);let sources;
      try{sources=await reference.page.evaluate(()=>({vs:sailQA.VS_OCEAN,fs:sailQA.FS_OCEAN}));}finally{await reference.page.close();}
      const {page,details,errors}=await openGame(browser,files.candidate,'candidate',opts.site);
      try{
        const sample=await page.evaluate(isolatedOcean,sources);assert.deepEqual(errors,[]);
        const stats=pairedOceanStatistics(sample.blocks);
        const outputFile=path.join(output,opts.site+'-fenced-ocean.json');
        await fs.writeFile(outputFile,JSON.stringify({site:opts.site,hashes,details,stats,...sample,
          startedAt:report.startedAt,finishedAt:new Date().toISOString(),
          scope:'Elapsed query around the production indexed ocean draw between drained fences. Both release programs use one context and the same framebuffer and prepass. Costs outside the ocean mesh are excluded.'},null,2)+'\n');
        console.log('Fenced ocean',JSON.stringify(stats));
      }finally{await page.close();}
      return;
    }
    if(opts['offshore-parity']){
      const images=[],scene={};
      for(const variant of ['main','candidate']){
        const {page,details,errors}=await openGame(browser,files[variant],variant,'offshore');
        try{
          const encoded=await page.evaluate(async()=>{
            sailQA.S.simT=sailQA.S.t=21.3;sailQA.Waves.update(sailQA.S.simT);
            // Resolve the scene's delayed reflection/occlusion history at the
            // chosen time before comparing the final presentation buffer.
            for(let i=0;i<8;i++){sailQA.render();await new Promise(resolve=>requestAnimationFrame(resolve));}
            sailQA.render();
            const bytes=new Uint8Array(sailQA.RT.w*sailQA.RT.h*4);
            sailQA.gl.readPixels(0,0,sailQA.RT.w,sailQA.RT.h,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,bytes);
            if(sailQA.gl.getError())throw Error('Could not read final offshore frame');
            let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
            return btoa(binary);
          });
          scene[variant]=details;images.push(Buffer.from(encoded,'base64'));assert.deepEqual(errors,[]);
        }finally{await page.close();}
      }
      const [a,b]=images;let changed=0,aboveOne=0,max=0,total=0;
      for(let i=0;i<a.length;i+=4){
        let pixel=0;
        for(let c=0;c<3;c++){const d=Math.abs(a[i+c]-b[i+c]);pixel=Math.max(pixel,d);total+=d;}
        max=Math.max(max,pixel);if(pixel)changed++;if(pixel>1)aboveOne++;
      }
      const differences={pixels:a.length/4,changed,aboveOne,max,meanAbsoluteChannelError:total/(3*a.length/4)};
      console.log('Offshore pixel comparison',JSON.stringify(differences));
      await fs.writeFile(path.join(output,'offshore-parity.json'),JSON.stringify({hashes,scene,differences},null,2)+'\n');
      return;
    }
    if(!opts['visuals-only'])for(let round=0;round<rounds;round++){
      for(const variant of round%2?['candidate','main']:['main','candidate']){
        const {page,errors,details}=await openGame(browser,files[variant],variant,opts.site);
        const startedAt=new Date().toISOString();
        try{
          const data=await page.evaluate(measure,spec);
          assert.equal(data.error,0);assert.equal(data.hidden,false);assert.deepEqual(errors,[]);
          for(const pass of ['ocean','gameRender'])assert.ok(data.gpu[pass]?.length,'Missing '+pass+' timer');
          const ms={raf:distribution(data.rafMs),renderCpu:distribution(data.submission),simulationCpu:distribution(data.simulation),
            oceanGpu:distribution(data.gpu.ocean),frameGpu:distribution(data.gpu.gameRender)};
          runs.push({round:round+1,variant,details,ms,startedAt,finishedAt:new Date().toISOString(),disjoint:data.disjoint,dropped:data.dropped,sim:data.sim});
          console.log(variant,'round',round+1,JSON.stringify(ms));await save();
        }finally{await page.close();}
      }
    }
    if(runs.length){
      report.finishedAt=new Date().toISOString();
      const reference=runs.filter(row=>row.variant==='main'),candidate=runs.filter(row=>row.variant==='candidate');
      report.paired=reference.map((base,index)=>{
        const ms=candidate[index].ms,delta={};
        for(const metric of Object.keys(ms)){
          delta[metric]={};
          for(const q of ['p50','p95','p99'])delta[metric][q]=ms[metric][q]-base.ms[metric][q];
        }
        return {round:base.round,deltaMs:delta};
      });
      await save();
    }
    if(opts.visuals || opts['visuals-only'])for(const captureSite of opts.site==='both'?['needles','arch']:[opts.site]){
      const dir=await fs.mkdtemp(path.join(output,'.motion-'));
      const camera={};
      try{
        for(const variant of ['main','candidate']){
          const framesDir=path.join(dir,variant);await fs.mkdir(framesDir);
          const {page,errors,details}=await openGame(browser,files[variant],variant,captureSite);
          camera[variant]=details;
          try{camera[variant].capture=await captureMotion(page,framesDir,variant==='main'?'主线':'近岸传播');assert.deepEqual(errors,[]);}
          finally{await page.close();}
        }
        assert.ok(Math.abs(camera.main.capture.start.time-camera.candidate.capture.start.time)<1e-6);
        assert.equal(camera.main.capture.start.exposure,camera.candidate.capture.start.exposure);
        const inputs=['main','candidate'].flatMap(name=>['-framerate','12','-i',path.join(dir,name,'%03d.jpg')]);
        execFileSync('ffmpeg',['-v','error','-y',...inputs,'-filter_complex','hstack','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(output,captureSite+'-motion.mp4')]);
        execFileSync('ffmpeg',['-v','error','-y','-i',path.join(dir,'main','024.jpg'),'-i',path.join(dir,'candidate','024.jpg'),
          '-filter_complex','hstack','-frames:v','1',path.join(output,captureSite+'-comparison.png')]);
        await fs.writeFile(path.join(output,captureSite+'-motion.json'),JSON.stringify({site:captureSite,hashes,camera,fps:12,frames:48,
          simulationStep:1/60,description:'A fixed camera views the real sailing simulation. Both builds use the same preset, seed, lighting, exposure and five physics steps between captured frames.'},null,2)+'\n');
      }finally{await fs.rm(dir,{recursive:true,force:true});}
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
