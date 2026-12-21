// Drive deck stations through the same controls a desktop or touch player uses.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {launchBrowser} = require('./browser.cjs');
const game=qaGameURL(process.argv[2]);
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
    // The opening is one of seven live harbour passages; keep the seeded noon breeze.
    await page.goto(game+'?seed=154');
    await page.locator('#launch').click();
    // A key sent before the scene has its resources is only queued as a departure.
    await waitForVoyageFrame(page);
    await page.keyboard.press('l');
    await station(page,'helm').waitFor();
    assert.equal(await page.evaluate(()=>sailQA.Snd.detailFoleyReady),true,'deck recordings decode after launch');
    await page.evaluate(()=>{
      const play=sailQA.Snd.playFoley;
      window.deckSteps=[];
      sailQA.Snd.playFoley=function(name,...args) {
        const source=play.call(this,name,...args);
        if(source && name.startsWith('deckStep')) deckSteps.push(name);
        return source;
      };
      sailQA.Boat.wet=0;
    });
    await station(page,'bow').click();
    await page.waitForFunction(()=>sailQA.DeckWalk.station==='bow' && !sailQA.DeckWalk.cut);
    assert.equal(await station(page,'bow').getAttribute('aria-pressed'),'true');
    const dry=await page.evaluate(()=>deckSteps.slice());
    assert.ok(dry.length>=2 && dry.every(name=>name.startsWith('deckStepDry')));
    assert.ok(dry.every((name,i)=>i===0 || name!==dry[i-1]),'dry footfalls change from step to step');
    await station(page,'bow').click();
    assert.equal(await page.evaluate(()=>deckSteps.length),dry.length,'the current station is silent');
    await capture(page,'desktop-bow');
    const fov=await page.evaluate(()=>sailQA.Cam.fov);
    await page.locator('#deck-glass').click();
    await page.waitForFunction(fov=>sailQA.Cam.fov<fov*.65,fov);
    assert.ok(Math.abs(Math.tan(fov/2)/Math.tan(await page.evaluate(()=>sailQA.Cam.fov/2))-3)<.001);
    await capture(page,'desktop-spyglass');

    await page.locator('#deck-seat').click();
    await page.waitForFunction(()=>sailQA.DeckWalk.eyeHeight<1);
    const before=await page.evaluate(()=>sailQA.Cam.yawOff);
    // The left half of this viewport carries the seat and glass controls.
    assert.ok(await page.evaluate(()=>document.elementFromPoint(500,253)===sailQA.canvas));
    await page.mouse.move(500,253); await page.mouse.down(); await page.mouse.move(600,273); await page.mouse.up();
    assert.ok(Math.abs(await page.evaluate(()=>sailQA.Cam.yawOff)-before)>.3);
    await page.evaluate(()=>{sailQA.Boat.wet=.95;});
    await page.keyboard.press('d');
    assert.equal(await page.evaluate(()=>sailQA.DeckWalk.station),'helm');
    const wet=await page.evaluate(n=>deckSteps.slice(n),dry.length);
    assert.ok(wet.length>=2 && wet.every(name=>name.startsWith('deckStepWet')));
    assert.ok(wet.every((name,i)=>i===0 || name!==wet[i-1]),'wet footfalls change from step to step');
    assert.equal(await page.locator('#deck-glass').getAttribute('aria-pressed'),'false');
    await page.locator('#deck-light').click();
    await page.waitForFunction(()=>sailQA.S.lanternOn===1);
    await page.locator('#deck-light').click();
    await page.waitForFunction(()=>sailQA.S.lanternOn===0);
    await page.locator('#deck-light').click();
    assert.equal(await page.evaluate(()=>sailQA.DeckWalk.lantern),null);
    await page.keyboard.press('f');
    await page.locator('#deck-controls').waitFor({state:'hidden'});
    assert.notEqual(await page.evaluate(()=>sailQA.Fishing.phase),'off');
    await page.keyboard.press('f');
    await page.locator('#deck-controls').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>sailQA.Cam.mode),0);
    assert.equal(await page.evaluate(()=>sailQA.runtimeHalted),false);
    assert.deepEqual(errors,[]);
  } finally {await page.close();}
}

async function environments(browser) {
  const page=await browser.newPage({viewport:{width:650,height:430},reducedMotion:'reduce'});
  try {
    for(const scene of ['02','04','09']) {
      await page.goto(game+'?test&practice&scene='+scene);
      await page.waitForFunction(()=>window.sailQA?.rendererReady);
      const measurements=await page.evaluate(()=>{
        const output=[];
        for(const hull of sailQA.FLEET) {
          if(sailQA.Boat.ship!==hull) sailQA.UI.board(hull);
          sailQA.DeckWalk.toggle();
          for(const station of ['helm','bow','mast','stern']) {
            sailQA.DeckWalk.move(station);
            const distances=[];
            for(let i=0;i<30;i++){
              sailQA.step(1/30);
              if(sailQA.Cam.near!==.075) throw Error(hull.id+' '+station+' deck near plane');
              distances.push(sailQA.Cam.pos[1]-sailQA.Waves.height(sailQA.Cam.pos[0],sailQA.Cam.pos[2]));
            }
            if(station!=='helm'){
              sailQA.DeckWalk.sitting=true;
              sailQA.step(1/30);
              const point=sailQA.vessel.attach[`crew.${station}.feet`].at;
              const [,deckY]=sailQA.M4.xform(sailQA.Boat.model,point);
              const eye=sailQA.M4.xform(sailQA.Boat.model,[point[0],point[1]+.94,point[2]]);
              if(eye.some((n,i)=>Math.abs(sailQA.Cam.pos[i]-n)>1e-5)) throw Error(hull.id+' '+station+' left the seat');
              if(sailQA.Cam.pos[1]<deckY+.60) throw Error(hull.id+' '+station+' submerged');
            }
            output.push({ship:hull.id,station,clearance:Math.min(...distances),up:sailQA.Cam.up[1]});
          }
          sailQA.DeckWalk.close();
        }
        sailQA.render();
        return {output,halted:sailQA.runtimeHalted};
      });
      assert.equal(measurements.halted,false);
      for(const {ship,station,clearance,up} of measurements.output) {
        assert.ok(clearance>=.4199,ship+' '+station+' eye above the sea');
        assert.equal(up,1,ship+' '+station+' respects reduced motion');
      }
      console.log(scene,measurements.output.length+' deck views',Math.min(...measurements.output.map(row=>row.clearance)).toFixed(2)+' m above water');
    }
  } finally {await page.close();}
}

// At this crest the old sea-height floor lifted the view away from the stern lamp.
async function sternInStorm(browser) {
  const page=await browser.newPage({viewport:{width:960,height:540}});
  try {
    await page.goto(game+'?seed=9848&test&practice&scene=04');
    await waitForVoyageFrame(page);
    await page.evaluate(()=>{sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='雷暴'));});
    await page.keyboard.press('l');
    await station(page,'stern').click();
    await page.waitForFunction(()=>sailQA.DeckWalk.station==='stern' && !sailQA.DeckWalk.cut);
    await page.locator('#deck-seat').click();
    const {rise,error}=await page.evaluate(()=>{
      const {Boat,Cam,M4,Waves,vessel}=sailQA;
      const [x,y,z]=vessel.attach['crew.stern.feet'].at;
      let rise=-Infinity,error=0;
      for(let i=0;i<180;i++){
        sailQA.step(1/30);
        if(i<60) continue; // let the sit-down finish
        const eye=M4.xform(Boat.model,[x,y+.94,z]);
        rise=Math.max(rise,Waves.height(eye[0],eye[2])-eye[1]);
        error=Math.max(error,Math.hypot(...eye.map((n,j)=>Cam.pos[j]-n)));
      }
      return {rise,error};
    });
    assert.ok(rise>0,'the crest must reach seated eye level');
    assert.ok(error<1e-5,'the lamp and the seated viewpoint must stay on the same hull');
  } finally {await page.close();}
}

async function touch(browser){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try {
    await page.goto(game+'?test&seed=154');
    await page.locator('#launch').tap();
    await page.locator('#chart-open').tap(); await page.locator('#chart-coasts').tap();
    await page.getByRole('button',{name:/灯岬港/}).tap(); await page.locator('#passage-start').tap();
    await page.locator('#deck-tools-toggle').tap(); await page.locator('#deck-walk').tap();
    await station(page,'mast').tap();
    await page.evaluate(()=>{sailQA.advanceFrame(.04); sailQA.render();});
    assert.equal(await page.evaluate(()=>[sailQA.PassagePilot.target.id,sailQA.DeckWalk.station].join(' ')),'cape mast');
    const route=await page.locator('#route').boundingBox(), controls=await page.locator('#deck-controls').boundingBox();
    // Active deck work is ordered ahead of the navigation card (#340).
    const boxes={route,controls};
    assert.ok(controls.y+controls.height<=route.y,JSON.stringify(boxes));
    for (const box of [controls,route]) {
      assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=390 && box.y+box.height<=844,JSON.stringify(boxes));
    }
    const client=await page.context().newCDPSession(page);
    const touch=(type,x)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:310}]:[]});
    const start=await page.evaluate(()=>sailQA.Cam.yawOff);
    await touch('touchStart',190); await touch('touchMove',270); await touch('touchEnd');
    assert.ok(Math.abs(await page.evaluate(()=>sailQA.Cam.yawOff)-start)>.3);
    await capture(page,'touch-mast');
    await page.locator('#deck-hide-hud').tap();
    assert.ok(await page.locator('#deck-show-hud').isVisible());
    await capture(page,'touch-hud-hidden');
    await page.locator('#deck-show-hud').tap();
    assert.ok(await page.locator('#deck-controls').isVisible());
    await page.locator('#passage-helm').tap();
    assert.equal(await page.evaluate(()=>[sailQA.PassagePilot.target,sailQA.DeckWalk.previousView].every(value=>!value)),true);
  } finally {await page.close();}
}

(async()=>{
  const browser=await launchBrowser();
  try {await desktop(browser); await touch(browser); await environments(browser); await sternInStorm(browser);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
