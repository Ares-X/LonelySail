// Follow a single eligible fish through the water. Only the weighted draw and sea state are fixed.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
const out=process.env.FISH_PURSUIT_CAPTURE_DIR;
async function capture(page,name) {
  if (!out) return;
  await page.evaluate(()=>{sailQA.FishingHUD.update(0); sailQA.render();});
  await page.screenshot({path:path.join(out,'lure-'+name+'.jpg'),type:'jpeg',quality:92});
}
async function cast(browser,{scene,id,bait,fall=0}) {
  const page=await browser.newPage({hasTouch:true,viewport:{width:1200,height:800}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(game.href+'?test&seed=43&scene='+scene);
  await waitForVoyageFrame(page);
  await page.locator('#fish-open').click();
  await page.locator('#fish-kit').click(); await page.locator('#fish-method-lure').click();
  await page.locator('#fish-bait').selectOption(bait); await page.locator('#fish-kit-done').click();
  await page.evaluate(id=>{
    sailQA.Weather.hour=12.3; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
    const w=sailQA.Weather.cur; sailQA.Waves.setSea(w.wind,w.swell,w.chop,w.ripple); sailQA.Fishing.findSchool();
    Math.random=sailQA.mulberry32(43);
    const begin=sailQA.Fishing.beginBite;
    sailQA.Fishing.beginBite=function(){
      const draw=sailQA.pickFeedingFish;
      sailQA.pickFeedingFish=(weight,random,pool)=>{
        const scores=pool.map(weight),idx=pool.findIndex(f=>f.id===id);
        if (!(idx>=0 && scores[idx]>0)) throw Error(id+' 不在实际路亚候选池');
        return draw(weight,()=> (scores.slice(0,idx).reduce((a,b)=>a+b,0)+scores[idx]/2)/scores.reduce((a,b)=>a+b,0),pool);
      };
      try { return begin.call(this); } finally { sailQA.pickFeedingFish=draw; }
    };
  },id);
  await page.locator('#fish-action').click();
  await page.evaluate(()=>{for(let i=0;i<150 && sailQA.Fishing.phase==='cast';i++)sailQA.step(1/30);});
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'retrieve');
  if (fall) { await page.keyboard.press('ArrowLeft'); await page.evaluate(t=>sailQA.warm(t),fall); }
  await page.keyboard.down('Space');
  return {page,errors};
}
async function approach(page) {
  return page.evaluate(()=>{
    for(let i=0;i<450 && !sailQA.Fishing.pursuit && sailQA.Fishing.phase==='retrieve';i++) sailQA.step(1/30);
    if(!sailQA.Fishing.pursuit) throw Error('没有跟饵鱼');
    const p=sailQA.Fishing.pursuit, states=[], wakes=[];
    const ring=sailQA.Fish.surfaceRing;
    const advance=sailQA.Fishing.swimPursuit;
    // Record only this animal's actual tail rings. Flying-fish schools and lure entry
    // have independent water disturbances in the same scene.
    sailQA.Fishing.swimPursuit=function(dt){
      sailQA.Fish.surfaceRing=function(x,z,...rest){
        const pose=sailQA.FishingVisual.pursuitPose(),tailY=pose.p[1]+Math.sin(p.pitch)*.40*p.take.length;
        wakes.push({x,z,clearance:sailQA.Waves.height(x,z)-tailY,length:p.take.length});
        return ring.call(this,x,z,...rest);
      };
      try{return advance.call(this,dt);}finally{sailQA.Fish.surfaceRing=ring;}
    };
    window.trackLure=()=>{
      const pose=sailQA.FishingVisual.waterAnimal(),[x,surface,z]=sailQA.FishingRodMotion.waterPoint();
      const hook=[x,surface-(sailQA.Fishing.phase==='bite'?sailQA.Fishing.biteDepth:sailQA.Fishing.hookDepth),z];
      const distance=Math.hypot(...pose.mouth.map((v,i)=>v-hook[i]));
      return {age:sailQA.Fishing.age,phase:sailQA.Fishing.phase,id:pose.species.id,visualSeed:pose.visualSeed,distance,length:pose.length,
        cue:!!sailQA.Fishing.takeCue(),p:pose.p,mouth:pose.mouth,yaw:pose.yaw,pitch:pose.pitch,depth:sailQA.Fishing.hookDepth};
    };
    for(let i=0;i<180 && !sailQA.Fishing.takeCue();i++){
      states.push(trackLure());
      if(states.at(-1).distance<.8 && states.length>3)break;
      sailQA.step(1/30);
    }
    window.followWakes=wakes;return states;
  });
}
async function testCase(browser,options) {
  const {page,errors}=await cast(browser,options);
  const states=await approach(page);
  assert.ok(states.length>3 && states[0].distance>1 && states.at(-1).distance<states[0].distance-.55);
  const seed=states[0].visualSeed;
  assert.ok(Number.isInteger(seed) && states.every(p=>p.id===options.id && p.visualSeed===seed && !p.cue));
  await capture(page,options.id+'-follow');
  const contact=await page.evaluate(()=>{
    for(let i=0;i<160 && !sailQA.Fishing.takeCue();i++) sailQA.step(1/30);
    return trackLure();
  });
  assert.equal(contact.id,options.id); assert.ok(contact.cue && contact.phase==='retrieve' && contact.distance<.001);
  await capture(page,options.id+'-contact');
  const heldTouch=options.bait==='spoon' && await page.context().newCDPSession(page);
  if (heldTouch) await heldTouch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:600,y:360}]});
  const bite=await page.evaluate(()=>{
    for(let i=0;i<130 && sailQA.Fishing.phase==='retrieve';i++)sailQA.step(1/30);
    if(sailQA.Fishing.phase!=='bite')throw Error(sailQA.Fishing.message);
    sailQA.warm(.13);return trackLure();
  });
  assert.equal(contact.visualSeed,seed); assert.equal(bite.visualSeed,seed);
  assert.equal(bite.id,options.id); assert.ok(bite.cue && bite.distance<.001);
  await capture(page,options.id+'-bite');
  if (heldTouch) {
    const move=async (x,y)=>{
      await heldTouch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
      // Chrome can acknowledge the touch before delivering its pointermove to the canvas.
      await page.waitForFunction(({x,y})=>sailQA.drag?.x===x && sailQA.drag?.y===y,{x,y},{timeout:2000});
    };
    await move(600,320);
    assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'fight');
    await move(630,285);
    assert.ok(await page.evaluate(()=>sailQA.Fishing.sideTarget>0 && sailQA.Fishing.liftTarget>0),'抽饵、扬竿和侧牵只用一次触摸');
    await heldTouch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } else await page.keyboard.press('j');
  const hit=await page.evaluate(()=>({phase:sailQA.Fishing.phase,visualSeed:sailQA.Fishing.catchFish.visualSeed,pose:sailQA.FishingVisual.fightPose(),wakes:window.followWakes,gl:sailQA.gl.getError()}));
  assert.equal(hit.phase,'fight');assert.equal(hit.gl,0);assert.equal(hit.visualSeed,seed,'跟饵的鱼保留身上的花纹');
  assert.ok(Math.hypot(...hit.pose.mouth.map((v,i)=>v-bite.mouth[i]))<.03);
  assert.ok(Math.hypot(...hit.pose.p.map((v,i)=>v-bite.p[i]))<.04,'扬竿时同一尾鱼不跳位');
  assert.ok(hit.wakes.every(r=>r.clearance<.035+.09*r.length+.001));
  assert.deepEqual(errors,[]);await page.close();
  return {id:options.id,from:states[0].distance,to:contact.distance,depth:bite.depth,wakes:hit.wakes.length};
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const shallow=await testCase(browser,{scene:'flying-fish',id:'mahi',bait:'spoon'});
    const deep=await testCase(browser,{scene:'fishing-ledge',id:'grouper',bait:'jig',fall:14});
    assert.ok(deep.depth>.50 && deep.wakes===0,'深层铁板被截口时水面保持平静 '+JSON.stringify(deep));
    console.log(JSON.stringify({shallow,deep}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
