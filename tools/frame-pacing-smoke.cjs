// Drive the ordinary launch loop with reproducible foreground frame intervals.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function wildlifeUploads(page) {
  await page.goto(url+'?test&scene=flying-fish');
  const counts=await page.evaluate(()=>{
    const fish=GAME.Fish,birds=GAME.Birds;
    fish.spawn(1); birds.morningPass();
    for(let i=0;i<16;i++) GAME.step(1/30);
    const upload=gl.bufferSubData;
    let fishWrites=0,birdWrites=0;
    gl.bufferSubData=function(...args){
      const data=args[2];
      if(data===fish.poses)fishWrites++;
      if(data===birds.soup.P)birdWrites++;
      return upload.apply(this,args);
    };
    try{
      for(let i=0;i<4;i++) GAME.step(1/40,i===3?.1:0);
      const simulated=[fishWrites,birdWrites];
      GAME.render(); GAME.render();
      return {simulated,drawn:[fishWrites,birdWrites],live:fish.count,glError:gl.getError()};
    } finally {gl.bufferSubData=upload;}
  });
  assert.ok(counts.live>0 && counts.glError===0,JSON.stringify(counts));
  assert.deepEqual(counts.simulated,[0,0],'substeps retain wildlife poses on the CPU');
  assert.equal(counts.drawn[0],1,'fish share one pose upload across all draws of the same state');
  assert.equal(counts.drawn[1],1,'birds share one mesh across all draws of the same state');
}

async function passage(page, interval, rate) {
  await page.goto(url);
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function');
  await page.locator('#launch').click();
  const pace=page.locator('#manual-pace');
  if ((await pace.getAttribute('aria-pressed')==='true')!==(rate===3)) await pace.click();
  return page.evaluate(ms=>{
    let now=performance.now();
    const tick=delta=>window.nextSailingFrame(now+=delta);
    tick(0);
    const before=S.simT, x=Boat.x, z=Boat.z;
    const original=step;
    let maxStep=0, presentations=0;
    let helmTime=0, audioTime=0;
    step=(dt,present=dt,helmDt=dt)=>{
      helmTime+=helmDt; audioTime+=present;
      maxStep=Math.max(dt,maxStep);
      if (present>0) presentations++;
      original(dt,present,helmDt);
    };
    const count=3000/ms;
    for(let i=0;i<count;i++) tick(ms);
    const result={time:S.simT-before,metres:Math.hypot(Boat.x-x,Boat.z-z),maxStep,presentations,count,helmTime,audioTime};
    const stoppedAt=S.simT;
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange')); tick(200);
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange')); tick(20000);
    result.hiddenAdvance=S.simT-stoppedAt;
    tick(100); result.resumeTime=S.simT-stoppedAt;
    const beforeSleep=S.simT;
    tick(20000); result.sleepAdvance=S.simT-beforeSleep;
    tick(100); result.wakeTime=S.simT-beforeSleep;
    const beforeStall=S.simT;
    tick(1500); result.stallTime=S.simT-beforeStall;
    if(ms===50){
      const heading=Boat.heading;
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA',key:'a'}));
      for(let i=0;i<8;i++)tick(ms);
      result.turn={held:keyHelm.held,angle:Math.abs(angWrap(Boat.heading-heading))};
      dispatchEvent(new KeyboardEvent('keyup',{code:'KeyA',key:'a'}));
    }
    step=original;
    result.errors=[gl.getError(),document.getElementById('err').textContent];
    return result;
  },interval);
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:800,height:520}}), errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>{
      const request=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=callback=>{
        if(callback.name!=='frame') return request(callback);
        window.nextSailingFrame=callback;
        return 0;
      };
    });
    const pace=page.locator('#manual-pace');
    const elapsed=()=>page.evaluate(()=>{
      const before=S.simT;
      for(let i=0;i<10;i++) advanceFrame(.02);
      return Math.round((S.simT-before)*1000);
    });
    await page.goto(url); await page.locator('#launch').click();
    assert.equal(await pace.textContent(),'原速 1×','a fresh voyage opens at normal pace');
    assert.equal(await elapsed(),200);
    await pace.click();
    await page.reload(); await page.locator('#launch').click();
    assert.equal(await pace.textContent(),'快航 3×','an explicitly selected fast pace survives reload');
    assert.equal(await elapsed(),600);
    const fastDistances={};
    let fastTurn;
    for(const rate of [3,1]){
      const distances=[];
      for(const ms of [30,50,100,150,250]){
        const r=await passage(page,ms,rate);
        assert.ok(Math.abs(r.time-3*rate)<1e-6 && r.metres>1,JSON.stringify(r));
        assert.ok(r.maxStep<=.050001 && r.presentations===r.count,JSON.stringify(r));
        assert.ok(Math.abs(r.helmTime-3)<1e-6 && Math.abs(r.audioTime-3)<1e-6,JSON.stringify(r));
        assert.ok(r.hiddenAdvance===0 && r.sleepAdvance===0 && Math.abs(r.resumeTime-.1*rate)<1e-6 &&
          Math.abs(r.wakeTime-.1*rate)<1e-6,JSON.stringify(r));
        assert.ok(Math.abs(r.stallTime-(rate===3?.75:.5))<1e-6,JSON.stringify(r));
        assert.deepEqual(r.errors,[0,'']); distances.push(r.metres);
        if(ms===50){
          assert.ok(Math.abs(r.turn.held-.4)<1e-6 && r.turn.angle>0,JSON.stringify(r.turn));
          if(rate===3) fastTurn=r.turn.angle;
          else assert.ok(fastTurn>r.turn.angle,'equal real helm time turns through more sailing time at 3×');
        }
        if (rate===3) fastDistances[ms]=r.metres;
        else assert.ok(fastDistances[ms]/r.metres>2.7,'distance sailed at threefold pace');
        console.log(rate+'×, '+ms+' ms/frame:',r.time.toFixed(3)+' sim s,',r.metres.toFixed(2)+' m');
      }
      assert.ok(Math.max(...distances)-Math.min(...distances)<.05*Math.max(...distances));
    }
    await page.reload(); await page.locator('#launch').click();
    assert.equal(await pace.textContent(),'原速 1×','normal launch remembers the helm setting');
    await pace.click(); assert.equal(await elapsed(),600);
    const areaBefore=await page.evaluate(()=>Boat.area);
    await page.keyboard.down('s'); await elapsed(); await page.keyboard.up('s');
    const areaAfter=await page.evaluate(()=>Boat.area);
    assert.ok(Math.abs(areaBefore-areaAfter-.3*.2)<1e-6,'3× cruise hauls the halyard at its real-time rate');
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#trial-start').click();
    assert.equal(await elapsed(),200,'all timed trials use real time');
    assert.equal(await pace.isVisible(),false);
    await page.locator('#trial-stop').click(); assert.equal(await elapsed(),600,'stop restores fast cruise');
    await page.locator('#fish-open').click(); assert.equal(await elapsed(),200);
    await page.keyboard.press('Escape'); assert.equal(await elapsed(),600);
    await page.locator('#port-open').click(); assert.equal(await elapsed(),0);
    await page.locator('[data-office=journal]').click(); await page.locator('#nature-open').click();
    assert.equal(await elapsed(),200); await page.locator('#nature-stow').click();
    if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
    assert.equal(await elapsed(),600);
    await page.locator('#chart-open').click();
    await page.evaluate(()=>PortOffice.mark(HARBOURS.find(p=>p.id==='cape')));
    await page.locator('#passage-rate').selectOption('1'); await page.locator('#passage-start').click();
    assert.ok(await page.evaluate(()=>!!PassagePilot.target));
    assert.equal(await elapsed(),200,'chart pilot keeps its own rate');
    await page.locator('#passage-helm').click(); assert.equal(await elapsed(),600);
    await page.goto(url+'?scene=12'); assert.equal(await elapsed(),200,'authored opening pace');
    assert.equal(await pace.textContent(),'原速 1×');
    await wildlifeUploads(page);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
