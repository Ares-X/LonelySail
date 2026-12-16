// Chase, deck-level and close stern/bow looks in player-like conditions.
const root=process.argv[2];process.chdir(root);
const {qaGamePath}=require(root+'/tools/qa-build.cjs');const {launchBrowser}=require(root+'/tools/browser.cjs');
const {webgpuArgs}=require(root+'/tools/webgpu/run.cjs');const {pathToFileURL}=require('node:url');const fs=require('fs');
(async()=>{const b=await launchBrowser({args:webgpuArgs()});const p=await (await b.newContext({viewport:{width:1600,height:900}})).newPage();
const url=pathToFileURL(qaGamePath()).href+'?test&nostart&scene=squall-passage&seed=7';
await p.goto(url);await p.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:120000});
const sets=[['fair','晴朗',15.5,4],['rain','大雨',21,3.2],['storm','风暴',13,4]];
for(const [n,w,h,u] of sets){
 const info=await p.evaluate(([w,h,u])=>{const {Weather,Waves,OVR,Boat}=sailQA;const i=OVR.find(x=>x.name===w);Weather.init(i);Weather.paused=true;Weather.hour=h;sailQA.warm(1.2);Boat.area=0;
  for(let k=0;k<420;k++){Boat.u=u;Boat.v=0;sailQA.step(1/60);}return {hs:Waves.Hs,names:OVR.map(o=>o.name)}},[w,h,u]);console.log(n,JSON.stringify(info));
 const V={chase:[165,2.1,4.2,42],bowclose:[40,.85,1.5,40],sternclose:[160,.95,1.8,42],down:[-60,.8,3.4,42]};
 for(const [v,[br,r,ht,fov]] of Object.entries(V)){
  const img=await p.evaluate(([br,r,ht,fov,u,v])=>{const {Boat,Cam,Waves}=sailQA;for(let k=0;k<20;k++){Boat.u=u;sailQA.step(1/60);}
   const a=Boat.heading+br*Math.PI/180,L=Boat.ship.length,x=Boat.x+Math.sin(a)*r*L,z=Boat.z+Math.cos(a)*r*L;
   Cam.mode=3;Cam.frameX=Cam.frameY=0;Cam.dbgFov=fov;Cam.dbgPos=[x,Math.max(Boat.y+ht,Waves.height(x,z)+.5),z];
   const e=v==='bowclose'||v==='down'?.36:v==='sternclose'?-.5:-.2;Cam.dbgTgt=[Boat.x+e*L*Math.sin(Boat.heading),Boat.y+.1,Boat.z+e*L*Math.cos(Boat.heading)];
   Cam.update(0);sailQA.render();return sailQA.canvas.toDataURL('image/jpeg',.93).split(',')[1]},[br,r,ht,fov,u,v]);
  fs.writeFileSync('/tmp/sea/'+n+'-'+v+'.jpg',Buffer.from(img,'base64'));}}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
