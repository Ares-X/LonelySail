'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {installReadback} = require('./qa-readback.cjs');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function ready(page,scene,ticking=false){
  await installReadback(page);
  await page.goto(game+'?'+(ticking?'':'test&')+'practice&seed=273&scene='+scene);
  await page.waitForFunction(()=>!!window.sailQA?.rendererReady && !sailQA.runtimeHalted);
  if(!ticking) await page.evaluate(()=>sailQA.render());
}
async function enter(page,touch=false){
  const act=key=>touch?page.locator(key).tap():page.locator(key).click();
  await act('#deck-tools-toggle'); await act('#cabin-open');
  await page.locator('#cabin-leave').waitFor();
}
async function lightSample(page){
  return page.evaluate(async()=>{
    sailQA.render();
    const size=48,{sceneTex}=sailQA.RT;
    const pixels=await readTexture(sceneTex,Math.floor(sceneTex.width*.64),Math.floor(sceneTex.height*.64)-size,size,size);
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
    assert.ok(await page.evaluate(()=>sailQA.Snd.cabinRain.buffer.numberOfChannels===2),'stereo roof rain is available offline');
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
    await page.waitForFunction(()=>sailQA.Snd.cabinRain.source?.buffer===sailQA.Snd.cabinRain.buffer && sailQA.Snd.cabinRain.gain.value>.18);
    const contact = await page.evaluate(async () => {
      const {Snd, Cam, mulberry32, voyageRandom} = sailQA;
      const first = voyageRandom(), previous = voyageRandom();
      const expected = mulberry32(273);
      let a = expected(), b = expected(), seen = false;
      for (let i = 0; i < 100000; i++) {
        if (a === first && b === previous) { seen = true; break; }
        a = b; b = expected();
      }
      if (!seen) throw Error('The fixed voyage random stream was not found');
      // Exercise the normal hull sound with the contact coordinates supplied by the simulation.
      const [x, y, z] = Cam.pos;
      Snd.slap({x:x+2, y:y-1, z, strength:1.4, entry:1.8, side:1}, .8);
      return voyageRandom() === expected();
    });
    assert.ok(contact, 'an audible hull contact must consume zero shared voyage draws');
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
    await page.waitForFunction(()=>sailQA.Cabin.active && sailQA.Snd.ctx?.state==='running'
      && sailQA.Snd.exterior.frequency.value<4000 && sailQA.Snd.exteriorLevel.gain.value<.7);
    assert.ok(await page.evaluate(()=>sailQA.Snd.medium.frequency.value>10000),
      'the cabin wall must leave sounds made inside the room clear');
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
    await page.waitForFunction(()=>!sailQA.Cabin.active && sailQA.Snd.exterior.frequency.value>5000);
    await desktop.close();

    const mobile=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true,
      deviceScaleFactor:1,reducedMotion:'reduce',offline:true});
    const phone=await mobile.newPage(); phone.on('pageerror',e=>errors.push(e.message));
    await ready(phone,'18');
    await enter(phone,true);
    await phone.waitForFunction(()=>sailQA.CabinFittings.lantern.mesh && sailQA.CabinFittings.spyglass.mesh);
    const controls=await phone.locator('#cabin-controls').boundingBox();
    assert.ok(controls.x>=0 && controls.x+controls.width<=393 && controls.y+controls.height<852);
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
