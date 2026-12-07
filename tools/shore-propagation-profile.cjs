// Compare two independently built, offline release files. The reference must
// come from the unmodified main revision; disabling a uniform would keep the
// new shader/CPU overhead in the reference. Run with exclusive GPU access.
// node tools/shore-propagation-profile.cjs --baseline=/path/to/main.html --quick
// Omitting --quick runs 3 alternating A/B rounds of 600 frames per build.
// --visuals creates a separate, fixed-clock clip outside the timing window.
'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright-core');

function configure(kind){
  RenderResolution.automatic=false;RenderResolution.eco=false;RT.quality=1;resize();
  Weather.cur.swell=2.8;Weather.cur.wind=5.5;Weather.cur.chop=.55;
  Weather.hour=16.25;Weather.hourTgt=null;Weather.paused=true;
  Weather.update=()=>{};Sky.update(Weather.cur,Weather.hour);
  Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
  const site=Islands.landmarks.find(i=>i.kind===(kind==='offshore'?'arch':kind));
  const absX=site.x+(kind==='offshore'?3200:0),absZ=site.z;
  const x=Globe.dx(absX-Waves.originX),z=absZ-Waves.originZ;
  // Place the boat in navigable water close enough for its own hull to sample
  // the survey. Use the established soundings available in both builds.
  let berth=null;
  for(let i=-17;i<=17;i++)for(let j=-17;j<=17;j++){
    const u=i*site.R/16,v=j*site.R/16,depth=-Islands.heightAt(x+u,z+v);
    if(depth<3.5 || kind!=='offshore' && depth>18)continue;
    const score=(u-.71*site.R)**2+(v+.21*site.R)**2;
    if(!berth||score<berth.score)berth={u,v,depth,score};
  }
  if(!berth)throw Error('No wet point for the boat');
  Boat.x=x+berth.u;Boat.z=z+berth.v;Boat.u=Boat.v=Boat.area=0;
  Cam.mode=3;Cam.frameX=Cam.frameY=Cam.minFrameAspect=0;
  const camera=Cam.update;
  Cam.update=function(...args){
    const cx=Globe.dx(absX-Waves.originX),cz=absZ-Waves.originZ;
    this.dbgPos=[cx+.99*site.R,kind==='arch'?13:20,cz+.83*site.R];
    this.dbgTgt=[cx+.10*site.R,kind==='arch'?1:7,cz-.13*site.R];this.dbgFov=52;
    return camera.apply(this,args);
  };
  Cam.update(0);GAME.warm(1.1);GAME.render();
  const ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {kind,berth,absoluteEye:[Cam.pos[0]+Waves.originX,Cam.pos[1],Cam.pos[2]+Waves.originZ],
    target:[RT.w,RT.h],mirror:[RT.mirrorW,RT.mirrorH],multisampling:RT.ms?RT.supportedSamples:0,
    site:{x:absX,z:absZ,radius:site.R},exposure:Sky.expo,weather:{hour:Weather.hour,wind:Weather.cur.wind,swell:Weather.cur.swell},
    format:COLOR_FORMAT_NAME,device:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)};
}

async function measure({frames,warmSeconds}){
  const raf=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const deadline=performance.now()+warmSeconds*1000;
  while(performance.now()<deadline){GAME.render();await raf();}
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if(!ext||!gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT))throw Error('A hardware GPU timer is required');
  const profiler=new RenderPassProfiler(gl,ext,['ocean','gameRender']);
  const rafMs=[],submission=[],simulation=[];
  const originalRender=render,originalStep=advanceFrame;
  const state={last:null};
  // Browser rAF schedules the real production frame. Advancing one fixed
  // input step per rendered frame keeps matching A/B weather, exposure and wave
  // phase even if one build misses a refresh.
  advanceFrame=function(){const start=performance.now();originalStep(1/60);simulation.push(performance.now()-start);};
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{running=false;reject(Error('Timed out waiting for release frames'));},Math.max(45000,frames*650));
    render=function(...args){
      try{
        const query=profiler.frame(performance.now(),true),whole=query?.selected==='gameRender',start=performance.now();
        if(whole)query.begin('gameRender');
        try{originalRender(args[0],whole?null:query);}finally{if(whole)query.end();}
        submission.push(performance.now()-start);
        if(state.last!==null)rafMs.push(last-state.last);
        state.last=last;
        if(submission.length===frames){running=false;clearTimeout(timer);resolve();}
      }catch(error){running=false;clearTimeout(timer);reject(error);throw error;}
    };
    running=true;resetVoyageClock();requestAnimationFrame(frame);
  }).finally(()=>{running=false;render=originalRender;advanceFrame=originalStep;});
  const timeout=performance.now()+3000;
  while(profiler.pending.length&&performance.now()<timeout){await raf();profiler.poll();}
  profiler.discardPending();
  return {rafMs,submission,simulation,gpu:profiler.samples,disjoint:profiler.disjoint,dropped:profiler.dropped,
    error:gl.getError(),hidden:document.hidden,sim:S.simT};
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
    await page.waitForFunction(()=>window.GAME || document.documentElement.dataset.boot==='error',null,{timeout:90000});
    assert.ok(await page.evaluate(()=>!!window.GAME),await page.locator('#err').textContent());
    if(variant==='candidate')await page.waitForFunction(()=>ShorePropagation.sites.length===2&&ShorePropagation.sites.every(s=>s.ready),null,{timeout:60000});
    const details=await page.evaluate(configure,site);
    await page.waitForFunction(()=>{GAME.render();return coastMaterials.ready&&!pendingCoastalTiles.size&&!pendingGroves.size;},null,{timeout:45000,polling:120});
    assert.deepEqual(details.target,[1280,720]);assert.deepEqual(errors,[]);
    return {page,errors,details};
  }catch(e){await page.close();throw e;}
}

async function captureMotion(page,dir,label){
  const n=48,fps=12;
  for(let i=0;i<n;i++){
    const data=await page.evaluate(({label,i,fps})=>{
      // Advance only the wave clock. The image records moving geometry against
      // stationary rock and lighting, without moving the camera or inventing foam.
      S.simT=S.t=19.3+i/fps;Waves.update(S.simT);GAME.render();
      const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
      const ctx=copy.getContext('2d');ctx.drawImage(canvas,0,0);ctx.fillStyle='rgba(0,0,0,.65)';ctx.fillRect(16,16,242,42);
      ctx.fillStyle='white';ctx.font='20px sans-serif';ctx.fillText(label+'  '+(i/fps).toFixed(2)+' s',27,44);
      return copy.toDataURL('image/jpeg',.96).split(',')[1];
    },{label,i,fps});
    await fs.writeFile(path.join(dir,String(i).padStart(3,'0')+'.jpg'),Buffer.from(data,'base64'));
  }
}

async function main(){
  const opts={baseline:'',candidate:path.join(__dirname,'..','lone_sail_v2.html'),site:'arch',
    output:path.join(__dirname,'..','output','nearshore'),quick:false,visuals:false,'visuals-only':false};
  for(const arg of process.argv.slice(2)){
    const key=arg.slice(2).split('=')[0],value=arg.slice(key.length+3);
    if(!arg.startsWith('--')||!Object.hasOwn(opts,key))throw Error('Unknown option '+arg);
    opts[key]=typeof opts[key]==='boolean'?true:value;
  }
  if(!opts.baseline || !['arch','needles','offshore'].includes(opts.site))throw Error('Provide --baseline=MAIN.html and --site=arch|needles|offshore');
  const output=path.resolve(opts.output);await fs.mkdir(output,{recursive:true});
  const files={main:opts.baseline,candidate:opts.candidate},hashes={};
  for(const [label,file] of Object.entries(files))hashes[label]=createHash('sha256').update(await fs.readFile(file)).digest('hex');
  assert.notEqual(hashes.main,hashes.candidate,'A/B requires two different builds');
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal','--enable-webgl-draft-extensions']:['--enable-webgl-draft-extensions']});
  const rounds=opts.quick?1:3,spec={frames:opts.quick?64:600,warmSeconds:opts.quick?2:30},runs=[];
  const report={site:opts.site,hashes,spec,rounds,browser:browser.version(),runs};
  const save=()=>fs.writeFile(path.join(output,opts.site+'-profile.json'),JSON.stringify(report,null,2)+'\n');
  try{
    if(!opts['visuals-only'])for(let round=0;round<rounds;round++){
      for(const variant of round%2?['candidate','main']:['main','candidate']){
        const {page,errors,details}=await openGame(browser,files[variant],variant,opts.site);
        try{
          const data=await page.evaluate(measure,spec);
          assert.equal(data.error,0);assert.equal(data.hidden,false);assert.deepEqual(errors,[]);
          for(const pass of ['ocean','gameRender'])assert.ok(data.gpu[pass]?.length,'Missing '+pass+' timer');
          const ms={raf:distribution(data.rafMs),renderCpu:distribution(data.submission),simulationCpu:distribution(data.simulation),
            oceanGpu:distribution(data.gpu.ocean),frameGpu:distribution(data.gpu.gameRender)};
          runs.push({round:round+1,variant,details,ms,disjoint:data.disjoint,dropped:data.dropped,sim:data.sim});
          console.log(variant,'round',round+1,JSON.stringify(ms));await save();
        }finally{await page.close();}
      }
    }
    if(opts.visuals || opts['visuals-only']){
      const dir=await fs.mkdtemp(path.join(output,'.motion-'));
      try{
        for(const variant of ['main','candidate']){
          const framesDir=path.join(dir,variant);await fs.mkdir(framesDir);
          const {page,errors}=await openGame(browser,files[variant],variant,opts.site);
          try{await captureMotion(page,framesDir,variant==='main'?'主线':'近岸传播');assert.deepEqual(errors,[]);}
          finally{await page.close();}
        }
        const inputs=['main','candidate'].flatMap(name=>['-framerate','12','-i',path.join(dir,name,'%03d.jpg')]);
        execFileSync('ffmpeg',['-v','error','-y',...inputs,'-filter_complex','hstack','-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(output,opts.site+'-motion.mp4')]);
        execFileSync('ffmpeg',['-v','error','-y','-i',path.join(dir,'main','024.jpg'),'-i',path.join(dir,'candidate','024.jpg'),
          '-filter_complex','hstack','-frames:v','1',path.join(output,opts.site+'-comparison.png')]);
      }finally{await fs.rm(dir,{recursive:true,force:true});}
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
