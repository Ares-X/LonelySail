/* Buy fittings in port, compare controlled sailing runs and strike the same charted reef. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const url = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href+'?test';
async function harbour(page) {
  await page.goto(url);
  await page.evaluate(()=>Ledger.ready.then(()=>true));
  await page.locator('#port-open').click();
  await page.locator('button[data-office="shipyard"]').click();
}
async function buy(page, part, expected) {
  await page.locator('[data-shipyard="'+part+'"]').click();
  await page.waitForFunction(coins=>Ledger.state.coins===coins,expected);
}
async function sail(page, steering) {
  await page.goto(url+'&nostart');
  await page.evaluate(()=>Ledger.ready.then(()=>true));
  return page.evaluate(steer=>{
    // Repeat the same straight beam reach or short rudder input in calm water.
    Islands.active=[];
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0); Waves.surge=null; Waves.setBound=0;
    Waves.windAng=Math.PI/2;
    Object.assign(Boat,{heading:0,area:steer?0:1,u:steer?3:1,v:0,yawRate:0,roll:0,rv:0,pitch:0,pv:0,
      y:0,vy:0,waterShip:null,rudder:0,autoTrim:true,airRig:null});
    for(let i=0;i<(steer?30:720);i++) {
      Waves.update(i/60);
      Boat.update(1/60,{steer:steer?1:0,sail:0,sheet:0},{...Weather.cur,wind:steer?0:10,rain:0},{k:1,dir:0});
    }
    return steer?Math.abs(Boat.heading):Boat.u;
  },steering);
}
async function reef(page) {
  await page.goto(url+'&nostart');
  await page.evaluate(()=>Ledger.ready.then(()=>true));
  await page.evaluate(()=>{
    const island=Islands.landmarks.find(i=>i.kind==='lighthouse'), ship=Boat.ship;
    Waves.originX=island.x; Waves.originZ=island.z; Islands.active=[island];
    const sections=waterplanes.get(ship);
    // Find the first south-shore contact with the actual keel and depth survey.
    for(let z=-2*island.R;z<0;z+=.1) {
      const hit=keelContact(0,z,0,1,ship,sections);
      if (!hit || hit.nz<.6) continue;
      Object.assign(Boat,{x:0,z,heading:0,u:5,v:0,yawRate:0,ground:0,area:0,rudder:0,waterShip:null});
      Boat.update(1/60,{steer:0,sail:0,sheet:0},Weather.cur,{k:1,dir:0});
      if (Boat.ground>0) return;
    }
    throw Error('Did not hit the surveyed reef');
  });
  await page.waitForFunction(()=>Shipyard.fit(Boat.ship.id).condition<100);
  return page.evaluate(()=>Shipyard.fit(Boat.ship.id).condition);
}
async function dockPixels(page) {
  // Render the equipped mesh with the same camera, time and lighting for both frames.
  return page.evaluate(()=>{
    const size=240, fb=gl.createFramebuffer(), color=gl.createRenderbuffer(), depth=gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    for(const [buffer,format,attachment] of [[color,gl.SRGB8_ALPHA8,gl.COLOR_ATTACHMENT0],[depth,gl.DEPTH_COMPONENT16,gl.DEPTH_ATTACHMENT]]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer); gl.renderbufferStorage(gl.RENDERBUFFER,format,size,size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,buffer);
    }
    drawDockedShip(Boat.ship,fb,size,size);
    const pixels=new Uint8Array(size*size*4); gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(color); gl.deleteRenderbuffer(depth);
    if (gl.getError() || gl.isContextLost()) throw Error('WebGL error');
    return Array.from(pixels);
  });
}
async function reopenAfterPreviewFailure(page) {
  await page.goto(url);
  await page.evaluate(()=>{
    const sync=gl.fenceSync;
    gl.fenceSync=function(){
      gl.fenceSync=sync;
      throw Error('forced preview fence failure');
    };
  });
  const failure=page.waitForEvent('console',{predicate:m=>m.text().includes('forced preview fence failure')});
  await page.keyboard.press('b');
  await failure;
  assert.equal(await page.evaluate(()=>gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)),null);
  await page.locator('#fleet .panel-close').click();
  await page.keyboard.press('b');
  // Each card blits, then redraws the whole sea. Software WebGL needs about ten seconds a hull.
  await page.waitForFunction(()=>document.querySelectorAll('#fleet canvas[data-drawn]').length===FLEET.length,null,{timeout:120000});
  assert.equal(await page.evaluate(()=>gl.getError()),0);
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
    await buy(page,'helm',84); await buy(page,'rig',36); await buy(page,'indigo',8);
    assert.ok(await page.locator('[data-shipyard="hull"]').isDisabled());
    const blue=await dockPixels(page);
    let coloured=0;
    for(let i=0;i<blue.length;i+=4) if(original[i]-blue[i]>12 && blue[i+2]-blue[i]>8) coloured++;
    assert.ok(coloured>50,'Blue canvas covers visible sail pixels: '+coloured);
    const newTurn=await sail(page,true), newSpeed=await sail(page,false);
    assert.ok(newTurn>baseTurn*1.06,'Rudder must turn a moving boat faster');
    assert.ok(newSpeed>baseSpeed*1.015,'Tuned rig must sail faster on the same reach');
    await harbour(page);
    await page.locator('[data-shipyard="original"]').click();
    await page.waitForFunction(()=>Shipyard.fit(Boat.ship.id).dye==='original');
    assert.deepEqual(await dockPixels(page),original);
    assert.equal(await page.evaluate(()=>Shipyard.fit('junk').rig),0,'Fittings belong to the purchased hull');
    const plainCondition=await reef(page);
    // A second captain can spend the same starting balance on protection and repair.
    const other=await browser.newPage(); other.on('pageerror',e=>errors.push(e.message));
    await harbour(other); await buy(other,'hull',80);
    const strongCondition=await reef(other);
    assert.ok(strongCondition>plainCondition,'Stronger planks must take less damage at the same speed');
    await harbour(other);
    const repair=await other.evaluate(()=>Shipyard.repairPrice(Shipyard.fit(Boat.ship.id).condition));
    await buy(other,'repair',80-repair);
    assert.equal(await other.evaluate(()=>Shipyard.fit(Boat.ship.id).condition),100);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({baseTurn,newTurn,baseSpeed,newSpeed,plainCondition,strongCondition,coloured,repair}));
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
