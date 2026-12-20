import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {compileTess} from './compile.mjs';

const out=process.argv[2]&&path.resolve(process.argv[2]),chrome=process.env.CHROME_BIN;
if(!out||!chrome)throw Error('Set CHROME_BIN and use a new output directory.');
await fs.mkdir(out,{recursive:false});
const headDetail=process.env.TESS_HEAD_DETAIL||'stock';
const {source}=await compileTess({headDetail});
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const context=await browser.newContext({offline:true}),http=[],errors=[];
 await context.route(/^https?:/,r=>{http.push(r.request().url());return r.abort()});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addScriptTag({content:source});
 const proof=await page.evaluate(()=>{
  const actor=TessPostmark,make=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const raw=canvas=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  const encoded=canvas=>canvas.toDataURL('image/png').split(',')[1];
  const files={},angles={},cuePixels=[];
  const seconds=1.10,roomFace=make(320,320);
  const writeHead=(yaw,id,face,blink)=>{
   actor.drawTessHead(roomFace,yaw,{seconds,face,blink});
   files[id]=encoded(roomFace);return raw(roomFace);
  };
  function silhouette(a,b){
   let common=0,union=0,changes=0;
   for(let i=0;i<a.length;i+=4){
    if(a[i+3]&&b[i+3])common++;
    if(a[i+3]||b[i+3])union++;
    if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changes++;
   }
   if(!union)throw Error('Empty head');
   return {iou:common/union,changes};
  }
  const eyeMid=(yaw)=>{
   // Near Tess eyelid, projected from author eye coordinates and approx
   // curved surface Z. At steep yaw the far eye may be truly occluded.
   const a=yaw*Math.PI/180,base=actor.guardSample(seconds,{yaw}).expression;
   const [x,y,z]=yaw>=0?[-15.75,-.6,30]:[14.6,.4,30];
   const side=x*Math.cos(a)+z*Math.sin(a),dep=z*Math.cos(a)-x*Math.sin(a);
   const up=y*Math.cos(base.pitch)+dep*Math.sin(base.pitch);
   const u=side*Math.cos(base.tilt)-up*Math.sin(base.tilt);
   const v=side*Math.sin(base.tilt)+up*Math.cos(base.tilt);
   return [Math.round(160+u*2.5),Math.round(320*.54+v*2.5)];
  };
  const luminance=([r,g,b])=>.2126*r+.7152*g+.0722*b;
  for(const yaw of [0,-43,43,-73,73]){
   const label=String(yaw);
   const open=writeHead(yaw,label+'-observe',{observe:1},0);
   const hesitate=writeHead(yaw,label+'-hesitate',{hesitate:1});
   const decide=writeHead(yaw,label+'-decide',{decide:1});
   const cross=writeHead(yaw,label+'-mix',{hesitate:.45,decide:.55});
   const shut=writeHead(yaw,label+'-blink',{observe:1},1);
   const diffs={hesitate:silhouette(open,hesitate),decide:silhouette(open,decide),mix:silhouette(open,cross),blink:silhouette(open,shut)};
   if(Object.values(diffs).some(x=>x.iou<.985||x.changes<35)||silhouette(hesitate,decide).changes<38)throw Error('Expression missing or altered identity outline at '+yaw);
   const [cx,cy]=eyeMid(yaw);
   let opacityMiss=0,changedPixel=0,maxDarkening=0,brightOpen=0,brightShut=0;
   for(let y=cy-6;y<=cy+6;y++)for(let x=cx-9;x<=cx+9;x++){
    const i=(x+320*y)*4,a=open.slice(i,i+4),b=shut.slice(i,i+4);
    if(a[3]!==255||b[3]!==255)opacityMiss++;
    if(a.some((v,j)=>v!==b[j]))changedPixel++;
    maxDarkening=Math.max(maxDarkening,luminance(a)-luminance(b));
    const lightEye=([r,g,b])=>g>=118&&b>=106&&r-g<=27;
    if(lightEye(a))brightOpen++;
    if(lightEye(b))brightShut++;
   }
   if(opacityMiss||changedPixel<12||maxDarkening<22||brightOpen<20||brightShut!==0)throw Error(`Unusable visible eyelid window at ${yaw}: ${opacityMiss}/${changedPixel}/${maxDarkening}/${brightOpen}/${brightShut}`);
   angles[label]={nearEye:[cx,cy],opacityMiss,changedPixel,maxDarkening,brightOpen,brightShut,diffs};
  }
  const cues=[
   {name:'observe',at:.1,attack:.4,hold:.65,release:.4},
   {name:'hesitate',at:1.04,attack:.4,hold:.36,release:.44},
   {name:'decide',at:1.93,attack:.39,hold:.64,release:.5},
  ];
  const stage=make(880,664),fixedTime=1.52,base=actor.drawTess(stage,fixedTime);
  const off=raw(stage);
  for(const t of [.2,.75,1.29,1.56,2.13,2.5,3.20,4]){
   const face=actor.tessFaceWeights(t,cues),pose=actor.drawTess(stage,fixedTime,{face}),on=raw(stage);
   if(JSON.stringify(pose)!==JSON.stringify(base))throw Error('Face changed stage clock/anchors');
   files['cue-'+String(t).replace('.','p')]=encoded(stage);
   let changes=0,minx=stage.width,miny=stage.height,maxx=-1,maxy=-1;
   for(let i=0;i<on.length;i+=4){
    if(!on.slice(i,i+4).some((v,j)=>v!==off[i+j]))continue;
    const x=i/4%stage.width,y=Math.floor(i/4/stage.width);
    minx=Math.min(minx,x);miny=Math.min(miny,y);maxx=Math.max(maxx,x);maxy=Math.max(maxy,y);changes++;
    if(x<357||x>516||y<136||y>304)throw Error('Face cue touched fixed wardrobe/prop at '+[x,y]);
   }
   if(t===4?changes!==0:changes<=0)throw Error('Cue did not return to neutral or failed to change');
   cuePixels.push({seconds:t,face,changes,bounds:changes?[minx,miny,maxx,maxy]:null});
  }
  actor.drawTess(stage,fixedTime,{face:actor.tessFaceWeights(1.29,cues)});
  if(encoded(stage)!==files['cue-1p29'])throw Error('Crossfade seek is not repeatable');
  return {angles,cuePixels,files};
 });
 assert.deepEqual(http,[]);assert.deepEqual(errors,[]);
 const files={};
 for(const [id,png] of Object.entries(proof.files)){
  const bytes=Buffer.from(png,'base64');files[id+'.png']=createHash('sha256').update(bytes).digest('hex');
  await fs.writeFile(path.join(out,id+'.png'),bytes);
 }
 const result={headDetail,chromium:browser.version(),backend:'cloud CPU Canvas2D; GPU and WebGL disabled',http:http.length,errors:errors.length,angles:proof.angles,cuePixels:proof.cuePixels,files};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({angles:result.angles,cuePixels:result.cuePixels},null,2));
 await context.close();
}finally{await browser.close()}
