import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {chromium} from 'playwright-core';
import {compileTess} from './compile.mjs';
import {tessHead} from './head.mjs';

const out=process.argv[2]&&path.resolve(process.argv[2]),chrome=process.env.CHROME_BIN;
if(!out||!chrome)throw Error('Set CHROME_BIN and use a new output directory.');
const stock=await compileTess(),detail=await compileTess({headDetail:'lower-face-volume'});
const require=createRequire(import.meta.url),{unpack}=require('../amos/film/mesh.cjs');
function decode(detail){
 const {mesh}=tessHead({detail});
 return [unpack(Buffer.from(mesh.positions,'base64'),Buffer.from(mesh.colors,'base64'),mesh.count),Buffer.from(mesh.palette,'base64'),mesh.count];
}
const [a,ac,count]=decode('stock'),[b,bc]=decode('lower-face-volume');
const ring=count[0][0],touched=new Set();
for(let i=0;i<a.length;i+=4){
 const old=ac.subarray(a[i+3]*3,a[i+3]*3+3),now=bc.subarray(b[i+3]*3,b[i+3]*3+3);
 if(a[i+2]===b[i+2]&&old.equals(now))continue;
 const row=Math.floor(i/4/ring),column=i/4%ring;
 for(let y=Math.max(0,row-1);y<=Math.min(count.length-1,row+1);y++)
  for(let x=-1;x<=1;x++)touched.add((y*ring+(column+x+ring)%ring)*4);
}
const allowedAuthorVertices=Array.from(touched,i=>[a,b].map(v=>[v[i]/64,v[i+1]/64,v[i+2]/64])).flat();

await fs.mkdir(out,{recursive:false});
const browser=await chromium.launch({executablePath:chrome,args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
try{
 const context=await browser.newContext({offline:true}),requests=[],errors=[];
 await context.route(/^https?:/,r=>{requests.push(r.request().url());return r.abort()});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addScriptTag({content:stock.source});await page.evaluate(()=>{globalThis.StockTess=TessPostmark;});
 await page.addScriptTag({content:detail.source});
 const compared=await page.evaluate(sourceVertices=>{
  const make=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const modes={views:{},stages:[],files:{}};
  const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const png=c=>c.toDataURL('image/png').split(',')[1];
  const A=StockTess,B=TessPostmark;
  // Project the actual edited vertices plus touching triangle neighbors.
  // The <=5px margin covers subpixel fill, clay's one-sample derivative
  // and the pinned sculpt's small lip/cheek deformations.
  function influence(face,ox,oy,scale){
   const theta=face.modelYaw,c=Math.cos(theta),s=Math.sin(theta);
   const cp=Math.cos(face.pitch),sp=Math.sin(face.pitch),cr=Math.cos(face.tilt),sr=Math.sin(face.tilt);
   const points=sourceVertices.map(([x,y,z])=>{
    const v=x*c+z*s,w=y*cp+(z*c-x*s)*sp;
    return [ox+scale*(v*cr-w*sr),oy+scale*(v*sr+w*cr)];
   });
   const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),pad=5;
   const projected=[Math.floor(Math.min(...xs)-pad),Math.floor(Math.min(...ys)-pad),
    Math.ceil(Math.max(...xs)+pad),Math.ceil(Math.max(...ys)+pad)];
   return {projected,contains:(x,y)=>x>=projected[0]&&x<=projected[2]&&y>=projected[1]&&y<=projected[3]};
  }
  function compare(a,b,guard){
   let delta=0,common=0,union=0,sum=0,peak=0,minX=a.width,minY=a.height,maxX=-1,maxY=-1;
   const p=rgba(a),q=rgba(b);
   for(let i=0;i<p.length;i+=4){
    if(p[i+3]&&q[i+3])common++;
    if(p[i+3]||q[i+3])union++;
    let m=0;
    for(let k=0;k<4;k++)m=Math.max(m,Math.abs(p[i+k]-q[i+k]));
    if(!m)continue;
    const x=i/4%a.width,y=Math.floor(i/4/a.width);
    if(!guard(x,y))throw Error('Lower head detail leaked at '+[x,y]);
    delta++;sum+=m;peak=Math.max(peak,m);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   }
   return {delta,meanMaxRGBADifference:sum/delta,peak,alphaIoU:common/union,rect:[minX,minY,maxX,maxY]};
  }
  const heads=[make(320,320),make(320,320)];
  for(const yaw of [0,-43,43,-73,73]){
   for(const clay of [false,true]){
    const render={seconds:1.10,face:{decide:.64,observe:.18},clay};
    A.drawTessHead(heads[0],yaw,render);B.drawTessHead(heads[1],yaw,render);
    const tag=yaw+(clay?'-clay':'-color');
    const face=A.mixTessFace(A.guardSample(render.seconds,{yaw}).expression,render.face);
    const area=influence(face,160,320*.54,2.5);
    const d=compare(...heads,area.contains);d.projected=area.projected;
    if(d.delta<70||d.alphaIoU<.992)throw Error('Volume imperceptible or someone else: '+JSON.stringify({tag,d}));
    modes.views[tag]=d;
    for(const i of [0,1])modes.files[`${tag}-${i?'B':'A'}`]=png(heads[i]);
   }
  }
  const stages=[make(880,664),make(880,664)];
  for(const t of [0,.57,1.28,1.52,1.73,2.48,3.6]){
   const h=A.drawTess(stages[0],t),q=B.drawTess(stages[1],t);
   if(JSON.stringify(h)!==JSON.stringify(q))throw Error('Lower face changed stage anchors/time');
   const area=influence(h.expression,h.head[0]*2,h.head[1]*2,1.64);
   const d=compare(...stages,area.contains);d.projected=area.projected;
   if(d.delta<20)throw Error('No local volume on the actual stage at '+t);
   modes.stages.push({t,...d});
   if(t===1.52)for(const i of [0,1])modes.files[`stage-held-${i?'B':'A'}`]=png(stages[i]);
  }
  return modes;
 },allowedAuthorVertices);
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 const files={};
 for(const [label,value] of Object.entries(compared.files)){
  const name=label+'.png',buffer=Buffer.from(value,'base64');
  files[name]=createHash('sha256').update(buffer).digest('hex');
  await fs.writeFile(path.join(out,name),buffer);
 }
 const report={chromium:browser.version(),backend:'same-page cloud CPU Canvas2D; matched meshes excluding Tess lower-face switch',requests:requests.length,errors:errors.length,views:compared.views,stages:compared.stages,files};
 await fs.writeFile(path.join(out,'receipt.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({...report,files:undefined},null,2));
 await context.close();
}finally{await browser.close()}
