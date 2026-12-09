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
// A separate --harbour-profile run wraps the same group of visible objects
// at the shared submission boundary; ordinary cadence has no draw wrapper.
function installHarbourProfile(fixture){
  const state=fixture?.state ?? window.__sailPerf;
  const original=fixture?.draw ?? sailQA.drawHarbourPass;
  const works=fixture?.works ?? sailQA.harbourWorks;
  const home=works.home.mesh;
  const names=new Map(Object.entries(works).map(([id,work])=>[work.mesh,id]));
  names.set(fixture?.light ?? sailQA.lightMesh,'lighthouse');
  const stats=()=>({calls:0,homeVisiblePasses:0,cpuMs:[],meshGroups:{}});
  state.harbour={homeMain:stats(),homeMirror:stats()};
  const measured=function(P,objects,pass){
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
  if(fixture)return measured;
  sailQA.drawHarbourPass=measured;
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
      const water=sailQA.PineCampSite.landingWater;
      Object.assign(b,{x:water.x,z:water.z-sailQA.Anchorage.bow,heading:0,area:0,u:0});
    }
    sailQA.returnToVoyage(b); sailQA.resetInput(); sailQA.steadyDeparture();
    if(ashore){
      sailQA.Anchorage.drop();
      if(!sailQA.CampShore.land())throw Error('Could not land at the pine anchorage');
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
  await page.locator('#camp-ignite').click();
  await page.locator('#camp-add-wood').click();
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

// One additional frame after recording: GL draw wrappers do not affect timing.
function pineDrawCensus(){
  const calls={}, originals=new Map();
  for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
    const draw=sailQA.gl[name]; originals.set(name,draw);
    sailQA.gl[name]=function(...args){calls[name]=(calls[name]||0)+1;return draw.apply(this,args);};
  }
  try{sailQA.render();}finally{for(const [name,draw] of originals)sailQA.gl[name]=draw;}
  const camp=sailQA.harbourRenderer.camp;
  return {calls,total:Object.values(calls).reduce((sum,n)=>sum+n,0),
    art:camp?.assetState??null,draws:camp?.drawCounts??null,
    fire:typeof sailQA.CampLife==='undefined'?null:sailQA.CampLife.sample()?.fire.state??null,
    firePass:typeof sailQA.CampFirePass==='undefined'?null:sailQA.CampFirePass.stats,
    audio:typeof sailQA.CampAudio==='undefined'?null:sailQA.CampAudio.stats(),
    coordinates:[sailQA.Weather.absX(),sailQA.Weather.absZ()],weather:sailQA.Weather.cur.rain};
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
  if(config.action==='fishing'){
    await page.keyboard.press('f');
    await page.waitForFunction(()=>sailQA.Fishing.phase!=='off');
  }
  if(o.quality)await page.evaluate(({quality,renderScale})=>{
    sailQA.RenderResolution.automatic=false;
    sailQA.RT.quality=quality;
    sailQA.RenderResolution.observe(0);
    if(renderScale!=null){
      sailQA.RenderResolution.density=()=>renderScale;
      sailQA.resize();
    }
  },{quality:o.quality,renderScale:o.renderScale});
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

module.exports={captureSeed,scenarios,seedGame,readRenderer,gameURL,configureScene,frameHomeLanding,captureVisuals,installHarbourProfile,pineDrawCensus};
