const root=process.argv[2],tag=process.argv[3];process.chdir(root);
const {qaGamePath}=require(root+'/tools/qa-build.cjs');const {launchBrowser}=require(root+'/tools/browser.cjs');
const {webgpuArgs}=require(root+'/tools/webgpu/run.cjs');const {pathToFileURL}=require('node:url');const fs=require('fs');
(async()=>{const b=await launchBrowser({args:webgpuArgs()});const p=await (await b.newContext({viewport:{width:1280,height:720}})).newPage();
await p.goto(pathToFileURL(qaGamePath()).href+'?test&nostart&scene=squall-passage&seed=7');await p.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:120000});
for(const [n,w] of [['wind','大风'],['storm','风暴']]){
 const i0=await p.evaluate(w=>{const {Weather,Waves,OVR,Boat,Cam}=sailQA;const i=OVR.findIndex(x=>x.name===w);if(i<0)return OVR.map(o=>o.name);Weather.init(OVR[i]);Weather.paused=true;Weather.hour=13;sailQA.warm(1.2);Cam.mode=2;for(let k=0;k<120;k++)sailQA.step(1/60);return {hs:Waves.Hs,u:Boat.u}},w);console.log(tag,n,JSON.stringify(i0));
 for(let f=0;f<60;f++){const r=await p.evaluate(()=>{const {Cam,Boat}=sailQA;Cam.mode=2;for(let k=0;k<20;k++){sailQA.step(1/60);Cam.update(1/60);}sailQA.render();return [sailQA.canvas.toDataURL('image/jpeg',.85).split(',')[1],Boat.u]});
  fs.writeFileSync(`/tmp/wall/${tag}-${n}-${String(f).padStart(2,'0')}.jpg`,Buffer.from(r[0],'base64'));}}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
