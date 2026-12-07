// Shared scenario setup for the timed game and separately recorded visual evidence.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const captureSeed = 9848;
const backendForRequest = {legacy:'legacy',webgpu:'webgpu',forceWebGL:'three-webgl2'};
const scenarios = {
  harbour: {query:'nostart'},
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
async function configureScene(page,o,name){
  const config=scenarios[name];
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

module.exports={captureSeed,backendForRequest,scenarios,seedGame,readBackend,gameURL,configureScene,captureVisuals,positionBenchmarkWindow};
