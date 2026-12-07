// Run alone on the GPU. Compare the same frozen camp view with its Three
// objects visible/hidden. The whole-frame comparison includes the near ground
// treatment; the underlying island, fire, ocean and weather stay live.
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild}=require('./build-game.cjs');

async function placeCamera() {
  RenderResolution.automatic=false;RT.quality=1;resize();
  await Ledger.ready;
  if(!Anchorage.point) Anchorage.drop();
  if(!CampShore.land()) throw Error('The sheltered anchorage did not offer disembarkation');
  CampShore.crossing=null;CampShore.player=PineCampSite.world(2.45,-3.9);
  CampShore.face(PineCampSite.world(-.65,1.2),-.18);
  CampLife.fire.setState('steady',S.simT,true);CampLife.refresh(0);Cam.update(0);
  GAME.render();
}

async function measure() {
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if(!ext || !gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)) throw Error('No hardware GPU timer available');
  const group=harbourRenderer.camp.group,debug=gl.getExtension('WEBGL_debug_renderer_info');
  const result={device:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),width:RT.w,height:RT.h,
    dpr:devicePixelRatio,profile:Object.keys(renderProfiles).find(k=>renderProfiles[k]===RT.profile),mirror:[RT.mirrorW,RT.mirrorH],msaaSamples:RT.ms?RT.supportedSamples:0,pose:[...Cam.pos],measures:{}};
  if(RT.w!==1280 || RT.h!==720 || devicePixelRatio!==1) throw Error('Expected a 1280×720 DPR 1 scene target');
  // Capture the actual attachments, camera and visible harbour objects from
  // one frame. Its opaque depth remains in both targets for isolated replay.
  const original=drawHarbourPass,views=[];
  try {
    drawHarbourPass=function(P,objects,pass){views.push([P,objects.slice(),{...pass}]);return original(P,objects,pass);};
    GAME.render();
  } finally {drawHarbourPass=original;}
  if(views.length!==2 || !views[0][2].mirrored || views[1][2].mirrored) throw Error('Both production passes required');
  function passPair(){for(const view of views) original(...view);}
  const wait=()=>new Promise(resolve=>setTimeout(resolve,2));
  const quantile=(a,q)=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*q)-1];
  async function sample(on,draw,batch) {
    group.visible=on;
    gl.finish();
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Disjoint GPU timer before sample');
    const q=gl.createQuery(),deadline=performance.now()+12000;
    try {
      gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      try {for(let i=0;i<batch;i++) draw();} finally {gl.endQuery(ext.TIME_ELAPSED_EXT);}
      gl.flush();
      while(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)) {
        if(performance.now()>deadline) throw Error('GPU query timed out');
        await wait();
      }
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Disjoint GPU timer during sample');
      return gl.getQueryParameter(q,gl.QUERY_RESULT)/(1e6*batch);
    } finally {gl.deleteQuery(q);}
  }
  async function compare(name,draw,n,batch) {
    for(const visible of [false,true]) {group.visible=visible;for(let i=0;i<4;i++) draw();}
    const on=[],off=[],paired=[];
    for(let i=0;i<n;i++) {
      const order=i%2?[true,false]:[false,true];
      for(const visible of order) (visible?on:off).push(await sample(visible,draw,batch));
      paired.push(on[i]-off[i]);
    }
    result.measures[name]={samplesPerCondition:n,repeatedViewsPerQuery:batch,onMedian:quantile(on,.5),offMedian:quantile(off,.5),
      onP95:quantile(on,.95),offP95:quantile(off,.95),p95Difference:quantile(on,.95)-quantile(off,.95),pairedDifferenceP95:quantile(paired,.95)};
  }
  try {
    await compare('mainAndMirrorPassesMs',passPair,48,8);
    const ground=bindCampGround;
    try {
      bindCampGround=P=>group.visible?ground(P):setU(P,'uCampSite',[0,0,0,0]);
      await compare('wholeGameFrameWithCampGroundMs',()=>GAME.render(),36,1);
    } finally {bindCampGround=ground;}
    group.visible=false;const before={...harbourRenderer.camp.drawCounts};
    GAME.render();const hidden={...harbourRenderer.camp.drawCounts};group.visible=true;GAME.render();
    result.campSubmissions={hidden:[hidden.main-before.main,hidden.mirror-before.mirror],
      shown:[harbourRenderer.camp.drawCounts.main-hidden.main,harbourRenderer.camp.drawCounts.mirror-hidden.mirror]};
    result.glError=gl.getError();
  } finally {group.visible=true;}
  return result;
}

async function main() {
  const files=renderBuild(true),browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal','--enable-webgl-draft-extensions']:[]});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    await page.route('http://127.0.0.1:45182/**',route=>{
      const key=new URL(route.request().url()).pathname.slice(1)||'index.html',body=files.get(key);
      const type={html:'text/html',js:'text/javascript',glb:'model/gltf-binary',webp:'image/webp',jpg:'image/jpeg',woff2:'font/woff2'}[key.split('.').at(-1)];
      return body===undefined?route.fulfill({status:404}):route.fulfill({body,contentType:type||'application/octet-stream'});
    });
    await page.goto('http://127.0.0.1:45182/?test&scene=pine-camp&seed=154');
    await page.waitForFunction(()=>window.GAME || document.documentElement.dataset.boot==='error',null,{timeout:90000});
    assert.ok(await page.evaluate(()=>!!window.GAME),await page.locator('#err').innerText());
    await page.evaluate(placeCamera);
    await page.waitForFunction(()=>{GAME.render();return harbourRenderer.camp.assetState==='ready' && coastMaterials.ready && !pendingCoastalTiles.size;},
      null,{timeout:45000,polling:150});
    const result=await page.evaluate(measure);
    result.bundle=[...files.keys()].find(name=>/^game\.[a-f0-9]+\.js$/.test(name));
    assert.equal(result.glError,0);assert.deepEqual(result.campSubmissions.hidden,[0,0]);
    assert.equal(result.campSubmissions.shown[0],2);assert.ok(result.campSubmissions.shown[1]>0 && result.campSubmissions.shown[1]<=2);
    if(process.env.CAMP_CLOSEUP_PNG) {
      const png=await page.evaluate(()=>{
        CampShore.player=PineCampSite.world(.84995023066,-2.2023598144);
        const eyeHeight=CampShore.ground(CampShore.player.x,CampShore.player.z)+1.59;
        CampShore.face(PineCampSite.fire,Math.atan2(PineCampSite.ground(0,0)+.19-eyeHeight,CampShore.distanceTo(0,0)));
        CampLife.fire.setState('out',S.simT,true);CampLife.refresh(0);
        Weather.hour=16.73336986;Sky.update(Weather.cur,Weather.hour);Cam.update(0);GAME.render();
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await fs.writeFile(process.env.CAMP_CLOSEUP_PNG,Buffer.from(png,'base64'));
    }
    console.log(JSON.stringify(result,null,2));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
