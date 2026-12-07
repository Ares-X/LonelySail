// Run alone on the GPU. Compare the same frozen camp view with its Three
// objects visible/hidden. The whole-frame comparison includes the near ground
// treatment; the underlying island, fire, ocean and weather stay live.
'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild}=require('./build-game.cjs');

async function placeCamera() {
  sailQA.RenderResolution.automatic=false;sailQA.RT.quality=1;sailQA.resize();
  await sailQA.Ledger.ready;
  if(!sailQA.Anchorage.point) sailQA.Anchorage.drop();
  if(!sailQA.CampShore.land()) throw Error('The sheltered anchorage did not offer disembarkation');
  sailQA.CampShore.crossing=null;sailQA.CampShore.player=sailQA.PineCampSite.world(2.45,-3.9);
  sailQA.CampShore.face(sailQA.PineCampSite.world(-.65,1.2),-.18);
  sailQA.CampLife.fire.setState('steady',sailQA.S.simT,true);sailQA.CampLife.refresh(0);sailQA.Cam.update(0);
  sailQA.render();
}

async function measure() {
  const ext=sailQA.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if(!ext || !sailQA.gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT)) throw Error('No hardware GPU timer available');
  const group=sailQA.harbourRenderer.camp.group,debug=sailQA.gl.getExtension('WEBGL_debug_renderer_info');
  const result={device:debug && sailQA.gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),width:sailQA.RT.w,height:sailQA.RT.h,
    dpr:devicePixelRatio,profile:Object.keys(sailQA.renderProfiles).find(k=>sailQA.renderProfiles[k]===sailQA.RT.profile),mirror:[sailQA.RT.mirrorW,sailQA.RT.mirrorH],msaaSamples:sailQA.RT.ms?sailQA.RT.supportedSamples:0,pose:[...sailQA.Cam.pos],measures:{}};
  if(sailQA.RT.w!==1280 || sailQA.RT.h!==720 || devicePixelRatio!==1) throw Error('Expected a 1280×720 DPR 1 scene target');
  // Capture the actual attachments, camera and visible harbour objects from
  // one frame. Its opaque depth remains in both targets for isolated replay.
  const original=sailQA.drawHarbourPass,views=[];
  try {
    sailQA.drawHarbourPass=function(P,objects,pass){views.push([P,objects.slice(),{...pass}]);return original(P,objects,pass);};
    sailQA.render();
  } finally {sailQA.drawHarbourPass=original;}
  if(views.length!==2 || !views[0][2].mirrored || views[1][2].mirrored) throw Error('Both production passes required');
  function passPair(){for(const view of views) original(...view);}
  const wait=()=>new Promise(resolve=>setTimeout(resolve,2));
  const quantile=(a,q)=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*q)-1];
  async function sample(on,draw,batch) {
    group.visible=on;
    sailQA.gl.finish();
    if(sailQA.gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Disjoint GPU timer before sample');
    const q=sailQA.gl.createQuery(),deadline=performance.now()+12000;
    try {
      sailQA.gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      try {for(let i=0;i<batch;i++) draw();} finally {sailQA.gl.endQuery(ext.TIME_ELAPSED_EXT);}
      sailQA.gl.flush();
      while(!sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT_AVAILABLE)) {
        if(performance.now()>deadline) throw Error('GPU query timed out');
        await wait();
      }
      if(sailQA.gl.getParameter(ext.GPU_DISJOINT_EXT)) throw Error('Disjoint GPU timer during sample');
      return sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT)/(1e6*batch);
    } finally {sailQA.gl.deleteQuery(q);}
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
    const ground=sailQA.bindCampGround;
    try {
      sailQA.bindCampGround=P=>group.visible?ground(P):sailQA.setU(P,'uCampSite',[0,0,0,0]);
      await compare('wholeGameFrameWithCampGroundMs',()=>sailQA.render(),36,1);
    } finally {sailQA.bindCampGround=ground;}
    group.visible=false;const before={...sailQA.harbourRenderer.camp.drawCounts};
    sailQA.render();const hidden={...sailQA.harbourRenderer.camp.drawCounts};group.visible=true;sailQA.render();
    result.campSubmissions={hidden:[hidden.main-before.main,hidden.mirror-before.mirror],
      shown:[sailQA.harbourRenderer.camp.drawCounts.main-hidden.main,sailQA.harbourRenderer.camp.drawCounts.mirror-hidden.mirror]};
    result.glError=sailQA.gl.getError();
  } finally {group.visible=true;}
  return result;
}

async function main() {
  const files=renderBuild(true,{diagnostics:true}),browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal','--enable-webgl-draft-extensions']:[]});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    await page.route('http://127.0.0.1:45182/**',route=>{
      const key=new URL(route.request().url()).pathname.slice(1)||'index.html',body=files.get(key);
      const type={html:'text/html',js:'text/javascript',glb:'model/gltf-binary',webp:'image/webp',jpg:'image/jpeg',woff2:'font/woff2'}[key.split('.').at(-1)];
      return body===undefined?route.fulfill({status:404}):route.fulfill({body,contentType:type||'application/octet-stream'});
    });
    await page.goto('http://127.0.0.1:45182/?test&scene=pine-camp&seed=154');
    await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error',null,{timeout:90000});
    assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').innerText());
    await page.evaluate(placeCamera);
    await page.waitForFunction(()=>{sailQA.render();return sailQA.harbourRenderer.camp.assetState==='ready' && sailQA.coastMaterials.ready && !sailQA.pendingCoastalTiles.size;},
      null,{timeout:45000,polling:150});
    const result=await page.evaluate(measure);
    result.bundle=[...files.keys()].find(name=>/^game\.[a-f0-9]+\.js$/.test(name));
    assert.equal(result.glError,0);assert.deepEqual(result.campSubmissions.hidden,[0,0]);
    assert.equal(result.campSubmissions.shown[0],2);assert.ok(result.campSubmissions.shown[1]>0 && result.campSubmissions.shown[1]<=2);
    if(process.env.CAMP_CLOSEUP_PNG) {
      const png=await page.evaluate(()=>{
        sailQA.CampShore.player=sailQA.PineCampSite.world(.84995023066,-2.2023598144);
        const eyeHeight=sailQA.CampShore.ground(sailQA.CampShore.player.x,sailQA.CampShore.player.z)+1.59;
        sailQA.CampShore.face(sailQA.PineCampSite.fire,Math.atan2(sailQA.PineCampSite.ground(0,0)+.19-eyeHeight,sailQA.CampShore.distanceTo(0,0)));
        sailQA.CampLife.fire.setState('out',sailQA.S.simT,true);sailQA.CampLife.refresh(0);
        sailQA.Weather.hour=16.73336986;sailQA.Sky.update(sailQA.Weather.cur,sailQA.Weather.hour);sailQA.Cam.update(0);sailQA.render();
        return sailQA.canvas.toDataURL('image/png').split(',')[1];
      });
      await fs.writeFile(process.env.CAMP_CLOSEUP_PNG,Buffer.from(png,'base64'));
    }
    console.log(JSON.stringify(result,null,2));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
