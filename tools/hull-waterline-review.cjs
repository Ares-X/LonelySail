'use strict';
// Watch the hull's waterline from fixed cameras in a 7 m storm sea, where the chase camera
// cannot see it: abeam (low and at eye height), and low off the bow and the quarter. Writes a frame sequence, a video and a contact sheet per hull and view
// to output/hull-waterline/, with the heel, trim and freeboard of every frame.
//   node tools/hull-waterline-review.cjs [sloop,catamaran,black-pearl] [seconds]
const {qaGamePath}=require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
const {webgpuArgs}=require('./webgpu/run.cjs');

const root=path.resolve(__dirname,'..'),out=path.join(root,'output','hull-waterline');
const ships=(process.argv[2] || 'sloop,catamaran,black-pearl').split(',');
const seconds=Number(process.argv[3] || 12), every=.25;
const game=pathToFileURL(qaGamePath()).href, url=game+'?test&nostart&scene=squall-passage&seed=132';
// Bearing of the eye from the bow (degrees, starboard positive), its range in hull lengths
// and its height above the hull's reference line (metres). The eye rides up over a crest
// beneath it rather than diving into it.
const VIEWS={
  'abeam-low':{bearing:90,range:1.3,height:.7}, abeam:{bearing:90,range:1.6,height:3},
  bow:{bearing:35,range:1.4,height:.7}, quarter:{bearing:145,range:1.4,height:.7},
};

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
function frame({view,steps}) {
  const {Boat,Cam,Waves,M4}=sailQA;
  for(let i=0;i<steps;i++) sailQA.step(1/60);
  const a=Boat.heading+view.bearing*Math.PI/180, range=view.range*Boat.ship.length;
  const eyeX=Boat.x+Math.sin(a)*range, eyeZ=Boat.z+Math.cos(a)*range;
  Cam.mode=3;Cam.frameX=Cam.frameY=0;Cam.dbgFov=38;
  Cam.dbgPos=[eyeX,Math.max(Boat.y+view.height,Waves.height(eyeX,eyeZ)+.3),eyeZ];
  Cam.dbgTgt=[Boat.x,Boat.y+.15*Boat.ship.depth,Boat.z];
  Cam.update(0);sailQA.render();
  // Freeboard at the stem, amidships and the stern: rail height above the passing sea.
  const freeboard=[.45,0,-.45].map(f=>{
    const local=[0,sailQA.hullData(Boat.ship).deck(f*Boat.ship.length),f*Boat.ship.length];
    const world=M4.xform(Boat.model,local);
    return +(world[1]-Waves.height(world[0],world[2])).toFixed(2);
  });
  return {t:+sailQA.S.simT.toFixed(2),heel:+(Boat.roll*180/Math.PI).toFixed(1),trim:+(Boat.pitch*180/Math.PI).toFixed(1),
    freeboard,image:sailQA.canvas.toDataURL('image/jpeg',.92).split(',')[1]};
}

(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  try{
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
      const sea=await page.evaluate(storm);
      console.log(ship,'storm sea',JSON.stringify(sea));
      assert.ok(Math.abs(sea.hs-7)<.3,'the review needs a storm sea of about 7 m: '+JSON.stringify(sea));
      for(const [name,view] of Object.entries(VIEWS)){
        const folder=path.join(out,ship,name);fs.rmSync(folder,{recursive:true,force:true});fs.mkdirSync(folder,{recursive:true});
        const log=[];
        for(let i=0;i<seconds/every;i++){
          const {image,...pose}=await page.evaluate(frame,{view,steps:i?Math.round(every*60):1});
          fs.writeFileSync(path.join(folder,'f-'+String(i).padStart(3,'0')+'.jpg'),Buffer.from(image,'base64'));
          log.push(pose);
        }
        fs.writeFileSync(path.join(folder,'poses.json'),JSON.stringify(log));
        execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','8','-i',path.join(folder,'f-%03d.jpg'),
          '-c:v','libx264','-pix_fmt','yuv420p','-crf','18',path.join(folder,'clip.mp4')]);
        execFileSync('ffmpeg',['-loglevel','error','-y','-i',path.join(folder,'f-%03d.jpg'),
          '-vf','select=not(mod(n\\,3)),scale=480:-1,tile=4x4','-frames:v','1',path.join(folder,'sheet.jpg')]);
        const low=Math.min(...log.flatMap(p=>p.freeboard)), heel=Math.max(...log.map(p=>Math.abs(p.heel)));
        const awash=log.filter(p=>Math.max(...p.freeboard)<0).length;
        console.log(ship,name,'frames',log.length,'max heel',heel,'least freeboard',low,'whole rail under',awash,'→',path.relative(root,folder));
      }
      await context.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
