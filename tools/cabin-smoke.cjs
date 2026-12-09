'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function ready(page,scene,ticking=false){
  await page.goto(game+'?'+(ticking?'':'test&')+'practice&scene='+scene);
  await page.waitForFunction(()=>!!window.sailQA?.rendererReady && !sailQA.runtimeHalted);
  if(!ticking) await page.evaluate(()=>sailQA.render());
}
async function enter(page,touch=false){
  const act=key=>touch?page.locator(key).tap():page.locator(key).click();
  await act('#deck-tools-toggle'); await act('#cabin-open');
  await page.locator('#cabin-leave').waitFor();
}
async function lightSample(page){
  return page.evaluate(()=>{
    sailQA.render();
    const size=48,pixels=new Uint8Array(size*size*4);
    sailQA.gl.readPixels(Math.floor(sailQA.RT.w*.64),Math.floor(sailQA.RT.h*.36),size,size,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,pixels);
    if(sailQA.gl.getError())throw Error('cabin render returned a WebGL error');
    let sum=0;
    for(let i=0;i<pixels.length;i+=4)sum+=pixels[i]+pixels[i+1]+pixels[i+2];
    return sum;
  });
}
(async()=>{
  const browser=await launchBrowser();
  const errors=[];
  try{
    const desktop=await browser.newContext({viewport:{width:960,height:540},offline:true});
    const page=await desktop.newPage(); page.on('pageerror',e=>errors.push(e.message));
    await ready(page,'18');
    const before=await page.evaluate(()=>({eye:sailQA.Cam.pos.slice(),clock:sailQA.S.simT,x:sailQA.Weather.absX(),z:sailQA.Weather.absZ()}));
    await enter(page);
    await page.waitForFunction(()=>sailQA.CabinFittings.lantern.mesh && sailQA.CabinFittings.spyglass.mesh);
    await page.waitForFunction(()=>sailQA.Snd.ctx?.state==='running');
    assert.ok(await page.evaluate(()=>sailQA.Snd.detailFoleyReady),'the roof recording is available offline');
    const voyage=await page.evaluate(initial=>{
      const points=[];
      for(let i=0;i<65;i++){sailQA.step(1/60);points.push(sailQA.Cam.pos.slice());}
      let furthestJump=0,previous=initial.eye;
      for(const point of points){
        furthestJump=Math.max(furthestJump,Math.hypot(...point.map((value,i)=>value-previous[i])));
        previous=point;
      }
      return {cabin:sailQA.Cabin.active && sailQA.Cabin.interior, local:sailQA.M4.xform(sailQA.Boat.inv,sailQA.Cam.pos),
        desired:sailQA.junkShelter.eye, dx:Math.hypot(sailQA.Weather.absX()-initial.x,sailQA.Weather.absZ()-initial.z),
        progress:sailQA.S.simT-initial.clock, rain:sailQA.Weather.cur.rain, shift:sailQA.Cabin.shift,furthestJump};
    },before);
    assert.equal(voyage.cabin,true);
    assert.equal(voyage.shift,null);
    assert.ok(voyage.local.every((v,i)=>Math.abs(v-voyage.desired[i])<.001));
    assert.ok(voyage.dx>.25 && voyage.progress>1 && voyage.rain>.8);
    assert.ok(voyage.furthestJump<1.8,JSON.stringify(voyage));
    await page.waitForFunction(()=>sailQA.Snd.cabinRain.source?.buffer===sailQA.Snd.foley.rainCabin && sailQA.Snd.cabinRain.gain.value>.18);
    const lit=await lightSample(page);
    await page.locator('#cabin-lamp').click();
    const unlit=await lightSample(page);
    assert.ok(lit>unlit*1.035,JSON.stringify({lit,unlit}));
    await page.locator('#cabin-lamp').click();
    await page.locator('#cabin-steady').click();
    assert.equal(await page.locator('#cabin-steady').getAttribute('aria-pressed'),'true');
    await page.locator('#cabin-seat').click();
    assert.equal(await page.locator('#cabin-seat').getAttribute('aria-pressed'),'true');
    await page.locator('#cabin-log').click();
    await page.locator('#cabin-log-text').fill('满舱雨声，海面还在走。');
    const clock=await page.evaluate(()=>sailQA.S.simT);
    await page.evaluate(()=>sailQA.step(.1));
    assert.ok(await page.evaluate(t=>sailQA.S.simT>t,clock),'the notebook does not stop the boat');
    await page.getByRole('button',{name:'保存手记'}).click();
    await page.locator('#cabin-notebook').waitFor({state:'hidden'});
    await page.keyboard.press('d');
    assert.equal(await page.evaluate(()=>sailQA.Cabin.active || !!sailQA.Cabin.shift),false,'steering immediately returns to the helm');
    await page.evaluate(()=>{for(let i=0;i<10;i++) sailQA.step(1/60);});
    await page.waitForFunction(()=>sailQA.Snd.cabinRain.gain.value<.005 && sailQA.Snd.seaRainHeavy.gain.value>.11);

    await ready(page,'06',true);
    await enter(page);
    assert.equal(await page.locator('#cabin-steady').getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>sailQA.Cabin.active && sailQA.Snd.ctx?.state==='running' && sailQA.Snd.medium.frequency.value<4000);
    await page.locator('#cabin-log').click();
    assert.equal(await page.locator('#cabin-log-text').inputValue(),'满舱雨声，海面还在走。');
    await page.keyboard.press('Escape');
    await page.locator('#cabin-notebook').waitFor({state:'hidden'});
    await page.keyboard.press('l');
    await page.locator('#deck-controls').waitFor();
    assert.equal(await page.evaluate(()=>sailQA.Cabin.active),false);
    await enter(page);
    assert.equal(await page.evaluate(()=>sailQA.DeckWalk.previousView),null,'entering the cabin clears the deck camera');
    await page.keyboard.press('Escape');
    await page.locator('#cabin-controls').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!sailQA.Cabin.active && sailQA.Snd.medium.frequency.value>5000);
    await desktop.close();

    const mobile=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true,
      deviceScaleFactor:1,reducedMotion:'reduce',offline:true});
    const phone=await mobile.newPage(); phone.on('pageerror',e=>errors.push(e.message));
    await ready(phone,'18');
    await enter(phone,true);
    await phone.waitForFunction(()=>sailQA.CabinFittings.lantern.mesh && sailQA.CabinFittings.spyglass.mesh);
    const controls=await phone.locator('#cabin-controls').boundingBox();
    assert.ok(controls.x>=0 && controls.x+controls.width<=393 && controls.y+controls.height<852);
    const instruments=await phone.locator('#instruments').boundingBox(), trim=await phone.locator('#sail-trim').boundingBox();
    assert.ok(controls.y+controls.height<=Math.min(instruments.y,trim.y),JSON.stringify({controls,instruments,trim}));
    await phone.locator('#cabin-leave').tap();
    await phone.locator('#cabin-controls').waitFor({state:'hidden'});
    await ready(phone,'02');
    await enter(phone,true);
    assert.equal(await phone.evaluate(()=>sailQA.Boat.ship.id==='sloop' && sailQA.Cabin.active && !sailQA.Cabin.interior),true);
    assert.equal(await phone.locator('#cabin-lamp').isVisible(),false,'an open boat uses its existing deck');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({storm: voyage, lamp:{lit,unlit}, portrait:controls}));
    await mobile.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
