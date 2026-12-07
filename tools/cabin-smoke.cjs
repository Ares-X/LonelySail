'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;

async function ready(page,scene,ticking=false){
  await page.goto(game+'?'+(ticking?'':'test&')+'practice&scene='+scene);
  await page.waitForFunction(()=>!!window.GAME && !runtimeHalted);
  if(!ticking) await page.evaluate(()=>GAME.render());
}
async function enter(page,touch=false){
  const act=key=>touch?page.locator(key).tap():page.locator(key).click();
  await act('#deck-tools-toggle'); await act('#cabin-open');
  await page.locator('#cabin-leave').waitFor();
}
async function lightSample(page){
  return page.evaluate(()=>{
    GAME.render();
    const size=48,pixels=new Uint8Array(size*size*4);
    gl.readPixels(Math.floor(RT.w*.64),Math.floor(RT.h*.36),size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError())throw Error('cabin render returned a WebGL error');
    let sum=0;
    for(let i=0;i<pixels.length;i+=4)sum+=pixels[i]+pixels[i+1]+pixels[i+2];
    return sum;
  });
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const errors=[];
  try{
    const desktop=await browser.newContext({viewport:{width:960,height:540},offline:true});
    const page=await desktop.newPage(); page.on('pageerror',e=>errors.push(e.message));
    await ready(page,'18');
    const before=await page.evaluate(()=>({eye:Cam.pos.slice(),clock:S.simT,x:Weather.absX(),z:Weather.absZ()}));
    await enter(page);
    await page.waitForFunction(()=>CabinFittings.lantern.mesh && CabinFittings.spyglass.mesh);
    await page.waitForFunction(()=>Snd.ctx?.state==='running');
    assert.ok(await page.evaluate(()=>Snd.detailFoleyReady),'the roof recording is available offline');
    const voyage=await page.evaluate(initial=>{
      const points=[];
      for(let i=0;i<65;i++){GAME.step(1/60);points.push(Cam.pos.slice());}
      let furthestJump=0,previous=initial.eye;
      for(const point of points){
        furthestJump=Math.max(furthestJump,Math.hypot(...point.map((value,i)=>value-previous[i])));
        previous=point;
      }
      return {cabin:Cabin.active && Cabin.interior, local:M4.xform(Boat.inv,Cam.pos),
        desired:junkShelter.eye, dx:Math.hypot(Weather.absX()-initial.x,Weather.absZ()-initial.z),
        progress:S.simT-initial.clock, rain:Weather.cur.rain, shift:Cabin.shift,furthestJump};
    },before);
    assert.equal(voyage.cabin,true);
    assert.equal(voyage.shift,null);
    assert.ok(voyage.local.every((v,i)=>Math.abs(v-voyage.desired[i])<.001));
    assert.ok(voyage.dx>.25 && voyage.progress>1 && voyage.rain>.8);
    assert.ok(voyage.furthestJump<1.8,JSON.stringify(voyage));
    await page.waitForFunction(()=>Snd.cabinRain.source?.buffer===Snd.foley.rainCabin && Snd.cabinRain.gain.value>.18);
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
    const clock=await page.evaluate(()=>S.simT);
    await page.evaluate(()=>GAME.step(.1));
    assert.ok(await page.evaluate(t=>S.simT>t,clock),'the notebook does not stop the boat');
    await page.getByRole('button',{name:'保存手记'}).click();
    await page.locator('#cabin-notebook').waitFor({state:'hidden'});
    await page.keyboard.press('d');
    assert.equal(await page.evaluate(()=>Cabin.active || !!Cabin.shift),false,'steering immediately returns to the helm');
    await page.evaluate(()=>{for(let i=0;i<10;i++) GAME.step(1/60);});
    await page.waitForFunction(()=>Snd.cabinRain.gain.value<.005 && Snd.seaRainHeavy.gain.value>.11);

    await ready(page,'06',true);
    await enter(page);
    assert.equal(await page.locator('#cabin-steady').getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>Cabin.active && Snd.ctx?.state==='running' && Snd.medium.frequency.value<4000);
    await page.locator('#cabin-log').click();
    assert.equal(await page.locator('#cabin-log-text').inputValue(),'满舱雨声，海面还在走。');
    await page.keyboard.press('Escape');
    await page.locator('#cabin-notebook').waitFor({state:'hidden'});
    await page.keyboard.press('l');
    await page.locator('#deck-controls').waitFor();
    assert.equal(await page.evaluate(()=>Cabin.active),false);
    await enter(page);
    assert.equal(await page.evaluate(()=>DeckWalk.previousView),null,'entering the cabin clears the deck camera');
    await page.keyboard.press('Escape');
    await page.locator('#cabin-controls').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!Cabin.active && Snd.medium.frequency.value>5000);
    await desktop.close();

    const mobile=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true,
      deviceScaleFactor:1,reducedMotion:'reduce',offline:true});
    const phone=await mobile.newPage(); phone.on('pageerror',e=>errors.push(e.message));
    await ready(phone,'18');
    await enter(phone,true);
    await phone.waitForFunction(()=>CabinFittings.lantern.mesh && CabinFittings.spyglass.mesh);
    const controls=await phone.locator('#cabin-controls').boundingBox();
    assert.ok(controls.x>=0 && controls.x+controls.width<=393 && controls.y+controls.height<852);
    await phone.locator('#cabin-leave').tap();
    await phone.locator('#cabin-controls').waitFor({state:'hidden'});
    await ready(phone,'02');
    await enter(phone,true);
    assert.equal(await phone.evaluate(()=>Boat.ship.id==='sloop' && Cabin.active && !Cabin.interior),true);
    assert.equal(await phone.locator('#cabin-lamp').isVisible(),false,'an open boat uses its existing deck');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({storm: voyage, lamp:{lit,unlit}, portrait:controls}));
    await mobile.close();
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
