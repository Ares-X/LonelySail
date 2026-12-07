// Two real browser WebRTC connections against an explicitly selected deployment.
'use strict';
const {instrumentEncounterSite}=require('./encounter-browser-fixture.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, devices} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const site=process.env.LONELYSAIL_ENCOUNTER_URL;
const captures=process.env.LONELYSAIL_ENCOUNTER_CAPTURES;
if (!site) throw new Error('Set LONELYSAIL_ENCOUNTER_URL to the staging site or a local test site.');

const west=-314112, east=-237312, north=56000;
const status=(page,state)=>page.waitForFunction(state=>document.querySelector('#chart-encounters').dataset.state===state,state);
const noPeer=page=>page.waitForFunction(()=>sailQA.EncounterVessel.sample()===null);
const at=(page,x,z)=>page.waitForFunction(({x,z})=>{
  const pose=sailQA.EncounterVessel.sample();
  return pose && Math.abs(sailQA.Globe.dx(pose.x-x))<3 && Math.abs(pose.z-z)<3;
},{x,z});
async function place(page,x,z,heading,sail) {
  await page.evaluate(({x,z,heading,sail})=>{
    sailQA.Waves.originX=x;
    sailQA.Waves.originZ=z;
    sailQA.Boat.x=sailQA.Boat.z=0;
    sailQA.Boat.model[12]=sailQA.Boat.model[14]=0;
    sailQA.Boat.heading=heading;
    sailQA.Boat.area=sail;
    sailQA.Cam.first=true;
    sailQA.Islands.update(0);
    sailQA.Waves.update(sailQA.S.simT);
  },{x,z,heading,sail});
}
async function consent(page) {
  await page.locator('#chart-open').click();
  await page.locator('#chart-encounters summary').click();
  await page.locator('#encounter-toggle').click();
  await page.locator('#chart .panel-close').click();
}
const stats=page=>page.evaluate(()=>sailQA.EncounterWatch.network.inspectPeerPath());

(async()=>{
  const launch={headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []};
  const desktop=await chromium.launch(launch);
  let mobile;
  try {
    mobile=await chromium.launch(launch);
    const a=await desktop.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
    const b=await mobile.newPage({...devices['Pixel 7'],reducedMotion:'reduce'});
    const instrument=instrumentEncounterSite(site);
    await Promise.all([a,b].map(instrument));
    const errors=[], signal=[], authCalls=[];
    for (const [captain,page] of [[0,a],[1,b]]) {
      page.on('pageerror',error=>errors.push(error.message));
      page.on('request',request=>{
        if (new URL(request.url()).pathname.startsWith('/v1/encounters/')) authCalls.push({captain,path:new URL(request.url()).pathname});
      });
      page.on('websocket',ws=>{
        if (!ws.url().endsWith('/v1/encounters/socket')) return;
        ws.on('framesent',({payload})=>{
          if (typeof payload==='string') signal.push(JSON.parse(payload));
        });
      });
    }
    const entry=new URL('/?test&nostart',site);
    await Promise.all([a,b].map(page=>page.goto(entry.href,{waitUntil:'domcontentloaded',timeout:45000})));
    await Promise.all([a,b].map(page=>page.waitForFunction(()=>{
      if (!window.sailQA?.rendererReady || !sailQA.EncounterWatch.network) return false;
      if (document.documentElement.dataset.boot!=='ready') sailQA.render();
      return document.documentElement.dataset.boot==='ready';
    },undefined,{timeout:45000})));
    assert.equal(authCalls.length,0);
    assert.equal(signal.length,0);

    await place(a,west+55,north,-Math.PI/2,0.8);
    await place(b,east-65,north,0.8,0.65);
    await Promise.all([consent(a),consent(b)]);
    await Promise.all([status(a,'connected'),status(b,'connected')]);
    await Promise.all([at(a,east-65,north),at(b,west+55,north)]);

    const paths=await Promise.all([a,b].map(stats));
    for (const selected of paths) {
      assert.ok(['host','srflx','prflx'].includes(selected?.local),JSON.stringify(selected));
      assert.ok(['host','srflx','prflx'].includes(selected.remote),JSON.stringify(selected));
      assert.ok(selected.sent>0 && selected.received>0,JSON.stringify(selected));
    }

    // Aim the test camera at the real peer received across the wrapped seam.
    const drawn=await a.evaluate(()=>{
      sailQA.Cam.pos=[18,8,-11];
      sailQA.Cam.tgt=[-90,3,0];
      sailQA.Cam.near=.1;
      sailQA.Cam.updateMatrices(sailQA.RT.w/sailQA.RT.h);
      sailQA.render();
      return [sailQA.EncounterVessel.visible,sailQA.gl.getError()];
    });
    assert.deepEqual(drawn,[true,0]);
    if (captures) {
      fs.mkdirSync(captures,{recursive:true});
      await a.screenshot({path:path.join(captures,'lonelysail-encounter-at-seam.png')});
      await b.locator('#chart-open').click();
      await b.screenshot({path:path.join(captures,'lonelysail-encounter-mobile.png')});
      await b.locator('#chart .panel-close').click();
    }

    await place(b,east-88,north+3,1.4,0.35);
    const sailorShip=await b.evaluate(()=>sailQA.Boat.ship.id);
    await a.waitForFunction(({x,z,ship})=>{
      const pose=sailQA.EncounterVessel.sample();
      return pose?.ship===ship && Math.abs(sailQA.Globe.dx(pose.x-x))<3 &&
        Math.abs(pose.z-z)<3 && Math.abs(pose.heading-1.4)<.08 && Math.abs(pose.sail-.35)<.02;
    },{x:east-88,z:north+3,ship:sailorShip});
    const changedShip=await b.evaluate(()=>{
      const other=sailQA.FLEET.find(ship=>ship.id!==sailQA.Boat.ship.id);
      sailQA.UI.board(other);
      return other.id;
    });
    await a.waitForFunction(ship=>sailQA.EncounterVessel.sample()?.ship===ship,changedShip);

    await place(b,west+12000,north,1.4,0.35);
    await Promise.all([status(a,'searching'),status(b,'searching'),noPeer(a),noPeer(b)]);
    await place(b,east-65,north,0.8,0.65);
    await Promise.all([status(a,'connected'),status(b,'connected')]);
    await at(a,east-65,north);

    await b.context().setOffline(true);
    await status(b,'offline');
    await Promise.all([noPeer(a),noPeer(b)]);
    await b.context().setOffline(false);
    await Promise.all([status(a,'connected'),status(b,'connected')]);
    await Promise.all([at(a,east-65,north),at(b,west+55,north)]);

    await b.locator('#encounter-leave').click();
    await status(b,'idle');
    await Promise.all([noPeer(a),noPeer(b)]);
    await a.locator('#encounter-leave').click();
    await status(a,'idle');
    const stoppedCount=authCalls.length;
    await a.waitForTimeout(1700);
    assert.equal(authCalls.length,stoppedCount);
    assert.ok(signal.some(frame=>frame.type==='join' && frame.col===0));
    assert.ok(signal.some(frame=>frame.type==='join' && frame.col===31));
    assert.ok(signal.some(frame=>frame.type==='signal' && frame.description.type==='offer'));
    assert.ok(signal.some(frame=>frame.type==='signal' && frame.description.type==='answer'));
    assert.ok(signal.every(frame=>['join','signal','leave'].includes(frame.type) &&
      !Object.hasOwn(frame,'x') && !Object.hasOwn(frame,'z')));
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({direct:paths,signalFrames:signal.length,flows:['wrap','position','heading','ship','sail','interest-loss','reconnect','opt-out']}));
  } finally {
    await Promise.all([desktop.close(),mobile?.close()]);
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
