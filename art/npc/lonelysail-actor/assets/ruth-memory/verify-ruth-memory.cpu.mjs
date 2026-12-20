import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {compileRuth} from './compile-ruth.mjs';
import {samplePose,contactCues,duration} from './pose.mjs';
import {identity} from './likeness.mjs';
const out=process.argv[2]&&path.resolve(process.argv[2]),chrome=process.env.CHROME_BIN;
if(!out||!chrome)throw Error('Set CHROME_BIN to an existing executable and pass a new output directory outside the checkout.');
await fs.mkdir(out,{recursive:false});
const bundle=await compileRuth();
assert.equal(identity.age,5);assert.ok(identity.headM/identity.heightM>.19&&identity.headM/identity.heightM<.22);
assert.ok(bundle.source.length<130000&&bundle.stats.vertices>=11000);
const now=Array.from({length:181},(_,i)=>samplePose(i*duration/180));
for(const s of now){
  const h=s.lantern,delta=h.bail.map((v,i)=>(v-h.bail[i])*h.scale);
  assert.deepEqual(h.anchor.map((u,i)=>u+delta[i]),s.palm);
  const [bx,by]=h.guard.map((v,i)=>(v-h.bail[i])*h.scale);
  const [cx,cy]=[bx*Math.cos(h.rotation)-by*Math.sin(h.rotation),bx*Math.sin(h.rotation)+by*Math.cos(h.rotation)];
  assert.ok(Math.hypot(s.second[0]-h.anchor[0]-cx,s.second[1]-h.anchor[1]-cy)<1e-11);
  assert.deepEqual(s.feet,now[0].feet);
  assert.ok(Object.values(s.face).every(Number.isFinite));
}
assert.deepEqual(contactCues(1.38,1.40),[{t:1.39,cue:'shipLanternLoop'}]);
for(const trial of [contactCues(1.40,1.50),contactCues(1.45,1.35),contactCues(1.38,1.61,{playing:false})])assert.deepEqual(trial,[]);
const runtime=await chromium.launch({executablePath:chrome,headless:true,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
const issues=[],requests=[];
const sha=x=>createHash('sha256').update(x).digest('hex');
try{
 const context=await runtime.newContext({offline:true,viewport:{width:960,height:540}});
 await context.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort();});
 const page=await context.newPage();
 page.on('pageerror',e=>issues.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text());});
 await page.setContent('<!doctype html><title>NPC geometry proof</title>');
 await page.addScriptTag({content:bundle.source});
 const value=await page.evaluate(()=>{
  const r=globalThis.RuthMemory;
  const canvas=(w,h)=>{const q=document.createElement('canvas');q.width=w;q.height=h;return q;};
  const buf=q=>Array.from(q.getContext('2d').getImageData(0,0,q.width,q.height).data);
  const png=q=>q.toDataURL('image/png').slice(22);
  const out={views:{},posing:{},faces:{},measure:{},neckSeam:{},modes:{}};
  for(const a of [0,25,45,60,73,90,115,145,180,-60,-90]){
   const q=canvas(192,192);r.drawRuthHead(q,a,{seconds:2.11});
   const data=buf(q),filled=data.filter((v,i)=>i%4===3&&v>250).length;
   out.views[String(a)]=png(q);out.measure[String(a)]=filled;
   if(filled<6000||filled>22000)throw Error('Empty/head-cropped projected face angle '+a+': '+filled);
  }
  for(const t of [0,.57,1.1,1.39,1.8,2.35,3.6]){
   const q=canvas(576,640),s=r.drawRuthMemory(q,t),g=q.getContext('2d');
   const {jaw,collar}=s.neck;
   const h=(x,y)=>Array.from(g.getImageData(x,y,1,1).data);
   const throatRGBADiagonal=[];
   for(let yy=Math.round((s.head[1]+16)*2);yy<=Math.round((s.head[1]+37)*2);yy++){
    const t=Math.max(0,Math.min(1,(yy/2-jaw[1])/(collar[1]-jaw[1])));
    const xx=Math.round((jaw[0]+(collar[0]-jaw[0])*t)*2);
    if(h(xx,yy)[3]!==255)throw Error(`Transparent throat seam at ${s.t}s: ${xx},${yy}`);
    throatRGBADiagonal.push(h(xx,yy));
   }
   const isSkin=([r,g,b,a])=>a===255&&(r-g)>15&&(g-b)>11;
   const skinAt=[];
   for(const k of [.33,.39,.45,.51,.57]){
    const xx=Math.round((jaw[0]+(collar[0]-jaw[0])*k)*2);
    const yy=Math.round((jaw[1]+(collar[1]-jaw[1])*k)*2);
    const pixel=h(xx,yy);
    if(isSkin(pixel))skinAt.push([xx,yy,pixel]);
   }
   if(skinAt.length<3)throw Error(`Missing actual central skin (not hair/void) at ${s.t}s`);
   const [first,last]=[throatRGBADiagonal[0],throatRGBADiagonal.at(-1)];
   if(!isSkin(first)||last[2]<=last[0])throw Error(`Expected lit skin through to blue scarf at ${s.t}s`);
   out.neckSeam[String(t)]={opaqueAxisPixels:throatRGBADiagonal.length,skinAt,first,last};
   out.posing[String(t)]=png(q);
  }
  const icon=canvas(96,96);r.drawRuthHead(icon,23,{seconds:1.9});out.faces.avatar=png(icon);
  const bustSource=canvas(576,640),bust=canvas(192,256);
  r.drawRuthMemory(bustSource,1.9,{yaw:23});
  bust.getContext('2d').drawImage(bustSource,178,55,216,288,0,0,192,256);
  out.faces.bust=png(bust);
  const canvas1=canvas(288,320),canvas2=canvas(288,320);
  for(let i=0;i<110;i++){
   const now=i/109*3.6;
   r.drawRuthMemory(canvas1,now);
  }
  r.drawRuthMemory(canvas2,3.6);
  const a=buf(canvas1),b=buf(canvas2);
  out.modes.scrubPlaybackEqual=a.length===b.length&&a.every((v,i)=>v===b[i]);
  return out;
 });
 assert.deepEqual(issues,[]);assert.deepEqual(requests,[]);assert.ok(value.modes.scrubPlaybackEqual);
 const images={};
 for(const [kind,set] of Object.entries({view:value.views,pose:value.posing,export:value.faces}))for(const [k,b64]of Object.entries(set)){
  const name=kind+'-'+k.replace('.','p')+'.png',bytes=Buffer.from(b64,'base64');
  images[name]={sha256:sha(bytes),bytes:bytes.length};
  await fs.writeFile(path.join(out,name),bytes);
 }
 const details={chromium:runtime.version(),backend:'browser Canvas2D on cloud CPU; GPU/accelerated canvas/WebGL disabled',sourceBytes:Buffer.byteLength(bundle.source),modules:bundle.inputs,headStats:bundle.stats,
    poseSamples:now.length,bothHandAnchorsCoincident:true,sourceReferencePixelsLoaded:false,bodyFeetLocked:true,contactCueFirstCrossingOnly:true,
    measure:value.measure,neckSeam:value.neckSeam,modes:value.modes,requests:requests.length,jsErrors:issues.length,images};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(details,null,2)+'\n');
 console.log(JSON.stringify({...details,images:Object.keys(images)},null,2));
 await context.close();
}finally{await runtime.close();}
