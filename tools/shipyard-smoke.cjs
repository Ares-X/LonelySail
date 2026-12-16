/* Buy fittings in port, compare controlled sailing runs and strike the same charted reef. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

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
  // The fleet card is the equipped ship's preview, drawn with fixed camera, time and light.
  return page.evaluate(async()=>{
    const panel=document.getElementById('fleet'), id=sailQA.Boat.ship.id;
    panel.show(); sailQA.showDockModels();
    const card=panel.querySelector('[data-ship="'+id+'"] canvas');
    while(card.dataset.drawn!==sailQA.Shipyard.fit(id).dye) await new Promise(requestAnimationFrame);
    const {data}=card.getContext('2d').getImageData(0,0,card.width,card.height);
    panel.close();
    return Array.from(data);
  });
}
async function main() {
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:900,height:640}}), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const baseTurn=await sail(page,true), baseSpeed=await sail(page,false);
    await harbour(page);
    await buy(page,'helm',102); await buy(page,'rig',78); await buy(page,'indigo',50); await buy(page,'helm',18);
    assert.ok(await page.locator('[data-shipyard="hull"]').isDisabled());
    // Cards are cropped to the silhouette, so compare the same fittings with and without dye.
    await wearDye(page,'original');
    const original=await dockPixels(page);
    await wearDye(page,'indigo');
    const blue=await dockPixels(page);
    let coloured=0;
    for(let i=0;i<blue.length;i+=4) if(original[i]-blue[i]>12 && blue[i+2]-blue[i]>8) coloured++;
    assert.ok(coloured>50,'Blue canvas covers visible sail pixels: '+coloured);
    // Restoring a voyage can change its sky. Compare the original cloth in the same rendered light.
    await wearDye(page,'original');
    // The card is a scaled 2D copy of the GPU render, so allow one level of rounding.
    const restored=await dockPixels(page);
    assert.ok(restored.every((value,index)=>Math.abs(value-original[index])<=1),'Original cloth pixels must be restored');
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
    const prices=await other.evaluate(()=>sailQA.FLEET.map(ship=>[ship.grade,sailQA.Shipyard.repairPrice(40,ship)]));
    for(const [grade,price] of prices) assert.equal(price,[0,14,25,37,54][grade],'Ship grade '+grade);
    const repair=Math.ceil((100-strongCondition)*.225);
    assert.equal(await other.locator('[data-shipyard="repair"]').textContent(),'修理 · '+repair+' 银币');
    await buy(other,'repair',100-repair);
    assert.equal(await other.evaluate(()=>sailQA.Ledger.state.finance.entries[0].amount),-repair);
    assert.ok(await other.locator('[data-shipyard="repair"]').isDisabled());
    assert.equal(await other.evaluate(()=>sailQA.Shipyard.fit(sailQA.Boat.ship.id).condition),100);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({baseTurn,newTurn,baseSpeed,newSpeed,plainCondition,strongCondition,coloured,repair}));
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
