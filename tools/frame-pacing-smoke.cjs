// Drive the ordinary launch loop with reproducible foreground frame intervals.
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const {holdVoyageFrames} = require('./manual-voyage-frames.cjs');
const assert=require('node:assert/strict');
const {runBrowserSmoke} = require('./browser.cjs');
const url=qaGameURL(process.argv[2]);

async function wildlifeUploads(page) {
  await page.goto(url+'?test&scene=flying-fish');
  await page.waitForFunction(()=>window.sailQA?.rendererReady);
  const counts=await page.evaluate(()=>{
    const fish=sailQA.Fish,birds=sailQA.Birds;
    fish.spawn(1); birds.morningPass();
    for(let i=0;i<16;i++) sailQA.step(1/30);
    const queue=sailQA.device.queue,writeBuffer=queue.writeBuffer,prepare=fish.prepareInstances;
    let fishPacks=0,birdWrites=0;
    queue.writeBuffer=function(...args){
      if(args[2]===birds.soup.P)birdWrites++;
      return writeBuffer.apply(this,args);
    };
    fish.prepareInstances=function(){fishPacks++;return prepare.call(this);};
    try{
      for(let i=0;i<4;i++) sailQA.step(1/40,i===3?.1:0);
      const simulated=[fishPacks,birdWrites];
      sailQA.render();
      sailQA.render();
      return {simulated,drawn:[fishPacks,birdWrites],live:fish.count,halted:sailQA.runtimeHalted};
    } finally {queue.writeBuffer=writeBuffer;fish.prepareInstances=prepare;}
  });
  assert.ok(counts.live>0 && counts.halted===false,JSON.stringify(counts));
  assert.deepEqual(counts.simulated,[0,0],'substeps retain wildlife on the CPU');
  assert.equal(counts.drawn[0],1,'fish poses are packed once for every render of the same state');
  assert.equal(counts.drawn[1],1,'birds share one mesh across all draws of the same state');
}

async function passage(page, interval, rate) {
  await page.goto(url+'?seed=2');
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function' && sailQA.bootRoot.dataset.boot==='ready');
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway && sailQA.bootRoot.dataset.boot==='ready');
  const pace=page.locator('#manual-pace');
  if ((await pace.getAttribute('aria-pressed')==='true')!==(rate===3)) await pace.click();
  const result=await page.evaluate(ms=>{
    // Compare both clocks on the same established reach, after casting off.
    sailQA.warm(30);
    const workClock=performance.now, started=performance.now();
    let now=started;
    // Test work scheduled at a given timestamp independently from how
    // quickly Chrome completes it on this test machine.
    performance.now=()=>started;
    const tick=delta=>window.nextSailingFrame(now+=delta);
    tick(0);
    const before=sailQA.S.simT, x=sailQA.Boat.x, z=sailQA.Boat.z;
    const simulate=sailQA.simulateVoyage, present=sailQA.presentVoyage, updateBoat=sailQA.updateBoat;
    const lighting=sailQA.Sky.updateLighting;
    let maxStep=0,presentations=0,helmTime=0,audioTime=0,skyPalettes=0;
    sailQA.Sky.updateLighting=function(){skyPalettes++; return lighting.call(this);};
    sailQA.simulateVoyage=(dt,helmDt,viewDt)=>{helmTime+=helmDt; simulate(dt,helmDt,viewDt);};
    sailQA.presentVoyage=dt=>{presentations++; audioTime+=dt; present(dt);};
    sailQA.updateBoat=function(boat,dt,...rest) {maxStep=Math.max(dt,maxStep); return updateBoat(boat,dt,...rest);};
    const count=3000/ms;
    for(let i=0;i<count;i++) tick(ms);
    const result={time:sailQA.S.simT-before,metres:Math.hypot(sailQA.Boat.x-x,sailQA.Boat.z-z),maxStep,presentations,count,helmTime,audioTime,skyPalettes};
    const stoppedAt=sailQA.S.simT;
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange')); tick(200);
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange')); tick(20000);
    result.hiddenAdvance=sailQA.S.simT-stoppedAt;
    tick(100); result.resumeTime=sailQA.S.simT-stoppedAt;
    const beforeSleep=sailQA.S.simT;
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pageshow'));
    tick(20000); result.sleepAdvance=sailQA.S.simT-beforeSleep;
    tick(100); result.wakeTime=sailQA.S.simT-beforeSleep;
    const beforeStall=sailQA.S.simT;
    tick(1500); result.stallTime=sailQA.S.simT-beforeStall;
    const beforeLong=sailQA.S.simT, longStart=sailQA.Weather.hour, longDistance=sailQA.S.dist;
    result.longSteps=[];
    for (let i=0;i<4;i++) {
      const t=sailQA.S.simT;
      tick(5500);
      result.longSteps.push(sailQA.S.simT-t);
    }
    result.longClock=sailQA.Weather.hour-longStart;
    result.longDistance=sailQA.S.dist-longDistance;
    result.slowNotice=sailQA.byId('status').textContent.includes('航行时钟已减速');
    tick(100); result.recovered=sailQA.S.simT-beforeLong-result.longSteps.reduce((a,b)=>a+b,0);
    result.recoveryNotice=sailQA.byId('status').textContent.includes('航行时钟已减速');
    if(ms===50){
      const heading=sailQA.Boat.heading;
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA',key:'a'}));
      for(let i=0;i<8;i++)tick(ms);
      result.turn={held:sailQA.keyHelm.held,angle:Math.abs(sailQA.angWrap(sailQA.Boat.heading-heading))};
      dispatchEvent(new KeyboardEvent('keyup',{code:'KeyA',key:'a'}));
    }
    sailQA.simulateVoyage=simulate; sailQA.presentVoyage=present; sailQA.updateBoat=updateBoat; sailQA.Sky.updateLighting=lighting;
    performance.now=workClock;
    result.errors=[sailQA.runtimeHalted,document.getElementById('err').textContent];
    return result;
  },interval);
  await resetVoyage(page);
  return result;
}

// Compare frame cadence from one departure and one weather window. Campaign
// reloads resume an active position, which belongs to a different test case.
function resetVoyage(page) {
  return page.evaluate(async()=>{
    sailQA.underway=false;
    // The synthetic pagehide above also wrote the tab recovery position.
    sessionStorage.removeItem(sailQA.VoyageSurvival.departureKey);
    await sailQA.Ledger.change(draft=>{
      draft.navigation.position=null;
      draft.navigation.weatherTime=0;
    });
  });
}

async function cpuBudget(page) {
  await page.goto(url+'?scene=12');
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function' && sailQA.bootRoot.dataset.boot==='ready');
  const result=await page.evaluate(()=>{
    const workClock=performance.now, simulate=sailQA.simulateVoyage, present=sailQA.presentVoyage;
    const now=performance.now(), start=sailQA.S.simT;
    let work=0,steps=0,presentations=0;
    window.nextSailingFrame(now);
    try {
      performance.now=()=>now+work;
      sailQA.simulateVoyage=(...args)=>{simulate(...args); steps++; work+=8;};
      sailQA.presentVoyage=dt=>{present(dt); presentations++;};
      window.nextSailingFrame(now+5500);
      const advanced=sailQA.S.simT-start;
      const limited={steps,presentations,advanced};
      window.nextSailingFrame(now+5516);
      return {...limited,recovery:sailQA.S.simT-start-advanced,halted:sailQA.runtimeHalted};
    } finally {
      performance.now=workClock; sailQA.simulateVoyage=simulate; sailQA.presentVoyage=present;
    }
  });
  assert.ok(result.steps===1 && result.presentations===1 && Math.abs(result.advanced-.04)<1e-6,JSON.stringify(result));
  assert.ok(Math.abs(result.recovery-.016)<1e-6 && result.halted===false,JSON.stringify(result));
}

async function idleBudget(page,mode) {
  const fishing=mode==='sounding',fast=mode==='fast';
  await page.goto(url+'?scene='+(fishing?'fishing-ledge':'12'));
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function' && sailQA.bootRoot.dataset.boot==='ready');
  if(fast) await page.locator('#manual-pace').click();
  if(fishing) {
    await page.keyboard.press('f');
    await page.locator('#fish-sound').click();
  }
  const ms=fast?50:100;
  const result=await page.evaluate(ms=>{
    const clock=performance.now, simulate=sailQA.simulateVoyage, draw=sailQA.render;
    let now=performance.now(),work=0,minimumWork=0;
    const tick=interval=>{
      const start=sailQA.S.simT;
      now+=interval; work=0; window.nextSailingFrame(now);
      return sailQA.S.simT-start;
    };
    try {
      performance.now=()=>now+work;
      sailQA.simulateVoyage=(...args)=>{simulate(...args);work+=8;};
      sailQA.render=(...args)=>{draw(...args);work=Math.max(work,minimumWork);};
      sailQA.resetVoyageClock(); tick(0);
      // Keep the whole callback busy, leaving only 2 ms before the next one.
      minimumWork=ms-2;
      const busy=[tick(ms),tick(ms),tick(ms)];
      const warned=sailQA.S.clockSlowed, message=sailQA.byId('fish-message').textContent;
      // The first cheap render must finish before its spare time can be used.
      minimumWork=0;
      const idle=[tick(ms),tick(ms),tick(ms)];
      const isolated=tick(1500);
      const recovered=tick(10);
      return {busy,idle,warned,message,isolated,recovered,slowAfterRecovery:sailQA.S.clockSlowed,halted:sailQA.runtimeHalted};
    } finally {
      performance.now=clock; sailQA.simulateVoyage=simulate; sailQA.render=draw;
    }
  },ms);
  const near=(a,b)=>Math.abs(a-b)<1e-6;
  assert.ok(result.busy.every(t=>near(t,.04)) && result.warned,JSON.stringify(result));
  if(fishing) assert.match(result.message,/帧率过低，动作暂时放慢/);
  assert.ok(near(result.idle[0],.04) && result.idle.slice(1).every(t=>near(t,.08)),JSON.stringify(result));
  assert.ok(near(result.isolated,.04) && near(result.recovered,fast?.03:.01) && !result.slowAfterRecovery && !result.halted,JSON.stringify(result));
  console.log(mode+' under budget pressure, busy and idle simulation rates:',
    (result.busy[2]*1000/ms).toFixed(2),(result.idle[2]*1000/ms).toFixed(2));
}

async function stalledSounding(page) {
  await page.goto(url+'?scene=fishing-ledge');
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function' && sailQA.bootRoot.dataset.boot==='ready');
  await page.keyboard.press('f');
  await page.locator('#fish-sound').click();
  const result=await page.evaluate(()=>{
    let now=performance.now();
    window.nextSailingFrame(now);
    const depths=[], before=sailQA.S.simT;
    for (let i=0;i<7;i++) {
      window.nextSailingFrame(now+=5500);
      depths.push(sailQA.FishingLead.depth);
    }
    return {depths,seconds:sailQA.S.simT-before,reading:sailQA.byId('fish-reading').textContent,message:sailQA.byId('fish-message').textContent,
      sample:sailQA.FishingLead.sample,stage:sailQA.FishingLead.stage,marks:sailQA.FishingLead.marks.length,halted:sailQA.runtimeHalted};
  });
  assert.ok(result.depths.at(-1)>0 && result.depths.some((depth,i)=>depth>0 && depth>result.depths[i-1]),JSON.stringify(result));
  assert.ok(result.seconds>0 && result.seconds<=3.500001 && result.marks<=1,JSON.stringify(result));
  // In this oblique cast the deployed line exceeds the depth. During retrieval the HUD keeps the measured span (#853).
  const reading=/^探深 ([1-9]\d*\.\d) 米 · 线长约 ([1-9]\d*\.\d) 米$/.exec(result.reading);
  assert.ok(reading,JSON.stringify(result));
  assert.equal(reading[1],result.depths.at(-1).toFixed(1));
  assert.ok(Number(reading[2])>Number(reading[1]),result.reading);
  if(result.stage==='read' || result.stage==='haul') assert.equal(reading[2],result.sample.span.toFixed(1));
  assert.match(result.message,/帧率过低，动作暂时放慢/);
  assert.equal(result.halted,false);
  console.log('sounding with 5.5 s frames:',result.depths.map(d=>d.toFixed(2)).join(' → '),'m');
  if (process.env.FRAME_PACING_SCREENSHOT) await page.screenshot({path:process.env.FRAME_PACING_SCREENSHOT});
}

async function stalledPilot(page, rate) {
  await page.goto(url+'?scene=12');
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function' && sailQA.bootRoot.dataset.boot==='ready');
  await page.locator('#chart-open').click();
  await page.evaluate(()=>sailQA.PortOffice.mark(sailQA.HARBOURS.find(p=>p.id==='cape')));
  await page.locator('#passage-rate').selectOption(String(rate));
  await page.locator('#passage-start').click();
  const result=await page.evaluate(()=>{
    if (!sailQA.PassagePilot.target) throw new Error('pilot did not start');
    // Sample the selected cruise speed after the 1× turn at the quay.
    for(let i=0;sailQA.PassagePilot.warp && i<360;i++)sailQA.advanceFrame(1/60);
    if(sailQA.PassagePilot.warp)throw new Error('still turning at the quay');
    let now=performance.now();
    window.nextSailingFrame(now);
    const before=sailQA.S.dist, frames=[];
    let ground=0;
    for (const ms of [16,100,250,500,5500,5500,16]) {
      const t=sailQA.S.simT;
      window.nextSailingFrame(now+=ms);
      frames.push({ms,advance:sailQA.S.simT-t,rate:sailQA.PassagePilot.effectiveRate});
      ground=Math.max(ground,sailQA.Boat.ground);
    }
    const t=sailQA.S.simT;
    sailQA.byId('help').showModal();
    window.nextSailingFrame(now+=5500);
    sailQA.byId('help').close();
    window.nextSailingFrame(now+=5500);
    const paused=sailQA.S.simT-t;
    window.nextSailingFrame(now+=16);
    return {frames,ground,paused,resumed:sailQA.S.simT-t,measured:sailQA.PassagePilot.measuredRate,
      metres:sailQA.S.dist-before,pilot:!!sailQA.PassagePilot.target,halted:sailQA.runtimeHalted};
  });
  assert.ok(result.pilot && result.metres>1 && result.ground===0 && result.halted===false,JSON.stringify(result));
  assert.ok(result.frames.every(f=>f.advance>0 && f.advance<=Math.min(1.2,f.ms/1000*rate)+1e-6),JSON.stringify(result));
  assert.ok(result.frames.every(f=>f.rate===rate),JSON.stringify(result));
  assert.ok(result.measured>0 && result.measured<rate && result.paused===0 && result.resumed>0,JSON.stringify(result));
  console.log('pilot '+rate+'×, simulated seconds:',result.frames.map(f=>f.advance.toFixed(3)).join(', '));
}

async function modalTransitions(page) {
  await page.goto(url+'?scene=12');
  await page.waitForFunction(()=>typeof window.nextSailingFrame==='function' && sailQA.bootRoot.dataset.boot==='ready');
  await page.evaluate(()=>{
    let now=performance.now();
    window.tickVoyage=ms=>{
      const before=sailQA.S.simT;
      window.nextSailingFrame(now+=ms);
      return sailQA.S.simT-before;
    };
    window.tickVoyage(0);
  });
  const tick=ms=>page.evaluate(ms=>window.tickVoyage(ms),ms);
  assert.ok(await tick(100)>0);

  // A long draw can leave time for both input events between frame callbacks.
  await page.keyboard.press('h');
  await page.locator('#help[open] .panel-close').click();
  assert.equal(await tick(5500),0,'a closed help dialog never charges paused time to the following frame');
  assert.ok(Math.abs(await tick(100)-.1)<1e-6);

  const chart=page.locator('#chart');
  await page.locator('#chart-open').click();
  await page.evaluate(()=>sailQA.PortOffice.mark(sailQA.HARBOURS.find(p=>p.id==='cape')));
  await page.locator('#passage-rate').selectOption('1');
  await page.locator('#passage-start').click();
  assert.ok(await page.evaluate(()=>!!sailQA.PassagePilot.target));
  assert.equal(await tick(5500),0,'starting the pilot from a paused chart resets the clock');
  assert.ok(await tick(100)>0);

  await page.locator('#chart-open').click();
  assert.ok(await chart.isVisible());
  assert.ok(Math.abs(await tick(100)-.1)<1e-6,'the chart stays live on the pilot');
  await chart.locator('.panel-close').click();
  assert.ok(Math.abs(await tick(100)-.1)<1e-6,'closing a live chart does not discard a frame');

  await page.locator('#chart-open').click();
  await page.evaluate(()=>sailQA.PassagePilot.stop());
  await page.locator('#passage-start').click();
  assert.equal(await tick(5500),0,'changing from a live chart to manual and back does not charge the paused time');
  assert.ok(await tick(100)>0);
}

runBrowserSmoke(async browser=>{
    const page=await browser.newPage({viewport:{width:800,height:520}}), errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(holdVoyageFrames,{slot:'nextSailingFrame',presentFirst:true});
    const pace=page.locator('#manual-pace');
    const elapsed=()=>page.evaluate(()=>{
      // As in passage(), separate the rate commanded by the player from
      // CPU deadline cuts. The budget cases below supply their own work clock.
      const before=sailQA.S.simT, clock=performance.now, start=performance.now();
      try {
        performance.now=()=>start;
        for(let i=0;i<10;i++) sailQA.advanceFrame(.02);
        return Math.round((sailQA.S.simT-before)*1000);
      } finally { performance.now=clock; }
    });
    await page.goto(url+'?seed=2'); await page.locator('#launch').click();
    await page.waitForFunction(()=>sailQA.underway && sailQA.bootRoot.dataset.boot==='ready');
    assert.equal(await pace.textContent(),'原速 1×','a fresh voyage opens at normal pace');
    assert.equal(await elapsed(),200);
    await pace.click();
    await page.reload(); await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
    if (!await page.evaluate(()=>sailQA.underway)) await page.locator('#launch').click();
    await page.waitForFunction(()=>sailQA.underway && sailQA.bootRoot.dataset.boot==='ready');
    assert.equal(await pace.textContent(),'快航 3×','an explicitly selected fast pace survives reload');
    assert.equal(await elapsed(),600);
    await resetVoyage(page);
    const fastDistances={};
    let fastTurn;
    for(const rate of [3,1]){
      const distances=[];
      for(const ms of [30,50,100,150,250,500]){
        const r=await passage(page,ms,rate);
        const wall=Math.min(3,rate===3?r.count*.25:3);
        assert.ok(Math.abs(r.time-wall*rate)<1e-6 && r.metres>1,JSON.stringify(r));
        assert.ok(r.maxStep<=.020001 && r.presentations===r.count,JSON.stringify(r));
        assert.equal(r.skyPalettes,r.presentations,'each presented frame mixes one sky palette');
        assert.ok(Math.abs(r.helmTime-r.time/(wall*rate)*3)<1e-6 && Math.abs(r.audioTime-3)<1e-6,JSON.stringify(r));
        assert.ok(r.hiddenAdvance===0 && r.sleepAdvance===0 && Math.abs(r.resumeTime-.1*rate)<1e-6 &&
          Math.abs(r.wakeTime-.1*rate)<1e-6,JSON.stringify(r));
        assert.ok(r.stallTime>0 && r.stallTime<=(rate===3?.750001:.500001),JSON.stringify(r));
        assert.ok(r.longSteps.every(dt=>dt>0 && dt<=(rate===3?.750001:.500001)),JSON.stringify(r));
        assert.ok(r.longClock>0 && r.longDistance>.2 && r.slowNotice && !r.recoveryNotice,JSON.stringify(r));
        assert.ok(Math.abs(r.recovered-.1*rate)<1e-6,JSON.stringify(r));
        assert.deepEqual(r.errors,[false,'']); if (ms<=250 || rate===1) distances.push(r.metres);
        if(ms===50){
          assert.ok(Math.abs(r.turn.held-.4)<1e-6 && r.turn.angle>0,JSON.stringify(r.turn));
          if(rate===3) fastTurn=r.turn.angle;
          else assert.ok(fastTurn>r.turn.angle,'equal real helm time turns through more sailing time at 3×');
        }
        if (rate===3) fastDistances[ms]=r.metres;
        else if(ms<=250) assert.ok(fastDistances[ms]/r.metres>2.7,'distance sailed at threefold pace');
        console.log(rate+'×, '+ms+' ms/frame:',r.time.toFixed(3)+' sim s,',r.metres.toFixed(2)+' m');
      }
      assert.ok(Math.max(...distances)-Math.min(...distances)<.05*Math.max(...distances));
    }
    await page.reload(); await page.locator('#launch').click();
    await page.waitForFunction(()=>sailQA.underway && sailQA.bootRoot.dataset.boot==='ready');
    assert.equal(await pace.textContent(),'原速 1×','normal launch remembers the helm setting');
    await pace.click(); assert.equal(await elapsed(),600);
    const areaBefore=await page.evaluate(()=>sailQA.Boat.area);
    await page.keyboard.down('s'); await elapsed(); await page.keyboard.up('s');
    const areaAfter=await page.evaluate(()=>sailQA.Boat.area);
    assert.ok(Math.abs(areaBefore-areaAfter-.3*.2)<1e-6,'3× cruise hauls the halyard at its real-time rate');
    // These gates need a clear run-out on both tacks. At the home pier
    // the trial can legitimately refuse to start and leave fast cruise on.
    const berth=await page.evaluate(()=>{
      const here=sailQA.voyagePosition();
      const {x,z}=sailQA.SeaRegions.places.find(region=>region.id==='star-tide');
      sailQA.returnToVoyage({...here,x,z});
      sailQA.step(.01);
      return here;
    });
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#trial-start').click();
    assert.equal(await page.evaluate(()=>sailQA.SailTrial.phase),'sailing');
    assert.equal(await elapsed(),200,'all timed trials use real time');
    assert.equal(await pace.isVisible(),false);
    await page.locator('#trial-stop').click(); assert.equal(await elapsed(),600,'stop restores fast cruise');
    await page.evaluate(berth=>{sailQA.returnToVoyage(berth);sailQA.step(.01);},berth);
    await page.locator('#fish-open').click(); assert.equal(await elapsed(),200);
    await page.keyboard.press('Escape'); assert.equal(await elapsed(),600);
    await page.locator('#port-open').click(); assert.equal(await elapsed(),0);
    await page.locator('[data-office=journal]').click(); await page.locator('#nature-open').click();
    assert.equal(await elapsed(),200); await page.locator('#nature-stow').click();
    if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
    assert.equal(await elapsed(),600);
    await page.locator('#chart-open').click();
    await page.evaluate(()=>sailQA.PortOffice.mark(sailQA.HARBOURS.find(p=>p.id==='cape')));
    await page.locator('#passage-rate').selectOption('1'); await page.locator('#passage-start').click();
    assert.ok(await page.evaluate(()=>!!sailQA.PassagePilot.target));
    assert.equal(await elapsed(),200,'chart pilot keeps its own rate');
    await page.locator('#passage-helm').click(); assert.equal(await elapsed(),600);
    await page.goto(url+'?scene=12'); await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready'); assert.equal(await elapsed(),200,'authored opening pace');
    assert.equal(await pace.textContent(),'原速 1×');
    await cpuBudget(page);
    for(const mode of ['normal','fast','sounding']) await idleBudget(page,mode);
    await stalledSounding(page);
    for (const rate of [1,8,24]) await stalledPilot(page,rate);
    await modalTransitions(page);
    await wildlifeUploads(page);
    assert.deepEqual(errors,[]);
});
