'use strict';
const {qaGamePath} = require('./qa-build.cjs');

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {renderBuild}=require('./build-game.cjs');

const origin='http://127.0.0.1:46128';
const scene='/?test&scene=turtle-reef&seed=154';
const offline=pathToFileURL(qaGamePath()).href;

function serve(page,files,missing=false) {
  return page.route(origin+'/**',route=>{
    const key=new URL(route.request().url()).pathname.slice(1)||'index.html';
    if (missing && key.startsWith('assets/wildlife/green-sea-turtle.')) return route.fulfill({status:404});
    const body=files.get(key);
    if (body===undefined) return route.fulfill({status:404});
    const types={html:'text/html',js:'text/javascript',glb:'model/gltf-binary',
      webp:'image/webp',jpg:'image/jpeg',png:'image/png',woff2:'font/woff2'};
    return route.fulfill({body,contentType:types[key.split('.').at(-1)] || 'application/octet-stream'});
  });
}
async function settled(page,state='ready') {
  await page.waitForFunction(()=>!!window.sailQA?.rendererReady,undefined,{timeout:60000});
  await page.waitForFunction(expected=>{
    sailQA.render();
    return sailQA.harbourRenderer.turtle.assetState===expected;
  },state,{timeout:30000,polling:100});
}
async function ready(page,url,state='ready') {
  await page.goto(url);
  await settled(page,state);
}
async function capture(page,touch) {
  if(touch) {
    await page.locator('#port-open').tap();
    await page.locator('[data-office=journal]').tap();
    await page.locator('#nature-open').tap();
  } else await page.keyboard.press('p');
  await page.locator('#nature-zoom')[touch?'tap':'click']();
  await page.locator('#nature-zoom')[touch?'tap':'click']();
  const state=await page.evaluate(()=>{
    const texture=sailQA.harbourRenderer.scene.getObjectByName('绿海龟');
    const samples=[];
    for(let i=0;i<24;i++){
      const angle=i*Math.PI/12;
      samples.push(sailQA.Islands.chartDepth(sailQA.turtleHabitat.x+14*Math.cos(angle),sailQA.turtleHabitat.z+9*Math.sin(angle)));
    }
    const before=sailQA.harbourRenderer.turtle.drawCount;
    sailQA.render(sailQA.SeaTurtle);
    const masked=sailQA.harbourRenderer.turtle.drawCount-before;
    sailQA.render();
    const shown=sailQA.harbourRenderer.turtle.drawCount-before;
    return {subject:sailQA.Naturalist.subject()?.title,range:sailQA.SeaTurtle.animal.boatRange,masked,shown,
      finiteLight:texture.children.find(node=>node.isHemisphereLight).color.toArray().every(Number.isFinite),
      gl:sailQA.gl.getError(),bed:[Math.min(...samples),Math.max(...samples)]};
  });
  assert.equal(state.subject,'绿海龟换气');
  assert.ok(state.range<20);
  assert.deepEqual([state.masked,state.shown,state.gl],[0,1,0]);
  assert.ok(state.finiteLight,'The creature must have valid sky lighting');
  assert.ok(state.bed[0]>-18 && state.bed[1]<-3,'The whole swim loop must clear the surveyed rock');

  await page.locator('#nature-shutter')[touch?'tap':'click']();
  await page.waitForFunction(()=>!sailQA.Naturalist.saving);
  const photo=await page.evaluate(async()=>{
    const shot=sailQA.Ledger.state.journal.photos[0];
    if(!shot) return {feedback:sailQA.byId('nature-trace').textContent};
    const src=await sailQA.Naturalist.readImage(shot),img=new Image();
    img.src=src;await img.decode();
    return {title:shot.title,water:shot.water,src,width:img.naturalWidth,height:img.naturalHeight};
  });
  assert.equal(photo.title,'绿海龟换气',photo.feedback);
  assert.equal(photo.water,'浮翠环礁');
  assert.match(photo.src,/^data:image\/jpeg;base64,/);
  assert.ok(Math.max(photo.width,photo.height)<=720);
  if(process.env.TURTLE_CAPTURE_DIR) {
    fs.writeFileSync(path.join(process.env.TURTLE_CAPTURE_DIR,touch?'offline-turtle.jpg':'online-turtle.jpg'),
      Buffer.from(photo.src.split(',')[1],'base64'));
  }
  return state;
}

async function main() {
  const files=renderBuild(true,{diagnostics:true});
  const browser=await launchBrowser();
  try {
    const desktop=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
    desktop.on('pageerror',error=>errors.push(error.message));
    await serve(desktop,files);
    await ready(desktop,origin+scene);
    const online=await capture(desktop,false);
    const glide=await desktop.evaluate(()=>{
      for(let i=0;i<180;i++) sailQA.step(1/30,0);
      const start=sailQA.harbourRenderer.turtle.drawCount;
      sailQA.render();
      return {height:sailQA.SeaTurtle.animal.height,draws:sailQA.harbourRenderer.turtle.drawCount-start,
        photoCandidate:!!sailQA.SeaTurtle.sighting()};
    });
    assert.ok(glide.height<-.45);
    assert.equal(glide.draws,0);
    assert.equal(glide.photoCandidate,false);

    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true});
    mobile.on('pageerror',error=>errors.push(error.message));
    await ready(mobile,offline+scene.slice(1));
    const offlineTouch=await capture(mobile,true);

    // Every voyage resource is prepared before departure, so a missing model stops at
    // the notice instead of sailing without it. The retry loads it once the file is back.
    const missing=await browser.newPage();
    missing.on('pageerror',error=>errors.push(error.message));
    await serve(missing,files,true);
    await missing.goto(origin+scene);
    const retry=missing.locator('#err button');
    await retry.waitFor({timeout:60000});
    assert.equal(await missing.locator('html').getAttribute('data-boot'),'error');
    assert.match(await missing.locator('#err').innerText(),/航行资源未能载入/);
    assert.equal(await missing.evaluate(()=>!!window.sailQA?.rendererReady),false);
    await serve(missing,files);
    await Promise.all([missing.waitForNavigation({waitUntil:'domcontentloaded'}),retry.click()]);
    await settled(missing);
    assert.ok(await missing.evaluate(()=>{sailQA.render();return sailQA.harbourRenderer.turtle.drawCount>0 && sailQA.gl.getError()===0;}),'retry draws the turtle');
    await missing.goto(origin+'/?test&scene=polar-drift');
    await missing.waitForFunction(()=>!!window.sailQA?.rendererReady,undefined,{timeout:60000});
    assert.equal(await missing.evaluate(()=>{sailQA.render();return sailQA.harbourRenderer.turtle.assetState;}),'idle');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({online,offlineTouch,glide,missingModelRetry:true}));
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
