'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const req=createRequire(path.resolve(process.env.LS_RUNTIME_ROOT || '.', 'package.json'));
const es=req('esbuild'),{chromium}=process.env.LS_PLAYWRIGHT_ADAPTER ? require(path.resolve(process.env.LS_PLAYWRIGHT_ADAPTER)) : req('playwright-core');
const baseline=path.resolve(process.argv[2]||'sea-castle-v1.glb'),candidate=path.resolve(process.argv[3]||process.argv[2]||'sea-castle-v1.glb');
const js=es.buildSync({stdin:{contents:`
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const W=840,H=720;
const r=new T.WebGLRenderer({canvas:document.querySelector('canvas'),preserveDrawingBuffer:true,antialias:true});
r.setSize(W,H,false);r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1;
const s=new T.Scene(), cam=new T.PerspectiveCamera(34,W/H,.01,20), hemi=new T.HemisphereLight(0xcddbe7,0x5d5250,1.8);
const key=new T.DirectionalLight(0xffead6,2.45),fill=new T.DirectionalLight(0xb3cdff,1.25);
s.add(hemi,key,fill);s.background=new T.Color('#6d7d84');key.position.set(-3,6,5);fill.position.set(3,2,-2);
const gl=r.getContext();
const slot={};
const views={harbor:[1.48,.70,2.07],headland:[-1.58,.39,1.92],rear:[-1.45,.67,-2.15],dusk:[1.48,.70,2.07]};
window.measure=async function(file){
 const g=await new GLTFLoader().loadAsync('/'+file),root=g.scene;slot[file]=root;
 const bounds=new T.Box3().setFromObject(root);let count=0,vertices=0,triangles=0,usesColor=false;
 root.traverse(o=>{if(o.isMesh){const p=o.geometry.attributes.position;count++;vertices+=p.count;triangles+=(o.geometry.index?.count??p.count)/3;usesColor ||= !!o.geometry.attributes.color;}});
 s.add(root);root.visible=false;
 return {meshCount:count,vertices,triangles,usesColor,bounds:[bounds.min.toArray(),bounds.max.toArray()],clips:g.animations.length};
};
window.frame=function(file,mode){
 for(const [k,o] of Object.entries(slot))o.visible=k===file;
 const dusk=mode==='dusk';
 s.background.set(dusk?'#2f3949':'#6d7d84');
 hemi.intensity=dusk?.88:1.8;key.intensity=dusk?.62:2.45;fill.intensity=dusk?1.05:1.25;
 cam.position.fromArray(views[mode]);cam.lookAt(0,-.02,0);
 r.render(s,cam);
 return {image:r.domElement.toDataURL('image/png').split(',')[1],gl:gl.getError(),calls:r.info.render.calls,triangles:r.info.render.triangles,isWebGL2:gl instanceof WebGL2RenderingContext,renderer:gl.getParameter(gl.RENDERER)};
};
`,resolveDir:process.env.LS_RUNTIME_ROOT || process.cwd(),sourcefile:'castle-preview.mjs'},bundle:true,write:false,format:'iife'}).outputFiles[0].text;
const server=http.createServer((q,r)=>{
 const p=q.url;if(p==='/index.html'){r.setHeader('Content-Type','text/html; charset=utf-8');return r.end('<!doctype html><canvas></canvas><script src="/app.js"></script>');}
 if(p==='/app.js'){r.setHeader('Content-Type','text/javascript');return r.end(js);}
 if(!['/v1.glb','/v2.glb'].includes(p)){r.statusCode=404;return r.end();}
 r.setHeader('Content-Type','model/gltf-binary');fs.createReadStream(p==='/v1.glb'?baseline:candidate).pipe(r);
});
(async()=>{
 await new Promise(fn=>server.listen(0,'127.0.0.1',fn));let b;
 try{
  b=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:840,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  await p.goto('http://127.0.0.1:'+server.address().port+'/index.html');
  await p.waitForFunction(()=>typeof window.measure==='function');const report={};
  for(const v of (baseline===candidate?['v1']:['v1','v2'])){
   const f=v+'.glb';const measure=await p.evaluate(f=>window.measure(f),f);
   report[v]={...measure,frames:{}};
   for(const k of ['harbor','headland','rear','dusk']){
    const {image,...stats}=await p.evaluate(([f,k])=>window.frame(f,k),[f,k]);assert.equal(stats.gl,0);assert(stats.isWebGL2);assert.equal(stats.calls,1);assert.equal(stats.triangles,measure.triangles);assert(image.length>10000);
    report[v].frames[k]=stats;fs.writeFileSync(v+'-'+k+'.png',Buffer.from(image,'base64'));
   }
  }
  assert.deepEqual(errors,[]);
  if(report.v2){assert.deepEqual(report.v1.bounds,report.v2.bounds);assert(report.v2.vertices>=report.v1.vertices);assert.equal(report.v1.triangles,report.v2.triangles);assert(report.v2.usesColor);}
  fs.writeFileSync('runtime-ab.json',JSON.stringify(report,null,2)+'\n');
 }finally{await b?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
