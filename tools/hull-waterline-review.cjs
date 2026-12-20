'use strict';
// Watch the hull's waterline from fixed cameras in a 7 m storm sea, where the chase camera
// cannot see it: abeam (low and at eye height), and low off the bow and the quarter. Writes a frame sequence, a video and a contact sheet per hull and view
// to output/hull-waterline/, with the heel, trim and freeboard of every frame.
//   node tools/hull-waterline-review.cjs [sloop,catamaran,black-pearl] [seconds]
//   node tools/hull-waterline-review.cjs --calm [sloop,catamaran]
// Calm: 4 s at each speed, then 8 s stopped. Four cameras observe the same simulation tick.
const {qaGamePath}=require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
const {webgpuArgs}=require('./webgpu/run.cjs');

const calm=process.argv.includes('--calm');
const args=process.argv.slice(2).filter(a=>a!=='--calm');
const root=path.resolve(__dirname,'..'),out=path.join(root,'output',calm?'hull-waterline-calm':'hull-waterline');
const ships=(args[0] || (calm?'sloop,catamaran':'sloop,catamaran,black-pearl')).split(',');
const calmWater={wind:5.2,swell:.93};
const every=.25, speeds=[1.5,3,5,0,0], seconds=calm?4*speeds.length:Number(args[1] || 12);
if(calm) assert.ok(args.length<=1,'--calm has a fixed 20 s sequence; only the hull list is optional');
const game=pathToFileURL(qaGamePath()).href, url=game+'?test&nostart&scene=squall-passage&seed=132';
// Bearing of the eye from the bow (degrees, starboard positive), its range in hull lengths
// and its height above the hull's reference line (metres). The eye rides up over a crest
// beneath it rather than diving into it.
const VIEWS=calm?{
  abeam:{bearing:90,range:1.6,height:2}, bow:{bearing:35,range:1.4,height:1.2},
  quarter:{bearing:145,range:1.6,height:4}, wake:{bearing:180,range:1.3,height:14,astern:1.1,fov:62},
}:{
  'abeam-low':{bearing:90,range:1.3,height:.7}, abeam:{bearing:90,range:1.6,height:3},
  bow:{bearing:35,range:1.4,height:.7}, quarter:{bearing:145,range:1.4,height:.7},
};

function clearSea(weather) {
  const {Weather,Waves,OVR,Boat,Trail}=sailQA;
  // The storm preset carries additive offsets that would persist into the run.
  Object.assign(Weather.preview,{windOffset:0,swellOffset:0,electric:0});
  Weather.init(OVR.find(p=>p.name==='晴朗'));Weather.paused=true;Weather.hour=12.7;
  // Forget the storm spectrum and its wake, not the wave phases or local gusts.
  const w=Weather.cur;
  Object.assign(w,weather);
  Waves.setSea(w.wind,w.swell,w.chop,w.ripple);
  Boat.area=0;sailQA.warm(1.2);
  Trail.reset();
  return {hs:Waves.Hs,wind:w.wind};
}

function storm() {
  const {Weather,Waves,OVR}=sailQA;
  Weather.init(OVR.find(p=>p.name==='风暴'));Weather.paused=true;Weather.hour=12.7;
  // Ease the storm's wind and swell together until the significant height is 7 m.
  const {wind,swell,chop,ripple}=Weather.cur;
  let low=.3,high=1;
  for(let i=0;i<20;i++){
    const f=(low+high)/2;
    Weather.cur.wind=wind*f;Weather.cur.swell=swell*f;
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,chop,ripple);
    if(Waves.Hs>7) high=f; else low=f;
  }
  sailQA.warm(1.2);
  sailQA.Boat.area=0;
  return {hs:Waves.Hs,wind:Weather.cur.wind};
}
// Step the sea and hull, then hold the eye at its bearing from the bow and its height
// above the hull, aimed at the hull's waterline amidships.
function frame({view,steps,speed,weather}) {
  const {Boat,Cam,Waves,M4}=sailQA;
  for(let i=0;i<steps;i++){
    // Prescribe surge before each integration. Log what the existing hull solver actually delivered.
    if(speed!==undefined){
      Boat.u=speed;Boat.v=Boat.yawRate=0;
      Object.assign(sailQA.Weather.cur,weather);
    }
    sailQA.step(1/60);
  }
  const a=Boat.heading+view.bearing*Math.PI/180, range=view.range*Boat.ship.length;
  const eyeX=Boat.x+Math.sin(a)*range, eyeZ=Boat.z+Math.cos(a)*range;
  Cam.mode=3;Cam.frameX=Cam.frameY=0;Cam.dbgFov=view.fov || 38;
  Cam.dbgPos=[eyeX,Math.max(Boat.y+view.height,Waves.height(eyeX,eyeZ)+.3),eyeZ];
  const back=(view.astern || 0)*Boat.ship.length;
  Cam.dbgTgt=[Boat.x-back*Math.sin(Boat.heading),Boat.y+.15*Boat.ship.depth,Boat.z-back*Math.cos(Boat.heading)];
  Cam.update(0);
  const presented=sailQA.render();
  if(speed!==undefined && !presented) throw Error('No frame submitted at '+sailQA.S.simT);
  // Freeboard at the stem, amidships and the stern: rail height above the passing sea.
  const freeboard=[.45,0,-.45].map(f=>{
    const local=[0,sailQA.hullData(Boat.ship).deck(f*Boat.ship.length),f*Boat.ship.length];
    const world=M4.xform(Boat.model,local);
    return +(world[1]-Waves.height(world[0],world[2])).toFixed(2);
  });
  const trail=sailQA.Trail;
  return {t:+sailQA.S.simT.toFixed(2),heel:+(Boat.roll*180/Math.PI).toFixed(1),trim:+(Boat.pitch*180/Math.PI).toFixed(1),
    ...(speed===undefined?{}:{requested:speed,u:Boat.u,v:Boat.v,x:Boat.x,z:Boat.z,hs:Waves.Hs,wind:sailQA.Weather.cur.wind,wake:trail.n,
      lastEmission:trail.head && {x:trail.head.x,z:trail.head.z,age:sailQA.S.simT-trail.head.t}}),
    freeboard,image:sailQA.canvas.toDataURL('image/jpeg',.92).split(',')[1]};
}

(async()=>{
  const lock=require('./gpu-lock.cjs').acquireGpuSlot(calm?'hull-waterline --calm':'hull-waterline storm');
  let browser;
  try{
    browser=await launchBrowser({args:webgpuArgs()});
    for(const ship of ships){
      // Hulls change in harbour; the storm scene then opens with the chosen one.
      const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
      const page=await context.newPage();
      await page.goto(game+'?test&nostart');
      await grantFixtureHull(page,ship);
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#fleet-open').click();
      await page.locator('[data-ship="'+ship+'"]').click();
      await waitForFixtureHull(page,ship);
      await page.goto(url);
      await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error');
      assert.equal(await page.evaluate(()=>sailQA.Boat.ship.id),ship);
      const sea=calm?await page.evaluate(clearSea,calmWater):await page.evaluate(storm);
      console.log(ship,calm?'calm sea':'storm sea',JSON.stringify(sea));
      if(calm) assert.ok(Math.abs(sea.hs-1.47)<.1,'unexpected calm sea: '+JSON.stringify(sea));
      else assert.ok(Math.abs(sea.hs-7)<.3,'the review needs a storm sea of about 7 m: '+JSON.stringify(sea));
      const shots=Object.entries(VIEWS).map(([name,view])=>{
        const folder=path.join(out,ship,name);
        fs.rmSync(folder,{recursive:true,force:true});fs.mkdirSync(folder,{recursive:true});
        return {name,view,folder,log:[]};
      });
      // Preserve the original storm run: each view follows the previous one.
      for(const group of calm?[shots]:shots.map(shot=>[shot])){
        for(let i=0;i<seconds/every;i++){
          if(i%16===0) lock.touch();
          const speed=calm?speeds[Math.floor(i*every/4)]:undefined;
          for(const [index,{view,folder,log}] of group.entries()){
            const steps=index?0:(!calm && i===0?1:Math.round(every*60));
            const {image,...pose}=await page.evaluate(frame,{view,steps,speed,weather:calmWater});
            if(calm){
              if(index) assert.equal(pose.t,group[0].log[i].t,'camera advanced the simulation');
              if(i) assert.ok(Math.abs(pose.t-log[i-1].t-every)<1e-6,'unexpected capture interval');
            }
            fs.writeFileSync(path.join(folder,'f-'+String(i).padStart(3,'0')+'.jpg'),Buffer.from(image,'base64'));
            log.push(pose);
          }
        }
      }
      for(const {name,folder,log} of shots){
        if(calm){
          const stop=log[12/every-1].lastEmission, end=log.at(-1).lastEmission;
          assert.ok(stop && end && end.x===stop.x && end.z===stop.z && Math.abs(end.age-stop.age-8)<1e-6,
            'Stopped hull must leave the old stern knot to age in place');
        }
        fs.writeFileSync(path.join(folder,'poses.json'),JSON.stringify(log));
        execFileSync('ffmpeg',['-loglevel','error','-y','-framerate',String(1/every),'-i',path.join(folder,'f-%03d.jpg'),
          '-c:v','libx264','-pix_fmt','yuv420p','-crf','18',path.join(folder,'clip.mp4')]);
        execFileSync('ffmpeg',['-loglevel','error','-y','-i',path.join(folder,'f-%03d.jpg'),
          '-vf',calm?'select=not(mod(n+1\\,5)),scale=480:-1,tile=4x4':'select=not(mod(n\\,3)),scale=480:-1,tile=4x4','-frames:v','1',path.join(folder,'sheet.jpg')]);
        const low=Math.min(...log.flatMap(p=>p.freeboard)), heel=Math.max(...log.map(p=>Math.abs(p.heel)));
        const awash=log.filter(p=>Math.max(...p.freeboard)<0).length;
        console.log(ship,name,'frames',log.length,'max heel',heel,'least freeboard',low,'whole rail under',awash,'→',path.relative(root,folder));
      }
      await context.close();
    }
  }finally{
    try{await browser?.close();}finally{lock.release();}
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
