import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {compileEli} from './compile.mjs';
import {eliSample,casePlan,caseLid,project,duration,action} from './pose.mjs';

const [checkout,outArg]=process.argv.slice(2),chrome=process.env.CHROME_BIN;
if(!checkout||!outArg||!chrome)throw Error('Repository, new output dir and CHROME_BIN required.');
const root=path.resolve(checkout),out=path.resolve(outArg),req=createRequire(path.join(root,'package.json'));
const {chromium}=req('playwright-core'),actor=await compileEli(root),control=await compileEli(root,{frames:false});
const tests={angleMax:0,contactSamples:0,hingeChecks:0};
const eq=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))<1e-10;
for(let i=0;i<=428;i++){
 const t=i/100,s=eliSample(t);
 assert.ok(s.angle>=0&&s.angle<=casePlan.heldAngle);
 tests.angleMax=Math.max(tests.angleMax,s.angle);
 if(s.angle>0){
  assert.ok(s.engaged&&eq(s.right,s.grip),'lid must not lift before actual engaged grip');
  tests.contactSamples++;
 }
 for(const x of [-casePlan.half,casePlan.half]){
  assert.deepEqual(caseLid(x,0,s.angle),project(x,casePlan.height,0));
  for(const z of [casePlan.depth*.25,casePlan.depth*.5,casePlan.depth]){
   assert.ok(caseLid(x,z,s.angle)[1]<=caseLid(x,z,0)[1]+1e-10);
  }
  tests.hingeChecks++;
 }
 assert.deepEqual(s.left,project(-casePlan.half,7,casePlan.depth*.83));
}
assert.deepEqual(eliSample(0).right,eliSample(duration).right);
assert.deepEqual(eliSample(0).grip,eliSample(duration).grip);
assert.equal(eliSample(duration).angle,0);
assert.equal(actor.stats.faceVertexCount,control.stats.vertices);
assert.deepEqual(actor.stats.owner.map(x=>x.name),['rim-0--1','rim-0-1','rim-1--1','rim-1-1','bridge--1','nose-pad--1','temple-hook--1','bridge-1','nose-pad-1','temple-hook-1']);

await fs.mkdir(out);
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const ctx=await browser.newContext({offline:true}),requests=[],errors=[];
 await ctx.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addScriptTag({content:control.source});await page.evaluate(()=>{globalThis.WithoutFrames=EliSpecimen;});
 await page.addScriptTag({content:actor.source});
 const proof=await page.evaluate(({angleTimes})=>{
  const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const h=canvas(320,320),a=canvas(320,320),snap=c=>c.toDataURL('image/png').split(',')[1];
  const pixels=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const files={},views={},stages={},state=EliSpecimen;
  const eq=(x,y)=>x.every((v,i)=>v===y[i]);
  const dark=(p,i)=>p[i+3]===255&&.21*p[i]+.72*p[i+1]+.07*p[i+2]<91;
  const countInk=(p,rect)=>{let n=0;for(let y=rect[1];y<rect[3];y++)for(let x=rect[0];x<rect[2];x++)n+=dark(p,4*(y*320+x));return n;};
  for(const degrees of [0,-43,43,-73,73,180]){
   state.drawEliHead(h,degrees);
   WithoutFrames.drawEliHead(a,degrees);
   const A=pixels(a),B=pixels(h);let delta=0,alpha=0,x0=320,y0=320,x1=-1,y1=-1;
   for(let i=0;i<A.length;i+=4){
    if(A[i+3]!==B[i+3])alpha++;
    if(![0,1,2,3].some(j=>A[i+j]!==B[i+j]))continue;
    delta++;const x=i/4%320,y=Math.floor(i/4/320);
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
   }
   if(degrees!==180&&delta<50)throw Error('Wire rim missing at '+degrees);
   if(y1>=232)throw Error('Frame-only comparison contaminated lower face');
   views[degrees]={delta,alpha,bounds:[x0,y0,x1,y1]};
   if(degrees===0){
    const centres=[[121,190,129,199],[191,190,199,199]];
    views[degrees].openVsNoWire=centres.map(q=>[countInk(A,q),countInk(B,q)]);
    for(const [x0,y0,x1,y1] of centres)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
     const k=(y*320+x)*4;
     if(![0,1,2,3].every(d=>A[k+d]===B[k+d]))throw Error('Frame occluded central pupil');
    }
   }
   files['head-'+degrees]=snap(h);
   if(degrees===0||degrees===43||degrees===-43)files['head-no-wires-'+degrees]=snap(a);
  }
  state.drawEliHead(h,0,{blink:1});files['head-blink-front']=snap(h);
  const c=canvas(880,664);
  for(const [name,t] of angleTimes){
   const s=state.drawEli(c,t);stages[name]={t,angle:s.angle,load:s.load,catchLoad:s.catchLoad,grip:s.grip,left:s.left,right:s.right,engaged:s.engaged};
   files[name]=snap(c);
  }
  for(const [name,t]of [['open-inspect',1.96],['closed-settled',4.28],['opened-contact',1.22]]){
   state.drawEli(c,t);
   if(files[name]!==snap(c))throw Error('Authored preview does not reseek exactly '+name);
  }
  // Same painted case with open lid, plus front/oblique head-at-action
  // samples. This is head turning at a fixed camera, not a 3D room shot.
  for(const degrees of [-43,43]){
   const s=state.drawEli(c,1.96,{yaw:degrees});
   if(!eq(s.grip,stages['open-inspect'].grip))throw Error('Head turn moved prop grip');
   files['inspect-yaw-'+degrees]=snap(c);
  }
  if(files['closed-rest']!==files['closed-settled'])throw Error('Closed prop did not return to stock all-pixel pose');
  return {files,views,stages,handAnchorSeek:true,exactLoopRest:true};
 },{angleTimes:[['closed-rest',0],['latch',.61],['loading',.82],['opened-contact',1.22],['open-inspect',1.96],['closing',3.18],['closed-contact',3.59],['closed-settled',4.28]]});
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const hashes={};
 for(const [name,png] of Object.entries(proof.files)){
  const f=name+'.png',bytes=Buffer.from(png,'base64');
  await fs.writeFile(path.join(out,f),bytes);hashes[f]=createHash('sha256').update(bytes).digest('hex');
 }
 delete proof.files;
 const output={backend:'same-page cloud offline Chromium Canvas2D; existing Amos author head raster, Eli authored mesh and curves',browser:browser.version(),requests:requests.length,errors:errors.length,tests,stats:actor.stats,hashes,...proof};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(output,null,2)+'\n');
 console.log(JSON.stringify({images:Object.keys(hashes).length,views:proof.views,sceneFrames:Object.keys(proof.stages).length,tests},null,2));
 await ctx.close();
}finally{await browser.close()}
