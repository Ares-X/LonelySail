// Sail with the distant camera along charted shorelines and check the entire sightline.
'use strict';
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'))).href;

async function voyage(browser,touch) {
  const page=await browser.newPage(touch?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1000,height:620}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.goto(url+'?test');
    await page.waitForFunction(()=>!!window.GAME);
    if(touch){
      await grantFixtureHull(page,'black-pearl');
      await page.locator('#deck-tools-toggle').tap();
      await page.locator('#fleet-open').tap();
      await page.locator('[data-ship="black-pearl"]').tap();
      await waitForFixtureHull(page,'black-pearl');
    }
    await page.locator('#launch').click();
    await page.keyboard.press('c');
    const results=await page.evaluate(()=>{
      function clearance(){
        const t=Cam.tgt, p=Cam.pos, range=Math.hypot(p[0]-t[0],p[2]-t[2]);
        let gap=Infinity;
        const steps=Math.ceil(range/.35);
        for(let k=0;k<=steps;k++){
          const u=k/steps;
          gap=Math.min(gap,lerp(t[1],p[1],u)-Islands.heightAt(lerp(t[0],p[0],u),lerp(t[2],p[2],u)));
        }
        return {range,gap};
      }
      const tests=[];
      for(const kind of ['pines','lighthouse','needles','east-cape-2']){
        const island=[...Islands.landmarks,...Islands.worldLand].find(s=>s.kind===kind);
        let placed=false;
        for(let step=0;step<24 && !placed;step++){
          const a=step*Math.PI/12, co=Math.cos(a), si=Math.sin(a);
          const r=kind==='pines'?128:island.R*islShapeJ(island,a)+20;
          // Repeat the cape one full chart-width farther east to exercise the seam.
          Waves.originX=island.x+(kind==='east-cape-2'?Globe.width:0);
          Waves.originZ=island.z;
          Boat.x=r*co; Boat.z=r*si;
          if(Islands.heightAt(Boat.x,Boat.z)>-2)continue;
          Boat.heading=Math.atan2(-co,-si)-1.9;
          Waves.Hs=1;
          Object.assign(Cam,{first:true,cin:0,ty:0,yawOff:0,pitch:.1});
          Cam.update(0);
          const raw=[Boat.x-128*co,3.7,Boat.z-128*si];
          const rawGap=raw[1]-Islands.heightAt(raw[0],raw[2]);
          if(rawGap>=-.25)continue;
          const initial=clearance();
          let minGap=initial.gap,maxJump=0;
          for(let i=0;i<360;i++){
            const last=Cam.pos.slice();
            Cam.yawOff=(i+1)*Math.PI/360;
            Cam.update(1/60);
            const v=clearance();
            minGap=Math.min(minGap,v.gap);
            maxJump=Math.max(maxJump,Math.hypot(...Cam.pos.map((p,j)=>p-last[j])));
          }
          for(let i=0;i<240;i++)Cam.update(1/60);
          tests.push({kind,rawGap,initial,minGap,maxJump,released:clearance().range});
          placed=true;
        }
        if(!placed)throw Error('Missing shore fixture '+kind);
      }
      // A grounded hull pressed against a steep needle still has a finite,
      // stable view when the normal horizontal orbit has hardly any room.
      const needles=Islands.landmarks.find(s=>s.kind==='needles');
      Waves.originX=needles.x; Waves.originZ=needles.z;
      let cliff;
      for(let x=-50;x<50 && !cliff;x+=2){
        for(let z=-45;z<45;z+=2){
          const h=Islands.heightAt(x,z);
          if(h>=0 && Islands.heightAt(x+2,z)>h+4){cliff={x,z,h};break;}
        }
      }
      if(!cliff)throw Error('Missing steep shelf');
      Object.assign(Boat,{x:cliff.x,z:cliff.z,y:cliff.h,heading:Math.PI/2-1.9});
      Object.assign(Cam,{first:true,cin:0,ty:Boat.y,yawOff:0});
      let highest=0;
      for(let i=0;i<240;i++){
        Cam.update(1/60);
        highest=Math.max(highest,Cam.pos[1]-Boat.y);
        if(!Cam.vp.every(Number.isFinite) || Math.hypot(...Cam.dir)<.99)throw Error('Collapsed cliff view');
      }
      // A real, moving hull beside the pines. Start on a beam past the headland.
      const pines=Islands.landmarks.find(s=>s.kind==='pines');
      Waves.originX=pines.x; Waves.originZ=pines.z;
      Object.assign(Boat,{x:128,z:0,heading:Math.PI,u:3});
      Boat.y=Waves.height(Boat.x,Boat.z);
      Object.assign(Cam,{cin:0,ty:Boat.y,yawOff:Math.PI/2-1.9,first:true});
      PassagePilot.departureHeading=Boat.heading;
      Islands.timer=0; Islands.update(0);
      const start=S.dist;
      let minGap=Infinity;
      for(let i=0;i<100;i++){
        advanceFrame(1/60);
        minGap=Math.min(minGap,clearance().gap);
      }
      GAME.render();
      return {tests,highest,minGap,travel:S.dist-start,ground:Boat.ground,ship:Boat.ship.id,mode:Cam.mode,gl:gl.getError()};
    });
    console.log(JSON.stringify(results));
    assert.equal(results.mode,1);
    for(const v of results.tests){
      assert.ok(v.initial.gap>.5 && v.minGap>.45 && v.initial.range<127,JSON.stringify(v));
      assert.ok(v.maxJump<2 && v.released>115,JSON.stringify(v));
    }
    assert.ok(results.highest>4 && results.highest<65,JSON.stringify(results));
    assert.ok(results.travel>1 && results.ground===0 && results.minGap>.45,JSON.stringify(results));
    assert.equal(results.gl,0); assert.deepEqual(errors,[]);
    await page.keyboard.press('c');
    assert.equal(await page.evaluate(()=>Cam.mode),2);
    await page.keyboard.press('c');
    assert.equal(await page.evaluate(()=>Cam.mode),0);
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {await voyage(browser,false);await voyage(browser,true);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
