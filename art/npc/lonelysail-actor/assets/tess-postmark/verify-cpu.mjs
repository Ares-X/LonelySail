import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {compileTess} from './compile.mjs';

const out=process.argv[2]&&path.resolve(process.argv[2]),chrome=process.env.CHROME_BIN;
if(!out||!chrome)throw Error('Set CHROME_BIN to existing Chromium and pass a new output directory.');
await fs.mkdir(out,{recursive:false});
const bundle=await compileTess();
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const context=await browser.newContext({offline:true}),requests=[],errors=[];
 await context.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
 await page.addScriptTag({content:bundle.source});
 const sample=await page.evaluate(()=>{
  const actor=globalThis.TessPostmark,make=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const canvas=make(880,664),b=canvas.getContext('2d');
  const result={scenes:{},heads:{},bounds:{},pose:{},contact:{},scrub:false};
  const encode=(x)=>x.toDataURL('image/png').split(',')[1];
  const opaques=x=>x.getContext('2d').getImageData(0,0,x.width,x.height).data.filter((n,i)=>i%4===3&&n===255).length;
  for(const t of [0,.57,1.28,1.52,1.73,2.48,3.6]){
   const pose=actor.drawTess(canvas,t);result.pose[t]={right:pose.right,left:pose.left,foot:pose.foot,mark:pose.mark,impressionVisible:pose.impressionVisible};
   if(opaques(canvas)<450000)throw Error('Canvas unexpectedly empty');
   result.scenes[t]=encode(canvas);
   const [x,y]=pose.foot;
   const f=(x,y)=>Array.from(b.getImageData(Math.round(x*2),Math.round(y*2),1,1).data);
   const rgba=b.getImageData(529,518,59,29).data;
   let inkPixels=0;
   for(let i=0;i<rgba.length;i+=4)
     if(rgba[i]===120&&rgba[i+1]===63&&rgba[i+2]===59&&rgba[i+3]===255)inkPixels++;
   if(pose.impressionVisible?inkPixels<26:inkPixels!==0)throw Error('Ink must stay behind the sole, then remain readable at '+t+': '+inkPixels);
   result.contact[t]={underStamp:f(x,y-.7),tagAtRest:f(280,267.5),inkPixels};
  }
  for(const yaw of [-145,-115,-90,-73,-60,-45,0,25,45,60,73,90,115,145,180]){
   const h=make(192,192);actor.drawTessHead(h,yaw);
   const n=opaques(h);
   if(n<6250||n>24000)throw Error('Empty/cropped face for '+yaw+': '+n);
   result.bounds[yaw]=n;result.heads[yaw]=encode(h);
  }
  actor.drawTess(canvas,1.52);const a=encode(canvas);
  actor.drawTess(canvas,3.6);actor.drawTess(canvas,0);actor.drawTess(canvas,1.52);
  result.scrub=a===encode(canvas)&&a===result.scenes[1.52];
  return result;
 });
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);assert.ok(sample.scrub);
 const files={};
 for(const [tag,imgs] of Object.entries({stage:sample.scenes,head:sample.heads}))for(const [n,s] of Object.entries(imgs)){
  const file=tag+'-'+n.replace('.','p')+'.png',bytes=Buffer.from(s,'base64');
  files[file]={sha256:createHash('sha256').update(bytes).digest('hex'),byteLength:bytes.length};
  await fs.writeFile(path.join(out,file),bytes);
 }
 const {scenes,heads,...stats}=sample;
 const proof={mode:'Cloud Chromium Canvas2D, GPU and acceleration disabled',chromium:browser.version(),bundleBytes:Buffer.byteLength(bundle.source),
   source:bundle.inputs,mesh:bundle.stats,requests:requests.length,errors:errors.length,...stats,files};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(proof,null,2)+'\n');
 console.log(JSON.stringify({files:Object.keys(files).length,...proof,...{files:undefined}},null,2));
 await context.close();
}finally{await browser.close()}
