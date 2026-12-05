// Drive the ordinary launch loop with reproducible foreground frame intervals.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function passage(page, interval) {
  await page.goto(url);
  await page.locator('#launch').click();
  return page.evaluate(ms=>{
    let now=performance.now();
    const tick=delta=>window.nextSailingFrame(now+=delta);
    tick(0);
    const before=S.simT, x=Boat.x, z=Boat.z;
    const original=step;
    let maxStep=0, presentations=0;
    step=(dt,present=dt)=>{
      maxStep=Math.max(dt,maxStep);
      if (present>0) presentations++;
      original(dt,present);
    };
    const count=3000/ms;
    for(let i=0;i<count;i++) tick(ms);
    const result={time:S.simT-before,metres:Math.hypot(Boat.x-x,Boat.z-z),maxStep,presentations,count};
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
    const distances=[];
    for(const ms of [30,50,100,150,250]){
      const r=await passage(page,ms);
      assert.ok(Math.abs(r.time-3)<1e-6 && r.metres>1,JSON.stringify(r));
      assert.ok(r.maxStep<=.050001 && r.presentations===r.count,JSON.stringify(r));
      assert.ok(r.hiddenAdvance===0 && r.sleepAdvance===0 && Math.abs(r.resumeTime-.1)<1e-6 &&
        Math.abs(r.wakeTime-.1)<1e-6,JSON.stringify(r));
      assert.ok(r.stallTime>0 && r.stallTime<=.500001,JSON.stringify(r));
      assert.deepEqual(r.errors,[0,'']); distances.push(r.metres);
      console.log(ms+' ms/frame:',r.time.toFixed(3)+' s,',r.metres.toFixed(2)+' m');
    }
    assert.ok(Math.max(...distances)-Math.min(...distances)<.05*Math.max(...distances));
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
