'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const {build,digest,defaultRoot}=require('./preview.cjs');
const poses=[['ready',.22],['cross',1.87],['both',2.51],['draw',3.23],['slack',3.72],['close',4.68],['held',5.76]];
const views=[-18,0,18];
async function verify(root,out){
 const req=createRequire(path.join(root,'package.json')),{chromium}=req('playwright-core');
 const html=path.join(out,'mabel.html'),source=await build(root,html);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,
  args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
 const proof={engine:browser.version(),source,stage:[],head:[],thread:[],load:[],external:[],errors:[]};
 try{
  const ctx=await browser.newContext({viewport:{width:1000,height:780},offline:true,deviceScaleFactor:1});
  await ctx.route(/^https?:/i,r=>{proof.external.push(r.request().url());return r.abort();});
  const page=await ctx.newPage();page.on('pageerror',e=>proof.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')proof.errors.push(m.text());});
  await page.goto(pathToFileURL(html).href);await page.waitForFunction(()=>!!window.mabelAuthor);
  async function png(n,t,yaw,opts={}){
   const data=await page.evaluate(({t,yaw,opts})=>{
    const s=window.mabelAuthor.still(t,yaw,opts),c=document.querySelector('canvas');
    const v=c.getContext('2d').getImageData(210,113,403,355).data;
    let valid=0;for(let i=0;i<v.length;i+=4){if(v[i+3]&&Math.max(v[i],v[i+1],v[i+2])-Math.min(v[i],v[i+1],v[i+2])>5)valid++;}
    return {s,valid,b64:c.toDataURL().split(',')[1]};
   },{t,yaw,opts});
   const bytes=Buffer.from(data.b64,'base64');assert.ok(data.valid>8000&&bytes.length>18000);
   if(n)fs.writeFileSync(path.join(out,n+'.png'),bytes);
   return {n,t,yaw,sha:digest(bytes),pose:data.s};
  }
  // Capture the real painted eye across the instant its centre enters the
  // mesh. A centre-only paint switch used to blink the whole engraving.
  proof.eyeSeam=await page.evaluate(views=>{
   const c=document.querySelector('canvas'),p=c.getContext('2d');
   const pose=t=>MabelAuthor.poseAt(t),inside=t=>pose(t).guide!==null;
   let a=1.80,b=2.10;
   if(inside(a)||!inside(b))throw Error('Shuttle eye must cross the mesh in the test window');
   for(let i=0;i<44;i++){const t=(a+b)/2;if(inside(t))b=t;else a=t;}
   const t=(a+b)/2,edge=.00035;
   return views.flatMap(yaw=>[true,false].map(cord=>{
    const [x,y]=MabelAuthor.project(pose(t).needle.eye,yaw).map(v=>Math.round(2*v));
    const shot=time=>{
     window.mabelAuthor.still(time,yaw,{cord});
     return p.getImageData(x-18,y-14,36,28).data;
    };
    const before=shot(t-edge),after=shot(t+edge);
    let max=0,changed=0;
    for(let i=0;i<before.length;i+=4){
     const delta=Math.max(...[0,1,2].map(k=>Math.abs(before[i+k]-after[i+k])));
     if(delta>=8)changed++;
     max=Math.max(max,delta);
    }
    return {yaw,cord,t,max,changed};
   }));
  },views);
  assert.ok(proof.eyeSeam.every(r=>r.max<40),'Shuttle-eye engraving jumps at the net: '+JSON.stringify(proof.eyeSeam));
  for(const yaw of views){
   for(const [n,t] of poses)proof.stage.push(await png('view'+yaw+'-'+n,t,yaw));
   const ripe=await png('view'+yaw+'-no-cord',4.68,yaw,{cord:false});
   const on=proof.stage.find(s=>s.n==='view'+yaw+'-close');assert.notEqual(ripe.sha,on.sha);
   const difference=await page.evaluate(yaw=>{
    const c=document.querySelector('canvas'),p=c.getContext('2d'),W=c.width,H=c.height;
    function sample(cord){window.mabelAuthor.still(4.68,yaw,{cord});return p.getImageData(0,0,W,H).data;}
    const a=sample(false),b=sample(true);let changed=0,alpha=0,left=W,top=H,right=-1,bottom=-1;
    for(let i=0;i<W*H;i++){
     const k=i*4;if(a[k+3]!==b[k+3])alpha++;
     if(a[k]===b[k]&&a[k+1]===b[k+1]&&a[k+2]===b[k+2])continue;
     const x=i%W,y=Math.floor(i/W);changed++;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
    }
    return {changed,alpha,bounds:[left,top,right,bottom]};
   },yaw);
   assert.ok(difference.changed>35&&difference.changed<1500);assert.equal(difference.alpha,0);
   proof.thread.push({yaw,t:4.68,...difference});
   // Same exact pose and same shuttle; turn only the knot load off. Also
   // compare the entire earlier draw before tension with the flag off.
   const off=await png('view'+yaw+'-no-load',4.68,yaw,{loadNet:false});
   const early=await png(null,3.23,yaw,{loadNet:false});
   assert.equal(early.sha,proof.stage.find(p=>p.n==='view'+yaw+'-draw').sha);
   assert.notEqual(off.sha,on.sha);
   const strain=await page.evaluate(yaw=>{
    const canvas=document.querySelector('canvas'),p=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    const draw=loadNet=>{const s=window.mabelAuthor.still(4.68,yaw,{loadNet});return {s,pixels:p.getImageData(0,0,W,H).data};};
    const a=draw(false),b=draw(true),k=a.s.knot,v=q=>MabelAuthor.project(q,yaw).map(v=>v*2);
    const controls=[v(a.s.front),v(a.s.rear),v(a.s.needle.tip)];
    let changed=0,anchorRegion=0,other=0,left=W,top=H,right=-1,bottom=-1;
    const local=[v(k),v(b.s.knot),v(a.s.needle.eye),v(a.s.guide),v(a.s.path[0].from)];
    for(const o of [[k[0]-18,k[1]+19,k[2]],[k[0]+18,k[1]+19,k[2]],[k[0]-18,k[1]-19,k[2]],[k[0]+18,k[1]-19,k[2]]])local.push(v(o));
    const x0=Math.min(...local.map(p=>p[0]))-4,x1=Math.max(...local.map(p=>p[0]))+4;
    const y0=Math.min(...local.map(p=>p[1]))-8,y1=Math.max(...local.map(p=>p[1]))+8;
    for(let i=0;i<W*H;i++){
     const q=i*4;if([0,1,2,3].every(c=>a.pixels[q+c]===b.pixels[q+c]))continue;
     const x=i%W,y=Math.floor(i/W);changed++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
     if(y<287)anchorRegion++;if(x<x0||x>x1||y<y0||y>y1)other++;
    }
    return {yaw,changed,anchorRegion,other,bounds:[left,top,right,bottom],oldKnot:v(k),loadedKnot:v(b.s.knot),controls};
   },yaw);
   assert.ok(strain.changed>=100);assert.equal(strain.anchorRegion,0);assert.equal(strain.other,0);proof.load.push(strain);

  }
  for(const yaw of [-43,0,43])proof.head.push(await png('head'+yaw,.22,yaw,{headOnly:true}));
  const quiet=()=>page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]);
  await page.evaluate(()=>window.mabelAuthor.seek(0,0));await page.locator('#toggle').click();
  await page.waitForFunction(()=>window.mabelAuthor.playhead().seconds>.23);
  await page.locator('#toggle').click();const f=await quiet();await page.waitForTimeout(120);assert.equal(f,await quiet());
  await page.locator('#seek').fill('2.51');const target=proof.stage.find(x=>x.n==='view0-both');
  assert.equal(digest(Buffer.from(await quiet(),'base64')),target.sha);
  await page.locator('#camera').selectOption('18');const side=proof.stage.find(x=>x.n==='view18-both');
  assert.equal(digest(Buffer.from(await quiet(),'base64')),side.sha);
  await page.evaluate(()=>window.mabelAuthor.seek(0,0));await page.locator('#toggle').click();
  await page.waitForFunction(()=>document.querySelector('#time').value==='5.76 s',{},{timeout:10000});
  assert.equal(await page.locator('#toggle').textContent(),'播放');
  const last=proof.stage.find(x=>x.n==='view0-held');
  assert.equal(digest(Buffer.from(await quiet(),'base64')),last.sha);
  await page.locator('#toggle').click();
  await page.waitForFunction(()=>{const s=window.mabelAuthor.playhead();return s.running&&s.seconds>.15&&s.seconds<.7});
  await page.locator('#toggle').click();
  assert.deepEqual(proof.external,[]);assert.deepEqual(proof.errors,[]);
  proof.controls={realDuration:5.76,pausedFrameStable:true,seekAndCameraStable:true,endMatchesDirect:last.sha,restarts:true};await ctx.close();
 }catch(e){proof.failure=e.message;throw e;}
 finally{await browser.close();fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(proof,null,2)+'\n');}
 console.log(JSON.stringify({engine:proof.engine,poses:proof.stage.length,head:proof.head.length,eyeSeam:proof.eyeSeam,thread:proof.thread,load:proof.load,controls:proof.controls},null,2));
}
const out=process.argv[2],at=process.argv.indexOf('--game-root');
if(!out){console.error('node verify.cpu.cjs /output [--game-root path]');process.exit(2);}
verify(at<0?defaultRoot:path.resolve(process.argv[at+1]),path.resolve(out)).catch(e=>{console.error(e);process.exitCode=1;});
