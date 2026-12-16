const root=process.argv[2];process.chdir(root);
const {qaGamePath}=require(root+'/tools/qa-build.cjs');const {launchBrowser}=require(root+'/tools/browser.cjs');
const {webgpuArgs}=require(root+'/tools/webgpu/run.cjs');const {pathToFileURL}=require('node:url');const fs=require('fs');
(async()=>{const b=await launchBrowser({args:webgpuArgs()});const p=await (await b.newContext({viewport:{width:1600,height:900}})).newPage();
// The rain-night trial voyage the prologue is built on, with its own weather and the player's own cameras.
await p.goto(pathToFileURL(qaGamePath()).href+'?test&nostart&practice=prologue&scene=rain-lighthouse&seed=7');
await p.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:120000});
for(const u of [1.8,3.2]) for(const mode of [0,2]){
 const r=await p.evaluate(([u,mode])=>{const {Boat,Cam,Waves,Weather,Sky}=sailQA;Boat.area=0;for(let k=0;k<480;k++){Boat.u=u;Boat.v=0;sailQA.step(1/60);}
  Cam.mode=mode;for(let k=0;k<60;k++){Boat.u=u;sailQA.step(1/60);Cam.update(1/60);}sailQA.render();
  return {hs:+Waves.Hs.toFixed(2),hour:+Weather.hour.toFixed(2),scene:Weather.cur.name,bio:Weather.cur.bio,img:sailQA.canvas.toDataURL('image/jpeg',.93).split(',')[1]}},[u,mode]);
 fs.writeFileSync('/tmp/sea/pro-'+u+'-'+mode+'.jpg',Buffer.from(r.img,'base64'));delete r.img;console.log(u,mode,JSON.stringify(r));}
await b.close();})().catch(e=>{console.error(e);process.exit(1)});
