// Shared scenario setup for the timed game and separately recorded visual evidence.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {order} = require('./shore-hand.cjs');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const captureSeed = 9848;
const scenarios = {
  harbour: {query:'nostart'},
  'home-landing': {query:'nostart',action:'home-landing',focused:true},
  'golden-harbour': {query:'practice&nostart',action:'home-landing',focused:true},
  calm: {query:'practice&scene=02'},
  storm: {query:'practice&scene=04'},
  // Dense fog; as "fog-night" (tools/webgpu/ab.cjs) the lantern is lit, which is what the fog's lamplight costs.
  fog: {query:'practice&scene=05'},
  // The storm course at 23:00: the heaviest frame the render work is judged on.
  'storm-night': {query:'practice&scene=04',action:'night',focused:true},
  'glass-lagoon': {query:'practice&scene=glass-lagoon'},
  glacier: {query:'practice&scene=glacier-approach'},
  fishing: {query:'practice&scene=fishing-ledge', action:'fishing'},
  'pine-approach': {query:'practice&scene=08',pine:'sailing'},
  'pine-camp': {query:'practice&scene=08',pine:'ashore'},
  myth: {query:'practice&scene=17'},
  prologue: {query:'practice=prologue&scene=rain-lighthouse',focused:true},
  'prologue-arrival': {query:'practice=prologue&scene=rain-lighthouse',action:'rain-arrival',focused:true},
  'black-pearl': {query:'practice&nostart',action:'black-pearl'},
  'turtle-reef': {query:'practice&scene=turtle-reef'},
  'flying-fish': {query:'practice&scene=flying-fish'},
  'star-tide': {query:'practice&scene=star-tide'},
  'lantern-gyre': {query:'practice&scene=lantern-gyre'},
  'devil-reef': {query:'practice&scene=devil-reef'}
};

// Numbered courses are available individually without expanding the default suite.
for(let number=1;number<=20;number++){
  const id=String(number).padStart(2,'0');
  scenarios[id]={query:'practice&scene='+id,focused:true};
}

function seedGame(seed){
  // Older offline builds read Math.random directly. Match the current game's
  // Mulberry32 gameplay stream, including its first draw.
  Math.random=()=>{
    seed=(seed+0x6d2b79f5)|0;
    let value=Math.imul(seed^(seed>>>15),1|seed);
    value=(value+Math.imul(value^(value>>>7),61|value))^value;
    return ((value^(value>>>14))>>>0)/4294967296;
  };
}
// Frame capture runs inside the page: Playwright serializes these for the baseline, and the LAN test lab
// injects their source into the QA game it serves to phones and other computers.
// Capture the actual game callback. No manual rendering, no synthetic clock and no readPixels.
function installFrameCapture(){
  const state=window.__sailPerf={active:false,inFrame:false,hidden:false,frames:[],gpu:[],simMs:0,renderMs:0,steps:0,draws:0,start:0};
  const ready=new MutationObserver(()=>{
    if(document.documentElement?.dataset.boot==='ready'){
      state.readyMs=performance.now();
      ready.disconnect();
    }
  });
  ready.observe(document,{subtree:true,attributes:true,attributeFilter:['data-boot']});
  document.addEventListener('visibilitychange',()=>{
    if(state.active && document.hidden)state.hidden=true;
  });
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>raf(ts=>{
    if(!state.active){cb(ts);return;}
    const start=performance.now();
    state.simMs=state.renderMs=state.steps=state.draws=0;
    state.inFrame=true;
    try{cb(ts);}finally{state.inFrame=false;}
    // Ignore animation callbacks that never simulated or drew a game frame.
    if(cb!==sailQA.frame && !state.steps && !state.draws)return;
    const callback=performance.now()-start;
    state.frames.push({ts:ts-state.start,callback,sim:sailQA.S.simT,clock:sailQA.S.wt,distance:sailQA.S.dist,
      faulted:typeof sailQA.faultStreak!=='undefined' && sailQA.faultStreak>0,
      simMs:state.simMs,renderMs:state.renderMs,steps:state.steps,draws:state.draws,
      width:state.canvas.width,height:state.canvas.height,quality:sailQA.RenderResolution.automatic?'auto:'+sailQA.RenderResolution.level:'manual:'+sailQA.RT.quality});
  });
}
// Time one frame in 45 ms with the device's own timestamps when gpuPasses is set.
function startFrameCapture({gpuPasses}){
  const state=window.__sailPerf,advance=sailQA.advanceFrame,draw=sailQA.render;
  state.canvas=document.getElementById('c');
  // WebGPU reports loss on the device; the WebGL2 fallback has no GPUDevice and loses its context on the canvas.
  if(sailQA.device)sailQA.device.lost.then(info=>{state.deviceLost=info.reason;});
  else state.canvas.addEventListener('webglcontextlost',()=>{state.deviceLost='webgl context lost';});
  // A query queued during warm-up is outside the measured interval.
  sailQA.seaFrameTimer.reset();
  // Time one frame in 45 ms with the device's own timestamps: the whole frame, and the passes by their labels.
  state.profileAvailable=gpuPasses && sailQA.canTimeFrames;
  state.passSamples={};
  state.nextSample=0;
  state.timing=false;
  sailQA.advanceFrame=function(...args){
    if(!state.inFrame)return advance.apply(this,args);
    const start=performance.now();
    try{return advance.apply(this,args);}finally{state.steps++;state.simMs+=performance.now()-start;}
  };
  sailQA.render=function(...args){
    if(!state.inFrame)return draw.apply(this,args);
    const start=performance.now();
    if(state.profileAvailable && !state.timing && !sailQA.RenderResolution.automatic && start>=state.nextSample){
      state.nextSample=start+45;
      state.timing=true;
      sailQA.timeNextFrame().then(({seconds,passes})=>{
        const frame={gameRender:seconds*1000};
        for(const {label,seconds:pass} of passes)frame[label]=(frame[label]??0)+pass*1000;
        for(const [label,ms] of Object.entries(frame))(state.passSamples[label]??=[]).push(ms);
        state.timing=false;
      });
    }
    try{
      const value=draw.apply(this,args);
      state.draws++;
      return value;
    }finally{state.renderMs+=performance.now()-start;}
  };
  const read=sailQA.seaFrameTimer.read;
  sailQA.seaFrameTimer.read=function(...args){
    const value=read.apply(this,args);
    if(state.inFrame&&value!==null&&Number.isFinite(value))state.gpu.push(value*1000);
    return value;
  };
  state.initial={simT:sailQA.S.simT,clock:sailQA.S.wt,hour:sailQA.Weather.hour,weather:{...sailQA.Weather.cur},
    gameplaySeed:sailQA.QS.get('seed'),
    camera:Array.from(sailQA.Cam.pos),ship:sailQA.Boat.ship.id,profile:sailQA.RenderResolution.profile()};
  state.hidden=document.hidden;
  state.start=performance.now();
  state.active=true;
}
function finishFrameCapture(){
  const s=window.__sailPerf;
  s.active=false;
  const wall=performance.now()-s.start;
  return {frames:s.frames,gpu:s.gpu,wall,readyMs:s.readyMs,profileAvailable:s.profileAvailable,
    passSamples:s.passSamples,
    initial:s.initial, deviceLost:s.deviceLost??null, halted:sailQA.runtimeHalted,
    errorText:document.getElementById('err').textContent, hidden:s.hidden,
    final:{clock:sailQA.S.wt,hour:sailQA.Weather.hour,ship:sailQA.Boat.ship.id,camera:Array.from(sailQA.Cam.pos)}};
}
function readRenderer(){
  const info=sailQA.rendererInfo;
  if(!info)return null;
  return {actual:info.actual,revision:info.revision,capabilities:info.capabilities};
}
function gameURL(o,name,testing=false) {
  const url=pathToFileURL(path.resolve(o.file));
  url.search=scenarios[name].query;
  url.searchParams.set('seed',String(captureSeed));
  if(testing)url.searchParams.set('test','');
  return url.href;
}
// Keep the landing in both views as the real simulation advances and rebases.
// Playwright serializes this function for both visual and cadence checks.
function frameHomeLanding(){
  if(sailQA.Cam.update.name!=='updateHomeLanding'){
    const update=sailQA.Cam.update;
    sailQA.Cam.update=function updateHomeLanding(...args){
      update.apply(this,args);
      const port=sailQA.HARBOURS.find(p=>p.id==='home'), work=sailQA.harbourWorks.home;
      const x=sailQA.Globe.dx(port.x-sailQA.Waves.originX)+work.x, z=port.z-sailQA.Waves.originZ+work.z;
      this.pos=[x-7,3.3,z+10.5];
      this.tgt=[x-.5,1.6,z+2.3];
      this.up=[0,1,0];
      this.dir=sailQA.norm3(this.tgt.map((v,i)=>v-this.pos[i]));
      this.fov=52*Math.PI/180;
      this.proj=sailQA.M4.persp(this.fov,sailQA.canvas.width/sailQA.canvas.height,.3,60000);
      this.view=sailQA.M4.lookAt(this.pos,this.tgt,this.up);
      this.vp=sailQA.M4.mul(this.proj,this.view);
      const rotation=this.view.slice();
      rotation[12]=rotation[13]=rotation[14]=0;
      this.invVProt=sailQA.M4.inv(sailQA.M4.mul(this.proj,rotation));
    };
  }
  sailQA.Cam.update(0);
}
async function configurePines(page,station){
  // Both builds start with the charted morning course and an unlocked sound bus.
  await page.keyboard.press('Alt');
  await page.waitForFunction(()=>sailQA.Snd.ctx?.state==='running');
  await page.evaluate(ashore=>{
    const island=sailQA.Islands.landmarks.find(i=>i.kind===sailQA.voyage.site);
    const b={...sailQA.voyagePosition(),x:island.x+sailQA.voyage.dx,z:island.z+sailQA.voyage.dz,
      u:sailQA.voyage.speed??2.4,v:0,heading:-sailQA.voyage.course*Math.PI/180,area:sailQA.voyage.area??1,hour:sailQA.voyage.hour,hourTgt:null};
    if(ashore){
      const water=sailQA.CampShore.camp.landingWater;
      Object.assign(b,{x:water.x,z:water.z-sailQA.Anchorage.bow,heading:0,area:0,u:0});
    }
    sailQA.returnToVoyage(b); sailQA.resetInput(); sailQA.steadyDeparture();
    if(ashore){
      sailQA.Anchorage.drop();
      if(!sailQA.CampShore.land())throw Error('Could not land at the pine anchorage');
      sailQA.CampLife.pitch({u:0,v:0});
    }
  },station==='ashore');
  if(station!=='ashore')return;
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(()=>{
      if(sailQA.QS.has('test'))sailQA.step(.05);
      return sailQA.CampLife.inReach();
    },null,{timeout:15000,polling:35});
  }finally{await page.keyboard.up('w');}
  await page.evaluate(()=>{ sailQA.CampLife.wood.stacked=4; });
  await order(page,'hearth','生火');
  await order(page,'hearth','添柴');
  // The art arrives in wall-clock time, so nothing steps the simulation until it is here: the number of steps
  // taken must not depend on how many polls the download took (a comparison of two builds needs the same frame).
  await page.waitForFunction(()=>{
    if(sailQA.QS.has('test'))sailQA.render();
    return sailQA.harbourRenderer.camp.assetState==='ready';
  });
  await page.evaluate(()=>{
    for(let frames=0;sailQA.CampFirePass.stats.draws<=0;frames++){
      if(frames>600)throw Error('The camp fire never drew');
      if(sailQA.QS.has('test'))sailQA.step(.05);
      sailQA.render();
    }
  });
}

// One additional frame after recording: draw wrappers do not affect timing.
function pineDrawCensus(){
  const calls={}, originals=new Map();
  for(const name of ['draw','drawIndexed']){
    const draw=GPURenderPassEncoder.prototype[name]; originals.set(name,draw);
    GPURenderPassEncoder.prototype[name]=function(...args){calls[name]=(calls[name]||0)+1;return draw.apply(this,args);};
  }
  try{sailQA.render();}finally{for(const [name,draw] of originals)GPURenderPassEncoder.prototype[name]=draw;}
  const camp=sailQA.harbourRenderer.camp;
  return {calls,total:Object.values(calls).reduce((sum,n)=>sum+n,0),
    art:camp?.assetState??null,draws:camp?.drawCounts??null,
    fire:typeof sailQA.CampLife==='undefined'?null:sailQA.CampLife.sample()?.fire.state??null,
    firePass:typeof sailQA.CampFirePass==='undefined'?null:sailQA.CampFirePass.stats,
    audio:typeof sailQA.CampAudio==='undefined'?null:sailQA.CampAudio.stats(),
    coordinates:[sailQA.Weather.absX(),sailQA.Weather.absZ()],weather:sailQA.Weather.cur.rain};
}
async function frameRainArrival() {
  const {HARBOURS, Globe, Waves, voyagePosition, returnToVoyage, step, harbourAt, UI} = sailQA;
  const cape=HARBOURS.find(port=>port.id==='cape');
  const x=Globe.dx(Waves.originX-cape.x), z=Waves.originZ-cape.z, length=Math.hypot(x,z);
  if (!length) throw Error('Prologue approach has no direction');
  const radius=Math.min(24,cape.radius*.65);
  const endX=cape.x+radius*x/length, endZ=cape.z+radius*z/length;
  if (!Globe.clearLeg(Waves.originX,Waves.originZ,endX,endZ)) throw Error('Prologue arrival fixture is outside the charted approach');
  returnToVoyage({...voyagePosition(),x:endX,z:endZ,heading:Math.atan2(-x,-z),u:0,v:0,area:0});
  step(1/30);
  // The real HUD and port checks must acknowledge the staged approach. Do not set rainArrived directly.
  if (harbourAt()?.id!=='cape'||!UI.rainArrived) throw Error('Prologue route did not reach its marked arrival');
}

async function configureScene(page,o,name){
  const config=scenarios[name];
  if(config.action==='home-landing'){
    // Both home salvage returns are reachable in the real game. Include the
    // rack to exercise multiple neighbouring draws in each shared target.
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{
      draft.salvage.landed=3;
      draft.salvage.returned.home=['keepsake','box'];
    }));
    await page.evaluate(frameHomeLanding);
  }
  if(config.action==='black-pearl'){
    await page.keyboard.press('b');
    await page.locator('#fleet-list button[data-ship="black-pearl"]').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='black-pearl' && !document.getElementById('fleet').open);
  }
  if(config.action==='rain-arrival')await page.evaluate(frameRainArrival);
  if(config.action==='night')await page.evaluate(()=>{sailQA.Weather.hour=23;sailQA.Weather.hourTgt=null;});
  if(config.action==='fishing'){
    await page.keyboard.press('f');
    await page.waitForFunction(()=>sailQA.Fishing.phase!=='off');
  }
  if(o.quality)await page.evaluate(applyFixedQuality,{quality:o.quality,renderScale:o.renderScale});
  // A change of tier waits for its pipelines and the device's answer on the new targets, none of which a synchronous
  // frame loop would ever see: let them arrive before the first frame.
  if(o.quality)await page.waitForFunction(()=>{sailQA.resize();return !sailQA.RT.confirming && sailQA.RT.profile===sailQA.RenderResolution.profile();},null,{timeout:60000});
  if(config.pine)await configurePines(page,config.pine);
}

// Render the still at the same simulation tick in a fresh session, then run the
// ordinary frame callback for the video. Recording never shares a timed run.
async function captureVisuals(browser,o,scenario){
  const viewport={width:o.width,height:o.height};
  const context=await browser.newContext({viewport,deviceScaleFactor:o.dpr});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(seedGame,captureSeed);
    await page.goto(gameURL(o,scenario,true),{timeout:120000});
    await page.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:120000});
    await configureScene(page,o,scenario);
    const pose=await page.evaluate(async()=>{
      sailQA.warm(1);
      // Give terrain tiles and material uploads time to settle without advancing
      // either the simulation or the camera.
      const deadline=performance.now()+40000;
      for(;;){
        sailQA.render();
        if((typeof sailQA.coastMaterials==='undefined'||!sailQA.coastMaterials||sailQA.coastMaterials.ready) &&
           (typeof sailQA.pendingCoastalTiles==='undefined'||!sailQA.pendingCoastalTiles.size) &&
           (typeof sailQA.pendingScenery==='undefined'||!sailQA.pendingScenery.size) &&
           (typeof sailQA.pendingGroves==='undefined'||!sailQA.pendingGroves.size))break;
        if(performance.now()>deadline)throw Error('Scene streaming did not settle');
        await new Promise(resolve=>setTimeout(resolve,30));
      }
      const surface=document.getElementById('c');
      return {simT:sailQA.S.simT,camera:Array.from(sailQA.Cam.pos),width:surface.width,height:surface.height,
        ship:sailQA.Boat.ship.id,hour:sailQA.Weather.hour,origin:[sailQA.Waves.originX,sailQA.Waves.originZ]};
    });
    // Keep the same lens and gameplay state, and isolate the rendered world
    // from the instruments and browser overlays in both captures.
    await page.addStyleTag({content:'body > :not(#c) { display: none !important; }'});
    assert.ok(await page.evaluate(()=>{
      const hud=document.getElementById('hud');
      return getComputedStyle(hud).display==='none' &&
        [...hud.querySelectorAll('button')].every(button=>!button.getClientRects().length) &&
        document.getElementById('c').getClientRects().length===1;
    }),'Fixed-world capture still contains instruments');
    const prefix=path.resolve(o.visuals,scenario);
    await fs.mkdir(path.dirname(prefix),{recursive:true});
    const still=prefix+'.png',video=prefix+'.webm';
    await page.screenshot({path:still});
    await page.screencast.start({path:video,size:viewport});
    try{
      await page.evaluate(()=>{
        if(sailQA.running)throw Error('Test entry unexpectedly scheduled the game loop');
        sailQA.running=true;
        sailQA.resetVoyageClock();
        requestAnimationFrame(sailQA.frame);
      });
      await page.waitForTimeout(10000);
    }finally{await page.screencast.stop();}
    const end=await page.evaluate(()=>({simT:sailQA.S.simT,error:document.getElementById('err').textContent}));
    assert.ok(end.simT>pose.simT && !end.error, 'Visual capture did not sustain an active voyage: '+end.error);
    assert.deepEqual(errors,[]);
    return {scenario,renderer:await page.evaluate(readRenderer),pose,finalSimT:end.simT,still,video};
  }finally{await context.close();}
}

function applyFixedQuality({quality, renderScale}) {
  sailQA.RenderResolution.automatic=false;
  sailQA.RT.quality=quality;
  sailQA.RenderResolution.observe(0);
  if (renderScale!=null) {
    sailQA.RenderResolution.density=()=>renderScale;
    sailQA.resize();
  }
}

module.exports={applyFixedQuality,installFrameCapture,startFrameCapture,finishFrameCapture,captureSeed,scenarios,seedGame,readRenderer,gameURL,configureScene,frameHomeLanding,captureVisuals,pineDrawCensus};
