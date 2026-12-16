'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const [candidate,stock,unchanged]=process.argv.slice(-3);
const scripts=f=>Array.from(fs.readFileSync(f,'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]);
const candidateScripts=scripts(candidate),stockScripts=scripts(stock),legacyScripts=scripts(unchanged);
assert.equal(candidateScripts.length,2);assert.equal(stockScripts.length,2);
const sum=b=>createHash('sha256').update(b).digest('hex');
const dis=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
const span=(a,b,u)=>a.map((n,i)=>n+(b[i]-n)*u);
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const diff=(a,b)=>a.map((n,i)=>n-b[i]);
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<=e,`${a} versus ${b}`);
class Path {
 constructor(s){this.source=s;}
}
function makeCanvas(record=true){
 const ops=[];let path=[],head;
 const event=(op,...args)=>{if(record)ops.push([op,...args]);};
 const c={width:960,height:608,getContext:()=>p};
 const p={canvas:c,save(){event('save');},restore(){event('restore');},resetTransform(){event('reset');},clearRect(){event('clear');},
  translate(...a){event('translate',...a);},scale(...a){event('scale',...a);},rotate(...a){event('rotate',...a);},
  beginPath(){path=[];},moveTo(...a){path.push(['M',...a]);},lineTo(...a){path.push(['L',...a]);},
  closePath(){path.push(['Z']);},ellipse(...a){path.push(['E',...a]);},
  fill(shape){event('fill',p.fillStyle,shape?.source??path.slice());},
  stroke(shape){event('stroke',p.strokeStyle,p.lineWidth,shape?.source??path.slice());},
  fillRect(...a){event('rect',p.fillStyle,...a);},
  clip(shape){event('clip',shape?.source??path.slice());},
  createLinearGradient(...a){return {type:'linear',a,stops:[],addColorStop(...v){this.stops.push(v);}};},
  drawImage(_canvas,...a){event('head',head,...a);},
  putImageData(img){head=sum(img.data);},
 };
 // Use a separate stock head bitmap canvas but record its real software pixels.
 const fakeHead=()=>{
  const h=makeCanvas(false);
  return {getContext(){return {...h.p,putImageData(img){head=sum(img.data);},canvas:h.c};}};
 };
 return {ops,c,p,fakeHead};
}
function open(input,record=true){
 const scene=makeCanvas(record);
 const Document={createElement(name){assert.equal(name,'canvas');return scene.fakeHead();}};
 const win={},ctx={document:Document,window:win,performance:{now:()=>0},Path2D:Path,
  atob,ImageData:class {constructor(data){this.data=data;}},console};
 vm.createContext(ctx);
 vm.runInContext(input[0],ctx,{timeout:10000});
 return {...scene,Author:ctx.MabelAuthor,ctx,win,Document};
}
function flatten(source){
 const toks=source.match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+)/g),out=[];let a,prev,i=0;
 const point=()=>[Number(toks[i++]),Number(toks[i++])];
 while(i<toks.length){
  const cmd=toks[i++];
  if(cmd==='M'||cmd==='L'){a=point();out.push(a);continue;}
  if(cmd==='Z')break;
  assert.ok(cmd==='Q'||cmd==='C',cmd);
  prev=a;const end1=point(),end2=point(),end3=cmd==='C'?point():null;
  for(let s=1;s<=20;s++){
   const t=s/20,b=span(prev,end1,t),c=span(end1,end2,t);
   a=end3?span(span(b,c,t),span(c,span(end2,end3,t),t),t):span(b,c,t);
   out.push(a);
  }
 }
 return out;
}
function contains(poly,x,y){
 let result=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [ax,ay]=poly[i],[bx,by]=poly[j];
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)result=!result;
 }
 return result;
}
const newAuthor=open(candidateScripts,false).Author;
const yawSet=[-18,0,18], shotSet=[0,.82,1.25,1.75,2.24,2.58,2.755,3.10,4.15];

test('legacy, stock CLI and optional entry paint identical default poses and head bitmaps',()=>{
 const versions=[open(legacyScripts),open(stockScripts),open(candidateScripts)];
 assert.equal(versions[0].Author.drawMabelFloat,undefined);
 assert.equal(versions[1].Author.drawMabelFloat,undefined);
 let stage=0,head=0;
 for(const yaw of yawSet)for(const t of [0,2.5,5.76])for(const headOnly of [false,true]){
  const receipts=versions.map(a=>{
   a.ops.length=0;
   const pose=a.Author.drawMabel(a.c,t,{yaw,headOnly});
   return {paths:sum(JSON.stringify(a.ops)),bitmap:a.ops.find(o=>o[0]==='head')?.[1],pose:JSON.stringify(pose)};
  });
  for(const r of receipts)assert.ok(r.bitmap?.length===64);
  assert.deepEqual(receipts[1],receipts[0]);assert.deepEqual(receipts[2],receipts[0]);
  if(headOnly)head++;else stage++;
 }
 console.log(JSON.stringify({defaultStageEquivalences:stage,headOnlyEquivalences:head}));
});

test('stock projected skin pads contain actual prop contact points, not hand grip centers',()=>{
 const a=open(candidateScripts);let frameCount=0,pads=0,defaultCenterOutside=0;
 for(const yaw of yawSet)for(const t of shotSet){
  a.ops.length=0;
  const state=a.Author.drawMabelFloat(a.c,t,{yaw});
  const hands=a.ops.filter(o=>o[0]==='stroke'&&o[1]==='#654e44'&&o[2]===.53);
  assert.equal(hands.length,2);
  for(let i=0;i<2;i++){
   const hand=[state.left,state.right][i];
   const polygon=flatten(hands[i][3]),p=Array.from(hand.draw.contact);
   assert.equal(contains(polygon,...p),true,`${t} at yaw ${yaw}, hand ${i}`);
   if(!contains(polygon,...hand.draw.grip))defaultCenterOutside++;
   pads++;
  }
  const heads=a.ops.filter(op=>op[0]==='head');
  assert.equal(heads.length,1);assert.ok(heads[0][1]?.length===64);
  const netTop=a.ops.findIndex(op=>op[0]==='stroke'&&op[1]==='#514235'&&op[2]===1.92);
  const float=a.ops.findIndex(op=>op[0]==='fill'&&op[2]?.[0]?.[0]==='E'&&op[1]?.type==='linear'&&op[1].stops[0][1]==='#60796cca');
  const rope=a.ops.findIndex(op=>op[0]==='stroke'&&op[1]==='#605039'&&op[2]===1.45);
  assert.ok(netTop>=0&&rope>netTop&&float>rope);
  assert.equal(a.ops.filter(o=>o[0]==='clip'&&Array.isArray(o[1])&&o[1].length===5).length,4);
  assert.ok(a.ops.indexOf(hands[0])>float&&a.ops.indexOf(hands[1])>float);
  frameCount++;
 }
 console.log(JSON.stringify({frameCount,pads,defaultCenterOutside}));
});

test('reachable wrists, true unchanged prop contacts, and actual net-plane sleeve split at all three angles',async()=>{
 const root=resolve('art/npc/lonelysail-actor/assets/mabel');
 const orig=await import(pathToFileURL(root+'/pose.mjs'));
 const float=await import(pathToFileURL(root+'/float-removal.mjs'));
 const fallback=[0,0],adapt=[0,0];let maxError=0,maxPlaneError=0;
 for(let j=0;j<=1152;j++){
  const p=orig.poseAt(j/200);fallback[0]=Math.max(fallback[0],dis(p.shoulders.front,p.frontW));fallback[1]=Math.max(fallback[1],dis(p.shoulders.rear,p.rearW));
 }
 for(const yaw of yawSet)for(let i=0;i<=830;i++){
  const t=i/200,s=newAuthor.performanceAt(t,yaw),co=float.poseAt(t);
  assert.deepEqual(Array.from(s.prop.tether[0]),orig.netNode(-3,-2));
  const D=diff(s.prop.tether[0],float.fixture.netKnot);
  for(const [l,r] of [[s.prop.center,co.center],[s.prop.eye,co.eye],[s.prop.toggle,co.toggle.center],[s.left.anchor,co.left],[s.right.anchor,co.right]]){
   maxError=Math.max(maxError,dis(diff(l,D),r));
  }
  if(s.float.leftContact)assert.ok(dis(s.left.anchor,float.poseAt(t).bearing.map((x,j)=>x+D[j]))<1e-8);
  if(s.float.rightContact){
   const target=s.float.rightContact==='toggle'?co.toggle.grip:co.tether.grip;
   assert.ok(dis(s.right.anchor,target.map((x,j)=>x+D[j]))<1e-8);
  }
  if(s.float.unhooked)assert.ok(s.prop.center[2]-float.glass.radii[2]>orig.sheetZ);
  const rigs=[[s.base.shoulders.front,[211,233,33],s.right],[s.base.shoulders.rear,[257+10*s.base.lean,211,-18],s.left]];
  for(let j=0;j<rigs.length;j++){
   const [w,e,h]=rigs[j];
   adapt[j]=Math.max(adapt[j],dis(w,h.wrist));
   const cut=newAuthor.sleeveCut(w,e,h.wrist,yaw,h.draw.wrist);
   const Q=(a,b,c,u)=>span(span(a,b,u),span(b,c,u),u);
   maxPlaneError=Math.max(maxPlaneError,Math.abs(Q(w,e,h.wrist,cut.t)[2]-orig.sheetZ));
   const a=orig.project(w,yaw),b=orig.project(e,yaw);
   for(let k=0;k<=24;k++){
    const u=k/24,v=Q(a,b,h.draw.wrist,u);
    assert.ok(dot(diff(v,cut.center),cut.n)*(u-cut.t)>=-1e-7,`non-monotonic clip at ${t}/${yaw}/${j}/${u}`);
   }
  }
 }
 assert.ok(adapt.every((v,i)=>v<fallback[i]+1e-6),JSON.stringify({adapt,fallback}));
 assert.ok(maxPlaneError<1e-7);assert.ok(maxError<1e-9);
 console.log(JSON.stringify({sweeps:3*831,existingWristLimit:fallback,adaptedWristLimit:adapt,maxError,maxPlaneError}));
});

test('selectable controller starts in stock and tracks each cue runtime without emitting alternate audio',()=>{
 const a=open(candidateScripts,false),elements=new Map(),listeners={};
 let ms=0;
 a.ctx.performance={now:()=>ms};
 const query=id=>{
  if(!elements.has(id)){
   const el={value:id==='#cue'?'mend':0,attrs:{},setAttribute(k,v){this.attrs[k]=v;}};
   if(id==='#stage')Object.assign(el,a.c);
   elements.set(id,el);
  }return elements.get(id);
 };
 Object.assign(a.Document,{querySelector:query,addEventListener:(name,op)=>{listeners[name]=op;},hidden:false,body:{}});
 let raf,starts=0,closes=0;
 const stock=a.Author;const pristine={...stock,createHempSound:()=>({
  prepare(){starts++;return Promise.resolve();},stop(){},close(){closes++;return Promise.resolve();}})};
 a.ctx.MabelAuthor=pristine;
 Object.assign(a.win,{addEventListener:(name,op)=>{listeners[name]=op;}});
 Object.assign(a.ctx,{requestAnimationFrame(fn){raf=fn;return 1;},cancelAnimationFrame(){raf=null;}});
 vm.runInContext(candidateScripts[1],a.ctx,{timeout:10000});
 assert.equal(query('#seek').max,5.76);
 assert.equal(query('#cue').hidden,false);assert.equal(query('#cue').disabled,false);
 assert.ok(a.win.mabelAuthor.seek(2,.0).needle);
 query('#rub').onclick();const fromStock=starts;assert.equal(fromStock,1);
 query('#cue').value='float';query('#cue').onchange();
 assert.equal(query('#seek').max,4.15);assert.equal(query('#rub').disabled,true);
 assert.ok(a.win.mabelAuthor.seek(2.85,0).float.caught);
 assert.equal(a.win.mabelAuthor.playhead().running,false);
 query('#toggle').onclick();assert.ok(raf);
 ms=500;raf();near(a.win.mabelAuthor.playhead().seconds,3.35);
 query('#toggle').onclick();assert.equal(a.win.mabelAuthor.playhead().running,false);
 ms=777;near(a.win.mabelAuthor.playhead().seconds,3.35);
 query('#toggle').onclick();ms=1777;raf();
 assert.equal(a.win.mabelAuthor.playhead().running,false);near(a.win.mabelAuthor.playhead().seconds,4.15);
 a.win.mabelAuthor.seek(.14,0);query('#toggle').onclick();ms=2000;listeners.pagehide();
 assert.equal(a.win.mabelAuthor.playhead().running,false);near(a.win.mabelAuthor.playhead().seconds,.363);
 query('#rub').onclick();
 assert.equal(starts,fromStock);
 query('#cue').value='mend';query('#cue').onchange();
 assert.equal(query('#seek').max,5.76);assert.equal(query('#rub').disabled,false);
 query('#toggle').onclick();assert.equal(starts,fromStock+1);
 listeners.pagehide();assert.equal(closes,2);
});

test('normal CLI page cannot select or instantiate the alternate cue',()=>{
 const a=open(stockScripts,false),els=new Map();
 const query=id=>{
  if(!els.has(id))els.set(id,id==='#stage'?a.c:{value:id==='#cue'?'float':0});
  return els.get(id);
 };
 Object.assign(a.Document,{querySelector:query,addEventListener(){}});
 a.win.addEventListener=()=>{};
 vm.runInContext(stockScripts[1],a.ctx,{timeout:10000});
 assert.equal(query('#cue').hidden,true);assert.equal(query('#cue').disabled,true);
 assert.equal(query('#cue').onchange,undefined);assert.equal(query('#seek').max,5.76);
 assert.equal(a.Author.drawMabelFloat,undefined);
});
