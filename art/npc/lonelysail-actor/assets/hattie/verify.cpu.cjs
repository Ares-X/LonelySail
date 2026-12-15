'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const {build,digest,defaultRoot}=require('./preview.cjs');
const cases=[['rest',.16],['eyes',.64],['turn',1.13],['look',1.94],['hold',2.62],['return',3.46],['end',4.42]];
async function verify(root,out){
 const {chromium}=createRequire(path.join(root,'package.json'))('playwright-core');
 const file=path.join(out,'hattie.html'),compiled=await build(root,file);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,
  args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
 const receipt={browser:browser.version(),compiled,frames:[],portraits:[],errors:[],external:[]};
 try{
  const ctx=await browser.newContext({viewport:{width:1000,height:741},offline:true,deviceScaleFactor:1});
  await ctx.route(/^https?:/,r=>{receipt.external.push(r.request().url());return r.abort();});
  const page=await ctx.newPage();
  page.on('pageerror',e=>receipt.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')receipt.errors.push(m.text());});
  await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>!!window.hattieAuthor);
  const controls={play:'#toggle',time:'#time',slider:'#seek',camera:'#camera'};
  const start=()=>page.locator(controls.play).click();
  const wait=t=>page.waitForFunction(t=>Number.parseFloat(document.querySelector('#time').value)>=t,t,{timeout:9000});
  async function capture(name,t,yaw,head=false,warm=true){
   const result=await page.evaluate(({t,yaw,head,warm})=>{
    const canvas=document.querySelector('#stage'),p=canvas.getContext('2d'),stroke=p.stroke;
    let s,handContours=0,palmInFill=false;
    p.stroke=function(...args){
     const [outline]=args;
     // The outline is the same Path2D passed to the palm's fill, not a
     // test replica or a test of the apparent color over the table shadow.
     if(!head&&outline instanceof Path2D&&this.strokeStyle==='#805640'){
      handContours++;
      const [x,y]=HattieAuthor.project(HattieAuthor.hand.palm,yaw),pt=this.getTransform().transformPoint({x,y});
      palmInFill=[[0,0],[-.75,0],[.75,0],[0,-.75],[0,.75]]
       .every(([dx,dy])=>this.isPointInPath(outline,pt.x+dx,pt.y+dy));
     }
     return stroke.apply(this,args);
    };
    try{s=head?window.hattieAuthor.portrait(t,yaw,warm):window.hattieAuthor.seek(t,yaw);}
    finally{p.stroke=stroke;}
    const point=HattieAuthor.project(s.hand.middle,yaw).map(x=>Math.round(2*x));
    const fixedHand=head?null:Array.from(p.getImageData(point[0]-1,point[1]-1,3,3).data);
    const fingerPads=head?null:Object.fromEntries(['index','middle','ring'].map(k=>{
     const [x,y]=HattieAuthor.project(s.hand[k],yaw).map(n=>Math.round(2*n));
     const pixels=p.getImageData(x,y-2,1,4).data;
     return [k,[Array.from(pixels.subarray(0,3)),Array.from(pixels.subarray(12,15))]];
    }));
    let silhouette=null;
    if(head){
     const b=p.getImageData(0,0,canvas.width,canvas.height).data;let n=0;
     for(let i=3;i<b.length;i+=4)if(b[i]===255)n++;
     silhouette=n;
    }
    return {phase:s.phase,looks:s.looks,headYaw:s.headYaw,eyeYaw:s.eyeYaw,shoulder:s.shoulder,
      target:s.intercept?.where,hand:fixedHand,fingerPads,palmSupported:handContours===1&&palmInFill,alphaSolid:silhouette,png:canvas.toDataURL().split(',')[1]};
   },{t,yaw,head,warm});
   const {png,...info}=result,bytes=Buffer.from(png,'base64');
   assert.ok(bytes.length>20000);
   if(name)fs.writeFileSync(path.join(out,name+'.png'),bytes);
   return {name,t,yaw,head,warm,sha:digest(bytes),...info};
  }
  await start();await wait(.36);await start();
  const t=await page.locator(controls.time).textContent();
  await page.waitForTimeout(245);assert.equal(await page.locator(controls.time).textContent(),t);
  await page.locator(controls.slider).fill('1.94');
  await page.locator(controls.camera).selectOption('18');
  assert.equal(await page.locator(controls.time).textContent(),'1.94 s');
  for(const yaw of [-18,0,18]){
   const rows=[];
   for(const [name,t]of cases){
    const r=await capture('scene'+yaw+'-'+name,t,yaw);rows.push(r);receipt.frames.push(r);
   }
   assert.equal(new Set(rows.map(r=>r.sha)).size,rows.length);
   assert.equal(rows[1].headYaw,rows[0].headYaw);assert.ok(rows[1].eyeYaw>rows[0].eyeYaw&&rows[1].shoulder===0);
   assert.ok(rows[3].looks&&rows[4].looks&&!rows[6].looks);
   for(const r of rows)assert.deepEqual(r.hand,rows[0].hand,JSON.stringify([r.name,r.hand,rows[0].hand]));
   const replay=await capture(null,rows[3].t,yaw);
   assert.equal(replay.sha,rows[3].sha);
  }
  for(const yaw of [-43,0,43]){
   const pair=[];
   for(const warm of [false,true]){
    const r=await capture('portrait'+yaw+(warm?'-warm':'-neutral'),.38,yaw,true,warm);
    pair.push(r);receipt.portraits.push(r);
   }
   assert.ok(pair[0].alphaSolid>35000);assert.equal(pair[0].alphaSolid,pair[1].alphaSolid);
   assert.notEqual(pair[0].sha,pair[1].sha);
  }
  const unsupported=receipt.frames.filter(r=>!r.palmSupported).map(r=>({t:r.t,yaw:r.yaw}));
  assert.deepEqual(unsupported,[],'palm anchor inside rendered hand fill: '+JSON.stringify(unsupported));
  // Check rendered contact as well as constant pose points. The sample
  // just inside a pad should be lit skin; just below it is table/shadow.
  const missed=[];
  for(const r of receipt.frames)for(const [finger,[[red,green],[underR,underG]]] of Object.entries(r.fingerPads)){
   if(red<145||red-green<42||underR-underG>=42)
    missed.push({t:r.t,yaw:r.yaw,finger,rgb:r.fingerPads[finger]});
  }
  assert.deepEqual(missed,[],'finger pads painted at their supported anchors: '+JSON.stringify(missed));
  await page.evaluate(()=>window.hattieAuthor.seek(0,0));
  await start();await wait(4.42);
  assert.equal(await page.locator(controls.play).textContent(),'播放');
  const played=Buffer.from(await page.evaluate(()=>document.querySelector('#stage').toDataURL().split(',')[1]),'base64');
  assert.equal(digest(played),receipt.frames.find(f=>f.name==='scene0-end').sha);
  await start();await wait(.35);
  assert.equal(await page.locator(controls.play).textContent(),'暂停');
  await start();
  receipt.playback={seconds:4.42,matchDirectSeek:true,replayFromStart:true,hash:digest(played)};
  assert.deepEqual(receipt.errors,[]);assert.deepEqual(receipt.external,[]);
  await ctx.close();
 }finally{
  await browser.close();
  fs.writeFileSync(path.join(out,'capture.json'),JSON.stringify(receipt,null,2)+'\n');
 }
 console.log(JSON.stringify({browser:receipt.browser,frames:receipt.frames.length,portraitPairs:receipt.portraits.length/2,
  playback:receipt.playback,staticContactAtAllCameras:true,paintedPalmSamples:receipt.frames.length,paintedContactSamples:receipt.frames.length*3,errors:receipt.errors,external:receipt.external},null,2));
}
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(os.tmpdir(),'hattie-photo-'));
const flag=process.argv.indexOf('--game-root'),root=flag===-1?defaultRoot:path.resolve(process.argv[flag+1]);
verify(root,out).catch(e=>{console.error(e);process.exitCode=1;});
