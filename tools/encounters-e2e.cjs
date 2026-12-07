// Two real browser WebRTC connections against an explicitly selected deployment.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium, devices} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const site=process.env.LONELYSAIL_ENCOUNTER_URL;
const captures=process.env.LONELYSAIL_ENCOUNTER_CAPTURES;
if (!site) throw new Error('Set LONELYSAIL_ENCOUNTER_URL to the staging site or a local test site.');

const west=-314112, east=-237312, north=56000;
const status=(page,state)=>page.waitForFunction(state=>document.querySelector('#chart-encounters').dataset.state===state,state);
const noPeer=page=>page.waitForFunction(()=>EncounterVessel.sample()===null);
const at=(page,x,z)=>page.waitForFunction(({x,z})=>{
  const pose=EncounterVessel.sample();
  return pose && Math.abs(Globe.dx(pose.x-x))<3 && Math.abs(pose.z-z)<3;
},{x,z});
async function place(page,x,z,heading,sail) {
  await page.evaluate(({x,z,heading,sail})=>{
    Waves.originX=x;
    Waves.originZ=z;
    Boat.x=Boat.z=0;
    Boat.model[12]=Boat.model[14]=0;
    Boat.heading=heading;
    Boat.area=sail;
    Cam.first=true;
    Islands.update(0);
    Waves.update(S.simT);
  },{x,z,heading,sail});
}
async function consent(page) {
  await page.locator('#chart-open').click();
  await page.locator('#chart-encounters summary').click();
  await page.locator('#encounter-toggle').click();
  await page.locator('#chart .panel-close').click();
}
async function stats(page) {
  return page.evaluate(async ()=>{
    const report=await EncounterWatch.network.getStats();
    if (!report) return null;
    const rows=[...report.values()];
    const link=rows.find(row=>row.type==='transport' && row.selectedCandidatePairId);
    const pair=link ? report.get(link.selectedCandidatePairId) :
      rows.find(row=>row.type==='candidate-pair' && row.nominated && row.state==='succeeded');
    const channel=rows.find(row=>row.type==='data-channel' && row.label==='lonelysail-pose-v1');
    return {local:report.get(pair?.localCandidateId)?.candidateType,
      remote:report.get(pair?.remoteCandidateId)?.candidateType,
      sent:channel?.messagesSent,received:channel?.messagesReceived};
  });
}

(async()=>{
  const launch={headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []};
  const desktop=await chromium.launch(launch);
  let mobile;
  try {
    mobile=await chromium.launch(launch);
    const a=await desktop.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
    const b=await mobile.newPage({...devices['Pixel 7'],reducedMotion:'reduce'});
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
    await Promise.all([a,b].map(page=>page.waitForFunction(()=>window.GAME && EncounterWatch.network,undefined,{timeout:45000})));
    assert.equal(authCalls.length,0);
    assert.equal(signal.length,0);

    await place(a,west+55,north,-Math.PI/2,0.8);
    await place(b,east-65,north,0.8,0.65);
    await Promise.all([consent(a),consent(b)]);
    await Promise.all([status(a,'connected'),status(b,'connected')]);
    await Promise.all([at(a,east-65,north),at(b,west+55,north)]);

    const paths=await Promise.all([a,b].map(stats));
    for (const selected of paths) {
      assert.ok(['host','srflx','prflx'].includes(selected.local),JSON.stringify(selected));
      assert.ok(['host','srflx','prflx'].includes(selected.remote),JSON.stringify(selected));
      assert.ok(selected.sent>0 && selected.received>0,JSON.stringify(selected));
    }

    // Aim the test camera at the real peer received across the wrapped seam.
    const drawn=await a.evaluate(()=>{
      Cam.pos=[18,8,-11];
      Cam.tgt=[-90,3,0];
      Cam.near=.1;
      Cam.updateMatrices(RT.w/RT.h);
      GAME.render();
      return [EncounterVessel.visible,gl.getError()];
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
    const sailorShip=await b.evaluate(()=>Boat.ship.id);
    await a.waitForFunction(({x,z,ship})=>{
      const pose=EncounterVessel.sample();
      return pose?.ship===ship && Math.abs(Globe.dx(pose.x-x))<3 &&
        Math.abs(pose.z-z)<3 && Math.abs(pose.heading-1.4)<.08 && Math.abs(pose.sail-.35)<.02;
    },{x:east-88,z:north+3,ship:sailorShip});
    const changedShip=await b.evaluate(()=>{
      const other=FLEET.find(ship=>ship.id!==Boat.ship.id);
      UI.board(other);
      return other.id;
    });
    await a.waitForFunction(ship=>EncounterVessel.sample()?.ship===ship,changedShip);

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
