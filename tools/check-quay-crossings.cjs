// Two ports, five rigs, 8 compass directions plus the exact upwind bearing.
// Run under the desktop GPU lock. Keep the browser's real chart, passage pilot,
// sail and keel integration. Isolate the wind polar from waves and encounters.
'use strict';
const {launchBrowser}=require('./browser.cjs');
const {ensureUnderway,grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const {qaGamePath}=require('./qa-build.cjs');
const {pathToFileURL}=require('node:url');
const {acquireGpuLock}=require('./gpu-lock.cjs');

function cross({reverse,speed,direction}) {
  const {Boat,Waves,Weather,Chart,PassagePilot:pilot,Islands,HARBOURS,S,input,
    updateBoat,harbourAt,courseTo,HelmAssist}=sailQA;
  const a=HARBOURS.find(h=>h.id===(reverse?'cape':'home'));
  const b=HARBOURS.find(h=>h.id===(reverse?'home':'cape'));
  const from=direction??courseTo(b,a.x,a.z).bearing;
  const angle=(180-from)*Math.PI/180;
  sailQA.returnToVoyage({...sailQA.voyagePosition(),x:a.x,z:a.z,heading:0,u:0,v:0,area:1,autoTrim:true});
  Object.assign(Boat,{tw:[speed*Math.sin(angle),speed*Math.cos(angle)],airRig:null,aback:0,spill:0,
    boom:0,gybe:0,waterShip:null,lee:1,rudder:0,rv:0,pv:0,yawRate:0,headYard:0,yard:0});
  Islands.timer=0;Islands.update(0);
  Waves.A.fill(0);Waves.Q.fill(0);Waves.shape.fill(0);Waves.surge=null;
  Waves.Hs=Waves.windSeaHeight=Waves.setBound=0;
  Object.assign(Weather.cur,{wind:speed,storm:0,rain:0});
  Waves.windAng=angle;S.gust.k=1;S.gust.dir=0;
  Chart.select(b);
  pilot.rate=24;
  pilot.start();
  const limit=speed===3?360:240;
  // Sample every 0.12 sea seconds, including time spent slowed near land.
  const history=new Float64Array(5000);
  let player=0,worst=-Infinity;
  for(let i=0;pilot.target && player<limit;i++) {
    const range=Chart.pilotage().nav.range;
    if(i>=history.length) worst=Math.max(worst,range-history[i%history.length]);
    history[i%history.length]=range;
    for(let sub=0;sub<6;) {
      const rate=pilot.effectiveRate,steps=rate>1?6-sub:2,dt=steps*.02;
      Object.assign(input,{steer:0,sail:0,sheet:0,spill:false,ahead:false,offing:null,pole:false});
      S.t+=dt;S.simT+=dt;
      HelmAssist.apply(dt);pilot.steer(dt);
      for(let k=0;k<steps;k++) updateBoat(Boat,.02,input,Weather.cur,S.gust,.02);
      S.dist+=Math.hypot(Boat.u,Boat.v)*dt;
      sub+=steps;player+=dt/rate;
    }
    if(i%20===0) {Islands.timer=0;Islands.update(0);}
    if(Boat.shoal || Boat.ground) break;
  }
  const ok=harbourAt()===b && !Boat.shoal && !Boat.ground && worst<0 && player<=limit;
  return {hull:Boat.ship.id,to:b.id,speed,from,player,worst,left:courseTo(b).range,ok};
}

async function main() {
  const lock=acquireGpuLock('check-quay-crossings');
  const browser=await launchBrowser();
  try {
    const url=pathToFileURL(qaGamePath()).href+'?test&voyage=free&seed=1';
    const results=await Promise.all(['sloop','junk','catamaran','corsair','black-pearl'].map(async ship=>{
      const page=await browser.newPage({viewport:{width:800,height:640}});
      await page.goto(url);
      await ensureUnderway(page);
      if(ship!=='sloop') {
        await grantFixtureHull(page,ship);
        await page.keyboard.press('b');
        await page.locator('[data-ship="'+ship+'"]').click();
        await waitForFixtureHull(page,ship);
      }
      const runs=[];
      for(const speed of [10,3,6]) for(const direction of [null,225,0,180,90,270,45,135,315]) {
        for(const reverse of [false,true]) {
          const run=await page.evaluate(cross,{speed,direction,reverse});
          runs.push(run);
          console.log(JSON.stringify(run));
        }
      }
      await page.close();
      return runs;
    }));
    const all=results.flat(), failed=all.filter(r=>!r.ok);
    console.log('Crossings:',all.length,'Failed:',failed.length);
    if(failed.length) process.exitCode=1;
  } finally {
    await browser.close();
    lock.release();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
