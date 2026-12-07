// Shared scenario setup for the timed game and separately recorded visual evidence.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const captureSeed = 9848;
const backendForRequest = {legacy:'legacy',classic:'classic',webgpu:'webgpu',forceWebGL:'three-webgl2'};
const scenarios = {
  harbour: {query:'nostart'},
  'home-landing': {query:'nostart',action:'home-landing',focused:true},
  calm: {query:'scene=02'},
  storm: {query:'scene=04'},
  glacier: {query:'scene=glacier-approach'},
  fishing: {query:'scene=fishing-ledge', action:'fishing'},
  myth: {query:'scene=17'},
  'black-pearl': {query:'nostart',action:'black-pearl'}
};

function seedGame(seed){
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function readBackend(){
  const info=window.LoneSailRenderer;
  // Historical baseline builds predate the selector. Only the already-running
  // native context can identify those builds, never the URL or navigator.gpu.
  if(!info)return {requested:null,actual:typeof gl!=='undefined' && gl instanceof WebGL2RenderingContext?'legacy':null,
    fallbackReason:null,capabilities:null,revision:null};
  const {requested,actual,fallbackReason,capabilities,revision}=info;
  return {requested,actual,fallbackReason,capabilities,revision};
}
function gameURL(o,name,renderer,testing=false) {
  const url=pathToFileURL(path.resolve(o.file));
  url.search=scenarios[name].query;
  url.searchParams.set('renderer',renderer);
  url.searchParams.set('seed',String(captureSeed));
  if(o.cloudCompute)url.searchParams.set('cloudCompute','1');
  if(o.gpuPasses && renderer==='webgpu' && !testing)url.searchParams.set('gpuProfile','1');
  if(testing)url.searchParams.set('test','');
  return url.href;
}
async function positionBenchmarkWindow(page,headless){
  if(headless)return null;
  // Fresh browser contexts open new windows. Keep their top-left on the
  // primary display; moving between e.g. 120 Hz and 170 Hz changes RAF.
  const session=await page.context().newCDPSession(page);
  try{
    const {windowId}=await session.send('Browser.getWindowForTarget');
    await session.send('Browser.setWindowBounds',{windowId,bounds:{left:24,top:58}});
    const {bounds}=await session.send('Browser.getWindowBounds',{windowId});
    if(Math.abs(bounds.left-24)>8 || Math.abs(bounds.top-58)>8)throw Error('Could not place benchmark on the primary display');
    return bounds;
  }finally{await session.detach();}
}
// Keep the landing in both views as the real simulation advances and rebases.
// Playwright serializes this function for both visual and cadence checks.
function frameHomeLanding(){
  if(Cam.update.name!=='updateHomeLanding'){
    const update=Cam.update;
    Cam.update=function updateHomeLanding(...args){
      update.apply(this,args);
      const port=HARBOURS.find(p=>p.id==='home'), work=harbourWorks.home;
      const x=Globe.dx(port.x-Waves.originX)+work.x, z=port.z-Waves.originZ+work.z;
      this.pos=[x-7,3.3,z+10.5];
      this.tgt=[x-.5,1.6,z+2.3];
      this.up=[0,1,0];
      this.dir=norm3(this.tgt.map((v,i)=>v-this.pos[i]));
      this.fov=52*Math.PI/180;
      this.proj=M4.persp(this.fov,canvas.width/canvas.height,.3,60000);
      this.view=M4.lookAt(this.pos,this.tgt,this.up);
      this.vp=M4.mul(this.proj,this.view);
      const rotation=this.view.slice();
      rotation[12]=rotation[13]=rotation[14]=0;
      this.invVProt=M4.inv(M4.mul(this.proj,rotation));
    };
  }
  Cam.update(0);
}
// A separate --harbour-profile run wraps the same group of visible objects
// at the shared submission boundary; ordinary cadence has no draw wrapper.
function installHarbourProfile(){
  const state=window.__sailPerf,original=drawHarbourPass,home=harbourWorks.home.mesh;
  const names=new Map(HARBOURS.map(port=>[harbourWorks[port.id].mesh,port.id]));
  names.set(lightMesh,'lighthouse');
  const stats=()=>({calls:0,homeVisiblePasses:0,cpuMs:[],meshGroups:{}});
  state.harbour={homeMain:stats(),homeMirror:stats()};
  drawHarbourPass=function(P,objects,pass){
    if(!state.inFrame || !objects.length)return original.apply(this,arguments);
    const key=pass.mirrored?'homeMirror':'homeMain',data=state.harbour[key],timer=state.harbourTimer;
    const sampled=timer?.selected===key && !state.harbourQueryIssued;
    if(sampled){timer.begin(key);state.harbourQueryIssued=true;}
    const start=performance.now();
    try{
      const value=original.apply(this,arguments);
      const elapsed=performance.now()-start;
      if(sampled)timer.end();
      if(!timer)data.cpuMs.push(elapsed);
      data.calls++;
      if(objects.some(object=>object.mesh===home))data.homeVisiblePasses++;
      const group=objects.map(({mesh,kind})=>(names.get(mesh) || kind || 'fixture')+'@'+mesh.count/3).join('+');
      data.meshGroups[group]=(data.meshGroups[group] || 0)+1;
      if(!data.target)data.target={width:pass.width,height:pass.height};
      return value;
    }finally{if(sampled)timer.end(false);}
  };
}
async function configureScene(page,o,name){
  const config=scenarios[name];
  if(config.action==='home-landing'){
    // Both home salvage returns are reachable in the real game. Include the
    // rack to exercise multiple neighbouring draws in each shared target.
    await page.evaluate(()=>Ledger.change(draft=>{
      draft.salvage.landed=3;
      draft.salvage.returned.home=['keepsake','box'];
    }));
    await page.evaluate(frameHomeLanding);
  }
  if(config.action==='black-pearl'){
    await page.keyboard.press('b');
    await page.locator('#fleet-list button[data-ship="black-pearl"]').click();
    if(await page.locator('#fleet').evaluate(el=>el.open))await page.locator('#fleet .panel-close').click();
    assert.equal(await page.evaluate(()=>GAME.Boat.ship.id),'black-pearl');
  }
  if(config.action==='fishing'){
    await page.keyboard.press('f');
    await page.waitForFunction(()=>GAME.Fishing.phase!=='off');
  }
  if(o.quality)await page.evaluate(quality=>{
    RenderResolution.automatic=false;
    RT.quality=quality;
    RenderResolution.observe(0);
  },o.quality);
}

// Render the still at the same simulation tick in a fresh session, then run the
// ordinary frame callback for the video. Recording never shares a timed run.
async function captureVisuals(browser,o,scenario,renderer){
  const viewport={width:o.width,height:o.height};
  const context=await browser.newContext({viewport,deviceScaleFactor:o.dpr});
  try{
    const page=await context.newPage(),errors=[];
    await positionBenchmarkWindow(page,o.headless);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(seedGame,captureSeed);
    await page.goto(gameURL(o,scenario,renderer,true),{timeout:120000});
    await page.waitForFunction(()=>window.GAME,null,{timeout:120000});
    await configureScene(page,o,scenario);
    const pose=await page.evaluate(async()=>{
      GAME.warm(1);
      // Give terrain tiles and material uploads time to settle without advancing
      // either the simulation or the camera.
      const deadline=performance.now()+40000;
      for(;;){
        GAME.render();
        if((typeof coastMaterials==='undefined'||!coastMaterials||coastMaterials.ready) &&
           (typeof pendingCoastalTiles==='undefined'||!pendingCoastalTiles.size) &&
           (typeof pendingScenery==='undefined'||!pendingScenery.size) &&
           (typeof pendingGroves==='undefined'||!pendingGroves.size))break;
        if(performance.now()>deadline)throw Error('Scene streaming did not settle');
        await new Promise(resolve=>setTimeout(resolve,30));
      }
      const surface=document.getElementById('c');
      return {simT:GAME.S.simT,camera:Array.from(GAME.Cam.pos),width:surface.width,height:surface.height,
        ship:GAME.Boat.ship.id,hour:GAME.Weather.hour,origin:[GAME.Waves.originX,GAME.Waves.originZ]};
    });
    const backend=await page.evaluate(readBackend);
    assert.equal(backend.actual,backendForRequest[renderer],'Visual capture selected a different backend');
    if(o.cloudCompute)assert.equal(backend.capabilities?.cloudHistory?.actual,'compute','Visual capture selected fullscreen cloud history');
    await page.waitForFunction(()=>{
      const cover=document.getElementById('cover-art');
      return !cover || (getComputedStyle(cover).visibility==='hidden' && Number(getComputedStyle(cover).opacity)===0);
    });
    // Keep the same lens and gameplay state, and isolate the rendered world
    // from the instruments, cover art, and browser overlays in both captures.
    await page.addStyleTag({content:'body > :not(#c) { display: none !important; }'});
    assert.ok(await page.evaluate(()=>{
      const hud=document.getElementById('hud');
      return getComputedStyle(hud).display==='none' &&
        [...hud.querySelectorAll('button')].every(button=>!button.getClientRects().length) &&
        document.getElementById('c').getClientRects().length===1;
    }),'Fixed-world capture still contains instruments');
    const prefix=path.resolve(o.visuals,scenario+'-'+renderer+(o.cloudCompute?'-compute':''));
    await fs.mkdir(path.dirname(prefix),{recursive:true});
    const still=prefix+'.png',video=prefix+'.webm';
    await page.screenshot({path:still});
    await page.screencast.start({path:video,size:viewport});
    try{
      await page.evaluate(()=>{
        if(running)throw Error('Test entry unexpectedly scheduled the game loop');
        running=true;
        resetVoyageClock();
        if(typeof startVoyageLoop==='function')startVoyageLoop();
        else requestAnimationFrame(frame); // historical native baseline
      });
      await page.waitForTimeout(10000);
    }finally{await page.screencast.stop();}
    const end=await page.evaluate(()=>({simT:GAME.S.simT,error:document.getElementById('err').textContent}));
    assert.ok(end.simT>pose.simT && !end.error, 'Visual capture did not sustain an active voyage: '+end.error);
    assert.deepEqual(errors,[]);
    assert.equal((await page.evaluate(readBackend)).actual,backend.actual,'Backend changed while recording');
    return {scenario,renderer,backend:backend.actual,pose,finalSimT:end.simT,still,video};
  }finally{await context.close();}
}

module.exports={captureSeed,backendForRequest,scenarios,seedGame,readBackend,gameURL,configureScene,frameHomeLanding,captureVisuals,positionBenchmarkWindow,installHarbourProfile};
