const {launchBrowser}=require('../tools/browser.cjs'),{qaGameURL}=require('../tools/qa-build.cjs'),{applyFixedQuality,seedGame}=require('../tools/performance-scenes.cjs'),fs=require('fs');
const lock=require('../tools/gpu-lock.cjs').acquireGpuSlot('pine approach #269');
(async()=>{const url=qaGameURL()+'?test&practice&scene=08&seed=6629',browser=await launchBrowser();
try{for(const [time,hour] of [['noon',12],['dusk',17.8]]){
const path='output/269/'+process.argv[2]+'-'+time; fs.mkdirSync(path,{recursive:true});
const page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',console.error);
await page.addInitScript(seedGame,6629);await page.goto(url);await page.waitForFunction(()=>window.sailQA?.rendererReady&&sailQA.sleeperReady!==false);
await page.evaluate(applyFixedQuality,{quality:2,renderScale:1});
console.log(await page.evaluate(hour=>{
 const q=sailQA,{Boat:B,Cam:C,Waves:W,Weather:A,PineCampSite:S,Islands}=q,I=Islands.landmarks.find(i=>i.kind==='pines'),{x,z}=S.landingWater;
 const len=Math.hypot(x-I.x,z-I.z),ux=(I.x-x)/len,uz=(I.z-z)/len,heading=Math.atan2(ux,uz);
 let r=len;while(q.islHeightJ(I,-ux*r,-uz*r)<.16)r-=.1;
 W.originX=x;W.originZ=z; B.heading=heading;B.x=(len-r-1000)*ux;B.z=(len-r-1000)*uz;
 Islands.timer=0;Islands.update(0);A.hour=hour;A.paused=true;A.init(q.OVR.find(w=>w.name==='晴朗'));A.paused=true;
 q.warm(2); C.mode=3; C.frameX=C.frameY=0;C.dbgFov=36;
 window.snap=(d,step)=>{
   if(step){q.step(1/30);q.step(1/30);}
   const px=x+(len-r-d)*ux-W.originX,pz=z+(len-r-d)*uz-W.originZ;
   Object.assign(B,{x:px,z:pz,heading,u:3,v:0,yawRate:0});B.model=q.M4.trs([px,B.y,pz],heading,B.pitch,B.roll);B.inv=q.M4.inv(B.model);A.hour=hour;A.update(0);q.Sky.update(A.cur,hour);
   Islands.timer=0;Islands.update(0);
   C.dbgPos=[px-19*ux+8*uz,5.8,pz-19*uz-8*ux];C.dbgTgt=[px+ux*(d+r),6,pz+uz*(d+r)];C.update(0);
   if(!q.render())throw Error('render failed '+document.querySelector('#err').textContent);
   return q.canvas.toDataURL('image/jpeg',.96).split(',')[1];
 };
 return {R:I.R,len,r,heading,ship:B.ship.id,quality:q.RT.quality,backend:q.rendererInfo.actual,weather:A.cur.cloud,canvas:[q.canvas.width,q.canvas.height],names:q.OVR.map(p=>p.name)};
},hour));
await page.evaluate(()=>{for(let i=0;i<8;i++)snap(1000,false)});
const N=process.argv[2]==='probe'?6:450;
for(let i=0;i<N;i++){
 const d=1000*Math.pow(.05,i/(N-1));
 const jpg=await page.evaluate(d=>snap(d,true),d);
 fs.writeFileSync(path+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(jpg,'base64'));
 if(i%100===0)console.log(time,i,d);
}
await page.screenshot({path:path+'/ui.png'});await page.close();
}}finally{await browser.close()}})().finally(()=>lock.release?.())
