const {launchBrowser}=require('../tools/browser.cjs'),{qaGameURL}=require('../tools/qa-build.cjs'),{applyFixedQuality,seedGame}=require('../tools/performance-scenes.cjs'),fs=require('fs');
const lock=require('../tools/gpu-lock.cjs').acquireGpuSlot('pine approach #269');
(async()=>{const url=qaGameURL()+'?test&practice&scene=08&seed=6629',browser=await launchBrowser();
try{for(const [time,hour] of [['noon',12],['dusk',17.8]]){
const path='output/ground/'+process.argv[2]+'-'+time; fs.mkdirSync(path,{recursive:true});
const page=await browser.newPage({viewport:{width:1280,height:720}});page.on('pageerror',console.error);
await page.addInitScript(seedGame,6629);await page.goto(url);await page.waitForFunction(()=>window.sailQA?.rendererReady&&sailQA.sleeperReady!==false);
await page.evaluate(applyFixedQuality,{quality:2,renderScale:1});
await page.evaluate(()=>sailQA.coastMaterials.prepared);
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
 window.shore=(u,v,a,b,pitch)=>{
   const h=q.CampShore;
   h.player=S.world(u,v);h.face(S.world(a,b),pitch); q.CampLife.refresh(0);C.update(0);
   if(!q.render())throw Error('shore render failed');
   return q.canvas.toDataURL('image/jpeg',.98).split(',')[1];
 };
 return {profile:Array.from({length:22},(_,i)=>[i-18,+S.ground(0,i-18).toFixed(2)]),R:I.R,len,r,heading,ship:B.ship.id,quality:q.RT.quality,backend:q.rendererInfo.actual,weather:A.cur.cloud,canvas:[q.canvas.width,q.canvas.height],names:q.OVR.map(p=>p.name)};
},hour));
await page.evaluate(()=>{for(let i=0;i<8;i++)snap(1000,false)});
const save=(k,jpg)=>fs.writeFileSync(path+'/'+k+'.jpg',Buffer.from(jpg,'base64'));
for(const d of [1000,200,50]){
 const jpg=await page.evaluate(d=>{for(let i=0;i<7;i++)snap(d,true);return snap(d,false)},d);
 save(d,jpg);
}
await page.screenshot({path:path+'/sea-ui.png'});
await page.evaluate(hour=>{
 const q=sailQA,w=q.PineCampSite.landingWater;
 q.returnToVoyage({...q.voyagePosition(),x:w.x,z:w.z-q.Anchorage.bow,heading:0,area:0,u:0,v:0,hour,hourTgt:null});q.resetInput();q.steadyDeparture();q.Anchorage.drop();
 if(!q.CampShore.land())throw Error('failed landing');q.warm(2);q.CampShore.crossing=null;q.Cam.update(0);q.render()
},hour);
await page.waitForFunction(()=>{sailQA.render();return sailQA.harbourRenderer.camp.assetState==='ready'});
await page.evaluate(hour=>{
 const q=sailQA,A=q.Weather; A.hour=hour; A.init(q.OVR.find(w=>w.name==='晴朗'));A.paused=true;
 for(let i=0;i<8;i++){q.step(1/30);A.hour=hour;q.Sky.update(A.cur,hour);q.CampLife.refresh(0);q.Cam.update(0);q.render()}
},hour);
for(const [k,...args] of [['5',2.4,-7,5.4,-3,-.32],['floor',4,-3,7,1,-.61],['beach',2,-11,6,-14,-.53],['rock',19,-5,22,-1,-.37]]){
 save(k,await page.evaluate(args=>{for(let i=0;i<4;i++)shore(...args);return shore(...args)},args));
}
await page.screenshot({path:path+'/ui.png'});await page.close();
}}finally{await browser.close()}})().finally(()=>lock.release?.())
