import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {compileTess} from './compile.mjs';

const out=process.argv[2]&&path.resolve(process.argv[2]),chrome=process.env.CHROME_BIN;
if(!out||!chrome)throw Error('Set CHROME_BIN and use a new output directory.');
await fs.mkdir(out,{recursive:false});
const {source}=await compileTess();
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const context=await browser.newContext({offline:true}),requests=[],errors=[];
 await context.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.addScriptTag({content:source});
 const result=await page.evaluate(()=>{
  const q=Object.assign(document.createElement('canvas'),{width:880,height:664}),c=q.getContext('2d');
  const meta=[],frames={},r=TessPostmark;
  const png=()=>q.toDataURL('image/png').split(',')[1];
  const lowerRest=()=>c.getImageData(185,531,56,26).data;
  const exact=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const rgba=(x,y)=>Array.from(c.getImageData(Math.round(x*2),Math.round(y*2),1,1).data);
  r.drawTess(q,3.6);const oldEnd=png();
  r.drawTessHandoff(q,0,{fromPostmark:true});
  if(oldEnd!==png())throw Error('Beginning of the connected clip is not the old stamp tail');
  const standalone=[0,.38,.87,1.10,1.19,1.47,1.81,2.22,2.43,2.69,3.12,3.58,3.83,3.99,4.22,4.58];
  let restPixels;
  for(const step of [false,true]){
   for(const t of step?[0,.05,.44,.82,1.10,1.47,2.43,3.83,4.58]:standalone){
    const s=r.drawTessHandoff(q,t,{fromPostmark:step}),b=s.bag;
    if((!step&&t===0)||(step&&t===.05))restPixels=lowerRest();
    if((t===3.83||t===4.58)&&!exact(restPixels,lowerRest()))throw Error('Returned bag lower contact changed at '+t);
    const [x,y]=b.handle;
    const gripMarks=[];
    if(s.gripped&&t!==3.99){
     for(const dy of [-1,0,1])for(const dx of [-2,-1,0,1,2]){
      const a=rgba(x+dx,y+dy);
      if(a[3]===255&&a[0]>110&&a[0]-a[1]>18&&a[1]-a[2]>3)gripMarks.push([dx,dy,a]);
     }
     if(gripMarks.length<4)throw Error('Real projected handle did not sit under the hand at '+t);
    }
    const key=(step?'join-':'single-')+String(t).replace('.','p');
    frames[key]=png();
    meta.push({key,fromPostmark:step,t,hand:s.left,gripped:s.gripped,depth:b.depth,lift:b.elevation,support:b.supported,
      handle:b.handle,gripMarks:gripMarks.length,intrinsicSurfacePixel:rgba(b.supported[0],b.supported[1]-2.0)});
   }
  }
  r.drawTessHandoff(q,2.43);
  if(png()!==frames['single-2p43'])throw Error('Offer could not be re-seeked');
  if(frames['single-0']!==frames['single-4p58'])throw Error('Standalone safe return did not settle back to the same frame');
  return {meta,frames};
 });
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const files={};
 for(const [label,png] of Object.entries(result.frames)){
  const file=label+'.png',bytes=Buffer.from(png,'base64');
  files[file]=createHash('sha256').update(bytes).digest('hex');
  await fs.writeFile(path.join(out,file),bytes);
 }
 const proof={chromium:browser.version(),backend:'offline Canvas2D, cloud CPU with GPU disabled',requests:requests.length,errors:errors.length,
  joinExact:true,sameStandaloneReset:true,camera:'one fixed projected table and painted actor; not a real player transaction',meta:result.meta,files};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(proof,null,2)+'\n');
 console.log(JSON.stringify({n:result.meta.length,gripSamples:result.meta.filter(x=>x.gripped).length,files:Object.keys(files).length,joinExact:true,sameStandaloneReset:true},null,2));
 await context.close();
}finally{await browser.close()}
