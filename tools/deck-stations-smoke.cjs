// Drive deck stations through the same controls a desktop or touch player uses.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;
const captureDir=process.env.DECK_CAPTURE_DIR;

function station(page, name) {
  return page.locator('[data-deck-station="'+name+'"]');
}

async function capture(page,name) {
  if(captureDir) await page.screenshot({path:path.join(captureDir,name+'.png')});
}

async function desktop(browser) {
  const page=await browser.newPage({viewport:{width:810,height:510}});
  const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.goto(game);
    await page.locator('#launch').click();
    await page.keyboard.press('l');
    await station(page,'helm').waitFor();
    assert.equal(await page.evaluate(()=>Snd.detailFoleyReady),true,'deck recordings decode after launch');
    await page.evaluate(()=>{
      const play=Snd.playFoley;
      window.deckSteps=[];
      Snd.playFoley=function(name,...args) {
        const source=play.call(this,name,...args);
        if(source && name.startsWith('deckStep')) deckSteps.push(name);
        return source;
      };
      Boat.wet=0;
    });
    await station(page,'bow').click();
    await page.waitForFunction(()=>DeckWalk.station==='bow' && !DeckWalk.cut);
    assert.equal(await station(page,'bow').getAttribute('aria-pressed'),'true');
    const dry=await page.evaluate(()=>deckSteps.slice());
    assert.ok(dry.length>=2 && dry.every(name=>name.startsWith('deckStepDry')));
    assert.ok(dry.every((name,i)=>i===0 || name!==dry[i-1]),'dry footfalls change from step to step');
    await station(page,'bow').click();
    assert.equal(await page.evaluate(()=>deckSteps.length),dry.length,'the current station is silent');
    await capture(page,'desktop-bow');
    const fov=await page.evaluate(()=>Cam.fov);
    await page.locator('#deck-glass').click();
    await page.waitForFunction(fov=>Cam.fov<fov*.65,fov);
    assert.ok(Math.abs(Math.tan(fov/2)/Math.tan(await page.evaluate(()=>Cam.fov/2))-3)<.001);
    await capture(page,'desktop-spyglass');

    await page.locator('#deck-seat').click();
    await page.waitForFunction(()=>DeckWalk.eyeHeight<1);
    const before=await page.evaluate(()=>Cam.yawOff);
    await page.mouse.move(300,253); await page.mouse.down(); await page.mouse.move(400,273); await page.mouse.up();
    assert.ok(Math.abs(await page.evaluate(()=>Cam.yawOff)-before)>.3);
    await page.evaluate(()=>{Boat.wet=.95;});
    await page.keyboard.press('d');
    assert.equal(await page.evaluate(()=>DeckWalk.station),'helm');
    const wet=await page.evaluate(n=>deckSteps.slice(n),dry.length);
    assert.ok(wet.length>=2 && wet.every(name=>name.startsWith('deckStepWet')));
    assert.ok(wet.every((name,i)=>i===0 || name!==wet[i-1]),'wet footfalls change from step to step');
    assert.equal(await page.locator('#deck-glass').getAttribute('aria-pressed'),'false');
    await page.locator('#deck-light').click();
    await page.waitForFunction(()=>S.lanternOn===1);
    await page.locator('#deck-light').click();
    await page.waitForFunction(()=>S.lanternOn===0);
    await page.locator('#deck-light').click();
    assert.equal(await page.evaluate(()=>DeckWalk.lantern),null);
    await page.keyboard.press('f');
    await page.locator('#deck-controls').waitFor({state:'hidden'});
    assert.notEqual(await page.evaluate(()=>Fishing.phase),'off');
    await page.keyboard.press('f');
    await page.locator('#deck-controls').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>Cam.mode),0);
    assert.equal(await page.evaluate(()=>gl.getError()),0);
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}

async function environments(browser) {
  const page=await browser.newPage({viewport:{width:650,height:430},reducedMotion:'reduce'});
  try {
    for(const scene of ['02','04','09']) {
      await page.goto(game+'?test&practice&scene='+scene);
      await page.waitForFunction(()=>window.GAME && !startupPrograms);
      const measurements=await page.evaluate(()=>{
        const output=[];
        for(const hull of FLEET) {
          if(Boat.ship!==hull) UI.board(hull);
          DeckWalk.toggle();
          for(const station of ['helm','bow','mast','stern']) {
            DeckWalk.move(station);
            const distances=[];
            for(let i=0;i<30;i++){
              GAME.step(1/30);
              distances.push(Cam.pos[1]-Waves.height(Cam.pos[0],Cam.pos[2]));
            }
            if(station!=='helm'){
              DeckWalk.sitting=true;
              GAME.step(1/30);
              const point=vessel.deckStations[station].foot;
              const [,deckY]=M4.xform(Boat.model,point);
              if(Cam.pos[1]<deckY+.60) throw Error(hull.id+' '+station+' submerged');
            }
            output.push({ship:hull.id,station,clearance:Math.min(...distances),up:Cam.up[1]});
          }
          DeckWalk.close();
        }
        GAME.render();
        return {output,error:gl.getError()};
      });
      assert.equal(measurements.error,0);
      for(const {ship,station,clearance,up} of measurements.output) {
        assert.ok(clearance>=.4199,ship+' '+station+' eye above the sea');
        assert.equal(up,1,ship+' '+station+' respects reduced motion');
      }
      console.log(scene,measurements.output.length+' deck views',Math.min(...measurements.output.map(row=>row.clearance)).toFixed(2)+' m above water');
    }
  } finally {await page.close();}
}

async function touch(browser){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try {
    await page.goto(game+'?test');
    await page.locator('#launch').tap();
    await page.locator('#chart-open').tap(); await page.locator('#chart-coasts').tap();
    await page.getByRole('button',{name:/灯岬港/}).tap(); await page.locator('#passage-start').tap();
    await page.locator('#deck-tools-toggle').tap(); await page.locator('#deck-walk').tap();
    await station(page,'mast').tap();
    await page.evaluate(()=>{advanceFrame(.04); GAME.render();});
    assert.equal(await page.evaluate(()=>[PassagePilot.target.id,DeckWalk.station].join(' ')),'cape mast');
    const route=await page.locator('#route').boundingBox(), controls=await page.locator('#deck-controls').boundingBox();
    assert.ok(route.y+route.height<=controls.y && controls.x+controls.width<=390);
    const client=await page.context().newCDPSession(page);
    const touch=(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:310}]:[]});
    const start=await page.evaluate(()=>Cam.yawOff);
    await touch('touchStart',190); await touch('touchMove',270); await touch('touchEnd');
    assert.ok(Math.abs(await page.evaluate(()=>Cam.yawOff)-start)>.3);
    await capture(page,'touch-mast');
    await page.locator('#deck-hide-hud').tap();
    assert.ok(await page.locator('#deck-show-hud').isVisible());
    await capture(page,'touch-hud-hidden');
    await page.locator('#deck-show-hud').tap();
    assert.ok(await page.locator('#deck-controls').isVisible());
    await page.locator('#passage-helm').tap();
    assert.equal(await page.evaluate(()=>[PassagePilot.target,DeckWalk.previousView].every(value=>!value)),true);
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {await desktop(browser); await touch(browser); await environments(browser);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
