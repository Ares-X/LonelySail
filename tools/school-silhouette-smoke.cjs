// Compare a frozen school to empty water, then track the same fish as the voyage advances.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

function waitForShoal() {
  Weather.hour=10.2; Weather.paused=true;
  Weather.init(OVR.find(w=>w.name==='微风'));
  for (let i=0;i<5400 && (!Schools.list.length || Schools.list[0].k<.95);i++) GAME.step(1/30);
}

function measureSchool(fishing) {
  const school=fishing ? Fishing.shoals[0] : Schools.list[0];
  if (!school?.species) throw Error('长屿水道没有生成可辨认的鱼群');
  // Bring the profiled ocean school alongside the boat, within the near-water
  // view. The fishing school already lies in the casting arc.
  if (!fishing) {
    school.x=Boat.x-8; school.z=Boat.z+4;
    if (Islands.heightAt(school.x,school.z)>-.5) throw Error('鱼群应位于开水中');
  }
  const x=fishing ? school.x-Waves.originX : school.x;
  const z=fishing ? school.z-Waves.originZ : school.z;
  const height=fishing ? 9 : 23;
  Cam.pos=[x+height*.08,height,z+height*.38]; Cam.tgt=[x,0,z]; Cam.up=[0,1,0];
  Cam.dir=norm3(Cam.tgt.map((v,i)=>v-Cam.pos[i]));
  Cam.proj=M4.persp(.80,RT.w/RT.h,.3,60000);
  Cam.view=M4.lookAt(Cam.pos,Cam.tgt,Cam.up); Cam.vp=M4.mul(Cam.proj,Cam.view);
  const rotation=Cam.view.slice(); rotation[12]=rotation[13]=rotation[14]=0;
  Cam.invVProt=M4.inv(M4.mul(Cam.proj,rotation));

  function capture(present) {
    Schools.list=!fishing && present ? [school] : [];
    Fishing.shoals=fishing && present ? [school] : [];
    wildlifeFrameTime=-1; // Rebuild the scene at exactly the same simulation time.
    GAME.render();
    const w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
    const bytes=new Uint8Array(w*h*4);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return bytes;
  }
  const passing=Schools.list, grounds=Fishing.shoals;
  const empty=capture(false), present=capture(true);
  Schools.list=passing; Fishing.shoals=grounds; wildlifeFrameTime=-1;
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,mask=new Uint8Array(w*h);
  let marked=0;
  // Dark flanks and silver turns both count. Ignore tiny shifts in water tint.
  for (let i=0;i<mask.length;i++) {
    const j=i*4;
    const delta=Math.max(Math.abs(present[j]-empty[j]),Math.abs(present[j+1]-empty[j+1]),
      Math.abs(present[j+2]-empty[j+2]));
    if (delta>=16) {mask[i]=1;marked++;}
  }
  // A solid shadow can change thousands of pixels without describing any fish.
  // Count connected marks with several pixels and discard subpixel sparkles.
  let bodies=0, largest=0;
  const stack=[];
  function visit(i) {
    if (mask[i]) {mask[i]=0;stack.push(i);}
  }
  for (let i=0;i<mask.length;i++) {
    if (!mask[i]) continue;
    visit(i);
    let area=0;
    while (stack.length) {
      const p=stack.pop(); area++;
      visit(p-w);visit(p+w);
      if (p%w>0) visit(p-1);
      if (p%w<w-1) visit(p+1);
    }
    if (area>=4) bodies++;
    largest=Math.max(largest,area);
  }
  return {mode:fishing?'fishing':'sailing',fish:school.species.id,marked,bodies,largest,
    coverage:marked/(w*h),glError:gl.getError()};
}

function passAlongside(speed) {
  const s=Schools.list[0], h=Boat.heading, dx=Math.cos(h), dz=-Math.sin(h);
  const x=Boat.x,z=Boat.z,radius=clamp(s.R*.40,2.6,4.5);
  s.x=x+2.8*dx+2*Math.sin(h); s.z=z+2.8*dz+2*Math.cos(h);
  s.heading=s.course=h;
  Boat.u=speed; Boat.v=0;
  function observe(seconds) {
    let metres=0, depth=0;
    for(let i=0;i<seconds*30;i++){
      const lastX=s.x,lastZ=s.z;
      GAME.step(1/30);
      metres+=Math.hypot(s.x-lastX,s.z-lastZ);
      for(let j=0;j<s.count;j++)depth+=feedingTurn(s,j,S.t,radius).depth;
    }
    return {speed:metres/seconds,depth:depth/(seconds*30*s.count),offset:(s.x-x)*dx+(s.z-z)*dz};
  }
  const near=observe(3);
  if(!speed)return {near};
  const range=()=>Math.hypot(Boat.x-s.x,Boat.z-s.z);
  for(let i=0;i<600 && range()<12;i++)GAME.step(1/30);
  return {near,range:range(),clear:observe(2)};
}

function measureMovement() {
  const dt=1/30;
  const groups=[...Schools.list,...Fishing.shoals].map(school=>({
    school,previous:[],moving:0,forward:0,rollPairs:0,likeRoll:0,layered:0,maxStep:0
  }));
  // Read consecutive world positions while the school centre is also swimming.
  // Holding the centre fixed would let a shoal glide sideways through the sea undetected.
  const frames=360;
  for(let frame=0;frame<frames;frame++){
    GAME.step(dt);
    for(const group of groups){
      const s=group.school, radius=s.radius??clamp(s.R*.40,2.6,4.5);
      const current=Array.from({length:s.count},(_,i)=>feedingTurn(s,i,S.t,radius));
      let shallow=Infinity, deep=-Infinity;
      for(const [i,fish] of current.entries()){
        shallow=Math.min(shallow,fish.depth);deep=Math.max(deep,fish.depth);
        const prev=group.previous[i];
        if(!prev)continue;
        // Neighbours can bank the same way in a turn. Compare when their flanks
        // tip towards the light, independently of which flank was already up.
        if(i>0){
          const roll=fish.roll-prev.roll, beside=current[i-1].roll-group.previous[i-1].roll;
          if(Math.abs(roll)+Math.abs(beside)>.04*dt){
            group.rollPairs++;
            if(roll*beside>0)group.likeRoll++;
          }
        }
        const dx=fish.x-prev.x,dz=fish.z-prev.z,step=Math.hypot(dx,dz);
        group.maxStep=Math.max(group.maxStep,step);
        if(step<.12*dt)continue; // A hovering fish has no reliable travel bearing.
        group.moving++;
        if(dx*Math.sin(fish.yaw)+dz*Math.cos(fish.yaw)>step*Math.SQRT1_2)group.forward++;
      }
      if(deep-shallow>.12*s.species.length[1])group.layered++;
      group.previous=current;
    }
  }
  return groups.map(g=>({
    formation:g.school.formation, fish:g.school.species.id, moving:g.moving,
    forward:g.forward/g.moving, likeRoll:g.likeRoll/g.rollPairs, layered:g.layered/frames,
    longestStep:g.maxStep/g.school.species.length[1]
  }));
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:720,height:640}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      let seed=991;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    });
    const file=path.resolve(process.argv[2]||path.join(__dirname,'..','lone_sail_v2.html'));
    await page.goto(pathToFileURL(file).href+'?test&scene=flying-fish');
    await page.waitForFunction(()=>!!window.GAME);
    await page.evaluate(waitForShoal);
    const sailing=await page.evaluate(measureSchool,false);
    await page.locator('#fish-open').click();
    await page.waitForFunction(()=>Fishing.phase==='ready');
    const fishing=await page.evaluate(measureSchool,true);
    const movement=await page.evaluate(measureMovement);
    const passes=[];
    for(const speed of [0,3]){
      await page.reload(); await page.waitForFunction(()=>!!window.GAME);
      await page.evaluate(waitForShoal);
      passes.push(await page.evaluate(passAlongside,speed));
    }
    console.log(JSON.stringify({sailing,fishing,movement,passes}));
    assert.deepEqual(errors,[]);
    for (const r of [sailing,fishing]) {
      assert.equal(r.glError,0);
      assert.ok(r.coverage<.025,r.mode+' 鱼群不应给一大片水面染色');
      assert.ok(r.bodies>=3 && r.marked>=18 && r.largest<r.marked*.65,r.mode+' 看得见数尾彼此分开的鱼');
    }
    assert.ok(new Set(movement.map(g=>g.formation)).size>=2,'需观察不同队形');
    for(const g of movement){
      const label=g.fish+' '+g.formation;
      assert.ok(g.moving>120 && g.forward>.8,label+' 游动的鱼应朝向行进方向');
      assert.ok(g.longestStep<.7,label+' 一帧内不应跳过大半个身长');
      assert.ok(g.likeRoll<.88 && g.layered>.5,label+' 相邻鱼应错开翻侧，同群应有可见水深差');
    }
    const [quiet,pass]=passes;
    assert.ok(pass.near.offset>quiet.near.offset+.7 && pass.near.speed>1.35*quiet.near.speed,
      '同一群鱼应比在静船旁游得快，并避出船的航线');
    assert.ok(pass.near.depth>quiet.near.depth+.04 && pass.range>=12 &&
      pass.clear.depth<pass.near.depth-.04 && pass.clear.speed<pass.near.speed*.8,
      '鱼群遇到驶近的船应下潜，船驶远后应减速、回到较浅水层');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
