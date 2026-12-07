/* Buy fittings in port, compare controlled sailing runs and strike the same charted reef. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test';
async function enterVoyage(page,entry=url) {
  await page.goto(entry);
  await waitForVoyageFrame(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
}
async function harbour(page) {
  await enterVoyage(page);
  await page.locator('#port-open').click();
  await page.locator('button[data-office="shipyard"]').click();
}
async function buy(page, part, expected) {
  await page.locator('[data-shipyard="'+part+'"]').click();
  await page.waitForFunction(coins=>sailQA.Ledger.state.coins===coins,expected);
}
async function wearDye(page,dye) {
  await page.locator('[data-shipyard="'+dye+'"]').click();
  await page.waitForFunction(id=>sailQA.Shipyard.fit(sailQA.Boat.ship.id).dye===id,dye);
}
async function sail(page, steering) {
  await enterVoyage(page,url+'&nostart');
  return page.evaluate(steer=>{
    // Repeat the same straight beam reach or short rudder input in calm water.
    sailQA.Islands.active=[];
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0); sailQA.Waves.surge=null; sailQA.Waves.setBound=0;
    sailQA.Waves.windAng=Math.PI/2;
    Object.assign(sailQA.Boat,{heading:0,area:steer?0:1,u:steer?3:1,v:0,yawRate:0,roll:0,rv:0,pitch:0,pv:0,
      y:0,vy:0,waterShip:null,rudder:0,autoTrim:true,airRig:null});
    for(let i=0;i<(steer?30:720);i++) {
      sailQA.Waves.update(i/60);
      sailQA.updateBoat(sailQA.Boat, 1/60,{steer:steer?1:0,sail:0,sheet:0},{...sailQA.Weather.cur,wind:steer?0:10,rain:0},{k:1,dir:0});
    }
    return steer?Math.abs(sailQA.Boat.heading):sailQA.Boat.u;
  },steering);
}
async function reef(page) {
  await enterVoyage(page,url+'&nostart');
  await page.evaluate(()=>{
    const island=sailQA.Islands.landmarks.find(i=>i.kind==='lighthouse'), ship=sailQA.Boat.ship;
    sailQA.Waves.originX=island.x; sailQA.Waves.originZ=island.z; sailQA.Islands.active=[island];
    const sections=sailQA.waterplanes.get(ship);
    // Find the first south-shore contact with the actual keel and depth survey.
    for(let z=-2*island.R;z<0;z+=.1) {
      const hit=sailQA.keelContact(0,z,0,1,ship,sections);
      if (!hit || hit.nz<.6) continue;
      Object.assign(sailQA.Boat,{x:0,z,heading:0,u:5,v:0,yawRate:0,ground:0,area:0,rudder:0,waterShip:null});
      sailQA.updateBoat(sailQA.Boat, 1/60,{steer:0,sail:0,sheet:0},sailQA.Weather.cur,{k:1,dir:0});
      if (sailQA.Boat.ground>0) return;
    }
    throw Error('Did not hit the surveyed reef');
  });
  await page.waitForFunction(()=>sailQA.Shipyard.fit(sailQA.Boat.ship.id).condition<100);
  return page.evaluate(()=>sailQA.Shipyard.fit(sailQA.Boat.ship.id).condition);
}
async function dockPixels(page) {
  // Render the equipped mesh with the same camera, time and lighting for both frames.
  return page.evaluate(()=>{
    const size=240, fb=sailQA.gl.createFramebuffer(), color=sailQA.gl.createRenderbuffer(), depth=sailQA.gl.createRenderbuffer();
    sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,fb);
    for(const [buffer,format,attachment] of [[color,sailQA.gl.SRGB8_ALPHA8,sailQA.gl.COLOR_ATTACHMENT0],[depth,sailQA.gl.DEPTH_COMPONENT16,sailQA.gl.DEPTH_ATTACHMENT]]) {
      sailQA.gl.bindRenderbuffer(sailQA.gl.RENDERBUFFER,buffer); sailQA.gl.renderbufferStorage(sailQA.gl.RENDERBUFFER,format,size,size);
      sailQA.gl.framebufferRenderbuffer(sailQA.gl.FRAMEBUFFER,attachment,sailQA.gl.RENDERBUFFER,buffer);
    }
    sailQA.drawDockedShip(sailQA.Boat.ship,fb,size,size);
    const pixels=new Uint8Array(size*size*4); sailQA.gl.readPixels(0,0,size,size,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,pixels);
    sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null); sailQA.gl.deleteFramebuffer(fb); sailQA.gl.deleteRenderbuffer(color); sailQA.gl.deleteRenderbuffer(depth);
    if (sailQA.gl.getError() || sailQA.gl.isContextLost()) throw Error('WebGL error');
    return Array.from(pixels);
  });
}
async function reopenAfterPreviewFailure(page) {
  const shadowWarnings=[];
  page.on('console',message=>{
    if (message.text().includes('READ-usage buffer was written, then fenced')) shadowWarnings.push(message.text());
  });
  await enterVoyage(page);
  await page.evaluate(()=>{
    const copy=sailQA.gl.getBufferSubData;
    sailQA.gl.getBufferSubData=function(){
      sailQA.gl.getBufferSubData=copy;
      throw Error('forced preview transfer failure');
    };
  });
  const failure=page.waitForEvent('console',{predicate:m=>m.text().includes('forced preview transfer failure')});
  await page.keyboard.press('b');
  await failure;
  assert.ok(await page.evaluate(()=>[sailQA.gl.READ_FRAMEBUFFER_BINDING, sailQA.gl.DRAW_FRAMEBUFFER_BINDING, sailQA.gl.PIXEL_PACK_BUFFER_BINDING]
    .every(binding=>sailQA.gl.getParameter(binding)===null)), 'Failed preview left WebGL bindings active');
  await page.locator('#fleet .panel-close').click();

  await page.evaluate(()=>{
    const trace=window.dockTransferTrace={queued:0, copied:0, seaFrames:0, invalid:[]};
    const read=sailQA.gl.readPixels, poll=sailQA.gl.clientWaitSync, copy=sailQA.gl.getBufferSubData, drawSea=sailQA.render;
    let ready=false;
    sailQA.gl.readPixels=function(...args){
      if (args[6]!==0 || !sailQA.gl.getParameter(sailQA.gl.PIXEL_PACK_BUFFER_BINDING)) trace.invalid.push('synchronous pixel read');
      trace.queued++; ready=false;
      return read.apply(this,args);
    };
    sailQA.gl.clientWaitSync=function(...args){
      const result=poll.apply(this,args);
      ready=result===sailQA.gl.ALREADY_SIGNALED || result===sailQA.gl.CONDITION_SATISFIED;
      if (args[2]!==0) trace.invalid.push('blocking fence poll');
      return result;
    };
    sailQA.gl.getBufferSubData=function(...args){
      if (!ready || args[0]!==sailQA.gl.PIXEL_PACK_BUFFER) trace.invalid.push('copy before fence');
      trace.copied++; ready=false;
      return copy.apply(this,args);
    };
    sailQA.render=(...args)=>{ trace.seaFrames++; return drawSea(...args); };
  });
  await page.keyboard.press('b');
  await page.waitForFunction(()=>document.querySelectorAll('#fleet canvas[data-drawn]').length===sailQA.FLEET.length);
  const {count, trace, silhouettes}=await page.evaluate(()=>({count:sailQA.FLEET.length, trace:dockTransferTrace,
    silhouettes:[...document.querySelectorAll('#fleet canvas')].every(card=>{
      const {data}=card.getContext('2d').getImageData(0,0,card.width,card.height);
      return data[3]===0 && data.some((value,index)=>index%4===3 && value===255);
    }),
  }));
  assert.deepEqual(trace,{queued:count, copied:count, seaFrames:0, invalid:[]});
  assert.ok(silhouettes,'All previews preserve a visible ship against a transparent background');
  assert.deepEqual(shadowWarnings,[],'Each queued transfer gets a fresh PBO store');
  assert.equal(await page.evaluate(()=>sailQA.gl.getError()),0);
}
async function main() {
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:900,height:640}}), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await reopenAfterPreviewFailure(page);
    const baseTurn=await sail(page,true), baseSpeed=await sail(page,false);
    await harbour(page);
    const original=await dockPixels(page);
    await buy(page,'helm',102); await buy(page,'rig',78); await buy(page,'indigo',50); await buy(page,'helm',18);
    assert.ok(await page.locator('[data-shipyard="hull"]').isDisabled());
    const blue=await dockPixels(page);
    let coloured=0;
    for(let i=0;i<blue.length;i+=4) if(original[i]-blue[i]>12 && blue[i+2]-blue[i]>8) coloured++;
    assert.ok(coloured>50,'Blue canvas covers visible sail pixels: '+coloured);
    // Restoring a voyage can change its sky. Compare the original cloth in the same rendered light.
    await wearDye(page,'original');
    assert.ok(Buffer.from(await dockPixels(page)).equals(Buffer.from(original)),'Original cloth pixels must be restored');
    await wearDye(page,'indigo');
    const newTurn=await sail(page,true), newSpeed=await sail(page,false);
    assert.ok(newTurn>baseTurn*1.06,'Rudder must turn a moving boat faster');
    assert.ok(newSpeed>baseSpeed*1.015,'Tuned rig must sail faster on the same reach');
    await harbour(page);
    assert.equal(await page.evaluate(()=>sailQA.Shipyard.fit(sailQA.Boat.ship.id).dye),'indigo');
    await wearDye(page,'original');
    assert.equal(await page.evaluate(()=>sailQA.Shipyard.fit(sailQA.FLEET.find(ship=>ship!==sailQA.Boat.ship).id).rig),0,
      'Fittings belong to the purchased hull');
    const plainCondition=await reef(page);
    // A second captain can spend the same starting balance on protection and repair.
    const other=await browser.newPage(); other.on('pageerror',e=>errors.push(e.message));
    await harbour(other); await buy(other,'hull',100);
    const strongCondition=await reef(other);
    assert.ok(strongCondition>plainCondition,'Stronger planks must take less damage at the same speed');
    await harbour(other);
    const repair=await other.evaluate(()=>sailQA.Shipyard.repairPrice(sailQA.Shipyard.fit(sailQA.Boat.ship.id).condition));
    await buy(other,'repair',100-repair);
    assert.equal(await other.evaluate(()=>sailQA.Shipyard.fit(sailQA.Boat.ship.id).condition),100);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({baseTurn,newTurn,baseSpeed,newSpeed,plainCondition,strongCondition,coloured,repair}));
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
