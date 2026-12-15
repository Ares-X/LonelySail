'use strict';
const path=require('node:path');
const os=require('node:os');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const {build,digest,defaultRoot}=require('./preview.cjs');
const points=[['brace',0],['cut1',.83],['return',1.64],['cut2',2.67],['park',3.34],['hover',4.02],['touch',4.45],['hold',5.42]];
const camera=[-21,0,21];
async function verify(root,out){
 const {chromium}=createRequire(path.join(root,'package.json'))('playwright-core');
 const file=path.join(out,'abner.html'),buildReceipt=await build(root,file);
 const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH||undefined,headless:true,
  args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']
 });
 const state={engine:browser.version(),build:buildReceipt,holding:[],poses:[],head:[],errors:[],external:[],release:[]};
 try{
  const ctx=await browser.newContext({viewport:{width:1000,height:776},offline:true,deviceScaleFactor:1});
  await ctx.route(/^https?:/,r=>{state.external.push(r.request().url());return r.abort();});
  const page=await ctx.newPage();
  page.on('pageerror',e=>state.errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')state.errors.push(m.text());});
  await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>!!window.abnerAuthor);
  // Compare tiny time steps across release onset, former outline switch and settling.
  // Count only visible RGB changes around the real projected wrist, not subpixel noise.
  for(const yaw of camera){
   const rows=await page.evaluate(y=>{
    const c=document.querySelector('canvas'),p=c.getContext('2d'),at=3.61811575;
    return [[3.4298,3.4302],[at-.00035,at+.00035],[3.6698,3.6702]].map(([a,b])=>{
     const take=t=>{
      const pose=window.abnerAuthor.seek(t,y),[x,yPix]=Abner.project(pose.wrist,y).map(k=>Math.round(2*k));
      return p.getImageData(x-39,yPix-34,78,68).data;
     };
     const before=take(a),after=take(b);
     let visible=0;
     for(let i=0;i<before.length;i+=4)
      if(Math.max(Math.abs(before[i]-after[i]),Math.abs(before[i+1]-after[i+1]),Math.abs(before[i+2]-after[i+2]))>=12)visible++;
     return {a,b,visible};
    });
   },yaw);
   state.release.push({yaw,rows});
   assert.ok(rows.every(r=>r.visible<=64),'Hand outline jumped across release at yaw '+yaw+': '+JSON.stringify(rows));
  }
  await page.evaluate(()=>window.abnerAuthor.seek(0,0));
  await page.locator('#toggle').click();
  await page.waitForFunction(()=>parseFloat(document.querySelector('#time').value)>.22);
  await page.locator('#toggle').click();
  const time=await page.locator('#time').textContent();
  await page.waitForTimeout(125);
  assert.equal(await page.locator('#time').textContent(),time,'Paused once, not redrawn by a second loop');
  await page.locator('#seek').fill('2.67');
  assert.equal(await page.locator('#time').textContent(),'2.67 s');
  await page.locator('#camera').selectOption('21');
  assert.equal(await page.locator('#time').textContent(),'2.67 s');
  async function grab(name,t,yaw,head=false){
   const data=await page.evaluate(({t,yaw,head})=>{
    const s=head?window.abnerAuthor.head(yaw,t):window.abnerAuthor.seek(t,yaw);
    const c=document.querySelector('canvas'),p=c.getContext('2d');
    const projected=Abner.project(s.index,yaw).map(x=>Math.round(2*x));
    const indexColors=head?[]:[...p.getImageData(projected[0]-1,projected[1]-1,3,3).data];
    const hero=p.getImageData(390,177,145,130).data;
    return {s,indexColors,nonBlank:hero.some(x=>x>0),png:c.toDataURL().split(',')[1]};
   },{t,yaw,head});
   const {png,...info}=data,bytes=Buffer.from(png,'base64');
   assert.ok(info.nonBlank&&bytes.length>18e3);
   if(name)fs.writeFileSync(path.join(out,name+'.png'),bytes);
   return {name,t,yaw,sha:digest(bytes),...info};
  }
  for(const yaw of camera){
   const poses=[];
   for(const [name,t]of points){
    const r=await grab('view'+yaw+'-'+name,t,yaw);
    poses.push(r);state.poses.push(r);
   }
   assert.equal(new Set(poses.map(r=>r.sha)).size,points.length);
   const index=poses.find(r=>r.name.endsWith('-touch')),hover=poses.find(r=>r.name.endsWith('-hover'));
   assert.ok(hover.s.index[0]<index.s.index[0]-5);
   for(const testPoint of [poses[0],index]){
    const replay=await grab(null,testPoint.t,yaw);
    assert.equal(replay.sha,testPoint.sha);
   }
   // The same groove pixel area must change between hover and actual touch.
   const mark=await page.evaluate(y=>{
    const c=document.querySelector('canvas'),p=c.getContext('2d');
    const s=Abner.sample(4.45),[u,v]=Abner.project(s.index,y).map(x=>Math.round(2*x));
    function pix(t){window.abnerAuthor.seek(t,y);return [...p.getImageData(u-1,v-2,4,4).data];}
    return [pix(4.02),pix(4.45)];
   },yaw);
   assert.notDeepEqual(mark[0],mark[1]);
   state.holding.push({yaw,timestamp:4.45,changed:mark[0].filter((v,i)=>v!==mark[1][i]).length,replayed:true});
  }
  await page.evaluate(()=>window.abnerAuthor.seek(0,0));
  await page.locator('#toggle').click();
  await page.waitForFunction(()=>document.querySelector('#time').value==='5.62 s',{},{timeout:10000});
  assert.equal(await page.locator('#toggle').textContent(),'播放');
  const played=Buffer.from(await page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]),'base64');
  const last=await grab('played-endpoint',5.62,0);
  assert.equal(digest(played),last.sha);
  state.fullTimeline={seconds:5.62,endedOnIdleButton:true,lastFrameSHA256:last.sha,matchesDirectSeek:true};
  for(const yaw of [-43,0,43])state.head.push(await grab('head'+yaw,.1,yaw,true));
  assert.equal(new Set(state.head.map(p=>p.sha)).size,3);
  assert.deepEqual(state.errors,[]);assert.deepEqual(state.external,[]);
  await ctx.close();
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,'capture.json'),JSON.stringify(state,null,2)+'\n');
 console.log(JSON.stringify({engine:state.engine,hardwareAccelerationDisabled:true,firstFrameReplay:state.holding,
   poses:state.poses.length,heads:state.head.length,release:state.release,fullTimeline:state.fullTimeline,controls:'play, pause, scrub, camera',external:state.external.length},null,2));
}
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(os.tmpdir(),'abner-author-'));
const flag=process.argv.indexOf('--game-root'),root=flag===-1?defaultRoot:path.resolve(process.argv[flag+1]);
verify(root,out).catch(e=>{console.error(e);process.exitCode=1;});
