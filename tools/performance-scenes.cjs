// Shared scenario setup for the timed game and separately recorded visual evidence.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const captureSeed = 9848;
const scenarios = {
  harbour: {query:'nostart'},
  'home-landing': {query:'nostart',action:'home-landing',focused:true},
  calm: {query:'practice&scene=02'},
  storm: {query:'practice&scene=04'},
  glacier: {query:'practice&scene=glacier-approach'},
  fishing: {query:'practice&scene=fishing-ledge', action:'fishing'},
  'pine-approach': {query:'practice&scene=08',pine:'sailing'},
  'pine-camp': {query:'practice&scene=08',pine:'ashore'},
  myth: {query:'practice&scene=17'},
  'black-pearl': {query:'practice&nostart',action:'black-pearl'}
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
function readRenderer(){
  const info=window.LonelySailRenderer;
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
async function configurePines(page,station){
  // Both builds start with the charted morning course and an unlocked sound bus.
  await page.keyboard.press('Alt');
  await page.waitForFunction(()=>Snd.ctx?.state==='running');
  await page.evaluate(ashore=>{
    const island=Islands.landmarks.find(i=>i.kind===voyage.site);
    const b={...voyagePosition(),x:island.x+voyage.dx,z:island.z+voyage.dz,
      u:voyage.speed??2.4,v:0,heading:-voyage.course*Math.PI/180,area:voyage.area??1,hour:voyage.hour,hourTgt:null};
    if(ashore){
      const water=PineCampSite.landingWater;
      Object.assign(b,{x:water.x,z:water.z-Anchorage.bow,heading:0,area:0,u:0});
    }
    returnToVoyage(b); resetInput(); steadyDeparture();
    if(ashore){
      Anchorage.drop();
      if(!CampShore.land())throw Error('Could not land at the pine anchorage');
    }
  },station==='ashore');
  if(station!=='ashore')return;
  await page.keyboard.down('w');
  try{
    await page.waitForFunction(()=>{
      if(QS.has('test'))GAME.step(.05);
      return CampLife.inReach();
    },null,{timeout:15000,polling:35});
  }finally{await page.keyboard.up('w');}
  await page.locator('#camp-ignite').click();
  await page.locator('#camp-add-wood').click();
  await page.waitForFunction(()=>{
    if(QS.has('test')){GAME.step(.05);GAME.render();}
    return harbourRenderer.camp.assetState==='ready' && CampFirePass.stats.draws>0;
  });
}

// One additional frame after recording: GL draw wrappers do not affect timing.
function pineDrawCensus(){
  const calls={}, originals=new Map();
  for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const draw=gl[name]; originals.set(name,draw);
    gl[name]=function(...args){calls[name]=(calls[name]||0)+1;return draw.apply(this,args);};
  }
  try{GAME.render();}finally{for(const [name,draw] of originals)gl[name]=draw;}
  const camp=harbourRenderer.camp;
  return {calls,total:Object.values(calls).reduce((sum,n)=>sum+n,0),
    art:camp?.assetState??null,draws:camp?.drawCounts??null,
    fire:typeof CampLife==='undefined'?null:CampLife.sample()?.fire.state??null,
    firePass:typeof CampFirePass==='undefined'?null:CampFirePass.stats,
    audio:typeof CampAudio==='undefined'?null:CampAudio.stats(),
    coordinates:[Weather.absX(),Weather.absZ()],weather:Weather.cur.rain};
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
    await page.waitForFunction(()=>GAME.Boat.ship.id==='black-pearl' && !document.getElementById('fleet').open);
  }
  if(config.action==='fishing'){
    await page.keyboard.press('f');
    await page.waitForFunction(()=>GAME.Fishing.phase!=='off');
  }
  if(o.quality)await page.evaluate(({quality,renderScale})=>{
    RenderResolution.automatic=false;
    RT.quality=quality;
    RenderResolution.observe(0);
    if(renderScale!=null){
      RenderResolution.density=()=>renderScale;
      resize();
    }
  },{quality:o.quality,renderScale:o.renderScale});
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
    const prefix=path.resolve(o.visuals,scenario);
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
        else requestAnimationFrame(frame); // earlier offline builds
      });
      await page.waitForTimeout(10000);
    }finally{await page.screencast.stop();}
    const end=await page.evaluate(()=>({simT:GAME.S.simT,error:document.getElementById('err').textContent}));
    assert.ok(end.simT>pose.simT && !end.error, 'Visual capture did not sustain an active voyage: '+end.error);
    assert.deepEqual(errors,[]);
    return {scenario,renderer:await page.evaluate(readRenderer),pose,finalSimT:end.simT,still,video};
  }finally{await context.close();}
}

module.exports={captureSeed,scenarios,seedGame,readRenderer,gameURL,configureScene,frameHomeLanding,captureVisuals,installHarbourProfile,pineDrawCensus};
